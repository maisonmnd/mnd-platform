/* Le harnais de `verifie-elle-l-a-deja-envoye` (les Portes du paiement,
   L12, 2 décembre 2026) : « Elle l'a déjà envoyé », le MTN noté prouvé.
     ① la règle pure (`reference-mtn-pur.ts`) : la référence normalisée,
        plausible ; le mot ; la famille « momo » tirée du GESTE, jamais du
        texte du moyen ; le pré-contrôle sur les pièces ; la trace à écrire ;
        la réponse du serveur lue sans confiance ;
     ② MoMo Privé ne s'offre plus, ses anciens versements restent lisibles ;
     ③ l'appel au serveur (`reference-mtn.ts`) avec un faux client, puis
        branché sur la base jouée ;
     ④ la base (0281) JOUÉE dans PGlite (BANC_PGLITE=<dossier qui porte
        node_modules/@electric-sql/pglite> ; sans lui, cette partie SAUTE,
        dite) : la même normalisation que le poste, les refus, l'idempotence,
        la libération, les droits, la RLS, l'essai à blanc lui-même.
   Construit par esbuild, une panne à la fois (voir le .mjs). Toutes les
   données sont inventées. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  MOT_LETTRES_MIN, NOM_DU_MTN_NOTE, REF_MTN_MAX, REF_MTN_MIN, attendLePointage, ditCeQuiManqueAuMtnNote, ditLeRefus, estLaTuileMtnMomo, estUnCompteMtnDeLaMaison,
  etatDuMtnNote, exigeLaTraceMomo, familleDeTraceDuGeste, lesMtnNotesAPointer, lueDe, momoSuffit, motPropre, motValide, normaliseLaReference,
  referenceDejaPrise, referencePlausible, referencesDeLaNote, traceMomoAEcrire, verdictDuServeur, type PieceVue,
} from '../src/shared/reference-mtn-pur';
import { lesReferencesEnSuspens, lesReservationsDesVersements, libereLaReference, reserveLaReference } from '../src/shared/reference-mtn';
import { MOYEN_MOMO_PRIVE, avecLesMoyensDeLaMaison, caisseNeuveDuPaiement, caisseProposee, familleDuMoyen } from '../src/shared/caisses-des-caissiers-pur';
import { familleDeTrace, traceDite } from '../src/shared/trace-du-moyen-pur';
import { noteDeLaCapture } from '../src/shared/ia-capture-pur';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let echecs = 0;
/* Comparer sans dépendre de l'ordre des clés d'un objet (la base rend son jsonb trié). */
const range = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(range);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, range((v as Record<string, unknown>)[k])]));
  return v;
};
/* L'étiquette de la passe (vague C : la même série sur 0281 seule, puis sur 0281 + 0299). */
let etiquette = '';
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(range(attendu)) === JSON.stringify(range(obtenu));
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${etiquette}${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const racine = path.resolve(process.env.BANC_RACINE ?? process.cwd());
/* La panne du .mjs, posée EN MÉMOIRE sur ce qui se lit en texte (le SQL). */
const PANNE = process.env.BANC_PANNE ? JSON.parse(process.env.BANC_PANNE) as { fichier: string; cherche: string; remplace: string } : null;
const lis = (rel: string): string => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return PANNE && PANNE.fichier === rel ? t.split(PANNE.cherche).join(PANNE.remplace) : t;
};

/* ══ ① LA RÈGLE PURE ═══════════════════════════════════════════════════ */
dit('le geste s appelle « Elle l a déjà envoyé »', 'Elle l’a déjà envoyé', NOM_DU_MTN_NOTE);
dit('la référence normalisée : sans espaces ni ponctuation, en majuscules ; rien ne reste d une lettre accentuée',
  ['12345678', 'ABC123', '', 'MP0012345', '1234567'],
  [normaliseLaReference('12 34-56.78'), normaliseLaReference('ab-c1 23'), normaliseLaReference(null), normaliseLaReference(' mp.001-2345 '), normaliseLaReference('é1234567')]);
dit('plausible : de 6 à 40 signes, dont un chiffre ; égalité stricte ensuite', [6, 40, false, true, false, true, false],
  [REF_MTN_MIN, REF_MTN_MAX, referencePlausible('12345'), referencePlausible('12-34-56'), referencePlausible('ABCDEFGH'),
    referencePlausible('A'.repeat(39) + '1'), referencePlausible('A'.repeat(40) + '1')]);
dit('le mot : trois lettres au moins (des chiffres seuls ne disent pas qui), espaces resserrés, 80 signes au plus',
  [3, true, false, false, true, true, 'Ama de Calavi', 80],
  [MOT_LETTRES_MIN, motValide('Ama'), motValide('Al'), motValide('1234'), motValide('  A  b  c '), motValide('Ɖɛ́ka'), motPropre('  Ama   de  Calavi '), motPropre('x'.repeat(200)).length]);

/* La famille « momo » vient du GESTE. */
const SA_LISTE = ['MTN MoMo', 'Espèces', 'Carte', 'Chèque', 'MTN Collection'];
dit('le rail MoMoPay touché à la main, ou proposé en secours, exige la référence ou le mot ; un autre rail touché à la main, non',
  [true, true, false, false, false],
  [exigeLaTraceMomo({ aLaMain: 'momopay' }), exigeLaTraceMomo({ rail: 'momopay' }), exigeLaTraceMomo({ aLaMain: 'tapgo', rail: 'momopay' }),
    exigeLaTraceMomo({ rail: 'mtn' }), exigeLaTraceMomo({})]);
/* Les DEUX comptes MTN de la Maison l'exigent (3 décembre 2026) : MoMoPay Maison et MoMo Privé. */
dit('la tuile d un compte MTN de la Maison l exige (MTN MoMo, MoMo Privé) ; jamais « MTN Collection » (posé par le serveur), ni les espèces',
  [true, false, true, false, false],
  [estLaTuileMtnMomo('MTN MoMo', SA_LISTE), estLaTuileMtnMomo('MTN Collection', SA_LISTE), estLaTuileMtnMomo('MoMo Privé', [...SA_LISTE, 'MoMo Privé']),
    estLaTuileMtnMomo('Espèces', SA_LISTE), estLaTuileMtnMomo('', SA_LISTE)]);
dit('le TEXTE du moyen ne rend jamais « momo » : « MTN Collection », « MTN MoMo » écrits ne demandent rien ; le chèque, la carte, le TPE gardent la leur',
  [null, null, null, 'cheque', 'carte', 'kkiapay', 'momo', null],
  [familleDeTraceDuGeste({ methode: 'MTN Collection' }), familleDeTraceDuGeste({ methode: 'MTN MoMo' }), familleDeTraceDuGeste({ methode: 'MTN MoMoPay', rail: 'mtn' }),
    familleDeTraceDuGeste({ methode: 'Chèque' }), familleDeTraceDuGeste({ methode: 'Carte' }), familleDeTraceDuGeste({ methode: 'Carte · KkiaPay' }),
    familleDeTraceDuGeste({ methode: 'Espèces', aLaMain: 'momopay' }), familleDeTraceDuGeste({ methode: 'MTN Collection', tuileDeLaCaisse: 'MTN Collection', methods: SA_LISTE })]);
