/* TEMPORAIRE — l'invariant qui compte : une pièce PAYÉE suit le rituel, et son
   TOTAL ne bouge pas d'un franc. */
import { alignerFacturesDuRituel, svcNetForAppt, apptTotalXof, apptNetXof, revenuDuMois, revenusProjetesDuMois, commissionDetaillee, facturesQuiAttendent } from '../src/apps/trone/routes/clients/_shared';
import { factureAEnvoyer, emettreLaPieceDuRituelRegle } from '../src/apps/trone/routes/clients/actions';
import { appointmentsStore } from '../src/shared/agenda';
import { clientsStore, familiesStore, type Client, type Family } from '../src/shared/clients';
import type { StaffMember } from '../src/apps/trone/routes/equipe/data';
import type { CommRates } from '../src/apps/trone/routes/equipe/payroll';
import { invoicesStore, invoiceTotal, ligneFacture, invoiceRegleXof, invoiceRegleAu, invoiceCaisseAu, invoiceResteXof, invoiceSoldee, type Invoice, type InvoiceLine, type InvoicePayment, type Cashbox, ligneProduit, totalProduitsXof, ligneNetXof, lignesDuRituelPiece } from '../src/shared/finance';
import type { Appointment } from '../src/shared/agenda';
import type { Service } from '../src/shared/catalog';
import { buildReceipts, cibleDeLEncaissement } from '../src/shared/receipts';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const sv = (id: string, name: string, priceXof: number): Service =>
  ({ id, categoryId: 'c', name, palier: 'Fondation', priceXof, sessions: 1, master: '', durationMin: 60, order: 1 } as Service);
const A = sv('a', 'KƆKLƆ™ Essentiel', 10_000);
const B = sv('b', 'SÍNSIN™ Essentiel', 20_000);
const byId = new Map([[A.id, A], [B.id, B]]);

const appt = (ids: string[]): Appointment =>
  ({ id: 'ap1', branchId: 'br', clientId: 'c1', serviceIds: ids, date: '2026-08-01', time: '10:00', master: 'M', status: 'honoré', invoiceId: 'inv1' } as Appointment);

const pose = (lines: Invoice['lines']) => {
  invoicesStore.set(() => [{
    id: 'inv1', branchId: 'br', kind: 'facture', number: 'F-1', clientId: 'c1', date: '2026-08-01',
    lines, globalDiscountPct: 0, theme: 'Aube', status: 'payée',
  } as Invoice]);
};
const piece = () => invoicesStore.get()[0];

/* ── LE CAS DE YÉMAN : une pièce PAYÉE d'UNE ligne aux noms collés ── */
pose([ligneFacture('KƆKLƆ™ Essentiel + SÍNSIN™ Essentiel', 30_000)]);
const avant = invoiceTotal(piece());
alignerFacturesDuRituel(appt(['a']), byId, (s) => s.priceXof); // on retire SÍNSIN du rituel
dit('la pièce payée a suivi le rituel', ['KƆKLƆ™ Essentiel', 'Ajustement · prix consenti ce jour-là'],
  piece().lines.map((l) => l.label));
dit('… et le total n’a pas bougé', avant, invoiceTotal(piece()));

/* ── L'ÉCART DANS L'AUTRE SENS — il se dit en remise ── */
pose([ligneFacture('KƆKLƆ™ Essentiel', 10_000)]);
const avant2 = invoiceTotal(piece());
alignerFacturesDuRituel(appt(['a', 'b']), byId, (s) => s.priceXof); // on AJOUTE SÍNSIN
dit('les deux gestes paraissent', ['KƆKLƆ™ Essentiel', 'SÍNSIN™ Essentiel'],
  piece().lines.map((l) => l.label));
dit('… la remise dit l’écart', 20_000, piece().globalDiscountXof);
dit('… et le total n’a toujours pas bougé', avant2, invoiceTotal(piece()));

/* ── CE QU'ON NE TOUCHE PAS ── */
pose([ligneFacture('Règlement · KƆKLƆ™ Essentiel', 5_000)]);
alignerFacturesDuRituel(appt(['a', 'b']), byId, (s) => s.priceXof);
dit('un règlement partiel ne se détaille pas', 1, piece().lines.length);

const GAMME = [{ name: 'Huile Kòfí™ 100 ml' }];
pose([ligneFacture('KƆKLƆ™ Essentiel', 10_000), ligneFacture('Huile Kòfí™ 100 ml', 12_000)]);
const avant3 = invoiceTotal(piece());
alignerFacturesDuRituel(appt(['a']), byId, (s) => s.priceXof, GAMME);
dit('une pièce MIXTE reste entière — le flacon ne disparaît pas',
  ['KƆKLƆ™ Essentiel', 'Huile Kòfí™ 100 ml'], piece().lines.map((l) => l.label));
dit('… et son total non plus', avant3, invoiceTotal(piece()));

/* ── LE LIBELLÉ QUI A VIEILLI (16 août — le cas de Prisca) ──────────
   La pièce de reprise dit « … · shampoing apporté » là où le catalogue dit
   aujourd'hui « … · Shampoing apporté ». Le nom exact ne suffit donc pas à
   reconnaître un geste : la pièce cessait de suivre son rituel EN SILENCE. */
pose([
  ligneFacture('KƆKLƆ™ Signature · « L’Ancrage »', 15_000),
  ligneFacture('KƆKLƆ™ à Façon Lavage · shampoing apporté', 6_000),
]);
const avant4 = invoiceTotal(piece());
alignerFacturesDuRituel(appt(['a', 'b']), byId, (s) => s.priceXof, GAMME);
dit('un libellé vieilli n’empêche plus la pièce de suivre',
  ['KƆKLƆ™ Essentiel', 'SÍNSIN™ Essentiel'], piece().lines.map((l) => l.label));
dit('… et le total tient toujours', avant4, invoiceTotal(piece()));

/* ── LE GESTE DE LA MAISON SE LIT (16 août — le cas de Kèmi) ────────
   « Kèmi doit savoir que le shampoing est à 10 000 F et qu'elle a une remise
   de 100 %. Je ne veux pas simplement le montant 0 F. » La pièce recevait le
   prix DÉJÀ diminué : un cadeau rendu invisible n'est pas reçu. */
/* La pièce telle qu'elle était écrite AVANT : le shampoing à 0 F, le cadeau
   rendu invisible. Le total payé, 20 000 F, est celui du catalogue. */
pose([ligneFacture('KƆKLƆ™ Essentiel', 0), ligneFacture('SÍNSIN™ Essentiel', 20_000)]);
const avant5 = invoiceTotal(piece());
alignerFacturesDuRituel(
  appt(['a', 'b']), byId,
  (s) => s.priceXof,                       // le prix PLEIN
  GAMME,
  (s) => (s.id === 'a' ? 100 : 0),         // le shampoing est offert
);
dit('la ligne porte son prix plein', [10_000, 20_000], piece().lines.map((l) => l.unitXof));
dit('… et la remise qui l’efface', [100, 0], piece().lines.map((l) => l.discountPct));
dit('… le geste ne se compte pas deux fois', undefined, piece().globalDiscountXof);
dit('… et le total ne bouge pas', avant5, invoiceTotal(piece()));

