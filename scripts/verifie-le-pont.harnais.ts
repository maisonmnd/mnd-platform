/* LE PONT DES ASSISTANTS, ÉPROUVÉ · 15 décembre 2026.
   `node scripts/verifie-le-pont.mjs` (et `--prouve`).

   ① Le cerveau pur (`shared/pont-pur`) : les genres, les statuts, le filtre
      des textes (vide, trop long, des guillemets, un numéro), les faits, le
      dépôt relu, la réponse de celui qui reçoit (qui passe à quoi, avec
      quoi), la pastille, la ligne de l'écran, les lignes du guetteur, la
      notification sans objet.
   ② La VRAIE fonction `assistants-maison`, regroupée depuis le dépôt, contre
      une base et un push-notify simulés : pont.deposer (le filtre, à soi,
      à un inconnu, le fil d'un autre, le message pressé qui prévient le
      porteur de celui qui dort, une fois, jamais la nuit, jamais s'il est
      éveillé), pont.lire (les siens seulement, « déposé » devient « reçu »,
      les retours livrés UNE fois, regarder sans marquer), pont.repondre
      (en cours, fait, refusé, question, oui attendu avec SA carte, clos ne
      se rouvre pas, pas celui d'un autre), le passage qui compte.
   ③ La ligne de commande (`--essai`, jeton masqué) et le guetteur, lancé
      pour de vrai contre un petit serveur local : consignes ET pont, une
      ligne par nouveauté, une fois, rien du jeton, `marquer: false`.
   ④ Le câblage : 0290 (les genres et statuts du module pur, la RLS, lecture
      seule pour la direction, pas de temps réel), le contrat, l'écran, la
      charte, l'installateur d'Onyx, les textes sans tiret long.
   Les fiches, numéros et textes du banc sont inventés : rien de réel ici. */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import {
  COMPTE_RENDU_AU_PLUS, CONTENU_AU_PLUS, GENRES_DU_PONT, MESSAGES_LUS_AU_PLUS, OBJET_AU_PLUS, PERIME_AU_PLUS_MIN, STATUTS_DU_PONT,
  compteRenduDuPont, contenuDuPont, debutDeLObjet, depotDuPont, estClosSurLePont, estNouveauSurLePont, faitsDits, faitsDuPont, ligneDuGuetteurDuPont,
  ligneDuPont, ligneDuRetourDuPont, notificationDuPont, objetDuPont, pastilleDuPont, pontPerime, reponseDuPont, statutDeLaReponseDuPont,
  type MessageDuPont,
} from '../src/shared/pont-pur';
import { ACTIONS_DU_JETON, aCotonou, empreinteDuJetonAssistant, porteDeLAction } from '../src/shared/assistants-pur';

let ko = 0; let n = 0;
const ascii = (v: unknown): string => (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const a = JSON.stringify(attendu); const o = JSON.stringify(obtenu);
  if (a === o) console.log(`OK    ${nom}`);
  else { ko++; console.log(`ECHEC ${nom}\n       obtenu  ${ascii(obtenu)}\n       attendu ${ascii(attendu)}`); }
};
/* La panne de `--prouve`, posée en mémoire sur le texte lu (ou sur une copie hors de l'arbre), jamais sur le disque du dépôt. */
const PANNE = process.env.PONT_PANNE ? JSON.parse(process.env.PONT_PANNE) as { fichier: string; avant: string; apres: string } : null;
const lit = (f: string) => {
  const t = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  return PANNE && PANNE.fichier === f ? t.replace(PANNE.avant, PANNE.apres) : t;
};
const temp = mkdtempSync(path.join(tmpdir(), 'verifie-le-pont-'));
/** Un script exécuté (ligne de commande, guetteur) : la copie en panne hors de l'arbre, sinon l'original. */
const scriptLance = (f: string): string => {
  if (!PANNE || PANNE.fichier !== f) return path.resolve(f);
  const copie = path.join(temp, path.basename(f));
  writeFileSync(copie, lit(f));
  return copie;
};

/* ── ① LE CERVEAU PUR ── */
const H = 3_600_000;
/* Un instant de référence : mardi 15 décembre 2026, 10 h 30 à Cotonou (9 h 30 UTC). */
const T = Date.parse('2026-12-15T09:30:00Z');

dit('les genres : information, changement, instruction, question', ['information', 'changement', 'instruction', 'question'], [...GENRES_DU_PONT]);
dit('les statuts, de déposé à oui attendu', ['depose', 'recu', 'en-cours', 'fait', 'refuse', 'question', 'oui-attendu'], [...STATUTS_DU_PONT]);
dit('nouveau : déposé seulement ; clos : fait ou refusé', [[true, false, false], [true, true, false, false]], [
  ['depose', 'recu', 'question'].map(estNouveauSurLePont), ['fait', 'refuse', 'oui-attendu', 'en-cours'].map(estClosSurLePont)]);
dit('les mots de la ligne de commande et leurs synonymes', ['en-cours', 'fait', 'fait', 'refuse', 'refuse', 'question', 'oui-attendu', 'oui-attendu', null, null],
  ['cours', 'faite', 'pris-en-compte', 'refusée', 'refuse', 'question', 'oui', 'oui-attendu', 'recu', 'depose'].map(statutDeLaReponseDuPont));

const motifT = (r: { ok: boolean; motif?: string }) => (r.ok ? 'ok' : r.motif);
dit('le filtre des textes : vide, trop long, des guillemets, un numéro ; sinon détouré', ['objet-vide', 'objet-trop-long', 'contenu-cite', 'contenu-numero', 'compte-rendu-numero', 'ok', 'Plus de samedi matin'], [
  motifT(objetDuPont('  ')), motifT(objetDuPont('x'.repeat(OBJET_AU_PLUS + 1))), motifT(contenuDuPont('Elle a écrit « je viens »')), motifT(contenuDuPont('Son numéro : 22901970000 01')),
  motifT(compteRenduDuPont('Fait au 0197000001')), motifT(contenuDuPont('x'.repeat(CONTENU_AU_PLUS))), (objetDuPont('  Plus de samedi matin \n') as { texte: string }).texte]);
dit('… une date écrite 2026-12-18 ou 2026-12-18T10:00 n est pas un numéro ; un numéro avec une date l est toujours', ['ok', 'ok', 'contenu-numero'], [
  motifT(contenuDuPont('Décale au 2026-12-18 à 10 h.')), motifT(contenuDuPont('Posé 2026-12-18T10:00:00.000Z.')), motifT(contenuDuPont('Le 2026-12-18, appelle le 01 97 00 00 01.'))]);
dit('… les bornes : 120, 2000, 1000', [120, 2000, 1000], [OBJET_AU_PLUS, CONTENU_AU_PLUS, COMPTE_RENDU_AU_PLUS]);

