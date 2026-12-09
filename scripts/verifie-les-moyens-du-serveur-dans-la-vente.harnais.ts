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
       L15 puis la pièce du rendez-vous AVANT d'émettre, écrit par
       `verseSurLaPiece`, verrouille le ticket, n'écrit rien de payé, honore en
       silence, partage une fois ; le lien n'honore pas (M08 suspendu) ; les
       panneaux attendent la pièce.

   Montants et noms inventés. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  RAISON_DU_REFUS, SANS_RENDEZ_VOUS, ditLeVerrou, lArgentArrive, peutDemanderAuServeur, pieceARegler, pourboireAPartager, resteDeLaPieceEmise, versementsConnus,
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
    voie: 'mobile', telephone: MTN_TEL, montantXof: 25_000, sante: { mtn: OKS, fedapay: OKS }, tapGoOuvert: false, sansFedaPay: true, bloc: true, ...o,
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

/* ══════════ II. LE CÂBLAGE ══════════ */
console.log('\nII. Le cablage');
{
  const c = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
  const emission = tranche(c, 'const emetLaPieceDuServeur = async', 'const pieceEmiseVue =');
  const fermeture = tranche(c, 'const fermeSurLArgent = () => {', 'const argentArriveXof =');
  const lien = tranche(c, 'const envoieLeLienRegler = async', 'const checkout = async');
  const iGarde = emission.indexOf('const verdict = await relisEtJugeLaVente();');
  const iLue = emission.indexOf('const lue = relisLaPiece();');
  const iRefus = emission.indexOf('if (lue.pieceRelue) {');
  const iPiece = emission.indexOf('const piece = pieceARegler(coquille, {');
  const iEcrit = emission.indexOf('setInvoices((prev) => verseSurLaPiece(prev, piece));');
  const iRdv = emission.indexOf('invoiceId: piece.id');
  dit('II.1 avant d emettre : la garde L15, PUIS la piece du rendez-vous relue ; une piece deja la arrete l emission ; puis pieceARegler, verseSurLaPiece, et le rendez-vous nomme la piece',
    [true, true, true],
    [emission.length > 500 && iGarde > 0 && iLue > iGarde && iRefus > iLue && iPiece > iRefus && iEcrit > iPiece && iRdv > iEcrit,
      /if \(lue\.pieceRelue\) \{\s*setAvisDeLaReprise\(ditLaPieceChangee\(undefined, lue\.pieceRelue\)\);\s*return \{ ok: false/.test(emission),
      !emission.includes('[piece, ...prev]') && !/status: 'payée'/.test(emission)]);
  dit('II.1 la piece emise porte l argent deja recu (2.1) et le ticket (lignes figees, produitId pour un produit), le jour du rituel', [true, true, true],
    [/const dejaRecu = versementsDuTicket\(\{[\s\S]{0,300}comptantXof: 0,[\s\S]{0,200}dejaRecu: lArgentDejaRecu\(rituelLu, dateVente\)/.test(emission),
      /ligneProduit\(l\.key\.slice\(2\), l\.n, l\.unit, l\.qty, l\.discEff\) : ligneFacture\(l\.n, l\.unit, l\.qty, l\.discEff\), null,/.test(emission),
      /date: rituelChoisi\.date, lines: \[\],\s*\}\), id: ticketId \};/.test(emission)]);
  dit('II.2 le ticket egale le rituel ou rien ne part : peutDemanderAuServeur juge, les moyens se masquent sans rendez-vous et se grisent sinon', [true, true, true, true],
    [/const verdictServeur = peutDemanderAuServeur\(\{/.test(c), c.includes('const railsDuServeur = !!rituelChoisi && !rituelFige;'),
      c.includes('const serveurGrise: string | undefined = railsDuServeur && !verdictServeur.ok ? verdictServeur.raison : undefined;'),
      /if \(!verdictServeur\.ok\) return \{ ok: false, erreur: verdictServeur\.raison \};/.test(emission)]);
  dit('II.3 le ticket se verrouille apres l emission : plus de ligne (add, dec, remise de ligne), rien d un bouton, le bloc eteint, Rouvrir attend la demande en vol', [true, true, true, true, true, true],
    [/const add = \(key: string\) => \{\s*if \(verrou\) return;/.test(c), /setCart\(\(c\) => \{\s*if \(verrou\) return c;/.test(c), c.includes("!ligneSansRemise(key) && !verrou ?"),
      c.includes('if (verrou || (optionServeur && !mndPay)) return;'), c.includes('occupe={occupe || verrou}'),
      /const rouvreLeTicket = \(\) => \{\s*if \(!pieceEmise \|\| demandeEnVol\) return;/.test(c)]);
  dit('II.3 la vente neuve ecrit par remplacement d identifiant, jamais une jumelle (2.5) ; une vente quittee apres l emission renouvelle son ticket', [true, false, true],
    [c.includes('setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));'), /setInvoices\(\(prev\) => \[inv, \.\.\.prev\]\);/.test(c), /if \(pieceEmise\) setTicketId\(`inv-\$\{uid\(\)\}`\);/.test(c)]);
  dit('II.4 a l argent arrive : l honneur muet, la Gamme au bon moment notee au fauteuil, le pourboire partage une fois (2.4), jamais venteGamme, rien de « payee », puis Encaisse',
    [true, true, true, false, false, true],
    [fermeture.includes('honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });'),
      fermeture.includes("noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente)"),
      /const tip = inv \? pourboireAPartager\(inv, tipsStore\.get\(\), em\.pourboireXof\) : 0;\s*if \(tip > 0 && beneficiaires\.length > 0\) addTipPartage\(beneficiaires, tip, dateVente, client\?\.name \?\? undefined, em\.id\);/.test(fermeture),
      fermeture.includes('venteGamme('), /status: 'payée'/.test(fermeture), /setReussite\(\{[\s\S]*remetsLaVenteANeuf\(\);/.test(fermeture)]);
  dit('II.4 la vente se ferme seule quand l argent arrive sur la piece emise', true,
    /if \(!pieceEmise \|\| reussite\) return;\s*if \(argentArriveXof > 0 \|\| venteFermee\) fermeSurLArgent\(\);/.test(c));
  dit('II.5 le lien Regler : la meme piece emise, le jeton pose, l envoi note, le message signe par le code, la conversation ouverte ; rien d honore, rien de paye (M08 suspendu)',
    [true, true, true, true, false, false],
    [lien.includes("const p = await emetLaPieceDuServeur('lien');"), lien.includes('const jeton = poseLeLienDeReglement(rituelChoisi.id);') && lien.includes('noteLEnvoiDuLien(rituelChoisi.id);'),
      /const msg = signeLeMessage\(`\$\{maisonNom\(\)\}\\n\$\{motDuLienRegler\(appelDe\(tete \?\? \{\}\), fmtMoney\(resteApresParts, currency\), adresseDuLien\(jeton\)\)\}`\);/.test(lien),
      lien.includes('cheminDeLaConversation(telDuLien, msg)'), lien.includes('honoreALEncaissement('), /payée|paidXof/.test(lien)]);
  dit('II.5 le bouton « Envoyer le lien Regler » : un rendez-vous sans piece, un numero, grise avec la raison quand le ticket n egale pas le rituel', [true, true],
    [c.includes('const peutEnvoyerLeLien = !!rituelChoisi && !rituelFige && !ticketVide && resteApresParts > 0 && !fxOnEff && !!telDuLien && !reussite;'),
      /data-caisse="envoyer-le-lien-regler"\s*disabled=\{!verdictServeur\.ok \|\| occupe \|\| demandeEnVol\}/.test(c)]);
  dit('II.6 les panneaux dans la vente : MTN « Encaisser » frais compris, KkiaPay sans les frais (M06) ; le ticket inegal le dit a leur place', [true, true, true],
    [/<PayerParMtnAuTrone[\s\S]{0,900}libelleDuBouton=\{`Encaisser \$\{fmtMoney\(boutonXof, currency\)\}`\}/.test(c),
      /<PayerParKkiapayAuTrone[\s\S]{0,700}libelleDuBouton=\{`Encaisser \$\{fmtMoney\(resteApresParts, currency\)\}`\}/.test(c),
      /data-caisse="serveur-refuse"/.test(c)]);
  const mtn = sansCommentaires(lis('src/apps/trone/routes/clients/PayerParMtnAuTrone.tsx'));
  const kk = sansCommentaires(lis('src/apps/trone/routes/clients/KkiapayAuTrone.tsx'));
  dit('II.7 les panneaux attendent la piece (la garde relit le serveur) et disent le bouton de la vente', [true, true, true, true],
    [mtn.includes('const p = await emetLaPiece();'), kk.includes('const p = await emetLaPiece();'),
      mtn.includes("(libelleDuBouton ?? 'Envoyer la demande MTN')"), /libelleDuBouton \?\? `Demander à ce numéro/.test(kk)]);
  const choix = sansCommentaires(lis('src/shared/choix-du-moyen-pur.ts'));
  dit('II.8 la regle du choix : masques sans rendez-vous, grises avec la raison ou hors ligne, jamais une panne', [true, true, true],
    [choix.includes('.filter((rail) => !(sansServeur && RAILS_DU_SERVEUR.includes(rail)))'),
      /if \(RAILS_DU_SERVEUR\.includes\(r\)\) \{\s*if \(c\.horsLigne\) return HORS_LIGNE;\s*if \(c\.serveurGrise\) return c\.serveurGrise;\s*\}/.test(choix),
      /const griseServeur = RAILS_DU_SERVEUR\.includes\(rail\) && !!hors && \(hors === c\.serveurGrise \|\| \(!!c\.horsLigne && hors === HORS_LIGNE\)\);/.test(choix)]);
}

console.log(`\n${n - ko}/${n} controles verts.`);
if (ko > 0) console.log(`${ko} controle(s) en echec.`);
