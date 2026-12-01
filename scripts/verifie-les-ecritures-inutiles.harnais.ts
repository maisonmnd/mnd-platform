/* LES ÉCRITURES QUI NE CHANGENT RIEN — une séance, lancée par
   `verifie-les-ecritures-inutiles.mjs` (26 novembre 2026, audit du Trône, A3).

   La VRAIE synchronisation (`bindCollection`, `bindDocument`) sur le faux
   serveur (`faux-supabase.ts`), dont on compte les requêtes : chaque envoi
   (`upsert`, et le nombre de lignes qu'il porte) et chaque ligne du journal
   des gestes (`insert` dans `journal_gestes`). Une table par scène ; les
   fiches sont inventées.

     pur  · `memeTexte`, `dejaAuServeur`, `gestesEntre` et `recus` ;
     E1   · la même ligne, recopiée : aucun envoi ;
     E2   · la même ligne, champs rangés autrement : aucun envoi, rien en file ;
     E2d  · un réglage rangé autrement : aucun envoi ;
     E2e  · un réglage changé puis remis comme au serveur avant l'envoi : aucun envoi ;
     E3   · un vrai changement : un envoi, d'une ligne ;
     E3d  · un vrai changement de réglage : un envoi ;
     E3c  · une ligne changée puis remise comme au serveur avant l'envoi : aucun envoi ;
     E7   · le journal : un champ technique part sans ligne au journal, un champ
            nommé en fait une, un rangement ne fait ni envoi ni ligne ;
     E8   · le serveur porte déjà la ligne (l'autre poste a fait le même
            geste) : elle ne repart pas, et le journal se tait ;
     E9   · un repère vide et toute la table revenue dans le magasin : les
            lignes que le serveur porte à l'identique ne repartent pas ;
     E10  · avant la première lecture, une copie d'hier rangée autrement
            n'écrase pas l'écriture plus récente d'un autre poste (ligne, puis
            réglage) ;
     E4   · une première lecture vide d'un instant (la copie et un geste en
            attente sur le poste) : rien n'est effacé ni envoyé, la relecture
            rend la table, le geste part sans conflit ;
     E4v  · la table vraiment vide : la copie cède deux secondes plus tard,
            rien n'est renvoyé ;
     E4p  · un poste vide, une table vide : aligné tout de suite ;
     E5   · le serveur saute une ligne identique (0262) : l'envoi ne se
            répète pas, la table ne reste ni « en attente » ni en échec ;
     ER   · sans écho, un geste reçu sort de la file même si sa ligne a été
            rangée autrement pendant l'envoi ;
     E4r  · vide puis alignée, une création hors ligne, la purge de
            déconnexion, le retour du réseau, une autre création : les deux
            arrivent (1er décembre 2026) ;
     E11  · la seconde tranche refusée : le journal dit quand même la
            première (1er décembre 2026). */
import './faux-stockage';
import { leReseauRevient } from './faux-stockage';
import { faux, heureServeur, supabase as fauxSb } from './faux-supabase';
import { createStore, purgeLocalKeys } from '../src/shared/store';
import * as synchro from '../src/shared/sync';
import { laPorteARepondu } from '../src/shared/auth';
import { gestesEntre, lisLesConflitsNotes, recus, type Entree } from '../src/shared/file-d-attente';
import { memeContenu, memeTexte } from '../src/shared/meme-contenu';

const attend = (ms: number) => new Promise((r) => setTimeout(r, ms));
const resultat: Record<string, unknown> = {};

/* ── LE COMPTE DES REQUÊTES ──────────────────────────────────────────── */
type Charge = { id?: string; key?: string; branch_id?: unknown; data: unknown };
type Req = { t: string; charge: unknown };
const proto = Object.getPrototypeOf(fauxSb.from('__amorce')) as Record<string, (...a: unknown[]) => unknown>;
const upsertDOrigine = proto.upsert;
const insertDOrigine = proto.insert;
const inDOrigine = proto.in;
const envois: { table: string; lignes: number }[] = [];
/* LES RELECTURES PAR IDENTIFIANT (`select … in('id', …)`) : une ligne
   identique ne coûte pas même une requête de lecture. */
