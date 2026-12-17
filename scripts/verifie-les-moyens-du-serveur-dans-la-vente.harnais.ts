/* LES MOYENS DU SERVEUR DANS LA VENTE, ÉPROUVÉS — `node scripts/verifie-les-moyens-du-serveur-dans-la-vente.mjs [--prouve]`.

   9 décembre 2026, les Portes du paiement, V2 (écrans C et G de la maquette
   RL9nsdpE…) : Payer par MTN, KkiaPay (au Trône et le QR) et « Envoyer le
   lien Régler » dans la vente d'un rituel qui n'a pas encore sa pièce.

   I.  LA RÈGLE, JOUÉE sur des données (vente/caisse/la-piece-a-regler-pur,
       shared/choix-du-moyen-pur) : la pièce émise égale au ticket et son
       reste égal à ce que le ticket demande (acompte et carnet déduits,
       critique 2.1) ; jamais « payée » ; idempotente ; le ticket qui n'égale
       pas le rituel refusé avec sa raison (Gamme, remise, code, part, avoir,
       prestations, montant : 2.2) ; les moyens masqués sans rendez-vous,
       grisés sinon ; l'argent arrivé ; le pourboire une fois (2.4) ; le
       message du lien signé une seule fois de la devise.
   II. LE CÂBLAGE, lu dans les fichiers : la vente (Caisse.tsx) relit la garde
       L15, la pièce jumelle au serveur, puis la pièce du rendez-vous AVANT
       d'émettre, écrit par `verseSurLaPiece`, verrouille le ticket (fieldset
       désactivé : le clavier aussi), n'écrit rien de payé, honore en silence
       et partage une fois SEULEMENT quand le moyen demandé a soldé la pièce ;
       le lien n'honore pas (M08 suspendu) et ne se dit jamais « envoyé » ;
       les panneaux attendent la pièce, distinguent « posé » de « fermer »,
       et rendent la main au démontage.
   CONTRE-RELECTURE DU 10 DÉCEMBRE 2026 (constats 1 à 10, 13) : l'argent
   jugé contre le moyen demandé (`jugeLArgentArrive`), la jumelle au serveur,
   le numéro du lien, le bouton MTN qui dit le pourboire, le lien « préparé »,
   le prix figé à l'argent, le réseau écouté.

   Montants et noms inventés. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  RAISON_DU_REFUS, SANS_RENDEZ_VOUS, ditLArgentInattendu, ditLeLienRegler, ditLeVerrou, estDuMoyenDemande, jugeLArgentArrive, lArgentArrive, libelleDuBoutonMtn,
  numeroDuLienRegler, peutDemanderAuServeur, pieceARegler, pieceJumelleAuServeur, pourboireAPartager, resteDeLaPieceEmise, versementsConnus,
  type TicketPourLeServeur,
} from '../src/apps/trone/routes/vente/caisse/la-piece-a-regler-pur';
import { versementsDuTicket, lArgentDejaRecu } from '../src/apps/trone/routes/vente/encaissement-pur';
import { HORS_LIGNE, PAS_CHEZ_MTN, RAILS_DU_SERVEUR, leChoixDuMoyen, type ContexteDuChoix } from '../src/shared/choix-du-moyen-pur';
import { ligneFacture, ligneProduit, invoiceTotal, invoiceResteXof, type Invoice, type InvoicePayment } from '../src/shared/finance';
import { DEVISE_COMPLETE, signeLeMessage } from '../src/shared/identite';
import { motDuLienRegler } from '../src/shared/regler-par-fedapay-pur';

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
const tranche = (s: string, de: string, a: string): string => {
  const i = s.indexOf(de);
  if (i < 0) return '';
  const j = s.indexOf(a, i + de.length);
  return j < 0 ? s.slice(i) : s.slice(i, j);
};

/* ══════════ I. LA RÈGLE ══════════ */
console.log('I. La regle');

const JOUR = '2026-12-02';
const S1 = 'sv-a';
const S2 = 'sv-b';
const coquille = (id = 'inv-ticket'): Invoice => ({
  id, branchId: 'br', kind: 'facture', number: 'MND-2026-0400', status: 'envoyée', date: JOUR, clientId: 'cl-1', lines: [],
  globalDiscountPct: 0, theme: 'Aube', payment: 'Espèces', cashbox: 'Tiroir',
} as unknown as Invoice);
const lignes = () => [ligneFacture('Rituel du banc', 30000), ligneFacture('Soin du banc', 10000)];

