/* LA CAISSE SIMPLIFIÉE, ÉPROUVÉE — la part qui tourne. Lancé par
   `node scripts/verifie-la-caisse-simplifiee.mjs` (voir ce fichier). Il
   importe le juge pur de la journée, et la règle du 24 octobre
   (`aEncaisserMaintenant`) pour dire où les deux s'accordent. Les attendus
   sont écrits en dur, tirés de la maquette. Toutes les données sont inventées. */
import {
  heureDite, pieceDuRendezVous, lignesDeLaJournee, versementsDuJour, ventesLibresDuJour, chiffresDeLaJournee, restesDus, sommeDesRestes, RANG_DE_L_ETAT,
} from '../src/apps/trone/routes/vente/journee-de-caisse-pur';
import { aEncaisserMaintenant } from '../src/apps/trone/routes/vente/caisse-fluide-pur';
import type { Appointment } from '../src/shared/agenda';
import type { Invoice } from '../src/shared/finance';

const AUJ = '2026-12-01';
const HIER = '2026-11-30';
const B = 'maison';
const MAINTENANT = 11 * 60 + 40;
let n = 0;
let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n += 1;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const rdv = (id: string, x: Partial<Appointment>): Appointment => ({
  id, branchId: B, clientId: `cl-${id}`, serviceIds: ['sv'], date: AUJ, time: '10:00', status: 'confirmé', ...x,
} as Appointment);
const piece = (id: string, total: number, x: Partial<Invoice>): Invoice => ({
  id, branchId: B, kind: 'facture', number: `F-${id}`, clientId: `cl-${id}`, date: AUJ, status: 'envoyée', globalDiscountPct: 0,
  lines: [{ id: 'l1', qty: 1, label: 'Rituel', unitXof: total, discountPct: 0 }], payments: [], ...x,
} as Invoice);
const versement = (xof: number, method: string, date = AUJ) => ({ id: `p-${method}-${xof}-${date}`, amountXof: xof, method, date });

/* ══ 1. L'HEURE ET LA PIÈCE ═════════════════════════════════════════ */
dit('l heure se dit comme on la dit', ['8 h 30', '14 h', '9 h 05', ''], [heureDite('08:30'), heureDite('14:00'), heureDite('09:05'), heureDite(undefined)]);
{
  const pieces = [piece('a', 1000, { apptId: 'r-appt' }), piece('b', 1000, {}), piece('c', 1000, {}), piece('d', 1000, { kind: 'devis', apptId: 'r-devis' })];
  dit('la piece d un rendez-vous : par son rendez-vous, par sa piece, par un versement ; jamais un devis', ['a', 'b', 'c', undefined, undefined], [
    pieceDuRendezVous(rdv('r-appt', {}), pieces)?.id,
    pieceDuRendezVous(rdv('x', { invoiceId: 'b' }), pieces)?.id,
    pieceDuRendezVous(rdv('y', { payments: [{ id: 'v', amountXof: 1, method: 'Espèces', date: AUJ, invoiceId: 'c' }] } as Partial<Appointment>), pieces)?.id,
    pieceDuRendezVous(rdv('r-devis', {}), pieces)?.id,
    pieceDuRendezVous(rdv('seul', {}), pieces)?.id,
  ]);
}

/* ══ 2. UNE LIGNE PAR CLIENTE DU JOUR ═══════════════════════════════ */
const DU: Record<string, number> = { r1: 23000, r2: 10000, r3: 20000, r6: 0, r7: 9000, r8: 9000, r9: 9000, r10: 8000 };
const rdvs: Appointment[] = [
  rdv('r3', { time: '14:00' }),
  rdv('r1', { time: '08:30', status: 'honoré' }),
  rdv('r2', { time: '10:00' }),
  rdv('r4', { time: '09:15', status: 'honoré', invoiceId: 'f4' }),
  rdv('r5', { time: '09:30', status: 'honoré' }),
  rdv('r6', { time: '11:00', status: 'honoré' }),
  rdv('r7', { time: '09:00', status: 'annulé' }),
  rdv('r8', { time: '09:00', status: 'honoré', date: HIER }),
  rdv('r9', { time: '09:00', clientId: '' }),
  rdv('r10', { time: '16:00', status: 'honoré' }),
];
const pieces: Invoice[] = [
  piece('f4', 15000, { status: 'payée', payments: [versement(15000, 'Espèces')] }),
  piece('f5', 20000, { apptId: 'r5', payments: [versement(10000, 'Acompte'), versement(5000, 'MTN MoMo')] }),
  piece('libre', 7000, { status: 'payée', payments: [versement(7000, 'Espèces')] }),
  piece('ailleurs', 30000, { branchId: 'autre', payments: [versement(10000, 'Espèces')] }),
  piece('devis', 50000, { kind: 'devis' }),
  piece('ancienne', 12000, { date: '2026-11-14', payments: [versement(4000, 'Espèces', '2026-11-14')] }),
  piece('vieille', 9000, { date: '2026-06-19', status: 'payée', payment: 'Espèces', payments: undefined } as Partial<Invoice>),
];
const lignes = lignesDeLaJournee(rdvs, { aujourdhui: AUJ, maintenantMin: MAINTENANT, pieces, duXof: (a) => DU[a.id] ?? 0 });
dit('les rendez-vous du jour, a leur heure, chacun avec son etat', [
  ['r1', 'a_encaisser', 23000], ['r4', 'reglee', 0], ['r5', 'reste', 5000], ['r2', 'au_fauteuil', 10000], ['r6', 'reglee', 0], ['r3', 'attendue', 20000], ['r10', 'a_encaisser', 8000],
], lignes.map((l) => [l.rdv.id, l.etat, l.duXof]));
dit('ni l annule, ni celui d hier, ni celui sans cliente', false, lignes.some((l) => ['r7', 'r8', 'r9'].includes(l.rdv.id)));
dit('celui qui a sa piece la porte : son reglement s y inscrit', ['f4', 'f5', undefined], [lignes.find((l) => l.rdv.id === 'r4')?.piece?.id, lignes.find((l) => l.rdv.id === 'r5')?.piece?.id, lignes.find((l) => l.rdv.id === 'r1')?.piece?.id]);
dit('trois rangs : au comptoir, plus tard, regles', { a_encaisser: 'comptoir', au_fauteuil: 'comptoir', reste: 'comptoir', attendue: 'plus_tard', reglee: 'regles' }, RANG_DE_L_ETAT);
{
  /* La règle du 24 octobre (« à encaisser maintenant ») : commencé à l'heure
     qu'il est, sans pièce, quelque chose de dû. La journée la reprend, et y
     ajoute le rituel honoré avant son heure : il est fini, il s'encaisse. */
  const octobre = aEncaisserMaintenant(rdvs, { aujourdhui: AUJ, maintenantMin: MAINTENANT, dejaSaPiece: (a) => !!pieceDuRendezVous(a, pieces), duXof: (a) => DU[a.id] ?? 0 }).map((a) => a.id);
  const journee = lignes.filter((l) => !l.piece && RANG_DE_L_ETAT[l.etat] === 'comptoir').map((l) => l.rdv.id);
  dit('au comptoir = la regle du 24 octobre, plus le rituel honore avant son heure', [['r1', 'r2'], ['r1', 'r2', 'r10']], [octobre, journee]);
}

