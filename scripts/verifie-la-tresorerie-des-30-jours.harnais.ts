/* LA TRÉSORERIE DES 30 JOURS, ÉPROUVÉE — `node scripts/verifie-la-tresorerie-des-30-jours.mjs`.

   1er décembre 2026, audit du Trône B8 (validé par Yéman). Les trois règles
   (src/shared/position-de-la-maison-pur.ts, rapprochement-mtn-pur.ts,
   tresorerie-30-jours-pur.ts), puis l'écran (routes/finances/Tresorerie.tsx,
   tresorerie-donnees.ts) et sa place au registre des routes. Montants et
   noms inventés. Sortie ASCII : la console de Windows. */
import {
  ECRANS, POCHES, pocheDuTiroir, positionDeLaMaison, luDit,
  type TiroirLu,
} from '../src/shared/position-de-la-maison-pur';
import { rapprochementMtn, type CollecteVue } from '../src/shared/rapprochement-mtn-pur';
import {
  entreesDesAbonnements, entreesDesRendezVous, jourDit, jourPlus, phraseDeLaTresorerie, repartitionDesEncaissements, sortieDesAvances,
  sortiesAValider, sortiesDeLaPaie, sortiesDesCharges, sortiesDesEmprunts, sortiesDesEngagements, tauxDHonneur, tresorerieDes30Jours, horsDuTotal,
  type Mouvement, type RunVu,
} from '../src/shared/tresorerie-30-jours-pur';
import { prevoisLeMois } from '../src/shared/prevision-du-mois-pur';
import { argentDesComptes, paieAGarder } from '../src/shared/argent-des-comptes-pur';
import { readFileSync } from 'node:fs';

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
const sansCommentaires = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ');
const F = (x: number) => `${x} F`;

/* ══ 1. LA POSITION DE LA MAISON ══════════════════════════════════════════ */
dit('les poches : la collecte MTN est MTN ; MoMoPay, KkiaPay, FedaPay, MoMo Prive et Autres sont d autres comptes ; carte, cheque et banque vont a la banque ; un tiroir inconnu est d especes',
  ['mtn', 'especes', 'mobile', 'mobile', 'mobile', 'mobile', 'mobile', 'banque', 'banque', 'banque', 'especes'],
  [pocheDuTiroir({ nom: 'MTN Collection' }), pocheDuTiroir({ nom: 'Espèces' }), pocheDuTiroir({ nom: 'MTN MoMoPay' }), pocheDuTiroir({ nom: 'KkiaPay' }),
    pocheDuTiroir({ nom: 'FedaPay' }), pocheDuTiroir({ nom: 'MoMo Privé' }), pocheDuTiroir({ nom: 'Autres' }), pocheDuTiroir({ nom: 'Carte' }),
    pocheDuTiroir({ nom: 'Chèque' }), pocheDuTiroir({ nom: 'Compte BIIC', role: 'banque' }), pocheDuTiroir({ nom: 'Caisse Principale' })]);

const T = (o: Partial<TiroirLu> & { nom: string; solde: number }): TiroirLu => ({
  id: o.nom.toLowerCase().replace(/[^a-z]+/g, '-'), devise: 'XOF', discrete: false, ouverte: false, horsBilan: false, ancienne: false, ...o,
});
const MAINTENANT = Date.UTC(2026, 11, 1, 9, 42); // 10 h 42 a Cotonou
const tiroirs: TiroirLu[] = [
  T({ id: 'especes', nom: 'Espèces', solde: 120_000, compteLe: '2026-11-30', dernierMouvement: '2026-12-01' }),
  T({ nom: 'MTN Collection', solde: 80_000 }),
  T({ nom: 'KkiaPay', solde: 30_000 }),
  T({ nom: 'Compte BIIC', solde: 500_000, role: 'banque' }),
  T({ nom: 'Zelle', solde: 200, devise: 'USD' }),
  T({ nom: 'Epargne perso', solde: 1_000_000, horsBilan: true }),
  T({ nom: 'Années passées', solde: 50_000, ancienne: true }),
  T({ nom: 'Caisse fermee', solde: 70_000, discrete: true, ouverte: false }),
  T({ nom: 'Caisse ouverte', solde: 10_000, discrete: true, ouverte: true }),
];
const aPart = [
  { cle: 'mtn:a', libelle: 'Reglement MTN a rapprocher', montantXof: 5_000, jour: '2026-11-29', genre: 'a-rapprocher' as const, source: ECRANS.mtn },
  { cle: 'tpe:b', libelle: 'Especes a remettre', montantXof: 3_000, jour: '2026-12-01', genre: 'en-route' as const, source: ECRANS.tpe },
];
const pos = positionDeLaMaison({
  devise: 'XOF', tiroirs, coffre: { solde: 300_000, ouvert: true, dernierMouvement: '2026-11-20' },
  mtnCollecte: { soldeXof: 95_000, luLeMs: MAINTENANT }, mtnPaie: { soldeXof: 1_800, luLeMs: MAINTENANT }, aPart, maintenantMs: MAINTENANT,
});
const ligne = (cle: string) => pos.lignes.find((l) => l.cle === cle)!;
dit('le total : MTN lu (collecte et paie), especes, KkiaPay, la banque, la caisse discrete ouverte, le coffre', 1_056_800, pos.totalXof);
dit('... la somme des poches fait le total', pos.totalXof, POCHES.reduce((s, p) => s + pos.parPoche[p], 0));
dit('... par poche : MTN 96 800, especes 430 000, banque 500 000, autres 30 000', { mtn: 96_800, especes: 430_000, banque: 500_000, mobile: 30_000 }, pos.parPoche);
dit('un franc une fois : le compte de collecte LU compte, son tiroir se montre hors du total et renvoie au rapprochement',
  [true, false, true], [ligne('mtn-collecte').compte, ligne('caisse:mtn-collection').compte, /rapproche/.test(ligne('caisse:mtn-collection').pourquoiHors ?? '')]);
