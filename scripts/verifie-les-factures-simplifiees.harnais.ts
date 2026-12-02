/* FACTURES ET DEVIS SIMPLIFIÉS, ÉPROUVÉS — la part qui tourne. Lancé par
   `node scripts/verifie-les-factures-simplifiees.mjs` (voir ce fichier). Il
   importe les juges purs de la page et les règles d'argent qu'ils lisent
   (`finance-pur`), sans les réécrire. Les attendus sont écrits en dur, tirés de
   la maquette du 1er décembre. Toutes les données sont inventées. */
import {
  CLIENTE_DE_PASSAGE, chiffresDesDevis, chiffresDesFactures, dejaAuCoffre, etatDeLaFacture, etatDit, etatDuDevis, groupesDesFactures,
  jourDecale, jourDuReglement, moisDesFactures, nomCourt, nomDePassage, quoiDeLaPiece, resteAMettreAuCoffre,
} from '../src/shared/factures-de-la-maison-pur';
import type { Invoice } from '../src/shared/finance';

const AUJ = '2026-12-02';
const B = 'maison';
let n = 0;
let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n += 1;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};
const F = (x: number) => `${x.toLocaleString('fr-FR').replace(/\s/g, ' ')} F`;
const versement = (xof: number, method: string, date: string) => ({ id: `p-${method}-${xof}-${date}`, amountXof: xof, method, date });
const piece = (id: string, total: number, x: Partial<Invoice> = {}): Invoice => ({
  id, branchId: B, kind: 'facture', number: `F-${id}`, clientId: `cl-${id}`, date: AUJ, status: 'envoyée', globalDiscountPct: 0, theme: 'Aube',
  lines: [{ id: 'l1', qty: 1, label: 'Rituel', unitXof: total, discountPct: 0 }], payments: [], ...x,
} as Invoice);

/* ══ 1. LES MOTS ═════════════════════════════════════════════════════ */
dit('l etat se dit accorde a la piece', ['Envoyée', 'Envoyé', 'Accepté', 'Payée', 'Refusé', 'Estimé', 'Brouillon'],
  [etatDit('facture', 'envoyée'), etatDit('devis', 'envoyée'), etatDit('devis', 'acceptée'), etatDit('facture', 'payée'), etatDit('devis', 'refusée'), etatDit('devis', 'estimé'), etatDit('facture', 'brouillon')]);
dit('jamais « Walk-in » a l ecran', [CLIENTE_DE_PASSAGE, CLIENTE_DE_PASSAGE, 'Gbèmisola', undefined],
  [nomDePassage('Walk-in'), nomDePassage('walkin'), nomDePassage('Gbèmisola'), nomDePassage(undefined)]);
dit('le nom court d une prestation : ce qui suit son dernier point median', ['La Reprise Longue Durée', 'Bonnet en Soie L'],
  [nomCourt('SÍNSIN™ Signature · La Reprise Longue Durée'), nomCourt('Bonnet en Soie L')]);
{
  const l = (label: string, qty = 1) => ({ label, qty });
  const clair = (x: { label: string }) => (x.label.includes('Reprise') ? 'reprise des racines' : x.label.includes('Souffle') ? 'Le Souffle' : undefined);
  dit('ce qu elle a pris : le nom court, ses mots en clair, le nombre ; au-dela de trois, « et N autres »', [
    'La Reprise (reprise des racines) + Le Souffle + Bonnet ×2',
    'La Reprise (reprise des racines) + Le Souffle et 2 autres',
    'Aucune prestation',
  ], [
    quoiDeLaPiece([l('SÍNSIN™ Essentiel · La Reprise'), l('KLƆKLƆ™ Essentiel · Le Souffle'), l('Bonnet', 2)], clair),
    quoiDeLaPiece([l('SÍNSIN™ Essentiel · La Reprise'), l('KLƆKLƆ™ Essentiel · Le Souffle'), l('Bonnet'), l('Huile')], clair),
    quoiDeLaPiece([], clair),
  ]);
}
dit('le jour decale passe les mois et les annees', ['2026-11-03', '2027-01-01', '2026-12-02'],
  [jourDecale(AUJ, -29), jourDecale('2026-12-31', 1), jourDecale(AUJ, 0)]);