/* 1. La pièce émise : son reste égale ce que le ticket demande (2.1). */
{
  const rdv = { date: JOUR, depositConfirmed: true, depositXof: 10000, depositConfirmedAt: '2026-11-28T09:00:00.000Z', payments: [{ id: 'c1', amountXof: 5000, date: '2026-11-30' }] } as Parameters<typeof lArgentDejaRecu>[0];
  const deja = lArgentDejaRecu(rdv, JOUR);
  /* Ce que `leTicket` dit : net 40 000 F, déjà reçu 15 000 F, à payer 25 000 F. */
  const acompteXof = 15000;
  const dejaRecu = versementsDuTicket({ nouvelId: (() => { let i = 0; return () => `ip-${++i}`; })(), date: JOUR, comptantXof: 0, moyen: '', avoirXof: 0, acompteXof, acompteDate: '2026-11-28', dejaRecu: deja });
  const l = lignes();
  const piece = pieceARegler(coquille(), { apptId: 'rdv-1', lignes: l, dejaRecu, acompteXof, encaissePar: 'Expert' });
  dit('I.1 la piece emise : id du ticket, le rendez-vous, les lignes du ticket, envoyee, sans moyen ni caisse, qui l a emise',
    ['inv-ticket', 'rdv-1', 2, 'envoyée', undefined, undefined, 'Expert', 'MND-2026-0400', JOUR],
    [piece.id, piece.apptId, piece.lines.length, piece.status, piece.payment, piece.cashbox, piece.encaissePar, piece.number, piece.date]);
  dit('I.1 le total est celui du ticket, et le RESTE est ce que le ticket demande : l acompte et le carnet deduits, chacun a son jour (2.1)',
    [40000, 25000, 25000, [['Acompte', 10000, '2026-11-28'], ['Acompte', 5000, '2026-11-30']], 15000],
    [invoiceTotal(piece), invoiceResteXof(piece), resteDeLaPieceEmise(piece), piece.payments?.map((v) => [v.method, v.amountXof, v.date]), piece.depositCreditXof]);
  const encore = pieceARegler(coquille(), { apptId: 'rdv-1', lignes: l, dejaRecu, acompteXof, encaissePar: 'Expert' });
  dit('I.1 idempotente : la meme coquille, les memes lignes, la meme piece', JSON.stringify(piece), JSON.stringify(encore));
  dit('I.1 les versements connus a l emission : ceux de l acompte et du carnet', ['ip-1', 'ip-2'], versementsConnus(piece));
  const sans = pieceARegler(coquille('inv-2'), { apptId: 'rdv-2', lignes: lignes(), dejaRecu: [], acompteXof: 0 });
  dit('I.1 sans argent deja recu : aucun versement, reste = total, toujours envoyee', [[], 40000, 'envoyée', undefined], [sans.payments, invoiceResteXof(sans), sans.status, sans.depositCreditXof]);
  const couverte = pieceARegler(coquille('inv-3'), { apptId: 'rdv-3', lignes: lignes(), dejaRecu: [{ id: 'a', date: JOUR, amountXof: 40000, method: 'Acompte' }], acompteXof: 40000 });
  dit('I.1 jamais « payee » sans argent du jour, meme couverte par l acompte (le choix refuse « rien »)', ['envoyée', 0], [couverte.status, invoiceResteXof(couverte)]);
  const produit = pieceARegler(coquille('inv-4'), { apptId: 'rdv-4', lignes: [ligneProduit('pr-1', 'Brume', 6000)], dejaRecu: [], acompteXof: 0 });
  dit('I.1 une ligne de produit garde son produitId (le stock saurait sortir, 2.3)', 'pr-1', produit.lines[0]?.produitId);
  const remisee = pieceARegler(coquille('inv-5'), { apptId: 'rdv-5', lignes: lignes(), dejaRecu: [], acompteXof: 0, remise: { xof: 5000, label: 'Remise' } });
  dit('I.1 une remise en francs s ecrit (la regle generale ; le serveur la refuse en amont)', [5000, 'Remise', 35000], [remisee.globalDiscountXof, remisee.discountLabel, invoiceTotal(remisee)]);
}

/* 2. Le ticket égale-t-il le rituel ? (2.2) */
{
  const base: TicketPourLeServeur = {
    rendezVous: true, lignes: [{ kind: 'service', key: `s:${S1}`, qty: 1, discEff: 0 }, { kind: 'service', key: `s:${S2}`, qty: 1, discEff: 0 }],
    serviceIdsDuRituel: [S1, S2], remisePct: 0, remiseXof: 0, promoXof: 0, nbParts: 0, avoirXof: 0, aPayerXof: 25000, duDuRituelXof: 25000,
  };
  const cas = (o: Partial<TicketPourLeServeur>) => { const v = peutDemanderAuServeur({ ...base, ...o }); return v.ok ? 'ok' : v.cause; };
  dit('I.2 le ticket egal au rituel : oui', 'ok', cas({}));
  dit('I.2 sans rendez-vous : refuse, la raison est « sans rendez-vous » (masques)', ['sans-rendez-vous', SANS_RENDEZ_VOUS],
    [cas({ rendezVous: false }), (peutDemanderAuServeur({ ...base, rendezVous: false }) as { raison: string }).raison]);
  dit('I.2 la Gamme, une formation : refuses, la raison dit d encaisser au comptoir ou de retirer', ['gamme', 'formation', true, true],
    [cas({ lignes: [...base.lignes, { kind: 'product', key: 'p:pr-1', qty: 1 }] }), cas({ lignes: [...base.lignes, { kind: 'formation', key: 'f:x', qty: 1 }] }),
      /encaissez-la au comptoir, ou retirez-la/.test(RAISON_DU_REFUS.gamme), /encaissez-la au comptoir, ou retirez-la/.test(RAISON_DU_REFUS.formation)]);
  dit('I.2 une remise sur tout, en francs, de ligne, un soin offert (100 %) : refuses', ['remise', 'remise', 'remise', 'remise'],
    [cas({ remisePct: 10 }), cas({ remiseXof: 1000 }), cas({ lignes: [{ ...base.lignes[0], discEff: 10 }, base.lignes[1]] }), cas({ lignes: [{ ...base.lignes[0], discEff: 100 }, base.lignes[1]] })]);
  dit('I.2 un code, une part, l avoir : refuses, chacun sa raison', ['code', 'part', 'avoir', true, true, true],
    [cas({ promoXof: 3000 }), cas({ nbParts: 1 }), cas({ avoirXof: 5000 }),
      /retirez-le/.test(RAISON_DU_REFUS.code), /une part est déjà posée/.test(RAISON_DU_REFUS.part), /l’avoir est pris/.test(RAISON_DU_REFUS.avoir)]);
  dit('I.2 d autres prestations que celles du rendez-vous, une en moins, une en double : refuses', ['prestations', 'prestations', 'prestations'],
    [cas({ lignes: [{ kind: 'service', key: 's:autre', qty: 1 }, base.lignes[1]] }), cas({ lignes: [base.lignes[0]] }), cas({ lignes: [{ ...base.lignes[0], qty: 2 }, base.lignes[1]] })]);
  dit('I.2 le ticket ne demande pas ce que le rendez-vous doit (un prix tape) : refuse ; rien a demander : refuse', ['montant', 'rien'],
    [cas({ aPayerXof: 20000 }), cas({ aPayerXof: 0, duDuRituelXof: 0 })]);
  dit('I.2 hors ligne, en devise, sur une piece reprise : refuses', ['hors-ligne', HORS_LIGNE, 'devise', 'piece-emise'],
    [cas({ horsLigne: true }), RAISON_DU_REFUS['hors-ligne'], cas({ enDevise: true }), cas({ pieceReprise: true })]);
  dit('I.2 l ordre des raisons : sans rendez-vous d abord, puis la piece, puis le reseau', ['sans-rendez-vous', 'piece-emise'],
    [cas({ rendezVous: false, pieceReprise: true, horsLigne: true }), cas({ pieceReprise: true, horsLigne: true, nbParts: 2 })]);
}