dit('la caisse discrete fermee ne dit pas son montant, ne compte pas, et dit comment l ouvrir', [null, false, true],
  [ligne('caisse:caisse-fermee').montant, ligne('caisse:caisse-fermee').compte, /ouvrez-la aux Caisses/.test(ligne('caisse:caisse-fermee').pourquoiHors ?? '')]);
dit('la caisse en dollars se lit dans sa devise, hors du total ; hors bilan et ancienne aussi, chacune avec sa raison', [200, false, false, false, true],
  [ligne('caisse:zelle').montant, ligne('caisse:zelle').compte, ligne('caisse:epargne-perso').compte, ligne('caisse:ann-es-pass-es').compte,
    [ligne('caisse:zelle'), ligne('caisse:epargne-perso'), ligne('caisse:ann-es-pass-es')].every((l) => !!l.pourquoiHors)]);
dit('KkiaPay est CALCULE, et le dit (KkiaPay ne donne pas son solde)', ['calcule', true], [ligne('caisse:kkiapay').nature, /ne donne pas son solde/.test(ligne('caisse:kkiapay').sous)]);
dit('l argent a part (a rapprocher, en route) se dit, et n entre pas dans le total', [8_000, 2], [pos.aPartXof, pos.aPart.length]);
dit('chaque ligne a sa lecture datee : le compte MTN lu a 10 h 42 ; les especes comptees le 30 nov.', ['lu à 10 h 42', true],
  [ligne('mtn-collecte').quand, /^compté le 30 nov\./.test(ligne('caisse:especes').quand)]);
dit('... une lecture d un autre jour dit son jour', 'lu le 30 nov. à 18 h 05', luDit(Date.UTC(2026, 10, 30, 17, 5), MAINTENANT));
const pasLu = positionDeLaMaison({ devise: 'XOF', tiroirs, coffre: { solde: 300_000, ouvert: false }, mtnCollecte: { soldeXof: null, luLeMs: null, souci: 'MTN ne répond pas.' }, mtnPaie: null, aPart: [], maintenantMs: MAINTENANT });
dit('compte MTN pas lu : le livre du tiroir compte a sa place, et la ligne le dit', [true, false, true],
  [pasLu.lignes.find((l) => l.cle === 'caisse:mtn-collection')!.compte, pasLu.lignes.find((l) => l.cle === 'mtn-collecte')!.compte,
    /le livre du tiroir/.test(pasLu.lignes.find((l) => l.cle === 'mtn-collecte')!.pourquoiHors ?? '')]);
dit('le coffre verrouille se tait et ne compte pas : total = MTN Collection (livre) + especes + KkiaPay + banque + caisse ouverte', [null, false, 740_000],
  [pasLu.lignes.find((l) => l.cle === 'coffre')!.montant, pasLu.lignes.find((l) => l.cle === 'coffre')!.compte, pasLu.totalXof]);

/* Les écrans nommés existent au registre des routes. */
const ROUTES = 'src/apps/trone/routes/index.tsx';
const routes = readFileSync(ROUTES, 'utf8');
dit('chaque ecran source a son chemin au registre des routes', [], Object.values(ECRANS).filter((e) => !routes.includes(`path: '${e.chemin}'`)).map((e) => e.chemin));

