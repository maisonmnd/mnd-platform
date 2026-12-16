/* LA PIECE PREPAREE, EPROUVEE — 16 decembre 2026.
   `node scripts/verifie-la-piece-preparee.mjs` ; `--prouve` remet chaque panne.

   « When they load the regler page same scenario » (Yeman) : la page
   « Regler » attendait qu'un Trone ouvert ecrive la piece. Le Trone la
   prepare d'avance avec l'empreinte de ce qu'il a lu ; la fonction
   terminer-et-regler l'ecrit a la declaration si rien de lu n'a bouge.

     A. L'EMPREINTE : l'ordre des champs, l'absent et l'undefined, un champ
        lu qui bouge, un champ non lu qui bouge, la declaration ignoree,
        la lecture entiere ('*') ;
     B. LE JUGE DU SERVEUR : la piece ecrite (identifiant, numero, versements
        d'avant), et chaque refus ;
     C. LE NUMERO SUIVANT : le meme que nextInvoiceNumber du Trone ;
     D. LE LECTEUR DES CHAMPS ;
     E. LE CALCUL REEL DU TRONE (prixAFiger, tarifsDuRituel, la piece de
        « Terminer la seance ») rejoue par le juge du serveur, apres un aller
        et retour en JSON comme la base ;
     F. LE CABLAGE : le Trone ecrit et range, la fonction ecrit la piece et ne
        fait plus attendre le lien sur la notification ; les copies.
   Sortie ASCII. Aucun nom de cliente : des fiches inventees. */
import { readFileSync } from 'node:fs';
import {
  CHAMPS_DE_LA_FICHE_TOUJOURS, PREFIXE_DE_LA_PIECE_PREPAREE, VERSION_DE_LA_PIECE_PREPAREE, cleDeLaPiecePreparee, empreinteDesChamps,
  lecteurDesChamps, numeroDeLaPieceSuivante, pieceDeLaNotePreparee, type PiecePreparee,
} from '../src/shared/piece-preparee-pur';
import { invoiceTotal, nextInvoiceNumber, type Invoice } from '../src/shared/finance';
import { laPiecePreparee } from '../src/apps/trone/shell/piece-preparee';
import type { Appointment } from '../src/shared/agenda';
import type { Service } from '../src/shared/catalog';
import type { Client } from '../src/shared/clients';
import { ecartsDesCopies } from './terminer-copie-serveur.mjs';

declare const __FAUTE__: { fichier: string; avant: string; apres: string } | null;