const motifF = (v: unknown) => { const r = faitsDuPont(v); return r.ok ? 'ok' : r.motif; };
dit('les faits : un objet plat ; la clé de numéro porte un numéro, pas les autres ; listes, nombres, oui/non', ['ok', 'ok', 'ok', 'faits-valeur', 'faits-illisibles', 'faits-trop-nombreux', 'faits-cle', 'faits-valeur'], [
  motifF(undefined), motifF({ numeroCle: '2290197000001', date: '2026-12-20', time: '10:00', services: ['svc-creation'], montantXof: 3500, tenue: true }),
  motifF({}), motifF({ note: 'rappeler au 2290197000001' }), motifF(['a']), motifF(Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`k${i}`, 'x']))),
  motifF({ 'cle avec espace': 'x' }), motifF({ objet: 'elle a dit « non »' })]);
dit('… vides : null ; dits en lignes', [null, [{ cle: 'services', valeur: 'svc-a, svc-b' }, { cle: 'tenue', valeur: 'oui' }, { cle: 'montantXof', valeur: '3500' }]], [
  (faitsDuPont({}) as { faits: unknown }).faits, faitsDits({ services: ['svc-a', 'svc-b'], tenue: true, montantXof: 3500 })]);

const dep = (o: Partial<Parameters<typeof depotDuPont>[0]>) => {
  const r = depotDuPont({ moi: 'onyx', pour: 'opale', genre: 'instruction', objet: 'Déplacer la reprise de jeudi', contenu: 'Brice ne tient pas le fauteuil jeudi : décale la reprise au vendredi 18 décembre 2026 à 10 h.', ...o });
  return r.ok ? r.d : r.motif;
};
dit('le dépôt : relu ; priorité normale par défaut ; pressé ; à soi refusé ; genre inconnu ; périme borné à quatorze jours ; fil illisible', [
  'normale', 'pressee', 'pour-invalide', 'pour-invalide', 'genre-inconnu', PERIME_AU_PLUS_MIN, 'repond-a-invalide', 'contenu-cite', 'OPALE'.toLowerCase()], [
  (dep({}) as { priorite: string }).priorite, (dep({ priorite: 'pressee' }) as { priorite: string }).priorite, dep({ pour: 'onyx' }), dep({ pour: '' }), dep({ genre: 'ordre' }),
  (dep({ perimeDansMin: 999_999 }) as { perimeDansMin: number }).perimeDansMin, dep({ repondA: 'a b' }), dep({ contenu: 'Elle dit "non"' }), (dep({ pour: 'OPALE' }) as { pour: string }).pour]);

const rep = (actuel: string, statut: string, o: { compteRendu?: string; decision?: string } = {}) => {
  const r = reponseDuPont({ actuel, statut, compteRendu: o.compteRendu, decision: o.decision });
  return r.ok ? r.r.statut : r.motif;
};
dit('la réponse : d un message ouvert vers en cours (sans compte rendu), fait, refusé, question (avec) ; oui attendu exige sa carte', [
  'en-cours', 'fait', 'refuse', 'question', 'compte-rendu-vide', 'decision-manquante', 'oui-attendu', 'decision-hors-oui'], [
  rep('depose', 'en-cours'), rep('recu', 'fait', { compteRendu: 'Déplacé au vendredi 18 décembre 2026 à 10 h.' }), rep('en-cours', 'refuse', { compteRendu: 'Hors de mon domaine.' }),
  rep('recu', 'question', { compteRendu: 'Quelle cliente ?' }), rep('recu', 'fait'), rep('recu', 'oui', { compteRendu: 'Un message part.' }),
  rep('recu', 'oui', { compteRendu: 'Un message part.', decision: 'dec-1' }), rep('recu', 'fait', { compteRendu: 'Fait.', decision: 'dec-1' })]);
dit('… clos ne se rouvre pas ; après le oui, fait ou refusé seulement, jamais un second oui ; statut inconnu', ['deja-clos', 'deja-clos', 'fait', 'refuse', 'apres-le-oui', 'apres-le-oui', 'statut-inconnu', 'compte-rendu-cite'], [
  rep('fait', 'fait', { compteRendu: 'Encore.' }), rep('refuse', 'en-cours'), rep('oui-attendu', 'fait', { compteRendu: 'Envoyé après le oui.' }), rep('oui-attendu', 'refuse', { compteRendu: 'Non dit.' }),
  rep('oui-attendu', 'question', { compteRendu: 'Quoi ?' }), rep('oui-attendu', 'oui', { compteRendu: 'x', decision: 'dec-2' }), rep('recu', 'lue'), rep('recu', 'fait', { compteRendu: 'Elle a dit « oui »' })]);

const past = (genre: string, statut: string) => pastilleDuPont({ genre: genre as MessageDuPont['genre'], statut: statut as MessageDuPont['statut'] }).pastille;
dit('la pastille : pris en compte, répondu, fait, refusé, oui attendu, une question, en cours, reçu, déposé', [
  'Pris en compte', 'Pris en compte', 'Répondu', 'Fait', 'Refusé', 'Oui attendu', 'Une question', 'En cours', 'Reçu', 'Déposé'], [
  past('information', 'fait'), past('changement', 'fait'), past('question', 'fait'), past('instruction', 'fait'), past('instruction', 'refuse'), past('instruction', 'oui-attendu'),
  past('instruction', 'question'), past('instruction', 'en-cours'), past('instruction', 'recu'), past('instruction', 'depose')]);
const base: MessageDuPont = { id: 'p', de: 'onyx', pour: 'opale', genre: 'instruction', objet: 'o', contenu: 'c', priorite: 'normale', statut: 'depose', quand: new Date(T - 5 * 60_000).toISOString() };
const nomDe = (id: string) => ({ onyx: 'Onyx', opale: 'Opale' } as Record<string, string>)[id] ?? id;
const lp = (m: Partial<MessageDuPont>, dort: ((id: string) => string | null) | null = null) => ligneDuPont({ ...base, ...m }, { nomDe, dortDit: dort }, T);
dit('la ligne de l écran : de qui pour qui, déposé, pressé, reçu, fait ; ce qui attend sous un message déposé à un assistant qui dort', [
  'Onyx pour Opale · déposé à 10 h 25', 'Onyx pour Opale · déposé à 10 h 25 · pressé · reçu à 10 h 27 · fait à 10 h 29', 'Opale dort.', null, 'Périmé', 'Fait'], [
  lp({}).ligne, lp({ priorite: 'pressee', recuLe: new Date(T - 3 * 60_000).toISOString(), statut: 'fait', traiteLe: new Date(T - 60_000).toISOString() }).ligne,
  lp({}, () => 'Opale dort.').attend, lp({ statut: 'recu' }, () => 'Opale dort.').attend,
  lp({ perimeLe: new Date(T - 1).toISOString() }).pastille, lp({ statut: 'fait', perimeLe: new Date(T - 1).toISOString() }).pastille]);
