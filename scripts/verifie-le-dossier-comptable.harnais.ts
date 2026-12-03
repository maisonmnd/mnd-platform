/* LE DOSSIER COMPTABLE, ÉPROUVÉ — `node scripts/verifie-le-dossier-comptable.mjs`.

   3 décembre 2026, audit du Trône B14 (validé par Yéman). La règle
   (src/shared/dossier-comptable-pur.ts) sur un mois inventé de bout en bout :
   factures, rituel sans pièce, formation, abonnement, dépenses (comptant,
   fournisseur, salaire, avance, hors Maison, récurrente, avancée), avoirs,
   prêts, coffre, transferts, hors activité, paie. Puis l'écran (Synthèse),
   le réglage, le PDF et la feuille. Aucun nom réel, aucun numéro : des
   personnes A, B, C. Sortie ASCII : la console de Windows. */
import {
  ATTENTE_DITE, COMPTE, COMPTE_DU_COFFRE, MARQUE_UTF8, PLAFOND_DU_PAQUET_OCTETS, SEPARATEUR,
  celluleCsv, compteDeLaCategorie, compteValide, comptesDesCaisses, csvDeLaBalance, csvDesCorrespondances, csvDesPieces, csvDuJournal,
  dateFr, dossierDuMois, intituleDuCompte, journalDuCompte, nomDuFichierDePiece, racineDeLaCaisse, repartisLesPieces, syntheseDuDossier,
  tableDeCorrespondance,
  type CaisseLue, type DepenseLue, type DonneesDuDossier, type DossierDuMois, type ReglagesDuDossierComptable, type RunLu,
} from '../src/shared/dossier-comptable-pur';
import { encaisseDuMois, type RdvDesChiffres } from '../src/shared/chiffres-du-mois-pur';
import type { CoffreMovement, CreditMovement, Invoice, InvoiceLine, MouvementHorsActivite, TransfertCaisse } from '../src/shared/finance';
import type { Pret } from '../src/shared/foyer';
import type { Remboursement } from '../src/shared/avances';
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
const lit = (f: string) => readFileSync(f, 'utf8');
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* ══ LE MOIS INVENTÉ ══════════════════════════════════════════════════════ */
const BR = 'br-essai';
const MOIS = '2026-11';
const AUJOURDHUI = '2026-12-03';

const caisse = (id: string, name: string, o: Partial<CaisseLue> = {}): CaisseLue => ({ id, branchId: BR, name, sub: '', ...o } as CaisseLue);
const CAISSES: CaisseLue[] = [
  caisse('cb-especes', 'Espèces', { sub: 'Espèces du comptoir', role: 'terrasse' }),
  caisse('cb-momopay', 'MTN MoMoPay', { sub: 'MTN MoMoPay · code 909099', role: 'terrasse' }),
  caisse('cb-kkiapay', 'KkiaPay'),
  caisse('cb-carte', 'Carte', { sub: 'Paiements par carte, avant le versement de la banque', role: 'banque' }),
  caisse('cb-cheques', 'Chèque', { sub: 'Chèques encaissés, pas encore portés à la banque', role: 'banque' }),
  caisse('cb-banque', 'La Banque', { sub: 'Compte de la société', role: 'banque' }),
  caisse('cb-eur', 'Tiroir EUR', { currency: 'EUR' }),
  caisse('cb-foyer', 'Caisse du foyer', { sub: 'Hors activité', role: 'foyer', horsBilan: true }),
  caisse('cb-autres', 'Autres', { sub: 'Wave, Moov, virement, PayPal et les autres moyens', role: 'terrasse' }),
  caisse('cb-mois', 'Caisse du mois', { sub: 'Dépenses courantes', role: 'mois' }),
  caisse('cb-usd', 'Banque Nord', { currency: 'USD' }),
  caisse('cb-courses', 'Courses', { porteur: 'Personne C' }),
  caisse('cb-collecte', 'MTN Collection', { sub: 'Règlements par MTN, compte de collecte' }),
  { ...caisse('cb-ailleurs', 'Espèces'), branchId: 'br-autre' },
];

const ligne = (label: string, unitXof: number, o: Partial<InvoiceLine> = {}): InvoiceLine => ({ id: `l-${label}`, label, qty: 1, unitXof, discountPct: 0, ...o });
const facture = (id: string, number: string, date: string, status: Invoice['status'], lines: InvoiceLine[], o: Partial<Invoice> = {}): Invoice =>
  ({ id, branchId: BR, kind: 'facture', number, clientId: 'cl-a', date, lines, globalDiscountPct: 0, theme: 'Rose', status, ...o } as Invoice);
const PIECES: Invoice[] = [
  facture('f1', 'MND-0901', '2026-11-05', 'payée', [ligne('Rituel', 40000), ligne('Huile', 10000, { produitId: 'p1' })], {
    globalDiscountXof: 5000, apptId: 'rdv-2',
    payments: [
      { id: 'v1', date: '2026-11-05', amountXof: 30000, method: 'Espèces', cashbox: 'Espèces' },
      { id: 'v2', date: '2026-11-06', amountXof: 15000, method: 'MTN MoMo', cashbox: 'MTN MoMoPay' },
    ],
  }),
  facture('f2', 'MND-0902', '2026-11-10', 'envoyée', [ligne('Rituel', 60000), ligne('Frais de carte', 2400, { frais: 'carte' })], {
    payments: [
      { id: 'v3', date: '2026-11-10', amountXof: 20000, method: 'Avoir' },
      { id: 'v4', date: '2026-11-10', amountXof: 10000, method: 'Acompte' },
      { id: 'v5', date: '2026-11-12', amountXof: 25000, method: 'Carte', cashbox: 'Carte' },
    ],
  }),
  facture('f3', 'MND-0850', '2026-10-28', 'payée', [ligne('Rituel', 30000)], { payments: [{ id: 'v6', date: '2026-11-02', amountXof: 30000, method: 'KkiaPay', cashbox: 'KkiaPay' }] }),
  facture('f4', 'MND-0903', '2026-11-15', 'brouillon', [ligne('Rituel', 10000)]),
  facture('f5', 'MND-0904', '2026-11-20', 'payée', [ligne('Rituel', 8000)], { payments: [{ id: 'v7', date: '2026-11-20', amountXof: 8000, method: 'MTN MoMo', cashbox: 'Ancienne caisse MoMo' }] }),
  { ...facture('f6', 'MND-0999', '2026-11-20', 'payée', [ligne('Rituel', 99000)], { payments: [{ id: 'v8', date: '2026-11-20', amountXof: 99000, method: 'Espèces', cashbox: 'Espèces' }] }), branchId: 'br-autre' },
  facture('f7', 'MND-0905', '2026-11-22', 'payée', [ligne('Rituel', 12000)], { payments: [{ id: 'v9', date: '2026-11-22', amountXof: 12000, method: 'Espèces', cashbox: 'Caisse du foyer' }] }),
];

