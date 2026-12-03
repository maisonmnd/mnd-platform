/* LES VERSEMENTS SE RÉUNISSENT — une séance de la VRAIE synchronisation
   (`bindCollection`) sur le faux serveur (`faux-supabase.ts`), lancée par
   `verifie-les-versements-se-reunissent.mjs` (2 décembre 2026, les Portes du
   paiement, P5, lot L15).

   Une séance par processus (`ETAPE`), car la règle ne vaut que pour la table
   `invoices` et qu'un processus ne la lie qu'une fois. Chaque étape passe par
   UN des quatre sites qui fusionnent une ligne :
     - `envoi`   : ce poste porte une copie d'avant (le direct a manqué le
                   versement KkiaPay posé par le serveur) et encaisse au
                   comptoir : l'ENVOI (`pushDiff`) réunit les deux ;
     - `absorbe` : un second encaissement pendant que le premier voyage : ce
                   que l'écran ABSORBE après l'envoi garde les trois ;
     - `direct`  : hors ligne, un encaissement attend ; le versement du
                   serveur arrive en DIRECT : l'écran porte les deux ;
     - `file`    : hors ligne, un encaissement attend ; le serveur pose le
                   sien sans que le direct le dise ; au retour du réseau,
                   l'ARBITRE de la file réunit les deux ;
     - `retrait` : ce poste retire un versement qu'il connaissait, pendant que
                   le serveur en pose un autre : le premier sort, le second
                   reste ;
     - `dispute` : le même versement changé des deux côtés : la règle du
                   champ (le plus récent gagne, le nôtre gardé en conflit), et
                   ce que chacun a ajouté reste ;
     - `reprendre`, `reprendre-file` : la dispute perdue (le conflit vient
                   du direct, puis de l'arbitre de la file), puis « Reprendre
                   ma version » : notre heure des espèces revient, et le
                   versement KkiaPay que le serveur a posé RESTE (revue du
                   lot, 3 décembre 2026) ;
     - `rdv`     : les rendez-vous (`appointments.payments`) gardent la règle
                   du champ ;
     - `lignes`  : un autre tableau de la facture (`lines`) garde la règle du
                   champ.
   Les pièces sont inventées. */
import './faux-stockage';
import { leReseauRevient } from './faux-stockage';
import { faux, ecritAilleurs, heureServeur } from './faux-supabase';
import { createStore } from '../src/shared/store';
import * as synchro from '../src/shared/sync';
import { laPorteARepondu } from '../src/shared/auth';
import { champsQuiDifferent, lisLesConflits, lisLesConflitsNotes } from '../src/shared/file-d-attente';

type V = { id: string; amountXof: number; method: string; date: string; time?: string };
type T = { id: string; payeLe: string; montantXof: number; vuLe?: string };
type L = { id: string; label: string; qty: number; unitXof: number };
type Piece = { id: string; branchId: string; kind: 'facture'; status: string; number: string; lines: L[]; payments?: V[]; reglementsEnLigne?: T[] };

const attend = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dit = (x: unknown) => { console.log(`RESULTAT ${JSON.stringify(x)}`); process.exit(0); };

const JOUR = '2026-12-02';
const esp = (id: string, amountXof: number, o: Partial<V> = {}): V => ({ id, amountXof, method: 'Espèces', date: JOUR, time: '10:00', ...o });
const kk = (tx: string, amountXof: number): V => ({ id: `kkia-${tx}`, amountXof, method: 'KkiaPay', date: JOUR, time: '10:05' });
const trace = (tx: string, montantXof: number): T => ({ id: `kkia-${tx}`, payeLe: '2026-12-02T09:05:00.000Z', montantXof });
const P = (o: Partial<Piece> = {}): Piece => ({
  id: 'f1', branchId: 'b', kind: 'facture', status: 'envoyée', number: 'MND-ESSAI-1',
  lines: [{ id: 'l1', label: 'Rituel', qty: 1, unitXof: 30000 }], payments: [esp('esp-1', 5000)], ...o,
});

const ETAPE = process.env.ETAPE ?? 'envoi';
const TABLE = ETAPE === 'rdv' ? 'appointments' : 'invoices';

