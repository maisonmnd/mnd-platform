/* LE PROGRAMME DU DEVIS, ÉPROUVÉ — 18 décembre 2026 (Rubis, lot 3a).
   `node scripts/verifie-le-programme-du-devis.mjs` ; `--prouve` remet chaque panne.

     A. L'ACOMPTE DU DEVIS : ce qui est reçu sur la pièce (jamais un avoir),
        son jour ;
     B. L'ACOMPTE PORTÉ À LA SÉANCE : reconnu reçu, marqué « sur le devis »,
        jamais sur une séance faite ou annulée, jamais par-dessus un acompte
        du comptoir, une seule fois ;
     C. LE PROGRAMME : une venue par semaine, L37 (la remise et l'acompte
        d'abord sur la séance, le reste à la suite), le réglé et le reste,
        les états, les jours (posé, choisi sur son téléphone, compté) ;
     D. « À CHAQUE VENUE », UNE LIGNE PAR VENUE (Rubis) : la somme ne bouge
        pas, la séance ne prend que la sienne ;
     E. SES MOTS (Ma Couronne) ;
     F. LE REGISTRE : l'argent du devis compté une fois ;
     G. LE CÂBLAGE : la Facturation, la consultation, la fiche, Ma Couronne,
        la fonction du devis ;
     H. LES VENUES D'APRÈS ET LE SURPLUS (lot 3b) : une venue posée n'est
        jamais la séance, la fenêtre la reçoit avec ses soins et son jour,
        L37 porte à chaque venue sa part de l'acompte, la fonction suit la
        même règle (calculée, pas seulement lue).
   Aucune donnée réelle : des têtes inventées. Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import type { Appointment } from '../src/shared/agenda';
import type { Invoice, InvoiceLine, InvoicePayment, Payment } from '../src/shared/finance';
import {
  acompteDuDevisALaSeance, acompteDuDevisALaVenue, acompteRecuSurLeDevis, jourDeLaVenueDit, motsPourElle, programmeAMontrer, programmeDuDevis,
  type RdvDuProgramme,
} from '../src/shared/programme-du-devis-pur';
import { estUneVenueDApres, seanceDuDevis, semainesDApres, venueDuDevis, venueDuDevisAPoser } from '../src/shared/devis-lisible-pur';
import { acompteAEnvoyer } from '../src/shared/devis-remis-pur';
/* Module virtuel du lanceur : les aides pures de la fonction devis-en-direct, découpées dans son fichier. */
import { partDeLAcompteALaSeance } from 'virtuel:fonction-du-devis';
import { lignesDuDevis, seanceDesLignes, type PropositionEcrite } from '../src/shared/rubis-effets-pur';
import { buildReceipts } from '../src/shared/receipts';

const ascii = (s: string): string => s.replace(/[«»]/g, '"').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown): void => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(String(JSON.stringify(obtenu)))}`}`);
  if (!ok) console.log(`       attendu ${ascii(String(JSON.stringify(attendu)))}`);
};
const lis = (rel: string): string => {
  const copie = process.env.PROGRAMME_PANNE_FICHIER === rel ? process.env.PROGRAMME_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};

const ligne = (id: string, label: string, unitXof: number, o: Partial<InvoiceLine> = {}): InvoiceLine =>
  ({ id, label, qty: 1, unitXof, discountPct: 0, ...o }) as InvoiceLine;
const verse = (id: string, amountXof: number, date: string, method = 'KkiaPay'): InvoicePayment =>
  ({ id, amountXof, date, method }) as InvoicePayment;
const piece = (o: Partial<Invoice> & { id: string }): Invoice => ({
  number: `MND-D-BANC-${o.id}`, kind: 'devis', clientId: 'cl-banc', branchId: 'b-banc', date: '2026-12-18',
  lines: [], status: 'acceptée', globalDiscountPct: 0, ...o,
}) as Invoice;

/* Le devis du banc : la séance 60 000 F (deux soins), puis 15 000 F à la semaine 4 et 15 000 F à la semaine 8 ;
   une remise de 10 000 F ; l'acompte réglé sur sa page, 30 000 F. */
const LIGNES = [
  ligne('l1', 'Soin du banc', 40000), ligne('l2', 'Coiffure du banc', 20000),
  ligne('l3', 'Entretien du banc', 15000, { semaine: 4 }), ligne('l4', 'Entretien du banc', 15000, { semaine: 8 }),
  ligne('l5', 'Consultation privée', 0, { evaluation: { sorte: 'privee' } }),
];
const DEVIS = piece({
  id: 'dv1', lines: LIGNES, globalDiscountXof: 10000, status: 'confirmé',
  payments: [verse('kkia-TXBANC1', 30000, '2026-12-18')],
  lienDuDevis: { jeton: 'j-banc', paiement: { le: '2026-12-18T10:00:00.000Z', montantXof: 30000, moyen: 'en-ligne', transactionId: 'TXBANC1' } } as Invoice['lienDuDevis'],
});
const SEANCE: RdvDuProgramme = { id: 'rdv-s', clientId: 'cl-banc', devisId: 'dv1', status: 'confirmé', date: '2026-12-22', time: '10:00' };

/* ══ A · L'ACOMPTE DU DEVIS ══════════════════════════════════════════ */
dit('A1 le versement en ligne du devis est son acompte, a son jour', { montantXof: 30000, le: '2026-12-18' }, acompteRecuSurLeDevis(DEVIS));
dit('A2 un avoir n est pas un acompte', { montantXof: 0 },
  acompteRecuSurLeDevis(piece({ id: 'x', payments: [verse('a1', 5000, '2026-12-18', 'Avoir')] })));
