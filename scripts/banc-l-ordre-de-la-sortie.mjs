/* LE BANC DE L'ORDRE DE LA SORTIE — 3 décembre 2026.
   `node scripts/banc-l-ordre-de-la-sortie.mjs <Trône construit> <Régler construit> [dossier des captures]`

   « Je veux à présent revoir l'ordre du RDV quand on finit d'enregistrer :
   je veux voir la Gamme, ensuite le pourboire et ensuite le paiement.
   Remets la Gamme dans un espace visible, et que le checkout soit smooth »
   (Yéman). Le harnais `verifie-l-ordre-de-la-sortie` lit le code ; ce banc
   ouvre les VRAIS écrans, hors ligne, avec deux produits de la Gamme :

     A. la fenêtre « Encaisser le rituel », depuis le Carnet : elle s'ouvre sur
        la Gamme, à découvert ; un flacon pris monte le reste à encaisser ;
        « Suivant » mène au pourboire (d'un toucher), puis au paiement ; la
        pièce porte la Gamme et le pourboire ;
     B. la vente de la Caisse (?rdv=) : six blocs, la Gamme et le pourboire
        avant le paiement, la Gamme amenée à l'écran, un produit au ticket ;
     C. la page « Régler » de la cliente : trois écrans, la Gamme, le merci,
        Régler ; le merci se relit et se change ; un écran passé se rouvre.

   Constructions attendues (sous Bash, avec le contournement esbuild du poste,
   voir REPRENDRE) :
     Trône  : VITE_APPS=trone  VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY=
     Régler : VITE_APPS=regler VITE_SUPABASE_URL=http://127.0.0.1:9
              VITE_SUPABASE_ANON_KEY=faux VITE_KKIAPAY_PUBLIC_KEY=cle-du-banc
   La page Régler croit parler à `regler-la-seance` : le banc remplace `fetch`
   dans la page et répond à sa place. Rien ne part. */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [construitTrone, construitRegler, captures = ''] = process.argv.slice(2);