laPorteARepondu();
/** L'autre côté écrit, et le direct NE le dit PAS (canal tombé, onglet endormi). */
const ecritEnSilence = (data: Piece): void => {
  let m = faux.base.get(TABLE);
  if (!m) { m = new Map(); faux.base.set(TABLE, m); }
  m.set(data.id, { id: data.id, branch_id: data.branchId, data, updated_at: heureServeur() });
};
const auServeur = (): Piece => (faux.base.get(TABLE)!.get('f1') as { data: Piece }).data;
const ids = (p: Piece | undefined) => (p?.payments ?? []).map((v) => v.id).sort();
const traces = (p: Piece | undefined) => (p?.reglementsEnLigne ?? []).map((t) => t.id).sort();
const conflits = () => lisLesConflitsNotes().filter((c) => c.table === TABLE)
  .map((c) => champsQuiDifferent({ table: TABLE, notre: c.notre, leur: c.leur }));
const ouvre = async (depart: Piece) => {
  ecritAilleurs(TABLE, 'f1', depart);
  const s = createStore<Piece[]>(`mnd_versements_${ETAPE}`, []);
  synchro.bindCollection(s, TABLE);
  await attend(Number(process.env.OUVRE_MS ?? 600));
  return s;
};
const aLEcran = (s: { get: () => Piece[] }) => s.get().find((x) => x.id === 'f1');
const touche = (s: { set: (f: (p: Piece[]) => Piece[]) => void }, f: (p: Piece) => Piece) =>
  s.set((l) => l.map((x) => (x.id === 'f1' ? f(x) : x)));
const ajoute = (v: V) => (p: Piece): Piece => ({ ...p, payments: [...(p.payments ?? []), v] });
const voit = (s: { get: () => Piece[] }) => ({ serveur: ids(auServeur()), ecran: ids(aLEcran(s)), traces: [traces(auServeur()), traces(aLEcran(s))], conflits: conflits() });

if (ETAPE === 'envoi' || ETAPE === 'rdv') {
  /* La copie d'avant : le serveur a posé KkiaPay et sa trace, le direct ne
     l'a pas dit ; le comptoir encaisse 2 000 F en espèces. */
  const s = await ouvre(P());
  ecritEnSilence(P({ payments: [esp('esp-1', 5000), kk('tx1', 25000)], reglementsEnLigne: [trace('tx1', 25000)], status: 'payée' }));
  touche(s, ajoute(esp('pay-2', 2000, { time: '10:06' })));
  await attend(1500);
  dit(voit(s));
}

if (ETAPE === 'absorbe') {
  /* Le premier encaissement part (lecture puis écriture, 200 ms chacune) ;
     le second arrive pendant le voyage. */
  const s = await ouvre(P());
  ecritEnSilence(P({ payments: [esp('esp-1', 5000), kk('tx1', 25000)], reglementsEnLigne: [trace('tx1', 25000)] }));
  touche(s, ajoute(esp('pay-2', 2000)));
  await attend(350);
  touche(s, ajoute(esp('pay-3', 1000)));
  const pendant = ids(aLEcran(s));
  await attend(3000);
  dit({ ...voit(s), pendant });
}

if (ETAPE === 'direct') {
  const s = await ouvre(P());
  faux.enLigne = false;
  touche(s, ajoute(esp('pay-2', 2000)));
  await attend(500);
  ecritAilleurs(TABLE, 'f1', P({ payments: [esp('esp-1', 5000), kk('tx1', 25000)], reglementsEnLigne: [trace('tx1', 25000)] }));
  await attend(200);
  const pendant = ids(aLEcran(s));
  faux.enLigne = true;
  leReseauRevient();
  await attend(1800);
  dit({ ...voit(s), pendant });
}

if (ETAPE === 'file') {
  const s = await ouvre(P());
  faux.enLigne = false;
  touche(s, ajoute(esp('pay-2', 2000)));
  await attend(500);
  ecritEnSilence(P({ payments: [esp('esp-1', 5000), kk('tx1', 25000)], reglementsEnLigne: [trace('tx1', 25000)] }));
  faux.enLigne = true;
  leReseauRevient();
  await attend(1800);
  dit(voit(s));
}

