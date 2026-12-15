import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* UN SEUL CHIFFRE PAR QUESTION, EPROUVE (1er decembre 2026, audit A10).

   « Le meme mois ne donne pas les memes chiffres selon l ecran » : trois
   paniers moyens, deux clientes actives, quatre previsions ; un rituel honore
   pas paye comptait dans « Encaisse » et dans « Impayes » ; le detail et
   l export de la Synthese oubliaient les charges recurrentes ; le remplissage
   d Analytics divisait par 15 jours x 10 h. Le module
   src/shared/chiffres-du-mois-pur.ts tient une definition par question, et
   le Tableau de bord, la Synthese, le Bilan, Analytics et Perle le lisent.

   Trois parties :
     1. LE MOIS DU BANC : un mois de novembre invente (aucun vrai nom), joue
        sur le module ; chaque chiffre attendu est calcule a la main ici. Les
        depenses sont comparees a la porte unique `depensesDuMois`
        (shared/finance.ts) ; le juge des pieces a `aDejaSaPiece`
        (vente/encaissement-pur) ; le remplissage a `occupationDesFauteuils`.
     2. LES ECRANS : chacun lit le module pour chaque question, et ne garde
        plus sa copie locale (lus sur le disque).
     3. `--prouve` : chaque panne est posee EN MEMOIRE (le module par un
        greffon d esbuild, les ecrans par leur texte), jamais sur le disque ;
        le banc doit crier a chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const lis = (f) => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
