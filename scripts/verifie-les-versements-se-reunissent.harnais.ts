/* Le harnais de `verifie-les-versements-se-reunissent` (2 décembre 2026, les
   Portes du paiement, P5, lot L15). Construit par esbuild, une panne à la
   fois ; `./supabase` y est le faux serveur (`faux-supabase.ts`).
     ① la règle pure (`fusion-des-champs`) et l'arbitre de la file ;
     ② la garde de la vente (`deja-reglee-pur`) ;
     ③ la relecture au serveur (`deja-reglee`), lecture seule, 5 s au plus ;
     ④ la voie nommée côté Trône (`retire-le-versement`) ;
     ⑤ la RPC `retire_le_versement` (0282) et son essai à blanc, JOUÉS dans
        PGlite quand BANC_PGLITE nomme le dossier qui porte
        node_modules/@electric-sql/pglite (sans lui, cette partie SAUTE, dite).
   Les pièces sont inventées. */
import './faux-stockage';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { faux, supabase as fauxSb } from './faux-supabase';
import { fusionneLesChamps } from '../src/shared/fusion-des-champs';
import { arbitre, type Entree } from '../src/shared/file-d-attente';
import {
  ceQueVoitLaGarde, ditLaVente, ditLeDoubleReglement, heureDuVersement, jugeLaVente, laVenteEstFermee, lesVersementsVus, LIBRE, piecesDuRdv,
  type PieceVue, type RdvVu,
} from '../src/shared/deja-reglee-pur';
import { DELAI_DE_LA_RELECTURE_MS, relisLaVente } from '../src/shared/deja-reglee';
import { estUneCleDuServeur, retireLeVersement } from '../src/shared/retire-le-versement';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
/* Les textes lus viennent du lanceur (une panne y est posée en mémoire) ;
   le bundle vit dans un dossier temporaire, la racine est donc donnée. */
const racine = process.env.VERSEMENTS_RACINE ?? process.cwd();
const TEXTES = process.env.VERSEMENTS_TEXTES ? JSON.parse(readFileSync(process.env.VERSEMENTS_TEXTES, 'utf8')) as Record<string, string> : {};
const lis = (rel: string): string => TEXTES[rel] ?? readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/* `PARTIES` (« pur,garde ») : la preuve ne joue que ce qu'une panne touche ;
   vide, tout. */
const PARTIES = (process.env.PARTIES ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const partie = (p: string): boolean => PARTIES.length === 0 || PARTIES.includes(p);

let echecs = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map((x: Any) => x.id) : []);

/* ══ ① LA RÈGLE PURE ═════════════════════════════════════════════════════ */
const JOUR = '2026-12-02';
const v = (id: string, amountXof: number, o: Record<string, unknown> = {}) => ({ id, amountXof, method: 'Espèces', date: JOUR, ...o });
const f = (payments: unknown, o: Record<string, unknown> = {}) => ({ id: 'f1', status: 'envoyée', payments, ...o });
const F = (b: unknown, n: unknown, l: unknown, plusRecent = false, table: string | undefined = 'invoices') => fusionneLesChamps(b, n, l, plusRecent, table);