dit('… périmé : à l instant ou avant, pas après', [true, false], [pontPerime({ perimeLe: new Date(T).toISOString() }, T), pontPerime({ perimeLe: new Date(T + 1).toISOString() }, T)]);
dit('les lignes du guetteur : le message nouveau, le retour ; soixante caractères d objet au plus', [
  'pont p-1 de onyx : instruction · Déplacer la reprise de jeudi', `retour p-2 de opale : fait · ${'a'.repeat(59)}…`, 60], [
  ligneDuGuetteurDuPont({ id: 'p-1', de: 'onyx', genre: 'instruction', objet: 'Déplacer la\n reprise   de jeudi' }), ligneDuRetourDuPont({ id: 'p-2', pour: 'opale', statut: 'fait', objet: 'a'.repeat(80) }), debutDeLObjet('b'.repeat(200)).length]);
dit('la notification d un message pressé : les deux noms d assistants, jamais l objet', { titre: 'Un message pressé attend Opale', corps: 'Onyx a déposé un message sur le pont ; Opale dort. Relancez-le d\'un clic.' }, notificationDuPont('Onyx', 'Opale'));

/* ── ② LA FONCTION ── */
type Row = Record<string, unknown>;
let tic = 0;
const horloge = () => new Date(Date.now() + (tic++)).toISOString();
const VRAI_MAINTENANT = Date.now.bind(Date);
let decalage = 0;
Date.now = () => VRAI_MAINTENANT() + decalage;
/** L'horloge de la fonction à une heure de Cotonou donnée (aujourd'hui ou demain). */
const aLHeure = (h: number) => { decalage = 0; const c = aCotonou(Date.now()); decalage = (((h - c.heure) + 24) % 24) * H - c.minute * 60_000 + 60_000; };
aLHeure(10);

const CLES: Record<string, string> = { assistants_prises: 'cle', documents: 'key', staff: 'user_id' };
const JETON_OPALE = 'assistant-opale-banc-du-pont';
const JETON_ONYX = 'assistant-onyx-banc-du-pont';
const tables: Record<string, Row[]> = {
  assistants: [
    { id: 'opale', nom: 'Opale', porteur_team_id: 'st-5qduae5jef', porteur_user_id: 'u-yeman', empreinte: await empreinteDuJetonAssistant(JETON_OPALE), etat: {}, branch_id: 'br-test', vu_le: null, guette_le: null, updated_at: horloge() },
    { id: 'onyx', nom: 'Onyx', porteur_team_id: 'st-d4t24p6inh', porteur_user_id: 'u-brice', empreinte: await empreinteDuJetonAssistant(JETON_ONYX), etat: {}, branch_id: 'br-test', vu_le: null, guette_le: null, updated_at: horloge() },
    { id: 'grenat', nom: 'Grenat', porteur_team_id: 'st-5qduae5jef', porteur_user_id: 'u-yeman', empreinte: null, etat: {}, branch_id: 'br-test', updated_at: horloge() },
  ],
  assistants_pont: [], assistants_consignes: [], assistants_decisions: [], assistants_relais: [], assistants_prises: [], journal_gestes: [], envois: [],
  appointments: [],
  documents: [{ key: 'mnd_settings', data: { assistants: {} } }],
  staff: [{ user_id: 'u-yeman', name: 'Y. B.', role: 'souverain' }, { user_id: 'u-brice', name: 'B. A.', role: 'souverain' }],
  team: [{ id: 'st-5qduae5jef', data: { name: 'Y. B.' } }, { id: 'st-d4t24p6inh', data: { name: 'B. A.' } }],
  branches: [{ id: 'br-test', data: { name: 'Maison du banc', flagship: true, status: 'active', masters: ['Team'], masterParDefaut: 'Team' } }],
  catalog_categories: [], catalog_services: [], clients: [],
};
const valeur = (r: Row, col: string): unknown => {
  if (col.includes('->>')) { const [c, k] = col.split('->>'); return ((r[c] ?? null) as Row | null)?.[k]; }
  return r[col];
};
const cmp = (a: unknown, b: unknown) => String(a ?? '').localeCompare(String(b ?? ''));
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
  charge: Row[] = [];
  options: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  tri: { col: string; asc: boolean } | null = null;
  limite = Infinity;
  veutSelect = false;
  constructor(readonly table: string) {}
  select() { if (this.op !== 'select') this.veutSelect = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => valeur(r, c) === v); return this; }
  neq(c: string, v: unknown) { this.filtres.push((r) => valeur(r, c) !== v); return this; }
  is(c: string, v: unknown) { this.filtres.push((r) => (v === null ? valeur(r, c) == null : valeur(r, c) === v)); return this; }
  not(c: string, op: string, v: unknown) { if (op === 'is' && v === null) this.filtres.push((r) => valeur(r, c) != null); return this; }
  in(c: string, vs: unknown[]) { this.filtres.push((r) => vs.includes(valeur(r, c))); return this; }
  gte(c: string, v: unknown) { this.filtres.push((r) => cmp(valeur(r, c), v) >= 0); return this; }
  lte(c: string, v: unknown) { this.filtres.push((r) => cmp(valeur(r, c), v) <= 0); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.tri = { col: c, asc: o?.ascending !== false }; return this; }
  limit(nn: number) { this.limite = nn; return this; }
  insert(rows: Row | Row[]) { this.op = 'insert'; this.charge = Array.isArray(rows) ? rows : [rows]; return this; }
  upsert(rows: Row | Row[], o?: { onConflict?: string; ignoreDuplicates?: boolean }) { this.op = 'upsert'; this.charge = Array.isArray(rows) ? rows : [rows]; this.options = o ?? {}; return this; }
  update(patch: Row) { this.op = 'update'; this.charge = [patch]; return this; }
  delete() { this.op = 'delete'; return this; }
  async maybeSingle() { const r = this.execute(); return { data: r.data?.[0] ?? null, error: r.error }; }
  then<X>(res: (v: { data: Row[] | null; error: { message: string } | null }) => X, rej?: (e: unknown) => X) { return Promise.resolve(this.execute()).then(res, rej); }
  execute(): { data: Row[] | null; error: { message: string } | null } {
    const t = tables[this.table]; if (!t) return { data: null, error: { message: `table inconnue ${this.table}` } };
    const cle = CLES[this.table] ?? 'id';
    const copie = (r: Row) => JSON.parse(JSON.stringify(r)) as Row;
    const touche = (r: Row) => { if ('updated_at' in r) r.updated_at = horloge(); };
    if (this.op === 'select') {
      let rows = t.filter((r) => this.filtres.every((f) => f(r)));
      if (this.tri) { const { col, asc } = this.tri; rows = [...rows].sort((a, b) => (asc ? 1 : -1) * cmp(valeur(a, col), valeur(b, col))); }
      return { data: rows.slice(0, this.limite).map(copie), error: null };
    }
    if (this.op === 'insert') {
      const faites: Row[] = [];
      for (const row of this.charge) {
        if (t.some((r) => r[cle] === row[cle])) return { data: null, error: { message: `duplicate key ${this.table}` } };
        const neuve = copie(row);
        t.push(neuve); faites.push(copie(neuve));
      }
      return { data: this.veutSelect ? faites : null, error: null };
    }
    if (this.op === 'upsert') {
      const faites: Row[] = [];
      for (const row of this.charge) {
        const i = t.findIndex((r) => r[cle] === row[cle]);
        if (i >= 0) { if (this.options.ignoreDuplicates) continue; t[i] = { ...t[i], ...copie(row) }; touche(t[i]); faites.push(copie(t[i])); }
        else { const neuve = copie(row); t.push(neuve); faites.push(copie(neuve)); }
      }
      return { data: this.veutSelect ? faites : null, error: null };
    }
    if (this.op === 'update') {
      const touchees = t.filter((r) => this.filtres.every((f) => f(r)));
      for (const r of touchees) { Object.assign(r, copie(this.charge[0])); touche(r); }
      return { data: this.veutSelect ? touchees.map(copie) : null, error: null };
    }
    tables[this.table] = t.filter((r) => !this.filtres.every((f) => f(r)));
    return { data: this.veutSelect ? [] : null, error: null };
  }
}
const JWTS: Record<string, string> = { 'jwt-yeman': 'u-yeman' };
const fabrique = () => ({
  from: (table: string) => new Requete(table),
  auth: { getUser: async (jwt: string) => (JWTS[jwt] ? { data: { user: { id: JWTS[jwt] } }, error: null } : { data: { user: null }, error: { message: 'invalide' } }) },
  rpc: async (nom: string) => ({ data: null, error: { message: `rpc inconnue ${nom}` } }),
});
const pushs: Row[] = [];
(globalThis as unknown as { fetch: unknown }).fetch = async (url: string, init: { body: string }) => {
  if (!String(url).endsWith('/functions/v1/push-notify')) throw new Error(`appel inattendu : ${url}`);
  pushs.push(JSON.parse(init.body));
  return { status: 200, json: async () => ({ sent: 1 }) };
};
/* Ce que la fonction écrit à son journal : recueilli, jamais affiché (on y cherche un objet ou un contenu). */
const journalDeLaFonction: string[] = [];
const logDOrigine = console.log.bind(console);
console.log = (...a: unknown[]) => { const t = a.map(String).join(' '); if (t.startsWith('assistants-maison')) journalDeLaFonction.push(t); else logDOrigine(...a); };
let handler: ((req: Request) => Promise<Response>) | null = null;
const env: Record<string, string> = { SUPABASE_URL: 'http://base', CLE_SERVICE: 'service' };
const sourceF = readFileSync(process.env.PONT_FONCTION as string, 'utf8').replace(/^import \{ createClient \} from "npm:@supabase\/supabase-js@2";$/m, '');
new Function('createClient', 'Deno', sourceF)(fabrique, { env: { get: (k: string) => env[k] }, serve: (h: typeof handler) => { handler = h; } });

