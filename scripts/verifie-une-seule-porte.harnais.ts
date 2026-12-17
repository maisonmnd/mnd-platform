/* UNE SEULE PORTE POUR POSER L'ARGENT SUR UNE PIÈCE, ÉPROUVÉE —
   `node scripts/verifie-une-seule-porte.mjs [--prouve]` (1er décembre 2026,
   audit du Trône A6, validé par Yéman).

   ① LE PARTAGE, en règle pure (shared/une-seule-porte-pur) : le reste
      d'abord, le merci CHOISI, le reste « à rapprocher », l'argent court
      posé en partie ;
   ② UNE TRANSACTION NE SE COMPTE QU'UNE FOIS au registre des
      encaissements (receipts.ts) : le TPE, ses deux références, le foyer, le
      rendez-vous réglé d'avance ; l'argent à rapprocher se montre, hors du
      chiffre d'affaires ; un paiement sans maison se montre une fois ;
   ③ LA PORTE DE LA BASE (0266), JOUÉE dans PGlite quand BANC_PGLITE le
      permet, cas par cas CONTRE LE MODÈLE EN MÉMOIRE que les autres bancs
      utilisent : mêmes réponses, mêmes lignes ; le reste et le partage sur
      des centaines de pièces tirées au hasard ; la porte fermée à l'équipe ;
      puis 0297 (M1, 16 décembre 2026) : le merci payé en ligne posé au jour
      et dans la caisse de son versement, que la caisse du jour et la
      clôture du soir comptent ce jour-là, une fois ;
      le tout sous la garde des versements (0295) posée par-dessus, comme
      en base ;
   ④ LES VRAIES FONCTIONS `regler-la-seance` et `kkiapay-webhook`, rejouées
      contre une base simulée : le comptoir qui encaisse pendant qu'elle
      paie, le merci deviné, le rendez-vous qui bouge, le filet qui attend la
      page, le foyer, la Gamme, le paiement court du filet de KkiaPay ;
   ⑤ LE CÂBLAGE, lu dans les fichiers (le verrou, la version, la page qui dit
      son merci, MTN et FedaPay restés sur leur chemin).
   Les textes viennent du lanceur (PORTE_TEXTES), avec la panne posée en
   mémoire sous `--prouve`. Sortie ASCII : la console de Windows. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { partageALaPiece, transactionsPortees, aRapprocherDuRegistre, avantDeRouvrir, finDeLAttente, ATTENTE_APRES_KKIAPAY_MS, merciDesTransactions, gardeDeLOuverture } from '../src/shared/une-seule-porte-pur';
import { resteDeLaPiece, jetonDe, type PieceLue } from '../src/shared/regler-la-seance-pur';
import { buildReceipts, EST_ACTIVITE, type Receipt } from '../src/shared/receipts';
import { recuDuRegistre } from '../src/shared/tpe-kkiapay-pur';
import { revenuPartageDuMois } from '../src/shared/foyer';
import { estKkiaPayDuServeur } from '../src/shared/caisse-du-soir-pur';
import { verseSurLaPiece as verseEnMemoire, rangeAuRegistre as rangeEnMemoire, rpcDeLaPorte, type BaseSimulee } from './une-seule-porte.modele';
import { versementPourLaPorte, versementMtn, traceMtn, issueDeLaPorte } from '../src/shared/collecte-mtn-pur';
import { pourboiresDesPieces } from '../src/shared/caisse-du-jour-pur';
import { clotureDuJour } from '../src/shared/cloture-du-jour-pur';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEXTES: Record<string, string> = JSON.parse(readFileSync(process.env.PORTE_TEXTES as string, 'utf8'));
const lis = (f: string): string => {
  const t = TEXTES[f];
  if (t === undefined) throw new Error(`texte absent du lanceur : ${f}`);
  return t.replace(/\r\n/g, '\n');
};
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
/** Un JSON aux clés rangées : la base rend ses objets dans son ordre à elle. */
const range = (v: unknown): unknown => (Array.isArray(v) ? v.map(range)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, range((v as Any)[k])])) : v);

/* ══ ① LE PARTAGE ══════════════════════════════════════════════════════ */
const P = (m: unknown, r: unknown, c: unknown) => partageALaPiece({ montantXof: m, resteXof: r, pourboireChoisiXof: c });
const pa = (versementXof: number, pourboireXof: number, aRapprocherXof: number, raison: string) => ({ versementXof, pourboireXof, aRapprocherXof, raison });
dit('P1 le reste juste : soldee, sans merci', pa(12000, 0, 0, 'solde'), P(12000, 12000, 0));
dit('P2 le merci choisi sur la page reste un merci', pa(12000, 1000, 0, 'solde'), P(13000, 12000, 1000));
dit('P3 au-dela du merci choisi : a rapprocher, jamais un merci de plus', pa(12000, 1000, 500, 'trop_percu'), P(13500, 12000, 1000));
dit('P4 sans merci dit, tout le surplus est a rapprocher', pa(12000, 0, 1000, 'trop_percu'), P(13000, 12000, 0));
dit('P5 le merci ne depasse jamais ce que l argent couvre au-dela du reste', pa(12000, 300, 0, 'solde'), P(12300, 12000, 1000));
dit('P6 un argent court se pose entier, sans merci (le reste d abord)', pa(8000, 0, 0, 'partiel'), P(8000, 12000, 1000));
dit('P7 le franc d arrondi s absorbe, comme partageDuPaiement', pa(12000, 0, 0, 'solde'), P(11999, 12000, 0));
dit('P8 une piece soldee ne prend rien : tout est a rapprocher', pa(0, 0, 5000, 'deja_reglee'), P(5000, 0, 1000));
dit('P9 le reste arrondi comme la page le montre (23 499,6 -> 23 500)', pa(23500, 0, 0, 'solde'), P(23500, 23499.6, 0));

/* ══ ② UNE TRANSACTION, UNE FOIS ═══════════════════════════════════════ */
{
  const portees = transactionsPortees({
    pieces: [
      { id: 'fa', payments: [{ id: 'kkia-txF-fa' }, { id: 'esp' }] },
      { id: 'f1', payments: [{ id: 'kkia-tx1' }, { id: 'c1', trace: { kkiapay: { ref: 'rcp_7757889838121264' } } }, { id: 'c2', trace: { kkiapay: { ref: '88123456', repondSous: 'rcp_88123456' } } }] },
    ],
    rdvs: [{ payments: [{ id: 'kkia-txR' }, { id: 'kkia-txM', invoiceId: 'f9' }] }],
  });
  dit('T1 portees : le foyer (sans sa piece), la piece, le TPE sous ses deux formes, le rendez-vous regle d avance ; jamais un versement en especes, ni le miroir d une piece sur le rendez-vous',
    [true, true, true, true, true, true, true, false, false, false],
    ['txF', 'tx1', '7757889838121264', 'rcp_7757889838121264', '88123456', 'rcp_88123456', 'txR', 'esp', 'tx2', 'txM'].map((x) => portees.has(x)));
  dit('T3 avant de rouvrir KkiaPay : reglee, en verification, ou la fenetre ; une lecture en panne ne rouvre rien (seconde relecture : « relire »)',
    ['reglee', 'en-verification', 'ouvrir', 'relire', 'relire', 'relire'],
    [avantDeRouvrir({ ok: true, page: { etat: 'reglee' } }), avantDeRouvrir({ ok: true, page: { etat: 'a-regler' }, enVerification: { montantXof: 12000 } }),
      avantDeRouvrir({ ok: true, page: { etat: 'a-regler' } }), avantDeRouvrir({ error: 'reseau' } as Any), avantDeRouvrir({ error: 'trop' } as Any), avantDeRouvrir({ ok: true } as Any)]);
  const t0 = 1_800_000_000_000;
  dit('T4 quatre-vingt-dix secondes apres une fenetre KkiaPay : rien ne se rouvre ; apres, ou sans fenetre, ou une horloge folle, rien ne retient',
    [90_000, t0 - 10_000 + 90_000, null, null, null, null, t0 + 90_000],
    [ATTENTE_APRES_KKIAPAY_MS, finDeLAttente(String(t0 - 10_000), t0), finDeLAttente(t0 - 91_000, t0), finDeLAttente(null, t0), finDeLAttente('abime', t0),
      finDeLAttente(t0 + 2 * 3600_000, t0), finDeLAttente(t0 + 20_000, t0)]);
  const merci = merciDesTransactions([
    { id: 'f1', reglementsEnLigne: [{ id: 'kkia-txA', transactionId: 'txA', pourboireXof: 1000 }, { id: 'kkia-txB', pourboireXof: 0 }] },
    { id: 'fb', reglementsEnLigne: [{ id: 'kkia-txF-fb', pourboireXof: 500 }] },
  ]);
  dit('T5 le merci que chaque transaction a deja donne, lu dans la trace (le foyer sous sa transaction)', [1000, undefined, 500], [merci.get('txA'), merci.get('txB'), merci.get('txF')]);
  /* Troisième relecture : le stockage fermé (navigation privée, navigateur intégré) ne rouvre pas le verrou. */
  const ferme = gardeDeLOuverture(() => ({ getItem: () => { throw new Error('ferme'); }, setItem: () => { throw new Error('ferme'); }, removeItem: () => { throw new Error('ferme'); } }));
  ferme.note('k', t0 - 5_000);
  const fermeLu = ferme.lis('k', t0);
  ferme.oublie('k');
  const absent = gardeDeLOuverture(() => { throw new Error('pas de window'); });
  absent.note('k', t0);
  const tenu = new Map<string, string>();
  const ouvert = gardeDeLOuverture(() => ({ getItem: (k) => tenu.get(k) ?? null, setItem: (k, v) => { tenu.set(k, v); }, removeItem: (k) => { tenu.delete(k); } }));
  ouvert.note('k', t0 - 30_000);
  const rechargee = gardeDeLOuverture(() => ({ getItem: (k) => tenu.get(k) ?? null, setItem: (k, v) => { tenu.set(k, v); }, removeItem: (k) => { tenu.delete(k); } }));
  dit('T6 le verrou de 90 s : stockage ferme, l onglet s en souvient ; stockage ouvert, un rechargement le retrouve ; oublie, il s ouvre',
    [t0 + 85_000, null, t0 + 90_000, t0 + 60_000, null],
    [fermeLu, ferme.lis('k', t0), absent.lis('k', t0), rechargee.lis('k', t0), (ouvert.oublie('k'), rechargee.lis('k', t0))]);
  dit('T2 le registre dit ce qui est a rapprocher, ou rien', [{ xof: 1000, raison: 'trop_percu' }, null, { xof: 100, raison: 'sous_paye' }],
    [aRapprocherDuRegistre({ aRapprocher: 'trop_percu', aRapprocherXof: 1000 }), aRapprocherDuRegistre({}), aRapprocherDuRegistre({ aRapprocher: 'sous_paye', aRapprocherXof: '100' })]);
}

