/* L'EFFACEMENT RÉSERVÉ À LA DIRECTION — une séance, lancée par
   `verifie-l-effacement-de-la-direction.mjs` (1er décembre 2026, audit du
   Trône, A4).

   La règle pure (`effacement-de-la-direction-pur`), puis la VRAIE
   synchronisation (`bindCollection`) sur le faux serveur, dont la RLS garde
   en silence ce que ce compte ne peut pas effacer (`faux.gardees`), comme la
   vraie base : aucune erreur, zéro ligne. Les fiches sont inventées.

     G1  · une table gardée : la ligne revient à sa place, sort de la file,
           ne va pas au journal, le poste le dit, la table reste verte ;
     G1b · revenue, elle ne repart pas en « posée » au geste suivant ;
     G2  · la base accepte : la ligne part, le journal le dit, rien n'est dit ;
     G3  · un geste de deux suppressions, l'une gardée : seule elle revient ;
     G4  · une ligne déjà effacée ailleurs ne revient pas ;
     G5  · une table hors de la liste, gardée quand même : la phrase générale. */
import './faux-stockage';
import { faux, heureServeur, supabase as fauxSb } from './faux-supabase';
import { createStore } from '../src/shared/store';
import * as synchro from '../src/shared/sync';
import { laPorteARepondu } from '../src/shared/auth';
import * as pur from '../src/shared/effacement-de-la-direction-pur';

const attend = (ms: number) => new Promise((r) => setTimeout(r, ms));
const resultat: Record<string, unknown> = {};

/* ── LE COMPTE DES REQUÊTES ──────────────────────────────────────────── */
type Req = { t: string };
const proto = Object.getPrototypeOf(fauxSb.from('__amorce')) as Record<string, (...a: unknown[]) => unknown>;
const insertDOrigine = proto.insert;
const upsertDOrigine = proto.upsert;
const journal: { table: string; verbe: string; piece: string }[] = [];
const envois: { table: string; ids: string[] }[] = [];
proto.insert = function (this: Req, rows: unknown) {
  if (this.t === 'journal_gestes') {
    for (const r of (Array.isArray(rows) ? rows : [rows]) as { data: { table: string; verbe: string; pieceId: string } }[]) {
      journal.push({ table: r.data.table, verbe: r.data.verbe, piece: r.data.pieceId });
    }
  }
  return insertDOrigine.call(this, rows);
};
proto.upsert = function (this: Req, rows: unknown) {
  envois.push({ table: this.t, ids: ((Array.isArray(rows) ? rows : [rows]) as { id: string }[]).map((r) => String(r.id)) });
  return upsertDOrigine.call(this, rows);
};
const alertes: synchro.EffacementGarde[] = [];
synchro.ecouteLesEffacementsGardes((e) => alertes.push(e));

/* ── LE SERVEUR ET L'APPAREIL ────────────────────────────────────────── */
type Ligne = { id: string; branchId: string; [k: string]: unknown };
const auServeurEnSilence = (t: string, data: Ligne): void => {
  let m = faux.base.get(t);
  if (!m) { m = new Map(); faux.base.set(t, m); }
  m.set(data.id, { id: data.id, branch_id: data.branchId, data, updated_at: heureServeur() });
};
const auServeur = (t: string): string[] => [...(faux.base.get(t)?.keys() ?? [])].sort();
const fileDe = (t: string): number => Object.keys(JSON.parse(localStorage.getItem(`trone::file::${t}`) || '{}') as object).length;
const ouvre = async (t: string, lignes: Ligne[]) => {
  for (const l of lignes) auServeurEnSilence(t, l);
  const s = createStore<Ligne[]>(`mnd_a4_${t}`, []);
  synchro.bindCollection(s, t);
  await attend(600);
  return s;
};
const etatDeSync = (t: string) => {
  const e = synchro.getSyncState();
  return { attente: e.pendingNames.includes(t), echec: e.failedNames.includes(t) };
};
const instant = () => ({ j: journal.length, e: envois.length, a: alertes.length });
const depuis = (t: string, i: { j: number; e: number; a: number }) => ({
  efface: journal.slice(i.j).filter((x) => x.table === t && x.verbe === 'efface').map((x) => x.piece).sort(),
  envois: envois.slice(i.e).filter((x) => x.table === t).map((x) => x.ids.sort().join('+')),
  alertes: alertes.slice(i.a).filter((x) => x.table === t).map((x) => ({ ids: [...x.ids].sort(), phrase: x.phrase })),
});
const L = (id: string, o: Record<string, unknown> = {}): Ligne => ({ id, branchId: 'b', nom: 'Shadé', ...o });