/* ══ 2. LE RAPPROCHEMENT MTN ══════════════════════════════════════════════ */
const C = (o: Partial<CollecteVue> & { reference: string; montant_xof: number }): CollecteVue => ({ genre: 'reglement', etat: 'recu', repondu_le: '2026-11-20T10:00:00Z', ...o });
const collectes: CollecteVue[] = [
  C({ reference: 'r1', montant_xof: 10_160, pourboire_xof: 1_000, frais_xof: 122, repondu_le: '2026-11-12T10:00:00Z' }),
  C({ reference: 'r2', montant_xof: 5_080, frais_xof: 61 }),
  C({ reference: 'e1', genre: 'essai', montant_xof: 100, frais_xof: 1 }),
  C({ reference: 'a1', montant_xof: 5_000, frais_xof: 60, a_rapprocher: 'deja_reglee', pourboire_xof: 500, repondu_le: '2026-11-28T10:00:00Z' }),
  C({ reference: 'x1', montant_xof: 50_000, etat: 'refuse', pourboire_xof: 2_000 }),
];
const envois = [
  { genre: 'paie', etat: 'recu', montant_xof: 150, repondu_le: '2026-12-01T08:00:00Z' },
  { genre: 'essai', etat: 'recu', montant_xof: 50, repondu_le: '2026-12-01T08:10:00Z' },
  { genre: 'paie', etat: 'recu', montant_xof: 9_999, repondu_le: '2026-11-05T17:00:00Z' },
  { genre: 'paie', etat: 'refuse', montant_xof: 7_777, repondu_le: '2026-12-01T08:00:00Z' },
];
const rap = rapprochementMtn({
  collecte: { soldeXof: 100_000, luLeMs: MAINTENANT }, livre: { soldeXof: 93_961, dernierMouvement: '2026-11-28' }, collectes,
  paie: { soldeXof: 1_800, luLeMs: MAINTENANT }, envois, envoisDepuis: '2026-12-01', maintenantMs: MAINTENANT,
});
dit('les explications connues : les mercis (hors a rapprocher), les essais (moins leurs frais), les reglements a rapprocher (moins leurs frais) ; un refuse ne compte jamais',
  [['mercis', 1_000, 1], ['essais', 99, 1], ['a-rapprocher', 4_940, 1]], rap.explications.map((e) => [e.cle, e.xof, e.nombre]));
dit('l ecart lu moins livre, tout explique : reste 0', [6_039, 6_039, 0], [rap.ecartXof, rap.expliqueXof, rap.resteXof]);
dit('chaque chiffre dit sa date : lu a 10 h 42, livre au 28 nov. ; la periode d une explication', ['lu à 10 h 42', 'livre au 28 nov.', true],
  [rap.lu?.quand, rap.livre?.quand, /du 12 nov\. au 20 nov\./.test(rap.explications[0].dit) || /le 12 nov\./.test(rap.explications[0].dit)]);
const rap2 = rapprochementMtn({ collecte: { soldeXof: 100_000, luLeMs: MAINTENANT }, livre: { soldeXof: 90_000 }, collectes, paie: null, envois: [], envoisDepuis: '2026-12-01', maintenantMs: MAINTENANT });
dit('ce que rien n explique reste a expliquer, jamais devine', 3_961, rap2.resteXof);
dit('sans lecture chez MTN, pas d ecart', [null, null], [rapprochementMtn({ collecte: null, livre: { soldeXof: 1 }, collectes, paie: null, envois: [], envoisDepuis: '2026-12-01', maintenantMs: MAINTENANT }).ecartXof, rapprochementMtn({ collecte: null, livre: { soldeXof: 1 }, collectes, paie: null, envois: [], envoisDepuis: '2026-12-01', maintenantMs: MAINTENANT }).resteXof]);
dit('le compte de paie : son solde lu, et ce qui en est parti ce mois, recu par MTN (pas le mois d avant, pas un refus)', [1_800, 200, 2], [rap.paie.soldeXof, rap.paie.envoyesXof, rap.paie.envois]);

/* ══ 3. LES ENTRÉES ═══════════════════════════════════════════════════════ */
const pourLaPrevision = (h: { honores: number; annules: number }) => prevoisLeMois({
  aujourdhui: '2026-12-01', dernierJour: '2026-12-31', encaisseParJour: [], rdvs: [{ date: '2026-12-10', duXof: 10_000 }], honneur: h,
  reprises: [], justesse: null, creancesPassees: [], versementsAVenirXof: 0,
}).rdv.taux;
dit('le taux d honneur est CELUI de la prevision du mois (peu d histoire, puis 40 honores pour 10 annules)',
  [pourLaPrevision({ honores: 3, annules: 1 }), pourLaPrevision({ honores: 40, annules: 10 })], [tauxDHonneur({ honores: 3, annules: 1 }), tauxDHonneur({ honores: 40, annules: 10 })]);