type Rdv = RdvDesChiffres & { net: number; du: number };
const rdv = (id: string, date: string, status: string, net: number, du: number, o: Partial<Rdv> = {}): Rdv => ({ id, clientId: 'cl-b', branchId: BR, date, status, net, du, ...o });
const RDVS: Rdv[] = [
  rdv('rdv-1', '2026-11-08', 'honoré', 20000, 5000),
  rdv('rdv-2', '2026-11-09', 'honoré', 45000, 0),
  rdv('rdv-3', '2026-11-11', 'honoré', 30000, 30000, { coveredBySub: true }),
  rdv('rdv-4', '2026-11-12', 'annulé', 30000, 30000),
];

type Dep = DepenseLue & { items?: { amountXof: number }[] };
const dep = (id: string, date: string, category: string, amountXof: number, cashbox: string, o: Partial<Dep> = {}): Dep =>
  ({ id, branchId: BR, label: o.label ?? `Dépense ${id}`, date, category, amountXof, cashbox, ...o });
const PHOTO = (chemin: string, type = 'image/jpeg', taille = 300000) => ({ chemin, nom: chemin.split('/').pop() ?? 'x', type, taille });
const DEPENSES: Dep[] = [
  dep('e1', '2026-11-01', 'Local', 150000, 'La Banque', { subcategory: 'Loyer', label: 'Loyer de novembre' }),
  dep('e2', '2026-11-03', 'Matières premières', 20000, 'Espèces', { fournisseur: 'Marché A', fichier: PHOTO(`${BR}/depense/recu-e2.jpg`), photos: [PHOTO(`${BR}/achats/bon-e2.png`, 'image/png')] }),
  dep('e3', '2026-11-30', 'Salaires', 80000, '', { label: 'Salaire · Personne A, novembre 2026' }),
  dep('e4', '2026-11-14', 'Salaires', 10000, 'Espèces', { subcategory: 'Avance sur salaire', label: 'Avance sur salaire · Personne B' }),
  dep('e5', '2026-11-16', 'Divers', 7000, 'Espèces', { horsMaison: true, label: 'Achat de la famille' }),
  dep('e6', '2026-09-10', 'Équipement', 27000, 'Espèces', { recurring: 'mensuel', label: 'Location du matériel' }),
  dep('e7', '2026-11-18', 'Divers', 5000, 'Espèces', { label: '=Imprévu' }),
  dep('e8', '2026-11-19', 'Logistique', 3000, 'Espèces', { subcategory: 'Transport équipe', avancee: true, porteur: 'Personne C' }),
  dep('e9', '2026-11-19', 'Local', 9999, 'Espèces', { stopped: true }),
  dep('e11', '2026-11-21', 'Ma catégorie neuve', 4000, 'Espèces'),
  dep('e12', '2026-11-22', 'Local', 2000, 'Courses', { subcategory: 'Entretien des lieux' }),
  { ...dep('e13', '2026-11-22', 'Local', 77000, 'Espèces'), branchId: 'br-autre' },
];
const REGLES = {
  occurrences: (e: Dep, mk: string) => {
    const debut = e.date.slice(0, 7);
    if (!e.recurring || e.stopped || e.paused) return debut === mk ? 1 : 0;
    return debut <= mk ? 1 : 0;
  },
  total: (e: Dep) => (e.items?.length ? e.items.reduce((s, it) => s + it.amountXof, 0) : e.amountXof),
  estUneCharge: (e: Dep) => !e.horsMaison,
};

