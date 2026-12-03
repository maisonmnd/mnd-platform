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
import { MOYEN_CARTE_KKIAPAY, PAS_CHEZ_MTN, autresMoyens, fraisKkiapayXof, leChoixDuMoyen, type ContexteDuChoix } from '../src/shared/choix-du-moyen-pur';
import { CAISSE_MTN_COLLECTION, fraisAjoutesMtn } from '../src/shared/collecte-mtn-pur';
import { CAISSE_MND_PAY, fraisPour } from '../src/shared/mnd-pay-pur';
import { CAISSE_EN_LIGNE as CAISSE_KKIAPAY_EN_LIGNE } from '../src/shared/regler-la-seance-pur';
import { MOYEN_REPRISE } from '../src/shared/caisses-des-caissiers-pur';
import { fraisDeCarteXof } from '../src/shared/frais-de-carte-pur';
import { fmtMoney } from '../src/shared/currency';
import type { Cashbox } from '../src/shared/finance';
import {
  COMPTES_MTN, EN_ATTENTE_D3, TUILES_VUES, UN_AUTRE_MOYEN, autresDuComptoir, caisseDeLaPart, fraisDuMoyen, methodeDeLaTuile, moyenDeLOption, optionsDeLaVoie,
  partNeuve, peutOffrirLesFrais, tuileDuMoyenEcrit, tuilesOffertes, type MoyenDesFrais, type PartDuPaiement, type TuileEnc,
} from '../src/shared/le-paiement-pur';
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
dit('I.4 la fenetre importe la regle commune', true, /from '\.\.\/\.\.\/\.\.\/\.\.\/shared\/le-paiement-pur'/.test(ACTIONS));
dit('I.5 la fenetre ne redefinit ni les tuiles ni la part', [false, false, false, false],
  [/type TuileEnc =/.test(ACTIONS), /const TUILES_VUES/.test(ACTIONS), /type PartEnc\b/.test(ACTIONS), /function methodeDeLaTuile/.test(ACTIONS)]);
dit('I.6 la caisse d une part de la fenetre passe par la regle, avec son etat', true,
  /const caisseDeLaPart = \(pt: PartDuPaiement\): CaisseDeLaPart => laCaisseDeLaPart\(pt, \{ methods, eligibleBoxes, branchBoxes, branchId: branch\.id, fxOn, dateDuRdv: appt\.date, aujourdhui: todayISO\(\), staffId: maFiche\?\.id, estDirection, \}\);/.test(ACTIONS));

/* ══ II. LA RÈGLE NEUVE (M01, M02, M03, M06, M10) ════════════════════════ */

dit('II.1 six tuiles quand son compte porte un avoir, dans l ordre (M01)', ['especes', 'mobile', 'carte', 'cheque', 'avoir', 'autre'],
  tuilesOffertes({ avoirXof: 15_000, enDevise: false }).map((t) => t.id));
dit('II.2 sans avoir, pas de tuile Avoir ; en devise, pas de Mobile money', [['especes', 'mobile', 'carte', 'cheque', 'autre'], ['especes', 'carte', 'cheque', 'avoir', 'autre']],
  [tuilesOffertes({ avoirXof: 0, enDevise: false }).map((t) => t.id), tuilesOffertes({ avoirXof: 1, enDevise: true }).map((t) => t.id)]);

const LISTE = ['MTN MoMo', 'Moov', 'Celtis', 'Wave', 'Espèces', 'Carte', 'Virement bancaire', 'PayPal', 'Chèque', 'Lien WhatsApp', 'Western Union', 'MoMo Privé', 'KkiaPay'];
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
const vente = (o: Partial<ContexteDuChoix> = {}) => leChoixDuMoyen({ voie: 'mobile', telephone: MTN_TEL, montantXof: 25_000, sante: SANTE, tapGoOuvert: true, railsDuServeur: false, sansFedaPay: true, ...o });
const fenetre = (o: Partial<ContexteDuChoix> = {}) => leChoixDuMoyen({ voie: 'mobile', telephone: MTN_TEL, montantXof: 25_000, sante: SANTE, tapGoOuvert: true, kkiapay: { ouvert: true }, ...o });
dit('II.11 la vente : ni Payer par MTN, ni KkiaPay au Trone, ni FedaPay ; Elle l a deja envoye a un toucher, jamais propose (1.2)', [['momopay'], null, true, ['momopay']],
  [vente().ordre.map((l) => l.rail), vente().rail, /Le Trône ne choisit rien d’office ici : touchez « Elle l’a déjà envoyé »/.test(vente().pourquoi), autresMoyens(vente())]);