/* Sans la Gamme en main, l'ancienne règle stricte protège encore : un appel
   nu ne peut pas faire disparaître un produit qu'il ne connaît pas. */
pose([ligneFacture('KƆKLƆ™ Essentiel', 10_000), ligneFacture('Huile Kòfí™ 100 ml', 12_000)]);
alignerFacturesDuRituel(appt(['a']), byId, (s) => s.priceXof);
dit('appel sans la Gamme : la pièce mixte reste intouchée',
  ['KƆKLƆ™ Essentiel', 'Huile Kòfí™ 100 ml'], piece().lines.map((l) => l.label));

/* ── D'OÙ VIENT UNE LIGNE D'ENCAISSEMENT ───────────────────────────
   « Me permettre de supprimer des encaissements test » (Yéman, 29 août). Une
   ligne d'encaissement n'existe pas : elle est CALCULÉE depuis sept sources.
   Se tromper de source, c'est effacer l'argent d'une autre cliente. */
const cible = (r: Parameters<typeof cibleDeLEncaissement>[0]) => cibleDeLEncaissement(r);

/* ON NE DÉCOUPE PAS L'IDENTIFIANT : `r-inv-<facture>-<versement>` porte des
   tirets des deux côtés. La facture est connue, on la retranche. */
dit('un versement de facture se retrouve', { source: 'facture', invoiceId: 'inv-a-1', paymentId: 'pay-b-2' },
  cible({ id: 'r-inv-inv-a-1-pay-b-2', invoiceId: 'inv-a-1' }));
dit('… même sans le champ, rien ne se devine', null,
  cible({ id: 'r-inv-inv-a-1-pay-b-2' }));

dit('un pourboire nomme sa facture', { source: 'pourboire', invoiceId: 'inv-9' },
  cible({ id: 'r-tip-inv-9', invoiceId: 'inv-9' }));
dit('une transaction en ligne', { source: 'enligne', paymentId: 'tx-77' },
  cible({ id: 'r-pay-tx-77' }));
dit('un acompte de rituel', { source: 'acompte', apptId: 'a-12' },
  cible({ id: 'r-dep-a-12', apptId: 'a-12' }));
dit('… et sans le champ, l’identifiant suffit', { source: 'acompte', apptId: 'a-12' },
  cible({ id: 'r-dep-a-12' }));
dit('un règlement de formation', { source: 'formation', paymentId: 'p-3' },
  cible({ id: 'r-for-p-3' }));
dit('un règlement d’abonnement', { source: 'abonnement', paymentId: 'pay-x' },
  cible({ id: 'r-abo-pay-x' }));
dit('un dépôt d’avoir', { source: 'avoir', movementId: 'cm-5' },
  cible({ id: 'r-cre-cm-5' }));

/* UNE ORIGINE INCONNUE N'EFFACE RIEN. Mieux vaut une ligne de trop qu'une
   suppression au hasard dans les comptes de la Maison. */
dit('un préfixe inconnu ne cible rien', null, cible({ id: 'r-zzz-1' }));
dit('un identifiant vide non plus', null, cible({ id: '' }));
dit('un préfixe sans suite non plus', null, cible({ id: 'r-pay-' }));

/* ── LA GAMME SUR LA PIÈCE D'UN RITUEL — 31 août 2026 ──────────────
   « Sur un RDV un client achète un produit » (Yéman). Les produits vendus au
   comptoir rejoignent la facture du rituel. Deux choses en dépendent, et une
   erreur sur l'une ne se voit qu'au moment de payer quelqu'un :

     · le STOCK sait quoi sortir, par `produitId` ;
     · la COMMISSION PRODUIT sait isoler les produits d'une pièce liée à un
       rendez-vous, là où elle sautait la pièce entière. */
const pieceMixte = {
  lines: [
    ligneFacture('SÍNSIN™ Élaboré', 25_000),
    ligneFacture('KLƆKLƆ™ Essentiel', 8_000),
    ligneProduit('pr-huile', 'L’Huile de Nuit', 10_000, 2),
    ligneProduit('pr-spray', 'Le Spray', 6_000),
  ],
};
dit('les produits se comptent seuls', 26_000, totalProduitsXof(pieceMixte));
dit('… et une pièce sans produit ne rend rien', 0,
  totalProduitsXof({ lines: [ligneFacture('Un rituel', 40_000)] }));
dit('une pièce vide non plus', 0, totalProduitsXof({ lines: [] }));

/* LA REMISE DE LIGNE SUIT LE PRODUIT : elle est déjà écrite sur lui, on ne la
   recompte pas ailleurs. */
const avecRemise = { lines: [ligneProduit('pr-x', 'Un produit', 10_000, 1, 20)] };
dit('la remise de ligne s’applique au produit', 8_000, totalProduitsXof(avecRemise));

/* LES PIÈCES D'AVANT N'ONT PAS DE `produitId` : elles rendent zéro, donc une
   facture liée continue de rendre exactement ce qu'elle rendait hier. Aucune
   paie déjà versée ne bouge rétroactivement. */
dit('une pièce d’avant ne porte aucun produit', 0,
  totalProduitsXof({ lines: [ligneFacture('Shampooing vendu en 2025', 6_000)] }));


/* ═══════════════════════════════════════════════════════════════════
   UNE PIÈCE, PLUSIEURS RÈGLEMENTS — 17 août 2026.

   Ce que ces contrôles protègent : l'argent d'Hermine. Un rituel de 81 000 F
   réglé 30 000 le 12 août et 51 000 le 28 doit compter DANS DEUX MOIS, pour
   ses vraies parts. L'ancien modèle en faisait deux factures ; le nouveau en
   fait une, et c'est le journal des versements qui date l'argent.
   ═══════════════════════════════════════════════════════════════════ */

const piece2 = (payments?: InvoicePayment[], status: Invoice['status'] = 'payée'): Invoice =>
  ({
    id: 'inv2', branchId: 'br', kind: 'facture', number: 'F-2', clientId: 'c1', date: '2026-08-12',
    lines: [ligneFacture('KƆKLƆ™ Essentiel', 30_000), ligneFacture('SÍNSIN™ Essentiel', 51_000)],
    globalDiscountPct: 0, theme: 'Aube', status, payments,
  } as Invoice);

const deuxVersements: InvoicePayment[] = [
  { id: 'p1', date: '2026-08-12', amountXof: 30_000, method: 'Espèces', cashbox: 'Bocal' },
  { id: 'p2', date: '2026-09-28', amountXof: 51_000, method: 'MTN MoMo', cashbox: 'MoMo' },
];

const deux = piece2(deuxVersements);
dit('le total de la pièce reste celui du rituel', 81_000, invoiceTotal(deux));
dit('les deux versements se lisent', 81_000, invoiceRegleXof(deux));
dit('août ne reçoit que sa part', 30_000, invoiceRegleAu(deux, '2026-08'));
dit('… et septembre la sienne', 51_000, invoiceRegleAu(deux, '2026-09'));
dit('le jour compte comme le mois', 30_000, invoiceRegleAu(deux, '2026-08-12'));
dit('la pièce est soldée', true, invoiceSoldee(deux));
dit('… donc plus rien n’est dû', 0, invoiceResteXof(deux));