const REMBOURSEMENTS: Remboursement[] = [{ id: 'r1', branchId: BR, porteur: 'Personne C', date: '2026-11-25', amountXof: 3000, cashbox: 'Espèces' }];
const COFFRE = [{ id: 'k1', branchId: BR, kind: 'depot', amountXof: 40000, date: '2026-11-26', cashbox: 'Espèces' }] as CoffreMovement[];
const AVOIRS = [
  { id: 'a1', branchId: BR, holderType: 'client', holderId: 'cl-a', kind: 'depot', amountXof: 25000, date: '2026-11-04', cashbox: 'MTN MoMoPay' },
  { id: 'a2', branchId: BR, holderType: 'carte', holderId: 'carte-1', kind: 'depot', amountXof: 15000, date: '2026-11-05', cashbox: 'KkiaPay' },
  { id: 'a3', branchId: BR, holderType: 'client', holderId: 'cl-a', kind: 'usage', amountXof: 20000, date: '2026-11-10' },
  { id: 'a4', branchId: BR, holderType: 'client', holderId: 'cl-a', kind: 'remboursement', amountXof: 5000, date: '2026-11-27', cashbox: 'Espèces' },
] as CreditMovement[];
const PRETS = [
  { id: 'p1', branchId: BR, date: '2026-11-07', type: 'pret', associe: 'Personne B', motif: 'urgence', amountXof: 30000, genre: 'equipe', cashbox: 'Espèces' },
  { id: 'p2', branchId: BR, date: '2026-11-28', type: 'remboursement', associe: 'Personne B', motif: 'retenue', amountXof: 10000, genre: 'equipe' },
  { id: 'p3', branchId: BR, date: '2026-11-09', type: 'pret', associe: 'Personne D', motif: 'dépannage', amountXof: 5000, genre: 'tiers', cashbox: 'Espèces' },
] as Pret[];
const TRANSFERTS = [
  { id: 't1', branchId: BR, date: '2026-11-15', de: 'Espèces', vers: 'La Banque', amountXof: 100000, fichier: PHOTO(`${BR}/caisse/bordereau.pdf`, 'application/pdf', 120000) },
  { id: 't2', branchId: BR, date: '2026-11-16', de: '', vers: 'Espèces', amountXof: 20000 },
  { id: 't3', branchId: BR, date: '2026-11-17', de: 'Tiroir EUR', vers: 'Espèces', amountXof: 50, recuXof: 32798 },
  { id: 't4', branchId: BR, date: '2026-11-17', de: 'Tiroir EUR', vers: 'Banque Nord', amountXof: 20, recuXof: 23 },
] as TransfertCaisse[];
const HORS = [
  { id: 'h1', branchId: BR, date: '2026-11-02', motif: 'Apport du souverain', label: 'Personne A', amountXof: 200000, cashbox: 'La Banque' },
  { id: 'h2', branchId: BR, date: '2026-11-20', sens: 'sortie', motif: 'Prélèvement de l’associé', label: 'Personne A', amountXof: 15000, cashbox: 'Espèces' },
  { id: 'h3', branchId: BR, date: '2026-11-21', motif: 'Frais MTN gardés', label: 'Frais MTN gardés', amountXof: 400, cashbox: 'MTN Collection' },
  { id: 'h4', branchId: BR, date: '2026-11-23', sens: 'sortie', motif: 'Pourboires remis à l’équipe', label: 'Novembre', amountXof: 6000, cashbox: 'Espèces' },
  { id: 'h5', branchId: BR, date: '2026-11-24', sens: 'sortie', motif: 'À régulariser', label: 'Écart', amountXof: 1000, cashbox: 'Espèces' },
] as MouvementHorsActivite[];
const PAIE: RunLu[] = [
  { id: 'run-1', period: MOIS, status: 'paye', lignes: [
    { calcule: { cnssSalariale: 3600, cnssPatronale: 17400, its: 4000 }, retenu: { cnssSalariale: 0, its: 0 } },
    { calcule: { cnssSalariale: 1800, cnssPatronale: 8700, its: 0 }, retenu: { cnssSalariale: 1800, its: 0 } },
    { prestataire: true, calcule: { cnssSalariale: 1000, cnssPatronale: 1000, its: 1000 }, retenu: { cnssSalariale: 0, its: 0 } },
  ] },
  { id: 'run-oct', period: '2026-10', status: 'paye', lignes: [{ calcule: { cnssSalariale: 9, cnssPatronale: 9, its: 9 }, retenu: { cnssSalariale: 0, its: 0 } }] },
  { id: 'run-brouillon', period: MOIS, status: 'brouillon', lignes: [{ calcule: { cnssSalariale: 7, cnssPatronale: 7, its: 7 }, retenu: { cnssSalariale: 0, its: 0 } }] },
];
/* CE QUE LE TRÔNE DIT DE CHAQUE TIROIR, compté à la main sur les règles du
   relevé (tiroirs.tsx), indépendamment de la règle du dossier. */
const TIROIRS = [
  { caisse: 'Espèces', mouvement: 30000 + 20000 + 32798 - 20000 - 10000 - 7000 - 5000 - 4000 - 3000 - 40000 - 5000 - 30000 - 5000 - 100000 - 15000 - 6000 - 1000 },
  { caisse: 'MTN MoMoPay', mouvement: 15000 + 25000 },
  { caisse: 'KkiaPay', mouvement: 30000 + 15000 },
  { caisse: 'Carte', mouvement: 25000 },
  { caisse: 'Chèque', mouvement: 0 },
  { caisse: 'La Banque', mouvement: -150000 + 100000 + 200000 },
  { caisse: 'Caisse du foyer', mouvement: 12000 },
  { caisse: 'Autres', mouvement: 0 },
  { caisse: 'Caisse du mois', mouvement: 0 },
  { caisse: 'Courses', mouvement: -2000 },
  { caisse: 'MTN Collection', mouvement: 400 },
];

type Porteur = { id?: string; payments?: { date: string; amountXof: number }[] };
const donnees = (reglages?: ReglagesDuDossierComptable, o: Partial<DonneesDuDossier<Rdv, Porteur, Dep>> = {}): DonneesDuDossier<Rdv, Porteur, Dep> => ({
  branchId: BR, mois: MOIS, aujourdhui: AUJOURDHUI, deviseDeLaMaison: 'XOF',
  chiffres: {
    branchId: BR, rdvs: RDVS, pieces: PIECES,
    apprenants: [{ payments: [{ date: '15/11/2026', amountXof: 50000 }] }],
    abonnes: [{ id: 'ab-2', payments: [{ date: '2026-11-18', amountXof: 0 }, { date: '2026-11-19', amountXof: 35000 }] }],
    prix: { netDe: (a) => a.net, duDe: (a) => a.du },
  },
  caisses: CAISSES, depenses: DEPENSES, reglesDesDepenses: REGLES,
  transferts: TRANSFERTS, coffre: COFFRE, avoirs: AVOIRS, prets: PRETS, horsActivite: HORS, remboursements: REMBOURSEMENTS, paie: PAIE,
  categories: [{ name: 'Local', subs: ['Loyer', 'Énergie'] }, { name: 'Divers', subs: ['Imprévu', 'Formation externe'] }],
  ...(reglages ? { reglages } : {}),
  tiroirs: TIROIRS,
  ...o,
});

const solde = (d: DossierDuMois, compte: string) => {
  const b = d.balance.find((x) => x.compte === compte);
  return b ? [b.debit, b.credit] : [0, 0];
};
const controle = (d: DossierDuMois, cle: string) => d.controles.find((c) => c.cle === cle)?.ok;

