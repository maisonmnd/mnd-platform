/* LE BANC DU DEVIS EN DIRECT, SON MODULE — 3 décembre 2026.
   `node scripts/banc-le-devis-en-direct-module.mjs <Trône construit> [dossier des captures]`

   Le harnais `verifie-le-devis-en-direct-module` éprouve la file et les
   branchements ; ce banc ouvre le VRAI Trône, hors ligne :
     A. l'entrée « Devis en direct » dans le haut de la barre, à côté des
        Rendez-vous ; la barre du bas au téléphone garde ses cinq cases ;
     B. la file : le devis qu'un maître a composé sans les prix, à relire, en
        tête ; un devis ouvert sur son téléphone ;
     C. l'accueil relit (la composition revient, prix compris), envoie : la
        pièce naît avec son lien, la marque s'efface, la ligne passe à
        « Envoyé » ; « Envoyer sur son WhatsApp » ouvre Conversations, le
        message posé ; son QR s'affiche ;
     D. un nouveau devis : sa fiche, aucune consultation aujourd'hui, « Poser
        maintenant » pose sa consultation (sans confirmation), le composeur
        s'ouvre, un modèle du catalogue, et ce qu'elle voit le montre.

   Construction attendue (sous Bash, avec le contournement esbuild du poste) :
     VITE_APPS=trone VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite build --outDir <dossier> */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const construit = process.argv[2] || '';
const captures = process.argv[3] || '';
if (!construit || !existsSync(path.join(construit, 'trone.html'))) { console.error('Usage : node scripts/banc-le-devis-en-direct-module.mjs <Trône construit> [captures]'); process.exit(2); }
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
const origine = `http://127.0.0.1:${serveur.address().port}`;

/* LE PORT, CHOISI PAR CHROME ET LU DANS SON PROFIL (modèle banc-la-caisse-simplifiee). */
const profil = mkdtempSync(path.join(tmpdir(), 'banc-devis-module-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
let cible; let dbg = 0;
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
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });

let ko = 0;
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined && !ok ? ' -> ' + detail : ''}`); };
const NET = String.raw`.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim()`;
const clique = (sel, texte) => evalue(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent${NET}.startsWith(${JSON.stringify(texte)}) && !x.disabled); if (b) b.click(); return !!b; })()`);
const texte = (sel) => evalue(`(document.querySelector(${JSON.stringify(sel)})?.innerText || '')${NET}`);
const lis = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(cle)}) || 'null')`);
const tape = (sel, valeur) => evalue(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); if (!i) return false; i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(valeur)}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const capture = async (nom) => { if (!captures) return; await attend(500); const img = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(captures, `${nom}.png`), Buffer.from(img.result.data, 'base64')); };

const j = new Date();
const AUJ = `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}`;
const il = (min) => new Date(Date.now() - min * 60_000).toISOString();
const SEMENCE = {
  'trone::mnd_staff': [{ id: 'st-a', branchId: 'maison', name: 'Aïcha Banc', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_cashboxes': [{ id: 'cb-t', branchId: 'maison', name: 'Terrasse · Tiroir espèces', sub: 'Espèces', glyph: '◈', openingXof: 0, role: 'terrasse', equipe: true }],
  'trone::mnd_catalog_services': [
    { id: 'sv-consult', categoryId: 'doto', name: 'Consultation Création du banc', palier: 'Fondation', priceMode: 'fixe', priceXof: 10000, hidePrice: false, sessions: 1, master: '', durationMin: 45, order: 0 },
    { id: 'sv-dandan', categoryId: '', name: 'DÀNDÀN du banc', palier: 'Fondation', priceMode: 'fixe', priceXof: 45000, hidePrice: false, sessions: 1, master: '', durationMin: 180, order: 1 },
    { id: 'sv-wewe', categoryId: '', name: 'WÈWÈ du banc', palier: 'Fondation', priceMode: 'fixe', priceXof: 52000, hidePrice: false, sessions: 1, master: '', durationMin: 200, order: 2 },
    { id: 'sv-prelude', categoryId: '', name: 'Prélude du banc', palier: 'Fondation', priceMode: 'fixe', priceXof: 12000, hidePrice: false, sessions: 1, master: '', durationMin: 30, order: 3 },
  ],
  'trone::mnd_clients': [
    { id: 'cl-awa', branchId: 'maison', name: 'Awa Banc', phone: '0161000001', city: '', persona: '', since: AUJ, segments: [] },
    { id: 'cl-ines', branchId: 'maison', name: 'Inès Banc', phone: '0161000002', city: '', persona: '', since: AUJ, segments: [] },
    { id: 'cl-chloe', branchId: 'maison', name: 'Chloé Banc', phone: '0161000003', city: '', persona: '', since: AUJ, segments: [] },
  ],
  'trone::mnd_appointments': [
    { id: 'rdv-awa', branchId: 'maison', clientId: 'cl-awa', clientName: 'Awa Banc', serviceIds: ['sv-consult'], master: 'Aïcha Banc', date: AUJ, time: '10:00', status: 'confirmé',
      devisARelire: { offre: { modeleConseille: 'sv-dandan', modeles: [{ id: 'sv-dandan', nom: 'DÀNDÀN du banc', xof: 45000 }], options: [{ id: 'sv-prelude', nom: 'Prélude du banc', xof: 12000, etat: 'proposee' }], places: [] }, par: 'Aïcha Banc', le: il(5) } },
    { id: 'rdv-ines', branchId: 'maison', clientId: 'cl-ines', clientName: 'Inès Banc', serviceIds: ['sv-consult'], master: 'Aïcha Banc', date: AUJ, time: '09:00', status: 'confirmé' },
  ],
  'trone::mnd_invoices': [
    { id: 'inv-ines', branchId: 'maison', kind: 'devis', number: 'D-BANC-0001', clientId: 'cl-ines', clientName: 'Inès Banc', date: AUJ, apptId: 'rdv-ines', lines: [], globalDiscountPct: 0, theme: 'Aube', status: 'envoyée',
      lienDuDevis: { jeton: 'jetondubanc0001', creeLe: il(30), envoyeLe: il(30), ouvertLe: il(20) },
      devisDuFauteuil: { modeleConseille: 'sv-wewe', modeles: [{ id: 'sv-wewe', nom: 'WÈWÈ du banc', xof: 52000 }], options: [], places: [] } },
  ],
};
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (!sessionStorage.getItem('banc_seme')) { sessionStorage.setItem('banc_seme', '1'); localStorage.setItem('mnd_reset_v5', '1'); for (const [k, v] of Object.entries(${JSON.stringify(SEMENCE)})) localStorage.setItem(k, JSON.stringify(v)); } } catch (e) {}` });