dit('A3 deux versements : la somme, au premier jour', { montantXof: 45000, le: '2026-12-17' },
  acompteRecuSurLeDevis(piece({ id: 'x', payments: [verse('p2', 15000, '2026-12-18', 'Espèces'), verse('p1', 30000, '2026-12-17')] })));

/* ══ B · L'ACOMPTE PORTÉ À LA SÉANCE ═════════════════════════════════ */
dit('B1 la seance posee reconnait l acompte du devis, marque sur le devis',
  { depositXof: 30000, depositConfirmed: true, depositConfirmedAt: '2026-12-18', depositSurLeDevis: 'dv1' }, acompteDuDevisALaSeance(DEVIS, SEANCE));
dit('B2 un acompte demande (pas recu) est remplace par l argent du devis',
  { depositXof: 30000, depositConfirmed: true, depositConfirmedAt: '2026-12-18', depositSurLeDevis: 'dv1' },
  acompteDuDevisALaSeance(DEVIS, { ...SEANCE, depositXof: 24000, depositConfirmed: false }));
dit('B3 rien sur une seance faite', null, acompteDuDevisALaSeance(DEVIS, { ...SEANCE, status: 'honoré' }));
dit('B4 rien sur une seance annulee', null, acompteDuDevisALaSeance(DEVIS, { ...SEANCE, status: 'annulé' }));
dit('B5 un acompte recu au comptoir reste le sien', null, acompteDuDevisALaSeance(DEVIS, { ...SEANCE, depositXof: 20000, depositConfirmed: true }));
dit('B6 deja porte au meme montant : rien', null,
  acompteDuDevisALaSeance(DEVIS, { ...SEANCE, depositXof: 30000, depositConfirmed: true, depositSurLeDevis: 'dv1' }));
dit('B7 un second versement sur le devis : la seance suit la somme', 45000,
  acompteDuDevisALaSeance({ ...DEVIS, payments: [...(DEVIS.payments ?? []), verse('p-acc', 15000, '2026-12-19', 'Espèces')] },
    { ...SEANCE, depositXof: 30000, depositConfirmed: true, depositSurLeDevis: 'dv1' })?.depositXof);
dit('B8 rien sans argent sur le devis', null, acompteDuDevisALaSeance({ ...DEVIS, payments: [] }, SEANCE));
dit('B9 rien sur un rendez-vous d un autre devis', null, acompteDuDevisALaSeance(DEVIS, { ...SEANCE, devisId: 'autre' }));