if (partie('pur')) {
  const r = F(f([v('a', 1)]), f([v('a', 1), v('b', 2)]), f([v('a', 1), v('kkia-k', 3)]));
  dit('R1 facture : ce que le poste ajoute et ce que le serveur ajoute restent, sans dispute', [['a', 'b', 'kkia-k'], [], []], [ids((r.ligne as Any).payments), r.disputes, r.perdus]);
  const r2 = F(f([v('a', 1), v('kkia-k', 3)]), f([v('a', 1)]), f([v('a', 1), v('kkia-k', 3), v('mtn-m', 4)]));
  dit('R2 facture : un versement de la base retiré par le poste sort, celui que le serveur ajoute reste', ['a', 'mtn-m'], ids((r2.ligne as Any).payments));
  const r3 = F(f([v('a', 1)]), f([v('a', 1), v('b', 2)]), f([]));
  dit('R3 facture : un versement que le serveur retire sort, le nôtre reste', ['b'], ids((r3.ligne as Any).payments));
  const r4 = F(f([v('a', 1)]), f([v('a', 1, { time: '09:30' }), v('b', 2)]), f([v('a', 2), v('k', 3)]));
  dit('R4 le même versement changé des deux côtés, notre geste plus récent : le nôtre, une dispute, rien de perdu, les ajouts restent',
    [['a', 'b', 'k'], '09:30', 1, ['payments'], []], [ids((r4.ligne as Any).payments), (r4.ligne as Any).payments[0].time, (r4.ligne as Any).payments[0].amountXof, r4.disputes, r4.perdus]);
  const r5 = F(f([v('a', 1)]), f([v('a', 1, { time: '09:30' }), v('b', 2)]), f([v('a', 2), v('k', 3)]), true);
  dit('R5 … le leur plus récent : le leur, et le champ dit perdu (gardé en conflit), les ajouts restent',
    [['a', 'b', 'k'], 2, ['payments'], ['payments']], [ids((r5.ligne as Any).payments), (r5.ligne as Any).payments[0].amountXof, r5.disputes, r5.perdus]);
  const t = (id: string, o: Record<string, unknown> = {}) => ({ id, payeLe: '2026-12-02T09:05:00.000Z', montantXof: 3, ...o });
  const r6 = F(f([], { reglementsEnLigne: [t('kkia-k')] }), f([], { reglementsEnLigne: [t('kkia-k', { vuLe: 'x' })] }), f([], { reglementsEnLigne: [t('kkia-k'), t('mtn-m')] }));
  dit('R6 la trace en ligne se réunit aussi : notre marque sur l une, la leur en plus', [['kkia-k', 'mtn-m'], 'x'],
    [ids((r6.ligne as Any).reglementsEnLigne), (r6.ligne as Any).reglementsEnLigne[0].vuLe]);
  const r7 = F(f([v('a', 1)]), f(undefined), f([v('a', 1), v('k', 3)]));
  dit('R7 le poste retire tout (champ absent) : ce que le serveur a ajouté reste', ['k'], ids((r7.ligne as Any).payments));
  const r8 = F(f([v('a', 1)]), f([v('a', 1), v('b', 2)]), f([v('a', 1)]));
  dit('R8 un seul côté change : sa valeur, telle quelle (la règle du champ)', [['a', 'b'], []], [ids((r8.ligne as Any).payments), r8.disputes]);
  /* LES AUTRES CHAMPS, LES AUTRES TABLES : LA RÈGLE DU CHAMP. */
  const lignes = (xs: string[]) => xs.map((id) => ({ id, label: id, qty: 1, unitXof: 1 }));
  const r9 = F({ id: 'f1', lines: lignes(['l1']) }, { id: 'f1', lines: lignes(['l1', 'l-n']) }, { id: 'f1', lines: lignes(['l1', 'l-l']) });
  dit('R9 un autre tableau de la facture (lines) garde la règle du champ : le nôtre entier, une dispute', [['l1', 'l-n'], ['lines']], [ids((r9.ligne as Any).lines), r9.disputes]);
  const r10 = F(f([v('a', 1)]), f([v('a', 1), v('b', 2)]), f([v('a', 1), v('k', 3)]), false, 'appointments');
  dit('R10 les rendez-vous (appointments.payments) gardent la règle du champ : le nôtre entier', [['a', 'b'], ['payments']], [ids((r10.ligne as Any).payments), r10.disputes]);
  const r11 = fusionneLesChamps(f([v('a', 1)]), f([v('a', 1), v('b', 2)]), f([v('a', 1), v('k', 3)]), false, undefined);
  dit('R11 sans table nommée : la règle du champ', ['a', 'b'], ids((r11.ligne as Any).payments));
  const r12 = F(f([v('a', 1)]), f([v('a', 1), { amountXof: 2 }]), f([v('a', 1), v('k', 3)]));
  dit('R12 un versement sans identifiant : le tableau ne se réunit pas, la règle du champ', [2, ['payments']], [(r12.ligne as Any).payments.length, r12.disputes]);
  const r13 = F(f([v('a', 1)]), f([v('a', 1), v('b', 2), v('b', 2)]), f([v('a', 1), v('k', 3)]));
  dit('R13 un identifiant en double : la règle du champ', [['a', 'b', 'b'], ['payments']], [ids((r13.ligne as Any).payments), r13.disputes]);
  const r14 = F({ id: 'f1', note: 'x', payments: [v('a', 1)] }, { id: 'f1', note: 'n', payments: [v('a', 1), v('b', 2)] }, { id: 'f1', note: 'l', payments: [v('a', 1), v('k', 3)] }, true);
  dit('R14 sur la même ligne, un champ ordinaire disputé suit sa règle pendant que les versements se réunissent', ['l', ['a', 'b', 'k'], ['note'], ['note']],
    [(r14.ligne as Any).note, ids((r14.ligne as Any).payments), r14.disputes, r14.perdus]);
  /* CE QUE GARDE LE CONFLIT (revue du lot, 3 décembre 2026) : le tableau
     RÉUNI, où seul le versement disputé prend notre valeur. */
  const g1 = F(f([v('a', 1)]), f([v('a', 1, { time: '09:30' }), v('b', 2)]), f([v('a', 2), v('kkia-k', 3)]), true);
  dit('R17 dispute perdue sur un versement : le conflit garde le tableau réuni (le KkiaPay du serveur y reste), notre versement disputé seul',
    [['a', 'b', 'kkia-k'], '09:30', 1, 2], [ids((g1.gardee as Any).payments), (g1.gardee as Any).payments[0].time, (g1.gardee as Any).payments[0].amountXof, (g1.ligne as Any).payments[0].amountXof]);
  const g2 = F({ id: 'f1', note: 'x', payments: [v('a', 1)] }, { id: 'f1', note: 'n', payments: [v('a', 1), v('b', 2)] }, { id: 'f1', note: 'l', payments: [v('a', 1), v('k', 3)] }, true);
  dit('R18 un champ ordinaire perdu : le conflit porte notre valeur (comme avant), les versements réunis', ['n', ['a', 'b', 'k'], 'l'],
    [(g2.gardee as Any).note, ids((g2.gardee as Any).payments), (g2.ligne as Any).note]);
  const g3 = F({ id: 'f1', note: 'x' }, { id: 'f1' }, { id: 'f1', note: 'l' }, true);
  dit('R19 notre champ effacé, perdu : le conflit ne le porte pas', [false, 'l', ['note']], ['note' in (g3.gardee as Any), (g3.ligne as Any).note, g3.perdus]);
  const g4 = F(f([v('a', 1)]), f([v('a', 1, { time: '09:30' }), v('b', 2)]), f([v('a', 2), v('k', 3)]), false);
  dit('R20 rien de perdu : le conflit garderait la ligne fusionnée elle-même', true, JSON.stringify(g4.gardee) === JSON.stringify(g4.ligne));
  const g5 = F(f([v('a', 1)]), f([v('a', 1, { time: '09:30' }), v('b', 2)]), f([v('a', 2), v('k', 3)]), true, 'appointments');
  dit('R21 un rendez-vous (la règle du champ) : le conflit porte notre tableau entier, comme avant', ['a', 'b'], ids((g5.gardee as Any).payments));
  /* L'ARBITRE DE LA FILE, AVEC LA BASE DU GESTE. */
  const canon = (x: unknown): string => JSON.stringify(x, (_k, y) => (y && typeof y === 'object' && !Array.isArray(y)
    ? Object.fromEntries(Object.keys(y).sort().map((k) => [k, (y as Record<string, unknown>)[k]])) : y));
  const base = f([v('a', 1)]);
  const geste: Entree = { op: 'set', at: '2026-12-02T09:00:00.000Z', j: JSON.stringify(f([v('a', 1), v('b', 2)])), b: JSON.stringify(base), connue: true };
  const serveur = [f([v('a', 1), v('kkia-k', 3)])];
  const tard = new Map([['f1', '2026-12-02T09:10:00.000Z']]);
  const a1 = arbitre(serveur, tard, new Map([['f1', geste]]), canon, 'invoices');
  dit('R15 l arbitre de la file, facture : les deux versements, à envoyer, sans conflit, l entrée réécrite',
    [['a', 'b', 'kkia-k'], ['f1'], 0, ['a', 'b', 'kkia-k']], [ids((a1.items[0] as Any).payments), a1.aPousser, a1.conflits.length, ids(JSON.parse(a1.reecrites.get('f1')!.j!).payments)]);
  const a2 = arbitre(serveur, tard, new Map([['f1', geste]]), canon, 'appointments');
  dit('R16 l arbitre, une autre table : la règle du champ (le serveur plus récent gagne, un conflit)', [['a', 'kkia-k'], 1], [ids((a2.items[0] as Any).payments), a2.conflits.length]);
  const geste2: Entree = { ...geste, j: JSON.stringify(f([v('a', 1, { time: '09:30' }), v('b', 2)])) };
  const a3 = arbitre([f([v('a', 2), v('kkia-k', 3)])], tard, new Map([['f1', geste2]]), canon, 'invoices');
  const c3 = a3.conflits[0] ? JSON.parse(a3.conflits[0].notre!) : null;
  dit('R22 l arbitre, dispute perdue sur un versement : le serveur gagne le versement, le conflit garde le tableau réuni avec le nôtre',
    [['a', 'b', 'kkia-k'], 2, ['a', 'b', 'kkia-k'], '09:30'],
    [ids((a3.items[0] as Any).payments), (a3.items[0] as Any).payments[0].amountXof, ids(c3?.payments), c3?.payments?.[0]?.time]);
}