/* ── A. L'entrée ── */
await cdp('Page.navigate', { url: `${origine}/trone.html#/devis-en-direct` });
await attend(2000);
await cdp('Page.reload', { ignoreCache: false });
await attend(7000);
const haut = await evalue(`[...document.querySelectorAll('.tr-nav__haut .tr-nav__item')].map((a) => a.textContent.trim())`);
dit('l entree du haut, a cote des Rendez-vous', JSON.stringify(haut) === JSON.stringify(['Aujourd’hui', 'Clientes', 'Demandes', 'Rendez-vous', 'Devis en direct', 'Conversations']), JSON.stringify(haut));
const bas = await evalue(`[...document.querySelectorAll('.tr-barre .tr-barre__it')].map((a) => a.textContent.trim())`);
dit('la barre du bas garde ses cinq cases', (bas ?? []).length === 5 && !(bas ?? []).some((x) => /Devis/.test(x)), JSON.stringify(bas));
dit('la page : « Les devis du jour. »', (await texte('.tdd__titre')) === 'Les devis du jour.', await texte('.tdd__titre'));

/* ── B. La file ── */
const file = await evalue(`[...document.querySelectorAll('.tdd__ligne')].map((b) => b.innerText.replace(/\\s+/g, ' ').trim())`);
dit('la file : le devis a relire en tete, puis celui ouvert sur son telephone', (file ?? []).length === 2 && /^Awa Banc/.test(file[0]) && /À relire par l’accueil/.test(file[0]) && /Inès Banc/.test(file[1]) && /Ouvert sur son téléphone/.test(file[1]), JSON.stringify(file));
await capture('module-la-file');

