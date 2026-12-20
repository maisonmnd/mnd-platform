/* LE RESTE D'UNE FACTURE, ÉPROUVÉ — `node scripts/verifie-le-reste-d-une-facture.mjs [--prouve]`.

   10 décembre 2026, les Portes du paiement, V4 (P7, écran E de la maquette
   RL9nsdpE…, choix M09 et M12). « Encaisser le reste » d'une facture (Factures,
   les restes dus de la journée) et « Solder par l'avoir » (Comptes) ouvrent la
   vente de la Caisse par `/caisse?facture=<id>` ; le versement s'inscrit sur
   CETTE pièce, le rendez-vous lié suit.

   I.   L'ADRESSE, jouée : une pièce liée à un rendez-vous suit la reprise (V3) ;
        la pièce d'une formule et un devis sont refusés ; la cliente ouverte est
        la cliente soignée (`forClientId`) ; `&moyen=avoir` prend la tuile Avoir ;
        « Retour aux comptes ».
   II.  L'ÉCRITURE, jouée sur des données : le paiement en partie (la pièce reste
        « envoyée ») et le solde (« payée ») ; le statut suit l'argent, jamais le
        statut écrit ; `ip-<id>` matérialisé (jamais repartir d'`inv.payments`) ;
        le reflet du premier versement ; l'Avoir daté du jour avec sa note,
        `avoirXof` additionné ; le rendez-vous lié reçoit les versements, l'Avoir
        compris ; la garde L15 sur la pièce seule ; l'avoir plafonné au solde ET
        au reste après les parts ; `soldeDeLaPiece` à signature inchangée.
   III. LE CÂBLAGE, lu dans les fichiers : la vente, la journée, Comptes,
        Factures, l'adresse.

   Montants et noms inventés. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import { lisLAdresse, retourDit, type LecteursDeLAdresse } from '../src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur';
import { repriseDeLaPiece, soldeDeLaPiece, verseSurLaPiece, versementsDuTicket } from '../src/apps/trone/routes/vente/encaissement-pur';
import { estLieALaPiece, inscritAuCarnet, rendezVousQuiSuitLaPiece } from '../src/shared/caisse-du-versement';
import { jugeLaVente, laVenteEstFermee, lesVersementsVus } from '../src/shared/deja-reglee-pur';
import { lAvoirDeLaVente } from '../src/shared/le-paiement-pur';
import { encaisseUnePartie } from '../src/shared/facturation-pur';
import { VERS } from '../src/shared/prochaine-action-pur';
import { invoiceReglements, invoiceResteXof, invoiceSoldee, invoiceTotal, ligneFacture, type Invoice, type InvoicePayment } from '../src/shared/finance';
import type { Appointment } from '../src/shared/agenda';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom).slice(1, -1)}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
/* La faute de `--prouve`, servie aussi à la lecture des sources : le dépôt n'est jamais écrit. */
declare const __FAUTE__: { fichier: string; avant: string; apres: string } | null;
const lis = (f: string): string => {
  const s = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const faute = typeof __FAUTE__ !== 'undefined' ? __FAUTE__ : null;
  return faute && faute.fichier === f ? s.split(faute.avant).join(faute.apres) : s;
};
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const corps = (s: string, debut: string, fin: string): string => {
  const i = s.indexOf(debut);
  if (i < 0) return '';
  const j = s.indexOf(fin, i + debut.length);
  return j < 0 ? s.slice(i) : s.slice(i, j);
};

const AUJ = '2026-12-10';
let compteur = 0;
const nouvelId = () => `ip-neuf-${++compteur}`;
const piece = (id: string, totalXof: number, x: Partial<Invoice> = {}): Invoice => ({
  id, branchId: 'b1', kind: 'facture', number: `F-${id}`, clientId: 'c-payeuse', date: '2026-11-20',
  lines: [ligneFacture('Rituel du banc', totalXof)], globalDiscountPct: 0, theme: 'Aube', status: 'envoyée', ...x,
});
const versement = (id: string, amountXof: number, method: string, date: string, cashbox?: string): InvoicePayment =>
  ({ id, amountXof, method, date, ...(cashbox ? { cashbox } : {}) });