/* LES SITES : chaque appel de la synchronisation nomme sa table. */
if (partie('pur')) {
  const sync = sansCommentaires(lis('src/shared/sync.ts'));
  const file = sansCommentaires(lis('src/shared/file-d-attente.ts'));
  const appels = [...sync.matchAll(/fusionneLesChamps\(([^;]*?)\)(?:\.ligne)?;/g)].map((m) => m[1]);
  dit('S1 la synchronisation fusionne en trois endroits (l envoi, ce que l écran absorbe, le direct)', 3, appels.length);
  dit('S2 … et chacun nomme sa table', [true, true, true], appels.map((a) => /,\s*table$/.test(a.trim())));
  dit('S3 l arbitre de la file nomme sa table, et la passe à la règle',
    [true, true], [/arbitre\(serverItems, quand, instantane, contenuCanonique, table\)/.test(sync), /fusionneLesChamps\(base, notre, s, plusRecentAilleurs, table\)/.test(file)]);
  dit('S4 la table est obligatoire dans la signature (un appelant qui l oublie ne compile pas)',
    [true, true], [/export function fusionneLesChamps<T>\(base: unknown, notre: T, leur: unknown, leurGagneLesDisputes: boolean, table: string \| undefined\)/.test(lis('src/shared/fusion-des-champs.ts')),
      /canon: \(x: unknown\) => string,\n\s*table: string \| undefined,\n\): Arbitrage<T>/.test(file)]);
}