/* ══ 1. LE PLAN ET LA CORRESPONDANCE ══════════════════════════════════════ */
dit('les caisses : especes 5711, MoMo 552, KkiaPay 585, carte 515, cheque 513, banque 5211, tiroir en devise 5712, foyer et hors bilan 471, Autres 471, banque en devise 5215, argent confie 581',
  ['5711', '552', '585', '515', '513', '5211', '5712', '471', '471', '5711', '5215', '581', '552'],
  CAISSES.slice(0, 13).map((c) => racineDeLaCaisse(c, 'XOF')));
dit('une caisse hors bilan quelconque va en 471 ; FedaPay 585 ; Moov et Wave 552', ['471', '585', '552', '552'],
  [racineDeLaCaisse({ name: 'Ecobank perso', horsBilan: true } as CaisseLue, 'XOF'), racineDeLaCaisse({ name: 'FedaPay' } as CaisseLue, 'XOF'),
    racineDeLaCaisse({ name: 'Moov' } as CaisseLue, 'XOF'), racineDeLaCaisse({ name: 'Wave Maison' } as CaisseLue, 'XOF')]);
const lesComptes = comptesDesCaisses(CAISSES, BR, 'XOF');
dit('les comptes des caisses : la racine et un rang a deux chiffres dans l ordre de naissance ; 471 sans rang ; l autre branche ignoree',
  ['571101', '552001', '585001', '515001', '513001', '521101', '571201', '471', '471', '571102', '521501', '581001', '552002', 13],
  [...lesComptes.map((c) => c.compte), lesComptes.length]);
dit('la direction pose un autre numero sur une caisse ; un numero invalide est ignore',
  ['5521', '552001'],
  [comptesDesCaisses(CAISSES, BR, 'XOF', { comptes: { 'caisse:cb-autres': '5521' } }).find((c) => c.caisse.id === 'cb-autres')?.compte,
    comptesDesCaisses(CAISSES, BR, 'XOF', { comptes: { 'caisse:cb-momopay': '9abc' } }).find((c) => c.caisse.id === 'cb-momopay')?.compte]);
dit('les categories : Local 622, Loyer 6222, Energie 605, Matieres premieres 602, Salaires 661, Avance sur salaire 421, Equipement 6056, Divers 471, inconnue 471, sans categorie 471',
  ['622', '6222', '605', '602', '661', '421', '6056', '471', '471', '471', '627', '633', '671'],
  [compteDeLaCategorie('Local', undefined).compte, compteDeLaCategorie('Local', 'Loyer').compte, compteDeLaCategorie('Local', 'Énergie').compte,
    compteDeLaCategorie('Matières premières', undefined).compte, compteDeLaCategorie('Salaires', undefined).compte,
    compteDeLaCategorie('Salaires', 'Avance sur salaire').compte, compteDeLaCategorie('Équipement', undefined).compte,
    compteDeLaCategorie('Divers', undefined).compte, compteDeLaCategorie('Ma catégorie neuve', undefined).compte, compteDeLaCategorie(undefined, undefined).compte,
    compteDeLaCategorie('Divers', 'Cadeaux clientes').compte, compteDeLaCategorie('Divers', 'Formation externe').compte,
    compteDeLaCategorie('Frais bancaires', 'Intérêts d’emprunt').compte]);
dit('la direction corrige une categorie, puis une sous-categorie ; un numero invalide ne passe pas',
  ['658', '6056', '6222'],
  [compteDeLaCategorie('Divers', 'Imprévu', { comptes: { 'categorie:divers': '658' } }).compte,
    compteDeLaCategorie('Local', 'Loyer', { comptes: { 'categorie:local/loyer': '6056', 'categorie:local': '622' } }).compte,
    compteDeLaCategorie('Local', 'Loyer', { comptes: { 'categorie:local/loyer': 'loyer' } }).compte]);
dit('un numero de compte valide : 2 a 8 chiffres, classe 1 a 8', [true, true, false, false, false, false],
  [compteValide('471'), compteValide('57110101'), compteValide('9'), compteValide('971'), compteValide('abc'), compteValide('571101011')]);
dit('les intitules : le plan, sinon sa racine', ['Clients', 'Caisse, en monnaie nationale · Espèces', 'Banques, en monnaie nationale', 'Compte choisi par la direction'],
  [intituleDuCompte('411'), intituleDuCompte('571101', 'Espèces'), intituleDuCompte('521199'), intituleDuCompte('9')]);
dit('les journaux de tresorerie : caisses CA, banques et valeurs BQ, monnaie electronique MM, le reste OD', ['CA', 'CA', 'BQ', 'BQ', 'MM', 'MM', 'OD'],
  ['571101', '581001', '521101', '515001', '552001', '585001', '471'].map(journalDuCompte));

/* ══ 2. LE DOSSIER DU MOIS, COTISATIONS ÉTEINTES ══════════════════════════ */
const d = dossierDuMois(donnees());
dit('le journal est equilibre et chaque ecriture aussi', [true, true, true],
  [d.totalDebit === d.totalCredit && d.totalDebit > 0, d.ecritures.every((e) => e.lignes.reduce((s, l) => s + l.debit - l.credit, 0) === 0), controle(d, 'equilibre') && controle(d, 'ecritures')]);
dit('le mois clos va du 1er au 30, pas en cours', ['2026-11-01', '2026-11-30', false], [d.du, d.au, d.enCours]);
dit('chaque mouvement de caisse a sa contrepartie : chaque ecriture qui touche un tiroir porte un autre compte', [true, true],
  [controle(d, 'contreparties'), d.ecritures.filter((e) => e.lignes.some((l) => l.caisse)).every((e) => e.lignes.some((l) => !l.caisse) || new Set(e.lignes.map((l) => l.compte)).size > 1)]);
dit('les caisses du Trone concordent, une par une, au franc pres', true, controle(d, 'caisses'));
const faux = dossierDuMois(donnees(undefined, { tiroirs: TIROIRS.map((t) => (t.caisse === 'Carte' ? { ...t, mouvement: 24000 } : t)) }));
dit('un tiroir qui ne dit pas la meme chose fait crier le controle, et le nomme', [false, true],
  [controle(faux, 'caisses'), (faux.controles.find((c) => c.cle === 'caisses')?.detail ?? []).some((x) => x.startsWith('Carte'))]);
