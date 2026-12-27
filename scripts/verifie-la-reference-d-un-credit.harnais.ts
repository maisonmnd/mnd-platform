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
  CARTE_NEUVE_GARDEE_MS, KKIAPAY_INJOIGNABLE_POUR_UN_CREDIT, KKIAPAY_INTROUVABLE_POUR_UN_CREDIT,
  REFERENCE_EXIGEE, ageDit, apresLaReservationDuCredit, avantDeReserverLeCredit, ditLeRefusDuCredit, ditLeVerdictPourUnCredit, fournisseurDe, idDeLaCarteNeuve,
  laReferenceDuCreditSuffit, lesReferencesEnSuspensLues, liberableMaintenant, peutEtreReserveeAuCredit, porteurDit, porteurDuCredit, quiLaTient,
  recusPrisParUnCredit, referenceGardee, traceDuCredit, verdictDuCredit,
} from '../src/shared/reference-d-un-credit-pur';
import { lesReferencesDUnCreditEnSuspens, libereLaReferenceDuCredit, libereLaReferenceDuCreditEnFermant, reserveLaReferenceDuCredit } from '../src/shared/reference-d-un-credit';
import { lesReferencesEnSuspens } from '../src/shared/reference-mtn';
import { ditLeVerdict, estDejaPrise, normaliseLaReferenceKkiapay, recuDuRegistre, recusAProposer, referenceKkiapayPlausible, refsDejaPrises } from '../src/shared/tpe-kkiapay-pur';
import { ditLeRefus, normaliseLaReference, referencePlausible, verdictDuServeur } from '../src/shared/reference-mtn-pur';
import { apresLaReservation } from '../src/shared/le-paiement-pur';
import { entreesDuRegistre } from '../src/shared/a-ranger-pur';
import { buildReceipts } from '../src/shared/receipts';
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
dit('A3 un crédit exige la référence : le mot seul ne suffit pas ; une référence refusée non plus ; KkiaPay (M3), sa référence VÉRIFIÉE ou son paiement CHOISI, jamais gardée sans réponse ni seulement photographiée',
  [false, true, false, false, true, true, false, false, false, false],
  [laReferenceDuCreditSuffit('mtn', { momo: mot }), laReferenceDuCreditSuffit('mtn', { momo: { ref: '55 66-77 88', lue: 'tapee', aPointer: true, mot: 'Ama' } as Any }),
    laReferenceDuCreditSuffit('mtn', { momo: { ref: '55667788', lue: 'tapee', aPointer: true, mot: 'Ama', refusee: 'prise' } as Any }),
    laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'abc', verifieeLe: '2026-12-17T09:00:00.000Z' } } as TraceDuMoyen),
    laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'rcp_7757889838121264', verifieeLe: '2026-12-17T09:00:00.000Z' } } as TraceDuMoyen),
    laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'TxRecu00001', choisi: true } } as TraceDuMoyen),
    laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'rcp_7757889838121264' } } as TraceDuMoyen),
    laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'rcp_7757889838121264', injoignable: true } } as TraceDuMoyen),
    laReferenceDuCreditSuffit('kkiapay', { kkiapay: { ref: 'rcp_7757889838121264' }, photo: { chemin: 'b1/x.jpg', le: '2026-12-17' } } as TraceDuMoyen),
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
    avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: '7757 8898 3812 1264', verifieeLe: '2026-12-17T09:00:00.000Z' } } as TraceDuMoyen, { horsLigne: false }),
    (() => { const a = avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: 'abc12345', verifieeLe: '2026-12-17T09:00:00.000Z' } } as TraceDuMoyen, { horsLigne: true }); return a.k === 'refus' && /Hors ligne/.test(a.message); })()]);