let ko = 0;
let vus = 0;
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (n: string, nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} #${n} ${nom}${ok ? '' : ` -> ${JSON.stringify(obtenu)?.slice(0, 260)}`}`));
  if (!ok) console.log(ascii(`       attendu ${JSON.stringify(attendu)?.slice(0, 260)}`));
};
const lis = (rel: string): string => {
  const t = readFileSync(rel, 'utf8').replace(/\r\n/g, '\n');
  return __FAUTE__ && __FAUTE__.fichier === rel ? t.split(__FAUTE__.avant).join(__FAUTE__.apres) : t;
};
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const json = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/* ══ A. L'EMPREINTE ════════════════════════════════════════════════════ */
const r1 = { serviceIds: ['a', 'b'], priceXof: undefined, date: '2026-12-16', note: 'x', forfait: { totalXof: 3, nom: 'f' } };
const r1Range = { note: 'x', forfait: { nom: 'f', totalXof: 3 }, date: '2026-12-16', serviceIds: ['a', 'b'] };
const lus = ['serviceIds', 'priceXof', 'forfait'];
dit('A1', 'l ordre des champs et un champ undefined ne changent rien', empreinteDesChamps(r1, lus), empreinteDesChamps(r1Range, lus));
dit('A2', 'un champ lu qui bouge change l empreinte (la liste, un objet)', [false, false, false], [
  empreinteDesChamps(r1, lus) === empreinteDesChamps({ ...r1, serviceIds: ['b', 'a'] }, lus),
  empreinteDesChamps(r1, lus) === empreinteDesChamps({ ...r1, forfait: { totalXof: 4, nom: 'f' } }, lus),
  empreinteDesChamps(r1, lus) === empreinteDesChamps({ ...r1, priceXof: 0 }, lus),
]);
dit('A3', 'un champ non lu qui bouge ne change rien', true, empreinteDesChamps(r1, lus) === empreinteDesChamps({ ...r1, note: 'y', rappelLe: 'z' }, lus));
dit('A4', 'la declaration ne compte jamais, meme lue ou en lecture entiere', [true, true], [
  empreinteDesChamps(r1, [...lus, 'termineParElle']) === empreinteDesChamps({ ...r1, termineParElle: { le: 'x', par: 'whatsapp' } }, [...lus, 'termineParElle']),
  empreinteDesChamps(r1, '*') === empreinteDesChamps({ ...r1, termineParElle: { le: 'x' }, lienDeReglement: { jeton: 'j' }, lienDuFoyer: { jeton: 'k' } }, '*'),
]);
dit('A5', 'la lecture entiere : un champ ajoute change tout', false, empreinteDesChamps(r1, '*') === empreinteDesChamps({ ...r1, rappelLe: 'z' }, '*'));
dit('A6', 'les champs toujours lus de la fiche (archivee, branche, foyer)', [false, false, true], [
  empreinteDesChamps({ name: 'A' }, [], CHAMPS_DE_LA_FICHE_TOUJOURS) === empreinteDesChamps({ name: 'A', archived: true }, [], CHAMPS_DE_LA_FICHE_TOUJOURS),
  empreinteDesChamps({ branchId: 'b1' }, [], CHAMPS_DE_LA_FICHE_TOUJOURS) === empreinteDesChamps({ branchId: 'b2' }, [], CHAMPS_DE_LA_FICHE_TOUJOURS),
  empreinteDesChamps({ name: 'A' }, [], CHAMPS_DE_LA_FICHE_TOUJOURS) === empreinteDesChamps({ name: 'B' }, [], CHAMPS_DE_LA_FICHE_TOUJOURS),
]);
dit('A7', 'la cle du document', ['mnd_piece_preparee:rdv-1', 1], [cleDeLaPiecePreparee('rdv-1'), VERSION_DE_LA_PIECE_PREPAREE]);

/* ══ B. LE JUGE DU SERVEUR ═════════════════════════════════════════════ */
const RDV_B = { id: 'rdv-b', branchId: 'b1', clientId: 'c-b', date: '2026-12-16', time: '10:00', status: 'confirmé', serviceIds: ['s1'], rappel: 'x' };
const FICHE_B = { name: 'Fiche Inventee', branchId: 'b1', lockCount: 120, notes: 'n' };
const noteB = (plus: Partial<PiecePreparee> = {}): PiecePreparee => ({
  v: 1, apptId: 'rdv-b', jour: '2026-12-16', branchId: 'b1', prepareeLe: '2026-12-16T08:00:00.000Z',
  rdv: { champs: ['serviceIds', 'priceXof', 'clientId'], empreinte: empreinteDesChamps(RDV_B, ['serviceIds', 'priceXof', 'clientId']) },
  fiche: { id: 'c-b', champs: ['lockCount'], empreinte: empreinteDesChamps(FICHE_B, ['lockCount'], CHAMPS_DE_LA_FICHE_TOUJOURS) },
  prixAFigerXof: 40000,
  facture: { branchId: 'b1', kind: 'facture', clientId: 'c-b', date: '2026-12-16', status: 'envoyée', lines: [{ id: 'il-1', label: 'Soin', qty: 1, unitXof: 40000, discountPct: 0 }], globalDiscountPct: 0, theme: 'Aube' },
  deja: [{ id: 'deja-rdv-b-0', date: '2026-12-10', amountXof: 10000, method: 'Acompte', note: 'Acompte reçu avant le comptoir' }],
  ...plus,
});
const juge = (o: { note?: unknown; rdv?: Record<string, unknown> | null; fiche?: Record<string, unknown> | null }) => pieceDeLaNotePreparee({
  note: 'note' in o ? o.note : noteB(), apptId: 'rdv-b', rdv: o.rdv === undefined ? { ...RDV_B, termineParElle: { le: 'x', par: 'whatsapp' } } : o.rdv,
  fiche: o.fiche === undefined ? FICHE_B : o.fiche, id: 'inv-neuve', numero: 'MND-2026-0203', maintenantIso: '2026-12-16T18:36:09.000Z',
});
const bon = juge({});
dit('B1', 'la piece ecrite : identifiant, numero, creation, rendez-vous, prix a figer', [true, 'inv-neuve', 'MND-2026-0203', '2026-12-16T18:36:09.000Z', 'rdv-b', 40000],
  bon.ok ? [true, bon.piece.id, bon.piece.number, bon.piece.creeeLe, bon.piece.apptId, bon.prixAFigerXof] : [false, bon.raison]);