dit('... et la règle des traces d avant ne connaît pas « momo »', [null, null], [familleDeTrace('MTN MoMo'), familleDeTrace('MTN Collection')]);

/* Le pré-contrôle sur les pièces de la maison. */
const PIECES: PieceVue[] = [
  { id: 'i-trace', number: 'MND-0101', branchId: 'b1', payments: [{ id: 'v-trace', trace: { momo: { ref: '7788990011' } } }] },
  { id: 'i-capture', number: 'MND-0102', branchId: 'b1', payments: [{ id: 'v-capture', note: `${noteDeLaCapture('55 66 77 88')} · reprise` }] },
  { id: 'i-mtn', number: 'MND-0103', branchId: 'b2', reglementsEnLigne: [{ id: 'mtn-r1', transactionId: '4455667788', moyen: 'MTN' }] },
  { id: 'i-kkia', number: 'MND-0104', branchId: 'b1', reglementsEnLigne: [{ id: 'kkia-r1', transactionId: '9988776655', moyen: 'Mobile Money' }] },
  { id: 'i-annulee', number: 'MND-0105', status: 'annulée', branchId: 'b1', payments: [{ id: 'v-ann', trace: { momo: { ref: 'AB123456' } } }] },
];
const prise = (ref: string, o?: { sauf?: string; branchId?: string }) => {
  const d = referenceDejaPrise(ref, PIECES, o);
  return d ? [d.pieceId, d.ou, d.versementId ?? null, !!d.annulee] : null;
};
dit('déjà prise : la trace d un MTN noté (écrite autrement), la note d une capture encaissée, un règlement par MTN posé par le serveur',
  [['i-trace', 'trace', 'v-trace', false], ['i-capture', 'capture', 'v-capture', false], ['i-mtn', 'collecte', 'mtn-r1', false]],
  [prise('77 88-99 00 11'), prise('55667788'), prise('4455-667788')]);
dit('jamais un morceau ni un prolongement (ABC n est pas ABCD) ; jamais le règlement d un autre moyen ; rien d illisible',
  [null, null, null, null, null, null, null],
  [prise('778899001'), prise('77889900112'), prise('5566778'), prise('556677889'), prise('9988776655'), prise('ABCDEFGH'), prise('')]);
dit('la note de capture : le début de la référence à chaque espace, normalisé, sans ce qui suit « · »',
  [['55', '5566', '556677', '55667788'], ['MP123', 'MP123456'], [], []],
  [referencesDeLaNote(`${noteDeLaCapture('55 66 77 88')} · reprise`), referencesDeLaNote(noteDeLaCapture('mp-123 456')),
    referencesDeLaNote(noteDeLaCapture()), referencesDeLaNote('MND PAY · réf. MP123456')]);
dit('le versement qu on écrit ne se refuse pas lui-même ; une pièce annulée garde la sienne ; la maison seule si on la nomme',
  [null, ['i-annulee', 'trace', 'v-ann', true], null, ['i-trace', 'trace', 'v-trace', false]],
  [prise('7788990011', { sauf: 'v-trace' }), prise('ab-123456'), prise('4455667788', { branchId: 'b1' }), prise('7788990011', { branchId: 'b1' })]);

/* La trace à écrire. */
dit('d où vient la référence : la capture lue (la même, normalisée), sinon tapée',
  ['capture', 'tapee', 'capture', 'tapee'],
  [lueDe('55 66 77 88', '55667788'), lueDe('55667789', '55667788'), lueDe('', '55667788'), lueDe('', '')]);
/* 27 décembre 2026 (Yéman : « supprime-moi les références MTN avant validation ») :
   plus rien n'est exigé avant d'encaisser. Sans mot, la ligne s'écrit quand même,
   à pointer ce soir ; une référence refusée reste à côté, marquée. */
dit('la trace : réservée, elle prouve ; refusée, elle reste à côté, marquée, sans rien prouver, avec ou sans mot ; hors ligne, la ligne part à pointer (la référence à côté) ; sans mot ni réserve, à pointer quand même',
  [
    { ref: '55667788', lue: 'capture', aPointer: false },
    { ref: '55667788', lue: 'tapee', mot: 'Ama', aPointer: true, refusee: 'prise' },
    { ref: '55667788', lue: 'tapee', aPointer: true, refusee: 'prise' },
    { ref: '55667788', lue: 'capture', mot: 'Ama', aPointer: true, refusee: 'collecte' },
    { ref: '55667788', lue: 'tapee', mot: 'Ama', aPointer: true },
    { ref: '55667788', lue: 'tapee', aPointer: true },
    { lue: 'tapee', mot: 'Envoi de sa soeur', aPointer: true },
    { lue: 'tapee', aPointer: true },
    { lue: 'tapee', mot: 'Ama', aPointer: true },
  ],
  [
    traceMomoAEcrire({ ref: '55 66 77 88', reservee: true, lue: 'capture' }),
    traceMomoAEcrire({ ref: '55667788', refusee: 'prise', lue: 'tapee', mot: 'Ama' }),
    traceMomoAEcrire({ ref: '55667788', refusee: 'prise', lue: 'tapee' }),
    traceMomoAEcrire({ ref: '55-66-77-88', reservee: true, refusee: 'collecte', lue: 'capture', mot: 'Ama' }),
    traceMomoAEcrire({ ref: '55667788', lue: 'tapee', mot: ' Ama ' }),
    traceMomoAEcrire({ ref: '55667788', lue: 'tapee' }),
    traceMomoAEcrire({ lue: 'tapee', mot: 'Envoi de sa  soeur' }),
    traceMomoAEcrire({ lue: 'tapee', mot: '12' }),
    traceMomoAEcrire({ ref: '1234', reservee: true, lue: 'tapee', mot: 'Ama' }),
  ]);
dit('la trace prouve (référence réservée) ou porte un mot ; une référence refusée ne prouve jamais seule — depuis le 27 déc. 2026 la Caisse n exige rien (traceSuffit), ceci ne dit que l état',
  [true, true, false, false, false, true],
  [momoSuffit({ ref: '55667788', lue: 'capture', aPointer: false }), momoSuffit({ mot: 'Ama', lue: 'tapee', aPointer: true }),
    momoSuffit({ mot: 'A1', lue: 'tapee', aPointer: true }), momoSuffit(null),
    momoSuffit({ ref: '55667788', lue: 'tapee', aPointer: false, refusee: 'prise' }),
    momoSuffit({ ref: '55667788', mot: 'Ama', lue: 'tapee', aPointer: true, refusee: 'prise' })]);
dit('la trace se dit au Trône', ['MTN réf. 55667788', '« Ama » · à pointer', 'MTN réf. 55667788 refusée · « Ama » · à pointer'],
  [traceDite({ momo: { ref: '55667788', lue: 'capture', aPointer: false } }), traceDite({ momo: { mot: 'Ama', lue: 'tapee', aPointer: true } }),
    traceDite({ momo: { ref: '55667788', mot: 'Ama', lue: 'tapee', aPointer: true, refusee: 'prise' } })]);

