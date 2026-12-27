/* LE PAIEMENT, ÉPROUVÉ — `node scripts/verifie-le-paiement.mjs`.

   3 décembre 2026, les Portes du paiement, P6 (lot V1). La règle commune du
   bloc « Le paiement » vit dans src/shared/le-paiement-pur.ts.

   I. LE DÉPLACEMENT (critique 1.8). La caisse d'une part (`caisseDeLaPart`)
      lisait l'état de la fenêtre « Encaisser le rituel » ; elle le reçoit en
      paramètres. Ce banc garde ICI la fonction d'avant, recopiée de
      clients/actions.tsx (715621fd9), et compare les deux réponses sur des
      centaines de cas : tuiles, listes de moyens, caisses, devise, date du
      rendez-vous, direction, caisse choisie à la main.

   Montants et noms inventés. Sortie ASCII : la console de Windows. */
import {
  CAISSE_ANNEES_PASSEES, MOYEN_KKIAPAY, MOYEN_MOMO_PRIVE, avecLesMoyensDeLaMaison, caisseProposee, deviseDuMoyen,
  estAnneeAnterieure, familleDuMoyen, peutChangerLaCaisse, type CaisseProposee,
} from '../src/shared/caisses-des-caissiers-pur';
import { MOYEN_CARTE_KKIAPAY, PAS_CHEZ_MTN, autresMoyens, ficheDuRail, fraisKkiapayXof, leChoixDuMoyen, type ContexteDuChoix } from '../src/shared/choix-du-moyen-pur';
import { NOM_DU_MTN_NOTE } from '../src/shared/reference-mtn-pur';
import { CAISSE_MTN_COLLECTION, fraisAjoutesMtn } from '../src/shared/collecte-mtn-pur';
import { CAISSE_MND_PAY, fraisPour } from '../src/shared/mnd-pay-pur';
import { CAISSE_EN_LIGNE as CAISSE_KKIAPAY_EN_LIGNE } from '../src/shared/regler-la-seance-pur';
import { MOYEN_REPRISE } from '../src/shared/caisses-des-caissiers-pur';
import { fraisDeCarteXof } from '../src/shared/frais-de-carte-pur';
import { fmtMoney } from '../src/shared/currency';
import type { Cashbox } from '../src/shared/finance';
import {
  COMPTES_MTN, EN_ATTENTE_D3, TUILES_VUES, UN_AUTRE_MOYEN, autresDuComptoir, caisseDeLaPart, fraisDuMoyen, methodeDeLaTuile, moyenDeLOption, optionsDeLaVoie,
  partNeuve, peutOffrirLesFrais, refsKkiapayDesParts, tuileDuMoyenEcrit, tuilesOffertes, type MoyenDesFrais, type PartDuPaiement, type TuileEnc,
} from '../src/shared/le-paiement-pur';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ditCeQuiManque, familleDeTrace, traceAEcrire, traceSuffit,
} from '../src/shared/trace-du-moyen-pur';
import { familleDeTraceDuGeste, referenceDejaPrise, verdictDuServeur, type DejaPrise, type PieceVue } from '../src/shared/reference-mtn-pur';
import { versementsDuTicket } from '../src/apps/trone/routes/vente/encaissement-pur';
import { invoiceTotal } from '../src/shared/finance-pur';
import { ligneDesFraisDeCarte } from '../src/shared/frais-de-carte-pur';
import {
  apresLaReservation, avantDeReserver, brouillonDuMtnNote, familleDeLaVente, lAvoirDeLaVente, nomDeLaPieceQuiPorte, optionDuMoyenDeLaVente, pieceDesParts,
} from '../src/shared/le-paiement-pur';
import { versementsDesParts } from '../src/shared/mnd-pay-pur';
import { DELAI_DE_LA_RESERVATION_MS, auPlus, peutEtreReservee } from '../src/shared/reference-mtn';

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Any = any;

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

/* ══ I. LA CAISSE D'UNE PART, AVANT ET APRÈS LE DÉPLACEMENT ══════════════ */

/* L'ANCIENNE, recopiée telle quelle de la fenêtre (actions.tsx, 715621fd9),
   l'état du composant passé en `e`. Ses aides aussi : une faute glissée
   dans le module déplacé ne doit pas se retrouver des deux côtés. */
const estCarteA = (m: string) => familleDuMoyen(m) === 'carte';
const estChequeA = (m: string) => familleDuMoyen(m) === 'cheque';
const autresMethodesA = (methods: readonly string[]): string[] => avecLesMoyensDeLaMaison(methods).filter((m) => {
  const f = familleDuMoyen(m);
  return f !== 'especes' && f !== 'momo' && f !== 'momoPrive' && f !== 'kkiapay' && f !== 'avoir' && f !== 'mndpay' && f !== 'carte' && f !== 'cheque';
});
const premierAutreA = (autres: readonly string[]): string | undefined => autres.find((m) => !deviseDuMoyen(m)) ?? autres[0];
function methodeDeLaTuileA(t: TuileEnc, methods: readonly string[], autre?: string): string {
  switch (t) {
    case 'especes': return methods.find((m) => familleDuMoyen(m) === 'especes') ?? 'Espèces';
    case 'momo': return methods.find((m) => familleDuMoyen(m) === 'momo') ?? 'MTN MoMo';
    case 'momoPrive': return methods.find((m) => familleDuMoyen(m) === 'momoPrive') ?? MOYEN_MOMO_PRIVE;
    case 'kkiapay': return methods.find((m) => familleDuMoyen(m) === 'kkiapay') ?? MOYEN_KKIAPAY;
    case 'carte': return methods.find(estCarteA) ?? 'Carte';
    case 'carteKkiapay': return MOYEN_CARTE_KKIAPAY;
    case 'kkiapayTrone': case 'kkiapayQr': return MOYEN_KKIAPAY;
    case 'cheque': return methods.find(estChequeA) ?? 'Chèque';
    case 'avoir': return 'Avoir';
    case 'mndpay': return 'FedaPay';
    case 'mtn': return 'MTN Collection';
    default: return autre || premierAutreA(autresMethodesA(methods)) || 'Virement bancaire';
  }
}
type EtatDeLaFenetre = {
  methods: string[]; eligibleBoxes: Cashbox[]; branchBoxes: Cashbox[]; branchId: string; fxOn: boolean;
  apptDate: string; today: string; maFicheId?: string; estDirection: boolean;
};
function ancienneCaisseDeLaPart(pt: PartDuPaiement, e: EtatDeLaFenetre) {
  const anneePassee = estAnneeAnterieure(e.apptDate, e.today);
  const proposeePour = (methode: string, boxes: Cashbox[], enDevise: boolean): CaisseProposee => caisseProposee({
    methode, dateDuRdv: e.apptDate, aujourdhui: e.today, boxes, toutes: e.branchBoxes, branchId: e.branchId, staffId: e.maFicheId, enDevise,
  });
  if (pt.tuile === 'avoir') return { methode: 'Avoir', caisse: '', proposee: { pourquoi: 'L’avoir ne passe par aucune caisse.' }, peutChanger: false };
  if (pt.tuile === 'mndpay') {
    return {
      methode: pt.mnd?.methode ?? 'FedaPay', caisse: pt.mnd ? CAISSE_MND_PAY : '',
      proposee: { caisse: CAISSE_MND_PAY, pourquoi: 'L’argent est chez FedaPay jusqu’au reversement.' }, peutChanger: false,
    };
  }
  if (pt.tuile === 'kkiapayTrone' || pt.tuile === 'kkiapayQr') {
    return {
      methode: MOYEN_KKIAPAY, caisse: CAISSE_KKIAPAY_EN_LIGNE,
      proposee: { caisse: CAISSE_KKIAPAY_EN_LIGNE, pourquoi: 'KkiaPay pose l’argent lui-même, à sa réponse.' }, peutChanger: false,
    };
  }
  if (pt.tuile === 'mtn') {
    return {
      methode: 'MTN Collection', caisse: CAISSE_MTN_COLLECTION,
      proposee: { caisse: CAISSE_MTN_COLLECTION, pourquoi: 'MTN pose l’argent lui-même, à sa réponse.' }, peutChanger: false,
    };
  }
  const methode = methodeDeLaTuileA(pt.tuile, e.methods, pt.autre);
  const proposee = proposeePour(methode, e.eligibleBoxes, e.fxOn);
  const peut = peutChangerLaCaisse(e.estDirection, proposee);
  const valide = (nom?: string) => !!nom && (e.eligibleBoxes.some((c) => c.name === nom) || (nom === CAISSE_ANNEES_PASSEES && anneePassee));
  const choisie = peut && valide(pt.caisseChoisie) ? pt.caisseChoisie! : '';
  return { methode, caisse: choisie || proposee.caisse || '', proposee, peutChanger: peut };
}

const BR = 'br-essai';
const boite = (id: string, name: string, o: Partial<Cashbox> = {}): Cashbox => ({ id, branchId: BR, name, sub: '', glyph: '◈', openingXof: 0, ...o });
const CAISSES: Cashbox[][] = [
  [],
  [boite('cb-especes-br-essai', 'Espèces', { role: 'terrasse' }), boite('cb-momopay-br-essai', 'MTN MoMoPay'), boite('cb-carte-br-essai', 'Carte', { role: 'banque' })],
  [boite('x1', 'Tiroir espèces', { role: 'terrasse' }), boite('x2', 'MoMoPay Maison MND'), boite('x3', 'Chèques à déposer'), boite('x4', 'Autres'), boite('x5', 'KkiaPay'), boite('x6', 'MoMo Privé')],
  [boite('cb-annees-passees-br-essai', CAISSE_ANNEES_PASSEES, { role: 'archive' }), boite('e1', 'Espèces'), boite('e2', 'Euros', { currency: 'EUR' }), boite('e3', 'Revolut', { currency: 'EUR' })],
  [boite('r1', 'Autres', { archiveeLe: '2026-11-01' }), boite('r2', 'Caisse de Gérard', { caissierId: 'st-1' }), boite('r3', 'Épargne', { horsEncaissement: true })],
];
const MOYENS: string[][] = [
  [],
  ['Espèces', 'MTN MoMo', 'Carte', 'Chèque', 'Wave', 'Virement bancaire', 'Lien WhatsApp', 'Moov'],
  ['Cash', 'MoMo perso', 'Carte bancaire', 'Chèque', 'PayPal', 'Revolut'],
];
const TUILES: TuileEnc[] = ['especes', 'mtn', 'momo', 'momoPrive', 'kkiapay', 'carte', 'carteKkiapay', 'kkiapayTrone', 'kkiapayQr', 'cheque', 'mndpay', 'avoir', 'autre'];
const AUTRES = [undefined, 'Wave', 'Revolut', 'Zelle', 'Reprise d’une année passée'];
const DATES = [['2026-12-03', '2026-12-03'], ['2025-06-18', '2026-12-03']];
const CHOISIES = [undefined, 'Espèces', 'Autres', CAISSE_ANNEES_PASSEES, 'Caisse inconnue'];