dit('B2', 'l acompte d avant monte sur la piece (versement et credit), le reste est juste', [1, 10000, 30000],
  bon.ok ? [(bon.piece.payments as unknown[]).length, bon.piece.depositCreditXof, invoiceTotal(bon.piece as unknown as Invoice) - 10000] : []);
dit('B3', 'les refus, dans l ordre des gardes', ['absente', 'forme', 'autre-rdv', 'autre-jour', 'statut', 'reservee', 'deja-une-piece', 'deja-une-piece', 'rdv-change', 'fiche-changee', 'fiche-changee', 'fiche-changee', 'absente'], [
  juge({ note: null }), juge({ note: { ...noteB(), v: 2 } }), juge({ note: noteB({ apptId: 'rdv-x' }) }),
  juge({ rdv: { ...RDV_B, date: '2026-12-17' } }), juge({ rdv: { ...RDV_B, status: 'honoré' } }),
  juge({ rdv: { ...RDV_B, termineParElle: { le: 'x', pieceLe: '2026-12-16T18:36:08Z' } } }),
  juge({ rdv: { ...RDV_B, invoiceId: 'inv-ancienne' } }), juge({ rdv: { ...RDV_B, payments: [{ amountXof: 1, invoiceId: 'inv-z' }] } }),
  juge({ rdv: { ...RDV_B, serviceIds: ['s1', 's2'] } }),
  juge({ fiche: { ...FICHE_B, lockCount: 200 } }), juge({ fiche: { ...FICHE_B, archived: true } }), juge({ fiche: null }),
  juge({ rdv: null }),
].map((v) => (v.ok ? 'ok' : v.raison)));
{
  /* Une piece preparee qui n'a pas lu la fiche du rendez-vous : une autre fiche, au meme contenu, ne la sert pas. */
  const sansFiche = noteB({ rdv: { champs: ['serviceIds', 'priceXof'], empreinte: empreinteDesChamps(RDV_B, ['serviceIds', 'priceXof']) } });
  dit('B3', 'la fiche d une autre tete, au meme contenu, ne sert pas', 'fiche-changee',
    ((v) => (v.ok ? 'ok' : v.raison))(juge({ note: sansFiche, rdv: { ...RDV_B, clientId: 'c-autre' } })));
}
dit('B4', 'ce que la piece ne lit pas peut bouger : un rappel, une note de la fiche', [true, true],
  [juge({ rdv: { ...RDV_B, rappel: 'y', termineParElle: { le: 'x' }, lienDeReglement: { jeton: 'j' } } }).ok, juge({ fiche: { ...FICHE_B, notes: 'autre' } }).ok]);
dit('B5', 'une forme douteuse ne s ecrit pas (devis, deja payee, sans lignes)', ['forme', 'forme', 'forme'], [
  juge({ note: noteB({ facture: { ...noteB().facture, kind: 'devis' } }) }), juge({ note: noteB({ facture: { ...noteB().facture, status: 'payée' } }) }),
  juge({ note: noteB({ facture: { ...noteB().facture, lines: undefined } }) }),
].map((v) => (v.ok ? 'ok' : v.raison)));
dit('B6', 'sans acompte, ni versement ni credit ajoutes', [false, false],
  ((v) => (v.ok ? ['payments' in v.piece, 'depositCreditXof' in v.piece] : []))(juge({ note: noteB({ deja: [] }) })));