/* Le pointage du soir (règle pour L14) : TOUT MTN noté à la main, prouvé
   seulement par ce que le serveur porte. */
const RESERVEES = new Map([['v-prouve', '55667788'], ['v-autre-ref', '11112222']]);
const etat = (v: Any, reservees: Map<string, string> | null = RESERVEES, duServeur?: Set<string>) => etatDuMtnNote(v, { reservees, duServeur });
dit('le pointage : sans trace, au mot, refusée, prouvée sans réservation, réservée pour une autre référence : à pointer ; réservée pour ce versement : prouvée ; pointée : rien',
  ['sans-trace', 'sans-trace', 'au-mot', 'au-mot', 'refusee', 'non-reservee', 'non-reservee', 'non-reservee', 'prouvee', 'pointee', 'a-verifier'],
  [etat({ id: 'v1', method: 'MTN MoMo' }), etat({ id: 'v1b', method: 'MTN MoMoPay', trace: { quatre: '1234' } }),
    etat({ id: 'v2', method: 'MTN MoMo', trace: { momo: { mot: 'Ama', lue: 'tapee', aPointer: true } } }),
    etat({ id: 'v2b', method: 'MTN MoMo', trace: { momo: { ref: '99990000', mot: 'Ama', lue: 'tapee', aPointer: true } } }),
    etat({ id: 'v3', method: 'MTN MoMo', trace: { momo: { ref: '55667788', mot: 'Ama', lue: 'tapee', aPointer: true, refusee: 'prise' } } }),
    etat({ id: 'v4', method: 'MTN MoMo', trace: { momo: { ref: '33334444', lue: 'tapee', aPointer: false } } }),
    etat({ id: 'v-autre-ref', method: 'MTN MoMo', trace: { momo: { ref: '55667788', lue: 'tapee', aPointer: false } } }),
    etat({ method: 'MTN MoMo', trace: { momo: { ref: '55667788', lue: 'tapee', aPointer: false } } }),
    etat({ id: 'v-prouve', method: 'MTN MoMo', trace: { momo: { ref: '55-66 77 88', lue: 'capture', aPointer: false } } }),
    etat({ id: 'v6', method: 'MTN MoMo', trace: { momo: { mot: 'Ama', lue: 'tapee', aPointer: true, pointeLe: '2026-12-02T19:00:00Z' } } }),
    etat({ id: 'v-prouve', method: 'MTN MoMo', trace: { momo: { ref: '55667788', lue: 'capture', aPointer: false } } }, null)]);
dit('... jamais les autres moyens, ni un règlement posé par le serveur (« MTN Collection », mtn-…, ceux de reglementsEnLigne) ; MoMo Privé, compte de la Maison, se pointe aussi',
  [null, 'sans-trace', null, null, null, null],
  [etat({ id: 'e1', method: 'Espèces' }), etat({ id: 'p1', method: 'MoMo Privé' }), etat({ id: 'c1', method: 'MTN Collection', cashbox: 'MTN Collection' }),
    etat({ id: 'c2', method: 'MTN MoMo', cashbox: 'MTN Collection' }), etat({ id: 'mtn-abc', method: 'MTN MoMo' }),
    etat({ id: 'srv-1', method: 'MTN MoMo' }, RESERVEES, new Set(['srv-1']))]);
dit('attendLePointage suit l état, pas le drapeau', [true, false, true, false],
  [attendLePointage({ id: 'v1', method: 'MTN MoMo' }, { reservees: RESERVEES }),
    attendLePointage({ id: 'v-prouve', method: 'MTN MoMo', trace: { momo: { ref: '55667788', lue: 'capture', aPointer: false } } }, { reservees: RESERVEES }),
    attendLePointage({ id: 'v4', method: 'MTN MoMo', trace: { momo: { ref: '33334444', lue: 'tapee', aPointer: false } } }, { reservees: RESERVEES }),
    attendLePointage({ id: 'e1', method: 'Espèces' }, { reservees: RESERVEES })]);
/* Lot 3b des demandes de l'équipe (3 décembre 2026) : le MTN que l'équipe
   déclare par WhatsApp passe par la porte (sa trace est dans
   reglementsEnLigne) mais reste noté à la main : au mot, il se pointe. */
dit('un versement de l équipe passé par la porte, au mot : à pointer', ['au-mot', true],
  [etat({ id: 'equipe-enc-r1-x', method: 'MTN MoMo', trace: { momo: { mot: 'Ama', lue: 'tapee', aPointer: true } } }, RESERVEES, new Set(['equipe-enc-r1-x'])),
    attendLePointage({ id: 'equipe-enc-r1-x', method: 'MTN MoMo', trace: { momo: { mot: 'Ama', lue: 'tapee', aPointer: true } } }, { reservees: RESERVEES, duServeur: new Set(['equipe-enc-r1-x']) })]);
const PIECES_DU_SOIR = [
  { id: 'f1', number: 'MND-0201', branchId: 'b1', reglementsEnLigne: [{ id: 'srv-9' }], payments: [
    { id: 'pay-a', date: '2026-12-02', amountXof: 15000, method: 'MTN MoMo' },
    { id: 'v-prouve', date: '2026-12-02', amountXof: 20000, method: 'MTN MoMo', trace: { momo: { ref: '55667788', lue: 'capture' as const, aPointer: false } } },
    { id: 'srv-9', date: '2026-12-02', amountXof: 9000, method: 'MTN MoMo' },
    { id: 'pay-b', date: '2026-12-01', amountXof: 5000, method: 'MTN MoMo' },
    { id: 'pay-c', date: '2026-12-02', amountXof: 7000, method: 'Espèces' },
  ] },
  { id: 'f2', number: 'MND-0202', branchId: 'b2', payments: [{ id: 'pay-d', date: '2026-12-02', amountXof: 3000, method: 'MTN MoMo', trace: { momo: { mot: 'Ama', lue: 'tapee' as const, aPointer: true } } }] },
];
dit('les MTN notés à pointer, du jour, d une maison ; la première passe sans réservations rend ce qu il faut lire',
  [
    [{ pieceId: 'f1', numero: 'MND-0201', versementId: 'pay-a', date: '2026-12-02', montantXof: 15000, etat: 'sans-trace' }],
    [{ pieceId: 'f1', numero: 'MND-0201', versementId: 'pay-a', date: '2026-12-02', montantXof: 15000, etat: 'sans-trace' },
      { pieceId: 'f1', numero: 'MND-0201', versementId: 'v-prouve', date: '2026-12-02', montantXof: 20000, etat: 'a-verifier', ref: '55667788' }],
    ['pay-a', 'pay-d'],
  ],
  [lesMtnNotesAPointer(PIECES_DU_SOIR, { reservees: RESERVEES, du: '2026-12-02', au: '2026-12-02', branchId: 'b1' }),
    lesMtnNotesAPointer(PIECES_DU_SOIR, { reservees: null, du: '2026-12-02', branchId: 'b1' }),
    lesMtnNotesAPointer(PIECES_DU_SOIR, { reservees: RESERVEES, du: '2026-12-02' }).map((x) => x.versementId)]);

