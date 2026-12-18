/* LA RELÈVE DU REGISTRE, ÉPROUVÉE — `node scripts/verifie-la-releve-du-registre.mjs [--prouve]`
   (2 décembre 2026, les Portes du paiement, P5, validées par la direction).

   ① LA RÈGLE PURE (regler-la-seance-pur.ts) : quelles lignes du registre
      `payments` la relève pose — les préfixes dans leur ordre, l'attente de
      sa page, le jour, le TPE, le paiement court, la marque, ce que les
      pièces portent déjà, les plus récentes d'abord, vingt au plus ; les
      lignes déjà couvertes, à marquer (`rangee` quand rien n'est sur une
      pièce) ; ce que porte une transaction ; le foyer entier ;
   ② LA VRAIE FONCTION `regler-la-seance`, rejouée contre une base simulée
      (la porte de la base en mémoire, une-seule-porte.modele) : la clé de
      service, la page fermée trop tôt, le surplus sans merci puis rendu, le
      foyer, le jeton remplacé, la pièce verrouillée, le lien d'une pièce, la
      pièce qui manque, la pièce déjà réglée (rangée ET marquée), le plafond,
      la ligne posée par sa page qui ne prend jamais la place d'une neuve et
      se marque, l'essai à blanc, la marque sous condition, le jour passé ;
      la ligne rangée (par la relève, par sa page) puis posée le soir sur la
      pièce d'un autre rendez-vous, son entrée remise à zéro (L13) : jamais
      reposée sur sa pièce d'origine ;
   ③ LA MIGRATION 0280, JOUÉE dans PGlite (BANC_PGLITE=<dossier qui porte
      node_modules/@electric-sql/pglite> ; sans lui, cette partie SAUTE,
      dite) : rejouable, le réveil toutes les cinq minutes, l'appel noté, le
      guet qui lit chaque réponse, l'oubli des vieux appels, rien à l'équipe.
   Les textes viennent du lanceur (RELEVE_TEXTES), avec la panne posée en
   mémoire sous `--prouve`. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  LA_CHANCE_DE_SA_PAGE_MS, LA_RELEVE_ATTEND_MS, PAIEMENT_EN_VERIFICATION_MS, PLAFOND_DE_LA_RELEVE,
  genreDeLaReference, lignesAPoser, lignesAMarquer, porteDeLaTransaction, leFoyerEstEntier, jetonDe, type LigneDuRegistre,
} from '../src/shared/regler-la-seance-pur';
import { rpcDeLaPorte, type BaseSimulee } from './une-seule-porte.modele';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEXTES: Record<string, string> = JSON.parse(readFileSync(process.env.RELEVE_TEXTES as string, 'utf8'));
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

/* ══ ① LA RÈGLE PURE ═══════════════════════════════════════════════════ */
const T0 = Date.parse('2026-12-02T12:00:00.000Z');
const J = jetonDe([3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7]);
const JF = jetonDe([2, 7, 1, 8, 2, 8, 1, 8, 2, 8, 4, 5, 9, 0]);
const L = (id: string, ageMs: number | null, data: Record<string, unknown> = {}, porteXof?: number): LigneDuRegistre => ({
  id,
  data: { provider: 'kkiapay', status: 'success', partnerId: 'reg-r1', amountXof: 12000, ...(ageMs === null ? {} : { at: new Date(T0 - ageMs).toISOString() }), ...data },
  ...(porteXof !== undefined ? { porteXof } : {}),
});
const ids = (ls: readonly { id: string }[]) => ls.map((l) => l.id);
const MIN = 60_000;

dit('R1 l attente de la releve : deux minutes, jamais moins que la chance de sa page (90 s) ; un jour ; vingt par passage',
  [120_000, 90_000, true, 86_400_000, 20],
  [LA_RELEVE_ATTEND_MS, LA_CHANCE_DE_SA_PAGE_MS, LA_RELEVE_ATTEND_MS >= LA_CHANCE_DE_SA_PAGE_MS, PAIEMENT_EN_VERIFICATION_MS, PLAFOND_DE_LA_RELEVE]);
dit('R2 les prefixes dans leur ordre : le foyer, le lien d une piece (son jeton lisible, jamais le rendez-vous « lien-… »), le rendez-vous ; le reste n est pas une page Regler',
  [{ genre: 'foyer', cle: JF }, null, { genre: 'lien', cle: J }, null, { genre: 'rdv', cle: 'r1' }, { genre: 'rdv', cle: 'a-123-foyer' }, null, null, null, null, null, null],
  [genreDeLaReference(`reg-foyer-${JF}`), genreDeLaReference('reg-foyer-pas-un-jeton'), genreDeLaReference(`reg-lien-${J}`), genreDeLaReference('reg-lien-abc'), genreDeLaReference('reg-r1'),
    genreDeLaReference('reg-a-123-foyer'), genreDeLaReference('reg-'), genreDeLaReference('reg-lien-'), genreDeLaReference('cmd-1'), genreDeLaReference('dev-9'),
    genreDeLaReference(''), genreDeLaReference(undefined)]);
dit('R3 une page fermee il y a cinq minutes : retenue, son genre et sa cle',
  [{ id: 'tx1', genre: 'rdv', cle: 'r1', montantXof: 12000, recuLe: T0 - 5 * MIN }], lignesAPoser([L('tx1', 5 * MIN)], T0));
dit('R4 sa page a sa chance : 119 s non, 120 s oui ; un jour moins une milliseconde oui, un jour non ; sans heure, une heure illisible, l avenir : non',
  ['b', 'c'],
  ids(lignesAPoser([L('a', 119_999), L('b', 120_000), L('c', 86_399_999), L('d', 86_400_000), L('e', null), L('f', 0, { at: 'hier' }), L('g', -MIN)], T0)));
dit('R5 jamais : un echec, un autre prestataire, le TPE, un paiement court (sans reference), une ligne marquee, un lien au jeton illisible, une autre porte, un montant nul',
  ['ok'],
  ids(lignesAPoser([
    L('ok', 5 * MIN), L('echec', 5 * MIN, { status: 'failed' }), L('fedapay', 5 * MIN, { provider: 'fedapay' }), L('tpe', 5 * MIN, { origine: 'tpe', partnerId: 'reg-r1' }),
    L('court', 5 * MIN, { partnerId: '', cibleVisee: 'reg-r1', aRapprocher: 'sous_paye' }), L('marquee', 5 * MIN, { poseLe: '2026-12-02T11:56:00.000Z' }),
    L('lien', 5 * MIN, { partnerId: 'reg-lien-abc' }), L('commande', 5 * MIN, { partnerId: 'cmd-1' }), L('zero', 5 * MIN, { amountXof: 0 }),
  ], T0)));
dit('R5b le lien d une piece (17 decembre 2026) : retenu, son genre et son jeton, comme le foyer',
  [{ id: 'lien', genre: 'lien', cle: J, montantXof: 12000, recuLe: T0 - 5 * MIN }], lignesAPoser([L('lien', 5 * MIN, { partnerId: `reg-lien-${J}` })], T0));
const R6 = [
  L('portee', 3 * MIN, {}, 12000), L('merci', 4 * MIN, { amountXof: 13000 }, 13000), L('surplus', 5 * MIN, { amountXof: 13000, aRapprocherXof: 1000 }, 12000),
  L('rangee', 6 * MIN, { aRapprocherXof: 12000 }), L('partielle', 7 * MIN, { aRapprocherXof: 5000 }, 5000), L('rien', 8 * MIN, { aRapprocherXof: 0 }, 0),
];
dit('R6 deja portee : ce que portent les pieces plus l a rapprocher couvre le montant ; une transaction rangee en partie se reprend',
  ['partielle', 'rien'], ids(lignesAPoser(R6, T0)));
const marques = (ls: readonly { id: string; rangee: boolean }[]) => ls.map((l) => `${l.id}:${l.rangee ? 'rangee' : 'posee'}`);
dit('R6b deja couvertes : marquees sans rien poser, « rangee » quand rien n est sur une piece ; couverte en partie : jamais marquee',
  ['portee:posee', 'merci:posee', 'surplus:posee', 'rangee:rangee'], marques(lignesAMarquer(R6, T0)));