const JOUR = '2026-12-01';
const AT = `${JOUR}T09:00:00.000Z`;
const piece = (id: string, payments: Any[], extra: Record<string, unknown> = {}): Any => ({
  id, branchId: 'b1', kind: 'facture', number: `MND-${id}`, date: JOUR, clientId: 'c1', clientName: 'Cliente', status: 'payée',
  lines: [{ id: 'l', label: 'Rituel', qty: 1, unitXof: 0, discountPct: 0 }], globalDiscountPct: 0, payments, theme: 'Aube', ...extra,
});
const enLigne = (id: string, amountXof: number, extra: Record<string, unknown> = {}): Any => ({ id, branchId: 'b1', provider: 'kkiapay', amountXof, feesXof: 0, status: 'success', at: AT, partnerId: '', ...extra });
const registre = (o: { invoices?: Any[]; online?: Any[]; appointments?: Any[]; credits?: Any[]; recoit?: boolean }): Receipt[] => buildReceipts({
  branchId: 'b1', invoices: o.invoices ?? [], online: o.online ?? [], appointments: o.appointments ?? [], credits: o.credits ?? [],
  formation: [], abonnements: [], nameOf: () => 'Cliente', apptLabel: () => 'Rituel', ...(o.recoit !== undefined ? { recoitLesSansMaison: o.recoit } : {}),
});
const lignes = (rs: Receipt[]) => rs.map((r) => [r.id, r.kind, r.amountXof]);
const somme = (rs: Receipt[]) => rs.reduce((s, r) => s + r.amountXof, 0);
const activite = (rs: Receipt[]) => rs.filter((r) => EST_ACTIVITE[r.kind]).reduce((s, r) => s + r.amountXof, 0);
{
  const tpe = registre({
    invoices: [piece('f1', [{ id: 'v1', date: JOUR, amountXof: 10000, method: 'Carte · KkiaPay', cashbox: 'KkiaPay', trace: { kkiapay: { ref: '77578901' } } }])],
    online: [enLigne('77578901', 10000, { origine: 'tpe' })],
  });
  dit('R1 un paiement au TPE range sur sa piece ne se compte qu une fois (avant : deux)', [['r-inv-f1-v1', 'facture', 10000]], lignes(tpe));
  const rcp = registre({
    invoices: [piece('f1', [{ id: 'v1', date: JOUR, amountXof: 100, method: 'Carte · KkiaPay', cashbox: 'KkiaPay', trace: { kkiapay: { ref: 'rcp_7757889838121264' } } }])],
    online: [enLigne('7757889838121264', 100, { branchId: '' })], recoit: true,
  });
  dit('R2 ... meme quand KkiaPay l annonce sous l autre forme (rcp_) et sans maison', [['r-inv-f1-v1', 'facture', 100]], lignes(rcp));
  const foyer = registre({
    invoices: [piece('fa', [{ id: 'kkia-txF-fa', date: JOUR, amountXof: 7000, method: 'KkiaPay', cashbox: 'KkiaPay' }]),
      piece('fb', [{ id: 'kkia-txF-fb', date: JOUR, amountXof: 5000, method: 'KkiaPay', cashbox: 'KkiaPay' }], { tipXof: 1000 })],
    online: [enLigne('txF', 13000, { partnerId: 'reg-foyer-abc' })],
  });
  dit('R3 le foyer : chaque piece sa part, le merci a part, la transaction une fois (avant : 13 000 de plus)', [13000, 0],
    [somme(foyer), foyer.filter((r) => r.id.startsWith('r-pay-')).length]);
  const avance = registre({
    appointments: [{ id: 'r1', branchId: 'b1', clientId: 'c1', date: JOUR, payments: [{ id: 'kkia-txR', amountXof: 12000, date: JOUR, method: 'KkiaPay', cashbox: 'KkiaPay' }] }],
    online: [enLigne('txR', 12000, { partnerId: 'reg-r1' })],
  });
  dit('R4 le rendez-vous regle d avance : par son versement, une fois (avant : deux)', [['r-rdv-kkia-txR', 'rituel', 12000]], lignes(avance));
  const trop = registre({
    invoices: [piece('f2', [{ id: 'kkia-txT', date: JOUR, amountXof: 12000, method: 'KkiaPay', cashbox: 'KkiaPay' }])],
    online: [enLigne('txT', 13000, { partnerId: 'reg-r2', aRapprocher: 'trop_percu', aRapprocherXof: 1000 })],
  });
  dit('R5 un trop-percu : la piece compte son reste, les 1 000 se montrent « a rapprocher », hors du chiffre d affaires',
    [[['r-inv-f2-kkia-txT', 'facture', 12000], ['r-rap-txT', 'a-rapprocher', 1000]], 13000, 12000, 'À rapprocher : trop-perçu en ligne'],
    [lignes(trop), somme(trop), activite(trop), trop.find((r) => r.id === 'r-rap-txT')?.label]);
  const court = registre({
    appointments: [{ id: 'a1', branchId: 'b1', clientId: 'c1', clientName: 'Cliente', date: JOUR, depositXof: 25000, depositConfirmed: true, depositConfirmedAt: JOUR }],
    online: [enLigne('txS', 100, { cibleVisee: 'a1', aRapprocher: 'sous_paye', aRapprocherXof: 100, attenduXof: 25000 })],
  });
  dit('R6 un paiement plus court que son du : au registre « a rapprocher », sur sa cible, sans cacher l acompte recu au comptoir',
    [[['r-pay-txS', 'a-rapprocher', 100], ['r-dep-a1', 'acompte', 25000]], 'a1', 'À rapprocher : paiement plus court que le dû · Rituel'],
    [lignes(court), court[0]?.apptId, court[0]?.label]);
  const sans = (recoit?: boolean) => registre({ online: [enLigne('txN', 5000, { branchId: '' })], ...(recoit !== undefined ? { recoit } : {}) });
  dit('R7 un paiement au TPE sans maison : a la maison principale seule, « a rapprocher » ; ailleurs, et sans le dire, rien',
    [[['r-pay-txN', 'a-rapprocher', 5000]], 'À rapprocher : paiement au TPE KkiaPay, sur aucune pièce', [], []],
    [lignes(sans(true)), sans(true)[0]?.label, lignes(sans(false)), lignes(sans())]);
  const enAttente = registre({ online: [enLigne('txW', 12000, { partnerId: 'reg-r9' })] });
  dit('R8 une seance reglee en ligne pas encore posee : comme avant (acompte, a rapprocher)', [[['r-pay-txW', 'acompte', 12000]], 'Séance réglée en ligne, à rapprocher'],
    [lignes(enAttente), enAttente[0]?.label]);
  const carte = registre({
    online: [enLigne('txC', 30000, { partnerId: 'cc-x' })],
    credits: [{ id: 'cre-cc-x', branchId: 'b1', holderType: 'carte', holderId: 'cc-x', kind: 'depot', amountXof: 30000, date: AT, cashbox: 'KkiaPay', method: 'KkiaPay' }],
  });
  dit('R9 une carte cadeau : par son depot d avoir, comme avant', [['r-cre-cre-cc-x', 'avoir', 30000]], lignes(carte));
  const autre = registre({
    invoices: [piece('f3', [{ id: 'v3', date: JOUR, amountXof: 8000, method: 'KkiaPay', cashbox: 'KkiaPay', trace: { kkiapay: { ref: 'tpa-abc123' } } }])],
    online: [enLigne('tpa-abc123', 8000, { partnerId: 'tpa-abc123' })],
  });
  dit('R10 l autre montant d un TPE de poche range au comptoir : une fois (avant : deux)', [['r-inv-f3-v3', 'facture', 8000]], lignes(autre));
  dit('R11 l argent a rapprocher n est pas du chiffre d affaires', false, EST_ACTIVITE['a-rapprocher']);
  /* Les Portes du paiement, contre-relecture A1 (M2, m8) : une ligne que la relève a mise à part. */
  const miseAPart = registre({
    online: [enLigne('txF', 9000, { partnerId: 'dev-p1', releve: 'refusee', releveRaison: 'inconnue_de_kkiapay' }),
      enLigne('txG', 12000, { partnerId: 'cmd-o1', releve: 'ignoree', releveRaison: 'portee_ailleurs' })],
  });
  dit('R11b une ligne mise a part par la releve (KkiaPay ne la confirme pas, ou portee ailleurs) : a rapprocher, jamais un acompte',
    [[['r-pay-txF', 'a-rapprocher', 9000], ['r-pay-txG', 'a-rapprocher', 12000]],
      ['À rapprocher : mise à part par la relève (KkiaPay ne connaît pas cette transaction)', 'À rapprocher : mise à part par la relève (déjà portée par une autre pièce)']],
    [lignes(miseAPart), miseAPart.map((r) => r.label)]);
  dit('R12 le TPE de poche ne propose pas un paiement court d un rendez-vous comme son paiement ; un vrai paiement du TPE, si',
    [null, '77578901'], [recuDuRegistre({ id: 'txS', data: enLigne('txS', 100, { cibleVisee: 'a1', aRapprocher: 'sous_paye' }) }), recuDuRegistre({ id: '77578901', branch_id: 'b1', data: enLigne('77578901', 10000) })?.ref]);
  /* La relecture d'A6 (1er décembre 2026). */
  const miroir = { id: 'R1', branchId: 'b1', date: JOUR, clientId: 'c1', payments: [{ id: 'kkia-T1', amountXof: 30000, date: JOUR, method: 'KkiaPay', cashbox: 'KkiaPay', invoiceId: 'P1' }] };
  const perdue = registre({ invoices: [piece('P1', [{ id: 'cash1', amountXof: 30000, method: 'Espèces', date: JOUR, cashbox: 'Caisse' }])], online: [enLigne('T1', 30000, { partnerId: 'reg-R1' })], appointments: [miroir] });
  const effacee = registre({ online: [enLigne('T1', 30000, { partnerId: 'reg-R1' })], appointments: [miroir] });
  dit('R13 la piece a perdu son versement en ligne (reecrite, ou effacee) : le miroir du rendez-vous ne cache pas les 30 000 recus',
    [60000, 30000], [somme(perdue), somme(effacee)]);
  const courtRange = registre({
    invoices: [piece('P2', [{ id: 'v1', amountXof: 10000, method: 'Carte', date: JOUR, cashbox: 'KkiaPay', trace: { kkiapay: { ref: 'T2' } } }])],
    online: [enLigne('T2', 10000, { cibleVisee: 'R2', attenduXof: 25000, aRapprocher: 'sous_paye', aRapprocherXof: 10000 })],
  });
  const annuleePuisPosee = registre({
    appointments: [{ id: 'R3', branchId: 'b1', date: JOUR, clientId: 'c3', payments: [{ id: 'kkia-T3', amountXof: 20000, date: JOUR, method: 'KkiaPay', cashbox: 'KkiaPay' }] }],
    online: [enLigne('T3', 20000, { partnerId: 'reg-R3', aRapprocher: 'piece_annulee', aRapprocherXof: 20000 })],
  });
  dit('R14 un paiement court range ensuite sur une piece, une entree « annulee » restee apres la pose : jamais plus que ce que la transaction n a pas deja porte',
    [10000, 20000], [somme(courtRange), somme(annuleePuisPosee)]);
  const duMois = [{ id: 'a', kind: 'facture', date: JOUR, amountXof: 12000 }, { id: 'b', kind: 'a-rapprocher', date: JOUR, amountXof: 1000 }, { id: 'c', kind: 'pourboire', date: JOUR, amountXof: 500 }] as Any[];
  dit('R15 le Partage ne se partage pas l argent a rapprocher', 12000, revenuPartageDuMois(duMois, JOUR.slice(0, 7)));
  dit('R16 au pointage du soir, la part a rapprocher d une transaction relue au serveur se pointe seule', true,
    estKkiaPayDuServeur({ id: 'r-rap-T9', method: 'KkiaPay · Mobile Money', cashbox: 'KkiaPay' }));
  /* La seconde relecture d'A6 (1er décembre 2026). */
  const merciRendu = registre({
    invoices: [piece('P4', [{ id: 'kkia-T4', amountXof: 12000, date: JOUR, method: 'KkiaPay', cashbox: 'KkiaPay' }],
      { tipXof: 1000, reglementsEnLigne: [{ id: 'kkia-T4', transactionId: 'T4', montantXof: 12000, pourboireXof: 1000 }] })],
    online: [enLigne('T4', 13000, { partnerId: 'reg-R4', aRapprocher: 'trop_percu', aRapprocherXof: 1000 })],
  });
  dit('R17 le merci rendu apres coup, la ligne du registre relue avant : la caisse ne compte pas les 1 000 deux fois (merci et a rapprocher)',
    [13000, [['r-inv-P4-kkia-T4', 'facture', 12000], ['r-tip-P4', 'pourboire', 1000]]], [somme(merciRendu), lignes(merciRendu)]);
  const rienNePorte = registre({
    appointments: [{ id: 'R5', branchId: 'b1', clientId: 'c1', clientName: 'Cliente', date: JOUR }],
    online: [enLigne('T5', 13000, { partnerId: 'reg-R5', aRapprocher: 'trop_percu', aRapprocherXof: 1000 })],
  });
  dit('R18 un trop-percu range, puis l ecriture du rendez-vous a echoue : l argent entier est « sur aucune piece », et la ligne le dit',
    [[['r-pay-T5', 'a-rapprocher', 13000]], 'À rapprocher : paiement en ligne, sur aucune pièce · Rituel'], [lignes(rienNePorte), rienNePorte[0]?.label]);
}

/* ══ ③ LA PORTE DE LA BASE, DANS PGLITE, CONTRE LE MODÈLE ═══════════════ */
const MIGRATION = lis('supabase/migrations/0266_une_seule_porte.sql');
/** M1 (16 décembre 2026) : la porte remplacée, qui pose le merci à son jour. Passe après 0266. */
const LE_MERCI = lis('supabase/migrations/0297_le_merci_a_son_jour.sql');
/* M1, LA GARDE DE 0297 (contre-relecture, M-1) : 0297 ne remplace la porte
   que si son corps en base est celui de 0266, ou déjà le sien. L'empreinte
   est le md5 de `prosrc` (le texte entre les `$$`), retours chariot ôtés. */
const corpsDeLaPorte = (t: string): string => {
  const i = t.indexOf('create or replace function public.verse_sur_la_piece(');
  if (i < 0) return '';
  const a = t.indexOf('as $$', i) + 5;
  return t.slice(a, t.indexOf('$$;', a));
};
const empreinte = (s: string): string => createHash('md5').update(s.replace(/\r/g, '')).digest('hex');
/** Les deux empreintes écrites dans la garde : celle de 0266, celle de 0297. */
const LA_GARDE: string[] = LE_MERCI.match(/v_empreinte not in \('([0-9a-f]{32})', '([0-9a-f]{32})'\)/)?.slice(1) ?? [];
/** 0297 telle que PGlite la joue : sa garde porte les empreintes des textes
    joués (une panne du corps de la porte change les deux, et le banc doit
    encore la voir à l'œuvre) ; C15 tient celles qui sont écrites. */