/* À MOITIÉ RÉGLÉE : elle est une CRÉANCE de son solde, pas de son total. */
const moitie = piece2([deuxVersements[0]], 'envoyée');
dit('la moitié reçue se voit', 30_000, invoiceRegleXof(moitie));
dit('… le solde est ce qui reste', 51_000, invoiceResteXof(moitie));
dit('… et la pièce n’est pas soldée', false, invoiceSoldee(moitie));

/* L'AVOIR N'EST PAS DES BILLETS — il compte au revenu, jamais en caisse. */
const parAvoir = piece2([
  { id: 'p3', date: '2026-08-12', amountXof: 40_000, method: 'Avoir' },
  { id: 'p4', date: '2026-08-12', amountXof: 41_000, method: 'Espèces', cashbox: 'Bocal' },
]);
dit('le revenu du mois compte l’avoir', 81_000, invoiceRegleAu(parAvoir, '2026-08'));
dit('… mais la caisse ne prend que les billets', 41_000, invoiceCaisseAu(parAvoir, '2026-08'));

/* ── LE JOURNAL DU JOUR LIT LES VERSEMENTS, PAS LA PIÈCE EN BLOC — 24 août 2026.
   La Caisse sommait `invoiceTotal` de chaque pièce DATÉE du jour : un solde reçu
   le 28 septembre sur une pièce du 12 août n'entrait nulle part, une pièce du
   jour à moitié réglée comptait en entier, et l'avoir/l'acompte gonflaient le
   « Total encaissé · jour ». Le total d'un jour est la somme de SES versements,
   l'avoir et l'acompte écartés — exactement `invoiceCaisseAu(piece, jour)`. */
dit('le journal d’un jour ne prend que les versements de CE jour', 51_000, invoiceCaisseAu(deux, '2026-09-28'));
dit('… et le 12 août, l’autre versement seul', 30_000, invoiceCaisseAu(deux, '2026-08-12'));
/* Un acompte reçu un AUTRE jour n'entre pas dans la caisse du jour du solde. */
const avecAcompte = piece2([
  { id: 'pa1', date: '2026-08-10', amountXof: 25_000, method: 'Acompte', cashbox: 'Bocal' },
  { id: 'pa2', date: '2026-08-12', amountXof: 56_000, method: 'Espèces', cashbox: 'Bocal' },
]);
dit('l’acompte d’un autre jour ne gonfle pas la caisse du jour du solde', 56_000, invoiceCaisseAu(avecAcompte, '2026-08-12'));
dit('… et le jour de l’acompte ne compte que lui', 0, invoiceCaisseAu(avecAcompte, '2026-08-10'));

/* LES PIÈCES D'AVANT NE BOUGENT PAS — sans journal, une soldée en vaut un
   d'une entrée, et les chiffres sont EXACTEMENT ceux d'hier. */
const ancienne = piece2(undefined);
dit('une pièce d’avant se lit encore', 81_000, invoiceRegleXof(ancienne));
dit('… à la date de la pièce', 81_000, invoiceRegleAu(ancienne, '2026-08'));
dit('… et une non payée d’avant ne compte rien', 0, invoiceRegleXof(piece2(undefined, 'envoyée')));


/* ── LES REMISES DE LIGNE — % puis F, et le cumul avec la globale ── */
const rdvRemise = {
  id: 'ap9', branchId: 'br', clientId: 'c1', serviceIds: ['a', 'b'],
  date: '2026-08-01', time: '10:00', master: 'M', status: 'honoré',
  remisesLignes: [{ pct: 50 }, { xof: 5_000 }],
} as Appointment;
dit('le % s’applique à SA ligne', 5_000, svcNetForAppt(rdvRemise, A, 0));
dit('… les francs à la sienne', 15_000, svcNetForAppt(rdvRemise, B, 1));
dit('le total du rituel les déduit', 20_000, apptTotalXof(rdvRemise, byId));
dit('… et la remise globale vient APRÈS',
  18_000, apptNetXof({ ...rdvRemise, discountPct: 10 } as Appointment, byId));
dit('une ligne sans remise ne bouge pas',
  30_000, apptTotalXof({ ...rdvRemise, remisesLignes: undefined } as Appointment, byId));

/* La pièce écrit le prix PLEIN et la remise en regard — jamais un prix raboté. */
pose([ligneFacture('x', 1)]);
alignerFacturesDuRituel({ ...rdvRemise, invoiceId: 'inv1', status: 'honoré' } as Appointment,
  byId, (s) => s.priceXof);
dit('la pièce garde les prix pleins', [10_000, 20_000], piece().lines.map((l) => l.unitXof));
dit('… le pourcentage sur la ligne', [50, 0], piece().lines.map((l) => l.discountPct));
dit('… et les francs sur la sienne', [undefined, 5_000], piece().lines.map((l) => l.discountXof));

/* ═══════════════════════════════════════════════════════════════════
   LE CHIFFRE D'AFFAIRES DU MOIS — UNE SEULE PORTE — 24 août 2026.

   Le même mois affichait des CA différents selon l'écran : la Synthèse comptait
   les abonnements, le Dashboard / Analytics / Bilan les oubliaient ; le Bilan
   seul écartait les caisses hors bilan. `revenuDuMois` tient la composition pour
   tous : factures (versement par versement) + rituels honorés non facturés +
   formation + abonnements. Ces assertions la tiennent — dont l'exclusion
   hors-bilan (Bilan) et la borne du jour (KPI mois-à-date).
   ═══════════════════════════════════════════════════════════════════ */
const invMix: Invoice = {
  id: 'invR', branchId: 'br', kind: 'facture', number: 'F-R', clientId: 'c1', date: '2026-08-01',
  lines: [ligneFacture('Prestation', 50_000)], globalDiscountPct: 0, theme: 'Aube', status: 'payée',
  payments: [
    { id: 'r1', date: '2026-08-10', amountXof: 30_000, method: 'Espèces', cashbox: 'Bocal' },
    { id: 'r2', date: '2026-08-20', amountXof: 20_000, method: 'Espèces', cashbox: 'Épargne' },
  ],
} as Invoice;
const rdvHonore = {
  id: 'apR', branchId: 'br', clientId: 'c1', serviceIds: ['a'], date: '2026-08-05',
  time: '10:00', master: 'M', status: 'honoré',
} as Appointment; // apptNetXof = prix de A = 10 000, et pas d'invoiceId → compté comme rituel
const cbx: Cashbox[] = [
  { id: 'k1', branchId: 'br', name: 'Bocal', sub: '', glyph: '◈', openingXof: 0 } as Cashbox,
  { id: 'k2', branchId: 'br', name: 'Épargne', sub: '', glyph: '◈', openingXof: 0, horsBilan: true } as Cashbox,
];
const apprenantsR = [{ payments: [{ date: '2026-08-25', amountXof: 15_000 }] }];
const abonnesR = [{ payments: [{ date: '2026-08-12', amountXof: 25_000 }, { date: '2026-08-12', amountXof: 0 }] }];
const baseArgs = { invoices: [invMix], appts: [rdvHonore], byId, apprenants: apprenantsR, abonnes: abonnesR, branchId: 'br', cashboxes: cbx };

