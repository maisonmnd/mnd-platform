/* Le harnais de `verifie-la-reference-d-un-credit` (les Portes du paiement,
   vague C, 17 décembre 2026) : la référence d'un crédit, gardée au serveur.
     ① la règle pure (`reference-d-un-credit-pur.ts`) : le porteur de chaque
        crédit, la référence exigée (jamais le mot seul), hors ligne refusé,
        la réponse du serveur lue sans confiance et dite en clair (par quoi
        elle est prise), la trace écrite ;
     ② la forme KkiaPay et les réservations dans les reçus proposés
        (`tpe-kkiapay-pur.ts`) ;
     ③ l'appel (`reference-d-un-credit.ts`) avec un faux client, puis branché
        sur la base jouée ;
     ④ la base (0281 puis 0299) JOUÉE dans PGlite (BANC_PGLITE=<dossier qui
        porte node_modules/@electric-sql/pglite> ; sans lui, cette partie
        SAUTE, dite) : la garde d'empreinte recalculée, les quatre porteurs,
        la double réservation, le registre `payments`, les transactions déjà
        sur une pièce, la libération d'une orpheline selon le porteur, les
        réservations en suspens, les droits, le serveur qui dit qui ; les
        enveloppes de 0281 INCHANGÉES (une même série jouée sur 0281 seule
        puis sur 0281 + 0299 : mêmes réponses, mêmes lignes ; une seule
        signature, les mêmes droits ; l'appel nommé de whatsapp-automate) ;
        l'essai à blanc (le même bloc que la migration, TIENT avant et après) ;
     ⑤ le câblage, lu dans la vente : la référence réservée AVANT chaque
        écrivain, rendue à l'abandon, le refus dit ; la note de la capture ;
        la santé en direct ; les reçus KkiaPay réservés ; la preuve sur la
        carte et le dépôt.
   Construit par esbuild, une panne à la fois (voir le .mjs). Toutes les
   données sont inventées. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  REFERENCE_EXIGEE, apresLaReservationDuCredit, avantDeReserverLeCredit, ditLeRefusDuCredit, fournisseurDe, laReferenceDuCreditSuffit,
  peutEtreReserveeAuCredit, porteurDuCredit, quiLaTient, referenceGardee, traceDuCredit, verdictDuCredit,
} from '../src/shared/reference-d-un-credit-pur';
import { libereLaReferenceDuCredit, reserveLaReferenceDuCredit } from '../src/shared/reference-d-un-credit';
import { estDejaPrise, normaliseLaReferenceKkiapay, recusAProposer, referenceKkiapayPlausible, refsDejaPrises } from '../src/shared/tpe-kkiapay-pur';
import { normaliseLaReference, referencePlausible } from '../src/shared/reference-mtn-pur';
import { creditDeLaCarte, idDuCredit, type CarteCadeau } from '../src/shared/cartes-cadeaux-pur';
import { depotAEcrire, NOTE_CAGNOTTE } from '../src/shared/avoir-a-verser-pur';
import { traceDite, type TraceDuMoyen } from '../src/shared/trace-du-moyen-pur';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let echecs = 0;
let controles = 0;
/* Comparer sans dépendre de l'ordre des clés d'un objet (la base rend son jsonb trié). */
const range = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(range);
  if (v && typeof v === 'object' && !(v instanceof Date)) return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, range((v as Record<string, unknown>)[k])]));
  return v;
};
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  controles += 1;
  const ok = JSON.stringify(range(attendu)) === JSON.stringify(range(obtenu));
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const racine = path.resolve(process.env.BANC_RACINE ?? process.cwd());
/* La panne du .mjs, posée EN MÉMOIRE sur ce qui se lit en texte (le SQL, la vente). */
const PANNE = process.env.BANC_PANNE ? JSON.parse(process.env.BANC_PANNE) as { fichier: string; cherche: string; remplace: string } : null;
const lis = (rel: string, avecLaPanne = true): string => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return avecLaPanne && PANNE && PANNE.fichier === rel ? t.split(PANNE.cherche).join(PANNE.remplace) : t;
};

/* ══ ① LA RÈGLE PURE ═══════════════════════════════════════════════════ */
dit('A1 le porteur : l échéance porte le contrat, sous l identifiant du geste ; la carte, son crédit `cre-<carte>` (la neuve naît sous le geste) ; l avoir, le compte crédité',
  [{ porteur: 'contrat', porteurId: 's1', versementId: 'pay-1' }, { porteur: 'carte', porteurId: 'k1', versementId: 'cre-k1' },
    { porteur: 'carte', porteurId: 'kc-9', versementId: 'cre-kc-9' }, { porteur: 'depot', porteurId: 'family:f1', versementId: 'cm-1' },
    { porteur: 'depot', porteurId: 'client:c1', versementId: 'cm-2' }],
  [porteurDuCredit({ genre: 'echeance', subId: 's1' }, { idDuGeste: 'pay-1' }), porteurDuCredit({ genre: 'carte', carteId: 'k1' }, { idDuGeste: 'k1' }),
    porteurDuCredit({ genre: 'carte', carteId: null }, { idDuGeste: 'kc-9' }), porteurDuCredit({ genre: 'verser-avoir' }, { idDuGeste: 'cm-1', compte: { type: 'family', id: 'f1' } }),
    porteurDuCredit({ genre: 'verser-avoir' }, { idDuGeste: 'cm-2', compte: { type: 'client', id: 'c1' } })]);
dit('A1 ... sans geste, sans contrat, sans compte : aucun porteur (rien ne s écrit)', [null, null, null],
  [porteurDuCredit({ genre: 'echeance', subId: 's1' }, { idDuGeste: ' ' }), porteurDuCredit({ genre: 'echeance', subId: '' }, { idDuGeste: 'pay-1' }),
    porteurDuCredit({ genre: 'verser-avoir' }, { idDuGeste: 'cm-1', compte: null })]);
dit('A1 ... le crédit d une carte est celui que son écrivain pose', idDuCredit('k1'), porteurDuCredit({ genre: 'carte', carteId: 'k1' }, { idDuGeste: 'k1' })?.versementId);
dit('A2 le fournisseur : MTN noté (momo), KkiaPay (reçu ou TPE) ; rien d autre', ['mtn', 'kkiapay', null, null, null],
  [fournisseurDe('momo'), fournisseurDe('kkiapay'), fournisseurDe('cheque'), fournisseurDe('carte'), fournisseurDe(undefined)]);
const mot = { mot: 'Ama de Calavi', lue: 'tapee', aPointer: true } as Any;
dit('A3 un crédit exige la référence : le mot seul ne suffit pas ; une référence refusée non plus ; KkiaPay, sa référence lisible', [false, true, false, false, true, false],
  [laReferenceDuCreditSuffit('mtn', { momo: mot }), laReferenceDuCreditSuffit('mtn', { momo: { ref: '55 66-77 88', lue: 'tapee', aPointer: true, mot: 'Ama' } as Any }),
    laReferenceDuCreditSuffit('mtn', { momo: { ref: '55667788', lue: 'tapee', aPointer: true, mot: 'Ama', refusee: 'prise' } as Any }),
    laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'abc' } } as TraceDuMoyen), laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'rcp_7757889838121264' } } as TraceDuMoyen),
    laReferenceDuCreditSuffit('kkiapay', undefined)]);
dit('A4 avant de réserver : sans référence, la règle dite ; hors ligne, refusé ; une référence lue part normalisée, avec sa lecture',
  [{ k: 'refus', message: REFERENCE_EXIGEE.mtn }, true, true, { k: 'reserver', fournisseur: 'mtn', ref: '55667788', lue: 'capture' },
    { k: 'refus', message: REFERENCE_EXIGEE.kkiapay }, { k: 'reserver', fournisseur: 'kkiapay', ref: 'ABC12345', lue: 'recu' },
    { k: 'reserver', fournisseur: 'kkiapay', ref: '7757889838121264', lue: 'tapee' }, true],
  [avantDeReserverLeCredit('mtn', { momo: mot }, { horsLigne: false }),
    (() => { const a = avantDeReserverLeCredit('mtn', { momo: { ref: '55667788', lue: 'tapee', aPointer: true, mot: 'x' } as Any }, { horsLigne: true }); return a.k === 'refus' && /Hors ligne/.test(a.message); })(),
    (() => { const a = avantDeReserverLeCredit('mtn', { momo: { ref: '55667788', lue: 'tapee', aPointer: true, refusee: 'collecte' } as Any }, { horsLigne: false }); return a.k === 'refus' && /Payer par MTN/.test(a.message); })(),
    avantDeReserverLeCredit('mtn', { momo: { ref: '55 66-77 88', lue: 'capture', aPointer: true } as Any }, { horsLigne: false }),
    avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: '' } } as TraceDuMoyen, { horsLigne: false }),
    avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: 'rcp_abc12345', choisi: true } } as TraceDuMoyen, { horsLigne: false }),
    avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: '7757 8898 3812 1264' } } as TraceDuMoyen, { horsLigne: false }),
    (() => { const a = avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: 'abc12345' } } as TraceDuMoyen, { horsLigne: true }); return a.k === 'refus' && /Hors ligne/.test(a.message); })()]);