/* ── C. L'accueil relit et envoie ── */
dit('un toucher ouvre le devis d Awa', await clique('.tdd__ligne', 'Awa Banc'));
await attend(800);
dit('la relecture : composé par le maître, relisez les prix', /Composé par Aïcha Banc à \d\d h \d\d : relisez les prix, puis envoyez\./.test(await texte('[data-devis="a-relire"]')), await texte('[data-devis="a-relire"]'));
dit('sa composition revient, prix compris', /DÀNDÀN du banc · 45 000 F/.test(await texte('.tdd__trois')) && /Prélude du banc · 12 000 F/.test(await texte('.tdd__trois')), (await texte('.tdd__trois')).slice(0, 300));
dit('ce qu elle voit : son devis, son total', /Votre devis, Awa\./.test(await texte('.tdd__tel')) && /Son total 45 000 F/.test(await texte('.tdd__tel')), await texte('.tdd__tel'));
await capture('module-a-relire');
dit('« Envoyer le devis »', await clique('.tdd__trois button', 'Envoyer le devis'));
await attend(1200);
const pAwa = ((await lis('trone::mnd_invoices')) ?? []).find((p) => p.apptId === 'rdv-awa');
const rAwa = ((await lis('trone::mnd_appointments')) ?? []).find((a) => a.id === 'rdv-awa');
dit('la piece nait avec son lien et son offre ; la marque s efface', !!pAwa?.lienDuDevis?.jeton && pAwa?.devisDuFauteuil?.modeles?.[0]?.id === 'sv-dandan' && !rAwa?.devisARelire, JSON.stringify([!!pAwa?.lienDuDevis, !!rAwa?.devisARelire]));
dit('la ligne passe a « Envoyé »', /Envoyé · attend qu’elle l’ouvre/.test((await evalue(`[...document.querySelectorAll('.tdd__ligne')].map((b) => b.innerText).join(' | ')`)) ?? ''));
dit('son QR, au fauteuil', await clique('.tdd__trois button', 'Son QR, au fauteuil') && (await attend(300), !!(await evalue(`!!document.querySelector('.tdd__trois svg')`))));
await capture('module-envoye');
/* Conversations (réunie sous /gerard) reçoit le message par `?t=`, le pose dans sa zone, à relire,
   et l'efface aussitôt de l'adresse : l'adresse finale garde son numéro, plus le texte. Avant le
   toucher, on lit l'adresse que le bouton prépare : son numéro et le lien de son devis. */
const leLien = (await lis('trone::mnd_invoices') ?? []).find((p) => p.apptId === 'rdv-awa')?.lienDuDevis?.jeton ?? '';
dit('« Envoyer sur son WhatsApp » ouvre Conversations sur son fil, le message pose', !!leLien && await clique('.tdd__trois button', 'Envoyer sur son WhatsApp') && (await attend(1800),
  /^#\/gerard\?n=2290161000001(&|$)/.test(await evalue('location.hash') ?? '') && !/[?&]t=/.test(await evalue('location.hash') ?? '')),
  `${await evalue('location.hash')}`);

/* ── D. Un nouveau devis, sa consultation posée à l'instant ── */
await evalue(`location.hash = '#/devis-en-direct'; true`);
await attend(1800);
dit('« + Nouveau devis »', await clique('button', '+ Nouveau devis'));
await attend(400);
await tape('.tdd .trc-clientpick input.mnd-input', 'Chloé');
await attend(500);
dit('sa fiche se choisit', await clique('.trc-clientpick__opt', 'Chloé Banc'));
await attend(500);
dit('aucune consultation aujourd hui : le module le dit', /Aucun rendez-vous aujourd’hui\. Le devis ne se donne qu’en consultation/.test(await texte('.tdd__trois')));
dit('« Poser maintenant » pose sa consultation', await clique('[data-devis="poser-la-consultation"] button', 'Poser maintenant : Consultation Création du banc'));
await attend(1200);
const rChloe = ((await lis('trone::mnd_appointments')) ?? []).find((a) => a.clientId === 'cl-chloe');
dit('… aujourd hui, a son heure, confirmee, sans confirmation WhatsApp', rChloe?.date === AUJ && /^\d\d:\d\d$/.test(rChloe?.time ?? '') && rChloe?.status === 'confirmé' && rChloe?.sansConfirmation === true && !!rChloe?.creeLe, JSON.stringify(rChloe));
dit('le composeur s ouvre pour elle', /Chloé Banc/.test(await texte('.tdd__elle')) && /Chercher dans le catalogue/.test(await texte('.tdd__trois')));
await tape('.tdd__trois input[placeholder="DÀNDÀN, reprise, styling…"]', 'WÈWÈ');
await attend(400);
dit('un modele du catalogue', await evalue(`(() => { const r = [...document.querySelectorAll('.tdd__trois div')].find((d) => d.firstElementChild?.textContent?.startsWith('WÈWÈ du banc') && d.querySelector('button')); const b = r && [...r.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Un modèle'); if (b) b.click(); return !!b; })()`));
await attend(500);
dit('ce qu elle voit le montre, a son prix', /WÈWÈ du banc/.test(await texte('.tdd__tel')) && /Son total 52 000 F/.test(await texte('.tdd__tel')), await texte('.tdd__tel'));
await capture('module-nouveau');
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.slice(0, 3).join(' | '));

ws.close(); chrome.kill(); serveur.close();
console.log(ko === 0 ? '\nLe Devis en direct, son module, tient a l ecran.' : `\n${ko} controle(s) en echec.`);
process.exit(ko === 0 ? 0 : 1);