const LE_MERCI_JOUE = LA_GARDE.length === 2
  ? LE_MERCI.split(LA_GARDE[0]).join(empreinte(corpsDeLaPorte(MIGRATION))).split(LA_GARDE[1]).join(empreinte(corpsDeLaPorte(LE_MERCI)))
  : LE_MERCI;
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  -- Comme Supabase : toute fonction neuve du schéma public est donnée d'office aux trois rôles.
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.payments (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create trigger invoices_touch before update on public.invoices for each row execute function public.touch_updated_at();
  create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();
  create trigger appointments_touch before update on public.appointments for each row execute function public.touch_updated_at();
`;
const QUAND = '2026-12-01T10:00:00.000Z';
const ligneV = { date: JOUR, time: '11:00', method: 'KkiaPay', cashbox: 'KkiaPay', note: 'Réglé en ligne' };
const verse = (id: string, montantXof: number, o: Record<string, unknown> = {}): Any => ({
  id, montantXof, pourboireChoisiXof: 0, quand: QUAND, ligne: ligneV,
  trace: { transactionId: id.replace(/^kkia-/, ''), payeLe: QUAND, fraisXof: 0 }, defauts: { payment: 'KkiaPay', cashbox: 'KkiaPay' }, ...o,
});
const facture = (total: number, payments: Any[] = [], extra: Record<string, unknown> = {}): Any => ({
  kind: 'facture', status: 'envoyée', apptId: 'r1', number: 'MND-2026-0900', lines: [{ label: 'Rituel', qty: 1, unitXof: total, discountPct: 0 }], globalDiscountPct: 0, payments, ...extra,
});
const tx = (id: string, amountXof: number, extra: Record<string, unknown> = {}): Any => ({ id, provider: 'kkiapay', amountXof, status: 'success', partnerId: 'reg-r1', ...extra });

async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}

/* PGlite se croit dans un navigateur quand `window` existe (la bannière la
   pose pour les magasins du Trône) : on la retire le temps de la base. */
const fenetre = (globalThis as Any).window;
const docu = (globalThis as Any).document;
delete (globalThis as Any).window;
delete (globalThis as Any).document;
const PGlite = await laBase();
if (!PGlite) {
  console.log('SAUTE la porte jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const base = new PGlite();
  await base.exec(MAISON);
  let erreur: string | null = null;
  try { await base.exec(MIGRATION); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('B0 la migration passe, banc interieur compris', null, erreur);
  /* La garde des versements (0295, Portes, vague B, 16 decembre 2026) posee
     par-dessus, comme en base : la porte ne retire jamais un versement, elle
     la traverse sans rien changer ; tout ce qui suit (S1 a S20, contre le
     modele) se joue donc sous elle. */
  if (!erreur) {
    try { await base.exec(lis('supabase/migrations/0295_la_garde_des_versements.sql')); } catch (e) { erreur = String((e as Error)?.message ?? e); }
    const posee = erreur ? null : (await base.query("select count(*)::int as n from pg_trigger where tgname = 'garde_les_versements_du_serveur' and not tgisinternal")).rows[0] as Any;
    dit('B0b la garde des versements (0295) posee par-dessus la porte', [null, 1], [erreur, posee?.n ?? 0]);
  }
  if (!erreur) {
    try { await base.exec(LE_MERCI_JOUE); } catch (e) { erreur = String((e as Error)?.message ?? e); }
    dit('B0c 0297 (le merci a son jour) passe apres 0266, banc interieur compris', null, erreur);
  }
  if (!erreur) {
    try { await base.exec(LE_MERCI_JOUE); } catch (e) { erreur = String((e as Error)?.message ?? e); }
    dit('B0d 0297 rejouee : sa garde reconnait sa propre porte, banc interieur compris', null, erreur);
  }
  if (!erreur) {
    const modele: BaseSimulee = {};
    const un = async (q: string, p: unknown[] = []) => (await base.query(q, p)).rows[0] as Any;
    const vide = async () => {
      await base.exec('delete from public.invoices; delete from public.payments; delete from public.appointments;');
      modele.invoices = []; modele.payments = []; modele.appointments = [];
    };
    const pose = async (table: 'invoices' | 'payments' | 'appointments', id: string, data: Any) => {
      await base.query(`insert into public.${table} (id, branch_id, data) values ($1, 'b1', $2::jsonb)`, [id, JSON.stringify(data)]);
      (modele[table] ??= []).push({ id, branch_id: 'b1', data: structuredClone(data), updated_at: 'm0' });
    };
    /* Le comptoir écrit, entre la lecture de la fonction et son appel : dans la base et dans le modèle. */
    const ecrisAuComptoir = async (id: string, data: Any) => {
      await base.query('update public.invoices set data = $2::jsonb where id = $1', [id, JSON.stringify(data)]);
      const r = (modele.invoices ?? []).find((x) => x.id === id)!; r.data = structuredClone(data); r.updated_at = 'm-comptoir';
    };
    const lignesDe = async (table: string) => (await base.query(`select id, data from public.${table} order by id`)).rows.map((r: Any) => [r.id, range(r.data)]);
    const lignesDuModele = (table: string) => [...(modele[table] ?? [])].sort((a, b) => String(a.id).localeCompare(String(b.id))).map((r) => [r.id, range(r.data)]);
    /** Le même appel, dans la base et dans le modèle : mêmes réponses, mêmes lignes. Rend la réponse de la base. */
    const lesDeux = async (nom: string, pieceId: string, v: Any): Promise<Any> => {
      const sql = (await un('select public.verse_sur_la_piece($1, $2::jsonb) as r', [pieceId, JSON.stringify(v)])).r;
      const js = verseEnMemoire(modele, pieceId, v, QUAND);
      dit(`${nom} : le modele repond comme la base`, range(sql), range(js));
      for (const t of ['invoices', 'payments']) dit(`${nom} : le modele ecrit les memes lignes (${t})`, await lignesDe(t), lignesDuModele(t));
      return sql;
    };

    /* S1 · Le reste juste, le merci choisi. */
    await vide();
    await pose('invoices', 'f1', facture(12000));
    await pose('payments', 'tx1', tx('tx1', 13000));
    const s1 = await lesDeux('S1', 'f1', verse('kkia-tx1', 13000, { pourboireChoisiXof: 1000, registre: 'tx1', resteVuXof: 12000 }));
    const f1 = (await un("select data from public.invoices where id = 'f1'")).data;
    dit('S1 soldee : le versement de son reste, le merci choisi, la trace, le moyen et la caisse',
      [true, 12000, 1000, 0, 'payée', 1000, ['kkia-tx1'], 'KkiaPay', 'KkiaPay', '11:00', { id: 'kkia-tx1', montantXof: 12000, pourboireXof: 1000, resteVuXof: 12000 }],
      [s1.ok, s1.versementXof, s1.pourboireXof, s1.aRapprocherXof, f1.status, f1.tipXof, f1.payments.map((p: Any) => p.id), f1.payment, f1.cashbox, f1.time,
        (({ id, montantXof, pourboireXof, resteVuXof }: Any) => ({ id, montantXof, pourboireXof, resteVuXof }))(f1.reglementsEnLigne[0])]);
    /* S2 · Le même versement deux fois. */
    const s2 = await lesDeux('S2', 'f1', verse('kkia-tx1', 13000, { pourboireChoisiXof: 1000, registre: 'tx1' }));
    dit('S2 le meme versement deux fois : refuse, rien ne double (ni versement, ni merci)', [true, true, 1, 1000],
      [s2.ok, s2.dejaVerse, (await un("select jsonb_array_length(data->'payments') as k from public.invoices where id = 'f1'")).k, (await un("select data->'tipXof' as t from public.invoices where id = 'f1'")).t]);

    /* S3 · Le comptoir encaisse pendant qu'elle paie : sa ligne demeure, le surplus est à rapprocher. */
    await vide();
    await pose('invoices', 'f1', facture(12000));
    await pose('payments', 'tx1', tx('tx1', 12000));
    await ecrisAuComptoir('f1', facture(12000, [{ id: 'esp-1', amountXof: 5000, method: 'Espèces', date: JOUR }]));
    const s3 = await lesDeux('S3', 'f1', verse('kkia-tx1', 12000, { registre: 'tx1', resteVuXof: 12000 }));
    const p3 = (await un("select data from public.payments where id = 'tx1'")).data;
    dit('S3 le comptoir encaisse 5 000 pendant qu elle paie 12 000 : les especes demeurent, la piece recoit 7 000, les 5 000 de plus sont a rapprocher (jamais un merci)',
      [['esp-1', 'kkia-tx1'], [5000, 7000], 'payée', null, 5000, 'trop_percu', 5000, 'f1'],
      [(await un("select data from public.invoices where id = 'f1'")).data.payments.map((p: Any) => p.id), (await un("select data from public.invoices where id = 'f1'")).data.payments.map((p: Any) => p.amountXof),
        (await un("select data->>'status' as s from public.invoices where id = 'f1'")).s, (await un("select data->'tipXof' as t from public.invoices where id = 'f1'")).t,
        s3.aRapprocherXof, p3.aRapprocher, p3.aRapprocherXof, p3.aRapprocherDe?.['kkia-tx1']?.pieceId]);

    /* S4 · Deux règlements de la même pièce, l'un après l'autre (le second attend le verrou du premier, puis relit). */
    await vide();
    await pose('invoices', 'f1', facture(12000));
    await pose('payments', 'txA', tx('txA', 12000));
    await pose('payments', 'txB', tx('txB', 12000));
    await lesDeux('S4a', 'f1', verse('kkia-txA', 12000, { registre: 'txA' }));
    const s4 = await lesDeux('S4b', 'f1', verse('kkia-txB', 12000, { registre: 'txB', pourboireChoisiXof: 2000 }));
    dit('S4 deux reglements de la meme piece : le second ne pose rien, tout son argent est a rapprocher (« seance deja reglee »)',
      [0, 12000, 'deja_reglee', ['kkia-txA'], 12000, 'deja_reglee'],
      [s4.versementXof, s4.aRapprocherXof, s4.raison, (await un("select data from public.invoices where id = 'f1'")).data.payments.map((p: Any) => p.id),
        (await un("select data->'aRapprocherXof' as x from public.payments where id = 'txB'")).x, (await un("select data->>'aRapprocher' as x from public.payments where id = 'txB'")).x]);

    /* S5 · Un argent court : posé en partie. */
    await vide();
    await pose('invoices', 'f1', facture(12000));
    await pose('payments', 'tx1', tx('tx1', 8000));
    const s5 = await lesDeux('S5', 'f1', verse('kkia-tx1', 8000, { registre: 'tx1', pourboireChoisiXof: 1000 }));
    dit('S5 un argent court se pose en partie : 8 000 sur la piece, il reste 4 000, ni merci ni « payee »', [8000, 0, 'partiel', 4000, 'envoyée', null],
      [s5.versementXof, s5.pourboireXof, s5.raison, s5.resteXof, (await un("select data->>'status' as s from public.invoices where id = 'f1'")).s, (await un("select data->'tipXof' as t from public.invoices where id = 'f1'")).t]);

    /* S6 · La pièce annulée, la pièce introuvable : l'argent rangé, rien posé. */
    await vide();
    await pose('invoices', 'f1', facture(12000, [], { status: 'annulée' }));
    await pose('payments', 'tx1', tx('tx1', 12000));
    await pose('payments', 'tx2', tx('tx2', 9000));
    const s6 = await lesDeux('S6a', 'f1', verse('kkia-tx1', 12000, { registre: 'tx1' }));
    const s6b = await lesDeux('S6b', 'f-absente', verse('kkia-tx2', 9000, { registre: 'tx2' }));
    dit('S6 une piece annulee, une piece introuvable : rien n est pose, l argent est range a rapprocher', [false, 'piece_annulee', 12000, false, 'piece_introuvable', 9000, []],
      [s6.ok, s6.raison, s6.aRapprocherXof, s6b.ok, s6b.raison, s6b.aRapprocherXof, (await un("select data from public.invoices where id = 'f1'")).data.payments]);
    /* S7 · La pièce revenue : le versement se pose, son ancienne entrée « à rapprocher » s'efface. */
    await ecrisAuComptoir('f1', facture(12000));
    await lesDeux('S7', 'f1', verse('kkia-tx1', 12000, { registre: 'tx1' }));
    dit('S7 la piece revenue : le versement se pose, l ancienne entree « a rapprocher » s efface du registre', [['kkia-tx1'], null, null],
      [(await un("select data from public.invoices where id = 'f1'")).data.payments.map((p: Any) => p.id), (await un("select data->'aRapprocherXof' as x from public.payments where id = 'tx1'")).x,
        (await un("select data->'aRapprocherDe' as x from public.payments where id = 'tx1'")).x]);

    /* S8 · Un surplus sans place au registre : refusé, rien n'est écrit. */
    await vide();
    await pose('invoices', 'f1', facture(12000));
    const s8 = await lesDeux('S8', 'f1', verse('kkia-tx9', 13000));
    dit('S8 un surplus sans ligne au registre pour le ranger : refuse, la piece intacte', [false, 'registre_requis', []],
      [s8.ok, s8.raison, (await un("select data from public.invoices where id = 'f1'")).data.payments]);

    /* S9 · Réglé d'avance sur le rendez-vous, puis la pièce l'a repris : jamais une seconde fois. */
    await vide();
    await pose('invoices', 'f1', facture(12000, [{ id: 'acompte-r1', amountXof: 12000, method: 'Acompte', date: JOUR }]));
    await pose('appointments', 'r1', { payments: [{ id: 'kkia-txR', amountXof: 12000, date: JOUR }] });
    await pose('payments', 'txR', tx('txR', 12000));
    const s9 = await lesDeux('S9', 'f1', verse('kkia-txR', 12000, { registre: 'txR' }));
    dit('S9 la transaction deja posee sur le rendez-vous ne se pose jamais sur la piece', [true, true, true, 1], [s9.ok, s9.dejaVerse, s9.surLeRdv, (await un("select jsonb_array_length(data->'payments') as k from public.invoices where id = 'f1'")).k]);

    /* S10 · Le foyer : deux pièces, une transaction, chaque surplus sous sa clé. */
    await vide();
    await pose('invoices', 'fa', facture(7000, [], { apptId: 'ra' }));
    await pose('invoices', 'fb', facture(5000, [{ id: 'esp', amountXof: 2000, date: JOUR }], { apptId: 'rb' }));
    await pose('payments', 'txF', tx('txF', 13000, { partnerId: 'reg-foyer-abc' }));
    await lesDeux('S10a', 'fa', verse('kkia-txF-fa', 7000, { registre: 'txF' }));
    await lesDeux('S10b', 'fb', verse('kkia-txF-fb', 6000, { registre: 'txF' }));
    const p10 = (await un("select data from public.payments where id = 'txF'")).data;
    dit('S10 le foyer : la piece qui a recu 2 000 au comptoir ne prend que 3 000, les 3 000 de plus sont a rapprocher, sous la cle de son versement',
      [3000, 'trop_percu', ['kkia-txF-fb'], 3000], [p10.aRapprocherXof, p10.aRapprocher, Object.keys(p10.aRapprocherDe ?? {}), (await un("select data from public.invoices where id = 'fb'")).data.payments[1].amountXof]);

    /* S11 · range_au_registre : une clé une fois, zéro la retire, la somme suit. */
    await vide();
    await pose('payments', 'txG', tx('txG', 20000));
    const range1 = (await un("select public.range_au_registre('txG', 'k1', 1000, 'trop_percu', '{\"le\":\"2026-12-01T10:00:00.000Z\"}'::jsonb) as r")).r;
    const range2 = (await un("select public.range_au_registre('txG', 'k1', 1000, 'trop_percu', '{\"le\":\"2026-12-01T11:00:00.000Z\"}'::jsonb) as r")).r;
    const range3 = (await un("select public.range_au_registre('txG', 'k2', 3000, 'deja_reglee', '{\"le\":\"2026-12-01T10:00:00.000Z\"}'::jsonb) as r")).r;
    const range4 = (await un("select public.range_au_registre('txG', 'k2', 0, 'deja_reglee', '{}'::jsonb) as r")).r;
    rangeEnMemoire(modele, 'txG', 'k1', 1000, 'trop_percu', { le: '2026-12-01T10:00:00.000Z' }, QUAND);
    rangeEnMemoire(modele, 'txG', 'k1', 1000, 'trop_percu', { le: '2026-12-01T11:00:00.000Z' }, QUAND);
    rangeEnMemoire(modele, 'txG', 'k2', 3000, 'deja_reglee', { le: '2026-12-01T10:00:00.000Z' }, QUAND);
    rangeEnMemoire(modele, 'txG', 'k2', 0, 'deja_reglee', {}, QUAND);
    dit('S11 le registre : une cle s ecrit une fois, la somme suit, zero retire la cle', [false, true, 4000, 1000], [range1.deja, range2.deja, range3.aRapprocherXof, range4.aRapprocherXof]);
    dit('S11 le modele range le registre comme la base', await lignesDe('payments'), lignesDuModele('payments'));

    /* S12 · La porte fermée à l'équipe, ouverte au service. */
    const droits = await un(`select has_function_privilege('anon', 'public.verse_sur_la_piece(text, jsonb)', 'execute') as a,
      has_function_privilege('authenticated', 'public.verse_sur_la_piece(text, jsonb)', 'execute') as e,
      has_function_privilege('authenticated', 'public.range_au_registre(text, text, numeric, text, jsonb)', 'execute') as er,
      has_function_privilege('service_role', 'public.verse_sur_la_piece(text, jsonb)', 'execute') as s`);
    await base.query(`select set_config('request.jwt.claims', '{"role":"authenticated","sub":"x"}', false)`);
    const refus = (await un("select public.verse_sur_la_piece('f1', '{\"id\":\"kkia-x\",\"montantXof\":100}'::jsonb) as r")).r;
    await base.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', false)`);
    const service = (await un("select public.verse_sur_la_piece('f-absente', '{\"id\":\"kkia-x\",\"montantXof\":100}'::jsonb) as r")).r;
    await base.query(`select set_config('request.jwt.claims', '', false)`);
    dit('S12 la porte : ni anon ni l equipe ; un jeton qui n est pas le service est refuse dedans ; le service passe',
      [false, false, false, true, 'reserve_au_serveur', 'piece_introuvable'], [droits.a, droits.e, droits.er, droits.s, refus.raison, service.raison]);
    const reglages = (await base.query("select proname, prosecdef, array_to_string(proconfig, ' ') as c from pg_proc where proname in ('verse_sur_la_piece','range_au_registre') order by proname")).rows;
    dit('S13 les deux portes : security definer, verrou de cinq secondes au plus', [['range_au_registre', true, true], ['verse_sur_la_piece', true, true]],
      reglages.map((r: Any) => [r.proname, r.prosecdef, /lock_timeout=5s/.test(r.c)]));

    /* S14 · Le reste et le partage, sur des pièces tirées au hasard : la base et finance.ts au franc près. */
    let graine = 20261201;
    const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
    const parmi = <T,>(xs: T[]): T => xs[Math.floor(hasard() * xs.length)];
    const pieces: Any[] = [];
    for (let i = 0; i < 400; i++) {
      const lines = Array.from({ length: 1 + Math.floor(hasard() * 4) }, () => ({
        qty: parmi([1, 1, 2, 3, 0.5]), unitXof: parmi([0, 2500, 7000, 12345, 17999.5, Math.round(hasard() * 90000), hasard() * 50000]),
        discountPct: parmi([0, 0, 5, 10, 12.5, 15, 33, 100]), ...(hasard() < 0.3 ? { discountXof: parmi([500, 1234.5, 99999]) } : {}),
      }));
      pieces.push({
        lines, globalDiscountPct: parmi([0, 0, 5, 10, 7.5]), ...(hasard() < 0.3 ? { globalDiscountXof: parmi([1000, 2500.5]) } : {}),
        ...(hasard() < 0.7 ? { payments: Array.from({ length: Math.floor(hasard() * 3) }, () => ({ amountXof: parmi([1000, 5000.5, Math.round(hasard() * 30000)]) })) } : {}),
        ...(hasard() < 0.3 ? { status: parmi(['payée', 'envoyée']) } : {}),
      });
    }
    const restesSql = (await base.query('select public.reste_de_la_piece(x.v) as r from jsonb_array_elements($1::jsonb) with ordinality as x(v, o) order by x.o', [JSON.stringify(pieces)])).rows.map((r: Any) => r.r);
    const ecarts = pieces.map((p, i) => [i, restesSql[i], resteDeLaPiece(p as PieceLue)]).filter(([, a, b]) => a !== b);
    dit('S14 le reste de 400 pieces tirees au hasard : la base et finance.ts egaux au franc, a la virgule pres', [], ecarts.slice(0, 3));
    const cas = Array.from({ length: 400 }, () => [parmi([100, 5000, 11999, 12000, 12001, 13000, Math.round(hasard() * 40000), hasard() * 30000]),
      parmi([0, 0.4, 0.5, 12000, 11999.5, 23499.6, hasard() * 30000]), parmi([0, 0, 500, 1000, hasard() * 3000])]);
    const partagesSql = (await base.query('select public.partage_a_la_piece((x.v->>0)::float8, (x.v->>1)::float8, (x.v->>2)::float8) as r from jsonb_array_elements($1::jsonb) with ordinality as x(v, o) order by x.o', [JSON.stringify(cas)])).rows.map((r: Any) => range(r.r));
    const ecartsP = cas.map((c, i) => [c, partagesSql[i], range(P(c[0], c[1], c[2]))]).filter(([, a, b]) => JSON.stringify(a) !== JSON.stringify(b));
    dit('S15 le partage de 400 reglements tires au hasard : la base et la regle pure identiques', [], ecartsP.slice(0, 3));

    /* S16 · L'essai à blanc que la mise en ligne jouera en base : il tient, et ne laisse rien. */
    let essai = '';
    try { await base.exec(lis('supabase/essai_0266_a_blanc.sql')); } catch (e) { essai = String((e as Error)?.message ?? e); }
    dit('S16 l essai a blanc de la mise en ligne : « TIENT », et il ne laisse aucune ligne', ['ESSAI 0266 : TIENT. Tout est annule.', 0, 0],
      [essai, (await un("select count(*)::int as k from public.invoices where id like 'essai-0266-%'")).k, (await un("select count(*)::int as k from public.payments where id like 'essai-0266-%'")).k]);

    /* S17 · Payée, puis annulée par le comptoir, puis le même règlement rejoué (relecture A6). */
    await vide();
    await pose('invoices', 'f1', facture(12000));
    await pose('payments', 'tx1', tx('tx1', 12000));
    await lesDeux('S17a', 'f1', verse('kkia-tx1', 12000, { registre: 'tx1' }));
    const annulee = { ...(await un("select data from public.invoices where id = 'f1'")).data, status: 'annulée' };
    await ecrisAuComptoir('f1', annulee);
    const s17 = await lesDeux('S17b', 'f1', verse('kkia-tx1', 12000, { registre: 'tx1' }));
    dit('S17 payee puis annulee, le meme reglement rejoue : deja pose, rien n est range une seconde fois', [true, true, null],
      [s17.ok, s17.dejaVerse, (await un("select data->'aRapprocherXof' as x from public.payments where id = 'tx1'")).x]);
    const aides = await un(`select has_function_privilege('authenticated', 'public.reste_de_la_piece(jsonb)', 'execute') as r,
      has_function_privilege('anon', 'public.partage_a_la_piece(double precision, double precision, double precision)', 'execute') as p,
      has_function_privilege('authenticated', 'public.porte_du_serveur()', 'execute') as s,
      has_function_privilege('anon', 'public.porte_nombre(jsonb)', 'execute') as n`);
    const chemins = (await base.query("select proname, array_to_string(proconfig, ' ') as c from pg_proc where proname in ('verse_sur_la_piece','range_au_registre','reste_de_la_piece','porte_du_serveur') order by proname")).rows;
    dit('S18 les aides fermees a anon et a l equipe ; chaque fonction sous search_path public, pg_temp', [false, false, false, false, [true, true, true, true]],
      [aides.r, aides.p, aides.s, aides.n, chemins.map((c: Any) => /search_path=public, pg_temp/.test(c.c))]);

    /* S19 · SON MERCI QUAND UN AUTRE A POSÉ D'ABORD (seconde relecture A6). */
    await vide();
    await pose('invoices', 'f1', facture(12000));
    await pose('payments', 'tx1', tx('tx1', 13500));
    await lesDeux('S19a', 'f1', verse('kkia-tx1', 13500, { registre: 'tx1' }));
    const s19b = await lesDeux('S19b', 'f1', verse('kkia-tx1', 13500, { registre: 'tx1', pourboireChoisiXof: 1000 }));
    const s19c = await lesDeux('S19c', 'f1', verse('kkia-tx1', 13500, { registre: 'tx1', pourboireChoisiXof: 1000, rendsLeMerci: true }));
    const s19d = await lesDeux('S19d', 'f1', verse('kkia-tx1', 13500, { registre: 'tx1', pourboireChoisiXof: 1000, merciSeulement: true }));
    const f19 = (await un("select data from public.invoices where id = 'f1'")).data;
    const p19 = (await un("select data from public.payments where id = 'tx1'")).data;
    dit('S19 un autre a pose sans son merci (1 500 a rapprocher) ; une lecture ne deplace rien ; son reglement rend 1 000 de merci, une fois ; 500 restent a rapprocher',
      [0, 1000, 0, 1000, 1, { pourboireXof: 1000, aRapprocherXof: 500 }, 500, 'trop_percu', 500],
      [s19b.pourboireXof, s19c.pourboireXof, s19d.pourboireXof, f19.tipXof, f19.payments.length,
        (({ pourboireXof, aRapprocherXof }: Any) => ({ pourboireXof, aRapprocherXof }))(f19.reglementsEnLigne[0]), p19.aRapprocherXof, p19.aRapprocher, p19.aRapprocherDe?.['kkia-tx1']?.xof]);
    /* Le merci seul ne pose rien ; une pièce annulée ne reçoit aucun merci. */
    await pose('invoices', 'f2', facture(12000, [], { status: 'annulée' }));
    await pose('payments', 'tx2', tx('tx2', 13000));
    const s19e = await lesDeux('S19e', 'f1', verse('kkia-tx9', 5000, { registre: 'tx1', pourboireChoisiXof: 1000, merciSeulement: true }));
    const s19f = await lesDeux('S19f', 'f2', verse('kkia-tx2', 13000, { registre: 'tx2', merciSeulement: true }));
    await vide();
    await pose('invoices', 'f3', facture(12000));
    await pose('payments', 'tx3', tx('tx3', 13000));
    await lesDeux('S19g', 'f3', verse('kkia-tx3', 13000, { registre: 'tx3' }));
    await ecrisAuComptoir('f3', { ...(await un("select data from public.invoices where id = 'f3'")).data, status: 'annulée' });
    const s19h = await lesDeux('S19h', 'f3', verse('kkia-tx3', 13000, { registre: 'tx3', pourboireChoisiXof: 1000, rendsLeMerci: true }));
    /* S19i · Troisième relecture : la clé du versement appartient à la ligne du registre nommée. */
    await pose('invoices', 'f4', facture(12000, [{ id: 'kkia-txB4', amountXof: 12000, date: JOUR }],
      { status: 'payée', reglementsEnLigne: [{ id: 'kkia-txB4', transactionId: 'txB4', montantXof: 12000, pourboireXof: 0 }] }));
    await pose('payments', 'txA4', tx('txA4', 1000, { aRapprocher: 'trop_percu', aRapprocherXof: 1000, aRapprocherDe: { 'kkia-txB4': { xof: 1000, raison: 'trop_percu', pieceId: 'f4', le: QUAND } } }));
    const s19i = await lesDeux('S19i', 'f4', verse('kkia-txB4', 1000, { registre: 'txA4', pourboireChoisiXof: 1000, rendsLeMerci: true }));
    dit('S19i une cle qui n est pas celle de la ligne du registre nommee : aucun merci ne passe', [true, 0, null],
      [s19i.dejaVerse, s19i.pourboireXof, (await un("select data->'tipXof' as t from public.invoices where id = 'f4'")).t]);
    dit('S19 ... le merci seul ne pose rien et ne range rien ; une piece annulee ne recoit aucun merci (le surplus reste a rapprocher)',
      [false, 'pas_encore_pose', 1, false, 'pas_encore_pose', null, true, 0, null, 1000],
      [s19e.ok, s19e.raison, (await un("select jsonb_array_length(data->'payments') as k from public.invoices where id = 'f1'"))?.k ?? 1, s19f.ok, s19f.raison,
        (await un("select data->'aRapprocherXof' as x from public.payments where id = 'tx2'"))?.x ?? null,
        s19h.dejaVerse, s19h.pourboireXof, (await un("select data->'tipXof' as t from public.invoices where id = 'f3'")).t, (await un("select data->'aRapprocherXof' as x from public.payments where id = 'tx3'")).x]);

    /* S20 · MTN DEMANDÉ PAR LA PORTE (Portes du paiement, L07, 2 décembre
       2026) : la vraie règle de collecte-mtn (`versementPourLaPorte`, et la
       lecture de la réponse `issueDeLaPorte`) contre le vrai SQL et le
       modèle. Sans registre (voie C) ; la pièce reçoit le montant SANS les
       1,6 % ajoutés pour la cliente. */
    const QUAND_MTN = new Date('2026-12-02T10:00:00.000Z');
    const demandeMtn = (ref: string, o: { reste: number; merci: number; frais: number }): Any => {
      const c = { reference: ref, montant_xof: o.reste + o.merci + o.frais, frais_ajoutes_xof: o.frais, pourboire_xof: o.merci, reste_xof: o.reste };
      const ligne = versementMtn({ reference: ref, montantXof: o.reste + o.merci, quand: QUAND_MTN, msisdn: '2290197000001', transaction: '9020' });
      const trace = traceMtn({ v: ligne, reference: ref, transaction: '9020', quand: QUAND_MTN, pourboireXof: o.merci, fraisXof: 390, msisdn: '2290197000001', fraisAjoutesXof: o.frais });
      return versementPourLaPorte(c, { ligne, trace, quand: QUAND_MTN });
    };
    const REF_MTN = (i: number) => `0000000${i}-0000-4000-8000-00000000002${i}`;
    await vide();
    await pose('invoices', 'f1', facture(30000));
    const s20a = await lesDeux('S20a', 'f1', demandeMtn(REF_MTN(1), { reste: 30000, merci: 2000, frais: 512 }));
    const f20 = (await un("select data from public.invoices where id = 'f1'")).data;
    dit('S20a MTN par la porte : 32 000 F (sans les 512 F), la piece soldee, le merci choisi a part, la caisse MTN, la trace garde le reste vu ; collecte-mtn lit « pose »',
      [true, 30000, 2000, 0, 'payée', 2000, 'MTN Collection', 'MTN Collection', [`mtn-${REF_MTN(1)}`], 30000, { k: 'pose', versementXof: 30000, pourboireXof: 2000, resteXof: 0 }],
      [s20a.ok, s20a.versementXof, s20a.pourboireXof, s20a.aRapprocherXof, f20.status, f20.tipXof ?? null, f20.payment ?? null, f20.cashbox ?? null, (f20.payments ?? []).map((p: Any) => p.id),
        f20.reglementsEnLigne?.[0]?.resteVuXof ?? null, issueDeLaPorte(s20a)]);
    const s20b = await lesDeux('S20b', 'f1', demandeMtn(REF_MTN(1), { reste: 30000, merci: 2000, frais: 512 }));
    dit('S20b le meme reglement MTN rejoue : deja verse, rien ne double ; collecte-mtn lit « rejeu »', [{ k: 'rejeu', versementXof: 30000, resteXof: 0 }, 1, 2000],
      [issueDeLaPorte(s20b), (await un("select jsonb_array_length(data->'payments') as k from public.invoices where id = 'f1'")).k, (await un("select data->'tipXof' as t from public.invoices where id = 'f1'")).t]);
    /* Le brut (frais compris) : la porte en ferait un surplus, sans registre pour le ranger. */
    await vide();
    await pose('invoices', 'f2', facture(30000));
    const s20c = await lesDeux('S20c', 'f2', { ...demandeMtn(REF_MTN(2), { reste: 30000, merci: 2000, frais: 512 }), montantXof: 32512 });
    dit('S20c le brut MTN (frais compris) a la porte : registre_requis, rien de pose ; d ou la regle de L07, le montant moins les frais ajoutes', [false, 'registre_requis', []],
      [s20c.ok, s20c.raison, (await un("select data from public.invoices where id = 'f2'")).data.payments]);
    /* Le reste a monté de 1 000 F : le merci s'y fond ; il a baissé : à rapprocher ; la pièce annulée : à rapprocher. */
    await vide();
    await pose('invoices', 'f3', facture(31000));
    await pose('invoices', 'f4', facture(30000, [{ id: 'esp-4', amountXof: 10000, method: 'Espèces', date: JOUR }]));
    await pose('invoices', 'f5', facture(30000, [], { status: 'annulée' }));
    const s20d = await lesDeux('S20d', 'f3', demandeMtn(REF_MTN(3), { reste: 30000, merci: 2000, frais: 512 }));
    const s20e = await lesDeux('S20e', 'f4', demandeMtn(REF_MTN(4), { reste: 30000, merci: 1000, frais: 496 }));
    const s20f = await lesDeux('S20f', 'f5', demandeMtn(REF_MTN(5), { reste: 30000, merci: 0, frais: 480 }));
    dit('S20 le reste monte de 1 000 F : le merci s y fond (31 000 + 1 000) ; le reste a baisse : registre_requis ; la piece annulee : piece_annulee ; collecte-mtn lit « a rapprocher » et sa raison',
      [[31000, 1000, 'solde'], { k: 'a-rapprocher', raison: 'registre_requis' }, { k: 'a-rapprocher', raison: 'piece_annulee' }, 1, []],
      [[s20d.versementXof, s20d.pourboireXof, s20d.raison], issueDeLaPorte(s20e), issueDeLaPorte(s20f),
        (await un("select jsonb_array_length(data->'payments') as k from public.invoices where id = 'f4'")).k, (await un("select data from public.invoices where id = 'f5'")).data.payments]);

    /* S21 · LE MERCI PAYÉ EN LIGNE SE POSE À SON JOUR (Portes du paiement,
       M1, 16 décembre 2026 ; 0297). Le reste d'une pièce réglé en ligne le
       16, avec un merci, sur une pièce dont 20 000 F sont entrés en espèces
       le 14 : la caisse du jour du Trône (`pourboiresDesPieces`) et la
       clôture du soir (`clotureDuJour`, la fonction cloture-du-jour) le
       comptent le 16, dans la caisse de CE versement, une fois ; le 14 ne le
       compte pas. Avant 0297, il partait au 14, dans les espèces. */
    const J14 = '2026-12-14';
    const J16 = '2026-12-16';
    const verse16 = (id: string, montantXof: number, o: Record<string, unknown> = {}): Any => verse(id, montantXof, { ligne: { ...ligneV, date: J16, time: '10:05' }, ...o });
    const especes = (jour: string) => ({ id: `esp-${jour}`, amountXof: 20000, method: 'Espèces', date: jour, time: '09:30', cashbox: 'Caisse' });
    /** La pièce telle que la lisent la caisse du jour et la clôture. */
    const lue = async (id: string): Promise<Any> => ({ id, branchId: 'b1', ...(await un('select data from public.invoices where id = $1', [id])).data });
    /** Le merci d'un jour : [caisse, montant] à la caisse du jour, et le total de la clôture du soir. */
    const merciDuJour = (pieces: Any[], jour: string): Any[] => [
      pourboiresDesPieces(pieces, 'b1').filter((p) => p.jour === jour).map((p) => [p.cashbox, p.xof]),
      clotureDuJour({ jour, maintenantMs: Date.parse(`${jour}T20:00:00+01:00`), branchId: 'b1', rdvs: [], pieces, fiches: [] }).caisse.pourboiresXof,
    ];
    const posesDe = async (id: string): Promise<Any> => range((await un('select data from public.invoices where id = $1', [id])).data.pourboiresPoses ?? null);
    await vide();
    await pose('invoices', 'f1', facture(30000, [especes(J14)]));
    await pose('payments', 'tx1', tx('tx1', 12000));
    const s21a = await lesDeux('S21a', 'f1', verse16('kkia-tx1', 12000, { registre: 'tx1', pourboireChoisiXof: 2000, resteVuXof: 10000 }));
    const f21 = await lue('f1');
    const sansM1 = { ...f21, pourboiresPoses: undefined };
    dit('S21a le reste regle en ligne le 16 avec 2 000 de merci : le merci pose au 16, chez KkiaPay, sous la cle du versement ; la caisse du jour et la cloture du 16 le comptent une fois, celles du 14 rien',
      [10000, 2000, 'payée', 2000, range([{ jour: J16, caisse: 'KkiaPay', xof: 2000, versementId: 'kkia-tx1' }]), [[['KkiaPay', 2000]], 2000], [[], 0]],
      [s21a.versementXof, s21a.pourboireXof, f21.status, f21.tipXof, await posesDe('f1'), merciDuJour([f21], J16), merciDuJour([f21], J14)]);
    dit('S21a ... avant 0297 (la meme piece sans la ligne posee) : le merci partait au 14, dans les especes de la veille', [[[['Caisse', 2000]], 2000], [[], 0]],
      [merciDuJour([sansM1], J14), merciDuJour([sansM1], J16)]);
    const s21b = await lesDeux('S21b', 'f1', verse16('kkia-tx1', 12000, { registre: 'tx1', pourboireChoisiXof: 2000, resteVuXof: 10000 }));
    dit('S21b le meme reglement rejoue : deja verse, une seule ligne posee, le 16 compte toujours 2 000', [true, 1, 2000, [[['KkiaPay', 2000]], 2000]],
      [s21b.dejaVerse, (await posesDe('f1'))?.length ?? 0, (await lue('f1')).tipXof, merciDuJour([await lue('f1')], J16)]);
    /* Un pourboire posé au comptoir le 14 (une ligne du Trône, sans clé) : il demeure ; rien ne se compte deux fois. */
    await pose('invoices', 'f2', facture(30000, [especes(J14)], { tipXof: 500, pourboiresPoses: [{ jour: J14, caisse: 'Caisse', xof: 500 }] }));
    await pose('payments', 'tx2', tx('tx2', 12000));
    await lesDeux('S21c', 'f2', verse16('kkia-tx2', 12000, { registre: 'tx2', pourboireChoisiXof: 2000 }));
    const f21c = await lue('f2');
    dit('S21c un pourboire du comptoir deja pose le 14 : il demeure, le merci en ligne s ajoute au 16 ; chaque jour compte le sien, une fois',
      [2500, range([{ jour: J14, caisse: 'Caisse', xof: 500 }, { jour: J16, caisse: 'KkiaPay', xof: 2000, versementId: 'kkia-tx2' }]), [[['Caisse', 500]], 500], [[['KkiaPay', 2000]], 2000]],
      [f21c.tipXof, await posesDe('f2'), merciDuJour([f21c], J14), merciDuJour([f21c], J16)]);
    /* Le même jour : rien ne change (le premier versement est celui-là). */
    await pose('invoices', 'f3', facture(12000));
    await pose('payments', 'tx3', tx('tx3', 13000));
    await lesDeux('S21d', 'f3', verse16('kkia-tx3', 13000, { registre: 'tx3', pourboireChoisiXof: 1000 }));
    const f21d = await lue('f3');
    dit('S21d regle en ligne le jour meme : le merci au 16, chez KkiaPay, une fois (comme avant)', [[[['KkiaPay', 1000]], 1000], [[['KkiaPay', 1000]], 1000]],
      [merciDuJour([f21d], J16), merciDuJour([{ ...f21d, pourboiresPoses: undefined }], J16)]);
    dit('S21 ... les trois pieces ensemble : le 16 compte 5 000 (2 000 + 2 000 + 1 000), le 14 les 500 du comptoir', [5000, 500],
      [merciDuJour([f21, f21c, f21d], J16)[1], merciDuJour([f21, f21c, f21d], J14)[1]]);
    /* Une pièce en devise : le merci à part, rien de posé (le billet étranger est déjà entier dans son tiroir). */
    await pose('invoices', 'f4', facture(30000, [], { fx: { code: 'EUR', rate: 655.957, amount: 45.73 } }));
    await pose('payments', 'tx4', tx('tx4', 31000));
    await lesDeux('S21e', 'f4', verse16('kkia-tx4', 31000, { registre: 'tx4', pourboireChoisiXof: 1000 }));
    const f21e = await lue('f4');
    dit('S21e une piece en devise : le merci a part, aucune ligne posee, rien au tiroir', [1000, null, [[], 0]], [f21e.tipXof, await posesDe('f4'), merciDuJour([f21e], J16)]);
    /* Le merci rendu après coup (un autre lecteur a posé avec 500 de merci) : la ligne de CE versement se remplace, tout son merci. */
    await pose('invoices', 'f5', facture(12000));
    await pose('payments', 'tx5', tx('tx5', 13500));
    await lesDeux('S21f1', 'f5', verse16('kkia-tx5', 13500, { registre: 'tx5', pourboireChoisiXof: 500 }));
    const s21f = await lesDeux('S21f2', 'f5', verse16('kkia-tx5', 13500, { registre: 'tx5', pourboireChoisiXof: 1500, rendsLeMerci: true }));
    const s21f3 = await lesDeux('S21f3', 'f5', verse16('kkia-tx5', 13500, { registre: 'tx5', pourboireChoisiXof: 1500, rendsLeMerci: true }));
    const f21f = await lue('f5');
    dit('S21f le merci rendu apres coup (500 puis 1 500) : une seule ligne, tout le merci du versement, au 16 ; rejoue, rien ne bouge',
      [1000, 0, 1500, range([{ jour: J16, caisse: 'KkiaPay', xof: 1500, versementId: 'kkia-tx5' }]), [[['KkiaPay', 1500]], 1500]],
      [s21f.pourboireXof, s21f3.pourboireXof, f21f.tipXof, await posesDe('f5'), merciDuJour([f21f], J16)]);
    /* MTN demandé : la même porte, la caisse MTN, le jour de son versement. */
    await pose('invoices', 'f6', facture(40000, [especes(JOUR)]));
    await lesDeux('S21g', 'f6', demandeMtn(REF_MTN(6), { reste: 20000, merci: 2000, frais: 352 }));
    const f21g = await lue('f6');
    const vMtn = (f21g.payments ?? []).find((p: Any) => String(p.id).startsWith('mtn-')) ?? {};
    const jourMtn: string = /^\d{4}-\d{2}-\d{2}$/.test(String(vMtn.date ?? '')) ? vMtn.date : '2026-12-02';
    dit('S21g MTN demande le lendemain d especes : le merci au jour du versement MTN, dans la caisse MTN ; le jour des especes rien',
      [true, 'MTN Collection', range([{ jour: vMtn.date, caisse: 'MTN Collection', xof: 2000, versementId: `mtn-${REF_MTN(6)}` }]), [[['MTN Collection', 2000]], 2000], [[], 0]],
      [String(vMtn.date ?? '') > JOUR, vMtn.cashbox, await posesDe('f6'), merciDuJour([f21g], jourMtn), merciDuJour([f21g], JOUR)]);
    /* Des posés illisibles : on n'y touche pas (la règle d'avant). */
    await pose('invoices', 'f7', facture(12000, [], { pourboiresPoses: { abime: true } }));
    await pose('payments', 'tx7', tx('tx7', 13000));
    await lesDeux('S21h', 'f7', verse16('kkia-tx7', 13000, { registre: 'tx7', pourboireChoisiXof: 1000 }));
    dit('S21h des poses illisibles sur la piece : laisses tels quels, le merci a part', [range({ abime: true }), 1000], [await posesDe('f7'), (await lue('f7')).tipXof]);
    const aide = await un(`select has_function_privilege('anon', 'public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision)', 'execute') as a,
      has_function_privilege('authenticated', 'public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision)', 'execute') as e`);
    dit('S21i l aide du merci fermee a anon et a l equipe', [false, false], [aide.a, aide.e]);
    /* L'équipe qui déclare un MTN reçu sur un compte de la Maison
       (whatsapp-automate, lot 3b ; contre-relecture, m-2) : la même porte,
       sans registre, la clé `equipe-<déclaration>` ; le merci au jour de son
       « Confirmer », dans la caisse de ce compte. */
    await pose('invoices', 'f8', facture(30000, [especes(J14)]));
    await lesDeux('S21j', 'f8', verse('equipe-d8', 12000, {
      pourboireChoisiXof: 2000,
      ligne: { date: J16, time: '10:05', method: 'MTN MoMo', cashbox: 'MoMoPay Maison MND', note: 'Déclaré par l’équipe sur WhatsApp', encaissePar: 'l’équipe' },
      trace: { payeLe: QUAND, moyen: 'MTN', parLEquipe: { staffId: 's1', prenom: '', demande: 'd8' } },
      defauts: { payment: 'MTN MoMo', cashbox: 'MoMoPay Maison MND' },
    }));
    const f21j = await lue('f8');
    dit('S21j l equipe declare 12 000 recus le 16 sur le MoMoPay de la Maison, dont 2 000 de merci : pose au 16, dans MoMoPay Maison MND, sous la cle equipe- ; le 14 (les especes) rien',
      [2000, range([{ jour: J16, caisse: 'MoMoPay Maison MND', xof: 2000, versementId: 'equipe-d8' }]), [[['MoMoPay Maison MND', 2000]], 2000], [[], 0]],
      [f21j.tipXof, await posesDe('f8'), merciDuJour([f21j], J16), merciDuJour([f21j], J14)]);
    /* B0e · LA GARDE (contre-relecture, M-1) : une autre session a redéfini la
       porte avant 0297 (une correction, un lot futur). 0297 s'arrête, dit
       l'empreinte trouvée, et ne pose rien : la porte demeure, l'aide n'est
       pas posée (on la retire d'abord : la porte « autre » ne l'appelle pas). */
    const debutDeLaPorte = MIGRATION.indexOf('create or replace function public.verse_sur_la_piece(');
    const porteAutre = MIGRATION.slice(debutDeLaPorte, MIGRATION.indexOf('end $$;', debutDeLaPorte) + 'end $$;'.length)
      .replace('as $$\n', () => 'as $$\n  -- une autre session est passee par la\n');  // une fonction : « $$ » dans un texte de remplacement donnerait « $ »
    await base.exec(porteAutre);
    await base.exec('drop function public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision);');
    const trouvee: string = (await un("select md5(replace(prosrc, chr(13), '')) as m from pg_proc where oid = to_regprocedure('public.verse_sur_la_piece(text, jsonb)')"))?.m ?? '';
    let arret = '';
    try { await base.exec(LE_MERCI_JOUE); } catch (e) { arret = String((e as Error)?.message ?? e); }
    const apresLArret = await un(`select position('une autre session' in prosrc) > 0 as demeure, to_regprocedure('public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision)') is null as sans_aide
      from pg_proc where oid = to_regprocedure('public.verse_sur_la_piece(text, jsonb)')`);
    dit('B0e une autre porte en base avant 0297 : 0297 s arrete et dit son empreinte ; la porte demeure, rien n est pose',
      [true, true, true, true],
      [trouvee.length === 32 && !LA_GARDE.includes(trouvee), arret.includes(`verse_sur_la_piece en base n'est ni celle de 0266 ni celle de 0297 (empreinte ${trouvee})`),
        apresLArret?.demeure === true, apresLArret?.sans_aide === true]);
  }
  await base.close();
}
(globalThis as Any).window = fenetre;
(globalThis as Any).document = docu;

