/* LA FACTURATION, ÉPROUVÉE — la part qui tourne. Lancé par
   `node scripts/verifie-la-facturation.mjs` (voir ce fichier). Il importe
   les règles pures de la Facturation (facturation-pur), l'état d'une pièce
   (factures-de-la-maison-pur) et la source d'Aujourd'hui (aujourdhui-pur),
   sans les réécrire. Les attendus sont écrits en dur, tirés de la maquette
   du 3 décembre 2026 (scénario 2 : l'acompte de novembre, le solde de
   décembre). Toutes les données sont inventées. */
import {
  JOURS_AVANT_L_ECHEANCE, aTraiter, chiffresDeLaPeriode, confirmeLeSignale, echeanceDeLaFacture, echeanceDite, encaisseUnePartie, estEchue,
  groupesATraiter, historiqueDeLaPiece, periodeDeLaCle, periodesOffertes, projetDit, recapDeLaFacture, refuseLeSignale, resteAuJour,
  signaleUnPaiement, signalesEnAttente, versementsDeLaPeriode,
} from '../src/shared/facturation-pur';
import { etatDeLaFacture } from '../src/shared/factures-de-la-maison-pur';
import { actionsDeLaFacturation, filtreDe, selonLesAcces } from '../src/shared/aujourdhui-pur';
import type { Invoice } from '../src/shared/finance';

const AUJ = '2026-12-03';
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
const J = (iso: string) => { const [, m, j] = iso.split('-'); return `${Number(j)} ${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][Number(m) - 1]}`; };
const versement = (xof: number, method: string, date: string, x: Record<string, unknown> = {}) => ({ id: `p-${method}-${xof}-${date}`, amountXof: xof, method, date, ...x });
const piece = (id: string, total: number, x: Partial<Invoice> = {}): Invoice => ({
  id, branchId: B, kind: 'facture', number: `F-${id}`, clientId: `cl-${id}`, date: AUJ, status: 'envoyée', globalDiscountPct: 0, theme: 'Aube',
  lines: [{ id: 'l1', qty: 1, label: 'Rituel', unitXof: total, discountPct: 0 }], payments: [], ...x,
} as Invoice);

/* ══ 1. L'ÉCHÉANCE (F03) ═════════════════════════════════════════════ */
dit('quatorze jours apres l emission, sauf si la piece en porte une', [14, '2026-12-02', '2026-12-10', '2027-01-04'],
  [JOURS_AVANT_L_ECHEANCE, echeanceDeLaFacture({ date: '2026-11-18' }), echeanceDeLaFacture({ date: '2026-11-18', echeance: '2026-12-10' }), echeanceDeLaFacture({ date: '2026-12-21' })]);