/* Tout compte : 30 000 + 20 000 (factures) + 10 000 (rituel) + 15 000 (formation)
   + 25 000 (abonnement ; le versement à 0 est écarté). */
dit('le CA du mois somme les quatre composantes', 100_000, revenuDuMois(baseArgs, '2026-08'));
/* Le Bilan écarte les caisses hors bilan : les 20 000 tombés dans « Épargne »
   sortent, le reste tient. */
dit('exclureHorsBilan retire les versements hors bilan', 80_000,
  revenuDuMois(baseArgs, '2026-08', { exclureHorsBilan: true }));
/* La borne du jour (KPI mois-à-date) : au 15, le versement du 20, la formation
   du 25 sont dehors ; le versement du 10, le rituel du 5, l'abonnement du 12 restent. */
dit('la borne du jour arrête au mois-à-date', 65_000,
  revenuDuMois(baseArgs, '2026-08', { cut: '2026-08-15' }));
/* Un autre mois ne prend rien de celui-ci. */
dit('un mois voisin ne compte pas', 0, revenuDuMois(baseArgs, '2026-07'));

/* LES REVENUS PROJETÉS — 1er octobre 2026. Le revenu du mois s'arrête à
   aujourd'hui ; ce qui est daté d'après se lit à part. Au 15 : le versement
   du 20 (20 000) et la formation du 25 (15 000) sont PROJETÉS, pas encaissés ;
   le rendez-vous confirmé du 28 compte pour son reste dû, l'annulé pour rien. */
const rdvProjete = { id: 'apV', branchId: 'br', clientId: 'c1', serviceIds: ['a'], date: '2026-08-28', time: '10:00', master: 'M', status: 'confirmé' } as Appointment;
const rdvProjeteAnnule = { ...rdvProjete, id: 'apX', status: 'annulé' } as Appointment;
/* Un rendez-vous à venir DÉJÀ SOLDÉ : il compte parmi ceux du Carnet, pas parmi ceux
   qui doivent encore. C'est l'écart « 22 au Carnet, 17 sur la tuile » du 1er octobre. */
const rdvProjeteSolde = { ...rdvProjete, id: 'apP', date: '2026-08-27', paidXof: 10_000 } as Appointment;
const projArgs = { ...baseArgs, appts: [rdvHonore, rdvProjete, rdvProjeteAnnule, rdvProjeteSolde] };
const proj = revenusProjetesDuMois(projArgs, '2026-08', '2026-08-15');
dit('au 15, les versements datés d’après sont projetés', 35_000, proj.versements);
dit('… le rendez-vous à venir compte pour son reste dû, l’annulé non', 10_000, proj.rendezVous);
dit('… un seul rendez-vous reste à régler', 1, proj.nombre);
dit('… mais deux sont à venir, comme au Carnet : le soldé d’avance compte aussi', 2, proj.attendus);
dit('… et le projeté est leur somme', 45_000, proj.total);
dit('encaissé au 15 + projeté = le mois si tout le monde vient', 110_000,
  revenuDuMois(projArgs, '2026-08', { cut: '2026-08-15' }) + proj.total);
dit('le dernier jour, plus rien n’est projeté', 0, revenusProjetesDuMois(projArgs, '2026-08', '2026-08-31').total);
dit('un versement daté de demain n’est pas un revenu d’aujourd’hui', 30_000,
  revenuDuMois({ ...baseArgs, appts: [], apprenants: [], abonnes: [] }, '2026-08', { cut: '2026-08-19' }));

/* ═══════════════════════════════════════════════════════════════════
   LA COMMISSION DÉTAILLÉE — UNE SEULE PORTE POUR PERSONNEL ET LE RUN — 24 août.

   Décision : le moteur détaillé (prorata par prestation, mains partagées, taux
   par palier, commission produits) fait foi, pas le forfait `commissionPct`. Le
   tableau Personnel ET le run de Paie appellent `commissionDetaillee` — un net
   de commission identique des deux côtés. Ces assertions la tiennent.
   ═══════════════════════════════════════════════════════════════════ */
const maitre = { id: 'st1', name: 'Awa T.', branchId: 'br', role: 'maitre', commissionne: true } as StaffMember;
const ratesC: CommRates = { fondation: 10, elevation: 15, souverainete: 20, produits: 5 };
/* A = 'a', palier Fondation, prix 10 000 (voir sv() plus haut). Rituel honoré,
   au maître Awa T., un seul geste : net 10 000. */
const rdvComm = { id: 'apc', branchId: 'br', clientId: 'c1', serviceIds: ['a'], date: '2026-08-05', time: '10:00', master: 'Awa T.', status: 'honoré' } as Appointment;
const argsC = { appts: [rdvComm], invoices: [], byId, team: [maitre], branchId: 'br', rates: ratesC };
const cd = commissionDetaillee(maitre, '2026-08', argsC);
dit('commission prestation = net × taux du palier (10 000 × 10 %)', 1000, cd.presta);
dit('… pas de produit sans facture produit', 0, cd.produit);

/* Une facture produit attribuée au maître : total × taux produits. */
const factProduit = { id: 'fp', branchId: 'br', kind: 'facture', number: 'F-P', clientId: 'c1', date: '2026-08-10', master: 'Awa T.', status: 'payée', lines: [ligneFacture('Huile Kòfí', 20_000)], globalDiscountPct: 0, theme: 'Aube' } as Invoice;
const cd2 = commissionDetaillee(maitre, '2026-08', { ...argsC, invoices: [factProduit] });
dit('commission produit = total facture × taux produits (20 000 × 5 %)', 1000, cd2.produit);

/* Une prestation à DEUX mains partage la commission — chacune la moitié. */
const rdvDeux = { ...rdvComm, id: 'apd', mains: [['st1', 'st2']] } as Appointment;
const maitre2 = { ...maitre, id: 'st2', name: 'Bri S.' } as StaffMember;
dit('deux mains se partagent la commission', 500,
  commissionDetaillee(maitre, '2026-08', { ...argsC, appts: [rdvDeux], team: [maitre, maitre2] }).presta);

/* Un maître NON commissionné ne touche rien, quel que soit le barème. */
const salarie = { ...maitre, id: 'st3', name: 'Sal A.', commissionne: false } as StaffMember;
const rdvSal = { ...rdvComm, id: 'aps', master: 'Sal A.' } as Appointment;
dit('un non-commissionné ne touche rien', 0,
  commissionDetaillee(salarie, '2026-08', { ...argsC, appts: [rdvSal], team: [salarie] }).presta);

/* ── UN PRIX DÉJÀ ÉMIS NE SE RETARIFE PLUS — 3 septembre 2026 ──────
   « Quand je modifie un prix dans mon catalogue pour des raisons de tests ou de
   nouveau prix, ne pas réajuster toutes les lignes des anciennes factures.
   Regardez le KÒKÒ Suivi : je l'ai mis à 500 F et il a remis à jour une facture
   du 31 juillet. Seules les factures à venir prennent ces prix » (Yéman).

   `priceOf` REND LE PRIX D'AUJOURD'HUI. C'est ce qu'il faut pour émettre, et
   exactement ce qu'il ne faut pas pour réparer : un document remis à une
   cliente est une trace, pas une vue. */