/* ══ ④ LES VRAIES FONCTIONS, CONTRE UNE BASE SIMULÉE ════════════════════ */
type Row = { id?: string; branch_id?: string | null; data?: Any; updated_at?: string; [k: string]: unknown };
const db: BaseSimulee = {};
let tic = 0;
let avantLaPorte: (() => void) | null = null;
let porteEnPanne = false;
let avantLeRdv: (() => void) | null = null;
let avantLaPiece: (() => void) | null = null;
const litCol = (r: Row, col: string): unknown => {
  if (!col.startsWith('data')) return r[col];
  let x: Any = r.data;
  for (const p of col.replace(/^data/, '').split(/->>?/).filter(Boolean)) x = x?.[p];
  return x;
};
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  mode: 'select' | 'insert' | 'update' = 'select';
  valeur: Any = null; lim = Infinity; seul = false; compte = false; rend = false;
  constructor(public table: string) {}
  select(_c?: string, o?: { count?: string; head?: boolean }) { if (this.mode !== 'select') this.rend = true; if (o?.count) this.compte = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') === String(v)); return this; }
  /* Vague E (17 décembre 2026) : la quatrième porte lit un jeton d'avant (`anciens`, « cs ») et le lien vivant (`is null`). */
  filter(c: string, op: string, v: string) { const voulu = JSON.parse(v) as unknown[]; this.filtres.push((r) => { const y = litCol(r, c); return op === 'cs' && Array.isArray(y) && voulu.every((z) => y.includes(z)); }); return this; }
  contains(c: string, vs: unknown[]) { this.filtres.push((r) => { const y = litCol(r, c); return Array.isArray(y) && vs.every((z) => y.includes(z)); }); return this; }
  is(c: string, v: unknown) { this.filtres.push((r) => (litCol(r, c) ?? null) === v); return this; }
  gte(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') >= String(v)); return this; }
  in(c: string, vs: unknown[]) { this.filtres.push((r) => vs.map(String).includes(String(litCol(r, c) ?? ''))); return this; }
  like(c: string, motif: string) { const re = new RegExp(`^${motif.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`); this.filtres.push((r) => re.test(String(litCol(r, c) ?? ''))); return this; }
  order() { return this; }
  limit(k: number) { this.lim = k; return this; }
  maybeSingle() { this.seul = true; return this; }
  insert(row: Row) { this.mode = 'insert'; this.valeur = row; return this; }
  update(o: Any) { this.mode = 'update'; this.valeur = o; return this; }
  then(ok: (x: Any) => Any, ko2?: (e: Any) => Any) { return Promise.resolve(this.fais()).then(ok, ko2); }
  fais(): Any {
    const t = (db[this.table] ??= []);
    if (this.mode === 'insert') {
      const row = { ...structuredClone(this.valeur), updated_at: `t${++tic}` };
      if (row.id !== undefined && t.some((r) => r.id === row.id)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
      t.push(row);
      return { data: this.rend ? [{ id: row.id }] : null, error: null };
    }
    if (this.mode === 'update' && this.table === 'appointments' && avantLeRdv) { const f = avantLeRdv; avantLeRdv = null; f(); }
    if (this.mode === 'update' && this.table === 'invoices' && avantLaPiece) { const f = avantLaPiece; avantLaPiece = null; f(); }
    const lus = t.filter((r) => this.filtres.every((f) => f(r)));
    if (this.mode === 'update') {
      for (const r of lus) { Object.assign(r, structuredClone(this.valeur)); r.updated_at = `t${++tic}`; }
      return { data: this.rend ? lus.map((r) => ({ id: r.id })) : null, error: null };
    }
    if (this.compte) return { count: lus.length, error: null };
    const data = structuredClone(lus.slice(0, this.lim));
    return { data: this.seul ? (data[0] ?? null) : data, error: null };
  }
}
const porte = rpcDeLaPorte(db, () => new Date().toISOString());
const admin = {
  from: (t: string) => new Requete(t),
  rpc: async (nom: string, a: Record<string, unknown>) => {
    if (nom === 'is_staff') return { data: true, error: null };
    if (porteEnPanne) return { data: null, error: { message: 'la base ne repond pas' } };
    if (nom === 'verse_sur_la_piece' && avantLaPorte) { const f = avantLaPorte; avantLaPorte = null; f(); }
    return porte(nom, a);
  },
};
const transactions: Record<string, { status: string; amount: number; fees: number; source: string }> = {};
const env: Record<string, string> = {
  SUPABASE_URL: 'http://base', SUPABASE_ANON_KEY: 'anon', SERVICE_KEY: 'service', KKIAPAY_PUBLIC_KEY: 'pk', KKIAPAY_PRIVATE_KEY: 'pv', KKIAPAY_SECRET_KEY: 'sk', KKIAPAY_WEBHOOK_SECRET: 'secret-du-filet',
};
const fauxFetch = async (url: string, init?: { body?: string }) => {
  if (String(url).includes('/functions/v1/push-notify')) return new Response('{"sent":0}', { status: 200 });
  if (!String(url).includes('/api/v1/transactions/status')) return new Response('', { status: 404 });
  const t = transactions[JSON.parse(init?.body ?? '{}').transactionId];
  return t ? new Response(JSON.stringify(t), { status: 200 }) : new Response('{}', { status: 404 });
};
const charge = (fichier: string): ((req: Request) => Promise<Response>) => {
  let h: ((req: Request) => Promise<Response>) | null = null;
  const module = { exports: {} as Record<string, unknown> };
  new Function('createClient', 'Deno', 'fetch', 'module', 'exports', readFileSync(fichier, 'utf8'))(
    () => admin, { env: { get: (k: string) => env[k] }, serve: (x: typeof h) => { h = x; } }, fauxFetch, module, module.exports,
  );
  return h!;
};
const regler = charge(process.env.PORTE_REGLER as string);
const webhook = charge(process.env.PORTE_WEBHOOK as string);
let ip = 0;
const appelle = async (f: (req: Request) => Promise<Response>, corps?: Record<string, unknown>, entetes: Record<string, string> = {}) => {
  const r = await f(new Request('http://f/x', corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': `9.9.${++ip % 250}.1`, ...entetes } } : { method: 'GET' }));
  const texte = await r.text();
  let c: Any = texte;
  try { c = JSON.parse(texte); } catch { /* le filet de KkiaPay répond « ok » */ }
  return { status: r.status, corps: c };
};
const J = jetonDe([3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7]);
const JF = jetonDe([2, 7, 1, 8, 2, 8, 1, 8, 2, 8, 4, 5, 9, 0]);
const rdv = (id: string, extra: Record<string, unknown> = {}): Row => ({ id, branch_id: 'b1', updated_at: 't0', data: { id, branchId: 'b1', clientId: 'c1', clientName: 'Awa K.', date: JOUR, time: '10:00', status: 'honoré', ...extra } });
const pieceDu = (id: string, rdvId: string, total: number, extra: Record<string, unknown> = {}): Row => ({
  id, branch_id: 'b1', updated_at: 't0', data: { id, kind: 'facture', status: 'envoyée', apptId: rdvId, date: JOUR, number: `MND-${id}`, lines: [{ label: 'Rituel', qty: 1, unitXof: total, discountPct: 0 }], globalDiscountPct: 0, payments: [], ...extra },
});
const remplis = (o: { rdvs?: Row[]; pieces?: Row[]; payments?: Row[] } = {}) => {
  db.appointments = o.rdvs ?? [rdv('r1', { lienDeReglement: { jeton: J, creeLe: 'x' } })];
  db.invoices = o.pieces ?? [pieceDu('f1', 'r1', 12000)];
  db.payments = o.payments ?? [];
  db.clients = [{ id: 'c1', branch_id: 'b1', data: { name: 'Awa K.' } }];
  db.edge_rate_limits = []; db.catalog_services = []; db.envois = [];
};
const ligneDe = (t: string, id: string): Any => (db[t] ?? []).find((r) => r.id === id)?.data;
const regle = (txId: string, montant: number, choix: Record<string, unknown> = {}, jeton = J) => {
  transactions[txId] = { status: 'SUCCESS', amount: montant, fees: Math.round(montant * 0.015), source: 'MTN_BENIN' };
  return appelle(regler, { action: 'regler', jeton, transactionId: txId, ...choix });
};

remplis();
/* La version suit chaque lot : 2026-12-01-b au moins (la Gamme en rayon, A11 : 2026-12-01-c ; la Gamme au bon moment, B7 : 2026-12-01-d). */
dit('F0 la fonction dit sa version neuve', true, String((await appelle(regler)).corps.version ?? '') >= '2026-12-01-b');
/* F1 · Le comptoir encaisse 5 000 en espèces entre la lecture de la fonction et la porte. */
remplis();
avantLaPorte = () => { const p = db.invoices!.find((r) => r.id === 'f1')!; p.data = { ...p.data, payments: [{ id: 'esp-1', amountXof: 5000, method: 'Espèces', date: JOUR }] }; p.updated_at = 't-comptoir'; };
const f1 = await regle('txc1', 12000, { resteVuXof: 12000 });
dit('F1 le comptoir encaisse 5 000 pendant qu elle paie 12 000 : les especes demeurent, la piece recoit 7 000, les 5 000 de plus sont a rapprocher, jamais un merci',
  [200, 7000, 0, 5000, ['esp-1', 'kkia-txc1'], 'payée', undefined, 5000, 'trop_percu', ['kkia-txc1'], [7000]],
  [f1.status, f1.corps.versementXof, f1.corps.pourboireXof, f1.corps.aRapprocherXof, ligneDe('invoices', 'f1').payments.map((p: Any) => p.id), ligneDe('invoices', 'f1').status,
    ligneDe('invoices', 'f1').tipXof, ligneDe('payments', 'txc1').aRapprocherXof, ligneDe('payments', 'txc1').aRapprocher,
    ligneDe('appointments', 'r1').payments.map((p: Any) => p.id), ligneDe('appointments', 'r1').payments.map((p: Any) => p.amountXof)]);
/* F2 · Sans merci dit (une page d'avant, le filet), le surplus est à rapprocher. */
remplis();
const f2 = await regle('txc2', 13000);
dit('F2 sans merci dit, les 1 000 de plus sont a rapprocher : ni pourboire ni merci de l equipe', [200, 12000, 0, 1000, undefined, 1000],
  [f2.status, f2.corps.versementXof, f2.corps.pourboireXof, f2.corps.aRapprocherXof, ligneDe('invoices', 'f1').tipXof, ligneDe('payments', 'txc2').aRapprocherXof]);
/* F3 · Le merci choisi sur la page. */
remplis();
const f3 = await regle('txc3', 13000, { pourboireXof: 1000, resteVuXof: 12000 });
dit('F3 le merci choisi sur la page reste le merci de l equipe ; rien a rapprocher', [200, 1000, 1000, undefined, undefined, 12000],
  [f3.status, f3.corps.pourboireXof, ligneDe('invoices', 'f1').tipXof, f3.corps.aRapprocherXof, ligneDe('payments', 'txc3').aRapprocherXof, ligneDe('invoices', 'f1').reglementsEnLigne?.[0]?.resteVuXof]);
/* F4 · Deux règlements, le même deux fois. */
const f4 = await regle('txc4', 12000);
const f4b = await regle('txc3', 13000, { pourboireXof: 1000 });
dit('F4 une seance deja reglee : 409, tout l argent a rapprocher ; le meme reglement rejoue : rien ne double', [409, 'deja_reglee', 12000, 'deja_reglee', true, 1, 1000],
  [f4.status, f4.corps.error, ligneDe('payments', 'txc4').aRapprocherXof, ligneDe('payments', 'txc4').aRapprocher, f4b.corps.deja, ligneDe('invoices', 'f1').payments.length, ligneDe('invoices', 'f1').tipXof]);
/* F5 · Un argent court. */
remplis();
const f5 = await regle('txc5', 8000, { pourboireXof: 1000 });
dit('F5 un argent court : pose en partie, la page sait qu il reste 4 000 ; le rendez-vous recoit les 8 000', [200, true, 8000, 4000, 'envoyée', [8000]],
  [f5.status, f5.corps.partiel, f5.corps.versementXof, f5.corps.resteXof, ligneDe('invoices', 'f1').status, ligneDe('appointments', 'r1').payments.map((p: Any) => p.amountXof)]);
/* F6 · Le rendez-vous qui bouge pendant qu'il suit sa pièce. */
remplis();
avantLeRdv = () => { const r = db.appointments!.find((x) => x.id === 'r1')!; r.data = { ...r.data, noteDuTrone: 'posee pendant le paiement' }; r.updated_at = 't-trone'; };
await regle('txc6', 12000);
dit('F6 une ecriture du Trone sur le rendez-vous pendant le reglement : relue, jamais ecrasee ; le versement suit une fois',
  ['posee pendant le paiement', ['kkia-txc6']], [ligneDe('appointments', 'r1').noteDuTrone, ligneDe('appointments', 'r1').payments.map((p: Any) => p.id)]);
/* F7 · LA FENÊTRE REFERMÉE PENDANT QUE LE MOBILE MONEY ATTENDAIT (relecture A6) : elle approuve sur son
   téléphone, le filet de KkiaPay inscrit le registre, la page n'appelle jamais `regler` et relit. La
   lecture (qui porte le merci noté avant la fenêtre) pose TOUT DE SUITE ; la page ne rouvre rien. */
const frais = (id: string, montant: number, partnerId = 'reg-r1', ageMs = 20_000) => ({ id, branch_id: 'b1', data: { id, provider: 'kkiapay', amountXof: montant, status: 'success', partnerId, at: new Date(Date.now() - ageMs).toISOString() } });
remplis({ payments: [frais('txf', 13000)] });
const f7 = await appelle(regler, { action: 'lire', jeton: J, pourboireXof: 1000, resteVuXof: 12000 });
const f7b = await appelle(regler, { action: 'lire', jeton: J, pourboireXof: 1000, resteVuXof: 12000 });
dit('F7 fenetre refermee, paiement approuve sur son telephone : la lecture suivante le pose tout de suite, avec son merci, une seule fois ; « Regler » ne rouvre rien',
  [1, 'reglee', 1000, ['kkia-txf'], 'reglee', 0, 'reglee', undefined],
  [f7.corps.rattrapes, f7.corps.page?.etat, ligneDe('invoices', 'f1').tipXof, ligneDe('invoices', 'f1').payments.map((p: Any) => p.id),
    avantDeRouvrir(f7.corps), f7b.corps.rattrapes, avantDeRouvrir(f7b.corps), f7.corps.enVerification]);
remplis({ payments: [frais('txg', 13000)] });
const f7c = await appelle(regler, { action: 'rattraper', jeton: J });
dit('F7 ... une lecture sans merci dit (un autre poste) pose aussi tout de suite : le surplus va « a rapprocher », jamais un second prelevement',
  [1, 'reglee', undefined, 1000], [f7c.corps.rattrapes, f7c.corps.page?.etat, ligneDe('invoices', 'f1').tipXof, ligneDe('payments', 'txg').aRapprocherXof]);
/* La porte en panne au moment du filet : la page se lit quand même, et dit le paiement « en vérification ». */
remplis({ payments: [frais('txh', 12000)] });
porteEnPanne = true;
const f7d = await appelle(regler, { action: 'lire', jeton: J });
porteEnPanne = false;
dit('F7 ... la porte en panne : la page se lit, « a regler » mais un paiement de 12 000 est en verification ; la fenetre ne se rouvre pas',
  [200, 'a-regler', { montantXof: 12000 }, 'en-verification', []],
  [f7d.status, f7d.corps.page?.etat, f7d.corps.enVerification, avantDeRouvrir(f7d.corps), ligneDe('invoices', 'f1').payments]);
const f7e = await appelle(regler, { action: 'lire', jeton: J });
dit('F7 ... la porte revenue : la lecture suivante pose le paiement, la verification se tait', [1, 'reglee', undefined], [f7e.corps.rattrapes, f7e.corps.page?.etat, f7e.corps.enVerification]);
/* Le foyer payé trop court : rien ne se pose, et la page ne rouvre pas KkiaPay pour le même argent. */
const foyerCourt = { jeton: JF, apptIds: ['ra', 'rb'], creeLe: 'x' };
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerCourt }), rdv('rb', { time: '10:00', lienDuFoyer: foyerCourt })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)], payments: [frais('txk', 9000, `reg-foyer-${JF}`)] });
const f7f = await appelle(regler, { action: 'lire', jeton: JF });
dit('F7 ... le foyer paye trop court : rien ne se pose, 9 000 « en verification », la fenetre ne se rouvre pas', [0, 'a-regler', { montantXof: 9000 }, 'en-verification'],
  [f7f.corps.rattrapes, f7f.corps.page?.etat, f7f.corps.enVerification, avantDeRouvrir(f7f.corps)]);
