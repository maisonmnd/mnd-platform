/* RÉGLER SA SÉANCE, ÉPROUVÉ — `node scripts/verifie-regler-la-seance.mjs`.

   Les règles tranchées le 25 octobre 2026 (maquette, vues 9 à 11) : un lien
   par rendez-vous, qui dit le juste reste calculé au serveur comme finance.ts ;
   ce qui dépasse le reste est le pourboire de l'équipe, jamais dans la pièce ;
   une transaction ne règle qu'un rendez-vous et ne se pose qu'une fois ; un
   argent qui ne couvre pas reste au registre, à rapprocher ; le reçu ne part
   que pour l'argent du jour ; payer.html mène à la page ; le registre des
   encaissements ne compte l'argent qu'une fois. Et la fonction porte la MÊME
   règle, mot pour mot, rejouée ici contre une base et un KkiaPay simulés.
   Chaque épreuve dit la règle. Sortie ASCII : la console de Windows. */
import {
  ALPHABET_DU_JETON, LONGUEUR_DU_JETON, jetonDe, estUnJeton, parametreDuLien, jetonDuParametre, referenceDuRdv,
  totalDeLaPiece, regleDeLaPiece, resteDeLaPiece, laPieceDuRdv, etatDuLien, partageDuPaiement, versementEnLigne,
  pieceReglee, lesPosesAvecLeMerci, rdvRegle, pageDuLien, moyenDit, dejaInscrit,
  repartitionDuFoyer, pageDuFoyer, referenceDuFoyer, idDuVersementDuFoyer, jourCourtDit,
  type PieceLue, type RdvLu, type ReglementEnLigne,
} from '../src/shared/regler-la-seance-pur';
import { reglementsATraiter, partsDuReglement, marqueLeReglement, aAnnoncer, idDeLaPart } from '../src/shared/reglements-en-ligne-pur';
import { invoiceTotal, invoiceRegleXof, invoiceResteXof, type Invoice } from '../src/shared/finance';
import { repartirPourboire } from '../src/shared/tips';
import { buildReceipts } from '../src/shared/receipts';
import { motDeLaFacture } from '../src/shared/facture-whatsapp';
import { motDuFoyer } from '../src/shared/facture-du-foyer-pur';
import { DEVISE_COMPLETE } from '../src/shared/identite';
// @ts-expect-error module .mjs sans types
import { copieAttendue, copieDuServeur } from './regler-copie-serveur.mjs';
/* UNE SEULE PORTE (1er décembre 2026, A6) : la pièce se règle par la base
   (`verse_sur_la_piece`, 0266) ; le modèle en mémoire lui répond ici,
   verifie-une-seule-porte le tient égal au vrai SQL. */
import { rpcDeLaPorte } from './une-seule-porte.modele';
import { readFileSync } from 'node:fs';
import path from 'node:path';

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
const racine = process.cwd();
const lis = (p: string): string => readFileSync(path.join(racine, p), 'utf8');
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/* ── 1. Le jeton et le paramètre du bouton ─────────────────────────────── */
const j = jetonDe([3, 40, 7, 100, 0, 30, 31, 62, 5, 9, 11, 13, 17, 19]);
dit('un jeton a quatorze signes de l alphabet sans ambiguite', [LONGUEUR_DU_JETON, true], [j.length, [...j].every((c) => ALPHABET_DU_JETON.includes(c))]);
dit('... ni 0, ni o, ni 1, ni l, ni i dans l alphabet', [false, false, false, false, false], ['0', 'o', '1', 'l', 'i'].map((c) => ALPHABET_DU_JETON.includes(c)));
dit('le parametre du bouton est r-<jeton>, et se relit', [`r-${j}`, j], [parametreDuLien(j), jetonDuParametre(parametreDuLien(j))]);
dit('un parametre Tap & Go (51166-2032) n est pas un lien de seance', null, jetonDuParametre('51166-2032'));
dit('un jeton tronque ou etranger ne se lit pas', [null, null, false], [jetonDuParametre(`r-${j.slice(0, 13)}`), jetonDuParametre('r-ABCDEFGHJKMNPQ'), estUnJeton('0'.repeat(14))]);
dit('la reference KkiaPay n est jamais l identifiant nu du rendez-vous (le filet y confirmerait un acompte)', 'reg-rdv-1', referenceDuRdv('rdv-1'));

/* ── 2. Le reste se calcule comme finance.ts ──────────────────────────── */
const L = (unitXof: number, qty = 1, discountPct = 0, discountXof?: number) => ({ id: 'l', label: 'Ligne', qty, unitXof, discountPct, ...(discountXof ? { discountXof } : {}) });
const pieces: PieceLue[] = [
  { id: 'p1', status: 'envoyée', lines: [L(25000)], globalDiscountPct: 0 },
  { id: 'p2', status: 'envoyée', lines: [L(25000), L(6000, 1, 10)], globalDiscountPct: 5, globalDiscountXof: 500, payments: [{ id: 'v1', amountXof: 7500, date: '2026-10-22', method: 'Acompte' }] },
  { id: 'p3', status: 'payée', lines: [L(30000)], globalDiscountPct: 0 },
  { id: 'p4', status: 'envoyée', lines: [L(10000, 3, 0, 2000)], globalDiscountPct: 12.5, payments: [{ id: 'v2', amountXof: 40000, date: '2026-10-25' }] },
  { id: 'p5', status: 'envoyée', lines: [L(18333, 1, 33)], globalDiscountPct: 0 },
];
dit('total, recu et reste : les memes chiffres que invoiceTotal, invoiceRegleXof, invoiceResteXof',
  pieces.map((p) => [invoiceTotal(p as unknown as Invoice), invoiceRegleXof(p as unknown as Invoice), invoiceResteXof(p as unknown as Invoice)]),
  pieces.map((p) => [totalDeLaPiece(p), regleDeLaPiece(p), resteDeLaPiece(p)]));

/* ── 3. La pièce du rendez-vous, l'état du lien ───────────────────────── */
const rdv: RdvLu = { id: 'rdv-1', clientId: 'c1', clientName: 'Awa Kossou', date: '2026-10-27', master: 'Aimée Dossou', status: 'honoré', lienDeReglement: { jeton: j, creeLe: '2026-10-27T11:30:00.000Z' } };
const facture: PieceLue = { id: 'f1', kind: 'facture', status: 'envoyée', apptId: 'rdv-1', date: '2026-10-27', lines: [{ label: 'SÍNSIN Essentiel', qty: 1, unitXof: 25000, discountPct: 0 }, { label: 'Huile Signature', qty: 1, unitXof: 6000, discountPct: 0 }], globalDiscountPct: 0, payments: [{ id: 'ac', amountXof: 7500, date: '2026-10-22', method: 'Acompte' }] };
dit('la piece du rendez-vous : sa facture qui doit encore, jamais un devis, une annulee ou celle d un autre',
  'f1', laPieceDuRdv([{ ...facture, id: 'd', kind: 'devis' }, { ...facture, id: 'x', status: 'annulée' }, { ...facture, id: 'o', apptId: 'rdv-2' }, { ...facture, id: 'f0', status: 'payée', payments: undefined, date: '2026-10-28' }, facture], 'rdv-1')?.id);
dit('sans piece, le lien dit sans-piece ; annule, il ne prend rien ; introuvable, rien',
  ['sans-piece', 'annule', 'introuvable'], [etatDuLien(rdv, null).etat, etatDuLien({ ...rdv, status: 'annulé' }, facture).etat, etatDuLien(null, null).etat]);