const rep = repartitionDesEncaissements([{ poche: 'especes', xof: 60_000 }, { poche: 'mtn', xof: 20_000 }, { poche: 'mobile', xof: 20_000 }, { poche: null, xof: 99_999 }, { poche: 'banque', xof: -5 }]);
dit('l argent des clientes se repartit comme les encaissements des 90 jours (sans poche ou negatif : ignores)', { mtn: 0.2, especes: 0.6, mobile: 0.2 }, rep);
dit('... sans historique, aucune part', {}, repartitionDesEncaissements([]));
const rdvs = entreesDesRendezVous({
  rdvs: [{ date: '2026-12-05', duXof: 20_000 }, { date: '2026-12-05', duXof: 10_000 }, { date: '2026-12-09', duXof: 0 }, { date: '2026-11-30', duXof: 50_000 }, { date: '2027-01-02', duXof: 50_000 }],
  honneur: { honores: 40, annules: 10 }, du: '2026-12-01', au: '2026-12-30', repartition: rep,
});
dit('les rendez-vous poses : un mouvement par jour, ce qu ils doivent encore au taux d honneur, hors de la fenetre rien', [['2026-12-05', 24_000, '2 rendez-vous posés']],
  rdvs.map((m) => [m.jour, m.xof, m.libelle]));
const abos = entreesDesAbonnements({
  echeances: [
    { cle: 's1', dueIso: '2026-12-10', resteXof: 50_000, statut: 'a-venir', numero: 2, total: 3, formule: 'Année Sereine' },
    { cle: 's2', dueIso: '2026-11-10', resteXof: 50_000, statut: 'en-retard', numero: 1, total: 2, formule: 'X' },
    { cle: 's3', dueIso: '2026-12-01', resteXof: 30_000, statut: 'a-regler-aujourdhui', numero: 1, total: 2, formule: 'Y' },
    { cle: 's4', dueIso: '2027-01-10', resteXof: 30_000, statut: 'a-venir', numero: 3, total: 3, formule: 'Z' },
    { cle: 's5', dueIso: '2026-12-15', resteXof: 0, statut: 'a-venir', numero: 2, total: 2, formule: 'W' },
  ], du: '2026-12-01', au: '2026-12-30', repartition: {},
});
dit('les echeances d abonnement a leur jour ; en retard, soldee ou au-dela : rien', [['2026-12-01', 30_000], ['2026-12-10', 50_000]], abos.map((m) => [m.jour, m.xof]));

/* ══ 4. LES SORTIES ═══════════════════════════════════════════════════════ */
const runsNov: RunVu[] = [{ id: 'run-nov', period: '2026-11', lines: [
  { employeeId: 'a', result: { net: 100_000 }, gains: { pourboires: 10_000 } },
  { employeeId: 'b', result: { net: 80_000 } },
  { employeeId: 'c', result: { net: 50_000 }, payeLe: '2026-11-30' },
  { employeeId: 'd', prestataire: true, result: { net: 40_000 }, gains: { pourboires: 9_999 } },
] }];
const voie = (id: string) => (id === 'b' ? 'Moov' : 'MTN');
const jourDuPrest = (cle: string) => (cle === 'prestataire:d' ? 12 : undefined);
const paie = sortiesDeLaPaie({ runs: runsNov, branchId: 'br', voieDe: voie, jourDuPrestataire: jourDuPrest, du: '2026-12-01', au: '2026-12-30' });
dit('la paie de novembre le samedi 5 decembre : par MTN le net moins les pourboires, a la main pour Moov, les pourboires en especes ; la prestataire a sa date (le 12) ; une ligne payee ne sort plus',
  [['2026-12-05', 'mtn', 90_000, 'paie'], ['2026-12-05', null, 80_000, 'paie'], ['2026-12-05', 'especes', 10_000, 'pourboires'], ['2026-12-12', 'mtn', 40_000, 'paie']],
  paie.mouvements.map((m) => [m.jour, m.poche, m.xof, m.genre]).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || Number(b[2]) - Number(a[2])));