dit('R6c jamais marquee : sa page a encore sa chance, plus d un jour, deja marquee, le TPE, un lien au jeton illisible, une autre porte, un echec, sans heure',
  ['ok'],
  ids(lignesAMarquer([
    L('ok', 5 * MIN, {}, 12000), L('jeune', 119_999, {}, 12000), L('vieille', 86_400_000, {}, 12000), L('marquee', 5 * MIN, { poseLe: '2026-12-02T11:56:00.000Z' }, 12000),
    L('tpe', 5 * MIN, { origine: 'tpe' }, 12000), L('lien', 5 * MIN, { partnerId: 'reg-lien-abc' }, 12000), L('commande', 5 * MIN, { partnerId: 'cmd-1', aRapprocherXof: 12000 }),
    L('echec', 5 * MIN, { status: 'failed', aRapprocherXof: 12000 }), L('sansHeure', null, { aRapprocherXof: 12000 }),
  ], T0)));
const aPoserR6 = ids(lignesAPoser(R6, T0, Infinity));
const aMarquerR6 = ids(lignesAMarquer(R6, T0, Infinity));
dit('R6d chaque ligne regardee est a poser OU a marquer, jamais les deux ; vingt marquees au plus, les plus recentes d abord',
  [true, true, Array.from({ length: 20 }, (_, i) => `t${String(i).padStart(2, '0')}`)],
  [aPoserR6.every((x) => !aMarquerR6.includes(x)), aPoserR6.length + aMarquerR6.length === R6.length,
    ids(lignesAMarquer(Array.from({ length: 25 }, (_, i) => L(`t${String(24 - i).padStart(2, '0')}`, (27 - i) * MIN, {}, 12000)), T0))]);
const deplacee = L('deplacee', 6 * MIN, { poseLe: '2026-12-02T11:56:00.000Z', posePar: 'releve', rangee: true });
dit('R6e rangee, marquee, puis son entree remise a zero (« A ranger ce soir » l a posee ailleurs) : ni a poser ni a marquer ; sans la marque, elle se reposerait',
  [[], [], ['deplacee']],
  [ids(lignesAPoser([deplacee], T0)), ids(lignesAMarquer([deplacee], T0)), ids(lignesAPoser([{ ...deplacee, data: { ...deplacee.data, poseLe: undefined } }], T0))]);
const vingtCinq = Array.from({ length: 25 }, (_, i) => L(`t${String(i).padStart(2, '0')}`, (3 + i) * MIN, { partnerId: `reg-r${i}` }));
dit('R7 les plus recentes d abord, vingt au plus ; sans plafond, toutes',
  [vingtCinq.slice(0, 20).map((l) => l.id), 25], [ids(lignesAPoser([...vingtCinq].reverse(), T0)), lignesAPoser(vingtCinq, T0, Infinity).length]);
dit('R8 vingt-cinq paiements poses par leur page, plus recents, ne prennent jamais la place d un paiement que rien ne porte',
  ['coince'], ids(lignesAPoser([...vingtCinq.map((l) => ({ ...l, porteXof: 12000 })), L('coince', 30 * MIN)], T0)));
dit('R9 ce que porte une transaction : ses versements une fois (la piece et son rendez-vous), le merci de ses traces, les parts du foyer ; rien d une autre',
  [13000, 12000, 0, 0],
  [porteDeLaTransaction('tx1', [{ payments: [{ id: 'esp-1', amountXof: 5000 }, { id: 'kkia-tx1', amountXof: 12000 }], reglementsEnLigne: [{ id: 'kkia-tx1', pourboireXof: 1000 }] }],
    [{ payments: [{ id: 'kkia-tx1', amountXof: 12000 }] }]),
  porteDeLaTransaction('txF', [{ payments: [{ id: 'kkia-txF-fa', amountXof: 5000 }] }, { payments: [{ id: 'kkia-txF-fb', amountXof: 7000 }] }], [{ payments: [{ id: 'kkia-txF-fa', amountXof: 5000 }] }]),
  porteDeLaTransaction('tx1', [{ payments: [{ id: 'kkia-tx10', amountXof: 9000 }, { id: 'kkia-tx2-tx1', amountXof: 9000 }] }], []),
  porteDeLaTransaction('', [{ payments: [{ id: 'kkia-', amountXof: 9000 }] }], [])]);
const foyer = (ids2: string[], nomme: string[]) => ids2.map((id) => ({ id, data: { lienDuFoyer: { apptIds: nomme } } }));
dit('R10 le foyer entier : tous ceux que le lien nomme, et eux seuls ; un jeton remplace, une liste vide, personne : non',
  [true, false, false, false, false],
  [leFoyerEstEntier(foyer(['rA', 'rB'], ['rA', 'rB'])), leFoyerEstEntier(foyer(['rA', 'rB'], ['rA', 'rB', 'rC'])), leFoyerEstEntier(foyer(['rA'], [])),
    leFoyerEstEntier([]), leFoyerEstEntier([{ id: 'rA', data: { lienDuFoyer: { apptIds: ['rA', 'rB'] } } }, { id: 'rB', data: { lienDuFoyer: { apptIds: ['rB', 'rC'] } } }])]);