let ecarts = 0;
let cas = 0;
let premierEcart = '';
for (const [ci, boxes] of CAISSES.entries()) {
  for (const methods of MOYENS) {
    for (const tuile of TUILES) {
      for (const autre of AUTRES) {
        for (const [apptDate, today] of DATES) {
          for (const fxOn of [false, true]) {
            for (const estDirection of [false, true]) {
              for (const caisseChoisie of CHOISIES) {
                for (const mnd of [undefined, { id: 'mp-1', methode: 'FedaPay · MTN' }]) {
                  if (mnd && tuile !== 'mndpay') continue;
                  cas++;
                  const pt: PartDuPaiement = { ...partNeuve(tuile, 25_000), ...(autre ? { autre } : {}), ...(caisseChoisie ? { caisseChoisie } : {}), ...(mnd ? { mnd } : {}) };
                  const eligibles = boxes.filter((b) => !b.archiveeLe);
                  const e: EtatDeLaFenetre = { methods, eligibleBoxes: eligibles, branchBoxes: boxes, branchId: BR, fxOn, apptDate, today, maFicheId: ci % 2 ? 'st-1' : undefined, estDirection };
                  const avant = ancienneCaisseDeLaPart(pt, e);
                  const apres = caisseDeLaPart(pt, {
                    methods, eligibleBoxes: eligibles, branchBoxes: boxes, branchId: BR, fxOn, dateDuRdv: apptDate, aujourdhui: today, staffId: e.maFicheId, estDirection,
                  });
                  if (JSON.stringify(avant) !== JSON.stringify(apres)) {
                    ecarts++;
                    if (!premierEcart) premierEcart = ascii({ tuile, autre, apptDate, fxOn, estDirection, caisseChoisie, ci, avant, apres });
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
dit(`I.1 la caisse d une part rend la meme chose qu avant, sur ${cas} cas`, 0, ecarts);
if (premierEcart) console.log(`       premier ecart ${premierEcart}`);
dit('I.2 le moyen ecrit d une tuile est celui d avant (13 tuiles, 3 listes, 5 autres)', true,
  TUILES.every((t) => MOYENS.every((m) => AUTRES.every((a) => methodeDeLaTuile(t, m, a) === methodeDeLaTuileA(t, m, a)))));
dit('I.3 les six tuiles qu on voit, dans l ordre', ['especes', 'mobile', 'carte', 'cheque', 'avoir', 'autre'], TUILES_VUES.map((t) => t.id));

/* La fenêtre lit la règle déplacée, et ne la garde plus pour elle. */
const ACTIONS = sansCommentaires('src/apps/trone/routes/clients/actions.tsx');
/* LA FENÊTRE « ENCAISSER LE RITUEL » EST RETIRÉE (Portes, V7, 15 décembre 2026) :
   la règle commune n'a plus qu'un lecteur, la vente de la Caisse. */
dit('I.4 la fenetre est retiree : elle n importe plus la regle commune, la vente la lit', [false, true],
  [/from '\.\.\/\.\.\/\.\.\/\.\.\/shared\/le-paiement-pur'/.test(ACTIONS), /from '\.\.\/\.\.\/\.\.\/\.\.\/shared\/le-paiement-pur'/.test(sansCommentaires('src/apps/trone/routes/vente/Caisse.tsx'))]);
dit('I.5 la fenetre ne redefinit ni les tuiles ni la part', [false, false, false, false],
  [/type TuileEnc =/.test(ACTIONS), /const TUILES_VUES/.test(ACTIONS), /type PartEnc\b/.test(ACTIONS), /function methodeDeLaTuile/.test(ACTIONS)]);
dit('I.6 la fenetre et sa propre caisse d une part sont parties (V7)', false, /laCaisseDeLaPart|function PayAppointmentModal/.test(ACTIONS));

/* ══ II. LA RÈGLE NEUVE (M01, M02, M03, M06, M10) ════════════════════════ */

dit('II.1 six tuiles quand son compte porte un avoir, dans l ordre (M01)', ['especes', 'mobile', 'carte', 'cheque', 'avoir', 'autre'],
  tuilesOffertes({ avoirXof: 15_000, enDevise: false }).map((t) => t.id));
dit('II.2 sans avoir, pas de tuile Avoir ; en devise, pas de Mobile money', [['especes', 'mobile', 'carte', 'cheque', 'autre'], ['especes', 'carte', 'cheque', 'avoir', 'autre']],
  [tuilesOffertes({ avoirXof: 0, enDevise: false }).map((t) => t.id), tuilesOffertes({ avoirXof: 1, enDevise: true }).map((t) => t.id)]);

const LISTE = ['MTN MoMo', 'Moov', 'Celtis', 'Wave', 'Espèces', 'Carte', 'Virement bancaire', 'PayPal', 'Chèque', 'Lien WhatsApp', 'Western Union', 'MoMo Privé', 'KkiaPay'];
/* Une liste des Paramètres sans aucun moyen MTN (contre-relecture du 3 décembre 2026). */
const SANS_MTN = ['Espèces', 'Carte', 'Chèque', 'Virement bancaire'];
const autresEquipe = autresDuComptoir(LISTE, { estDirection: false, mndOn: true, tapGoOuvert: true });
dit('II.3 Autres, dans l ordre de M03 : Wave, Virement, Zelle, Interac, Revolut, PayPal, les siens, Un autre moyen, FedaPay et Tap & Go',
  ['Wave', 'Virement bancaire', 'Zelle', 'Interac', 'Revolut', 'PayPal', 'Western Union', UN_AUTRE_MOYEN, 'FedaPay', 'Tap & Go'], autresEquipe.map((a) => a.nom));
dit('II.4 chaque moyen en devise dit sa devise ; Un autre moyen s ecrit Autres', [['USD', 'CAD', 'EUR', 'USD'], 'Autres'],
  [autresEquipe.filter((a) => a.devise).map((a) => a.devise), autresEquipe.find((a) => a.nom === UN_AUTRE_MOYEN)?.methode]);
dit('II.5 FedaPay et Tap & Go : leur panneau, en attente de sa decision D3', [['fedapay', EN_ATTENTE_D3], ['tapgo', EN_ATTENTE_D3]],
  autresEquipe.filter((a) => a.panneau).map((a) => [a.panneau, a.enAttente]));
dit('II.6 jamais Lien WhatsApp, Moov, Celtiis, MoMo Prive, MTN, KkiaPay, Carte, Cheque, Especes sous Autres', [],
  autresEquipe.filter((a) => /whatsapp|moov|celti|momo|mtn|kkiapay|carte|chèque|espèces/i.test(a.methode)).map((a) => a.methode));
dit('II.7 la Reprise d une annee passee : la direction seule, en dernier', [false, MOYEN_REPRISE],
  [autresEquipe.some((a) => a.methode === MOYEN_REPRISE), autresDuComptoir(LISTE, { estDirection: true }).at(-1)?.methode]);
dit('II.8 FedaPay ferme : ni FedaPay ni Tap & Go ; Tap & Go eteint : FedaPay seul', [[], ['fedapay']],
  [autresDuComptoir(LISTE, { estDirection: true }).filter((a) => a.panneau).map((a) => a.panneau), autresDuComptoir(LISTE, { estDirection: true, mndOn: true, tapGoOuvert: false }).filter((a) => a.panneau).map((a) => a.panneau)]);
dit('II.9 les pieces d avant gardent leurs moyens lisibles : Lien WhatsApp, MoMo Prive, MTN MoMo', ['autre', 'momoPrive', 'momo'],
  [familleDuMoyen('Lien WhatsApp'), familleDuMoyen('MoMo Privé'), familleDuMoyen('MTN MoMo')]);
dit('II.10 un versement ecrit relu dans sa tuile', ['mobile', 'mobile', 'mobile', 'mobile', 'carte', 'carte', 'autre', 'especes', 'cheque', 'autre', 'autre', 'avoir', null],
  ['MTN MoMo', 'MTN Collection', 'MoMo Privé', 'KkiaPay', MOYEN_CARTE_KKIAPAY, 'Carte', 'FedaPay', 'Espèces', 'Chèque', 'Zelle', 'Lien WhatsApp', 'Avoir', 'Acompte'].map((m) => tuileDuMoyenEcrit(m)));

/* Le choix du moyen, dans la vente (railsDuServeur faux, FedaPay sous Autres). */
const OKS = { ouvert: true, repond: true };
const SANTE = { mtn: OKS, fedapay: OKS };
const MTN_TEL = '01 97 00 00 12';
const MOOV_TEL = '01 95 00 00 40';
const vente = (o: Partial<ContexteDuChoix> = {}) => leChoixDuMoyen({ voie: 'mobile', telephone: MTN_TEL, montantXof: 25_000, sante: SANTE, tapGoOuvert: true, railsDuServeur: false, bloc: true, ...o });
/* Le bloc tel que V2 le portera (les moyens du serveur et FedaPay compris) :
   la règle de M02 et de 1.2 y vaut déjà. La fenêtre « Encaisser le rituel »
   garde la sienne (contre-relecture du 3 décembre 2026). */
const fenetre = (o: Partial<ContexteDuChoix> = {}) => leChoixDuMoyen({ voie: 'mobile', telephone: MTN_TEL, montantXof: 25_000, sante: SANTE, tapGoOuvert: true, kkiapay: { ouvert: true }, bloc: true, ...o });
const laVraieFenetre = (o: Partial<ContexteDuChoix> = {}) => leChoixDuMoyen({ voie: 'mobile', telephone: MTN_TEL, montantXof: 25_000, sante: SANTE, tapGoOuvert: true, kkiapay: { ouvert: true }, ...o });
dit('II.11 la vente : ni Payer par MTN, ni KkiaPay au Trone, ni FedaPay ; Elle l a deja envoye a un toucher, jamais propose (1.2)', [['momopay'], null, true, ['momopay']],
  [vente().ordre.map((l) => l.rail), vente().rail, /Le Trône ne choisit rien d’office ici : touchez « Elle l’a déjà envoyé »/.test(vente().pourquoi), autresMoyens(vente())]);
dit('II.12 la vente, la carte : le TPE KkiaPay propose, le terminal ensuite, pas de QR', [['tpeKkiapay', 'terminal'], 'tpeKkiapay'],
  [vente({ voie: 'carte' }).ordre.map((l) => l.rail), vente({ voie: 'carte' }).rail]);
dit('II.13 Elle l a deja envoye jamais propose, meme MTN, KkiaPay et FedaPay muets', [null, null, null],
  [fenetre({ sante: { mtn: { ouvert: true, repond: false }, fedapay: { ouvert: true, repond: false } }, kkiapay: { ouvert: false } }).rail,
    fenetre({ telephone: MOOV_TEL, sante: { mtn: OKS, fedapay: { ouvert: false, repond: true } }, kkiapay: { ouvert: false } }).rail,
    vente({ sante: { mtn: { ouvert: true, repond: false }, fedapay: { ouvert: true, repond: false } } }).rail]);
const moovF = fenetre({ telephone: MOOV_TEL });
dit('II.14 un numero Moov (M02) : KkiaPay en tete, Elle l a deja envoye, puis MTN grise avec sa raison ; jamais FedaPay dans la voie (V7)', [['kkiapay', 'momopay', 'mtn'], 'kkiapay', { rail: 'mtn', hors: PAS_CHEZ_MTN, grise: true }],
  [moovF.ordre.map((l) => l.rail), moovF.rail, moovF.ordre.at(-1)]);
dit('II.15 un MTN grise ne se dit jamais en panne pour un numero Moov', [undefined, false],
  [fenetre({ telephone: MOOV_TEL, sante: { mtn: { ouvert: true, repond: false, pourquoi: 'MTN ne répond pas' }, fedapay: OKS } }).panne,
    autresMoyens(moovF).includes('mtn')]);
{
  const muets = { sante: { mtn: { ouvert: true, repond: false }, fedapay: { ouvert: true, repond: false } }, kkiapay: { ouvert: false } };
  /* La fenêtre est retirée (V7) : sa règle (sans le bloc) reste éprouvée, sans FedaPay dans la voie. */
  dit('II.15 bis la regle sans le bloc : son ordre (sans FedaPay, V7), MoMoPay en secours, son nom, sa phrase', [
    ['mtn', 'kkiapay', 'momopay'], ['kkiapay', 'momopay'], 'momopay', 'MTN MoMoPay', true,
  ], [laVraieFenetre().ordre.map((l) => l.rail), laVraieFenetre({ telephone: MOOV_TEL }).ordre.map((l) => l.rail), laVraieFenetre(muets).rail,
    ficheDuRail('momopay').nom, /MTN MoMoPay prend sa place\.$/.test(laVraieFenetre(muets).pourquoi)]);
  dit('II.15 ter ... et la vente nomme son geste : Elle l a deja envoye', NOM_DU_MTN_NOTE, ficheDuRail('momopay', { bloc: true }).nom);
}
dit('II.16 la ligne du choix de la vente : Elle l a deja envoye puis KkiaPay deja recu ; la carte : le TPE puis le terminal', [['momopay', 'kkiapayRecu'], ['tpeKkiapay', 'terminal']],
  [optionsDeLaVoie('mobile', vente().ordre).map((o) => o.option), optionsDeLaVoie('carte', vente({ voie: 'carte' }).ordre).map((o) => o.option)]);
dit('II.17 le moyen ecrit de chaque option, et les deux comptes MTN chacun le sien', [
  ['momo', 'MTN MoMo'], ['momoPrive', 'MoMo Privé'], ['kkiapay', 'KkiaPay'], ['carteKkiapay', MOYEN_CARTE_KKIAPAY], ['carte', 'Carte'], ['especes', 'Espèces'], ['mndpay', 'FedaPay'],
], [
  moyenDeLOption('momopay', { methods: LISTE, compte: 'maison' }), moyenDeLOption('momopay', { methods: LISTE, compte: 'perso' }), moyenDeLOption('kkiapayRecu', { methods: LISTE }),
  moyenDeLOption('tpeKkiapay', { methods: LISTE }), moyenDeLOption('terminal', { methods: LISTE }), moyenDeLOption('especes', { methods: LISTE }), moyenDeLOption('fedapay', { methods: LISTE }),
].map((x) => [x.tuile, x.methode]));
dit('II.18 les deux comptes MTN, dans cet ordre', ['MoMoPay Maison', 'Compte MTN perso'], COMPTES_MTN.map((c) => c.nom));

/* Les frais (M06), sans réécrire aucun arrondi. */
const F25 = (m: MoyenDesFrais, o: Partial<Parameters<typeof fraisDuMoyen>[1]> = {}) => fraisDuMoyen(m, { montantXof: 25_000, ...o });
dit('II.19 sur 25 000 F : MTN 25 400 F au bouton, le terminal 25 575 F, KkiaPay 25 000 F au bouton et 25 375 F pour elle', [
  [400, 'maison', 25_400], [575, 'maison', 25_575], [375, 'kkiapay', 25_000, 25_375], [575, 'kkiapay', 25_000, 25_575],
], [
  [F25('mtn').fraisXof, F25('mtn').qui, F25('mtn').boutonXof], [F25('terminal').fraisXof, F25('terminal').qui, F25('terminal').boutonXof],
  [F25('kkiapay').fraisXof, F25('kkiapay').qui, F25('kkiapay').boutonXof, F25('kkiapay').elleTendXof], [F25('tpeKkiapay').fraisXof, F25('tpeKkiapay').qui, F25('tpeKkiapay').boutonXof, F25('tpeKkiapay').elleTendXof],
]);
dit('II.20 la phrase dit les francs (fmtMoney) : le terminal, KkiaPay', [true, true, true],
  [F25('terminal').phrase.includes(`+ ${fmtMoney(575)}`) && F25('terminal').phrase.includes(fmtMoney(25_575)), F25('kkiapay').phrase.includes(fmtMoney(25_375)), F25('mtn').phrase.includes(fmtMoney(25_400))]);
dit('II.21 aucun frais : especes, Elle l a deja envoye, cheque, avoir, autre, KkiaPay deja recu', [0, 0, 0, 0, 0, 0],
  (['especes', 'momopay', 'cheque', 'avoir', 'autre', 'kkiapayRecu'] as MoyenDesFrais[]).map((m) => F25(m).fraisXof + (F25(m).boutonXof - 25_000)));
dit('II.22 offerts par la direction : le terminal demande 25 000 F, la phrase le dit', [575, 'offerts', 25_000, true],
  [F25('terminal', { offerts: true }).fraisXof, F25('terminal', { offerts: true }).qui, F25('terminal', { offerts: true }).boutonXof, /offerts par la direction/.test(F25('terminal', { offerts: true }).phrase)]);
dit('II.23 les taux des Parametres comptent (terminal a 4 %, MTN a 2 %, KkiaPay mobile a 1,9 %)', [1000, 500, 475],
  [F25('terminal', { reglages: { frais: { carteTerminalPct: 4 } } }).fraisXof, F25('mtn', { reglages: { frais: { mtnAjoutePct: 2 } } }).fraisXof, F25('kkiapay', { reglages: { frais: { kkiapayMobilePct: 1.9 } } }).fraisXof]);
let arrondis = 0;
for (let m = 0; m <= 120_000; m += 137) {
  for (const t of [1.5, 1.6, 1.8, 2.3, 4]) {
    if (fraisDuMoyen('terminal', { montantXof: m, reglages: { frais: { carteTerminalPct: t } } }).fraisXof !== fraisDeCarteXof(m, t)) arrondis++;
    if (fraisDuMoyen('mtn', { montantXof: m, pourboireXof: 500, reglages: { frais: { mtnAjoutePct: t } } }).fraisXof !== fraisAjoutesMtn(m + 500, t)) arrondis++;
    if (fraisDuMoyen('kkiapay', { montantXof: m, reglages: { frais: { kkiapayMobilePct: t } } }).fraisXof !== fraisKkiapayXof(m, t)) arrondis++;
    if (fraisDuMoyen('tpeKkiapay', { montantXof: m, reglages: { frais: { kkiapayCartePct: t } } }).fraisXof !== fraisKkiapayXof(m, t)) arrondis++;
    if (fraisDuMoyen('fedapay', { montantXof: m, pourboireXof: 500, reglages: { mndPay: { tauxMobilePct: t } } }).fraisXof !== fraisPour(m + 500, 'mtn', { tauxMobilePct: t })) arrondis++;
    if (fraisDuMoyen('tapgo', { montantXof: m, reglages: { mndPay: { tapgo: { tauxPct: t } } } }).fraisXof !== fraisPour(m, 'tapgo', { tapgo: { tauxPct: t } })) arrondis++;
  }
}
dit('II.24 les quatre calculs d avant, appeles tels quels (leurs arrondis), sur 4 380 montants et taux', 0, arrondis);
/* Les Portes du paiement, VS (16 décembre 2026) : Payer par MTN s'offre aussi, la direction seule (verifie-les-frais-offerts). */
dit('II.25 offrir les frais : la direction seule, au terminal, FedaPay, Tap & Go et MTN (lot VS) ; jamais KkiaPay', [true, true, true, false, false, false, true, false, false],
  [peutOffrirLesFrais(true, 'terminal'), peutOffrirLesFrais(true, 'fedapay'), peutOffrirLesFrais(true, 'tapgo'), peutOffrirLesFrais(false, 'terminal'), peutOffrirLesFrais(false, 'fedapay'),
    peutOffrirLesFrais(true, 'kkiapay'), peutOffrirLesFrais(true, 'mtn'), peutOffrirLesFrais(false, 'mtn'), peutOffrirLesFrais(true, 'tpeKkiapay')]);
const MND = sansCommentaires('src/apps/trone/routes/vente/MndPay.tsx');
const LIEN = sansCommentaires('src/apps/trone/routes/vente/LienMndPay.tsx');
dit('II.26 la case Offrir les frais de FedaPay (panneau et lien) passe a la direction seule (D7)', [true, true],
  [/const peutOffrir = useSaitLesFraisOfferts\(true\) && peutOffrirLesFrais\(estDirection, 'fedapay'\);/.test(MND), /const peutOffrir = useSaitLesFraisOfferts\(mndPayOuvert\(settings\.mndPay\)\) && peutOffrirLesFrais\(estDirection, 'fedapay'\);/.test(LIEN)]);
/* La fenêtre est retirée (V7) : « Offrir les frais » du terminal vit dans la vente, la direction seule. */
dit('II.27 Offrir les frais du terminal : la direction seule, dans la vente', true,
  /const peutOffrirIci = optionDuPay === 'terminal' && !fxOnEff && peutOffrirLesFrais\(estDirection, 'terminal'\);/.test(sansCommentaires('src/apps/trone/routes/vente/Caisse.tsx')));

/* ══ III. « ELLE L'A DÉJÀ ENVOYÉ » : LES DEUX COMPTES, LA RÉFÉRENCE OU UN MOT ══ */

const momoProuve = { ref: '84712203', lue: 'capture' as const, aPointer: false };
const momoAuMot = { lue: 'tapee' as const, mot: 'Ama sa soeur', aPointer: true };
/* 27 décembre 2026 : la famille momo n'exige plus rien avant d'encaisser (Yéman : « supprime-moi les références MTN avant validation ») ;
   le pointage du soir prend tout MTN noté à la main. */
dit('III.1 la famille momo existe, ne se tire jamais du texte du moyen, et n exige rien avant d encaisser (27 dec. 2026)', [null, null, true, true, true, true],
  [familleDeTrace('MTN MoMo'), familleDeTrace('MoMo Privé'), traceSuffit('momo', { momo: momoProuve }), traceSuffit('momo', { momo: momoAuMot }),
    traceSuffit('momo', { momo: { lue: 'tapee', aPointer: true } }), traceSuffit('momo', { photo: { chemin: 'b/c/p.jpg', le: '2026-12-03' } })]);
dit('III.2 traceAEcrire n efface plus la trace momo (1.7), quelle que soit la famille', [momoProuve, momoAuMot, true],
  [traceAEcrire('momo', { momo: momoProuve })?.momo, traceAEcrire('carte', { autorisation: 'ab12', momo: momoAuMot })?.momo, ditCeQuiManque('momo').includes('référence MTN')]);
dit('III.3 la famille momo se tire du geste : les deux comptes de la Maison, jamais MTN Collection', ['momo', 'momo', null, null],
  [familleDeTraceDuGeste({ methode: 'MTN MoMo', tuileDeLaCaisse: 'MTN MoMo', methods: LISTE }), familleDeTraceDuGeste({ methode: 'MoMo Privé', tuileDeLaCaisse: 'MoMo Privé', methods: LISTE }),
    familleDeTraceDuGeste({ methode: 'MTN Collection', tuileDeLaCaisse: 'MTN Collection', methods: LISTE }), familleDeTraceDuGeste({ methode: 'Wave', tuileDeLaCaisse: 'Wave', methods: LISTE })]);
dit('III.4 chaque compte garde sa caisse : MoMoPay Maison -> MTN MoMoPay, le compte perso -> MoMo Prive (cb-momo-prive)', ['MTN MoMoPay', 'MoMo Privé', 'cb-momo-prive-br-essai'],
  [caisseProposee({ methode: moyenDeLOption('momopay', { methods: LISTE, compte: 'maison' }).methode, aujourdhui: '2026-12-03', boxes: [], branchId: BR }).caisse,
    caisseProposee({ methode: moyenDeLOption('momopay', { methods: LISTE, compte: 'perso' }).methode, aujourdhui: '2026-12-03', boxes: [], branchId: BR }).caisse,
    caisseProposee({ methode: moyenDeLOption('momopay', { methods: LISTE, compte: 'perso' }).methode, aujourdhui: '2026-12-03', boxes: [], branchId: BR }).aCreer?.id]);

/* Le brouillon. */
dit('III.5 le brouillon : une reference lue, libre et en ligne se tient a reserver ; tapee autrement, elle reste lue sur la capture', [
  { ref: '84712203', lue: 'capture', aPointer: false }, { ref: '84712203', lue: 'capture', mot: 'Ama', aPointer: false },
], [brouillonDuMtnNote({ ref: '8 471 220 3', mot: '', refDeLaCapture: '84712203' }), brouillonDuMtnNote({ ref: '84-71-22-03', mot: ' Ama ', refDeLaCapture: '8471 2203' })]);
dit('III.6 hors ligne, une reference ne prouve rien : le mot seul, la reference gardee a cote', { ref: '84712203', lue: 'tapee', mot: 'Ama', aPointer: true },
  brouillonDuMtnNote({ ref: '84712203', mot: 'Ama', horsLigne: true }));
const PIECES: PieceVue[] = [
  { id: 'inv-a', number: 'F-2026-1187', payments: [{ id: 'ip-1', trace: { momo: { ref: '84709130' } } }] },
  { id: 'inv-b', number: 'F-2026-1190', status: 'annulée', payments: [{ id: 'ip-2', note: 'Capture lue · réf. 55 66 77 88' }] },
  { id: 'inv-c', number: 'MND-2026-0042', reglementsEnLigne: [{ id: 'mtn-x', transactionId: 'TX-777-888', moyen: 'mtn' }] },
];
const prise = referenceDejaPrise('8470 9130', PIECES);
dit('III.7 une reference prise : le brouillon la marque, la ligne attend un mot', { ref: '84709130', lue: 'tapee', aPointer: true, refusee: 'prise' },
  brouillonDuMtnNote({ ref: '8470 9130', mot: '', prise }));

/* Avant de réserver : le pré-contrôle (les pièces du poste ET les autres parts). */
const TICKET = 'inv-ticket';
const nomDe = (p: DejaPrise) => nomDeLaPieceQuiPorte(p, TICKET) ?? '';
const parts = pieceDesParts(TICKET, [{ id: 'ip-p1', trace: { momo: { ref: '99887766', lue: 'tapee', aPointer: false } } }, { id: 'ip-p2' }]);
const avant = (b: Parameters<typeof avantDeReserver>[0], o: Partial<Parameters<typeof avantDeReserver>[1]> = {}) =>
  avantDeReserver(b, { pieces: [parts, ...PIECES], sauf: 'ip-reste', horsLigne: false, nomDe, ...o });
dit('III.7b la piece qui porte deja la reference : la meme piece se dit « une autre part de ce paiement », une autre par son numero, annulee dite', ['une autre part de ce paiement', 'la facture F-0001, annulée', 'une autre pièce'],
  [nomDe({ pieceId: TICKET }), nomDe({ pieceId: 'ip-x', numero: 'F-0001', annulee: true }), nomDe({ pieceId: 'ip-y' })]);
dit('III.8 une reference libre se reserve, pour son versement', { k: 'reserver', ref: '12345678', lue: 'tapee' }, avant(brouillonDuMtnNote({ ref: '1234 5678', mot: '' })));
/* 27 décembre 2026 : une référence déjà prise ne retient plus la vente ; elle s'écrit à côté, marquée, et le pointage du soir la montre. */
const traceDe = (i: ReturnType<typeof avant>) => (i.k === 'ecrire' ? i.trace : null);
dit('III.9 deja sur une piece : la ligne s ecrit quand meme, la reference a cote, marquee (prise, collecte), a pointer ce soir (27 dec. 2026)', [
  { ref: '84709130', lue: 'tapee', aPointer: true, refusee: 'prise' }, { ref: 'TX777888', lue: 'tapee', aPointer: true, refusee: 'collecte' },
], [traceDe(avant({ ref: '84709130', lue: 'tapee', aPointer: false })), traceDe(avant({ ref: 'TX777888', lue: 'tapee', aPointer: false }))]);
dit('III.10 ... une capture deja encaissee sur une piece annulee aussi : marquee prise', 'prise',
  traceDe(avant({ ref: '55667788', lue: 'capture', aPointer: false }))?.refusee);
dit('III.11 ... et une autre part du meme paiement : deux parts ne portent pas un meme envoi, la seconde est marquee', 'prise',
  traceDe(avant({ ref: '99887766', lue: 'tapee', aPointer: false }))?.refusee);
dit('III.12 ... sauf le versement qu on ecrit lui-meme (une relecture ne se refuse pas)', 'reserver',
  avant({ ref: '99887766', lue: 'tapee', aPointer: false }, { sauf: 'ip-p1' }).k);
dit('III.13 le mot seul : la ligne a pointer ce soir ; sans mot ni reference, elle part aussi a pointer ; sans brouillon du tout, de meme (27 dec. 2026)', [
  { k: 'ecrire', trace: { lue: 'tapee', mot: 'Ama sa soeur', aPointer: true } }, { k: 'ecrire', trace: { lue: 'tapee', aPointer: true } }, { k: 'ecrire', trace: { lue: 'tapee', aPointer: true } },
], [avant(momoAuMot), avant({ lue: 'tapee', aPointer: true }), avant(undefined)]);
dit('III.14 la reference refusee puis un mot : elle reste ecrite, marquee, pour le pointage', { k: 'ecrire', trace: { ref: '84709130', lue: 'tapee', mot: 'Ama', aPointer: true, refusee: 'prise' } },
  avant(brouillonDuMtnNote({ ref: '84709130', mot: 'Ama', prise })));
dit('III.15 hors ligne : la ligne part a pointer, la reference a cote, avec ou sans mot', [
  { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', mot: 'Ama', aPointer: true } }, { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', aPointer: true } },
], [avant({ ref: '12345678', lue: 'tapee', mot: 'Ama', aPointer: false }, { horsLigne: true }), avant({ ref: '12345678', lue: 'tapee', aPointer: false }, { horsLigne: true })]);

/* Après la réservation. */
const b8 = { ref: '12345678', lue: 'tapee' as const, aPointer: false };
const nomId = (id?: string) => (id ? nomDeLaPieceQuiPorte({ pieceId: id, numero: PIECES.find((p) => p.id === id)?.number }, TICKET) : undefined);
dit('III.16 reservee : la trace est prouvee ; prise par une piece, en cours ou non : la ligne s ecrit, la reference marquee prise (27 dec. 2026)', [
  { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', aPointer: false } },
  { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', aPointer: true, refusee: 'prise' } },
  { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', aPointer: true, refusee: 'prise' } },
], [
  apresLaReservation(b8, { ok: true, deja: false, ref: '12345678' }, nomId),
  apresLaReservation(b8, { ok: false, raison: 'prise', pieceId: 'inv-a' }, nomId),
  apresLaReservation(b8, { ok: false, raison: 'prise', pieceId: TICKET, enCours: true }, nomId),
]);
dit('III.17 hors ligne, la base d avant 0281, une erreur : la ligne s ecrit, la reference gardee a cote, a pointer, avec ou sans mot', [
  { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', mot: 'Ama', aPointer: true } }, { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', aPointer: true } },
  { k: 'ecrire', trace: { ref: '12345678', lue: 'tapee', aPointer: true } },
], [
  apresLaReservation({ ...b8, mot: 'Ama' }, { ok: false, raison: 'hors-ligne' }, nomId), apresLaReservation(b8, { ok: false, raison: 'absente' }, nomId),
  apresLaReservation(b8, { ok: false, raison: 'equipe' }, nomId),
]);
dit('III.18 le versement qui ferme le ticket prend l identifiant tire d avance', ['ip-reste', 'Acompte'],
  ((v) => [v.find((x) => x.method === 'MTN MoMo')?.id, v[0]?.method])(versementsDuTicket({
    nouvelId: () => 'ip-autre', date: '2026-12-03', comptantXof: 25_000, moyen: 'MTN MoMo', idDuComptant: 'ip-reste', avoirXof: 0, acompteXof: 5_000,
  })));

/* La vente de la Caisse applique la règle (texte). */
const CAISSE = sansCommentaires('src/apps/trone/routes/vente/Caisse.tsx');
const TRACE = sansCommentaires('src/apps/trone/routes/vente/TraceDuMoyen.tsx');
const iGarde = CAISSE.indexOf('const verdict = await relisEtJugeLaVente();', CAISSE.indexOf('const checkout = async'));
const iProuve = CAISSE.indexOf('const m = await prouveLeMtnNote(traceCaisse.momo, idDuReste, gen);');
const iVeille = CAISSE.indexOf('setVeille(null);', iProuve);
/* La pièce neuve s'écrit par remplacement d'identifiant (Portes, V2, 9 décembre 2026 : jamais une jumelle de la pièce émise pour le serveur). */
const iEcrit = CAISSE.indexOf('setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));', iProuve);
dit('III.19 la Caisse : la famille momo vient du geste ; le reste se prouve APRES la garde de la vente et AVANT d ecrire, pour l identifiant tire d avance', [true, true, true, true],
  /* Un moyen du serveur touché (V2) porte l'option, sans moyen écrit. */
  [/const optionDuPay: OptionDuChoix \| null = optionServeur \?\? optionDuMoyenDeLaVente\(pay, \{ tapGo: tapGoChoisi \}\); const famPay = familleDeLaVente\(pay, optionDuPay, methods\);/.test(CAISSE), iGarde > 0 && iProuve > iGarde && iVeille > iProuve && iEcrit > iVeille,
    /idDuComptant: idDuReste, \.\.\.\(traceDuReste \? \{ trace: traceDuReste \} : \{\}\),/.test(CAISSE), /const \[idDuReste, setIdDuReste\] = useState\(\(\) => `ip-\$\{uid\(\)\}`\);/.test(CAISSE)]);
dit('III.20 ... la reservation : le pre-controle sur les pieces ET les autres parts, puis le serveur, pour CETTE piece', [true, true, true],
  [/avantDeReserver\(b, \{ pieces: \[pieceDuPaiement, \.\.\.invoices\], sauf: versementId,/.test(CAISSE), /* La pièce reprise (V3) : la référence se réserve pour elle. */ /reserveLaReference\(\{ ref: issue\.ref, versementId, pieceId: pieceReprise\?\.id \?\? resteDePiece\?\.piece\.id \?\? ticketId, lue: issue\.lue, branchId: branch\.id \}\)/.test(CAISSE),
    /const pieceDuPaiement = useMemo\(\(\) => pieceDesParts\(ticketId, parts\), \[ticketId, parts\]\);/.test(CAISSE)]);
dit('III.21 ... une part tire son identifiant une fois, et le garde pour une nouvelle tentative', [true, true],
  [/const idPart = idDeLaPart\.current \|\| \(idDeLaPart\.current = `ip-\$\{uid\(\)\}`\);/.test(CAISSE), /try \{ m = await prouveLeMtnNote\(traceCaisse\.momo, idPart, gen\); \} finally \{ setProuveEnCours\(false\); \}/.test(CAISSE)]);
dit('III.22 ... abandonnee, la vente libere ses references ; une part retiree aussi ; ecrites, plus rien a liberer', [true, true, true],
  [/const quitteLaVente = \(\) => \{ for \(const id of reservees\.current\) void libereLaReference\(id\); reservees\.current\.clear\(\);/.test(CAISSE),
    /if \(reservees\.current\.has\(id\)\) \{ reservees\.current\.delete\(id\); void libereLaReference\(id\); \}/.test(CAISSE),
    /setInvoices\(\(prev\) => verseSurLaPiece<Invoice>\(prev, inv\)\); reservees\.current\.clear\(\);/.test(CAISSE)]);
dit('III.23 ... les deux pastilles : MoMoPay Maison -> MTN MoMo, le compte perso -> MoMo Prive ; la capture remplit la reference', [true, true, true],
  [/onCompte=\{\(c\) => \{ payTouche\.current = true; setPay\(methodeDeLaTuile\(c === 'perso' \? 'momoPrive' : 'momo', methods\)\); \}\}/.test(CAISSE),
    /if \(l\.moyen === 'mtn'\) \{ setRefDeLaCapture\(l\.reference \?\? ''\); setRefusMtn\(null\); \}/.test(CAISSE), /refusServeur=\{refusMtn \?\? undefined\}/.test(CAISSE)]);
dit('III.24 le champ : la reference ou un mot, le pre-controle sur les pieces et les autres parts, le refus qui nomme, les deux comptes', [true, true, true, true],
  [/referenceDejaPrise\(ref, \[\.\.\.\(autres \? \[autres\] : \[\]\), \.\.\.pieces\]\)/.test(TRACE), /brouillonDuMtnNote\(\{ ref, mot, refDeLaCapture, prise, refusee: refus\?\.raison \?\? null, horsLigne \}\)/.test(TRACE),
    /ditLeRefus\(prise\.ou === 'collecte' \? 'collecte' : 'prise', nom\)/.test(TRACE), /COMPTES_MTN\.map\(\(c\) =>/.test(TRACE)]);
/* CONTRE-RELECTURE DU 3 DÉCEMBRE 2026 : une liste des Paramètres sans aucun
   moyen MTN ne fait plus tomber la trace de « Elle l'a déjà envoyé ». */
{
  const famille = (methods: readonly string[], compte: 'maison' | 'perso') => {
    const methode = moyenDeLOption('momopay', { methods, compte }).methode;
    return familleDeLaVente(methode, optionDuMoyenDeLaVente(methode), methods);
  };
  dit('III.26 Elle l a deja envoye demande sa reference ou un mot sur les deux comptes, avec ou sans MTN dans SA liste', [['momo', 'momo'], ['momo', 'momo'], ['MTN MoMo', 'MoMo Privé']],
    [[famille(LISTE, 'maison'), famille(LISTE, 'perso')], [famille(SANS_MTN, 'maison'), famille(SANS_MTN, 'perso')],
      [moyenDeLOption('momopay', { methods: SANS_MTN, compte: 'maison' }).methode, moyenDeLOption('momopay', { methods: SANS_MTN, compte: 'perso' }).methode]]);
  dit('III.27 ... jamais le texte seul : MTN Collection, FedaPay, Tap & Go, Wave, rien ; le cheque et la carte gardent la leur', [null, null, null, null, null, 'cheque', 'carte'],
    [familleDeLaVente('MTN Collection', 'autre', LISTE), familleDeLaVente('MTN MoMo', 'autre', SANS_MTN), familleDeLaVente('FedaPay', optionDuMoyenDeLaVente('FedaPay'), LISTE),
      familleDeLaVente('FedaPay', optionDuMoyenDeLaVente('FedaPay', { tapGo: true }), LISTE), familleDeLaVente('Wave', optionDuMoyenDeLaVente('Wave'), SANS_MTN),
      familleDeLaVente('Chèque', optionDuMoyenDeLaVente('Chèque'), SANS_MTN), familleDeLaVente('Carte', optionDuMoyenDeLaVente('Carte'), SANS_MTN)]);
  dit('III.28 ... l option qu un moyen allume : MTN et MoMo Prive -> Elle l a deja envoye, le TPE, le terminal, FedaPay ou Tap & Go, rien sans moyen', ['momopay', 'momopay', 'tpeKkiapay', 'terminal', 'fedapay', 'tapgo', 'autre', null],
    [optionDuMoyenDeLaVente('MTN MoMo'), optionDuMoyenDeLaVente('MoMo Privé'), optionDuMoyenDeLaVente(MOYEN_CARTE_KKIAPAY), optionDuMoyenDeLaVente('Carte'),
      optionDuMoyenDeLaVente('FedaPay'), optionDuMoyenDeLaVente('FedaPay', { tapGo: true }), optionDuMoyenDeLaVente('Wave'), optionDuMoyenDeLaVente('')]);
  dit('III.29 la Caisse : une capture MTN ouvre Elle l a deja envoye (MoMoPay Maison) meme sans MTN dans SA liste', true,
    /const m = l\.moyen === 'mtn' \? moyenDeLOption\('momopay', \{ methods, compte: 'maison' \}\)\.methode : methodeDuMoyenLu\(l\.moyen, methods\);/.test(CAISSE));
}
dit('III.25 le refus KkiaPay nomme la piece, lui aussi (ou l autre part de ce paiement)', [true, true],
  /* Contre-relecture de la vague C (G1) : un reçu marqué par un crédit se nomme par son porteur. */
  [/const ou = porte\?\.number \? `la facture \$\{porte\.number\}` : \[\.\.\.\(dejaDansLePaiement \?\? \[\]\)\]\.some\(\(x\) => normaliseLaReferenceKkiapay\(x\) === n\) \? 'une autre part de ce paiement' : credit \? \(quiLaTient\(\{ porteur: credit \}\) \?\? 'une échéance, une carte cadeau ou un avoir versé'\) : reservees\.has\(n\) \? 'une échéance, une carte cadeau ou un avoir versé' : 'une autre pièce';/.test(TRACE),
    /Cette référence KkiaPay règle déjà \$\{ou\} : un même paiement ne s’encaisse pas deux fois\./.test(TRACE)]);

/* ══ IV. LE BLOC DANS LA VENTE (étape 4) ═════════════════════════════════════ */
const BLOC = sansCommentaires('src/apps/trone/routes/vente/LePaiement.tsx');
const CSS = readFileSync('src/apps/trone/routes/vente/vente.css', 'utf8');
const iGamme = CAISSE.indexOf('<TempsDeLaCaisse titre="La Gamme"');
const iPourboire = CAISSE.indexOf('<TempsDeLaCaisse titre="Le pourboire"');
const iPaiement = CAISSE.indexOf('<TempsDeLaCaisse titre="Le paiement"');
const iBloc = CAISSE.indexOf('<LePaiement');
dit('IV.1 l ordre de la sortie garde : la Gamme, le pourboire, PUIS le paiement et son bloc', true, iGamme > 0 && iPourboire > iGamme && iPaiement > iPourboire && iBloc > iPaiement);
dit('IV.2 le bloc remplace la grille d avant : plus de avecLesMoyensDeLaMaison, plus de FedaPay en tete, plus de Lien WhatsApp', [false, false, false, true],
  [/avecLesMoyensDeLaMaison\(/.test(CAISSE), /onClick=\{\(\) => \{ payTouche\.current = true; setPay\(MND\); \}\}/.test(CAISSE), /Lien WhatsApp/.test(CAISSE), /import \{ LePaiement, type OptionDuPaiement \} from '\.\/LePaiement';/.test(CAISSE)]);
dit('IV.3 six tuiles par la regle, en trois colonnes sur deux rangees', [true, true],
  /* V5 (14 décembre 2026) : les tuiles passent par la règle des genres (`tuilesDuGenre` enveloppe `tuilesOffertes`). */
  [/tuiles=\{tuilesDuGenre\(genre, \{ avoirXof: aPayerXof > 0 \? posAvoirBal : 0, enDevise: fxOnEff \}\)\}/.test(CAISSE), /\.trv-paiement__tuiles \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/.test(CSS)]);
dit('IV.4 la vente : les moyens du serveur pour un rendez-vous sans piece (V2), jamais FedaPay sous Mobile money ; FedaPay et Tap & Go sous Autres, leur panneau et checkout(mndPay) gardes', [true, true, true, true],
  /* V7 : `sansFedaPay` est devenu la règle (l'option est partie). */
  [/railsDuServeur, bloc: true,/.test(CAISSE) && !/sansFedaPay/.test(CAISSE) && CAISSE.includes('const railsDuServeur = !!rituelChoisi && !rituelFige;'), /const autresDeLaVente = autresDuComptoir\(methods, \{ estDirection, mndOn, tapGoOuvert: mndOn && tapGoOuvert\(reglagesMnd\) \}\);/.test(CAISSE),
    /onPayee=\{\(d\) => void checkout\(d\)\}/.test(CAISSE), /moyenDeDepart=\{tapGoChoisi \? 'tapgo' : 'mtn'\}/.test(CAISSE)]);
dit('IV.4 bis la vente lit la regle du bloc (M02, 1.2) et nomme MoMoPay par son geste ; la fenetre est retiree', [true, true, false],
  [/railsDuServeur, bloc: true,/.test(CAISSE), /const fiche = option === 'kkiapayRecu' \? KKIAPAY_RECU : ficheDuRail\(option as Rail, \{ bloc: true \}\);/.test(CAISSE),
    /bloc: true/.test(sansCommentaires('src/apps/trone/routes/clients/actions.tsx'))]);
dit('IV.5 son habitude parmi ce que la vente offre ; un MTN habituel ouvre Mobile money, rien d office (1.2)', [true, true],
  [/\.\.\.autresDeLaVente\.filter\(\(a\) => !a\.panneau\)\.map\(\(a\) => a\.methode\),/.test(CAISSE),
    /if \(!habituel \|\| tuileHabituelle === 'mobile'\) \{ setPay\(''\); setTuileVue\(tuileHabituelle === 'mobile' \? 'mobile' : null\); return; \}/.test(CAISSE)]);
dit('IV.6 KkiaPay deja recu garde sa trace KkiaPay (1.3)', ['kkiapayRecu', 'kkiapay', 'kkiapay'], [
  optionDuMoyenDeLaVente(methodeDeLaTuile('kkiapay', LISTE)), familleDeLaVente(methodeDeLaTuile('kkiapay', LISTE), 'kkiapayRecu', LISTE),
  familleDeLaVente(methodeDeLaTuile('kkiapay', SANS_MTN), optionDuMoyenDeLaVente(methodeDeLaTuile('kkiapay', SANS_MTN)), SANS_MTN)]);
dit('IV.7 l avoir, une tuile (M12) : posAvoir une seule fois, plafonne au solde ET au reste apres les parts, jamais une part ; le mouvement usage porte la piece (1.5)', [true, true, false, true],
  /* V5 (14 décembre 2026) : une échéance, une carte, un avoir à verser ne se règlent pas par l'avoir du compte (`estUnGenreDeV5`). */
  [/const avoirDeLaVente = lAvoirDeLaVente\(\{ soldeXof: posAvoirBal, aPayerXof, partsXof, saisieStr: avoirStr \}\);\s*const posAvoir = estUnGenreDeV5\(genre\) \? 0 : avoirDeLaVente\.prisXof;/.test(CAISSE),
    /if \(t === 'avoir'\) \{ if \(avoirOuvert \|\| posAvoir > 0\) \{ setAvoirOuvert\(false\); setAvoirStr\('0'\); \} else \{ setAvoirOuvert\(true\); setAvoirStr\(String\(avoirMaxXof\)\); \} return; \}/.test(CAISSE),
    /setParts\(\(prev\) => \[\.\.\.prev, \{[^}]*methode: 'Avoir'/.test(CAISSE),
    /avecLUsageDAvoir\(prev, \{\s*branchId: branch\.id, holderType: posAccount\.type, holderId: posAccount\.id,\s*amountXof: posAvoir, date: dateVente, forClientId: clientId \|\| undefined, invoiceId: inv\.id,/.test(CAISSE)]);
dit('IV.8 la caisse et la date dites en clair, changees par la direction seule (D8) ; la capture ne date la vente que pour elle', [true, true, true, true],
  /* Sous le verrou d'une pièce émise pour le serveur (Portes, V2, contre-relecture du 10 décembre 2026), la date ne bouge plus non plus. */
  /* V5 (14 décembre 2026) : une carte cadeau se date du jour par son écrivain, la date ne se change pas pour elle. */
  [/\.\.\.\(hasCashbox && peutChangerPos \? \{\s*choix: \(/.test(CAISSE), /peutChanger: estDirection && !verrou && genre !== 'carte', onChange: \(iso\) => setDateVente\(iso \|\| todayIso\(\)\),/.test(CAISSE),
    /if \(estDirection\) setDateVente\(l\.jour\);/.test(CAISSE), /\{p\.date\.peutChanger \? \(/.test(BLOC)]);
dit('IV.9 le bouton dit ce que la Maison demande (M06) ; la garde de la vente (L15) reste', [true, true, true],
  [/: fmtMoney\(boutonXof, currency\)\}/.test(CAISSE), /\|\| quiManque \|\| venteFermee \|\| verrou( \|\| pourboireSansMoyen)?\}/.test(CAISSE), /const verdict = await relisEtJugeLaVente\(\);/.test(CAISSE)]);
dit('IV.10 Offrir les frais du terminal : la direction seule (M10)', true, /const peutOffrirIci = optionDuPay === 'terminal' && !fxOnEff && peutOffrirLesFrais\(estDirection, 'terminal'\);/.test(CAISSE));
dit('IV.11 une part MTN posee : le champ de la reference repart vide (sa reference est deja prise par elle)', true, /<ChampsDuMtnNote\s+key=\{`momo-\$\{parts\.length\}`\}/.test(CAISSE));
{
  /* CONTRE-RELECTURE DU 3 DÉCEMBRE 2026 : l'avoir pris APRÈS une part.
     Un rituel à 25 000 F, 30 000 F d'avoir ; elle donne 10 000 F en
     espèces (une part), puis la tuile Avoir (elle pose le maximum). Joué
     comme la vente l'écrit : les parts, le comptant du reste, l'avoir. */
  const LIGNES = [{ id: 'l1', label: 'Rituel', qty: 1, unitXof: 25_000, discountPct: 0 }];
  const especes = [{ id: 'ip-e', methode: 'Espèces', montantXof: 10_000 }];
  const joue = (partsDuTicket: { id: string; methode: string; montantXof: number }[], saisie: (max: number) => string) => {
    const partsXof = partsDuTicket.reduce((n, x) => n + x.montantXof, 0);
    const max = lAvoirDeLaVente({ soldeXof: 30_000, aPayerXof: 25_000, partsXof, saisieStr: '0' }).maxXof;
    const a = lAvoirDeLaVente({ soldeXof: 30_000, aPayerXof: 25_000, partsXof, saisieStr: saisie(max) });
    let k = 0;
    const versements = [
      ...versementsDesParts(partsDuTicket, { date: '2026-12-03', demandes: [] }),
      ...versementsDuTicket({ nouvelId: () => `ip-${++k}`, date: '2026-12-03', comptantXof: a.resteXof, moyen: 'MTN MoMo', avoirXof: a.prisXof, acompteXof: 0 }),
    ];
    return { a, recu: versements.reduce((n, v) => n + v.amountXof, 0), total: invoiceTotal({ lines: LIGNES, globalDiscountPct: 0 } as Any), usage: a.prisXof };
  };
  const apres = joue(especes, (max) => String(max));
  dit('IV.12 une part en especes PUIS l avoir : l avoir prend le reste (15 000 F), la piece recoit son total, le mouvement usage vaut le reste', [15_000, 0, 25_000, 25_000, 15_000],
    [apres.a.maxXof, apres.a.resteXof, apres.recu, apres.total, apres.usage]);
  const tape = joue(especes, () => '25000');
  dit('IV.13 ... la somme d avant tapee a la main (25 000 F) se ramene au reste : ni piece surpayee, ni avoir perdu', [15_000, 25_000],
    [tape.a.prisXof, tape.recu]);
  const avant = joue([{ id: 'ip-p', methode: 'Wave', montantXof: 5_000 }], () => '15000');
  dit('IV.14 l avoir d abord (15 000 F), une part ensuite (5 000 F), puis le maximum : 20 000 F, jamais plus que le reste', [20_000, 15_000, 5_000, 25_000],
    [avant.a.maxXof, avant.a.prisXof, avant.a.resteXof, joue([{ id: 'ip-p', methode: 'Wave', montantXof: 5_000 }], (max) => String(max)).recu]);
  const baisse = lAvoirDeLaVente({ soldeXof: 30_000, aPayerXof: 8_000, partsXof: 10_000, saisieStr: '8000' });
  dit('IV.15 le net baisse sous les parts posees : l avoir ne prend rien, la vente le dit et n encaisse pas tant qu une part deborde', [0, 2_000, true, true, true, true],
    [baisse.prisXof, baisse.debordeXof, /const partsDebordent = avoirDeLaVente\.debordeXof > 0;/.test(CAISSE), /if \(!mndPay && partsDebordent\) return;/.test(CAISSE),
      /* « ticketVide » (V3) : ni ligne, ni rituel figé à régler. Un moyen du serveur touché (V2) mène au panneau, pas au bouton. */ /\|\| ticketVide \|\| partsDebordent \|\| occupe \|\| devisMissing\.length > 0/.test(CAISSE) && /disabled=\{ticketVide \|\| \(pay !== MND && !optionServeur && partsDebordent\)/.test(CAISSE),
      /partsAlerte: PARTS_QUI_DEBORDENT/.test(CAISSE)]);
  dit('IV.16 les parts et l avoir reglent tout : la piece dit le moyen et la caisse de sa premiere part, et le bouton leur somme', [true, true, true],
    [/const partsReglentTout = !mndPay && resteApresParts === 0 && parts\.length > 0;/.test(CAISSE), /: partsReglentTout \? parts\[0\]\.methode : pay;/.test(CAISSE),
      /Encaisser \$\{fmtMoney\(partsXof, currency\)\}\$\{posAvoir > 0 \? ` \+ avoir \$\{fmtMoney\(posAvoir, currency\)\}` : ''\}/.test(CAISSE)]);
}

/* ══ V. LES CORRECTIONS DE CHECKOUT (étape 5 : 1.1, 1.4) ═════════════════════ */
dit('V.1 la piece d un rituel prend le jour du rituel ; les versements gardent le jour de la vente ; la caisse lit le jour du rituel (1.1)', [true, true, true],
  [/date: rituelChoisi\?\.date \?\? dateVente,/.test(CAISSE), /nouvelId: \(\) => `ip-\$\{uid\(\)\}`,\s*date: dateVente,/.test(CAISSE),
    /* Le reste d'une facture (V4, 10 décembre 2026) : le jour de la pièce compte de même. */
    /methode: pay, dateDuRdv: apptToSettle \? carnet\.find\(\(a\) => a\.id === apptToSettle\)\?\.date : pieceDuReste\?\.date, aujourdhui: dateVente,/.test(CAISSE)]);
dit('V.2 les frais du terminal : une ligne sur la piece et un versement a part, note Frais de carte (1.4)', [true, true, true],
  [/lines: \[\.\.\.lignesDuTicket, \.\.\.lignesDesFrais\],/.test(CAISSE), /const totalFrais = parts\.reduce\(\(n, x\) => n \+ \(x\.fraisCarteXof \?\? 0\), 0\) \+ fraisDuReste;/.test(CAISSE),
    /* Deux sur la pièce neuve, deux sur la pièce reprise (V3), deux sur le reste d'une facture (V4). */ (CAISSE.match(/note: NOTE_FRAIS_DE_CARTE,/g) ?? []).length === 6]);
dit('V.3 le statut sur le total de la piece ; le carnet saute les frais ; le recu dit le total de la piece (1.4)', [true, true, true],
  [/const pieceReglee = recuXof \+ 1 >= invoiceTotal\(piece\);/.test(CAISSE), /if \(v\.method === 'Acompte' \|\| v\.method === 'Avoir' \|\| estVersementDeFraisDeCarte\(v\)\) continue;/.test(CAISSE),
    /* La pièce neuve, la pièce reprise (V3) et le reste d'une facture (V4) disent le total de la pièce. */
    (CAISSE.match(/total: fmtMoney\(invoiceTotal\(inv\), currency\),/g) ?? []).length === 3]);
{
  /* La remise en % ne mord pas sur les frais : 25 000 F, -10 %, 575 F de frais. */
  const L = [{ id: 'l1', label: 'Rituel', qty: 1, unitXof: 20_000, discountPct: 0 }, { id: 'l2', label: 'Soin', qty: 1, unitXof: 5_000, discountPct: 0 }];
  const frais = ligneDesFraisDeCarte(575, 'il-frais');
  const sous = 25_000;
  const enFrancs = sous - Math.round(sous * 0.9);
  const ok = invoiceTotal({ lines: [...L, frais], globalDiscountPct: 0, globalDiscountXof: enFrancs } as Any);
  const mord = invoiceTotal({ lines: [...L, frais], globalDiscountPct: 10 } as Any);
  dit('V.4 une remise en % s ecrit en francs quand des frais sont la : le total est le net plus les frais', [23_075, true, true],
    [ok, mord !== 23_075, /globalDiscountPct: remisePctEnFrancs > 0 \? 0 : ticket\.remisePct,/.test(CAISSE)]);
}

/* ══ VI. LA VENTE QUI ATTEND LE SERVEUR (contre-relecture du 3 décembre 2026) ══
   La réservation MTN n'avait pas de délai, et rien n'empêchait de quitter la
   vente ou d'encaisser pendant « Vérification… » : une réponse tardive
   posait sa part dans la vente suivante, ou checkout écrivait la vente
   quittée. Une vente quittée par la navigation gardait ses références. */
{
  const RMTN = sansCommentaires('src/shared/reference-mtn.ts');
  const tard = new Promise<string>((ok) => setTimeout(() => ok('tard'), 200));
  const prompte = Promise.resolve('prompte');
  dit('VI.1 la reservation attend cinq secondes au plus : passe le delai, le mot seul (rien ne se pose plus tard)', ['sinon', 'prompte', 5000, true],
    [await auPlus(tard, 20, 'sinon'), await auPlus(prompte, 1000, 'sinon'), DELAI_DE_LA_RESERVATION_MS,
      /return auPlus\(appelle\('reserve_la_reference_mtn', \{[^}]*\}\), delaiMs, \{ ok: false, raison: 'serveur', erreur: 'le serveur n’a pas répondu à temps', delai: true \}\);/.test(RMTN)]);
  dit('VI.2 ... sans reponse a temps, le serveur a pu la reserver : elle se rendra si la vente est abandonnee ; hors ligne, non', [true, true, false, false],
    [peutEtreReservee({ ok: false, raison: 'serveur', erreur: 'x', delai: true }), peutEtreReservee({ ok: true, deja: false, ref: '12345678' } as Any),
      peutEtreReservee({ ok: false, raison: 'hors-ligne' }), peutEtreReservee({ ok: false, raison: 'serveur', erreur: 'x' })]);
  dit('VI.3 la Caisse : une reponse arrivee apres que la vente a change ne pose rien et rend sa reference', [true, true, true, true],
    [/const v = await reserveLaReference\(\{[^}]*\}\); if \(generation\.current !== gen\) \{ if \(peutEtreReservee\(v\)\) void libereLaReference\(versementId\); return null; \} if \(peutEtreReservee\(v\)\) reservees\.current\.add\(versementId\);/.test(CAISSE),
      /if \(!m \|\| generation\.current !== gen\) return; trace = \{ momo: m \};/.test(CAISSE),
      /const gen = generation\.current; if \(!mndPay\) setEncaisseEnCours\(true\);/.test(CAISSE) && /const verdict = await relisEtJugeLaVente\(\); if \(generation\.current !== gen\) return;/.test(CAISSE),
      /if \(!m \|\| generation\.current !== gen\) return; traceDuReste = \{ momo: m \};/.test(CAISSE)]);
  dit('VI.4 ... quitter la vente ou passer au ticket suivant change la generation', true,
    /const ticketSuivant = \(\) => \{ generation\.current \+= 1;/.test(CAISSE) && /const quitteLaVente = \(\) => \{[^]*?ticketSuivant\(\);/.test(CAISSE));
  dit('VI.5 ... pendant Verification, ni Retour, ni Revenir a la caisse, ni Encaisser, ni les tuiles, ni Ajouter', [true, true, true, true, true, true],
    /* Une demande MTN ou KkiaPay en vol (V2) retient aussi Retour et Revenir ; le ticket verrouillé éteint les tuiles. */
    [/disabled=\{occupe \|\| demandeEnVol\} onClick=\{\(\) => \{ quitteLaVente\(\); rentre\(\); \}\}/.test(CAISSE) && /disabled=\{occupe \|\| demandeEnVol\} onClick=\{\(\) => \{ quitteLaVente\(\); setRetour\(null\); \}\}/.test(CAISSE),
      /\|\| partsDebordent \|\| occupe \|\|/.test(CAISSE) && /\|\| \(pay !== MND && !optionServeur && partsDebordent\) \|\| occupe \|\|/.test(CAISSE),
      /if \(!mndPay && prouveEnCours\) return;/.test(CAISSE) && /if \(!partPossible \|\| occupe \|\| submitting\.current\) return;/.test(CAISSE),
      /const occupe = prouveEnCours \|\| encaisseEnCours;/.test(CAISSE) && /occupe=\{occupe \|\| verrou\}/.test(CAISSE),
      /disabled=\{p\.occupe\} onClick=\{\(\) => p\.onTuile\(t\.id\)\}/.test(BLOC) && /disabled=\{!!o\.grise \|\| !o\.onChoisir \|\| p\.occupe\}/.test(BLOC),
      /disabled=\{!p\.plusieursFois\.peut \|\| p\.plusieursFois\.enCours \|\| p\.occupe\}/.test(BLOC)]);
  dit('VI.6 la vente quittee par la navigation ou l onglet ferme rend ses references, et plus rien ne s ecrit apres', [true, true],
    [/window\.addEventListener\('pagehide', quandLaPageSeFerme\); return \(\) => \{ window\.removeEventListener\('pagehide', quandLaPageSeFerme\); generation\.current \+= 1; rendsLesReferences\(false\); \};/.test(CAISSE),
      /const quandLaPageSeFerme = \(e: PageTransitionEvent\) => \{ if \(!e\.persisted\) rendsLesReferences\(true\); \};/.test(CAISSE)
        && /const rendsLesReferences = \(enFermant: boolean\) => \{ for \(const id of reservees\.current\) void libereLaReference\(id\); reservees\.current\.clear\(\); for \(const \[id, f\] of reserveesDuCredit\.current\) \{ if \(enVol\.current\.has\(id\)\) continue; if \(enFermant\) libereLaReferenceDuCreditEnFermant\(f, id\); else void libereLaReferenceDuCredit\(f, id\); \} reserveesDuCredit\.current\.clear\(\); \};/.test(CAISSE)]);
  /* Vague C (17 décembre 2026) : la référence d'un crédit réservée et pas écrite se rend aussi, au retour comme à la page quittée.
     Contre-relecture (18 décembre, M1) : une écriture en vol garde la sienne ; la page qui se ferme part en keepalive (M2). */
  dit('VI.6b [vague C] la vente quittee rend aussi les references d un credit (sauf une ecriture en vol) ; la note de la capture tombe avec elle', true,
    /for \(const id of reservees\.current\) void libereLaReference\(id\); reservees\.current\.clear\(\); for \(const \[id, f\] of reserveesDuCredit\.current\) if \(!enVol\.current\.has\(id\)\) void libereLaReferenceDuCredit\(f, id\); reserveesDuCredit\.current\.clear\(\); setCaptureLue\(null\); idDeLaPart\.current = '';/.test(CAISSE));
}

/* ══ VII. LES QUATRE MINEURS DE LA RELECTURE ═════════════════════════════════ */
{
  const iEsp = CAISSE.indexOf('const ajouteLaPartEnEspeces = () => {');
  const corpsEsp = CAISSE.slice(iEsp, CAISSE.indexOf('const ajouteLaPart = async', iEsp));
  dit('VII.1 apres sa part en especes, aucune tuile ne reste allumee (mineur 6)', [true, true], [/setPay\(''\);/.test(corpsEsp), /setTuileVue\(null\);/.test(corpsEsp)]);
  dit('VII.2 la ligne des frais de carte porte le taux du terminal, jamais celui du reste (mineur 7)', [true, false],
    [/ligneDesFraisDeCarte\(totalFrais, `il-frais-\$\{uid\(\)\}`, tauxDe\(settings\.frais, 'carteTerminalPct'\)\)/.test(CAISSE), /fraisDuPaiement\?\.tauxPct \?\? tauxDe/.test(CAISSE)]);
  dit('VII.3 FedaPay touche apres Tap & Go ramene le panneau a MTN (mineur 9)', true, /moyenDeDepart=\{tapGoChoisi \? 'tapgo' : 'mtn'\}/.test(CAISSE));
  /* Mineur 8, joué : les références KkiaPay des parts, nettoyées, sans les vides. */
  const r = refsKkiapayDesParts([
    { trace: { kkiapay: { ref: ' AB12 CD34 ' } } }, { trace: { momo: { ref: '84712203', lue: 'tapee', aPointer: false } } }, {}, { trace: { kkiapay: { ref: '' } } },
  ] as Any);
  dit('VII.4 les paiements KkiaPay deja portes par les parts (mineur 8), nettoyes, sans MTN ni vide', ['AB12CD34'], [...r]);
  dit('VII.5 ... la vente les passe au pre-controle KkiaPay, qui refuse en nommant une autre part de ce paiement', [true, true, true],
    [/dejaDansLePaiement=\{refsKkiapayDuPaiement\}/.test(CAISSE), /refsDejaPrises\(pieces, \[\.\.\.\(dejaDansLePaiement \?\? \[\]\), \.\.\.reservees, \.\.\.prisParUnCredit\.keys\(\)\]\)/.test(TRACE),
      /'une autre part de ce paiement'/.test(TRACE)]);
}

/* ══ III bis. LA RÉSERVATION, JOUÉE DANS LA BASE (PGlite, 0281) ══════════════
   La vente telle qu'elle réserve : l'identifiant du versement tiré d'avance,
   la pièce réservée du ticket (pas encore en base), le refus lu et nommé.
   Sans BANC_PGLITE, cette partie SAUTE, et le banc le dit. */
async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
/* PGlite se croit dans un navigateur quand `window` existe (la cale du
   banc) : on la lui cache le temps qu'elle démarre. */
const laFenetre = (globalThis as Any).window;
delete (globalThis as Any).window;
const PGlite = await laBase();
if (!PGlite) {
  (globalThis as Any).window = laFenetre;
  console.log('SAUTE la reservation jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  /* La maison minimale de verifie-elle-l-a-deja-envoye (auth, l'équipe, les pièces), puis 0281. */
  const base = new PGlite();
  await base.exec('select 1');
  (globalThis as Any).window = laFenetre;
  await base.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                             (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated, service_role;
    create table public.staff (user_id uuid primary key, role text not null default 'maitre');
    create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
      select exists (select 1 from public.staff where user_id = auth.uid()); $$;
    create or replace function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$
      select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')); $$;
    create or replace function public.porte_du_serveur() returns boolean language plpgsql stable security invoker set search_path = public, pg_temp as $$
    declare v_claims jsonb;
    begin
      begin v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
      exception when others then return false; end;
      return v_claims is null or coalesce(v_claims ->> 'role', '') = 'service_role';
    end $$;
    revoke all on function public.porte_du_serveur() from public, anon, authenticated;
    create table public.branches (id text primary key, data jsonb);
    create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
    create table public.collectes_mtn (
      reference uuid primary key, genre text not null, origine text not null, rdv_id text, piece_id text, branch_id text,
      msisdn text not null, montant_xof integer not null, reste_xof integer not null default 0, pourboire_xof integer not null default 0,
      frais_ajoutes_xof integer not null default 0, etat text not null default 'demande', demande_par text not null,
      demande_le timestamptz not null default now(), transaction_mtn text);
    insert into public.branches values ('b1', '{}');
    insert into public.staff values ('00000000-0000-0000-0000-0000000000b2', 'maitre'), ('00000000-0000-0000-0000-0000000000c3', 'maitre');
  `);
  let erreur: string | null = null;
  try { await base.exec(readFileSync('supabase/migrations/0281_les_references_mtn.sql', 'utf8')); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('P0 la migration 0281 passe', null, erreur);
  if (!erreur) {
    const q = async (sql: string, p: unknown[] = []) => (await base.query(sql, p)).rows as Any[];
    const comme = async (sub: string) => {
      await q('reset role');
      await q("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role: 'authenticated', sub })]);
      await q("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
      await q('set role authenticated');
    };
    const CAISSIERE_1 = '00000000-0000-0000-0000-0000000000b2';
    const CAISSIERE_2 = '00000000-0000-0000-0000-0000000000c3';
    /* Ce que fait la vente : avantDeReserver, puis la base, puis apresLaReservation. */
    const encaisse = async (brouillon: Any, versementId: string, ticketId: string) => {
      const issue = avantDeReserver(brouillon, { pieces: [], sauf: versementId, horsLigne: false, nomDe: (p) => nomDeLaPieceQuiPorte(p, ticketId) ?? '' });
      if (issue.k !== 'reserver') return issue;
      const r = (await q('select public.reserve_la_reference_mtn($1, $2, $3, $4, $5) as r', [issue.ref, versementId, ticketId, issue.lue, 'b1']))[0].r;
      return apresLaReservation(brouillon, verdictDuServeur(r), (id) => nomDeLaPieceQuiPorte({ pieceId: id }, ticketId));
    };
    const capture = brouillonDuMtnNote({ ref: '84 712 203', mot: '', refDeLaCapture: '84712203' });
    await comme(CAISSIERE_1);
    const p1 = await encaisse(capture, 'ip-reste-1', 'inv-ticket-1');
    dit('P1 une vente de la premiere caissiere : la reference se reserve pour l identifiant tire d avance, la trace est prouvee', { k: 'ecrire', trace: { ref: '84712203', lue: 'capture', aPointer: false } }, p1);
    dit('P2 ... rejouee (le reseau a coupe) pour le meme versement : la meme reponse, jamais un refus', p1, await encaisse(capture, 'ip-reste-1', 'inv-ticket-1'));
    await comme(CAISSIERE_2);
    const p3 = await encaisse(brouillonDuMtnNote({ ref: '847-122-03', mot: '' }), 'ip-reste-2', 'inv-ticket-2');
    dit('P3 la meme capture a une autre vente : ecrite quand meme, la reference a cote, marquee prise, a pointer ce soir (27 dec. 2026)', ['ecrire', 'prise', true],
      [p3.k, (p3 as Any).trace?.refusee, (p3 as Any).trace?.aPointer === true]);
    await comme(CAISSIERE_1);
    const lib = (await q('select public.libere_la_reference_mtn($1) as r', ['ip-reste-1']))[0].r;
    dit('P4 la vente de la premiere caissiere abandonnee : sa reference se libere', true, verdictDuServeur(lib).ok);
    await comme(CAISSIERE_2);
    dit('P5 ... et l autre vente la reserve alors', 'ecrire', (await encaisse(brouillonDuMtnNote({ ref: '84712203', mot: '' }), 'ip-reste-2', 'inv-ticket-2')).k);
    await q('reset role');
  }
  await base.close();
}

console.log(`\n${ko ? `${ko} ECHEC(S) sur ${n}` : `${n}/${n} epreuves : le paiement.`}`);
/* PGlite remet le code de sortie à zéro en s'arrêtant : le lanceur relit celui-ci. */
(globalThis as Any).__echecsDuPaiement = ko;