/* F8 · Le foyer, sans merci dit. */
const foyerLien = { jeton: JF, apptIds: ['ra', 'rb'], creeLe: 'x' };
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerLien }), rdv('rb', { time: '10:00', lienDuFoyer: foyerLien })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)] });
const f8 = await regle('txF', 13000, {}, JF);
dit('F8 le foyer, 13 000 pour 12 000, sans merci dit : chaque piece soldee, les 1 000 de plus a rapprocher sous la derniere, aucun merci',
  [200, 12000, 0, 1000, 'payée', 'payée', undefined, ['kkia-txF-fb']], [f8.status, f8.corps.versementXof, f8.corps.pourboireXof, f8.corps.aRapprocherXof,
    ligneDe('invoices', 'fa').status, ligneDe('invoices', 'fb').status, ligneDe('invoices', 'fb').tipXof, Object.keys(ligneDe('payments', 'txF').aRapprocherDe ?? {})]);
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerLien }), rdv('rb', { time: '10:00', lienDuFoyer: foyerLien })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)] });
const f8b = await regle('txG', 13000, { pourboireXof: 1000 }, JF);
const merciDuFoyer = ligneDe('invoices', 'fb').tipXof;
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerLien }), rdv('rb', { time: '10:00', lienDuFoyer: foyerLien })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)] });
const f8c = await regle('txH', 9000, {}, JF);
dit('F8 ... avec le merci choisi : le merci sur la derniere ; un paiement du foyer plus court que le tout : rien ne se pose, il est dit au registre', [1000, 1000, 409, 'montant', 9000, 'montant', []],
  [f8b.corps.pourboireXof, merciDuFoyer, f8c.status, f8c.corps.error, ligneDe('payments', 'txH').aRapprocherXof, ligneDe('payments', 'txH').aRapprocher, ligneDe('invoices', 'fa').payments]);