/* ══ C · LE PROGRAMME ═══════════════════════════════════════════════ */
const resume = (p: ReturnType<typeof programmeDuDevis>) => p && p.venues.map((v) => [v.titre, v.prixXof, v.deduitXof, v.aPayerXof, v.regleXof, v.resteXof, v.etat]);
{
  const p = programmeDuDevis(DEVIS, { rdvs: [SEANCE], factures: [] });
  dit('C1 trois venues : la seance, semaine 4, semaine 8 ; L37 : remise et acompte sur la seance', [
    ['La séance', 60000, 40000, 20000, 0, 20000, 'posee'].map(String),
    ['Semaine 4', 15000, 0, 15000, 0, 15000, 'a-poser'].map(String),
    ['Semaine 8', 15000, 0, 15000, 0, 15000, 'a-poser'].map(String),
  ], resume(p)?.map((x) => x.map(String)));
  dit('C2 les chiffres : a payer 80 000, regle 30 000 (l acompte), reste 50 000',
    [80000, 10000, 30000, '2026-12-18', 30000, 50000], [p?.totalXof, p?.remiseXof, p?.acompteXof, p?.acompteLe, p?.regleXof, p?.resteXof]);
  dit('C3 la consultation privee n est pas une venue ni un soin', ['Soin du banc', 'Coiffure du banc'], p?.venues[0].soins);
  dit('C4 les jours : la seance posee, puis comptes depuis elle', ['22 décembre · 10 h', 'Vers le 19 janvier', 'Vers le 16 février'].map(ascii),
    p?.venues.map((v) => ascii(jourDeLaVenueDit(v))));
  dit('C5 la prochaine : la seance', 'La séance', p?.prochaine?.titre);
}
{
  /* L37 : un acompte plus grand que la séance passe à la venue suivante. */
  const gros = { ...DEVIS, payments: [verse('kkia-TXBANC2', 70000, '2026-12-18')] };
  const p = programmeDuDevis(gros, { rdvs: [SEANCE], factures: [] });
  dit('C6 L37 : ce qui depasse la seance passe a la semaine 4, puis a la semaine 8', [[60000, 0], [15000, 0], [5000, 10000]],
    p?.venues.map((v) => [v.deduitXof, v.aPayerXof]));
  dit('C7 une seance couverte se dit deja reglee', 'Au Carnet · déjà réglée', p?.venues[0].etatDit);
}
{
  /* La séance faite, sa facture réglée : l'acompte monté sur la facture n'est pas recompté. */
  const facture = piece({
    id: 'f1', kind: 'facture', number: 'MND-BANC-F1', status: 'payée', apptId: 'rdv-s',
    lines: [ligne('fl1', 'Soin du banc', 40000), ligne('fl2', 'Coiffure du banc', 20000)], globalDiscountXof: 10000,
    payments: [verse('ac', 30000, '2026-12-18', 'Acompte'), verse('es', 20000, '2026-12-22', 'Espèces')],
  });
  const p = programmeDuDevis(DEVIS, { rdvs: [{ ...SEANCE, status: 'honoré', depositXof: 30000, depositConfirmed: true, depositSurLeDevis: 'dv1' }], factures: [facture] });
  dit('C8 la seance faite et reglee : reglee, 20 000 regles le jour meme', ['reglee', 20000, 0], [p?.venues[0].etat, p?.venues[0].regleXof, p?.venues[0].resteXof]);
  dit('C9 l acompte compte une fois (devis + seance marquee) : regle 50 000, reste 30 000', [30000, 50000, 30000], [p?.acompteXof, p?.regleXof, p?.resteXof]);
  dit('C10 la prochaine : semaine 4, a poser', ['Semaine 4', 'a-poser', 'À poser'].map((x) => ascii(x)), [p?.prochaine?.titre, p?.prochaine?.etat, p?.prochaine?.etatDit].map((x) => ascii(String(x))));
  const sansPaiement = { ...facture, status: 'envoyée' as const, payments: [verse('ac', 30000, '2026-12-18', 'Acompte')] };
  const q = programmeDuDevis(DEVIS, { rdvs: [{ ...SEANCE, status: 'honoré' }], factures: [sansPaiement] });
  dit('C11 la seance faite, pas encore reglee : faite, reste 20 000', ['faite', 20000, 'Faite, reste à régler'].map((x) => ascii(String(x))), [q?.venues[0].etat, q?.venues[0].resteXof, q?.venues[0].etatDit].map((x) => ascii(String(x))));
}
{
  /* L'acompte reçu au comptoir, sur la séance, sans argent sur le devis. */
  const sansArgent = { ...DEVIS, payments: [], lienDuDevis: undefined };
  const p = programmeDuDevis(sansArgent, { rdvs: [{ ...SEANCE, depositXof: 25000, depositConfirmed: true, depositConfirmedAt: '2026-12-19' }], factures: [] });
  dit('C12 l acompte du comptoir compte', [25000, '2026-12-19', 25000], [p?.acompteXof, p?.acompteLe, p?.venues[0].deduitXof - 10000]);
  const q = programmeDuDevis(sansArgent, { rdvs: [{ ...SEANCE, depositXof: 24000 }], factures: [] });
  dit('C13 un acompte demande, pas recu : attendu, pas compte', [0, 24000, 0], [q?.acompteXof, q?.acompteAttenduXof, q?.regleXof]);
}
{
  /* Pas de séance au Carnet : la place qu'elle a prise sur son téléphone. */
  const surSonTel = { ...DEVIS, lienDuDevis: { ...(DEVIS.lienDuDevis as object), place: { jour: '2026-12-24', heure: '14:30' } } as Invoice['lienDuDevis'] };
  const p = programmeDuDevis(surSonTel, { rdvs: [], factures: [] });
  dit('C14 sans seance : a poser, au jour de sa place, puis compte', ['a-poser', '24 décembre · 14 h 30', 'Vers le 21 janvier'].map(ascii),
    [p?.venues[0].etat, jourDeLaVenueDit(p!.venues[0]), jourDeLaVenueDit(p!.venues[1])].map((x) => ascii(String(x))));
  const r = programmeDuDevis({ ...DEVIS, lienDuDevis: undefined }, { rdvs: [], factures: [] });
  dit('C15 sans seance ni place : a fixer', 'A fixer', ascii(jourDeLaVenueDit(r!.venues[0])));
}
{
  const offerte = piece({ id: 'dv2', lines: [ligne('a', 'Soin du banc', 20000), ligne('b', 'Retouche offerte du banc', 0, { semaine: 2 })] });
  const p = programmeDuDevis(offerte, { rdvs: [], factures: [] });
  dit('C16 une venue a 0 F est comprise', ['a-poser', 'comprise'], p?.venues.map((v) => v.etat));
  dit('C17 une facture n a pas de programme', null, programmeDuDevis({ ...offerte, kind: 'facture' }, { rdvs: [], factures: [] }));
  dit('C18 un devis sans soin n a pas de programme', null, programmeDuDevis(piece({ id: 'v', lines: [ligne('e', 'Consultation privée', 0, { evaluation: { sorte: 'privee' } })] }), { rdvs: [], factures: [] }));
  dit('C19 se montre : accepte, confirme, regle, ou avec sa seance ; pas envoye sans seance',
    [true, true, true, false, true, false],
    [programmeAMontrer({ kind: 'devis', status: 'acceptée' }, false), programmeAMontrer({ kind: 'devis', status: 'confirmé' }, false),
      programmeAMontrer({ kind: 'devis', status: 'payée' }, false), programmeAMontrer({ kind: 'devis', status: 'envoyée' }, false),
      programmeAMontrer({ kind: 'devis', status: 'envoyée' }, true), programmeAMontrer({ kind: 'facture', status: 'payée' }, true)]);
  const tout = programmeDuDevis({ ...offerte, payments: [verse('x', 20000, '2026-12-18', 'Espèces')] },
    { rdvs: [{ id: 'r2', devisId: 'dv2', clientId: 'cl-banc', status: 'honoré', date: '2026-12-18' }], factures: [] });
  dit('C20 tout regle : fini, rien a suivre', [true, null, 0], [tout?.fini, tout?.prochaine, tout?.resteXof]);
}