/* ── pur ─────────────────────────────────────────────────────────────── */
{
  const maintenant = Date.parse('2026-12-01T10:00:00.000Z');
  const il = (min: number) => new Date(maintenant - min * 60_000).toISOString();
  const vieux = { id: 'r', creeLe: il(120) };
  const frais = { id: 'r', creeLe: il(5) };
  const avant = (direction: boolean, table: string, lignes: object[]) => pur.refusAvantDEffacer(direction, table, lignes, maintenant);
  const echantillons = JSON.parse(process.env.A4_ECHANTILLONS ?? '[]') as Record<string, unknown>[];
  resultat.pur = {
    tables: Object.keys(pur.TABLES_GARDEES),
    fenetre: pur.FENETRE_DE_LA_MAIN_MIN,
    direction: ['souverain', 'gerant', 'maitre', undefined].map((r) => pur.estDeLaDirection(r)),
    ceQuiEfface: [
      pur.ceQuiEffaceSOuvre('souverain', true), pur.ceQuiEffaceSOuvre('souverain', false),
      pur.ceQuiEffaceSOuvre('gerant', true), pur.ceQuiEffaceSOuvre('maitre', true), pur.ceQuiEffaceSOuvre(undefined, true),
    ],
    avant: {
      directionRdvVieux: avant(true, 'appointments', [vieux]),
      maitreRdvVieux: avant(false, 'appointments', [vieux]),
      maitreRdvFrais: avant(false, 'appointments', [frais]),
      maitreRdvFraisPaye: avant(false, 'appointments', [{ ...frais, paidXof: 5000 }]),
      maitreRdvFraisVerse: avant(false, 'appointments', [{ ...frais, payments: [{ amountXof: 2000 }] }]),
      maitreRdvSansHeure: avant(false, 'appointments', [{ id: 'r' }]),
      maitreRdvAvenir: avant(false, 'appointments', [{ id: 'r', creeLe: new Date(maintenant + 10 * 60_000).toISOString() }]),
      maitreSerieMelee: avant(false, 'appointments', [frais, vieux]),
      maitreRien: avant(false, 'appointments', []),
      maitreFiche: avant(false, 'clients', [{ id: 'c' }]),
      maitreFacturePayee: avant(false, 'invoices', [{ id: 'f', status: 'payée' }]),
      maitreFactureVersee: avant(false, 'invoices', [{ id: 'f', status: 'envoyée', payments: [{ amountXof: 1 }] }]),
      maitreFactureSansArgent: avant(false, 'invoices', [{ id: 'f', status: 'envoyée', payments: [{ amountXof: 0 }] }]),
      maitreDepenseAttente: avant(false, 'expenses', [{ id: 'e', validation: { etat: 'attente' } }]),
      maitreDepenseValidee: avant(false, 'expenses', [{ id: 'e', validation: { etat: 'validee' } }]),
      maitreDepenseAcquise: avant(false, 'expenses', [{ id: 'e' }]),
      maitrePartsMelees: avant(false, 'expenses', [{ id: 'e1', validation: { etat: 'attente' } }, { id: 'e2' }]),
      maitreCaisse: avant(false, 'cashboxes', [{ id: 'k' }]),
      maitreTableLibre: avant(false, 'stock_mouvements', [{ id: 's' }]),
    },
    phrases: {
      rdv1: pur.phraseDuRefusDEffacement('appointments', 1),
      rdv3: pur.phraseDuRefusDEffacement('appointments', 3),
      fiche1: pur.phraseDuRefusDEffacement('clients', 1),
      fiche2: pur.phraseDuRefusDEffacement('clients', 2),
      depense1: pur.phraseDuRefusDEffacement('expenses', 1),
      caisse1: pur.phraseDuRefusDEffacement('cashboxes', 1),
      libre1: pur.phraseDuRefusDEffacement('stock_mouvements', 1),
      libre2: pur.phraseDuRefusDEffacement('stock_mouvements', 2),
      fusion: pur.REFUS_DE_LA_FUSION,
    },
    /* Les juges de l'argent, sur les échantillons que le banc donne aussi à la base (PGlite). */
    argent: echantillons.map((d) => [pur.pieceADeLArgent(d), pur.rdvADeLArgent(d)]),
  };
}