/* ══ 2. L'ÉTAT D'UNE FACTURE ═════════════════════════════════════════ */
{
  const cas: [string, Invoice][] = [
    ['brouillon', piece('a', 10000, { status: 'brouillon' })],
    ['a zero', piece('b', 0, {})],
    ['reglee en especes', piece('c', 10000, { status: 'payée', payments: [versement(10000, 'Espèces', AUJ)] })],
    ['reglee en deux fois', piece('d', 15000, { status: 'payée', payments: [versement(10000, 'Espèces', '2026-11-27'), versement(5000, 'KkiaPay', '2026-11-29')] })],
    ['rien recu', piece('e', 15000, {})],
    ['reste', piece('f', 25000, { payments: [versement(10000, 'MTN MoMo', '2026-10-30')] })],
    ['payee d avant le journal', piece('g', 8000, { status: 'payée', payments: undefined, payment: 'Chèque' })],
  ];
  dit('l etat en mots, le bouton et le ton de chaque facture', [
    ['brouillon', 'a-finir', 'Brouillon · pas envoyée', 'Finir', 'neutre'],
    ['a zero', 'reglee', 'Soldée · rien à encaisser', 'Voir', 'assez'],
    ['reglee en especes', 'reglee', 'Réglée · Espèces', 'Voir', 'assez'],
    ['reglee en deux fois', 'reglee', 'Réglée · 2 versements', 'Voir', 'assez'],
    ['rien recu', 'a-regler', 'Rien reçu · 15 000 F', 'Faire régler', 'rupture'],
    ['reste', 'a-regler', 'Reste 15 000 F', 'Faire régler', 'bientot'],
    ['payee d avant le journal', 'reglee', 'Réglée · Chèque', 'Voir', 'assez'],
  ], cas.map(([nom, p]) => { const e = etatDeLaFacture(p, F); return [nom, e.rang, e.mot, e.bouton, e.ton]; }));
  dit('le jour du reglement : le dernier versement, sinon la piece', ['2026-11-29', AUJ], [jourDuReglement(cas[3][1]), jourDuReglement(cas[4][1])]);
}

/* ══ 3. LES TROIS CHIFFRES ═══════════════════════════════════════════ */
{
  const pieces: Invoice[] = [
    piece('r1', 20000, { date: '2026-08-14', clientId: 'cl-x' }),
    piece('r2', 25000, { date: '2026-11-28', clientId: 'cl-x', payments: [versement(10000, 'Espèces', '2026-11-28')] }),
    piece('r3', 8000, { date: '2026-11-30', clientId: 'cl-y' }),
    piece('br', 5000, { status: 'brouillon', clientId: 'cl-z' }),
    piece('zero', 0, { clientId: 'cl-z' }),
    piece('dv', 90000, { kind: 'devis', clientId: 'cl-z' }),
    /* Une facture d'octobre réglée en novembre : son argent compte en novembre. */
    piece('oct', 30000, { date: '2026-10-20', status: 'payée', payments: [versement(30000, 'MTN MoMo', '2026-11-10')] }),
    piece('ok', 12000, { date: AUJ, status: 'payée', payments: [versement(12000, 'Espèces', AUJ)] }),
    /* Hors de la fenêtre des trente jours : la veille de son premier jour, et demain. */
    piece('vieux', 7000, { date: '2026-11-02', status: 'payée', payments: [versement(7000, 'Espèces', '2026-11-02')] }),
    piece('futur', 4000, { date: AUJ, status: 'payée', payments: [versement(4000, 'Espèces', '2026-12-03')] }),
  ];
  const k = chiffresDesFactures(pieces, AUJ);
  dit('pas soldees : le reste des factures envoyees, ni brouillon, ni piece a zero, ni devis ; une cliente comptee une fois',
    [43000, 3, 2], [k.pasSoldeesXof, k.pasSoldees, k.clientes]);
  dit('les 30 derniers jours : versement par versement, a leur jour ; dont especes ; les factures touchees',
    [52000, 22000, 3], [k.encaisseXof, k.especesXof, k.pieces]);
}

/* ══ 4. LES GROUPES DE L'ACCUEIL ══════════════════════════════════════ */
{
  const pieces: Invoice[] = [
    piece('a2', 10000, { date: '2026-11-20' }),
    piece('a1', 10000, { date: '2026-08-01' }),
    piece('f1', 10000, { status: 'brouillon', date: '2026-11-30' }),
    piece('g1', 10000, { status: 'payée', date: '2026-11-25', payments: [versement(10000, 'Espèces', '2026-11-30')] }),
    piece('g2', 10000, { status: 'payée', date: '2026-12-01', payments: [versement(10000, 'Espèces', AUJ)] }),
    piece('g3', 10000, { status: 'payée', date: '2026-11-15', payments: [versement(10000, 'Espèces', '2026-11-15')] }),
    piece('g4', 10000, { status: 'payée', date: '2026-09-01', payments: [versement(10000, 'Espèces', '2026-09-01')] }),
    piece('dv', 10000, { kind: 'devis' }),
  ];
  const g = groupesDesFactures(pieces, AUJ);
  dit('a regler la plus ancienne d abord ; a finir ; reglees des sept derniers jours, la plus recente d abord ; les autres du mois comptees',
    [['a1', 'a2'], ['f1'], ['g2', 'g1'], 1], [g.aRegler.map((x) => x.id), g.aFinir.map((x) => x.id), g.reglees.map((x) => x.id), g.autresReglees]);
  const t = groupesDesFactures(pieces, AUJ, { tout: true });
  dit('une recherche ouvre toutes les reglees', ['g2', 'g1', 'g3', 'g4'], t.reglees.map((x) => x.id));
}