/* F8d · Le foyer dont une pièce grandit sous le verrou (relecture A6) : `partiel`, la page relit. */
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerLien }), rdv('rb', { time: '10:00', lienDuFoyer: foyerLien })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)] });
avantLaPorte = () => { const p = db.invoices!.find((r) => r.id === 'fb')!; p.data = { ...p.data, lines: [...p.data.lines, { label: 'Soin ajoute', qty: 1, unitXof: 4000, discountPct: 0 }] }; p.updated_at = 't-comptoir'; };
const f8d = await regle('txP', 12000, {}, JF);
dit('F8d le foyer, une piece a grandi pendant qu elle payait : tout est pose, la page sait qu il reste 4 000', [200, true, 4000, 12000],
  [f8d.status, f8d.corps.partiel, f8d.corps.resteXof, f8d.corps.versementXof]);

/* F10 · Une entrée « pièce annulée » d'avant, puis la transaction posée sur le rendez-vous sans pièce (relecture A6) : elle s'efface. */
const J3 = jetonDe([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5]);
remplis({
  rdvs: [rdv('rv', { status: 'confirmé', date: '2099-01-01', time: '10:00', priceXof: 12000, lienDeReglement: { jeton: J3, creeLe: 'x', depuisLaCouronne: { le: 'x', quand: 'avance' } } })], pieces: [],
  payments: [{ id: 'txV', branch_id: 'b1', data: { id: 'txV', provider: 'kkiapay', amountXof: 12000, status: 'success', partnerId: 'reg-rv', aRapprocher: 'piece_annulee', aRapprocherXof: 12000, aRapprocherDe: { 'kkia-txV': { xof: 12000, raison: 'piece_annulee' } } } }],
});
const f10 = await regle('txV', 12000, {}, J3);
dit('F10 regle d avance sur le rendez-vous : l ancienne entree « piece annulee » s efface du registre, l argent ne se compte qu une fois',
  [200, ['kkia-txV'], undefined, undefined], [f10.status, (ligneDe('appointments', 'rv').payments ?? []).map((p: Any) => p.id), ligneDe('payments', 'txV').aRapprocherXof, ligneDe('payments', 'txV').aRapprocherDe]);