if (!construitTrone || !existsSync(path.join(construitTrone, 'trone.html')) || !construitRegler || !existsSync(path.join(construitRegler, 'regler.html'))) {
  console.error('Usage : node scripts/banc-l-ordre-de-la-sortie.mjs <Trône construit> <Régler construit> [captures]. Voir l en-tete.');
  process.exit(2);
}
if (captures) mkdirSync(captures, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const sert = (racine) => {
  const s = createServer((req, res) => {
    let f = path.join(racine, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(path.resolve(racine)) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  return new Promise((r) => s.listen(0, '127.0.0.1', () => r(s)));
};
const serveurTrone = await sert(construitTrone);
const serveurRegler = await sert(construitRegler);
const trone = `http://127.0.0.1:${serveurTrone.address().port}`;
const regler = `http://127.0.0.1:${serveurRegler.address().port}`;

/* LE PORT, CHOISI PAR CHROME ET LU DANS SON PROFIL (modèle banc-la-caisse-simplifiee). */
const profil = mkdtempSync(path.join(tmpdir(), 'banc-ordre-sortie-'));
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
const bureau = () => cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
const telephone = () => cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await bureau();

let ko = 0;
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`); };
const NET = String.raw`.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim()`;
const clique = (selecteur, texte, dans = 'document') => evalue(`(() => {
  const b = [...${dans}.querySelectorAll(${JSON.stringify(selecteur)})].find((x) => x.textContent${NET}.startsWith(${JSON.stringify(texte)}) && !x.disabled);
  if (b) b.click();
  return !!b;
})()`);
const texte = (sel = 'body') => evalue(`(document.querySelector(${JSON.stringify(sel)})?.innerText || '')${NET}`);
const lis = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(cle)}) || 'null')`);
const capture = async (nom) => {
  if (!captures) return;
  await attend(500);
  const img = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(captures, `${nom}.png`), Buffer.from(img.result.data, 'base64'));
};

const jour = new Date();
const AUJ = `${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-${String(jour.getDate()).padStart(2, '0')}`;
const SEMENCE = {
  'trone::mnd_cashboxes': [
    { id: 'cb-t', branchId: 'maison', name: 'Terrasse · Tiroir espèces', sub: 'Espèces du comptoir', glyph: '◈', openingXof: 0, role: 'terrasse', equipe: true },
    { id: 'cb-b', branchId: 'maison', name: 'La Banque', sub: 'Compte de la société', glyph: '▥', openingXof: 0, role: 'banque' },
  ],
  'trone::mnd_staff': [
    { id: 'st-a', branchId: 'maison', name: 'Aïcha Banc', role: 'Maître', partPourboire: 1, auFauteuil: true },
    { id: 'st-b', branchId: 'maison', name: 'Bénédicte Banc', role: 'Maître', partPourboire: 1, auFauteuil: true },
  ],
  'trone::mnd_catalog_services': [{ id: 'sv-banc', categoryId: '', name: 'Rituel du banc', palier: 'Fondation', priceXof: 30000, hidePrice: false, sessions: 1 }],
  'trone::mnd_catalog_products': [
    { id: 'p-huile', categoryId: '', name: 'Huile du banc', priceXof: 9000, stock: 10, order: 1 },
    { id: 'p-brume', categoryId: '', name: 'Brume du banc', priceXof: 6000, stock: 10, order: 2 },
  ],
  'trone::mnd_clients': [
    { id: 'cl-awa', branchId: 'maison', name: 'Awa Banc', phone: '', city: '', persona: '', since: AUJ, segments: [] },
    { id: 'cl-che', branchId: 'maison', name: 'Chloé Banc', phone: '', city: '', persona: '', since: AUJ, segments: [] },
  ],
  'trone::mnd_appointments': [
    { id: 'rdv-awa', branchId: 'maison', clientId: 'cl-awa', clientName: 'Awa Banc', serviceIds: ['sv-banc'], master: 'Aïcha Banc', date: AUJ, time: '10:00', status: 'confirmé' },
    { id: 'rdv-che', branchId: 'maison', clientId: 'cl-che', clientName: 'Chloé Banc', serviceIds: ['sv-banc'], master: 'Aïcha Banc', date: AUJ, time: '12:00', status: 'confirmé' },
  ],
  'trone::mnd_payment_methods': ['MTN MoMo', 'Espèces', 'Carte', 'Virement bancaire', 'Chèque'],
};
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (location.pathname.endsWith('trone.html') && !sessionStorage.getItem('banc_seme')) { sessionStorage.setItem('banc_seme', '1'); localStorage.setItem('mnd_reset_v5', '1'); for (const [k, v] of Object.entries(${JSON.stringify(SEMENCE)})) localStorage.setItem(k, JSON.stringify(v)); } } catch (e) {}` });

/* Les temps de la fenêtre : [titre, ouvert]. */
const modale = `document.querySelector('.mnd-modal')`;
const tempsVus = () => evalue(`[...(${modale}?.querySelectorAll('section > button[aria-expanded]') ?? [])].map((b) => [b.querySelectorAll('span')[1]?.textContent.trim(), b.getAttribute('aria-expanded')])`);
const resteAEncaisser = () => evalue(`(() => { const b = ${modale}?.querySelector('.trc-enc2__bandeau'); return b ? b.innerText${NET} : ''; })()`);

/* ── A. LA FENÊTRE « ENCAISSER LE RITUEL » ─────────────────────────── */
await cdp('Page.navigate', { url: `${trone}/trone.html#/carnet?q=Awa` });
await attend(2000);
await cdp('Page.reload', { ignoreCache: false });
await attend(7000);
await evalue(`(() => { const b = document.querySelector('.trc-statut'); if (b) b.click(); return !!b; })()`);
await attend(500);
dit('le Carnet ouvre « Encaisser » d Awa', await clique('.trc-menu button', 'Encaisser') && (await attend(1200), !!(await evalue(`!!${modale}`))));
dit('la fenetre s ouvre sur la Gamme, puis le pourboire, comment elle paie, et ensuite',
  JSON.stringify(await tempsVus()) === JSON.stringify([['La Gamme', 'true'], ['Le pourboire', 'false'], ['Comment elle paie', 'false'], ['Et ensuite', 'false']]), JSON.stringify(await tempsVus()));
/* « La Gamme doit être à déplier, pas tous les produits visibles » (3 décembre 2026, l'après-midi). */
const etagere = async () => evalue(`[...(${modale}?.querySelectorAll('[data-enc="etagere"] span') ?? [])].map((s) => s.textContent.trim())`);
dit('l etagere est repliee : aucun produit en vue, « Deplier les 2 produits »', !(await etagere()).includes('Huile du banc') && /Déplier les 2 produits/.test(await texte('.mnd-modal')), JSON.stringify(await etagere()));
const deplie = await clique('.mnd-modal [data-enc="deplier-la-gamme"]', 'La Gamme');
await attend(300);
const vus = (await etagere()) ?? [];
dit('elle se deplie d un toucher : les deux produits se lisent', deplie && ['Huile du banc', 'Brume du banc'].every((x) => vus.includes(x)), JSON.stringify(vus));
dit('le reste a encaisser dit 30 000 F', /30 000 F/.test(await resteAEncaisser()), await resteAEncaisser());
await capture('fenetre-la-gamme-bureau');
await telephone(); await capture('fenetre-la-gamme-telephone'); await bureau();
const plus = await evalue(`(() => { const l = [...(${modale}?.querySelectorAll('[data-enc="etagere"] div') ?? [])].find((d) => d.firstElementChild?.firstElementChild?.textContent.trim() === 'Huile du banc' && d.querySelector('button')); const b = l && [...l.querySelectorAll('button')].find((x) => x.textContent.trim() === '+'); if (b) b.click(); return !!b; })()`);
await attend(500);
dit('un flacon pris monte le reste a encaisser a 39 000 F', plus && /39 000 F/.test(await resteAEncaisser()), await resteAEncaisser());
dit('« Suivant : le pourboire » ouvre le pourboire, seul', await clique('.mnd-modal button', 'Suivant : le pourboire') && (await attend(400),
  JSON.stringify((await tempsVus()).map(([t, o]) => o === 'true' ? t : '').filter(Boolean)) === JSON.stringify(['Le pourboire'])), JSON.stringify(await tempsVus()));
dit('le pourboire d un toucher : 2 000 F', await clique('.mnd-modal [data-enc="pourboires-d-un-toucher"] button', '2 000 F') && (await attend(400), /pourboire 2 000 F/.test(await texte('.mnd-modal'))));
await capture('fenetre-le-pourboire-bureau');
dit('« Suivant : le paiement » ouvre comment elle paie', await clique('.mnd-modal button', 'Suivant : le paiement') && (await attend(400),
  JSON.stringify((await tempsVus()).map(([t, o]) => o === 'true' ? t : '').filter(Boolean)) === JSON.stringify(['Comment elle paie'])));
const bouton = await evalue(`[...(${modale}?.querySelectorAll('button') ?? [])].map((b) => b.textContent${NET}).find((t) => /^Encaisser \\d/.test(t)) ?? ''`);
dit('le bouton dit le rituel et la Gamme', /^Encaisser 30 000 F \+ Gamme 9 000 F/.test(bouton), bouton);
await capture('fenetre-le-paiement-bureau');
dit('le bouton encaisse', await clique('.mnd-modal button', 'Encaisser 30'));
await attend(2500);
const piece = ((await lis('trone::mnd_invoices')) ?? []).find((x) => x.apptId === 'rdv-awa');
const verse = (piece?.payments ?? []).reduce((n, x) => n + (Number(x.amountXof) || 0), 0);
dit('la piece porte la Gamme, le pourboire a part, et 39 000 F recus', (piece?.lines ?? []).some((l) => /Huile du banc/.test(l.label)) && piece?.tipXof === 2000 && verse === 39000,
  JSON.stringify([(piece?.lines ?? []).map((l) => l.label), piece?.tipXof, verse]));

/* ── B. LA VENTE DE LA CAISSE ──────────────────────────────────────── */
await cdp('Page.navigate', { url: `${trone}/trone.html#/caisse?rdv=rdv-che` });
await attend(7500);
const blocs = await evalue(`[...document.querySelectorAll('.trv-vente__blocs .trv-stk-bloc__t')].map((x) => x.textContent.trim())`);
dit('la vente de Chloe : six blocs, la Gamme et le pourboire avant le paiement', JSON.stringify(blocs) === JSON.stringify(['Elle', 'Ce qu’elle prend', 'Les remises', 'La Gamme', 'Le pourboire', 'Le paiement']), JSON.stringify(blocs));
const enVue = (ancre) => evalue(`(() => { const b = document.getElementById(${JSON.stringify(ancre)}); if (!b) return null; const r = b.getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight * 0.6; })()`);
dit('ouverte depuis son rendez-vous, la vente amene la Gamme a l ecran', await enVue('caisse-la-gamme'), String(await enVue('caisse-la-gamme')));
dit('l etagere de la Caisse est repliee : « Toute la Gamme, 2 produits »', !/Brume du banc/.test(await texte('#caisse-la-gamme')) && /Toute la Gamme, 2 produits/i.test(await texte('#caisse-la-gamme')), (await texte('#caisse-la-gamme')).slice(0, 160));
dit('elle se deplie d un toucher : les deux produits', await clique('#caisse-la-gamme [data-caisse="deplier-la-gamme"]', 'Toute la Gamme') && (await attend(400), /Huile du banc.*Brume du banc/.test(await texte('#caisse-la-gamme'))), (await texte('#caisse-la-gamme')).slice(0, 160));
await capture('caisse-la-gamme-bureau');
const ajoute = await evalue(`(() => { const r = [...document.querySelectorAll('#caisse-la-gamme .trv-gamme__produit')].find((x) => x.querySelector('.trv-gamme__nom')?.textContent === 'Brume du banc'); const b = r && [...r.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Ajouter'); if (b) b.click(); return !!b; })()`);
await attend(600);
dit('« Ajouter » met la brume au ticket, et la Gamme le dit', ajoute && (await evalue(`[...document.querySelectorAll('.trv-line')].some((l) => l.textContent.includes('Brume du banc'))`)) && /1 produit · 6 000 F/i.test(await texte('#caisse-la-gamme')), (await texte('#caisse-la-gamme')).slice(0, 80));
dit('« Suivant : le pourboire » mene au pourboire', await clique('#caisse-la-gamme button', 'Suivant : le pourboire') && (await attend(900), await enVue('caisse-le-pourboire')));
dit('le pourboire de la Caisse, d un toucher : 1 000 F', await clique('#caisse-le-pourboire button', '1 000 F') && (await attend(400), /Encaisser 36 000 F \+ pourboire 1 000 F/i.test(await texte('.trv-ticket__pied'))), await texte('.trv-ticket__pied'));
dit('« Le paiement » ne porte plus le pourboire', !(await evalue(`!!document.querySelector('#caisse-le-paiement #caisse-pourboire')`)) && (await evalue(`!!document.querySelector('#caisse-le-pourboire #caisse-pourboire')`)));
await capture('caisse-le-pourboire-bureau');
await telephone(); await evalue(`document.getElementById('caisse-la-gamme')?.scrollIntoView({ block: 'start' }); true`); await capture('caisse-la-gamme-telephone'); await bureau();

/* ── C. LA PAGE « RÉGLER » DE LA CLIENTE ───────────────────────────── */
/* La fonction, jouée dans la page : la note d'Awa, deux produits, un proposé. */
const SERVEUR_JOUE = `(() => {
  const etat = { lignes: [{ label: 'Rituel du banc', montantXof: 30000 }] };
  const produits = [{ id: 'p-huile', nom: 'Huile du banc', xof: 9000 }, { id: 'p-brume', nom: 'Brume du banc', xof: 6000 }];
  const proposes = [{ genre: 'produit', id: 'p-huile', nom: 'Huile du banc', xof: 9000, raison: 'Le produit de votre soin du jour.' }];
  const page = () => { const total = etat.lignes.reduce((n, l) => n + l.montantXof, 0); return { etat: 'a-regler', prenom: 'Awa', maitre: 'Aïcha', jour: '${AUJ}', lignes: etat.lignes, totalXof: total, recuXof: 0, resteXof: total, pourboire: true, reference: 'r-banc', branchId: 'maison' }; };
  window.__appels = [];
  const vraie = window.fetch.bind(window);
  window.fetch = async (url, init) => {
    const u = String(url);
    if (!u.includes('/functions/v1/')) return vraie(url, init);
    const corps = init && init.body ? JSON.parse(init.body) : {};
    window.__appels.push(corps.action || 'get');
    let r = { ok: true };
    if (u.includes('regler-la-seance')) {
      if (corps.action === 'lire') r = { ok: true, page: page() };
      else if (corps.action === 'gamme' && corps.geste === 'lire') r = { ok: true, produits, proposes };
      else if (corps.action === 'gamme' && corps.geste === 'ajouter') { const p = produits.find((x) => x.id === corps.produitId); if (p) etat.lignes.push({ label: p.nom, montantXof: p.xof, produitId: p.id }); }
      else if (corps.action === 'gamme' && corps.geste === 'retirer') etat.lignes = etat.lignes.filter((l) => l.produitId !== corps.produitId);
    } else r = { ouverte: false };
    return new Response(JSON.stringify(r), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
})();`;
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname.endsWith('regler.html')) ${SERVEUR_JOUE}` });
await telephone();
await cdp('Page.navigate', { url: `${regler}/regler.html?r=banc-ordre-de-la-sortie` });
await attend(5000);
const pas = () => evalue(`[...document.querySelectorAll('.rg-pas li')].map((l) => [l.textContent.trim(), l.getAttribute('aria-current') === 'step'])`);
dit('la page s ouvre sur la Gamme : trois ecrans, la Gamme, le merci, Regler', JSON.stringify(await pas()) === JSON.stringify([['1. La Gamme', true], ['2. Le merci', false], ['3. Régler', false]]), JSON.stringify(await pas()));
let t = await texte('main');
dit('la Gamme se lit d abord : « Pour vous, aujourd hui », l huile et sa raison ; le reste replie ; ni merci ni moyens', t.includes('Pour vous, aujourd’hui') && t.includes('Le produit de votre soin du jour.') && !t.includes('Brume du banc')
  && t.includes('Déplier toute la Gamme (1)') && !t.includes('Un merci pour l’équipe ?') && !t.includes('Comment régler'), t.slice(0, 200));
await capture('regler-1-la-gamme');
dit('le reste de la Gamme se deplie d un toucher : la brume', await clique('main button', 'Déplier toute la Gamme') && (await attend(300), (await texte('main')).includes('Brume du banc')));
await capture('regler-1b-la-gamme-depliee');
dit('un toucher met l huile sur sa note : 39 000 F', await clique('main button', 'Huile du banc') && (await attend(900), /Reste à régler 39 000 F/.test(await texte('main'))), (await texte('.rg-lignes')).slice(0, 160));
dit('« Continuer » mene au merci, seul', await clique('main button', 'Continuer') && (await attend(500), (t = await texte('main')), t.includes('Un merci pour l’équipe ?') && !t.includes('Comment régler') && !t.includes('Pour vous, aujourd’hui')), t.slice(0, 160));
await capture('regler-2-le-merci');
dit('2 000 F de merci, et le bouton le dit', await clique('main .rg-puce', '2 000 F') && (await attend(300), /Continuer, avec 2 000 F de merci/.test(await texte('main'))));
dit('« Continuer » mene a Regler : les moyens, le sceau, le merci relu', await clique('main button', 'Continuer, avec') && (await attend(600), (t = await texte('main')),
  t.includes('Comment régler') && t.includes('Votre merci pour l’équipe : 2 000 F') && !t.includes('Un merci pour l’équipe ?')), t.slice(0, 240));
dit('le sceau porte la note et le merci : 41 000 F', /41 000 F/.test(await texte('.rg-sceau') || await texte('main')), (await texte('.rg-sceau')).slice(0, 80));
await capture('regler-3-regler');
dit('« Modifier » rouvre le merci', await clique('main button', 'Modifier') && (await attend(400), (await texte('main')).includes('Un merci pour l’équipe ?')));
dit('un ecran passe se rouvre d un toucher : « 1. La Gamme »', await clique('.rg-pas button', '1. La Gamme') && (await attend(400), (await texte('main')).includes('Pour vous, aujourd’hui')));
dit('aucune erreur dans les pages', erreurs.length === 0, erreurs.slice(0, 3).join(' | ') || 'aucune');

ws.close();
chrome.kill();
serveurTrone.close();
serveurRegler.close();
console.log(ko === 0 ? '\nL ordre de la sortie tient a l ecran : la fenetre, la Caisse, la page Regler.' : `\n${ko} controle(s) en echec.`);
process.exit(ko === 0 ? 0 : 1);
