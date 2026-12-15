/* Le harnais de `verifie-ce-que-savait-la-fenetre` (les Portes du paiement,
   V7, 15 décembre 2026) : ce que la fenêtre « Encaisser le rituel » savait
   faire, et que la vente fait désormais, joué sur des données. Construit par
   esbuild, une panne à la fois. Toutes les données sont inventées (aucun nom
   de cliente : le dépôt est public).
   I.   le rituel offert : la pièce à celle qui offre, le reçu à la payeuse ;
   II.  le forfait qui a bougé : la bande, « Reporter le même taux », le
        forfait écrit sur le rendez-vous, aucune remise du comptoir fantôme ;
   III. la Gamme réglée par un autre moyen : par les parts, chacune sa caisse
        et sa trace ; sur une pièce reprise, la Gamme sur son propre versement ;
   IV.  la Gamme ou le pourboire d'un rituel réglé : l'adresse l'ouvre, la
        MÊME pièce grandit, le rituel figé à zéro ;
   V.   la collecte MTN à rapprocher : la direction seule, l'identifiant du
        serveur, la caisse MTN Collection, aucun frais, jamais deux fois ;
   VI.  « Terminer » le jour même reste un geste de la ligne (le câblage dit
        qu'il n'envoie plus rien : le banc .mjs). */
import {
  DIT_DE_LA_COLLECTE_SANS_RESTE, adresseDeLaVente, lisLAdresse, type LecteursDeLAdresse,
} from '../src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur';
import {
  MTN_COLLECTION, destinataireDuRecu, etatDuRapprochement, idDeLaCollecte, laCollecteDeLaVente, laCollecteSePose, laPieceDeLaCollecte,
  leForfaitABouge, leForfaitEcrit, noteDeLaCollecte, payeuseDuRituel, tauxDuForfaitDit, type CollecteLue,
} from '../src/apps/trone/routes/vente/caisse/ce-que-savait-la-fenetre-pur';
import { ouMeneLaCollecte } from '../src/apps/trone/routes/vente/caisse/les-entrees-de-la-vente-pur';
import { NOTE_DE_LA_GAMME, laGammeEnArgent, leCarnetDeLaReprise, repriseDeLaPiece, separeLaGamme } from '../src/apps/trone/routes/vente/encaissement-pur';
import { CAISSE_MTN_COLLECTION, idDuVersementMtn, montantPourLaPiece } from '../src/shared/collecte-mtn-pur';
import { versementsDesParts } from '../src/shared/mnd-pay-pur';
import { remiseDuComptoirAuRendezVous } from '../src/shared/offres-pur';
import { gesteDeLaLigne } from '../src/apps/trone/routes/pilotage/tableau-de-bord-pur';
import {
  invoiceResteXof, invoiceTotal, ligneFacture, ligneProduit, type Invoice, type InvoicePayment,
} from '../src/shared/finance';

let echecs = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const argent = (n: number) => `${n.toLocaleString('fr-FR').replace(/\s/g, ' ')} F`;

/* ── I. LE RITUEL OFFERT ─────────────────────────────────────────────────── */
dit('I.1 celle qui offre paie, devant le compte famille', 'c-marraine', payeuseDuRituel({ offertPar: 'c-marraine', payeurDuCompte: 'c-parent', cliente: 'c-soignee' }));
dit('I.2 sans offre : le payeur du compte (le parent payeur)', 'c-parent', payeuseDuRituel({ offertPar: '', payeurDuCompte: 'c-parent', cliente: 'c-soignee' }));
dit('I.3 sans compte : la cliente', 'c-soignee', payeuseDuRituel({ offertPar: undefined, payeurDuCompte: '', cliente: 'c-soignee' }));
dit('I.4 un offertPar d espaces ne compte pas', 'c-parent', payeuseDuRituel({ offertPar: '  ', payeurDuCompte: 'c-parent', cliente: 'c-soignee' }));
const marraine = { id: 'c-marraine', phone: '0100000001' };
const soignee = { id: 'c-soignee', phone: '0100000002' };
dit('I.5 le reçu part chez la payeuse qui a un numéro', 'c-marraine', destinataireDuRecu(marraine, soignee)?.id);
dit('I.6 la payeuse sans numéro : la soignée', 'c-soignee', destinataireDuRecu({ id: 'c-marraine', phone: '  ' }, soignee)?.id);
dit('I.7 sans payeuse sur le poste : la soignée', 'c-soignee', destinataireDuRecu(undefined, soignee)?.id);