pose([ligneFacture('KƆKLƆ™ Essentiel', 10_000), ligneFacture('SÍNSIN™ Essentiel', 20_000)]);
invoicesStore.set((prev) => prev.map((x) => ({ ...x, status: 'envoyée' as const })));
const avantPrix = invoiceTotal(piece());
/* Le catalogue a baissé de moitié depuis : la pièce ne doit pas le savoir. */
alignerFacturesDuRituel(appt(['a', 'b']), byId, (s) => s.priceXof / 2);
dit('les prix de la pièce émise ne bougent pas', [10_000, 20_000],
  piece().lines.map((l) => l.unitXof));
dit('… ni son total', avantPrix, invoiceTotal(piece()));

/* UN BROUILLON, LUI, SUIT LE CATALOGUE : il n'a été remis à personne. */
pose([ligneFacture('KƆKLƆ™ Essentiel', 10_000), ligneFacture('SÍNSIN™ Essentiel', 20_000)]);
invoicesStore.set((prev) => prev.map((x) => ({ ...x, status: 'brouillon' as const })));
alignerFacturesDuRituel(appt(['a', 'b']), byId, (s) => s.priceXof / 2);
dit('le brouillon suit le catalogue', [5_000, 10_000], piece().lines.map((l) => l.unitXof));

/* UNE PRESTATION VRAIMENT NOUVELLE n'a aucun prix d'époque : elle prend celui
   du jour, faute de mieux, et c'est la SEULE ligne qui bouge. */
pose([ligneFacture('KƆKLƆ™ Essentiel', 10_000)]);
invoicesStore.set((prev) => prev.map((x) => ({ ...x, status: 'envoyée' as const })));
alignerFacturesDuRituel(appt(['a', 'b']), byId, (s) => s.priceXof / 2);
dit('l’ancienne garde son prix, la neuve prend celui du jour', [10_000, 10_000],
  piece().lines.filter((l) => l.label !== 'Ajustement · prix consenti ce jour-là').map((l) => l.unitXof));

/* UNE PIÈCE PAYÉE GARDE SES PRIX AUSSI, et son total encore plus : c'est de
   l'argent reçu. */
pose([ligneFacture('KƆKLƆ™ Essentiel', 10_000), ligneFacture('SÍNSIN™ Essentiel', 20_000)]);
const avantPayee = invoiceTotal(piece());
alignerFacturesDuRituel(appt(['a', 'b']), byId, (s) => s.priceXof * 3);
dit('la pièce payée garde ses prix', [10_000, 20_000], piece().lines.map((l) => l.unitXof));
dit('… et son total', avantPayee, invoiceTotal(piece()));

/* -- UN VERSEMENT PARTIEL EST DE L'ARGENT RECU — 3 septembre 2026 --
   « Sur la facture 0012 de Mylene, elle a paye 100 000 F. Je vois le montant de
   la facture envoyee 168 000 F, mais dans les montants recus en septembre je
   dois avoir la trace du montant paye de 100 000 F » (Yeman).

   Le compte du mois ne connaissait que deux etats : soldee, donc tout ; pas
   soldee, donc rien. Cent mille francs encaisses par cheque n'apparaissaient
   nulle part, et le reste annoncait 168 000 F la ou la Maison n'attend que
   68 000. Le juge est `invoiceRegleXof`, deja en place — c'est la feuille qui
   ne l'appelait pas. */
const partielle = {
  id: 'inv-p', branchId: 'br', kind: 'facture', number: 'MND-2026-0012', clientId: 'c1',
  date: '2026-09-01', lines: [ligneFacture('La Juste Cadence', 168_000)],
  globalDiscountPct: 0, theme: 'Aube', status: 'envoyée',
  payments: [{ id: 'v1', date: '2026-08-28', amountXof: 100_000, method: 'Chèque' }],
} as unknown as Invoice;
dit('le journal dit ce qui est entre', 100_000, invoiceRegleXof(partielle));
dit('… et ce qui reste du', 68_000, invoiceResteXof(partielle));
/* LA PIECE N'EST PAS SOLDEE POUR AUTANT : le statut suit l'argent, il ne le
   decide pas. */
dit('une piece a moitie reglee n’est pas soldee', false, invoiceSoldee(partielle));
const soldee = { ...partielle, payments: [{ id: 'v1', date: '2026-08-28', amountXof: 168_000, method: 'Chèque' }] } as unknown as Invoice;
dit('… et une piece entierement reglee l’est', true, invoiceSoldee(soldee));

/* -- TOUT RITUEL PORTE SON PRIX — 3 septembre 2026 ----------------
   « Le RDV d'Adjaratou du 2 septembre est de 50 000 F mais dans le carnet il
   affiche 48 000 F. D'ou vient ce chiffre ? Corrige-moi ca une fois pour de
   bon » (Yeman).

   Le prix ne se figeait que pour une tete personnalisee ; pour toutes les
   autres, la somme se REFAISAIT au catalogue du jour ou on regarde. Deux
   rituels identiques de juillet et de septembre affichaient deux montants des
   qu'un prix ou une longueur avait bouge. */
const rituelFige = { ...appt(['a', 'b']), priceXof: 50_000 } as Appointment;
const rituelNu = appt(['a', 'b']);
dit('un prix fige fait foi', 50_000, apptTotalXof(rituelFige, byId));
/* SANS PRIX FIGE, la somme se refait au catalogue — c'est exactement ce que la
   modale ne laisse plus arriver, puisqu'elle fige a l'enregistrement. */
dit('sans prix fige, le catalogue decide', 30_000, apptTotalXof(rituelNu, byId));
/* LA REGLE DES SERIES RESTE AU-DESSUS : une seance 2+ ne vaut rien, prix fige
   ou non. */
dit('une seance 2 ne vaut rien, meme figee', 0,
  apptTotalXof({ ...rituelFige, seriesIndex: 2 } as Appointment, byId));
/* ET LES REMISES S'APPLIQUENT APRES le prix fige, jamais dedans. */
dit('la remise mord sur le prix fige', 45_000,
  apptNetXof({ ...rituelFige, discountPct: 10 } as Appointment, byId));

/* -- UNE PIECE A ZERO EST DEJA SOLDEE — 4 septembre 2026 ----------
   « Comment solder une facture a 0 F ? » (Yeman). Le juge de l'argent le sait
   deja : rien a recevoir, donc rien ne manque. C'est le STATUT qui restait
   « envoyee », et l'ecran qui demandait un moyen de paiement pour une somme qui
   n'existe pas. */
const aZero = {
  id: 'inv-0', branchId: 'br', kind: 'facture', number: 'F-0', clientId: 'c1',
  date: '2026-09-04', lines: [ligneFacture('Rituel offert', 0)],
  globalDiscountPct: 0, theme: 'Aube', status: 'envoyée',
} as unknown as Invoice;
dit('une piece a zero ne vaut rien', 0, invoiceTotal(aZero));
dit('… elle est deja soldee', true, invoiceSoldee(aZero));
dit('… et ne reclame rien', 0, invoiceResteXof(aZero));
/* ET UNE PIECE COUVERTE PAR UN ABONNEMENT tombe au meme endroit : le rituel
   vaut 0 F, la piece aussi, et aucun moyen de paiement n'a de sens. */
