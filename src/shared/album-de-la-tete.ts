import { useSyncExternalStore } from 'react';
import { createStore, useStore } from './store';
import { bindCollection } from './sync';
import { supabase } from './supabase';
import { momentDuSalon } from './calendrier';
import { ongletEnPause } from './onglet-actif';
import { clientsStore } from './clients';
import {
  COMPARTIMENT_DE_L_ALBUM, COTE_MAX_DE_L_ALBUM, DUREE_DE_L_ADRESSE_S, OCTETS_MAX_DE_L_ALBUM, QUALITE_DE_L_ALBUM, TABLE_DE_L_ALBUM,
  aEffacer, aEnvoyerMaintenant, cheminDeLAlbum, choixDuSite, idDeLaPaire, paireAvecLaPhoto, paireSansLaPhoto, prochainEssaiMs,
  type EnvoiEnAttente, type FicheDuDroit, type MomentDeLaPhoto, type PaireDeLAlbum,
} from './album-de-la-tete-pur';

/* ══ L'ALBUM DE LA TÊTE, CÔTÉ TRÔNE — 3 décembre 2026 (audit B13) ══════════

   La règle vit dans `album-de-la-tete-pur.ts` ; ici, ce qui touche le
   poste et le serveur :
     · la table des paires (0275), liée au magasin comme les autres ;
     · LA FILE : une photo prise sans réseau attend sur le poste (IndexedDB),
       et part au retour du réseau, sans que personne n'y pense. La fin de
       séance n'attend jamais l'envoi ;
     · les adresses signées (dix minutes) pour voir une photo ;
     · la garde : passé son terme, une paire s'efface du compartiment, puis
       de la table. Une fois par jour, par l'onglet qui tient la main.

   Ce module n'est lu QUE par le Trône (l'équipe). Le site lit en direct par
   `album_du_site()` (revelateur/album-du-site.ts) ; Ma Couronne ne lit rien
   pour l'instant. */

const enListe = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => x && typeof x === 'object') : []);

export const albumStore = createStore<PaireDeLAlbum[]>('mnd_album_de_la_tete', []);
bindCollection(albumStore, TABLE_DE_L_ALBUM);
export const useAlbum = (): PaireDeLAlbum[] => enListe<PaireDeLAlbum>(useStore(albumStore)[0]);

const ecrisLaPaire = (p: PaireDeLAlbum): void => {
  albumStore.set((prev) => {
    const l = enListe<PaireDeLAlbum>(prev);
    return l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [...l, p];
  });
};
const paireDe = (id: string): PaireDeLAlbum | undefined => enListe<PaireDeLAlbum>(albumStore.get()).find((x) => x.id === id);

/* ── LA PHOTO, RÉDUITE SUR LE POSTE ──────────────────────────────────── */
type Reduite = { blob: Blob; largeur: number; hauteur: number };
async function reduis(f: Blob): Promise<Reduite> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, COTE_MAX_DE_L_ALBUM / Math.max(img.width, img.height));
  const largeur = Math.max(1, Math.round(img.width * k));
  const hauteur = Math.max(1, Math.round(img.height * k));
  const c = document.createElement('canvas');
  c.width = largeur; c.height = hauteur;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Ce poste ne sait pas réduire une image.');
  ctx.drawImage(img, 0, 0, largeur, hauteur);
  img.close?.();
  /* Trois qualités au plus : une photo très chargée qui dépasse encore le
     plafond du compartiment est refusée ici, pas au serveur. */
  for (const q of [QUALITE_DE_L_ALBUM, 0.7, 0.6]) {
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q));
    if (blob && blob.size <= OCTETS_MAX_DE_L_ALBUM) return { blob, largeur, hauteur };
  }
  throw new Error('La photo reste trop lourde, même réduite.');
}

/** Trente-deux signes tirés au hasard : le nom du fichier ne dit rien. */
function alea(): string {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return Array.from(o, (x) => '0123456789abcdefghijklmnopqrstuvwxyz'[x % 36]).join('');
}