dit('l encaisse est celui du tableau de bord (A10), au franc pres', [250000, 250000, true],
  [d.encaisse.tableau, d.encaisse.journal, controle(d, 'encaisse')]);
dit('le tableau de bord le dit aussi par sa propre porte', 250000, encaisseDuMois(donnees().chiffres, MOIS));
dit('l encaisse par sorte : caisse, avoir, acompte, rituel sans piece, formation, abonnement, caisse inconnue, caisse sans compte',
  { caisse: 100000, avoir: 20000, acompte: 10000, 'rituel-sans-piece': 15000, formation: 50000, abonnement: 35000, 'caisse-inconnue': 8000, 'caisse-sans-compte': 12000 },
  Object.fromEntries(['caisse', 'avoir', 'acompte', 'rituel-sans-piece', 'formation', 'abonnement', 'caisse-inconnue', 'caisse-sans-compte'].map((k) => [k, d.encaisse.parSorte[k]])));
dit('les depenses sont celles du Trone : classe 6, avances en 421, categories sans compte en 471', [301000, 282000, 10000, 9000, 0, true],
  [d.depenses.trone, d.depenses.classe6, d.depenses.avances, d.depenses.attente, d.depenses.autres, controle(d, 'depenses')]);
/* L'abonnement que sa facture porte déjà : A10 le compte deux fois (la
   facture, et la fiche de l'abonnée), le journal une seule. */
const base = donnees();
const avecAbonnement = dossierDuMois(donnees(undefined, {
  chiffres: {
    ...base.chiffres,
    pieces: [...PIECES, facture('f8', 'MND-0906', '2026-11-07', 'payée', [ligne('Formule', 40000)], { subId: 'ab-1', payments: [{ id: 'v10', date: '2026-11-07', amountXof: 40000, method: 'Espèces', cashbox: 'Espèces' }] })],
    abonnes: [{ id: 'ab-1', payments: [{ date: '2026-11-07', amountXof: 40000 }] }, ...base.chiffres.abonnes],
  },
  tiroirs: TIROIRS.map((t) => (t.caisse === 'Espèces' ? { ...t, mouvement: t.mouvement + 40000 } : t)),
}));
dit('le reglement d abonnement que sa facture porte deja : une fois au journal, le controle le rapproche et le dit', [330000, 290000, 40000, true, true, [0, 261000]],
  [avecAbonnement.encaisse.tableau, avecAbonnement.encaisse.journal, avecAbonnement.encaisse.doublonsDAbonnement, controle(avecAbonnement, 'encaisse'),
    (avecAbonnement.controles.find((c) => c.cle === 'encaisse')?.dit ?? '').includes('comptés deux fois'), solde(avecAbonnement, '706')]);
const enAttente = dossierDuMois(donnees(undefined, { depensesEnAttente: { nombre: 2, xof: 395942 } }));
dit('les depenses qui attendent un oui sont hors du dossier, et la synthese le dit', [301000, true],
  [enAttente.depenses.trone, JSON.stringify(syntheseDuDossier(enAttente, { fmt: (x) => `${x} F`, moisDit: 'novembre 2026' })).includes('2 dépenses attendent encore le oui d’un souverain')]);

dit('les ventes : 411 au debit, 706 les prestations, 701 la Gamme, 7078 les frais de carte et MTN ; le brouillon et l autre branche dehors',
  [[147400, 165000], [0, 221000], [0, 9000], [0, 2800]],
  [solde(d, '411'), solde(d, '706'), solde(d, '701'), solde(d, '7078')]);
const vf1 = d.ecritures.find((e) => e.piece === 'MND-0901' && e.journal === 'VT');
dit('la facture remisee se ventile au prorata, au franc (45 000 : 36 000 et 9 000)', [{ compte: '411', debit: 45000, credit: 0 }, { compte: '706', debit: 0, credit: 36000 }, { compte: '701', debit: 0, credit: 9000 }],
  vf1?.lignes);
dit('le rituel avec sa piece ne se vend pas deux fois ; celui d une formule non plus ; le rituel sans piece se vend a son net', [1, 'S-2026-11-001', 2],
  [d.ecritures.filter((e) => e.origine === 'rituel' && e.journal === 'VT').length, d.ecritures.find((e) => e.origine === 'rituel')?.piece,
    d.ecritures.filter((e) => e.piece === 'S-2026-11-001').length]);
dit('l avoir consomme va en 4191 ; les avoirs et la carte cadeau verses aussi', [[25000, 40000]], [solde(d, '4191')]);
const acompte = d.ecritures.find((e) => e.libelle.startsWith('Acompte reçu'));
dit('l acompte attend en 471 avec sa raison', ['471', 'acompte'], [acompte?.lignes[0].compte, acompte?.lignes[0].attente?.motif]);

dit('le salaire : charge 661 due au personnel (422), le paiement sans caisse attend en 471', [[80000, 0], [86000, 80000]],
  [solde(d, '661'), solde(d, '422')]);
dit('l avance sur salaire et le pret a l equipe vont en 421 ; son remboursement sans caisse en sort', [[40000, 10000]], [solde(d, '421')]);
dit('le fournisseur connu passe par 401 : la facture, puis le paiement', [[20000, 20000], 2],
  [solde(d, '401'), d.ecritures.filter((e) => e.piece === d.ecritures.find((x) => x.journal === 'AC')?.piece).length]);
dit('la part hors de la Maison et le prelevement vont a l associe (462), l apport du souverain aussi', [[22000, 200000]], [solde(d, '462')]);
dit('la recurrente d un autre mois : la charge, sans tiroir, en attente', [true, 27000],
  [d.ecritures.some((e) => e.libelle === 'Location du matériel' && e.jour === '2026-11-10'),
    d.ecritures.filter((e) => e.libelle === 'Location du matériel').flatMap((e) => e.lignes).filter((l) => l.attente?.motif === 'recurrente').reduce((s, l) => s + l.credit, 0)]);