/* ══ D · « À CHAQUE VENUE », UNE LIGNE PAR VENUE ════════════════════ */
{
  const base = { clair: '', dit: '', deduit: false, produit: false, chezElle: false, forfait: false, minutes: 60, contient: null };
  const prop: PropositionEcrite = {
    nom: 'Confort', total: 70000, remise: 0, net: 70000,
    lignes: [
      { ...base, id: 'k-soin', nom: 'Soin du banc', n: 1, u: 30000, xof: 30000, w: 0, ven: false, ws: null },
      { ...base, id: 'k-rep', nom: 'Reprise du banc', n: 4, u: 10000, xof: 40000, w: 0, ven: true, ws: [0, 4, 8, 12] },
    ],
  } as unknown as PropositionEcrite;
  let n = 0;
  const lignes = lignesDuDevis(prop, { cible: (k) => (k === 'k-rep' ? { serviceId: 'sv-rep' } : { serviceId: 'sv-soin' }), id: () => `l${++n}` });
  dit('D1 la reprise a chaque venue : une ligne par venue, a sa semaine', [[0, 1, 10000], [4, 1, 10000], [8, 1, 10000], [12, 1, 10000]],
    lignes.filter((l) => l.serviceId === 'sv-rep').map((l) => [l.semaine ?? 0, l.qty, l.unitXof]));
  dit('D2 la somme ne bouge pas', 70000, lignes.reduce((s, l) => s + l.qty * l.unitXof, 0));
  dit('D3 la seance ne prend que sa reprise', ['sv-soin', 'sv-rep'], seanceDesLignes(lignes));
  dit('D4 la venue d apres dit son moment', 'dans 4 semaines', lignes.find((l) => l.semaine === 4)?.enClair);
  const p = programmeDuDevis(piece({ id: 'dv3', lines: lignes }), { rdvs: [], factures: [] });
  dit('D5 le programme : quatre venues', [[0, 40000], [4, 10000], [8, 10000], [12, 10000]], p?.venues.map((v) => [v.semaine, v.prixXof]));
  const bancal = { ...prop, lignes: [{ ...prop.lignes[1], xof: 35000 }] } as PropositionEcrite;
  const une = lignesDuDevis(bancal, { cible: () => ({ serviceId: 'sv-rep' }), id: () => `m${++n}` });
  dit('D6 un prix qui ne retombe pas sur les venues reste en une ligne', [[1, 35000]], une.map((l) => [l.qty, l.unitXof]));
}

/* ══ E · SES MOTS ═══════════════════════════════════════════════════ */
/* ══ I · UN AUTRE JOUR (revue du 23 décembre 2026) ══ la création après un défaisage : aucune date comptée, le Carnet la choisit. */
{
  const A = (xs: string[][]) => xs.map((x) => x.map(ascii));
  const deuxJours = piece({ id: 'dv-2j', lines: [
    ligne('d', 'Défaisage du banc', 30000), ligne('c', 'Création du banc', 100000, { semaine: 1, autreJour: true }),
    ligne('r', 'Reprise du banc', 25000, { semaine: 1, autreJour: true }), ligne('t', 'Retouche du banc', 10000, { semaine: 4 }),
  ] });
  const seance2: RdvDuProgramme = { id: 'rdv-2j', clientId: 'cl-banc', devisId: 'dv-2j', status: 'confirmé', date: '2027-01-10', time: '10:00' };
  const p = programmeDuDevis(deuxJours, { rdvs: [seance2], factures: [] });
  dit('I1 la creation se dit « un autre jour », sans date inventee ; la retouche reste comptee depuis la seance', A([['La séance', '10 janvier · 10 h'], ['Un autre jour', 'À fixer'], ['Semaine 4', 'Vers le 7 février']]), A((p?.venues ?? []).map((v) => [v.titre, jourDeLaVenueDit(v)])));
  dit('I1b … et le porte pour l ecran', [undefined, true, undefined], p?.venues.map((v) => v.autreJour));
  const venue = venueDuDevisAPoser(deuxJours, 1, () => 'sv-x', { seance: { date: '2027-01-10' }, aujourdhui: '2026-12-23' });
  dit('I2 la fenetre ne propose aucun jour pour elle, et le dit', [undefined, ascii('Devis MND-D-BANC-dv-2j · un autre jour.')], [venue.date, ascii(venue.note)]);
  dit('I2b la semaine 4, elle, garde son jour propose', '2027-02-07', venueDuDevisAPoser(deuxJours, 4, () => 'sv-x', { seance: { date: '2027-01-10' }, aujourdhui: '2026-12-23' }).date);
  const posee: RdvDuProgramme = { id: 'rdv-c', clientId: 'cl-banc', devisId: 'dv-2j', status: 'confirmé', date: '2027-01-24', time: '09:00', semaineDuDevis: 1 };
  const q = programmeDuDevis(deuxJours, { rdvs: [seance2, posee], factures: [] });
  dit('I3 la creation posee : son jour, et la retouche se compte depuis elle', A([['Un autre jour', '24 janvier · 9 h'], ['Semaine 4', 'Vers le 14 février']]), A((q?.venues ?? []).slice(1).map((v) => [v.titre, jourDeLaVenueDit(v)])));
}