if (ETAPE === 'retrait') {
  /* Ce poste CONNAÎT le versement KkiaPay (sa base le porte) et le retire ;
     pendant ce temps, MTN en pose un autre que le direct ne dit pas. */
  const s = await ouvre(P({ payments: [esp('esp-1', 5000), kk('tx1', 25000)], reglementsEnLigne: [trace('tx1', 25000)] }));
  ecritEnSilence(P({
    payments: [esp('esp-1', 5000), kk('tx1', 25000), { id: 'mtn-tx2', amountXof: 3000, method: 'MTN MoMo', date: JOUR, time: '10:07' }],
    reglementsEnLigne: [trace('tx1', 25000), { id: 'mtn-tx2', payeLe: '2026-12-02T09:07:00.000Z', montantXof: 3000 }],
  }));
  touche(s, (p) => ({ ...p, payments: (p.payments ?? []).filter((v) => v.id !== 'kkia-tx1') }));
  await attend(1500);
  dit(voit(s));
}

if (ETAPE === 'dispute') {
  /* Hors ligne, ce poste corrige l'heure des espèces et encaisse 2 000 F ;
     PLUS TARD, un autre poste corrige le montant des mêmes espèces, et le
     serveur pose KkiaPay. Le même versement : le plus récent gagne, le
     nôtre est gardé en conflit ; pay-2 et KkiaPay restent. */
  const s = await ouvre(P());
  faux.enLigne = false;
  touche(s, (p) => ({ ...p, payments: [esp('esp-1', 5000, { time: '09:30' }), esp('pay-2', 2000)] }));
  await attend(500);
  ecritAilleurs(TABLE, 'f1', P({ payments: [esp('esp-1', 6000), kk('tx1', 24000)], reglementsEnLigne: [trace('tx1', 24000)] }));
  await attend(200);
  faux.enLigne = true;
  leReseauRevient();
  await attend(1800);
  const e = aLEcran(s);
  dit({ ...voit(s), especes: (e?.payments ?? []).find((v) => v.id === 'esp-1') ?? null, especesServeur: (auServeur().payments ?? []).find((v) => v.id === 'esp-1') ?? null });
}

if (ETAPE === 'reprendre' || ETAPE === 'reprendre-file') {
  /* La dispute de `dispute`, perdue par ce poste ; le serveur écrit au direct
     (`reprendre`) ou en silence, et l'arbitre de la file la tranche au retour
     du réseau (`reprendre-file`). Puis la caissière reprend sa version. */
  const s = await ouvre(P());
  faux.enLigne = false;
  touche(s, (p) => ({ ...p, payments: [esp('esp-1', 5000, { time: '09:30' }), esp('pay-2', 2000)] }));
  await attend(500);
  const leur = P({ payments: [esp('esp-1', 6000), kk('tx1', 24000)], reglementsEnLigne: [trace('tx1', 24000)] });
  if (ETAPE === 'reprendre') ecritAilleurs(TABLE, 'f1', leur); else ecritEnSilence(leur);
  await attend(200);
  faux.enLigne = true;
  leReseauRevient();
  await attend(1800);
  const c = lisLesConflits().find((x) => x.table === TABLE && x.id === 'f1');
  const garde = c?.notre ? ids(JSON.parse(c.notre) as Piece) : null;
  const repris = c ? synchro.reprendsMaVersion(c) : false;
  await attend(1500);
  dit({ ...voit(s), garde, repris, especesServeur: (auServeur().payments ?? []).find((v) => v.id === 'esp-1') ?? null });
}

if (ETAPE === 'lignes') {
  /* Un autre tableau de la facture : chacun ajoute une ligne, la nôtre
     gagne le champ entier (envoi : notre geste), comme avant. */
  const s = await ouvre(P());
  ecritEnSilence(P({ lines: [{ id: 'l1', label: 'Rituel', qty: 1, unitXof: 30000 }, { id: 'l-leur', label: 'Gamme', qty: 1, unitXof: 9000 }] }));
  touche(s, (p) => ({ ...p, lines: [...p.lines, { id: 'l-notre', label: 'Frais', qty: 1, unitXof: 500 }] }));
  await attend(1500);
  dit({ serveur: auServeur().lines.map((l) => l.id).sort(), ecran: (aLEcran(s)?.lines ?? []).map((l) => l.id).sort() });
}

dit({ etapeInconnue: ETAPE });