/* Ce que le serveur répond, lu sans confiance. */
dit('la réponse du serveur : un oui franc seulement ; une raison inconnue ou un objet illisible sont « illisible » ; « en cours » et la reprise se lisent',
  [{ ok: true, deja: false, ref: 'X1' }, { ok: false, raison: 'prise', pieceId: 'i1', versementId: 'v1' }, { ok: false, raison: 'illisible' }, { ok: false, raison: 'illisible' }, { ok: false, raison: 'illisible' },
    { ok: false, raison: 'prise', pieceId: 'i1', versementId: 'v1', enCours: true }, { ok: true, deja: false, ref: 'X1', reprisDe: 'v0' }, { ok: false, raison: 'collecte' }],
  [verdictDuServeur({ ok: true, deja: false, ref: 'X1' }), verdictDuServeur({ ok: false, raison: 'prise', pieceId: 'i1', versementId: 'v1' }),
    verdictDuServeur({ ok: 'oui', ref: 'X1' }), verdictDuServeur({ ok: false, raison: 'hack' }), verdictDuServeur(null),
    verdictDuServeur({ ok: false, raison: 'prise', pieceId: 'i1', versementId: 'v1', enCours: true }), verdictDuServeur({ ok: true, deja: false, ref: 'X1', reprisDe: 'v0' }),
    verdictDuServeur({ ok: false, raison: 'collecte', enCours: true })]);
dit('l écran dit le refus en clair, la pièce nommée ; une réservation jamais écrite n est pas « encaissée » ; hors ligne, il n offre que le mot',
  [true, true, true, true, true],
  [/déjà encaissée \(MND-0101\)/.test(ditLeRefus('prise', 'MND-0101')), /règlement par MTN déjà posé/.test(ditLeRefus('collecte')),
    /pas encore écrit \(MND-0101\)[^]*libérez-la/.test(ditLeRefus('prise', 'MND-0101', { enCours: true })) && !/encaissée/.test(ditLeRefus('prise', 'MND-0101', { enCours: true })),
    /Hors ligne[^]*un mot/.test(ditCeQuiManqueAuMtnNote(true)), /référence MTN[^]*un mot/.test(ditCeQuiManqueAuMtnNote(false))]);

/* ══ ② LES DEUX COMPTES MTN DE LA MAISON (3 décembre 2026) ═════════════
   La directrice, à la question directe : un MTN noté arrive sur MoMoPay
   Maison OU sur le compte perso MTN MoMo (MoMo Privé). MoMo Privé reste
   offert, à sa place (juste après le MTN MoMo), une fois ; chacun garde sa caisse. */
dit('MoMo Privé reste offert, juste après le MTN MoMo, une seule fois ; KkiaPay le suit',
  [['MTN MoMo', MOYEN_MOMO_PRIVE, 'KkiaPay', 'Espèces'], 1],
  [avecLesMoyensDeLaMaison(['MTN MoMo', 'Espèces']).slice(0, 4),
    avecLesMoyensDeLaMaison(['MTN MoMo', MOYEN_MOMO_PRIVE, 'Espèces']).filter((m) => familleDuMoyen(m) === 'momoPrive').length]);
dit('estUnCompteMtnDeLaMaison : MTN MoMo et MoMo Privé, jamais MTN Collection ni les espèces', [true, true, false, false],
  [estUnCompteMtnDeLaMaison('MTN MoMo'), estUnCompteMtnDeLaMaison(MOYEN_MOMO_PRIVE), estUnCompteMtnDeLaMaison('MTN Collection'), estUnCompteMtnDeLaMaison('Espèces')]);
dit('chaque compte garde sa caisse : sa famille, sa caisse, et la caisse qu un versement retrouve',
  ['momoPrive', 'cb-momo-prive-b1', 'MoMo Privé'],
  [familleDuMoyen('MoMo Privé'), caisseNeuveDuPaiement('momoPrive', 'b1').id,
    caisseProposee({ methode: 'MoMo Privé', aujourdhui: '2026-12-02', dateDuRdv: '2026-12-02', branchId: 'b1', boxes: [] }).caisse]);