dit('E1 jamais extensions', 'Cheveux naturels · 2 paquets', motsPourElle('Extensions naturelles · 2 paquets'));
dit('E2 jamais faux cheveux, jamais salon', 'Pose de cheveux naturels à la Maison', motsPourElle('Pose de faux cheveux au salon'));
dit('E4 extensions seul aussi', 'Cheveux naturels · forfait', motsPourElle('Extensions · forfait'));
dit('E3 un nom sans ces mots ne bouge pas', 'Rituel du banc (lavage doux)', motsPourElle('Rituel du banc (lavage doux)'));

/* ══ F · LE REGISTRE : L'ARGENT DU DEVIS COMPTÉ UNE FOIS ════════════ */
{
  const enLigne: Payment = { id: 'TXBANC1', branchId: 'b-banc', provider: 'kkiapay', amountXof: 30000, feesXof: 0, partnerId: 'dev-dv1', status: 'success', at: '2026-12-18T10:00:00.000Z', poseLe: '2026-12-18T10:01:00.000Z' } as Payment;
  const rdv = { id: 'rdv-s', branchId: 'b-banc', clientId: 'cl-banc', date: '2026-12-22', time: '10:00', serviceIds: [], master: '', status: 'confirmé', devisId: 'dv1' } as unknown as Appointment;
  const source = (a: Appointment) => ({
    branchId: 'b-banc', invoices: [DEVIS], online: [enLigne], appointments: [a], credits: [], formation: [], abonnements: [],
    nameOf: () => 'Mme du banc', apptLabel: () => 'Seance du banc', horsActivite: [], recoitLesSansMaison: false,
  });
  const somme = (a: Appointment) => buildReceipts(source(a) as Parameters<typeof buildReceipts>[0]).filter((r) => r.clientId === 'cl-banc' || r.apptId === 'rdv-s').reduce((s, r) => s + r.amountXof, 0);
  const porte = { ...rdv, ...acompteDuDevisALaSeance(DEVIS, rdv as unknown as RdvDuProgramme)! } as Appointment;
  dit('F1 la seance marquee : 30 000 au registre, une fois', 30000, somme(porte));
  dit('F2 (temoin) sans la marque, le meme argent compterait deux fois', 60000, somme({ ...porte, depositSurLeDevis: undefined }));
}