dit('II.12 la vente, la carte : le TPE KkiaPay propose, le terminal ensuite, pas de QR', [['tpeKkiapay', 'terminal'], 'tpeKkiapay'],
  [vente({ voie: 'carte' }).ordre.map((l) => l.rail), vente({ voie: 'carte' }).rail]);
dit('II.13 Elle l a deja envoye jamais propose, meme MTN, KkiaPay et FedaPay muets', [null, null, null],
  [fenetre({ sante: { mtn: { ouvert: true, repond: false }, fedapay: { ouvert: true, repond: false } }, kkiapay: { ouvert: false } }).rail,
    fenetre({ telephone: MOOV_TEL, sante: { mtn: OKS, fedapay: { ouvert: false, repond: true } }, kkiapay: { ouvert: false } }).rail,
    vente({ sante: { mtn: { ouvert: true, repond: false }, fedapay: { ouvert: true, repond: false } } }).rail]);
const moovF = fenetre({ telephone: MOOV_TEL });
dit('II.14 un numero Moov (M02) : KkiaPay en tete, Elle l a deja envoye, puis MTN grise avec sa raison', [['kkiapay', 'momopay', 'fedapay', 'tapgo', 'mtn'], 'kkiapay', { rail: 'mtn', hors: PAS_CHEZ_MTN, grise: true }],
  [moovF.ordre.map((l) => l.rail), moovF.rail, moovF.ordre.at(-1)]);
dit('II.15 un MTN grise ne se dit jamais en panne pour un numero Moov', [undefined, false],
  [fenetre({ telephone: MOOV_TEL, sante: { mtn: { ouvert: true, repond: false, pourquoi: 'MTN ne répond pas' }, fedapay: OKS } }).panne,
    autresMoyens(moovF).includes('mtn')]);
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
dit('II.25 offrir les frais : la direction seule, au terminal, FedaPay et Tap & Go ; jamais KkiaPay ; MTN pas dans ce lot', [true, true, true, false, false, false, false],
  [peutOffrirLesFrais(true, 'terminal'), peutOffrirLesFrais(true, 'fedapay'), peutOffrirLesFrais(true, 'tapgo'), peutOffrirLesFrais(false, 'terminal'), peutOffrirLesFrais(false, 'fedapay'),
    peutOffrirLesFrais(true, 'kkiapay'), peutOffrirLesFrais(true, 'mtn')]);
const MND = sansCommentaires('src/apps/trone/routes/vente/MndPay.tsx');
const LIEN = sansCommentaires('src/apps/trone/routes/vente/LienMndPay.tsx');
dit('II.26 la case Offrir les frais de FedaPay (panneau et lien) passe a la direction seule (D7)', [true, true],
  [/const peutOffrir = useSaitLesFraisOfferts\(true\) && peutOffrirLesFrais\(estDirection, 'fedapay'\);/.test(MND), /const peutOffrir = useSaitLesFraisOfferts\(mndPayOuvert\(settings\.mndPay\)\) && peutOffrirLesFrais\(estDirection, 'fedapay'\);/.test(LIEN)]);
dit('II.27 la case sansFrais de la fenetre : la direction seule', true,
  /\{peutOffrirLesFrais\(estDirection, 'terminal'\) && \( <input type="checkbox" checked=\{!p\.sansFrais\}/.test(ACTIONS));

console.log(`\n${ko ? `${ko} ECHEC(S) sur ${n}` : `${n}/${n} epreuves : le paiement.`}`);