const e8 = d.ecritures.filter((e) => e.lignes.some((l) => l.attente?.motif === 'avancee'));
dit('l avancee : la charge contre 471, et le remboursement du porteur vide le tiroir contre 471', [2, 3000, 3000],
  [e8.length, e8.flatMap((e) => e.lignes).filter((l) => l.attente?.motif === 'avancee').reduce((s, l) => s + l.credit, 0),
    e8.flatMap((e) => e.lignes).filter((l) => l.attente?.motif === 'avancee').reduce((s, l) => s + l.debit, 0)]);
dit('le coffre a son compte', [[40000, 0]], [solde(d, COMPTE_DU_COFFRE)]);
dit('l argent confie a quelqu un est une regie d avances (581)', [[0, 2000]], [solde(d, '581001')]);
dit('le transfert entre caisses : banque au debit, especes au credit ; d un tiroir en devise : sa contre-valeur en francs ; entre deux caisses en devise : hors du journal, compte',
  [[300000, 150000], [0, 32798], 1],
  [solde(d, '521101'), solde(d, '571201'), d.transfertsEnDevise]);
dit('l apport sans caisse de depart attend en 471', 20000,
  d.ecritures.flatMap((e) => e.lignes).filter((l) => l.attente?.motif === 'apport').reduce((s, l) => s + l.credit, 0));
dit('les frais MTN gardes sont un produit accessoire, au tiroir MTN Collection', [[400, 0]], [solde(d, '552002')]);
dit('les pourboires remis vont au personnel (422) ; le « a regulariser » attend en 471', [6000, 1000],
  [d.ecritures.find((e) => e.libelle.startsWith('Pourboires remis'))?.lignes.find((l) => l.compte === '422')?.debit,
    d.ecritures.find((e) => e.libelle.startsWith('À régulariser'))?.lignes.find((l) => l.compte === '471')?.debit]);
dit('ce qui attend en 471 : debit et credit, et chaque raison dite', [158000, 130000, 288000, true],
  [solde(d, '471')[0], solde(d, '471')[1], d.attenteXof, d.attente.every((a) => !!ATTENTE_DITE[a.motif])]);
dit('les raisons nomment la categorie, la caisse inconnue et la caisse hors bilan', [true, true, true],
  [d.attente.some((a) => a.motif === 'categorie' && a.detail === 'Ma catégorie neuve'), d.attente.some((a) => a.motif === 'caisse-inconnue' && a.detail === 'Ancienne caisse MoMo'),
    d.attente.some((a) => a.motif === 'caisse-sans-compte' && a.detail === 'Caisse du foyer')]);

/* ══ 3. LES COTISATIONS : L'INTERRUPTEUR ══════════════════════════════════ */
dit('eteintes : rien au journal, mais ce qui serait inscrit est calcule (prestataire, autre mois et brouillon dehors)',
  [false, 0, 5400, 26100, 4000, 35500, 1, 2],
  [d.cotisations.allumees, d.ecritures.filter((e) => e.origine === 'cotisations').length, d.cotisations.cnssSalariale, d.cotisations.cnssPatronale,
    d.cotisations.its, d.cotisations.total, d.cotisations.runs, d.cotisations.lignes]);
const allume = dossierDuMois(donnees({ cotisations: true }));
const pa = allume.ecritures.filter((e) => e.origine === 'cotisations');
dit('allumees : une ecriture de paie, en charge et en dette (431, 447), le journal toujours equilibre',
  [1, 'PA', 'PA-2026-11-001', '2026-11-30', [0, 31500], [0, 4000], true],
  [pa.length, pa[0]?.journal, pa[0]?.piece, pa[0]?.jour, solde(allume, '431'), solde(allume, '447'), allume.totalDebit === allume.totalCredit]);
dit('selon le cas : retenue au bulletin, elle est du brut (661) ; non retenue, la Maison la porte (664 la CNSS, 641 l impot) ; la part patronale 664',
  { '661': 1800, '664': 29700, '641': 4000 },
  Object.fromEntries(['661', '664', '641'].map((k) => [k, pa[0]?.lignes.find((l) => l.compte === k)?.debit ?? 0])));
dit('allumees, la classe 6 grandit exactement des cotisations', 35500,
  allume.classes.find((c) => c.classe === '6')!.debit - d.classes.find((c) => c.classe === '6')!.debit);
dit('allumees, les controles tiennent toujours', true, allume.controles.every((c) => c.ok));
const sansPaie = dossierDuMois(donnees(undefined, { paie: [] }));
const texteSans = JSON.stringify(syntheseDuDossier(sansPaie, { fmt: (x) => `${x} F`, moisDit: 'novembre 2026' }));
dit('sans paie, la synthese le dit', [true, true],
  [texteSans.includes('Aucune paie n’est enregistrée au Trône pour novembre 2026'), sansPaie.cotisations.runs === 0]);
const texte = JSON.stringify(syntheseDuDossier(d, { fmt: (x) => `${x} F`, moisDit: 'novembre 2026', pieces: { inclus: 2, lies: 1 } }));
dit('eteintes, la synthese dit ce qui serait inscrit', [true, true], [texte.includes('Éteintes'), texte.includes('Serait inscrit')]);
dit('la synthese dit le 471, les controles, le versement patronal a demander au cabinet, le format', [true, true, true, true],
  [texte.includes('Ce qui attend en 471'), texte.includes('Les contrôles'), texte.includes('versement patronal'), texte.includes('séparateur point-virgule')]);

/* ══ 4. LA CORRESPONDANCE DE LA DIRECTION, AU DOSSIER ═════════════════════ */
const corrige = dossierDuMois(donnees({ comptes: { 'categorie:divers': '658', 'hors:a regulariser': 'abc', 'caisse:cb-foyer': '462' } }));
dit('Divers corrige en 658 : la classe 6 prend ses 5 000 F, le 471 les rend ; les controles tiennent', [287000, 4000, true],
  [corrige.depenses.classe6, corrige.depenses.attente, corrige.controles.every((c) => c.ok)]);
dit('un compte invalide pour un motif est ignore ; la caisse du foyer passe a l associe', [1000, [34000, 200000]],
  [corrige.ecritures.find((e) => e.libelle.startsWith('À régulariser'))?.lignes.find((l) => l.compte === '471')?.debit, solde(corrige, '462')]);