/* F11 · Un rejeu sur une pièce qui porte le versement, son rendez-vous resté sans lui (relecture A6) : il le reçoit. */
remplis({
  pieces: [pieceDu('f1', 'r1', 12000, { status: 'payée', payments: [{ id: 'kkia-txR', amountXof: 12000, date: JOUR, time: '10:30', method: 'KkiaPay', cashbox: 'KkiaPay' }] })],
  payments: [{ id: 'txR', branch_id: 'b1', data: { id: 'txR', provider: 'kkiapay', amountXof: 12000, status: 'success', partnerId: 'reg-r1' } }],
});
const f11 = await regle('txR', 12000);
dit('F11 un rejeu redonne son versement au rendez-vous qui ne l avait pas ; la piece ne double rien', [true, ['kkia-txR'], 12000, 1],
  [f11.corps.deja, (ligneDe('appointments', 'r1').payments ?? []).map((p: Any) => p.id), ligneDe('appointments', 'r1').paidXof, ligneDe('invoices', 'f1').payments.length]);

/* F12 · SON MERCI QUAND UN AUTRE A POSÉ D'ABORD (seconde relecture A6) : une lecture sans merci (l'invitée,
   un second onglet, le Trône) pose son paiement ; son merci est allé « à rapprocher ». Son règlement, qui
   nomme la transaction, le lui rend, une fois. Une lecture portant un merci en vol, elle, ne déplace rien. */
remplis({ payments: [frais('txM', 13000)] });
await appelle(regler, { action: 'rattraper', jeton: J });
const f12a = await appelle(regler, { action: 'lire', jeton: J, pourboireXof: 1000, resteVuXof: 12000 });
const avantSonReglement = [ligneDe('invoices', 'f1').tipXof, ligneDe('payments', 'txM').aRapprocherXof];
const f12 = await regle('txM', 13000, { pourboireXof: 1000, resteVuXof: 12000 });
const f12b = await regle('txM', 13000, { pourboireXof: 1000, resteVuXof: 12000 });
dit('F12 un autre a pose sans son merci ; une lecture ne le rend pas ; son reglement le rend, une fois ; plus rien a rapprocher',
  [[undefined, 1000], 'reglee', 200, true, 1000, 0, 1000, undefined, ['kkia-txM'], 1000],
  [avantSonReglement, f12a.corps.page?.etat, f12.status, f12.corps.deja, f12.corps.pourboireXof, f12b.corps.pourboireXof, ligneDe('invoices', 'f1').tipXof,
    ligneDe('payments', 'txM').aRapprocherXof, ligneDe('invoices', 'f1').payments.map((p: Any) => p.id), ligneDe('invoices', 'f1').reglementsEnLigne?.[0]?.pourboireXof]);
/* F13 · Le foyer : un autre a posé ; son règlement rend le merci sur la pièce où le surplus est rangé. */
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerLien }), rdv('rb', { time: '10:00', lienDuFoyer: foyerLien })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)],
  payments: [frais('txFM', 13000, `reg-foyer-${JF}`)] });
await appelle(regler, { action: 'rattraper', jeton: JF });
const avantLeFoyer = ligneDe('payments', 'txFM').aRapprocherXof;
const f13 = await regle('txFM', 13000, { pourboireXof: 1000 }, JF);
dit('F13 le foyer pose par un autre : son reglement rend le merci sur la derniere piece, une fois', [1000, true, 1000, 1000, undefined],
  [avantLeFoyer, f13.corps.deja, f13.corps.pourboireXof, ligneDe('invoices', 'fb').tipXof, ligneDe('payments', 'txFM').aRapprocherXof]);
/* F14 · LA VEILLE DU TRÔNE (seconde relecture A6) : elle voit, ne pose rien, et a son propre seau. */
remplis({ payments: [frais('txQ', 13000)] });
const f14 = await appelle(regler, { action: 'veiller', jeton: J });
const f14b = await appelle(regler, { action: 'lire', jeton: J, pourboireXof: 1000, resteVuXof: 12000 });
dit('F14 la veille du QR du Trone voit sans poser (le paiement en verification) ; la lecture de sa page pose, avec son merci',
  [200, 0, 'a-regler', { montantXof: 13000 }, 1, 'reglee', 1000],
  [f14.status, f14.corps.rattrapes, f14.corps.page?.etat, f14.corps.enVerification, f14b.corps.rattrapes, f14b.corps.page?.etat, ligneDe('invoices', 'f1').tipXof]);
remplis();
db.edge_rate_limits = Array.from({ length: 60 }, () => ({ bucket: 'regler-lire', ip: '7.7.7.7', at: new Date().toISOString() }));
const f14c = await appelle(regler, { action: 'veiller', jeton: J }, { 'x-forwarded-for': '7.7.7.7' });
const f14d = await appelle(regler, { action: 'lire', jeton: J }, { 'x-forwarded-for': '7.7.7.7' });
dit('F14 ... le Wi-Fi de la Maison : les lectures de la page epuisees, la veille du Trone lit encore, sur son seau', [200, 429, 1],
  [f14c.status, f14d.status, (db.edge_rate_limits ?? []).filter((r) => r.bucket === 'regler-veille').length]);
/* F15 · TROISIÈME RELECTURE : sa page s'est fermée entre le succès KkiaPay et `regler` ; passé 90 s, la veille pose (sans merci). */
remplis({ payments: [frais('txZ', 13000, 'reg-r1', 120_000)] });
const f15 = await appelle(regler, { action: 'veiller', jeton: J });
dit('F15 sa page fermee apres le succes KkiaPay : passe 90 s, la veille du Trone pose le paiement (le surplus a rapprocher, aucun merci devine)',
  [1, 'reglee', undefined, ['kkia-txZ'], undefined, 1000],
  [f15.corps.rattrapes, f15.corps.page?.etat, f15.corps.enVerification, ligneDe('invoices', 'f1').payments.map((p: Any) => p.id), ligneDe('invoices', 'f1').tipXof, ligneDe('payments', 'txZ').aRapprocherXof]);
const foyerVieux = { jeton: JF, apptIds: ['ra', 'rb'], creeLe: 'x' };
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerVieux }), rdv('rb', { time: '10:00', lienDuFoyer: foyerVieux })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)],
  payments: [frais('txFN', 12000, `reg-foyer-${JF}`, 10_000), frais('txFV', 12000, `reg-foyer-${JF}`, 120_000)] });
const f15b = await appelle(regler, { action: 'veiller', jeton: JF });
dit('F15 ... le foyer : la veille pose la transaction de plus de 90 s, laisse a sa page celle de 10 s', [1, ['kkia-txFV-fa'], ['kkia-txFV-fb']],
  [f15b.corps.rattrapes, ligneDe('invoices', 'fa').payments.map((p: Any) => p.id), ligneDe('invoices', 'fb').payments.map((p: Any) => p.id)]);
/* F13b · TROISIÈME RELECTURE (M5) : le foyer posé par un autre ; le comptoir avait encaissé 1 000 sur la première
   pièce pendant la pose (elle a aussi un « trop-perçu ») ; deux règlements avec le même merci : il revient une
   fois, sur la pièce de la dernière part. */
remplis({ rdvs: [rdv('ra', { time: '09:00', lienDuFoyer: foyerLien }), rdv('rb', { time: '10:00', lienDuFoyer: foyerLien })], pieces: [pieceDu('fa', 'ra', 7000), pieceDu('fb', 'rb', 5000)],
  payments: [frais('txFX', 14000, `reg-foyer-${JF}`)] });
avantLaPorte = () => { const p = db.invoices!.find((r) => r.id === 'fa')!; p.data = { ...p.data, payments: [{ id: 'esp-fa', amountXof: 1000, method: 'Espèces', date: JOUR }] }; p.updated_at = 't-comptoir'; };
await appelle(regler, { action: 'rattraper', jeton: JF });
const avantM5 = [ligneDe('payments', 'txFX').aRapprocherDe?.['kkia-txFX-fa']?.xof, ligneDe('payments', 'txFX').aRapprocherDe?.['kkia-txFX-fb']?.xof];
const f13b = await regle('txFX', 14000, { pourboireXof: 1000 }, JF);
const f13c = await regle('txFX', 14000, { pourboireXof: 1000 }, JF);
dit('F13b le foyer, deux pieces « trop-percu » : son merci revient une fois, sur la derniere part ; un second reglement ne rend rien de plus',
  [[1000, 2000], 1000, 0, undefined, 1000, 1000, 1000],
  [avantM5, f13b.corps.pourboireXof, f13c.corps.pourboireXof, ligneDe('invoices', 'fa').tipXof, ligneDe('invoices', 'fb').tipXof,
    ligneDe('payments', 'txFX').aRapprocherDe?.['kkia-txFX-fa']?.xof, ligneDe('payments', 'txFX').aRapprocherDe?.['kkia-txFX-fb']?.xof]);

/* F16 · M1 (16 décembre 2026), LA VRAIE FONCTION : le reste réglé par le lien un autre jour que les espèces,
   avec un merci. Le merci se pose au jour et dans la caisse du versement KkiaPay ; la caisse du jour et la
   clôture de ce jour-là le comptent une fois, celles du jour des espèces rien ; un rejeu ne double rien. */
{
  const VEILLE = '2026-01-05';
  remplis({ pieces: [pieceDu('f1', 'r1', 30000, { payments: [{ id: 'esp-veille', amountXof: 20000, method: 'Espèces', date: VEILLE, time: '09:30', cashbox: 'Caisse' }] })] });
  const f16 = await regle('txM1', 12000, { pourboireXof: 2000, resteVuXof: 10000 });
  const lueF16 = (): Any => ({ ...ligneDe('invoices', 'f1'), id: 'f1', branchId: 'b1' });
  const vK = (lueF16().payments ?? []).find((p: Any) => p.id === 'kkia-txM1') ?? {};
  const merciLe = (jour: string): Any[] => [
    pourboiresDesPieces([lueF16()], 'b1').filter((p) => p.jour === jour).map((p) => [p.cashbox, p.xof]),
    clotureDuJour({ jour, maintenantMs: Date.parse(`${jour}T20:00:00+01:00`), branchId: 'b1', rdvs: [], pieces: [lueF16()], fiches: [] }).caisse.pourboiresXof,
  ];
  dit('F16 le reste regle par le lien un autre jour que les especes, avec 2 000 de merci : pose au jour du versement KkiaPay, compte ce jour-la une fois (caisse du jour et cloture), le jour des especes rien',
    [200, 2000, 'payée', 2000, true, range([{ jour: vK.date, caisse: 'KkiaPay', xof: 2000, versementId: 'kkia-txM1' }]), [[['KkiaPay', 2000]], 2000], [[], 0]],
    [f16.status, f16.corps.pourboireXof, lueF16().status, lueF16().tipXof, String(vK.date ?? '') > VEILLE, range(lueF16().pourboiresPoses ?? null), merciLe(vK.date), merciLe(VEILLE)]);
  const f16b = await regle('txM1', 12000, { pourboireXof: 2000, resteVuXof: 10000 });
  dit('F16 ... le meme reglement rejoue : rien ne double (une ligne posee, le merci une fois)', [true, 1, 2000, [[['KkiaPay', 2000]], 2000]],
    [f16b.corps.deja, (lueF16().pourboiresPoses ?? []).length, lueF16().tipXof, merciLe(vK.date)]);
}

/* F9 · La Gamme au fauteuil, pendant que le comptoir encaisse. */
remplis();
db.catalog_products = [{ id: 'huile', branch_id: 'b1', data: { name: 'Huile', priceXof: 3000, stock: 5 } }];
avantLaPiece = () => { const p = db.invoices!.find((r) => r.id === 'f1')!; p.data = { ...p.data, payments: [{ id: 'esp-2', amountXof: 2000, method: 'Espèces', date: JOUR }] }; p.updated_at = 't-comptoir'; };
const f9 = await appelle(regler, { action: 'gamme', jeton: J, geste: 'ajouter', produitId: 'huile' });
dit('F9 la Gamme ajoutee pendant que le comptoir encaisse : la ligne entre, les especes demeurent', [true, ['Rituel', 'Huile'], ['esp-2']],
  [f9.corps.ok, ligneDe('invoices', 'f1').lines.map((l: Any) => l.label), ligneDe('invoices', 'f1').payments.map((p: Any) => p.id)]);

/* Le filet de KkiaPay : un paiement plus court que le dû. */
const filet = (txId: string, montant: number, etat: Record<string, unknown>) => {
  transactions[txId] = { status: 'SUCCESS', amount: montant, fees: 0, source: 'MTN_BENIN' };
  return appelle(webhook, { transactionId: txId, stateData: etat }, { 'x-kkiapay-secret': 'secret-du-filet' });
};
remplis({ rdvs: [rdv('a1', { status: 'confirmé', depositXof: 25000 })], pieces: [] });
db.cartes_cadeaux = [{ id: 'cc-x', branch_id: 'b1', data: { id: 'cc-x', objet: 'montant', montantXof: 30000, statut: 'a-regler' } }];
db.subscribers = []; db.academie_demandes = [];
const w1 = await filet('txW1', 100, { partnerId: 'a1', branchId: 'b1' });
const r1 = ligneDe('payments', 'txW1');
dit('W1 le filet : 100 F pour un acompte de 25 000 entrent au registre « a rapprocher », sans cible, sans rien confirmer (avant : nulle part)',
  [200, 100, '', 'a1', 25000, 'sous_paye', 100, undefined], [w1.status, r1?.amountXof, r1?.partnerId, r1?.cibleVisee, r1?.attenduXof, r1?.aRapprocher, r1?.aRapprocherXof, ligneDe('appointments', 'a1').depositConfirmed]);
await filet('txW1', 100, { partnerId: 'a1', branchId: 'b1' });
const w3 = await filet('txW3', 25000, { partnerId: 'a1', branchId: 'b1' });
dit('W2 rejoue, il ne s ecrit pas deux fois ; un acompte entier se confirme comme avant', [1, 200, true, 'a1'],
  [(db.payments ?? []).filter((p) => p.id === 'txW1').length, w3.status, ligneDe('appointments', 'a1').depositConfirmed, ligneDe('payments', 'txW3')?.partnerId]);
await filet('txW4', 1000, { partnerId: 'cc-x', branchId: 'b1' });
dit('W3 une carte cadeau payee trop court : au registre « a rapprocher », la carte ni reglee ni codee', ['cc-x', 'sous_paye', 'a-regler', undefined],
  [ligneDe('payments', 'txW4')?.cibleVisee, ligneDe('payments', 'txW4')?.aRapprocher, ligneDe('cartes_cadeaux', 'cc-x').statut, ligneDe('cartes_cadeaux', 'cc-x').code]);

/* K · kkiapay-tpe, LA RÉFÉRENCE SOUS TOUTES SES FORMES (seconde relecture A6) : le filet de KkiaPay inscrit
   un paiement court sous SON identifiant ; la caissière tape le n° de reçu (« rcp_… »). */
const auTpe = charge(process.env.PORTE_TPE as string);
const staff = { authorization: 'Bearer equipe' };
remplis({ pieces: [] });
transactions['7757001122334455'] = { status: 'SUCCESS', amount: 100, fees: 0, source: 'MTN_BENIN' };
db.payments = [{ id: '7757001122334455', branch_id: 'b1', data: { id: '7757001122334455', provider: 'kkiapay', amountXof: 100, status: 'success', partnerId: '', cibleVisee: 'a1', aRapprocher: 'sous_paye', aRapprocherXof: 100 } }];
const k1 = await appelle(auTpe, { reference: 'rcp_7757001122334455', branchId: 'b1' }, staff);
const lignesK1 = (db.payments ?? []).length;
transactions['7757009988776655'] = { status: 'SUCCESS', amount: 8000, fees: 0, source: 'CARD' };
db.payments = [{ id: '7757009988776655', branch_id: 'b1', data: { id: '7757009988776655', provider: 'kkiapay', origine: 'tpe', amountXof: 8000, status: 'success', partnerId: '' } }];
const k2 = await appelle(auTpe, { reference: 'rcp_7757009988776655', branchId: 'b1' }, staff);
dit('K1 un paiement court du filet, tape au TPE sous son n° de recu : « deja en ligne », rien d inscrit ; un vrai paiement du TPE deja la sous l autre forme : rendu, pas inscrit deux fois',
  [false, 'deja-en-ligne', 1, true, 8000, '7757009988776655', 1],
  [k1.corps.ok, k1.corps.raison, lignesK1, k2.corps.ok, k2.corps.montantXof, k2.corps.repondSous, (db.payments ?? []).length]);

