/* L'ACCUSÉ À META, ÉPROUVÉ — 15 décembre 2026.

   « Oui, la réception confirme d'abord à Meta, construis » (Yéman, après
   l'essai réel de la dernière minute : la base saturée de 09:43 à 09:48Z, la
   réception pendue 150 s sur sa première lecture, la réponse d'Opale venue en
   7 minutes).

   LA VRAIE FONCTION whatsapp-webhook, transformée par esbuild, branchée sur
   le VRAI client Supabase (celui du dépôt, regroupé dans ce banc) et sur un
   faux réseau : une fausse base PostgREST qui sait tomber en panne (pendre
   jusqu'à ce qu'on coupe, 500, 503, 504, connexion coupée), un faux
   whatsapp-automate, un faux Graph, un faux web-push. L'HORLOGE VA QUARANTE
   FOIS PLUS VITE : dix secondes de délai durent un quart de seconde, une
   minute un peu plus d'une seconde et demie.

   Aucun framework de test : un échec sort en code 1. Sortie ASCII. */
import { createHmac, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { transform } from 'esbuild';
import * as vraiSupabase from '@supabase/supabase-js';

// deno-lint-ignore no-explicit-any
type Any = any;
const racine = process.cwd();
const lf = (s: string) => s.replace(/\r\n/g, '\n');
const lit = (f: string) => lf(readFileSync(path.join(racine, f), 'utf8'));
const F_HOOK = 'supabase/functions/whatsapp-webhook/index.ts';
const F_MIGRATION = 'supabase/migrations/0293_la_reception_accuse_d_abord.sql';
const ascii = (v: unknown) => (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/* ── L'HORLOGE QUARANTE FOIS PLUS VITE ─────────────────────────────── */
const ACCEL = 40;
const VraiDate = Date;
const vraiSetTimeout = globalThis.setTimeout;
const t0Reel = VraiDate.now();
const T0 = VraiDate.parse('2026-12-15T09:43:59Z');
const maintenant = (): number => T0 + (VraiDate.now() - t0Reel) * ACCEL;
class DateDuBanc extends VraiDate {
  // deno-lint-ignore no-explicit-any
  constructor(...a: any[]) {
    if (a.length === 0) super(maintenant());
    // deno-lint-ignore no-explicit-any
    else super(...(a as [any]));
  }
  static now(): number { return maintenant(); }
}
(globalThis as Any).Date = DateDuBanc;
(globalThis as Any).setTimeout = (fn: Any, ms?: number, ...a: Any[]) => vraiSetTimeout(fn, Math.max(0, (Number(ms) || 0) / ACCEL), ...a);
(AbortSignal as Any).timeout = (ms: number): AbortSignal => {
  const c = new AbortController();
  vraiSetTimeout(() => c.abort(new DOMException('délai dépassé', 'TimeoutError')), Math.max(0, ms / ACCEL));
  return c.signal;
};
/** Attendre `ms` virtuelles (le temps du banc). */
const patiente = (ms: number) => new Promise((ok) => vraiSetTimeout(ok, Math.max(0, ms / ACCEL)));

/* ── LA FAUSSE BASE ──────────────────────────────────────────────────── */
type Ligne = Record<string, Any>;
type Base = {
  tables: Map<string, Map<string, Ligne>>;
  absentes: Set<string>;
  tetes: Record<string, Any>;
  fiches: Record<string, Any[]>;
  automate: Any[];
  reponseAutomate: Any;
  graph: Any[];
  pushs: Any[];
  journal: string[];
  erreurs: string[];
};
let B: Base;
const nouvelleBase = (): Base => ({
  tables: new Map(), absentes: new Set(), tetes: {}, fiches: {}, automate: [], reponseAutomate: { pris: true },
  graph: [], pushs: [], journal: [], erreurs: [],
});
const CLES: Record<string, string> = { documents: 'key', staff: 'user_id', push_subscriptions: 'endpoint' };
const cleDe = (t: string) => CLES[t] ?? 'id';
const table = (t: string): Map<string, Ligne> => {
  let m = B.tables.get(t);
  if (!m) { m = new Map(); B.tables.set(t, m); }
  return m;
};
const lignes = (t: string): Ligne[] => [...table(t).values()];

/** `data->>x`, `data->a->>b`, ou une colonne. */
function valeur(l: Ligne, col: string): string | null {
  const m = /^([a-z_]+)((?:->[a-zA-Z0-9_]+)*)->>([a-zA-Z0-9_]+)$/.exec(col);
  if (m) {
    let v = l[m[1]];
    for (const k of m[2].split('->').filter(Boolean)) v = v?.[k];
    v = v?.[m[3]];
    if (v === undefined || v === null) return null;
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
  const v = l[col];
  return v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function listeDe(brut: string): string[] {
  const s = brut.replace(/^\(/, '').replace(/\)$/, '');
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (const c of s) {
    if (c === '"') { q = !q; continue; }
    if (c === ',' && !q) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur !== '' || s.endsWith(',')) out.push(cur);
  return out;
}
function condition(col: string, expr: string): (l: Ligne) => boolean {
  const m = /^(not\.)?(eq|neq|gt|gte|lt|lte|in|is)\.([\s\S]*)$/.exec(expr);
  if (!m) throw new Error(`filtre illisible : ${col}=${expr}`);
  const [, non, op, v] = m;
  const f = (l: Ligne): boolean => {
    const x = valeur(l, col);
    switch (op) {
      case 'is': return v === 'null' ? x === null : v === 'true' ? x === 'true' : v === 'false' ? x === 'false' : false;
      case 'in': return x !== null && listeDe(v).includes(x);
      case 'eq': return x !== null && x === v;
      case 'neq': return x !== null && x !== v;
      case 'gt': return x !== null && x > v;
      case 'gte': return x !== null && x >= v;
      case 'lt': return x !== null && x < v;
      case 'lte': return x !== null && x <= v;
      default: return false;
    }
  };
  return non ? (l) => !f(l) : f;
}
function ou(expr: string): (l: Ligne) => boolean {
  const morceaux = listeDe(expr).map((x) => {
    const m = /^([^.]+(?:->>?[a-zA-Z0-9_]+)*)\.(.+)$/.exec(x.trim());
    if (!m) throw new Error(`or illisible : ${x}`);
    return condition(m[1], m[2]);
  });
  return (l) => morceaux.some((g) => g(l));
}
function filtresDe(url: URL): ((l: Ligne) => boolean)[] {
  const fs: ((l: Ligne) => boolean)[] = [];
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    fs.push(k === 'or' ? ou(v) : condition(k, v));
  }
  return fs;
}
const json = (corps: unknown, status = 200, entetes: Record<string, string> = {}) =>
  new Response(corps === null ? null : JSON.stringify(corps), { status, headers: { 'content-type': 'application/json', ...entetes } });

function postgrest(methode: string, url: URL, corps: string | undefined, h: Headers): Response {
  const t = decodeURIComponent(url.pathname.slice('/rest/v1/'.length));
  if (B.absentes.has(t)) {
    return json({ code: 'PGRST205', details: null, hint: null, message: `Could not find the table 'public.${t}' in the schema cache` }, 404);
  }
  const prefer = h.get('prefer') ?? '';
  const representation = /return=representation/.test(prefer);
  const cle = cleDe(t);
  const tab = table(t);
  const quand = new Date().toISOString();
  if (methode === 'POST') {
    const lus = JSON.parse(corps ?? '[]');
    const arr: Ligne[] = Array.isArray(lus) ? lus : [lus];
    const ignore = /resolution=ignore-duplicates/.test(prefer);
    const fusionne = /resolution=merge-duplicates/.test(prefer);
    const ecrites: Ligne[] = [];
    for (const l of arr) {
      const id = String(l[cle]);
      if (tab.has(id)) {
        if (ignore) continue;
        if (!fusionne) return json({ code: '23505', details: `Key (${cle})=(${id}) already exists.`, hint: null, message: `duplicate key value violates unique constraint "${t}_pkey"` }, 409);
        const ligne = { ...tab.get(id), ...structuredClone(l) };
        tab.set(id, ligne);
        ecrites.push(structuredClone(ligne));
        continue;
      }
      const ligne = { updated_at: quand, ...structuredClone(l) };
      tab.set(id, ligne);
      ecrites.push(structuredClone(ligne));
    }
    return representation ? json(ecrites, 201) : new Response(null, { status: 201 });
  }
  const fs = filtresDe(url);
  let vues = [...tab.values()].filter((l) => fs.every((f) => f(l)));
  if (methode === 'PATCH') {
    const patch = JSON.parse(corps ?? '{}');
    for (const l of vues) Object.assign(l, structuredClone(patch));
    return representation ? json(vues.map((l) => structuredClone(l)), 200) : new Response(null, { status: 204 });
  }
  if (methode === 'DELETE') {
    for (const l of vues) tab.delete(String(l[cle]));
    return representation ? json(vues, 200) : new Response(null, { status: 204 });
  }
  const ordre = url.searchParams.get('order');
  if (ordre) {
    const [c, sens] = [ordre.slice(0, ordre.lastIndexOf('.')), ordre.slice(ordre.lastIndexOf('.') + 1)];
    vues.sort((x, y) => { const a = valeur(x, c) ?? ''; const z = valeur(y, c) ?? ''; return (a < z ? -1 : a > z ? 1 : 0) * (sens.startsWith('desc') ? -1 : 1); });
  }
  const total = vues.length;
  const borne = Number(url.searchParams.get('limit') ?? 1000);
  vues = vues.slice(0, Math.min(borne, 1000));
  const compte = /count=exact/.test(prefer) ? { 'content-range': `0-${Math.max(0, vues.length - 1)}/${total}` } : {};
  if (methode === 'HEAD') return new Response(null, { status: 200, headers: compte });
  if (/vnd\.pgrst\.object/.test(h.get('accept') ?? '')) {
    if (vues.length !== 1) return json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }, 406);
    return json(vues[0], 200, compte);
  }
  return json(vues.map((l) => structuredClone(l)), 200, compte);
}

/* LES RPC, au plus près du SQL. */
function rpc(nom: string, a: Any): Response {
  if (B.absentes.has(`rpc:${nom}`)) return json({ code: 'PGRST202', message: `Could not find the function public.${nom}` }, 404);
  switch (nom) {
    case 'tete_du_numero': return json(B.tetes[String(a.n)] ?? { tiroir: 'clientes' });
    case 'fiches_du_numero': return json(B.fiches[String(a.n)] ?? []);
    /* 0293, ligne pour ligne : l'insertion ou la reprise du bail (même
       `p_par` : la nôtre, rendue), puis l'ordre d'un même numéro. */
    case 'garde_la_livraison_wa': {
      const bail = Math.max(Number(a.p_bail_s ?? 150), 30) * 1000;
      const tab = table('livraisons_wa');
      const quand = new Date().toISOString();
      let r = tab.get(String(a.p_id));
      if (!r) {
        r = {
          id: String(a.p_id), jeton: crypto.randomUUID(), corps: String(a.p_corps), numeros: [...(a.p_numeros ?? [])],
          a_des_messages: a.p_messages === true, recue_le: quand, prise_le: quand, prise_par: a.p_par, essais: 1,
          rangee_le: null, rangee_par: null, plantages: 0, derniere_erreur: null, abandonnee_le: null,
        };
        tab.set(r.id, r);
      } else if (!r.abandonnee_le && (r.prise_par === a.p_par || !r.prise_le || Date.parse(r.prise_le) < Date.now() - bail)) {
        r.essais = Number(r.essais) + (r.prise_par === a.p_par ? 0 : 1);
        r.prise_le = quand;
        r.prise_par = a.p_par;
      } else return json({ etat: 'deja' });
      const l = r;
      if (l.a_des_messages && !l.rangee_le && lignes('livraisons_wa').some((o) => o.id !== l.id && o.a_des_messages
        && o.numeros.some((n: string) => l.numeros.includes(n)) && o.recue_le < l.recue_le && !o.rangee_le && !o.abandonnee_le
        && (!o.prise_le || Date.parse(o.prise_le) < Date.now() - bail || o.derniere_erreur))) {
        l.prise_le = null;
        l.prise_par = null;
        return json({ etat: 'en_file' });
      }
      return json({ etat: 'gardee', jeton: l.jeton, essais: l.essais, rangee: !!l.rangee_le, plantages: l.plantages, recue_le: l.recue_le });
    }
    case 'prends_une_livraison_wa': {
      const bail = Math.max(Number(a.p_bail_s ?? 150), 30) * 1000;
      const toutes = lignes('livraisons_wa');
      const prise = toutes
        .filter((x) => !x.abandonnee_le && Date.parse(x.recue_le) < Date.now() - 60_000
          && (!x.prise_le || Date.parse(x.prise_le) < Date.now() - bail)
          && !(x.a_des_messages && !x.rangee_le && toutes.some((o) => o.id !== x.id && o.a_des_messages
            && o.numeros.some((n: string) => x.numeros.includes(n)) && o.recue_le < x.recue_le && !o.rangee_le && !o.abandonnee_le)))
        .sort((x, y) => (Number(!!y.a_des_messages) - Number(!!x.a_des_messages)) || (x.recue_le < y.recue_le ? -1 : x.recue_le > y.recue_le ? 1 : 0))[0];
      if (!prise) return json([]);
      prise.prise_le = new Date().toISOString();
      prise.prise_par = a.p_par;
      prise.essais = Number(prise.essais ?? 0) + 1;
      return json([structuredClone(prise)]);
    }
    case 'livraisons_wa_en_souffrance': return json(lignes('livraisons_wa').some((l) => !l.abandonnee_le
      && Date.parse(l.recue_le) < Date.now() - 60_000 && (!l.prise_le || Date.parse(l.prise_le) < Date.now() - 150_000)));
    default: return json({ code: 'PGRST202', message: `Could not find the function public.${nom}` }, 404);
  }
}

/* ── LE FAUX RÉSEAU, ET SES PANNES ───────────────────────────────────── */
/** `pend` : pendu jusqu'à la coupure de l'appelant. `apres` : la base FAIT
    l'écriture, puis la réponse se perd (pendue jusqu'à la coupure). `coupe` :
    connexion coupée. Un nombre : ce statut HTTP. `lent` : la réponse vient,
    `retard` ms virtuelles plus tard. `fait` : la base FAIT l'écriture, puis
    la passerelle rend `statut` (503 par défaut). `corps` : la base FAIT
    l'écriture, les en-têtes viennent (201), puis le corps se coupe. */
type Panne = { re: RegExp; methode?: string; mode: 'pend' | 'apres' | 'coupe' | 'lent' | 'fait' | 'corps' | number; fois: number; retard?: number; statut?: number };
let pannes: Panne[] = [];
const appels: { methode: string; url: string; quand: number }[] = [];
const LATENCE_MS = 40;
let compteurGraph = 0;
const panneSur = (methode: string, url: string): Panne | null => {
  for (const p of pannes) {
    if (p.fois <= 0) continue;
    if (p.methode && p.methode !== methode) continue;
    if (!p.re.test(url)) continue;
    p.fois -= 1;
    return p;
  }
  return null;
};
const attendsOuCoupe = (ms: number, signal?: AbortSignal | null): Promise<void> => new Promise((ok, ko) => {
  if (signal?.aborted) { ko(signal.reason ?? new DOMException('aborted', 'AbortError')); return; }
  const id = vraiSetTimeout(() => ok(), Math.max(0, ms / ACCEL));
  signal?.addEventListener('abort', () => { clearTimeout(id); ko(signal.reason ?? new DOMException('aborted', 'AbortError')); }, { once: true });
});
(globalThis as Any).fetch = async (entree: Any, init: Any = {}): Promise<Response> => {
  const req: Request | null = entree instanceof Request ? entree : null;
  const url = String(req ? req.url : entree);
  const methode = String(init.method ?? req?.method ?? 'GET').toUpperCase();
  let corps: string | undefined;
  if (init.body !== undefined && init.body !== null) {
    corps = typeof init.body === 'string' ? init.body
      : init.body instanceof Uint8Array ? new TextDecoder().decode(init.body)
      : init.body instanceof ArrayBuffer ? new TextDecoder().decode(new Uint8Array(init.body))
      : typeof init.body?.text === 'function' ? await init.body.text() : String(init.body);
  } else if (req && methode !== 'GET' && methode !== 'HEAD') corps = await req.text();
  const signal: AbortSignal | undefined = init.signal ?? req?.signal ?? undefined;
  const h = new Headers(init.headers ?? req?.headers ?? {});
  appels.push({ methode, url, quand: Date.now() });
  const p = panneSur(methode, url);
  await attendsOuCoupe(LATENCE_MS, signal);
  if (p?.mode === 'pend') {
    /* Pendu jusqu'à ce que l'appelant coupe : sans borne, il pend pour toujours. */
    await new Promise<void>((_ok, ko) => {
      if (!signal) return;
      if (signal.aborted) { ko(signal.reason); return; }
      signal.addEventListener('abort', () => ko(signal.reason ?? new DOMException('aborted', 'AbortError')), { once: true });
    });
  }
  if (p?.mode === 'coupe') throw new TypeError('upstream connect error or disconnect/reset before headers. reset reason: connection termination');
  if (typeof p?.mode === 'number') return json({ code: String(p.mode), message: 'panne simulee du banc' }, p.mode);
  if (p?.mode === 'lent') await attendsOuCoupe(p.retard ?? 3_000, signal);
  const reponse = repondsAuBanc(url, methode, corps, h);
  if (p?.mode === 'fait') return json({ code: String(p.statut ?? 503), message: 'panne simulee du banc, apres l ecriture' }, p.statut ?? 503);
  if (p?.mode === 'corps') {
    const flux = new ReadableStream({ start(c) { c.error(new TypeError('error reading a body from connection: connection reset')); } });
    return new Response(flux, { status: 201, headers: { 'content-type': 'application/json' } });
  }
  if (p?.mode === 'apres') {
    /* L'écriture est faite ; la réponse ne reviendra jamais. */
    await new Promise<void>((_ok, ko) => {
      if (!signal) return;
      if (signal.aborted) { ko(signal.reason); return; }
      signal.addEventListener('abort', () => ko(signal.reason ?? new DOMException('aborted', 'AbortError')), { once: true });
    });
  }
  return reponse;
};
function repondsAuBanc(url: string, methode: string, corps: string | undefined, h: Headers): Response {
  const u = new URL(url);
  if (u.origin === 'https://banc.supabase.co') {
    if (u.pathname.startsWith('/rest/v1/rpc/')) return rpc(u.pathname.slice('/rest/v1/rpc/'.length), corps ? JSON.parse(corps) : {});
    if (u.pathname.startsWith('/rest/v1/')) return postgrest(methode, u, corps, h);
    if (u.pathname.startsWith('/storage/v1/')) return json({ Key: u.pathname }, 200);
    if (u.pathname === '/functions/v1/whatsapp-automate') {
      B.automate.push(corps ? JSON.parse(corps) : {});
      return json(B.reponseAutomate, 200);
    }
    if (u.pathname === '/functions/v1/demande-submit') return json({ pris: false }, 200);
  }
  if (u.hostname === 'graph.facebook.com' && methode === 'GET' && /\/media-/.test(u.pathname)) {
    return json({ url: 'https://media.banc/fichier', mime_type: 'image/jpeg', file_size: 4 }, 200);
  }
  if (u.hostname === 'media.banc') return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  if (u.hostname === 'graph.facebook.com') {
    B.graph.push({ url, corps: corps ? JSON.parse(corps) : null });
    compteurGraph += 1;
    return json({ messages: [{ id: `wamid.out-${compteurGraph}` }] }, 200);
  }
  return json({ erreur: 'route inconnue du banc', url }, 404);
}

/* ── LE JOURNAL DE LA FONCTION ───────────────────────────────────────── */
const vraiLog = console.log;
const vraiErreur = console.error;
const vraiWarn = console.warn;
/** Un plantage hors de la base, une fois, quand le journal dit ce motif
    (le code qui suit le geste plante : ni la base ni la requête n'y sont). */
let plantageSur: RegExp | null = null;
const capte = (genre: string) => (...a: Any[]) => {
  const ligne = a.map((x) => (typeof x === 'string' ? x : ascii(x))).join(' ');
  B?.journal.push(`${genre} ${ligne}`);
  if (genre === 'log' && plantageSur && plantageSur.test(ligne)) {
    plantageSur = null;
    throw new Error('plantage simule du banc, apres le geste');
  }
};
const dit = (s: string) => vraiLog(s);

/* ── LA FONCTION, CHARGÉE UNE FOIS ───────────────────────────────────── */
const ENV: Record<string, string> = {
  WA_APP_SECRET: 'secret-de-l-app', WA_VERIFY_TOKEN: 'jeton-de-verification', CLE_SERVICE: 'cle-service-du-banc',
  SUPABASE_URL: 'https://banc.supabase.co', WA_TOKEN: 'jeton-meta', WA_PHONE_ID: 'PHONE',
  VAPID_PUBLIC: 'pub', VAPID_PRIVATE: 'priv', SUPABASE_ANON_KEY: 'anon',
};
const enFond: Promise<unknown>[] = [];
const avecTacheDeFond = (oui: boolean) => {
  if (oui) (globalThis as Any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { enFond.push(p); } };
  else delete (globalThis as Any).EdgeRuntime;
};
/** Tout ce qui tourne en tâche de fond, tâches nées en route comprises. */
async function attendsLeFond(): Promise<void> {
  while (enFond.length > 0) await Promise.allSettled(enFond.splice(0));
}
type Porte = (req: Request) => Promise<Response>;
let porte: Porte | null = null;
async function chargeLeWebhook(): Promise<Porte> {
  if (porte) return porte;
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-l-accuse-a-meta-fonction');
  mkdirSync(dossier, { recursive: true });
  (globalThis as Any).__vraiSupabase = vraiSupabase;
  (globalThis as Any).__fauxWebPush = {
    setVapidDetails: () => {},
    sendNotification: async (_s: Any, charge: string) => { B.pushs.push(JSON.parse(charge)); },
  };
  const cale = path.join(dossier, 'cales.mjs');
  writeFileSync(cale, `export const createClient = (...a) => globalThis.__vraiSupabase.createClient(...a);
export default { setVapidDetails: (...a) => globalThis.__fauxWebPush.setVapidDetails(...a), sendNotification: (...a) => globalThis.__fauxWebPush.sendNotification(...a) };
`);
  const url = pathToFileURL(cale).href;
  const src = lit(F_HOOK).split("'npm:@supabase/supabase-js@2'").join(`'${url}'`).split("'npm:web-push@3.6.7'").join(`'${url}'`);
  const { code } = await transform(src, { loader: 'ts', format: 'esm' });
  const fichier = path.join(dossier, 'whatsapp-webhook.mjs');
  writeFileSync(fichier, code);
  let h: Porte | null = null;
  (globalThis as Any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (x: Porte) => { h = x; } };
  await import(pathToFileURL(fichier).href);
  if (!h) throw new Error('whatsapp-webhook n ouvre pas sa porte (Deno.serve)');
  porte = h;
  return h;
}

/* ── META ────────────────────────────────────────────────────────────── */
const signe = (c: string) => `sha256=${createHmac('sha256', ENV.WA_APP_SECRET).update(Buffer.from(c, 'utf8')).digest('hex')}`;
const empreinte = (c: string) => createHash('sha256').update(Buffer.from(c, 'utf8')).digest('hex');
let compteurMeta = 0;
const message = (from: string, texte: string) => {
  compteurMeta += 1;
  return { from, id: `wamid.in-${compteurMeta}`, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: texte } };
};
const image = (from: string) => {
  compteurMeta += 1;
  return { from, id: `wamid.in-${compteurMeta}`, timestamp: String(Math.floor(Date.now() / 1000)), type: 'image', image: { id: `media-${compteurMeta}`, mime_type: 'image/jpeg' } };
};
const livraison = (msgs: Any[], statuts: Any[] = []) => JSON.stringify({
  object: 'whatsapp_business_account',
  entry: [{ id: 'waba', changes: [{ field: 'messages', value: {
    messaging_product: 'whatsapp', metadata: { phone_number_id: 'PHONE' },
    ...(msgs.length ? { contacts: msgs.map((m) => ({ wa_id: m.from, profile: { name: 'Profil' } })), messages: msgs } : {}),
    ...(statuts.length ? { statuses: statuts } : {}),
  } }] }],
});
const deMeta = (c: string) => new Request('https://banc.supabase.co/functions/v1/whatsapp-webhook', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': signe(c) }, body: c,
});
const duCron = (cle: string, corps: Any = { rattrapage: true }) => new Request('https://banc.supabase.co/functions/v1/whatsapp-webhook', {
  method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${cle}` }, body: JSON.stringify(corps),
});

/* ── LES RÈGLES ──────────────────────────────────────────────────────── */
let echecs = 0;
let passes = 0;
const vrai = (nom: string, ok: boolean, detail?: unknown) => {
  if (ok) { passes += 1; dit(`OK    ${nom}`); return; }
  echecs += 1;
  dit(`ECHEC ${nom}${detail === undefined ? '' : ` : ${ascii(detail).slice(0, 600)}`}`);
};
const vaut = (nom: string, attendu: unknown, recu: unknown) => vrai(nom, JSON.stringify(attendu) === JSON.stringify(recu), { attendu, recu });
/** Une règle du banc : une base neuve, le journal capté, rien ne pend plus de 20 s réelles. */
async function regle(nom: string, f: () => Promise<void>): Promise<void> {
  B = nouvelleBase();
  pannes = [];
  plantageSur = null;
  appels.length = 0;
  enFond.length = 0;
  avecTacheDeFond(true);
  console.log = capte('log');
  console.error = capte('erreur');
  console.warn = capte('warn');
  let fini = false;
  try {
    await Promise.race([
      f().then(() => { fini = true; }),
      new Promise((_ok, ko) => vraiSetTimeout(() => { if (!fini) ko(new Error('le banc pend plus de 20 s reelles')); }, 20_000)),
    ]);
  } catch (e) {
    console.log = vraiLog;
    vrai(`${nom} : ne plante pas`, false, String((e as Error)?.stack ?? e).split('\n').slice(0, 3).join(' / '));
  } finally {
    console.log = vraiLog;
    console.error = vraiErreur;
    console.warn = vraiWarn;
  }
}

/* ── LE BANC ─────────────────────────────────────────────────────────── */
const URL_DU_HOOK = 'https://banc.supabase.co/functions/v1/whatsapp-webhook';
const iso = (ms: number) => new Date(ms).toISOString();
const boite = () => table('livraisons_wa');
const auJournal = (re: RegExp) => B.journal.some((x) => re.test(x));
const statut = (id: string, status: string, a: string) => ({ id, status, timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: a });
/** Une livraison déjà dans la boîte, en plan depuis deux minutes (bail libre). */
function posee(corps: string, o: Ligne = {}): Ligne {
  let numeros: string[] = [];
  try { numeros = (JSON.parse(corps).entry?.[0]?.changes?.[0]?.value?.messages ?? []).map((m: Any) => String(m.from)); } catch { /* corps illisible */ }
  const l: Ligne = {
    id: empreinte(corps), jeton: crypto.randomUUID(), corps, numeros, a_des_messages: numeros.length > 0,
    recue_le: iso(Date.now() - 120_000), prise_le: null, prise_par: null, essais: 1, rangee_le: null,
    rangee_par: null, plantages: 0, derniere_erreur: null, abandonnee_le: null, ...o,
  };
  boite().set(l.id, l);
  return l;
}
/** Une fausse cliente : rien que des chiffres d'essai, jamais un vrai numéro. */
let compteurNumeros = 100;
const numero = () => `2299000${String((compteurNumeros += 1)).padStart(4, '0')}`;

async function banc(): Promise<void> {
  const h = await chargeLeWebhook();
  const CLE = ENV.CLE_SERVICE;

  await regle('l accuse d abord', async () => {
    /* La chauffe : le premier appel du processus paie sa compilation, et
       l'horloge du banc la multiplie par quarante. */
    await attendsLeFond();
    await (await h(deMeta(livraison([message(numero(), 'chauffe')])))).text();
    await attendsLeFond();
    B = nouvelleBase();
    appels.length = 0;
    const n = numero();
    pannes.push({ re: /\/rpc\/fiches_du_numero/, mode: 'lent', retard: 8_000, fois: 1 });
    const m = message(n, 'Je voudrais une place samedi');
    const c = livraison([m]);
    const t = Date.now();
    const r = await h(deMeta(c));
    const duree = Date.now() - t;
    const corps = await r.json();
    vaut('un message : 200 a Meta, la livraison gardee', [200, true], [r.status, corps.gardee]);
    vrai('... en quelques secondes (une ecriture), avant le rangement et avant l automate',
      duree < 6_000 && table('messages_wa').size === 0 && B.automate.length === 0,
      { duree, messages: table('messages_wa').size, automate: B.automate.length });
    const l = boite().get(empreinte(c));
    vrai('... la boite porte la livraison : l empreinte des octets, le corps, le numero, le bail',
      !!l && l.corps === c && l.numeros.includes(n) && l.a_des_messages === true && !!l.prise_par && l.essais === 1, l);
    await attendsLeFond();
    const ligne = table('messages_wa').get(`wa-${m.id}`);
    vaut('... puis en tache de fond : rangee, marquee de sa livraison, le geste pose une fois, confiee une fois a l automate, effacee',
      [true, l?.jeton, true, 1, 0], [!!ligne, ligne?.data?.livraison, !!l?.rangee_le, B.automate.length, boite().size]);
    vrai('... le journal dit « livraison gardee » puis « livraison · entendue »', auJournal(/livraison gard.e/) && auJournal(/livraison · entendue/));
  });

  await regle('le doublon', async () => {
    const n = numero();
    pannes.push({ re: /\/rpc\/fiches_du_numero/, mode: 'lent', retard: 3_000, fois: 1 });
    const c = livraison([message(n, 'Une place jeudi')]);
    const r1 = await h(deMeta(c));
    const r2 = await h(deMeta(c));
    const [a, b] = [await r1.json(), await r2.json()];
    vaut('la meme livraison deux fois pendant son traitement : 200 les deux fois, la seconde « deja »',
      [200, 200, true, 'deja'], [r1.status, r2.status, a.gardee, b.etat]);
    await attendsLeFond();
    vaut('... un seul message, un seul tour de l automate', [1, 1], [table('messages_wa').size, B.automate.length]);
    const r3 = await h(deMeta(c));
    await attendsLeFond();
    vaut('... relivree apres coup : gardee a nouveau, AUCUN geste rejoue, la boite se vide',
      [200, 1, 1, 0], [r3.status, table('messages_wa').size, B.automate.length, boite().size]);
  });

  await regle('la garde injoignable', async () => {
    const n = numero();
    pannes.push({ re: /\/rpc\/garde_la_livraison_wa/, mode: 'pend', fois: 2 });
    const c = livraison([message(n, 'Une place lundi')]);
    const t = Date.now();
    const r = await h(deMeta(c));
    const duree = Date.now() - t;
    vaut('la garde pend deux fois : 503 a Meta, retry-after 30, Meta relivrera', [503, '30'], [r.status, r.headers.get('retry-after')]);
    vrai('... en moins de 15 s (Meta coupe vers 20 s)', duree < 15_000, { duree });
    await attendsLeFond();
    vaut('... rien ne s est joue : ni boite, ni message, ni automate', [0, 0, 0], [boite().size, table('messages_wa').size, B.automate.length]);
    vrai('... le journal dit BASE INJOIGNABLE', auJournal(/BASE INJOIGNABLE/));
    pannes = [{ re: /\/rpc\/garde_la_livraison_wa/, mode: 503, fois: 1 }, { re: /\/rpc\/garde_la_livraison_wa/, mode: 'coupe', fois: 1 }];
    const r2 = await h(deMeta(livraison([message(n, 'Une place mardi')])));
    vaut('... un 503 puis une connexion coupee : 503 aussi', 503, r2.status);
    await attendsLeFond();
  });

  await regle('la garde ecrite, sa reponse perdue', async () => {
    const n = numero();
    pannes.push({ re: /\/rpc\/garde_la_livraison_wa/, mode: 'apres', fois: 1 });
    const c = livraison([message(n, 'Une place mercredi')]);
    const r = await h(deMeta(c));
    const corps = await r.json();
    const l = boite().get(empreinte(c));
    vaut('la garde ecrite mais sa reponse perdue : le second essai (le meme p_par) la reprend, 200, un essai compte',
      [200, true, 1], [r.status, corps.gardee, l?.essais]);
    await attendsLeFond();
    vaut('... rangee et confiee une fois, la boite vide', [1, 1, 0], [table('messages_wa').size, B.automate.length, boite().size]);
  });

  await regle('une lecture en 503 avant le rangement', async () => {
    const n = numero();
    pannes.push({ re: /\/rpc\/tete_du_numero/, mode: 503, fois: 1 });
    const c = livraison([message(n, 'Une place vendredi')]);
    const r = await h(deMeta(c));
    await attendsLeFond();
    vaut('une lecture en 503 avant le rangement : rien ne se joue, l essai suivant range et confie UNE fois',
      [200, 1, 1, 0], [r.status, table('messages_wa').size, B.automate.length, boite().size]);
    vrai('... le journal dit « base instable, rien ne se joue »', auJournal(/base instable, rien ne se joue/));
  });

  await regle('le rangement en erreur', async () => {
    const n = numero();
    pannes.push({ re: /\/rest\/v1\/messages_wa/, methode: 'POST', mode: 500, fois: 1 });
    const c = livraison([message(n, 'Une place samedi matin')]);
    const r = await h(deMeta(c));
    await attendsLeFond();
    vaut('le rangement en 500 : rien ne se joue, l essai suivant range et confie UNE fois',
      [200, 1, 1, 0], [r.status, table('messages_wa').size, B.automate.length, boite().size]);
    vrai('... le journal le dit au rangement', auJournal(/rien ne se joue.*le rangement/));
  });

  await regle('le rangement fait, sa reponse perdue', async () => {
    const n = numero();
    pannes.push({ re: /\/rest\/v1\/messages_wa/, methode: 'POST', mode: 'apres', fois: 1 });
    const m = message(n, 'Une place dimanche');
    const r = await h(deMeta(livraison([m])));
    await attendsLeFond();
    vaut('le rangement ecrit mais sa reponse perdue : l essai suivant reconnait la marque, et le confie UNE fois (pas zero)',
      [200, 1, 1, 0], [r.status, table('messages_wa').size, B.automate.length, boite().size]);
  });

  await regle('le geste une fois', async () => {
    const n = numero();
    const m = message(n, 'Une place tot le matin');
    const c = livraison([m]);
    const l = posee(c, { rangee_le: iso(Date.now() - 100_000) });
    table('messages_wa').set(`wa-${m.id}`, { id: `wa-${m.id}`, data: { id: `wa-${m.id}`, waId: m.id, sens: 'entrant', numero: n, texte: 'x', livraison: l.jeton } });
    const r = await h(duCron(CLE));
    await attendsLeFond();
    vaut('la reprise relit une livraison dont les gestes sont deja joues : 202, aucun geste rejoue, la boite se vide',
      [202, 0, 0], [r.status, B.automate.length, boite().size]);
    vrai('... le journal dit « aucun geste rejoue »', auJournal(/aucun geste rejou/));
  });

  await regle('un geste joue, puis la base flanche', async () => {
    const n = numero();
    B.tetes[n] = { tiroir: 'prestataires' };
    pannes.push({ re: /\/rest\/v1\/staff/, methode: 'GET', mode: 503, fois: 1 });
    const r = await h(deMeta(livraison([message(n, 'Le devis est pret')])));
    await attendsLeFond();
    const lectures = appels.filter((x) => /\/rest\/v1\/staff/.test(x.url)).length;
    vaut('apres le rangement, une lecture en 503 ne fait rien rejouer : un essai, une lecture, la boite vide',
      [200, 1, 1, 0], [r.status, table('messages_wa').size, lectures, boite().size]);
    vrai('... et la livraison ne se retente pas', !auJournal(/on retentera/) && !auJournal(/rien ne se joue/));
  });

  await regle('la base malade plus de 25 s, puis la reprise', async () => {
    const n = numero();
    pannes.push({ re: /\/rpc\/tete_du_numero/, mode: 503, fois: 1_000 });
    const m = message(n, 'Une place apres le travail');
    const c = livraison([m]);
    const t = Date.now();
    const r = await h(deMeta(c));
    await attendsLeFond();
    const duree = Date.now() - t;
    const l = boite().get(empreinte(c));
    vaut('la base malade : 200 a Meta, rien ne se joue, la livraison lachee pour la reprise (bail rendu, erreur notee, pas de cote)',
      [200, 0, 0, true, null, null], [r.status, table('messages_wa').size, B.automate.length, !!l?.derniere_erreur, l?.prise_le ?? null, l?.abandonnee_le ?? null]);
    vrai('... lachee dans les 35 s : il reste a l automate ses 120 s avant le mur', duree < 35_000 && duree > 15_000, { duree });
    await patiente(65_000);
    const r2 = await h(duCron(CLE));
    await attendsLeFond();
    vaut('... la reprise pendant que la base est encore malade : 202, rien ne se joue, la livraison reste, une prise de plus, aucun plantage',
      [202, 0, true, 2, 0, null], [r2.status, B.automate.length, !!boite().get(l?.id), boite().get(l?.id)?.essais, boite().get(l?.id)?.plantages, boite().get(l?.id)?.abandonnee_le ?? null]);
    pannes = [];
    const r3 = await h(duCron(CLE));
    await attendsLeFond();
    vaut('... la base guerie, la reprise la passe : un message, un tour, la boite vide',
      [202, 1, 1, 0], [r3.status, table('messages_wa').size, B.automate.length, boite().size]);
  });

  await regle('la porte de la reprise', async () => {
    const n = numero();
    posee(livraison([message(n, 'Une place')]));
    const r = await h(duCron('pas-la-cle'));
    const corps = await r.json();
    await attendsLeFond();
    vaut('la reprise sans la cle de service : 401 « reserve au cron », rien ne se reprend',
      [401, 'réservé au cron', 1, 0], [r.status, corps.erreur, boite().size, B.automate.length]);
    vrai('... le refus se dit au journal, en longueurs seules', auJournal(/cl. refus.e/) && auJournal(/attendueLg/) && !B.journal.some((x) => x.includes('pas-la-cle')));
    const tenue = posee(livraison([message(numero(), 'Une autre place')]), { prise_le: iso(Date.now()), prise_par: crypto.randomUUID() });
    const r2 = await h(duCron(CLE));
    await attendsLeFond();
    vrai('... la bonne cle : 202, et une livraison tenue par un autre (bail en cours) n est pas prise', r2.status === 202 && !!boite().get(tenue.id) && boite().get(tenue.id)?.essais === 1,
      { status: r2.status, tenue: boite().get(tenue.id) });
  });

  await regle('la tolerance apres dix minutes', async () => {
    const n = numero();
    const c = livraison([message(n, 'Une place vers midi')]);
    posee(c, { recue_le: iso(Date.now() - 11 * 60_000) });
    pannes.push({ re: /\/rpc\/fiches_du_numero/, mode: 503, fois: 1_000 });
    const r = await h(duCron(CLE));
    await attendsLeFond();
    vaut('en plan depuis dix minutes, une lecture manque : la livraison se range quand meme, une fois, la boite se vide',
      [202, 1, 1, 0], [r.status, table('messages_wa').size, B.automate.length, boite().size]);
    vrai('... sans relire la table des clientes page par page', !appels.some((x) => /\/rest\/v1\/clients/.test(x.url)) && auJournal(/pas de lecture par pages/));
  });

  await regle('la boite absente', async () => {
    const n = numero();
    B.absentes.add('rpc:garde_la_livraison_wa');
    const m = message(n, 'Une place en fin de semaine');
    const r = await h(deMeta(livraison([m])));
    const corps = await r.json();
    vaut('sans 0293 (la garde absente) : le chemin d avant, le bilan rendu a Meta, le message range avant la reponse',
      [200, 1, undefined, 1], [r.status, corps.recus, corps.gardee, table('messages_wa').size]);
    await attendsLeFond();
    vaut('... confie une fois, sans marque de livraison', [1, undefined], [B.automate.length, table('messages_wa').get(`wa-${m.id}`)?.data?.livraison]);
    vrai('... le journal dit « le chemin d avant »', auJournal(/chemin d avant/));
  });

  await regle('sans tache de fond', async () => {
    const n = numero();
    avecTacheDeFond(false);
    const r = await h(deMeta(livraison([message(n, 'Une place au plus tot')])));
    const corps = await r.json();
    vaut('sans tache de fond : le chemin d avant, sans un appel a la boite, l automate attendu avant la reponse',
      [200, 1, 0, 1], [r.status, corps.recus, appels.filter((x) => /livraison/.test(x.url)).length, B.automate.length]);
  });

  await regle('le controle de sante', async () => {
    posee(livraison([message(numero(), 'a')]));
    posee(livraison([message(numero(), 'b')]), { abandonnee_le: iso(Date.now()) });
    const brut = await (await h(new Request(URL_DU_HOOK))).text();
    const s = JSON.parse(brut);
    vaut('le controle de sante dit la version du jour, tot, et la boite : une en attente, une de cote, depuis deux minutes',
      /* La version avance à chaque lot, qui préfixe la sienne (16 et 18 décembre 2026) : au moins
         celle du 15-b, dite tôt dans la réponse, et qui garde la phrase de l'accusé à Meta. */
      [true, true, true, 1, 1, true], [(/^(\d{4}-\d{2}-\d{2}-[a-z]) /.exec(String(s.version))?.[1] ?? '') >= '2026-12-15-b' && String(s.version).includes('2026-12-15-b · la réception accuse d abord'),
        brut.indexOf(String(s.version).slice(0, 12)) < 200, s.boite?.lue, s.boite?.enAttente, s.boite?.rangeesDeCote,
        Number(s.boite?.plusAncienneS) >= 119 && Number(s.boite?.plusAncienneS) <= 125]);
    B.absentes.add('livraisons_wa');
    const r2 = await h(new Request(URL_DU_HOOK));
    const s2 = await r2.json();
    vaut('... sans la boite (0293 pas passee) : il repond quand meme, « lue » non', [200, false], [r2.status, s2.boite?.lue]);
  });

  await regle('des accuses seuls', async () => {
    const n = numero();
    table('envois').set('env-1', { id: 'env-1', data: { waMessageId: 'wamid.out-77', etat: 'remis' } });
    pannes.push({ re: /\/rest\/v1\/envois/, methode: 'GET', mode: 503, fois: 1 });
    const r = await h(deMeta(livraison([], [statut('wamid.out-77', 'read', n)])));
    await attendsLeFond();
    vaut('des accuses seuls, la premiere lecture en 503 : l essai suivant les pose, « lu », la boite vide',
      [200, 'lu', 0], [r.status, table('envois').get('env-1')?.data?.etat, boite().size]);
  });

  await regle('le journal des envois ne recule pas', async () => {
    const n = numero();
    table('envois').set('env-2', { id: 'env-2', data: { waMessageId: 'wamid.out-78', etat: 'lu' } });
    table('envois').set('env-3', { id: 'env-3', data: { waMessageId: 'wamid.out-79', etat: 'en-route' } });
    await h(deMeta(livraison([], [statut('wamid.out-78', 'delivered', n), statut('wamid.out-79', 'delivered', n)])));
    await attendsLeFond();
    vaut('un « remis » relu apres un « lu » ne l efface pas ; apres « en route », il avance',
      ['lu', 'remis'], [table('envois').get('env-2')?.data?.etat, table('envois').get('env-3')?.data?.etat]);
  });

  await regle('l ordre d un meme numero', async () => {
    const n = numero();
    const m1 = message(n, 'Premier message');
    posee(livraison([m1]), { derniere_erreur: 'base instable' });
    const m2 = message(n, 'Second message');
    const r = await h(deMeta(livraison([m2])));
    const corps = await r.json();
    vaut('une livraison plus ancienne du meme numero est en plan : la nouvelle attend son tour (200 « en_file »), rien ne se joue',
      [200, 'en_file', 0, 0, 2], [r.status, corps.etat, B.automate.length, table('messages_wa').size, boite().size]);
    await patiente(65_000);
    const r2 = await h(duCron(CLE));
    await attendsLeFond();
    vaut('... la reprise les passe dans l ordre d arrivee, puis la boite se vide',
      [202, [[m1.id], [m2.id]], 0], [r2.status, B.automate.map((x) => x.waIds), boite().size]);
  });

  await regle('la livraison empoisonnee', async () => {
    const poison = posee('{"object":"whatsapp_business_account","entry":5}', { essais: 7, plantages: 2 });
    const illisible = posee('pas du json');
    const vieille = posee(livraison([message(numero(), 'Une place hier')]), { recue_le: iso(Date.now() - 25 * 3_600_000) });
    pannes.push({ re: /\/rest\/v1\/messages_wa/, methode: 'POST', mode: 503, fois: 1_000 });
    await h(duCron(CLE));
    await attendsLeFond();
    const v = boite().get(vieille.id);
    vaut('un jour entier en plan, la base encore malade : rangee de cote, gardee ; la reprise s arrete la (base malade)',
      [true, 0, 7], [!!v?.abandonnee_le, B.automate.length, boite().get(poison.id)?.essais]);
    /* Le cron rappelle chaque minute : trois passages au plus (la reprise
       s'arrête à 25 s, et le banc va quarante fois plus vite). */
    for (let k = 0; k < 3 && !(boite().get(poison.id)?.abandonnee_le && boite().get(illisible.id)?.abandonnee_le); k += 1) {
      await h(duCron(CLE));
      await attendsLeFond();
    }
    const p = boite().get(poison.id);
    const i = boite().get(illisible.id);
    vaut('... qui plante trois fois hors de la base, ou se lit mal : rangee de cote, GARDEE, jamais effacee',
      [8, 3, true, true], [p?.essais, p?.plantages, !!p?.abandonnee_le, !!i?.abandonnee_le]);
    vrai('... le journal le dit', auJournal(/LIVRAISON RANG.E DE C.T./));
  });

  await regle('le geste pose, sa reponse perdue', async () => {
    const n = numero();
    pannes.push({ re: /\/rest\/v1\/livraisons_wa/, methode: 'PATCH', mode: 'fait', statut: 503, fois: 1 });
    const c = livraison([message(n, 'Une place lundi matin')]);
    const r = await h(deMeta(c));
    await attendsLeFond();
    vaut('le geste une fois pose par la base, sa reponse en 503 : l essai suivant (le meme porteur) s y reconnait et confie UNE fois',
      [200, 1, 1, 0], [r.status, table('messages_wa').size, B.automate.length, boite().size]);
  });

  await regle('le geste pose, sa reponse perdue, puis la reprise', async () => {
    const n = numero();
    const c = livraison([message(n, 'Une place mardi matin')]);
    const l = posee(c);
    pannes.push({ re: /\/rest\/v1\/livraisons_wa/, methode: 'PATCH', mode: 'fait', statut: 503, fois: 1 });
    await h(duCron(CLE));
    await attendsLeFond();
    vaut('dans la reprise : rien ne joue, la livraison lachee REND son geste (rangee_le efface), pour le porteur suivant',
      [0, true, null, null], [B.automate.length, !!boite().get(l.id), boite().get(l.id)?.rangee_le ?? null, boite().get(l.id)?.rangee_par ?? null]);
    await h(duCron(CLE));
    await attendsLeFond();
    vaut('... la reprise suivante (un autre porteur) confie UNE fois, la boite se vide', [1, 1, 0], [table('messages_wa').size, B.automate.length, boite().size]);
  });

  await regle('l ordre pendant les pauses', async () => {
    const n = numero();
    pannes.push({ re: /\/rpc\/tete_du_numero/, mode: 503, fois: 1_000 });
    const m1 = message(n, 'Premier, pendant la panne');
    const r1 = await h(deMeta(livraison([m1])));
    await patiente(4_000);
    const m2 = message(n, 'Second, pendant les pauses du premier');
    const r2 = await h(deMeta(livraison([m2])));
    const c2 = await r2.json();
    vaut('une livraison qui se retente le dit : la suivante du meme numero attend son tour (« en_file »)', [200, 200, 'en_file'], [r1.status, r2.status, c2.etat]);
    pannes = [];
    await attendsLeFond();
    await patiente(65_000);
    await h(duCron(CLE));
    await attendsLeFond();
    vaut('... la base guerie : la premiere, puis la seconde, dans l ordre ; la boite vide', [[[m1.id], [m2.id]], 0], [B.automate.map((x) => x.waIds), boite().size]);
  });

  await regle('le coffre en panne', async () => {
    const n = numero();
    pannes.push({ re: /\/storage\/v1\//, mode: 503, fois: 1_000 });
    const m = image(n);
    const r = await h(deMeta(livraison([m])));
    await attendsLeFond();
    const ligne = table('messages_wa').get(`wa-${m.id}`);
    vaut('le coffre (les pieces) en 503 : le message se range sans sa piece, UNE fois, sans se retenter',
      [200, true, false, 1, 0], [r.status, !!ligne, !!ligne?.data?.piece?.chemin, B.automate.length, boite().size]);
    vrai('... et la base n est pas dite instable', !auJournal(/rien ne se joue/) && auJournal(/d.p.t refus/));
  });

  await regle('une erreur 4xx du rangement', async () => {
    const n = numero();
    pannes.push({ re: /\/rest\/v1\/messages_wa/, methode: 'POST', mode: 400, fois: 1_000 });
    const r = await h(deMeta(livraison([message(n, 'Une place jeudi soir')])));
    await attendsLeFond();
    const posts = appels.filter((x) => x.methode === 'POST' && /\/rest\/v1\/messages_wa/.test(x.url)).length;
    vaut('le rangement refuse par la requete (400) : le chemin d avant, un seul essai, la boite vide',
      [200, 1, 0], [r.status, posts, boite().size]);
    vrai('... le journal dit ECHEC ECRITURE, pas « rien ne se joue »', auJournal(/CHEC .CRITURE/) && !auJournal(/rien ne se joue/));
  });

  await regle('une ecriture lente apres le rangement', async () => {
    const n = numero();
    pannes.push({ re: /\/rest\/v1\/livraisons_wa/, methode: 'PATCH', mode: 'lent', retard: 15_000, fois: 1 });
    const r = await h(deMeta(livraison([message(n, 'Une place vendredi soir')])));
    await attendsLeFond();
    vaut('le message range, le geste une fois met 15 s : il passe (25 s apres le rangement), confie UNE fois, sans se retenter',
      [200, 1, 0, false], [r.status, B.automate.length, boite().size, auJournal(/le geste une fois/)]);
  });

  /* SECONDE RELECTURE DU 15 DÉCEMBRE 2026. */
  await regle('un plantage apres le geste, dans la reprise', async () => {
    const n = numero();
    const l = posee(livraison([message(n, 'Une place samedi midi')]));
    plantageSur = /automate . numeros confies/;
    const r = await h(duCron(CLE));
    await attendsLeFond();
    vaut('la reprise joue le geste, puis plante hors de la base : reprise dans la meme minute, la porte est fermee, rien n est rejoue, la boite se vide',
      [202, 1, 1, false], [r.status, table('messages_wa').size, B.automate.length, boite().has(l.id)]);
    vrai('... le journal dit le plantage et « aucun geste rejoue »', auJournal(/LIVRAISON EN .CHEC/) && auJournal(/aucun geste rejou/));
  });

  await regle('le rangement fait, son corps coupe', async () => {
    const n = numero();
    pannes.push({ re: /\/rest\/v1\/messages_wa/, methode: 'POST', mode: 'corps', fois: 1 });
    const r = await h(deMeta(livraison([message(n, 'Une place dimanche soir')])));
    await attendsLeFond();
    vaut('le rangement ecrit, les en-tetes viennent, le corps se coupe : la base a manque, l essai suivant reconnait la marque et confie UNE fois',
      [200, 1, 1, 0], [r.status, table('messages_wa').size, B.automate.length, boite().size]);
    vrai('... dit « rien ne se joue », jamais ECHEC ECRITURE', auJournal(/rien ne se joue/) && !auJournal(/CHEC .CRITURE/));
  });

  /* LE TEXTE QUI PORTE LA RÈGLE. */
  const sql = lit(F_MIGRATION);
  vrai('0293 : la boite sous RLS, fermee a anon et authenticated, ses fonctions au seul service_role',
    /enable row level security/.test(sql) && /revoke all on public\.livraisons_wa from anon, authenticated/.test(sql)
      && (sql.match(/grant execute on function public\.[a-z_]+\([^)]*\) to service_role/g) ?? []).length === 2
      && (sql.match(/revoke execute on function/g) ?? []).length === 3);
  vrai('0293 : rien ne s efface ni ne se rejoue (ni delete, ni truncate, ni drop), le cron se repose par unschedule',
    !/\b(delete from|truncate|drop table)\b/i.test(sql) && /cron\.unschedule\(jobid\) from cron\.job where jobname = 'reception-wa-rattrapage'/.test(sql));
  vrai('0293 : le cron n appelle que si une livraison attend', /where public\.livraisons_wa_en_souffrance\(\)/.test(sql));
  vrai('0293 : la boite porte qui a pose le geste et les plantages, et la garde rend les plantages',
    /rangee_par\s+uuid/.test(sql) && /plantages\s+integer not null default 0/.test(sql) && /'plantages', r\.plantages/.test(sql));
}

await banc().catch((e) => { echecs += 1; dit(`ECHEC le banc plante : ${String((e as Error)?.stack ?? e).split('\n').slice(0, 3).join(' / ')}`); });
dit(`\n${passes} regle(s) tenue(s), ${echecs} echec(s).`);
process.exit(echecs === 0 ? 0 : 1);