const paieTard = sortiesDeLaPaie({ runs: runsNov, branchId: 'br', voieDe: voie, jourDuPrestataire: jourDuPrest, du: '2026-12-20', au: '2027-01-18' });
dit('une paie echue pas versee tombe aujourd hui, en retard (l equipe et la prestataire, chacune sa ligne) ; le mois sans bulletins s estime sur le dernier run (lignes payees comprises)',
  [['2026-12-20', 'mtn', 90_000, true, false], ['2026-12-20', 'mtn', 40_000, true, false], ['2027-01-05', 'mtn', 140_000, false, true], ['2027-01-12', 'mtn', 40_000, false, true]],
  paieTard.mouvements.filter((m) => m.poche === 'mtn').map((m) => [m.jour, m.poche, m.xof, !!m.enRetard, !!m.estime]));
dit('la paie ne se lit que du souverain : sans runs, rien, et la note le dit', [0, true],
  [sortiesDeLaPaie({ runs: null, branchId: 'br', voieDe: voie, jourDuPrestataire: jourDuPrest, du: '2026-12-01', au: '2026-12-30' }).mouvements.length,
    /souverain/.test(sortiesDeLaPaie({ runs: null, branchId: 'br', voieDe: voie, jourDuPrestataire: jourDuPrest, du: '2026-12-01', au: '2026-12-30' }).note ?? '')]);
dit('aucune paie au Trone : la note le dit', true, /Aucune paie/.test(sortiesDeLaPaie({ runs: [], branchId: 'br', voieDe: voie, jourDuPrestataire: jourDuPrest, du: '2026-12-01', au: '2026-12-30' }).note ?? ''));

const pocheDe = (c: string) => (c === 'Espèces' ? 'especes' : c === 'Compte BIIC' ? 'banque' : c === 'MTN Collection' ? 'mtn' : null) as ReturnType<typeof pocheDuTiroir> | null;
const charges = sortiesDesCharges({
  engagements: [
    { id: 'loyer', branchId: 'br', libelle: 'Loyer', montantXof: 250_000, caisse: 'Espèces', jour: 5, actif: true, depuis: '2026-11', faits: ['2026-11'] },
    { id: 'net', branchId: 'br', libelle: 'Internet', montantXof: 30_000, caisse: 'Compte BIIC', jour: 1, actif: true, depuis: '2026-10', faits: ['2026-12'] },
    { id: 'fin', branchId: 'br', libelle: 'Fin de mois', montantXof: 10_000, caisse: 'Espèces', jour: 31, actif: true, depuis: '2026-10' },
    { id: 'arret', branchId: 'br', libelle: 'Arrete', montantXof: 10_000, caisse: 'Espèces', jour: 10, actif: false, depuis: '2026-10' },
    { id: 'autre', branchId: 'autre', libelle: 'Ailleurs', montantXof: 10_000, caisse: 'Espèces', jour: 10, actif: true, depuis: '2026-10' },
  ],
  recurrentes: [
    { id: 'm1', branchId: 'br', label: 'Abonnement logiciel', amountXof: 27_000, date: '2026-10-15', cashbox: 'Compte BIIC', recurring: 'mensuel' },
    { id: 'h1', branchId: 'br', label: 'Menage', amountXof: 5_000, date: '2026-11-27', cashbox: 'Espèces', recurring: 'hebdomadaire' },
    { id: 'r1', branchId: 'br', label: 'Reprise', amountXof: 99_000, date: '2026-10-01', cashbox: 'Espèces', recurring: 'mensuel' },
    { id: 's1', branchId: 'br', label: 'Stoppee', amountXof: 99_000, date: '2026-10-01', cashbox: 'Espèces', recurring: 'mensuel', stopped: true },
  ],
  reprises: new Set(['r1']), branchId: 'br', pocheDe, du: '2026-12-01', au: '2026-12-30',
});
dit('les charges a leur jour et sur leur caisse : un mois prepare ne revient pas, le 31 au-dela, un arret ou une autre maison rien ; l ancienne mensuelle et l hebdomadaire a leur jour ; reprise ou stoppee : rien',
  [['2026-12-04', 5_000, 'especes'], ['2026-12-05', 250_000, 'especes'], ['2026-12-11', 5_000, 'especes'], ['2026-12-15', 27_000, 'banque'], ['2026-12-18', 5_000, 'especes'], ['2026-12-25', 5_000, 'especes']],
  charges.map((m) => [m.jour, m.xof, m.poche]));