dit('A5 la réponse du serveur, lue sans confiance : une raison inconnue est illisible ; un porteur inconnu tombe ; « en cours » seulement pour une référence prise',
  [{ ok: true, deja: false, ref: 'X1' }, { ok: true, deja: true, ref: 'X1', reprisDe: 'v0' },
    { ok: false, raison: 'prise', versementId: 'v', porteur: 'contrat', porteurId: 's1', enCours: true },
    { ok: false, raison: 'illisible' }, { ok: false, raison: 'prise' }, { ok: false, raison: 'collecte', pieceId: 'i2' },
    { ok: false, raison: 'en_ligne', cible: 'rdv-1' }, { ok: false, raison: 'illisible' }, { ok: false, raison: 'illisible' }],
  [verdictDuCredit({ ok: true, deja: false, ref: 'X1' }), verdictDuCredit({ ok: true, deja: true, ref: 'X1', reprisDe: 'v0' }),
    verdictDuCredit({ ok: false, raison: 'prise', versementId: 'v', porteur: 'contrat', porteurId: 's1', enCours: true }),
    verdictDuCredit({ ok: false, raison: 'bizarre' }), verdictDuCredit({ ok: false, raison: 'prise', porteur: 'autre', enCours: 'oui' }),
    verdictDuCredit({ ok: false, raison: 'collecte', pieceId: 'i2', enCours: true }), verdictDuCredit({ ok: false, raison: 'en_ligne', cible: 'rdv-1' }), verdictDuCredit(null),
    verdictDuCredit({ ok: 'oui', deja: true, ref: 'X1' })]);
dit('A6 réservée peut-être : réservée, ou sans réponse à temps ; jamais un refus', [true, true, false, false, false],
  [peutEtreReserveeAuCredit({ ok: true, deja: false, ref: 'X' }), peutEtreReserveeAuCredit({ ok: false, raison: 'serveur', delai: true }),
    peutEtreReserveeAuCredit({ ok: false, raison: 'serveur', erreur: 'x' }), peutEtreReserveeAuCredit({ ok: false, raison: 'prise' }),
    peutEtreReserveeAuCredit({ ok: false, raison: 'hors-ligne' })]);
const nom = (id: string) => (id === 'i1' ? 'la facture MND-0001' : undefined);
dit('A7 le refus dit en clair, et PAR QUOI elle est prise : la facture nommée, une autre pièce, une échéance, une carte, un avoir',
  ['la facture MND-0001', 'une autre pièce', 'une échéance de formule', 'une carte cadeau', 'un avoir versé', undefined],
  [quiLaTient({ pieceId: 'i1' }, nom), quiLaTient({ pieceId: 'i9' }, nom), quiLaTient({ porteur: 'contrat' }), quiLaTient({ porteur: 'carte' }),
    quiLaTient({ porteur: 'depot' }), quiLaTient({})]);
dit('A7 ... la phrase : encaissée ailleurs, ou réservée et pas encore écrite (la sienne se rend en quittant) ; un paiement en ligne ; un Payer par MTN ; avant 0299',
  [true, true, true, true, true, true],
  [/^Cette référence MTN est déjà encaissée \(une échéance de formule\) : un même paiement ne règle qu’une chose\.$/.test(ditLeRefusDuCredit({ ok: false, raison: 'prise', porteur: 'contrat' }, 'mtn')),
    /est déjà encaissée \(la facture MND-0001\)/.test(ditLeRefusDuCredit({ ok: false, raison: 'prise', pieceId: 'i1' }, 'mtn', nom)),
    /^Cette référence KkiaPay est réservée pour un encaissement pas encore écrit \(une carte cadeau\)\. Si c’est le vôtre et qu’il a échoué, quittez la vente pour la rendre/.test(ditLeRefusDuCredit({ ok: false, raison: 'prise', porteur: 'carte', enCours: true }, 'kkiapay')),
    /paiement KkiaPay en ligne/.test(ditLeRefusDuCredit({ ok: false, raison: 'en_ligne' }, 'kkiapay')),
    /« Payer par MTN » déjà posé \(la facture MND-0001\)/.test(ditLeRefusDuCredit({ ok: false, raison: 'collecte', pieceId: 'i1' }, 'mtn', nom)),
    /ne garde pas encore la référence MTN/.test(ditLeRefusDuCredit({ ok: false, raison: 'absente' }, 'mtn'))]);
{
  const t: TraceDuMoyen = { momo: { ref: '55 66-77 88', lue: 'capture', aPointer: true, mot: 'Ama' } as Any };
  const ecrite = apresLaReservationDuCredit('mtn', t, { ok: true, deja: false, ref: '55667788' });
  const k: TraceDuMoyen = { kkiapay: { ref: 'rcp_7757889838121264', verifieeLe: '2026-12-17T09:00:00.000Z', montantXof: 25000, choisi: true } } as TraceDuMoyen;
  const ecriteK = apresLaReservationDuCredit('kkiapay', k, { ok: true, deja: true, ref: '7757889838121264' });
  dit('A8 réservée : la trace s écrit, le MTN réservé (rien à pointer le soir), KkiaPay telle que le bloc l a prouvée ; refusée : rien, le refus dit ; sans réponse : rien',
    [{ k: 'ecrire', trace: { momo: { ref: '55667788', lue: 'capture', mot: 'Ama', aPointer: false } } }, 'ecrire', 'rcp_7757889838121264', true, 'refus', 'refus'],
    [ecrite, ecriteK.k, ecriteK.k === 'ecrire' ? ecriteK.trace.kkiapay?.ref : null, ecriteK.k === 'ecrire' && !!ecriteK.trace.kkiapay?.verifieeLe,
      apresLaReservationDuCredit('mtn', t, { ok: false, raison: 'prise', porteur: 'depot' }).k,
      apresLaReservationDuCredit('mtn', t, { ok: false, raison: 'serveur', delai: true }).k]);
  dit('A8 ... la trace d un crédit sans référence : aucune', [undefined, undefined], [traceDuCredit('mtn', { momo: mot }), traceDuCredit('kkiapay', {})]);
  /* LA PREUVE SUR LE CRÉDIT : la carte et le dépôt la portent dans leur note. */
  const tm = ecrite.k === 'ecrire' ? ecrite.trace : undefined;
  const carte = { id: 'k1', branchId: 'b1', pour: 'Ama', de: 'Ifè' } as CarteCadeau;
  const credit = creditDeLaCarte(carte, { montantXof: 25000, cashbox: 'MTN MoMoPay', methode: 'MTN MoMo', date: '2026-12-17', code: 'ABCD', suite: traceDite(tm) });
  const sansSuite = creditDeLaCarte(carte, { montantXof: 25000, cashbox: 'Espèces', methode: 'Espèces', date: '2026-12-17', code: 'ABCD' });
  dit('A9 la carte : son crédit porte la preuve au bout de sa note ; sans trace, la note d avant', ['cre-k1', 'Carte cadeau ABCD · pour Ama, de la part de Ifè · MTN réf. 55667788 · « Ama »', 'Carte cadeau ABCD · pour Ama, de la part de Ifè'],
    [credit.id, credit.note, sansSuite.note]);
  const depot = depotAEcrire({ id: 'cm-1', branchId: 'b1', holder: { type: 'family', id: 'f1' }, amountXof: 5000, date: '2026-12-17', cashbox: 'MTN MoMoPay', method: 'MTN MoMo',
    note: [NOTE_CAGNOTTE, traceDite(tm)].join(' · '), cagnotteId: 'cag-1', encaissePar: 'Awa' });
  dit('A9 le dépôt : la Cagnotte en tête, puis la preuve, puis qui encaisse', 'Cagnotte du Foyer · versement · MTN réf. 55667788 · « Ama » · encaissé par Awa', depot.note);
}

/* ══ ② LA FORME KKIAPAY ET LES RÉSERVATIONS ════════════════════════════ */
dit('K1 la forme KkiaPay : sans espaces ni « rcp_ », en majuscules ; plausible de 6 à 64 lettres, chiffres, « _ », « - »',
  ['7757889838121264', 'AB-12_CD', '', true, false, false, true],
  [normaliseLaReferenceKkiapay(' rcp_7757 8898 3812 1264 '), normaliseLaReferenceKkiapay('ab-12_cd'), normaliseLaReferenceKkiapay(undefined),
    referenceKkiapayPlausible('rcp_abc123'), referenceKkiapayPlausible('ab.c123'), referenceKkiapayPlausible('A'.repeat(65)), referenceKkiapayPlausible('A'.repeat(64))]);