/* ══ ② LA VRAIE FONCTION, CONTRE UNE BASE SIMULÉE ═════════════════════ */
type Row = { id?: string; branch_id?: string | null; data?: Any; updated_at?: string; [k: string]: unknown };
const db: BaseSimulee = {};
let tic = 0;
let verrou = false;
let sansTableDesLiens = false;
let avantLeRegistre: (() => void) | null = null;
const litCol = (r: Row, col: string): unknown => {
  if (!col.startsWith('data')) return r[col];
  let x: Any = r.data;
  for (const p of col.replace(/^data/, '').split(/->>?/).filter(Boolean)) x = x?.[p];
  return x;
};
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  mode: 'select' | 'insert' | 'update' = 'select';
  valeur: Any = null; lim = Infinity; seul = false; compte = false; rend = false;
  constructor(public table: string) {}
  select(_c?: string, o?: { count?: string; head?: boolean }) { if (this.mode !== 'select') this.rend = true; if (o?.count) this.compte = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') === String(v)); return this; }
  /* Vague E (17 décembre 2026) : la quatrième porte lit un jeton d'avant (`anciens`, « cs ») et le lien vivant (`is null`). */
  filter(c: string, op: string, v: string) { const voulu = JSON.parse(v) as unknown[]; this.filtres.push((r) => { const y = litCol(r, c); return op === 'cs' && Array.isArray(y) && voulu.every((z) => y.includes(z)); }); return this; }
  contains(c: string, vs: unknown[]) { this.filtres.push((r) => { const y = litCol(r, c); return Array.isArray(y) && vs.every((z) => y.includes(z)); }); return this; }
  is(c: string, v: unknown) { this.filtres.push((r) => (litCol(r, c) ?? null) === v); return this; }
  gte(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') >= String(v)); return this; }
  in(c: string, vs: unknown[]) { this.filtres.push((r) => vs.map(String).includes(String(litCol(r, c) ?? ''))); return this; }
  like(c: string, motif: string) { const re = new RegExp(`^${motif.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`); this.filtres.push((r) => re.test(String(litCol(r, c) ?? ''))); return this; }
  order() { return this; }
  limit(k: number) { this.lim = k; return this; }
  maybeSingle() { this.seul = true; return this; }
  insert(row: Row) { this.mode = 'insert'; this.valeur = row; return this; }
  update(o: Any) { this.mode = 'update'; this.valeur = o; return this; }
  then(ok: (x: Any) => Any, ko2?: (e: Any) => Any) { return Promise.resolve(this.fais()).then(ok, ko2); }
  fais(): Any {
    /* La fonction servie avant 0301 : la table des liens n'existe pas encore. */
    if (sansTableDesLiens && this.table === 'liens_de_reglement') return { data: null, error: { code: '42P01', message: 'relation "public.liens_de_reglement" does not exist' } };
    const t = (db[this.table] ??= []);
    if (this.mode === 'insert') {
      const row = { ...structuredClone(this.valeur), updated_at: `t${++tic}` };
      if (row.id !== undefined && t.some((r) => r.id === row.id)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
      t.push(row);
      return { data: this.rend ? [{ id: row.id }] : null, error: null };
    }
    if (this.mode === 'update' && this.table === 'payments' && avantLeRegistre) { const f = avantLeRegistre; avantLeRegistre = null; f(); }
    const lus = t.filter((r) => this.filtres.every((f) => f(r)));
    if (this.mode === 'update') {
      for (const r of lus) { Object.assign(r, structuredClone(this.valeur)); r.updated_at = `t${++tic}`; }
      return { data: this.rend ? lus.map((r) => ({ id: r.id })) : null, error: null };
    }
    if (this.compte) return { count: lus.length, error: null };
    const data = structuredClone(lus.slice(0, this.lim));
    return { data: this.seul ? (data[0] ?? null) : data, error: null };
  }
}
const porte = rpcDeLaPorte(db, () => new Date().toISOString());
const admin = {
  from: (t: string) => new Requete(t),
  rpc: async (nom: string, a: Record<string, unknown>) => {
    if (verrou && nom === 'verse_sur_la_piece') return { data: null, error: { message: 'canceling statement due to lock timeout' } };
    return porte(nom, a);
  },
};
const transactions: Record<string, { status: string; amount: number; fees: number; source: string }> = {};
const env: Record<string, string> = {
  SUPABASE_URL: 'http://base', SERVICE_KEY: 'cle-b', CLE_SERVICE: 'cle-a', SUPABASE_SERVICE_ROLE_KEY: 'cle-c',
  KKIAPAY_PUBLIC_KEY: 'pk', KKIAPAY_PRIVATE_KEY: 'pv', KKIAPAY_SECRET_KEY: 'sk',
};
const fauxFetch = async (url: string, init?: { body?: string }) => {
  if (String(url).includes('/functions/v1/push-notify')) return new Response('{"sent":0}', { status: 200 });
  if (!String(url).includes('/api/v1/transactions/status')) return new Response('', { status: 404 });
  const t = transactions[JSON.parse(init?.body ?? '{}').transactionId];
  return t ? new Response(JSON.stringify(t), { status: 200 }) : new Response('{}', { status: 404 });
};
/* Le journal de la fonction, gardé (une clé refusée s'y dit en longueurs seules). */
const journal: unknown[][] = [];
console.error = (...a: unknown[]) => { journal.push(a); };
let handler: ((req: Request) => Promise<Response>) | null = null;
{
  const module = { exports: {} as Record<string, unknown> };
  new Function('createClient', 'Deno', 'fetch', 'module', 'exports', readFileSync(process.env.RELEVE_FONCTION as string, 'utf8'))(
    () => admin, { env: { get: (k: string) => env[k] }, serve: (x: typeof handler) => { handler = x; } }, fauxFetch, module, module.exports,
  );
}
let ip = 0;
const appelle = async (corps?: Record<string, unknown>, entetes: Record<string, string> = {}) => {
  const r = await handler!(new Request('http://f/x', corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': `9.9.${++ip % 250}.1`, ...entetes } } : { method: 'GET' }));
  const texte = await r.text();
  let c: Any = texte;
  try { c = JSON.parse(texte); } catch { /* texte brut */ }
  return { status: r.status, corps: c };
};
const releve = (cle = 'cle-a', plus: Record<string, unknown> = {}) =>
  appelle({ action: 'poser-le-registre', source: 'cron', ...plus }, cle ? { authorization: `Bearer ${cle}` } : {});
/* Les comptes d'un passage : vues, posées, rangées, marquées (déjà couvertes), ignorées, erreurs. */
const compte = (c: Any) => [c.vues, c.posees, c.rangees, c.marquees, c.ignorees, c.erreurs];

const JOUR = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
const ilYA = (ms: number) => new Date(Date.now() - ms).toISOString();
const rdv = (id: string, extra: Record<string, unknown> = {}): Row => ({ id, branch_id: 'b1', updated_at: 't0', data: { id, branchId: 'b1', clientId: 'c1', clientName: 'Cliente A', date: JOUR, time: '10:00', status: 'confirmé', ...extra } });
const piece = (id: string, rdvId: string, total: number, extra: Record<string, unknown> = {}): Row => ({
  id, branch_id: 'b1', updated_at: 't0', data: { id, kind: 'facture', status: 'envoyée', apptId: rdvId, date: JOUR, number: `MND-${id}`, lines: [{ label: 'Rituel', qty: 1, unitXof: total, discountPct: 0 }], globalDiscountPct: 0, payments: [], ...extra },
});
const registre = (id: string, reference: string, montant: number, age: number, extra: Record<string, unknown> = {}): Row => ({
  id, branch_id: 'b1', updated_at: ilYA(age), data: {
    id, branchId: 'b1', provider: 'kkiapay', amountXof: montant, feesXof: Math.round(montant * 0.015), method: 'MTN_BENIN',
    partnerId: reference, clientId: 'c1', status: 'success', at: ilYA(age), ...extra,
  },
});
const remplis = (o: { rdvs?: Row[]; pieces?: Row[]; payments?: Row[] } = {}) => {
  db.appointments = o.rdvs ?? [rdv('r1', { lienDeReglement: { jeton: J, creeLe: 'x' } })];
  db.invoices = o.pieces ?? [piece('f1', 'r1', 12000)];
  db.payments = o.payments ?? [];
  db.clients = [{ id: 'c1', branch_id: 'b1', data: { name: 'Cliente A' } }];
  db.edge_rate_limits = []; db.catalog_services = []; db.envois = []; db.documents = []; db.liens_de_reglement = []; db.subscribers = [];
  verrou = false; sansTableDesLiens = false; avantLeRegistre = null; journal.length = 0;
};
const de = (t: string, id: string): Any => (db[t] ?? []).find((r) => r.id === id)?.data;
const versements = (t: string, id: string) => (de(t, id)?.payments ?? []).map((v: Any) => `${v.id}:${v.amountXof}`);
const marque = (id: string) => [!!String(de('payments', id)?.poseLe ?? ''), de('payments', id)?.posePar ?? null];
const rangee = (id: string) => de('payments', id)?.rangee ?? null;
const photo = () => JSON.stringify(Object.fromEntries(['appointments', 'invoices', 'payments'].map((t) => [t, db[t]])));

dit('F0 la fonction dit sa version', [200, '2026-12-17-a'], await appelle().then((r) => [r.status, r.corps.version]));

/* F1 · La clé de service seule. */
remplis({ payments: [registre('tx1', 'reg-r1', 12000, 5 * MIN)] });
const avantF1 = photo();
const sansCle = await releve('');
const mauvaise = await releve('cle-d-un-autre');
const traces = JSON.stringify(journal);
dit('F1 sans la cle, ou avec une autre : 401 « reserve », rien n est pose ni marque ; le refus au journal, en longueurs seules, jamais une cle',
  [401, 'reserve', 401, true, true, false, false],
  [sansCle.status, sansCle.corps.error, mauvaise.status, photo() === avantF1, traces.includes('regler-la-seance : cl') && traces.includes('attendueLg'),
    traces.includes('cle-a'), traces.includes('cle-d-un-autre')]);
const parCle = [];
for (const k of ['cle-a', 'cle-b', 'cle-c']) { remplis(); parCle.push((await releve(k)).status); }
dit('F2 la cle de la base passe : CLE_SERVICE, puis SERVICE_KEY, puis SUPABASE_SERVICE_ROLE_KEY', [200, 200, 200], parCle);

/* F3 · Sa page s'est fermée trop tôt : la relève pose, par la porte, sans merci. */
remplis({ payments: [registre('tx3', 'reg-r1', 12000, 5 * MIN)] });
const f3 = await releve();
dit('F3 une page fermee il y a cinq minutes : posee sur sa piece et son rendez-vous, la piece payee, la ligne marquee « releve », le reste de la ligne intact',
  [200, [1, 1, 0, 0, 0, 0], ['kkia-tx3:12000'], 'payée', undefined, ['kkia-tx3:12000'], [true, 'releve'], null, ['MTN_BENIN', 'c1', 'reg-r1']],
  [f3.status, compte(f3.corps), versements('invoices', 'f1'), de('invoices', 'f1').status, de('invoices', 'f1').tipXof, versements('appointments', 'r1'), marque('tx3'), rangee('tx3'),
    [de('payments', 'tx3').method, de('payments', 'tx3').clientId, de('payments', 'tx3').partnerId]]);
const avantF4 = photo();
const f4 = await releve();
dit('F4 le passage suivant : rien a voir, rien ne bouge', [[0, 0, 0, 0, 0, 0], true], [compte(f4.corps), photo() === avantF4]);

/* F5 · Sa page a encore sa chance. */
remplis({ payments: [registre('tx5', 'reg-r1', 12000, 100_000)] });
const f5 = await releve();
dit('F5 un paiement de cent secondes (la veille du Trone le poserait, pas la releve) : rien', [[0, 0, 0, 0, 0, 0], [], [false, null]],
  [compte(f5.corps), versements('invoices', 'f1'), marque('tx5')]);

/* F6 · Ce qui dépasse, sans le merci : « à rapprocher » ; sa page revient, son merci lui est rendu. */
remplis({ payments: [registre('tx6', 'reg-r1', 13000, 5 * MIN)] });
const f6 = await releve();
dit('F6 13 000 pour 12 000 : la piece recoit 12 000, aucun merci devine, 1 000 a rapprocher (trop-percu), la ligne marquee posee (pas « rangee »)',
  [[1, 1, 0, 0, 0, 0], ['kkia-tx6:12000'], undefined, 1000, 'trop_percu', [true, 'releve'], null],
  [compte(f6.corps), versements('invoices', 'f1'), de('invoices', 'f1').tipXof, de('payments', 'tx6').aRapprocherXof, de('payments', 'tx6').aRapprocher, marque('tx6'), rangee('tx6')]);
transactions.tx6 = { status: 'SUCCESS', amount: 13000, fees: 195, source: 'MTN_BENIN' };
const f6b = await appelle({ action: 'regler', jeton: J, transactionId: 'tx6', pourboireXof: 1000, resteVuXof: 12000 });
dit('F6b sa page revient et dit son merci : il passe de l a rapprocher au merci de la piece, une fois',
  [200, 1000, 1000, 0, ['kkia-tx6:12000']],
  [f6b.status, f6b.corps.pourboireXof, de('invoices', 'f1').tipXof, Math.round(Number(de('payments', 'tx6').aRapprocherXof) || 0), versements('invoices', 'f1')]);

/* F7 · Posé par sa page : jamais repris, seulement marqué. */
remplis({ payments: [] });
transactions.tx7 = { status: 'SUCCESS', amount: 12000, fees: 180, source: 'MTN_BENIN' };
await appelle({ action: 'regler', jeton: J, transactionId: 'tx7', pourboireXof: 0, resteVuXof: 12000 });
db.payments!.find((r) => r.id === 'tx7')!.data.at = ilYA(5 * MIN);
const pieces = () => JSON.stringify([db.invoices, db.appointments]);
const avantF7 = pieces();
const f7 = await releve();
dit('F7 un paiement pose par sa page : la releve ne le reprend pas (ce que la piece porte le couvre), elle le marque seulement ; ni piece ni rendez-vous ne bougent',
  [[0, 0, 0, 1, 0, 0], true, ['kkia-tx7:12000'], [true, 'releve'], null], [compte(f7.corps), pieces() === avantF7, versements('invoices', 'f1'), marque('tx7'), rangee('tx7')]);
const avantF7b = photo();
const f7b = await releve();
dit('F7b marquee, elle ne repasse plus : rien ne bouge', [[0, 0, 0, 0, 0, 0], true], [compte(f7b.corps), photo() === avantF7b]);

/* F8 · Le foyer entier. */
const lienF = (nomme: string[]) => ({ lienDuFoyer: { jeton: JF, apptIds: nomme, creeLe: 'x' } });
remplis({
  rdvs: [rdv('rA', { ...lienF(['rA', 'rB']), time: '10:00' }), rdv('rB', { ...lienF(['rA', 'rB']), time: '11:00', clientId: 'c2' })],
  pieces: [piece('fa', 'rA', 5000), piece('fb', 'rB', 7000)],
  payments: [registre('txF', `reg-foyer-${JF}`, 12000, 6 * MIN)],
});
const f8 = await releve();
dit('F8 le foyer : chaque piece recoit sa part, sous sa propre cle, chaque rendez-vous la suit, la ligne marquee',
  [[1, 1, 0, 0, 0, 0], ['kkia-txF-fa:5000'], ['kkia-txF-fb:7000'], ['payée', 'payée'], ['kkia-txF-fa:5000'], ['kkia-txF-fb:7000'], [true, 'releve']],
  [compte(f8.corps), versements('invoices', 'fa'), versements('invoices', 'fb'), [de('invoices', 'fa').status, de('invoices', 'fb').status],
    versements('appointments', 'rA'), versements('appointments', 'rB'), marque('txF')]);

/* F9 · Un jeton remplacé : le foyer n'est plus entier. */
remplis({
  rdvs: [rdv('rA', lienF(['rA', 'rB', 'rC'])), rdv('rB', lienF(['rA', 'rB', 'rC'])), rdv('rC', { lienDuFoyer: { jeton: J, apptIds: ['rC'], creeLe: 'y' } })],
  pieces: [piece('fa', 'rA', 5000), piece('fb', 'rB', 7000), piece('fc', 'rC', 3000)],
  payments: [registre('txF', `reg-foyer-${JF}`, 15000, 6 * MIN)],
});
const f9 = await releve();
dit('F9 un jeton de foyer remplace (deux rendez-vous sur trois) : rien ne se pose, rien n est marque, la ligne attend',
  [[1, 0, 0, 0, 1, 0], [], [], [false, null], undefined], [compte(f9.corps), versements('invoices', 'fa'), versements('invoices', 'fb'), marque('txF'), de('payments', 'txF').aRapprocherXof]);

/* F10 · La pièce verrouillée. */
remplis({ payments: [registre('tx10', 'reg-r1', 12000, 5 * MIN)] });
verrou = true;
const f10 = await releve();
dit('F10 une piece verrouillee : une erreur, rien de pose, rien de marque', [[1, 0, 0, 0, 0, 1], [], [false, null]], [compte(f10.corps), versements('invoices', 'f1'), marque('tx10')]);
verrou = false;
const f10b = await releve();
dit('F10b le verrou parti, le passage suivant la pose et la marque', [[1, 1, 0, 0, 0, 0], ['kkia-tx10:12000'], [true, 'releve']], [compte(f10b.corps), versements('invoices', 'f1'), marque('tx10')]);

/* F11 · Le lien d'une pièce : un jeton illisible n'est jamais lu comme le rendez-vous « lien-… ». */
remplis({ rdvs: [rdv('lien-x')], pieces: [piece('fx', 'lien-x', 12000)], payments: [registre('tx11', 'reg-lien-x', 12000, 5 * MIN)] });
const f11 = await releve();
dit('F11 une reference reg-lien-… au jeton illisible : rien ne se pose, meme sur un rendez-vous nomme « lien-x »', [[0, 0, 0, 0, 0, 0], [], [false, null]], [compte(f11.corps), versements('invoices', 'fx'), marque('tx11')]);

/* F11b-h · LA QUATRIÈME PORTE (17 décembre 2026, les Portes du paiement,
   vague E) : la vraie fonction, sur la base simulée. Une facture sans
   rendez-vous a son lien dans `liens_de_reglement` (porte « piece »). */
const JL = jetonDe([1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5]);
const JL2 = jetonDe([5, 4, 3, 2, 1, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
const JA = jetonDe([9, 9, 8, 8, 7, 7, 6, 6, 5, 5, 4, 4, 3, 3]);
const JR = jetonDe([2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5]);
const lienP = (jeton: string, cible: string, extra: Record<string, unknown> = {}): Row =>
  ({ id: jeton, jeton, porte: 'piece', cible, branch_id: 'b1', tapgo: null, anciens: [], remplace_par: null, data: {}, ...extra });
const lienLu = (jeton: string): Any => (db.liens_de_reglement ?? []).find((r) => r.jeton === jeton);
const seule = (id: string, total: number) => piece(id, '', total, { clientId: 'c1', clientName: 'Cliente A' });

remplis({ rdvs: [], pieces: [seule('fp', 15000)] });
db.liens_de_reglement = [lienP(JL, 'fp')];
const f11b = await appelle({ action: 'lire', jeton: JL });
dit('F11b la quatrieme porte : la facture seule, son reste relu au serveur, la reference reg-lien-, l ouverture notee sur le lien',
  [200, 'a-regler', 'piece', 15000, `reg-lien-${JL}`, true],
  [f11b.status, f11b.corps.page?.etat, f11b.corps.page?.porte, f11b.corps.page?.resteXof, f11b.corps.page?.reference, !!lienLu(JL)?.data?.ouvertLe]);
transactions.txP = { status: 'SUCCESS', amount: 15000, fees: 225, source: 'MTN_BENIN' };
const f11c = await appelle({ action: 'regler', jeton: JL, transactionId: 'txP', pourboireXof: 0, resteVuXof: 15000 });
dit('F11c elle regle : 15 000 sur la facture par la porte de la base, payee, le registre a la reference du lien et sa piece, le lien sait qu il a servi',
  [200, 15000, ['kkia-txP:15000'], 'payée', `reg-lien-${JL}`, 'fp', true],
  [f11c.status, f11c.corps.versementXof, versements('invoices', 'fp'), de('invoices', 'fp').status, de('payments', 'txP')?.partnerId, de('payments', 'txP')?.pieceId, !!lienLu(JL)?.data?.payeLe]);
const f11cRejeu = await appelle({ action: 'regler', jeton: JL, transactionId: 'txP', pourboireXof: 0, resteVuXof: 15000 });
const f11cRelue = await appelle({ action: 'lire', jeton: JL });
dit('F11d la meme transaction rejouee : deja, rien de plus ; relue, la facture est reglee',
  [200, true, ['kkia-txP:15000'], 'reglee'], [f11cRejeu.status, f11cRejeu.corps.deja, versements('invoices', 'fp'), f11cRelue.corps.page?.etat]);

remplis({ rdvs: [], pieces: [seule('fq', 12000)], payments: [registre('txQ', `reg-lien-${JL2}`, 12000, 5 * MIN)] });
db.liens_de_reglement = [lienP(JL2, 'fq')];
const f11e = await releve();
dit('F11e la releve : reg-lien-<jeton>, sa page fermee trop tot, posee sur SA facture, la ligne marquee « releve »',
  [[1, 1, 0, 0, 0, 0], ['kkia-txQ:12000'], 'payée', [true, 'releve']], [compte(f11e.corps), versements('invoices', 'fq'), de('invoices', 'fq').status, marque('txQ')]);

remplis({ rdvs: [], pieces: [seule('fr', 9000)] });
db.liens_de_reglement = [lienP(JL2, 'fr', { anciens: [JA] }), lienP(JR, 'fr', { remplace_par: JL2 })];
const parAncien = await appelle({ action: 'lire', jeton: JA });
const parRemplace = await appelle({ action: 'lire', jeton: JR });
dit('F11f un jeton d avant (anciens) et un jeton remplace (remplace_par) menent au lien vivant : la meme facture, la reference du vivant',
  [['a-regler', 9000, `reg-lien-${JL2}`], ['a-regler', 9000, `reg-lien-${JL2}`]],
  [[parAncien.corps.page?.etat, parAncien.corps.page?.resteXof, parAncien.corps.page?.reference], [parRemplace.corps.page?.etat, parRemplace.corps.page?.resteXof, parRemplace.corps.page?.reference]]);

remplis({ rdvs: [rdv('r1', { lienDeReglement: { jeton: J, creeLe: 'x', anciens: [JA] } })] });
const f11g = await appelle({ action: 'lire', jeton: JA });
dit('F11g deux postes, deux jetons (critique #8) : le jeton d avant d un rendez-vous ouvre encore sa seance, a la reference du rendez-vous',
  ['a-regler', 'reg-r1', undefined], [f11g.corps.page?.etat, f11g.corps.page?.reference, f11g.corps.page?.porte]);

remplis({ rdvs: [], pieces: [seule('fs', 9000)], payments: [registre('txS', `reg-lien-${JL}`, 9000, 5 * MIN)] });
sansTableDesLiens = true;
const f11h1 = await appelle({ action: 'lire', jeton: JL });
const f11h2 = await releve();
sansTableDesLiens = false;
dit('F11h la fonction servie avant 0301 (la table absente) : la page dit introuvable, la releve laisse la ligne, rien ne tombe',
  [200, 'introuvable', 200, [1, 0, 0, 0, 1, 0], [], [false, null]],
  [f11h1.status, f11h1.corps.page?.etat, f11h2.status, compte(f11h2.corps), versements('invoices', 'fs'), marque('txS')]);

/* F11i-k · LA CONTRE-RELECTURE DU 18 DÉCEMBRE 2026 (vague E) : la pièce d'un
   contrat (G1), le rendez-vous qui suit sa facture (M3), le lien remplacé
   pendant qu'elle paie (M6). La vraie fonction, sur la base simulée. */
const JK = jetonDe([3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9]);
const JM = jetonDe([4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7, 8]);
const JN = jetonDe([6, 1, 6, 1, 6, 1, 6, 1, 6, 1, 6, 1, 6, 1]);
const JNB = jetonDe([7, 2, 7, 2, 7, 2, 7, 2, 7, 2, 7, 2, 7, 2]);

/* G1 : une abonnée nomme la facture ; la porte refuse de poser, l'argent est rangé « contrat ». */
remplis({ rdvs: [], pieces: [seule('fk', 15000)] });
db.liens_de_reglement = [lienP(JK, 'fk')];
db.subscribers = [{ id: 'sub-1', branch_id: 'b1', data: { id: 'sub-1', invoiceId: 'fk' } }];
transactions.txK = { status: 'SUCCESS', amount: 15000, fees: 225, source: 'MTN_BENIN' };
const f11i = await appelle({ action: 'regler', jeton: JK, transactionId: 'txK', pourboireXof: 0, resteVuXof: 15000 });
dit('F11i la piece d un contrat (une abonnee la nomme) : la porte refuse de poser (409 « contrat »), la piece intouchee, l argent au registre « a rapprocher » contrat, a la reference du lien',
  [409, 'contrat', [], 'envoyée', 'contrat', 15000, `reg-lien-${JK}`, false],
  [f11i.status, f11i.corps.error, versements('invoices', 'fk'), de('invoices', 'fk').status, de('payments', 'txK')?.aRapprocher, de('payments', 'txK')?.aRapprocherXof,
    de('payments', 'txK')?.partnerId, !!lienLu(JK)?.data?.payeLe]);
remplis({ rdvs: [], pieces: [piece('fk2', '', 15000, { subId: 'sub-2' })], payments: [registre('txK2', `reg-lien-${JK}`, 15000, 5 * MIN)] });
db.liens_de_reglement = [lienP(JK, 'fk2')];
const f11iReleve = await releve();
dit('F11i2 la releve, une piece qui nomme son contrat (subId) : rien ne se pose, la ligne rangee « contrat » et marquee rangee',
  [[1, 0, 1, 0, 0, 0], [], 'contrat', 15000, [true, 'releve'], true],
  [compte(f11iReleve.corps), versements('invoices', 'fk2'), de('payments', 'txK2')?.aRapprocher, de('payments', 'txK2')?.aRapprocherXof, marque('txK2'), rangee('txK2')]);

/* M3 : deux factures d'un rendez-vous vivant où elle a déclaré avoir terminé ; la seconde payée par SON lien. */
const terminee = { termineParElle: { le: ilYA(10 * MIN), par: 'site' }, lienDeReglement: { jeton: J, creeLe: 'x' } };
remplis({ rdvs: [rdv('rm', terminee)], pieces: [piece('fm1', 'rm', 10000), piece('fm2', 'rm', 5000)] });
db.liens_de_reglement = [lienP(JM, 'fm2')];
transactions.txM = { status: 'SUCCESS', amount: 5000, fees: 75, source: 'MTN_BENIN' };
const f11j = await appelle({ action: 'regler', jeton: JM, transactionId: 'txM', pourboireXof: 0, resteVuXof: 5000 });
const f11jRejeu = await appelle({ action: 'regler', jeton: JM, transactionId: 'txM', pourboireXof: 0, resteVuXof: 5000 });
dit('F11j la seconde facture payee par son lien : le rendez-vous porte le versement (une fois, meme rejoue) ; la premiere doit encore : ni honore, et le lien du rendez-vous ne se dit pas paye',
  [200, ['kkia-txM:5000'], ['kkia-txM:5000'], 'confirmé', false, false, undefined, true],
  [f11j.status, versements('invoices', 'fm2'), versements('appointments', 'rm'), de('appointments', 'rm').status, f11j.corps.honore, !!de('appointments', 'rm').honoreAuReglement,
    de('appointments', 'rm').lienDeReglement?.payeLe, f11jRejeu.corps.deja]);
remplis({ rdvs: [rdv('rm', terminee)], pieces: [piece('fm1', 'rm', 10000, { status: 'payée', payments: [{ id: 'v-comptoir', amountXof: 10000, date: JOUR, method: 'Espèces' }] }), piece('fm2', 'rm', 5000)] });
db.liens_de_reglement = [lienP(JM, 'fm2')];
const f11j2 = await appelle({ action: 'regler', jeton: JM, transactionId: 'txM', pourboireXof: 0, resteVuXof: 5000 });
dit('F11j2 la premiere deja reglee au comptoir, la seconde par son lien : plus rien a devoir, elle avait termine : le rendez-vous passe honore, la page le dit',
  [200, true, 'honoré', true, ['kkia-txM:5000']],
  [f11j2.status, f11j2.corps.honore, de('appointments', 'rm').status, !!de('appointments', 'rm').honoreAuReglement?.le, versements('appointments', 'rm')]);
remplis({ rdvs: [rdv('rm', terminee)], pieces: [piece('fm1', 'rm', 10000, { status: 'payée', payments: [{ id: 'v-comptoir', amountXof: 10000, date: JOUR, method: 'Espèces' }] }), piece('fm2', 'rm', 5000)],
  payments: [registre('txM3', `reg-lien-${JM}`, 5000, 5 * MIN)] });
db.liens_de_reglement = [lienP(JM, 'fm2')];
const f11j3 = await releve();
dit('F11j3 la releve fait de meme : la facture posee, son rendez-vous suit et passe honore',
  [[1, 1, 0, 0, 0, 0], ['kkia-txM3:5000'], ['kkia-txM3:5000'], 'honoré'],
  [compte(f11j3.corps), versements('invoices', 'fm2'), versements('appointments', 'rm'), de('appointments', 'rm').status]);
remplis({ rdvs: [rdv('rm', terminee)], pieces: [piece('fm1', 'rm', 10000), piece('fm2', 'rm', 5000, { status: 'payée', payments: [{ id: 'kkia-txM4', amountXof: 5000, date: JOUR, method: 'Mobile Money' }] })],
  payments: [registre('txM4', `reg-lien-${JM}`, 5000, 30_000, { pieceId: 'fm2' })] });
db.liens_de_reglement = [lienP(JM, 'fm2')];
transactions.txM4 = { status: 'SUCCESS', amount: 5000, fees: 75, source: 'MTN_BENIN' };
const f11j4 = await appelle({ action: 'regler', jeton: JM, transactionId: 'txM4', pourboireXof: 0, resteVuXof: 5000 });
dit('F11j4 un rejeu : la facture porte deja le versement, son rendez-vous ne l avait pas : il le recoit (une panne d hier rattrapee), rien de plus sur la facture',
  [200, true, ['kkia-txM4:5000'], ['kkia-txM4:5000']], [f11j4.status, f11j4.corps.deja, versements('invoices', 'fm2'), versements('appointments', 'rm')]);

/* M6 : sa page ouverte sur A ; A remplacé par B pendant qu'elle paie. */
remplis({ rdvs: [], pieces: [seule('fn', 9000)], payments: [registre('txN', `reg-lien-${JN}`, 9000, 5 * MIN)] });
db.liens_de_reglement = [lienP(JNB, 'fn'), lienP(JN, 'fn', { remplace_par: JNB })];
const f11k = await releve();
dit('F11k lien remplace pendant le paiement : la ligne reg-lien-A (A remplace par B) se pose sur la facture, marquee ; sa reference reste celle de A',
  [[1, 1, 0, 0, 0, 0], ['kkia-txN:9000'], 'payée', [true, 'releve'], `reg-lien-${JN}`],
  [compte(f11k.corps), versements('invoices', 'fn'), de('invoices', 'fn').status, marque('txN'), de('payments', 'txN')?.partnerId]);
remplis({ rdvs: [], pieces: [seule('fn', 9000)] });
db.liens_de_reglement = [lienP(JNB, 'fn'), lienP(JN, 'fn', { remplace_par: JNB })];
transactions.txN2 = { status: 'SUCCESS', amount: 9000, fees: 135, source: 'MTN_BENIN' };
const f11k2 = await appelle({ action: 'regler', jeton: JN, transactionId: 'txN2', pourboireXof: 0, resteVuXof: 9000 });
dit('F11k2 sa page sur A regle apres le remplacement : posee, le registre garde la reference DEMANDEE (reg-lien-A)',
  [200, ['kkia-txN2:9000'], `reg-lien-${JN}`], [f11k2.status, versements('invoices', 'fn'), de('payments', 'txN2')?.partnerId]);
remplis({ rdvs: [], pieces: [seule('fn', 9000)], payments: [registre('txN3', `reg-lien-${JNB}`, 9000, 30_000)] });
db.liens_de_reglement = [lienP(JNB, 'fn'), lienP(JN, 'fn', { remplace_par: JNB })];
transactions.txN3 = { status: 'SUCCESS', amount: 9000, fees: 135, source: 'MTN_BENIN' };
const f11k3 = await appelle({ action: 'regler', jeton: JN, transactionId: 'txN3', pourboireXof: 0, resteVuXof: 9000 });
dit('F11k3 le webhook l a inscrite sous reg-lien-B, sa page (ouverte sur A) regle : la meme transaction, acceptee, posee une fois',
  [200, ['kkia-txN3:9000'], `reg-lien-${JNB}`], [f11k3.status, versements('invoices', 'fn'), de('payments', 'txN3')?.partnerId]);
remplis({ rdvs: [], pieces: [seule('fn', 9000)], payments: [registre('txN4', `reg-lien-${JN}`, 9000, 30_000)] });
db.liens_de_reglement = [lienP(JNB, 'fn'), lienP(JN, 'fn', { remplace_par: JNB })];
const f11k4 = await appelle({ action: 'lire', jeton: JNB });
dit('F11k4 la page du lien vivant (B) relit toute sa chaine : le paiement arrive sous reg-lien-A (le jeton qu il a remplace) se pose, la page dit reglee',
  [200, 1, ['kkia-txN4:9000'], 'reglee'], [f11k4.status, f11k4.corps.rattrapes, versements('invoices', 'fn'), f11k4.corps.page?.etat]);

/* F12 · La pièce n'est pas encore écrite. */
remplis({ pieces: [], payments: [registre('tx12', 'reg-r1', 12000, 5 * MIN)] });
const f12 = await releve();
dit('F12 sans piece : la ligne attend, rien de marque, rien de range', [[1, 0, 0, 0, 1, 0], [false, null], undefined], [compte(f12.corps), marque('tx12'), de('payments', 'tx12').aRapprocherXof]);
db.invoices = [piece('f1', 'r1', 12000)];
const f12b = await releve();
dit('F12b la piece arrive : le passage suivant la pose', [[1, 1, 0, 0, 0, 0], ['kkia-tx12:12000'], [true, 'releve']], [compte(f12b.corps), versements('invoices', 'f1'), marque('tx12')]);

/* F13 · Réglée au comptoir entre-temps. */
remplis({ pieces: [piece('f1', 'r1', 12000, { status: 'payée', payments: [{ id: 'esp-1', amountXof: 12000, method: 'Espèces', date: JOUR }] })], payments: [registre('tx13', 'reg-r1', 12000, 5 * MIN)] });
const f13 = await releve();
dit('F13 une piece deja reglee au comptoir : tout est a rapprocher, rien sur la piece, la ligne rangee ET marquee (« rangee »)',
  [[1, 0, 1, 0, 0, 0], ['esp-1:12000'], 12000, [true, 'releve'], true], [compte(f13.corps), versements('invoices', 'f1'), de('payments', 'tx13').aRapprocherXof, marque('tx13'), rangee('tx13')]);
const f13b = await releve();
dit('F13b le passage suivant ne la revoit plus', [0, 0, 0, 0, 0, 0], compte(f13b.corps));

/* F14 · Ce qui n'est pas à elle. */
remplis({
  payments: [
    registre('tpe1', 'reg-r1', 12000, 5 * MIN, { origine: 'tpe' }), registre('court', '', 8000, 5 * MIN, { cibleVisee: 'reg-r1', aRapprocher: 'sous_paye', aRapprocherXof: 8000 }),
    registre('cmd1', 'cmd-1', 12000, 5 * MIN), registre('echec', 'reg-r1', 12000, 5 * MIN, { status: 'failed' }), registre('vieux', 'reg-r1', 12000, 25 * 60 * MIN),
  ],
});
const avantF14 = photo();
const f14 = await releve();
dit('F14 le TPE, un paiement court, une commande, un echec, un paiement de plus d un jour : rien', [[0, 0, 0, 0, 0, 0], true], [compte(f14.corps), photo() === avantF14]);

/* F15 · Vingt par passage, les plus récentes d'abord. */
const n25 = Array.from({ length: 25 }, (_, i) => i);
remplis({
  rdvs: n25.map((i) => rdv(`r${i}`)), pieces: n25.map((i) => piece(`f${i}`, `r${i}`, 12000)),
  payments: n25.map((i) => registre(`t${String(i).padStart(2, '0')}`, `reg-r${i}`, 12000, (3 + i) * MIN)),
});
const f15 = await releve();
const marquees = () => n25.filter((i) => marque(`t${String(i).padStart(2, '0')}`)[0]).length;
const lesPlusRecentes = n25.slice(0, 20).every((i) => marque(`t${String(i).padStart(2, '0')}`)[0]);
const f15b = await releve();
dit('F15 vingt-cinq pages fermees : vingt au premier passage (les plus recentes), cinq au suivant', [[20, 20, 0, 0, 0, 0], true, [5, 5, 0, 0, 0, 0], 25],
  [compte(f15.corps), lesPlusRecentes, compte(f15b.corps), marquees()]);

/* F16 · Posés par leur page, plus récents : ils ne prennent pas la place. */
remplis({
  rdvs: [...n25.map((i) => rdv(`r${i}`)), rdv('rS')],
  pieces: [...n25.map((i) => piece(`f${i}`, `r${i}`, 12000, { status: 'payée', payments: [{ id: `kkia-t${i}`, amountXof: 12000 }] })), piece('fS', 'rS', 12000)],
  payments: [...n25.map((i) => registre(`t${i}`, `reg-r${i}`, 12000, (3 + i) * MIN)), registre('tS', 'reg-rS', 12000, 40 * MIN)],
});
const f16 = await releve();
const marqueesF16 = () => n25.filter((i) => marque(`t${i}`)[0]).length;
const parLaPageF16 = marqueesF16();
dit('F16 vingt-cinq paiements poses par leur page, plus recents, et un que rien ne porte : c est lui qui se pose ; vingt des leurs marques, rien de repose',
  [[1, 1, 0, 20, 0, 0], ['kkia-tS:12000'], [true, 'releve'], 20, ['kkia-t0:12000']],
  [compte(f16.corps), versements('invoices', 'fS'), marque('tS'), parLaPageF16, versements('invoices', 'f0')]);
const f16b = await releve();
dit('F16b le passage suivant marque les cinq autres, et plus rien ensuite', [[0, 0, 0, 5, 0, 0], 25, [0, 0, 0, 0, 0, 0]],
  [compte(f16b.corps), marqueesF16(), compte((await releve()).corps)]);

/* F17 · L'essai à blanc. */
remplis({ payments: [registre('tx17abcdefgh', 'reg-r1', 12000, 7 * MIN)] });
const avantF17 = photo();
const f17 = await releve('cle-a', { aBlanc: true });
dit('F17 a blanc : ce qu elle poserait (la transaction en huit signes), et rien ne bouge',
  [200, true, 1, 0, [{ transaction: 'tx17abcd', genre: 'rdv', montantXof: 12000, depuisMin: 7 }], true],
  [f17.status, f17.corps.aBlanc, f17.corps.vues, f17.corps.aMarquer, f17.corps.lignes, photo() === avantF17]);

/* F18 · La marque sous condition : la direction écrit sur la ligne au même instant. */
remplis({ payments: [registre('tx18', 'reg-r1', 12000, 5 * MIN)] });
avantLeRegistre = () => { const r = db.payments!.find((x) => x.id === 'tx18')!; r.data = { ...r.data, noteDeLaDirection: 'vue' }; r.updated_at = 't-direction'; };
const f18 = await releve();
dit('F18 la ligne bouge entre la lecture et la marque : relue, la note de la direction reste, la marque est posee',
  [[1, 1, 0, 0, 0, 0], 'vue', [true, 'releve']], [compte(f18.corps), de('payments', 'tx18').noteDeLaDirection, marque('tx18')]);

/* F19 · Un paiement de plus d'un jour, sur le même rendez-vous : à la direction, pas à la relève. */
remplis({ pieces: [piece('f1', 'r1', 24000)], payments: [registre('vieux', 'reg-r1', 12000, 25 * 60 * MIN), registre('neuf', 'reg-r1', 12000, 5 * MIN)] });
const f19 = await releve();
dit('F19 le neuf se pose, seul ; celui de plus d un jour reste a la direction', [[1, 1, 0, 0, 0, 0], ['kkia-neuf:12000'], [false, null]],
  [compte(f19.corps), versements('invoices', 'f1'), marque('vieux')]);

/* F20 · RANGÉE PAR LA RELÈVE, PUIS « À RANGER CE SOIR » LA POSE AILLEURS.
   La pièce A était réglée au comptoir : la relève range tout « à
   rapprocher ». Le soir, la direction la pose sur la pièce B d'un autre
   rendez-vous, comme le fera `range_sur_sa_piece` (L13) : l'entrée remise
   à zéro par `range_au_registre(…, 0)`, `kkia-<tx>-<B>` sur B. Puis A
   retrouve un reste (ses espèces retirées par « Supprimer un
   encaissement »). Le passage suivant ne doit RIEN reposer sur A : la
   relève ne voit pas B, seule la marque la retient. */
const deuxRdv = (tx: string, age: number) => remplis({
  rdvs: [rdv('r1', { lienDeReglement: { jeton: J, creeLe: 'x' } }), rdv('rB', { time: '15:00' })],
  pieces: [piece('f1', 'r1', 12000, { status: 'payée', payments: [{ id: 'esp-1', amountXof: 12000, method: 'Espèces', date: JOUR }] }), piece('fB', 'rB', 12000)],
  payments: age > 0 ? [registre(tx, 'reg-r1', 12000, age)] : [],
});
const aRangerCeSoir = async (tx: string) => {
  const remise = await porte('range_au_registre', { p_id: tx, p_cle: `kkia-${tx}`, p_xof: 0, p_raison: 'trop_percu' });
  const surB = { id: `kkia-${tx}-fB`, amountXof: 12000, method: 'MTN', date: JOUR };
  const fB = db.invoices!.find((r) => r.id === 'fB')!; fB.data = { ...fB.data, status: 'payée', payments: [surB] };
  const rB = db.appointments!.find((r) => r.id === 'rB')!; rB.data = { ...rB.data, payments: [surB] };
  const f1 = db.invoices!.find((r) => r.id === 'f1')!; f1.data = { ...f1.data, status: 'envoyée', payments: [] };
  return (remise as Any)?.data?.ok === true;
};
/* Ce que portent toutes les pièces de cette transaction, où qu'elles soient. */
const partout = (tx: string) => (db.invoices ?? []).flatMap((p) => (p.data?.payments ?? []).filter((v: Any) => String(v.id).startsWith(`kkia-${tx}`)).map((v: Any) => `${p.id}:${v.id}:${v.amountXof}`));
deuxRdv('tx20', 5 * MIN);
const f20 = await releve();
const entreeF20 = Object.keys(de('payments', 'tx20')?.aRapprocherDe ?? {});
const posee20 = await aRangerCeSoir('tx20');
const f20b = await releve();
dit('F20 rangee par la releve (piece reglee au comptoir), puis posee sur la piece d un autre rendez-vous et son entree remise a zero ; la piece d origine retrouve un reste : rien n y est repose',
  [[1, 0, 1, 0, 0, 0], ['kkia-tx20'], true, undefined, [0, 0, 0, 0, 0, 0], ['fB:kkia-tx20-fB:12000'], [], [true, 'releve'], true],
  [compte(f20.corps), entreeF20, posee20, de('payments', 'tx20').aRapprocherXof, compte(f20b.corps), partout('tx20'), versements('appointments', 'r1'), marque('tx20'), rangee('tx20')]);

/* F21 · RANGÉE PAR SA PROPRE PAGE (pièce déjà réglée), que la relève n'a
   jamais eu à poser : elle la marque au premier passage, et la suite de F20
   ne la reprend pas non plus. */
deuxRdv('tx21', 0);
transactions.tx21 = { status: 'SUCCESS', amount: 12000, fees: 180, source: 'MTN_BENIN' };
const parSaPage = await appelle({ action: 'regler', jeton: J, transactionId: 'tx21', pourboireXof: 0, resteVuXof: 0 });
db.payments!.find((r) => r.id === 'tx21')!.data.at = ilYA(5 * MIN);
const rangeeParSaPage = de('payments', 'tx21').aRapprocherXof;
const f21 = await releve();
const posee21 = await aRangerCeSoir('tx21');
const f21b = await releve();
dit('F21 rangee par sa page : la releve la marque sans rien poser (« rangee ») ; posee ailleurs le soir, la piece d origine qui retrouve un reste ne la recoit pas',
  [409, 12000, [0, 0, 0, 1, 0, 0], [true, 'releve'], true, true, [0, 0, 0, 0, 0, 0], ['fB:kkia-tx21-fB:12000'], []],
  [parSaPage.status, rangeeParSaPage, compte(f21.corps), marque('tx21'), rangee('tx21'), posee21,
    compte(f21b.corps), partout('tx21'), versements('appointments', 'r1')]);

/* ══ ③ LA MIGRATION 0280, JOUÉE DANS PGLITE ═══════════════════════════ */
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  -- Comme Supabase : toute table et toute fonction neuve du schéma public sont données d'office.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  -- pg_cron, tel qu'il ajoutait avant de remplacer : un nom posé deux fois fait deux réveils.
  create schema cron;
  create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text, active boolean not null default true);
  create function cron.schedule(p_nom text, p_quand text, p_ordre text) returns bigint language sql as
    $c$ insert into cron.job (jobname, schedule, command) values (p_nom, p_quand, p_ordre) returning jobid $c$;
  create function cron.unschedule(p_id bigint) returns boolean language plpgsql as $c$ begin delete from cron.job where jobid = p_id; return found; end $c$;
  -- pg_net : la réponse rangée sous le numéro de la requête.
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
  console.log('SAUTE la migration 0280 jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const MIG = lis('supabase/migrations/0280_les_paiements_se_posent_seuls.sql');
  const base = new PGlite();
  await base.exec(MAISON);
  const un = async (q: string, p: unknown[] = []) => (await base.query(q, p)).rows[0] as Any;
  const tous = async (q: string, p: unknown[] = []) => (await base.query(q, p)).rows as Any[];
  let erreur: string | null = null;
  /* Un guet d'avant, aux colonnes d'avant (sans `marquees`) : `create or replace` seul le refuserait. */
  await base.exec(`create function public.guet_de_la_releve(p_heures integer default 6) returns table (le timestamptz, requete bigint) language sql as $c$ select now(), 0::bigint $c$;`);
  try { await base.exec(MIG); await base.exec(MIG); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('P0 la migration passe sur un guet d avant (sans « marquees »), puis une seconde fois', null, erreur);
  if (!erreur) try {
    const jobs = await tous(`select jobname, schedule, active, command from cron.job where jobname = 'les-paiements-se-posent-seuls'`);
    dit('P1 rejouee : un seul reveil, actif, toutes les cinq minutes', [1, '*/5 * * * *', true], [jobs.length, jobs[0]?.schedule, jobs[0]?.active]);
    const ordre = String(jobs[0]?.command ?? '');
    const lance = async () => { await base.exec(ordre); return Number((await un('select max(requete) as m from public.releves_du_registre')).m); };
    const r1 = await lance();
    const appel = await un('select nom, corps from public.appels_edge where requete = $1', [r1]);
    dit('P2 le reveil appelle regler-la-seance, action poser-le-registre, source cron, et note sa requete',
      ['regler-la-seance', { action: 'poser-le-registre', source: 'cron' }, 1], [appel?.nom, appel?.corps, Number((await un('select count(*) as c from public.releves_du_registre')).c)]);
    const r2 = await lance(); const r3 = await lance(); const r4 = await lance(); const r5 = await lance(); const r6 = await lance(); const r7 = await lance();
    const reponse = (id: number, statut: number | null, contenu: string | null, o: { timed?: boolean; err?: string } = {}) =>
      base.query('insert into net._http_response (id, status_code, content, timed_out, error_msg) values ($1, $2, $3, $4, $5)', [id, statut, contenu, o.timed ?? false, o.err ?? null]);
    await reponse(r1, 200, JSON.stringify({ version: '2026-12-02-a', ok: true, vues: 2, posees: 1, rangees: 0, marquees: 3, ignorees: 1, erreurs: 0 }));
    await reponse(r2, null, null, { timed: true });
    await reponse(r3, 401, JSON.stringify({ version: '2026-12-02-a', ok: false, error: 'reserve' }));
    await reponse(r4, 502, '<html>Bad gateway</html>');
    await reponse(r5, 400, JSON.stringify({ version: '2026-12-01-d', error: 'action' }));
    await reponse(r7, 200, JSON.stringify({ version: '2026-12-02-a', ok: true, vues: 1, posees: 0, rangees: 0, marquees: 0, ignorees: 0, erreurs: 1 }));
    const guet = await tous('select * from public.guet_de_la_releve(1)');
    const ligne = (id: number) => { const g = guet.find((x) => Number(x.requete) === id); return g ? [g.statut, g.version, g.vues, g.posees, g.marquees, g.ignorees, g.erreurs, g.panne] : null; };
    dit('P3 le guet lit chaque appel avec sa reponse : les comptes (marquees comprises), la version, et la panne dite',
      [7,
        [200, '2026-12-02-a', 2, 1, 3, 1, 0, null],
        [null, null, null, null, null, null, null, 'délai dépassé : la base n\'a pas attendu la réponse'],
        [401, '2026-12-02-a', null, null, null, null, null, 'clé refusée : la clé de la base n\'est pas celle de la fonction'],
        [502, null, null, null, null, null, null, '<html>Bad gateway</html>'],
        [400, '2026-12-01-d', null, null, null, null, null, 'action inconnue : la fonction n\'est pas encore en 2026-12-02-a'],
        [null, null, null, null, null, null, null, 'pas de réponse (encore en route, ou effacée par pg_net)'],
        [200, '2026-12-02-a', 1, 0, 0, 0, 1, 'une ligne au moins repassera (pièce verrouillée ou porte en panne)']],
      [guet.length, ligne(r1), ligne(r2), ligne(r3), ligne(r4), ligne(r5), ligne(r6), ligne(r7)]);
    dit('P4 le guet dit les plus recents d abord', [r7, r6], guet.slice(0, 2).map((g) => Number(g.requete)));
    await base.query(`insert into public.releves_du_registre (requete, le) values (9001, now() - interval '3 days'), (9002, now() - interval '2 hours')`);
    const dansLHeure = (await tous('select requete from public.guet_de_la_releve(1)')).some((g) => Number(g.requete) === 9002);
    const dansLes6 = (await tous('select requete from public.guet_de_la_releve(6)')).some((g) => Number(g.requete) === 9002);
    await lance();
    const restent = (await tous('select requete from public.releves_du_registre where requete in (9001, 9002) order by requete')).map((x) => Number(x.requete));
    dit('P5 le guet s en tient a ses heures ; le reveil oublie les appels de plus de deux jours, garde les autres', [false, true, [9002]], [dansLHeure, dansLes6, restent]);
    const droits = await un(`select has_function_privilege('anon', 'public.guet_de_la_releve(integer)', 'execute') as ga,
      has_function_privilege('authenticated', 'public.guet_de_la_releve(integer)', 'execute') as gt,
      has_table_privilege('anon', 'public.releves_du_registre', 'select') as ta,
      has_table_privilege('authenticated', 'public.releves_du_registre', 'insert') as tt,
      (select relrowsecurity from pg_class where oid = 'public.releves_du_registre'::regclass) as rls,
      (select prosecdef from pg_proc where proname = 'guet_de_la_releve') as definer`);
    dit('P6 rien a l equipe ni au public : le guet ferme, la table fermee et sous RLS ; le guet lit en proprietaire',
      [false, false, false, false, true, true], [droits.ga, droits.gt, droits.ta, droits.tt, droits.rls, droits.definer]);
  } catch (e) {
    /* Une base qui refuse en route : un cri, dit, pas une chute du harnais. */
    dit('P7 la migration jouee ne tombe pas en route', null, String((e as Error)?.message ?? e).slice(0, 160));
  }
  await base.close();
}

console.log(`\n${n - ko}/${n} controles verts${ko ? `, ${ko} en echec` : ''}.`);
console.log(`RESULTAT ${JSON.stringify({ ko, n })}`);
process.exit(0);
