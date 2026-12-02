/* LA FACTURE DÉPLIÉE, À L'ÉCRAN — `node scripts/banc-de-la-facture-depliee.mjs [dossier construit] [--prouve]`.

   2 décembre 2026 : « La vue calendrier, j'aimerais pouvoir déplier pour voir
   toute la facture » (Yéman).

   Ce banc ouvre le VRAI Trône dans Chrome, connecté comme la direction,
   devant un faux Supabase (port 47125, celui du banc des rendez-vous côte à
   côte : un même Trône construit sert aux deux) ; le carnet, la facture et le
   catalogue viennent du cache du poste. Il vérifie, dans la vue jour :
     - chaque carte porte sa flèche « Déplier la facture », même la carte
       partagée et courte (où elle se touche, sans rien couvrir du nom) ;
     - la flèche d'un rendez-vous facturé ouvre SA facture : ses lignes, la
       remise nommée, le total, ce qui est reçu (avec l'année), le reste, et
       « Encaisser » ; les chiffres se tiennent entre eux ;
     - une facture réglée dit « Réglé » et n'offre pas d'encaisser ;
     - un rendez-vous pas encore facturé ouvre SA note : la prestation, son
       prix, l'acompte vérifié et le reste ;
     - le panneau se voit en entier, dans le calendrier, par-dessus les cartes
       voisines ; il s'ouvre au-dessus quand la journée finit ;
     - toucher le panneau ne prend pas de rendez-vous ; Échap le replie ;
     - aucune erreur dans la page.
   Les clientes, les factures et le catalogue sont inventés.

   Sans dossier, le banc construit le Trône lui-même (sous Node : VITE_BASE
   reste « / »). `--prouve` attend un Trône construit AVANT ce correctif : le
   banc doit y crier (pas de flèche, pas de facture). */
import { createServer } from 'node:http';
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const prouve = process.argv.includes('--prouve');
const PORT = 47125;
let construit = args[0];
let aEffacer = null;
if (!construit) {
  construit = mkdtempSync(path.join(tmpdir(), 'banc-facture-'));
  aEffacer = construit;
  console.log('Construction du Trône (faux Supabase sur le port du banc)…');
  execSync(`npx vite build --outDir "${construit}" --emptyOutDir`, {
    cwd: racine, stdio: 'ignore',
    env: { ...process.env, VITE_APPS: 'trone', VITE_SUPABASE_URL: `http://127.0.0.1:${PORT}`, VITE_SUPABASE_ANON_KEY: 'faux', VITE_ALLOW_OPEN: 'false', VITE_REQUIRE_AUTH: 'true', VITE_BUILD_ID: 'banc' },
  });
}
if (!existsSync(path.join(construit, 'trone.html'))) { console.error(`Pas de Trône construit dans ${construit}.`); process.exit(2); }

/* ── LE FAUX SUPABASE : la porte et la tête ; le reste se tait (503). ── */
const UID = 'u-banc-facture';
const MAINTENANT = Date.now();
const JOUR = 86_400_000;
const isoA = (ms) => new Date(MAINTENANT + ms).toISOString();
const aujourdhui = new Date(MAINTENANT + 3_600_000).toISOString().slice(0, 10);
const repond = (res, code, corps) => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
  res.end(corps === undefined ? '' : JSON.stringify(corps));
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const serveur = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (/^\/(auth|rest|functions|realtime|storage)\//.test(u.pathname)) {
    if (req.method === 'OPTIONS') return repond(res, 204);
    if (u.pathname === '/auth/v1/user') return repond(res, 200, { id: UID, aud: 'authenticated', role: 'authenticated', email: 'banc@exemple.bj', app_metadata: {}, user_metadata: {}, created_at: isoA(-JOUR) });
    if (u.pathname === '/rest/v1/staff' && req.method === 'GET') {
      const tete = { user_id: UID, name: 'Banc', role: 'souverain', rubrics: [] };
      return repond(res, 200, String(req.headers.accept ?? '').includes('vnd.pgrst.object') ? tete : [tete]);
    }
    return repond(res, 503, { message: 'banc : serveur fermé' });
  }
  let f = path.join(construit, decodeURIComponent(u.pathname));
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'trone.html');
  if (!f.startsWith(path.resolve(construit)) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
serveur.on('upgrade', (_req, socket) => socket.destroy());
await new Promise((r) => serveur.listen(PORT, '127.0.0.1', r));

/* ── CHROME ───────────────────────────────────────────────────────────── */
const dbg = 9600 + Math.floor(Math.random() * 150);
const profil = mkdtempSync(path.join(tmpdir(), 'banc-facture-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, `--remote-debugging-port=${dbg}`, 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
for (let i = 0; i < 50 && !cible; i++) { await attend(300); try { cible = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((t) => t.type === 'page'); } catch { /* pas encore */ } }
if (!cible) { console.error('Chrome ne repond pas.'); chrome.kill(); process.exit(2); }
const ws = new WebSocket(cible.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const enVol = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && enVol.has(m.id)) { enVol.get(m.id)(m); enVol.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
});
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enVol.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const jusqua = async (expr, ms) => { const t0 = Date.now(); for (;;) { const v = await evalue(expr); if (v) return Date.now() - t0; if (Date.now() - t0 > ms) return null; await attend(100); } };
await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });

let ko = 0;
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`); };

/* ── LE CARNET DU JOUR, LA FACTURE ET LE CATALOGUE ─────────────────────── */
const CLE = 'sb-127-auth-token';
const le = isoA(-JOUR);
const fiche = (fid, name) => ({ id: fid, branchId: 'maison', name, phone: `+229 01 97 00 00 ${fid.slice(-2)}`, city: '', persona: '', since: '2025-01-10', photo: null, segments: [], priceCoef: 1, loyaltyPoints: 0, diaspora: false });
const LAVAGE = { id: 'svc-banc-lavage', categoryId: 'doto', name: 'Lavage Banc', palier: 'Fondation', priceMode: 'fixe', priceXof: 12000, hidePrice: false, sessions: 1, master: '', durationMin: 60, order: 0, description: '', temps: [] };
const rdv = (rid, clientId, time, dureeMin, master, plus = {}) => ({ id: rid, branchId: 'maison', clientId, serviceIds: ['svc-banc-lavage'], date: aujourdhui, time, status: 'confirmé', master, dureeMin, priceXof: 12000, ...plus });
const RDV = [
  /* Facturé, payé en partie : 10 000 F reçus sur 17 800 F. */
  rdv('r-facture', 'c-01', '10:00', 60, 'Banc A', { status: 'honoré', paidXof: 10000 }),
  /* Pas encore facturé : sa note, 5 000 F d'acompte vérifié. */
  rdv('r-note', 'c-02', '14:00', 60, 'Banc A', { depositXof: 5000, depositConfirmed: true }),
  /* Facturé et réglé. */
  rdv('r-paye', 'c-03', '11:00', 60, 'Banc B', { status: 'honoré', paidXof: 12000 }),
  /* La journée finit : le panneau s'ouvre au-dessus. */
  rdv('r-soir', 'c-04', '18:30', 60, 'Banc B'),
  /* Partagée et courte, dans la dernière colonne. */
  rdv('r-long', 'c-05', '10:00', 140, 'Banc C'),
  rdv('r-court', 'c-06', '10:00', 45, 'Banc C'),
];
const FACTURES = [
  { id: 'inv-banc-1', branchId: 'maison', kind: 'facture', number: 'MND-2026-0991', clientId: 'c-01', date: aujourdhui, apptId: 'r-facture', status: 'envoyée',
    lines: [
      { id: 'l1', label: 'Lavage Banc', qty: 1, unitXof: 12000, discountPct: 10 },
      { id: 'l2', label: 'Huile Banc', qty: 2, unitXof: 4000, discountPct: 0 },
    ],
    globalDiscountPct: 0, globalDiscountXof: 1000, discountLabel: 'Remise famille',
    payments: [{ id: 'p1', date: aujourdhui, time: '11:05', amountXof: 10000, method: 'MTN MoMo', encaissePar: 'Banc' }] },
  { id: 'inv-banc-2', branchId: 'maison', kind: 'facture', number: 'MND-2026-0992', clientId: 'c-03', date: aujourdhui, apptId: 'r-paye', status: 'payée',
    lines: [{ id: 'l3', label: 'Lavage Banc', qty: 1, unitXof: 12000, discountPct: 0 }], globalDiscountPct: 0,
    payments: [{ id: 'p2', date: aujourdhui, time: '12:10', amountXof: 12000, method: 'Espèces' }] },
  /* Un devis du même rendez-vous ne doit jamais se lire comme sa facture. */
  { id: 'dev-banc-1', branchId: 'maison', kind: 'devis', number: 'DEV-2026-0001', clientId: 'c-01', date: aujourdhui, apptId: 'r-facture', status: 'envoyée',
    lines: [{ id: 'l9', label: 'Devis à ne pas montrer', qty: 1, unitXof: 99000, discountPct: 0 }], globalDiscountPct: 0 },
];
const SEMENCE = {
  [CLE]: { access_token: 'faux', refresh_token: 'faux', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(MAINTENANT / 1000) + 3600,
    user: { id: UID, email: 'banc@exemple.bj', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: le } },
  [`mnd_hors_ligne::connexion::${CLE}`]: { uid: UID, le },
  [`mnd_hors_ligne::tete::${CLE}`]: { uid: UID, le, tete: { user_id: UID, name: 'Banc', role: 'souverain', rubrics: [] } },
  'trone::mnd_clients': [fiche('c-01', 'Ama Facture'), fiche('c-02', 'Bella Note'), fiche('c-03', 'Cora Payée'), fiche('c-04', 'Dora Soir'),
    fiche('c-05', 'Ella Longue'), fiche('c-06', 'Joséphine Bancolo')],
  'trone::mnd_appointments': RDV,
  'trone::mnd_invoices': FACTURES,
  'trone::mnd_catalog_services': [LAVAGE],
};
const NOMS = Object.fromEntries(RDV.map((r) => [r.id, SEMENCE['trone::mnd_clients'].find((c) => c.id === r.clientId).name]));

/* Les chiffres d'un texte, espaces fines et insécables retirées entre milliers. */
const chiffres = (t) => String(t ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/(\d) (?=\d{3}\b)/g, '$1');
const carte = (rid) => `[...document.querySelectorAll('[data-daycol] .trc-cal__appt')].find((x) => x.querySelector('.trc-cal__who')?.textContent.trim() === ${JSON.stringify(NOMS[rid])})`;
/* Toucher la flèche d'une carte, comme le doigt : au centre de la flèche. */
const deplie = (rid) => evalue(`(() => { const c = ${carte(rid)}; const f = c?.querySelector('.trc-cal__deplier'); if (!f) return false; c.scrollIntoView({ block: 'center' }); f.click(); return true; })()`);
const panneau = () => evalue(`(() => { const p = document.querySelector('.trc-facture'); if (!p) return null;
  p.scrollIntoView({ block: 'nearest' });
  const r = p.getBoundingClientRect(); const cal = p.closest('.trc-cal')?.getBoundingClientRect();
  const centre = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 40));
  return { texte: p.innerText, h: r.top, b: r.bottom, g: r.left, d: r.right, l: r.width,
    dansLeCalendrier: !!cal && r.left >= cal.left - 1 && r.right <= cal.right + 1 && r.top >= cal.top - 1 && r.bottom <= cal.bottom + 1,
    dessus: !!centre && p.contains(centre), encaisser: !!p.querySelector('.trc-facture__encaisser'),
    carteH: (${'(() => { const c = document.querySelector(".trc-cal__appt.is-facture-ouverte"); return c ? c.getBoundingClientRect().top : null; })()'}) }; })()`);

try {
  await cdp('Page.navigate', { url: `http://127.0.0.1:${PORT}/trone.html` });
  await attend(2500);
  await evalue(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(SEMENCE)})) localStorage.setItem(k, JSON.stringify(v)); location.hash = '#/calendrier'; location.reload(); return true; })()`);
  const ouvert = await jusqua(`document.querySelectorAll('[data-daycol] .trc-cal__appt').length === ${RDV.length}`, 45000);
  dit(`la vue jour s’ouvre, ses ${RDV.length} rendez-vous posés`, ouvert !== null,
    ouvert === null ? `${await evalue(`document.querySelectorAll('[data-daycol] .trc-cal__appt').length`)} carte(s)` : undefined);

  /* ── 1. La flèche, sur chaque carte ── */
  const fleches = await evalue(`[...document.querySelectorAll('[data-daycol] .trc-cal__appt')].filter((c) => c.querySelector('.trc-cal__deplier')).length`);
  dit('chaque carte porte sa flèche « Déplier la facture »', fleches === RDV.length, `${fleches} sur ${RDV.length}`);
  const courte = await evalue(`(() => { const c = ${carte('r-court')}; const f = c?.querySelector('.trc-cal__deplier'); if (!f) return null;
    c.scrollIntoView({ block: 'center' }); const r = f.getBoundingClientRect(); const rc = c.getBoundingClientRect();
    const p = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { touche: !!p && f.contains(p), dedans: r.left >= rc.left - 0.5 && r.right <= rc.right + 0.5 && r.top >= rc.top - 0.5 && r.bottom <= rc.bottom + 0.5, courte: c.classList.contains('trc-cal__appt--courte') }; })()`);
  dit('sur la carte partagée et courte, la flèche se voit et se touche', !!courte && courte.courte && courte.touche && courte.dedans, JSON.stringify(courte));
  /* Le nom reste entier malgré la flèche (neuf points par ligne du nom). */
  const nomEntier = await evalue(`(() => { const c = ${carte('r-court')}; const n = c?.querySelector('.trc-cal__who'); if (!n) return false;
    const rc = c.getBoundingClientRect(); for (const l of n.getClientRects()) { if (l.right > rc.right + 1 || l.bottom > rc.bottom + 1) return false;
      for (let k = 1; k <= 9; k++) { const p = document.elementFromPoint(l.left + (l.width * k) / 10, l.top + l.height / 2); if (!p || !n.contains(p)) return false; } } return true; })()`);
  dit('… et le nom de la carte courte se lit toujours en entier', nomEntier === true);

  /* ── 2. Une facture payée en partie ── */
  const avantDialogues = await evalue(`document.querySelectorAll('[role="dialog"]').length`);
  dit('la flèche du rendez-vous facturé se touche', await deplie('r-facture'));
  await jusqua(`!!document.querySelector('.trc-facture')`, 3000);
  const F = await panneau();
  const tF = chiffres(F?.texte);
  dit('sa facture s’ouvre, à son nom et à son numéro', !!F && tF.includes('Ama Facture') && tF.includes('MND-2026-0991'), F ? tF.slice(0, 120).replace(/\n/g, ' | ') : 'pas de panneau');
  dit('… ses deux lignes, la remise de ligne dite', /Lavage Banc[\s\S]*10800/.test(tF) && /Huile Banc × 2[\s\S]*8000/.test(tF) && /remise − 10 %/.test(tF));
  dit('… la remise nommée de la pièce', /Remise famille[\s\S]*− 1000/.test(tF));
  dit('… le total, ce qui est reçu (avec l’année), le reste', /Total\s*17800/.test(tF) && new RegExp(`${aujourdhui.slice(0, 4)}[^\\n]*11:05[^\\n]*MTN MoMo[^\\n]*par Banc[\\s\\S]*10000`).test(tF) && /Reste à régler\s*7800/.test(tF), tF.replace(/\n/g, ' | ').slice(0, 400));
  dit('… jamais le devis du même rendez-vous', !tF.includes('Devis à ne pas montrer') && !tF.includes('99000'));
  dit('… « Encaisser » pour le reste', F?.encaisser === true);
  dit('… le panneau se voit en entier, dans le calendrier', !!F && F.dansLeCalendrier && F.dessus && F.l >= 300, F ? `${Math.round(F.l)} px, dessus ${F.dessus}` : '');
  dit('… sous sa carte', !!F && F.carteH !== null && F.h > F.carteH);
  /* Toucher le panneau ne prend pas de rendez-vous. */
  await evalue(`(() => { const p = document.querySelector('.trc-facture .trc-facture__lignes'); p?.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; })()`);
  await attend(400);
  const apresDialogues = await evalue(`document.querySelectorAll('[role="dialog"]').length`);
  dit('toucher le panneau ne prend pas de rendez-vous', apresDialogues === avantDialogues && (await evalue(`!!document.querySelector('.trc-facture')`)), `${avantDialogues} → ${apresDialogues} fenêtre(s)`);
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  dit('Échap replie la facture', (await jusqua(`!document.querySelector('.trc-facture')`, 2000)) !== null);

  /* ── 3. Une facture réglée ── */
  await deplie('r-paye');
  await jusqua(`!!document.querySelector('.trc-facture')`, 3000);
  const P = await panneau();
  const tP = chiffres(P?.texte);
  dit('une facture réglée dit « Réglé », sans « Encaisser »', !!P && tP.includes('MND-2026-0992') && /Réglé/.test(tP) && !/Reste à régler/.test(tP) && P.encaisser === false, tP.replace(/\n/g, ' | ').slice(0, 200));
  /* Une seule à la fois : la flèche d'une autre carte remplace la première. */
  await deplie('r-note');
  await jusqua(`!!document.querySelector('.trc-facture') && document.querySelector('.trc-facture').innerText.includes('Bella Note')`, 3000);
  dit('une seule facture ouverte à la fois', (await evalue(`document.querySelectorAll('.trc-facture').length`)) === 1);

  /* ── 4. Pas encore facturé : sa note ── */
  const N = await panneau();
  const tN = chiffres(N?.texte);
  dit('un rendez-vous pas encore facturé ouvre sa note', !!N && /Sa note · pas encore facturée/i.test(tN) && /Lavage Banc[\s\S]*12000/.test(tN), tN.replace(/\n/g, ' | ').slice(0, 200));
  dit('… l’acompte vérifié et le reste', /Acompte vérifié\s*5000/.test(tN) && /Total\s*12000/.test(tN) && /Reste à régler\s*7000/.test(tN));

  /* ── 5. En fin de journée, au-dessus ── */
  await deplie('r-soir');
  await jusqua(`!!document.querySelector('.trc-facture') && document.querySelector('.trc-facture').innerText.includes('Dora Soir')`, 3000);
  const S = await panneau();
  dit('en fin de journée, la facture s’ouvre au-dessus de sa carte, entière', !!S && S.carteH !== null && S.b <= S.carteH + 1 && S.dansLeCalendrier && S.dessus,
    S ? `panneau ${Math.round(S.h)}–${Math.round(S.b)}, carte à ${Math.round(S.carteH ?? -1)}` : '');

  /* ── 6. La dernière colonne : alignée à droite, dans le calendrier ── */
  await deplie('r-court');
  await jusqua(`!!document.querySelector('.trc-facture') && document.querySelector('.trc-facture').innerText.includes('Joséphine Bancolo')`, 3000);
  const D = await panneau();
  dit('dans la dernière colonne, la facture reste dans le calendrier', !!D && D.dansLeCalendrier && D.dessus, D ? `${Math.round(D.g)}–${Math.round(D.d)}` : '');

  const deborde = await evalue('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  dit('la page ne déborde pas', deborde <= 0, `${deborde} px`);
  dit('aucune erreur dans la page', erreurs.length === 0, erreurs.slice(0, 3).join(' | '));
  const photo = process.argv[process.argv.indexOf('--photo') + 1];
  if (process.argv.includes('--photo') && photo) {
    await deplie('r-facture');
    await attend(400);
    const { result } = await cdp('Page.captureScreenshot', { format: 'png' });
    (await import('node:fs')).writeFileSync(photo, Buffer.from(result.data, 'base64'));
    console.log(`Photo : ${photo}`);
  }
} finally {
  ws.close();
  chrome.kill();
  serveur.close();
  await attend(400);
  try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore le profil */ }
  if (aEffacer) try { rmSync(aEffacer, { recursive: true, force: true }); } catch { /* idem */ }
}

if (prouve) {
  console.log(ko > 0 ? `PROUVÉ : le banc crie sur ce Trône (${ko} échec(s)).` : 'NON PROUVÉ : ce Trône passe le banc.');
  process.exit(ko > 0 ? 0 : 1);
}
console.log(ko ? `${ko} échec(s).` : 'La facture se déplie : chaque rendez-vous du jour montre sa facture entière, sans quitter le calendrier.');
process.exit(ko ? 1 : 0);