const enAvant = (f) => path.join(racine, f).split(path.sep).join('/');
let echecs = 0;
const dit = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok || !detail ? '' : `\n       ${detail}`}`);
};

const MODULE = 'src/shared/chiffres-du-mois-pur.ts';
const texteDuModule = lis(MODULE);

/* ── Le module, regroupe (avec la porte des depenses et le juge des pieces) ── */
async function charge(texte) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-un-seul-chiffre-'));
  try {
    const sortie = path.join(dossier, 'pur.mjs');
    const entree = [
      `export * from ${JSON.stringify(enAvant(MODULE))};`,
      `export { depensesDuMois, expenseOccurrences, expenseTotal, estUneCharge } from ${JSON.stringify(enAvant('src/shared/finance.ts'))};`,
      `export { aDejaSaPiece } from ${JSON.stringify(enAvant('src/apps/trone/routes/vente/encaissement-pur.ts'))};`,
      `export { occupationDesFauteuils } from ${JSON.stringify(enAvant('src/shared/occupation-pur.ts'))};`,
    ].join('\n');
    await build({
      stdin: { contents: entree, resolveDir: racine, loader: 'ts' },
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', write: true,
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = globalThis.document ?? { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
      },
      plugins: [{
        name: 'le-module-du-banc',
        setup(b) {
          b.onLoad({ filter: /chiffres-du-mois-pur\.ts$/ }, () => ({ contents: texte, loader: 'ts' }));
        },
      }],
    });
    return await import(`${pathToFileURL(sortie).href}?v=${Math.random()}`);
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/* ══ 1. LE MOIS DU BANC ══════════════════════════════════════════════ */

const B = 'br-banc';
const AUJOURDHUI = '2026-11-20';
const piece = (id, o) => ({
  id, branchId: B, kind: 'facture', number: id.toUpperCase(), clientId: o.clientId ?? '', date: o.date, status: o.status ?? 'envoyée',
  lines: [{ id: `${id}-l`, label: 'Rituel', qty: 1, unitXof: o.total, discountPct: 0 }], globalDiscountPct: 0,
  payments: o.payments, apptId: o.apptId, cashbox: o.cashbox,
});
const v = (id, date, amountXof, cashbox = 'caisse-salon', method = 'Espèces') => ({ id, date, amountXof, cashbox, method });
const rdv = (id, date, clientId, prix, o = {}) => ({ id, branchId: B, date, time: '10:00', status: 'honoré', clientId, prix, serviceIds: [], master: 'Awa', ...o });

const RDVS = [
  rdv('r1', '2026-11-03', 'c1', 30000, { invoiceId: 'f1' }),
  rdv('r2', '2026-11-05', 'c2', 40000),                       // sa piece la designe (apptId) sans qu il la designe
  rdv('r3', '2026-11-07', 'c3', 20000),                       // honore, pas paye, sans piece
  rdv('r4', '2026-11-08', 'c4', 15000, { payments: [{ id: 'p4', amountXof: 10000, date: '2026-11-08' }] }),
  rdv('r5', '2026-11-10', 'c5', 25000, { depositConfirmed: true, depositXof: 25000 }),
  rdv('r6', '2026-11-12', 'c6', 0, { coveredBySub: true }),  // seance de formule
  rdv('r7', '2026-11-12', 'c1', 30000, { seriesIndex: 2 }),  // suite d une serie
  rdv('r8', AUJOURDHUI, 'c7', 18000),                         // honore aujourd hui, pas encore regle
  rdv('r9', '2026-11-25', 'c2', 30000, { status: 'confirmé' }),
  rdv('r10', '2026-11-15', 'c3', 30000, { status: 'annulé' }),
  rdv('r11', '2026-11-14', 'c8', 22000, { invoiceId: 'f3' }),
  rdv('r12', '2026-09-01', 'c9', 30000, { invoiceId: 'f4' }),
  rdv('r13', '2026-08-20', 'c10', 30000, { payments: [{ id: 'p13', amountXof: 30000, date: '2026-08-20' }] }),
  rdv('r14', '2026-08-23', 'c14', 30000, { payments: [{ id: 'p14', amountXof: 30000, date: '2026-08-23' }] }),
  rdv('r15', '2026-08-22', 'c11', 30000, { payments: [{ id: 'p15', amountXof: 30000, date: '2026-08-22' }] }),
  rdv('r16', '2026-11-16', 'c12', 20000, { invoiceId: 'f8' }),
  rdv('r17', '2026-11-18', 'cX', 15000, { invoiceId: 'f9' }),
  rdv('r19', '2026-10-05', 'c2', 30000, { payments: [{ id: 'p19', amountXof: 30000, date: '2026-10-05' }] }),
  { ...rdv('r20', '2026-11-10', 'c13', 50000), branchId: 'br-autre' },
];
const PIECES = [
  piece('f1', { date: '2026-11-03', total: 30000, payments: [v('v1', '2026-11-03', 30000)], apptId: 'r1' }),
  piece('f2', { date: '2026-11-05', total: 40000, payments: [v('v2', '2026-11-05', 25000, 'caisse-salon', 'MTN MoMo')], apptId: 'r2' }),
  piece('f3', { date: '2026-11-14', total: 22000, payments: [v('v3', '2026-11-14', 22000, 'caisse-privee')], apptId: 'r11' }),
  piece('f4', { date: '2026-09-01', total: 30000, payments: [v('v4', '2026-11-02', 30000)], apptId: 'r12' }),
  piece('f5', { date: '2026-11-19', total: 8000, payments: [v('v5', '2026-11-21', 8000)] }),
  { ...piece('f6', { date: '2026-11-07', total: 20000, payments: [], apptId: 'r3' }), kind: 'devis' },
  piece('f7', { date: '2026-11-04', total: 12000, status: 'payée' }), // piece d avant le journal : un versement fabrique
  piece('f8', { date: '2026-11-16', total: 20000, payments: [v('v8', '2026-11-16', 20000)] }),
  piece('f9', { date: '2026-11-18', total: 15000, payments: [v('v9', '2026-11-18', 15000)] }),
];
const APPRENANTS = [{ id: 'a1', name: 'Apprenante du banc', formationId: 'fo1', payments: [{ id: 'pa1', date: '05/11/2026', amountXof: 50000 }, { id: 'pa2', date: '2026-10-30', amountXof: 50000 }] }];
const ABONNES = [{ id: 'b1', name: 'Abonnee du banc', branchId: B, payments: [{ id: 'pb1', date: '2026-11-01', amountXof: 60000 }, { id: 'pb2', date: '2026-11-09', amountXof: -5000 }] }];
const FICHES = [
  { id: 'c1' }, { id: 'c2' }, { id: 'c3' }, { id: 'c4', dePassage: true }, { id: 'c5' }, { id: 'c6' }, { id: 'c7' },
  { id: 'c8', locksDefaits: true }, { id: 'c9' }, { id: 'c10' }, { id: 'c11' }, { id: 'c12', locksDefaits: true, resteDeLaMaison: true }, { id: 'c14' },
];
/* Le net et le reste, a la maniere des juges de la Maison (apptNetXof, apptDueXof). */
const payeSur = (a) => (a.payments?.length ? a.payments.reduce((s, p) => s + p.amountXof, 0) : 0);
const PRIX = {
  netDe: (a) => ((a.seriesIndex ?? 1) > 1 ? 0 : a.prix ?? 0),
  duDe: (a) => Math.max(0, ((a.seriesIndex ?? 1) > 1 ? 0 : a.prix ?? 0) - (a.depositConfirmed ? a.depositXof ?? 0 : 0) - payeSur(a)),
};
const D = { branchId: B, rdvs: RDVS, pieces: PIECES, apprenants: APPRENANTS, abonnes: ABONNES, prix: PRIX };

const DEPENSES = [
  { id: 'd1', branchId: B, label: 'Gel', amountXof: 10000, date: '2026-11-05', category: 'Produits', cashbox: 'caisse-salon' },
  { id: 'd2', branchId: B, label: 'Loyer', amountXof: 300000, date: '2026-01-31', category: 'Loyer', cashbox: 'banque', recurring: 'mensuel' },
  { id: 'd3', branchId: B, label: 'Menage', amountXof: 5000, date: '2026-10-07', category: 'Entretien', cashbox: 'caisse-salon', recurring: 'hebdomadaire' },
  { id: 'd4', branchId: B, label: 'Ancien abonnement', amountXof: 9000, date: '2026-02-01', category: 'Divers', cashbox: 'banque', recurring: 'mensuel', stopped: true },
  { id: 'd5', branchId: B, label: 'En pause', amountXof: 8000, date: '2026-09-10', category: 'Divers', cashbox: 'banque', recurring: 'mensuel', paused: true },
  { id: 'd6', branchId: B, label: 'Part du foyer', amountXof: 7000, date: '2026-11-06', category: 'Divers', cashbox: 'caisse-salon', horsMaison: true },
  { id: 'd7', branchId: B, label: 'Fournitures', amountXof: 0, date: '2026-11-25', category: 'Produits', cashbox: 'caisse-salon', items: [{ id: 'i1', label: 'Peignes', amountXof: 4000 }, { id: 'i2', label: 'Serviettes', amountXof: 6000 }] },
  { id: 'd8', branchId: 'br-autre', label: 'Ailleurs', amountXof: 99000, date: '2026-11-05', category: 'Loyer', cashbox: 'banque' },
];

/* L'ouverture du banc : du lundi au samedi, 08:00-19:00 ; le dimanche ferme ; le 19 novembre, une fermeture annoncee. */
const OUVERTURE = (j) => {
  const jour = new Date(`${j}T12:00:00Z`).getUTCDay();
  return jour === 0 || j === '2026-11-19' ? { closed: true, openMin: 0, closeMin: 0 } : { closed: false, openMin: 480, closeMin: 1140 };
};
const RDVS_DU_REMPLISSAGE = [
  { date: '2026-11-16', time: '09:00', status: 'confirmé', dureeMin: 120, master: 'Awa' },
  { date: '2026-11-17', time: '08:00', status: 'honoré', dureeMin: 90, master: 'Awa' },   // 30 min avant 08:30 ne comptent pas
  { date: '2026-11-18', time: '10:00', status: 'honoré', dureeMin: 60, master: 'Bella' },
  { date: '2026-11-19', time: '10:00', status: 'confirmé', dureeMin: 60, master: 'Bella' }, // jour ferme
  { date: '2026-11-20', time: '10:00', status: 'annulé', dureeMin: 60, master: 'Bella' },
];

const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function controlesPurs(t) {
  const r = [];
  const c = (nom, ok, detail = '') => r.push({ nom, ok: !!ok, detail });
  const val = (nom, attendu, obtenu) => c(nom, egal(attendu, obtenu), `attendu ${JSON.stringify(attendu)}, obtenu ${JSON.stringify(obtenu)}`);

  /* ENCAISSE */
  const lignes = t.lignesEncaissees(D, '2026-11-01', AUJOURDHUI);
  const total = lignes.reduce((s, l) => s + l.montant, 0);
  val('encaisse de novembre au 20 : versements 154 000 + carnet 35 000 + formation 50 000 + abonnement 60 000', 299000, t.encaisseDuMois(D, '2026-11', { jusquAu: AUJOURDHUI }));
  val('la somme des lignes est le chiffre (detail = total)', t.encaisseDuMois(D, '2026-11', { jusquAu: AUJOURDHUI }), total);
  val('jour par jour, les colonnes somment au mois', total,
    Array.from({ length: 20 }, (_, i) => t.encaisseEntre(D, `2026-11-${String(i + 1).padStart(2, '0')}`, `2026-11-${String(i + 1).padStart(2, '0')}`)).reduce((s, x) => s + x, 0));
  val('le rituel honore pas paye n entre pas dans l encaisse', [], lignes.filter((l) => l.genre === 'rituel' && ['r3', 'r8'].includes(l.rdv.id)).map((l) => l.rdv.id));
  val('le rituel en partie paye n apporte que ce qu il a recu (10 000 sur 15 000)', [10000], lignes.filter((l) => l.genre === 'rituel' && l.rdv.id === 'r4').map((l) => l.montant));
  val('l acompte verifie compte au jour du rituel', [25000], lignes.filter((l) => l.genre === 'rituel' && l.rdv.id === 'r5').map((l) => l.montant));
  val('un rituel que sa piece designe ne compte que par elle (r2 : 25 000 du versement, rien du rituel)', [['versement', 25000]],
    lignes.filter((l) => (l.genre === 'rituel' && l.rdv.id === 'r2') || (l.genre === 'versement' && l.piece.id === 'f2')).map((l) => [l.genre, l.montant]));
  val('un devis n est pas une piece', false, t.jugeDesPieces(PIECES)(RDVS.find((a) => a.id === 'r3')));
  val('le juge des pieces est celui du comptoir (aDejaSaPiece) sur tout le carnet du banc',
    RDVS.map((a) => t.aDejaSaPiece(a, PIECES)), RDVS.map((a) => t.jugeDesPieces(PIECES)(a)));
  val('la piece d avant le journal compte par son versement fabrique', [12000], lignes.filter((l) => l.genre === 'versement' && l.piece.id === 'f7').map((l) => l.montant));
  val('les caisses ecartees (hors bilan) n entrent pas', 277000, t.encaisseDuMois(D, '2026-11', { jusquAu: AUJOURDHUI, exclues: new Set(['caisse-privee']) }));
  val('un versement date apres aujourd hui attend, a part', { versements: 8000, rendezVous: 30000, nombre: 1, attendus: 1, total: 38000 }, t.attenduDuMois(D, '2026-11', AUJOURDHUI));
  val('le mois entier compte le versement du 21', 307000, t.encaisseDuMois(D, '2026-11'));
  val('un remboursement d abonnement ne se soustrait pas ; la formation en jj/mm/aaaa se lit', [['abonnement', 60000], ['formation', 50000]],
    lignes.filter((l) => l.genre === 'abonnement' || l.genre === 'formation').map((l) => [l.genre, l.montant]).sort());
  val('une autre branche ne compte pas', [], lignes.filter((l) => (l.genre === 'rituel' && l.rdv.branchId !== B)).map((l) => l.rdv.id));
  val('toutes les branches (Analytics) : la seconde branche s ajoute', 299000, t.encaisseEntre({ ...D, branchId: null }, '2026-11-01', AUJOURDHUI) - 0
    - RDVS.filter((a) => a.branchId === 'br-autre').reduce((s, a) => s + Math.max(0, PRIX.netDe(a) - PRIX.duDe(a)), 0));
  val('les jours des reglements : jj/mm/aaaa, ISO avec heure, illisible', ['2026-11-05', '2026-11-05', ''],
    [t.jourDuReglement('05/11/2026'), t.jourDuReglement('2026-11-05T10:00'), t.jourDuReglement('n/a')]);

  /* IMPAYES */
  const imp = t.impayes(D, AUJOURDHUI);
  val('impayes : la piece f2 (15 000), les rituels r3 (20 000) et r4 (5 000) ; ni r2 (sa piece le compte), ni r8 (aujourd hui)',
    { xof: 40000, pieces: ['f2'], rituels: ['r3', 'r4'] }, { xof: imp.xof, pieces: imp.pieces.map((x) => x.piece.id), rituels: imp.rituels.map((x) => x.rdv.id) });
  const dejaRecu = new Map(lignes.filter((l) => l.genre === 'rituel').map((l) => [l.rdv.id, l.montant]));
  const resteDu = new Map(imp.rituels.map((x) => [x.rdv.id, x.duXof]));
  const sansPiece = RDVS.filter((a) => a.branchId === B && a.status === 'honoré' && a.date >= '2026-11-01' && a.date < AUJOURDHUI && !t.jugeDesPieces(PIECES)(a));
  c('un rituel honore sans piece est dans l encaisse OU dans les impayes, jamais dans les deux, et la somme vaut son net',
    sansPiece.every((a) => (dejaRecu.get(a.id) ?? 0) + (resteDu.get(a.id) ?? 0) === PRIX.netDe(a)),
    sansPiece.map((a) => `${a.id} ${dejaRecu.get(a.id) ?? 0}+${resteDu.get(a.id) ?? 0}/${PRIX.netDe(a)}`).join(', '));

  /* GAGNE, RITUELS, PANIER */
  val('gagne de novembre au 20 : 205 000 sur 11 rituels honores (la formule et la suite de serie en nombre)', { nombre: 11, xof: 205000 }, t.chiffreDAffairesDuMois(D, '2026-11', AUJOURDHUI));
  val('rituels honores de novembre : 11', 11, t.rituelsHonores(D, '2026-11-01', AUJOURDHUI));
  const panier = t.panierMoyen(D, '2026-11-01', AUJOURDHUI);
  val('panier moyen : 205 000 / 9 rituels qui rapportent', { xof: 22778, rituels: 9, plusGros: 40000 }, panier);
  val('panier x rituels qui rapportent = gagne', Math.round(205000 / panier.rituels), panier.xof);
  /* La seance d une formule dont le prix n a pas ete remis a zero, un rituel offert, une suite de serie : en nombre, jamais en argent ni dans le panier. */
  const D2 = { ...D, rdvs: [
    rdv('s1', '2026-12-02', 'c1', 30000, { coveredBySub: true }), rdv('s2', '2026-12-02', 'c2', 0),
    rdv('s3', '2026-12-03', 'c3', 20000), rdv('s4', '2026-12-04', 'c5', 30000, { seriesIndex: 2 }),
  ] };
  val('decembre du banc : la formule, l offert et la suite de serie comptent en nombre, ni en argent ni au panier', [{ nombre: 4, xof: 20000 }, { xof: 20000, rituels: 1, plusGros: 20000 }],
    [t.chiffreDAffairesDuMois(D2, '2026-12'), t.panierMoyen(D2, '2026-12-01', '2026-12-31')]);
  val('honoresDuMois (tableau de bord) = chiffreDAffairesDuMois', t.chiffreDAffairesDuMois(D, '2026-11', AUJOURDHUI), t.honoresDuMois(RDVS.filter((a) => a.branchId === B), '2026-11', AUJOURDHUI, PRIX.netDe));

  /* CLIENTES */
  val('clientes actives au 20 : 10 (ni c4 de passage, ni c8 sans locks ; c12 gardee ; cX sans fiche ; c14 au 89e jour ; ni c10 ni c11)', 10,
    t.clientesActives(RDVS.filter((a) => a.branchId === B), AUJOURDHUI, t.TETES_ACTIVES_JOURS, FICHES));
  val('la fenetre est de 90 jours, aujourd hui compris', 90, t.TETES_ACTIVES_JOURS);
  val('nouvelles clientes de novembre : 10 sur tout le carnet (c2 etait venue en octobre ; une tete d une autre branche) ; 8 parmi les fiches de la branche', [10, 8],
    [t.nouvellesClientes(RDVS, '2026-11', { jusquAu: AUJOURDHUI }), t.nouvellesClientes(RDVS, '2026-11', { jusquAu: AUJOURDHUI, tetes: new Set(FICHES.map((f) => f.id)) })]);

  /* DEPENSES */
  const regles = { occurrences: t.expenseOccurrences, total: t.expenseTotal, estUneCharge: t.estUneCharge };
  const lignesDep = t.lignesDesDepenses(DEPENSES, B, '2026-11', regles);
  val('depenses de novembre : 10 000 + loyer 300 000 + menage 4 x 5 000 + fournitures 10 000', 340000, lignesDep.reduce((s, l) => s + l.montant, 0));
  const mois = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
  c('pour chaque mois de 2026, avec et sans borne, la somme des lignes = depensesDuMois (le total des ecrans)',
    mois.every((mk) => [undefined, `${mk}-20`].every((cut) => t.lignesDesDepenses(DEPENSES, B, mk, regles, cut).reduce((s, l) => s + l.montant, 0) === t.depensesDuMois(DEPENSES, B, mk, cut))),
    mois.map((mk) => `${mk} ${t.lignesDesDepenses(DEPENSES, B, mk, regles).reduce((s, l) => s + l.montant, 0)}/${t.depensesDuMois(DEPENSES, B, mk)}`).join(' '));
  val('le loyer de janvier est dans le detail de novembre, au 30 (le 31 n existe pas)', [['d2', '2026-11-30', 300000, true]],
    lignesDep.filter((l) => l.depense.id === 'd2').map((l) => [l.depense.id, l.jour, l.montant, l.recurrente]));
  val('l hebdomadaire compte quatre mercredis, au premier', [['d3', '2026-11-04', 4, 20000]],
    lignesDep.filter((l) => l.depense.id === 'd3').map((l) => [l.depense.id, l.jour, l.occurrences, l.montant]));
  val('ni suspendue, ni en pause hors de son mois, ni hors de la Maison, ni d une autre branche', ['d1', 'd2', 'd3', 'd7'], lignesDep.map((l) => l.depense.id).sort());
  val('avec la borne du 20, la ponctuelle du 25 attend, les recurrentes restent', 330000, t.lignesDesDepenses(DEPENSES, B, '2026-11', regles, AUJOURDHUI).reduce((s, l) => s + l.montant, 0));

  /* REMPLISSAGE */
  const rem = t.remplissage({ rdvs: RDVS_DU_REMPLISSAGE, du: '2026-11-16', au: '2026-11-22', sieges: 2, ouvertureDe: OUVERTURE });
  val('capacite reelle : 5 jours ouverts x 630 min (08:30-19:00) x 2 fauteuils ; dimanche et fermeture annoncee exclus', 6300, rem.capaciteMin);
  val('pris : 120 + 60 (pas avant 08:30) + 60 ; ni l annule ni le jour ferme', 240, rem.occupeMin);
  const occ = t.occupationDesFauteuils({ rdvs: RDVS_DU_REMPLISSAGE, du: '2026-11-16', au: '2026-11-22', vue: 'pris', sieges: 2, ouvertureDe: OUVERTURE });
  val('le remplissage est celui de L occupation (occupation-pur)', { taux: occ.total.taux, capaciteMin: occ.total.capaciteMin, occupeMin: occ.total.occupeMin }, rem);
  val('par maitre : un fauteuil chacun, 3 150 min ; jamais 15 x 10 h', [['Awa', 3150, 180], ['Bella', 3150, 60]],
    t.remplissageParMaitre({ rdvs: RDVS_DU_REMPLISSAGE, du: '2026-11-16', au: '2026-11-22', maitres: ['Awa', 'Bella'], ouvertureDe: OUVERTURE }).map((m) => [m.nom, m.capaciteMin, m.occupeMin]));

  /* LA FIN DU MOIS */
  const fmt = (x) => `${x} F`;
  val('la fin du mois dite : la prevision pour le mois en cours, le carnet pour un mois a venir, rien pour un mois passe',
    ['Prévision fin de mois : 100 F à 200 F', 'Au carnet, encore à régler : 30 F', undefined],
    [t.finDeMoisDite('2026-11', '2026-11', { basXof: 100, hautXof: 200 }, { total: 999 }, fmt), t.finDeMoisDite('2026-12', '2026-11', { basXof: 1, hautXof: 2 }, { total: 30 }, fmt), t.finDeMoisDite('2026-10', '2026-11', { basXof: 1, hautXof: 2 }, null, fmt)]);
  val('les bornes d un mois : arretees au jour dit, sinon a sa fin', [{ du: '2026-11-01', au: '2026-11-20' }, { du: '2026-02-01', au: '2026-02-28' }],
    [t.bornesDuMois('2026-11', AUJOURDHUI), t.bornesDuMois('2026-02', '2026-03-05')]);
  return r;
}

/* L'ANCIENNE REGLE, pour dire ce qui change : `!a.invoiceId` et le net entier
   du rituel honore (revenuDuMois avant le 1er decembre 2026). */
function ancienEncaisse() {
  const inv = PIECES.filter((i) => i.kind === 'facture').reduce((s, i) => s + (i.payments?.length ? i.payments : [{ date: i.date, amountXof: 12000 }])
    .filter((p) => p.date.startsWith('2026-11') && p.date <= AUJOURDHUI).reduce((n, p) => n + p.amountXof, 0), 0);
  const rit = RDVS.filter((a) => a.branchId === B && a.status === 'honoré' && !a.invoiceId && a.date.startsWith('2026-11') && a.date <= AUJOURDHUI).reduce((s, a) => s + PRIX.netDe(a), 0);
  return inv + rit + 50000 + 60000;
}

/* ══ 2. LES ECRANS ═══════════════════════════════════════════════════ */

const FICHIERS = {
  partage: 'src/apps/trone/routes/clients/_shared.tsx',
  bord: 'src/apps/trone/routes/pilotage/Dashboard.tsx',
  bordPur: 'src/apps/trone/routes/pilotage/tableau-de-bord-pur.ts',
  synthese: 'src/apps/trone/routes/finances/Synthese.tsx',
  bilan: 'src/apps/trone/routes/pilotage/BilanMensuel.tsx',
  analytics: 'src/apps/trone/routes/pilotage/Analytics.tsx',
  perle: 'src/apps/trone/routes/pilotage/perle-donnees.ts',
  prevision: 'src/apps/trone/routes/pilotage/PrevisionDuMois.tsx',
  centre: 'src/apps/trone/routes/pilotage/CentreDeCommande.tsx',
  agents: 'src/apps/trone/routes/pilotage/Agents.tsx',
  serveur: 'scripts/serveur/conseil-du-matin.ts',
  fonction: 'supabase/functions/conseil-du-matin/index.ts',
};
const sources = Object.fromEntries(Object.entries(FICHIERS).map(([k, f]) => [k, lis(f)]));
const remplace = (texte, avant, apres) => texte.split(avant).join(apres);
const corpsDe = (texte, debut, fin) => { const i = texte.indexOf(debut); if (i < 0) return ''; const j = texte.indexOf(fin, i + debut.length); return texte.slice(i, j < 0 ? undefined : j); };

const ECRANS = [
  {
    dit: 'la porte du Trone (revenuDuMois, revenusProjetesDuMois) est le module : encaisseDuMois et attenduDuMois',
    ok: (s) => s.partage.includes('return encaisseDuMois(donneesDesChiffres(args), mk, { jusquAu: opts.cut, exclues });')
      && s.partage.includes('return attenduDuMois(donneesDesChiffres(args), mk, aujourdhui);')
      && s.partage.includes('prix: { netDe: (a) => apptNetXof(a, byId), duDe: (a) => apptDueXof(a, byId) },')
      && !/status === 'honoré' && !a\.invoiceId\s*&& a\.date\.slice\(0, 7\) === mk/.test(s.partage),
    casse: (s) => ({ ...s, partage: remplace(s.partage, 'duDe: (a) => apptDueXof(a, byId) },', 'duDe: () => 0 },') }),
  },
  {
    dit: 'Tableau de bord : Encaisse par la porte, Impayes par `impayes`, la decomposition par les lignes du chiffre',
    ok: (s) => /revenue: revenuDuMois\(\{ invoices, appts, byId, apprenants, abonnes, branchId: branch\.id \}, thisMonth, \{ cut: today \}\),/.test(s.bord)
      && s.bord.includes('const i = impayes(donneesDesChiffres({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }), today);')
      && s.bord.includes('for (const l of lignesEncaissees(d, du, au)) {')
      && !/a\.status === 'honoré' && !a\.invoiceId && a\.date < today/.test(s.bord)
      && !s.bord.includes('cur.total += sv.priceXof;'),
    casse: (s) => ({ ...s, bord: remplace(s.bord, 'const i = impayes(donneesDesChiffres({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }), today);', "const i = { xof: 0, resteFactures: 0, resteRituels: 0, pieces: [], rituels: appts.filter((a) => a.status === 'honoré' && !a.invoiceId && a.date < today).map((rdv) => ({ rdv, duXof: 0 })) };") }),
  },
  {
    dit: 'Tableau de bord : Clientes actives, Gagne et Rituels par le module, au jour du salon',
    ok: (s) => s.bord.includes('actives: clientesActives(appts, today, TETES_ACTIVES_JOURS, allClients),')
      && s.bord.includes('honores: honoresDuMois(appts, thisMonth, today, netDe),')
      && s.bord.includes('const today = momentDuSalon().jour;')
      && s.bord.includes("import { bornesDuMois, clientesActives, honoresDuMois, impayes, lignesEncaissees, TETES_ACTIVES_JOURS } from '../../../../shared/chiffres-du-mois-pur';")
      && !/export (function|const) (honoresDuMois|clientesActives)/.test(s.bordPur),
    casse: (s) => ({ ...s, bord: remplace(s.bord, 'actives: clientesActives(appts, today, TETES_ACTIVES_JOURS, allClients),', 'actives: clientesActives(appts, today, TETES_ACTIVES_JOURS, []),') }),
  },
  {
    dit: 'Tableau de bord : le panneau des restes des rendez-vous ne se dit plus « impayes » (une autre question que le bandeau)',
    ok: (s) => s.bord.includes('titre="Restes des rendez-vous"') && !s.bord.includes("renderUnpaidGroup('Impayés échus · en retard'"),
    casse: (s) => ({ ...s, bord: remplace(s.bord, 'titre="Restes des rendez-vous"', 'titre="Rendez-vous impayés"') }),
  },
  {
    dit: 'Synthese : le detail, les anneaux, les classements et les sources lisent les lignes de l encaisse',
    ok: (s) => s.synthese.includes('const lignes = lignesEncaissees(donnees, duMois, auMois);')
      && s.synthese.includes("bump(caisseMap, cleDeCaisse(l), l.montant);") && s.synthese.includes("bump(methodMap, cleDeMode(l), l.montant);")
      && s.synthese.includes("if (l.genre === 'rituel') bump(cliMap, nameOf(l.rdv.clientId) ?? 'Cliente', l.montant);")
      && !/ritM|invM|payM|const honored = appts\.filter/.test(corpsDe(s.synthese, '  } = useMemo(() => {', '    return { revenueOf')),
    casse: (s) => ({ ...s, synthese: remplace(s.synthese, "      if (l.genre === 'rituel') bump(cliMap, nameOf(l.rdv.clientId) ?? 'Cliente', l.montant);", "      if (l.genre === 'rituel') bump(cliMap, nameOf(l.rdv.clientId) ?? 'Cliente', apptNetXof(l.rdv, byId));") }),
  },
  {
    dit: 'Synthese : le detail et l export des depenses lisent les lignes du total, recurrentes comprises',
    ok: (s) => (s.synthese.includes('const lignesDep = lignesDesDepenses(expenses, branch.id, month, { occurrences: expenseOccurrences, total: expenseTotal, estUneCharge });')
      /* 15 décembre 2026 (L'équilibre, lot 2) : le total et le détail, à la part Maison d'un classement. */
      || s.synthese.includes('const lignesDep = lignesDesDepenses(expenses, branch.id, month, { occurrences: expenseOccurrences, total: chargeDe, estUneCharge: porteUneCharge });'))
      && s.synthese.includes("[g.category, e.subcategory].filter(Boolean).join(' · '), e.cashbox ?? '', csvAmt(montant),")
      && s.synthese.includes('<span className="trf-exprow__amt">{fmtMoney(montant, currency)}</span>')
      && !s.synthese.includes('monthKey(e.date) === month') && !s.synthese.includes('csvAmt(expenseTotal(e))'),
    casse: (s) => ({ ...s, synthese: remplace(s.synthese, 'csvAmt(montant),', 'csvAmt(expenseTotal(e)),') }),
  },
  {
    dit: 'Synthese : rituels honores et panier moyen par le module (plus de « payants » local), prevision unique, jour du salon',
    ok: (s) => s.synthese.includes('return { n: rituelsHonores(donnees, du, au), panier: panierMoyen(donnees, du, au).xof };')
      && !s.synthese.includes('vis.payants') && s.synthese.includes('extra={finDeMoisDite(month, thisMonth, prevDuMois.prevision, projete,')
      && s.synthese.includes('const prevDuMois = usePrevisionDuMois();') && s.synthese.includes('const today = momentDuSalon().jour;')
      && !s.synthese.includes('Projeté sur le mois'),
    casse: (s) => ({ ...s, synthese: remplace(s.synthese, 'panier: panierMoyen(donnees, du, au).xof };', 'panier: 0 };') }),
  },
  {
    dit: 'Bilan : l encaisse, les colonnes du jour, le cumul et les meilleures clientes lisent les lignes, hors caisses ecartees, et le disent',
    ok: (s) => s.bilan.includes('const lignes = lignesEncaissees(donnees, duMois, auMois, { exclues });')
      && s.bilan.includes('const encaisseDu = (iso: string) => encaisseEntre(donnees, iso, iso, { exclues });')
      && s.bilan.includes("const revenue = revenuDuMois(args, month, { exclureHorsBilan: true, cut: borne });")
      && s.bilan.includes("${nomsExclus.length > 0 ? ' · hors caisses écartées' : ''}")
      && !/honoredNoInv/.test(s.bilan),
    casse: (s) => ({ ...s, bilan: remplace(s.bilan, 'const encaisseDu = (iso: string) => encaisseEntre(donnees, iso, iso, { exclues });', 'const encaisseDu = (iso: string) => encaisseEntre(donnees, iso, iso);') }),
  },
  {
    dit: 'Bilan : rituels, panier, nouvelles clientes par le module ; la prevision unique ; jour du salon',
    ok: (s) => s.bilan.includes('const basket = panierMoyen(donnees, duMois, auMois).xof;')
      && s.bilan.includes('const honoredCount = rituelsHonores(donnees, duMois, auMois);')
      && s.bilan.includes('const nouvelles = nouvellesClientes(appts, month, { jusquAu: borne, tetes: branchClientIds });')
      && s.bilan.includes('extra={finDeMoisDite(month, thisMonth, prevDuMois.prevision, d.projete,')
      && s.bilan.includes('const today = momentDuSalon().jour;')
      && !s.bilan.includes('Math.round(honoredNet / honoredValue.length)') && !s.bilan.includes('Projeté sur le mois'),
    casse: (s) => ({ ...s, bilan: remplace(s.bilan, 'const basket = panierMoyen(donnees, duMois, auMois).xof;', 'const basket = honoredValue.length > 0 ? Math.round(honoredNet / honoredValue.length) : 0;') }),
  },
  {
    dit: 'Analytics : encaisse, rituels, panier, clientes actives et les douze mois par le module',
    ok: (s) => s.analytics.includes('const lignes = lignesEncaissees(donnees, periodStart, today);')
      && s.analytics.includes('heads: clientesActives(scopedAppts, today, TETES_ACTIVES_JOURS, clients),')
      && s.analytics.includes('const panier = panierMoyen(donnees, periodStart, today);')
      && s.analytics.includes("total: encaisseDuMois(donnees, mk, { jusquAu: mk === thisMonth ? today : null })")
      && !s.analytics.includes('Math.round(honoredXof / honored.length)') && !/\.filter\(\(a\) => !a\.invoiceId\)/.test(s.analytics),
    casse: (s) => ({ ...s, analytics: remplace(s.analytics, 'const panier = panierMoyen(donnees, periodStart, today);', "const panier = { xof: 1, plusGros: 1 };") }),
  },
  {
    dit: 'Analytics : le remplissage sur la capacite reelle (plus de 15 x 10 h) ; la prevision unique ; jour du salon',
    ok: (s) => s.analytics.includes('remplissageParMaitre({ rdvs: lus, du, au, maitres: masters, ouvertureDe: openingForIso })')
      && s.analytics.includes('const maison = remplissage({ rdvs: lus, du, au, sieges: Math.max(1, sieges), ouvertureDe: openingForIso });')
      && !s.analytics.includes('15 * 10 * 60') && s.analytics.includes('const forecast = prevDuMois.prevision.centraleXof;')
      && !s.analytics.includes('dayOfMonth') && s.analytics.includes('const today = momentDuSalon().jour;'),
    casse: (s) => ({ ...s, analytics: remplace(s.analytics, 'const forecast = prevDuMois.prevision.centraleXof;', 'const forecast = Math.round(life.revenue * 2);') }),
  },
  {
    dit: 'Perle : l encaisse, les impayes, le panier, les depenses recurrentes comprises, les nouvelles et les actives du module',
    ok: (s) => s.perle.includes('const imp = impayes(donnees, jour);')
      && s.perle.includes('Encaissé : ${francsPourPerle(encaisseDuMois(donnees, mois, { jusquAu: coupe }))}')
      && s.perle.includes("const sorties = lignesDesDepenses(depensesComptees, branch.id, mois, { occurrences: expenseOccurrences, total: expenseTotal, estUneCharge });")
      && s.perle.includes('${nouvellesClientes(rdvs, mois, { jusquAu: coupe })}')
      && s.perle.includes('${clientesActives(rdvs, jour, TETES_ACTIVES_JOURS, toutesLesFiches)}')
      && !s.perle.includes('Nouvelles fiches') && !/depenses\.filter\(\(d\) => d\.date\.slice\(0, 7\) === mois\)/.test(s.perle),
    casse: (s) => ({ ...s, perle: remplace(s.perle, 'const imp = impayes(donnees, jour);', "const imp = { xof: 0, resteFactures: 0, resteRituels: 0, pieces: [], rituels: [] };") }),
  },
  {
    dit: 'l agent des encaissements (Agents) dit les Impayes du tableau de bord, par `impayes`, au jour du salon',
    ok: (s) => s.agents.includes('() => impayes(donneesDesChiffres({ invoices, appts, byId, apprenants: [], abonnes: [], branchId: branch.id }), aujourdhui),')
      && !/a\.status === 'honoré' && !a\.invoiceId && a\.date < aujourdhui/.test(s.agents),
    casse: (s) => ({ ...s, agents: remplace(s.agents, 'branchId: branch.id }), aujourdhui),', "branchId: branch.id }), '9999-12-31'),") }),
  },
  {
    dit: 'la prevision de fin de mois est une seule : tous les ecrans lisent usePrevisionDuMois, qui lit la porte de l encaisse',
    ok: (s) => ['bord', 'synthese', 'bilan', 'analytics'].every((k) => s[k].includes('usePrevisionDuMois()'))
      && s.prevision.includes('const c = revenuDuMois(args, mk, { cut: d });') && s.centre.includes('aCeJour: revenuDuMois(args, mois, { cut: today }),'),
    casse: (s) => ({ ...s, analytics: remplace(s.analytics, 'const prevDuMois = usePrevisionDuMois();', 'const prevDuMois = { prevision: { centraleXof: 0, basXof: 0, hautXof: 0 } };') }),
  },
  {
    dit: 'conseil-du-matin : le chiffre du lundi est `clientesActives` (fiches lues pour la passante et les locks), version 2026-12-01-c ou suivante (A11 : -d), fichier regroupe',
    ok: (s) => s.serveur.includes('return clientesActives(rdvs, jour, TETES_ACTIVES_JOURS, fiches);')
      && ((v) => v >= '2026-12-01-d' && s.fonction.includes(`var VERSION = "${v}";`))(s.serveur.match(/const VERSION = '([^']+)';/)?.[1] ?? '')
      && /return clientesActives\(rdvs\d*, jour\d*, TETES_ACTIVES_JOURS, fiches\d*\);/.test(s.fonction),
    casse: (s) => ({ ...s, serveur: remplace(s.serveur, 'return clientesActives(rdvs, jour, TETES_ACTIVES_JOURS, fiches);', 'return new Set(rdvs.map((r) => r.clientId)).size;') }),
  },
];

/* ══ 3. LES PANNES DU MODULE (en memoire) ═════════════════════════════ */
const PANNES = [
  ['le rituel honore pas paye compte a son net', 'const montant = recuSurLeRituel(d.prix, rdv);', 'const montant = Math.round(d.prix.netDe(rdv));'],
  ['la piece qui designe son rituel est ignoree', 'return (a) => parRdv.has(a.id)\n', 'return (a) => false\n'],
  ['les impayes comptent le rituel du jour', "jourDe(a.date) < aujourdhui && !aSaPiece(a)", "jourDe(a.date) <= aujourdhui && !aSaPiece(a)"],
  ['le panier compte la formule et la suite de serie', "j < du || j > au || sansArgent(a)) continue;", 'j < du || j > au) continue;'],
  ['le panier compte le rituel offert', '    if (net <= 0) continue;\n', ''],
  ['les actives comptent la passante et la tete sans locks', '    if (teteEcartee(parId.get(a.clientId))) continue;\n', ''],
  ['la fenetre des actives perd un jour', '-(Math.max(1, Math.floor(jours)) - 1)', '-(Math.max(1, Math.floor(jours)) - 2)'],
  ['les depenses oublient les recurrentes', 'const occurrences = regles.occurrences(e, mk);', "const occurrences = (e.date ?? '').slice(0, 7) === mk ? 1 : 0;"],
  ['la ligne de depense oublie ses occurrences', 'montant: regles.total(e) * occurrences', 'montant: regles.total(e)'],
  ['les caisses ecartees entrent', "(o.exclues && o.exclues.has(versement.cashbox ?? ''))", 'false'],
  ['un remboursement d abonnement se soustrait', "if ((Number(reglement.amountXof) || 0) > 0 && dedans(j))", 'if (dedans(j))'],
  ['le remplissage revient a 15 x 10 h', 'return { taux: occ.total.taux, capaciteMin: occ.total.capaciteMin, occupeMin: occ.total.occupeMin };', 'return { taux: occ.total.occupeMin / 9000, capaciteMin: 9000, occupeMin: occ.total.occupeMin };'],
  ['gagne compte la suite de serie', '    if (sansArgent(a)) continue;\n    xof +=', '    xof +='],
  ['la nouvelle prend sa derniere venue', 'if (!cur || j < cur) premiere.set(a.clientId, j);', 'if (!cur || j > cur) premiere.set(a.clientId, j);'],
  ['le mois ne s arrete plus a aujourd hui', 'au: jusquAu && jusquAu < fin ? jusquAu : fin', 'au: fin'],
  ['la fin du mois en cours redit le projete', 'if (mois === moisEnCours) return', "if (mois === 'jamais') return"],
  ['le loyer du 31 tombe au 31 novembre', 'Math.min(Number(j.slice(8, 10)) || 1, Number(fin.slice(8, 10)))', 'Number(j.slice(8, 10)) || 1'],
  ['un devis compte comme piece', "    if (i.kind !== 'facture') continue;\n    ids.add(i.id);", '    ids.add(i.id);'],
];

if (!prouve) {
  const t = await charge(texteDuModule);
  for (const x of controlesPurs(t)) dit(x.nom, x.ok, x.detail);
  console.log(`\n  (l ancienne regle disait ${ancienEncaisse()} F encaisses au 20 novembre du banc ; la nouvelle, ${t.encaisseDuMois(D, '2026-11', { jusquAu: AUJOURDHUI })} F : les 40 000 de r2 comptes deux fois, les 20 000 de r3 et les 18 000 de r8 pas payes, les 5 000 que r4 doit encore)\n`);
  for (const c of ECRANS) dit(c.dit, c.ok(sources));
} else {
  for (const [nom, avant, apres] of PANNES) {
    if (!texteDuModule.includes(avant)) { dit(`prouve : ${nom}`, false, 'le texte de la panne est introuvable'); continue; }
    const t = await charge(texteDuModule.split(avant).join(apres));
    const tombes = controlesPurs(t).filter((x) => !x.ok).map((x) => x.nom);
    dit(`prouve : ${nom}`, tombes.length > 0, 'la panne passe inapercue');
  }
  for (const c of ECRANS) {
    const ok = c.ok(sources);
    const vu = !c.ok(c.casse(sources));
    dit(`prouve : ${c.dit}`, ok && vu, ok ? 'la panne passe inapercue' : 'le controle echoue deja sans panne');
  }
}

console.log(`\n${echecs ? `${echecs} ECHEC(S)` : 'TOUT EST VERT'}${prouve ? ' (preuve)' : ''}`);
process.exit(echecs ? 1 : 0);