const table = tableDeCorrespondance({ categories: [{ name: 'Local', subs: ['Loyer', 'Énergie', 'Rien de special'] }, { name: 'Divers' }], vues: [{ category: 'Ma catégorie neuve' }], caisses: lesComptes });
dit('la table : les categories, leurs sous-categories qui ont un compte, celles vues ce mois, les caisses, les motifs, les ventes, les prets',
  [true, true, false, true, 13, true, true],
  [table.some((c) => c.dit === 'Local · Loyer' && c.compte === '6222'), table.some((c) => c.dit === 'Local · Énergie'), table.some((c) => c.dit === 'Local · Rien de special'),
    table.some((c) => c.dit === 'Ma catégorie neuve' && c.compte === '471'), table.filter((c) => c.nature === 'Caisse').length,
    table.some((c) => c.nature === 'Vente' && c.compte === '701'), table.some((c) => c.nature === 'Prêt' && c.dit === 'Prêt à l’équipe' && c.compte === '421')]);

/* ══ 5. LES FICHIERS ══════════════════════════════════════════════════════ */
const journal = csvDuJournal(d);
const lignesJ = journal.slice(1).split('\r\n').filter(Boolean);
dit('le journal : marque UTF-8, point-virgule, CRLF, une entete, une ligne par ligne d ecriture', [true, ';', true, 'Date;Journal;Compte;Intitulé du compte;Libellé;Débit;Crédit;Pièce;Écriture', d.ecritures.reduce((s, e) => s + e.lignes.length, 0)],
  [journal.startsWith(MARQUE_UTF8), SEPARATEUR, journal.includes('\r\n') && !/[^\r]\n/.test(journal), lignesJ[0], lignesJ.length - 1]);
dit('une ligne du journal : date JJ/MM/AAAA, montant entier, credit vide, piece et numero',
  true, lignesJ.some((l) => /^05\/11\/2026;VT;411;Clients;Facture MND-0901;45000;;MND-0901;\d+$/.test(l)));
dit('une formule dans un libelle est neutralisee', true, lignesJ.some((l) => l.includes(";'=Imprévu;")));
dit('les cellules : formule, signe moins, point-virgule, guillemet, nombre', ["'=SOMME(A1)", "'-5", '"a;b"', '"un ""mot"""', '1200'],
  [celluleCsv('=SOMME(A1)'), celluleCsv('-5'), celluleCsv('a;b'), celluleCsv('un "mot"'), celluleCsv(1200)]);
dit('les dates', ['07/11/2026', 'x'], [dateFr('2026-11-07'), dateFr('x')]);
const balance = csvDeLaBalance(d);
dit('la balance : une ligne par compte et le total equilibre', [d.balance.length + 2, true],
  [balance.slice(1).split('\r\n').filter(Boolean).length, balance.includes(`Total;;;${d.totalDebit};${d.totalCredit};`)]);
dit('les correspondances et les pieces en CSV', [true, true],
  [csvDesCorrespondances(table).includes('Catégorie;Local · Loyer;6222;Locations de bâtiments;6222;'),
    csvDesPieces([{ piece: 'D-2026-11-002', nom: 'D-2026-11-002.jpg', fichier: { nom: 'recu.jpg', taille: 12 }, dansLePaquet: true }]).includes('D-2026-11-002;pieces/D-2026-11-002.jpg;recu.jpg;12;oui;;')]);

/* ══ 6. LES PIÈCES ════════════════════════════════════════════════════════ */
dit('les justificatifs nommes par leur piece : la photo, celle du bon, le bordereau du transfert', ['D-2026-11-002.jpg', 'D-2026-11-002-2.png', 'T-2026-11-001.pdf'],
  d.pieces.map((p) => p.nom));
dit('les depenses sans justificatif se comptent', 8, d.sansPiece);
dit('le nom d un fichier : extension par le type, sinon par le nom', ['D-1.jpg', 'D-1-3.pdf', 'H-2.heic', 'X.bin'],
  [nomDuFichierDePiece('D-1', 0, { nom: 'a', type: 'image/jpeg' }), nomDuFichierDePiece('D-1', 2, { nom: 'a.PDF', type: '' }),
    nomDuFichierDePiece('H-2', 0, { nom: 'IMG.heic', type: 'image/heic' }), nomDuFichierDePiece('X', 0, { nom: 'sans', type: '' })]);
const rep = repartisLesPieces([{ fichier: { taille: 40 } }, { fichier: { taille: 70 } }, { fichier: { taille: 50 } }, { fichier: { taille: 10 } }], 100);
dit('le paquet garde les pieces tant que le plafond tient, le reste part en lien', [3, 1, 60 * 1024 * 1024],
  [rep.inclure.length, rep.lier.length, PLAFOND_DU_PAQUET_OCTETS]);
dit('les numeros : D par date, la recurrente au jour ou elle tombe', ['D-2026-11-001', 'D-2026-11-003', 'D-2026-11-010'],
  [d.ecritures.find((e) => e.libelle === 'Loyer de novembre')?.piece, d.ecritures.find((e) => e.libelle === 'Location du matériel')?.piece,
    d.ecritures.find((e) => e.libelle === 'Salaire · Personne A, novembre 2026')?.piece]);

/* ══ 7. LE MOIS EN COURS ══════════════════════════════════════════════════ */
const decembre = dossierDuMois(donnees(undefined, {
  mois: '2026-12', aujourdhui: '2026-12-03', tiroirs: [],
  depenses: [...DEPENSES, dep('e20', '2026-12-02', 'Local', 1000, 'Espèces'), dep('e21', '2026-12-20', 'Local', 2000, 'Espèces')],
}));
dit('le mois en cours s arrete au jour du salon : la depense de demain n y est pas, la recurrente tombe au plus tard aujourd hui',
  ['2026-12-03', true, 1000, false, true],
  [decembre.au, decembre.enCours, decembre.depenses.trone - 27000, decembre.ecritures.some((e) => e.jour > '2026-12-03'), decembre.controles.every((c) => c.ok)]);