type Reponse = { ok?: boolean; motif?: string; detail?: string; [k: string]: unknown };
const appelle = async (entetes: Record<string, string>, corps: unknown) => {
  const r = await handler!(new Request('http://f/assistants-maison', { method: 'POST', headers: { 'content-type': 'application/json', ...entetes }, body: JSON.stringify(corps) }));
  return { status: r.status, corps: await r.json() as Reponse };
};
const opale = { 'x-jeton-assistant': JETON_OPALE };
const onyx = { 'x-jeton-assistant': JETON_ONYX };
const ligne = (table: string, id: string) => tables[table].find((r) => r.id === id) ?? null;
const OBJET = 'Déplacer la reprise de jeudi';
const CONTENU = 'Brice ne tient pas le fauteuil jeudi 17 décembre 2026 : décale la reprise de la cliente au vendredi 18 décembre 2026 à 10 h.';

const sante = await (await handler!(new Request('http://f/assistants-maison', { method: 'GET' }))).json() as Reponse;
/* La version : le pont (2026-12-15-a) ou après (Opale au Trône, 2026-12-15-b). */
dit('la version dit le pont, ou apres', true, String(sante.version).slice(0, 12) >= '2026-12-15-a');
dit('le contrat : les trois actions passent par la porte des assistants, jamais par celle d un souverain', [true, 'jeton', 'jeton', 'jeton', 403, 'mauvaise-porte', 403], [
  ['pont.deposer', 'pont.lire', 'pont.repondre'].every((a) => (ACTIONS_DU_JETON as readonly string[]).includes(a)),
  porteDeLAction('pont.deposer'), porteDeLAction('pont.lire'), porteDeLAction('pont.repondre'),
  ...(await appelle({ authorization: 'Bearer jwt-yeman' }, { action: 'pont.lire' }).then((r) => [r.status, r.corps.motif])),
  (await appelle({}, { action: 'pont.lire' })).status]);

/* Déposer. */
dit('déposer : à soi, à un inconnu, un genre inconnu, des guillemets, un numéro dans le texte, des faits avec un numéro hors de son champ : refusés, rien n est écrit', [
  'pour-invalide', 'assistant-inconnu', 'genre-inconnu', 'contenu-cite', 'objet-numero', 'faits-valeur', 0], [
  (await appelle(onyx, { action: 'pont.deposer', pour: 'onyx', genre: 'instruction', objet: OBJET, contenu: CONTENU })).corps.motif,
  (await appelle(onyx, { action: 'pont.deposer', pour: 'lapis', genre: 'instruction', objet: OBJET, contenu: CONTENU })).corps.motif,
  (await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'ordre', objet: OBJET, contenu: CONTENU })).corps.motif,
  (await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'instruction', objet: OBJET, contenu: 'Elle a écrit « je ne viens plus ».' })).corps.motif,
  (await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'instruction', objet: 'La cliente du 2290197000001', contenu: CONTENU })).corps.motif,
  (await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'instruction', objet: OBJET, contenu: CONTENU, faits: { note: 'au 2290197000001' } })).corps.motif,
  tables.assistants_pont.length]);
const d1 = await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'instruction', objet: OBJET, contenu: CONTENU, numeroCle: '+229 01 97 00 00 01', rdvId: 'rdv-banc-1', faits: { date: '2026-12-18', time: '10:00', numeroCle: '2290197000001' } });
const l1 = ligne('assistants_pont', String(d1.corps.id))!;
dit('déposé : la ligne, déposée, le numéro en clé, le rendez-vous, les faits, la priorité normale ; la réponse dit que l autre est relié et dort ; aucune notification', [
  true, 'onyx', 'opale', 'instruction', 'depose', '2290197000001', 'rdv-banc-1', { date: '2026-12-18', time: '10:00', numeroCle: '2290197000001' }, 'normale', true, true, 0, 0], [
  d1.corps.ok, l1.de, l1.pour, l1.genre, l1.statut, l1.numero_cle, l1.rdv_id, l1.faits, l1.priorite, d1.corps.relie, d1.corps.dort, d1.corps.notifie, pushs.length]);