const relectures: string[] = [];
proto.in = function (this: Req & { op?: string }, col: unknown, v: unknown) {
  if (col === 'id' && this.op !== 'delete') relectures.push(this.t);
  return inDOrigine.call(this, col, v);
};
const journal: { table: string; verbe: string; champs: number }[] = [];
/** Les tables où le faux serveur saute une ligne identique, comme 0262. */
const sautees = new Set<string>();
/** Les tables où le faux serveur refuse le DEUXIÈME envoi (une contrainte). */
const deuxiemeRefuse = new Set<string>();
proto.upsert = function (this: Req, rows: unknown) {
  let lignes = (Array.isArray(rows) ? rows : [rows]) as Charge[];
  envois.push({ table: this.t, lignes: lignes.length });
  if (deuxiemeRefuse.has(this.t) && envoisDe(this.t).length === 2) {
    const refus = { data: null, error: { message: 'new row violates check constraint "banc"' } };
    return { then: (ok?: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(refus).then(ok, ko) };
  }
  if (sautees.has(this.t)) {
    const m = faux.base.get(this.t);
    lignes = lignes.filter((r) => {
      const l = m?.get(String(r.id ?? r.key));
      return !(l && memeContenu(l.data, r.data) && ((l.branch_id ?? null) === (r.branch_id ?? null)));
    });
  }
  return upsertDOrigine.call(this, lignes);
};
proto.insert = function (this: Req, rows: unknown) {
  if (this.t === 'journal_gestes') {
    for (const r of (Array.isArray(rows) ? rows : [rows]) as { data: { table: string; verbe: string; champs?: unknown[] } }[]) {
      journal.push({ table: r.data.table, verbe: r.data.verbe, champs: r.data.champs?.length ?? 0 });
    }
  }
  return insertDOrigine.call(this, rows);
};
const envoisDe = (t: string) => envois.filter((e) => e.table === t);
const lignesEnvoyees = (t: string) => envoisDe(t).reduce((n, e) => n + e.lignes, 0);
const journalDe = (t: string) => journal.filter((j) => j.table === t);
/** Ce qui s'est passé pour une table depuis `depuis` (un instantané des compteurs). */
const instant = () => ({ e: envois.length, j: journal.length, r: relectures.length });
const depuis = (t: string, i: { e: number; j: number; r: number }) => ({
  relectures: relectures.slice(i.r).filter((x) => x === t).length,
  envois: envois.slice(i.e).filter((e) => e.table === t).length,
  lignes: envois.slice(i.e).filter((e) => e.table === t).reduce((n, e) => n + e.lignes, 0),
  journal: journal.slice(i.j).filter((j) => j.table === t).map((j) => `${j.verbe}:${j.champs}`),
});

/* ── LE SERVEUR ET L'APPAREIL ────────────────────────────────────────── */
type Ligne = { id: string; branchId: string; [k: string]: unknown };
/** Une ligne posée au serveur sans que le direct le dise (un autre poste, hier). */
const auServeurEnSilence = (t: string, data: Ligne): void => {
  let m = faux.base.get(t);
  if (!m) { m = new Map(); faux.base.set(t, m); }
  m.set(data.id, { id: data.id, branch_id: data.branchId, data, updated_at: heureServeur() });
};
const docEnSilence = (cle: string, data: unknown): void => {
  let m = faux.base.get('documents');
  if (!m) { m = new Map(); faux.base.set('documents', m); }
  m.set(cle, { id: cle, key: cle, data, updated_at: heureServeur() } as never);
};
const serveur = (t: string, id: string): Ligne | undefined => (faux.base.get(t)?.get(id) as { data: Ligne } | undefined)?.data;
const doc = (cle: string): Record<string, unknown> | undefined => (faux.base.get('documents')?.get(cle) as { data: Record<string, unknown> } | undefined)?.data;
const fileDe = (t: string): number => Object.keys(JSON.parse(localStorage.getItem(`trone::file::${t}`) || '{}') as object).length;
const conflitsDe = (t: string): number => lisLesConflitsNotes().filter((c) => c.table === t).length;
/** La même ligne, champs dans l'ordre inverse. */
const renverse = <X extends Record<string, unknown>>(x: X): X =>
  Object.fromEntries(Object.keys(x).reverse().map((k) => [k, x[k]])) as X;
const ouvre = async (t: string, lignes: Ligne[], o: { cache?: Ligne[]; attente?: number } = {}) => {
  for (const l of lignes) auServeurEnSilence(t, l);
  if (o.cache) localStorage.setItem(`trone::mnd_${t}`, JSON.stringify(o.cache));
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  synchro.bindCollection(s, t);
  await attend(o.attente ?? 600);
  return s;
};
const ouvreLeDoc = async (cle: string, data: Record<string, unknown> | null, o: { cache?: unknown; avant?: (s: ReturnType<typeof createStore<Record<string, unknown>>>) => void } = {}) => {
  if (data) docEnSilence(cle, data);
  /* Le geste de l'appareil vient APRÈS l'écriture du serveur, nettement. */
  await attend(30);
  if (o.cache !== undefined) localStorage.setItem(`trone::mnd_${cle}`, JSON.stringify(o.cache));
  const s = createStore<Record<string, unknown>>(`mnd_${cle}`, {});
  synchro.bindDocument(s, cle);
  o.avant?.(s);
  await attend(600);
  return s;
};
const etatDeSync = (t: string) => {
  const e = synchro.getSyncState();
  return { attente: e.pendingNames.includes(t), echec: e.failedNames.includes(t) };
};

/* ── pur ─────────────────────────────────────────────────────────────── */
{
  const e = (j: unknown): Entree => ({ op: 'set', at: '2026-11-26T10:00:00.000Z', j: JSON.stringify(j) });
  const avant = new Map([['x', '{"a":1,"b":2}'], ['y', '{"a":1}']]);
  const apres = new Map([['x', '{"b":2,"a":1}'], ['y', '{"a":2}']]);
  resultat.pur = {
    memeTexteRange: memeTexte('{"a":1,"b":{"c":1,"d":2}}', '{"b":{"d":2,"c":1},"a":1}'),
    memeTexteListe: memeTexte('{"l":[1,2]}', '{"l":[2,1]}'),
    memeTexteAbsent: memeTexte(undefined, '{}'),
    memeTexteDeuxAbsents: memeTexte(undefined, undefined),
    memeTexteIllisible: memeTexte('{casse', '{"a":1}'),
    memeTexteValeur: memeTexte('{"a":1}', '{"a":2}'),
    dejaLa: synchro.dejaAuServeur({ id: 'x', branch_id: 'b', data: { a: 1, b: 2 } }, { id: 'x', branch_id: 'b', data: { b: 2, a: 1 }, updated_at: 't' }),
    dejaLaBrancheNulle: synchro.dejaAuServeur({ id: 'x', branch_id: null, data: { a: 1 } }, { id: 'x', data: { a: 1 } }),
    pasLaBranche: synchro.dejaAuServeur({ id: 'x', branch_id: 'b2', data: { a: 1 } }, { id: 'x', branch_id: 'b', data: { a: 1 } }),
    pasLaColonne: synchro.dejaAuServeur({ id: 'x', branch_id: 'b', data: { a: 1 }, genre: 'rappel' }, { id: 'x', branch_id: 'b', data: { a: 1 }, genre: 'devis' }),
    pasLeContenu: synchro.dejaAuServeur({ id: 'x', branch_id: 'b', data: { a: 1 } }, { id: 'x', branch_id: 'b', data: { a: 2 } }),
    pasDeServeur: synchro.dejaAuServeur({ id: 'x', data: {} }, undefined),
    gestesRanges: [...gestesEntre(avant, apres, 't', () => true, () => undefined, memeTexte).keys()],
    gestesALaLettre: [...gestesEntre(avant, apres, 't').keys()].sort(),
    recusRanges: recus(new Map([['x', e({ a: 1, b: 2 })]]), new Map([['x', '{"b":2,"a":1}']]), memeTexte),
    recusALaLettre: recus(new Map([['x', e({ a: 1, b: 2 })]]), new Map([['x', '{"b":2,"a":1}']])),
  };
}

laPorteARepondu();
const L = (id: string, o: Record<string, unknown> = {}): Ligne => ({ id, branchId: 'b', nom: 'Shadé', rang: 1, ...o });

/* E10 EN PREMIER : l'horloge du faux serveur avance d'une milliseconde par
   écriture ; jouée après les rafales, elle pourrait passer devant celle du
   poste et changer le sens de l'arbitrage qu'on éprouve. */
{
  /* La ligne : le serveur porte « Audrey » (un autre poste, plus récent) ; la
     copie du poste dit encore « Shadé ». Avant la première lecture, un calcul
     de démarrage reconstruit la ligne, champs rangés autrement. */
  const t = 'ei_avant';
  auServeurEnSilence(t, L('x', { nom: 'Audrey' }));
  await attend(30);
  localStorage.setItem(`trone::mnd_${t}`, JSON.stringify([L('x')]));
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  const i = instant();
  synchro.bindCollection(s, t);
  s.set((p) => p.map(renverse));
  await attend(900);
  resultat.E10 = { serveur: serveur(t, 'x')?.nom, ecran: s.get()[0]?.nom, ...depuis(t, i), conflits: conflitsDe(t), file: fileDe(t) };

  /* Le réglage, de même. */
  const cle = 'ei_doc_avant';
  const j = instant();
  const d = await ouvreLeDoc(cle, { nom: 'Audrey', rang: 1 }, {
    cache: { nom: 'Shadé', rang: 1 },
    avant: (st) => { st.set(renverse(st.get())); },
  });
  await attend(400);
  resultat.E10d = { serveur: doc(cle)?.nom, ecran: d.get().nom, ...depuis('documents', j) };
}

/* E1, E2, E3, E3c : les lignes. */
{
  const t = 'ei_lignes';
  const s = await ouvre(t, [L('a'), L('b'), L('c')]);
  let i = instant();
  s.set((p) => p.map((x) => ({ ...x })));
  await attend(700);
  resultat.E1 = { ...depuis(t, i), file: fileDe(t) };

  i = instant();
  s.set((p) => p.map(renverse));
  await attend(700);
  resultat.E2 = { ...depuis(t, i), file: fileDe(t) };

  i = instant();
  s.set((p) => p.map((x) => (x.id === 'b' ? { ...x, nom: 'Audrey' } : x)));
  await attend(900);
  resultat.E3 = { ...depuis(t, i), serveur: serveur(t, 'b')?.nom, file: fileDe(t) };

  /* Changée, puis remise comme au serveur (rangée autrement) dans le quart
     de seconde : rien n'a changé au moment de partir. */
  i = instant();
  s.set((p) => p.map((x) => (x.id === 'c' ? { ...x, nom: 'Chadé' } : x)));
  s.set((p) => p.map((x) => (x.id === 'c' ? renverse({ ...x, nom: 'Shadé' }) : x)));
  await attend(900);
  resultat.E3c = { ...depuis(t, i), serveur: serveur(t, 'c')?.nom, file: fileDe(t) };
}

/* E2d, E2e, E3d : les réglages. */
{
  const cle = 'ei_doc';
  const d = await ouvreLeDoc(cle, { nom: 'Shadé', rang: 1, sous: { a: 1, b: 2 } });
  let i = instant();
  d.set(renverse({ ...d.get(), sous: { b: 2, a: 1 } }));
  await attend(700);
  resultat.E2d = depuis('documents', i);

  i = instant();
  d.set({ ...d.get(), nom: 'Chadé' });
  d.set(renverse({ ...d.get(), nom: 'Shadé' }));
  await attend(700);
  resultat.E2e = depuis('documents', i);

  i = instant();
  d.set({ ...d.get(), nom: 'Audrey' });
  await attend(700);
  resultat.E3d = { ...depuis('documents', i), serveur: doc(cle)?.nom };
}

/* E7 : le journal, sur une table qu'il suit. */
{
  const t = 'clients';
  const F = (o: Record<string, unknown> = {}): Ligne => ({ id: 'f1', branchId: 'b', name: 'Shadé', resume: 'r1', ...o });
  const s = await ouvre(t, [F()]);
  let i = instant();
  s.set((p) => p.map((x) => ({ ...x, resume: 'r2' })));
  await attend(800);
  const technique = depuis(t, i);
  i = instant();
  s.set((p) => p.map((x) => ({ ...x, name: 'Audrey' })));
  await attend(800);
  const nomme = depuis(t, i);
  i = instant();
  s.set((p) => p.map(renverse));
  await attend(800);
  const range = depuis(t, i);
  resultat.E7 = { technique, nomme, range };
}

/* E8 : le serveur porte déjà ce que ce poste allait envoyer. */
{
  const t = 'appointments';
  const R = (o: Record<string, unknown> = {}): Ligne => ({ id: 'r1', branchId: 'b', date: '2026-12-01', time: '10:00', status: 'confirmé', ...o });
  const s = await ouvre(t, [R()]);
  auServeurEnSilence(t, R({ status: 'annulé' }));
  const i = instant();
  s.set((p) => p.map((x) => ({ ...x, status: 'annulé' })));
  await attend(900);
  resultat.E8 = { ...depuis(t, i), serveur: serveur(t, 'r1')?.status, ecran: s.get()[0]?.status, file: fileDe(t) };
}

/* E9 : un repère vide (première lecture vide sur un poste vide), puis toute
   la table revient dans le magasin comme un geste (l'autre onglet d'avant le
   20 novembre). Le serveur la porte à l'identique. */
{
  const t = 'ei_massif';
  const lignes = Array.from({ length: 30 }, (_, k) => L(`m${String(k).padStart(2, '0')}`, { rang: k }));
  for (const l of lignes) auServeurEnSilence(t, l);
  const cachee = faux.base.get(t)!;
  faux.base.delete(t);
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  synchro.bindCollection(s, t);
  await attend(400);
  faux.base.set(t, cachee);
  const i = instant();
  s.set(lignes.map((l) => ({ ...l })));
  await attend(1500);
  resultat.E9 = { ...depuis(t, i), auServeur: faux.base.get(t)!.size, file: fileDe(t) };
}

/* E4 : une première lecture vide d'un instant. Le poste garde cinq lignes et
   un geste en attente sur l'une d'elles (fait hors ligne, après la dernière
   écriture du serveur). */
{
  const t = 'ei_vide_passager';
  const lignes = Array.from({ length: 5 }, (_, k) => L(`p${k}`));
  for (const l of lignes) auServeurEnSilence(t, l);
  await attend(30);
  const cachee = faux.base.get(t)!;
  faux.base.delete(t);
  localStorage.setItem(`trone::mnd_${t}`, JSON.stringify(lignes));
  const geste: Entree = { op: 'set', at: new Date().toISOString(), j: JSON.stringify(L('p2', { nom: 'Audrey' })), connue: true };
  localStorage.setItem(`trone::file::${t}`, JSON.stringify({ p2: geste }));
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  const i = instant();
  synchro.bindCollection(s, t);
  await attend(400);
  const pendant = { ecran: s.get().length, ...depuis(t, i), conflits: conflitsDe(t), file: fileDe(t) };
  faux.base.set(t, cachee);
  await attend(2600);
  resultat.E4 = {
    pendant,
    apres: { ecran: s.get().length, serveur: serveur(t, 'p2')?.nom, ...depuis(t, i), conflits: conflitsDe(t), file: fileDe(t) },
  };
}

/* E4v : la table est vraiment vide ; le poste garde une copie d'hier. */
{
  const t = 'ei_vide_vrai';
  localStorage.setItem(`trone::mnd_${t}`, JSON.stringify([L('v1'), L('v2'), L('v3')]));
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  const i = instant();
  synchro.bindCollection(s, t);
  await attend(400);
  const pendant = { ecran: s.get().length, ...depuis(t, i) };
  await attend(2600);
  resultat.E4v = { pendant, apres: { ecran: s.get().length, auServeur: faux.base.get(t)?.size ?? 0, ...depuis(t, i), conflits: conflitsDe(t) } };
}

/* E4p : un poste vide, une table vide : rien à perdre, aligné tout de suite. */
{
  const t = 'ei_vide_partout';
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  synchro.bindCollection(s, t);
  await attend(400);
  s.set([L('n1')]);
  await attend(700);
  resultat.E4p = { ecran: s.get().length, auServeur: faux.base.get(t)?.size ?? 0, envois: lignesEnvoyees(t) };
}

/* E5 : le serveur saute une ligne identique, sans rien rendre (0262). Le
   poste la croit neuve (repère vide), elle part une fois, n'est pas écrite,
   ne revient pas en écho : rien ne doit se répéter. */
{
  const t = 'ei_saute';
  sautees.add(t);
  auServeurEnSilence(t, L('s1'));
  const cachee = faux.base.get(t)!;
  faux.base.delete(t);
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  synchro.bindCollection(s, t);
  await attend(400);
  faux.base.set(t, cachee);
  const ecrituresAvant = faux.ecritures;
  s.set([L('s1')]);
  await attend(3500);
  resultat.E5 = {
    envois: envoisDe(t).length, ecritures: faux.ecritures - ecrituresAvant,
    ...etatDeSync(t), file: fileDe(t), ecran: s.get().length,
  };
}

/* ER : sans écho, un geste dont la ligne a été rangée autrement pendant
   l'attente sort quand même de la file à l'envoi réussi. */
{
  const t = 'ei_recus';
  const s = await ouvre(t, [L('r')]);
  /* Le direct se tait pour cette table : seul l'envoi peut vider la file. */
  for (const f of [...faux.ecoutes]) {
    faux.ecoutes.delete(f);
    faux.ecoutes.add((p) => { if ((p as { table?: string }).table !== t) f(p); });
  }
  s.set((p) => p.map((x) => ({ ...x, nom: 'Audrey' })));
  s.set((p) => p.map(renverse));
  await attend(900);
  resultat.ER = { envois: envoisDe(t).length, serveur: serveur(t, 'r')?.nom, file: fileDe(t) };
}

/* E4r : vide, relue, alignée ; puis hors ligne, une création, la purge de
   déconnexion, le réseau revient, une autre création. Les deux lignes
   arrivent, la file se vide (1er décembre 2026, relecture : l'attente d'une
   table vide n'était jamais remise à zéro, et tout restait en file). */
{
  const t = 'ei_vide_retour';
  localStorage.setItem(`trone::mnd_${t}`, JSON.stringify([L('vieux')]));
  const s = createStore<Ligne[]>(`mnd_${t}`, []);
  synchro.bindCollection(s, t);
  await attend(2700);
  const aligne = s.get().length;
  faux.enLigne = false;
  s.set((p) => [...p, L('a1')]);
  await attend(500);
  purgeLocalKeys([`mnd_${t}`]);
  await attend(100);
  faux.enLigne = true;
  leReseauRevient();
  await attend(300);
  s.set((p) => [...p, L('a2')]);
  await attend(3500);
  resultat.E4r = { aligne, auServeur: [...(faux.base.get(t)?.keys() ?? [])].sort(), file: fileDe(t) };
}

/* E11 : deux tranches (401 lignes) ; la première passe, la seconde est
   refusée. Le journal dit les 400 lignes écrites (1er décembre 2026). */
{
  const t = 'invoices';
  const P = (k: number, o: Record<string, unknown> = {}): Ligne => ({ id: `f${String(k).padStart(3, '0')}`, branchId: 'b', number: `MND-${k}`, status: 'brouillon', ...o });
  const lignes = Array.from({ length: 401 }, (_, k) => P(k));
  const s = await ouvre(t, lignes, { attente: 900 });
  deuxiemeRefuse.add(t);
  const i = instant();
  s.set((p) => p.map((x) => ({ ...x, status: 'envoyée' })));
  await attend(2500);
  const j = journal.slice(i.j).filter((x) => x.table === t);
  resultat.E11 = { envois: envoisDe(t).map((e) => e.lignes), journal: j.length, verbes: [...new Set(j.map((x) => `${x.verbe}:${x.champs}`))] };
}

console.log(`RESULTAT ${JSON.stringify(resultat)}`);
process.exit(0);