/* ══ C. LE NUMERO SUIVANT ═════════════════════════════════════════════ */
const an = new Date().getFullYear();
const listes: string[][] = [[], [`MND-${an}-0202`, `MND-${an}-0007`], [`MND-${an}-9999`], [`MND-${an - 1}-0500`, `F-${an}-0900`, `MND-D-${an}-0300`], [`MND-${an}-0041`, `MND-${an}-12`]];
dit('C1', 'le meme numero que nextInvoiceNumber du Trone', listes.map((l) => nextInvoiceNumber(l.map((number) => ({ number }) as Invoice), 'MND')),
  listes.map((l) => numeroDeLaPieceSuivante(l, an)));
dit('C2', 'des exemples ecrits en dur', [`MND-${an}-0001`, `MND-${an}-0203`, `MND-${an}-10000`], [numeroDeLaPieceSuivante([], an), numeroDeLaPieceSuivante([`MND-${an}-0202`], an), numeroDeLaPieceSuivante([`MND-${an}-9999`], an)]);

/* ══ D. LE LECTEUR DES CHAMPS ══════════════════════════════════════════ */
{
  const l = lecteurDesChamps<Record<string, unknown>>({ a: 1, b: 2 });
  void l.vue.a; void l.vue.absent; void ('c' in l.vue);
  dit('D1', 'il releve les champs lus, presents ou non', ['a', 'absent', 'c'], l.champs());
  const m = lecteurDesChamps<Record<string, unknown>>({ a: 1, b: 2 });
  const copie = { ...m.vue };
  dit('D2', 'une copie entiere se dit * et rend les memes valeurs', ['*', { a: 1, b: 2 }], [m.champs(), copie]);
}

/* ══ E. LE CALCUL REEL DU TRONE ═══════════════════════════════════════ */
const sv = (id: string, priceXof: number): Service => ({ id, categoryId: 'cat-pp', name: `Geste ${id}`, palier: 'Fondation', priceXof, hidePrice: false } as unknown as Service);
const services = [sv('sv-pp-a', 20000), sv('sv-pp-b', 15000)];
const byId = new Map(services.map((s) => [s.id, s]));
const JOUR = '2026-12-16';
const rdvE = (plus: Partial<Appointment> & Record<string, unknown> = {}): Appointment => ({
  id: 'rdv-pp-1', branchId: 'b-pp', clientId: '', clientName: 'Invitee Pp', date: JOUR, time: '10:00', status: 'confirmé',
  serviceIds: ['sv-pp-a', 'sv-pp-b'], depositXof: 5000, depositConfirmed: true, depositConfirmedAt: '2026-12-10T09:00:00.000Z', rappelDuJourLe: '2026-12-16T06:00:00.000Z',
  ...plus,
} as unknown as Appointment);
const ctx = (fiche?: Client) => ({ byId, fiche, bands: [], sets: [], cats: [], tousServices: services, produits: [], maintenantIso: '2026-12-16T08:00:00.000Z' }) as Parameters<typeof laPiecePreparee>[1];
const declare = (a: Appointment) => ({ ...json(a), termineParElle: { le: '2026-12-16T12:00:00.000Z', par: 'whatsapp' }, lienDeReglement: { jeton: 'jeton-pp' } }) as Record<string, unknown>;
const ecrite = (note: PiecePreparee | null, rdv: Record<string, unknown>, fiche: Record<string, unknown> | null = null) =>
  pieceDeLaNotePreparee({ note: json(note), apptId: 'rdv-pp-1', rdv, fiche, id: 'inv-pp', numero: `MND-${an}-0001`, maintenantIso: '2026-12-16T12:00:01.000Z' });

const pE = laPiecePreparee(rdvE(), ctx());
dit('E1', 'la piece preparee : deux lignes au catalogue, le prix a figer, l acompte reconnu', [[20000, 15000], 35000, [5000], 'envoyée', 'b-pp'],
  pE ? [(pE.facture.lines as { unitXof: number }[]).map((l) => l.unitXof), pE.prixAFigerXof, pE.deja.map((d) => d.amountXof), pE.facture.status, pE.facture.branchId] : null);