/* ── II. LE FORFAIT QUI A BOUGÉ ─────────────────────────────────────────── */
const forfait = { nom: 'Forfait mariage', totalXof: 36000, baseXof: 40000, poseAt: '2026-11-20' };
dit('II.1 sans forfait : rien ne bouge', null, leForfaitABouge({}, 45000));
dit('II.2 la composition inchangée : rien ne bouge', null, leForfaitABouge({ forfait }, 40000));
dit('II.3 un Moment n a jamais « bougé » (sa part vaut son tiers)', null, leForfaitABouge({ forfait, momentEnTrois: { rang: 2 } }, 45000));
const bouge = leForfaitABouge({ forfait }, 45000);
dit('II.4 la bande : le portait-sur, le vaut, le promis, le taux, le reporté', { nom: 'Forfait mariage', baseXof: 40000, brutXof: 45000, promisXof: 36000, tauxPct: 10, reporteXof: 40500 },
  bouge && { ...bouge, tauxPct: Math.round(bouge.tauxPct * 1000) / 1000 });
dit('II.5 le taux dit au dixième, en virgule', '12,5', tauxDuForfaitDit(12.5));
dit('II.6 le total promis tient : écrit sur le rendez-vous, le prix d aujourd hui en base, la date gardée',
  { nom: 'Forfait mariage', totalXof: 36000, baseXof: 45000, poseAt: '2026-11-20' }, leForfaitEcrit(forfait, { brutXof: 45000, totalXof: 36000, aujourdhui: '2026-12-15' }));
dit('II.7 reporté au même taux : un total neuf, posé aujourd hui',
  { nom: 'Forfait mariage', totalXof: 40500, baseXof: 45000, poseAt: '2026-12-15' }, leForfaitEcrit(forfait, { brutXof: 45000, totalXof: 40500, aujourdhui: '2026-12-15' }));
dit('II.8 un forfait sans nom ne s en invente pas', { totalXof: 36000, baseXof: 45000, poseAt: '2026-11-20' }, leForfaitEcrit({ ...forfait, nom: '  ' }, { brutXof: 45000, totalXof: 36000, aujourdhui: '2026-12-15' }));
/* LA REMISE DU COMPTOIR : mesurée contre le rendez-vous qui porte déjà le
   forfait du passage, elle est nulle ; mesurée contre l'ancien forfait, le
   report ferait une remise fantôme de 4 500 F. */
dit('II.9 reporté : aucune remise du comptoir fantôme (le rendez-vous lu avec le forfait du passage)', 0,
  remiseDuComptoirAuRendezVous({ brutDuRituelXof: 45000, encaisseXof: 40500, resteAvantXof: 40500 }));
dit('II.10 le total promis encaissé : aucune remise du comptoir', 0,
  remiseDuComptoirAuRendezVous({ brutDuRituelXof: 45000, encaisseXof: 36000, resteAvantXof: 36000 }));

/* ── III. LA GAMME RÉGLÉE PAR UN AUTRE MOYEN : LES PARTS ─────────────────── */
const parts = [
  { id: 'ip-rituel', methode: 'MTN MoMoPay', montantXof: 25000, caisse: 'MTN MoMoPay', trace: { momo: { ref: '1234567890', compte: 'maison' } } },
  { id: 'ip-gamme', methode: 'Espèces', montantXof: 9000, caisse: 'Espèces' },
];
const vParts = versementsDesParts(parts as never, { date: '2026-12-15', time: '10:30', encaissePar: 'Une caissière', demandes: [] });
dit('III.1 chaque part, son versement : sa caisse, son moyen, sa trace', [
  { id: 'ip-rituel', cashbox: 'MTN MoMoPay', method: 'MTN MoMoPay', trace: true },
  { id: 'ip-gamme', cashbox: 'Espèces', method: 'Espèces', trace: false },
], vParts.map((v) => ({ id: v.id, cashbox: v.cashbox, method: v.method, trace: !!v.trace })));
const surLaReprise = separeLaGamme(vParts, laGammeEnArgent(9000, 0, 25000), () => 'ip-neuf');
dit('III.2 sur une pièce reprise, la Gamme se taille dans la DERNIÈRE part (les espèces), notée « Gamme »',
  [['ip-rituel', 25000, ''], ['ip-gamme', 9000, NOTE_DE_LA_GAMME]], surLaReprise.map((v) => [v.id, v.amountXof, v.note ?? '']));