/* ══ ⑤ LE CÂBLAGE ═════════════════════════════════════════════════════ */
const sql = MIGRATION;
const fonctionDans = (texte: string, nom: string): string => { const a = texte.indexOf(`create or replace function public.${nom}(`); return a < 0 ? '' : texte.slice(a, texte.indexOf('end $$;', a)); };
const fonctionDe = (nom: string): string => fonctionDans(sql, nom);
/** La porte vivante : celle de 0297 (M1), qui remplace celle de 0266. */
const porteVive = fonctionDans(LE_MERCI, 'verse_sur_la_piece');
dit('C1 la porte (celle de 0297, qui remplace celle de 0266) tient la piece sous verrou, et le registre aussi', [true, true],
  [/from public\.invoices where id = p_piece_id for update;/.test(porteVive), /from public\.payments where id = p_id for update;/.test(fonctionDe('range_au_registre'))]);
dit('C2 les migrations (0266, 0297) n ecrivent aucune donnee et ne posent ni table ni declencheur', [false, false, false],
  [[sql, LE_MERCI].some((t) => /^\s*(insert into|delete from|update public\.\w+ set)/im.test(t.replace(/create or replace function[\s\S]*?end \$\$;/g, ''))),
    [sql, LE_MERCI].some((t) => /create table/i.test(t)), [sql, LE_MERCI].some((t) => /create trigger/i.test(t))]);
dit('C3 la migration finit par sa relecture, sous lock_timeout ; chaque porte attend un verrou cinq secondes au plus', [true, true, 2],
  [/set local lock_timeout = '5s';/.test(sql), /-- ── 5\. CONTRÔLE[\s\S]*select p\.proname as fonction/.test(sql), (sql.match(/\nset lock_timeout = '5s'\nas \$\$/g) ?? []).length]);
dit('C3b 0297 aussi : sous lock_timeout, finie par sa relecture ; sa porte attend un verrou cinq secondes au plus', [true, true, 1],
  [/set local lock_timeout = '5s';/.test(LE_MERCI), /-- ── 4\. CONTRÔLE[\s\S]*select p\.proname as fonction/.test(LE_MERCI), (LE_MERCI.match(/\nset lock_timeout = '5s'\nas \$\$/g) ?? []).length]);
/* M1 : la porte de 0297 est celle de 0266, mot pour mot, plus les deux appels du merci (chacun sous sa ligne « M1 (0297) »). */
const sansLesAppelsDuMerci = (t: string): string => t.replace(/^[ \t]*-- M1 \(0297\)[^\n]*\n[ \t]*v_data := public\.pose_le_merci_a_son_jour\([^\n]*\);\n/gm, '');
dit('C14 la porte de 0297 : celle de 0266 mot pour mot, plus deux appels du merci ; ses droits ne se rouvrent pas, aucune aide de 0266 ne se refait', [true, true, 2, false, false],
  [porteVive.length > 5000, sansLesAppelsDuMerci(porteVive) === fonctionDe('verse_sur_la_piece'), (porteVive.match(/v_data := public\.pose_le_merci_a_son_jour\(v_data, /g) ?? []).length,
    /grant execute on function public\.verse_sur_la_piece/.test(LE_MERCI),
    /create or replace function public\.(range_au_registre|reste_de_la_piece|partage_a_la_piece|porte_du_serveur|porte_nombre|porte_arrondi)\(/.test(LE_MERCI)]);
/* M1, la garde (contre-relecture, M-1) : ses deux empreintes se recalculent
   depuis les textes. La première est aussi celle que la base portait au
   16 décembre 2026 (lue au catalogue). */
dit('C15 la garde de 0297 : ses empreintes sont celles des textes (0266, la porte en base au 16 decembre ; 0297, recalculee) ; elle vient avant toute ecriture et arrete tout',
  [['62e2150f0d2324563c9ed9dc26b3059f', empreinte(corpsDeLaPorte(LE_MERCI))], true, true, true],
  [LA_GARDE, LA_GARDE[0] === empreinte(corpsDeLaPorte(MIGRATION)),
    LE_MERCI.indexOf('do $garde$') > 0 && LE_MERCI.indexOf('do $garde$') < LE_MERCI.indexOf('create or replace function public.pose_le_merci_a_son_jour('),
    /\n    raise exception '0297 : verse_sur_la_piece en base n''est ni celle de 0266 ni celle de 0297 \(empreinte %\)/.test(LE_MERCI)]);
const fn = lis('supabase/functions/regler-la-seance/index.ts');
const fnSans = sansCommentaires(fn);
dit('C4 regler-la-seance : la piece passe par la porte ; une seule ecriture directe d une piece demeure (la Gamme), sous condition',
  [true, 1, true, false],
  [/admin\.rpc\('verse_sur_la_piece'/.test(fnSans), (fnSans.match(/from\('invoices'\)\.update\(/g) ?? []).length,
    /let q = admin\.from\('invoices'\)\.update\(\{ data: \{ \.\.\.d, lines: suivantes \} \}\)\.eq\('id', piece\.id\);\s*if \(piece\.updated_at\) q = q\.eq\('updated_at', piece\.updated_at\);/.test(fnSans),
    /pieceReglee\(\w/.test(sansCommentaires(fn.slice(fn.indexOf('// ── FIN copie de shared/regler-la-seance-pur.ts'))))]);
dit('C5 regler-la-seance : le merci vient de la page (au reglement comme a la lecture), le surplus a sa place, le rendez-vous suit sous condition',
  [true, true, 2, true, true],
  [/pourboireChoisiXof: choix\.pourboireXof/.test(fnSans), /registre: t\.id,/.test(fnSans), (fnSans.match(/const choix = choixDeLaPage\(b\);/g) ?? []).length,
    /if \(frais\.updated_at\) q = q\.eq\('updated_at', frais\.updated_at\);/.test(fnSans), /const rattrapes = veille \? await rattrapeLeRegistre\(rdv, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS\) : await rattrapeLeRegistre\(rdv, choix\);/.test(fnSans)]);
dit('C6 regler-la-seance dit sa version', true, (/const VERSION = '(\d{4}-\d{2}-\d{2}-[a-z])';/.exec(fn)?.[1] ?? '') >= '2026-12-01-b');
const wh = lis('supabase/functions/kkiapay-webhook/index.ts');
const ver = lis('supabase/functions/kkiapay-verify/index.ts');
const ap = (t: string) => { const a = t.indexOf('async function applyPayment('); return t.slice(a, t.indexOf('\n}\n', a)); };
dit('C7 kkiapay-webhook : la version neuve ; les deux paiements courts entrent au registre ; le jumeau applyPayment est intact',
  [true, 2, true],
  [/const VERSION = '2026-12-01-a';/.test(wh), (sansCommentaires(wh).match(/await noteLeSousPaiement\(admin, \{/g) ?? []).length, ap(wh).length > 500 && ap(wh) === ap(ver)]);
const page = sansCommentaires(lis('src/apps/regler/App.tsx'));
const auTrone = sansCommentaires(lis('src/apps/trone/routes/clients/KkiapayAuTrone.tsx'));
const serveur = sansCommentaires(lis('src/shared/regler-la-seance-serveur.ts'));
dit('C8 la page et le Trone disent le merci choisi et le reste vu ; un paiement partiel se relit',
  [true, true, true, true, true],
  [/regleLeLien\(jeton, transactionId, \{ pourboireXof: p\.pourboire \? pourboire : 0, resteVuXof: p\.resteXof \}\)/.test(page), /if \(r\.ok && r\.partiel === true\)/.test(page),
    /regleLeLien\(prep\.jeton, transactionId, \{ pourboireXof: pourboire, resteVuXof: prep\.page\.resteXof \}\)/.test(auTrone), /r\.ok && r\.partiel === true/.test(auTrone),
    /pourboireXof: Math\.round\(Number\(choix\.pourboireXof\)\)/.test(serveur) && /resteVuXof: Math\.round\(Number\(choix\.resteVuXof\)\)/.test(serveur)]);
/* La relecture d'A6 : le merci en vol, et aucune fenêtre rouverte pendant une vérification. */
dit('C8b le merci note avant la fenetre, porte par chaque lecture ; la page et le Trone ne rouvrent pas KkiaPay pendant une verification',
  [true, true, true, true, true, true, true],
  [/noteLeChoix\(jeton, \{ pourboireXof: p\.pourboire \? pourboire : 0, resteVuXof: p\.resteXof \}\);/.test(page),
    /if \(aRenonce\.current \|\| enVerification\.current\) \{/.test(page), /if \(avantDeRouvrir\(r\) === 'en-verification'\) \{/.test(page),
    /marqueEnVerification\(!!r\.enVerification\);/.test(page) && /const marqueEnVerification = \(v: boolean\) => \{ enVerification\.current = v; setEnVerif\(v\); \};/.test(page),
    /export const lisLeLien = \(jeton: string\) => appel\(\{ action: 'lire', jeton, \.\.\.champsDuChoix\(choixEnVol\.get\(jeton\)\) \}\);/.test(serveur),
    /noteLeChoix\(prep\.jeton, \{ pourboireXof: pourboire, resteVuXof: prep\.page\.resteXof \}\);/.test(auTrone), /if \(r\.ok && r\.enVerification\) return \{ erreur:/.test(auTrone)]);
const tpe = sansCommentaires(lis('supabase/functions/kkiapay-tpe/index.ts'));
dit('C11 kkiapay-tpe ne range pas un paiement court comme un paiement du TPE, sous toutes ses formes ; regler-la-seance n attend plus pour poser', [true, true, true, false],
  [/String\(deja\.data\?\.cibleVisee \?\? ''\)\.trim\(\)/.test(tpe), /String\(deja\.data\?\.aRapprocher \?\? ''\)\.trim\(\)/.test(tpe),
    /const formes = \[\.\.\.new Set\(\[\.\.\.lesIdentifiantsPossibles\(ref\), idQuiRepond\]\)\];\s*const \{ data: dejaLues \} = await admin\.from\('payments'\)\.select\('id,data'\)\.in\('id', formes\)/.test(tpe),
    /tropFraiche|LE_FILET_ATTEND/.test(fnSans)]);
/* La seconde relecture d'A6 : la page ne rouvre rien sur aucun rail, et le Trône veille sans poser. */
const mtnPage = sansCommentaires(lis('src/apps/regler/Mtn.tsx'));
dit('C12 la page : un refus apres paiement ferme les rails ; une relecture en panne ne rouvre rien ; MTN, FedaPay et le sceau fermes pendant une verification ou 90 s apres une fenetre',
  [true, true, true, true, true, true],
  [/setEcran\(\{ k: 'page', page: p \}\);\s*marqueEnVerification\(true\);\s*relisBientot\(\);/.test(page),
    /if \(avantDeRouvrir\(r\) === 'relire'\) \{\s*setEcran\(\{ k: 'page', page: p \}\);\s*setSouci\('Votre note n’a pas pu se relire\. Réessayez dans un instant\.'\);\s*return;/.test(page),
    /const railsFermes = enVerif \|\| attenteJusqua !== null;/.test(page)
      && /disabled=\{ecran\.k === 'paiement' \|\| mtnOccupe \|\| railsFermes \|\|/.test(page) && /bloque=\{railsFermes\}/.test(page) && /retourFp === 'lecture' \|\| railsFermes\} \/>/.test(page),
    /const demande = \(\) => \{ if \(bloque\) return;/.test(mtnPage) && /disabled: !!bloque \|\|/.test(mtnPage),
    /noteLeChoix\(jeton, \{[^}]*\}\);\s*noteLOuverture\(\);/.test(page) && /const fin = lisLOuverture\(\);\s*if \(fin !== null\) \{ setAttenteJusqua\(fin\); return; \}/.test(page)
      && /useState<number \| null>\(\(\) => lisLOuverture\(\)\)/.test(page) && /\{attenteJusqua !== null && ecran\.k !== 'paiement' && <p className="rg-souci" role="status">\{ATTENTE_APRES_KKIAPAY_DITE\}<\/p>\}/.test(page)
      && /if \(attenteJusqua === null\) return;\s*aRenonce\.current = true;/.test(page)
      && /const poserLeSceau = async \(p: PageDuLien\): Promise<void> => \{\s*const fin = lisLOuverture\(\);\s*if \(fin !== null\) \{ setAttenteJusqua\(fin\); return; \}/.test(page),
    /void veilleLeLien\(jeton\)\.then/.test(auTrone) && /export const veilleLeLien = \(jeton: string\) => appel\(\{ action: 'veiller', jeton \}\);/.test(serveur)]);
/* Troisième relecture : le panneau du QR dit le paiement reçu chez KkiaPay et garde le comptoir fermé ; la page garde son verrou sans stockage. */
dit('C13 le QR du Trone : « Paiement recu chez KkiaPay, la Maison l inscrit », les autres moyens du comptoir fermes ; la page garde l instant en memoire',
  [true, true, true, true],
  [/if \(vivant\.current && r\.ok && r\.page && r\.page\.etat !== 'reglee'\) setRecuChezKkiapay\(r\.enVerification \? Math\.max\(0, Number\(r\.enVerification\.montantXof\) \|\| 0\) : null\)/.test(auTrone),
    /const occupe = etat\.k === 'prepare' \|\| etat\.k === 'qr' \|\| recuChezKkiapay !== null;/.test(auTrone),
    /Paiement reçu chez KkiaPay\{.*?\}, la Maison l’inscrit\./.test(auTrone) && /recuChezKkiapay !== null\s*\?\s*<span role="status"/.test(auTrone),
    /const GARDE_DE_L_OUVERTURE = gardeDeLOuverture\(\(\) => window\.localStorage\);/.test(page) && /const lisLOuverture = \(\): number \| null => GARDE_DE_L_OUVERTURE\.lis\(cleDeLOuverture, Date\.now\(\)\);/.test(page)]);
dit('C9 Encaissements : le segment « A rapprocher », et le paiement sans maison a la maison principale', [true, true],
  [/\{ k: 'a-rapprocher', l: 'À rapprocher' \}/.test(lis('src/apps/trone/routes/finances/Encaissements.tsx')),
    /recoitLesSansMaison = \(branches\.find\(\(b\) => b\.flagship\) \?\? branches\[0\]\)\?\.id === branch\.id;/.test(lis('src/apps/trone/routes/finances/_shared.tsx'))]);
const mtn = sansCommentaires(lis('supabase/functions/collecte-mtn/index.ts'));
const fp = sansCommentaires(lis('supabase/functions/mnd-pay/index.ts'));
/* L07 (Portes du paiement, 2 décembre 2026) : MTN demandé passe par la porte ; FedaPay reste sur son chemin. */
dit('C10 MTN passe par la porte (collecte-mtn 2026-12-17-a, vague D) et ne reecrit plus aucune piece ; FedaPay reste sur son chemin, sous condition', [true, false, true, true, false],
  [/base\('rpc\/verse_sur_la_piece', \{ method: 'POST', body: JSON\.stringify\(\{ p_piece_id: pieceId, p_versement: versement \}\) \}\)/.test(mtn),
    /base\(`invoices[^`]*`, \{\s*method: 'PATCH'/.test(mtn), /const VERSION = '2026-12-17-a';/.test(mtn), /updated_at/.test(fp), /verse_sur_la_piece/.test(fp)]);

console.log(`RESULTAT ${JSON.stringify({ ko, n })}`);
console.log(ko ? `\n${ko} echec(s) sur ${n}.` : `\nUne seule porte : tout tient (${n} controles).`);