dit('… le journal des gestes porte le dépôt, sans l objet ni le contenu', [1, false], [
  tables.journal_gestes.filter((g) => ((g.data as Row).table) === 'assistants_pont').length,
  JSON.stringify(tables.journal_gestes).includes('reprise de jeudi')]);
const d2 = await appelle(opale, { action: 'pont.deposer', pour: 'onyx', genre: 'information', objet: 'Yéman en voyage lundi', contenu: 'Yéman ne sera pas à la Maison lundi 21 décembre 2026 : les demandes de rendez-vous de ce jour vont au fauteuil de Brice.' });
const pourGrenat = await appelle(opale, { action: 'pont.deposer', pour: 'grenat', genre: 'information', objet: 'Pour Grenat', contenu: 'Un fait pour la caisse.' });
dit('le fil : on répond à un message qui nous concerne, pas à celui de deux autres, pas à un inconnu', ['pas-ton-fil', 'repond-a-inconnu', true, String(d2.corps.id)], [
  (await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'question', objet: 'Suite', contenu: 'Suite.', repondA: pourGrenat.corps.id })).corps.motif,
  (await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'question', objet: 'Suite', contenu: 'Suite.', repondA: 'pont-inexistant' })).corps.motif,
  (await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'question', objet: 'Quelle cliente ?', contenu: 'De quelle cliente parles-tu ?', repondA: d2.corps.id })).corps.ok,
  tables.assistants_pont.find((m) => m.objet === 'Quelle cliente ?')?.repond_a]);

/* Lire, des deux côtés. */
const regard = await appelle(opale, { action: 'pont.lire', marquer: false });
const idsDe = (r: { corps: Reponse }, cle = 'messages') => ((r.corps[cle] ?? []) as Row[]).map((m) => m.id);
dit('regarder sans marquer : les miens seulement, nouveaux ; rien ne bouge en base ; le guetteur est noté ; aucun retour encore', [
  2, true, 'depose', null, 0, true, 0], [
  idsDe(regard).length, ((regard.corps.messages ?? []) as Row[]).every((m) => m.nouveau === true && m.pour === 'opale'), l1.statut, l1.recu_le, regard.corps.marques,
  !!ligne('assistants', 'opale')!.guette_le, idsDe(regard, 'retours').length]);
const lecture = await appelle(opale, { action: 'pont.lire' });
dit('lire : les nouveaux passent « reçu », en base et dans la réponse ; l objet et le contenu arrivent entiers ; Onyx ne voit rien d Opale', [
  2, 'recu', true, 'recu', OBJET, CONTENU, ['Yéman en voyage lundi']], [
  lecture.corps.marques, l1.statut, !!l1.recu_le, ((lecture.corps.messages ?? []) as Row[]).find((m) => m.id === d1.corps.id)?.statut,
  ((lecture.corps.messages ?? []) as Row[]).find((m) => m.id === d1.corps.id)?.objet, ((lecture.corps.messages ?? []) as Row[]).find((m) => m.id === d1.corps.id)?.contenu,
  ((await appelle(onyx, { action: 'pont.lire', marquer: false })).corps.messages as Row[]).map((m) => m.objet)]);
dit('… regardé de nouveau : plus nouveau, toujours là tant que ce n est pas clos', [false, true], [
  ((await appelle(opale, { action: 'pont.lire', marquer: false })).corps.messages as Row[]).find((m) => m.id === d1.corps.id)?.nouveau, idsDe(await appelle(opale, { action: 'pont.lire', marquer: false })).includes(String(d1.corps.id))]);

/* Répondre : en cours, puis fait ; le retour revient une fois à chaque changement. */
dit('répondre : jamais au message d un autre ; un statut inconnu ; un fait sans compte rendu', [[403, 'pas-a-toi'], [400, 'statut-inconnu'], [400, 'compte-rendu-vide']], [
  await appelle(onyx, { action: 'pont.repondre', id: d1.corps.id, statut: 'fait', compteRendu: 'Fait.' }).then((r) => [r.status, r.corps.motif]),
  await appelle(opale, { action: 'pont.repondre', id: d1.corps.id, statut: 'lue', compteRendu: 'Fait.' }).then((r) => [r.status, r.corps.motif]),
  await appelle(opale, { action: 'pont.repondre', id: d1.corps.id, statut: 'fait' }).then((r) => [r.status, r.corps.motif])]);
const enCours = await appelle(opale, { action: 'pont.repondre', id: d1.corps.id, statut: 'en-cours' });
dit('en cours : écrit, pas clos, un retour à porter à Onyx', [true, 'en-cours', false, true, null], [enCours.corps.ok, l1.statut, enCours.corps.clos, !!l1.retour_le, l1.retour_vu_le]);
const retour1 = await appelle(onyx, { action: 'pont.lire' });
dit('le retour arrive à Onyx, UNE fois : la lecture le marque vu ; la lecture suivante ne le redit pas', [[String(d1.corps.id)], 'en-cours', true, []], [
  idsDe(retour1, 'retours'), ((retour1.corps.retours ?? []) as Row[])[0]?.statut, !!l1.retour_vu_le, idsDe(await appelle(onyx, { action: 'pont.lire' }), 'retours')]);
const fait = await appelle(opale, { action: 'pont.repondre', id: d1.corps.id, statut: 'fait', compteRendu: 'Fait : la reprise passe au vendredi 18 décembre 2026 à 10 h ; la Maison confirme.' });
const closDuJournal = () => tables.journal_gestes.filter((g) => (g.data as Row).table === 'assistants_pont' && (g.data as Row).verbe === 'modifie').map((g) => [(g.data as Row).pieceId, (g.data as Row).piece]);
dit('fait : clos, daté, le compte rendu gardé, un nouveau retour ; le journal des gestes porte la clôture sans le texte', [true, 'fait', true, true, null, [[String(d1.corps.id), 'Pont : fait']], false], [
  fait.corps.clos, l1.statut, !!l1.traite_le, String(l1.compte_rendu).startsWith('Fait : la reprise'), l1.retour_vu_le,
  closDuJournal(), JSON.stringify(tables.journal_gestes).includes('vendredi 18')]);
dit('… le second retour revient (fait), puis plus rien ; Opale ne voit plus le message clos', [['fait'], [], false], [
  ((await appelle(onyx, { action: 'pont.lire' })).corps.retours as Row[]).map((m) => m.statut), idsDe(await appelle(onyx, { action: 'pont.lire' }), 'retours'),
  idsDe(await appelle(opale, { action: 'pont.lire', marquer: false })).includes(String(d1.corps.id))]);
dit('… un message clos ne se rouvre pas', [409, 'deja-clos'], await appelle(opale, { action: 'pont.repondre', id: d1.corps.id, statut: 'fait', compteRendu: 'Encore.' }).then((r) => [r.status, r.corps.motif]));

