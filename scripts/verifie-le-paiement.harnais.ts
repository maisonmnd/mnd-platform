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
import { MOYEN_CARTE_KKIAPAY } from '../src/shared/choix-du-moyen-pur';
import { CAISSE_MTN_COLLECTION } from '../src/shared/collecte-mtn-pur';
import { CAISSE_MND_PAY } from '../src/shared/mnd-pay-pur';
import { CAISSE_EN_LIGNE as CAISSE_KKIAPAY_EN_LIGNE } from '../src/shared/regler-la-seance-pur';
import type { Cashbox } from '../src/shared/finance';
import {
  TUILES_VUES, caisseDeLaPart, methodeDeLaTuile, partNeuve, type PartDuPaiement, type TuileEnc,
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

console.log(`\n${ko ? `${ko} ECHEC(S) sur ${n}` : `${n}/${n} epreuves : le paiement.`}`);