const emp = sortiesDesEmprunts({ emprunts: [{ id: 'e', branchId: 'br', preteur: 'Banque X', nombre: 4, cashbox: 'Compte BIIC', echeances: [
  { rang: 1, dueIso: '2026-10-20', totalXof: 60_000, regleeLe: '2026-10-20' },
  { rang: 2, dueIso: '2026-11-20', totalXof: 60_000 },
  { rang: 3, dueIso: '2026-12-20', totalXof: 60_000 },
  { rang: 4, dueIso: '2027-01-20', totalXof: 60_000 },
] }], branchId: 'br', pocheDe, du: '2026-12-01', au: '2026-12-30' });
dit('les echeances d emprunt : une rendue ne sort plus, une echue tombe aujourd hui en retard, au-dela rien, sur la caisse du pret',
  [['2026-12-01', 60_000, 'banque', true], ['2026-12-20', 60_000, 'banque', false]], emp.map((m) => [m.jour, m.xof, m.poche, !!m.enRetard]));
const eng = sortiesDesEngagements({
  dossiers: [{ id: 'd1', branchId: 'br', numero: 'ENG-1', prestataire: 'Menuisier' }, { id: 'd2', branchId: 'br', numero: 'ENG-2', prestataire: 'Atelier', devise: 'EUR' },
    { id: 'd3', branchId: 'br', numero: 'ENG-3', prestataire: 'Parti', abandonneLe: '2026-11-01' }, { id: 'd4', branchId: 'br', numero: 'ENG-4', prestataire: 'Loin', devise: 'XYZ' }],
  versements: [
    { id: 'v1', engagementId: 'd1', libelle: 'solde a la livraison', montantXof: 150_000, prevuLe: '2026-12-10' },
    { id: 'v2', engagementId: 'd2', libelle: 'avance', montantXof: 100, prevuLe: '2026-12-15' },
    { id: 'v3', engagementId: 'd3', libelle: 'x', montantXof: 9_000, prevuLe: '2026-12-15' },
    { id: 'v4', engagementId: 'd1', libelle: 'avance', montantXof: 50_000, prevuLe: '2026-11-15', verseLe: '2026-11-15' },
    { id: 'v5', engagementId: 'd4', libelle: 'x', montantXof: 10, prevuLe: '2026-12-15' },
  ],
  branchId: 'br', enFrancs: (m, d) => m * (d === 'EUR' ? 655.96 : 0), pocheDe, du: '2026-12-01', au: '2026-12-30',
});
dit('les versements promis aux prestataires : en francs, l euro converti (dossier en devise) ; verse, abandonne : rien ; une devise sans taux s ecarte et se compte',
  [[['2026-12-10', 150_000], ['2026-12-15', 65_596]], 1], [eng.mouvements.map((m) => [m.jour, m.xof]), eng.sansTaux]);
const av = sortiesAValider({ depenses: [{ amountXof: 10_000, cashbox: 'Espèces' }, { amountXof: 5_000, cashbox: 'Espèces' }, { amountXof: 7_000, cashbox: 'Inconnue' }], pocheDe, du: '2026-12-01' });
dit('les depenses a valider, aujourd hui, reunies par caisse', [['especes', 15_000, '2 dépenses à valider (Espèces)', 'Espèces'], [null, 7_000, '1 dépense à valider (Inconnue)', 'Inconnue']],
  av.map((m) => [m.poche, m.xof, m.libelle, m.caisse]));
const hors = horsDuTotal([...av, ...charges, ...sortieDesAvances({ resteXof: 1_000, personnes: 1, du: '2026-12-01' })], (nom) => nom === 'Espèces');
dit('une sortie d une caisse hors du total (en devise, hors bilan) s ecarte de la courbe ; sans caisse nommee, elle reste au total',
  [['a-valider:Inconnue', 'recurrente:m1:2026-12-15'], true],
  [hors.ecartes.map((m) => m.cle), hors.gardes.some((m) => m.cle === 'avances') && hors.gardes.some((m) => m.cle === 'charge:loyer:2026-12')]);
dit('les avances a rendre, aujourd hui, au total seulement ; rien a rendre : rien', [[null, 12_000, '2026-12-01'], 0],
  [sortieDesAvances({ resteXof: 12_000, personnes: 2, du: '2026-12-01' }).map((m) => [m.poche, m.xof, m.jour])[0], sortieDesAvances({ resteXof: 0, personnes: 0, du: '2026-12-01' }).length]);