/* 3. Le choix du moyen, dans la vente. */
{
  const OKS = { ouvert: true, repond: true };
  const MTN_TEL = '01 97 00 00 12';
  const MOOV_TEL = '01 95 00 00 40';
  const vente = (o: Partial<ContexteDuChoix> = {}) => leChoixDuMoyen({
    voie: 'mobile', telephone: MTN_TEL, montantXof: 25_000, sante: { mtn: OKS, fedapay: OKS }, tapGoOuvert: false, bloc: true, ...o,
  });
  const rails = (c: ReturnType<typeof leChoixDuMoyen>) => c.ordre.map((l) => l.rail);
  const sans = vente({ railsDuServeur: false });
  dit('I.3 sans rendez-vous : les trois moyens du serveur sont masques, Elle l a deja envoye reste, rien d office', [false, true, null],
    [sans.ordre.some((l) => RAILS_DU_SERVEUR.includes(l.rail)), rails(sans).includes('momopay'), sans.rail]);
  const avec = vente();
  dit('I.3 un rendez-vous, un numero MTN : Payer par MTN d abord, puis Elle l a deja envoye, puis KkiaPay (M02)', [['mtn', 'momopay', 'kkiapay'], 'mtn', false],
    [rails(avec), avec.rail, avec.ordre.some((l) => l.hors)]);
  const moov = vente({ telephone: MOOV_TEL, kkiapay: { ouvert: true } });
  dit('I.3 un numero Moov : KkiaPay en tete, Payer par MTN en dernier, grise avec sa raison, sans panne', ['kkiapay', { rail: 'mtn', hors: PAS_CHEZ_MTN, grise: true }, undefined],
    [moov.rail, moov.ordre.at(-1), moov.panne]);
  const grise = vente({ serveurGrise: RAISON_DU_REFUS.gamme });
  dit('I.3 le ticket n egale pas le rituel : MTN et KkiaPay grises avec la raison, rien d office, la phrase la dit une fois, aucune panne',
    [[{ rail: 'mtn', hors: RAISON_DU_REFUS.gamme, grise: true }, { rail: 'momopay' }, { rail: 'kkiapay', hors: RAISON_DU_REFUS.gamme, grise: true }], null, true, undefined],
    [grise.ordre, grise.rail, /^Payer par MTN et KkiaPay ne se proposent pas : la Gamme est au ticket/.test(grise.pourquoi) && /« Elle l’a déjà envoyé »/.test(grise.pourquoi), grise.panne]);
  const horsLigne = vente({ horsLigne: true });
  dit('I.3 hors ligne : les moyens du serveur grises « le Trone est hors ligne », rien d office', [true, null], [
    horsLigne.ordre.filter((l) => RAILS_DU_SERVEUR.includes(l.rail)).every((l) => l.grise && l.hors === HORS_LIGNE), horsLigne.rail]);
  const carteSans = vente({ voie: 'carte', railsDuServeur: false });
  const carteAvec = vente({ voie: 'carte', kkiapay: { ouvert: true } });
  dit('I.3 la carte : le QR de son rendez-vous masque sans rendez-vous, present avec', [['tpeKkiapay', 'terminal'], ['tpeKkiapay', 'qrKkiapay', 'terminal'], 'tpeKkiapay'],
    [rails(carteSans), rails(carteAvec), carteAvec.rail]);
  const parts = vente({ plusieursParts: true });
  dit('I.3 plusieurs parts : MTN et KkiaPay hors du cas (la regle d avant), pas grises', [true, false],
    [parts.ordre.filter((l) => RAILS_DU_SERVEUR.includes(l.rail)).every((l) => !!l.hors), parts.ordre.some((l) => l.grise)]);
}

/* 4. L'argent arrivé, le pourboire une fois. */
{
  const p = pieceARegler(coquille('inv-a'), { apptId: 'rdv-a', lignes: lignes(), dejaRecu: [{ id: 'acompte-1', date: JOUR, amountXof: 10000, method: 'Acompte' }], acompteXof: 10000 });
  const connus = versementsConnus(p);
  const arrive: InvoicePayment = { id: 'mtn-REF1', date: JOUR, amountXof: 30000, method: 'MTN Collection', cashbox: 'MTN Collection', time: '10:52' };
  const apres: Invoice = { ...p, payments: [...(p.payments ?? []), arrive], status: 'payée', tipXof: 2000 };
  dit('I.4 rien d arrive a l emission ; le versement du serveur arrive, ni l acompte ni l avoir ne comptent', [0, 1, 30000, 'mtn-REF1', 0],
    [lArgentArrive(p, connus).sommeXof, lArgentArrive(apres, connus).versements.length, lArgentArrive(apres, connus).sommeXof, lArgentArrive(apres, connus).versements[0]?.id,
      lArgentArrive({ ...apres, payments: [...(p.payments ?? []), { id: 'av', date: JOUR, amountXof: 5000, method: 'Avoir' }] }, connus).sommeXof]);
  dit('I.4 une piece absente : rien', 0, lArgentArrive(undefined, connus).sommeXof);
  /* Un versement d'argent connu à l'émission (une part du carnet d'avant) ne compte jamais comme arrivé. */
  const avecCarnet: Invoice = { ...p, payments: [...(p.payments ?? []), { id: 'carnet-1', date: '2026-11-30', amountXof: 5000, method: 'Espèces' }] };
  const connusAvecCarnet = versementsConnus(avecCarnet);
  dit('I.4 un versement connu a l emission (le carnet d avant) n est jamais « arrive » ; seul le nouveau compte', [0, 30000, ['mtn-REF1']],
    [lArgentArrive(avecCarnet, connusAvecCarnet).sommeXof, lArgentArrive({ ...avecCarnet, payments: [...(avecCarnet.payments ?? []), arrive] }, connusAvecCarnet).sommeXof,
      lArgentArrive({ ...avecCarnet, payments: [...(avecCarnet.payments ?? []), arrive] }, connusAvecCarnet).versements.map((v) => v.id)]);
  dit('I.4 le pourboire : celui de la piece ; sans lui, celui demande ; une part existe deja pour cette piece : zero (2.4)', [2000, 1500, 0, 0],
    [pourboireAPartager(apres, [], 1500), pourboireAPartager({ id: 'inv-a' }, [{ invoiceId: 'autre' }], 1500), pourboireAPartager(apres, [{ invoiceId: 'inv-a' }], 1500), pourboireAPartager({ id: 'x' }, [], 0)]);
  const v = ditLeVerrou({ numero: 'MND-2026-0400', moyen: 'mtn', enVol: true });
  dit('I.4 le verrou dit la piece et le moyen ; en vol, Rouvrir attend', [true, true], [/MND-2026-0400 est émise pour Payer par MTN/.test(v.phrase), !!v.rouvrir]);
  dit('I.4 sans demande en vol, Rouvrir est libre', null, ditLeVerrou({ numero: 'x', moyen: 'lien', enVol: false }).rouvrir);
}