/* ══ 8. LE MODULE EST PUR ═════════════════════════════════════════════════ */
const pur = sansCommentaires(lit('src/shared/dossier-comptable-pur.ts'));
dit('la regle ne lit ni magasin, ni base, ni React, ni horloge', [false, false, false, false],
  [/from '\.\/(store|sync|supabase|finance|foyer|avances)'/.test(pur.replace(/import type[^;]+;/g, '')), /from 'react'/.test(pur), /Date\.now\(\)|new Date\(/.test(pur), /getHours|fetch\(/.test(pur)]);

/* ══ 9. L'ÉCRAN, SA PLACE, SON RÉGLAGE ════════════════════════════════════ */
const ECRAN = 'src/apps/trone/routes/finances/DossierComptable.tsx';
const code = sansCommentaires(lit(ECRAN));
dit('l ecran : la direction seule, le jour du salon, jamais l horloge du poste', [true, true, false],
  [code.includes('if (!estDirection) return null;'), code.includes('const aujourdhui = momentDuSalon().jour;'), /new Date\(|todayISO|getHours|Date\.now\(\)/.test(code)]);
dit('l ecran passe au controle ce que le Trone dit de chaque tiroir', [true, true],
  [code.includes('mouvement: tiroirs.boxMoves(c.name, bornes).moves.reduce((s, m) => s + m.delta, 0)'), code.includes('tiroirs: tiroirsDuTrone,')]);
dit('les cotisations sont calculees par la paie, CNSS et ITS allumes, et le retenu du bulletin reste a cote', [true, true],
  [code.includes('computePay(l.gains, l.deductions, { ...parametresDeLaLigne(l, p), cnssActive: true, itsActive: true })'), code.includes('retenu: { cnssSalariale: l.result?.cnssSalariale ?? 0, its: l.result?.its ?? 0 }')]);
dit('les depenses sont celles qui comptent, avec leur fournisseur et les photos du bon', [true, true, true],
  [code.includes('useDepensesComptees()'), code.includes('fournisseurDeLaDepense(e, desFournisseurs)'), code.includes('if (c.depenseId && c.photos?.length) photos.set(c.depenseId, c.photos);')]);
dit('les depenses qui attendent un oui sont comptees a part, pour la synthese', [true, true],
  [code.includes('estEnAttente(e) && e.date.slice(0, 7) === month'), code.includes('depensesEnAttente: { nombre: enAttente.length, xof: enAttente.reduce((s, e) => s + expenseTotal(e), 0) },')]);
dit('les caisses a code fermees se taisent', true,
  code.includes('const fermees = tiroirs.branchBoxes.filter((c) => c.codeHash && !soldeVisible(c, tiroirs.ouvertes) && bougees.has(c.name));'));
dit('le paquet : fflate (venu avec jsPDF), le PDF de la Maison en octets, les montants a l ecran par fmtMoney', [true, true, true, true],
  [code.includes("await import('fflate')"), code.includes('recoit: (octets) => { pdf = octets; },'), code.includes('const f = (x: number) => fmtMoney(x, currency);'), code.includes("fmt: (x) => fmtMoney(x, 'XOF')")]);
dit('la direction corrige une correspondance : vide ou egale au defaut, la correction s efface', true,
  code.includes('if (v === \'\' || v === c.parDefaut) delete comptes[c.cle]; else comptes[c.cle] = v;'));
const pkg = JSON.parse(lit('package.json')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
dit('aucune dependance ajoutee : ni jszip ni fflate au package, jsPDF y est', [false, false, true],
  ['jszip' in { ...pkg.dependencies, ...pkg.devDependencies }, 'fflate' in { ...pkg.dependencies, ...pkg.devDependencies }, 'jspdf' in (pkg.dependencies ?? {})]);
const pdf = lit('src/shared/pdf.ts');
dit('le resume de la Maison sait se rendre en octets, son pied (la devise) compris', [true, true],
  [pdf.includes("if (o.recoit) { o.recoit(new Uint8Array(doc.output('arraybuffer'))); return o.filename; }"),
    pdf.indexOf('if (o.recoit)') > pdf.indexOf('await pieDeLaMaison(doc, W, 286);')]);
const synthese = lit('src/apps/trone/routes/finances/Synthese.tsx');
dit('la place : dans la Synthese, sous la marge du mois', [true, true, true],
  [synthese.includes("import { LeDossierDuMois } from './DossierComptable';"), synthese.includes('<LeDossierDuMois month={month} monthName={monthName} />'),
    synthese.indexOf('<LeDossierDuMois') > synthese.indexOf('<LaMargeDuMois')]);
dit('le reglage de la direction vit dans les parametres de la Maison', true,
  lit('src/shared/settings.ts').includes('dossierComptable?: ReglagesDuDossierComptable;'));
dit('aucune rubrique de plus a la barre', false, /DossierComptable|dossier-comptable/.test(lit('src/apps/trone/routes/index.tsx')));
const ecran = lit(ECRAN);
const texteVu = (ecran.match(/>[^<>{}]+</g) ?? []).join(' ') + ' ' + (ecran.match(/'[^'\n]*'|`[^`\n]*`/g) ?? []).join(' ');
dit('la copie : sans point d exclamation, sans emoji', [false, false],
  [/[a-zà-ÿ] ?!(?!=)/i.test(texteVu.replace(/!==?|!\w/g, '')), /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ecran + lit('src/shared/dossier-comptable-pur.ts'))]);
const css = lit('src/apps/trone/routes/finances/dossier-comptable.css');
dit('la feuille : pas d obsidienne, le cuivre jamais en texte, des rayons de 2 a 4 px, des fondus sans rebond', [false, false, false, false],
  [/obsidian/i.test(css), /(^|[^-])color:\s*var\(--(color-copper|copper-\d+)/m.test(css), /border-radius:\s*(?:[5-9]|\d{2,})px/.test(css), /cubic-bezier|bounce/i.test(css)]);

console.log(ko === 0 ? `\n${n} epreuves : le dossier comptable tient.` : `\n${ko} ECHEC sur ${n}.`);
process.exit(ko ? 1 : 0);