dit('une echeance mal ecrite retombe sur le defaut', ['2026-12-02'], [echeanceDeLaFacture({ date: '2026-11-18', echeance: 'bientôt' })]);
dit('echue : un reste et l echeance passee ; le jour meme est encore a temps', [true, false, false, false, false], [
  estEchue(piece('a', 50000, { date: '2026-11-18' }), AUJ),
  estEchue(piece('b', 50000, { date: '2026-11-19' }), AUJ),
  estEchue(piece('c', 50000, { date: '2026-11-18', status: 'payée', payments: [versement(50000, 'Espèces', '2026-11-18')] }), AUJ),
  estEchue(piece('d', 50000, { date: '2026-11-18', status: 'brouillon' }), AUJ),
  estEchue(piece('e', 50000, { date: '2026-11-18', kind: 'devis' }), AUJ),
]);
dit('l echeance en mots', ['en retard de 9 j', 'en retard d’un jour', 'aujourd’hui', 'demain', 'le 9 déc.'],
  ['2026-11-24', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-09'].map((e) => echeanceDite(e, AUJ, J).mot));
dit('le retard se dit tel', [true, false], [echeanceDite('2026-12-02', AUJ, J).retard, echeanceDite('2026-12-03', AUJ, J).retard]);

/* ══ 2. LES PAIEMENTS SIGNALÉS (F05) ═════════════════════════════════ */
{
  const f = piece('m', 50000, { date: '2026-11-18' });
  const s1 = signaleUnPaiement(f, { id: 's1', date: '2026-11-18', amountXof: 20000, method: 'MTN MoMo', reference: ' MP261118.1432.B07 ', signaleLe: '2026-11-18T14:40:00.000Z', signalePar: 'elle' })!;
  const avec = { ...f, ...s1 };
  dit('un signale s ajoute, sa reference nettoyee, borne au reste', [1, 20000, 'MP261118.1432.B07'], [avec.signales!.length, avec.signales![0].amountXof, avec.signales![0].reference]);
  dit('un signale au-dela du reste est borne', [50000], [signaleUnPaiement(f, { id: 's9', date: AUJ, amountXof: 80000, method: 'Espèces', signaleLe: AUJ })!.signales![0].amountXof]);
  dit('un signale a zero ne s ecrit pas', [null], [signaleUnPaiement(f, { id: 's0', date: AUJ, amountXof: 0, method: 'Espèces', signaleLe: AUJ })]);
  dit('le reste ne compte pas un signale ; l etat le dit avant tout', [50000, 'À vérifier · 20 000 F', 'Vérifier le versement', 'a-regler'],
    [resteAuJour(avec, AUJ), etatDeLaFacture(avec, F).mot, etatDeLaFacture(avec, F).bouton, etatDeLaFacture(avec, F).rang]);
  const c = confirmeLeSignale(avec, 's1', { versementId: 'ip-1', le: '2026-12-03T10:00:00.000Z', par: 'Yéman', caisse: 'MoMoPay Maison', time: '10:00' })!;
  const apres = { ...avec, ...c };
  dit('confirme : le versement s ecrit AU JOUR DE L ARGENT, sa caisse, sa reference en note', ['2026-11-18', 20000, 'MTN MoMo', 'MoMoPay Maison', 'Référence MP261118.1432.B07', 'Yéman'],
    [c.payments![0].date, c.payments![0].amountXof, c.payments![0].method, c.payments![0].cashbox, c.payments![0].note, c.payments![0].encaissePar]);
  dit('confirme : la piece garde son reste et son statut, le signale porte sa confirmation', [30000, 'envoyée', 'ip-1', 0, 'Reste 30 000 F'],
    [resteAuJour(apres, AUJ), c.status, apres.signales![0].confirme?.versementId, signalesEnAttente(apres).length, etatDeLaFacture(apres, F).mot]);
  dit('confirmer deux fois ne fait rien', [null], [confirmeLeSignale(apres, 's1', { versementId: 'ip-2', le: AUJ })]);
  const r = refuseLeSignale(avec, 's1', { le: AUJ, par: 'Brice', raison: ' rien sur MoMoPay ' })!;
  const refusee = { ...avec, ...r };
  dit('refuse : rien ne bouge, le motif reste', [50000, 'rien sur MoMoPay', 0, 'Rien reçu · 50 000 F'],
    [resteAuJour(refusee, AUJ), refusee.signales![0].refuse?.raison, signalesEnAttente(refusee).length, etatDeLaFacture(refusee, F).mot]);
  dit('un signale qui solde passe la piece payee', ['payée'], [confirmeLeSignale({ ...f, signales: [{ id: 't', date: AUJ, amountXof: 50000, method: 'Espèces', signaleLe: AUJ }] }, 't', { versementId: 'ip-3', le: AUJ })!.status]);
}

/* ══ 3. ENCAISSER UNE PARTIE (F11) ═══════════════════════════════════ */
{
  const f = piece('p', 50000, { date: '2026-11-18', payments: [versement(20000, 'MTN MoMo', '2026-11-18')] });
  const partie = encaisseUnePartie(f, { id: 'ip-4', jour: AUJ, amountXof: 10000, moyen: 'Espèces', caisse: 'Espèces' })!;
  dit('une partie : un versement du montant recu, la piece garde son reste', [2, 10000, 'envoyée', 20000], [partie.payments!.length, partie.payments![1].amountXof, partie.status, resteAuJour({ ...f, ...partie }, AUJ)]);
  const tout = encaisseUnePartie(f, { id: 'ip-5', jour: AUJ, amountXof: 30000, moyen: 'Espèces' })!;
  dit('tout le reste : la piece est payee', ['payée', 0], [tout.status, resteAuJour({ ...f, ...tout }, AUJ)]);
  dit('au-dela du reste, borne ; a zero, rien', [30000, null], [encaisseUnePartie(f, { id: 'ip-6', jour: AUJ, amountXof: 99000, moyen: 'Espèces' })!.payments![1].amountXof, encaisseUnePartie(f, { id: 'ip-7', jour: AUJ, amountXof: 0, moyen: 'Espèces' })]);
}

/* ══ 4. LA PÉRIODE ET SES TROIS CHIFFRES (F02), le scénario 2 ════════ */
{
  const factures = [
    piece('0802', 52000, { date: '2026-12-03', status: 'payée', payments: [versement(52000, 'Espèces', '2026-12-03')] }),
    piece('0799', 32000, { date: '2026-12-02', status: 'payée', payments: [versement(9600, 'MTN MoMo', '2026-11-25'), versement(22400, 'Espèces', '2026-12-02')] }),
    piece('0781', 50000, { date: '2026-11-18', payments: [versement(20000, 'MTN MoMo', '2026-11-18')] }),
    piece('0760', 12000, { date: '2026-11-10' }),
    piece('0795', 17000, { date: '2026-11-30', status: 'payée', payments: [versement(17000, 'Carte · KkiaPay', '2026-11-30')] }),
    piece('0770', 26000, { date: '2026-11-14', status: 'payée', payments: [versement(10000, 'MTN MoMo', '2026-11-14'), versement(16000, 'Espèces', '2026-11-21')] }),
    piece('0804', 4000, { date: '2026-12-03', status: 'brouillon' }),
    piece('dev', 90000, { date: '2026-12-01', kind: 'devis' }),
    /* Émise en novembre, réglée en décembre : au 30 novembre elle devait encore. */
    piece('0777', 15000, { date: '2026-11-28', status: 'payée', payments: [versement(15000, 'Espèces', '2026-12-01')] }),
  ];
  const dec = periodeDeLaCle('2026-12', AUJ);
  const nov = periodeDeLaCle('2026-11', AUJ);
  const cd = chiffresDeLaPeriode(factures, dec, AUJ);
  const cn = chiffresDeLaPeriode(factures, nov, AUJ);
  dit('decembre : facture a l emission (sans brouillon ni devis), encaisse au jour du versement', [84000, 2, 89400, 3], [cd.factureXof, cd.pieces, cd.encaisseXof, cd.versements]);
  dit('decembre : reste du a la fin, et ce qui est deja en retard', [42000, 2, 42000], [cd.resteXof, cd.ouvertes, cd.retardXof]);
  dit('novembre : chaque mois dit le sien (l acompte de 0799 compte en novembre)', [120000, 5, 72600, 5], [cn.factureXof, cn.pieces, cn.encaisseXof, cn.versements]);
  dit('novembre : le reste tel qu il etait au 30 (0799, emise en decembre, n existait pas ; 0777 devait encore), le retard au 30', [57000, 3, 12000], [cn.resteXof, cn.ouvertes, cn.retardXof]);
  dit('les periodes offertes : ce mois, le mois d avant, depuis trois mois, l annee', ['2026-12', '2026-11', 'trois-mois', 'annee-2026'], periodesOffertes(AUJ).map((p) => p.cle));
  dit('les periodes offertes, leurs bornes (trois mois : ce mois et les deux d avant)', ['2026-12-01', '2026-12-31', '2026-11-01', '2026-11-30', '2026-10-01', '2026-01-01'],
    [...periodesOffertes(AUJ).slice(0, 2).flatMap((p) => [p.de, p.a]), periodesOffertes(AUJ)[2].de, periodesOffertes(AUJ)[3].de]);
  dit('une cle inconnue retombe sur ce mois ; janvier d avant passe l annee', ['2026-12', 'Décembre 2026', 'Décembre 2025'], [periodeDeLaCle('x', AUJ).cle, periodeDeLaCle(null, AUJ).nom, periodesOffertes('2026-01-15')[1].nom]);
  const vs = versementsDeLaPeriode(factures, nov);
  dit('les versements de novembre, du plus recent au plus ancien', ['2026-11-30', '2026-11-25', '2026-11-21', '2026-11-18', '2026-11-14'], vs.map((v) => v.date));
  dit('un signale qui attend passe en tete, meme hors periode ; un refuse ne compte que dans sa periode', ['s:sg:x', 'v:0802:p-Espèces-52000-2026-12-03'], versementsDeLaPeriode([
    factures[0], piece('sg', 10000, { date: '2026-10-01', signales: [{ id: 'x', date: '2026-10-02', amountXof: 5000, method: 'MTN MoMo', signaleLe: '2026-10-02' }, { id: 'y', date: '2026-10-03', amountXof: 1000, method: 'Espèces', signaleLe: '2026-10-03', refuse: { le: '2026-10-04' } }] }),
  ], dec).map((v) => v.cle));
}

/* ══ 5. À TRAITER (F01) ══════════════════════════════════════════════ */
{
  const visio = { id: 'v', qty: 1, label: 'Visio du 1er déc.', unitXof: 0, discountPct: 0, evaluation: { sorte: 'visio' as const, jour: '2026-12-01' } };
  const pieces = [
    piece('ech', 12000, { date: '2026-11-10' }),
    piece('sig', 50000, { date: '2026-11-18', signales: [{ id: 's', date: '2026-11-18', amountXof: 20000, method: 'MTN MoMo', reference: 'MP1', signaleLe: '2026-11-18' }] }),
    piece('ok', 10000, { date: '2026-12-01', status: 'payée', payments: [versement(10000, 'Espèces', '2026-12-01')] }),
    piece('br', 9000, { date: '2026-11-01', status: 'brouillon' }),
    piece('dv1', 55000, { kind: 'devis', status: 'brouillon', date: '2026-12-03', lines: [visio] }),
    piece('dv2', 31000, { kind: 'devis', status: 'envoyée', date: '2026-11-29' }),
    piece('dv3', 32000, { kind: 'devis', status: 'acceptée', date: '2026-11-24' }),
    piece('dv4', 20000, { kind: 'devis', status: 'brouillon', date: '2026-12-02', creeeLe: '2026-12-02T09:00:00.000Z' }),
    piece('dv5', 20000, { kind: 'devis', status: 'refusée', date: '2026-11-20' }),
  ];
  const juges = {
    relanceDue: (d: Invoice) => (d.id === 'dv2' ? { depuis: '2026-11-29' } : null),
    seanceAPoser: (d: Invoice) => d.id === 'dv3',
    jourDeLaVisio: (d: Invoice) => d.lines.find((l) => l.evaluation?.sorte === 'visio')?.evaluation?.jour,
  };
  const l = aTraiter(pieces, AUJ, juges, F, J);
  dit('a traiter : les cles stables, classees par echeance', ['echue:ech', 'planifier:dv3', 'relancer:dv2', 'verifier:sig:s', 'preparer:dv1', 'preparer:dv4'], l.map((x) => x.cle));
  dit('a traiter : les echeances', ['2026-11-24', '2026-11-26', '2026-12-02', '2026-12-03', '2026-12-03', '2026-12-04'], l.map((x) => x.echeance));
  dit('a traiter : les verbes', ['Ouvrir la facture', 'Planifier la séance', 'Relancer', 'Vérifier le versement', 'Préparer le devis', 'Finir le devis'], l.map((x) => x.verbe));
  dit('ce qui attend, en mots', ['Facture échue · F-ech du 10 nov. · reste 12 000 F', 'Paiement à vérifier · 20 000 F par MTN MoMo, réf. MP1 · F-sig', 'Devis à préparer · visio du 1 déc. · F-dv1'],
    [l[0].quoi, l[3].quoi, l[4].quoi]);
  const g = groupesATraiter(l, AUJ);
  dit('trois groupes : en retard, aujourd hui, ensuite', [3, 2, 1], [g.retard.length, g.jour.length, g.ensuite.length]);
}

/* ══ 6. LE RÉCAPITULATIF, LE PROJET, L'HISTORIQUE (F10, F07, F12) ═════ */
{
  const f = piece('r', 50000, { date: '2026-11-18', payments: [versement(20000, 'MTN MoMo', '2026-11-18')], signales: [{ id: 's', date: '2026-12-01', amountXof: 5000, method: 'Espèces', signaleLe: '2026-12-01T08:00:00.000Z' }] });
  dit('le recapitulatif : Total facture, Acompte confirme par …, Signale, Reste a regler', [
    ['Total facturé', 50000, 'total'], ['Acompte confirmé par MTN MoMo · le 18 nov.', 20000, 'versement'], ['Signalé par Espèces, à vérifier', 5000, 'signale'], ['Reste à régler', 30000, 'reste'],
  ], recapDeLaFacture(f, J).map((r) => [r.label, r.xof, r.sorte]));
  dit('soldee : la derniere ligne le dit', ['Versement confirmé par Espèces · le 3 déc.', 'Soldée'], recapDeLaFacture(piece('s', 10000, { status: 'payée', payments: [versement(10000, 'Espèces', AUJ)] }), J).slice(1).map((r) => r.label));
  dit('le projet : les phrases ecrites seulement', [['La zone concernée', 'Les tempes.'], ['Le résultat recherché', 'Du volume.']],
    projetDit({ projet: { zone: ' Les tempes. ', travail: '  ', resultat: 'Du volume.' } }).map((p) => [p.titre, p.texte]));
  dit('sans projet, rien', [0], [projetDit({}).length]);
  const h = historiqueDeLaPiece(f, F);
  dit('l historique, du plus ancien au plus recent', ['Facture écrite.', '20 000 F par MTN MoMo.', '5 000 F par Espèces signalé, sans référence : à vérifier.'], h.map((x) => x.texte));
}

/* ══ 7. AUJOURD'HUI LIT LA FACTURATION ═══════════════════════════════ */
{
  const a = actionsDeLaFacturation({
    maintenant: Date.parse('2026-12-03T10:00:00.000Z'), nomDe: (id) => (id === 'c1' ? 'Mireille' : ''), francs: F,
    signales: [{ pieceId: 'p1', signaleId: 's1', numero: 'F-1', clientId: 'c1', amountXof: 20000, method: 'MTN MoMo', reference: 'MP1', signaleLe: '2026-11-18T14:40:00.000Z' }],
    echues: [{ pieceId: 'p2', numero: 'F-2', clientId: 'c1', resteXof: 12000, echeance: '2026-11-24' }],
  });
  dit('deux lignes d argent, aux cles d « A traiter », vers la piece', [['verifier:p1:s1', 'point', 'Vérifier le versement', '/factures?id=p1'], ['echue:p2', 'point', 'Facture échue', '/factures?id=p2']],
    a.map((x) => [x.cle, x.sorte, x.quoi, x.geste.vers]));
  dit('leurs details', ['20 000 F par MTN MoMo · réf. MP1 · facture F-1', '12 000 F à régler avant le 24 nov. · facture F-2'], a.map((x) => x.detail));
  dit('la chip Paiements ; pour qui voit les prix seulement', ['paiements', 'paiements', 0, 2],
    [filtreDe(a[0]), filtreDe(a[1]), selonLesAcces(a, { voitLesPrix: false, peut: () => true }).length, selonLesAcces(a, { voitLesPrix: true, peut: () => true }).length]);
}

console.log(`\n${n - ko} sur ${n}${ko ? ' : DES ECHECS.' : '.'}`);
process.exit(ko ? 1 : 0);