/* ══ ② LA GARDE DE LA VENTE ══════════════════════════════════════════════ */
if (partie('garde')) {
  const rdv = (payments: Any[] = [], o: Record<string, unknown> = {}): RdvVu => ({ id: 'r1', payments, ...o });
  const piece = (payments: Any[] = [], o: Record<string, unknown> = {}): PieceVue => ({ id: 'p1', kind: 'facture', apptId: 'r1', payments, ...o });
  const connus = lesVersementsVus(rdv([v('acompte-1', 5000)]), [piece([v('ip-1', 5000)])]);
  dit('G1 à l ouverture, la vente retient les versements du rendez-vous et de sa pièce', ['acompte-1', 'ip-1'], connus);
  dit('G2 rien de nouveau, un reste : libre', LIBRE, jugeLaVente({ connus, rdv: rdv([v('acompte-1', 5000)]), pieces: [piece([v('ip-1', 5000)])], resteXof: 20000, resteAvantXof: 20000, lu: true }));
  const kkia = v('kkia-tx1', 20000, { method: 'KkiaPay' });
  const pieceReglee = piece([v('ip-1', 5000), kkia], { reglementsEnLigne: [{ id: 'kkia-tx1', payeLe: '2026-12-02T13:05:00.000Z' }] });
  const g3 = jugeLaVente({ connus, rdv: rdv([v('acompte-1', 5000), { ...kkia, invoiceId: 'p1' }]), pieces: [pieceReglee], resteXof: 0, resteAvantXof: 20000, lu: true });
  dit('G3 payée en ligne pendant la vente : « déjà réglée », l heure de sa trace (Cotonou)', { k: 'deja-reglee', heure: '14:05' }, g3);
  dit('G4 … le bouton se ferme, et le bandeau le dit', [true, 'Réglée à 14:05 pendant que vous encaissiez : rien n’a été encaissé ici.'],
    [laVenteEstFermee(g3), ditLaVente(g3, (n) => `${n} F`)]);
  const g5 = jugeLaVente({ connus, rdv: rdv([v('acompte-1', 5000), v('pay-9', 3000, { invoiceId: 'p1', time: '15:20' })]), pieces: [piece([v('ip-1', 5000), v('ip-9', 3000, { time: '15:20' })])], resteXof: 12000, resteAvantXof: 15000, lu: true });
  dit('G5 un autre poste encaisse une part : « un règlement », son heure, compté une fois (le miroir du rendez-vous ne double pas)',
    { k: 'versement', heure: '15:20', montantXof: 3000 }, g5);
  dit('G6 … fermé, et le bandeau dit la somme et l heure', [true, 'Un règlement de 3000 F est arrivé à 15:20 pendant que vous encaissiez : rien n’a été encaissé ici. Rouvrez la vente pour voir ce qui reste.'],
    [laVenteEstFermee(g5), ditLaVente(g5, (n) => `${n} F`)]);
  const g7 = jugeLaVente({ connus, rdv: null, pieces: [], resteXof: null, lu: false });
  dit('G7 le serveur ne répond pas : « inconnu », la vente n est pas fermée, l écran le dit', [{ k: 'inconnu' }, false, true],
    [g7, laVenteEstFermee(g7), /Hors ligne/.test(ditLaVente(g7, String) ?? '')]);
  dit('G8 un rituel qui ne devait rien (formule) et rien de nouveau : libre', LIBRE,
    jugeLaVente({ connus, rdv: rdv([v('acompte-1', 5000)]), pieces: [piece([v('ip-1', 5000)])], resteXof: 0, resteAvantXof: 0, lu: true }));
  dit('G9 le reste tombé à zéro sans versement connu : « déjà réglée », sans heure', { k: 'deja-reglee', heure: null },
    jugeLaVente({ connus, rdv: rdv([v('acompte-1', 5000)]), pieces: [piece([v('ip-1', 5000)])], resteXof: 0, resteAvantXof: 20000, lu: true }));
  dit('G10 l heure : celle de la ligne, sinon la trace en ligne, sinon aucune', ['09:41', '14:05', null],
    [heureDuVersement(v('x', 1, { time: '09:41:12' }), []), heureDuVersement(kkia, [pieceReglee]), heureDuVersement(v('y', 1), [pieceReglee])]);
  const toutes: PieceVue[] = [piece(), { id: 'p-devis', kind: 'devis', apptId: 'r1' }, { id: 'p-annulee', kind: 'facture', apptId: 'r1', status: 'annulée' },
    { id: 'p-nommee', kind: 'facture' }, { id: 'p-versee', kind: 'facture' }, { id: 'p-autre', kind: 'facture', apptId: 'r2' }];
  dit('G11 les pièces du rendez-vous : la sienne, celle qu il nomme, celle d un versement ; ni devis, ni annulée, ni une autre',
    ['p1', 'p-nommee', 'p-versee'], piecesDuRdv(rdv([v('pay-1', 1, { invoiceId: 'p-versee' })], { invoiceId: 'p-nommee' }), toutes).map((p) => p.id));
  const vu = ceQueVoitLaGarde(rdv([v('acompte-1', 5000), v('pay-t', 1000, { invoiceId: 'inv-ticket' })]), [piece([v('ip-1', 5000)]), { id: 'inv-ticket', kind: 'facture', apptId: 'r1', payments: [v('ip-t', 1000)] }], 'inv-ticket');
  dit('G12 la pièce que la vente réserve, et ce qui la nomme, ne sont jamais « arrivés pendant la vente »', [['p1'], ['acompte-1', 'ip-1'], LIBRE],
    [vu.pieces.map((p) => p.id), lesVersementsVus(vu.rdv, vu.pieces), jugeLaVente({ connus, rdv: vu.rdv, pieces: vu.pieces, resteXof: 1000, resteAvantXof: 20000, lu: true })]);
  /* FedaPay confirme une demande partie avant la fermeture (revue du lot,
     3 décembre 2026) : « Encaissé » dit le double règlement. */
  dit('G13 la vente fermée puis FedaPay : le double règlement se dit, avec l heure ; rien à dire sinon',
    ['Un règlement était arrivé à 14:05 pendant la vente, et FedaPay a encaissé aussi : elle a peut-être payé deux fois. Dites-le à la direction.',
      'Un règlement était arrivé pendant la vente, et FedaPay a encaissé aussi : elle a peut-être payé deux fois. Dites-le à la direction.', null, null],
    [ditLeDoubleReglement(g3), ditLeDoubleReglement({ k: 'versement', heure: null, montantXof: 0 }), ditLeDoubleReglement(LIBRE), ditLeDoubleReglement({ k: 'inconnu' })]);
}

