/* LES PAIEMENTS EN LIGNE SE POSENT, ÉPROUVÉS —
   `node scripts/verifie-les-paiements-en-ligne-se-posent.mjs [--prouve]`
   (16 décembre 2026, les Portes du paiement, vague A1 : L09 le devis en
   direct, L08 la Boutique).

   ① LES VRAIES FONCTIONS `devis-en-direct` ET `boutique`, rejouées contre
      une base simulée (la porte de la base en mémoire, une-seule-porte.modele,
      pour `range_au_registre`) : la transaction d'un autre devis refusée, une
      transaction déjà inscrite ou déjà portée ailleurs qui ne sert pas deux
      fois, le paiement réussi sans place rangé « à rapprocher », le surplus
      gardé au registre, le paiement court du devis et de la Boutique rangé,
      la lecture qui n'écrit rien, l'écriture sous condition, la place qui
      tient tant qu'un paiement attend ; la relève de chacune (la clé de
      service, l'attente de sa page, le TPE, la marque, la ligne déjà
      couverte, l'essai à blanc, le plafond) ;
   ② LA MIGRATION 0294, JOUÉE dans PGlite (BANC_PGLITE=<dossier qui porte
      node_modules/@electric-sql/pglite> ; sans lui, cette partie SAUTE,
      dite) : rejouable, deux réveils toutes les cinq minutes, chaque appel
      noté avec sa fonction, le guet qui lit chaque réponse, l'oubli des
      vieux appels, rien à l'équipe.
   Les textes viennent du lanceur (PAIEMENTS_TEXTES), les fonctions
   transpilées aussi (PAIEMENTS_DEVIS, PAIEMENTS_BOUTIQUE), avec la panne
   posée en mémoire sous `--prouve`. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { rpcDeLaPorte, type BaseSimulee } from './une-seule-porte.modele';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEXTES: Record<string, string> = JSON.parse(readFileSync(process.env.PAIEMENTS_TEXTES as string, 'utf8'));
const lis = (f: string): string => {
  const t = TEXTES[f];
  if (t === undefined) throw new Error(`texte absent du lanceur : ${f}`);
  return t.replace(/\r\n/g, '\n');
};

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};

/* ══ ① LES VRAIES FONCTIONS, CONTRE UNE BASE SIMULÉE ═══════════════════ */
type Row = { id?: string; branch_id?: string | null; data?: Any; updated_at?: string; [k: string]: unknown };
const db: BaseSimulee = {};
let tic = 0;
/* Une écriture du Trône qui passe entre la lecture et l'écriture d'une fonction (une fois). */
let avantLEcriture: (() => void) | null = null;
const litCol = (r: Row, col: string): unknown => {
  if (!col.startsWith('data')) return r[col];
  let x: Any = r.data;
  for (const p of col.replace(/^data/, '').split(/->>?/).filter(Boolean)) x = x?.[p];
  return x;
};
/* `@>` de jsonb : un objet contient les clés voulues, un tableau contient chaque élément voulu, un scalaire est égal. */
const contient = (a: Any, b: Any): boolean => {
  if (b === null || typeof b !== 'object') return a === b;
  if (Array.isArray(b)) return Array.isArray(a) && b.every((x) => a.some((y: Any) => contient(y, x)));
  return !!a && typeof a === 'object' && !Array.isArray(a) && Object.entries(b).every(([k, v]) => contient(a[k], v));
};
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  mode: 'select' | 'insert' | 'update' = 'select';
  valeur: Any = null; lim = Infinity; seul = false; compte = false; rend = false;
  constructor(public table: string) {}
  select(_c?: string, o?: { count?: string; head?: boolean }) { if (this.mode !== 'select') this.rend = true; if (o?.count) this.compte = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') === String(v)); return this; }
  gte(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') >= String(v)); return this; }
  in(c: string, vs: unknown[]) { this.filtres.push((r) => vs.map(String).includes(String(litCol(r, c) ?? ''))); return this; }
  like(c: string, motif: string) { const re = new RegExp(`^${motif.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`); this.filtres.push((r) => re.test(String(litCol(r, c) ?? ''))); return this; }
  contains(c: string, motif: unknown) { this.filtres.push((r) => contient(litCol(r, c), motif)); return this; }
  order() { return this; }
  range() { return this; }
  limit(k: number) { this.lim = k; return this; }
  maybeSingle() { this.seul = true; return this; }
  insert(row: Row) { this.mode = 'insert'; this.valeur = row; return this; }
  update(o: Any) { this.mode = 'update'; this.valeur = o; return this; }
  upsert(o: Any) { this.mode = 'insert'; this.valeur = o; return this; }
  then(ok: (x: Any) => Any, ko2?: (e: Any) => Any) { return Promise.resolve(this.fais()).then(ok, ko2); }
  fais(): Any {
    const t = (db[this.table] ??= []);
    if (this.mode === 'insert') {
      const row = { ...structuredClone(this.valeur), updated_at: `t${String(++tic).padStart(6, '0')}` };
      if (row.id !== undefined && t.some((r) => r.id === row.id)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
      t.push(row);
      return { data: this.rend ? [{ id: row.id }] : null, error: null };
    }
    if (this.mode === 'update' && this.table === 'invoices' && avantLEcriture) { const f = avantLEcriture; avantLEcriture = null; f(); }
    const lus = t.filter((r) => this.filtres.every((f) => f(r)));
    if (this.mode === 'update') {
      for (const r of lus) { Object.assign(r, structuredClone(this.valeur)); r.updated_at = `t${String(++tic).padStart(6, '0')}`; }
      return { data: this.rend ? lus.map((r) => ({ id: r.id })) : null, error: null };
    }
    if (this.compte) return { count: lus.length, error: null };
    const data = structuredClone(lus.slice(0, this.lim));
    return { data: this.seul ? (data[0] ?? null) : data, error: null };
  }
}
const porte = rpcDeLaPorte(db, () => new Date().toISOString());
const admin = { from: (t: string) => new Requete(t), rpc: (nom: string, a: Record<string, unknown>) => porte(nom, a), auth: { getUser: async () => ({ data: null }) } };
const transactions: Record<string, { status: string; amount: number; fees: number; source: string }> = {};
const env: Record<string, string> = {
  SUPABASE_URL: 'http://base', SERVICE_KEY: 'cle-b', CLE_SERVICE: 'cle-a', SUPABASE_SERVICE_ROLE_KEY: 'cle-c',
  KKIAPAY_PUBLIC_KEY: 'pk', KKIAPAY_PRIVATE_KEY: 'pv', KKIAPAY_SECRET_KEY: 'sk',
};
const pousses: Any[] = [];
const fauxFetch = async (url: string, init?: { body?: string }) => {
  if (String(url).includes('/functions/v1/push-notify')) { pousses.push(JSON.parse(init?.body ?? '{}')); return new Response('{"sent":0}', { status: 200 }); }
  if (!String(url).includes('/api/v1/transactions/status')) return new Response('', { status: 404 });
  const t = transactions[JSON.parse(init?.body ?? '{}').transactionId];
  return t ? new Response(JSON.stringify(t), { status: 200 }) : new Response('{}', { status: 404 });
};
/* Le journal des fonctions, gardé (une clé refusée s'y dit en longueurs seules). */
const journal: unknown[][] = [];
console.error = (...a: unknown[]) => { journal.push(a); };
const charge = (fichier: string): ((req: Request) => Promise<Response>) => {
  let h: ((req: Request) => Promise<Response>) | null = null;
  const module = { exports: {} as Record<string, unknown> };
  new Function('createClient', 'Deno', 'fetch', 'module', 'exports', readFileSync(fichier, 'utf8'))(
    () => admin, { env: { get: (k: string) => env[k] }, serve: (x: typeof h) => { h = x; } }, fauxFetch, module, module.exports,
  );
  if (!h) throw new Error(`la fonction ne sert rien : ${fichier}`);
  return h;
};
const DEVIS = charge(process.env.PAIEMENTS_DEVIS as string);
const BOUTIQUE = charge(process.env.PAIEMENTS_BOUTIQUE as string);
let ip = 0;
const appelle = async (fn: (req: Request) => Promise<Response>, corps?: Record<string, unknown>, entetes: Record<string, string> = {}) => {
  const r = await fn(new Request('http://f/x', corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': `9.9.${++ip % 250}.${1 + (ip % 200)}`, ...entetes } } : { method: 'GET' }));
  const texte = await r.text();
  let c: Any = texte;
  try { c = JSON.parse(texte); } catch { /* texte brut */ }
  return { status: r.status, corps: c };
};
const releve = (fn: (req: Request) => Promise<Response>, cle = 'cle-a', plus: Record<string, unknown> = {}) =>
  appelle(fn, { action: 'poser-le-registre', source: 'cron', ...plus }, cle ? { authorization: `Bearer ${cle}` } : {});
const compte = (c: Any) => [c.vues, c.posees, c.rangees, c.marquees, c.ignorees, c.erreurs];

const MIN = 60_000;
const HEURE = 60 * MIN;
const ilYA = (ms: number) => new Date(Date.now() - ms).toISOString();
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const jeton = (i: number) => `abcdefghjkmn${ALPHABET[Math.floor(i / ALPHABET.length) % ALPHABET.length]}${ALPHABET[i % ALPHABET.length]}`;
/* Un devis en direct : 30 000 F, acompte 30 % (9 000 F), accepté, sa place choisie il y a une heure. */
const devis = (id: string, i: number, lien: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): Row => ({
  id, branch_id: 'b1', updated_at: 't000000', data: {
    id, kind: 'devis', status: 'confirmé', clientId: 'c1', clientName: 'Cliente A', number: `DV-${id}`,
    lines: [{ label: 'Modele', qty: 1, unitXof: 30000, discountPct: 0 }], globalDiscountPct: 0, globalDiscountXof: 0, payments: [],
    devisDuFauteuil: { modeles: [{ id: 'm1', nom: 'Modele', xof: 30000, dureeMin: 120 }], options: [], acomptePct: 30, places: [{ jour: '2026-12-20', heure: '10:00' }, { jour: '2026-12-21', heure: '11:00' }] },
    lienDuDevis: { jeton: jeton(i), creeLe: ilYA(3 * HEURE), ouvertLe: ilYA(3 * HEURE), valideLe: ilYA(2 * HEURE), accepteLe: ilYA(2 * HEURE), place: { jour: '2026-12-20', heure: '10:00' }, placeLe: ilYA(HEURE), ...lien },
    ...extra,
  },
});
/* Une commande de la Boutique : deux flacons à 6 000 F. */
const commande = (id: string, extra: Record<string, unknown> = {}): Row => ({
  id, branch_id: 'b1', updated_at: 't000000', data: {
    id, branchId: 'b1', kind: 'devis', number: `CMD-2026-${id}`, status: 'envoyée', clientId: 'c1', clientName: 'Cliente A',
    lines: [{ id: 'l1', label: 'Huile', qty: 2, unitXof: 6000, discountPct: 0, produitId: 'p1' }], globalDiscountPct: 0, payments: [],
    boutique: { origine: 'site', remise: 'retrait', paiement: 'kkiapay', totalXof: 12000, creeLe: 'x', etat: 'a-preparer' }, ...extra,
  },
});
const registre = (id: string, reference: string, montant: number, age: number, extra: Record<string, unknown> = {}): Row => ({
  id, branch_id: 'b1', updated_at: ilYA(age), data: {
    id, branchId: 'b1', provider: 'kkiapay', amountXof: montant, feesXof: Math.round(montant * 0.015), method: 'MTN_BENIN',
    partnerId: reference, clientId: 'c1', status: 'success', at: ilYA(age), ...extra,
  },
});
const paye = (tx: string, montant: number) => { transactions[tx] = { status: 'SUCCESS', amount: montant, fees: Math.round(montant * 0.015), source: 'MTN_BENIN' }; };
const remplis = (o: { pieces?: Row[]; payments?: Row[]; rdvs?: Row[] } = {}) => {
  db.invoices = structuredClone(o.pieces ?? [devis('p1', 1)]);
  db.payments = structuredClone(o.payments ?? []);
  db.appointments = structuredClone(o.rdvs ?? []);
  db.catalog_products = [{ id: 'p1', data: { name: 'Huile', priceXof: 6000, stock: 5 } }];
  db.edge_rate_limits = []; db.documents = []; db.clients = [];
  avantLEcriture = null; journal.length = 0; pousses.length = 0;
};
const de = (t: string, id: string): Any => (db[t] ?? []).find((r) => r.id === id)?.data;
const versements = (id: string) => (de('invoices', id)?.payments ?? []).map((v: Any) => `${v.id}:${v.amountXof}`);
const aRanger = (tx: string) => [de('payments', tx)?.partnerId ?? null, de('payments', tx)?.aRapprocher ?? null, de('payments', tx)?.aRapprocherXof ?? null];
const marque = (tx: string) => [!!String(de('payments', tx)?.poseLe ?? ''), de('payments', tx)?.posePar ?? null, de('payments', tx)?.rangee ?? null];
const photo = (...tables: string[]) => JSON.stringify(Object.fromEntries((tables.length ? tables : ['invoices', 'payments', 'appointments']).map((t) => [t, db[t]])));
const payer = (i: number, tx: string) => appelle(DEVIS, { action: 'payer', jeton: jeton(i), transactionId: tx });

const vDevis = await appelle(DEVIS);
const vBoutique = await appelle(BOUTIQUE);
dit('V0 les deux fonctions disent leur version (2026-12-16-a)', [200, true, 200, '2026-12-16-a'],
  [vDevis.status, String(vDevis.corps.version ?? '').startsWith('2026-12-16-a'), vBoutique.status, vBoutique.corps.version]);

/* ── LE DEVIS : LA PAGE PAIE ──────────────────────────────────────────── */
/* D1 · La transaction d'un autre devis, déjà au registre sous sa référence. */
remplis({ pieces: [devis('p1', 1), devis('p2', 2)], payments: [registre('txA', 'dev-p2', 9000, 3 * MIN)] });
paye('txA', 9000);
const avantD1 = photo('invoices');
const d1 = await payer(1, 'txA');
dit('D1 la transaction d un autre devis (au registre sous dev-p2) : refusee, rien sur la piece, sa ligne intacte',
  [409, 'transaction_deja_utilisee', true, 'dev-p2', null], [d1.status, d1.corps.error, photo('invoices') === avantD1, de('payments', 'txA').partnerId, de('payments', 'txA').aRapprocher ?? null]);

/* D1b · Portée par une autre pièce (son versement), jamais inscrite : refusée avant le registre. */
remplis({ pieces: [devis('p1', 1), { id: 'f9', branch_id: 'b1', updated_at: 't0', data: { id: 'f9', kind: 'facture', payments: [{ id: 'kkia-txB', amountXof: 5000 }] } }] });
paye('txB', 9000);
const d1b = await payer(1, 'txB');
dit('D1b une transaction deja portee par une autre piece (kkia-txB) : refusee, ni inscrite au registre, ni posee',
  [409, 'transaction_deja_utilisee', null, []], [d1b.status, d1b.corps.error, de('payments', 'txB') ?? null, versements('p1')]);

/* D1c · Tapée au comptoir comme la référence d'un TPE (rcp_…) sur une autre pièce. */
remplis({ pieces: [devis('p1', 1), { id: 'f8', branch_id: 'b1', updated_at: 't0', data: { id: 'f8', kind: 'facture', payments: [{ id: 'esp-1', amountXof: 9000, trace: { kkiapay: { ref: 'rcp_txC' } } }] } }] });
paye('txC', 9000);
const d1c = await payer(1, 'txC');
dit('D1c la reference d un TPE tapee sur une autre piece (rcp_txC pour txC) : refusee, rien inscrit, rien pose',
  [409, 'transaction_deja_utilisee', null, []], [d1c.status, d1c.corps.error, de('payments', 'txC') ?? null, versements('p1')]);

/* D2 · Une transaction posée ne sert pas deux fois. */
remplis({ pieces: [devis('p1', 1), devis('p2', 2)] });
paye('tx2', 9000);
const d2a = await payer(1, 'tx2');
const d2b = await payer(2, 'tx2');
const d2c = await payer(1, 'tx2');
dit('D2 posee sur p1 ; la meme transaction sur p2 : refusee ; rejouee sur p1 : « deja », rien ne se double',
  [200, 9000, 409, 'transaction_deja_utilisee', [], 200, true, ['kkia-tx2:9000'], 'dev-p1'],
  [d2a.status, d2a.corps.paiementXof, d2b.status, d2b.corps.error, versements('p2'), d2c.status, d2c.corps.deja, versements('p1'), de('payments', 'tx2').partnerId]);

/* D3 · Un paiement réussi sans place : au registre, « à rapprocher », la pièce intacte. */
const sansPlace = devis('p1', 1, { place: undefined, placeLe: undefined }, { status: 'acceptée' });
remplis({ pieces: [sansPlace] });
paye('tx3', 9000);
const avantD3 = photo('invoices');
const d3 = await payer(1, 'tx3');
dit('D3 un paiement reussi sur un devis sans place : 409 « paiement_a_ranger », inscrit sous dev-p1, tout rapproche (devis_sans_place), la piece intacte',
  [409, 'paiement_a_ranger', ['dev-p1', 'devis_sans_place', 9000], true], [d3.status, d3.corps.error, aRanger('tx3'), photo('invoices') === avantD3]);
remplis({ pieces: [devis('p1', 1, { placeLe: ilYA(25 * HEURE) })] });
paye('tx3b', 9000);
const avantD3b = photo('invoices');
const d3b = await payer(1, 'tx3b');
dit('D3b la place tombee (25 h) avant l arrivee de l argent : rangee (devis_sans_place), la place pas effacee, rien d ecrit',
  [409, ['dev-p1', 'devis_sans_place', 9000], true, '2026-12-20'], [d3b.status, aRanger('tx3b'), photo('invoices') === avantD3b, de('invoices', 'p1').lienDuDevis.place?.jour]);
remplis({ pieces: [devis('p1', 1, { accepteLe: undefined, place: undefined, placeLe: undefined }, { status: 'envoyée' })] });
paye('tx3c', 9000);
const d3c = await payer(1, 'tx3c');
dit('D3c un devis pas encore accepte : l argent rangé, jamais perdu', [409, ['dev-p1', 'devis_sans_place', 9000], []], [d3c.status, aRanger('tx3c'), versements('p1')]);

/* D4 · Le surplus reste au registre ; l'acompte prend ce qui est attendu. */
remplis();
paye('tx4', 10000);
const d4 = await payer(1, 'tx4');
const p4 = de('invoices', 'p1');
dit('D4 10 000 pour un acompte de 9 000 : la piece recoit 9 000, la place confirmee, le surplus 1 000 au registre (trop_percu)',
  [200, 9000, 1000, ['kkia-tx4:9000'], 'confirmé', { montantXof: 9000, moyen: 'en-ligne', transactionId: 'tx4' }, ['dev-p1', 'trop_percu', 1000], 'place'],
  [d4.status, d4.corps.paiementXof, d4.corps.surplusXof, versements('p1'), p4.status,
    { montantXof: p4.lienDuDevis.paiement?.montantXof, moyen: p4.lienDuDevis.paiement?.moyen, transactionId: p4.lienDuDevis.paiement?.transactionId }, aRanger('tx4'), d4.corps.page?.etat]);
dit('D4b la trace du reglement pour le Trone (annonce, recu) et l equipe prevenue une fois',
  [[{ id: 'kkia-tx4', transactionId: 'tx4', montantXof: 9000, pourboireXof: 0 }], 1, 'staff', true],
  [(p4.reglementsEnLigne ?? []).map((t: Any) => ({ id: t.id, transactionId: t.transactionId, montantXof: t.montantXof, pourboireXof: t.pourboireXof })),
    pousses.length, pousses[0]?.mode, String(pousses[0]?.body ?? '').includes('9')]);

/* D5 · Plus court que l'acompte : rangé, pas posé. */
remplis();
paye('tx5', 5000);
const avantD5 = photo('invoices');
const d5 = await payer(1, 'tx5');
dit('D5 5 000 pour 9 000 : 402 « montant », l argent au registre (sous_paye 5 000), la piece intacte',
  [402, 'montant', 9000, ['dev-p1', 'sous_paye', 5000], true], [d5.status, d5.corps.error, d5.corps.attendu, aRanger('tx5'), photo('invoices') === avantD5]);

/* D6 · L'écriture sous condition : le Trône écrit entre la lecture et l'écriture. */
remplis();
paye('tx6', 9000);
avantLEcriture = () => { const r = db.invoices!.find((x) => x.id === 'p1')!; r.data = { ...r.data, noteDuTrone: 'ecrite au Trone' }; r.updated_at = 't999999'; };
const d6 = await payer(1, 'tx6');
dit('D6 une ecriture du Trone passee entre la lecture et l ecriture : rien d ecrase, l acompte pose sur la piece relue',
  [200, 'ecrite au Trone', ['kkia-tx6:9000']], [d6.status, de('invoices', 'p1').noteDuTrone, versements('p1')]);

/* D7 · Un devis déjà réglé en ligne par une autre transaction : le second paiement est rangé, jamais posé. */
remplis({ pieces: [devis('p1', 1, { paiement: { le: ilYA(30 * MIN), montantXof: 9000, moyen: 'en-ligne', transactionId: 'txOld' } }, { payments: [{ id: 'kkia-txOld', amountXof: 9000 }] })] });
paye('tx7', 9000);
const d7 = await payer(1, 'tx7');
dit('D7 un devis deja regle en ligne : le second paiement rangé (devis_deja_regle), rien de plus sur la piece',
  [409, 'paiement_a_ranger', ['dev-p1', 'devis_deja_regle', 9000], ['kkia-txOld:9000']], [d7.status, d7.corps.error, aRanger('tx7'), versements('p1')]);

/* ── LE DEVIS : LA LECTURE N'ÉCRIT RIEN ─────────────────────────────── */
remplis({ pieces: [devis('p1', 1, { placeLe: ilYA(25 * HEURE) })] });
const avantL1 = photo();
const l1 = await appelle(DEVIS, { action: 'lire', jeton: jeton(1) });
dit('L1 la place tombee (25 h), lue : la page la dit tombee (« accepte »), RIEN n est ecrit (ni la place effacee, ni l etat)',
  [200, 'accepte', true], [l1.status, l1.corps.page?.etat, photo() === avantL1]);
remplis({ pieces: [devis('p1', 1, { ouvertLe: undefined })] });
const sansOuverture = JSON.parse(JSON.stringify(de('invoices', 'p1')));
await appelle(DEVIS, { action: 'lire', jeton: jeton(1) });
const apresL2 = JSON.parse(JSON.stringify(de('invoices', 'p1')));
const ouvert = apresL2.lienDuDevis.ouvertLe;
delete apresL2.lienDuDevis.ouvertLe;
const avantL2b = photo();
await appelle(DEVIS, { action: 'lire', jeton: jeton(1) });
dit('L2 la premiere ouverture : sa seule marque (ouvertLe), rien d autre ; la lecture suivante n ecrit rien',
  [true, true, true], [!!ouvert, JSON.stringify(apresL2) === JSON.stringify(sansOuverture), photo() === avantL2b]);
remplis({ payments: [registre('txL', 'dev-p1', 9000, MIN)] });
const avantL3 = photo();
const l3 = await appelle(DEVIS, { action: 'lire', jeton: jeton(1) });
dit('L3 un paiement qui attend au registre (sa page fermee trop tot) : la page dit la place reglee, sans rien ecrire',
  ['place', true], [l3.corps.page?.etat, photo() === avantL3]);

/* ── LE DEVIS : LA PLACE ──────────────────────────────────────────────── */
remplis({ pieces: [devis('p1', 1, { placeLe: ilYA(25 * HEURE) })] });
const c1 = await appelle(DEVIS, { action: 'confirmer', jeton: jeton(1), jour: '2026-12-21', heure: '11:00' });
const lienC1 = de('invoices', 'p1').lienDuDevis;
dit('C1 une place tombee se remplace au « Oui, je confirme ma place » suivant (la lecture ne l efface plus)',
  [200, { jour: '2026-12-21', heure: '11:00' }, true, true], [c1.status, lienC1.place, !!lienC1.libereLe, Date.now() - Date.parse(lienC1.placeLe) < MIN]);
remplis({ pieces: [devis('p1', 1, { placeLe: ilYA(25 * HEURE) })], payments: [registre('txW', 'dev-p1', 5000, MIN)] });
const avantC2 = photo('invoices');
const c2 = await appelle(DEVIS, { action: 'confirmer', jeton: jeton(1), jour: '2026-12-21', heure: '11:00' });
dit('C2 un paiement de son devis attend au registre : la place tient, rien ne se choisit par-dessus', [200, true, true], [c2.status, c2.corps.deja, photo('invoices') === avantC2]);
remplis({ pieces: [devis('p1', 1, { placeLe: ilYA(25 * HEURE) })] });
const avantC3 = photo('invoices');
const c3 = await appelle(DEVIS, { action: 'accueil', jeton: jeton(1) });
dit('C3 « je regle a l accueil » sur une place tombee : refuse, rien d ecrit', [409, 'pas_place', true], [c3.status, c3.corps.error, photo('invoices') === avantC3]);

/* ── LE DEVIS : LA RELÈVE ─────────────────────────────────────────────── */
remplis({ payments: [registre('txR', 'dev-p1', 9000, 5 * MIN)] });
const avantR0 = photo();
const sansCle = await releve(DEVIS, '');
const mauvaise = await releve(DEVIS, 'cle-d-un-autre');
const traces = JSON.stringify(journal);
dit('R0 la releve sans la cle, ou avec une autre : 401 « reserve », rien ne bouge ; le refus au journal, en longueurs seules',
  [401, 'reserve', 401, true, true, false, false],
  [sansCle.status, sansCle.corps.error, mauvaise.status, photo() === avantR0, traces.includes('devis-en-direct : cl') && traces.includes('attendueLg'), traces.includes('cle-a'), traces.includes('cle-d-un-autre')]);
const parCle: number[] = [];
for (const k of ['cle-a', 'cle-b', 'cle-c']) { remplis(); parCle.push((await releve(DEVIS, k)).status); }
dit('R0b la cle de la base passe : CLE_SERVICE, puis SERVICE_KEY, puis SUPABASE_SERVICE_ROLE_KEY', [200, 200, 200], parCle);

remplis({ payments: [registre('txR', 'dev-p1', 9000, 5 * MIN)] });
const r1 = await releve(DEVIS);
dit('R1 un dev- inscrit par le filet de KkiaPay (sa page fermee) : la releve le pose sur son devis, marque la ligne, previent l equipe',
  [200, [1, 1, 0, 0, 0, 0], ['kkia-txR:9000'], 'en-ligne', [true, 'releve', null], 1], [r1.status, compte(r1.corps), versements('p1'), de('invoices', 'p1').lienDuDevis.paiement?.moyen, marque('txR'), pousses.length]);
const avantR1b = photo();
const r1b = await releve(DEVIS);
dit('R1b le passage suivant : rien a voir, rien ne bouge', [[0, 0, 0, 0, 0, 0], true], [compte(r1b.corps), photo() === avantR1b]);

remplis({ payments: [registre('txJ', 'dev-p1', 9000, 100_000), registre('txT', 'dev-p1', 9000, 5 * MIN, { origine: 'tpe' }), registre('txV', 'dev-p1', 9000, 25 * HEURE)] });
/* La ligne d'un jour, retouchée depuis (une écriture récente) : la lecture la ramène, la règle l'écarte. */
db.payments!.find((r) => r.id === 'txV')!.updated_at = ilYA(MIN);
const avantR2 = photo();
const r2 = await releve(DEVIS);
dit('R2 jamais : un paiement de cent secondes (sa page a sa chance), le TPE, un paiement de plus d un jour', [[0, 0, 0, 0, 0, 0], true], [compte(r2.corps), photo() === avantR2]);

remplis();
paye('txP', 9000);
await payer(1, 'txP');
const vieillit = (tx: string) => { const r = db.payments!.find((x) => x.id === tx); if (r?.data) r.data.at = ilYA(5 * MIN); };
vieillit('txP');
const avantR3 = photo('invoices');
const r3 = await releve(DEVIS);
dit('R3 pose par sa page : la releve ne le reprend pas, elle le marque seulement', [[0, 0, 0, 1, 0, 0], true, [true, 'releve', null]], [compte(r3.corps), photo('invoices') === avantR3, marque('txP')]);

remplis({ pieces: [sansPlace], payments: [registre('txS', 'dev-p1', 9000, 5 * MIN)] });
const r4 = await releve(DEVIS);
dit('R4 un dev- sans place : la releve le range (devis_sans_place) et le marque « rangee » ; rien sur la piece',
  [[1, 0, 1, 0, 0, 0], ['dev-p1', 'devis_sans_place', 9000], [true, 'releve', true], []], [compte(r4.corps), aRanger('txS'), marque('txS'), versements('p1')]);

remplis({ pieces: [devis('p1', 1, { placeLe: ilYA(24 * HEURE + MIN) })], payments: [registre('txQ', 'dev-p1', 9000, 5 * MIN)] });
const r7 = await releve(DEVIS);
dit('R7 la place se juge a l arrivee de l argent : tenue quand il est arrive, tombee depuis, l acompte se pose',
  [[1, 1, 0, 0, 0, 0], ['kkia-txQ:9000'], 'en-ligne'], [compte(r7.corps), versements('p1'), de('invoices', 'p1').lienDuDevis.paiement?.moyen]);

remplis({ pieces: [devis('p1', 1), { id: 'f9', branch_id: 'b1', updated_at: 't0', data: { id: 'f9', kind: 'facture', payments: [{ id: 'kkia-txX', amountXof: 9000 }] } }], payments: [registre('txX', 'dev-p1', 9000, 5 * MIN)] });
const r8 = await releve(DEVIS);
dit('R8 une ligne dont la transaction est portee par une autre piece : laissee (ignoree), ni posee ni marquee',
  [[1, 0, 0, 0, 1, 0], [false, null, null], []], [compte(r8.corps), marque('txX'), versements('p1')]);

remplis({ payments: [registre('txB2', 'dev-p1', 9000, 5 * MIN)] });
const avantR5 = photo();
const r5 = await releve(DEVIS, 'cle-a', { aBlanc: true });
dit('R5 a blanc : elle dit ce qu elle poserait, sans rien poser', [true, 1, true], [r5.corps.aBlanc, r5.corps.vues, photo() === avantR5]);

remplis({
  pieces: Array.from({ length: 22 }, (_, i) => devis(`q${String(i).padStart(2, '0')}`, 40 + i)),
  payments: Array.from({ length: 22 }, (_, i) => registre(`tq${String(i).padStart(2, '0')}`, `dev-q${String(i).padStart(2, '0')}`, 9000, (3 + i) * MIN)),
});
const r6 = await releve(DEVIS);
const posees6 = Array.from({ length: 22 }, (_, i) => `q${String(i).padStart(2, '0')}`).filter((id) => versements(id).length > 0);
const r6b = await releve(DEVIS);
dit('R6 vingt par passage, les plus recentes d abord ; le reste au passage suivant',
  [[20, 20], ['q20', 'q21'], [2, 2]], [[r6.corps.vues, r6.corps.posees], Array.from({ length: 22 }, (_, i) => `q${String(i).padStart(2, '0')}`).filter((id) => !posees6.includes(id)), [r6b.corps.vues, r6b.corps.posees]]);

/* ── LA BOUTIQUE ──────────────────────────────────────────────────────── */
const regler = (id: string, tx: string) => appelle(BOUTIQUE, { action: 'regler', commandeId: id, transactionId: tx });
remplis({ pieces: [commande('o1')] });
paye('tb1', 12000);
const b1 = await regler('o1', 'tb1');
dit('B1 la page regle la commande : inscrite sous cmd-o1, posee, la commande payee',
  [200, 12000, ['kkia-tb1:12000'], 'payée', 'cmd-o1', null], [b1.status, b1.corps.payeXof, versements('o1'), de('invoices', 'o1').status, de('payments', 'tb1').partnerId, de('payments', 'tb1').aRapprocher ?? null]);

remplis({ pieces: [commande('o1')] });
paye('tb2', 5000);
const avantB2 = photo('invoices');
const b2 = await regler('o1', 'tb2');
dit('B2 un paiement court de la Boutique : 402 « montant », MAIS inscrit au registre et range (sous_paye 5 000), la commande intacte',
  [402, 'montant', 12000, ['cmd-o1', 'sous_paye', 5000], true], [b2.status, b2.corps.error, b2.corps.attenduXof, aRanger('tb2'), photo('invoices') === avantB2]);
vieillit('tb2');
const b2r = await releve(BOUTIQUE);
dit('B2b la releve le marque « rangee » sans rien poser', [[0, 0, 0, 1, 0, 0], [true, 'releve', true], []], [compte(b2r.corps), marque('tb2'), versements('o1')]);

remplis({ pieces: [commande('o1', { payments: [{ id: 'esp-1', amountXof: 12000 }], status: 'payée' })] });
paye('tb3', 12000);
const b3 = await regler('o1', 'tb3');
dit('B3 une commande deja reglee : 409 « deja_reglee », l argent rangé (commande_deja_reglee), rien de pose', [409, 'deja_reglee', ['cmd-o1', 'commande_deja_reglee', 12000], ['esp-1:12000']],
  [b3.status, b3.corps.error, aRanger('tb3'), versements('o1')]);

remplis({ pieces: [commande('o1')], payments: [registre('tb4', 'reg-r1', 12000, 3 * MIN)] });
paye('tb4', 12000);
const b4 = await regler('o1', 'tb4');
dit('B4 la transaction d une autre reference (reg-r1) : refusee, rien pose', [409, 'transaction_deja_utilisee', []], [b4.status, b4.corps.error, versements('o1')]);

remplis({ pieces: [commande('o1')] });
paye('tb5', 12000);
avantLEcriture = () => { const r = db.invoices!.find((x) => x.id === 'o1')!; r.data = { ...r.data, boutique: { ...r.data.boutique, etat: 'preparee' } }; r.updated_at = 't999999'; };
const b5 = await regler('o1', 'tb5');
dit('B5 une ecriture du Trone passee entre la lecture et l ecriture : rien d ecrase, le paiement pose sur la commande relue',
  [200, 'preparee', ['kkia-tb5:12000'], 'payée'], [b5.status, de('invoices', 'o1').boutique.etat, versements('o1'), de('invoices', 'o1').status]);

remplis({ pieces: [commande('o1'), { id: 'f9', branch_id: 'b1', updated_at: 't0', data: { id: 'f9', kind: 'facture', payments: [{ id: 'kkia-tb9', amountXof: 12000 }] } }] });
paye('tb9', 12000);
const b9 = await regler('o1', 'tb9');
dit('B9 une transaction deja portee par une autre piece : refusee, ni inscrite, ni posee', [409, 'transaction_deja_utilisee', null, []],
  [b9.status, b9.corps.error, de('payments', 'tb9') ?? null, versements('o1')]);

remplis({ pieces: [commande('o1')], payments: [registre('tb6', 'cmd-o1', 12000, 5 * MIN)] });
const avantB6 = photo();
const b6sans = await releve(BOUTIQUE, '');
const tracesB = JSON.stringify(journal);
dit('B6 la releve de la Boutique sans la cle : 401 « reserve », rien ne bouge, le refus au journal a son nom',
  [401, 'reserve', true, true], [b6sans.status, b6sans.corps.error, photo() === avantB6, tracesB.includes('boutique : cl')]);
const b6 = await releve(BOUTIQUE);
dit('B6b un cmd- inscrit par le filet (page fermee) : la releve le pose, la commande payee, la ligne marquee',
  [200, [1, 1, 0, 0, 0, 0], ['kkia-tb6:12000'], 'payée', [true, 'releve', null]], [b6.status, compte(b6.corps), versements('o1'), de('invoices', 'o1').status, marque('tb6')]);
remplis({ pieces: [commande('o1')], payments: [registre('tb7', 'cmd-o1', 12000, 100_000), registre('tb8', 'cmd-o1', 12000, 5 * MIN, { origine: 'tpe' })] });
const avantB7 = photo();
const b7 = await releve(BOUTIQUE);
dit('B7 la releve de la Boutique attend sa page, laisse le TPE', [[0, 0, 0, 0, 0, 0], true], [compte(b7.corps), photo() === avantB7]);
remplis({ pieces: [commande('o1')], payments: [registre('tb9', 'cmd-o1', 12000, 5 * MIN)] });
const avantB8 = photo();
const b8 = await releve(BOUTIQUE, 'cle-a', { aBlanc: true });
dit('B8 a blanc : rien ne bouge', [true, 1, true], [b8.corps.aBlanc, b8.corps.vues, photo() === avantB8]);

/* ══ ② LA MIGRATION 0294, JOUÉE DANS PGLITE ═══════════════════════════ */
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create schema cron;
  create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text, active boolean not null default true);
  create function cron.schedule(p_nom text, p_quand text, p_ordre text) returns bigint language sql as
    $c$ insert into cron.job (jobname, schedule, command) values (p_nom, p_quand, p_ordre) returning jobid $c$;
  create function cron.unschedule(p_id bigint) returns boolean language plpgsql as $c$ begin delete from cron.job where jobid = p_id; return found; end $c$;
  create schema net;
  create table net._http_response (id bigint primary key, status_code integer, content_type text, headers jsonb, content text, timed_out boolean, error_msg text, created timestamptz not null default now());
  create sequence net.requetes;
  create table public.appels_edge (requete bigint primary key, nom text, corps jsonb);
  create function public.appelle_fonction_edge(nom text, corps jsonb default '{}'::jsonb) returns bigint language plpgsql as
    $c$ declare v bigint := nextval('net.requetes'); begin insert into public.appels_edge values (v, nom, corps); return v; end $c$;
`;
async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
const PGlite = await laBase();
if (!PGlite) {
  console.log('SAUTE la migration 0294 jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const MIG = lis('supabase/migrations/0294_les_paiements_en_ligne_se_posent.sql');
  const base = new PGlite();
  await base.exec(MAISON);
  /* Un guet d'une autre forme, déjà là : la migration doit le remplacer (drop), pas buter dessus. */
  await base.exec(`create function public.guet_des_paiements_en_ligne(p_heures integer default 6) returns table (le timestamptz, requete bigint) language sql as $c$ select now(), 0::bigint $c$;`);
  const un = async (q: string, p: unknown[] = []) => (await base.query(q, p)).rows[0] as Any;
  const tous = async (q: string, p: unknown[] = []) => (await base.query(q, p)).rows as Any[];
  let erreur: string | null = null;
  try { await base.exec(MIG); await base.exec(MIG); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('P0 la migration passe, puis une seconde fois', null, erreur);
  if (!erreur) try {
    const jobs = await tous(`select jobname, schedule, active, command from cron.job where jobname in ('les-devis-se-posent-seuls', 'la-boutique-se-pose-seule') order by jobname`);
    dit('P1 rejouee : deux reveils, un par fonction, actifs, toutes les cinq minutes',
      [['la-boutique-se-pose-seule', 'les-devis-se-posent-seuls'], ['*/5 * * * *', '*/5 * * * *'], [true, true]], [jobs.map((j) => j.jobname), jobs.map((j) => j.schedule), jobs.map((j) => j.active)]);
    const ordre = (nom: string) => String(jobs.find((j) => j.jobname === nom)?.command ?? '');
    const lance = async (nom: string) => { await base.exec(ordre(nom)); return Number((await un('select max(requete) as m from public.releves_en_ligne')).m); };
    const rd = await lance('les-devis-se-posent-seuls');
    const rb = await lance('la-boutique-se-pose-seule');
    const appel = async (r: number) => { const a = await un('select a.nom, a.corps, j.fonction from public.appels_edge a join public.releves_en_ligne j on j.requete = a.requete where a.requete = $1', [r]); return [a?.nom, a?.corps, a?.fonction]; };
    dit('P2 chaque reveil appelle SA fonction, action poser-le-registre, source cron, et note sa requete avec sa fonction',
      [['devis-en-direct', { action: 'poser-le-registre', source: 'cron' }, 'devis-en-direct'], ['boutique', { action: 'poser-le-registre', source: 'cron' }, 'boutique']], [await appel(rd), await appel(rb)]);
    const r3 = await lance('les-devis-se-posent-seuls');
    const r4 = await lance('la-boutique-se-pose-seule');
    const r5 = await lance('les-devis-se-posent-seuls');
    const r6 = await lance('la-boutique-se-pose-seule');
    const reponse = (id: number, statut: number | null, contenu: string | null, o: { timed?: boolean } = {}) =>
      base.query('insert into net._http_response (id, status_code, content, timed_out) values ($1, $2, $3, $4)', [id, statut, contenu, o.timed ?? false]);
    await reponse(rd, 200, JSON.stringify({ version: '2026-12-16-a', ok: true, vues: 2, posees: 1, rangees: 1, marquees: 3, ignorees: 0, erreurs: 0 }));
    await reponse(rb, 400, JSON.stringify({ version: '2026-10-22-a', error: 'action' }));
    await reponse(r3, 401, JSON.stringify({ version: '2026-12-16-a', ok: false, error: 'reserve' }));
    await reponse(r4, 200, JSON.stringify({ version: '2026-12-16-a', ok: true, vues: 1, posees: 0, rangees: 0, marquees: 0, ignorees: 1, erreurs: 0 }));
    await reponse(r6, null, null, { timed: true });
    const guet = await tous('select * from public.guet_des_paiements_en_ligne(1)');
    const ligne = (id: number) => { const g = guet.find((x) => Number(x.requete) === id); return g ? [g.fonction, g.statut, g.version, g.vues, g.posees, g.rangees, g.marquees, g.panne] : null; };
    dit('P3 le guet lit chaque appel avec sa fonction et sa reponse : les comptes, la version, la panne dite',
      [6,
        ['devis-en-direct', 200, '2026-12-16-a', 2, 1, 1, 3, null],
        ['boutique', 400, '2026-10-22-a', null, null, null, null, 'action inconnue : la fonction n\'est pas encore en 2026-12-16-a'],
        ['devis-en-direct', 401, '2026-12-16-a', null, null, null, null, 'clé refusée : la clé de la base n\'est pas celle de la fonction'],
        ['boutique', 200, '2026-12-16-a', 1, 0, 0, 0, 'une ligne au moins attend : sa transaction est portée par une autre pièce'],
        ['devis-en-direct', null, null, null, null, null, null, 'pas de réponse (encore en route, ou effacée par pg_net)'],
        ['boutique', null, null, null, null, null, null, 'délai dépassé : la base n\'a pas attendu la réponse']],
      [guet.length, ligne(rd), ligne(rb), ligne(r3), ligne(r4), ligne(r5), ligne(r6)]);
    dit('P4 le guet dit les plus recents d abord', [r6, r5], guet.slice(0, 2).map((g) => Number(g.requete)));
    await base.query(`insert into public.releves_en_ligne (requete, fonction, le) values (9001, 'boutique', now() - interval '3 days'), (9002, 'devis-en-direct', now() - interval '2 hours')`);
    const dansLHeure = (await tous('select requete from public.guet_des_paiements_en_ligne(1)')).some((g) => Number(g.requete) === 9002);
    const dansLes6 = (await tous('select requete from public.guet_des_paiements_en_ligne(6)')).some((g) => Number(g.requete) === 9002);
    await lance('la-boutique-se-pose-seule');
    const restent = (await tous('select requete from public.releves_en_ligne where requete in (9001, 9002) order by requete')).map((x) => Number(x.requete));
    dit('P5 le guet s en tient a ses heures ; un reveil oublie les appels de plus de deux jours, garde les autres', [false, true, [9002]], [dansLHeure, dansLes6, restent]);
    const droits = await un(`select has_function_privilege('anon', 'public.guet_des_paiements_en_ligne(integer)', 'execute') as ga,
      has_function_privilege('authenticated', 'public.guet_des_paiements_en_ligne(integer)', 'execute') as gt,
      has_table_privilege('anon', 'public.releves_en_ligne', 'select') as ta,
      has_table_privilege('authenticated', 'public.releves_en_ligne', 'insert') as tt,
      (select relrowsecurity from pg_class where oid = 'public.releves_en_ligne'::regclass) as rls,
      (select prosecdef from pg_proc where proname = 'guet_des_paiements_en_ligne') as definer`);
    dit('P6 rien a l equipe ni au public : le guet ferme, la table fermee et sous RLS ; le guet lit en proprietaire',
      [false, false, false, false, true, true], [droits.ga, droits.gt, droits.ta, droits.tt, droits.rls, droits.definer]);
  } catch (e) {
    dit('P7 la migration jouee ne tombe pas en route', null, String((e as Error)?.message ?? e).slice(0, 160));
  }
  await base.close();
}

console.log(`\n${n - ko}/${n} controles verts${ko ? `, ${ko} en echec` : ''}.`);
console.log(`RESULTAT ${JSON.stringify({ ko, n })}`);
process.exit(0);