/* ── LA FILE, SUR LE POSTE ───────────────────────────────────────────── */
type Entree = EnvoiEnAttente & { blob: Blob };
const BASE = 'mnd-album-de-la-tete';
const RAYON = 'file';
let memoire: Map<string, Entree> | null = null; // sans IndexedDB : la séance seule, et on le dit

function ouvre(): Promise<IDBDatabase | null> {
  return new Promise((ok) => {
    try {
      if (typeof indexedDB === 'undefined') { ok(null); return; }
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(RAYON)) r.result.createObjectStore(RAYON, { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch { ok(null); }
  });
}
async function avecLeRayon<T>(mode: IDBTransactionMode, fait: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await ouvre();
  if (!db) return null;
  return new Promise((ok) => {
    try {
      const t = db.transaction(RAYON, mode);
      const r = fait(t.objectStore(RAYON));
      t.oncomplete = () => { db.close(); ok(r.result); };
      t.onerror = () => { db.close(); ok(null); };
      t.onabort = () => { db.close(); ok(null); };
    } catch { db.close(); ok(null); }
  });
}
async function litLaFile(): Promise<Entree[]> {
  const l = await avecLeRayon<Entree[]>('readonly', (s) => s.getAll() as IDBRequest<Entree[]>);
  if (l === null) return [...(memoire ?? new Map()).values()];
  return l;
}
async function poseDansLaFile(e: Entree): Promise<'poste' | 'seance'> {
  const r = await avecLeRayon('readwrite', (s) => s.put(e));
  if (r !== null) return 'poste';
  (memoire ??= new Map()).set(e.id, e);
  return 'seance';
}
async function oteDeLaFile(id: string): Promise<void> {
  memoire?.delete(id);
  await avecLeRayon('readwrite', (s) => s.delete(id));
}

/* Ce que les écrans voient de la file : sans les octets. */
let vue: EnvoiEnAttente[] = [];
const ecoutes = new Set<() => void>();
async function rafraichisLaVue(): Promise<void> {
  vue = (await litLaFile()).map(({ blob: _b, ...e }) => e); // eslint-disable-line @typescript-eslint/no-unused-vars
  for (const f of ecoutes) f();
}
export function useFileDeLAlbum(): EnvoiEnAttente[] {
  return useSyncExternalStore((f) => { ecoutes.add(f); return () => { ecoutes.delete(f); }; }, () => vue, () => vue);
}

/* ── LES CHEMINS À RETIRER ───────────────────────────────────────────
   Une photo remplacée ou retirée quitte le compartiment. Sans réseau, son
   chemin attend ici (des chemins seulement, jamais d'image). */
const A_RETIRER = 'mnd_album_a_retirer';
const lisARetirer = (): string[] => { try { return enListe<string>(JSON.parse(localStorage.getItem(A_RETIRER) ?? '[]')).filter((x) => typeof x === 'string'); } catch { return []; } };
const ecrisARetirer = (l: string[]): void => { try { localStorage.setItem(A_RETIRER, JSON.stringify([...new Set(l)].slice(-200))); } catch { /* tant pis : il restera un fichier orphelin */ } };
async function retireDuCompartiment(chemins: string[]): Promise<void> {
  const l = chemins.filter(Boolean);
  if (!l.length) return;
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) { ecrisARetirer([...lisARetirer(), ...l]); return; }
  const { error } = await supabase.storage.from(COMPARTIMENT_DE_L_ALBUM).remove(l);
  if (error) ecrisARetirer([...lisARetirer(), ...l]);
}

/* ── PRENDRE UNE PHOTO ───────────────────────────────────────────────── */
export type RendezVousDeLAlbum = { id: string; branchId: string; clientId: string; date: string };

/** Réduit la photo, la met en file, et tente l'envoi. Ne jette jamais :
    la fin de séance ne dépend pas d'une photo. */
export async function prendsLaPhoto(o: { rdv: RendezVousDeLAlbum; moment: MomentDeLaPhoto; fichier: Blob; par?: string }): Promise<{ ok: true; ou: 'poste' | 'seance' } | { ok: false; pourquoi: string }> {
  try {
    if (!o.rdv.clientId) return { ok: false, pourquoi: 'Ce rendez-vous n’a pas de fiche : la photo n’aurait nulle part où vivre.' };
    const r = await reduis(o.fichier);
    const a = alea();
    const e: Entree = {
      id: a, chemin: cheminDeLAlbum(a), moment: o.moment, rdvId: o.rdv.id, clientId: o.rdv.clientId, branchId: o.rdv.branchId,
      jour: o.rdv.date, prisLe: new Date().toISOString(), ...(o.par ? { par: o.par } : {}),
      octets: r.blob.size, largeur: r.largeur, hauteur: r.hauteur, essais: 0, prochainMs: 0, blob: r.blob,
    };
    const ou = await poseDansLaFile(e);
    apercus.set(`${o.rdv.id}:${o.moment}`, URL.createObjectURL(r.blob));
    await rafraichisLaVue();
    void videLaFile();
    return { ok: true, ou };
  } catch (err) {
    return { ok: false, pourquoi: err instanceof Error ? err.message : 'La photo n’a pas pu être lue.' };
  }
}

/** L'aperçu de ce qui vient d'être pris sur ce poste (avant même l'envoi). */
const apercus = new Map<string, string>();
export const apercuLocal = (rdvId: string, moment: MomentDeLaPhoto): string | undefined => apercus.get(`${rdvId}:${moment}`);

/* ── VIDER LA FILE ───────────────────────────────────────────────────── */
let enCours = false;
export async function videLaFile(): Promise<void> {
  if (enCours || !supabase || ongletEnPause()) return;
  enCours = true;
  try {
    const enLigne = typeof navigator === 'undefined' || navigator.onLine !== false;
    const restes = lisARetirer();
    if (enLigne && restes.length) {
      const { error } = await supabase.storage.from(COMPARTIMENT_DE_L_ALBUM).remove(restes);
      if (!error) ecrisARetirer([]);
    }
    const file = await litLaFile();
    const parId = new Map(file.map((e) => [e.id, e]));
    for (const d of aEnvoyerMaintenant(file, Date.now(), enLigne)) {
      const e = parId.get(d.id);
      if (!e) continue;
      const { error } = await supabase.storage.from(COMPARTIMENT_DE_L_ALBUM)
        .upload(e.chemin, e.blob, { contentType: 'image/jpeg', upsert: false, cacheControl: String(DUREE_DE_L_ADRESSE_S) });
      /* DÉJÀ LÀ : un premier envoi a réussi et sa réponse s'est perdue. Le
         nom est tiré au hasard, ce fichier est donc bien le nôtre. */
      const dejaLa = !!error && /exist|duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ''}`);
      if (error && !dejaLa) {
        await poseDansLaFile({ ...e, essais: e.essais + 1, prochainMs: prochainEssaiMs(e.essais + 1, Date.now()) });
        continue;
      }
      const r = paireAvecLaPhoto(paireDe(idDeLaPaire(e.rdvId)), e, e.moment, {
        chemin: e.chemin, prisLe: e.prisLe, ...(e.par ? { par: e.par } : {}), octets: e.octets,
        ...(e.largeur ? { largeur: e.largeur } : {}), ...(e.hauteur ? { hauteur: e.hauteur } : {}),
      });
      ecrisLaPaire(r.paire);
      await oteDeLaFile(e.id);
      if (r.ancien) await retireDuCompartiment([r.ancien]);
    }
  } finally {
    enCours = false;
    await rafraichisLaVue();
  }
}

/* ── LES GESTES SUR UNE PAIRE ────────────────────────────────────────── */
export async function retireLaPhoto(p: PaireDeLAlbum, moment: MomentDeLaPhoto): Promise<void> {
  const r = paireSansLaPhoto(p, moment);
  apercus.delete(`${p.rdvId}:${moment}`);
  if (!r.paire.avant && !r.paire.apres) albumStore.set((prev) => enListe<PaireDeLAlbum>(prev).filter((x) => x.id !== p.id));
  else ecrisLaPaire(r.paire);
  if (r.ancien) await retireDuCompartiment([r.ancien]);
}

/** La direction la choisit pour le site (la base rend le choix à qui n'est
    pas de la direction). La légende vient du catalogue. */
export function choisisPourLeSite(p: PaireDeLAlbum, legende: { geste: string; detail: string }, par?: string): void {
  ecrisLaPaire({ ...p, site: choixDuSite(p, legende, new Date().toISOString(), par) });
}
export function retireDuSite(p: PaireDeLAlbum): void {
  const { site: _s, ...reste } = p; // eslint-disable-line @typescript-eslint/no-unused-vars
  ecrisLaPaire(reste);
}

/* ── LES ADRESSES SIGNÉES ────────────────────────────────────────────── */
const signees = new Map<string, { url: string; jusquA: number }>();
/** Une adresse de dix minutes par chemin ; gardée huit minutes sur le poste. */
export async function adressesDe(chemins: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const maintenant = Date.now();
  const manquent: string[] = [];
  for (const c of new Set(chemins.filter(Boolean))) {
    const s = signees.get(c);
    if (s && s.jusquA > maintenant) out.set(c, s.url); else manquent.push(c);
  }
  if (manquent.length && supabase) {
    const { data, error } = await supabase.storage.from(COMPARTIMENT_DE_L_ALBUM).createSignedUrls(manquent, DUREE_DE_L_ADRESSE_S);
    if (!error) {
      for (const d of data ?? []) {
        if (!d.path || !d.signedUrl || d.error) continue;
        signees.set(d.path, { url: d.signedUrl, jusquA: maintenant + (DUREE_DE_L_ADRESSE_S - 120) * 1000 });
        out.set(d.path, d.signedUrl);
      }
    }
  }
  return out;
}

/* ── LA GARDE : CE QUI A FAIT SON TEMPS S'EFFACE ─────────────────────────
   Une fois par jour et par poste, par l'onglet qui tient la main. Jamais
   sans la fiche (une fiche absente du poste : on ne juge pas), jamais une
   séance sans date, vingt paires au plus par passage. Les fichiers d'abord ;
   la ligne ensuite, seulement s'ils sont partis. */
const GARDE_DU_JOUR = 'mnd_album_garde_du_jour';
export async function gardeDuJour(): Promise<number> {
  if (!supabase || ongletEnPause()) return 0;
  const jour = momentDuSalon().jour;
  try { if (localStorage.getItem(GARDE_DU_JOUR) === jour) return 0; } catch { /* on passe quand même */ }
  const fiches = new Map(enListe<{ id: string }>(clientsStore.get()).map((c) => [c.id, c]));
  const aPartir = enListe<PaireDeLAlbum>(albumStore.get())
    .filter((p) => fiches.has(p.clientId) && aEffacer(p, fiches.get(p.clientId) as FicheDuDroit, jour))
    .slice(0, 20);
  let n = 0;
  for (const p of aPartir) {
    const chemins = [p.avant?.chemin, p.apres?.chemin].filter((c): c is string => !!c);
    const { error } = chemins.length ? await supabase.storage.from(COMPARTIMENT_DE_L_ALBUM).remove(chemins) : { error: null };
    if (error) continue;
    albumStore.set((prev) => enListe<PaireDeLAlbum>(prev).filter((x) => x.id !== p.id));
    n += 1;
  }
  try { localStorage.setItem(GARDE_DU_JOUR, jour); } catch { /* tant pis */ }
  return n;
}

/* ── LE POSTE SE REMET À JOUR TOUT SEUL ──────────────────────────────── */
if (typeof window !== 'undefined' && supabase) {
  void rafraichisLaVue();
  window.addEventListener('online', () => { void videLaFile(); });
  setTimeout(() => { void videLaFile(); }, 5_000);
  setInterval(() => { if (vue.length || lisARetirer().length) void videLaFile(); }, 60_000);
  /* Deux minutes : le temps que les fiches et les paires soient lues. */
  setTimeout(() => { void gardeDuJour(); }, 120_000);
}