/* ══ 3. L'ARGENT DU JOUR ET LES TROIS CHIFFRES ══════════════════════ */
const versements = versementsDuJour(pieces, B, AUJ);
dit('les versements du jour : ni l acompte, ni un autre jour, ni une autre maison, ni un devis ; la vieille piece sans journal a son jour', [
  ['f4', 15000, true], ['f5', 5000, false], ['libre', 7000, true],
], versements.map((v) => [v.invoiceId, v.xof, v.enEspeces]));
dit('une piece d avant le journal des versements compte a son propre jour', [['vieille', 9000]], versementsDuJour(pieces, B, '2026-06-19').map((v) => [v.invoiceId, v.xof]));
dit('les trois chiffres : a encaisser, encaisse aujourd hui, dont especes', { aEncaisserXof: 46000, auComptoir: 4, encaisseXof: 27000, tickets: 3, especesXof: 22000 }, chiffresDeLaJournee(lignes, versements));
dit('les ventes sans rendez-vous du jour rejoignent les regles', ['libre'], ventesLibresDuJour(pieces, B, AUJ, rdvs).map((i) => i.id));

/* ══ 4. LES RESTES DUS ══════════════════════════════════════════════ */
const anciens: Appointment[] = [
  ...rdvs,
  rdv('vieux', { date: '2026-11-08', status: 'honoré' }),
  rdv('couvert', { date: '2026-11-09', status: 'honoré' }),
  rdv('porte', { date: '2026-11-10', status: 'honoré' }),
  rdv('pas-honore', { date: '2026-11-11', status: 'confirmé' }),
  rdv('avec-piece', { date: '2026-11-12', status: 'honoré', invoiceId: 'ancienne' }),
];
const duAncien: Record<string, number> = { ...DU, vieux: 8000, couvert: 0, porte: 6000, 'pas-honore': 5000, 'avec-piece': 12000 };
const toutes = [...pieces, piece('de-porte', 6000, { apptId: 'porte', date: '2026-11-10', payments: [versement(1000, 'Espèces', '2026-11-10')] })];
const restes = restesDus(toutes, anciens, { branchId: B, aujourdhui: AUJ, duXof: (a) => duAncien[a.id] ?? 0 });
dit('les restes dus, le plus ancien d abord : les pieces qui gardent un reste, les rituels honores jamais encaisses', [
  ['r:vieux', 8000, '2026-11-08'], ['p:de-porte', 5000, '2026-11-10'], ['p:ancienne', 8000, '2026-11-14'], ['r:r8', 9000, HIER], ['p:f5', 5000, AUJ],
], restes.map((r) => [r.cle, r.resteXof, r.date]));
dit('ni le rituel du jour, ni celui qui n est pas honore, ni celui qui ne doit rien, ni celui que sa piece porte deja', false,
  restes.some((r) => ['r:r1', 'r:r10', 'r:pas-honore', 'r:couvert', 'r:porte', 'r:avec-piece'].includes(r.cle)));
dit('ni la piece d une autre maison, ni un devis, ni une piece soldee', false, restes.some((r) => ['p:ailleurs', 'p:devis', 'p:f4', 'p:libre', 'p:vieille'].includes(r.cle)));
dit('le total des restes, et combien de clientes doivent', { xof: 35000, clientes: 5 }, sommeDesRestes(restes));

console.log(`\n${n - ko}/${n} epreuves : la journee, ses trois chiffres, ses restes.`);
if (ko) { console.log(`${ko} ECHEC(S).`); process.exit(1); }