/* ══ G · LE CÂBLAGE ═════════════════════════════════════════════════ */
{
  const fac = lis('src/apps/trone/routes/vente/Factures.tsx');
  const fin = fac.slice(fac.indexOf('const finDeLaSeance = () => {'), fac.indexOf('const finDeLaSeance = () => {') + 3000);
  dit('G1 la Facturation porte l acompte du devis a la seance posee', true,
    /const porte = acompteDuDevisALaSeance\(devis, [^;]+;\s*if \(porte\) \{\s*appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id === rdv\.id \? \{ \.\.\.a, \.\.\.porte \} : a\)\)\);/.test(fin));
  dit('G2 la Facturation montre son programme entre la suite et l historique', true,
    /<LienDeLAcompte [^\n]*\n\s*<\/section>\n[^\n]*\n\s*<SonProgramme d=\{selected\} rdvs=\{appointments\} factures=\{facturesDeLaBranche\} argent=\{argent\} onPoser=\{\(w\) => poserLaVenue\(selected, w\)\} \/>\n\s*<section className="trv-stk-bloc">\n\s*<span className="trv-stk-bloc__t">Historique<\/span>/.test(fac));
  const cons = lis('src/apps/trone/routes/clients/rubis/LaConsultation.tsx');
  dit('G3 la consultation porte l acompte du devis a la seance posee', true,
    /const porte = acompteDuDevisALaSeance\(d, rdv\);\s*if \(porte\) \{\s*appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id === rdv\.id \? \{ \.\.\.a, \.\.\.porte \} : a\)\)\);\s*\} else if \(!rdv\.depositConfirmed/.test(cons));
  dit('G4 la consultation ne recompte pas l acompte monte sur la facture', true, /if \(p\.amountXof > 0 && p\.method !== 'Acompte'\) v\.push/.test(cons));
  dit('G5 sa fiche montre ses programmes en cours', true,
    /<MomentEnTroisFiche [^\n]*\/>\n(?:\s*\{?\/\*[\s\S]*?\*\/\}?\n)?\s*<ProgrammesDeLaFiche clientId=\{client\.id\} devis=\{invoices\} rdvs=\{appts\} factures=\{invoices\}/.test(lis('src/apps/trone/routes/clients/Customers.tsx')));
  const rv = lis('src/apps/couronne/RendezVousTab.tsx');
  dit('G6 Ma Couronne montre son programme sous son Moment', true, /<MomentEnTrois clientId=\{releve\.clientId\} \/>\n[^\n]*\n\s*<VotreProgramme clientId=\{releve\.clientId\} \/>/.test(rv));
  const vp = lis('src/apps/couronne/VotreProgramme.tsx');
  dit('G7 Ma Couronne : ses mots, et rien ne s y regle', [true, false, false],
    [/nomDe: \(l\) => motsPourElle\(libelleDit\(l\.label, services\)\)/.test(vp), /onClick|<button/.test(vp), /\.set\(/.test(vp)]);
  const sp = lis('src/apps/trone/routes/vente/SonProgramme.tsx');
  dit('G8 le programme du Trone n ecrit rien', [false, false], [/\.set\(/.test(sp), /Store/.test(sp)]);
  const reg = lis('src/shared/receipts.ts');
  dit('G9 le registre saute l acompte porte par le devis', true, /if \(onlineByAppt\.has\(a\.id\)\) continue;\n(?:\s*\/\*[\s\S]*?\*\/\n)?\s*if \(a\.depositSurLeDevis\) continue;/.test(reg));
  const fn = lis('supabase/functions/devis-en-direct/index.ts');
  dit('G10 la fonction porte l acompte a la seance, au paiement pose et au paiement deja pose', [true, true],
    [/await porteALaSeance\(\{ \.\.\.piece, data: neuve \}\);\n\s*return \{ issue: 'posee'/.test(fn), /await porteALaSeance\(piece\);\n\s*return \{ issue: 'deja', piece \};/.test(fn)]);
  const corps = fn.slice(fn.indexOf('async function porteALaSeance('), fn.indexOf('async function porteALaSeance(') + 3000);
  dit('G11 la fonction suit la meme regle (ni faite, ni annulee, ni par-dessus le comptoir, marque, sous condition)', [true, true, true, true, true, true],
    [/String\(x\.data\?\.status \?\? ''\) !== 'annulé'/.test(corps), /=== 'honoré'\) return;/.test(corps),
      /if \(a\.depositConfirmed === true && deja !== piece\.id\) return;/.test(corps), /depositSurLeDevis: piece\.id/.test(corps),
      /q = q\.eq\('updated_at', r\.updated_at\)/.test(corps), /String\(p\?\.method \?\? ''\) !== 'Avoir'/.test(corps)]);
  dit('G12 la fonction change de version (au moins celle du lot 3b)', true, (fn.match(/const VERSION = '([^']+)'/)?.[1] ?? '') >= '2026-12-18-c');

  /* Lot 3b : le câblage des venues d'après. */
  const fen = lis('src/apps/trone/routes/clients/_shared.tsx');
  dit('G13 la fenetre : une venue d apres ne demande pas d acompte et garde sa semaine', [true, true, true],
    [/const estVenueDApres = !!initial\?\.devisId && \(Number\(initial\?\.semaineDuDevis\) \|\| 0\) > 0;/.test(fen),
      /depositXof: effCovered \|\| estVenueDApres \? 0 : depositXof,/.test(fen),
      /\.\.\.\(initial\?\.devisId && estVenueDApres \? \{ semaineDuDevis: Math\.round\(Number\(initial\.semaineDuDevis\)\) \} : \{\}\),/.test(fen)]);
  const venue = fac.slice(fac.indexOf('const finDeLaVenue = () => {'), fac.indexOf('const finDeLaVenue = () => {') + 1500);
  dit('G14 la Facturation porte a la venue posee sa part de l acompte', true,
    /const porte = acompteDuDevisALaVenue\(devis, rdv, rdvs\);\n\s*if \(porte\) appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id === rdv\.id \? \{ \.\.\.a, \.\.\.porte \} : a\)\)\);/.test(venue));
  dit('G15 un programme en plusieurs venues ne devient pas une seule facture', [true, true],
    [/seFacture\(selected\) && !factureDeLaSeance && semainesDApres\(selected\)\.length === 0 &&\n\s*<Button/.test(fac),
      /semainesDApres\(selected\)\.length > 0 && \(\n\s*<p className="trv-fac-dit">Un programme en plusieurs venues : chacune se facture à la fin de sa séance, au Carnet\.<\/p>/.test(fac)]);
  dit('G16 la consultation ne prend pas une venue d apres pour la seance', true,
    /a\.status !== 'annulé' && a\.devisId === s\.devisId && !estUneVenueDApres\(a\)\)/.test(cons));
  dit('G17 la fonction : la seance prend sa part, jamais une venue d apres', [true, true],
    [/const montantXof = partDeLAcompteALaSeance\(/.test(corps), /&& !\(\(Number\(x\.data\?\.semaineDuDevis\) \|\| 0\) > 0\)\);/.test(corps)]);
  dit('G18 le programme du Trone pose une venue seulement apres la seance', [true, true],
    [/onPoser && seancePosee && v\.semaine > 0 && v\.etat === 'a-poser'/.test(sp), />Poser<\/button>/.test(sp)]);
}

/* ══ H · LES VENUES D'APRÈS ET LE SURPLUS (lot 3b) ══════════════════ */
/* Le gros acompte : 70 000 F réglés sur sa page. La séance doit 50 000 F
   (60 000, moins la remise de 10 000) : 20 000 F la dépassent ; la semaine 4
   en prend 15 000, la semaine 8 les 5 000 qui restent. */
const GROS = {
  ...DEVIS,
  payments: [verse('kkia-TXBANC2', 70000, '2026-12-18')],
  lienDuDevis: { jeton: 'j-banc', paiement: { le: '2026-12-18T10:00:00.000Z', montantXof: 70000, moyen: 'en-ligne', transactionId: 'TXBANC2' } } as Invoice['lienDuDevis'],
};
const VENUE4: RdvDuProgramme = { id: 'rdv-v4', clientId: 'cl-banc', devisId: 'dv1', status: 'en attente', date: '2027-01-20', time: '11:00', semaineDuDevis: 4 };
const VENUE8: RdvDuProgramme = { ...VENUE4, id: 'rdv-v8', date: '2027-02-17', semaineDuDevis: 8 };
dit('H1 une venue d apres se reconnait a sa semaine', [true, false, false, false],
  [estUneVenueDApres(VENUE4), estUneVenueDApres(SEANCE), estUneVenueDApres({ semaineDuDevis: 0 }), estUneVenueDApres({})]);