/* ══════════ I. L'ADRESSE ══════════ */
console.log('I. L adresse');
{
  type R = { id: string; clientId?: string; branchId?: string; status?: string };
  const RDVS: R[] = [
    { id: 'r-lie', clientId: 'c-soignee', branchId: 'b1', status: 'honoré' },
    { id: 'r-annule', clientId: 'c-soignee', branchId: 'b1', status: 'annulé' },
    { id: 'r-ailleurs', clientId: 'c-soignee', branchId: 'b2', status: 'honoré' },
  ];
  const PIECES = [
    { id: 'p-liee', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-1', reste: 15000, rdv: 'r-lie' },
    { id: 'p-seule', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-2', reste: 25000 },
    { id: 'p-parent', clientId: 'c-payeuse', forClientId: 'c-soignee', branchId: 'b1', kind: 'facture', number: 'F-3', reste: 6000 },
    { id: 'p-formule', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-4', reste: 4000, subId: 'sub-1' },
    { id: 'p-devis', clientId: 'c-payeuse', branchId: 'b1', kind: 'devis', number: 'D-1', reste: 9000 },
    { id: 'p-reglee', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-5', reste: 0 },
    { id: 'p-rdv-annule', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-6', reste: 7000, rdv: 'r-annule' },
    { id: 'p-rdv-ailleurs', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-7', reste: 7000, rdv: 'r-ailleurs' },
    /* Contre-relecture du 14 décembre 2026 : la facture B derrière la facture A du même rendez-vous (constat 1) ; la cliente absente, archivée, d'ailleurs (constat 6). */
    { id: 'p-A', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-A', reste: 0, rdv: 'r-deux' },
    { id: 'p-B', clientId: 'c-payeuse', branchId: 'b1', kind: 'facture', number: 'F-B', reste: 15000, rdv: 'r-deux' },
    { id: 'p-absente', clientId: 'c-pas-la', branchId: 'b1', kind: 'facture', number: 'F-8', reste: 1000 },
    { id: 'p-archivee', clientId: 'c-archivee', branchId: 'b1', kind: 'facture', number: 'F-9', reste: 1000 },
    { id: 'p-ailleurs', clientId: 'c-ailleurs', branchId: 'b1', kind: 'facture', number: 'F-10', reste: 1000 },
  ];
  const CLIENTES = [
    { id: 'c-payeuse', branchId: 'b1' }, { id: 'c-soignee', branchId: 'b1' },
    { id: 'c-archivee', branchId: 'b1', archived: true }, { id: 'c-ailleurs', branchId: 'b2' },
  ];
  RDVS.push({ id: 'r-deux', clientId: 'c-soignee', branchId: 'b1', status: 'honoré' });
  const L: LecteursDeLAdresse = {
    brancheId: 'b1',
    nomDeLaMaison: (b) => (b === 'b2' ? 'MND Calavi' : undefined),
    rdv: (id) => RDVS.find((r) => r.id === id),
    cliente: (id) => CLIENTES.find((c) => c.id === id),
    piece: (id) => PIECES.find((p) => p.id === id),
    /* V5 (14 décembre 2026) : le contrat de la formule ; sa pièce mène à l'échéance. */
    formule: (id) => (id === 'sub-1' ? { id, clientId: 'c-payeuse', branchId: 'b1' } : undefined),
    /* La PREMIÈRE pièce qui porte le lien, comme `pieceDuRendezVous` au magasin. */
    pieceDuRdv: (a) => PIECES.find((p) => p.rdv === a.id),
    rdvDeLaPiece: (p) => RDVS.find((r) => r.id === PIECES.find((x) => x.id === p.id)?.rdv),
    resteDeLaPiece: (p) => PIECES.find((x) => x.id === p.id)?.reste ?? 0,
    duDuRdv: () => 25000,
  };
  const g = (a: Parameters<typeof lisLAdresse>[0]) => {
    const d = lisLAdresse(a, L);
    return d.geste === 'refus' ? ['refus', d.dit, d.pieceId ?? null] : d;
  };
  dit('I.1 une piece liee a un rendez-vous suit la reprise (V3) : la vente du rendez-vous, avec sa piece',
    { geste: 'vente-du-rdv', rdvId: 'r-lie', clientId: 'c-soignee', pieceId: 'p-liee' }, g({ facture: 'p-liee' }));
  dit('I.2 une piece seule : le reste de la piece, au nom de la payeuse', { geste: 'reste-de-la-piece', pieceId: 'p-seule', clientId: 'c-payeuse' }, g({ facture: 'p-seule' }));
  dit('I.3 la piece au nom du parent payeur ouvre la vente de la cliente soignee (forClientId)', 'c-soignee', (g({ facture: 'p-parent' }) as { clientId: string }).clientId);
  /* V5 (14 décembre 2026) : la pièce d'une formule mène à l'échéance, que la RPC écrit ; plus le refus de V4. */
  dit('I.4 la piece d une formule mene a l echeance de son contrat (V5)', { geste: 'echeance', subId: 'sub-1', clientId: 'c-payeuse' }, g({ facture: 'p-formule' }));
  dit('I.5 un devis est refuse comme aujourd hui', ['refus', 'Un devis ne s’encaisse pas : il devient une facture d’abord.', 'p-devis'], g({ facture: 'p-devis' }));
  dit('I.6 une piece reglee est refusee comme aujourd hui', ['refus', 'Cette facture est déjà réglée.', 'p-reglee'], g({ facture: 'p-reglee' }));
  dit('I.7 &moyen=avoir prend la tuile Avoir ; un autre mot, rien ; la casse ne compte pas', ['avoir', undefined, 'avoir'],
    [(g({ facture: 'p-seule', moyen: 'avoir' }) as { tuile?: string }).tuile, (g({ facture: 'p-seule', moyen: 'especes' }) as { tuile?: string }).tuile, (g({ facture: 'p-seule', moyen: ' AVOIR ' }) as { tuile?: string }).tuile]);
  dit('I.8 un rendez-vous annule, ou d une autre maison, laisse la piece seule', ['reste-de-la-piece', 'reste-de-la-piece'],
    [(g({ facture: 'p-rdv-annule' }) as { geste: string }).geste, (g({ facture: 'p-rdv-ailleurs' }) as { geste: string }).geste]);
  dit('I.9 « Retour aux comptes », et l adresse de Comptes porte &moyen=avoir', ['Retour aux comptes', '/caisse?facture=p-seule&moyen=avoir', '/caisse?facture=p-seule'],
    [retourDit('/comptes'), VERS.encaisserLaPiece('p-seule', 'avoir'), VERS.encaisserLaPiece('p-seule')]);
  dit('I.10 la phrase « se regle encore sur la facture » a disparu de l adresse', false,
    /se règle encore sur la facture/.test(lis('src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur.ts')));
  /* Contre-relecture du 14 décembre 2026. */
  dit('I.11 (constat 1) la facture B derriere la facture A du meme rendez-vous : la vente reprendrait A ; B reste une piece seule, A suit la reprise',
    [{ geste: 'reste-de-la-piece', pieceId: 'p-B', clientId: 'c-payeuse' }, 'refus'],
    [g({ facture: 'p-B' }), (g({ facture: 'p-A' }) as unknown[])[0]]);
  dit('I.12 (constat 6) la cliente de la piece absente du poste : on attend, la piece montree', ['refus', 'p-absente', true],
    ((x) => { const d = lisLAdresse({ facture: 'p-absente' }, L); return [d.geste, d.geste === 'refus' ? d.pieceId : null, d.geste === 'refus' ? !!d.attendre : null]; })(0));
  dit('I.13 (constat 6) la cliente archivee, ou d une autre maison : refusee, comme ?client=',
    [['refus', 'Sa fiche est archivée : rouvrez-la d’abord.', 'p-archivee'], ['refus', 'Sa fiche est à MND Calavi : passez sur cette maison pour l’encaisser.', 'p-ailleurs']],
    [g({ facture: 'p-archivee' }), g({ facture: 'p-ailleurs' })]);
}

/* ══════════ II. L'ÉCRITURE ══════════ */
console.log('\nII. L ecriture, jouee');
{
  /* Une facture de 50 000 F, 20 000 F reçus par MTN le 20 novembre. */
  const F = piece('f1', 50000, { payments: [versement('p1', 20000, 'MTN MoMo', '2026-11-20', 'MTN MoMoPay')], payment: 'MTN MoMo', cashbox: 'MTN MoMoPay', avoirXof: 2000 });
  /* Le passage : 10 000 F en espèces, 5 000 F d'avoir. */
  const parNature = versementsDuTicket({
    nouvelId, date: AUJ, time: '11:05', encaissePar: 'Expert', comptantXof: 10000, moyen: 'Espèces', caisse: 'Caisse du banc',
    idDuComptant: 'ip-reste', avoirXof: 5000, acompteXof: 0, reprise: true,
  });
  dit('II.1 un versement par nature : le comptant (son identifiant tire d avance), puis l Avoir date du jour avec sa note ; aucun Acompte',
    [['ip-reste', 10000, 'Espèces', 'Caisse du banc', AUJ, undefined], ['ip-neuf-1', 5000, 'Avoir', undefined, AUJ, 'Réglé par avoir, crédit du compte']],
    parNature.map((v) => [v.id, v.amountXof, v.method, v.cashbox, v.date, v.note]));
  const partiel = repriseDeLaPiece(F, { lignesDuRituel: null, versements: parNature, avoirXof: 5000 });
  dit('II.2 le paiement en partie : trois versements, la piece reste « envoyee », 15 000 F restent ; ses lignes ne bougent pas',
    [3, 'envoyée', 15000, 50000, 1], [partiel.payments?.length, partiel.status, invoiceResteXof(partiel), invoiceTotal(partiel), partiel.lines.length]);
  dit('II.3 le reflet (moyen, caisse) reste celui du PREMIER versement', ['MTN MoMo', 'MTN MoMoPay'], [partiel.payment, partiel.cashbox]);
  dit('II.4 avoirXof s ADDITIONNE : 2 000 + 5 000', 7000, partiel.avoirXof);
  const solde = repriseDeLaPiece(F, { lignesDuRituel: null, versements: [versement('ip-s', 30000, 'Espèces', AUJ, 'Caisse du banc')] });
  dit('II.5 tout le reste : la piece passe « payee », soldee au franc', ['payée', true, 0], [solde.status, invoiceSoldee(solde), invoiceResteXof(solde)]);
  /* Le statut suit l'argent, jamais le statut écrit. */
  const incoherente = piece('f2', 50000, { status: 'payée', payments: [versement('p1', 20000, 'Espèces', '2026-11-20')] });
  const apres = repriseDeLaPiece(incoherente, { lignesDuRituel: null, versements: [versement('ip-x', 10000, 'Espèces', AUJ)] });
  dit('II.6 une piece ecrite « payee » qui doit encore redevient « envoyee » au versement partiel : le statut suit l argent', ['envoyée', 20000], [apres.status, invoiceResteXof(apres)]);
  const trop = repriseDeLaPiece(piece('f3', 50000, { status: 'envoyée', payments: [versement('p1', 50000, 'Espèces', '2026-11-20')] }), { lignesDuRituel: null, versements: [] });
  dit('II.7 ... et une piece « envoyee » deja couverte se dit « payee »', 'payée', trop.status);
  /* La vieille pièce d'avant le journal : son versement unique se matérialise. */
  const vieille = piece('f4', 30000, { status: 'payée', payment: 'Espèces', cashbox: 'Caisse principale' });
  const vieilleReprise = repriseDeLaPiece(vieille, { lignesDuRituel: null, versements: [versement('ip-v', 5000, 'Espèces', AUJ)] });
  dit('II.8 une vieille piece sans journal : ip-<id> materialise AVANT le nouveau, jamais repartir d inv.payments',
    [['ip-f4', 30000, 'Espèces', 'Caisse principale'], ['ip-v', 5000, 'Espèces', undefined]], vieilleReprise.payments?.map((v) => [v.id, v.amountXof, v.method, v.cashbox]));
  dit('II.9 invoiceReglements fabrique ip-<id> pour une piece payee d avant le journal, rien pour une « envoyee » sans versement',
    [['ip-f4'], []], [invoiceReglements(vieille).map((v) => v.id), invoiceReglements(piece('f5', 1000)).map((v) => v.id)]);
  /* Écrire : remplacement par identifiant, jamais une jumelle. */
  const registre = [piece('autre', 1000), F];
  const ecrit = verseSurLaPiece(registre, partiel);
  dit('II.10 verseSurLaPiece remplace la piece par son identifiant, jamais une seconde ; absente, elle s ecrit une fois',
    [2, 3, 3], [ecrit.length, ecrit.find((p) => p.id === 'f1')?.payments?.length, verseSurLaPiece([piece('autre', 1000)], partiel).length + (verseSurLaPiece([piece('autre', 1000)], partiel).some((p) => p.id === 'f1') ? 1 : 0)]);
  /* Le rendez-vous lié suit, l'Avoir compris. */
  const rdv = { id: 'r1', branchId: 'b1', clientId: 'c-soignee', serviceIds: ['sv'], date: '2026-11-20', time: '10:00', status: 'honoré', master: 'Expert',
    invoiceId: 'f1', paidXof: 20000, payments: [{ id: 'pay-1', amountXof: 20000, method: 'MTN MoMo', date: '2026-11-20', invoiceId: 'f1' }] } as unknown as Appointment;
  const autre = { ...rdv, id: 'r2', invoiceId: undefined, payments: [] } as unknown as Appointment;
  dit('II.11 estLieALaPiece : par invoiceId, par apptId, par un versement du carnet ; un autre rendez-vous, non', [true, true, true, false],
    [estLieALaPiece(rdv, partiel), estLieALaPiece({ ...autre, id: 'r3' } as Appointment, { ...partiel, apptId: 'r3' }),
      estLieALaPiece({ ...autre, payments: [{ id: 'x', amountXof: 1, method: 'Espèces', date: AUJ, invoiceId: 'f1' }] } as unknown as Appointment, partiel), estLieALaPiece(autre, partiel)]);
  const duPassage: Invoice = { ...partiel, payments: parNature };
  const suivi = inscritAuCarnet(rdv, duPassage)!;
  dit('II.12 le rendez-vous lie recoit les versements du passage, sous leur identifiant, qui nomment la piece ; paidXof les compte ; l Avoir compris',
    [35000, [['pay-1', 20000, 'f1'], ['ip-reste', 10000, 'f1'], ['ip-neuf-1', 5000, 'f1']], 'f1'],
    [suivi.rdv.paidXof, suivi.rdv.payments?.map((v) => [v.id, v.amountXof, v.invoiceId]), suivi.rdv.invoiceId]);
  dit('II.13 ... et rien ne s inscrit deux fois : rejoue sur le rendez-vous deja a jour, null', null, inscritAuCarnet(suivi.rdv, duPassage, { parIdSeul: true }));
  /* Contre-relecture du 14 décembre 2026, constat 2 : deux versements du même montant le même jour. */
  const rdvUn = { ...rdv, paidXof: 25000, payments: [...(rdv.payments ?? []), { id: 'ip-a', amountXof: 5000, method: 'Espèces', date: AUJ, invoiceId: 'f1' }] } as unknown as Appointment;
  const secondPassage: Invoice = { ...F, payments: [versement('ip-b', 5000, 'Espèces', AUJ, 'Caisse du banc')] };
  dit('II.13 bis (constat 2) un second versement du meme montant le meme jour entre au carnet par l identifiant seul ; le repli par montant et date l aurait manque',
    [[30000, ['pay-1', 'ip-a', 'ip-b']], null],
    [((x) => (x ? [x.rdv.paidXof, x.rdv.payments?.map((v) => v.id)] : null))(inscritAuCarnet(rdvUn, secondPassage, { parIdSeul: true })), inscritAuCarnet(rdvUn, secondPassage)]);
  /* Constat 4 : un seul rendez-vous suit, de la maison, non annulé. */
  const annule = { ...rdv, id: 'r-annule', status: 'annulé' } as unknown as Appointment;
  const rdvAilleurs = { ...rdv, id: 'r-ailleurs', branchId: 'b2' } as unknown as Appointment;
  const jumeau = { ...rdv, id: 'r-jumeau' } as unknown as Appointment;
  dit('II.13 ter (constat 4) le rendez-vous qui suit : ni annule ni d une autre maison ; deux lies, le premier seul et « plusieurs » ; aucun, rien',
    [['r1', false], ['r1', true], [undefined, false], ['r-jumeau', false]],
    [((s) => [s.rdv?.id, s.plusieurs])(rendezVousQuiSuitLaPiece([annule, rdvAilleurs, rdv], partiel, 'b1')),
      ((s) => [s.rdv?.id, s.plusieurs])(rendezVousQuiSuitLaPiece([rdv, jumeau], partiel, 'b1')),
      ((s) => [s.rdv?.id, s.plusieurs])(rendezVousQuiSuitLaPiece([annule, rdvAilleurs, autre], partiel, 'b1')),
      ((s) => [s.rdv?.id, s.plusieurs])(rendezVousQuiSuitLaPiece([annule, jumeau], partiel, 'b1'))]);
  /* La garde L15 sur la pièce seule. */
  const connus = new Set(lesVersementsVus(null, [F]));
  const ailleurs = { ...F, payments: [...(F.payments ?? []), versement('px', 5000, 'KkiaPay', AUJ)] };
  const soldeeAilleurs = { ...F, payments: [...(F.payments ?? []), versement('py', 30000, 'KkiaPay', AUJ)] };
  dit('II.14 la garde sur la piece seule : rien de neuf, libre ; un versement arrive, la vente se ferme ; soldee ailleurs, deja reglee ; serveur muet, inconnu',
    ['libre', 'versement', 5000, 'deja-reglee', 'inconnu', true, false],
    [jugeLaVente({ connus, resteAvantXof: 30000, rdv: null, pieces: [F], resteXof: invoiceResteXof(F), lu: true }).k,
      jugeLaVente({ connus, resteAvantXof: 30000, rdv: null, pieces: [ailleurs], resteXof: invoiceResteXof(ailleurs), lu: true }).k,
      (jugeLaVente({ connus, resteAvantXof: 30000, rdv: null, pieces: [ailleurs], resteXof: invoiceResteXof(ailleurs), lu: true }) as { montantXof?: number }).montantXof,
      jugeLaVente({ connus, resteAvantXof: 30000, rdv: null, pieces: [soldeeAilleurs], resteXof: invoiceResteXof(soldeeAilleurs), lu: true }).k,
      jugeLaVente({ connus, rdv: null, pieces: [], resteXof: null, lu: false }).k,
      laVenteEstFermee(jugeLaVente({ connus, resteAvantXof: 30000, rdv: null, pieces: [ailleurs], resteXof: invoiceResteXof(ailleurs), lu: true })),
      laVenteEstFermee(jugeLaVente({ connus, rdv: null, pieces: [], resteXof: null, lu: false }))]);
  /* L'avoir, une tuile plafonnée (M12). */
  dit('II.15 l avoir est plafonne au solde ET au reste apres les parts, jamais par les parts', [25000, 15000, 10000, 0],
    [lAvoirDeLaVente({ soldeXof: 40000, aPayerXof: 25000, partsXof: 0, saisieStr: '40000' }).prisXof,
      lAvoirDeLaVente({ soldeXof: 40000, aPayerXof: 25000, partsXof: 10000, saisieStr: '40000' }).prisXof,
      lAvoirDeLaVente({ soldeXof: 10000, aPayerXof: 25000, partsXof: 0, saisieStr: '25000' }).prisXof,
      lAvoirDeLaVente({ soldeXof: 10000, aPayerXof: 25000, partsXof: 25000, saisieStr: '10000' }).prisXof]);
  /* L'enveloppe de 79 : même signature, même geste. */
  const s = soldeDeLaPiece(F, { id: 'ip-79', jour: AUJ, moyen: 'Espèces', caisse: 'Caisse du banc' });
  dit('II.16 soldeDeLaPiece garde sa signature : le reste verse, payee', ['payée', 'Espèces', [20000, 30000]], [s.status, s.payment, s.payments?.map((v) => v.amountXof)]);
  dit('II.17 encaisseUnePartie reste dans facturation-pur (son harnais la lit), plus appelee depuis Factures', ['function', false],
    [typeof encaisseUnePartie, /encaisseUnePartie\(/.test(sansCommentaires(lis('src/apps/trone/routes/vente/Factures.tsx')))]);
}

/* ══════════ III. LE CÂBLAGE ══════════ */
console.log('\nIII. Le cablage');
{
  const c = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
  const k = corps(c, 'const checkout = async (mndPay?: DemandeMndPay, partiel = false, nonPaye = false) => {', '\n  /* LE JOURNAL DE CAISSE');
  const reste = corps(k, 'if (resteDePiece && !rituelChoisi) {', 'if (rituelFige && rituelChoisi) {');
  const iGarde = k.indexOf('if (!mndPay && veilleArmee) {');
  const iLue = k.indexOf('let lue = relisLaPiece();');
  const iReste = k.indexOf('if (resteDePiece && !rituelChoisi) {');
  const iReprise = k.indexOf('if (rituelFige && rituelChoisi) {');
  dit('III.1 la branche du reste d une facture vit dans checkout, APRES la garde L15 et la relecture de la piece, AVANT la reprise du rituel',
    [true, true, true], [iGarde > 0 && iGarde < iLue, iLue < iReste, iReste < iReprise]);
  dit('III.2 la garde L15 est armee sur la piece seule (veilleDeLaPiece) et la piece se relit au serveur (relisLaPieceSeule)', [true, true, true, true],
    [/const veilleArmee = \(!!apptToSettle && veille\?\.rdvId === apptToSettle\)\s*\|\| \(!apptToSettle && !!resteDePiece && veilleDeLaPiece\?\.pieceId === resteDePiece\.piece\.id\);/.test(k),
      c.includes('const relue = await relisLaPieceSeule<Invoice>(resteDePiece.piece.id);'),
      /const verdictDuReste: VerdictDeLaVente = veilleDeLaPiece && resteDePiece && veilleDeLaPiece\.pieceId === resteDePiece\.piece\.id && !submitting\.current/.test(c),
      c.includes('return { rdvRelu: undefined, pieceRelue, aChange: laPieceAChange(resteDePiece.piece, pieceRelue) };')]);
  dit('III.3 le versement s ecrit par repriseDeLaPiece (invoiceReglements, jamais inv.payments), lignes gardees, remplace par identifiant', [true, true, true],
    [reste.includes('const inv = repriseDeLaPiece(pieceRelue ?? resteDePiece.piece, {'),
      reste.includes('lignesDuRituel: null, fraisEnPlus: lignesDesFrais, versements: versementsP,'),
      reste.includes('setInvoices((prev) => verseSurLaPiece(prev, inv));')]);
  dit('III.4 un versement par nature : le comptant (idDuReste, sa trace, son fx), l Avoir ; aucun acompte (reprise: true, acompteXof: 0)', [true, true],
    [/comptantXof: mndPay \? 0 : resteDuGeste, moyen: pay, caisse: activeCashbox \|\| undefined, idDuComptant: idDuReste,/.test(reste),
      reste.includes('fx: fxDuJour, avoirXof: posAvoir, acompteXof: 0, reprise: true,')]);
  dit('III.5 UN rendez-vous lie suit (de la maison, non annule) : rendezVousQuiSuitLaPiece, inscritAuCarnet par l identifiant seul, avec les versements du passage ; « plusieurs » se dit', [true, true, true, true],
    [reste.includes('const suit = rendezVousQuiSuitLaPiece(appointmentsStore.get(), inv, branch.id);'),
      reste.includes('const duPassage: Invoice = { ...inv, payments: versementsP };'),
      /appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id === lie \? \(inscritAuCarnet\(a, duPassage, \{ parIdSeul: true \}\)\?\.rdv \?\? a\) : a\)\)\);/.test(reste),
      reste.includes("suit.plusieurs ? 'plusieurs rendez-vous nomment cette facture : seul le premier suit' : ''")]);
  dit('III.5 bis (constat 5) le recu part au PAYEUR quand la piece est forClientId : son nom, son telephone, sa fiche ; la soignee reste la cliente de la vente', [true, true, true, true],
    [reste.includes('const payeuseP = resteDePiece.piece.forClientId ? branchClients.find((c) => c.id === resteDePiece.piece.clientId) : undefined;'),
      reste.includes('const destinataireP = payeuseP ?? client;'),
      reste.includes('clientName: destinataireP.name, clientPhone: destinataireP.phone,') && reste.includes('client: { ...destinataireP, branchId: destinataireP.branchId }, pdf: receiptP,'),
      reste.includes('if (envoyerRecu && destinataireP?.phone && destinataireP.sansPapiersWa !== true && recuPermisP && argentEntreP.length > 0) {')]);
  dit('III.6 l avoir consomme : un mouvement « usage » qui nomme la piece ; aucune ligne, aucun stock, aucun rituel honore', [true, false, false, false],
    [reste.includes("kind: 'usage', amountXof: posAvoir, date: dateVente, forClientId: clientId || undefined, invoiceId: inv.id,"),
      reste.includes('venteGamme('), reste.includes('honoreALEncaissement('), reste.includes('lignesEnPlus')]);
  dit('III.7 une cle de recu par versement (cleDuRecu, reprise) ; le recu suit la regle du 18 octobre sur le jour de la piece', [true, true],
    [reste.includes('cleUnique: cleDuRecu({ pieceId: inv.id, reprise: true, versementId: argentEntreP[0]?.id }),'),
      reste.includes('const recuPermisP = recuAEnvoyer({ jourDuPaiement: dateVente, jourDuRituel: inv.date, aujourdhui: todayIso() });')]);
  dit('III.8 l ecran : le ticket verrouille sur UNE ligne « Reste de la facture N° », egale au reste ; ni code, ni remise, ni Gamme, ni catalogue', [true, true, true, true, true, true],
    [c.includes('data-caisse="reste-de-la-piece"'), /<span>Reste de la facture \{resteDePiece\.piece\.number \|\| 'sans numéro'\}<\/span>\s*<span>\{fmtMoney\(resteDePiece\.resteXof, currency\)\}<\/span>/.test(c),
      /* V5 (14 décembre 2026) : un genre de V5 passe devant ; le ticket verrouillé (`ticketVerrouille`) couvre le reste ET les trois genres. */
      c.includes('const aPayerXof = genreV5 ? montantV5 : rituelFige ? rituelFige.resteXof + ticket.aPayerXof : resteDePiece ? resteDePiece.resteXof : ticket.aPayerXof;'),
      /const add = \(key: string\) => \{\s*if \(verrou \|\| resteDePiece \|\| genreV5\) return;/.test(c) && /if \(verrou \|\| resteDePiece \|\| genreV5\) return c;/.test(c),
      c.includes('{!ticketVerrouille && (<>') && c.includes('const ticketVerrouille = !!resteDePiece || !!genreV5;') && c.includes('verrouDit={resteDePiece ? \'la facture\' : undefined}'),
      /\{!ticketVerrouille && \(\s*<div className="trv-pos-offre">/.test(c)]);
  dit('III.9 le paiement en partie permis ; l avoir d office plafonne (avoirMaxXof) ; les moyens du serveur masques sans rendez-vous', [true, true, true],
    [c.includes('const partielPossible = partielOffert(genre) && (!!rituelFige || !!resteDePiece) && (parts.length > 0 || posAvoir > 0) && resteApresParts > 0'),
      /if \(!avoirDOffice \|\| !resteDePiece\) return;\s*if \(avoirMaxXof > 0\) \{ setAvoirOuvert\(true\); setAvoirStr\(String\(avoirMaxXof\)\); \}\s*setAvoirDOffice\(false\);/.test(c),
      c.includes('const railsDuServeur = !!rituelChoisi && !rituelFige;')]);
  dit('III.10 l adresse : reste-de-la-piece ouvre la vente de la cliente soignee, la tuile Avoir sur demande ; une piece liee cherche son rendez-vous', [true, true, true],
    [c.includes("else if (d.geste === 'reste-de-la-piece') ouvreLeReste(d.pieceId, d.clientId, d.tuile === 'avoir');"),
      /const ouvreLeReste = \(pieceId: string, cliente: string, parLAvoir: boolean\) => \{\s*quitteLaVente\(\);\s*changeDeCliente\(cliente\);\s*setChangeCliente\(false\);\s*setResteDePieceId\(pieceId\);\s*setAvoirDOffice\(parLAvoir\);\s*setVue\('vente'\);/.test(c),
      c.includes('rdvDeLaPiece: (p) => allAppts.find((a) => estLieALaPiece(a, p as Invoice)),')]);
  dit('III.11 la vente quittee, remise a neuf ou rouverte oublie la facture ; « Rouvrir la vente » suit la regle de l adresse', [2, true],
    [(c.match(/setResteDePieceId\(''\);\s*setAvoirDOffice\(false\);/g) ?? []).length,
      /* V5 (14 décembre 2026) : le genre tenu et la cliente se lisent avant de quitter, pour rouvrir une échéance, une carte, un avoir par la même règle. */
      /const rouvreLaVente = \(\) => \{\s*const rdv = apptToSettle;\s*const piece = resteDePieceId;\s*const g = genreV5;\s*const cliente = clientId;\s*quitteLaVente\(\);\s*if \(rdv\) encaisseLeRdv\(rdv\);\s*else if \(piece\) encaisseLaPiece\(piece\);/.test(c)]);

  const j = sansCommentaires(lis('src/apps/trone/routes/vente/caisse/LaJournee.tsx'));
  dit('III.12 les restes dus : « Encaisser le reste » vers la vente (M09), « La facture » a cote ; plus d « Ouvrir la facture »', [true, true, false, false],
    [j.includes('onClick={() => onEncaisserLaPiece(r.piece.id)}>Encaisser le reste</Button>'),
      j.includes('onClick={() => navigate(`/factures?id=${r.piece.id}`)}>La facture</Button>'),
      j.includes('Ouvrir la facture'), j.includes('se règle sur la facture')]);
  dit('III.13 la Caisse branche les restes dus sur l adresse', true, c.includes('onEncaisserLaPiece={(pieceId) => encaisseLaPiece(pieceId)}'));

  const co = sansCommentaires(lis('src/apps/trone/routes/finances/Comptes.tsx'));
  const solder = corps(co, 'const settleInvoiceByAvoir = ', '\n  };');
  dit('III.14 Comptes : « Solder par l avoir » ouvre la vente sur la tuile Avoir, retour aux comptes ; il n ecrit plus ni statut, ni avoirXof, ni mouvement', [true, false, false, false, true],
    [solder.includes("navigate(VERS.encaisserLaPiece(inv.id, 'avoir'), { state: { retour: '/comptes' } });"),
      solder.includes('invoicesStore.set('), solder.includes("status: 'payée'"), solder.includes('creditMovementsStore.set('),
      co.includes('onClick={() => { settleInvoiceByAvoir(inv); }}')]);

  const f = sansCommentaires(lis('src/apps/trone/routes/vente/Factures.tsx'));
  dit('III.15 Factures : « Encaisser le reste » ouvre la vente, retour a la facture ; l encart et encaisseLeReste sont partis ; « Solder · rien a encaisser » reste', [true, true, false, false, false, true],
    [f.includes('const ouvreLEncaissement = (d: Invoice) => navigate(VERS.encaisserLaPiece(d.id), { state: { retour: `/factures?id=${d.id}` } });'),
      f.includes('onClick={() => ouvreLEncaissement(d)}>Encaisser le reste</Button>'),
      f.includes('encartDEncaissement'), f.includes('encaisseLeReste'), f.includes('aria-label="Montant reçu"'),
      f.includes('>Solder · rien à encaisser</Button>')]);
}

console.log(`\n${n - ko}/${n} controles verts.`);
if (ko) console.log(`${ko} controle(s) en echec.`);