/* Le oui attendu : la carte, la sienne. */
const d3 = await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'instruction', objet: 'Prévenir la fournisseuse', contenu: 'Dis à la fournisseuse que la Maison prend trois bouteilles vendredi.' });
const carteOnyx = await appelle(onyx, { action: 'decision.deposer', genre: 'reponse', resume: 'Une carte d Onyx', proposition: 'Bonjour.' });
const carteOpale = await appelle(opale, { action: 'decision.deposer', genre: 'reponse', resume: 'Un message à la fournisseuse attend un oui', proposition: 'Bonjour, la Maison prend trois bouteilles vendredi.' });
dit('oui attendu : sans carte refusé ; la carte d un autre refusée ; la sienne acceptée, pas clos ; aucune notification (la carte, elle, en a sa règle)', [
  'decision-manquante', 'pas-ta-carte', true, 'oui-attendu', String(carteOpale.corps.id), false], [
  (await appelle(opale, { action: 'pont.repondre', id: d3.corps.id, statut: 'oui-attendu', compteRendu: 'Un message part.' })).corps.motif,
  (await appelle(opale, { action: 'pont.repondre', id: d3.corps.id, statut: 'oui-attendu', compteRendu: 'Un message part.', decision: carteOnyx.corps.id })).corps.motif,
  (await appelle(opale, { action: 'pont.repondre', id: d3.corps.id, statut: 'oui-attendu', compteRendu: 'Un message part vers la fournisseuse : il attend le oui de Yéman.', decision: carteOpale.corps.id })).corps.ok,
  ligne('assistants_pont', String(d3.corps.id))!.statut, ligne('assistants_pont', String(d3.corps.id))!.decision_id, (ligne('assistants_pont', String(d3.corps.id))!.statut === 'oui-attendu' && pushs.length > 0)]);
tables.assistants_decisions.find((d) => d.id === carteOpale.corps.id)!.tranchee = 'envoyer';
const lueApres = ((await appelle(opale, { action: 'pont.lire', marquer: false })).corps.messages as Row[]).find((m) => m.id === d3.corps.id);
dit('… la carte tranchée revient avec le message ; après le oui : question refusée, fait accepté et clos', ['envoyer', 'apres-le-oui', true], [
  (lueApres?.carte as Row | undefined)?.tranchee,
  (await appelle(opale, { action: 'pont.repondre', id: d3.corps.id, statut: 'question', compteRendu: 'Quoi ?' })).corps.motif,
  (await appelle(opale, { action: 'pont.repondre', id: d3.corps.id, statut: 'fait', compteRendu: 'Envoyé après le oui.' })).corps.clos]);

/* Un message pressé. */
const avantPresse = pushs.length;
const d4 = await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'instruction', objet: 'Tenir la place de 11 h', contenu: 'Tiens la place de 11 h aujourd hui pour la cliente de Brice : il arrive avec elle.', priorite: 'pressee', perimeDansMin: 120 });
const l4 = ligne('assistants_pont', String(d4.corps.id))!;
dit('pressé, à un assistant qui dort : UNE notification à sa porteuse, notée, sans l objet ni un nom de cliente ; périme dans deux heures', [
  true, 1, ['u-yeman'], 'Un message pressé attend Opale', true, true, false, true], [
  d4.corps.dort, pushs.length - avantPresse, pushs.slice(avantPresse).map((p) => p.userId), pushs.slice(avantPresse)[0]?.title, !!l4.notifie_le, d4.corps.notifie === 1,
  /place de 11|cliente/.test(JSON.stringify(pushs.slice(avantPresse))), Math.abs(Date.parse(String(l4.perime_le)) - (Date.now() + 120 * 60_000)) < 5000]);
aLHeure(23);
const avantNuit = pushs.length;
const d5 = await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'information', objet: 'Pressé la nuit', contenu: 'Un fait pressé la nuit.', priorite: 'pressee' });
dit('… la nuit (23 h à Cotonou) : rien ne sonne', [true, 0, null], [d5.corps.dort, pushs.length - avantNuit, ligne('assistants_pont', String(d5.corps.id))!.notifie_le]);
aLHeure(10);
ligne('assistants', 'opale')!.vu_le = new Date(Date.now() - 60_000).toISOString();
const avantEveil = pushs.length;
const d6 = await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'information', objet: 'Pressé, éveillée', contenu: 'Un fait pressé à une assistante éveillée.', priorite: 'pressee' });
dit('… à une assistante éveillée : rien ne sonne, elle le voit en une minute', [false, 0], [d6.corps.dort, pushs.length - avantEveil]);
aLHeure(10);
const avantNormal = pushs.length;
ligne('assistants', 'opale')!.vu_le = null;
const d7 = await appelle(onyx, { action: 'pont.deposer', pour: 'opale', genre: 'information', objet: 'Un fait sans hâte', contenu: 'Un fait qui attend son réveil.' });
dit('… un message normal à une assistante qui dort : la réponse le dit, rien ne sonne', [true, 0, 0], [d7.corps.dort, d7.corps.notifie, pushs.length - avantNormal]);
ligne('assistants', 'opale')!.vu_le = null;

/* Le passage compte. */
const passage = await appelle(opale, { action: 'passage', controles: { chrome: true, lie: true, nonLus: true } });
const ouvertsDOpale = tables.assistants_pont.filter((m) => m.pour === 'opale' && !['fait', 'refuse'].includes(String(m.statut))).length;
const nouveauxDOpale = tables.assistants_pont.filter((m) => m.pour === 'opale' && m.statut === 'depose').length;
dit('le passage compte ce qui attend sur le pont : nouveaux, ouverts, retours (des nombres seulement)', [{ nouveaux: nouveauxDOpale, ouverts: ouvertsDOpale, retours: 0 }, true, true], [
  passage.corps.pont, nouveauxDOpale > 0, ouvertsDOpale > nouveauxDOpale]);
/* Un message périmé ne compte plus et ne se lit plus. */
l4.perime_le = new Date(Date.now() - 1000).toISOString();
dit('… périmé : il ne compte plus, il ne se lit plus', [ouvertsDOpale - 1, false], [
  ((await appelle(opale, { action: 'passage', controles: { chrome: true, lie: true, nonLus: true } })).corps.pont as Row).ouverts,
  idsDe(await appelle(opale, { action: 'pont.lire', marquer: false })).includes(String(d4.corps.id))]);
dit('le journal de la fonction ne porte jamais l objet ni le contenu d un message', true,
  journalDeLaFonction.length > 0 && !journalDeLaFonction.some((l) => /reprise de jeudi|fournisseuse|voyage lundi|place de 11|bouteilles/.test(l)));
dit('la lecture est bornée', 50, MESSAGES_LUS_AU_PLUS);