/* ══ ③ L'APPEL AU SERVEUR (faux client) ════════════════════════════════ */
type Appel = { nom: string; params: Record<string, unknown> };
const appels: Appel[] = [];
let repond: (a: Appel) => Promise<{ data?: unknown; error?: unknown }> = async () => ({ data: null, error: null });
type Lecture = { table: string; cols: string; col: string; vals: unknown[] };
const lectures: Lecture[] = [];
let lit: (l: Lecture) => Promise<{ data?: unknown; error?: unknown }> = async () => ({ data: [], error: null });
(globalThis as Any).__fauxSupabase = {
  rpc: async (nom: string, params: Record<string, unknown>) => { const a = { nom, params }; appels.push(a); return repond(a); },
  from: (table: string) => ({ select: (cols: string) => ({ in: async (col: string, vals: unknown[]) => { const l = { table, cols, col, vals }; lectures.push(l); return lit(l); } }) }),
};
{
  /* Les réservations des versements, pour le pointage du soir (L14). */
  lit = async (l) => ({ data: (l.vals as string[]).filter((x) => x === 'pay-1').map((x) => ({ ref_normalisee: '55667788', versement_id: x })), error: null });
  const m1 = await lesReservationsDesVersements(['pay-1', 'pay-1', '', 'pay-2']);
  const l1 = lectures.splice(0);
  const m2 = await lesReservationsDesVersements(Array.from({ length: 320 }, (_, i) => `pay-${i}`));
  const l2 = lectures.splice(0).map((l) => l.vals.length);
  const m3 = await lesReservationsDesVersements([]);
  const l3 = lectures.splice(0).length;
  lit = async () => ({ data: null, error: { message: 'permission denied for table references_mtn' } });
  const m4 = await lesReservationsDesVersements(['pay-1']);
  lit = async () => { throw new TypeError('Failed to fetch'); };
  const m5 = await lesReservationsDesVersements(['pay-1']);
  lectures.splice(0);
  dit('les réservations des versements : lues dans references_mtn, par paquets, sans doublon ; une lecture qui échoue rend null (rien de prouvé), jamais une liste vide',
    [[['references_mtn', 'ref_normalisee, versement_id', 'versement_id', ['pay-1', 'pay-2']]], [['pay-1', '55667788']], [150, 150, 20], [['pay-1', '55667788']], [], 0, null, null],
    [l1.map((l) => [l.table, l.cols, l.col, l.vals]), [...(m1 ?? new Map())], l2, [...(m2 ?? new Map())], [...(m3 ?? new Map())], l3, m4, m5]);
  repond = async () => ({ data: [{ ref_normalisee: '91919191', versement_id: 'pay-9', piece_id: 'inv-9', branch_id: 'b1', lue: 'capture', cree_le: '2026-12-02T10:00:00Z', cree_par: 'x', a_vous: true }, { ref_normalisee: 1 }], error: null });
  const s1 = await lesReferencesEnSuspens();
  const sa = appels.splice(0);
  repond = async () => ({ data: null, error: { message: 'Could not find the function public.references_mtn_en_suspens' } });
  const s2 = await lesReferencesEnSuspens(30);
  appels.splice(0);
  dit('les réservations en suspens : 15 minutes par défaut, lues sans confiance ; sans réponse, null',
    [[{ nom: 'references_mtn_en_suspens', params: { p_minutes: 15 } }], [{ ref: '91919191', versementId: 'pay-9', pieceId: 'inv-9', branchId: 'b1', lue: 'capture', creeLe: '2026-12-02T10:00:00Z', aVous: true }], null],
    [sa, s1, s2]);
}
{
  repond = async () => ({ data: { ok: true, deja: false, ref: '55667788' }, error: null });
  const r1 = await reserveLaReference({ ref: '55 66-77 88', versementId: 'pay-1', pieceId: 'inv-1', lue: 'capture', branchId: 'b1' });
  dit('réserver : la référence part normalisée, avec le versement, la pièce, sa lecture et sa maison ; la réponse est lue',
    [[{ nom: 'reserve_la_reference_mtn', params: { p_ref: '55667788', p_versement_id: 'pay-1', p_piece_id: 'inv-1', p_lue: 'capture', p_branch_id: 'b1' } }], { ok: true, deja: false, ref: '55667788' }],
    [appels.splice(0), r1]);
  const r2 = await reserveLaReference({ ref: 'ABCDEFGH', versementId: 'pay-1', pieceId: 'inv-1', lue: 'tapee' });
  dit('une référence illisible ne part pas au serveur', [[], { ok: false, raison: 'illisible' }], [appels.splice(0), r2]);
  repond = async () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } });
  const r3 = await reserveLaReference({ ref: '55667788', versementId: 'pay-1', pieceId: 'inv-1', lue: 'tapee' });
  repond = async () => { throw new TypeError('Failed to fetch'); };
  const r3b = await reserveLaReference({ ref: '55667788', versementId: 'pay-1', pieceId: 'inv-1', lue: 'tapee' });
  repond = async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.reserve_la_reference_mtn' } });
  const r4 = await reserveLaReference({ ref: '55667788', versementId: 'pay-1', pieceId: 'inv-1', lue: 'tapee' });
  repond = async () => ({ data: null, error: { message: 'permission denied for function reserve_la_reference_mtn' } });
  const r5 = await reserveLaReference({ ref: '55667788', versementId: 'pay-1', pieceId: 'inv-1', lue: 'tapee' });
  dit('sans réseau : « hors-ligne » (l écran n offre que le mot) ; la base d avant 0281 : « absente » ; un refus se dit tel quel',
    [{ ok: false, raison: 'hors-ligne' }, { ok: false, raison: 'hors-ligne' }, { ok: false, raison: 'absente' }, { ok: false, raison: 'serveur', erreur: 'permission denied for function reserve_la_reference_mtn' }],
    [r3, r3b, r4, r5]);
  appels.splice(0);
  /* Node 24 pose `navigator` en lecture seule : on le remplace, puis on le rend. */
  const avant = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
  const r6 = await reserveLaReference({ ref: '55667788', versementId: 'pay-1', pieceId: 'inv-1', lue: 'tapee' });
  if (avant) Object.defineProperty(globalThis, 'navigator', avant); else delete (globalThis as Any).navigator;
  dit('le navigateur se sait hors ligne : rien ne part', [[], { ok: false, raison: 'hors-ligne' }], [appels.splice(0), r6]);
  repond = async () => ({ data: { ok: true, deja: false, ref: '55667788' }, error: null });
  await libereLaReference('pay-1');
  dit('libérer : le versement seul', [{ nom: 'libere_la_reference_mtn', params: { p_versement_id: 'pay-1' } }], appels.splice(0));
}

/* ══ ④ LA BASE, DANS PGLITE ════════════════════════════════════════════ */
const MIGRATION = lis('supabase/migrations/0281_les_references_mtn.sql');
const ESSAI = lis('supabase/essai_0281_a_blanc.sql');
const MIGRATION_C = lis('supabase/migrations/0299_la_reference_d_un_credit.sql');
const ESSAI_C = lis('supabase/essai_0299_a_blanc.sql');
dit('la migration est rejouable et ne touche à aucune autre ligne', [true, true, true, false, false],
  [/create table if not exists public\.references_mtn/.test(MIGRATION), /drop policy if exists equipe_lit on public\.references_mtn;/.test(MIGRATION),
    !/create function /i.test(MIGRATION), /\b(update|delete from|insert into) public\.(invoices|collectes_mtn|appointments)\b/i.test(MIGRATION),
    /create trigger/i.test(MIGRATION)]);
dit('l essai à blanc s annule toujours', true, /raise exception 'ESSAI 0281 : %\. Tout est annule\.'/.test(ESSAI));