dit('E2', 'ce qu elle a lu : une liste, avec les prestations, le prix et l acompte, sans le rappel du jour', [true, true, true, true, true, false],
  pE && pE.rdv.champs !== '*' ? [true, ...['serviceIds', 'priceXof', 'depositXof', 'depositConfirmed', 'rappelDuJourLe'].map((k) => (pE.rdv.champs as string[]).includes(k))] : [pE?.rdv.champs]);
console.log(ascii(`       (champs lus du rendez-vous : ${pE ? (pE.rdv.champs === '*' ? '*' : pE.rdv.champs.join(', ')) : '-'})`));
const vE = ecrite(pE, declare(rdvE()));
dit('E3', 'le serveur la reconnait apres la declaration et l aller-retour en base : reste 30 000 F', [true, 30000, 35000, 'rdv-pp-1'],
  vE.ok ? [true, invoiceTotal(vE.piece as unknown as Invoice) - Number(vE.piece.depositCreditXof ?? 0), vE.prixAFigerXof, vE.piece.apptId] : [false, vE.raison]);
dit('E4', 'un rappel envoye apres la preparation ne la fait pas tomber', true, ecrite(pE, declare(rdvE({ rappelDuJourLe: '2026-12-16T11:00:00.000Z' }))).ok);
dit('E5', 'une prestation ajoutee, un versement, un prix pose, une remise : elle tombe', ['rdv-change', 'rdv-change', 'rdv-change', 'rdv-change'], [
  ecrite(pE, declare(rdvE({ serviceIds: ['sv-pp-a'] }))), ecrite(pE, declare(rdvE({ payments: [{ id: 'p', date: JOUR, amountXof: 1000 }] } as never))),
  ecrite(pE, declare(rdvE({ priceXof: 30000 }))), ecrite(pE, declare(rdvE({ discountPct: 10 }))),
].map((v) => (v.ok ? 'ok' : v.raison)));
dit('E6', 'rien a preparer : tout regle, une piece nommee, deja declare, annule, catalogue vide', [null, null, null, null, null], [
  laPiecePreparee(rdvE({ depositXof: 35000 }), ctx()), laPiecePreparee(rdvE({ invoiceId: 'inv-x' } as never), ctx()),
  laPiecePreparee(rdvE({ termineParElle: { le: 'x', par: 'site' } } as never), ctx()), laPiecePreparee(rdvE({ status: 'annulé' }), ctx()),
  laPiecePreparee(rdvE({ serviceIds: ['sv-inconnu'] }), ctx()),
]);
const pFige = laPiecePreparee(rdvE({ priceXof: 30000 }), ctx());
dit('E7', 'un prix deja fige : rien a figer, la piece le suit', [false, 25000],
  pFige ? ['prixAFigerXof' in pFige, ((v) => (v.ok ? invoiceTotal(v.piece as unknown as Invoice) - Number(v.piece.depositCreditXof ?? 0) : -1))(ecrite(pFige, declare(rdvE({ priceXof: 30000 }))))] : null);
const FICHE_E = { id: 'c-pp', name: 'Fiche Pp', branchId: 'b-pp', lockCount: 150, notes: 'n' } as unknown as Client;
const pF = laPiecePreparee(rdvE({ clientId: 'c-pp' }), ctx(FICHE_E));
dit('E8', 'avec sa fiche : son empreinte, une note de fiche qui bouge ne compte pas, archivee oui', ['c-pp', true, 'fiche-changee'], pF ? [
  pF.fiche?.id,
  ecrite(pF, declare(rdvE({ clientId: 'c-pp' })), { ...json(FICHE_E), notes: 'autre' } as Record<string, unknown>).ok,
  ((v) => (v.ok ? 'ok' : v.raison))(ecrite(pF, declare(rdvE({ clientId: 'c-pp' })), { ...json(FICHE_E), archived: true } as Record<string, unknown>)),
] : null);