/* ══ 5. LA COURBE, LE POINT BAS, LE MANQUE ════════════════════════════════ */
const depart = { totalXof: 200_000, parPoche: { mtn: 30_000, especes: 150_000, banque: 20_000, mobile: 0 } };
const t = tresorerieDes30Jours({ aujourdhui: '2026-12-01', depart, mouvements: [...paie.mouvements, ...rdvs] });
dit('trente jours, du 1er au 30 decembre', [30, '2026-12-01', '2026-12-30'], [t.jours.length, t.du, t.au]);
const dernier = t.jours[t.jours.length - 1];
dit('le solde du soir suit : depart + entrees - sorties', dernier.soldeXof, t.departXof + t.entreesXof - t.sortiesXof);
dit('... et chaque poche aussi, l argent des clientes reparti (la somme des poches fait le total, quand tout a sa poche)', true,
  Math.abs(POCHES.reduce((s, p) => s + dernier.parPoche[p], 0) - (dernier.soldeXof + 80_000)) <= 2);
dit('le manque : le samedi 5, MTN finit a -60 000 (30 000 - 90 000 de paie) et la cause est la paie', [['2026-12-05', 'mtn', 60_000 - Math.round(24_000 * 0.2), 'la paie']],
  t.manques.filter((m) => m.poche === 'mtn').map((m) => [m.iso, m.poche, m.manqueXof, m.cause.pour]));
dit('la phrase du matin', `Le 5 décembre, il manque ${60_000 - Math.round(24_000 * 0.2)} F sur MTN pour la paie.`, phraseDeLaTresorerie(t, F));
const seule = tresorerieDes30Jours({ aujourdhui: '2026-12-01', depart: { totalXof: 30_000, parPoche: { mtn: 20_000, especes: 0, banque: 0, mobile: 0 } },
  mouvements: [{ cle: 'p', jour: '2026-12-05', sens: 'sortie', xof: 90_000, poche: 'mtn', genre: 'paie', libelle: 'paie', pour: 'la paie', source: ECRANS.paiements }] });
const adc = argentDesComptes({ aujourdhui: '2026-12-01', caisses: { mtnCollection: { nom: 'MTN Collection', soldeXof: 20_000 } }, paie: paieAGarder([{ netXof: 90_000, voie: 'MTN', paye: false }]), soldePaieMtnXof: 10_000 });
dit('le manque MTN est celui de L argent des comptes (paie MTN - collecte - compte de paie)', adc.manquePaieMtnXof,
  tresorerieDes30Jours({ aujourdhui: '2026-12-01', depart: { totalXof: 30_000, parPoche: { mtn: 30_000, especes: 0, banque: 0, mobile: 0 } }, mouvements: seule.jours[4].mouvements }).manques[0].manqueXof);
const rien = tresorerieDes30Jours({ aujourdhui: '2026-12-01', depart, mouvements: [
  { cle: 'c', jour: '2026-12-10', sens: 'sortie', xof: 50_000, poche: 'especes', genre: 'charge', libelle: 'Loyer', pour: '« Loyer »', source: ECRANS.depenses },
  { cle: 'r', jour: '2026-12-20', sens: 'entree', xof: 10_000, poche: null, genre: 'rdv', libelle: 'rdv', pour: 'les rendez-vous', source: ECRANS.calendrier },
  { cle: 'loin', jour: '2027-01-05', sens: 'sortie', xof: 9_999_999, poche: 'mtn', genre: 'paie', libelle: 'loin', pour: 'la paie', source: ECRANS.paiements },
  { cle: 'avant', jour: '2026-11-30', sens: 'sortie', xof: 9_999_999, poche: 'mtn', genre: 'paie', libelle: 'avant', pour: 'la paie', source: ECRANS.paiements },
] });
dit('rien ne manque : la phrase le dit, avec le point bas ; un mouvement hors de la fenetre ne compte pas',
  ['Rien ne manque sur 30 jours. Le point bas : 150000 F, le 10 décembre.', 0, 150_000], [phraseDeLaTresorerie(rien, F), rien.manques.length, rien.pointBas.soldeXof]);
const maison = tresorerieDes30Jours({ aujourdhui: '2026-12-01', depart: { totalXof: 10_000, parPoche: { mtn: 0, especes: 10_000, banque: 0, mobile: 0 } }, mouvements: [
  { cle: 'av', jour: '2026-12-01', sens: 'sortie', xof: 25_000, poche: null, genre: 'avance', libelle: 'avances', pour: 'les avances à rendre', source: ECRANS.depenses },
] });
dit('une sortie sans poche qui fait passer la Maison sous zero : le manque de la Maison entiere', 'Le 1er décembre, il manque 15000 F à la Maison, toutes poches réunies, pour les avances à rendre.', phraseDeLaTresorerie(maison, F));
dit('les jours se disent en francais', ['samedi 5 décembre', '1er janvier', '2027-01-01'], [jourDit('2026-12-05'), jourDit('2027-01-01', false), jourPlus('2026-12-31', 1)]);