/* 5. Le message du lien Régler. */
{
  const plat = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ɖ/g, 'd').replace(/ɛ/g, 'e').replace(/ɔ/g, 'o');
  const lien = 'https://exemple.invalid/payer.html?s=abcdefgh';
  const msg = signeLeMessage(`Maison du banc\n${motDuLienRegler('Mme Afi', '25 000 F', lien)}`);
  const fois = plat(msg).split('dekpe').length - 1;
  dit('I.5 le message du lien Regler : la raison, le lien, et la devise complete en derniere ligne, une seule fois', [true, true, true, 1],
    [/pour régler 25 000 F depuis votre téléphone \(MTN, Moov, Celtiis ou carte\), touchez « Régler » sur cette page/.test(msg), msg.includes(lien), msg.trimEnd().endsWith(DEVISE_COMPLETE), fois]);
  dit('I.5 signe deux fois, la devise reste une', 1, plat(signeLeMessage(msg)).split('dekpe').length - 1);
}

/* 6. L'ARGENT JUGÉ CONTRE LE MOYEN DEMANDÉ (contre-relecture, constats 1 et 8) :
      la vente ne se ferme, n'honore et ne partage le pourboire QUE si le moyen
      demandé a posé et soldé la pièce. */
{
  const F = (n: number) => `${n} F`;
  const p = pieceARegler(coquille('inv-j'), { apptId: 'rdv-j', lignes: lignes(), dejaRecu: [{ id: 'acompte-j', date: JOUR, amountXof: 10000, method: 'Acompte' }], acompteXof: 10000 });
  const connus = versementsConnus(p);
  const mtn: InvoicePayment = { id: 'mtn-REF1', date: JOUR, amountXof: 30000, method: 'MTN Collection', cashbox: 'MTN Collection', time: '10:52' };
  const kkia: InvoicePayment = { id: 'kkia-T1', date: JOUR, amountXof: 30000, method: 'KkiaPay', cashbox: 'KkiaPay', time: '10:53' };
  const especes: InvoicePayment = { id: 'ip-autre-poste', date: JOUR, amountXof: 30000, method: 'Espèces', cashbox: 'Espèces', time: '10:54' };
  const avec = (...v: InvoicePayment[]): Invoice => ({ ...p, payments: [...(p.payments ?? []), ...v], status: v.reduce((n, x) => n + x.amountXof, 0) >= 30000 ? 'payée' : 'envoyée' });
  dit('I.6 rien d arrive : rien ; une piece absente : rien', ['rien', 'rien'], [jugeLArgentArrive(p, connus, 'mtn').k, jugeLArgentArrive(undefined, connus, 'mtn').k]);
  const regle = jugeLArgentArrive(avec(mtn), connus, 'mtn');
  dit('I.6 MTN demande, MTN pose et solde : REGLE, 30 000 F, le versement', ['regle', 30000, ['mtn-REF1']],
    [regle.k, regle.k === 'regle' ? regle.sommeXof : null, regle.k === 'regle' ? regle.versements.map((v) => v.id) : null]);
  dit('I.6 KkiaPay au Trone, le QR et le lien Regler : KkiaPay pose et solde : REGLE pour les trois', ['regle', 'regle', 'regle'],
    [jugeLArgentArrive(avec(kkia), connus, 'kkiapay').k, jugeLArgentArrive(avec(kkia), connus, 'qrKkiapay').k, jugeLArgentArrive(avec(kkia), connus, 'lien').k]);
  const partiel = jugeLArgentArrive(avec({ ...mtn, amountXof: 10000 }), connus, 'mtn');
  dit('I.6 un MTN partiel (10 000 sur 30 000) : PARTIEL, rien ne se ferme, le reste est dit', ['partiel', 10000, 20000],
    [partiel.k, partiel.k === 'partiel' ? partiel.sommeXof : null, partiel.k === 'partiel' ? partiel.resteXof : null]);
  const etranger = jugeLArgentArrive(avec(especes), connus, 'mtn');
  dit('I.6 les especes d un autre poste sur la piece emise pour MTN : ETRANGER, meme si la piece est soldee', ['etranger', 30000, ['Espèces']],
    [etranger.k, etranger.k === 'etranger' ? etranger.sommeXof : null, etranger.k === 'etranger' ? etranger.moyens : null]);
  dit('I.6 un versement MTN sur une piece emise pour KkiaPay : etranger aussi (ce n est pas le moyen demande)', 'etranger', jugeLArgentArrive(avec(mtn), connus, 'kkiapay').k);
  dit('I.6 le moyen demande se reconnait a l identifiant, a la caisse ou au moyen', [true, true, true, false, false],
    [estDuMoyenDemande({ id: 'mtn-x' }, 'mtn'), estDuMoyenDemande({ id: 'ip-1', cashbox: 'MTN Collection' }, 'mtn'), estDuMoyenDemande({ id: 'ip-1', method: 'KkiaPay' }, 'lien'),
      estDuMoyenDemande({ id: 'ip-1', method: 'Espèces', cashbox: 'Espèces' }, 'mtn'), estDuMoyenDemande({ id: 'kkia-1', method: 'KkiaPay' }, 'mtn')]);
  dit('I.6 ce que la vente dit : partiel et etranger ont leur phrase (rien n est encaisse, Rouvrir), regle et rien n en ont pas', [true, true, null, null],
    [/doit encore 20000 F : rien n’est encaissé ici/.test(ditLArgentInattendu(partiel, F) ?? ''), /par un autre chemin : rien n’est encaissé ici, et le pourboire ne se partage pas/.test(ditLArgentInattendu(etranger, F) ?? ''),
      ditLArgentInattendu(regle, F), ditLArgentInattendu({ k: 'rien' }, F)]);
  /* La jumelle au serveur (constat 3). */
  const auServeur = [{ id: 'inv-j', apptId: 'rdv-j', status: 'envoyée' }, { id: 'inv-annulee', apptId: 'rdv-j', status: 'annulée' }, { id: 'inv-autre', apptId: 'rdv-z', status: 'envoyée' }];
  dit('I.6 la jumelle au serveur : une autre piece vivante de ce rendez-vous ; ni la sienne, ni une annulee, ni celle d un autre rendez-vous', ['inv-x', null, null],
    [pieceJumelleAuServeur([...auServeur, { id: 'inv-x', apptId: 'rdv-j', status: 'envoyée' }], 'rdv-j', 'inv-j')?.id ?? null, pieceJumelleAuServeur(auServeur, 'rdv-j', 'inv-j')?.id ?? null, pieceJumelleAuServeur([], 'rdv-j', 'inv-j')]);
  dit('I.6 un devis du rendez-vous n est pas une jumelle', null, pieceJumelleAuServeur([{ id: 'd1', apptId: 'rdv-j', status: 'envoyée', kind: 'devis' }], 'rdv-j', 'inv-j'));
  /* Le numéro du lien (constat 10). */
  const tete = { id: 'cl-t', phone: '01 97 00 00 12' };
  dit('I.6 le numero du lien : la payeuse d une autre fiche, sinon le numero a prevenir du rendez-vous, sinon la fiche ; sans numero, la raison', ['22997000040', '22997000013', '0197000012', ''],
    [numeroDuLienRegler({ rdv: { numeroAPrevenir: '+229 97 00 00 13' }, tete, payeuse: { id: 'cl-p', phone: '+229 97 00 00 40' } }).numero,
      numeroDuLienRegler({ rdv: { numeroAPrevenir: '+229 97 00 00 13' }, tete, payeuse: tete }).numero,
      numeroDuLienRegler({ rdv: {}, tete, payeuse: null }).numero, numeroDuLienRegler({ rdv: {}, tete: { id: 'cl-s' } }).numero]);
  dit('I.6 sans numero, la raison est dite', true, /aucun numéro sur sa fiche/.test(numeroDuLienRegler({ rdv: null, tete: null }).raison ?? ''));
  /* Le bouton MTN (constat 9), le lien préparé ou envoyé (constat 5). */
  dit('I.6 le bouton MTN dit la part frais compris ET le pourboire', ['Encaisser 25416 F + 1000 F de pourboire', 'Encaisser 25400 F'],
    [libelleDuBoutonMtn(25416, 1000, F), libelleDuBoutonMtn(25400, 0, F)]);
  const h = (iso: string) => iso.slice(11, 16);
  dit('I.6 le lien : « envoye » seulement quand l envoi est note ; pose sans envoi : « prepare » ; rien : rien', [true, true, null, null],
    [/lien Régler envoyé à 11:02/.test(ditLeLienRegler({ creeLe: '2026-12-02T11:00:00Z', envoyeLe: '2026-12-02T11:02:00Z' }, h) ?? ''),
      /lien Régler préparé à 11:00, à relire et envoyer depuis sa conversation/.test(ditLeLienRegler({ creeLe: '2026-12-02T11:00:00Z' }, h) ?? ''),
      ditLeLienRegler({}, h), ditLeLienRegler(undefined, h)]);
  /* Constat 4, réfuté sur la règle : une remise de ligne du rendez-vous est
     dans le prix de la ligne (part nette), `disc` 0, et le ticket demande ce
     que le rendez-vous doit : le serveur se propose. */
  const remiseDeLigneDuRdv: TicketPourLeServeur = {
    rendezVous: true, lignes: [{ kind: 'service', key: `s:${S1}`, qty: 1, discEff: 0 }], serviceIdsDuRituel: [S1],
    remisePct: 0, remiseXof: 0, promoXof: 0, nbParts: 0, avoirXof: 0, aPayerXof: 27000, duDuRituelXof: 27000,
  };
  dit('I.6 (constat 4) une remise de ligne du rendez-vous, portee par le prix de la ligne (30 000 → 27 000), disc 0 : le serveur se propose', true, peutDemanderAuServeur(remiseDeLigneDuRdv).ok);
}