dit('une piece entierement remisee aussi', true,
  invoiceSoldee({ ...aZero, lines: [ligneFacture('Rituel', 20_000)], globalDiscountXof: 20_000 } as unknown as Invoice));

/* -- UNE PIECE A ZERO EST UNE ATTESTATION — 4 septembre 2026 ------
   « Je ne vois toujours pas le bouton sur le RDV. La facture ne peut pas etre
   emise » (Yeman).

   LE GARDE REFUSAIT TOUT RITUEL QUI NE DOIT RIEN. Le raisonnement etait juste
   pour une RECLAMATION, mais il confondait deux papiers : une cliente dont le
   rituel est couvert par son abonnement a droit a une PIECE, qui dit ce qui a
   ete fait, ce que cela vaut, et pourquoi elle ne doit rien. */
invoicesStore.set(() => []);
const rituelCouvert = {
  ...appt(['a', 'b']), id: 'ap-couv', invoiceId: undefined,
  coveredBySub: true, priceXof: 0,
} as Appointment;
const emise = factureAEnvoyer(rituelCouvert, byId, 'br');
dit('la piece d’un rituel couvert s’emet', true, emise.ok);
/* ELLE NAIT SOLDEE, jamais « envoyee » : une piece qui ne reclame rien ne doit
   pas aller grossir les impayes du mois. */
dit('… et elle nait soldee', 'payée', emise.ok ? emise.inv.status : null);
dit('… elle ne reclame rien', 0, emise.ok ? invoiceResteXof(emise.inv) : -1);
/* ELLE DIT POURQUOI. Un papier a zero sans un mot se lit comme une erreur de la
   Maison, et c'est la cliente qui appelle pour comprendre. */
dit('… et elle dit pourquoi', true,
  emise.ok ? (emise.inv.note ?? '').includes('couvert par son abonnement') : false);
/* ON N'EN EMET PAS DEUX : la seconde demande rend la premiere. */
const encore = factureAEnvoyer(rituelCouvert, byId, 'br');
dit('la seconde demande rend la premiere', true, encore.ok && encore.deja);

/* -- LA PIECE VA AU PAYEUR DU FOYER — 15 decembre 2026 -------------
   « Quand je termine la seance la facture doit aller directement chez son
   mari » (Yeman). « Terminer la seance » emet par `factureAEnvoyer` ; la
   piece se mettait au nom de la soignee, et l'envoi (qui ecrit au
   `clientId`) partait chez elle. Meme regle que la voie « Encaisser » :
   le geste offert, puis le ★ payeur du compte famille, puis elle-meme. */
invoicesStore.set(() => []);
const clientesDAvant = clientsStore.get();
const foyersDAvant = familiesStore.get();
familiesStore.set(() => [{ id: 'fam-p', branchId: 'br', name: 'Famille P', payerClientId: 'payeur' } as Family]);
clientsStore.set(() => [
  { id: 'c1', name: 'La Soignee', familyId: 'fam-p' },
  { id: 'payeur', name: 'Le Payeur', familyId: 'fam-p', payeuseSeulement: true },
  { id: 'seule', name: 'Sans Foyer' },
] as unknown as Client[]);
const duFoyer = factureAEnvoyer({ ...appt(['a']), id: 'ap-foyer', status: 'honoré', invoiceId: undefined } as Appointment, byId, 'br');
dit('la piece d une tete du foyer est au nom du payeur', 'payeur', duFoyer.ok ? duFoyer.inv.clientId : null);
dit('… la soignee y est nommee en mention', 'c1', duFoyer.ok ? duFoyer.inv.forClientId : null);
dit('… et le nom porte est celui du payeur', 'Le Payeur', duFoyer.ok ? duFoyer.inv.clientName : null);
dit('… elle reclame le rituel', 10_000, duFoyer.ok ? invoiceResteXof(duFoyer.inv) : -1);
const sansFoyer = factureAEnvoyer({ ...appt(['a']), id: 'ap-seule', clientId: 'seule', status: 'honoré', invoiceId: undefined } as Appointment, byId, 'br');
dit('sans foyer, la piece reste a son nom, sans mention', ['seule', null], sansFoyer.ok ? [sansFoyer.inv.clientId, sansFoyer.inv.forClientId ?? null] : null);
const offert = factureAEnvoyer({ ...appt(['a']), id: 'ap-offert', offertPar: 'seule', status: 'honoré', invoiceId: undefined } as Appointment, byId, 'br');
dit('le geste offert passe avant le foyer', ['seule', 'c1'], offert.ok ? [offert.inv.clientId, offert.inv.forClientId ?? null] : null);
clientsStore.set(() => clientesDAvant);
familiesStore.set(() => foyersDAvant);
invoicesStore.set(() => []);


/* ══ LA PIÈCE VAUT LE RITUEL, TOUJOURS ═════════════════════════════
   « Quand j'émets la facture du RDV de S. au lieu de 85 000 F je reçois une
   facture de 70 000 F avec des montants qui ne sont pas conformes au RDV »
   (Yéman, 4 septembre 2026).

   L'INVARIANT SE JUGE ICI : somme des lignes nettes − remise globale = le net
   du rendez-vous. Aucun franc ne s'évapore, aucun ne s'invente. */
const netDe = (r: { lines: InvoiceLine[]; remiseGlobaleXof: number }): number =>
  r.lines.reduce((n, l) => n + ligneNetXof(l), 0) - r.remiseGlobaleXof;

/* LE CAS EXACT DU 4 SEPTEMBRE. Quatre gestes au tarif de la tête (Nano, 427
   locks), le shampoing à moitié prix, un rituel qui vaut 85 000 F. */
const rituelDeSeptembre = lignesDuRituelPiece({
  gestes: [
    { nom: 'KLƆKLƆ™ Essentiel', pleinXof: 10_000, remisePct: 50 },
    { nom: 'DÀNDÀN™ Le Soin Ultra-Hydratant', pleinXof: 25_000 },
    { nom: 'SÍNSIN™ Essentiel · La Reprise', pleinXof: 40_000 },
    { nom: 'FÍNFÍN™ Légère · La Réparation Douce', pleinXof: 15_000 },
  ],
  netXof: 85_000,
  libelleNu: 'Rituel',
});
dit('quatre gestes, quatre lignes', 4, rituelDeSeptembre.lines.length);
dit('… le shampoing garde son prix plein', 10_000, rituelDeSeptembre.lines[0].unitXof);
dit('… et porte sa remise, pour qu’elle se voie', 50, rituelDeSeptembre.lines[0].discountPct);
dit('… la reprise est au tarif de la tête', 40_000, rituelDeSeptembre.lines[2].unitXof);
dit('… aucun ajustement n’est nécessaire', 0, rituelDeSeptembre.remiseGlobaleXof);
dit('… et la pièce vaut le rituel', 85_000, netDe(rituelDeSeptembre));

/* ── LES LIGNES VALENT MOINS QUE LE RITUEL ────────────────────────
   C'est la faute du 4 septembre : le total tombait à la somme des lignes et la
   Maison sous-facturait de 15 000 F sans que rien ne le dise. */