dit('K1 ... la référence gardée : celle du fournisseur', ['55667788', 'ABC123'], [referenceGardee('mtn', '55 66-77 88'), referenceGardee('kkiapay', 'rcp_abc123')]);
{
  const pris = refsDejaPrises([{ payments: [{ trace: { kkiapay: { ref: 'TxPiece0001' } } }] }], ['TXCARTE0001', '']);
  const recus = [
    { ref: 'TxCarte0001', montantXof: 25000, fraisXof: 0, at: '2026-12-17T09:00:00.000Z' },
    { ref: 'TxPiece0001', montantXof: 25000, fraisXof: 0, at: '2026-12-17T09:01:00.000Z' },
    { ref: 'TxLibre0001', montantXof: 25000, fraisXof: 0, at: '2026-12-17T09:02:00.000Z' },
  ];
  dit('K2 un paiement réservé par un crédit (forme normalisée, au serveur) ne se propose plus, comme celui d une pièce', ['TxLibre0001'],
    recusAProposer(recus, { maintenantMs: Date.parse('2026-12-17T09:10:00.000Z'), dejaPris: pris, montantXof: 25000 }).map((r) => r.ref));
  dit('K2 ... ni tapé autrement ; une référence vide n est jamais prise', [true, true, false, false],
    [estDejaPrise(pris, 'rcp_txcarte0001'), estDejaPrise(pris, ' txpiece0001'), estDejaPrise(pris, 'TxLibre0001'), estDejaPrise(pris, '')]);
}

/* ══ ③ L'APPEL, AVEC UN FAUX CLIENT ════════════════════════════════════ */
type Appel = { nom: string; params: Record<string, unknown> };
const appels: Appel[] = [];
let repond: (a: Appel) => Promise<{ data: unknown; error: unknown }> = async () => ({ data: { ok: true, deja: false, ref: '55667788' }, error: null });
(globalThis as Any).__fauxSupabase = {
  rpc: (nom: string, params: Record<string, unknown>) => { const a = { nom, params }; appels.push(a); return repond(a); },
  from: () => { throw new Error('pas de table dans ce banc'); },
};
{
  const p = porteurDuCredit({ genre: 'echeance', subId: 's1' }, { idDuGeste: 'pay-1' })!;
  const r1 = await reserveLaReferenceDuCredit({ ...p, fournisseur: 'mtn', ref: '55 66-77 88', lue: 'capture', branchId: 'b1' });
  dit('C1 réserver : la RPC du crédit, la référence normalisée, le porteur, le versement, la lecture, la maison', [
    { nom: 'reserve_la_reference_d_un_credit', params: { p_fournisseur: 'mtn', p_ref: '55667788', p_porteur: 'contrat', p_porteur_id: 's1', p_versement_id: 'pay-1', p_lue: 'capture', p_branch_id: 'b1' } },
    { ok: true, deja: false, ref: '55667788' }], [appels.splice(0)[0], r1]);
  await reserveLaReferenceDuCredit({ porteur: 'carte', porteurId: 'k1', versementId: 'cre-k1', fournisseur: 'kkiapay', ref: 'rcp_abc12345', lue: 'recu' });
  dit('C1 ... KkiaPay : sa forme nue, sans maison donnée', { p_fournisseur: 'kkiapay', p_ref: 'ABC12345', p_porteur: 'carte', p_porteur_id: 'k1', p_versement_id: 'cre-k1', p_lue: 'recu', p_branch_id: null },
    appels.splice(0)[0]?.params);
  const illisible = await reserveLaReferenceDuCredit({ ...p, fournisseur: 'mtn', ref: '123', lue: 'tapee' });
  dit('C2 une référence illisible ne part pas au serveur', [{ ok: false, raison: 'illisible' }, 0], [illisible, appels.splice(0).length]);
  repond = async () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } });
  const hl = await reserveLaReferenceDuCredit({ ...p, fournisseur: 'mtn', ref: '55667788', lue: 'tapee' });
  repond = async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.reserve_la_reference_d_un_credit' } });
  const abs = await reserveLaReferenceDuCredit({ ...p, fournisseur: 'mtn', ref: '55667788', lue: 'tapee' });
  repond = async () => ({ data: null, error: { message: 'permission denied for function reserve_la_reference_d_un_credit' } });
  const srv = await reserveLaReferenceDuCredit({ ...p, fournisseur: 'mtn', ref: '55667788', lue: 'tapee' });
  repond = () => new Promise(() => undefined);
  const lent = await reserveLaReferenceDuCredit({ ...p, fournisseur: 'mtn', ref: '55667788', lue: 'tapee' }, 30);
  dit('C3 hors ligne, avant 0299, un refus du serveur, sans réponse à temps : dits, jamais pris pour une référence prise ; le délai se rend à l abandon',
    [{ ok: false, raison: 'hors-ligne' }, { ok: false, raison: 'absente' }, { ok: false, raison: 'serveur', erreur: 'permission denied for function reserve_la_reference_d_un_credit' }, 'serveur', true],
    [hl, abs, srv, lent.ok ? 'ok' : lent.raison, peutEtreReserveeAuCredit(lent)]);
  appels.splice(0);
  repond = async () => ({ data: { ok: true, deja: false, ref: '55667788' }, error: null });
  await libereLaReferenceDuCredit('kkiapay', 'cre-k1');
  dit('C4 libérer : le fournisseur et le versement', [{ nom: 'libere_la_reference_d_un_credit', params: { p_fournisseur: 'kkiapay', p_versement_id: 'cre-k1' } }], appels.splice(0));
}

/* ══ ④ LA BASE, DANS PGLITE ════════════════════════════════════════════ */
const MIG_0281 = lis('supabase/migrations/0281_les_references_mtn.sql');
const MIG = lis('supabase/migrations/0299_la_reference_d_un_credit.sql');
const ESSAI = lis('supabase/essai_0299_a_blanc.sql');
/* La migration telle qu'elle est dans le dépôt : l'essai doit la porter, et sa
   garde reconnaître ses fonctions ; une panne du .mjs ne la touche pas ici. */