laPorteARepondu();

/* G1, G1b : une table gardée. */
{
  const t = 'appointments';
  const s = await ouvre(t, [L('r1', { date: '2026-12-01' }), L('r2', { date: '2026-12-02' })]);
  faux.gardees = new Set([t]);
  let i = instant();
  s.set((p) => p.filter((x) => x.id !== 'r1'));
  await attend(900);
  resultat.G1 = {
    ecran: s.get().map((x) => x.id).sort(), serveur: auServeur(t), ...depuis(t, i), file: fileDe(t), ...etatDeSync(t),
    nomRevenu: s.get().find((x) => x.id === 'r1')?.nom ?? null,
  };
  i = instant();
  s.set((p) => p.map((x) => (x.id === 'r2' ? { ...x, nom: 'Audrey' } : x)));
  await attend(900);
  resultat.G1b = { ...depuis(t, i), file: fileDe(t) };
  faux.gardees = undefined;
}

/* G2 : la base accepte. */
{
  const t = 'clients';
  const s = await ouvre(t, [L('c1'), L('c2')]);
  const i = instant();
  s.set((p) => p.filter((x) => x.id !== 'c1'));
  await attend(900);
  resultat.G2 = { ecran: s.get().map((x) => x.id).sort(), serveur: auServeur(t), ...depuis(t, i), file: fileDe(t), ...etatDeSync(t) };
}

/* G3 : deux suppressions d'un geste, l'une gardée. */
{
  const t = 'expenses';
  const s = await ouvre(t, [L('e1', { label: 'Mèches' }), L('e2', { label: 'Eau' }), L('e3', { label: 'Courant' })]);
  faux.gardees = new Set([`${t}:e1`]);
  const i = instant();
  s.set((p) => p.filter((x) => x.id !== 'e1' && x.id !== 'e2'));
  await attend(900);
  resultat.G3 = { ecran: s.get().map((x) => x.id).sort(), serveur: auServeur(t), ...depuis(t, i), file: fileDe(t), ...etatDeSync(t) };
  faux.gardees = undefined;
}

/* G4 : déjà effacée ailleurs (sans écho), puis effacée ici. */
{
  const t = 'invoices';
  const s = await ouvre(t, [L('i1'), L('i2')]);
  faux.base.get(t)?.delete('i1');
  const i = instant();
  s.set((p) => p.filter((x) => x.id !== 'i1'));
  await attend(900);
  resultat.G4 = { ecran: s.get().map((x) => x.id).sort(), serveur: auServeur(t), ...depuis(t, i), file: fileDe(t) };
}

/* G5 : une table hors de la liste, que la base garde quand même. */
{
  const t = 'stock_mouvements';
  const s = await ouvre(t, [L('m1'), L('m2')]);
  faux.gardees = new Set([t]);
  const i = instant();
  s.set((p) => p.filter((x) => x.id !== 'm1'));
  await attend(900);
  resultat.G5 = { ecran: s.get().map((x) => x.id).sort(), serveur: auServeur(t), ...depuis(t, i), file: fileDe(t) };
  faux.gardees = undefined;
}

console.log(`RESULTAT ${JSON.stringify(resultat)}`);
process.exit(0);