dit('A10 M3 : KkiaPay pour un crédit, jamais sans la réponse de KkiaPay ; muet : réessayer ou les espèces ; inconnue : refusée ; le reste, comme pour une pièce',
  [{ k: 'refus', message: REFERENCE_EXIGEE.kkiapay }, { k: 'refus', message: KKIAPAY_INJOIGNABLE_POUR_UN_CREDIT }, true, true, true,
    ditLeVerdict({ ok: false, raison: 'deja-en-ligne' }), ditLeVerdict({ ok: false, raison: 'pas-reussie' })],
  [avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: 'abc12345' } } as TraceDuMoyen, { horsLigne: false }),
    avantDeReserverLeCredit('kkiapay', { kkiapay: { ref: 'abc12345', injoignable: true } } as TraceDuMoyen, { horsLigne: false }),
    /Réessayez dans un instant, ou encaissez en espèces\.$/.test(ditLeVerdictPourUnCredit({ ok: false, raison: 'injoignable' })),
    ditLeVerdictPourUnCredit({ ok: false, raison: 'introuvable' }) === KKIAPAY_INTROUVABLE_POUR_UN_CREDIT && /ne se garde pas/.test(KKIAPAY_INTROUVABLE_POUR_UN_CREDIT),
    !/pointera le soir/.test(ditLeVerdictPourUnCredit({ ok: false, raison: 'introuvable' }) + ditLeVerdictPourUnCredit({ ok: false, raison: 'injoignable' })),
    ditLeVerdictPourUnCredit({ ok: false, raison: 'deja-en-ligne' }), ditLeVerdictPourUnCredit({ ok: false, raison: 'pas-reussie' })]);
{
  /* Q2 : « trop tôt », dit avec l'heure de Cotonou ; une date illisible tombe. */
  const tt = verdictDuCredit({ ok: false, raison: 'trop_tot', versementId: 'cre-k1', porteur: 'carte', porteurId: 'k1', liberableDes: '2026-12-18T15:05:00Z' });
  dit('A11 trop tôt (Q2) : lu avec son heure, dit en clair (la carte nommée, peut-être écrite sur un poste pas encore relié, libérable à 16 h 05 à Cotonou) ; une heure illisible tombe',
    [{ ok: false, raison: 'trop_tot', versementId: 'cre-k1', porteur: 'carte', porteurId: 'k1', liberableDes: '2026-12-18T15:05:00Z' }, true, { ok: false, raison: 'trop_tot' }],
    [tt, /^Cette référence KkiaPay \(une carte cadeau\) a été réservée par une autre personne il y a moins de six heures : elle est peut-être écrite sur un poste pas encore relié\. Elle se libère à partir de 16 h 05\.$/.test(ditLeRefusDuCredit(tt as Any, 'kkiapay')),
      verdictDuCredit({ ok: false, raison: 'trop_tot', liberableDes: 'demain' })]);
  /* M2 : la liste de la direction, lue sans confiance. */
  const lues = lesReferencesEnSuspensLues([
    { fournisseur: 'kkiapay', ref_normalisee: 'TX1', versement_id: 'cre-k1', porteur: 'carte', porteur_id: 'k1', branch_id: 'b1', lue: 'recu', cree_le: '2026-12-18T08:00:00Z', qui: 'Équipière B', liberable_des: '2026-12-18T14:00:00Z' },
    { fournisseur: 'mtn', ref_normalisee: '55667788', versement_id: 'pay-1', porteur: 'contrat', porteur_id: 's1', branch_id: null, lue: 'tapee', cree_le: '2026-12-18T08:00:00Z', qui: null, liberable_des: '2026-12-18T08:00:00Z' },
    { fournisseur: 'mtn', ref_normalisee: '1', versement_id: 'v', porteur: 'piece', porteur_id: 'i1', cree_le: '2026-12-18T08:00:00Z', liberable_des: '2026-12-18T08:00:00Z' },
    { fournisseur: 'moov', ref_normalisee: '1', versement_id: 'v', porteur: 'depot', cree_le: '2026-12-18T08:00:00Z', liberable_des: '2026-12-18T08:00:00Z' },
    { fournisseur: 'mtn', ref_normalisee: '1', versement_id: 'v', porteur: 'depot', cree_le: 'hier', liberable_des: '2026-12-18T08:00:00Z' },
    null,
  ]);
  const midi = Date.parse('2026-12-18T12:00:00Z');
  dit('A12 M2 : la liste lue sans confiance (ni pièce, ni fournisseur inconnu, ni date illisible) ; « Libérer » à partir de son heure ; l âge et le porteur en clair',
    [[['kkiapay', 'TX1', 'cre-k1', 'carte', 'k1', 'b1', 'Équipière B'], ['mtn', '55667788', 'pay-1', 'contrat', 's1', undefined, '']], [false, true],
      ['4 h 00', '40 min', '2 j'], ['Échéance de formule', 'Carte cadeau', 'Avoir versé'], null],
    [lues.map((r) => [r.fournisseur, r.ref, r.versementId, r.porteur, r.porteurId, r.branchId, r.qui]), lues.map((r) => liberableMaintenant(r, midi)),
      [ageDit('2026-12-18T08:00:00Z', midi), ageDit('2026-12-18T11:20:00Z', midi), ageDit('2026-12-16T08:00:00Z', midi)],
      [porteurDit('contrat'), porteurDit('carte'), porteurDit('depot')], lesReferencesEnSuspensLues({ pas: 'une liste' }).length ? 'liste' : null]);
  /* M2 : la carte neuve, sous un identifiant stable. */
  let n = 0;
  const neuf = () => `kc-neuve-${++n}`;
  const garde = { id: 'kc-gardee', le: '2026-12-18T08:00:00.000Z' };
  dit('A13 M2 : la carte neuve reprend son identifiant gardé (moins de 24 h, pas encore vendue) ; vendue, trop vieille, ou illisible : un neuf, gardé à son tour',
    ['kc-gardee', 'kc-gardee', 'kc-neuve-1', 'kc-neuve-2', 'kc-neuve-3', { id: 'kc-neuve-4', le: '2026-12-18T12:00:00.000Z' }, CARTE_NEUVE_GARDEE_MS],
    [idDeLaCarteNeuve(garde, { maintenantMs: midi, existe: () => false, neuf }).id, idDeLaCarteNeuve(garde, { maintenantMs: midi, existe: () => false, neuf }).garde.id,
      idDeLaCarteNeuve(garde, { maintenantMs: midi, existe: (x) => x === 'kc-gardee', neuf }).id,
      idDeLaCarteNeuve(garde, { maintenantMs: Date.parse('2026-12-19T09:00:00.000Z'), existe: () => false, neuf }).id,
      idDeLaCarteNeuve('n importe quoi', { maintenantMs: midi, existe: () => false, neuf }).id,
      idDeLaCarteNeuve(null, { maintenantMs: midi, existe: () => false, neuf }).garde, 24 * 3_600_000]);
  /* G1 : le reçu marqué au registre par un crédit, reconnu par une pièce plus tard. */
  const marques = recusPrisParUnCredit([
    { id: 'rcp_TxMarque01', provider: 'kkiapay', rangeDe: { credit: { porteur: 'carte', porteurId: 'k1', versementId: 'cre-k1' } } },
    { id: 'TxMarque02', provider: 'kkiapay', rangeDe: { credit: { porteur: 'depot', porteurId: 'client:c1', versementId: 'cm-1' }, autre: {} } },
    { id: 'TxSoir0001', provider: 'kkiapay', rangeDe: { k: { pieceId: 'i1' } } },
    { id: 'TxFeda0001', provider: 'fedapay', rangeDe: { credit: { porteur: 'carte' } } },
    { id: 'TxBizarre1', provider: 'kkiapay', rangeDe: { credit: { porteur: 'piece' } } },
  ]);
  dit('A14 G1 : les reçus pris par un crédit, sous leur forme normalisée, avec leur porteur ; ni une part rangée le soir, ni FedaPay, ni un porteur inconnu',
    [['TXMARQUE01', 'carte'], ['TXMARQUE02', 'depot']], [...marques]);
  /* m4 : une pièce refusée parce qu'un crédit tient sa référence MTN. */
  const parCredit = verdictDuServeur({ ok: false, raison: 'prise', versementId: 'cre-k1', enCours: true, porteur: 'carte', porteurId: 'k1' });
  const issue = apresLaReservation({ ref: '55667788', lue: 'tapee', aPointer: true } as Any, parCredit, () => undefined);
  dit('A15 m4 : la pièce refusée par un crédit le dit (une échéance, une carte cadeau ou un avoir), sans « libérez-la » ; une pièce qui la tient : comme avant',
    [{ ok: false, raison: 'prise', versementId: 'cre-k1', enCours: true, parUnCredit: true }, true, false, true, { ok: false, raison: 'prise', pieceId: 'i1', enCours: true }],
    /* 27 décembre 2026 : la relecture ordinaire (`apresLaReservation`) écrit la ligne, marquée ; le mot du refus se lit par `ditLeRefus`. */
    [parCredit, issue.k === 'ecrire' && issue.trace.refusee === 'prise' && /une échéance, une carte cadeau ou un avoir/.test(ditLeRefus('prise', undefined, { enCours: true, parUnCredit: true })),
      /libérez-la/.test(ditLeRefus('prise', undefined, { enCours: true, parUnCredit: true })),
      /libérez-la/.test(ditLeRefus('prise', 'la facture MND-1', { enCours: true })),
      verdictDuServeur({ ok: false, raison: 'prise', pieceId: 'i1', enCours: true, porteur: 'piece' })]);
}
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
  /* M2 : EN FERMANT LA PAGE, `keepalive`, le jeton lu tout de suite dans son tiroir. */
  const envois: { url: string; o: Any }[] = [];
  const fetchAvant = (globalThis as Any).fetch;
  (globalThis as Any).fetch = (url: string, o: Any) => { envois.push({ url, o }); return Promise.resolve({ ok: true }); };
  const sansJeton = libereLaReferenceDuCreditEnFermant('mtn', 'pay-1');
  await new Promise((r) => setTimeout(r, 0));
  const parLeClient = appels.splice(0);
  localStorage.setItem('sb-banc-auth-token', JSON.stringify({ access_token: 'jeton-du-banc', user: { id: 'u1' } }));
  const avecJeton = libereLaReferenceDuCreditEnFermant('kkiapay', 'cre-k1');
  localStorage.setItem('sb-banc-auth-token', JSON.stringify({ currentSession: { access_token: 'jeton-ancien' } }));
  libereLaReferenceDuCreditEnFermant('mtn', 'cm-1');
  localStorage.removeItem('sb-banc-auth-token');
  (globalThis as Any).fetch = fetchAvant;
  dit('C5 M2 en fermant la page : sans jeton, l appel ordinaire ; avec, la requête part avec keepalive (la porte, la clé publique, le jeton du tiroir, le fournisseur et le versement) ; l ancienne forme du tiroir aussi',
    [false, [{ nom: 'libere_la_reference_d_un_credit', params: { p_fournisseur: 'mtn', p_versement_id: 'pay-1' } }], true,
      { url: 'http://banc/rest/v1/rpc/libere_la_reference_d_un_credit', method: 'POST', keepalive: true, apikey: 'cle-publique-du-banc', auth: 'Bearer jeton-du-banc', body: { p_fournisseur: 'kkiapay', p_versement_id: 'cre-k1' } },
      'Bearer jeton-ancien', 0],
    [sansJeton, parLeClient, avecJeton,
      ((e) => e && { url: e.url, method: e.o.method, keepalive: e.o.keepalive, apikey: e.o.headers.apikey, auth: e.o.headers.authorization, body: JSON.parse(e.o.body) })(envois[0]),
      envois[1]?.o.headers.authorization, appels.splice(0).length]);
  /* M2 : la liste de la direction, et celle de 0281 qui garde les crédits. */
  repond = async () => ({ data: [{ fournisseur: 'kkiapay', ref_normalisee: 'TX1', versement_id: 'cre-k1', porteur: 'carte', porteur_id: 'k1', branch_id: 'b1', lue: 'recu', cree_le: '2026-12-18T08:00:00Z', qui: 'Équipière B', liberable_des: '2026-12-18T14:00:00Z' }], error: null });
  const l1 = await lesReferencesDUnCreditEnSuspens();
  const al = appels.splice(0);
  repond = async () => ({ data: null, error: { message: 'Could not find the function public.references_d_un_credit_en_suspens' } });
  const l2 = await lesReferencesDUnCreditEnSuspens();
  appels.splice(0);
  repond = async () => ({ data: [{ ref_normalisee: '55667788', versement_id: 'cm-1', piece_id: null, branch_id: 'b1', lue: 'tapee', cree_le: '2026-12-18T08:00:00Z', a_vous: true },
    { ref_normalisee: '91919191', versement_id: 'pay-9', piece_id: 'inv-9', lue: 'capture', cree_le: '2026-12-18T08:00:00Z', a_vous: false }], error: null });
  const l3 = await lesReferencesEnSuspens();
  appels.splice(0);
  repond = async () => ({ data: { ok: true, deja: false, ref: '55667788' }, error: null });
  dit('C6 M2 : la liste d un crédit en suspens (tous fournisseurs, 15 minutes), lue ; avant 0299, null ; celle de 0281 garde la réservation d un crédit, sans pièce',
    [[{ nom: 'references_d_un_credit_en_suspens', params: { p_fournisseur: null, p_minutes: 15 } }], 1, 'TX1', null, [['55667788', 'cm-1', undefined], ['91919191', 'pay-9', 'inv-9']]],
    [al, l1?.length, l1?.[0]?.ref, l2, (l3 ?? []).map((r) => [r.ref, r.versementId, r.pieceId])]);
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
    await q("insert into public.credit_movements (id, branch_id, data) values ('cm-1', 'b1', '{\"holderType\":\"family\",\"holderId\":\"f1\",\"kind\":\"depot\"}')");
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
      await q("insert into public.credit_movements (id, branch_id, data) values ('cre-k6', 'b1', '{\"holderType\":\"carte\",\"holderId\":\"k6\"}'), ('cre-k8', 'b1', '{\"holderType\":\"client\",\"holderId\":\"c8\"}'), ('cm-7', 'b1', '{\"holderType\":\"client\",\"holderId\":\"c7\"}')");
      await q("insert into public.cartes_cadeaux (id, branch_id, data) values ('k8', 'b1', '{\"statut\":\"rattachee\",\"creditId\":\"cre-k8\"}')");
      dit('E4 écrite, la carte : réglée ou rattachée AVEC ce crédit, ou son crédit au registre ; à régler, annulée, réglée avec un autre : non ; un porteur inconnu : non',
        [false, false, true, false, true, false, false],
        [await ecrite('carte', 'k2', 'cre-k2'), await ecrite('carte', 'k3', 'cre-k3'), await ecrite('carte', 'k4', 'cre-k4'), await ecrite('carte', 'k5', 'cre-k5'),
          await ecrite('carte', 'k6', 'cre-k6'), await ecrite('autre', 'k1', 'cre-k1'), await ecrite('contrat', 's2', 'pay-1')]);
      /* m1 : le versement ET son porteur. Le crédit d'une autre carte, le
         mouvement d'un autre compte n'écrivent pas une réservation qui ne les
         porte pas (elle serait prise pour toujours) ; la carte rattachée à une
         fiche se reconnaît par son `creditId`. */
      dit('E5 m1 : écrite seulement sous SON porteur (le crédit d une autre carte, d un autre compte : non) ; rattachée, la carte se reconnaît par son crédit',
        [false, false, true, true, false, false],
        [await ecrite('carte', 'k2', 'cre-k6'), await ecrite('carte', 'k9', 'cre-k6'), await ecrite('carte', 'k8', 'cre-k8'), await ecrite('depot', 'client:c7', 'cm-7'),
          await ecrite('depot', 'client:c1', 'cm-7'), await ecrite('depot', 'family:c7', 'cm-7')]);
      /* m10 : le contrat se juge aussi par sa pièce de formule (celle qu'il
         nomme par `invoiceId`, ou qui le nomme par `subId`) : 0148 écrit les deux. */
      await q("insert into public.invoices (id, branch_id, data) values ('i-f1', 'b1', $1::jsonb), ('i-f2', 'b1', $2::jsonb)", [
        JSON.stringify({ id: 'i-f1', kind: 'facture', payments: [{ id: 'pay-f1', amountXof: 1000 }] }),
        JSON.stringify({ id: 'i-f2', kind: 'facture', subId: 's3', payments: [{ id: 'pay-f2', amountXof: 1000 }] })]);
      await q("insert into public.subscribers (id, branch_id, data) values ('s3', 'b1', $1::jsonb), ('s4', 'b1', $2::jsonb)", [
        JSON.stringify({ payments: [], invoiceId: 'i-f1' }), JSON.stringify({ payments: [] })]);
      dit('E6 m10 : le contrat écrit par sa pièce de formule (nommée par le contrat, ou qui le nomme) ; la pièce d un autre contrat, non',
        [true, true, false, false],
        [await ecrite('contrat', 's3', 'pay-f1'), await ecrite('contrat', 's3', 'pay-f2'), await ecrite('contrat', 's4', 'pay-f1'), await ecrite('contrat', 's4', 'pay-f2')]);
    }

    /* ── La libération d'une orpheline : selon le porteur, par qui l'a faite (ou la direction) ── */
    await comme('authenticated', EQUIPE);
    const L1 = [await credit('mtn', 'GH111111', 'depot', 'client:c2', 'cm-9'), await credit('kkiapay', 'TxPoche0001', 'carte', 'k2', 'cre-k2')];
    await enSuper();
    const pocheMarquee = (await un("select data from public.payments where id = 'TxPoche0001'")).data;
    await comme('authenticated', EQUIPE2);
    const L2 = [await libere('mtn', 'cm-9'), await libere('kkiapay', 'cre-k2'), await credit('mtn', 'GH111111', 'depot', 'client:c3', 'cm-10')];
    await comme('authenticated', EQUIPE);
    const L3 = [await libere('mtn', 'cm-9'), await libere('mtn', 'cm-9'), await credit('mtn', 'GH111111', 'depot', 'client:c3', 'cm-10')];
    await comme('authenticated', DIRECTION);
    /* Q2 : la carte d'une autre, la direction ne la libère qu'après 6 heures
       (elle s'écrit au poste, peut-être sur un poste pas encore relié). */
    const tot = await libere('kkiapay', 'cre-k2');
    const L4a = { ...tot, liberableDes: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(String(tot.liberableDes ?? '')) };
    await enSuper();
    const ecart = (await un("select round(extract(epoch from ($1::timestamptz - cree_le)) / 3600)::int as h from public.references_kkiapay where versement_id = 'cre-k2'", [String(tot.liberableDes ?? '')])).h;
    await q("update public.references_kkiapay set cree_le = now() - interval '7 hours' where versement_id = 'cre-k2'");
    await comme('authenticated', DIRECTION);
    const L4 = [await libere('kkiapay', 'cre-k2'), await libere('kkiapay', 'pas-de-versement'), await libere('autre', 'cm-9'), await libere('mtn', ' ')];
    dit('L1 l écriture du crédit a échoué : une collègue ne libère pas sa réservation (ni ne la prend), elle oui, une seconde fois « déjà » ; elle se reprend ; la direction libère la carte d une autre après 6 heures seulement',
      [[{ ok: true, deja: false, ref: 'GH111111' }, { ok: true, deja: false, ref: 'TXPOCHE0001' }],
        [{ ok: false, raison: 'pas_a_vous', versementId: 'cm-9', porteur: 'depot', porteurId: 'client:c2' },
          { ok: false, raison: 'pas_a_vous', versementId: 'cre-k2', porteur: 'carte', porteurId: 'k2' },
          { ok: false, raison: 'prise', versementId: 'cm-9', enCours: true, porteur: 'depot', porteurId: 'client:c2' }],
        [{ ok: true, deja: false, ref: 'GH111111' }, { ok: true, deja: true, ref: '' }, { ok: true, deja: false, ref: 'GH111111' }],
        [{ ok: false, raison: 'trop_tot', versementId: 'cre-k2', liberableDes: true, porteur: 'carte', porteurId: 'k2' }, 6],
        [{ ok: true, deja: false, ref: 'TXPOCHE0001' }, { ok: true, deja: true, ref: '' }, { ok: false, raison: 'fournisseur' }, { ok: false, raison: 'sans_versement' }]],
      [L1, L2, L3, [L4a, ecart], L4]);
    /* G1 : LA MARQUE AU REGISTRE, posée avec la réservation, retirée avec elle. */
    await enSuper();
    const sansLe = (d: Any) => { const c = JSON.parse(JSON.stringify(d ?? {})); if (c?.rangeDe?.credit) delete c.rangeDe.credit.le; return c; };
    const tpeMarquee = (await un("select data from public.payments where id = 'TxTpe00001'")).data;
    const pocheRendue = (await un("select data from public.payments where id = 'TxPoche0001'")).data;
    dit('G0 la marque au registre (G1) : le reçu du TPE pris par une carte (rangé, sa cible « credit:carte:k1 », son crédit nommé, l heure posée) ; l autre montant d un TPE de poche garde son partnerId ; rendue, la ligne redevient celle d avant',
      [{ provider: 'kkiapay', partnerId: '', rangee: true, cibleVisee: 'credit:carte:k1', rangeDe: { credit: { porteur: 'carte', porteurId: 'k1', versementId: 'cre-k1' } } }, true,
        { provider: 'kkiapay', partnerId: 'tpa-x1', rangee: true, cibleVisee: 'credit:carte:k2', rangeDe: { credit: { porteur: 'carte', porteurId: 'k2', versementId: 'cre-k2' } } },
        { provider: 'kkiapay', partnerId: 'tpa-x1' }],
      [sansLe(tpeMarquee), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(String(tpeMarquee?.rangeDe?.credit?.le ?? '')), sansLe(pocheMarquee), pocheRendue]);
    {
      await enSuper();
      await q(`insert into public.payments (id, branch_id, data) values
        ('TxFeda00002', 'b1', '{"provider":"fedapay","partnerId":""}'),
        ('TxDeuxParts1', 'b1', '{"provider":"kkiapay","partnerId":"","rangee":true,"cibleVisee":"credit:carte:kx","rangeDe":{"soir":{"pieceId":"i1"},"credit":{"porteur":"carte","porteurId":"kx","versementId":"cre-kx"}}}'),
        ('TxAutreCre01', 'b1', '{"provider":"kkiapay","partnerId":"","rangee":true,"cibleVisee":"credit:carte:ky","rangeDe":{"credit":{"porteur":"carte","porteurId":"ky","versementId":"cre-ky"}}}')`);
      const marque = async (ref: string) => (await un("select public.marque_le_registre_d_un_credit($1, 'carte', 'kz', 'cre-kz') as n", [ref])).n;
      const demarque = async (ref: string, v: string) => (await un('select public.demarque_le_registre_d_un_credit($1, $2) as n', [ref, v])).n;
      const lu = async (id: string) => (await un('select data from public.payments where id = $1', [id])).data;
      const G0b = [await marque('TXCIBLE0001'), await marque('TXENLIGNERDV'), await marque('TXFEDA00002'), await demarque('TXAUTRECRE01', 'cre-kx'), await demarque('TXDEUXPARTS1', 'cre-kx')];
      dit('G0 ... jamais par-dessus une autre cible (un paiement en ligne, un rendez-vous), ni sur un FedaPay ; rendue, seule la marque de CE crédit tombe (celle d un autre crédit reste ; une part rangée le soir reste, la ligne reste rangée)',
        [[0, 0, 0, 0, 1], { provider: 'kkiapay', partnerId: '', cibleVisee: 'cc-3' }, { provider: 'kkiapay', partnerId: 'rdv-7' }, { provider: 'fedapay', partnerId: '' },
          { provider: 'kkiapay', partnerId: '', rangee: true, cibleVisee: 'credit:carte:ky', rangeDe: { credit: { porteur: 'carte', porteurId: 'ky', versementId: 'cre-ky' } } },
          { provider: 'kkiapay', partnerId: '', rangee: true, cibleVisee: 'credit:carte:kx', rangeDe: { soir: { pieceId: 'i1' } } }],
        [G0b, await lu('TxCible0001'), await lu('TxEnLigneRdv'), await lu('TxFeda00002'), await lu('TxAutreCre01'), await lu('TxDeuxParts1')]);
    }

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
      await credit('mtn', 'EF987654', 'piece', 'i1', 'v-p9'), await credit('mtn', 'PQ123456', 'carte', 'k9', 'cre-k10')];
    /* Le contrat se reprend comme une pièce (la base sait s'il est écrit). */
    const S3 = [await credit('mtn', 'CT123456', 'contrat', 's4', 'pay-c1')];
    await enSuper();
    await q("update public.references_mtn set cree_le = now() - interval '20 minutes' where versement_id = 'pay-c1'");
    await comme('authenticated', EQUIPE);
    S3.push(await credit('mtn', 'CT123456', 'contrat', 's4', 'pay-c2'));
    dit('S1 en suspens passé 15 minutes : un crédit réservé et pas écrit compte (sans pièce) ; un contrat écrit, non ; reprise par son autrice sur le MÊME porteur, une pièce ou un contrat seulement (m2 : une carte, un dépôt, jamais)',
      [[{ ref_normalisee: 'EF987654', versement_id: 'v-p1', piece_id: 'i1', a_vous: true }, { ref_normalisee: 'GH111111', versement_id: 'cm-10', piece_id: null, a_vous: true },
        { ref_normalisee: 'PQ123456', versement_id: 'cre-k9', piece_id: null, a_vous: true }],
        [{ ok: false, raison: 'prise', versementId: 'cm-10', enCours: true, porteur: 'depot', porteurId: 'client:c3' },
          { ok: false, raison: 'prise', versementId: 'cm-10', enCours: true, porteur: 'depot', porteurId: 'client:c3' },
          { ok: true, deja: false, ref: 'EF987654', reprisDe: 'v-p1' },
          { ok: false, raison: 'prise', versementId: 'cre-k9', enCours: true, porteur: 'carte', porteurId: 'k9' }],
        [{ ok: true, deja: false, ref: 'CT123456' }, { ok: true, deja: false, ref: 'CT123456', reprisDe: 'pay-c1' }]],
      [S1, S2, S3]);

    /* ── M2 : la liste de la direction (« Références en suspens ») ── */
    await enSuper();
    await q('update public.staff set name = $2 where user_id = $1', [EQUIPE, 'Équipière B']);
    await q("update public.references_mtn set cree_le = now() - interval '20 minutes' where versement_id = 'pay-c2'");
    await comme('authenticated', DIRECTION);
    const LD = await q(`select fournisseur, ref_normalisee, versement_id, porteur, porteur_id, branch_id, lue, qui,
        round(extract(epoch from (liberable_des - cree_le)) / 3600)::int as h from public.references_d_un_credit_en_suspens(null, 15)`);
    const LDk = (await q("select versement_id, porteur from public.references_d_un_credit_en_suspens(' KkiaPay ', 0) order by versement_id"));
    const LD0 = (await q('select fournisseur, versement_id from public.references_d_un_credit_en_suspens()')).length;
    const LDm = (await q("select versement_id from public.references_d_un_credit_en_suspens('mtn', 0) order by 1")).map((r) => r.versement_id);
    await comme('authenticated', EQUIPE);
    const LE = (await q('select * from public.references_d_un_credit_en_suspens(null, 0)')).length;
    await comme('authenticated', DEHORS);
    const LH = (await q('select * from public.references_d_un_credit_en_suspens(null, 0)')).length;
    await comme('anon');
    const LA = await echoue('select * from public.references_d_un_credit_en_suspens(null, 0)');
    dit('LS M2 la liste de la direction : les crédits pas écrits (MTN et KkiaPay), passé 15 minutes, qui (son nom), libérable tout de suite (le contrat) ou 6 heures après (la carte, l avoir) ; ni pièce, ni crédit écrit ; l équipe, hors de l équipe : rien ; anon : refusé',
      [[{ fournisseur: 'mtn', ref_normalisee: 'GH111111', versement_id: 'cm-10', porteur: 'depot', porteur_id: 'client:c3', branch_id: null, lue: 'tapee', qui: 'Équipière B', h: 6 },
        { fournisseur: 'mtn', ref_normalisee: 'PQ123456', versement_id: 'cre-k9', porteur: 'carte', porteur_id: 'k9', branch_id: null, lue: 'tapee', qui: 'Équipière B', h: 6 },
        { fournisseur: 'mtn', ref_normalisee: 'CT123456', versement_id: 'pay-c2', porteur: 'contrat', porteur_id: 's4', branch_id: 'b1', lue: 'tapee', qui: 'Équipière B', h: 0 }],
        [{ versement_id: 'cm-4', porteur: 'depot' }, { versement_id: 'cre-k2', porteur: 'carte' }], 3, ['cm-10', 'cre-k9', 'pay-c2'], 0, 0, 'refus'],
      [LD, LDk, LD0, LDm, LE, LH, LA]);

    /* ── M1 : un contrat se juge APRÈS son écriture en vol ──
       PGlite n'a qu'une connexion : deux sessions qui se croisent ne se
       jouent pas ici. Le banc prouve que la libération et la réservation
       prennent la ligne du contrat `for share` (le verrou que l'écriture de
       0148, `for update`, fait attendre) AVANT de juger, et jamais pour une
       carte ou un avoir. */
    const sousVerrou = async (role: 'authenticated', sub: string, sql: string, p: unknown[]) => {
      await enSuper();
      await q('begin');
      try {
        await comme(role, sub);
        const r = (await un(sql, p)).r;
        await q('reset role');
        const n = (await un("select count(*)::int as n from pg_locks where pid = pg_backend_pid() and relation = 'public.subscribers'::regclass and mode = 'RowShareLock'")).n;
        return [r, n];
      } finally { await q('rollback'); }
    };
    const M1 = [
      await sousVerrou('authenticated', EQUIPE, 'select public.libere_la_reference_d_un_credit($1, $2) as r', ['mtn', 'pay-c2']),
      await sousVerrou('authenticated', EQUIPE, 'select public.libere_la_reference_d_un_credit($1, $2) as r', ['mtn', 'cm-10']),
      await sousVerrou('authenticated', EQUIPE2, 'select public.reserve_la_reference_d_un_credit($1, $2, $3, $4, $5) as r', ['mtn', 'CT123456', 'carte', 'k2', 'cre-k12']),
      await sousVerrou('authenticated', EQUIPE, 'select public.reserve_la_reference_d_un_credit($1, $2, $3, $4, $5) as r', ['mtn', 'CT999999', 'contrat', 's4', 'pay-c2']),
      await sousVerrou('authenticated', EQUIPE, 'select public.reserve_la_reference_d_un_credit($1, $2, $3, $4, $5) as r', ['mtn', 'GH222222', 'depot', 'client:c3', 'cm-10']),
      await sousVerrou('authenticated', DIRECTION, 'select public.libere_la_reference_d_un_credit($1, $2) as r', ['mtn', 'pay-c2']),
    ];
    const ordre = (MIG.match(/perform public\.attends_le_porteur\((v_t|v_a)\.porteur, (v_t|v_a)\.porteur_id\);\s*if public\.reference_ecrite_selon_le_porteur\(/g) ?? []).length;
    dit('T1 M1 : la libération et la réservation attendent l écriture en vol d un contrat (la ligne du contrat prise `for share` avant de juger, 5 s au plus), jamais pour une carte ou un avoir ; la direction libère un contrat d une autre tout de suite (après le verrou) ; rien ne reste après',
      [[[{ ok: true, deja: false, ref: 'CT123456' }, 1], [{ ok: true, deja: false, ref: 'GH111111' }, 0],
        [{ ok: false, raison: 'prise', versementId: 'pay-c2', enCours: true, porteur: 'contrat', porteurId: 's4' }, 1],
        [{ ok: true, deja: false, ref: 'CT999999' }, 1], [{ ok: true, deja: false, ref: 'GH222222' }, 0], [{ ok: true, deja: false, ref: 'CT123456' }, 1]], 3, 2,
        [{ versement_id: 'cm-10', ref_normalisee: 'GH111111' }, { versement_id: 'pay-c2', ref_normalisee: 'CT123456' }]],
      [M1, ordre, (MIG.match(/set lock_timeout = '5s'\s*as \$\$\s*declare\s*v_fourn/g) ?? []).length,
        await q("select versement_id, ref_normalisee from public.references_mtn where versement_id in ('pay-c2', 'cm-10', 'cre-k12') order by 1")]);

    /* ── m11 : l'enveloppe de 0281 sur la ligne d'un crédit, la règle du crédit ── */
    await comme('authenticated', EQUIPE);
    const EV = [await o.liberePiece('pay-1')];
    await comme('authenticated', EQUIPE2);
    EV.push(await o.liberePiece('cm-10'));
    await comme('authenticated', DIRECTION);
    const tard = await o.liberePiece('cre-k9');
    EV.push({ ...tard, liberableDes: typeof tard.liberableDes === 'string' });
    await comme('authenticated', EQUIPE);
    EV.push(await o.liberePiece('cm-10'));
    dit('m11 libere_la_reference_mtn (l enveloppe) sur un crédit : la règle du crédit (écrit : jamais ; une collègue : non ; la direction, la carte d une autre : après 6 heures ; son autrice : oui)',
      [{ ok: false, raison: 'versement_ecrit', versementId: 'pay-1', porteur: 'contrat', porteurId: 's1' },
        { ok: false, raison: 'pas_a_vous', versementId: 'cm-10', porteur: 'depot', porteurId: 'client:c3' },
        { ok: false, raison: 'trop_tot', versementId: 'cre-k9', liberableDes: true, porteur: 'carte', porteurId: 'k9' },
        { ok: true, deja: false, ref: 'GH111111' }], EV);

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

  /* ── G1 : 0299 AVEC LA VAGUE D (0300), DANS LA MÊME BASE ──
     Les migrations dans l'ordre de la base (0300 passée le 18 décembre,
     0299 après elle). Le reçu pris par un crédit se marque sur sa ligne du
     registre : la carte « À ranger ce soir » (`entreesDuRegistre`), les
     encaissements (`buildReceipts`), la vente (`recuDuRegistre`) et
     `kkiapay-tpe` (son test, lu dans la fonction) se taisent, sans que leur
     code change ; la même référence tapée à J+2 sur une pièce est refusée en
     nommant le crédit ; rendue, la ligne redevient celle d'avant. */
  {
    const M0262 = lis('supabase/migrations/0262_les_ecritures_qui_ne_changent_rien.sql');
    const fonctionDe = (sql: string, nom: string): string => { const i = sql.indexOf(`create or replace function public.${nom}()`); const k = sql.indexOf('end $$;', i); return i < 0 ? '' : sql.slice(i, k + 7); };
    const AVEC_0300 = `
      create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
      create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
      create table public.cashboxes (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
      create table public.entrees_hors_activite (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
      create table public.clients (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
      create table public.families (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
      create table public.invoice_audit (id bigserial primary key, invoice_id text not null, branch_id text, numero text, auteur uuid,
        fait_le timestamptz not null default now(), avant jsonb not null, apres jsonb not null);
      alter table public.collectes_mtn add column pose_le timestamptz, add column a_rapprocher text, add column updated_at timestamptz not null default now();
      ${fonctionDe(M0262, 'a_rien_a_ecrire')}
      ${fonctionDe(M0262, 'l_heure_ne_bouge_pas')}
      create trigger a_rien_a_ecrire before update on public.invoices for each row execute function public.a_rien_a_ecrire();
      create trigger invoices_touch before update on public.invoices for each row execute function public.touch_updated_at();
      create trigger z_l_heure_ne_bouge_pas before update on public.invoices for each row execute function public.l_heure_ne_bouge_pas();
      create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();
    `;
    const d = await neuve([AVEC_0300, ...['0266_une_seule_porte', '0282_retire_le_versement', '0295_la_garde_des_versements', '0297_le_merci_a_son_jour']
      .map((f) => lis(`supabase/migrations/${f}.sql`)), MIG_0281, lis('supabase/migrations/0300_le_soir_range.sql'), MIG]);
    dit('G2 sur une base qui porte la vague D (0266, 0282, 0295, 0297, 0281, 0300) : 0299 passe ; son essai à blanc tient et ne laisse rien',
      [null, [true, 0]], [d.erreur, d.erreur ? null : await essai(d.base)]);
    if (!d.erreur) {
      const od = outils(d.base);
      const { q, un, comme, enSuper, credit, libere } = od;
      /* Le test de `kkiapay-tpe` (« déjà en ligne »), tel que la fonction l'écrit. */
      const KT = lis('supabase/functions/kkiapay-tpe/index.ts');
      const testKt = KT.match(/if \(lues\.some\(\(deja\) => (.+?)\)\) \{\n\s*return json\(\{ ok: false, raison: 'deja-en-ligne'/)?.[1] ?? '';
      const dejaEnLigne = testKt ? (new Function('deja', `return !!(${testKt});`) as (x: Any) => boolean) : () => null;
      const MAINT = Date.now();
      const O = { branchId: 'b1', recoitLesSansMaison: false, maintenantMs: MAINT };
      const at = new Date(MAINT - 3_600_000).toISOString();
      const L = (id: string, plus: Record<string, unknown> = {}) => ({ id, provider: 'kkiapay', status: 'success', origine: 'tpe', amountXof: 25000, feesXof: 0, at, partnerId: '', branchId: 'b1', ...plus });
      const enPaiement = (r: Any) => ({ ...r.data, id: r.id, branchId: r.branch_id });
      const ligneDe = async (id: string) => un('select id, branch_id, data from public.payments where id = $1', [id]);
      const recusDe = (rows: Any[]) => buildReceipts({
        branchId: 'b1', invoices: [], online: rows.map(enPaiement), appointments: [], credits: [], formation: [], abonnements: [],
        nameOf: () => 'Cliente', apptLabel: () => '', horsActivite: [], recoitLesSansMaison: false,
      } as Any).map((x: Any) => [x.ref, x.kind, x.amountXof, x.label]);
      const vu = async (ids: string[]) => {
        await enSuper();
        const rows: Any[] = [];
        for (const id of ids) rows.push(await ligneDe(id));
        return {
          soir: rows.map((r) => entreesDuRegistre(r, O).map((e) => [e.registre, e.genre, e.raison])),
          vente: rows.map((r) => !!recuDuRegistre(r)), kkiapayTpe: rows.map((r) => dejaEnLigne(r)), encaissements: recusDe(rows),
        };
      };
      await enSuper();
      await q('insert into public.payments (id, branch_id, data) values ($1, $2, $3), ($4, $5, $6), ($7, $8, $9)', [
        'TxSoirTpe01', 'b1', L('TxSoirTpe01'),
        'TxSoirPoche1', 'b1', L('TxSoirPoche1', { partnerId: 'tpa-z1', motif: 'autre' }),
        'TxSoirRange1', 'b1', L('TxSoirRange1', { origine: 'en-ligne', partnerId: 'reg-r1', clientId: 'c1', aRapprocher: 'piece_introuvable', aRapprocherXof: 25000,
          aRapprocherDe: { piece_introuvable: { xof: 25000, raison: 'piece_introuvable', le: at } } })]);
      await q("insert into public.cartes_cadeaux (id, branch_id, data) values ('kS1', 'b1', '{\"statut\":\"a-regler\"}'), ('kS2', 'b1', '{\"statut\":\"a-regler\"}'), ('kS3', 'b1', '{\"statut\":\"a-regler\"}')");
      await q('insert into public.invoices (id, branch_id, data) values ($1, $2, $3)', ['fS1', 'b1', {
        id: 'fS1', kind: 'facture', status: 'envoyée', number: 'MND-S1', date: at.slice(0, 10), clientId: 'c1', branchId: 'b1',
        lines: [{ label: 'Rituel', qty: 1, unitXof: 25000, discountPct: 0 }], globalDiscountPct: 0, payments: [] }]);

      const G3 = await vu(['TxSoirTpe01', 'TxSoirPoche1']);
      dit('G3 avant : le reçu du TPE est « sur aucune pièce » (la carte du soir, les encaissements), proposé à la vente ; l autre montant d un TPE de poche, « Acompte en ligne »',
        { soir: [[['TxSoirTpe01', 'entiere', 'sur_aucune_piece']], []], vente: [true, true], kkiapayTpe: [false, true],
          encaissements: [['TxSoirTpe01', 'a-rapprocher', 25000, 'À rapprocher : paiement au TPE KkiaPay, sur aucune pièce'], ['TxSoirPoche1', 'acompte', 25000, 'Acompte en ligne']] }, G3);

      await comme('authenticated', EQUIPE);
      const G4r = [await credit('kkiapay', 'rcp_TxSoirTpe01', 'carte', 'kS1', 'cre-kS1', 'recu'), await credit('kkiapay', 'TxSoirPoche1', 'depot', 'client:c1', 'cm-S1'),
        await credit('kkiapay', 'TXSOIRTPE01', 'carte', 'kS1', 'cre-kS1')];
      await comme('authenticated', EQUIPE2);
      G4r.push(await credit('kkiapay', 'TxSoirTpe01', 'carte', 'kS2', 'cre-kS2'));
      const G4 = await vu(['TxSoirTpe01', 'TxSoirPoche1']);
      const lignesG4 = [await ligneDe('TxSoirTpe01'), await ligneDe('TxSoirPoche1')];
      dit('G4 pris par un crédit : la carte du soir, la vente, kkiapay-tpe et les encaissements se taisent ; le poste le reconnaît (son porteur) ; « Réessayer » : déjà (jamais « en ligne ») ; un autre crédit : pris, la carte nommée',
        [[{ ok: true, deja: false, ref: 'TXSOIRTPE01' }, { ok: true, deja: false, ref: 'TXSOIRPOCHE1' }, { ok: true, deja: true, ref: 'TXSOIRTPE01' },
          { ok: false, raison: 'prise', versementId: 'cre-kS1', enCours: true, porteur: 'carte', porteurId: 'kS1' }],
          { soir: [[], []], vente: [false, false], kkiapayTpe: [true, true], encaissements: [] }, [['TXSOIRTPE01', 'carte'], ['TXSOIRPOCHE1', 'depot']]],
        [G4r, G4, [...recusPrisParUnCredit(lignesG4.map(enPaiement))]]);

      /* La réservation avant sa ligne (le filet de KkiaPay l'inscrit après) : « Réessayer » la marque. */
      await comme('authenticated', EQUIPE);
      const G5r = [await credit('kkiapay', 'TxSoirTard01', 'carte', 'kS3', 'cre-kS3')];
      await enSuper();
      await q('insert into public.payments (id, branch_id, data) values ($1, $2, $3)', ['TxSoirTard01', 'b1', L('TxSoirTard01')]);
      const avantReessai = (await vu(['TxSoirTard01'])).soir;
      await comme('authenticated', EQUIPE);
      G5r.push(await credit('kkiapay', 'TxSoirTard01', 'carte', 'kS3', 'cre-kS3'));
      dit('G5 la ligne arrivée après la réservation : « Réessayer » (le même versement) la marque', [[{ ok: true, deja: false, ref: 'TXSOIRTARD01' }, { ok: true, deja: true, ref: 'TXSOIRTARD01' }],
        [[['TxSoirTard01', 'entiere', 'sur_aucune_piece']]], { soir: [[]], vente: [false], kkiapayTpe: [true], encaissements: [] }],
        [G5r, avantReessai, await vu(['TxSoirTard01'])]);
      /* Le versement prend une autre référence : la ligne de l'ancienne est rendue. */
      await comme('authenticated', EQUIPE);
      const G5b = await credit('kkiapay', 'TxSoirAutre1', 'carte', 'kS3', 'cre-kS3');
      dit('G5b le versement prend une autre référence : la ligne de l ancienne est rendue (de nouveau sur aucune pièce)',
        [{ ok: true, deja: false, ref: 'TXSOIRAUTRE1' }, [[['TxSoirTard01', 'entiere', 'sur_aucune_piece']]]], [G5b, (await vu(['TxSoirTard01'])).soir]);

      /* Une part rangée le soir par la vague D : elle n'est plus à prendre par un crédit. */
      await comme('service_role');
      const rg = (await un('select public.range_sur_sa_piece($1, $2, $3, $4) as r', ['TxSoirRange1', 'piece_introuvable', 'fS1', { par: 'Dir', direction: true }])).r;
      await comme('authenticated', EQUIPE2);
      dit('G6 une transaction rangée sur sa pièce par la vague D (0300) : un crédit ne la prend pas (en ligne, sa cible dite)', [true, { ok: false, raison: 'en_ligne', cible: 'reg-r1' }],
        [rg?.ok === true, await credit('kkiapay', 'TxSoirRange1', 'carte', 'kS2', 'cre-kS2')]);

      /* J+2 : la carte est écrite ; la même référence tapée sur une pièce. */
      await enSuper();
      await q("update public.references_kkiapay set cree_le = now() - interval '2 days' where versement_id = 'cre-kS1'");
      await q("update public.cartes_cadeaux set data = '{\"statut\":\"reglee\",\"creditId\":\"cre-kS1\"}'::jsonb where id = 'kS1'");
      await comme('authenticated', EQUIPE2);
      const j2 = await credit('kkiapay', 'rcp_TxSoirTpe01', 'piece', 'fS1', 'v-S9');
      const G7 = await vu(['TxSoirTpe01']);
      const prisJ2 = recusPrisParUnCredit([enPaiement(await ligneDe('TxSoirTpe01'))]);
      await comme('authenticated', DIRECTION);
      const listeJ2 = (await q("select versement_id from public.references_d_un_credit_en_suspens('kkiapay', 0) order by 1")).map((r) => r.versement_id);
      await comme('authenticated', EQUIPE);
      const libereEcrite = await libere('kkiapay', 'cre-kS1');
      dit('G7 à J+2, la carte écrite : la même référence sur une pièce est refusée en nommant la carte (la base et le poste) ; la ligne reste muette ; la liste de la direction ne la montre plus ; elle ne se libère plus',
        [{ ok: false, raison: 'prise', versementId: 'cre-kS1', porteur: 'carte', porteurId: 'kS1' }, true,
          { soir: [[]], vente: [false], kkiapayTpe: [true], encaissements: [] }, [true, 'une carte cadeau'], ['cm-S1', 'cre-kS3'],
          { ok: false, raison: 'versement_ecrit', versementId: 'cre-kS1', porteur: 'carte', porteurId: 'kS1' }],
        [j2, /^Cette référence KkiaPay est déjà encaissée \(une carte cadeau\)/.test(ditLeRefusDuCredit(verdictDuCredit(j2) as Any, 'kkiapay')), G7,
          [estDejaPrise(refsDejaPrises([], [...prisJ2.keys()]), ' rcp_txsoirtpe01'), quiLaTient({ porteur: prisJ2.get('TXSOIRTPE01') as Any })], listeJ2, libereEcrite]);

      /* Rendue (l'avoir n'a pas été écrit) : la ligne redevient celle d'avant. */
      await comme('authenticated', EQUIPE);
      const rendue = await libere('kkiapay', 'cm-S1');
      const G8 = await vu(['TxSoirPoche1']);
      dit('G8 rendue par son autrice : la marque tombe, la ligne redevient celle d avant (l autre montant, de nouveau proposé à la vente et aux encaissements)',
        [{ ok: true, deja: false, ref: 'TXSOIRPOCHE1' }, L('TxSoirPoche1', { partnerId: 'tpa-z1', motif: 'autre' }),
          { soir: [[]], vente: [true], kkiapayTpe: [true], encaissements: [['TxSoirPoche1', 'acompte', 25000, 'Acompte en ligne']] }],
        [rendue, (await ligneDe('TxSoirPoche1')).data, G8]);
      dit('G9 le test de kkiapay-tpe est lu dans la fonction (sinon ce banc ne prouve rien)', true, testKt.includes('cibleVisee'));
    }
    await d.base.close();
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
dit('V3 la vente abandonnée (retour, navigation, onglet fermé) rend les références d un crédit pas encore écrit, sauf celle d une écriture en vol (M1) ; la page fermée, avec keepalive (M2) ; écrit, il garde la sienne', [true, true, true, true],
  [branche.includes('const referenceEcrite = () => { if (porteurV5) reserveesDuCredit.current.delete(porteurV5.versementId); };'),
    CAISSE.includes('for (const [id, f] of reserveesDuCredit.current) { if (enVol.current.has(id)) continue; if (enFermant) libereLaReferenceDuCreditEnFermant(f, id); else void libereLaReferenceDuCredit(f, id); } reserveesDuCredit.current.clear(); };'),
    CAISSE.includes('const quandLaPageSeFerme = (e: PageTransitionEvent) => { if (!e.persisted) rendsLesReferences(true); };') && CAISSE.includes('generation.current += 1; rendsLesReferences(false); };'),
    CAISSE.includes('for (const [id, f] of reserveesDuCredit.current) if (!enVol.current.has(id)) void libereLaReferenceDuCredit(f, id); reserveesDuCredit.current.clear(); setCaptureLue(null);')]);
dit('V9 M1 : l échéance en vol se marque avant l écriture, se démarque à la réponse ; la vente quittée pendant l écriture rend la référence seulement si l écriture a échoué', true,
  branche.includes('if (porteurV5) enVol.current.add(porteurV5.versementId); const r = await verseSurLAbonnement(genreV5.subId, versement); if (porteurV5) enVol.current.delete(porteurV5.versementId); if (generation.current !== gen) { if (porteurV5 && fournV5 && !r.ok) void libereLaReferenceDuCredit(fournV5, porteurV5.versementId); return; }'));
dit('V10 M2 : la carte neuve prend un identifiant gardé sur le poste (pour cette maison, cette cliente), rendu à la vente ; la trace sait qu elle sert un crédit (M3)', [true, true, true, true],
  [CAISSE.includes('const cle = `mnd_carte_neuve::${branch.id}::${cliente || \'sans-fiche\'}`;') && CAISSE.includes('const c = idDeLaCarteNeuve(garde, { maintenantMs: Date.now(), existe: (x) => cartesCadeauxStore.get().some((k) => k.id === x), neuf: nouvelIdDeCarte });'),
    CAISSE.includes('try { localStorage.setItem(cle, JSON.stringify(c.garde)); }') && CAISSE.includes('id = c.id; } else cleDeLaCarteNeuve.current = \'\'; setIdDuGeste(id);'),
    branche.includes('code = vendsUneCarte(neuve, o); if (cleDeLaCarteNeuve.current) { try { localStorage.removeItem(cleDeLaCarteNeuve.current); }'),
    CAISSE.includes('dejaDansLePaiement={refsKkiapayDuPaiement} pourUnCredit={!!genreV5}')]);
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
dit('V7 les reçus KkiaPay réservés par un crédit ne se proposent plus, ni à la vente ni au TPE de poche : la table lue par l équipe (la plus récente d abord, muette après « relation absente », m7) ; ni ceux qu un crédit a marqués au registre (G1), nommés', [true, true, true, true, true, true],
  [TRACE.includes('const reservees = useLesReferencesKkiapayReservees(true);') && TRACE.includes('refsDejaPrises(pieces, [...(dejaDansLePaiement ?? []), ...reservees, ...prisParUnCredit.keys()])'),
    POCHE.includes('refsDejaPrises(pieces, reserveesKkiapay)'), TPE.includes(".from('references_kkiapay').select('ref_normalisee').gte('cree_le', depuis) .order('cree_le', { ascending: false }).limit(500);"),
    TRACE.includes("reservees.has(n) ? 'une échéance, une carte cadeau ou un avoir versé'"),
    TRACE.includes('const [registre] = usePayments(); const prisParUnCredit = useMemo(() => recusPrisParUnCredit(registre), [registre]);') && TRACE.includes("const credit = prisParUnCredit.get(n);") && TRACE.includes("credit ? (quiLaTient({ porteur: credit }) ?? 'une échéance, une carte cadeau ou un avoir versé')"),
    TPE.includes("if (error && TABLE_ABSENTE.test(`${(error as { code?: string }).code ?? ''} ${error.message ?? ''}`)) { if (minuterie) clearInterval(minuterie); minuterie = undefined; return; }")
      && TPE.includes('const TABLE_ABSENTE = /PGRST205|42P01|does not exist|could not find the table/i;')]);
dit('V11 M3 : pour un crédit, KkiaPay sans réponse ne se garde jamais (ni « à pointer le soir ») : rien de posé, le verdict du crédit dit', [true, true],
  [TRACE.includes('} else if (pourUnCredit) { pose({ kkiapay: undefined }); setMessage(ditLeVerdictPourUnCredit(v)); } else if (laReferenceSeGarde(v)) {'),
    TRACE.includes('{k?.injoignable && (pourUnCredit ? <span role="status" style={{ color: \'var(--color-brique, #96412E)\' }}>{KKIAPAY_INJOIGNABLE_POUR_UN_CREDIT}</span>')]);
const SOIR = sansCommentaires(lis('src/apps/trone/routes/finances/ARangerCeSoir.tsx'));
dit('V12 M2 : « Références en suspens » dans la carte « À ranger ce soir », pour la direction seule ; « Libérer » seulement quand la base le permet ; le refus dit en clair', [true, true, true, true],
  [SOIR.includes('{direction && <LesReferencesEnSuspens aujourdhui={aujourdhui} />}'),
    SOIR.includes('const pret = liberableMaintenant(r, maintenant);') && SOIR.includes('{pret && <button type="button" className="lj-g" disabled={enCours === r.versementId} data-geste="liberer" onClick={() => void libere(r)}>Libérer</button>}'),
    SOIR.includes('{!pret && <span className="lj-libelle">Peut-être écrite sur un poste pas encore relié : libérable à {heureOuJour(r.liberableDes, aujourdhui)}.</span>}'),
    SOIR.includes('const v = await libereLaReferenceDuCredit(r.fournisseur, r.versementId);') && SOIR.includes('ditLeRefusDuCredit(v, r.fournisseur)')]);
dit('V8 la note de la capture : gardée à la lecture pour son moyen, posée une fois sur la part ou sur le versement qui ferme le ticket ; la santé relue en direct', [true, true, 3, true],
  [CAISSE.includes('setCaptureLue(m ? { note: noteDeLaCapture(l.reference), methode: m } : null);'),
    CAISSE.includes('...(noteDeLaPart ? { note: noteDeLaPart } : {}),') &&
    CAISSE.includes('const noteDeLaPart = captureLue && captureLue.methode === pay ? captureLue.note : undefined; if (noteDeLaPart) setCaptureLue(null);'),
    CAISSE.split('...(noteDuReste ? { note: noteDuReste } : {}),').length - 1,
    CAISSE.includes("const santeDesMoyens = useLaSanteDesMoyens(vue === 'vente' && enLigne, mndOn);") && CAISSE.includes('sante: santeDesMoyens,')]);

if (echecs) { console.log(`\n${echecs} controle(s) en echec sur ${controles}.`); process.exitCode = 1; }
else console.log(`\n${controles} controles. La reference d un credit tient.`);
process.exit(echecs ? 1 : 0);