const carnet = leCarnetDeLaReprise({ versements: surLaReprise, resteDuRituelXof: 25000, avoirXof: 0, pieceId: 'p-1', date: '2026-12-15', nouvelId: () => 'pay-1' });
dit('III.3 le carnet prend le rituel par son moyen (MTN), jamais la Gamme', { recu: 25000, moyens: ['MTN MoMoPay'] }, { recu: carnet.recuXof, moyens: carnet.lignes.map((l) => l.method) });

/* ── IV. LE RITUEL RÉGLÉ : SA GAMME OU SON POURBOIRE, SUR LA MÊME PIÈCE ──── */
type R = { id: string; clientId?: string; branchId?: string; status?: string };
const RDVS: R[] = [
  { id: 'r-regle', clientId: 'c1', branchId: 'b1', status: 'honoré' },
  { id: 'r-reste', clientId: 'c1', branchId: 'b1', status: 'honoré' },
  { id: 'r-sans-piece-regle', clientId: 'c1', branchId: 'b1', status: 'honoré' },
  { id: 'r-mtn', clientId: 'c1', branchId: 'b1', status: 'honoré' },
];
const PIECES = [
  { id: 'p-regle', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0101', reste: 0, rdv: 'r-regle' },
  { id: 'p-reste', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0102', reste: 25000, rdv: 'r-reste' },
  { id: 'p-mtn', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0103', reste: 25000, rdv: 'r-mtn' },
];
const REF = '7f3c2a10-1b2c-4d3e-8f4a-5b6c7d8e9f00';
const REF_POSEE = '7f3c2a10-1b2c-4d3e-8f4a-5b6c7d8e9f01';
const REF_AUTRE = '7f3c2a10-1b2c-4d3e-8f4a-5b6c7d8e9f02';
const REF_PAS = '7f3c2a10-1b2c-4d3e-8f4a-5b6c7d8e9f03';
const COLLECTES: Record<string, (CollecteLue & { pieceDejaPosee?: string }) | null> = {
  [REF]: { reference: REF, rdv_id: 'r-mtn', etat: 'recu', a_rapprocher: 'registre_requis', montant_xof: 25400 + 2000, frais_ajoutes_xof: 400, pourboire_xof: 2000 },
  [REF_POSEE]: { reference: REF_POSEE, rdv_id: 'r-mtn', etat: 'recu', a_rapprocher: 'registre_requis', montant_xof: 25400, frais_ajoutes_xof: 400, pourboire_xof: 0, pieceDejaPosee: 'p-mtn' },
  [REF_AUTRE]: { reference: REF_AUTRE, rdv_id: 'r-autre', etat: 'recu', a_rapprocher: 'deja_reglee', montant_xof: 25400, frais_ajoutes_xof: 400 },
  [REF_PAS]: { reference: REF_PAS, rdv_id: 'r-mtn', etat: 'recu', a_rapprocher: null, pose_le: '2026-12-15T10:00:00Z', montant_xof: 25400, frais_ajoutes_xof: 400 },
  'en-route': null,
};
let direction = true;
const L = (): LecteursDeLAdresse => ({
  brancheId: 'b1',
  nomDeLaMaison: () => undefined,
  rdv: (id) => RDVS.find((r) => r.id === id),
  cliente: (id) => (id === 'c1' ? { id, branchId: 'b1' } : undefined),
  piece: (id) => PIECES.find((p) => p.id === id),
  pieceDuRdv: (a) => PIECES.find((p) => p.rdv === a.id),
  rdvDeLaPiece: (p) => RDVS.find((r) => r.id === PIECES.find((x) => x.id === p.id)?.rdv),
  resteDeLaPiece: (p) => PIECES.find((x) => x.id === p.id)?.reste ?? 0,
  duDuRdv: (a) => (a.id === 'r-sans-piece-regle' ? 0 : 25000),
  capture: () => ({ id: 'm-1', statut: 'a-verifier', lecture: { estUnPaiement: true, montantXof: 5000, moyen: 'virement', jour: '2026-12-15' } }),
  especes: () => ({ id: 'e-1', rdvId: 'r-regle', statut: 'a-remettre', montantXof: 5000, note: 'x' }),
  collecte: (ref) => (ref in COLLECTES ? COLLECTES[ref] : undefined),
  estDirection: direction,
});
dit('IV.1 un rituel réglé s ouvre pour sa Gamme ou son pourboire, sur SA pièce (au lieu de « déjà réglé »)',
  { geste: 'vente-du-rdv', rdvId: 'r-regle', clientId: 'c1', pieceId: 'p-regle', regle: true }, lisLAdresse({ rdv: 'r-regle' }, L()));
dit('IV.2 une capture ne se pose jamais sur un rituel réglé', { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: 'p-regle' }, lisLAdresse({ rdv: 'r-regle', capture: 'm-1' }, L()));
dit('IV.3 des espèces de TPE non plus', { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: 'p-regle' }, lisLAdresse({ rdv: 'r-regle', especes: 'e-1' }, L()));
dit('IV.4 un rituel qui doit encore : la reprise de V3, sans « regle »', { geste: 'vente-du-rdv', rdvId: 'r-reste', clientId: 'c1', pieceId: 'p-reste' }, lisLAdresse({ rdv: 'r-reste' }, L()));
dit('IV.5 un rituel réglé SANS pièce reste refusé (sa pièce s émet d abord : le Carnet le fait)',
  'refus', lisLAdresse({ rdv: 'r-sans-piece-regle' }, L()).geste);
/* LA MÊME PIÈCE GRANDIT : le rituel figé à zéro (ses lignes, son journal),
   la Gamme sur son versement noté, le pourboire cumulé. */
const pieceReglee: Invoice = {
  id: 'p-regle', branchId: 'b1', kind: 'facture', number: 'MND-0101', clientId: 'c1', date: '2026-12-10', theme: 'Aube', status: 'payée',
  lines: [ligneFacture('Rituel du jour', 25000, 1, 0)], globalDiscountPct: 0,
  payments: [{ id: 'ip-avant', date: '2026-12-10', amountXof: 25000, method: 'Espèces', cashbox: 'Espèces' }],
} as Invoice;
const gamme = separeLaGamme([{ id: 'ip-g', date: '2026-12-15', amountXof: 9000, method: 'MTN MoMoPay', cashbox: 'MTN MoMoPay' } as InvoicePayment], laGammeEnArgent(9000, 0, 0), () => 'ip-x');
const grandie = repriseDeLaPiece(pieceReglee, {
  lignesDuRituel: pieceReglee.lines, estDeLaGamme: (l) => !!l.produitId, lignesEnPlus: [ligneProduit('prod-1', 'Huile de la Maison', 9000, 1)],
  versements: gamme, pourboireXof: 2000, apptId: 'r-regle',
});
dit('IV.6 la Gamme d un rituel réglé : la MÊME pièce (son identifiant, son numéro), aucune jumelle', ['p-regle', 'MND-0101'], [grandie.id, grandie.number]);
dit('IV.7 son journal : l argent d avant, puis la Gamme sur son versement noté « Gamme »', [['ip-avant', 25000, ''], ['ip-g', 9000, NOTE_DE_LA_GAMME]],
  (grandie.payments ?? []).map((v) => [v.id, v.amountXof, v.note ?? '']));
dit('IV.8 ses lignes : le rituel, puis le produit ; soldée, total 34 000 F, pourboire 2 000 F', { lignes: ['Rituel du jour', 'Huile de la Maison'], total: 34000, reste: 0, statut: 'payée', merci: 2000 },
  { lignes: grandie.lines.map((l) => l.label), total: invoiceTotal(grandie), reste: invoiceResteXof(grandie), statut: grandie.status, merci: grandie.tipXof });
const carnetRegle = leCarnetDeLaReprise({ versements: gamme, resteDuRituelXof: 0, avoirXof: 0, pieceId: 'p-regle', date: '2026-12-15', nouvelId: () => 'pay-x' });
dit('IV.9 le rendez-vous ne reçoit rien de plus (figé à zéro) : ni carnet, ni honneur', { recu: 0, lignes: 0 }, { recu: carnetRegle.recuXof, lignes: carnetRegle.lignes.length });
const merciSeul = repriseDeLaPiece(pieceReglee, { lignesDuRituel: pieceReglee.lines, versements: [], pourboireXof: 2000, apptId: 'r-regle' });
dit('IV.10 le pourboire seul : la même pièce, son journal intact, le merci posé', { id: 'p-regle', journal: ['ip-avant'], merci: 2000, statut: 'payée' },
  { id: merciSeul.id, journal: (merciSeul.payments ?? []).map((v) => v.id), merci: merciSeul.tipXof, statut: merciSeul.status });

/* ── V. LA COLLECTE MTN À RAPPROCHER ─────────────────────────────────────── */
dit('V.1 l identifiant du versement est celui que le serveur pose', idDuVersementMtn(REF), idDeLaCollecte(REF.toUpperCase()));
dit('V.2 la caisse est celle des règlements MTN', CAISSE_MTN_COLLECTION, MTN_COLLECTION);
const c1 = laCollecteDeLaVente(COLLECTES[REF]!);
dit('V.3 ce qu elle apporte : sans les 1,6 % ajoutés, le merci à part', { reference: REF, montantXof: 25000, pourboireXof: 2000, raison: 'registre_requis' }, c1);
dit('V.4 la pièce + le merci = ce que le serveur aurait posé (montantPourLaPiece)', montantPourLaPiece({ montant_xof: 27400, frais_ajoutes_xof: 400 }), c1.montantXof + c1.pourboireXof);
dit('V.5 l adresse : la vente du rendez-vous, la collecte qui voyage', { geste: 'vente-du-rdv', rdvId: 'r-mtn', clientId: 'c1', pieceId: 'p-mtn', collecte: c1 },
  lisLAdresse({ rdv: 'r-mtn', collecte: REF }, L()));
direction = false;
dit('V.6 réservé à la direction', { geste: 'refus', dit: 'Rapprocher un règlement MTN est réservé à la direction.' }, lisLAdresse({ rdv: 'r-mtn', collecte: REF }, L()));
direction = true;
dit('V.7 encore en lecture : l adresse attend', true, (lisLAdresse({ rdv: 'r-mtn', collecte: 'en-route' }, L()) as { attendre?: boolean }).attendre === true);
dit('V.8 absente du registre : refusée', 'refus', lisLAdresse({ rdv: 'r-mtn', collecte: 'inconnue' }, L()).geste);
dit('V.9 celle d un autre rendez-vous : refusée', 'refus', lisLAdresse({ rdv: 'r-mtn', collecte: REF_AUTRE }, L()).geste);
dit('V.10 déjà sur une pièce : refusée, la pièce nommée (jamais deux fois)', { geste: 'refus', pieceId: 'p-mtn' },
  (({ geste, pieceId }) => ({ geste, pieceId }))(lisLAdresse({ rdv: 'r-mtn', collecte: REF_POSEE }, L()) as { geste: string; pieceId?: string }));
dit('V.11 posée par le serveur (pas « à rapprocher ») : refusée', 'refus', lisLAdresse({ rdv: 'r-mtn', collecte: REF_PAS }, L()).geste);
dit('V.12 une séance réglée : rien à porter, la phrase dite', { geste: 'refus', dit: DIT_DE_LA_COLLECTE_SANS_RESTE, pieceId: 'p-regle' },
  lisLAdresse({ rdv: 'r-regle', collecte: REF_AUTRE.replace('02', '02') }, { ...L(), collecte: () => ({ ...COLLECTES[REF]!, rdv_id: 'r-regle' }) }));
dit('V.13 l adresse la porte, encodée', `/caisse?rdv=r-mtn&collecte=${REF}`, adresseDeLaVente({ rdv: 'r-mtn', collecte: REF }));
dit('V.14 la part : au plus le reste ; l écart dit, rien de plus posé', { pose: 20000, ecartXof: 5000 },
  (({ pose, ecartXof }) => ({ pose, ecartXof }))(laCollecteSePose(c1, 20000, argent) as { pose: number; ecartXof: number }));
dit('V.15 tout tient : posé entier, sans frais', { pose: 25000, ecartXof: 0 }, (({ pose, ecartXof }) => ({ pose, ecartXof }))(laCollecteSePose(c1, 30000, argent) as { pose: number; ecartXof: number }));
dit('V.16 rien à encaisser : rien n est posé', true, 'refus' in laCollecteSePose(c1, 0, argent));
const vMtn = versementsDesParts([{ id: idDeLaCollecte(REF), methode: MTN_COLLECTION, montantXof: 25000, caisse: MTN_COLLECTION, note: noteDeLaCollecte(REF) }], { date: '2026-12-15', time: '11:00', demandes: [] });
dit('V.17 le versement : mtn-<référence>, MTN Collection, sa référence dans la note, aucun frais', { id: `mtn-${REF}`, method: 'MTN Collection', cashbox: 'MTN Collection', montant: 25000, ref: true, n: 1 },
  { id: vMtn[0].id, method: vMtn[0].method, cashbox: vMtn[0].cashbox, montant: vMtn[0].amountXof, ref: (vMtn[0].note ?? '').includes(REF), n: vMtn.length });
const pieceMtn = { id: 'p-mtn', number: 'MND-0103', payments: [{ id: `mtn-${REF}`, amountXof: 20000 }] };
dit('V.18 rapprochée : la pièce qui porte son versement, et ce qui reste sur le compte', { rapprochee: true, pieceId: 'p-mtn', numero: 'MND-0103', resteXof: 5000 },
  etatDuRapprochement(COLLECTES[REF]!, [pieceMtn]));
dit('V.19 pas encore rapprochée', { rapprochee: false }, etatDuRapprochement(COLLECTES[REF]!, [{ id: 'p-x', payments: [] }]));
dit('V.20 laPieceDeLaCollecte retrouve la pièce', 'p-mtn', laPieceDeLaCollecte(REF, [pieceMtn])?.piece.id);
dit('V.21 la ligne MTN à rapprocher mène à la vente, avec sa référence', { vers: 'rapprocher', rdvId: 'r-mtn', reference: REF },
  ouMeneLaCollecte({ reference: REF.toUpperCase(), rdv_id: 'r-mtn', etat: 'recu', a_rapprocher: 'registre_requis' }, { rdvExiste: true, resteXof: 25000, pieceId: 'p-mtn' }));
dit('V.22 rapprochée : la ligne mène à sa pièce, rien ne se pose deux fois', { vers: 'facture', pieceId: 'p-mtn' },
  ouMeneLaCollecte({ reference: REF, rdv_id: 'r-mtn', etat: 'recu', a_rapprocher: 'registre_requis' }, { rdvExiste: true, resteXof: 5000, pieceId: 'p-mtn', rapprocheeSur: 'p-mtn' }));

/* ── VI. « TERMINER » LE JOUR MÊME ───────────────────────────────────────── */
dit('VI.1 le Tableau de bord dit encore « Terminer » le jour même, « Honorer » un jour passé', ['Terminer', 'Honorer', 'Confirmer'],
  [gesteDeLaLigne('confirmé', '2026-12-15', '2026-12-15'), gesteDeLaLigne('confirmé', '2026-12-14', '2026-12-15'), gesteDeLaLigne('en attente', '2026-12-15', '2026-12-15')]);

console.log(echecs ? `\n${echecs} ECHEC(S).` : '\nLa regle tient.');
process.exit(echecs ? 1 : 0);