dit('avec sa facture : 31 000 dus, 7 500 recus, 23 500 a regler', { etat: 'a-regler', totalXof: 31000, recuXof: 7500, resteXof: 23500 }, etatDuLien(rdv, facture));
dit('reglee au comptoir entre-temps : le lien dit reglee', 'reglee', etatDuLien(rdv, { ...facture, payments: [...(facture.payments ?? []), { id: 'esp', amountXof: 23500, date: '2026-10-27', method: 'Espèces' }] }).etat);

/* ── 4. Le partage de l'argent reçu ───────────────────────────────────── */
dit('le reste juste : tout sur la piece, pas de pourboire', { ok: true, versementXof: 23500, pourboireXof: 0 }, partageDuPaiement(23500, 23500));
dit('ce qui depasse le reste est le pourboire de l equipe', { ok: true, versementXof: 23500, pourboireXof: 1000 }, partageDuPaiement(24500, 23500));
dit('un franc d arrondi est absorbe, la piece se solde', { ok: true, versementXof: 23500, pourboireXof: 0 }, partageDuPaiement(23499, 23500));
dit('un argent qui ne couvre pas ne regle rien ; une piece soldee ne prend plus rien', [{ ok: false, raison: 'montant' }, { ok: false, raison: 'deja_reglee' }], [partageDuPaiement(20000, 23500), partageDuPaiement(5000, 0)]);

/* ── 5. La pièce et le rendez-vous après le règlement ─────────────────── */
const quand = new Date('2026-10-27T11:34:00.000Z');
const v = versementEnLigne({ transactionId: 'tx1', montantXof: 23500, source: 'MTN_BENIN', quand });
dit('le versement : kkia-<transaction>, caisse et moyen KkiaPay, jour et heure de Cotonou', { id: 'kkia-tx1', date: '2026-10-27', time: '12:34', method: 'KkiaPay', cashbox: 'KkiaPay' }, { id: v.id, date: v.date, time: v.time, method: v.method, cashbox: v.cashbox });
const trace: ReglementEnLigne = { id: v.id, transactionId: 'tx1', payeLe: quand.toISOString(), montantXof: 23500, pourboireXof: 1000, fraisXof: 447, moyen: 'MTN' };
const apres = pieceReglee(facture, v, 1000, trace);
dit('la piece se solde, le pourboire va a tipXof (hors chiffre), la trace suit', ['payée', 0, 1000, 1, 31000], [apres.status, resteDeLaPiece(apres), apres.tipXof, apres.reglementsEnLigne?.length, totalDeLaPiece(apres)]);
dit('... un reglement partiel garde le statut', 'envoyée', pieceReglee(facture, { ...v, amountXof: 10000 }, 0, trace).status);
dit('... la trace ne se double pas sur un rejeu', 1, pieceReglee(apres, v, 0, trace).reglementsEnLigne?.length);
/* M1 (Portes du paiement, 16 décembre 2026) : le merci payé en ligne se pose au jour et dans la caisse de CE
   versement (la caisse du jour et la clôture le lisent d'abord), jamais au jour du premier versement. */
dit('M1 le merci se pose au jour et dans la caisse du versement, sous sa cle', [{ jour: '2026-10-27', caisse: 'KkiaPay', xof: 1000, versementId: 'kkia-tx1' }], apres.pourboiresPoses);
dit('M1 ... sans merci rien ne se pose ; un rejeu garde la ligne ; relu, le meme versement remplace la sienne, jamais deux ; une ligne du Trone demeure',
  [undefined, 1, [1500], 2],
  [pieceReglee(facture, v, 0, trace).pourboiresPoses, pieceReglee(apres, v, 0, trace).pourboiresPoses?.length,
    (lesPosesAvecLeMerci(apres, v, 1500) as { xof: number }[] | null)?.map((x) => x.xof),
    lesPosesAvecLeMerci({ pourboiresPoses: [{ jour: '2026-10-20', caisse: 'Caisse', xof: 500 }] }, v, 1000)?.length]);
dit('M1 ... rien pour une piece ou un versement en devise, l avoir, l acompte, sans caisse, sans jour lisible, sans cle, des poses illisibles',
  [null, null, null, null, null, null, null, null],
  [lesPosesAvecLeMerci({ fx: { code: 'EUR', rate: 655.957 } }, v, 1000), lesPosesAvecLeMerci({}, { ...v, fx: { code: 'EUR' } }, 1000), lesPosesAvecLeMerci({}, { ...v, method: 'Avoir' }, 1000),
    lesPosesAvecLeMerci({}, { ...v, method: 'Acompte' }, 1000), lesPosesAvecLeMerci({}, { ...v, cashbox: ' ' }, 1000), lesPosesAvecLeMerci({}, { ...v, date: '27/10/2026' }, 1000),
    lesPosesAvecLeMerci({}, { ...v, id: undefined }, 1000), lesPosesAvecLeMerci({ pourboiresPoses: { x: 1 } }, v, 1000)]);
dit('dejaInscrit reconnait la transaction posee', [true, false], [dejaInscrit(apres, 'tx1'), dejaInscrit(apres, 'tx2')]);
const rdvApres = rdvRegle({ ...rdv, payments: [{ id: 'ac', amountXof: 7500, date: '2026-10-22' }] }, v, 'f1');
dit('le rendez-vous recoit le meme versement, avec sa piece, et le paye suit le journal', [['ac', 'kkia-tx1'], 31000, 'f1'], [rdvApres.payments?.map((x) => x.id), rdvApres.paidXof, rdvApres.payments?.[1]?.invoiceId]);
dit('... une seule fois', 2, rdvRegle(rdvApres, v, 'f1').payments?.length);

/* ── 6. Ce que la page reçoit ─────────────────────────────────────────── */
const page = pageDuLien({ rdv, piece: facture, nomDeLaCliente: 'Awa Kossou', branchId: 'b1', maintenant: quand });
dit('la page : le prenom seul, le maitre en prenom, le reste, la reference, rien de plus',
  { etat: 'a-regler', prenom: 'Awa', maitre: 'Aimée', resteXof: 23500, reference: 'reg-rdv-1', pourboire: true },
  { etat: page.etat, prenom: page.prenom, maitre: page.maitre, resteXof: page.resteXof, reference: page.reference, pourboire: page.pourboire });
dit('... ni numero ni nom de famille dans ce qu elle recoit', [false, false], [/Kossou|Dossou/.test(JSON.stringify(page)), /\+?229|\d{8}/.test(JSON.stringify({ ...page, lignes: [], totalXof: 0, recuXof: 0, resteXof: 0 }))]);
dit('... le calendrier commun (Team) ne se dit pas comme un maitre', '', pageDuLien({ rdv: { ...rdv, master: 'Team' }, piece: facture, maintenant: quand }).maitre);
dit('... un pourboire deja recu ne se repropose pas', false, pageDuLien({ rdv, piece: { ...facture, tipXof: 500 }, maintenant: quand }).pourboire);
const avecTapGo = { ...rdv, lienDeReglement: { ...rdv.lienDeReglement!, tapgo: { resteXof: 23500, parametre: '51166-23876', totalXof: 23876 } } };
dit('Tap & Go a cote, seulement tant que le reste n a pas bouge', [true, false],
  [!!pageDuLien({ rdv: avecTapGo, piece: facture, maintenant: quand }).tapgo, !!pageDuLien({ rdv: avecTapGo, piece: { ...facture, payments: [...(facture.payments ?? []), { id: 'e', amountXof: 3500, date: '2026-10-27' }] }, maintenant: quand }).tapgo]);
dit('le moyen que KkiaPay dit, en clair', ['MTN', 'Moov', 'carte', 'Mobile Money', ''], ['MTN_BENIN', 'MOOV_BJ', 'CARD', 'WAVE', undefined].map(moyenDit));