/* ══ 6. L'ÉCRAN ET SA PLACE ═══════════════════════════════════════════════ */
const ECRAN = 'src/apps/trone/routes/finances/Tresorerie.tsx';
const DONNEES = 'src/apps/trone/routes/finances/tresorerie-donnees.ts';
const e = sansCommentaires(ECRAN);
const dd = sansCommentaires(DONNEES);
const r = sansCommentaires(ROUTES);
dit('la route : Finances › La trésorerie, onglet de Caisses & coffre, sans rubrique de plus, la direction seule, nee apres les departements',
  [true, true, true, true],
  [/path: '\/tresorerie', horsMenu: true, label: 'La trésorerie'/.test(r), /hote: '\/caisses'[^\]]*\{ path: '\/tresorerie', label: 'La trésorerie' \}/.test(r),
    /ROUTES_DIRECTION = \[[^\]]*'\/tresorerie'/.test(r), /ECRANS_NES_APRES_LES_DEPARTEMENTS[^;]*'\/tresorerie'/.test(r)]);
dit('l ecran : la direction seule, la phrase du matin, la courbe faite main (SVG), chaque ligne mene a son ecran', [true, true, true, true],
  [e.includes('if (!d.direction) {'), e.includes('phraseDeLaTresorerie(t, fmt)'), e.includes('<svg viewBox='), e.includes('navigate(source.chemin)')]);
dit('les lectures : le jour du salon, les soldes des Caisses (useCaisses), les deux comptes lus chez MTN, la paie au souverain seul', [true, true, true, true, true],
  [dd.includes('const aujourdhui = momentDuSalon().jour;'), dd.includes('useCaisses(monthKey(aujourdhui))') && dd.includes('solde: boxBalance(b.name)'),
    dd.includes('Promise.all([lisLeCompteDeCollecte(), lisChezMtn([])])'), dd.includes('runs: souverain ? (runs as readonly RunVu[]) : null'), !/getHours\(|todayISO\(/.test(dd + e)]);
dit('l argent a part : les reglements MTN a rapprocher, le registre « a rapprocher » (A6), les especes des TPE a remettre', [true, true, true],
  [dd.includes('if (!c.a_rapprocher) continue;'), dd.includes("if ((r.kind as string) !== 'a-rapprocher') continue;"), dd.includes("if (e.statut !== 'a-remettre') continue;")]);
dit('les rendez-vous : le juge de la Maison (apptDueXof) et les venues comme la prevision (une place a reprogrammer n est pas une annulation)', [true, true],
  [dd.includes('apptDueXof(a, byId)'), dd.includes("a.status === 'annulé' && !estAReprogrammer(a)")]);
dit('la courbe ecarte les sorties des caisses hors du total, et l ecran les nomme', [true, true],
  [dd.includes('horsDuTotal(mouvements, (nom) => garde.has(nom))') && dd.includes("l.cle.startsWith('caisse:') && (l.compte ||"), e.includes('d.ecartes.map((m) =>')]);
const css = sansCommentaires('src/apps/trone/routes/finances/tresorerie.css');
const cuivreDeLaCarte = [...css.matchAll(/(\.trs-(?:tete|phrase|chiffres|courbe)[^{]*)\{([^}]*)\}/g)].filter((x) => /copper/.test(x[2])).map((x) => x[1].trim());
dit('la carte sombre : le vrai indigo de la Maison (le jeton de la barre laterale), a plat, sans opacite ni melange ; le cuivre au filet de la phrase et a la courbe MTN seulement',
  [true, true, true, true, ['.trs-phrase--manque', '.trs-courbe__mtn']],
  [/\.trs-tete \{[^}]*background: var\(--color-indigo\);/.test(css), /\.tr-side \{[^}]*background: var\(--color-indigo\);/.test(sansCommentaires('src/apps/trone/trone.css')),
    !/opacity|color-mix|rgba\(|gradient|grad-indigo/.test(css), !e.includes('trf-obsidian'), cuivreDeLaCarte]);
const purs = ['src/shared/position-de-la-maison-pur.ts', 'src/shared/rapprochement-mtn-pur.ts', 'src/shared/tresorerie-30-jours-pur.ts'];
dit('les trois regles sont pures : ni magasin, ni base, ni React, ni horloge du poste', [],
  purs.filter((f) => /from '\.\/(store|sync|supabase|finance)'|from 'react'|Date\.now\(\)|getHours\(|todayISO\(/.test(sansCommentaires(f))));

console.log(ko ? `\n${ko} ECHEC(S) sur ${n}.` : `\n${n}/${n} epreuves : la tresorerie des 30 jours.`);