/* ── ③ LA LIGNE DE COMMANDE ET LE GUETTEUR ── */
const JETON_FAUX = 'assistant-opale-jeton-du-banc-du-pont-0123456789';
const reglages = path.join(temp, 'reglages.json');
writeFileSync(reglages, JSON.stringify({ assistant: 'opale', nom: 'Opale', url: 'https://projet.exemple', jeton: JETON_FAUX }));
const cli = scriptLance('scripts/assistants-maison.mjs');
const essai = (...a: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...a, '--essai', '--reglages', reglages], { encoding: 'utf8' });
  const lu = (() => { try { return JSON.parse(r.stdout) as Row; } catch { return { brut: r.stdout } as Row; } })();
  return { code: r.status, corps: (lu.requete as Row | undefined)?.corps as Row | undefined, motif: lu.motif, tout: r.stdout + r.stderr };
};
const e1 = essai('pont', 'deposer', '--pour', 'onyx', '--genre', 'instruction', '--objet', 'Un objet', '--contenu', 'Un contenu.', '--faits', '{"date":"2026-12-18"}', '--numero', '+229 01 97 00 00 01', '--rdv', 'rdv-1', '--pressee', '--repond-a', 'pont-9', '--perime-dans', '120');
const e2 = essai('pont', 'lire', '--regarder'); const e3 = essai('pont', 'lire');
const e4 = essai('pont', 'repondre', '--id', 'pont-9', '--statut', 'faite', '--compte-rendu', 'Fait.', '--decision', 'dec-9');
const e5 = essai('pont', 'repondre', '--id', 'pont-9', '--statut', 'lue', '--compte-rendu', 'x');
const e6 = essai('pont', 'deposer', '--pour', 'onyx', '--genre', 'ordre', '--objet', 'x', '--contenu', 'y');
dit('la ligne de commande : déposer (faits, numéro en clé, pressé, fil, périme), regarder sans marquer, lire, répondre (synonyme, carte) ; statut et genre inconnus refusés', [
  { action: 'pont.deposer', pour: 'onyx', genre: 'instruction', objet: 'Un objet', contenu: 'Un contenu.', faits: { date: '2026-12-18' }, numeroCle: '2290197000001', rdvId: 'rdv-1', priorite: 'pressee', repondA: 'pont-9', perimeDansMin: 120 },
  { action: 'pont.lire', marquer: false }, { action: 'pont.lire' },
  { action: 'pont.repondre', id: 'pont-9', statut: 'fait', compteRendu: 'Fait.', decision: 'dec-9' }, [1, 'option-invalide'], [1, 'genre-inconnu']], [
  e1.corps, e2.corps, e3.corps, e4.corps, [e5.code, e5.motif], [e6.code, e6.motif]]);
dit('… le jeton jamais montré', false, [e1, e2, e3, e4, e5, e6].some((e) => e.tout.includes(JETON_FAUX)));
const aide = spawnSync(process.execPath, [cli, '--aide'], { encoding: 'utf8' }).stdout;
dit('… l aide dit les trois sous-commandes et les genres du pont', [true, true, true, true], [
  aide.includes('pont deposer --pour <id d\'assistant> --genre information|changement|instruction|question'), aide.includes('pont lire [--regarder]'),
  aide.includes('pont repondre --id <id> --statut en-cours|fait|refuse|question|oui-attendu [--compte-rendu "..."]'), aide.includes('Genres du pont     : information, changement, instruction, question')]);

/* Le guetteur, pour de vrai, contre un petit serveur local : consignes et pont. */
const vus: Row[] = [];
let tourDuServeur = 0;
let refuse = false;
const reponseDuServeur = (action: string): Row => {
  if (action === 'consigne.lire') {
    return { ok: true, assistant: { id: 'opale' }, consignes: [{ id: 'c-a', statut: 'envoyee', nouvelle: true, texte: 'Bouge le rendez-vous\nde jeudi à 9 h.', ecriteLe: '2026-12-15T09:00:00Z' }] };
  }
  const a = { id: 'p-a', de: 'onyx', pour: 'opale', genre: 'instruction', objet: 'Déplacer la\n reprise de jeudi', statut: 'depose', nouveau: true };
  const b = { id: 'p-b', de: 'onyx', pour: 'opale', genre: 'question', objet: 'Déjà reçue', statut: 'recu', nouveau: false };
  const r1 = { id: 'p-c', de: 'opale', pour: 'onyx', genre: 'information', objet: 'x'.repeat(90), statut: 'en-cours', retourLe: '2026-12-15T09:10:00Z' };
  const r2 = { ...r1, statut: 'fait', retourLe: '2026-12-15T09:20:00Z' };
  if (tourDuServeur <= 1) return { ok: true, assistant: { id: 'opale' }, messages: [a, b], retours: [r1] };
  if (tourDuServeur === 2) return { ok: true, assistant: { id: 'opale' }, messages: [a, b], retours: [r1] };
  return { ok: true, assistant: { id: 'opale' }, messages: [a, b, { ...a, id: 'p-d', objet: 'Un autre' }], retours: [r2] };
};
const serveur = createServer((req, res) => {
  let corps = '';
  req.on('data', (x) => { corps += x; });
  req.on('end', () => {
    const lu = JSON.parse(corps || '{}') as Row;
    if (lu.action === 'pont.lire') tourDuServeur += 1;
    vus.push({ url: req.url, jeton: req.headers['x-jeton-assistant'], corps: lu });
    res.writeHead(refuse ? 403 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(refuse ? { ok: false, motif: 'reserve-aux-assistants' } : reponseDuServeur(String(lu.action))));
  });
});
await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
const port = (serveur.address() as { port: number }).port;
const reglagesG = path.join(temp, 'reglages-guetteur.json');
writeFileSync(reglagesG, JSON.stringify({ assistant: 'opale', nom: 'Opale', url: `http://127.0.0.1:${port}`, jeton: JETON_FAUX }));
const guetteur = scriptLance('scripts/guetteur-des-assistants.mjs');
const lance = (tours: number, ...plus: string[]) => new Promise<{ code: number | null; sortie: string; erreur: string }>((ok) => {
  const p = spawn(process.execPath, [guetteur, '--reglages', reglagesG, '--intervalle', '1', '--tours', String(tours), ...plus], { stdio: ['ignore', 'pipe', 'pipe'] });
  let sortie = ''; let erreur = '';
  p.stdout.on('data', (x) => { sortie += x; }); p.stderr.on('data', (x) => { erreur += x; });
  p.on('close', (code) => ok({ code, sortie, erreur }));
});
const g = await lance(3);
const lignesG = g.sortie.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
dit('le guetteur : la consigne nouvelle une fois, le message nouveau une fois, le retour à chaque changement d état, le message suivant ; rien d autre', [
  'consigne c-a pour opale : Bouge le rendez-vous de jeudi à 9 h.',
  ligneDuGuetteurDuPont({ id: 'p-a', de: 'onyx', genre: 'instruction', objet: 'Déplacer la\n reprise de jeudi' }),
  ligneDuRetourDuPont({ id: 'p-c', pour: 'onyx', statut: 'en-cours', objet: 'x'.repeat(90) }),
  ligneDuGuetteurDuPont({ id: 'p-d', de: 'onyx', genre: 'instruction', objet: 'Un autre' }),
  ligneDuRetourDuPont({ id: 'p-c', pour: 'onyx', statut: 'fait', objet: 'x'.repeat(90) })], lignesG);