/* ══════════ II. LE CÂBLAGE ══════════ */
console.log('\nII. Le cablage');
{
  const c = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
  const emission = tranche(c, 'const emetLaPieceDuServeur = async', 'const pieceEmiseVue =');
  const fermeture = tranche(c, 'const fermeSurLArgent = () => {', 'const argentJuge = ');
  const lien = tranche(c, 'const envoieLeLienRegler = async', 'const checkout = async');
  const iGarde = emission.indexOf('const relue = await relisLaVenteEtSesPieces();');
  const iJumelle = emission.indexOf('const jumelle = pieceJumelleAuServeur(relue.pieces, rituelChoisi.id, ticketId);');
  const iLue = emission.indexOf('const lue = relisLaPiece();');
  const iRefus = emission.indexOf('if (lue.pieceRelue) {');
  const iPiece = emission.indexOf('const piece = pieceARegler(coquille, {');
  const iEcrit = emission.indexOf('setInvoices((prev) => verseSurLaPiece(prev, piece));');
  const iRdv = emission.indexOf('invoiceId: piece.id');
  dit('II.1 avant d emettre : la garde L15 (le serveur relu), PUIS la jumelle AU SERVEUR (constat 3), PUIS la piece du rendez-vous relue ; une piece deja la arrete l emission ; puis pieceARegler, verseSurLaPiece, et le rendez-vous nomme la piece',
    [true, true, true, true],
    [emission.length > 500 && iGarde > 0 && iJumelle > iGarde && iLue > iJumelle && iRefus > iLue && iPiece > iRefus && iEcrit > iPiece && iRdv > iEcrit,
      /if \(jumelle\) \{\s*setAvisDeLaReprise\(ditLaPieceChangee\(undefined, jumelle\)\);\s*return \{ ok: false/.test(emission),
      /if \(lue\.pieceRelue\) \{\s*setAvisDeLaReprise\(ditLaPieceChangee\(undefined, lue\.pieceRelue\)\);\s*return \{ ok: false/.test(emission),
      !emission.includes('[piece, ...prev]') && !/status: 'payée'/.test(emission)]);
  dit('II.1 la veille L15 reste armee a l emission (constat 6) ; la relecture rend aussi les pieces du serveur', [false, true],
    [emission.includes('setVeille(null)'), /return \{ verdict, pieces: relue\.lu \? relue\.pieces : \[\], lu: relue\.lu \};/.test(c)]);
  dit('II.1 la piece emise porte l argent deja recu (2.1) et le ticket (lignes figees, produitId pour un produit), le jour du rituel', [true, true, true],
    [/const dejaRecu = versementsDuTicket\(\{[\s\S]{0,300}comptantXof: 0,[\s\S]{0,200}dejaRecu: lArgentDejaRecu\(rituelLu, dateVente\)/.test(emission),
      /ligneProduit\(l\.key\.slice\(2\), l\.n, l\.unit, l\.qty, l\.discEff\) : ligneFacture\(l\.n, l\.unit, l\.qty, l\.discEff\), null,/.test(emission),
      /date: rituelChoisi\.date, lines: \[\],\s*\}\), id: ticketId \};/.test(emission)]);
  dit('II.2 le ticket egale le rituel ou rien ne part : peutDemanderAuServeur juge, les moyens se masquent sans rendez-vous et se grisent sinon', [true, true, true, true],
    [/const verdictVif = peutDemanderAuServeur\(\{/.test(c), c.includes('const railsDuServeur = !!rituelChoisi && !rituelFige;'),
      c.includes('const serveurGrise: string | undefined = railsDuServeur && !verdictServeur.ok ? verdictServeur.raison : undefined;'),
      /if \(!verdictServeur\.ok\) return \{ ok: false, erreur: verdictServeur\.raison \};/.test(emission)]);
  dit('II.3 le ticket se verrouille apres l emission : plus de ligne (add, dec, remise de ligne), rien d un bouton, le bloc eteint, Rouvrir attend la demande en vol', [true, true, true, true, true, true],
    /* Le reste d'une facture (V4, 10 décembre 2026) verrouille le ticket de même. */
    /* Une échéance, une carte, un avoir (V5, 14 décembre 2026) verrouillent le ticket de même. */
    [/const add = \(key: string\) => \{\s*if \(verrou \|\| resteDePiece \|\| genreV5\) return;/.test(c), /setCart\(\(c\) => \{\s*if \(verrou \|\| resteDePiece \|\| genreV5\) return c;/.test(c), c.includes("!ligneSansRemise(key) && !verrou ?"),
      c.includes('if (verrou || (optionServeur && !mndPay)) return;'), c.includes('occupe={occupe || verrou}'),
      /const rouvreLeTicket = \(\) => \{\s*if \(!pieceEmise \|\| demandeEnVol\) return;/.test(c)]);
  dit('II.3 la vente neuve ecrit par remplacement d identifiant, jamais une jumelle (2.5) ; une vente quittee apres l emission renouvelle son ticket', [true, false, true],
    [c.includes('setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));'), /setInvoices\(\(prev\) => \[inv, \.\.\.prev\]\);/.test(c), /if \(pieceEmise\) setTicketId\(`inv-\$\{uid\(\)\}`\);/.test(c)]);
  const iJuge = fermeture.indexOf("const juge = jugeLArgentArrive(inv, em.connus, em.moyen);\n    if (juge.k !== 'regle') {");
  const iHonneur = fermeture.indexOf('honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });');
  const iPrix = fermeture.indexOf('const fige = prixAFigerAuTicket(a, svcById, auTicket);');
  const iTip = fermeture.indexOf('const tip = inv ? pourboireAPartager(inv, tipsStore.get(), em.pourboireXof) : 0;');
  dit('II.4 a l argent arrive : JUGE d abord (le moyen demande a solde la piece, sinon l avis et rien d ecrit : constats 1 et 8), puis le prix fige par l argent (constat 6), l honneur muet, la Gamme au bon moment, le pourboire une fois (2.4), jamais venteGamme, rien de « payee », puis Encaisse',
    [true, true, true, true, false, false, true],
    [iJuge > 0 && iPrix > iJuge && iHonneur > iPrix && iTip > iHonneur,
      /if \(juge\.k !== 'regle'\) \{\s*setDemandeEnVol\(false\);\s*setAvisDuServeur\(ditLArgentInattendu\(juge, [\s\S]{0,400}?return;\s*\}/.test(fermeture) && /prixFigeParLArgent: fige\.priceXof/.test(fermeture),
      fermeture.includes("noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente)"),
      /const tip = inv \? pourboireAPartager\(inv, tipsStore\.get\(\), em\.pourboireXof\) : 0;\s*if \(tip > 0 && beneficiaires\.length > 0\) addTipPartage\(beneficiaires, tip, dateVente, client\?\.name \?\? undefined, em\.id\);/.test(fermeture),
      fermeture.includes('venteGamme('), /status: 'payée'/.test(fermeture), /setReussite\(\{[\s\S]*remetsLaVenteANeuf\(\);/.test(fermeture)]);
  dit('II.4 la vente se ferme seule SEULEMENT sur « regle » ; un versement etranger ou partiel, ou la garde L15, posent l avis sans fermer ; le panneau qui se ferme sans argent (onQuitte) n ecrit rien', [true, true, true],
    [/if \(!pieceEmise \|\| reussite\) return;\s*if \(argentJuge\.k === 'regle'\) \{ fermeSurLArgent\(\); return; \}\s*const inattendu = ditLArgentInattendu\(argentJuge,/.test(c),
      /else if \(venteFermee\) setAvisDuServeur\(/.test(c),
      /const quitteLeServeur = \(\) => \{\s*setDemandeEnVol\(false\);\s*setAvisDuServeur\(/.test(c) && !/const quitteLeServeur = \(\) => \{[\s\S]{0,400}honoreALEncaissement/.test(c)]);
  dit('II.5 le lien Regler : la meme piece emise, le jeton pose, l envoi JAMAIS note par la vente (constat 5 : la main envoie depuis la conversation), le message signe par le code, la conversation ouverte ; rien d honore, rien de paye (M08 suspendu)',
    [true, true, false, true, true, false, false],
    [lien.includes("const p = await emetLaPieceDuServeur('lien');"), lien.includes('const jeton = poseLeLienDeReglement(rituelChoisi.id);'), c.includes('noteLEnvoiDuLien('),
      /const msg = signeLeMessage\(`\$\{maisonNom\(\)\}\\n\$\{motDuLienRegler\(appelDe\(tete \?\? \{\}\), fmtMoney\(resteApresParts, currency\), adresseDuLien\(jeton\)\)\}`\);/.test(lien),
      lien.includes('cheminDeLaConversation(telDuLien, msg)'), lien.includes('honoreALEncaissement('), /payée|paidXof/.test(lien)]);
  dit('II.5 le bouton « Envoyer le lien Regler » : un rendez-vous sans piece ; le numero suit numeroDuLienRegler (constat 10), sans numero la raison est dite ; grise avec la raison quand le ticket n egale pas le rituel ; la piece reprise dit « prepare » ou « envoye »', [true, true, true, true],
    [c.includes('const numeroDuLien = numeroDuLienRegler({ rdv: rituelChoisi, tete: posClient, payeuse: posPayer });') && c.includes('const telDuLien = numeroDuLien.numero;'),
      c.includes('const leLienSOffre = !!rituelChoisi && !rituelFige && !ticketVide && resteApresParts > 0 && !fxOnEff && !reussite;') && c.includes('const peutEnvoyerLeLien = leLienSOffre && !!telDuLien;'),
      /data-caisse="envoyer-le-lien-regler"\s*disabled=\{!verdictServeur\.ok \|\| !telDuLien \|\| occupe \|\| demandeEnVol\}/.test(c) && /numeroDuLien\.raison\s*\? `Le lien ne peut pas partir : \$\{numeroDuLien\.raison\}\.`/.test(c),
      /ditLeLienRegler\(rituelChoisi\.lienDeReglement, \(iso\) => heureDeCotonou\(new Date\(iso\)\)\)/.test(c)]);
  dit('II.6 les panneaux dans la vente : MTN « Encaisser » frais compris ET le pourboire dit (constat 9), KkiaPay sans les frais (M06) ; le ticket inegal le dit a leur place ; les trois panneaux recoivent onQuitte (fermer sans rien ecrire)', [true, true, true, true],
    [/<PayerParMtnAuTrone[\s\S]{0,1200}libelleDuBouton=\{libelleDuBoutonMtn\(boutonXof, pourboire, \(n\) => fmtMoney\(n, currency\)\)\}/.test(c),
      /<PayerParKkiapayAuTrone[\s\S]{0,700}libelleDuBouton=\{`Encaisser \$\{fmtMoney\(resteApresParts, currency\)\}`\}/.test(c),
      /data-caisse="serveur-refuse"/.test(c),
      (c.match(/onQuitte=\{quitteLeServeur\}/g) ?? []).length === 3]);
  const mtn = sansCommentaires(lis('src/apps/trone/routes/clients/PayerParMtnAuTrone.tsx'));
  const kk = sansCommentaires(lis('src/apps/trone/routes/clients/KkiapayAuTrone.tsx'));
  dit('II.7 les panneaux attendent la piece (la garde relit le serveur) et disent le bouton de la vente', [true, true, true, true],
    [mtn.includes('const p = await emetLaPiece();'), kk.includes('const p = await emetLaPiece();'),
      mtn.includes("(libelleDuBouton ?? 'Envoyer la demande MTN')"), /libelleDuBouton \?\? `Demander à ce numéro/.test(kk)]);
  dit('II.7 MTN : deux rappels (constat 1) : « a rapprocher », « pas encore pose » et le delai ferment par onQuitte, le recu confirme seul par onRegle ; le DELAI n est plus en vol (constat 2 ; recu, a poser, a rapprocher le restent : L07) ; la main rendue au demontage ; le delai a une sortie',
    [3, 1, true, true, true],
    [(mtn.match(/onClick=\{onQuitte \?\? onRegle\}/g) ?? []).length, (mtn.match(/<Button variant="copper" onClick=\{onRegle\}>Fermer<\/Button>/g) ?? []).length,
      mtn.includes("const occupeLa = etat.k === 'piece' || etat.k === 'envoi' || etat.k === 'attente' || etat.k === 'a-poser' || etat.k === 'recu' || etat.k === 'a-rapprocher';"),
      /useEffect\(\(\) => \(\) => \{ onOccupe\?\.\(false\);/.test(mtn), /data-mtn-au-trone="fermer-le-delai" onClick=\{onQuitte \?\? onRegle\}/.test(mtn)]);
  dit('II.7 KkiaPay : « a voir » (le serveur n a pas repondu) ferme par onQuitte, le recu confirme par onRegle ; en vol = prepare, fenetre, verifie, recu ; le QR en vol = prepare, qr, recu chez KkiaPay, avec sa sortie « Fermer le QR » (onQuitte) ; la main rendue au demontage (deux panneaux)',
    [true, true, true, true, 2],
    [kk.includes('onClick={etat.aVoir ? (onQuitte ?? onRegle) : onRegle}'),
      kk.includes("const occupe = etat.k === 'prepare' || etat.k === 'fenetre' || etat.k === 'verifie' || etat.k === 'recu';"),
      kk.includes("const occupe = etat.k === 'prepare' || etat.k === 'qr' || recuChezKkiapay !== null;"),
      /data-qr-du-reglement="fermer" onClick=\{\(\) => \{ setEtat\(\{ k: 'pret' \}\); onQuitte\?\.\(\); \}\}>Fermer le QR<\/button>/.test(kk),
      (kk.match(/useEffect\(\(\) => \(\) => \{ onOccupe\?\.\(false\);/g) ?? []).length]);
  const choix = sansCommentaires(lis('src/shared/choix-du-moyen-pur.ts'));
  dit('II.8 la regle du choix : masques sans rendez-vous, grises avec la raison ou hors ligne, jamais une panne', [true, true, true],
    [choix.includes('.filter((rail) => !(sansServeur && RAILS_DU_SERVEUR.includes(rail)))'),
      /if \(RAILS_DU_SERVEUR\.includes\(r\)\) \{\s*if \(c\.horsLigne\) return HORS_LIGNE;\s*if \(c\.serveurGrise\) return c\.serveurGrise;\s*\}/.test(choix),
      /const griseServeur = RAILS_DU_SERVEUR\.includes\(rail\) && !!hors && \(hors === c\.serveurGrise \|\| \(!!c\.horsLigne && hors === HORS_LIGNE\)\);/.test(choix)]);
  /* Contre-relecture V2 : le verrou au clavier, le réseau écouté, le gel après l'émission. */
  dit('II.9 le verrou tient au clavier (constat 7) : le corps de chaque bloc est un fieldset desactive sous verrou (TempsDeLaCaisse et « Elle »), la date ne bouge plus, le CSS garde le fondu',
    [true, 2, true, true],
    [c.includes('<fieldset className="trv-vente__corps" disabled={verrou || undefined}>{children}</fieldset>'),
      /* « Elle » se ferme aussi sur le reste d'une facture (V4, 10 décembre 2026). */
      /* « Elle » se ferme aussi sur une échéance et un avoir (V5, 14 décembre 2026 : `elleFermee`) ; une carte se date du jour par son écrivain. */
      (c.match(/<fieldset className="trv-vente__corps" disabled=\{verrou \|\| undefined\}>/g) ?? []).length + (c.match(/<fieldset className="trv-vente__corps" disabled=\{verrou \|\| elleFermee \|\| undefined\}>/g) ?? []).length,
      c.includes("peutChanger: estDirection && !verrou && genre !== 'carte',") && c.includes("const elleFermee = !!resteDePiece || (!!genreV5 && genreV5.genre !== 'carte');"),
      /fieldset\.trv-vente__corps \{ border: 0; padding: 0; margin: 0; min-width: 0;/.test(lis('src/apps/trone/routes/vente/vente.css')) && /\.trv-vente__bloc\.is-verrou \{ pointer-events: none;/.test(lis('src/apps/trone/routes/vente/vente.css'))]);
  dit('II.9 le reseau est ecoute (constat 13) et, apres l emission, le verdict et le hors-ligne sont figes : le panneau en vol ne se demonte pas (constat 2)', [true, true, true],
    [/window\.addEventListener\('online', dit\);\s*window\.addEventListener\('offline', dit\);/.test(c),
      c.includes('const horsLigneIci = verrou ? false : !enLigne;'),
      c.includes('const verdictServeur: VerdictDuServeur = verrou ? { ok: true } : verdictVif;')]);
  /* Constat 4, réfuté au câblage : choisirRituel pose chaque prestation du
     rendez-vous à SA part nette (remise de ligne déduite par `svcNetForAppt`),
     `disc` 0 ; `discEff > 0` ne vient donc que du comptoir. */
  const partage = sansCommentaires(lis('src/apps/trone/routes/clients/_shared.tsx'));
  dit('II.9 (constat 4) la remise de ligne du rendez-vous est dans le prix de la ligne, jamais dans disc : choisirRituel pose disc 0 et la part nette ; svcNetForAppt deduit remiseDeLigne', [true, true, true],
    [/const parts = partsDuRituelXof\(a, svcById\);[\s\S]{0,700}: \{ qty: 1, disc: 0, unitXof: prix \};/.test(c),
      /export const svcNetForAppt = \(a: Appointment, s: Service, i: number\): number => \{\s*const \{ pct, xof \} = remiseDeLigne\(a, i\);/.test(partage),
      c.includes("const prix = parts[i] ?? 0;")]);
  /* LA SANTÉ DES MOYENS, EN DIRECT (Portes, vague C, 17 décembre 2026) : la
     vente lit celle des prestataires (`useLaSanteDesMoyens`, relue chaque
     minute tant que la vente est ouverte et en ligne, FedaPay allumé ou non),
     au lieu d'un « tout répond » écrit en dur. */
  dit('II.10 [vague C] la vente choisit le moyen avec la sante relue des prestataires, jamais un « tout repond » ecrit en dur', [true, true, false],
    [c.includes("const santeDesMoyens = useLaSanteDesMoyens(vue === 'vente' && enLigne, mndOn);"),
      /const choixDeLaVente = \(voie: Voie, aLaMain\?: Rail\) => leChoixDuMoyen\(\{\s*voie, telephone: posClient\?\.phone, montantXof: resteApresParts, sante: santeDesMoyens,/.test(c),
      /sante: \{ mtn: \{ ouvert: true, repond: true \}/.test(c)]);
  {
    /* Jouée : MTN muet dans la sante relue, le rail de la vente n'est plus Payer par MTN (la vente l'aurait proposé avant). */
    const muet = { ouvert: true, repond: false, pourquoi: 'MTN ne répond pas' };
    const OK2 = { ouvert: true, repond: true };
    const avec = (sante: ContexteDuChoix['sante']) => leChoixDuMoyen({ voie: 'mobile', telephone: '01 97 00 00 12', montantXof: 25_000, sante, tapGoOuvert: false, bloc: true }).rail;
    dit('II.10 [vague C] jouee : MTN qui repond est propose ; MTN muet ne l est plus', [true, false],
      [avec({ mtn: OK2, fedapay: OK2 }) === 'mtn', avec({ mtn: muet, fedapay: OK2 }) === 'mtn']);
  }
}

console.log(`\n${n - ko}/${n} controles verts.`);
if (ko > 0) console.log(`${ko} controle(s) en echec.`);