const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                           (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create table public.staff (user_id uuid primary key, name text, role text not null default 'maitre');
  create or replace function public.is_staff() returns boolean
  language sql stable security definer set search_path = public as $$
    select exists (select 1 from public.staff where user_id = auth.uid());
  $$;
  create or replace function public.est_direction() returns boolean
  language sql stable security definer set search_path = public as $$
    select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant'));
  $$;
  -- La porte du serveur, recopiée de 0266 (passée en base le 2 décembre 2026).
  create or replace function public.porte_du_serveur() returns boolean
  language plpgsql stable security invoker set search_path = public, pg_temp as $$
  declare v_claims jsonb;
  begin
    begin v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
    exception when others then return false; end;
    return v_claims is null or coalesce(v_claims ->> 'role', '') = 'service_role';
  end $$;
  revoke all on function public.porte_du_serveur() from public, anon, authenticated;
  create table public.branches (id text primary key, data jsonb);
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  -- Ce que 0299 lit pour juger « écrite » selon le porteur (vague C) ; vides ici.
  create table public.subscribers (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.cartes_cadeaux (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.credit_movements (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.payments (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.collectes_mtn (
    reference uuid primary key, genre text not null, origine text not null, rdv_id text, piece_id text, branch_id text,
    msisdn text not null, montant_xof integer not null, reste_xof integer not null default 0, pourboire_xof integer not null default 0,
    frais_ajoutes_xof integer not null default 0, etat text not null default 'demande', demande_par text not null,
    demande_le timestamptz not null default now(), transaction_mtn text);
  insert into public.branches values ('b1', '{}'), ('b2', '{}');
  insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-0000000000a1', 'souverain'), ('00000000-0000-0000-0000-0000000000b2', 'maitre'),
    ('00000000-0000-0000-0000-0000000000c3', 'maitre');
`;
const DIRECTION = '00000000-0000-0000-0000-0000000000a1';
const EQUIPE = '00000000-0000-0000-0000-0000000000b2';
const EQUIPE2 = '00000000-0000-0000-0000-0000000000c3';
const DEHORS = '00000000-0000-0000-0000-0000000000d4';

async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
/* PGlite se croit dans un navigateur quand `window` existe (les cales du
   bundle) : on la lui cache le temps qu'elle démarre. */
const fenetre = (globalThis as Any).window;
delete (globalThis as Any).window;
const PGlite = await laBase();
if (!PGlite) {
  (globalThis as Any).window = fenetre;
  console.log('SAUTE la base jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  /* VAGUE C (17 décembre 2026, 0299) : la même série, jouée DEUX fois ; sur
     0281 seule, puis sur 0281 et 0299 par-dessus. `reserve_la_reference_mtn`
     et `libere_la_reference_mtn` y deviennent des enveloppes, à signature
     inchangée : elles doivent rendre exactement les mêmes réponses. */
  for (const avecC of [false, true]) {
    etiquette = avecC ? '[0281+0299] ' : '';
    /* PGlite démarre sans `window` (voir plus haut). */
    if (avecC) delete (globalThis as Any).window;
    const base = new PGlite();
    await base.exec(MAISON);
    (globalThis as Any).window = fenetre;
    let erreur: string | null = null;
    try { await base.exec(MIGRATION); if (avecC) await base.exec(MIGRATION_C); } catch (e) { erreur = String((e as Error)?.message ?? e); }
    dit('B0 la migration passe', null, erreur);
    let rejeu: string | null = null;
    /* Sur 0299, rejouer 0281 rendrait ses anciens corps : c'est 0299 qui se rejoue. */
    try { await base.exec(avecC ? MIGRATION_C : MIGRATION); } catch (e) { rejeu = String((e as Error)?.message ?? e); }
    dit('B0 ... et se rejoue sans erreur', null, rejeu);
    if (!erreur) {
      const q = async (sql: string, p: unknown[] = []) => (await base.query(sql, p)).rows as Any[];
      const un = async (sql: string, p: unknown[] = []) => (await q(sql, p))[0];
      /* Comme PostgREST : le rôle et les droits du jeton. */
      const comme = async (role: 'anon' | 'authenticated' | 'service_role', sub?: string) => {
        await q('reset role');
        await q("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role, ...(sub ? { sub } : {}) })]);
        await q("select set_config('request.jwt.claim.sub', $1, false)", [sub ?? '']);
        await q(`set role ${role}`);
      };
      const enSuper = async () => { await q('reset role'); };
      const reserve = async (ref: string, v: string, p: string, lue = 'tapee', br: string | null = null) =>
        (await un('select public.reserve_la_reference_mtn($1, $2, $3, $4, $5) as r', [ref, v, p, lue, br])).r;
      const libere = async (v: string) => (await un('select public.libere_la_reference_mtn($1) as r', [v])).r;
      /* « refus » : la base refuse le droit ; sinon son message, ou null si elle a laissé faire. */
      const echoue = async (sql: string, p: unknown[] = []) => {
        try { await q(sql, p); return null; } catch (e) { const m = String((e as Error)?.message ?? e); return /^permission denied for (table|function) /.test(m) ? 'refus' : m; }
      };

      /* La forme : la base et le poste, au signe près. */
      const ECHANTILLONS = ['12 34-56.78', 'ab-c1 23', '', ' mp.001-2345 ', 'é1234567', 'ÀBC-123_456', '０１２３４５', 'x\ty\nz 9', 'A'.repeat(39) + '1', 'A'.repeat(40) + '1', '12345', 'ABCDEFGH'];
      const formeBase = [];
      for (const s of ECHANTILLONS) formeBase.push([(await un('select public.normalise_reference_mtn($1) as n', [s])).n, (await un('select public.reference_mtn_plausible($1) as p', [s])).p]);
      dit('B1 la normalisation et la plausibilité de la base sont celles du poste, signe pour signe', ECHANTILLONS.map((s) => [normaliseLaReference(s), referencePlausible(s)]), formeBase);
      const NOTES = [`${noteDeLaCapture('55 66 77 88')} · reprise`, noteDeLaCapture('mp-123 456'), noteDeLaCapture(), 'MND PAY · réf. MP123456', 'Capture lue · réf.  AB 12 · x · y', 'capture LUE · réf. ab12cd', null];
      const notesBase = [];
      for (const n of NOTES) notesBase.push(((await un('select public.references_de_la_note($1) as r', [n])).r as string[]).slice().sort());
      dit('B1 ... et la lecture d une note de capture aussi', NOTES.map((n) => referencesDeLaNote(n).slice().sort()), notesBase);

      /* Les pièces et le règlement par MTN, posés par le service. */
      await q("insert into public.invoices (id, branch_id, data) values ('i1', 'b1', $1::jsonb), ('i3', 'b1', $2::jsonb), ('i4', 'b2', $3::jsonb)", [
        JSON.stringify({ id: 'i1', kind: 'facture', status: 'envoyée', payments: [] }),
        JSON.stringify({ id: 'i3', kind: 'facture', status: 'envoyée', payments: [{ id: 'v5', amountXof: 1000, method: 'MTN MoMo' }] }),
        JSON.stringify({ id: 'i4', kind: 'facture', status: 'annulée', payments: [
          { id: 'v8', amountXof: 1000, method: 'MTN MoMo', note: `${noteDeLaCapture('81 81 81')} · reprise` },
          { id: 'v9', amountXof: 1000, method: 'MTN MoMo', trace: { momo: { ref: '82828282', lue: 'tapee', mot: 'Ama', aPointer: true } } },
        ] }),
      ]);
      await q(`insert into public.collectes_mtn (reference, genre, origine, rdv_id, piece_id, branch_id, msisdn, montant_xof, reste_xof, demande_par, etat, transaction_mtn)
        values (gen_random_uuid(), 'reglement', 'comptoir', 'r2', 'i2', 'b1', '2290197000012', 1000, 1000, 'banc', 'recu', 'tx-77-77-77')`);

      await comme('authenticated', EQUIPE);
      dit('B2 une référence se réserve, sa maison tirée de la pièce ; rejouée pour le même versement : « déjà »',
        [{ deja: false, ok: true, ref: '55667788' }, ['b1', 'capture', EQUIPE], { deja: true, ok: true, ref: '55667788' }],
        [await reserve('55 66-77 88', 'v1', 'i1', 'capture'),
          await (async () => { await enSuper(); const r = await un("select branch_id, lue, cree_par from public.references_mtn where ref_normalisee = '55667788'"); await comme('authenticated', EQUIPE); return [r?.branch_id, r?.lue, r?.cree_par]; })(),
          await reserve('556677-88', 'v1', 'i1', 'capture')]);
      dit('B3 la même, écrite autrement, pour un autre versement : refusée, la pièce et le versement qui la portent rendus (pas encore écrit : « en cours ») ; ABC n est pas ABCD',
        [{ ok: false, pieceId: 'i1', raison: 'prise', versementId: 'v1', enCours: true }, true, true],
        [await reserve('55.66.77.88', 'v2', 'i9', 'tapee', 'b2'), (await reserve('556677889', 'v2', 'i9', 'tapee', 'b2')).ok, (await reserve('5566778', 'v3', 'i9')).ok]);
      dit('B3 ... sa maison, quand la pièce n est pas encore en base : celle que le poste donne', 'b2',
        await (async () => { await enSuper(); const r = await un("select branch_id from public.references_mtn where ref_normalisee = '556677889'"); await comme('authenticated', EQUIPE); return r?.branch_id; })());
      dit('B4 illisible, sans versement, sans pièce : refusés',
        ['illisible', 'illisible', 'sans_versement', 'sans_piece'],
        [(await reserve('AB-12', 'v4', 'i1')).raison, (await reserve('ABCDEFGH', 'v4', 'i1')).raison, (await reserve('11223344', '  ', 'i1')).raison, (await reserve('11223344', 'v4', '')).raison]);
      dit('B5 la transaction d un règlement par MTN : refusée, sa pièce rendue',
        { ok: false, pieceId: 'i2', raison: 'collecte' }, await reserve('TX777777', 'v4', 'i1'));
      dit('B6 déjà écrite sur une pièce (capture encaissée, MTN noté hors ligne, pièce annulée comprise) : refusée ; pour le versement qui la porte, non',
        [{ ok: false, pieceId: 'i4', raison: 'prise', versementId: 'v8' }, { ok: false, pieceId: 'i4', raison: 'prise', versementId: 'v9' }, true],
        [await reserve('818181', 'v10', 'i1'), await reserve('8282 8282', 'v10', 'i1'), (await reserve('82828282', 'v9', 'i4')).ok]);
      dit('B7 un versement pas encore écrit change de référence : l ancienne se libère, il n en tient qu une',
        [true, false, 1],
        [(await reserve('51515151', 'v1', 'i1')).ok,
          await (async () => { await enSuper(); const r = !!(await un("select 1 as x from public.references_mtn where ref_normalisee = '55667788'")); await comme('authenticated', EQUIPE); return r; })(),
          await (async () => { await enSuper(); const r = Number((await un("select count(*)::int as n from public.references_mtn where versement_id = 'v1'")).n); await comme('authenticated', EQUIPE); return r; })()]);
      dit('B8 écrit sur sa pièce, un versement garde sa référence : il n en change pas, elle ne se libère pas',
        [true, 'versement_ecrit', 'versement_ecrit', true],
        [(await reserve('55555555', 'v5', 'i3')).ok, (await reserve('56565656', 'v5', 'i3')).raison, (await libere('v5')).raison,
          await (async () => { await enSuper(); const r = !!(await un("select 1 as x from public.references_mtn where ref_normalisee = '55555555'")); await comme('authenticated', EQUIPE); return r; })()]);
      dit('B9 libérer la réservation d une écriture qui a échoué : libre, une seconde fois « déjà », et elle se reprend',
        [{ deja: false, ok: true, ref: '51515151' }, { deja: true, ok: true, ref: '' }, true],
        [await libere('v1'), await libere('v1'), (await reserve('51515151', 'v6', 'i1')).ok]);
      await comme('authenticated', EQUIPE2);
      const autre = (await libere('v6')).raison;
      /* La garde de libérer ne se contourne pas en changeant la référence (revue du 3 décembre). */
      const change = (await reserve('61616161', 'v6', 'i1')).raison;
      const tient = await (async () => {
        await enSuper();
        const r = [!!(await un("select 1 as x from public.references_mtn where ref_normalisee = '51515151' and versement_id = 'v6'")),
          !!(await un("select 1 as x from public.references_mtn where ref_normalisee = '61616161'"))];
        return r;
      })();
      await comme('authenticated', DIRECTION);
      const directionChange = (await reserve('62626262', 'v6', 'i1')).ok;
      const direction = (await libere('v6')).ok;
      dit('B10 une autre de l équipe ne libère pas la réservation d une collègue, ni ne lui change sa référence ; la direction, si',
        ['pas_a_vous', 'pas_a_vous', [true, false], true, true], [autre, change, tient, directionChange, direction]);

      /* La réservation restée en route : le Trône écrit d'abord sur le poste,
         la pièce part ensuite ; l'écriture refusée plus tard, personne ne libère. */
      await comme('authenticated', EQUIPE);
      const h1 = await reserve('91919191', 'v11', 'i1');
      const h2 = await reserve('91 91 91 91', 'v12', 'i1');
      await enSuper();
      await q("update public.references_mtn set cree_le = now() - interval '20 minutes' where ref_normalisee in ('91919191', '55555555')");
      await comme('authenticated', EQUIPE);
      const sus = (await q('select ref_normalisee, versement_id, a_vous from public.references_mtn_en_suspens(15) order by ref_normalisee')).map((r: Any) => [r.ref_normalisee, r.versement_id, r.a_vous]);
      const sus60 = (await q('select * from public.references_mtn_en_suspens(60)')).length;
      const h3 = (await reserve('91919191', 'v12', 'i3')).raison;
      const h4 = await reserve('55555555', 'v14', 'i3');
      await comme('authenticated', EQUIPE2);
      const susAutre = (await q('select ref_normalisee, a_vous from public.references_mtn_en_suspens()')).map((r: Any) => [r.ref_normalisee, r.a_vous]);
      const h5 = (await reserve('91919191', 'v13', 'i1')).raison;
      await comme('authenticated', EQUIPE);
      const h6 = await reserve('91919191', 'v12', 'i1');
      const apres = await (async () => { await enSuper(); const r = (await q("select versement_id from public.references_mtn where ref_normalisee = '91919191'")).map((x: Any) => x.versement_id); await comme('authenticated', EQUIPE); return r; })();
      dit('B16 une réservation jamais écrite : « en cours » dans le même geste ; en suspens passé 15 minutes (jamais une pièce écrite) ; reprise par son autrice sur la même pièce seulement',
        [{ ok: true, deja: false, ref: '91919191' }, { ok: false, raison: 'prise', pieceId: 'i1', versementId: 'v11', enCours: true },
          [['91919191', 'v11', true]], 0, 'prise', { ok: false, raison: 'prise', pieceId: 'i3', versementId: 'v5' },
          [['91919191', false]], 'prise', { ok: true, deja: false, ref: '91919191', reprisDe: 'v11' }, ['v12']],
        [h1, h2, sus, sus60, h3, h4, susAutre, h5, h6, apres]);

      await comme('authenticated', DEHORS);
      dit('B11 un compte hors de l équipe : refusé, et la table lui est muette, comme ses réservations en suspens', ['equipe', 'equipe', 0, 0],
        [(await reserve('71717171', 'v7', 'i1')).raison, (await libere('v6')).raison, (await q('select * from public.references_mtn')).length,
          (await q('select * from public.references_mtn_en_suspens(0)')).length]);
      await comme('authenticated', EQUIPE);
      dit('B12 l équipe lit la table ; elle ne l écrit jamais elle-même ; l aide de la pièce lui reste fermée',
        [true, 'refus', 'refus', 'refus', 'refus'],
        [(await q('select * from public.references_mtn')).length > 0,
          await echoue("insert into public.references_mtn (ref_normalisee, versement_id, piece_id) values ('99999999', 'vx', 'i1')"),
          await echoue("delete from public.references_mtn"),
          await echoue("select public.versement_mtn_ecrit('i1', 'v1')"),
          await echoue("select * from public.reference_mtn_sur_les_pieces('55555555', 'v0')")]);
      await comme('anon');
      dit('B13 anon n appelle aucune des fonctions et ne lit pas la table',
        ['refus', 'refus', 'refus', 'refus'],
        [await echoue("select public.reserve_la_reference_mtn('11223344', 'v', 'i1')"), await echoue("select public.libere_la_reference_mtn('v')"),
          await echoue('select * from public.references_mtn'), await echoue('select * from public.references_mtn_en_suspens(0)')]);

      /* ③ bis · L'appel du poste, branché sur la base : le même chemin que le Trône. */
      await comme('authenticated', EQUIPE);
      repond = async (a) => {
        try {
          const noms = Object.keys(a.params);
          const args = noms.map((n, i) => `${n} => $${i + 1}`).join(', ');
          const vals = noms.map((n) => a.params[n]);
          /* Une fonction qui rend des lignes se lit comme une table (PostgREST). */
          if (a.nom === 'references_mtn_en_suspens') return { data: await q(`select * from public.${a.nom}(${args})`, vals), error: null };
          const r = await un(`select public.${a.nom}(${args}) as r`, vals);
          return { data: r.r, error: null };
        } catch (e) { return { data: null, error: { message: String((e as Error)?.message ?? e) } }; }
      };
      lit = async (l) => {
        try {
          if (!/^[a-z_]+$/.test(l.table) || !/^[a-z_, ]+$/.test(l.cols) || !/^[a-z_]+$/.test(l.col)) throw new Error('lecture inattendue');
          return { data: await q(`select ${l.cols} from public.${l.table} where ${l.col} = any($1::text[])`, [l.vals]), error: null };
        } catch (e) { return { data: null, error: { message: String((e as Error)?.message ?? e) } }; }
      };
      const p1 = await reserveLaReference({ ref: '33 44 55 66', versementId: 'pay-b1', pieceId: 'i1', lue: 'capture', branchId: 'b1' });
      const p2 = await reserveLaReference({ ref: '33-44-55-66', versementId: 'pay-b2', pieceId: 'i1', lue: 'tapee', branchId: 'b1' });
      const p3 = await libereLaReference('pay-b1');
      const p4 = await reserveLaReference({ ref: '33445566', versementId: 'pay-b2', pieceId: 'i1', lue: 'tapee', branchId: 'b1' });
      dit('B14 le poste, branché sur la base : réservée, refusée à un autre versement (la pièce nommée), libérée, reprise',
        [{ ok: true, deja: false, ref: '33445566' }, { ok: false, raison: 'prise', pieceId: 'i1', versementId: 'pay-b1', enCours: true }, { ok: true, deja: false, ref: '33445566' }, { ok: true, deja: false, ref: '33445566' }],
        [p1, p2, p3, p4]);
      /* Le pointage du soir lit la base comme l'écran la lira (la RLS comprise). */
      await enSuper();
      await q("update public.references_mtn set cree_le = now() - interval '30 minutes' where ref_normalisee = '91919191'");
      await comme('authenticated', EQUIPE);
      const lu = await lesReservationsDesVersements(['v12', 'v5', 'pay-b2', 'personne']);
      const enSuspens = (await lesReferencesEnSuspens()) ?? [];
      await comme('authenticated', DEHORS);
      const luDehors = await lesReservationsDesVersements(['v12', 'v5']);
      dit('B17 le poste lit les réservations de ses versements et celles en suspens ; hors de l équipe, rien',
        [[['pay-b2', '33445566'], ['v12', '91919191'], ['v5', '55555555']], [['91919191', 'v12', 'i1', 'b1', true]], []],
        [[...(lu ?? new Map())].sort(), enSuspens.map((s) => [s.ref, s.versementId, s.pieceId, s.branchId, s.aVous]), [...(luDehors ?? new Map([['null', 'null']]))]]);
      await enSuper();

      /* LE SERVEUR AUSSI (3 décembre 2026) : une fonction Edge, clé de service,
         réserve pour l'équipe qui déclare par WhatsApp ; elle dit qui (p_par),
         et ne touche qu'à ce que ce même déclarant a réservé. */
      await comme('service_role');
      const s1 = (await un("select public.reserve_la_reference_mtn('77 88 99 00', 'srv-v1', 'i1', 'tapee', 'b1') as r")).r;
      const s2 = (await un("select public.reserve_la_reference_mtn('77 88 99 00', 'srv-v1', 'i1', 'tapee', 'b1', 'Awa') as r")).r;
      const s3 = (await un("select public.reserve_la_reference_mtn('77889900', 'srv-v1', 'i1', 'tapee', 'b1', 'Awa') as r")).r;
      const s4 = (await un("select public.libere_la_reference_mtn('srv-v1', 'Bintou') as r")).r;
      await enSuper();
      const tenue = await un("select cree_par, declare_par from public.references_mtn where versement_id = 'srv-v1'");
      await comme('authenticated', EQUIPE);
      const s5 = await libere('srv-v1');
      await comme('authenticated', DIRECTION);
      const s6 = (await un("select public.reserve_la_reference_mtn('77889900', 'v-autre', 'i1') as r")).r;
      await comme('service_role');
      const s7 = (await un("select public.libere_la_reference_mtn('srv-v1', 'Awa') as r")).r;
      await enSuper();
      dit('B18 le serveur réserve en disant qui ; sans qui, refusé ; rejoué, « deja » ; un autre déclarant ni l équipe ne libèrent ; la référence reste prise ; le même déclarant libère',
        /* L'ordre des clés est celui que rend jsonb. */
        [{ ok: false, raison: 'sans_qui' }, { ok: true, ref: '77889900', deja: false }, { ok: true, ref: '77889900', deja: true },
          { ok: false, raison: 'pas_a_vous', pieceId: 'i1', versementId: 'srv-v1' }, { cree_par: null, declare_par: 'Awa' },
          { ok: false, raison: 'pas_a_vous', pieceId: 'i1', versementId: 'srv-v1' }, 'prise', { ok: true, ref: '77889900', deja: false }],
        [s1, s2, s3, s4, tenue, s5, s6.raison, s7]);

      /* L'essai à blanc lui-même, sur cette base. */
      let issue = '';
      try { await base.exec(ESSAI); } catch (e) { issue = String((e as Error)?.message ?? e); }
      dit('B15 l essai à blanc tient, et s annule (rien ne reste)', [true, 0],
        [/^ESSAI 0281 : TIENT/.test(issue) ? true : issue, Number((await un("select count(*)::int as n from public.references_mtn where ref_normalisee like 'ESSAI%'")).n)]);
      if (avecC) {
        let issueC = '';
        try { await base.exec(ESSAI_C); } catch (e) { issueC = String((e as Error)?.message ?? e); }
        dit('B15 l essai à blanc de 0299 tient sur cette base, et s annule', [true, 0],
          [/^ESSAI 0299 : TIENT/.test(issueC) ? true : issueC, Number((await un("select count(*)::int as n from public.references_mtn where ref_normalisee like 'ESSAI%'")).n)]);
      }
    }
    await base.close();
  }
  etiquette = '';
}

if (echecs) { console.log(`\n${echecs} controle(s) en echec.`); process.exitCode = 1; }
else console.log('\n« Elle l a déjà envoyé » tient.');
process.exit(echecs ? 1 : 0);