/* ── 7. Le Trône : pourboire de l'équipe, reçu, annonce ───────────────── */
const piecesT = [{ id: 'f1', reglementsEnLigne: [trace] }, { id: 'f2', reglementsEnLigne: [{ ...trace, id: 'kkia-tx9', payeLe: '2026-10-26T15:00:00.000Z', pourboireXof: 0 }] }];
const aFaire = reglementsATraiter(piecesT, '2026-10-27');
dit('a faire : le pourboire et le recu du jour ; hier, ni recu (pas de rattrapage) ni pourboire nul', [{ pieceId: 'f1', parts: true, recu: true }], aFaire.map((t) => ({ pieceId: t.pieceId, parts: t.parts, recu: t.recu })));
const membres = [{ id: 's1', part: 1 }, { id: 's2', part: 1 }, { id: 's3', part: 0.5 }, { id: 's4', part: 0.5 }];
const lignes = partsDuReglement(trace, repartirPourboire(1000, membres), 'f1', 'Awa K.');
dit('les parts : toute l equipe selon ses parts, la somme exacte, des identifiants tires du reglement',
  [1000, ['tp-kkia-tx1-s1', 'tp-kkia-tx1-s2', 'tp-kkia-tx1-s3', 'tp-kkia-tx1-s4'], 'f1', '2026-10-27'],
  [lignes.reduce((s, l) => s + l.amountXof, 0), lignes.map((l) => l.id).sort(), lignes[0]?.invoiceId, lignes[0]?.date]);
dit('... deux postes ecrivent les memes lignes', JSON.stringify(lignes), JSON.stringify(partsDuReglement(trace, repartirPourboire(1000, membres), 'f1', 'Awa K.')));
dit('... l identifiant d une part ne doit rien au hasard', 'tp-kkia-tx1-s2', idDeLaPart('kkia-tx1', 's2'));
const marquee = marqueLeReglement(piecesT[0], 'kkia-tx1', 'recuLe', '2026-10-27T11:35:00.000Z');
dit('marquer le recu ferme le geste, et ne se refait pas', [false, '2026-10-27T11:35:00.000Z'], [reglementsATraiter([marquee], '2026-10-27').some((t) => t.recu), marqueLeReglement(marquee, 'kkia-tx1', 'recuLe', 'plus-tard').reglementsEnLigne?.[0]?.recuLe]);
const t0 = Date.parse(trace.payeLe);
dit('l annonce : un reglement de moins de quinze minutes, une fois par poste', [true, false, false], [aAnnoncer(trace, t0 + 60_000, new Set()), aAnnoncer(trace, t0 + 16 * 60_000, new Set()), aAnnoncer(trace, t0 + 60_000, new Set(['kkia-tx1']))]);

/* ── 8. Le registre des encaissements compte l'argent une fois ─────────── */
const sources = (avecVersement: boolean) => buildReceipts({
  branchId: 'b1',
  invoices: [{ ...facture, branchId: 'b1', number: 'MND-2026-0900', clientId: 'c1', payments: avecVersement ? [...(facture.payments ?? []), v] : facture.payments } as unknown as Invoice],
  online: [{ id: 'tx1', branchId: 'b1', provider: 'kkiapay', amountXof: 24500, partnerId: 'reg-rdv-1', status: 'success', at: '2026-10-27T11:34:00.000Z' } as never],
  appointments: [{ ...rdv, branchId: 'b1', time: '10:00', serviceIds: [] } as never], credits: [], formation: [], abonnements: [],
  nameOf: () => 'Awa K.', apptLabel: () => 'SÍNSIN',
});
const kkia = (rs: ReturnType<typeof buildReceipts>) => rs.filter((r) => r.cashbox === 'KkiaPay').map((r) => [r.id, r.amountXof]);
dit('pose sur la piece : la transaction ne se compte pas une seconde fois', [['r-inv-f1-kkia-tx1', 23500]], kkia(sources(true)));
dit('pas encore sur la piece : elle reste au registre, a rapprocher, au bon rendez-vous',
  [['r-pay-tx1', 24500, true, 'rdv-1']], sources(false).filter((r) => r.cashbox === 'KkiaPay').map((r) => [r.id, r.amountXof, /rapprocher/.test(r.label), r.apptId]));

/* ── 9. Les textes et les portes ──────────────────────────────────────── */
const mot = motDeLaFacture({ id: 'c1', name: 'Awa Kossou', phone: '+22901000000' } as never, '2026-10-27', '23 500 F', 'https://maisonmnd.com/trone/payer.html?tg=r-' + j, true);
dit('le mot de la facture en ligne : la page, les reseaux, aucun numero de piece, l annee', [true, false, false, true],
  [/MTN, Moov, Celtiis ou carte/.test(mot), /compose le numéro/.test(mot), /MND-\d{4}-\d{4}/.test(mot), /27 octobre 2026/.test(mot)]);
const payer = lis('public/payer.html');
const reg = /\/\^r-\(\[([a-z0-9]+)\]\{(\d+)\}\)\$\//.exec(payer);
dit('payer.html mene r-<jeton> a regler.html, avec le meme alphabet et la meme longueur', [ALPHABET_DU_JETON, String(LONGUEUR_DU_JETON), true], [reg?.[1], reg?.[2], /location\.replace\('regler\.html\?r=' \+ rj\[1\]\)/.test(payer)]);
dit('... et un lien Tap & Go d avant compose toujours', true, /if \(p\.has\('tg'\) && !rj && !ej && !dj\)/.test(payer) && /\^\(\\d\{3,8\}\)-\(\\d\{1,9\}\)\$/.test(payer));
const envoi = sansCommentaires(lis('src/apps/trone/routes/vente/envoi-de-la-piece.ts'));
/* 1er novembre 2026 (une piece, un seul WhatsApp) : entre la garde du jour et la preparation, la decision
   d envoi tranche (une piece deja partie ne repart pas) ; la preparation (Tap & Go, PDF) vient apres. */