dit('… il regarde les deux sans marquer, avec le jeton en en-tête, à la porte de la fonction', [6, ['consigne.lire', 'pont.lire'], true, true, true], [
  vus.length, [...new Set(vus.map((v) => (v.corps as Row).action))], vus.every((v) => (v.corps as Row).marquer === false), vus.every((v) => v.jeton === JETON_FAUX),
  vus.every((v) => v.url === '/functions/v1/assistants-maison')]);
dit('… le jeton jamais écrit, et il s arrête de lui-même', [false, 0, ''], [(g.sortie + g.erreur).includes(JETON_FAUX), g.code, g.erreur]);
vus.length = 0; tourDuServeur = 0;
const gPont = await lance(1, '--sans-consignes');
dit('… --sans-consignes : le pont seul', [['pont.lire'], 2], [[...new Set(vus.map((v) => (v.corps as Row).action))], gPont.sortie.trim().split('\n').length]);
refuse = true; vus.length = 0;
const gRefus = await lance(2);
dit('… une porte refusée : rien sur la sortie, UNE ligne par lecture sur la sortie d erreur tant que ça dure, sans jeton', ['', 2, false], [
  gRefus.sortie, gRefus.erreur.replace(/\r\n/g, '\n').split('\n').filter(Boolean).length, gRefus.erreur.includes(JETON_FAUX)]);
serveur.close();

/* ── ④ LE CÂBLAGE ── */
const sql = lit('supabase/migrations/0290_le_pont_des_assistants.sql');
const listeSql = (contrainte: string) => {
  const i0 = sql.indexOf(`constraint ${contrainte} check (`);
  return i0 >= 0 ? [...sql.slice(i0, sql.indexOf('))', i0)).matchAll(/'([a-z-]+)'/g)].map((m) => m[1]) : [];
};
dit('0290 : les contraintes portent exactement les genres et les statuts du module pur', [[...GENRES_DU_PONT], [...STATUTS_DU_PONT]], [listeSql('assistants_pont_genre'), listeSql('assistants_pont_statut')]);
dit('0290 : la RLS ; la direction souveraine lit ; aucune politique d écriture ni d effacement ; pas de temps réel ; les bornes du module pur', [true, true, 1, false, true, true, true], [
  sql.includes('alter table public.assistants_pont enable row level security;'),
  /create policy assistants_pont_lire on public\.assistants_pont for select to authenticated\s+using \(public\.is_souverain\(\)\)/.test(sql),
  (sql.match(/create policy /g) ?? []).length, /for (insert|update|delete)/i.test(sql) || /alter publication supabase_realtime/.test(sql),
  sql.includes('check (length(objet) between 1 and 120)'), sql.includes('check (length(contenu) between 1 and 2000)'), sql.includes('length(compte_rendu) <= 1000')]);

const ecran = lit('src/apps/trone/routes/pilotage/Assistants.tsx');
const panneau = lit('src/apps/trone/routes/pilotage/PontDesAssistants.tsx');
const css = lit('src/apps/trone/routes/pilotage/pont.css');
dit('l écran : le panneau du pont dans Les assistants, après les relais, pour la direction seule, en lecture', [true, true, false], [
  ecran.indexOf('{/* ══ ⑥ LES RELAIS ══ */}') < ecran.indexOf('<PontDesAssistants maintenant={maintenant} />'),
  ecran.includes('{(!monProfil || estSouverain) && <PontDesAssistants maintenant={maintenant} />}'),
  /functions\.invoke|appelleLaPorteDuSouverain|\.insert\(|\.update\(/.test(panneau)]);
dit('… le panneau : le titre, la pastille du module pur, le contenu, les faits, le compte rendu', [true, true, true, true], [
  panneau.includes('<span className="ast-sur">Le pont</span>'), panneau.includes('ligneDuPont(m, { nomDe, dortDit }, maintenant)'),
  panneau.includes('className="ast-proposition pnt-contenu"'), panneau.includes('faitsDits(m.faits)')]);
dit('… indigo et cuivre : aucun vert, rouge ni jaune', false, /#0A7A6C|--ast-ok|--ast-alerte|--alarme|#A3402B|\b(red|green|yellow)\b/i.test(css + panneau));
const neufs = [lit('src/shared/pont-pur.ts'), lit('src/shared/pont.ts'), panneau, css, sql, lit('scripts/guetteur-des-assistants.mjs'), lit('scripts/serveur/assistants-maison.ts'), lit('scripts/assistants-maison.mjs')].join('\n');
dit('les textes : sans tiret long, sans « salon », sans numéro réel', [false, false, false], [
  neufs.includes(String.fromCharCode(0x2014)), /\bsalon\b/i.test(neufs), /\+?229\s?\d{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?\d{2}/.test(neufs)]);
const charte = lit('docs/ASSISTANTS.md');
dit('la charte dit le pont : la section, les quatre genres, le guetteur, le oui par la carte sans --notifier, le refus motivé', [true, true, true, true, true], [
  charte.includes('## 23. Le pont des assistants'), charte.includes('`information` :') && charte.includes('`changement` :') && charte.includes('`instruction` :') && charte.includes('`question` :'),
  charte.includes('scripts/guetteur-des-assistants.mjs'), charte.includes('`decision deposer` SANS `--notifier`, puis `pont repondre --statut oui-attendu --decision <id de la carte>`'),
  charte.includes('`refuse` avec le pourquoi')]);
const onyxSh = lit('scripts/onyx-installe.sh');
dit('l installateur d Onyx télécharge le guetteur des assistants à l installation et à chaque réveil, et dit le pont', [3, true], [
  (onyxSh.match(/guetteur-des-assistants\.mjs "\$DEPOT\/scripts\/guetteur-des-assistants\.mjs"/g) ?? []).length, onyxSh.includes('pont deposer --pour opale')]);
dit('le guetteur recopie les lignes du module pur', [true, true], [
  lit('scripts/guetteur-des-assistants.mjs').includes('const ligneDuGuetteurDuPont = (m) => `pont ${m.id} de ${m.de} : ${m.genre} · ${debutDuTexte(m.objet)}`;'),
  lit('scripts/guetteur-des-assistants.mjs').includes('const ligneDuRetourDuPont = (m) => `retour ${m.id} de ${m.pour} : ${m.statut} · ${debutDuTexte(m.objet)}`;')]);

try { rmSync(temp, { recursive: true, force: true }); } catch { /* libéré plus tard */ }
console.log(ko === 0 ? `\nLe pont tient : ${n} vérifications.` : `\n${ko} ECHEC sur ${n}.`);
process.exitCode = ko ? 1 : 0;