/* ══ ③ LA RELECTURE AU SERVEUR ═══════════════════════════════════════════ */
if (partie('relecture')) {
  const pose = (t: string, id: string, data: unknown) => {
    let m = faux.base.get(t);
    if (!m) { m = new Map(); faux.base.set(t, m); }
    m.set(id, { id, data, updated_at: new Date().toISOString() });
  };
  pose('appointments', 'r1', { id: 'r1', invoiceId: 'p-nommee', payments: [v('pay-1', 1, { invoiceId: 'p-versee' })] });
  pose('invoices', 'p1', { id: 'p1', kind: 'facture', apptId: 'r1' });
  pose('invoices', 'p-nommee', { id: 'p-nommee', kind: 'facture' });
  pose('invoices', 'p-versee', { id: 'p-versee', kind: 'facture' });
  pose('invoices', 'p-autre', { id: 'p-autre', kind: 'facture', apptId: 'r2' });
  /* Le faux serveur ne sait pas lire `data->>apptId` : la lecture l'apprend ici. */
  const from0 = fauxSb.from.bind(fauxSb);
  const ecritures: string[] = [];
  let pendue = false;
  (fauxSb as Any).from = (t: string) => {
    const q: Any = from0(t);
    for (const k of ['insert', 'update', 'upsert', 'delete']) {
      const orig = q[k]?.bind(q);
      q[k] = (...a: unknown[]) => { ecritures.push(`${t}.${k}`); return orig ? orig(...a) : q; };
    }
    const eq0 = q.eq.bind(q);
    q.eq = (col: string, val: unknown) => {
      if (col !== 'data->>apptId') return eq0(col, val);
      const lignes = [...(faux.base.get(t)?.values() ?? [])].filter((l: Any) => l.data?.apptId === val).map((l: Any) => ({ id: l.id, data: l.data }));
      return { then: (ok: Any) => Promise.resolve({ data: lignes, error: null }).then(ok) };
    };
    if (pendue) return { select: () => ({ eq: () => ({ maybeSingle: () => new Promise(() => {}) }) }) };
    return q;
  };
  const r = await relisLaVente('r1');
  dit('L1 la relecture rend le rendez-vous et ses pièces (la sienne, celle qu il nomme, celle de son versement), pas une autre',
    [true, 'r1', ['p-nommee', 'p-versee', 'p1']], [r.lu, r.lu ? r.rdv?.id : null, r.lu ? r.pieces.map((p) => p.id).sort() : null]);
  dit('L2 … sans rien écrire', [], ecritures);
  faux.enLigne = false;
  const r2 = await relisLaVente('r1');
  faux.enLigne = true;
  dit('L3 hors ligne : rien de lu (« inconnu »)', false, r2.lu);
  dit('L4 le délai de la relecture : cinq secondes', 5000, DELAI_DE_LA_RELECTURE_MS);
  pendue = true;
  const t0 = Date.now();
  /* Borné ici à sept secondes : une relecture sans limite ne pend pas le banc. */
  const r3 = await Promise.race([relisLaVente('r1'), new Promise<{ lu: 'pendue' }>((ok) => setTimeout(() => ok({ lu: 'pendue' }), 7000))]);
  const duree = Date.now() - t0;
  pendue = false;
  dit('L5 un serveur qui ne répond pas : rien de lu, au bout de cinq secondes, pas plus', [false, true], [r3.lu, duree >= 4900 && duree < 6500]);
  (fauxSb as Any).from = from0;
  dit('L6 la lecture ne contient aucune écriture (ni insert, ni update, ni upsert, ni delete, ni rpc, ni fonction)', false,
    /\.(insert|update|upsert|delete|rpc)\(|functions\.invoke/.test(lis('src/shared/deja-reglee.ts')));
}

/* ══ ④ LA VOIE NOMMÉE, CÔTÉ TRÔNE ═══════════════════════════════════════ */
if (partie('voie')) {
  dit('V1 une clé du serveur : kkia-, mtn-, ou connue de la trace en ligne ; jamais une clé du comptoir',
    [true, true, true, false, false, false, false],
    [estUneCleDuServeur(null, 'kkia-tx1'), estUneCleDuServeur(null, 'mtn-tx2'), estUneCleDuServeur({ reglementsEnLigne: [{ id: 'fp-77' }] }, 'fp-77'),
      estUneCleDuServeur({ reglementsEnLigne: [{ id: 'fp-77' }] }, 'fp-78'), estUneCleDuServeur(null, 'pay-1'), estUneCleDuServeur(null, 'ip-1'), estUneCleDuServeur(null, '')]);
  const appels: Any[] = [];
  let reponse: Any = { data: { ok: true, deja: false, id: 'p1', data: { id: 'p1', payments: [] } }, error: null };
  const rpc0 = fauxSb.rpc;
  (fauxSb as Any).rpc = async (nom: string, args: unknown) => { appels.push([nom, args]); return reponse; };
  const sans = await retireLeVersement('p1', 'kkia-tx1', '   ');
  dit('V2 sans motif : refusé ici, rien ne part au serveur', [false, 0], [sans.ok, appels.length]);
  const fait = await retireLeVersement('p1', 'kkia-tx1', '  Remboursée par KkiaPay  ');
  dit('V3 avec un motif : la RPC nommée, la pièce, la clé, le motif sans ses blancs', [true, [['retire_le_versement', { p_piece: 'p1', p_cle: 'kkia-tx1', p_raison: 'Remboursée par KkiaPay' }]]], [fait.ok, appels]);
  reponse = { data: { ok: false, raison: 'direction' }, error: null };
  const refus = await retireLeVersement('p1', 'kkia-tx1', 'motif');
  dit('V4 le serveur refuse (pas la direction) : rien n est retiré, la raison se dit', [false, 'Seule la direction retire un versement payé en ligne.'], [refus.ok, refus.ok ? null : refus.dit]);
  reponse = { data: null, error: { message: 'Failed to fetch' } };
  const panne = await retireLeVersement('p1', 'kkia-tx1', 'motif');
  dit('V5 le serveur ne répond pas : rien n est retiré, et c est dit', [false, true], [panne.ok, !panne.ok && /rien n’a été retiré/.test(panne.dit)]);
  (fauxSb as Any).rpc = rpc0;
}

/* ══ ⑤ LA RPC, DANS PGLITE ═══════════════════════════════════════════════ */
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.payments (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create trigger invoices_touch before update on public.invoices for each row execute function public.touch_updated_at();
  create table public.staff (id text primary key, user_id uuid, role text);
  create function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$
    select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')) $$;
`;
const DIRECTION = '11111111-1111-4111-8111-111111111111';
const EQUIPE = '22222222-2222-4222-8222-222222222222';

async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
/* PGlite se croit dans un navigateur quand `window` existe : on la retire. */
delete (globalThis as Any).window;
delete (globalThis as Any).document;
const PGlite = partie('pglite') ? await laBase() : null;
if (!PGlite) {
  if (partie('pglite')) console.log('SAUTE la RPC jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const base = new PGlite();
  await base.exec(MAISON);
  await base.exec(lis('supabase/migrations/0266_une_seule_porte.sql'));
  const MIG = lis('supabase/migrations/0282_retire_le_versement.sql');
  let erreur: string | null = null;
  try { await base.exec(MIG); await base.exec(MIG); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('P0 la migration passe, et se rejoue', null, erreur);
  if (!erreur) {
    await base.exec(`insert into public.staff values ('s-dir', '${DIRECTION}', 'gerant'), ('s-eq', '${EQUIPE}', 'coiffeuse');`);
    const un = async (q: string, p: unknown[] = []) => (await base.query(q, p)).rows[0] as Any;
    const piece = {
      id: 'f1', kind: 'facture', status: 'payée', number: 'MND-ESSAI-1', date: JOUR,
      lines: [{ label: 'Rituel', qty: 1, unitXof: 12000, discountPct: 0 }], globalDiscountPct: 0,
      payments: [v('pay-1', 5000, { time: '10:00' }), v('kkia-tx1', 7000, { method: 'KkiaPay', cashbox: 'KkiaPay', time: '11:00' })],
      reglementsEnLigne: [{ id: 'kkia-tx1', payeLe: '2026-12-02T10:00:00.000Z', montantXof: 7000 }],
    };
    await base.query("insert into public.invoices (id, branch_id, data, updated_at) values ('f1', 'b1', $1::jsonb, now() - interval '1 hour')", [JSON.stringify(piece)]);
    const lue = async () => (await un("select data, updated_at from public.invoices where id = 'f1'"));
    const appelle = async (sub: string | null, cle: string, raison: string) => {
      await base.exec(`select set_config('request.jwt.claims', '${sub ? JSON.stringify({ role: 'authenticated', sub }) : ''}', false);`);
      return (await un('select public.retire_le_versement($1, $2, $3) as r', ['f1', cle, raison])).r;
    };
    const avant = await lue();
    dit('P1 un compte de l équipe : refusé, la pièce intacte', [{ ok: false, raison: 'direction' }, true],
      [await appelle(EQUIPE, 'kkia-tx1', 'motif'), JSON.stringify((await lue()).data) === JSON.stringify(avant.data)]);
    dit('P2 sans jeton (personne) : refusé', { ok: false, raison: 'direction' }, await appelle(null, 'kkia-tx1', 'motif'));
    dit('P3 la direction sans motif : refusé, la pièce intacte', [{ ok: false, raison: 'motif' }, true],
      [await appelle(DIRECTION, 'kkia-tx1', '   '), JSON.stringify((await lue()).data) === JSON.stringify(avant.data)]);
    dit('P4 une pièce inconnue : introuvable', { ok: false, raison: 'introuvable' },
      (await un("select public.retire_le_versement('f-x', 'kkia-tx1', 'motif') as r")).r);
    /* La voie nommée : ouverte le temps de la transaction, pour cette pièce et cette clé. */
    let voie: string | null = null;
    let r: Any = null;
    await base.transaction(async (tx: Any) => {
      r = (await tx.query("select public.retire_le_versement('f1', 'kkia-tx1', '  Remboursée chez KkiaPay  ') as r")).rows[0].r;
      voie = (await tx.query("select current_setting('mnd.retrait_de_versement', true) as v")).rows[0].v;
    });
    const apres = await lue();
    const d = apres.data;
    dit('P5 la direction avec un motif : KkiaPay sort, les espèces restent, la trace en ligne reste', [true, false, ['pay-1'], ['kkia-tx1']],
      [r.ok, r.deja, ids(d.payments), ids(d.reglementsEnLigne)]);
    dit('P6 … la pièce repasse « envoyée » (son reste remonte)', 'envoyée', d.status);
    const tr = d.versementsRetires?.[0] ?? {};
    dit('P7 … le retrait est tracé sur la pièce : la clé, le montant, l heure, le moyen, le motif sans ses blancs, le compte, l instant',
      ['kkia-tx1', 7000, '11:00', 'KkiaPay', 'Remboursée chez KkiaPay', DIRECTION, true],
      [tr.id, tr.amountXof, tr.time, tr.method, tr.raison, tr.par, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(String(tr.le))]);
    dit('P8 … la voie nommée était ouverte pour cette pièce et cette clé, et se referme avec la transaction', ['f1:kkia-tx1', ''],
      [voie, (await un("select coalesce(current_setting('mnd.retrait_de_versement', true), '') as v")).v]);
    dit('P9 … la pièce rendue est la pièce écrite, avec sa nouvelle heure', [true, true],
      [JSON.stringify(r.data) === JSON.stringify(d), new Date(apres.updated_at).getTime() > new Date(avant.updated_at).getTime()]);
    const rejoue = await appelle(DIRECTION, 'kkia-tx1', 'encore');
    dit('P10 rejoué : « déjà », rien ne bouge', [true, true, true], [rejoue.ok, rejoue.deja, JSON.stringify((await lue()).data) === JSON.stringify(d)]);
    /* Une pièce trop payée reste payée. */
    await base.query("update public.invoices set data = $1::jsonb where id = 'f1'", [JSON.stringify({ ...piece, payments: [...piece.payments, v('mtn-tx2', 7000, { method: 'MTN MoMo' })] })]);
    await appelle(DIRECTION, 'mtn-tx2', 'doublon');
    dit('P11 une pièce que le reste laisse soldée reste « payée »', ['payée', ['pay-1', 'kkia-tx1']], [(await lue()).data.status, ids((await lue()).data.payments)]);
    const droits = await un(`select has_function_privilege('anon', 'public.retire_le_versement(text, text, text)', 'execute') as anon,
      has_function_privilege('authenticated', 'public.retire_le_versement(text, text, text)', 'execute') as equipe,
      (select prosecdef from pg_proc where oid = to_regprocedure('public.retire_le_versement(text, text, text)')) as definer,
      (select array_to_string(proconfig, ',') from pg_proc where oid = to_regprocedure('public.retire_le_versement(text, text, text)')) as config`);
    dit('P12 les droits : ni anon ; l équipe appelle et la fonction juge ; security definer, search_path et lock_timeout posés',
      [false, true, true, true, true], [droits.anon, droits.equipe, droits.definer, /search_path=public, pg_temp/.test(droits.config), /lock_timeout=5s/.test(droits.config)]);
    let refuseAnon = '';
    try { await base.exec("set role anon; select public.retire_le_versement('f1', 'pay-1', 'x');"); } catch (e) { refuseAnon = String((e as Error)?.message ?? e); }
    await base.exec('reset role;');
    dit('P13 anon qui appelle quand même : refusé par la base', true, /permission denied for function/.test(refuseAnon));
    /* L'essai à blanc, joué sur cette base : il doit dire « TIENT » et tout annuler. */
    await base.exec("select set_config('request.jwt.claims', '', false); update public.staff set role = 'souverain' where id = 's-dir';");
    let essai = '';
    try { await base.exec(lis('supabase/essai_0282_a_blanc.sql')); } catch (e) { essai = String((e as Error)?.message ?? e); }
    dit('P14 l essai à blanc tient, et n a rien laissé', [true, 0], [/ESSAI 0282 : TIENT/.test(essai), Number((await un("select count(*)::int as n from public.invoices where id like 'essai-0282-%'")).n)]);
    if (!/ESSAI 0282 : TIENT/.test(essai)) console.log(`       l essai dit : ${essai}`);
    /* La garde des versements (0295, Portes, vague B, 16 décembre 2026) posée
       PAR-DESSUS : P1 à P14 ont éprouvé 0282 seule (la garde réparerait
       certaines de ses pannes, la trace en ligne par exemple, et les
       rendrait muettes) ; ici, la voie nommée doit la traverser, et une
       écriture ordinaire qui perd un versement du serveur, non. */
    let erreurGarde: string | null = null;
    try {
      const GARDE = lis('supabase/migrations/0295_la_garde_des_versements.sql');
      await base.exec(GARDE); await base.exec(GARDE);
    } catch (e) { erreurGarde = String((e as Error)?.message ?? e); }
    dit('P15 la garde des versements (0295) se pose par-dessus, et se rejoue', null, erreurGarde);
    if (!erreurGarde) {
      await base.exec(`select set_config('request.jwt.claims', '${JSON.stringify({ role: 'authenticated', sub: DIRECTION })}', false);`);
      const avantGarde = await lue();
      await base.query("update public.invoices set data = jsonb_set(data, '{payments}', $1::jsonb) where id = 'f1'", [JSON.stringify([v('pay-1', 5000, { time: '10:00' })])]);
      const rendue = (await lue()).data;
      dit('P16 sous la garde, une écriture ordinaire de la direction qui perd KkiaPay : le versement revient, le retour est noté',
        [['pay-1', 'kkia-tx1'], 'kkia-tx1', 1],
        [ids(rendue.payments), rendue.versementsRendus?.[0]?.id, rendue.versementsRendus?.[0]?.fois]);
      dit('P17 … et l élément revient entier (montant, moyen, heure)', JSON.stringify(avantGarde.data.payments.find((x: Any) => x.id === 'kkia-tx1')),
        JSON.stringify(rendue.payments.find((x: Any) => x.id === 'kkia-tx1')));
      const sousGarde = await appelle(DIRECTION, 'kkia-tx1', 'Remboursée chez KkiaPay');
      const apresGarde = (await lue()).data;
      dit('P18 sous la garde, la voie nommée passe : KkiaPay sort, la pièce repasse « envoyée », le retrait est tracé',
        [true, false, ['pay-1'], 'envoyée', true],
        [sousGarde.ok, sousGarde.deja, ids(apresGarde.payments), apresGarde.status, (apresGarde.versementsRetires ?? []).some((x: Any) => x.id === 'kkia-tx1')]);
      await base.exec("select set_config('request.jwt.claims', '', false);");
      let essaiGarde = '';
      try { await base.exec(lis('supabase/essai_0282_a_blanc.sql')); } catch (e) { essaiGarde = String((e as Error)?.message ?? e); }
      dit('P19 l essai à blanc de 0282 tient aussi sous la garde, et n a rien laissé', [true, 0],
        [/ESSAI 0282 : TIENT/.test(essaiGarde), Number((await un("select count(*)::int as n from public.invoices where id like 'essai-0282-%'")).n)]);
      if (!/ESSAI 0282 : TIENT/.test(essaiGarde)) console.log(`       l essai dit : ${essaiGarde}`);
    }
  }
  await base.close();
}

console.log(echecs ? `${echecs} ECHEC(S)` : 'HARNAIS VERT');
process.exit(echecs ? 1 : 0);