const consenti = lignesDuRituelPiece({
  gestes: [{ nom: 'Une reprise', pleinXof: 20_000 }],
  netXof: 35_000,
  libelleNu: 'Rituel',
});
dit('un prix consenti au-dessus du barème s’écrit en clair', 2, consenti.lines.length);
dit('… et vaut la différence', 15_000, consenti.lines[1].unitXof);
dit('… la pièce vaut le rituel', 35_000, netDe(consenti));
dit('… sans remise globale', 0, consenti.remiseGlobaleXof);

/* ── LES LIGNES VALENT PLUS ───────────────────────────────────────
   Forfait ponctuel, remise du rendez-vous, remise famille : l'écart se
   RETRANCHE, et il se nomme. */
const forfait = lignesDuRituelPiece({
  gestes: [
    { nom: 'Un shampoing', pleinXof: 10_000 },
    { nom: 'Une reprise', pleinXof: 40_000 },
  ],
  netXof: 45_000,
  libelleNu: 'Rituel',
});
dit('un forfait se dit en remise globale', 5_000, forfait.remiseGlobaleXof);
dit('… sans toucher aux lignes', [10_000, 40_000], forfait.lines.map((l) => l.unitXof));
dit('… et la pièce vaut le rituel', 45_000, netDe(forfait));

/* ── LA REMISE EN FRANCS SUIT LE POURCENTAGE ──────────────────────
   Le % d'abord, les F ensuite : c'est l'ordre du rendez-vous, et l'inverser
   changerait le montant réclamé. */
const deuxRemises = lignesDuRituelPiece({
  gestes: [{ nom: 'Une reprise', pleinXof: 40_000, remisePct: 10, remiseXof: 6_000 }],
  netXof: 30_000,
  libelleNu: 'Rituel',
});
dit('le pourcentage puis les francs', 30_000, netDe(deuxRemises));
dit('… la ligne garde son prix plein', 40_000, deuxRemises.lines[0].unitXof);

/* ── AUCUNE PRESTATION RECONNUE ───────────────────────────────────
   Une fiche disparue du catalogue ne doit pas faire une pièce vide : elle
   porte le rituel entier sous son nom. */
const nu = lignesDuRituelPiece({ gestes: [], netXof: 52_000, libelleNu: 'Rituel du 4 septembre' });
dit('une pièce nue porte le rituel entier', 1, nu.lines.length);
dit('… à son net', 52_000, netDe(nu));
dit('… sous son nom', 'Rituel du 4 septembre', nu.lines[0].label);

/* ── UN RITUEL COUVERT NE RÉCLAME RIEN ────────────────────────────
   Couvert par l'abonnement, ou offert : les lignes disent ce qui a été fait,
   la remise globale dit pourquoi il n'y a rien à payer. */
const couvert = lignesDuRituelPiece({
  gestes: [{ nom: 'Une reprise', pleinXof: 40_000 }],
  netXof: 0,
  libelleNu: 'Rituel',
});
dit('un rituel couvert montre quand même son geste', 40_000, couvert.lines[0].unitXof);
dit('… et ne réclame rien', 0, netDe(couvert));

/* ══ LES FACTURES QUI ATTENDENT LEUR RÈGLEMENT — 7 septembre 2026 ═══
   « Les 17 factures à régler doivent mener exactement aux 17 » (Yéman). Le
   Tableau de bord et la page Factures lisent le même juge ; le nombre lu sur
   l'un est la liste ouverte sur l'autre.

   ON ÔTE CELLES DÉJÀ COMPTÉES DANS LES IMPAYÉS ÉCHUS : la même somme lue deux
   fois ferait croire à une dette double. */
const svcAttente = new Map<string, Service>([
  ['s1', { id: 's1', name: 'Rituel', priceXof: 10_000, durationMin: 60, categoryId: 'c', palier: 'Fondation', sessions: 1, master: '', order: 0, hidePrice: false } as Service],
]);
const pieceAttente = (id: string, status: Invoice['status'], kind: Invoice['kind'] = 'facture', branchId = 'br'): Invoice =>
  ({ id, branchId, kind, status, number: id, clientId: 'c1', date: '2026-09-01', lines: [ligneFacture('Rituel', 10_000)] } as Invoice);
const rdvEchu = { id: 'r1', branchId: 'br', clientId: 'c1', serviceIds: ['s1'], date: '2026-08-20', time: '10:00', master: 'M', status: 'honoré', invoiceId: 'inv-echue', paidXof: 0 } as Appointment;
const rdvAVenir = { ...rdvEchu, id: 'r2', date: '2026-09-20', status: 'confirmé', invoiceId: 'inv-avenir' } as Appointment;
const AUJ7 = '2026-09-07';
const pieces = [
  pieceAttente('inv-libre', 'envoyée'),         // émise, non soldée, aucun rendez-vous → à régler
  pieceAttente('inv-echue', 'envoyée'),         // portée par un rendez-vous échu impayé → déjà dans les impayés
  pieceAttente('inv-avenir', 'envoyée'),        // portée par un rendez-vous à venir → à régler (pas encore échue)
  pieceAttente('inv-payee', 'payée'),           // soldée → rien à régler
  pieceAttente('inv-brouillon', 'brouillon'),   // pas émise → rien à régler
  pieceAttente('dev-1', 'envoyée', 'devis'),    // un devis n'est pas une créance
  pieceAttente('inv-ailleurs', 'envoyée', 'facture', 'autre'), // une autre branche
];
dit('les factures qui attendent sont celles-là', ['inv-libre', 'inv-avenir'],
  facturesQuiAttendent(pieces, [rdvEchu, rdvAVenir], svcAttente, 'br', AUJ7).map((i) => i.id));
/* SANS RENDEZ-VOUS ÉCHU, LA PIÈCE QU'IL PORTAIT REDEVIENT À RÉGLER : c'est
   l'exclusion qui est conditionnelle, pas la pièce. */
dit('… et sans rendez-vous échu, l’échue revient', ['inv-libre', 'inv-echue', 'inv-avenir'],
  facturesQuiAttendent(pieces, [rdvAVenir], svcAttente, 'br', AUJ7).map((i) => i.id));
/* UN RENDEZ-VOUS ÉCHU MAIS SOLDÉ NE PORTE RIEN : il n'est pas dans les impayés,
   donc sa pièce, si elle reste « envoyée », est bien à régler ici. */
dit('… un rendez-vous échu soldé n’ôte rien', true,
  facturesQuiAttendent(pieces, [{ ...rdvEchu, paidXof: 10_000 } as Appointment], svcAttente, 'br', AUJ7)
    .some((i) => i.id === 'inv-echue'));

/* ══ LES RÈGLEMENTS DE RITUEL SANS PIÈCE ENTRENT AU REGISTRE ═════════
   « Où trouver les encaissements de Reprise 2025 pour les éditer ? » (Yéman,
   7 septembre 2026). Nulle part : le registre ne lisait que les factures, et
   la saisie en série n'en crée pas. Des dizaines d'encaissements réels, dans
   une caisse nommée, invisibles du seul écran qui prétend montrer TOUT. */