/* ══ 5. LES MOIS D'AVANT ══════════════════════════════════════════════ */
dit('chaque mois : ses factures a leur date, l encaisse a la date des versements', [
  { cle: '2026-11', pieces: 1, encaisseXof: 30000 },
  { cle: '2026-10', pieces: 1, encaisseXof: 10000 },
], moisDesFactures([
  piece('o', 40000, { date: '2026-10-20', payments: [versement(10000, 'Espèces', '2026-10-20'), versement(30000, 'Espèces', '2026-11-05')] }),
  piece('n', 5000, { date: '2026-11-12' }),
  piece('d', 5000, { kind: 'devis', date: '2026-11-12' }),
]));

/* ══ 6. LES DEVIS ═════════════════════════════════════════════════════ */
{
  const d = (id: string, x: Partial<Invoice>) => piece(id, 50000, { kind: 'devis', ...x });
  const cas: [string, Invoice, Parameters<typeof etatDuDevis>[1]][] = [
    ['brouillon', d('b', { status: 'brouillon' }), { seanceAPoser: false }],
    ['estime', d('e', { status: 'estimé' }), { seanceAPoser: false }],
    ['a valider maison', d('m', { status: 'à valider', aValiderPar: 'maison' }), { seanceAPoser: false }],
    ['a valider cliente', d('c', { status: 'à valider', aValiderPar: 'cliente' }), { seanceAPoser: false }],
    ['envoye', d('v', { status: 'envoyée' }), { seanceAPoser: false }],
    ['envoye sans reponse', d('s', { status: 'envoyée' }), { seanceAPoser: false, relanceDepuis: '26 nov. 2026' }],
    ['accepte, seance a poser', d('a', { status: 'acceptée' }), { seanceAPoser: true }],
    ['confirme, seance posee', d('k', { status: 'confirmé' }), { seanceAPoser: false, seanceDite: '9 déc. 2026 à 10:00' }],
    ['refuse', d('r', { status: 'refusée' }), { seanceAPoser: false }],
    ['commande de la boutique', { ...d('q', { status: 'brouillon' }), boutique: { etat: 'prete' } } as Invoice, { seanceAPoser: false }],
  ];
  const etats = cas.map(([, x, o]) => etatDuDevis(x, o));
  dit('le devis : son groupe, son mot et son bouton', [
    ['maison', 'Brouillon · à finir', 'Finir'],
    ['maison', 'Estimé · à finir', 'Finir'],
    ['maison', 'À valider par la Maison', 'Relire'],
    ['elle', 'Chez elle · à valider', 'Voir'],
    ['elle', 'Envoyé · sa réponse attendue', 'Voir'],
    ['elle', 'Envoyé · sans réponse depuis le 26 nov. 2026', 'Relancer'],
    ['maison', 'Accepté · séance à planifier', 'Planifier la séance'],
    ['faits', 'Confirmé · séance le 9 déc. 2026 à 10:00', 'Voir'],
    ['faits', 'Refusé', 'Voir'],
    ['boutique', 'Prête', 'Voir'],
  ], etats.map((e) => [e.rang, e.mot, e.bouton]));
  dit('les trois chiffres des devis : a finir, sans reponse, a planifier (jamais une commande)', { aFinir: 3, sansReponse: 3, aPlanifier: 1 },
    chiffresDesDevis(cas.map(([, x], i) => ({ d: x, e: etats[i] }))));
}

/* ══ 7. LE COFFRE ═════════════════════════════════════════════════════ */
{
  const m = (x: Partial<{ branchId: string; kind: string; amountXof: number; note: string; flechage: true }>) => ({ branchId: B, kind: 'depot', amountXof: 0, ...x });
  const coffre = [
    m({ amountXof: 15000, note: 'Facture F-0761' }),
    m({ amountXof: 5000, note: 'Facture F-0761' }),
    m({ amountXof: 9000, note: 'Facture F-0761', branchId: 'autre' }),
    m({ amountXof: 4000, note: 'Facture F-0761', kind: 'retrait' }),
    m({ amountXof: 3000, note: 'Facture F-0761', flechage: true }),
    m({ amountXof: 7000, note: 'Facture F-07610' }),
  ];
  dit('deja au coffre pour CETTE facture, dans cette maison, en depots seulement', 20000, dejaAuCoffre(coffre, B, 'F-0761'));
  dit('ce qui peut encore y aller : jamais deux fois la meme somme, jamais negatif', [5000, 0, 25000], [
    resteAMettreAuCoffre(25000, 20000), resteAMettreAuCoffre(15000, 20000), resteAMettreAuCoffre(25000, 0),
  ]);
}

console.log(`\n${n - ko}/${n} contrôles tiennent.`);
if (ko) { console.log(`${ko} ECHEC(S).`); process.exit(1); }
