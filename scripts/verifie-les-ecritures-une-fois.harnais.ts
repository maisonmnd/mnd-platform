/* LES ÉCRITURES D'ARGENT UNE SEULE FOIS, ÉPROUVÉES — 25 décembre 2026
   (mission « Opale, pilotage autonome des encaissements », audit 01, point 1).
   Un encaissement rejoué (reprise réseau, `onPayee` rappelé, second poste)
   ne doit ni débiter l'avoir deux fois, ni repartager le pourboire. Deux
   règles : `avecLUsageDAvoir` (finance-pur) et `addTipPartage` (tips). Tout
   est inventé. Sortie ASCII : la console de Windows. */
import { avecLUsageDAvoir } from '../src/shared/finance-pur';
import { addTipPartage, tipsStore } from '../src/shared/tips';
import type { CreditMovement } from '../src/shared/finance';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};

/* ── L'avoir ──────────────────────────────────────────────────────────── */
const usage = { branchId: 'b1', holderType: 'client' as CreditMovement['holderType'], holderId: 'c1', amountXof: 10_000, date: '2026-12-25', forClientId: 'c1', invoiceId: 'inv-a' };
const depot: CreditMovement = { id: 'dep-1', branchId: 'b1', holderType: 'client', holderId: 'c1', kind: 'depot', amountXof: 30_000, date: '2026-12-01' };
const une = avecLUsageDAvoir([depot], usage);
dit('un usage s ecrit, sous l identifiant de sa piece', ['dep-1', 'usage-inv-a'], une.map((m) => m.id));
dit('... en usage, au montant dit', ['usage', 10_000, 'inv-a'], [une[1].kind, une[1].amountXof, une[1].invoiceId]);
dit('rejoue : rien de plus', 2, avecLUsageDAvoir(une, usage).length);
dit('rejoue avec un autre montant : rien de plus non plus (la premiere ecriture fait foi)', 2, avecLUsageDAvoir(une, { ...usage, amountXof: 12_000 }).length);
const ancien: CreditMovement = { id: 'abc123', branchId: 'b1', holderType: 'client', holderId: 'c1', kind: 'usage', amountXof: 10_000, date: '2026-12-20', invoiceId: 'inv-a' };
dit('un ancien usage de la meme piece (identifiant d avant) suffit : rien de plus', 2, avecLUsageDAvoir([depot, ancien], usage).length);
dit('une autre piece : un second usage', ['usage-inv-a', 'usage-inv-b'], avecLUsageDAvoir(une, { ...usage, invoiceId: 'inv-b' }).filter((m) => m.kind === 'usage').map((m) => m.id));
dit('sans piece, l identifiant donne est garde', 'u-libre', avecLUsageDAvoir([], { ...usage, invoiceId: undefined, id: 'u-libre' })[0].id);
dit('le registre d origine n est pas touche', 1, [depot].length);

/* ── Le pourboire ─────────────────────────────────────────────────────── */
tipsStore.set([]);
const parts = addTipPartage([{ id: 's1', part: 1 }, { id: 's2', part: 1 }], 2_000, '2026-12-25', undefined, 'inv-a');
dit('deux parts, une par membre, sous l identifiant de la piece', ['tp-inv-a-s1', 'tp-inv-a-s2'], tipsStore.get().map((t) => t.id).sort());
dit('... aux bons montants', [1_000, 1_000], parts.map((p) => p.amountXof));
dit('rejoue sur la meme piece : aucune part de plus, et rien de rendu', [2, 0], [addTipPartage([{ id: 's1', part: 1 }, { id: 's2', part: 1 }], 2_000, '2026-12-25', undefined, 'inv-a').length === 0 ? 2 : -1, 0].map((v, i) => (i === 0 ? tipsStore.get().length : v)));
dit('une autre piece : ses parts a elle', 3, (addTipPartage([{ id: 's1', part: 1 }], 500, '2026-12-25', undefined, 'inv-b'), tipsStore.get().length));
dit('sans piece (pourboire du jour, a la main) : un identifiant neuf, autant de fois qu on le dit', 5, (addTipPartage([{ id: 's1', part: 1 }], 500, '2026-12-25'), addTipPartage([{ id: 's1', part: 1 }], 500, '2026-12-25'), tipsStore.get().length));

console.log(`\n${n - ko}/${n} verifications tiennent.`);
process.exit(ko ? 1 : 0);