const rdvSerie = {
  id: 'ap-serie', branchId: 'br', clientId: 'c9', serviceIds: ['s1'],
  date: '2025-07-31', time: '11:00', master: 'M', status: 'honoré',
  paidXof: 90_000,
  payments: [
    { id: 'pm-serie', amountXof: 90_000, date: '2025-07-31', method: 'Espèces', cashbox: 'Reprise 2025', note: 'Série · reprise' },
  ],
} as Appointment;
const rdvFacture = {
  ...rdvSerie, id: 'ap-piece', invoiceId: 'inv-x',
  payments: [{ id: 'pm-piece', amountXof: 10_000, date: '2026-09-01', method: 'Espèces', invoiceId: 'inv-x' }],
} as Appointment;
const registre = buildReceipts({
  branchId: 'br', invoices: [], online: [], appointments: [rdvSerie, rdvFacture],
  credits: [], formation: [], abonnements: [],
  nameOf: () => 'T.', apptLabel: () => 'Rituel de la série',
});
const ligneSerie = registre.find((r) => r.id === 'r-rdv-pm-serie');
dit('le versement de la série entre au registre', true, !!ligneSerie);
dit('… dans sa caisse, à sa date', ['Reprise 2025', '2025-07-31', 90_000],
  [ligneSerie?.cashbox, ligneSerie?.date, ligneSerie?.amountXof]);
dit('… et il dit son rendez-vous', 'ap-serie', ligneSerie?.apptId);
/* UN VERSEMENT LIÉ À UNE PIÈCE SORT PAR ELLE : le reprendre ici le compterait
   deux fois — la faute la plus chère d'un registre. */
dit('un versement porté par une pièce ne double pas', false,
  registre.some((r) => r.id === 'r-rdv-pm-piece'));
/* ET LA LIGNE SAIT D'OÙ ELLE VIENT : c'est ce qui permet de l'effacer
   proprement, et d'ouvrir l'écran d'encaissement du rendez-vous en un clic. */
dit('la cible d’un versement de rituel', { source: 'rituel', apptId: 'ap-serie', paymentId: 'pm-serie' },
  cibleDeLEncaissement({ id: 'r-rdv-pm-serie', apptId: 'ap-serie' } as never));
dit('… et sans rendez-vous, aucune cible', null,
  cibleDeLEncaissement({ id: 'r-rdv-pm-serie' } as never));

/* ══ LA PIÈCE D'UN RITUEL DÉJÀ RÉGLÉ — 7 septembre 2026 ══════════════
   « J'ai toujours des rituels sans pièce en janvier, février, mars… »
   (Yéman). L'émission doit créer la pièce ET monter les versements dessus :
   sans cela, `invoiceReglements` en inventait un, daté du jour de la pièce et
   sans tiroir — la caisse Reprise 2025 disparaissait du registre au moment
   même où le papier naissait. */
const svcEmission = new Map<string, Service>([
  ['s-em', { id: 's-em', name: 'SÍNSIN™ · La Reprise', priceXof: 37_000, durationMin: 60, categoryId: 'c', palier: 'Fondation', sessions: 1, master: '', order: 0, hidePrice: false } as Service],
]);
const rdvRegle = {
  id: 'ap-em', branchId: 'br-em', clientId: 'c-em', clientName: 'E. A.', serviceIds: ['s-em'],
  date: '2025-01-12', time: '11:00', master: 'M', status: 'honoré',
  priceXof: 37_000, paidXof: 37_000,
  payments: [{ id: 'pm-em', amountXof: 37_000, date: '2025-01-12', method: 'Espèces', cashbox: 'Reprise 2025', note: 'Reprise 2025' }],
} as Appointment;
appointmentsStore.set(() => [rdvRegle]);
invoicesStore.set(() => []);

const em1 = emettreLaPieceDuRituelRegle(rdvRegle, svcEmission, 'br-em');
/* Depuis V6 (15 décembre 2026), l'émission rend aussi l'identifiant de la
   pièce : Encaissements ouvre Factures sur elle. */
dit('la pièce s’émet', { ok: true, deja: false, pieceId: invoicesStore.get()[0]?.id }, em1);
dit('… et nomme la pièce qu’elle a écrite', true, !!em1.ok && typeof (em1 as { pieceId?: string }).pieceId === 'string' && (em1 as { pieceId?: string }).pieceId === invoicesStore.get()[0]?.id);
const pieceEmise = invoicesStore.get()[0];
dit('… datée du jour du rituel, soldée, liée', ['2025-01-12', 'payée', 'ap-em'],
  [pieceEmise?.date, pieceEmise?.status, pieceEmise?.apptId]);
/* LES VERSEMENTS MONTENT TELS QUELS : date, moyen, caisse. C'est tout le
   point — la trace de l'argent ne se réécrit pas quand le papier arrive. */
dit('… et son versement garde sa caisse et sa date',
  [37_000, '2025-01-12', 'Espèces', 'Reprise 2025'],
  [pieceEmise?.payments?.[0]?.amountXof, pieceEmise?.payments?.[0]?.date,
   pieceEmise?.payments?.[0]?.method, pieceEmise?.payments?.[0]?.cashbox]);
const rdvApres = appointmentsStore.get()[0];
dit('le rendez-vous nomme sa pièce, des deux côtés', true,
  rdvApres.invoiceId === pieceEmise?.id && rdvApres.payments?.[0]?.invoiceId === pieceEmise?.id);

/* AU REGISTRE : une seule ligne, de FACTURE, dans sa caisse — et plus aucune
   ligne « rituel sans pièce ». Compter deux fois est la faute la plus chère. */
const registreApres = buildReceipts({
  branchId: 'br-em', invoices: invoicesStore.get(), online: [], appointments: appointmentsStore.get(),
  credits: [], formation: [], abonnements: [], nameOf: () => 'E. A.', apptLabel: () => 'Reprise',
});
dit('au registre : une ligne de facture, zéro sans pièce',
  [1, 0],
  [registreApres.filter((r) => r.kind === 'facture').length,
   registreApres.filter((r) => r.kind === 'rituel').length]);
dit('… dans la caisse Reprise 2025', 'Reprise 2025',
  registreApres.find((r) => r.kind === 'facture')?.cashbox);

/* REJOUER NE DOUBLE RIEN : la seconde émission retrouve la pièce. */
const em2 = emettreLaPieceDuRituelRegle(appointmentsStore.get()[0], svcEmission, 'br-em');
dit('rejouer retrouve la pièce', true, em2.ok && em2.deja);
dit('… sans pièce jumelle ni versement doublé', [1, 1],
  [invoicesStore.get().length, invoicesStore.get()[0]?.payments?.length ?? 0]);

/* ══ LA PORTE DE SORTIE EST LA DERNIÈRE LIGNE — 7 septembre 2026 ═════
   Elle avait glissé au milieu du fichier : des dizaines d'assertions
   s'exécutaient APRÈS « Tout passe. », et un échec s'y imprimait sans faire
   échouer la commande. La garantie était creuse. Deux gardes désormais : la
   porte est en dernier, et `dit` marque lui-même le code de sortie — un
   ajout posé derrière la porte ne pourra plus passer vert. */
console.log(ko === 0 ? '\nTout passe.' : `\n${ko} ÉCHEC(S).`);
process.exit(ko === 0 ? 0 : 1);