const MIG_DU_DEPOT = lis('supabase/migrations/0299_la_reference_d_un_credit.sql', false);
const bloc = (t: string) => { const a = t.indexOf('-- ⟨la migration⟩'); const b = t.indexOf('-- ⟨/la migration⟩'); return a >= 0 && b > a ? t.slice(a, b) : ''; };
dit('D0 l essai porte la migration à l identique ; la migration ne touche aucune donnée, ne crée aucun déclencheur, ne surcharge rien',
  [true, true, false, false, false, true],
  [bloc(MIG).length > 1000, bloc(MIG_DU_DEPOT) === bloc(ESSAI), /\b(update|insert into|delete from) public\.(invoices|subscribers|cartes_cadeaux|credit_movements|payments|collectes_mtn|references_mtn)\b(?![^$]*\$\$)/i.test(bloc(MIG).replace(/\$\$[\s\S]*?\$\$/g, '')),
    /create trigger/i.test(bloc(MIG)), /create function /i.test(bloc(MIG)), /raise exception 'ESSAI 0299 : TIENT/.test(ESSAI)]);
dit('D0 ... le numéro provisoire ne se répète dans aucun nom de fonction (un renommage du fichier suffit)', false, /function public\.[a-z_]*0299/.test(MIG));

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
  create table public.staff (user_id uuid primary key, role text not null default 'maitre');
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
  insert into public.staff values ('00000000-0000-0000-0000-0000000000a1', 'souverain'), ('00000000-0000-0000-0000-0000000000b2', 'maitre'),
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
(globalThis as Any).window = fenetre;

/** Une base neuve : la maison, puis les migrations données. Rend l'erreur, ou null. */
async function neuve(sqls: string[]): Promise<{ base: Any; erreur: string | null }> {
  delete (globalThis as Any).window;
  const base = new PGlite();
  try { await base.exec(MAISON); } finally { (globalThis as Any).window = fenetre; }
  let erreur: string | null = null;
  for (const s of sqls) {
    try { await base.exec(s); } catch (e) { erreur = String((e as Error)?.message ?? e); break; }
  }
  return { base, erreur };
}
/** Les gestes de PostgREST sur une base : le rôle et le jeton. */
function outils(base: Any) {
  const q = async (sql: string, p: unknown[] = []) => (await base.query(sql, p)).rows as Any[];
  const un = async (sql: string, p: unknown[] = []) => (await q(sql, p))[0];
  const comme = async (role: 'anon' | 'authenticated' | 'service_role', sub?: string) => {
    await q('reset role');
    await q("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role, ...(sub ? { sub } : {}) })]);
    await q("select set_config('request.jwt.claim.sub', $1, false)", [sub ?? '']);
    await q(`set role ${role}`);
  };
  const enSuper = async () => { await q('reset role'); };
  /* « refus » : la base refuse le droit ; sinon son message, ou null si elle a laissé faire. */
  const echoue = async (sql: string, p: unknown[] = []) => {
    try { await q(sql, p); return null; } catch (e) { const m = String((e as Error)?.message ?? e); return /^permission denied for (table|function) /.test(m) ? 'refus' : m; }
  };
  const credit = async (f: string, ref: string, porteur: string, pid: string, vers: string, lue: string | null = null, br: string | null = null, par: string | null = null) =>
    (await un('select public.reserve_la_reference_d_un_credit($1, $2, $3, $4, $5, $6, $7, $8) as r', [f, ref, porteur, pid, vers, lue, br, par])).r;
  const libere = async (f: string, vers: string, par: string | null = null) => (await un('select public.libere_la_reference_d_un_credit($1, $2, $3) as r', [f, vers, par])).r;
  const piece = async (ref: string, v: string, p: string, lue = 'tapee', br: string | null = null, par: string | null = null) =>
    (await un('select public.reserve_la_reference_mtn($1, $2, $3, $4, $5, $6) as r', [ref, v, p, lue, br, par])).r;
  const liberePiece = async (v: string, par: string | null = null) => (await un('select public.libere_la_reference_mtn($1, $2) as r', [v, par])).r;
  return { q, un, comme, enSuper, echoue, credit, libere, piece, liberePiece };
}
const empreinte = async (base: Any, sig: string) => (await outils(base).un(`select md5(replace(prosrc, chr(13), '')) as e from pg_proc where oid = to_regprocedure('${sig}')`))?.e ?? null;
const SIGNATURES = ['public.reserve_la_reference_mtn(text, text, text, text, text, text)', 'public.libere_la_reference_mtn(text, text)', 'public.references_mtn_en_suspens(integer)'];

/* LA MÊME SÉRIE, sur 0281 seule et sur 0281 + 0299 : les réponses des
   enveloppes et les lignes qu'elles laissent. Une pièce, toujours. */
async function serieDesPieces(base: Any): Promise<unknown[]> {
  const o = outils(base);
  const out: unknown[] = [];
  await o.enSuper();
  await o.q("insert into public.invoices (id, branch_id, data) values ('i1', 'b1', $1::jsonb), ('i3', 'b1', $2::jsonb), ('i4', 'b2', $3::jsonb)", [
    JSON.stringify({ id: 'i1', kind: 'facture', payments: [] }),
    JSON.stringify({ id: 'i3', kind: 'facture', payments: [{ id: 'v5', amountXof: 1000, method: 'MTN MoMo' }] }),
    JSON.stringify({ id: 'i4', kind: 'facture', status: 'annulée', payments: [
      { id: 'v8', amountXof: 1000, method: 'MTN MoMo', note: 'Capture lue · réf. 81 81 81 · reprise' },
      { id: 'v9', amountXof: 1000, method: 'MTN MoMo', trace: { momo: { ref: '82828282', lue: 'tapee', mot: 'Ama', aPointer: true } } },
    ] }),
  ]);
  await o.q(`insert into public.collectes_mtn (reference, genre, origine, rdv_id, piece_id, branch_id, msisdn, montant_xof, reste_xof, demande_par, etat, transaction_mtn)
    values (gen_random_uuid(), 'reglement', 'comptoir', 'r2', 'i2', 'b1', '2290197000012', 1000, 1000, 'banc', 'recu', 'tx-77-77-77')`);
  await o.comme('authenticated', EQUIPE);
  out.push(await o.piece('55 66-77 88', 'v1', 'i1', 'capture'), await o.piece('55667788', 'v1', 'i1'), await o.piece('55-66-77-88', 'v2', 'i1'));
  out.push(await o.piece('818181', 'v10', 'i1'), await o.piece('82 82 82 82', 'v11', 'i1'), await o.piece('TX777777', 'v12', 'i1'), await o.piece('tx-77-77-77', 'v12', 'i1'));
  out.push(await o.piece('12345', 'v13', 'i1'), await o.piece('12345678', '', 'i1'), await o.piece('12345678', 'v14', ''), await o.piece('12345678', 'v15', 'i-pas-en-base', 'tapee', 'b2'));
  out.push(await o.piece('11112222', 'v1', 'i1'));
  await o.comme('authenticated', EQUIPE2);
  out.push(await o.piece('99990000', 'v1', 'i1'), await o.liberePiece('v1'), await o.piece('11112222', 'v20', 'i1'));
  await o.comme('authenticated', DIRECTION);
  out.push(await o.piece('99990000', 'v1', 'i1'));
  await o.enSuper();
  await o.q("update public.invoices set data = jsonb_set(data, '{payments}', $1::jsonb) where id = 'i1'", [JSON.stringify([{ id: 'v1', amountXof: 1000, method: 'MTN MoMo', trace: { momo: { ref: '99990000', lue: 'tapee', aPointer: false } } }])]);
  await o.comme('authenticated', DIRECTION);
  out.push(await o.liberePiece('v1'), await o.piece('33334444', 'v1', 'i1'));
  await o.comme('authenticated', EQUIPE);
  out.push(await o.liberePiece('v15'), await o.liberePiece('v15'), await o.piece('12345678', 'v16', 'i3'));
  await o.comme('authenticated', DEHORS);
  out.push(await o.piece('12121212', 'v40', 'i1'), await o.liberePiece('v16'));
  await o.comme('anon');
  out.push(await o.echoue("select public.reserve_la_reference_mtn('13131313', 'v41', 'i1')"), await o.echoue("select public.libere_la_reference_mtn('v16')"),
    await o.echoue('select * from public.references_mtn_en_suspens(0)'));
  await o.comme('service_role');
  out.push(await o.piece('77889900', 'srv-v1', 'i1'), await o.piece('77889900', 'srv-v1', 'i1', 'tapee', null, 'Awa'), await o.piece('77889900', 'srv-v1', 'i1', 'tapee', null, 'Awa'),
    await o.liberePiece('srv-v1', 'Zoe'), await o.liberePiece('srv-v1', 'Awa'), await o.liberePiece('srv-v1', 'Awa'));
  /* La reprise : la même autrice, la même pièce, passé 15 minutes. */
  await o.comme('authenticated', EQUIPE);
  out.push(await o.piece('44445555', 'v30', 'i1'));
  await o.enSuper();
  await o.q("update public.references_mtn set cree_le = now() - interval '20 minutes' where versement_id in ('v30', 'v20')");
  await o.comme('authenticated', EQUIPE2);
  out.push(await o.piece('44445555', 'v31', 'i1'));
  await o.comme('authenticated', EQUIPE);
  out.push(await o.piece('44445555', 'v32', 'i3'), await o.piece('44445555', 'v33', 'i1'));
  out.push((await o.q('select ref_normalisee, versement_id, piece_id, branch_id, lue, cree_par, a_vous from public.references_mtn_en_suspens(15)')));
  await o.enSuper();
  out.push(await o.q('select ref_normalisee, versement_id, piece_id, branch_id, lue, cree_par, declare_par from public.references_mtn order by ref_normalisee'));
  return out;
}

if (!PGlite) {
  console.log('SAUTE la base jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  /* ── La garde d'empreinte, recalculée depuis les textes ── */
  const gardees = [...MIG.matchAll(/v_e not in \('([0-9a-f]{32})', '([0-9a-f]{32})'\)/g)].map((m) => [m[1], m[2]]);
  const seule = await neuve([MIG_0281]);
  const de0281 = [];
  for (const s of SIGNATURES) de0281.push(await empreinte(seule.base, s));
  /* Les empreintes de 0299 se prennent sur la migration du dépôt (une panne
     dans le corps d'une enveloppe ne doit pas se voir ici, mais plus bas). */
  const duDepot = await neuve([MIG_0281, MIG_DU_DEPOT]);
  const de0299 = [];
  for (const s of SIGNATURES) de0299.push(await empreinte(duDepot.base, s));
  const avec = await neuve([MIG_0281, MIG]);
  dit('E1 0281 puis 0299 passent', [null, null, null], [seule.erreur, duDepot.erreur, avec.erreur]);
  dit('E1 la garde porte, pour chaque fonction remplacée, l empreinte de 0281 puis la sienne, recalculées ici', SIGNATURES.map((_, i) => [de0281[i], de0299[i]]), gardees);
  /* L'essai à blanc, sur 0281 seule (avant) et sous 0299 (après) : il tient, rien ne reste. */
  const essai = async (base: Any) => {
    let issue = '';
    try { await base.exec(ESSAI); } catch (e) { issue = String((e as Error)?.message ?? e); }
    const ob2 = outils(base);
    await ob2.enSuper();
    const reste = (await ob2.un("select (select count(*)::int from public.invoices where id like 'essai-0299-%') + (select count(*)::int from public.references_mtn where versement_id like 'essai-0299-%') as n")).n;
    return [/^ESSAI 0299 : TIENT/.test(issue) ? true : issue, reste];
  };
  dit('X1 l essai à blanc de 0299 tient avant 0299 et après, et s annule (rien ne reste)', [[true, 0], [true, 0]], [await essai(seule.base), await essai(duDepot.base)]);
  let rejeu: string | null = null;
  try { await duDepot.base.exec(MIG); } catch (e) { rejeu = String((e as Error)?.message ?? e); }
  dit('E1 ... et 0299 se rejoue (la garde reconnaît ses propres fonctions)', null, rejeu);
  await duDepot.base.close();
  {
    /* Une fonction de 0281 changée en base : la garde arrête tout, rien n'est posé. */
    const changee = await neuve([MIG_0281, "create or replace function public.libere_la_reference_mtn(p_versement_id text, p_par text default null) returns jsonb language sql as $$ select '{}'::jsonb $$;"]);
    let refus = '';
    try { await changee.base.exec(MIG); } catch (e) { refus = String((e as Error)?.message ?? e); }
    const o = outils(changee.base);
    dit('E2 une fonction de 0281 changée en base : la garde arrête tout, avant la moindre écriture', [true, false, false],
      [/libere_la_reference_mtn en base n'est ni celle de 0281 ni celle-ci/.test(refus), (await o.un("select to_regclass('public.references_kkiapay') is not null as t")).t,
        (await o.un("select count(*)::int > 0 as t from information_schema.columns where table_name = 'references_mtn' and column_name = 'porteur'")).t]);
    await changee.base.close();
  }

  if (!avec.erreur) {
    const base = avec.base;
    const o = outils(base);
    const { q, un, comme, enSuper, echoue, credit, libere, piece } = o;

    /* ── La forme : la base et le poste, au signe près ── */
    const ECH = [' rcp_7757 8898 3812 1264 ', 'ab-12_cd', '', 'RCP_abc123', 'x\ty\nz 9abc', 'é1234567', 'ab.c123', 'A'.repeat(64), 'A'.repeat(65), 'rcp_rcp_123456', '12345'];
    const formes = [];
    for (const s of ECH) formes.push([(await un('select public.normalise_reference_kkiapay($1) as n', [s])).n, (await un('select public.reference_kkiapay_plausible($1) as p', [s])).p]);
    dit('F1 la forme KkiaPay de la base est celle du poste, signe pour signe', ECH.map((s) => [normaliseLaReferenceKkiapay(s), referenceKkiapayPlausible(s)]), formes);

    /* ── Les porteurs fictifs, posés par le service ── */
    await q("insert into public.invoices (id, branch_id, data) values ('i1', 'b1', $1::jsonb), ('i2', 'b1', $2::jsonb), ('i5', 'b1', $3::jsonb)", [
      JSON.stringify({ id: 'i1', kind: 'facture', payments: [] }),
      JSON.stringify({ id: 'i2', kind: 'facture', payments: [{ id: 'v-kk', amountXof: 1000, method: 'KkiaPay', trace: { kkiapay: { ref: 'rcp_TxPiece0001' } } },
        { id: 'kkia-TxServeur01', amountXof: 1000, method: 'KkiaPay' }] }),
      JSON.stringify({ id: 'i5', kind: 'facture', payments: [], reglementsEnLigne: [{ id: 'reg-1', transactionId: 'TxEnLigne01', moyen: 'kkiapay' }, { id: 'reg-2', transactionId: 'MTN0099001', moyen: 'mtn' }] }),
    ]);
    await q("insert into public.subscribers (id, branch_id, data) values ('s1', 'b2', $1::jsonb), ('s2', 'b1', $1::jsonb)", [JSON.stringify({ payments: [] })]);
    await q("insert into public.cartes_cadeaux (id, branch_id, data) values ('k1', 'b2', $1::jsonb), ('k2', 'b1', $1::jsonb)", [JSON.stringify({ statut: 'a-regler' })]);
    await q(`insert into public.payments (id, branch_id, data) values
      ('TxEnLigneRdv', 'b1', '{"provider":"kkiapay","partnerId":"rdv-7"}'), ('TxCible0001', 'b1', '{"provider":"kkiapay","partnerId":"","cibleVisee":"cc-3"}'),
      ('TxARappro01', 'b1', '{"provider":"kkiapay","partnerId":"","aRapprocher":"court"}'), ('TxTpe00001', 'b1', '{"provider":"kkiapay","partnerId":""}'),
      ('TxPoche0001', 'b1', '{"provider":"kkiapay","partnerId":"tpa-x1"}'), ('TxFeda00001', 'b1', '{"provider":"fedapay","partnerId":"rdv-9"}')`);
    await q(`insert into public.collectes_mtn (reference, genre, origine, rdv_id, piece_id, branch_id, msisdn, montant_xof, reste_xof, demande_par, etat, transaction_mtn)
      values (gen_random_uuid(), 'reglement', 'comptoir', 'r2', 'i9', 'b1', '2290197000012', 1000, 1000, 'banc', 'recu', 'tx-66-66-66')`);

    /* ── Les quatre porteurs ── */
    await comme('authenticated', EQUIPE);
    const P1 = [await credit('mtn', 'AB 1234-56', 'contrat', 's1', 'pay-1', 'capture'), await credit('mtn', 'AB123456', 'contrat', 's1', 'pay-1'),
      await credit('kkiapay', 'rcp_TxTpe00001', 'carte', 'k1', 'cre-k1', 'recu'), await credit('mtn', 'CD 654321', 'depot', 'family:f1', 'cm-1', null, 'b1'),
      await credit('mtn', 'EF987654', 'piece', 'i1', 'v-p1')];
    await enSuper();
    const lignes = await q(`select 'mtn' f, ref_normalisee, versement_id, piece_id, porteur, porteur_id, branch_id, lue from public.references_mtn
      union all select 'kkiapay', ref_normalisee, versement_id, piece_id, porteur, porteur_id, branch_id, lue from public.references_kkiapay order by 1, 2`);
    dit('P1 les quatre porteurs réservent ; rejouée pour le même versement : « déjà » ; la maison tirée du porteur (sinon celle du poste)',
      [[{ ok: true, deja: false, ref: 'AB123456' }, { ok: true, deja: true, ref: 'AB123456' }, { ok: true, deja: false, ref: 'TXTPE00001' },
        { ok: true, deja: false, ref: 'CD654321' }, { ok: true, deja: false, ref: 'EF987654' }],
        [{ f: 'kkiapay', ref_normalisee: 'TXTPE00001', versement_id: 'cre-k1', piece_id: null, porteur: 'carte', porteur_id: 'k1', branch_id: 'b2', lue: 'recu' },
          { f: 'mtn', ref_normalisee: 'AB123456', versement_id: 'pay-1', piece_id: null, porteur: 'contrat', porteur_id: 's1', branch_id: 'b2', lue: 'capture' },
          { f: 'mtn', ref_normalisee: 'CD654321', versement_id: 'cm-1', piece_id: null, porteur: 'depot', porteur_id: 'family:f1', branch_id: 'b1', lue: 'tapee' },
          { f: 'mtn', ref_normalisee: 'EF987654', versement_id: 'v-p1', piece_id: 'i1', porteur: 'piece', porteur_id: null, branch_id: 'b1', lue: 'tapee' }]],
      [P1, lignes]);

    /* ── La double réservation : d'un porteur à l'autre, par l'enveloppe aussi ── */
    await comme('authenticated', EQUIPE2);
    const D1 = [await piece('AB-123-456', 'v-p2', 'i1'), await credit('mtn', 'ab123456', 'carte', 'k2', 'cre-k2'), await credit('mtn', 'CD654321', 'contrat', 's2', 'pay-2'),
      await credit('kkiapay', 'TXTPE00001', 'depot', 'client:c1', 'cm-2'), await credit('mtn', 'EF987654', 'depot', 'client:c1', 'cm-3')];
    dit('D1 une même référence, pour un autre versement : prise, en cours, et la réponse dit le porteur (le contrat, le dépôt, la carte) ou la pièce',
      [{ ok: false, raison: 'prise', versementId: 'pay-1', enCours: true, porteur: 'contrat', porteurId: 's1' },
        { ok: false, raison: 'prise', versementId: 'pay-1', enCours: true, porteur: 'contrat', porteurId: 's1' },
        { ok: false, raison: 'prise', versementId: 'cm-1', enCours: true, porteur: 'depot', porteurId: 'family:f1' },
        { ok: false, raison: 'prise', versementId: 'cre-k1', enCours: true, porteur: 'carte', porteurId: 'k1' },
        { ok: false, raison: 'prise', versementId: 'v-p1', enCours: true, pieceId: 'i1' }], D1);
    dit('D1 ... le poste le dit en clair', /est réservée pour un encaissement pas encore écrit \(une échéance de formule\)/.test(ditLeRefusDuCredit(verdictDuCredit(D1[0]) as Any, 'mtn')), true);

    /* ── Écrite selon le porteur : le contrat, la carte, le dépôt ── */
    await enSuper();
    await q("update public.subscribers set data = jsonb_set(data, '{payments}', $1::jsonb) where id = 's1'", [JSON.stringify([{ id: 'pay-1', amountXof: 5000, note: 'Abonnement · MTN réf. AB123456' }])]);
    await q("update public.cartes_cadeaux set data = $1::jsonb where id = 'k1'", [JSON.stringify({ statut: 'reglee', creditId: 'cre-k1' })]);
    await q("insert into public.credit_movements (id, branch_id, data) values ('cm-1', 'b1', '{}')");
    await comme('authenticated', EQUIPE2);
    const E3 = [await credit('mtn', 'AB123456', 'carte', 'k2', 'cre-k2'), await credit('kkiapay', 'TXTPE00001', 'depot', 'client:c1', 'cm-2'),
      await credit('mtn', 'CD654321', 'contrat', 's2', 'pay-2')];
    await comme('authenticated', EQUIPE);
    const E3b = [await libere('mtn', 'pay-1'), await libere('kkiapay', 'cre-k1'), await libere('mtn', 'cm-1'), await credit('mtn', 'ZZ999999', 'contrat', 's1', 'pay-1')];
    dit('E3 écrit sur son porteur (le versement au contrat, la carte réglée avec ce crédit, le dépôt au registre) : prise, plus « en cours » ; elle ne se libère plus ; le versement n en change plus',
      [[{ ok: false, raison: 'prise', versementId: 'pay-1', porteur: 'contrat', porteurId: 's1' },
        { ok: false, raison: 'prise', versementId: 'cre-k1', porteur: 'carte', porteurId: 'k1' },
        { ok: false, raison: 'prise', versementId: 'cm-1', porteur: 'depot', porteurId: 'family:f1' }],
        [{ ok: false, raison: 'versement_ecrit', versementId: 'pay-1', porteur: 'contrat', porteurId: 's1' },
          { ok: false, raison: 'versement_ecrit', versementId: 'cre-k1', porteur: 'carte', porteurId: 'k1' },
          { ok: false, raison: 'versement_ecrit', versementId: 'cm-1', porteur: 'depot', porteurId: 'family:f1' },
          { ok: false, raison: 'versement_ecrit', versementId: 'pay-1', porteur: 'contrat', porteurId: 's1' }]],
      [E3, E3b]);
    {
      /* La carte : son crédit au registre suffit ; une carte « à régler », ou annulée, n'est pas écrite. */
      await enSuper();
      const ecrite = async (p: string, pid: string, vers: string) => (await un('select public.reference_ecrite_selon_le_porteur($1, $2, null, $3) as e', [p, pid, vers])).e;
      await q("insert into public.cartes_cadeaux (id, branch_id, data) values ('k3', 'b1', '{\"statut\":\"annulee\",\"creditId\":\"cre-k3\"}'), ('k4', 'b1', '{\"statut\":\"rattachee\",\"creditId\":\"cre-k4\"}'), ('k5', 'b1', '{\"statut\":\"reglee\",\"creditId\":\"cre-autre\"}')");
      await q("insert into public.credit_movements (id, branch_id, data) values ('cre-k6', 'b1', '{}')");
      dit('E4 écrite, la carte : réglée ou rattachée AVEC ce crédit, ou son crédit au registre ; à régler, annulée, réglée avec un autre : non ; un porteur inconnu : non',
        [false, false, true, false, true, false, false],
        [await ecrite('carte', 'k2', 'cre-k2'), await ecrite('carte', 'k3', 'cre-k3'), await ecrite('carte', 'k4', 'cre-k4'), await ecrite('carte', 'k5', 'cre-k5'),
          await ecrite('carte', 'k6', 'cre-k6'), await ecrite('autre', 'k1', 'cre-k1'), await ecrite('contrat', 's2', 'pay-1')]);
    }

    /* ── La libération d'une orpheline : selon le porteur, par qui l'a faite (ou la direction) ── */
    await comme('authenticated', EQUIPE);
    const L1 = [await credit('mtn', 'GH111111', 'depot', 'client:c2', 'cm-9'), await credit('kkiapay', 'TxPoche0001', 'carte', 'k2', 'cre-k2')];
    await comme('authenticated', EQUIPE2);
    const L2 = [await libere('mtn', 'cm-9'), await libere('kkiapay', 'cre-k2'), await credit('mtn', 'GH111111', 'depot', 'client:c3', 'cm-10')];
    await comme('authenticated', EQUIPE);
    const L3 = [await libere('mtn', 'cm-9'), await libere('mtn', 'cm-9'), await credit('mtn', 'GH111111', 'depot', 'client:c3', 'cm-10')];
    await comme('authenticated', DIRECTION);
    const L4 = [await libere('kkiapay', 'cre-k2'), await libere('kkiapay', 'pas-de-versement'), await libere('autre', 'cm-9'), await libere('mtn', ' ')];
    dit('L1 l écriture du crédit a échoué : une collègue ne libère pas sa réservation (ni ne la prend), elle oui, une seconde fois « déjà » ; elle se reprend ; la direction libère aussi',
      [[{ ok: true, deja: false, ref: 'GH111111' }, { ok: true, deja: false, ref: 'TXPOCHE0001' }],
        [{ ok: false, raison: 'pas_a_vous', versementId: 'cm-9', porteur: 'depot', porteurId: 'client:c2' },
          { ok: false, raison: 'pas_a_vous', versementId: 'cre-k2', porteur: 'carte', porteurId: 'k2' },
          { ok: false, raison: 'prise', versementId: 'cm-9', enCours: true, porteur: 'depot', porteurId: 'client:c2' }],
        [{ ok: true, deja: false, ref: 'GH111111' }, { ok: true, deja: true, ref: '' }, { ok: true, deja: false, ref: 'GH111111' }],
        [{ ok: true, deja: false, ref: 'TXPOCHE0001' }, { ok: true, deja: true, ref: '' }, { ok: false, raison: 'fournisseur' }, { ok: false, raison: 'sans_versement' }]],
      [L1, L2, L3, L4]);

    /* ── KkiaPay : le registre `payments`, les pièces ── */
    await comme('authenticated', EQUIPE);
    const K = [await credit('kkiapay', 'TxEnLigneRdv', 'carte', 'k2', 'cre-k2'), await credit('kkiapay', 'txcible0001', 'carte', 'k2', 'cre-k2'),
      await credit('kkiapay', 'TxARappro01', 'carte', 'k2', 'cre-k2'), await credit('kkiapay', 'TxFeda00001', 'carte', 'k2', 'cre-k2'),
      await credit('kkiapay', 'TxPiece0001', 'depot', 'client:c1', 'cm-4'), await credit('kkiapay', 'rcp_txserveur01', 'depot', 'client:c1', 'cm-4'),
      await credit('kkiapay', 'TxEnLigne01', 'depot', 'client:c1', 'cm-4'), await credit('kkiapay', 'MTN0099001', 'depot', 'client:c1', 'cm-4'),
      await credit('kkiapay', 'TxPiece0001', 'piece', 'i2', 'v-kk')];
    dit('K3 le registre : un paiement EN LIGNE (sa cible, un filet, à rapprocher) est refusé ; un FedaPay du même nom ne compte pas ; une transaction déjà sur une pièce (sa trace, « kkia- », un règlement en ligne) : prise, la pièce rendue ; un règlement MTN ne compte pas ; le versement qui la porte, oui',
      [{ ok: false, raison: 'en_ligne', cible: 'rdv-7' }, { ok: false, raison: 'en_ligne', cible: 'cc-3' }, { ok: false, raison: 'en_ligne' }, { ok: true, deja: false, ref: 'TXFEDA00001' },
        { ok: false, raison: 'prise', pieceId: 'i2', versementId: 'v-kk' }, { ok: false, raison: 'prise', pieceId: 'i2', versementId: 'kkia-TxServeur01' },
        { ok: false, raison: 'prise', pieceId: 'i5', versementId: 'reg-1' }, { ok: true, deja: false, ref: 'MTN0099001' }, { ok: true, deja: false, ref: 'TXPIECE0001' }], K);

    /* ── MTN : le règlement Payer par MTN ; la forme ── */
    const M = [await credit('mtn', 'tx-66-66-66', 'contrat', 's2', 'pay-3'), await credit('mtn', '12345', 'contrat', 's2', 'pay-3'), await credit('kkiapay', 'ab.c123', 'contrat', 's2', 'pay-3'),
      await credit('moov', 'AB123456', 'contrat', 's2', 'pay-3'), await credit('mtn', 'AB777777', 'contrat', 's2', ''), await credit('mtn', 'AB777777', 'compte', 's2', 'pay-3'),
      await credit('mtn', 'AB777777', 'contrat', '', 'pay-3'), await credit('mtn', 'AB777777', 'piece', '', 'pay-3'), await credit('mtn', 'AB777777', 'contrat', 'x'.repeat(121), 'pay-3')];
    dit('M1 la transaction d un Payer par MTN : refusée, sa pièce rendue ; les refus de forme (illisible, fournisseur, versement, porteur)',
      [{ ok: false, raison: 'collecte', pieceId: 'i9' }, { ok: false, raison: 'illisible' }, { ok: false, raison: 'illisible' }, { ok: false, raison: 'fournisseur' },
        { ok: false, raison: 'sans_versement' }, { ok: false, raison: 'porteur' }, { ok: false, raison: 'sans_porteur' }, { ok: false, raison: 'sans_piece' }, { ok: false, raison: 'sans_porteur' }], M);

    /* ── En suspens, reprise ── */
    await comme('authenticated', EQUIPE);
    const S0 = await credit('mtn', 'PQ123456', 'carte', 'k9', 'cre-k9');
    await enSuper();
    await q("update public.references_mtn set cree_le = now() - interval '20 minutes' where versement_id in ('cm-10', 'pay-1', 'v-p1', 'cre-k9')");
    await comme('authenticated', EQUIPE);
    const S0b = await credit('mtn', 'PQ123456', 'contrat', 'k9', 'pay-9');
    dit('S0 la reprise ne passe pas d un porteur à l autre, même sous un identifiant pareil', [{ ok: true, deja: false, ref: 'PQ123456' },
      { ok: false, raison: 'prise', versementId: 'cre-k9', enCours: true, porteur: 'carte', porteurId: 'k9' }], [S0, S0b]);
    const S1 = (await q('select ref_normalisee, versement_id, piece_id, a_vous from public.references_mtn_en_suspens(15) order by ref_normalisee'));
    const S2 = [await credit('mtn', 'GH111111', 'depot', 'client:c9', 'cm-11'), await credit('mtn', 'GH111111', 'depot', 'client:c3', 'cm-12'),
      await credit('mtn', 'EF987654', 'piece', 'i1', 'v-p9')];
    dit('S1 en suspens passé 15 minutes : un crédit réservé et pas écrit compte (sans pièce) ; un contrat écrit, non ; reprise par son autrice sur le MÊME porteur seulement',
      [[{ ref_normalisee: 'EF987654', versement_id: 'v-p1', piece_id: 'i1', a_vous: true }, { ref_normalisee: 'GH111111', versement_id: 'cm-10', piece_id: null, a_vous: true },
        { ref_normalisee: 'PQ123456', versement_id: 'cre-k9', piece_id: null, a_vous: true }],
        [{ ok: false, raison: 'prise', versementId: 'cm-10', enCours: true, porteur: 'depot', porteurId: 'client:c3' },
          { ok: true, deja: false, ref: 'GH111111', reprisDe: 'cm-10' }, { ok: true, deja: false, ref: 'EF987654', reprisDe: 'v-p1' }]],
      [S1, S2]);

    /* ── Les droits ── */
    await comme('authenticated', DEHORS);
    const R1 = [await credit('mtn', 'AB555555', 'contrat', 's2', 'pay-5'), await libere('mtn', 'cm-12'), (await q('select * from public.references_kkiapay')).length];
    await comme('anon');
    const R2 = [await echoue("select public.reserve_la_reference_d_un_credit('mtn', 'AB555555', 'contrat', 's2', 'pay-5')"), await echoue("select public.libere_la_reference_d_un_credit('mtn', 'cm-12')"),
      await echoue('select * from public.references_kkiapay')];
    await comme('authenticated', EQUIPE);
    const R3 = [(await q('select * from public.references_kkiapay')).length > 0, await echoue("insert into public.references_kkiapay (ref_normalisee, versement_id, porteur, porteur_id) values ('ZZ000000', 'x', 'carte', 'k9')"),
      await echoue("update public.references_mtn set porteur = 'piece'"), await echoue("select public.reference_ecrite_selon_le_porteur('carte', 'k1', null, 'cre-k1')"),
      await echoue("select * from public.reference_kkiapay_sur_les_pieces('X', 'y')"), await echoue("select public.qui_tient_la_reference('carte', 'k1', null)"),
      await echoue("select public.normalise_reference_kkiapay('abc')")];
    dit('R1 hors de l équipe : refusé, la table muette ; anon n appelle rien, ne lit rien ; l équipe lit la table, ne l écrit pas ; les aides du serveur lui restent fermées',
      [[{ ok: false, raison: 'equipe' }, { ok: false, raison: 'equipe' }, 0], ['refus', 'refus', 'refus'], [true, 'refus', 'refus', 'refus', 'refus', 'refus', null]],
      [R1, R2, R3]);

    /* ── Le serveur dit qui ── */
    await comme('service_role');
    const V = [await credit('mtn', 'SR123456', 'depot', 'client:c4', 'cm-20'), await credit('mtn', 'SR123456', 'depot', 'client:c4', 'cm-20', null, null, 'Awa (WhatsApp)'),
      await libere('mtn', 'cm-20', 'Zoe'), await libere('mtn', 'cm-20')];
    await comme('authenticated', EQUIPE);
    const V2 = await libere('mtn', 'cm-20');
    await comme('service_role');
    const V3 = await libere('mtn', 'cm-20', 'Awa (WhatsApp)');
    dit('V1 le serveur réserve en disant qui ; sans qui, refusé ; un autre déclarant, l équipe ne libèrent pas ; le même, oui',
      [{ ok: false, raison: 'sans_qui' }, { ok: true, deja: false, ref: 'SR123456' }, { ok: false, raison: 'pas_a_vous', versementId: 'cm-20', porteur: 'depot', porteurId: 'client:c4' },
        { ok: false, raison: 'sans_qui' }, { ok: false, raison: 'pas_a_vous', versementId: 'cm-20', porteur: 'depot', porteurId: 'client:c4' }, { ok: true, deja: false, ref: 'SR123456' }],
      [...V, V2, V3]);

    /* ── L'appel du poste, branché sur la base ── */
    await comme('authenticated', EQUIPE2);
    repond = async (a) => {
      try {
        const nomsP = Object.keys(a.params);
        const r = await un(`select public.${a.nom}(${nomsP.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, nomsP.map((k) => a.params[k]));
        return { data: r.r, error: null };
      } catch (e) { return { data: null, error: { message: String((e as Error)?.message ?? e) } }; }
    };
    const pk = porteurDuCredit({ genre: 'carte', carteId: 'k7' }, { idDuGeste: 'k7' })!;
    const B1 = await reserveLaReferenceDuCredit({ ...pk, fournisseur: 'kkiapay', ref: 'rcp_TxBase0001', lue: 'recu' });
    const pd = porteurDuCredit({ genre: 'verser-avoir' }, { idDuGeste: 'cm-30', compte: { type: 'client', id: 'c5' } })!;
    const B2 = await reserveLaReferenceDuCredit({ ...pd, fournisseur: 'kkiapay', ref: 'txbase0001', lue: 'tapee' });
    const B3 = await libereLaReferenceDuCredit('kkiapay', pk.versementId);
    const B4 = await reserveLaReferenceDuCredit({ ...pd, fournisseur: 'kkiapay', ref: 'txbase0001', lue: 'tapee' });
    dit('B1 le poste, branché sur la base : réservée ; refusée à un autre crédit (la carte nommée en clair) ; rendue ; reprise par l autre',
      [{ ok: true, deja: false, ref: 'TXBASE0001' }, true, { ok: true, deja: false, ref: 'TXBASE0001' }, { ok: true, deja: false, ref: 'TXBASE0001' }],
      [B1, !B2.ok && /\(une carte cadeau\)/.test(ditLeRefusDuCredit(B2, 'kkiapay')), B3, B4]);
    await enSuper();
  }
  if (avec.base) await avec.base.close();

  /* ── LES ENVELOPPES DE 0281, INCHANGÉES ── */
  {
    const a = seule;
    const b = await neuve([MIG_0281, MIG]);
    const sa = await serieDesPieces(a.base);
    const sb = await serieDesPieces(b.base);
    dit('W1 la même série de pièces (réserver, rejouer, prise, en cours, captures et traces sur les pièces, Payer par MTN, forme, changer, la direction, écrite, libérer, hors de l équipe, anon, le serveur, la reprise, en suspens) : mêmes réponses, mêmes lignes, sur 0281 seule et sous 0299',
      [true, sa.length], [JSON.stringify(range(sa)) === JSON.stringify(range(sb)), sb.length]);
    if (JSON.stringify(range(sa)) !== JSON.stringify(range(sb))) {
      sa.forEach((x, i) => { if (JSON.stringify(range(x)) !== JSON.stringify(range(sb[i]))) console.log(`       pas ${i} : 0281 ${JSON.stringify(x)}\n              0299 ${JSON.stringify(sb[i])}`); });
    }
    const signature = async (base: Any) => (await outils(base).q(`
      select p.proname, pg_get_function_arguments(p.oid) as args, pg_get_function_result(p.oid) as rend, p.prosecdef,
             has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as equipe,
             has_function_privilege('service_role', p.oid, 'execute') as service
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('reserve_la_reference_mtn', 'libere_la_reference_mtn', 'references_mtn_en_suspens')
       order by 1, 2`));
    const ga = await signature(a.base);
    const gb = await signature(b.base);
    dit('W2 une seule signature chacune (aucune surcharge), les mêmes paramètres et valeurs par défaut, le même retour, les mêmes droits', [3, true], [gb.length, JSON.stringify(ga) === JSON.stringify(gb)]);
    /* L'appel nommé de whatsapp-automate (p_ref, p_versement_id, p_piece_id, p_lue, p_branch_id, p_par), au signe près. */
    const wa = lis('supabase/functions/whatsapp-automate/index.ts');
    const corpsWa = (nomF: string) => { const i = wa.indexOf(`async function ${nomF}(`); return i < 0 ? '' : wa.slice(i, wa.indexOf('\n}\n', i)); };
    const nomsWa = [...corpsWa('reserveLaReferenceEncWa').matchAll(/\b(p_[a-z_]+):/g)].map((m) => m[1]);
    const ob = outils(b.base);
    await ob.enSuper();
    await ob.q("insert into public.invoices (id, branch_id, data) values ('i-wa', 'b1', '{\"payments\":[]}')");
    await ob.comme('service_role');
    const valeurs: Record<string, unknown> = { p_ref: '61 61 61 61', p_versement_id: 'equipe-enc-1', p_piece_id: 'i-wa', p_lue: 'tapee', p_branch_id: 'b1', p_par: 'st1 · Awa (WhatsApp)' };
    let nomme: unknown = null;
    try { nomme = (await ob.un(`select public.reserve_la_reference_mtn(${nomsWa.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, nomsWa.map((k) => valeurs[k]))).r; } catch (e) { nomme = String((e as Error)?.message ?? e); }
    let nommeL: unknown = null;
    try { nommeL = (await ob.un('select public.libere_la_reference_mtn(p_versement_id => $1, p_par => $2) as r', ['equipe-enc-1', 'st1 · Awa (WhatsApp)'])).r; } catch (e) { nommeL = String((e as Error)?.message ?? e); }
    dit('W3 l appel nommé de whatsapp-automate passe sous 0299 : réservée au nom de qui a déclaré, puis libérée', [6, { ok: true, deja: false, ref: '61616161' }, { ok: true, deja: false, ref: '61616161' }],
      [nomsWa.length, nomme, nommeL]);
    await a.base.close(); await b.base.close();
  }
}

/* ══ ⑤ LE CÂBLAGE, LU DANS LA VENTE ════════════════════════════════════ */
const sansCommentaires = (t: string) => t.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ');
const CAISSE = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
const debut = CAISSE.indexOf('if (genreV5) { if (!pay || !idDuGeste) return;');
const branche = debut < 0 ? '' : CAISSE.slice(debut, CAISSE.indexOf('let traceDuReste = ', debut));
/* La garde DANS le bloc de son genre : après le début du bloc, avant son écrivain. */
const avant = (debut: string, ecrivain: string) => { const d = branche.indexOf(debut); const i = branche.indexOf(ecrivain, d); const g = branche.indexOf('if (!(await gardeLaReference())) return;', d); return d >= 0 && i > d && g > d && g < i; };
const apres = (ecrivain: string) => { const i = branche.indexOf(ecrivain); const e = branche.indexOf('referenceEcrite();', i); return i > 0 && e > i; };
dit('V1 la vente prend MTN noté et KkiaPay pour un crédit ; la référence se garde AVANT l échéance, la carte, le dépôt, et se dit écrite APRÈS', [true, false, true, true, true, true, true, true],
  [branche.length > 1000, /famPay === 'momo' \|\| famPay === 'kkiapay'/.test(branche),
    avant("if (genreV5.genre === 'echeance') {", 'const r = await verseSurLAbonnement(genreV5.subId, versement);'),
    avant("if (genreV5.genre === 'carte') {", 'if (dejaLa) code = encaisseLaCarte(dejaLa, o);'), avant('const refusDuFoyer = foyerRefuse(', 'const d = depotDeLAvoir(prev, {'),
    apres('const r = await verseSurLAbonnement(genreV5.subId, versement);') && branche.indexOf('referenceEcrite();') > branche.indexOf('if (!r.ok) {'),
    apres('code = vendsUneCarte(neuve, o);'), apres('const d = depotDeLAvoir(prev, {')]);
dit('V2 garder la référence : la règle avant, l appel, une vente quittée pendant l attente rend la sienne, la réservation tenue jusqu à l écriture, le refus dit en clair, rien d écrit', [true, true, true, true, true, true, true],
  [CAISSE.includes('const avant = avantDeReserverLeCredit(f, traceCaisse, { horsLigne }); if (avant.k === \'refus\') { setMessageMtn(avant.message); return null; }'),
    CAISSE.includes('const v = await reserveLaReferenceDuCredit({ ...p, fournisseur: f, ref: avant.ref, lue: avant.lue, branchId: branch.id });'),
    CAISSE.includes('if (generation.current !== gen) { if (peutEtreReserveeAuCredit(v)) void libereLaReferenceDuCredit(f, p.versementId); return null; }'),
    CAISSE.includes('if (peutEtreReserveeAuCredit(v)) reserveesDuCredit.current.set(p.versementId, f);'),
    CAISSE.includes('if (issue.k === \'refus\') { setMessageMtn(issue.message); return null; }'),
    branche.includes('if (!t || generation.current !== gen) return false; traceV5 = t; return true;'),
    branche.includes('const porteurV5 = fournV5 ? porteurDuCredit(genreV5, { idDuGeste, compte: posAccount }) : null;')]);
dit('V3 la vente abandonnée (retour, navigation, onglet fermé) rend les références d un crédit pas encore écrit ; écrit, il garde la sienne', [true, true, true],
  [branche.includes('const referenceEcrite = () => { if (porteurV5) reserveesDuCredit.current.delete(porteurV5.versementId); };'),
    CAISSE.includes('for (const [id, f] of reserveesDuCredit.current) void libereLaReferenceDuCredit(f, id); reserveesDuCredit.current.clear(); };'),
    CAISSE.includes('for (const [id, f] of reserveesDuCredit.current) void libereLaReferenceDuCredit(f, id); reserveesDuCredit.current.clear(); setCaptureLue(null);')]);
dit('V4 le crédit exige la référence (le bouton le dit) ; la trace écrite avec lui : la note de l échéance, la suite de la carte, la note du dépôt (la Cagnotte en tête)', [true, true, true, true, true],
  [CAISSE.includes('&& (!fournisseurDuCredit || laReferenceDuCreditSuffit(fournisseurDuCredit, traceCaisse)));'),
    CAISSE.includes('? REFERENCE_EXIGEE[fournisseurDuCredit] : ditCeQuiManque(famPay)'),
    branche.includes("note: `Abonnement${traceV5 ? ` · ${traceDite(traceV5)}` : ''}`,"), branche.includes('if (traceV5) Object.assign(o, { suite: traceDite(traceV5) });'),
    branche.includes("const noteDuDepot = traceV5 ? [genreV5.cagnotteId ? NOTE_CAGNOTTE : '', traceDite(traceV5)].filter(Boolean).join(' · ') : '';") && branche.includes('...(noteDuDepot ? { note: noteDuDepot } : {}),')]);
dit('V5 la tuile Carte d un crédit ne prend jamais le terminal d office ; la référence gardée se dit sous le genre', [true, true],
  [CAISSE.includes('if (ch.rail && !(genreV5 && moyenRefuseParLeGenre(genre, ch.rail))) { prendsLeMoyen('), CAISSE.includes('data-caisse="reference-gardee">{REFERENCE_GARDEE(genre)}</span>')]);
const REGLE = sansCommentaires(lis('src/apps/trone/routes/vente/caisse/ce-qu-elle-prend-pur.ts'));
dit('V6 la règle des genres rouvre MTN noté, KkiaPay reçu et le TPE KkiaPay ; le terminal et les moyens du serveur restent masqués', [false, false, false, true, true],
  [/m\.set\('momopay'/.test(REGLE), /m\.set\('kkiapayRecu'/.test(REGLE), /m\.set\('tpeKkiapay'/.test(REGLE), REGLE.includes("m.set('terminal', RAISON_SANS_TERMINAL(g));"),
    REGLE.includes("for (const r of ['mtn', 'kkiapay', 'qrKkiapay', 'fedapay', 'tapgo', 'lien-regler'] as const) m.set(r, RAISON_SANS_SERVEUR(g));")]);
const TRACE = sansCommentaires(lis('src/apps/trone/routes/vente/TraceDuMoyen.tsx'));
const POCHE = sansCommentaires(lis('src/apps/trone/routes/vente/TpeDePoche.tsx'));
const TPE = sansCommentaires(lis('src/shared/tpe-kkiapay.ts'));
dit('V7 les reçus KkiaPay réservés par un crédit ne se proposent plus, ni à la vente ni au TPE de poche : la table lue par l équipe', [true, true, true, true],
  [TRACE.includes('const reservees = useLesReferencesKkiapayReservees(true);') && TRACE.includes('refsDejaPrises(pieces, [...(dejaDansLePaiement ?? []), ...reservees])'),
    POCHE.includes('refsDejaPrises(pieces, reserveesKkiapay)'), TPE.includes(".from('references_kkiapay').select('ref_normalisee').gte('cree_le', depuis)"),
    TRACE.includes("reservees.has(n) ? 'une échéance, une carte cadeau ou un avoir versé'")]);
dit('V8 la note de la capture : gardée à la lecture pour son moyen, posée une fois sur la part ou sur le versement qui ferme le ticket ; la santé relue en direct', [true, true, 3, true],
  [CAISSE.includes('setCaptureLue(m ? { note: noteDeLaCapture(l.reference), methode: m } : null);'),
    CAISSE.includes('...(noteDeLaPart ? { note: noteDeLaPart } : {}),') &&
    CAISSE.includes('const noteDeLaPart = captureLue && captureLue.methode === pay ? captureLue.note : undefined; if (noteDeLaPart) setCaptureLue(null);'),
    CAISSE.split('...(noteDuReste ? { note: noteDuReste } : {}),').length - 1,
    CAISSE.includes("const santeDesMoyens = useLaSanteDesMoyens(vue === 'vente' && enLigne, mndOn);") && CAISSE.includes('sante: santeDesMoyens,')]);

if (echecs) { console.log(`\n${echecs} controle(s) en echec sur ${controles}.`); process.exitCode = 1; }
else console.log(`\n${controles} controles. La reference d un credit tient.`);
process.exit(echecs ? 1 : 0);