dit('« Terminer la seance » : le lien seulement quand la fonction repond, le rituel du jour seulement, la decision avant de preparer',
  /* 17 décembre 2026 (vague E) : le lien se demande au serveur (`saitReglerLaPiece`), le jeton du rendez-vous posé au poste en repli. */
  [true, true, true], [/const version = await versionDuReglement\(\);/.test(envoi) && /if \(saitReglerLaPiece\(version\)\) \{/.test(envoi) && /if \(!jeton && !horsDuLien && p\.piece\.apptId && saitRegler\(version\)\) \{/.test(envoi),
    /if \(!o\?\.memePasse && jourDuRituel !== aujourdhui\(\)\) return;\s*const avant = laPiece\(pieceId\);\s*if \(!avant\) return;\s*if \(!o\?\.renvoi && sansPapierPour\(avant\)\) \{[^\n]*return; \}\s*const decision = decisionDEnvoi\(\{ piece: avant, geste: o\?\.renvoi \? 'renvoi' : 'auto'[^\n]*\n\s*if \(!decision\.envoie\) \{[^\n]*return; \}\s*const p = await preparer/.test(envoi),
    /enLigne: !!lien/.test(envoi)]);
/* UN RENDEZ-VOUS PASSÉ A DEUX GESTES — 26 octobre 2026 (sa décision) : « envoyer la facture » part
   exprès (memePasse), « Honorer sans prévenir » ne dit rien ; aucun autre bouton n'envoie pour un RDV passé.
   DÉCISION M08 (15 décembre 2026) : « Terminer la séance » (le jour même) honore SANS envoyer, comme
   « Honorer sans prévenir » (un jour passé) ; la fenêtre d'encaissement d'actions.tsx est retirée
   (Portes V7). La facture d'un rituel honoré qui doit encore part par le seul geste exprès ci-dessous.
   UN SEUL GESTE POUR LA VEILLE (18 décembre 2026, « je ne veux pas deux gestes ») : au Carnet, un
   rendez-vous PASSÉ qui doit encore offre de nouveau « Terminer la séance · envoyer la facture »
   (memePasse), à côté de « Honorer sans prévenir » ; le jour même, M08 tient. */
{
  const t = sansCommentaires(lis('src/apps/trone/routes/clients/Carnet.tsx'));
  const g = sansCommentaires(lis('src/apps/trone/routes/clients/GestesDuRendezVous.tsx'));
  dit('le Carnet et la fiche : « Terminer la seance » le jour meme, « Honorer sans prevenir » un jour passe, et aucun n envoie (M08)',
    [true, true, 1, true, true, false],
    [/<button onClick=\{termine\}>Terminer la séance<\/button>/.test(t), /<button onClick=\{termine\}>Honorer sans prévenir<\/button>/.test(t),
      (t.match(/envoiDeLaPiece\.aRegler\(h\.facture/g) ?? []).length,
      /data-fiche-rdv="terminer-la-seance"/.test(g), /data-fiche-rdv="honorer-sans-prevenir"/.test(g), /envoiDeLaPiece\.aRegler\(/.test(g)]);
  dit('... sauf « Terminer la seance · envoyer la facture » d un RDV passe qui doit encore, au Carnet (18 decembre)', [true, true, 1],
    [/if \(envoyer && a\.date < todayISO\(\) && h\.facture && !h\.deja\) void envoiDeLaPiece\.aRegler\(h\.facture\.id, a\.date, \{ memePasse: true \}\);/.test(t),
      /\{a\.date < todayISO\(\) && dueX > 0 && \(\s*<button onClick=\{termineEtEnvoie\}>Terminer la séance · envoyer la facture<\/button>/.test(t),
      (t.match(/termineLaSeance\(a, true\)/g) ?? []).length]);
  /* « Quand tu émets la facture de la veille, il faut le faire à la date du RDV initial » (Yéman,
     18 décembre 2026) : la pièce que ce geste émet (honoreSansEncaisser → factureAEnvoyer →
     factureNeuveDuRituel) porte le jour du rituel, et le message dit ce jour-là. */
  const act = sansCommentaires(lis('src/apps/trone/routes/clients/actions.tsx'));
  const fnf = act.slice(act.indexOf('export function factureNeuveDuRituel('), act.indexOf('export function emettreLaPieceDuRituelRegle('));
  dit('... et sa facture porte la date du rendez-vous, pas celle du jour ou on la termine (18 decembre)', [true, true, true],
    [fnf.length > 0 && /date: appt\.date \|\| undefined,/.test(fnf), /const r = factureAEnvoyer\(maj, byId, maj\.branchId,/.test(act),
      /if \(envoyer && a\.date < todayISO\(\) && h\.facture && !h\.deja\) void envoiDeLaPiece\.aRegler\(h\.facture\.id, a\.date,/.test(t)]);
  dit('la fenetre d encaissement est retiree (Portes V7) : actions.tsx n envoie plus rien', false,
    /envoiDeLaPiece|PayAppointmentModal/.test(sansCommentaires(lis('src/apps/trone/routes/clients/actions.tsx'))));
}
/* LE RENVOI D'UN RITUEL HONORÉ QUI DOIT ENCORE — 26 octobre 2026 (« Oui, un bouton d'envoi »). Le Carnet seul depuis V7. */
for (const [fichier, nom] of [['src/apps/trone/routes/clients/Carnet.tsx', 'le Carnet']] as const) {
  const t = sansCommentaires(lis(fichier));
  dit(`${nom} : « Envoyer la facture sur son WhatsApp » sur un rituel honore qui doit encore, en renvoi`, [true, true],
    [/status === 'honoré' && apptDueXof\(\w+, byId\) > 0 && \(/.test(t), /envoiDeLaPiece\.aRegler\(r\.inv\.id, \w+\.date, \{ memePasse: true, renvoi: true \}\);/.test(t)]);
}
/* 1er novembre 2026 : la cle vit dans le contrat pur (CLE_DE_RENVOI, a la minute ; CLE_DE_LA_PIECE sinon),
   et l envoi prend celle que la decision lui rend. La piece JAMAIS partie prend la cle de la piece AVANT
   que le geste soit regarde : le bouton passe `renvoi` meme la premiere fois, et ce premier envoi doit
   reserver `piece-<id>` au serveur (relecture du 1er novembre 2026). */
const unePiece = sansCommentaires(lis('src/shared/une-piece-un-message-pur.ts'));
dit('le renvoi change de cle a chaque minute : une facture deja partie repart, un double toucher non ; une piece vierge prend la cle de la piece, meme par le bouton', [true, true, true],
  [/CLE_DE_RENVOI = \(pieceId: string, instantIso: string\): string =>\s*`piece-\$\{pieceId\}-renvoi-\$\{instantIso\.slice\(0, 16\)\}`;/.test(unePiece),
    /if \(!pieceDejaPartie\(o\.piece\)\) return \{ envoie: true, cle: CLE_DE_LA_PIECE\(o\.piece\.id\) \};\s*if \(o\.geste === 'renvoi'\) return \{ envoie: true, cle: CLE_DE_RENVOI\(o\.piece\.id, o\.instant\) \};/.test(unePiece),
    /cle: decision\.cle,/.test(envoi)]);
dit('... et nul autre chemin n envoie la facture d un RDV passe (au Carnet : le renvoi expres, et « Terminer la seance · envoyer la facture » depuis le 18 decembre)', 2,
  ['src/apps/trone/routes/clients/actions.tsx', 'src/apps/trone/routes/clients/Carnet.tsx', 'src/apps/trone/routes/pilotage/Dashboard.tsx',
    'src/apps/trone/routes/clients/GestesDuRendezVous.tsx']
    .map((f) => (sansCommentaires(lis(f)).match(/memePasse: true/g) ?? []).length).reduce((a, b) => a + b, 0));
dit('le Trone monte le guetteur des reglements en ligne', true, /useReglementsEnLigne\(\);/.test(sansCommentaires(lis('src/apps/trone/shell/Shell.tsx'))));
dit('la page est construite avec le Trone (vite et build-sites)', [true, true], [/regler: resolve\(__dirname, 'regler\.html'\)/.test(lis('vite.config.ts')), /apps: 'trone,[^']*\bregler\b/.test(lis('scripts/build-sites.mjs'))]);
dit('la page dit la devise de la Maison, mot pour mot, sans emporter l ERP', [DEVISE_COMPLETE, false],
  [/const DEVISE = '([^']+)';/.exec(lis('src/apps/regler/App.tsx'))?.[1], /shared\/(identite|sync|supabase|finance)'/.test(lis('src/apps/regler/App.tsx'))]);
const appTexte = lis('src/apps/regler/App.tsx');
dit('les montants du merci : 500, 1 000, 2 000, 5 000, 10 000, puis Autre (sa liste du 25 octobre 2026)', ['500, 1000, 2000, 5000, 10000', true],
  [/const POURBOIRES = \[([^\]]+)\];/.exec(appTexte)?.[1], />\s*Autre\s*</.test(appTexte)]);
const elision = new RegExp(/const deLaCliente = [^?]+\? '' : \/(\^\[[^\]]+\])\/i/.exec(appTexte)?.[1] ?? '^$', 'i');
dit('« la seance d Awa », mais « de Yeman » : l elision devant une voyelle seulement', ['d', 'd', 'de', 'de', 'de'],
  ['Awa', 'Inès', 'Yéman', 'Sena', 'Hélène'].map((p) => (elision.test(p) ? 'd' : 'de')));
/* 17 décembre 2026 (les Portes du paiement, vague E, décision DD) : sur la page d'UNE FACTURE (porte « piece »)
   seulement, Tap & Go reste à côté, au montant que le lien a noté ; la page d'une séance n'en a toujours aucun. */
/* M1 (contre-relecture du 18 décembre) : Tap & Go seulement sur la page posée, rails ouverts, ni MTN ni FedaPay en cours. */
const tapgoDeLaPiece = "{p.porte === 'piece' && p.tapgo && !auTpe() && (ecran.k === 'page' && !railsFermes && !mtnOccupe && retourFp === null";
const sansLaPorteDeLaPiece = (t: string) => { const i = t.indexOf(tapgoDeLaPiece); return i < 0 ? t : t.slice(0, i) + t.slice(t.indexOf('</a>', i)); };
dit('plus de Tap & Go sur la page d une seance : un seul bouton de paiement, et « Quelqu un regle pour moi » explique (25 octobre 2026) ; la facture seule le garde a cote (17 decembre 2026)', [false, true, true],
  [/Tap &amp; Go|Tap & Go|payer\.html\?tg=/.test(sansLaPorteDeLaPiece(sansCommentaires(appTexte))), /la personne voit \{p\.tetes \? 'les séances' : p\.porte === 'piece' \? 'la facture' : 'la séance'\} et le montant, jamais votre numéro/.test(appTexte),
    sansCommentaires(appTexte).replace(/\r\n/g, '\n').includes(`${tapgoDeLaPiece}\n              ? (\n                <a className="rg-autre"`)]);
dit('la page du foyer : « Les séances de N. et d’A. », le pluriel partout, un seul bouton Régler (28 octobre 2026)', [true, true, true],
  [/Les séances \{desTetes\(p\.tetes\.map\(\(x\) => x\.prenom\)\)\}/.test(appTexte), /'Régler les séances'/.test(appTexte), /Il n’y a plus rien à régler pour ces séances\./.test(appTexte)]);
dit('la page ne decide d aucun montant : elle lit le reste au serveur', [true, false], [/p\.resteXof \+ \(p\.pourboire \? pourboire : 0\)/.test(lis('src/apps/regler/App.tsx')), /resteXof\s*=/.test(sansCommentaires(lis('src/apps/regler/App.tsx')))]);

/* ── 10. La fonction porte la même règle, et se rejoue ─────────────────── */
dit('la fonction regler-la-seance porte la copie EXACTE de regler-la-seance-pur.ts', copieAttendue(racine), copieDuServeur(racine));

type Row = { id: string; branch_id?: string; data?: any; [k: string]: any };
const db: Record<string, Row[]> = {};
const lit = (r: Row, col: string): unknown => {
  if (!col.startsWith('data')) return r[col];
  const parts = col.replace(/^data/, '').split(/->>?/).filter(Boolean);
  let x: any = r.data;
  for (const p of parts) x = x?.[p];
  return x;
};
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  mode: 'select' | 'insert' | 'update' = 'select';
  valeur: any = null; lim = Infinity; seul = false; compte = false; tete = false; rend = false;
  constructor(public table: string) {}
  select(_c?: string, o?: { count?: string; head?: boolean }) { if (this.mode === 'update') this.rend = true; if (o?.count) this.compte = true; if (o?.head) this.tete = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => String(lit(r, c) ?? '') === String(v)); return this; }
  /* Vague E (17 décembre 2026) : la quatrième porte lit un jeton d'avant (`anciens`, « cs ») et le lien vivant (`is null`). */
  filter(c: string, op: string, v: string) { const voulu = JSON.parse(v) as unknown[]; this.filtres.push((r) => { const y = lit(r, c); return op === 'cs' && Array.isArray(y) && voulu.every((z) => y.includes(z)); }); return this; }
  contains(c: string, vs: unknown[]) { this.filtres.push((r) => { const y = lit(r, c); return Array.isArray(y) && vs.every((z) => y.includes(z)); }); return this; }
  is(c: string, v: unknown) { this.filtres.push((r) => (lit(r, c) ?? null) === v); return this; }
  gte(c: string, v: unknown) { this.filtres.push((r) => String(lit(r, c) ?? '') >= String(v)); return this; }
  limit(k: number) { this.lim = k; return this; }
  maybeSingle() { this.seul = true; return this; }
  insert(row: Row) { this.mode = 'insert'; this.valeur = row; return this; }
  update(o: any) { this.mode = 'update'; this.valeur = o; return this; }
  then(ok: (x: any) => any, ko?: (e: any) => any) { return Promise.resolve(this.fais()).then(ok, ko); }
  fais(): any {
    const t = (db[this.table] ??= []);
    if (this.mode === 'insert') {
      const row = { ...(structuredClone(this.valeur)), at: this.valeur.at ?? new Date().toISOString() };
      if (row.id && t.some((r) => r.id === row.id)) return { error: { code: '23505', message: 'duplicate key' } };
      t.push(row);
      return { error: null };
    }
    const lus = t.filter((r) => this.filtres.every((f) => f(r)));
    if (this.mode === 'update') { for (const r of lus) Object.assign(r, structuredClone(this.valeur)); return { data: this.rend ? lus.map((r) => ({ id: r.id })) : null, error: null }; }
    if (this.compte) return { count: lus.length, error: null };
    const data = structuredClone(lus.slice(0, this.lim));
    return { data: this.seul ? (data[0] ?? null) : data, error: null };
  }
}
const admin = { from: (t: string) => new Requete(t), rpc: rpcDeLaPorte(db, () => new Date().toISOString()) };
const transactions: Record<string, { status: string; amount: number; fees: number; source: string }> = {};
let handler: ((req: Request) => Promise<Response>) | null = null;
const env: Record<string, string> = { SUPABASE_URL: 'http://base', SERVICE_KEY: 'service', KKIAPAY_PUBLIC_KEY: 'pk', KKIAPAY_PRIVATE_KEY: 'pv', KKIAPAY_SECRET_KEY: 'sk' };
const fauxFetch = async (url: string, init?: { body?: string }) => {
  if (!String(url).includes('/api/v1/transactions/status')) return new Response('', { status: 404 });
  const id = JSON.parse(init?.body ?? '{}').transactionId;
  const tx = transactions[id];
  return tx ? new Response(JSON.stringify(tx), { status: 200 }) : new Response('{}', { status: 404 });
};
const module = { exports: {} as Record<string, unknown> };
new Function('createClient', 'Deno', 'fetch', 'module', 'exports', readFileSync(process.env.REGLER_FONCTION as string, 'utf8'))(
  () => admin, { env: { get: (k: string) => env[k] }, serve: (h: typeof handler) => { handler = h; } }, fauxFetch, module, module.exports,
);
const appelle = async (corps?: Record<string, unknown>) => {
  const r = await handler!(new Request('http://f/regler-la-seance', corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': '1.2.3.4' } } : { method: 'GET' }));
  return { status: r.status, corps: await r.json() as any };
};
const remplis = () => {
  db.appointments = [{ id: 'rdv-1', branch_id: 'b1', data: structuredClone({ ...rdv, branchId: 'b1', payments: [{ id: 'ac', amountXof: 7500, date: '2026-10-22' }] }) }];
  db.invoices = [{ id: 'f1', branch_id: 'b1', data: structuredClone({ ...facture, branchId: 'b1', number: 'MND-2026-0900', clientId: 'c1' }) }];
  db.clients = [{ id: 'c1', branch_id: 'b1', data: { name: 'Awa Kossou', phone: '+22901000000' } }];
  db.payments = [];
  db.edge_rate_limits = [];
};
remplis();
const sante = await appelle();
dit('GET : la version et les secrets en booleens, sans valeur', ['2026-12-25-a',{ public: true, private: true, secret: true, service: true }], [sante.corps.version, sante.corps.secrets]);
const lu = await appelle({ action: 'lire', jeton: j });
dit('lire : le juste reste et le prenom, et la premiere ouverture se note sur le rendez-vous',
  [200, 'a-regler', 23500, 'Awa', true], [lu.status, lu.corps.page?.etat, lu.corps.page?.resteXof, lu.corps.page?.prenom, !!db.appointments[0].data.lienDeReglement.ouvertLe]);
dit('lire : un jeton mal forme se refuse, un jeton inconnu ne dit rien', [400, 'introuvable'], [(await appelle({ action: 'lire', jeton: 'abc' })).status, (await appelle({ action: 'lire', jeton: jetonDe(new Array(14).fill(5)) })).corps.page?.etat]);
/* LA FENETRE SANS SUITE (25 decembre 2026) : la page dit ce qu'il est advenu de la fenetre KkiaPay ; le lien garde la derniere, sans numero ; rien d'autre ne bouge. */
const lienDuRdv = () => db.appointments[0].data.lienDeReglement;
const pieceAvantLaFenetre = JSON.stringify(db.invoices[0].data);
const fen1 = await appelle({ action: 'fenetre', jeton: j, issue: 'fermee', moyen: 'carte' });
dit('fenetre : refermee sans payer, le lien la garde avec le moyen ; ni paiement ni piece ne bougent', [200, 'fermee', 'carte', undefined, false, true],
  [fen1.status, lienDuRdv().fenetre?.issue, lienDuRdv().fenetre?.moyen, lienDuRdv().fenetre?.dit, !!lienDuRdv().payeLe, JSON.stringify(db.invoices[0].data) === pieceAvantLaFenetre]);
const fen2 = await appelle({ action: 'fenetre', jeton: j, issue: 'echec', moyen: 'carte', dit: 'Paiement refuse par l operateur, carte 4111111111111111' });
dit('fenetre : un refus garde son motif sans aucun numero, et la derniere fenetre remplace la premiere', [200, 'echec', 'Paiement refuse par l operateur, carte …'],
  [fen2.status, lienDuRdv().fenetre?.issue, lienDuRdv().fenetre?.dit]);
dit('fenetre : une issue inconnue se refuse, un jeton mal forme aussi', [400, 400],
  [(await appelle({ action: 'fenetre', jeton: j, issue: 'perdue' })).status, (await appelle({ action: 'fenetre', jeton: 'abc', issue: 'fermee' })).status]);
transactions.tx1 = { status: 'SUCCESS', amount: 24500, fees: 466, source: 'MTN_BENIN' };
/* 1er décembre 2026 (A6) : la page dit le merci qu'elle a choisi ; sans lui, les 1 000 seraient « à rapprocher » (verifie-une-seule-porte). */
const r1 = await appelle({ action: 'regler', jeton: j, transactionId: 'tx1', pourboireXof: 1000, resteVuXof: 23500 });
const f1 = () => db.invoices[0].data;
dit('regler : 23 500 sur la piece, 1 000 de pourboire (choisi sur la page), la piece soldee, le registre a la reference du rendez-vous',
  [200, 23500, 1000, 'payée', 1000, 'reg-rdv-1'], [r1.status, r1.corps.versementXof, r1.corps.pourboireXof, f1().status, f1().tipXof, db.payments.find((p) => p.id === 'tx1')?.data?.partnerId]);
dit('... le rendez-vous recoit le meme versement et le lien dit paye', [['ac', 'kkia-tx1'], true], [db.appointments[0].data.payments.map((p: any) => p.id), !!db.appointments[0].data.lienDeReglement.payeLe]);
const r2 = await appelle({ action: 'regler', jeton: j, transactionId: 'tx1' });
dit('un rejeu ne double rien', [200, true, 2, 1000], [r2.status, r2.corps.deja, f1().payments.length, f1().tipXof]);
transactions.tx2 = { status: 'SUCCESS', amount: 23500, fees: 446, source: 'MOOV_BJ' };
const r3 = await appelle({ action: 'regler', jeton: j, transactionId: 'tx2' });
dit('une seance deja reglee ne prend plus rien ; l argent reste au registre, a rapprocher', [409, 'deja_reglee', true, 2], [r3.status, r3.corps.error, db.payments.some((p) => p.id === 'tx2'), f1().payments.length]);
dit('lire apres coup : reglee', 'reglee', (await appelle({ action: 'lire', jeton: j })).corps.page?.etat);
const fen3 = await appelle({ action: 'fenetre', jeton: j, issue: 'fermee', moyen: 'carte' });
dit('fenetre : une seance payee n en garde plus', [200, true], [fen3.status, fen3.corps.deja]);
remplis();
db.payments.push({ id: 'txA', branch_id: 'b1', data: { id: 'txA', partnerId: 'cc-carte', amountXof: 23500, status: 'success', provider: 'kkiapay' } });
transactions.txA = { status: 'SUCCESS', amount: 23500, fees: 0, source: 'MTN_BENIN' };
dit('une transaction d une autre cible ne regle pas cette seance', [409, 'transaction_deja_utilisee', undefined], [(await appelle({ action: 'regler', jeton: j, transactionId: 'txA' })).status, (await appelle({ action: 'regler', jeton: j, transactionId: 'txA' })).corps.error, f1().tipXof]);
transactions.txB = { status: 'SUCCESS', amount: 20000, fees: 0, source: 'MTN_BENIN' };
const r4 = await appelle({ action: 'regler', jeton: j, transactionId: 'txB' });
/* 1er décembre 2026 (A6, une seule porte) : un argent plus court que le reste se pose en partie, la page relit ce qui reste. */
dit('un argent qui ne couvre pas se pose en partie : 20 000 sur la piece, il reste 3 500, la page le sait', [200, true, 2, 20000, 3500, 'envoyée'],
  [r4.status, r4.corps.partiel, f1().payments.length, r4.corps.versementXof, r4.corps.resteXof, f1().status]);
transactions.txC = { status: 'FAILED', amount: 23500, fees: 0, source: 'MTN_BENIN' };
dit('une transaction echouee ne pose rien (les deux versements d avant restent seuls)', [402, 2], [(await appelle({ action: 'regler', jeton: j, transactionId: 'txC' })).status, f1().payments.length]);
remplis();
db.payments.push({ id: 'txF', branch_id: 'b1', data: { id: 'txF', partnerId: 'reg-rdv-1', amountXof: 23500, feesXof: 446, method: 'MTN_BENIN', status: 'success', provider: 'kkiapay' } });
const filet = await appelle({ action: 'rattraper', jeton: j });
dit('le filet : un paiement que seul le webhook a vu se pose a la lecture, sans noter d ouverture',
  [1, 'reglee', true, false], [filet.corps.rattrapes, filet.corps.page?.etat, f1().payments.some((p: any) => p.id === 'kkia-txF'), !!db.appointments[0].data.lienDeReglement.ouvertLe]);

/* ── LE FOYER : UN JETON, PLUSIEURS RENDEZ-VOUS (28 octobre 2026) ─────────
   « Le bouton lien de paiement doit mener au bouton Régler pour passer par
   KkiaPay » (Yéman, fenêtre « Un seul lien pour le foyer »). Deux enfants
   (initiales), deux pièces, un seul paiement KkiaPay. */
const jf = jetonDe([5, 9, 11, 13, 17, 19, 3, 40, 7, 100, 0, 30, 31, 62]);
const foyerLien = { jeton: jf, apptIds: ['rdv-a', 'rdv-b'], creeLe: '2026-10-27T18:00:00Z' };
const remplisLeFoyer = () => {
  db.appointments = [
    { id: 'rdv-b', branch_id: 'b1', data: { id: 'rdv-b', branchId: 'b1', clientId: 'cb', clientName: 'A. A.', date: '2026-10-27', time: '15:00', status: 'honoré', lienDuFoyer: structuredClone(foyerLien) } },
    { id: 'rdv-a', branch_id: 'b1', data: { id: 'rdv-a', branchId: 'b1', clientId: 'ca', clientName: 'N. A.', date: '2026-10-27', time: '14:00', status: 'honoré', lienDuFoyer: structuredClone(foyerLien) } },
    { id: 'rdv-x', branch_id: 'b1', data: { id: 'rdv-x', branchId: 'b1', clientId: 'cx', clientName: 'X. X.', date: '2026-10-27', time: '16:00', status: 'honoré', lienDuFoyer: { ...structuredClone(foyerLien), apptIds: ['rdv-y'] } } },
  ];
  db.invoices = [
    { id: 'fa', branch_id: 'b1', data: { id: 'fa', kind: 'facture', status: 'envoyée', apptId: 'rdv-a', clientId: 'ca', date: '2026-10-27', lines: [{ label: 'La Reprise Longue', qty: 1, unitXof: 25000, discountPct: 0 }, { label: 'Le Souffle', qty: 1, unitXof: 12000, discountPct: 0 }], globalDiscountPct: 0 } },
    { id: 'fb', branch_id: 'b1', data: { id: 'fb', kind: 'facture', status: 'envoyée', apptId: 'rdv-b', clientId: 'cb', date: '2026-10-27', lines: [{ label: 'Coiffure quotidien', qty: 1, unitXof: 7000, discountPct: 0 }], globalDiscountPct: 0 } },
    { id: 'fx', branch_id: 'b1', data: { id: 'fx', kind: 'facture', status: 'envoyée', apptId: 'rdv-x', clientId: 'cx', date: '2026-10-27', lines: [{ label: 'Etranger', qty: 1, unitXof: 9000, discountPct: 0 }], globalDiscountPct: 0 } },
  ];
  db.clients = [{ id: 'ca', branch_id: 'b1', data: { name: 'Nael A.' } }, { id: 'cb', branch_id: 'b1', data: { name: 'Aloys A.' } }];
  db.payments = [];
  db.edge_rate_limits = [];
};
remplisLeFoyer();
const lf = await appelle({ action: 'lire', jeton: jf });
dit('le foyer : un seul reste (37 000 + 7 000), les deux tetes dans l ordre de l heure, la reference du foyer, jamais un rendez-vous qui ne se nomme pas dans la liste',
  [200, 'a-regler', 44000, ['Nael', 'Aloys'], [37000, 7000], `reg-foyer-${jf}`, true],
  [lf.status, lf.corps.page?.etat, lf.corps.page?.resteXof, (lf.corps.page?.tetes ?? []).map((x: any) => x.prenom), (lf.corps.page?.tetes ?? []).map((x: any) => x.resteXof), lf.corps.page?.reference,
    !JSON.stringify(lf.corps.page).includes('Etranger')]);
dit('... la premiere ouverture se note sur chaque rendez-vous du foyer', [true, true],
  [!!db.appointments.find((a) => a.id === 'rdv-a')?.data.lienDuFoyer.ouvertLe, !!db.appointments.find((a) => a.id === 'rdv-b')?.data.lienDuFoyer.ouvertLe]);
transactions.txF1 = { status: 'SUCCESS', amount: 45000, fees: 855, source: 'MTN_BENIN' };
const rf = await appelle({ action: 'regler', jeton: jf, transactionId: 'txF1', pourboireXof: 1000 });
const fa = () => db.invoices.find((x) => x.id === 'fa')!.data;
const fb = () => db.invoices.find((x) => x.id === 'fb')!.data;
dit('regler le foyer : chaque piece recoit son reste et se solde, le pourboire (1 000) sur la derniere, le registre a la reference du foyer',
  [200, 44000, 1000, 'payée', 'payée', 0, 1000, `reg-foyer-${jf}`],
  [rf.status, rf.corps.versementXof, rf.corps.pourboireXof, fa().status, fb().status, Number(fa().tipXof ?? 0), fb().tipXof, db.payments.find((x) => x.id === 'txF1')?.data?.partnerId]);
dit('... deux versements distincts, qui portent leur piece (la caisse ne les confond jamais), et les rendez-vous les suivent, lien du foyer paye',
  [['kkia-txF1-fa'], ['kkia-txF1-fb'], ['kkia-txF1-fa'], true, true, false],
  [fa().payments.map((v: any) => v.id), fb().payments.map((v: any) => v.id), db.appointments.find((a) => a.id === 'rdv-a')!.data.payments.map((v: any) => v.id),
    !!db.appointments.find((a) => a.id === 'rdv-a')!.data.lienDuFoyer.payeLe, !!db.appointments.find((a) => a.id === 'rdv-b')!.data.lienDuFoyer.payeLe,
    !!db.appointments.find((a) => a.id === 'rdv-a')!.data.lienDeReglement]);
const rf2 = await appelle({ action: 'regler', jeton: jf, transactionId: 'txF1' });
dit('un rejeu du foyer ne double rien', [200, true, 1, 1, 1000], [rf2.status, rf2.corps.deja, fa().payments.length, fb().payments.length, fb().tipXof]);
dit('lire apres coup : le foyer est regle', 'reglee', (await appelle({ action: 'lire', jeton: jf })).corps.page?.etat);
remplisLeFoyer();
transactions.txF2 = { status: 'SUCCESS', amount: 40000, fees: 760, source: 'MTN_BENIN' };
const rf3 = await appelle({ action: 'regler', jeton: jf, transactionId: 'txF2' });
dit('un argent qui ne couvre pas le foyer ne pose rien ; il reste au registre, a rapprocher', [409, 'montant', 0, 0, true],
  [rf3.status, rf3.corps.error, (fa().payments ?? []).length, (fb().payments ?? []).length, db.payments.some((x) => x.id === 'txF2')]);
remplisLeFoyer();
db.payments.push({ id: 'txF3', branch_id: 'b1', data: { id: 'txF3', partnerId: `reg-foyer-${jf}`, amountXof: 44000, feesXof: 836, method: 'MOOV_BJ', status: 'success', provider: 'kkiapay' } });
const ff = await appelle({ action: 'rattraper', jeton: jf });
dit('le filet du foyer : un paiement que seul le webhook a vu se pose a la lecture, sans noter d ouverture', [1, 'reglee', ['kkia-txF3-fa'], false],
  [ff.corps.rattrapes, ff.corps.page?.etat, fa().payments.map((v: any) => v.id), !!db.appointments.find((a) => a.id === 'rdv-a')?.data.lienDuFoyer.ouvertLe]);
dit('un jeton de rendez-vous passe toujours d abord : la seance seule se lit comme avant', 'a-regler',
  (remplis(), (await appelle({ action: 'lire', jeton: j })).corps.page?.etat));

/* ── LE FOYER, EN RÈGLES PURES (28 octobre 2026) ── */
dit('la repartition du foyer : chaque piece son reste, un franc d arrondi absorbe, le pourboire au-dela, un argent court ne pose rien',
  [{ ok: true, parts: [{ id: 'a', montantXof: 37000 }, { id: 'b', montantXof: 7000 }], pourboireXof: 1000 }, true, { ok: false, raison: 'montant' }, { ok: false, raison: 'deja_reglee' }],
  [repartitionDuFoyer(45000, [{ id: 'a', resteXof: 37000 }, { id: 'b', resteXof: 7000 }, { id: 'c', resteXof: 0 }]),
    repartitionDuFoyer(43999, [{ id: 'a', resteXof: 37000 }, { id: 'b', resteXof: 7000 }]).ok,
    repartitionDuFoyer(40000, [{ id: 'a', resteXof: 37000 }, { id: 'b', resteXof: 7000 }]),
    repartitionDuFoyer(5000, [{ id: 'a', resteXof: 0 }])]);
dit('la reference et le versement du foyer : jamais un rendez-vous nu, chaque piece son identifiant', ['reg-foyer-abc', 'kkia-tx9-fa'], [referenceDuFoyer('abc'), idDuVersementDuFoyer('tx9', 'fa')]);
const pf = pageDuFoyer({
  tetes: [
    { rdv: { id: 'r1', date: '2026-10-27', status: 'honoré', clientName: 'N. A.' }, piece: { id: 'p1', lines: [{ label: 'Le Souffle', qty: 1, unitXof: 10000, discountPct: 0 }] }, nom: 'Nael A.' },
    { rdv: { id: 'r2', date: '2026-10-27', status: 'honoré', clientName: 'A. A.' }, piece: { id: 'p2', lines: [{ label: 'Coiffure', qty: 1, unitXof: 7000, discountPct: 0 }], tipXof: 500 }, nom: 'Aloys A.' },
    { rdv: { id: 'r3', date: '2026-10-27', status: 'annulé', clientName: 'X. X.' }, piece: null },
  ], jeton: 'abc', branchId: 'b1', maintenant: new Date('2026-10-28T09:00:00Z'),
});
dit('la page du foyer : les tetes vivantes avec leur piece, un seul reste, le jour commun, les lignes au prenom, pas de pourboire si une piece en porte deja', ['a-regler', 17000, '2026-10-27', ['Nael', 'Aloys'], 'Nael · Le Souffle', false, 'reg-foyer-abc'],
  [pf.etat, pf.resteXof, pf.jour, pf.tetes.map((x) => x.prenom), pf.lignes[0]?.label, pf.pourboire, pf.reference]);
/* LE POINT D'UN COMPTE SUR PLUSIEURS JOURS (28 octobre 2026, 2026-10-28-b) :
   la meme tete deux fois, a deux jours : chaque ligne dit son jour, avec son
   annee ; le titre de la page dit chaque prenom une fois ; un seul jour, rien
   ne change. */
const pp = pageDuFoyer({
  tetes: [
    { rdv: { id: 'r1', date: '2026-06-13', status: 'honoré', clientName: 'M. D.' }, piece: { id: 'p1', lines: [{ label: 'Le Souffle', qty: 1, unitXof: 20000, discountPct: 0 }] }, nom: 'Merline D.' },
    { rdv: { id: 'r2', date: '2026-09-01', status: 'honoré', clientName: 'M. D.' }, piece: { id: 'p2', lines: [{ label: 'La Reprise', qty: 1, unitXof: 30000, discountPct: 0 }] }, nom: 'Merline D.' },
  ], jeton: 'abc', branchId: 'b1', maintenant: new Date('2026-10-28T09:00:00Z'),
});
dit('le point sur plusieurs jours : chaque ligne dit son jour avec l annee, pas de jour commun ; le 1er se dit 1er ; un seul jour garde le prenom seul', [['Merline · 13 juin 2026 · Le Souffle', 'Merline · 1er septembre 2026 · La Reprise'], '', 50000, 'Nael · Le Souffle', ''],
  [pp.lignes.map((l) => l.label), pp.jour, pp.resteXof, pf.lignes[0]?.label, jourCourtDit('')]);
dit('... la page dit chaque prenom une fois ; le Trone attend 2026-10-28-b pour un point de plusieurs jours', [true, true],
  [/const dits = \[\.\.\.new Set\(prenoms\.filter\(Boolean\)\)\]\.map\(deLaCliente\);/.test(sansCommentaires(lis('src/apps/regler/App.tsx'))),
    /export const saitReglerLePoint = \(v: string\): boolean => v >= '2026-10-28-b';/.test(lis('src/shared/regler-la-seance-serveur.ts'))]);
dit('... tout annule : annule ; aucune piece : sans-piece', ['annule', 'sans-piece'],
  [pageDuFoyer({ tetes: [{ rdv: { id: 'r3', status: 'annulé' }, piece: null }], jeton: 'abc', maintenant: new Date() }).etat,
    pageDuFoyer({ tetes: [{ rdv: { id: 'r1', status: 'honoré' }, piece: null }], jeton: 'abc', maintenant: new Date() }).etat]);
dit('le mot de la facture du foyer : « Régler » quand le lien mene a la page, Mobile Money sinon (le texte d avant ne bouge pas)', [true, true, false],
  [/\(MTN, Moov, Celtiis ou carte\), touchez ce lien :\nL$/.test(motDuFoyer({ appel: 'Madame P.', quand: 'mardi 27 octobre 2026', lignes: [{ prenom: 'Nael', resteDit: '37 000 F' }], totalDit: '37 000 F', lien: 'L', enLigne: true })),
    /votre téléphone compose le numéro de paiement, frais compris\.\nL$/.test(motDuFoyer({ appel: 'Madame P.', quand: 'mardi 27 octobre 2026', lignes: [{ prenom: 'Nael', resteDit: '37 000 F' }], totalDit: '37 000 F', lien: 'L' })),
    /Celtiis/.test(motDuFoyer({ appel: 'Madame P.', quand: 'mardi 27 octobre 2026', lignes: [{ prenom: 'Nael', resteDit: '37 000 F' }], totalDit: '37 000 F', lien: 'L' }))]);
{
  const fact = sansCommentaires(lis('src/apps/trone/routes/vente/Factures.tsx'));
  const envoi = sansCommentaires(lis('src/apps/trone/routes/vente/envoi-de-la-piece.ts'));
  /* 28 octobre 2026 : « Un seul lien pour le foyer » devient le POINT DU
     COMPTE (vente/FenetreDuPoint.tsx, envoi-de-la-piece.ts `point`) : un seul
     jour, la version du foyer suffit ; plusieurs jours, celle qui dit le jour
     de chaque ligne (saitReglerLePoint). Le jeton se pose a l'envoi, au toucher. */
  const point = envoi.slice(envoi.indexOf('const point = async'));
  const pur = sansCommentaires(lis('src/shared/point-du-compte-pur.ts'));
  dit('les boutons du Trone menent a « Régler » quand la fonction repond : la facture liee a son rendez-vous, le point du compte d un seul lien, la facture du foyer envoyee ; le jeton se pose au toucher ; aucun numero de piece dans le message du foyer',
    [true, true, true, true, false],
    /* 17 décembre 2026 (vague E) : toute facture a son lien, demandé au serveur ; le jeton du rendez-vous en repli, pour sa seule facture ouverte. */
    [/saitReglerLaPiece\(versionDeRegler\)/.test(fact) && /demandeLeLienDUnePiece\(selected\.id, tapgoDuLien \?\? null\)/.test(fact) && /saitRegler\(versionDeRegler\)/.test(fact)
      && /const j = choix\.genre === 'rdv' \? poseLeLienDeReglement\(choix\.rdvId, tapgoDuLien\) : null;/.test(fact),
      /\(unSeulJour \? saitReglerLeFoyer\(version\) : saitReglerLePoint\(version\)\) \? poseLeLienDuFoyer\(rdvs\) : null/.test(point) && /enLigne: !!parRegler/.test(point),
      /saitReglerLeFoyer\(await versionDuReglement\(\)\) \? poseLeLienDuFoyer\(rdvs\)/.test(envoi) && /enLigne: !!parRegler/.test(envoi),
      (fact.match(/touchez « Régler » sur cette page/g) ?? []).length === 1 && /en une fois depuis votre téléphone \(MTN, Moov, Celtiis ou carte\), touchez ce lien/.test(pur),
      /Références \$\{prises/.test(fact)]);
}

console.log(ko ? `\n${ko} echec(s) sur ${n}.` : `\nTout tient (${n} controles).`);