/* ══ F. LE CABLAGE ════════════════════════════════════════════════════ */
const HOOK = sansCommentaires(lis('src/apps/trone/shell/useLaFinDuRituel.ts'));
dit('F1', 'le Trone prepare les rendez-vous du jour et range la piece sous sa cle', [true, true, true, true], [
  /laPiecePreparee\(a, \{/.test(HOOK),
  /sb\.from\('documents'\)\.upsert\(\{ key: cle, data: p \}\)/.test(HOOK),
  /if \(avant === signature\) continue;/.test(HOOK),
  /\.like\('key', `\$\{PREFIXE_DE_LA_PIECE_PREPAREE\}%`\)\.lt\('data->>jour', aujourdhui\)/.test(HOOK),
]);
dit('F2', 'le Trone ne prepare pas ce qui est declare ou deja couvert', true, /if \(a\.status === 'confirmé' && !a\.termineParElle && !aDejaSaPiece\(a, invoices\)\)/.test(HOOK));
const ACT = sansCommentaires(lis('src/apps/trone/routes/clients/actions.tsx'));
dit('F3', 'une seule piece : « Terminer la seance » et la piece preparee passent par factureNeuveDuRituel', [true, true],
  [/const inv = nouvelleFacture\(factureNeuveDuRituel\(appt, byId, branchId, prixPlein, gesteOf\)\);/.test(ACT),
    /const neuve = factureNeuveDuRituel\(frais, ctx\.byId, a\.branchId, tarifs\.prixPlein, tarifs\.gesteDe, fiche\);/.test(sansCommentaires(lis('src/apps/trone/shell/piece-preparee.ts')))]);
const TER = sansCommentaires(lis('supabase/functions/terminer-et-regler/index.ts'));
const corpsTerminer = TER.slice(TER.indexOf('async function terminer('), TER.indexOf('async function estUneTeteDuCompte'));
dit('F4', 'terminer ecrit la piece preparee avant de dire le reste, sans attendre plus de 3,5 s', [true, true, true],
  [corpsTerminer.indexOf('ecrisLaPiecePreparee(t.ligne.id, t.fiche, maintenant)') > 0 && corpsTerminer.indexOf('ecrisLaPiecePreparee(') < corpsTerminer.indexOf('const restes = ouvertes.map'),
    /await Promise\.race\(\[enRoute, new Promise<void>/.test(corpsTerminer), /const ATTENTE_DE_LA_PIECE_PREPAREE_MS = 3500;/.test(TER)]);
dit('F5', 'le personnel est prevenu en tache de fond : le lien ne l attend plus', [true, false],
  [/enTacheDeFond\(previensLePersonnel\(notificationDeLaFin\(/.test(corpsTerminer), /await previensLePersonnel\(notificationDeLaFin\(/.test(corpsTerminer)]);
const corpsEcris = TER.slice(TER.indexOf('async function ecrisLaPiecePreparee('), TER.indexOf('async function previensLePersonnel'));
dit('F6', 'la fonction reserve sous condition, puis ecrit la piece et son numero', [true, true, true, true], [
  /if \(ligne\.updated_at\) q = q\.eq\('updated_at', ligne\.updated_at\);/.test(corpsEcris),
  /termineParElle: \{ \.\.\.\(d\.termineParElle \?\? \{\}\), pieceLe: le \}/.test(corpsEcris),
  corpsEcris.indexOf("from('appointments').update(") > 0 && corpsEcris.indexOf("from('appointments').update(") < corpsEcris.indexOf("from('invoices').insert("),
  /numeroDeLaPieceSuivante\(await lesNumerosDeLAnnee\(annee\), annee\)/.test(corpsEcris),
]);
dit('F7', 'les copies du serveur sont a jour', [], ecartsDesCopies(process.cwd()).filter((e: string) => e.includes('piece-preparee') || e.includes('terminer-et-regler/index.ts')));
dit('F8', 'le prefixe des documents', 'mnd_piece_preparee:', PREFIXE_DE_LA_PIECE_PREPAREE);

console.log(`\n${vus} controles, ${ko} echec(s).`);
if (ko === 0) console.log('Tout tient.');