dit('H2 la seance du devis n est jamais une venue d apres (devisId, ni par sa note)', ['rdv-s', undefined, undefined],
  [seanceDuDevis(DEVIS, [VENUE4, SEANCE])?.id, seanceDuDevis(DEVIS, [VENUE4])?.id,
    seanceDuDevis(DEVIS, [{ ...VENUE4, devisId: undefined, note: 'Devis MND-D-BANC-dv1 · semaine 4.' }])?.id]);
dit('H3 la venue de la semaine 4 : posee, pas annulee, pas une autre semaine', ['rdv-v4', undefined, undefined, undefined],
  [venueDuDevis(DEVIS, [SEANCE, VENUE8, VENUE4], 4)?.id, venueDuDevis(DEVIS, [{ ...VENUE4, status: 'annulé' }], 4)?.id,
    venueDuDevis(DEVIS, [VENUE8], 4)?.id, venueDuDevis(DEVIS, [SEANCE], 0)?.id]);
dit('H4 les semaines d apres : celles qui coutent', [[4, 8], []],
  [semainesDApres(DEVIS), semainesDApres(piece({ id: 'o', lines: [ligne('a', 'Soin du banc', 20000), ligne('b', 'Retouche offerte du banc', 0, { semaine: 2 })] }))]);
{
  const idDuNom = (nom: string) => (nom === 'Entretien du banc' ? 'sv-ent' : undefined);
  const a = venueDuDevisAPoser(DEVIS, 4, idDuNom, { seance: { date: '2026-12-22', master: 'Maitre du banc' }, aujourdhui: '2026-12-18' });
  dit('H5 la fenetre recoit la venue : ses soins, sa note, son devis, sa semaine, la seance + 4 semaines, le meme maitre',
    { clientId: 'cl-banc', serviceIds: ['sv-ent'], note: 'Devis MND-D-BANC-dv1 · semaine 4.', devisId: 'dv1', semaineDuDevis: 4, prixDuDevis: { 'sv-ent': 15000 }, date: '2027-01-19', master: 'Maitre du banc' }, a);
  dit('H6 un jour deja passe ne se propose pas', undefined,
    venueDuDevisAPoser(DEVIS, 4, idDuNom, { seance: { date: '2026-10-01' }, aujourdhui: '2026-12-18' }).date);
  const libre = venueDuDevisAPoser(DEVIS, 8, () => undefined, { aujourdhui: '2026-12-18' });
  dit('H7 une ligne libre se dit a reprendre a la main ; sans seance, pas de jour', [[], true, undefined],
    [libre.serviceIds, /Une ligne libre du devis est à reprendre à la main\./.test(libre.note), libre.date]);
  dit('H7b pour une autre tete du foyer : la venue est a son nom', 'cl-enfant',
    venueDuDevisAPoser({ ...DEVIS, forClientId: 'cl-enfant' } as Invoice, 4, idDuNom, { aujourdhui: '2026-12-18' }).clientId);
}
{
  const p = programmeDuDevis(DEVIS, { rdvs: [SEANCE, VENUE4], factures: [] });
  const v4 = p?.venues.find((v) => v.semaine === 4);
  dit('H8 le programme lit la venue posee : au Carnet, a son jour et son heure, plus comptee', ['posee', '20 janvier · 11 h', false, 'rdv-v4'].map((x) => ascii(String(x))),
    [v4?.etat, v4 && jourDeLaVenueDit(v4), v4?.estime, v4?.rdvId].map((x) => ascii(String(x))));
  dit('H8b la semaine 8, pas posee, reste comptee depuis la seance', ['a-poser', true, '2027-02-16'],
    [p?.venues[2].etat, p?.venues[2].estime, p?.venues[2].jour]);
  const g = programmeDuDevis(GROS, { rdvs: [SEANCE], factures: [] });
  dit('H9 L37 : la part de l acompte a chaque venue', [50000, 15000, 5000], g?.venues.map((v) => v.acompteIciXof));
}
dit('H10 la seance ne prend que sa part : 50 000, le reste attend les venues',
  { depositXof: 50000, depositConfirmed: true, depositConfirmedAt: '2026-12-18', depositSurLeDevis: 'dv1' }, acompteDuDevisALaSeance(GROS, SEANCE));
dit('H10b la seance deja marquee a 70 000 (avant 3b) revient a sa part', 50000,
  acompteDuDevisALaSeance(GROS, { ...SEANCE, depositXof: 70000, depositConfirmed: true, depositSurLeDevis: 'dv1' })?.depositXof);
dit('H11 chaque venue prend la sienne, au jour de l argent',
  [{ depositXof: 15000, depositConfirmed: true, depositConfirmedAt: '2026-12-18', depositSurLeDevis: 'dv1' }, 5000, null],
  [acompteDuDevisALaVenue(GROS, VENUE4, [SEANCE, VENUE4]), acompteDuDevisALaVenue(GROS, VENUE8, [SEANCE, VENUE4, VENUE8])?.depositXof,
    acompteDuDevisALaVenue(DEVIS, VENUE4, [SEANCE, VENUE4])]);
dit('H12 rien a porter : la seance, un acompte du comptoir sur la venue, une venue faite, deja portee', [null, null, null, null],
  [acompteDuDevisALaVenue(GROS, SEANCE, [SEANCE, VENUE4]),
    acompteDuDevisALaVenue(GROS, { ...VENUE4, depositXof: 8000, depositConfirmed: true }, [SEANCE, VENUE4]),
    acompteDuDevisALaVenue(GROS, { ...VENUE4, status: 'honoré' }, [SEANCE, VENUE4]),
    acompteDuDevisALaVenue(GROS, { ...VENUE4, depositXof: 15000, depositConfirmed: true, depositSurLeDevis: 'dv1' }, [SEANCE, VENUE4])]);
{
  /* L'acompte reçu au comptoir, sur la séance, plus grand qu'elle : la venue en prend ce qui dépasse. */
  const sansArgent = { ...DEVIS, payments: [], lienDuDevis: undefined };
  const comptoir = { ...SEANCE, depositXof: 55000, depositConfirmed: true, depositConfirmedAt: '2026-12-19' };
  dit('H13 le surplus du comptoir passe a la semaine 4',
    { depositXof: 5000, depositConfirmed: true, depositConfirmedAt: '2026-12-19', depositSurLeDevis: 'dv1' },
    acompteDuDevisALaVenue(sansArgent, VENUE4, [comptoir, VENUE4]));
}
dit('H14 le lien de l acompte vise la seance, jamais une venue', [0, 24000],
  [acompteAEnvoyer({ kind: 'devis', status: 'confirmé', id: 'dv1' }, [{ ...VENUE4, status: 'en attente', depositXof: 20000 }]),
    acompteAEnvoyer({ kind: 'devis', status: 'confirmé', id: 'dv1' }, [{ ...VENUE4, status: 'en attente', depositXof: 20000 }, { ...SEANCE, depositXof: 24000 }])]);
{
  const enLigne: Payment = { id: 'TXBANC2', branchId: 'b-banc', provider: 'kkiapay', amountXof: 70000, feesXof: 0, partnerId: 'dev-dv1', status: 'success', at: '2026-12-18T10:00:00.000Z', poseLe: '2026-12-18T10:01:00.000Z' } as Payment;
  const base = { branchId: 'b-banc', clientId: 'cl-banc', serviceIds: [], master: '', devisId: 'dv1' };
  const s = { ...SEANCE, ...base, ...acompteDuDevisALaSeance(GROS, SEANCE)! } as unknown as Appointment;
  const v = { ...VENUE4, ...base, ...acompteDuDevisALaVenue(GROS, VENUE4, [SEANCE, VENUE4])! } as unknown as Appointment;
  const somme = (rdvs: Appointment[]) => buildReceipts({
    branchId: 'b-banc', invoices: [GROS], online: [enLigne], appointments: rdvs, credits: [], formation: [], abonnements: [],
    nameOf: () => 'Mme du banc', apptLabel: () => 'Seance du banc', horsActivite: [], recoitLesSansMaison: false,
  } as unknown as Parameters<typeof buildReceipts>[0]).filter((r) => r.clientId === 'cl-banc' || r.apptId === 'rdv-s' || r.apptId === 'rdv-v4').reduce((x, r) => x + r.amountXof, 0);
  dit('H15 le registre : 70 000 une fois, la seance et la venue marquees', 70000, somme([s, v]));
}
{
  /* La fonction (serveur) et le Trône partagent la séance de la même façon. */
  const cas: Array<[string, Invoice, number]> = [
    ['gros', GROS, 70000], ['devis', DEVIS, 30000], ['juste', DEVIS, 50000], ['rien', DEVIS, 0],
    ['pct', { ...DEVIS, globalDiscountXof: 0, globalDiscountPct: 10 } as Invoice, 80000],
    ['remise plus grande que la seance', { ...DEVIS, globalDiscountXof: 70000 } as Invoice, 15000],
  ];
  const fonction = cas.map(([, d, recu]) => partDeLAcompteALaSeance(d.lines, Number(d.globalDiscountPct) || 0, Number(d.globalDiscountXof) || 0, recu));
  const trone = cas.map(([, d, recu]) => acompteDuDevisALaSeance({ ...d, payments: recu ? [verse('p', recu, '2026-12-18')] : [] }, SEANCE)?.depositXof ?? 0);
  dit('H16 la fonction : 70 000 recus, la seance en prend 50 000', 50000, fonction[0]);
  dit('H16b la fonction et le Trone font la meme part', trone, fonction);
}
{
  /* La venue faite, sa facture réglée (l'acompte porté monte en « Acompte ») : réglée, rien recompté. */
  const facture = piece({
    id: 'f4', kind: 'facture', number: 'MND-BANC-F4', status: 'payée', apptId: 'rdv-v4',
    lines: [ligne('fl', 'Entretien du banc', 15000)], payments: [verse('ac4', 15000, '2026-12-18', 'Acompte')],
  });
  const p = programmeDuDevis(GROS, { rdvs: [SEANCE, { ...VENUE4, status: 'honoré', depositXof: 15000, depositConfirmed: true, depositSurLeDevis: 'dv1' }], factures: [facture] });
  dit('H17 la venue faite et couverte : reglee, rien de recompte', ['reglee', 0, 0, 70000], [p?.venues[1].etat, p?.venues[1].regleXof, p?.venues[1].resteXof, p?.regleXof]);
}

console.log(`\n${vus - ko}/${vus} epreuves passent.`);
process.exit(ko === 0 ? 0 : 1);
