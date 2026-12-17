/* Le harnais de `verifie-a-ranger` (17 décembre 2026, Portes du paiement,
   vague D, migration 0300). Construit par esbuild, une panne à la fois
   (posée en mémoire dans le texte de la migration et de son essai, que le
   lanceur passe par RANGER_TEXTES, ou dans un fichier du Trône, que le
   lanceur substitue au regroupement).
   Il vérifie, sans base :
     · la règle de la carte (`a-ranger-pur`) : les parts du registre, la
       ligne entière, la mise à part, les collectes MTN, le droit de l'équipe,
       les pièces proposées ;
     · la collecte rapprochée (`collecte-mtn-pur`) : l'écart, la page, le jour
       qui ne se bloque plus ;
     · le pourboire supprimé (`pourboire-efface-pur`) ;
     · L14 resserré (`receipts`, `caisse-du-soir-pur`) ;
     · les corrections de la contre-relecture, sans base (4b) : la patience
       de la vente (409 puis 200), la collecte « posée, à marquer », M1, le
       « Retirer » refusé, le reçu (m1), le jour de Cotonou (m2), le
       registre qui ne recompte pas une part rendue (G2), l'excédent dit.
   Il JOUE dans PGlite (BANC_PGLITE ; sans lui, cette partie SAUTE, dite) :
     · l'essai 0300 sur la base d'avant, puis 0300 deux fois, puis l'essai ;
     · la règle de la carte face à la base : ce que la carte propose à
       l'équipe, la base l'accepte ; ce qu'elle réserve à la direction, la base
       le refuse à l'équipe ; une part rangée ne revient pas, en ligne entière
       non plus ; le surplus revient, pour la direction ;
     · le pourboire supprimé, écrit par l'équipe : la garde 0295 n'y change
       rien (avant, elle remontait le merci) ;
     · la contre-relecture (P13 à P24) : la porte rejouée après le rangement
       (G2, 10 000 F reçus = 10 000 F posés), meme_piece, la clé dérivée qui
       ne ressert pas, la pièce relue, le rendez-vous de la pièce, la
       question 1, rendu et avoir, l'excédent MTN, la clé d'un foyer déjà sur
       la pièce (critique #6), la garde d'empreinte.
   Les pièces, les clientes et les transactions sont inventées. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  collecteARanger, droitDeLEquipe, entreesDuRegistre, lEquipePeutPoser, piecesProposees, type PieceProposable,
  avecPatience, pasEncoreSurLaPiece, laPieceQuiPorteLaCollecte, retraitRefusePourRangement, jourDejaClos, excedentDit, ATTENTES_DE_LA_PATIENCE,
} from '../src/shared/a-ranger-pur';
import { reglementsATraiter } from '../src/shared/reglements-en-ligne-pur';
import { leRapprochement, retenueDuRdv, statutPourLaPage } from '../src/shared/collecte-mtn-pur';
import { pourboireEfface } from '../src/shared/pourboire-efface-pur';
import { etatDuPointage, type Pointage } from '../src/shared/caisse-du-soir-pur';
import { buildReceipts, type Receipt } from '../src/shared/receipts';
import { montantsPortes } from '../src/shared/une-seule-porte-pur';
import { invoiceResteXof } from '../src/shared/finance-pur';
import { lesCollectesDuRapprochement } from '../src/apps/trone/routes/vente/caisse/ce-que-savait-la-fenetre-pur';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const racine = process.env.RANGER_RACINE ?? process.cwd();
const TEXTES = process.env.RANGER_TEXTES ? JSON.parse(readFileSync(process.env.RANGER_TEXTES, 'utf8')) as Record<string, string> : {};
const lis = (rel: string): string => TEXTES[rel] ?? readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');

let echecs = 0; let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n += 1;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};

const MAINTENANT = Date.parse('2026-12-17T18:00:00.000Z');
const O = { branchId: 'b1', recoitLesSansMaison: false, maintenantMs: MAINTENANT };
const ligne = (id: string, data: Record<string, unknown>, branch: string | null = 'b1') => ({
  id, branch_id: branch,
  data: { id, provider: 'kkiapay', status: 'success', amountXof: 8000, feesXof: 0, at: '2026-12-17T10:00:00.000Z', ...data },
});
const part = (cle: string, xof: number, raison: string, plus: Record<string, unknown> = {}) => ({
  aRapprocher: raison, aRapprocherXof: xof, aRapprocherDe: { [cle]: { xof, raison, le: '2026-12-17T10:00:05.000Z', ...plus } },
});

/* ── 1. LA RÈGLE DE LA CARTE, SANS BASE ───────────────────────────────── */
{
  const l1 = entreesDuRegistre(ligne('t1', { clientId: 'c1', partnerId: 'reg-r1', ...part('piece_introuvable', 8000, 'piece_introuvable', { pieceId: 'f-x', numero: 'MND-X' }) }), O);
  dit('R1 une part du registre : sa clé, ses francs, sa raison, la pièce visée, la cliente', [1, 'part', 'piece_introuvable', 8000, 'f-x', 'MND-X', 'c1', 'reg-r1'],
    [l1.length, l1[0]?.genre, l1[0]?.cle, l1[0]?.xof, l1[0]?.pieceId, l1[0]?.numero, l1[0]?.clientId, l1[0]?.cibleVisee]);
  dit('R2 une autre maison : rien ; sans maison : la maison principale seule', [0, 0, 1],
    [entreesDuRegistre(ligne('t1', part('k', 100, 'trop_percu'), 'b2'), O).length,
      entreesDuRegistre(ligne('t1', part('k', 100, 'trop_percu'), null), O).length,
      entreesDuRegistre(ligne('t1', part('k', 100, 'trop_percu'), null), { ...O, recoitLesSansMaison: true }).length]);
  dit('R3 un paiement raté, ou d un autre prestataire : rien', [0, 0],
    [entreesDuRegistre(ligne('t1', { status: 'failed', ...part('k', 100, 'trop_percu') }), O).length,
      entreesDuRegistre(ligne('t1', { provider: 'fedapay', ...part('k', 100, 'trop_percu') }), O).length]);
  const deux = entreesDuRegistre(ligne('t1', { aRapprocherDe: { b: { xof: 300, raison: 'trop_percu' }, a: { xof: 200, raison: 'sous_paye' }, z: { xof: 0, raison: 'x' } } }), O);
  dit('R4 plusieurs parts : une ligne chacune, rangées par clé ; une part à zéro ne compte pas', [['a', 200], ['b', 300]], deux.map((e) => [e.cle, e.xof]));
  dit('R5 une ligne sur aucune pièce, récente : entière ; rangée, posée, ciblée, ou vieille de plus de 45 jours : rien', [['entiere', 'sur_aucune_piece', 8000], 0, 0, 0, 0],
    [((e) => [e?.genre, e?.raison, e?.xof])(entreesDuRegistre(ligne('t1', {}), O)[0]),
      entreesDuRegistre(ligne('t1', { rangee: true }), O).length,
      entreesDuRegistre(ligne('t1', { poseLe: '2026-12-17T11:00:00Z' }), O).length,
      entreesDuRegistre(ligne('t1', { partnerId: 'rdv-1' }), O).length,
      entreesDuRegistre(ligne('t1', { at: '2026-10-01T10:00:00.000Z' }), O).length]);
  dit('R6 mise à part par la relève : entière, sa raison', [['mise-a-part', 'montant_different', 8000, '']],
    entreesDuRegistre(ligne('t1', { partnerId: 'cmd-1', releve: 'refusee', releveRaison: 'montant_different' }), O).map((e) => [e.genre, e.raison, e.xof, e.cle]));
  dit('R7 « pas à elle » se lit par clé, avec son mot', [{ par: 'Awa', le: 'x', mot: 'sa soeur' }, undefined],
    entreesDuRegistre(ligne('t1', { aRapprocherDe: { a: { xof: 1, raison: 'sous_paye' }, b: { xof: 1, raison: 'sous_paye' } }, pasAElle: { a: { par: 'Awa', le: 'x', mot: 'sa soeur' } } }), O).map((e) => e.pasAElle));
  const e = (o: Record<string, unknown>) => ({ genre: 'part' as const, raison: 'sous_paye', clientId: 'c1', ...o });
  dit('R8 le droit de l équipe : sa cliente oui ; trop-perçu, pas à elle, cliente inconnue, ligne entière : la direction', [true, 'trop_percu', 'pas_a_elle', 'cliente_inconnue', 'ligne_entiere'],
    [droitDeLEquipe(e({})).ok, (droitDeLEquipe(e({ raison: 'trop_percu' })) as Any).pourquoi, (droitDeLEquipe(e({ pasAElle: { par: 'a', le: 'b', mot: 'cde' } })) as Any).pourquoi,
      (droitDeLEquipe(e({ clientId: undefined })) as Any).pourquoi, (droitDeLEquipe(e({ genre: 'entiere' })) as Any).pourquoi]);
  const P = (id: string, o: Partial<PieceProposable>): PieceProposable => ({ id, number: id.toUpperCase(), kind: 'facture', status: 'envoyée', clientId: 'c1', date: '2026-12-17', resteXof: 5000, ...o });
  const pieces = [P('f1', { resteXof: 7000 }), P('f2', { resteXof: 2000 }), P('f3', { clientId: 'c2' }), P('f4', { resteXof: 0 }), P('f5', { status: 'annulée' }), P('f6', { kind: 'devis' }),
    P('f7', { fx: { code: 'EUR' } }), P('f8', { clientId: 'c9', forClientId: 'c1', date: '2026-12-10', resteXof: 8000 }), P('fn', { clientId: 'c3', resteXof: 100 })];
  dit('R9 les pièces proposées : la pièce nommée qui doit encore, puis celles de sa cliente (payeuse ou soignée), le jour le plus proche, puis le reste le plus proche ; trois au plus',
    ['fn', 'f1', 'f2'], piecesProposees({ pieceId: 'fn', clientId: 'c1', at: '2026-12-17T10:00:00Z', le: '', xof: 8000 }, pieces).map((p) => p.id));
  dit('R10 sans pièce nommée : la soignée vient après le même jour', ['f1', 'f2', 'f8'], piecesProposees({ clientId: 'c1', at: '2026-12-17T10:00:00Z', le: '', xof: 8000 }, pieces).map((p) => p.id));
  dit('R11 l équipe pose sur sa cliente, au plus le reste ; jamais une autre cliente', [true, false, false, true],
    [lEquipePeutPoser({ ...e({}), xof: 2000 }, pieces[1]), lEquipePeutPoser({ ...e({}), xof: 2001 }, pieces[1]), lEquipePeutPoser({ ...e({}), xof: 10 }, pieces[2]), lEquipePeutPoser({ ...e({}), xof: 10 }, pieces[7])]);

  /* Les collectes MTN. */
  const c = (o: Record<string, unknown>) => ({ reference: 'aaaaaaaa-1111-4111-8111-111111111111', genre: 'reglement', etat: 'recu', montant_xof: 10160, repondu_le: '2026-12-17T10:00:00.000Z', pose_le: null, a_rapprocher: null, rapprochee: null, ...o });
  dit('R12 MTN reçu, rien de posé depuis un quart d heure : à poser ; depuis cinq minutes : pas encore ; posé : rien', ['mtn-a-poser', null, null],
    [collecteARanger(c({}), { maintenantMs: MAINTENANT })?.genre ?? null, collecteARanger(c({ repondu_le: new Date(MAINTENANT - 300_000).toISOString() }), { maintenantMs: MAINTENANT }),
      collecteARanger(c({ pose_le: '2026-12-17T10:00:01Z' }), { maintenantMs: MAINTENANT })]);
  dit('R13 à rapprocher : dedans ; rapprochée sans écart : dehors ; rapprochée avec un écart : l excédent ; tranché : dehors', [['mtn-a-rapprocher', 10160], null, ['mtn-excedent', 160], null],
    [((x) => x && [x.genre, x.xof])(collecteARanger(c({ a_rapprocher: 'rien_pose' }), { maintenantMs: MAINTENANT })),
      collecteARanger(c({ a_rapprocher: 'rien_pose', rapprochee: { ecartXof: 0 } }), { maintenantMs: MAINTENANT }),
      ((x) => x && [x.genre, x.xof])(collecteARanger(c({ a_rapprocher: 'rien_pose', rapprochee: { ecartXof: 160, pieceId: 'f1' } }), { maintenantMs: MAINTENANT })),
      collecteARanger(c({ a_rapprocher: 'rien_pose', rapprochee: { ecartXof: 160, excedent: { par: 'x', le: 'y', mot: 'rendu' } } }), { maintenantMs: MAINTENANT })]);
  dit('R14 un essai, une demande en attente : jamais à ranger', [null, null],
    [collecteARanger(c({ genre: 'essai' }), { maintenantMs: MAINTENANT }), collecteARanger(c({ etat: 'attente' }), { maintenantMs: MAINTENANT })]);
  dit('R15 le jour d une collecte : celui de Cotonou', '2026-12-18', collecteARanger(c({ repondu_le: '2026-12-17T23:30:00.000Z' }), { maintenantMs: MAINTENANT + 86_400_000 })?.jour);
}

/* ── 2. LA COLLECTE RAPPROCHÉE ─────────────────────────────────────────── */
{
  const c = { montant_xof: 10160, frais_ajoutes_xof: 160, pourboire_xof: 0 };
  const r = leRapprochement(c, 9000, { par: 'Dir', le: '2026-12-17T18:00:00Z', pieceId: 'f1', numero: 'MND-1' });
  dit('C1 le rapprochement : la part pour la pièce moins le merci moins ce qui est posé (frais ajoutés hors)', { par: 'Dir', le: '2026-12-17T18:00:00Z', pieceId: 'f1', numero: 'MND-1', poseXof: 9000, merciXof: 0, ecartXof: 1000 }, r);
  dit('C2 le merci est hors de l écart ; jamais d écart négatif', [0, 0],
    [leRapprochement({ ...c, pourboire_xof: 1000 }, 9000, { par: 'a', le: 'b', pieceId: 'f' }).ecartXof, leRapprochement(c, 20000, { par: 'a', le: 'b', pieceId: 'f' }).ecartXof]);
  const base = { genre: 'reglement' as const, etat: 'recu' as const, montant_xof: 10160, raison: null, pose_le: null, a_rapprocher: 'rien_pose' };
  dit('C3 la page : à rapprocher, puis reçu une fois rapprochée', ['a-rapprocher', 'recu'], [statutPourLaPage(base).etat, statutPourLaPage({ ...base, rapprochee: r }).etat]);
  const jour = Date.parse('2026-12-17T12:00:00Z');
  const col = { rdv_id: 'rdv-1', genre: 'reglement' as const, etat: 'recu' as const, demande_le: '2026-12-17T09:00:00Z', repondu_le: '2026-12-17T09:01:00Z', pose_le: null, a_rapprocher: 'rien_pose' };
  dit('C4 le jour se bloque tant qu elle est à rapprocher, plus une fois rapprochée', ['a_rapprocher', null], [retenueDuRdv([col], 'rdv-1', jour), retenueDuRdv([{ ...col, rapprochee: r }], 'rdv-1', jour)]);
  dit('C5 le rapprochement du Trône lit la marque du serveur, même sans la pièce sur le poste', [null, 'rien_pose'],
    [lesCollectesDuRapprochement([{ reference: 'r1', a_rapprocher: 'rien_pose', rapprochee: { pieceId: 'ailleurs', ecartXof: 0 } }], [])[0].a_rapprocher,
      lesCollectesDuRapprochement([{ reference: 'r1', a_rapprocher: 'rien_pose' }], [])[0].a_rapprocher]);
}

/* ── 3. LE POURBOIRE SUPPRIMÉ ─────────────────────────────────────────── */
const PIECE_MERCI = () => ({
  tipXof: 1500,
  payments: [{ id: 'pay-1', amountXof: 5000 }, { id: 'kkia-tx1', amountXof: 7000 }],
  reglementsEnLigne: [{ id: 'kkia-tx1', pourboireXof: 1000 }, { id: 'kkia-partie', pourboireXof: 400 }],
  pourboiresPoses: [{ jour: '2026-12-16', caisse: 'Espèces', xof: 500 }, { jour: '2026-12-17', caisse: 'KkiaPay', xof: 1000, versementId: 'kkia-tx1' }, { jour: '2026-12-17', caisse: 'KkiaPay', xof: 400, versementId: 'kkia-partie' }],
});
{
  dit('E1 le merci payé en ligne reste (celui des versements encore sur la pièce), la ligne du comptoir part', { tipXof: 1000, pourboiresPoses: [{ jour: '2026-12-17', caisse: 'KkiaPay', xof: 1000, versementId: 'kkia-tx1' }], resteXof: 1000 }, pourboireEfface(PIECE_MERCI()));
  dit('E2 sans merci en ligne : zéro, et plus aucune ligne posée (m-3)', { tipXof: 0, pourboiresPoses: undefined, resteXof: 0 },
    pourboireEfface({ tipXof: 800, payments: [{ id: 'pay-1', amountXof: 5000 }], pourboiresPoses: [{ jour: '2026-12-16', caisse: 'Espèces', xof: 800 }] }));
  dit('E3 jamais plus que la pièce ne portait', 300, pourboireEfface({ ...PIECE_MERCI(), tipXof: 300 }).tipXof);
  dit('E4 une clé du comptoir ne passe pas pour une clé du serveur', undefined,
    pourboireEfface({ tipXof: 500, payments: [{ id: 'pay-1', amountXof: 1 }], reglementsEnLigne: [], pourboiresPoses: [{ jour: 'x', caisse: 'y', xof: 500, versementId: 'pay-1' }] }).pourboiresPoses);
}

/* ── 4. L14 RESSERRÉ ───────────────────────────────────────────────────── */
{
  const piece: Any = {
    id: 'f-momo', branchId: 'b1', kind: 'facture', number: 'MND-M', clientId: 'c1', date: '2026-12-17', status: 'payée', globalDiscountPct: 0,
    lines: [{ label: 'Rituel', qty: 1, unitXof: 9000, discountPct: 0 }],
    payments: [
      { id: 'v-sans', amountXof: 5000, method: 'MTN MoMo', cashbox: 'MTN MoMo', date: '2026-12-17', trace: { momo: { lue: 'tapee', mot: 'pas de ref', aPointer: true } } },
      { id: 'v-ref', amountXof: 3000, method: 'MTN MoMo', cashbox: 'MTN MoMo', date: '2026-12-17', trace: { momo: { lue: 'tapee', ref: '1234567890', aPointer: false } } },
      { id: 'v-pointe', amountXof: 1000, method: 'MTN MoMo', cashbox: 'MTN MoMo', date: '2026-12-17', trace: { momo: { lue: 'tapee', aPointer: true, pointeLe: '2026-12-17T19:00:00Z' } } },
    ],
  };
  const rs: Receipt[] = buildReceipts({
    branchId: 'b1', invoices: [piece], online: [], appointments: [], credits: [], formation: [], abonnements: [],
    nameOf: () => 'Cliente', apptLabel: () => '', horsActivite: [], recoitLesSansMaison: true,
  } as Any);
  const de = (id: string) => rs.find((r) => r.id === `r-inv-f-momo-${id}`);
  dit('L1 le MTN noté sans référence porte « à pointer au relevé » ; avec sa référence, ou déjà pointé : non', [true, undefined, undefined],
    [de('v-sans')?.aPointerAuReleve, de('v-ref')?.aPointerAuReleve, de('v-pointe')?.aPointerAuReleve]);
  const r = de('v-sans')!;
  const p = (comment: 'main' | 'releve'): Map<string, Pointage> => new Map([[r.id, { id: r.id, branchId: 'b1', date: r.date, montantXof: r.amountXof, comment, par: 'x', le: 'y' } as Pointage]]);
  dit('L2 une coche à la main ne le pointe pas ; le relevé, oui ; une autre ligne se coche toujours', ['a-pointer', 'releve', 'main'],
    [etatDuPointage(r, p('main'), []), etatDuPointage(r, p('releve'), []), etatDuPointage({ ...r, aPointerAuReleve: undefined }, p('main'), [])]);
}

/* ── 4b. LES CORRECTIONS DE LA CONTRE-RELECTURE, SANS BASE ─────────────── */
{
  /* G1 : la vente réessaie « pas sur la pièce » (409) à 1 s, 4 s, 15 s ; jamais un autre refus. */
  const suite = (rs: Any[]) => { let i = 0; const attendus: number[] = []; return { appel: async () => rs[Math.min(i++, rs.length - 1)], dors: async (ms: number) => { attendus.push(ms); }, attendus }; };
  const a = suite([{ ok: false, erreur: 'pas_sur_la_piece' }, { ok: true, rapprochee: { ecartXof: 0 } }]);
  const ra = await avecPatience(a.appel, pasEncoreSurLaPiece, { dors: a.dors });
  dit('G1a 409 « pas sur la pièce », puis 200 : deux essais, une attente d une seconde, la réponse est la bonne', [2, [1000], true], [ra.essais, a.attendus, ra.r.ok]);
  const b = suite([{ ok: false, erreur: 'pas_sur_la_piece' }]);
  const rb = await avecPatience(b.appel, pasEncoreSurLaPiece, { dors: b.dors });
  dit('G1b toujours 409 : quatre essais, 1 s, 4 s, 15 s, puis le souci', [4, [...ATTENTES_DE_LA_PATIENCE], 'pas_sur_la_piece'], [rb.essais, b.attendus, rb.r.erreur]);
  const c = suite([{ ok: false, erreur: 'pas_sa_piece' }]);
  const rc = await avecPatience(c.appel, pasEncoreSurLaPiece, { dors: c.dors });
  dit('G1c un autre refus, ou déjà rapprochée : pas de nouvel essai', [1, false], [rc.essais, pasEncoreSurLaPiece({ ok: false, deja: true, erreur: 'pas_sur_la_piece' })]);
  const pieces = [{ id: 'f1', number: 'MND-1', payments: [{ id: 'pay-1' }] }, { id: 'f2', number: 'MND-2', payments: [{ id: 'mtn-aaaaaaaa-1111-4111-8111-111111111111' }] }];
  dit('G1d la carte trouve la pièce qui porte la part MTN (posée, à marquer) ; sinon rien', ['f2', undefined],
    [laPieceQuiPorteLaCollecte('AAAAAAAA-1111-4111-8111-111111111111', pieces)?.id, laPieceQuiPorteLaCollecte('bbbbbbbb-1111-4111-8111-111111111111', pieces)?.id]);

  /* M1 : un paiement sur une séance, un devis ou une commande déjà réglés se tranche par la direction. */
  dit('M1 déjà réglée, devis déjà réglé, commande déjà réglée, trop-perçu : la direction ; sous-payé : l équipe', ['trop_percu', 'trop_percu', 'trop_percu', 'trop_percu', true],
    [...['deja_reglee', 'devis_deja_regle', 'commande_deja_reglee', 'trop_percu'].map((raison) => (droitDeLEquipe({ genre: 'part', raison, clientId: 'c1' } as Any) as Any).pourquoi),
      droitDeLEquipe({ genre: 'part', raison: 'sous_paye', clientId: 'c1' } as Any).ok]);

  /* M2 : « Retirer » refuse un versement rangé depuis le registre, et dit quand. */
  dit('M2 un versement rangé ne se retire pas ici (le jour de Cotonou dit) ; un autre, si', ['Rangé depuis le registre le 18/12/2026 : il ne se retire pas ici. Demandez à la direction.', null],
    [retraitRefusePourRangement({ rangeDe: { registre: 't1', cle: 'k', le: '2026-12-17T23:30:00.000Z' } }), retraitRefusePourRangement({ id: 'kkia-t1' } as Any)]);

  /* m1 : un versement rangé le soir n'est pas un règlement de la cliente : pas de reçu. */
  const r = (o: Record<string, unknown>) => ({ id: 'kkia-t1-f1', transactionId: 't1', payeLe: '2026-12-17T10:00:00.000Z', montantXof: 8000, pourboireXof: 0, ...o });
  dit('m1 rangé le soir : pas de « reçu » ; un vrai règlement du jour : le reçu', [0, 1],
    [reglementsATraiter([{ id: 'f1', reglementsEnLigne: [r({ rangeDe: { cle: 'k' } }) as Any] }], '2026-12-17').length,
      reglementsATraiter([{ id: 'f1', reglementsEnLigne: [r({}) as Any] }], '2026-12-17').length]);

  /* m2 : la carte prévient d'un jour clôturé ; l'avis « à rapprocher » est daté au jour de Cotonou. */
  const clos = [{ branchId: 'b1', cashbox: 'KkiaPay', date: '2026-12-18' }];
  dit('m2a un paiement de 23 h 30 UTC est du 18 à Cotonou : jour clos dit ; une autre maison ou un autre jour : rien', ['2026-12-18', null, null],
    [jourDejaClos({ at: '2026-12-17T23:30:00.000Z', le: '' }, clos, 'b1'), jourDejaClos({ at: '2026-12-17T23:30:00.000Z', le: '' }, clos, 'b2'),
      jourDejaClos({ at: '2026-12-17T10:00:00.000Z', le: '' }, clos, 'b1')]);
  const online = (o: Record<string, unknown>) => ({ id: 't9', provider: 'kkiapay', status: 'success', amountXof: 8000, branchId: 'b1', at: '2026-12-17T23:30:00.000Z', ...o });
  const lesRecus = (o: Record<string, unknown>) => buildReceipts({
    branchId: 'b1', invoices: [], online: [online(o)], appointments: [], credits: [], formation: [], abonnements: [],
    nameOf: () => 'Cliente', apptLabel: () => '', horsActivite: [], recoitLesSansMaison: true,
  } as Any).map((x) => [x.kind, x.amountXof, x.date]);
  dit('m2b sur aucune pièce, payée à 23 h 30 UTC : l avis est du 18 (Cotonou)', [['a-rapprocher', 8000, '2026-12-18']], lesRecus({}));
  dit('G2 rangée le soir (rendue ou en avoir), sa cible vidée : plus rien au registre ; une part encore à rapprocher : elle seule', [[], [['a-rapprocher', 3000, '2026-12-18']]],
    [lesRecus({ partnerId: '', rangee: true, rangeDe: { k: { geste: 'rendu', xof: 8000 } } }),
      lesRecus({ partnerId: '', rangee: true, rangeDe: { k: { geste: 'rendu', xof: 5000 } }, aRapprocher: 'trop_percu', aRapprocherXof: 3000, aRapprocherDe: { k2: { xof: 3000, raison: 'trop_percu' } } })]);
  dit('M5 l excédent tranché se dit : rendu, avoir, noté sans sortie', ['rendu à la cliente', 'mis en avoir', 'noté, rien n’est sorti de la caisse (« sa soeur »)'],
    [excedentDit({ geste: 'rendu' }), excedentDit({ geste: 'avoir' }), excedentDit({ geste: 'mot', mot: 'sa soeur' })]);
}

/* ── 5. DANS PGLITE ────────────────────────────────────────────────────── */
const M0262 = lis('supabase/migrations/0262_les_ecritures_qui_ne_changent_rien.sql');
const fonctionDe = (sql: string, nom: string): string => {
  const i = sql.indexOf(`create or replace function public.${nom}()`);
  const k = sql.indexOf('end $$;', i);
  return i < 0 ? '' : sql.slice(i, k + 7);
};
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  create function public.est_direction() returns boolean language sql stable as $$ select coalesce(current_setting('banc.direction', true), '') = 'oui' $$;
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.payments (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create table public.collectes_mtn (reference uuid primary key, genre text, origine text, msisdn text, montant_xof numeric, reste_xof numeric not null default 0,
    pourboire_xof numeric not null default 0, frais_ajoutes_xof numeric not null default 0, etat text, demande_par text, rdv_id text, piece_id text, branch_id text,
    pose_le timestamptz, a_rapprocher text, updated_at timestamptz not null default now());
  create table public.cashboxes (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.credit_movements (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.entrees_hors_activite (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.clients (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.families (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.invoice_audit (id bigserial primary key, invoice_id text not null, branch_id text, numero text, auteur uuid,
    fait_le timestamptz not null default now(), avant jsonb not null, apres jsonb not null);
  grant all on all tables in schema public to anon, authenticated, service_role;
  ${fonctionDe(M0262, 'a_rien_a_ecrire')}
  ${fonctionDe(M0262, 'l_heure_ne_bouge_pas')}
  create trigger a_rien_a_ecrire before update on public.invoices for each row execute function public.a_rien_a_ecrire();
  create trigger invoices_touch before update on public.invoices for each row execute function public.touch_updated_at();
  create trigger z_l_heure_ne_bouge_pas before update on public.invoices for each row execute function public.l_heure_ne_bouge_pas();
  create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();
`;

async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
/* PGlite se croit dans un navigateur quand `window` existe (la bannière du lanceur le pose pour les magasins) : on le retire. */
delete (globalThis as Any).window;
delete (globalThis as Any).document;
const PGlite = await laBase();

const essai = async (db: Any): Promise<string> => {
  try { await db.exec(lis('supabase/essai_0300_a_blanc.sql')); return 'sans erreur'; } catch (e) { return String((e as Error).message ?? e); }
};

if (!PGlite) {
  console.log('SAUTE  PGlite absent (BANC_PGLITE) : la migration et l essai ne sont pas joués.');
} else {
  const db = new PGlite();
  await db.exec(MAISON);
  for (const f of ['0266_une_seule_porte', '0282_retire_le_versement', '0295_la_garde_des_versements', '0297_le_merci_a_son_jour']) await db.exec(lis(`supabase/migrations/${f}.sql`));
  const avant = await essai(db);
  dit('P1 l essai sur la base d avant 0300 : il tient, et ne laisse rien', [true, 0],
    [avant.startsWith('ESSAI 0300 : TIENT'), (await db.query('select count(*)::int as k from public.invoices')).rows[0].k]);
  if (!avant.startsWith('ESSAI 0300 : TIENT')) console.log(`       ${avant}`);
  let passe = 'oui';
  try { await db.exec(lis('supabase/migrations/0300_le_soir_range.sql')); await db.exec(lis('supabase/migrations/0300_le_soir_range.sql')); } catch (e) { passe = String((e as Error).message); }
  dit('P2 0300 passe, et se rejoue', 'oui', passe);
  const apres = await essai(db);
  dit('P3 l essai rejoué après la migration : il tient', true, apres.startsWith('ESSAI 0300 : TIENT'));
  if (!apres.startsWith('ESSAI 0300 : TIENT')) console.log(`       ${apres}`);

  /* La règle de la carte face à la base. */
  const piece = (id: string, client: string, xof: number, payes: Any[] = [], plus: Record<string, unknown> = {}) => ({
    id, branch_id: 'b1',
    data: { id, kind: 'facture', status: 'envoyée', number: id.toUpperCase(), date: '2026-12-17', clientId: client, branchId: 'b1', lines: [{ label: 'Rituel', qty: 1, unitXof: xof, discountPct: 0 }], globalDiscountPct: 0, payments: payes, ...plus },
  });
  const pieces = [
    piece('banc-f1', 'c1', 12000, [{ id: 'banc-cash', amountXof: 5000, method: 'Espèces', date: '2026-12-17' }]),
    piece('banc-f2', 'c2', 10000),
    piece('banc-f3', 'c1', 2000),
  ];
  for (const p of pieces) await db.query('insert into public.invoices (id, branch_id, data) values ($1, $2, $3)', [p.id, p.branch_id, p.data]);
  const lignes = [
    ligne('banc-t1', { clientId: 'c1', partnerId: 'reg-r1', ...part('piece_introuvable', 8000, 'piece_introuvable') }),
    ligne('banc-t2', { amountXof: 2000, clientId: 'c1', cibleVisee: 'rdv-x', ...part('sous_paye', 2000, 'sous_paye') }),
    ligne('banc-t3', { amountXof: 1500, clientId: 'c1', ...part('piece_annulee', 1500, 'piece_annulee') }),
  ];
  for (const l of lignes) await db.query('insert into public.payments (id, branch_id, data) values ($1, $2, $3)', [l.id, l.branch_id, l.data]);
  const relisLaLigne = async (id: string) => (await db.query('select id, branch_id, data from public.payments where id = $1', [id])).rows[0];
  const lesPieces = async (): Promise<PieceProposable[]> => (await db.query('select data from public.invoices where id like $1 order by id', ['banc-%'])).rows.map((r: Any) => ({
    id: r.data.id, number: r.data.number, kind: r.data.kind, status: r.data.status, clientId: r.data.clientId, forClientId: r.data.forClientId, date: r.data.date, fx: r.data.fx, resteXof: invoiceResteXof(r.data),
  }));
  const range = async (reg: string, cle: string, pieceId: string, direction: boolean) =>
    (await db.query('select public.range_sur_sa_piece($1, $2, $3, $4) as r', [reg, cle, pieceId, { par: direction ? 'Dir' : 'Equipe', direction }])).rows[0].r;

  const e1 = entreesDuRegistre(await relisLaLigne('banc-t1'), O)[0];
  const ps = await lesPieces();
  const f1 = ps.find((p) => p.id === 'banc-f1')!; const f2 = ps.find((p) => p.id === 'banc-f2')!;
  dit('P4 la carte propose à l équipe la pièce de sa cliente ; elle ne lui offre pas une part plus grande que le reste, ni une autre cliente',
    [['banc-f1', 'banc-f3'], false, false], [piecesProposees(e1, ps).map((p) => p.id), lEquipePeutPoser(e1, f1), lEquipePeutPoser(e1, f2)]);
  dit('P5 la base dit la même chose à l équipe : le reste dépassé, l autre cliente', [['depasse_le_reste', 7000], 'autre_cliente'],
    [((r) => [r.raison, Number(r.resteXof)])(await range('banc-t1', 'piece_introuvable', 'banc-f1', false)), (await range('banc-t1', 'piece_introuvable', 'banc-f2', false)).raison]);
  const r1 = await range('banc-t1', 'piece_introuvable', 'banc-f1', true);
  dit('P6 la direction range : 7 000 sur la pièce, le surplus reste au registre', [true, 7000, 0], [r1.ok, Number(r1.versementXof), Number(r1.resteXof)]);
  const apresT1 = entreesDuRegistre(await relisLaLigne('banc-t1'), O);
  dit('P7 la part rangée ne revient pas ; le surplus revient, sous la clé dérivée, pour la direction', [[['kkia-banc-t1-banc-f1', 1000, 'trop_percu']], 'trop_percu'],
    [apresT1.map((e) => [e.cle, e.xof, e.raison]), (droitDeLEquipe(apresT1[0]) as Any).pourquoi]);
  dit('P7b M2 : le surplus ne revient pas sur la pièce qui porte déjà la transaction (sa clé dérivée est son propre nom)', 'meme_piece',
    (await range('banc-t1', 'kkia-banc-t1-banc-f1', 'banc-f1', true)).raison);
  const lesDonnees = async () => (await db.query('select data from public.invoices where id like $1 order by id', ['banc-%'])).rows.map((r: Any) => r.data);
  dit('P8 la pièce porte la transaction : le registre ne la compte plus qu une fois', 7000, montantsPortes({ pieces: await lesDonnees(), rdvs: [] }).get('banc-t1'));

  const e2 = entreesDuRegistre(await relisLaLigne('banc-t2'), O)[0];
  const f3 = (await lesPieces()).find((p) => p.id === 'banc-f3')!;
  const r2 = await range('banc-t2', 'sous_paye', 'banc-f3', false);
  dit('P9 ce que la carte offre à l équipe, la base l accepte ; ensuite plus rien, ni part ni ligne entière', [true, true, []],
    [lEquipePeutPoser(e2, f3), r2.ok, entreesDuRegistre(await relisLaLigne('banc-t2'), O)]);
  const m = (await db.query('select public.marque_pas_a_elle($1, $2, $3, $4) as r', ['banc-t3', 'piece_annulee', { par: 'Equipe', direction: false }, 'payé par sa soeur'])).rows[0].r;
  const e3 = entreesDuRegistre(await relisLaLigne('banc-t3'), O)[0];
  const r3 = await range('banc-t3', 'piece_annulee', 'banc-f2', false);
  dit('P10 « pas à elle » : la carte le lit et le réserve à la direction ; la base le refuse à l équipe', [true, 'payé par sa soeur', 'pas_a_elle', 'pour_la_direction', 'pas_a_elle'],
    [m.ok, e3.pasAElle?.mot, (droitDeLEquipe(e3) as Any).pourquoi, r3.raison, r3.pourquoi]);

  /* Le pourboire supprimé, écrit par l'équipe, sous la garde 0295. */
  const merci = { id: 'banc-merci', ...piece('banc-merci', 'c1', 12000, [], { status: 'payée', ...PIECE_MERCI() }) };
  merci.data.payments = PIECE_MERCI().payments.map((v) => ({ ...v, method: v.id.startsWith('kkia') ? 'KkiaPay' : 'Espèces', date: '2026-12-17' }));
  await db.query('insert into public.invoices (id, branch_id, data) values ($1, $2, $3)', [merci.id, 'b1', merci.data]);
  const ecrisEnEquipe = async (data: Any) => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claims', '{"role":"authenticated"}', false);`);
    try { await db.query('update public.invoices set data = $1 where id = $2', [data, 'banc-merci']); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
    return (await db.query('select data from public.invoices where id = $1', ['banc-merci'])).rows[0].data;
  };
  const lue = (await db.query('select data from public.invoices where id = $1', ['banc-merci'])).rows[0].data;
  const ef = pourboireEfface(lue);
  const ecrite = await ecrisEnEquipe({ ...lue, tipXof: ef.tipXof, pourboiresPoses: ef.pourboiresPoses });
  dit('P11 le geste écrit ce que la garde attend : elle n y change rien (le merci en ligne reste, la ligne du comptoir part)', [1000, [1000]],
    [Number(ecrite.tipXof), (ecrite.pourboiresPoses ?? []).map((x: Any) => Number(x.xof))]);
  const ancien = await ecrisEnEquipe({ ...lue, tipXof: 0 });
  dit('P12 témoin : l ancien geste (tipXof 0, lignes laissées) était remonté par la garde', 1000, Number(ancien.tipXof));

  /* G2 (contre-relecture, S1) : une pièce payée en espèces, la transaction
     passe la porte (« déjà réglée »), on la range sur B, la porte est
     REJOUÉE sur A (le filet lancé juste avant le rangement), puis on range
     ce qui serait revenu, sur C. Avant : 10 000 F reçus, 20 000 F posés. */
  const q1 = async (sql: string, args: Any[] = []) => (await db.query(sql, args)).rows[0];
  const verse = async (pieceId: string, v: Any) => (await q1('select public.verse_sur_la_piece($1, $2) as r', [pieceId, v])).r;
  const insere = async (table: string, id: string, data: Any, branche: string | null = 'b1') => db.query(`insert into public.${table} (id, branch_id, data) values ($1, $2, $3)`, [id, branche, data]);
  await insere('invoices', 'g2-a', piece('g2-a', 'c1', 10000, [{ id: 'g2-cash', amountXof: 10000, method: 'Espèces', date: '2026-12-15' }], { status: 'payée' }).data);
  await insere('invoices', 'g2-b', piece('g2-b', 'c1', 10000).data);
  await insere('invoices', 'g2-c', piece('g2-c', 'c1', 10000).data);
  await insere('payments', 'g2-t', { id: 'g2-t', provider: 'kkiapay', status: 'success', amountXof: 10000, partnerId: 'g2-a', clientId: 'c1', at: '2026-12-15T10:00:00.000Z' });
  const vA = { id: 'kkia-g2-t', montantXof: 10000, registre: 'g2-t', quand: '2026-12-15T10:00:00.000Z', ligne: { date: '2026-12-15', time: '11:00', method: 'KkiaPay', cashbox: 'KkiaPay' } };
  const p1 = await verse('g2-a', vA);
  const rEq = await range('g2-t', 'kkia-g2-t', 'g2-b', false);
  const rDir = await range('g2-t', 'kkia-g2-t', 'g2-b', true);
  const p2 = await verse('g2-a', vA);
  const apresRejeu = (await relisLaLigne('g2-t')).data;
  const rC = await range('g2-t', 'kkia-g2-t', 'g2-c', true);
  const pose = (await db.query(`select coalesce(sum((x ->> 'amountXof')::numeric), 0)::int as k from public.invoices i, jsonb_array_elements(i.data -> 'payments') x where starts_with(x ->> 'id', 'kkia-g2-t')`)).rows[0].k;
  dit('P13 G2 : la porte rejouée après le rangement ne recrée pas la part ; l équipe ne range pas une séance déjà réglée (M1) ; 10 000 F reçus, 10 000 F posés',
    ['deja_reglee', 'pour_la_direction', true, 'deja_reglee', false, 'entree_introuvable', 10000],
    [p1.raison, rEq.raison, rDir.ok, p2.raison, 'aRapprocherDe' in apresRejeu, rC.raison, pose]);

  /* M2 (contre-relecture, S2b, jeton service_role comme a-ranger) : rangé,
     défait par la direction (0282), puis le surplus rangé sur la même pièce :
     avant, 2 000 F disparaissaient. */
  await insere('invoices', 'm2-b', piece('m2-b', 'c1', 6000, [{ id: 'm2-cash', amountXof: 2000, method: 'Espèces', date: '2026-12-15' }]).data);
  await insere('payments', 'm2-t', { id: 'm2-t', provider: 'kkiapay', status: 'success', amountXof: 10000, partnerId: 'reg-m2', clientId: 'c1', at: '2026-12-15T10:00:00.000Z',
    aRapprocher: 'piece_introuvable', aRapprocherXof: 10000, aRapprocherDe: { 'kkia-m2-t': { xof: 10000, raison: 'piece_introuvable', le: '2026-12-15T10:00:01.000Z' } } });
  await db.exec(`select set_config('request.jwt.claims', '{"role":"service_role"}', false);`);
  const m2a = await range('m2-t', 'kkia-m2-t', 'm2-b', true);
  await db.exec(`select set_config('request.jwt.claims', '', false);`);
  await db.exec(`select set_config('banc.direction', 'oui', false);`);
  const ret = (await q1(`select public.retire_le_versement('m2-b', 'kkia-m2-t-m2-b', 'mauvaise pièce') as r`)).r;
  await db.exec(`select set_config('banc.direction', '', false);`);
  await db.exec(`select set_config('request.jwt.claims', '{"role":"service_role"}', false);`);
  const m2b = await range('m2-t', 'kkia-m2-t-m2-b', 'm2-b', true);
  await db.exec(`select set_config('request.jwt.claims', '', false);`);
  const m2l = (await relisLaLigne('m2-t')).data;
  dit('P14 M2 : le surplus ne se range pas sur sa propre pièce ; les 6 000 F restent au registre', [true, 4000, 6000, true, 'meme_piece', 6000],
    [m2a.ok, Number(m2a.versementXof), Number(m2a.resteAuRegistreXof), ret?.ok, m2b.raison, Number(m2l.aRapprocherDe?.['kkia-m2-t-m2-b']?.xof)]);

  /* M2 : une clé dérivée déjà servie ne ressuscite pas (une autre part de la même transaction, sur la même pièce). */
  await db.query(`update public.payments set data = jsonb_set(data, '{aRapprocherDe,kkia-m2-t-autre}', '{"xof":500,"raison":"trop_percu"}'::jsonb) where id = 'm2-t'`);
  dit('P15 M2 : une clé dérivée qui a déjà servi ne sert pas deux fois', 'porte_deja_la_transaction', (await range('m2-t', 'kkia-m2-t-autre', 'm2-b', true)).raison);

  /* M2 : la pièce relue. Une garde (ici, un déclencheur qui jette le versement rangé) : tout s'annule, rien ne se perd. */
  await insere('invoices', 'm2-g', piece('m2-g', 'c1', 3000).data);
  await insere('payments', 'm2-u', { id: 'm2-u', provider: 'kkiapay', status: 'success', amountXof: 3000, clientId: 'c1', at: '2026-12-15T10:00:00.000Z',
    aRapprocher: 'sous_paye', aRapprocherXof: 3000, aRapprocherDe: { 'kkia-m2-u': { xof: 3000, raison: 'sous_paye' } } });
  await db.exec(`
    create function public.banc_jette() returns trigger language plpgsql as $$ begin
      if new.id = 'm2-g' then new.data := jsonb_set(new.data, '{payments}', '[]'::jsonb); end if; return new; end $$;
    create trigger banc_jette before update on public.invoices for each row execute function public.banc_jette();`);
  const m2g = await range('m2-u', 'kkia-m2-u', 'm2-g', false);
  await db.exec('drop trigger banc_jette on public.invoices;');
  dit('P16 M2 : le versement jeté par une garde, tout s annule : l entrée reste, la ligne n est pas marquée', ['versement_non_pose', 3000, false],
    [m2g.raison, Number((await relisLaLigne('m2-u')).data.aRapprocherDe?.['kkia-m2-u']?.xof), (await relisLaLigne('m2-u')).data.rangee === true]);

  /* S3 : le rendez-vous de la pièce porte déjà la transaction. */
  await db.query('insert into public.appointments (id, branch_id, data) values ($1, $2, $3)', ['s3-r', 'b1', { payments: [{ id: 'kkia-s3-t', amountXof: 3000 }] }]);
  await insere('invoices', 's3-b', piece('s3-b', 'c1', 10000, [], { apptId: 's3-r' }).data);
  await insere('payments', 's3-t', { id: 's3-t', provider: 'kkiapay', status: 'success', amountXof: 5000, clientId: 'c1', at: '2026-12-15T10:00:00.000Z',
    aRapprocher: 'trop_percu', aRapprocherXof: 2000, aRapprocherDe: { 'kkia-s3-t': { xof: 2000, raison: 'trop_percu' } } });
  dit('P17 la critique #6 regarde le rendez-vous de la pièce', 'porte_deja_la_transaction', (await range('s3-t', 'kkia-s3-t', 's3-b', true)).raison);

  /* Question 1 : un trop-perçu sur la pièce même, qui a grandi ; la direction seule, au plus le reste. */
  await insere('invoices', 'q1-a', piece('q1-a', 'c1', 12000, [{ id: 'kkia-q1-t', amountXof: 7000, method: 'KkiaPay', date: '2026-12-15' }]).data);
  await insere('payments', 'q1-t', { id: 'q1-t', provider: 'kkiapay', status: 'success', amountXof: 13000, clientId: 'c1', at: '2026-12-15T10:00:00.000Z',
    aRapprocher: 'trop_percu', aRapprocherXof: 6000, aRapprocherDe: { 'kkia-q1-t': { xof: 6000, raison: 'trop_percu', pieceId: 'q1-a' } } });
  const q1Eq = await range('q1-t', 'kkia-q1-t', 'q1-a', false);
  const q1Dir = await range('q1-t', 'kkia-q1-t', 'q1-a', true);
  const q1l = (await relisLaLigne('q1-t')).data;
  dit('P18 question 1 : l équipe non ; la direction pose le reste (5 000) sous la clé dérivée, 1 000 restent au registre',
    [false, true, 5000, 'kkia-q1-t-q1-a', 1000], [q1Eq.ok === true, q1Dir.ok, Number(q1Dir.versementXof), q1Dir.cle, Number(q1l.aRapprocherDe?.['kkia-q1-t-q1-a']?.xof)]);

  /* M5 : rendu, en avoir ; l'excédent MTN. */
  const tranche = async (reg: string, cle: string, direction: boolean, geste: Any) => (await q1('select public.tranche_la_part($1, $2, $3, $4) as r', [reg, cle, { par: direction ? 'Dir' : 'Equipe', direction }, geste])).r;
  await db.query(`insert into public.cashboxes (id, branch_id, data) values ('cb-esp', 'b1', '{"name":"Espèces"}'), ('cb-eur', 'b1', '{"name":"Euros","currency":"EUR"}')`);
  await insere('clients', 'c-fam', { id: 'c-fam', familyId: 'fam-1' });
  await insere('families', 'fam-1', { id: 'fam-1' });
  await insere('payments', 'm5-t', { id: 'm5-t', provider: 'kkiapay', status: 'success', amountXof: 4000, clientId: 'c-fam', partnerId: 'reg-m5', at: '2026-12-15T10:00:00.000Z',
    aRapprocher: 'piece_introuvable', aRapprocherXof: 4000, aRapprocherDe: { 'kkia-m5-t': { xof: 2500, raison: 'piece_introuvable' }, 'kkia-m5-t-x': { xof: 1500, raison: 'trop_percu' } } });
  const refus = [
    (await tranche('m5-t', 'kkia-m5-t', false, { geste: 'rendu', mot: 'rendu en espèces' })).raison,
    (await tranche('m5-t', 'kkia-m5-t', true, { geste: 'rendu', mot: 'ok' })).raison,
    (await tranche('m5-t', 'kkia-m5-t', true, { geste: 'rendu', mot: 'rendu en euros', depuis: 'Euros' })).raison,
    (await tranche('m5-t', 'kkia-m5-t', true, { geste: 'garde' })).raison,
  ];
  const avantRendu = (await q1('select count(*)::int as k from public.entrees_hors_activite')).k;
  const rendu = await tranche('m5-t', 'kkia-m5-t', true, { geste: 'rendu', mot: 'rendu en espèces', depuis: 'Espèces' });
  const mouv = (await db.query(`select data from public.entrees_hors_activite order by id`)).rows.map((r: Any) => [r.data.sens, r.data.cashbox, Number(r.data.amountXof)]);
  const avoir = await tranche('m5-t', 'kkia-m5-t-x', true, { geste: 'avoir' });
  const dep = (await db.query(`select data from public.credit_movements`)).rows.map((r: Any) => [r.data.kind, r.data.holderType, r.data.holderId, Number(r.data.amountXof), r.data.cashbox]);
  const m5l = (await relisLaLigne('m5-t')).data;
  dit('P19 M5 : l équipe, un mot court, une caisse en devise, un geste inconnu : refusés, rien d écrit', [['reserve_a_la_direction', 'mot_trop_court', 'caisse_inconnue', 'geste_inconnu'], 0],
    [refus, avantRendu]);
  dit('P20 M5 : rendu depuis les espèces : l entrée KkiaPay et la sortie des espèces, ensemble ; en avoir : un dépôt au compte de sa famille ; la ligne consommée et marquée',
    [true, [['entree', 'KkiaPay', 2500], ['sortie', 'Espèces', 2500]], true, [['depot', 'family', 'fam-1', 1500, 'KkiaPay']], false, 'rendu', 'avoir', ''],
    [rendu.ok, mouv, avoir.ok, dep, 'aRapprocherDe' in m5l, m5l.rangeDe?.['kkia-m5-t']?.geste, m5l.rangeDe?.['kkia-m5-t-x']?.geste, m5l.partnerId]);
  const vInc = await verse('m5-inconnue', { id: 'kkia-m5-t', montantXof: 2500, registre: 'm5-t' });
  dit('P21 G2 : la porte rejouée ne recrée pas une part rendue', [false, false], [vInc.ok, 'aRapprocherDe' in (await relisLaLigne('m5-t')).data]);

  const REF = 'aaaaaaaa-1111-4111-8111-1111111111a1';
  await db.query(`insert into public.collectes_mtn (reference, genre, origine, msisdn, montant_xof, reste_xof, frais_ajoutes_xof, etat, demande_par, rdv_id, piece_id, branch_id, a_rapprocher, rapprochee)
    values ($1, 'reglement', 'comptoir', '2290100000000', 10160, 10000, 160, 'recu', 'Banc', 'rdv-x', 'g2-b', 'b1', 'rien_pose', $2)`,
    [REF, { par: 'Dir', le: '2026-12-15T10:00:00Z', pieceId: 'g2-b', poseXof: 9000, merciXof: 0, ecartXof: 1000 }]);
  const ex = async (direction: boolean, geste: Any) => (await q1('select public.tranche_l_excedent_mtn($1, $2, $3) as r', [REF, { par: 'Dir', direction }, geste])).r;
  const exEq = await ex(false, { geste: 'avoir' });
  const exAv = await ex(true, { geste: 'avoir' });
  const exDeux = await ex(true, { geste: 'rendu', mot: 'rendu en espèces' });
  const depMtn = (await db.query(`select data from public.credit_movements where id = $1`, [`avoir-mtn-${REF}`])).rows.map((r: Any) => [r.data.holderType, r.data.holderId, Number(r.data.amountXof), r.data.cashbox]);
  dit('P22 M5 : l excédent MTN en avoir (la cliente de sa pièce, caisse MTN Collection), une fois ; l équipe non',
    ['reserve_a_la_direction', true, 'avoir', 'deja_tranche', [['client', 'c1', 1000, 'MTN Collection']]],
    [exEq.raison, exAv.ok, exAv.rapprochee?.excedent?.geste, exDeux.raison, depMtn]);

  /* LA CRITIQUE #6, LA CLÉ DU FOYER : le paiement d'un foyer a posé `kkia-T-<pièce>`
     sur la pièce (regler-la-seance) ; le trop-perçu de T ne s'y range pas une
     seconde fois. La ligne n'a pas de `rangeDe` : seule la critique #6 le voit. */
  await insere('invoices', 'c6-b', piece('c6-b', 'c1', 10000, [{ id: 'kkia-c6-t-c6-b', amountXof: 3000, method: 'KkiaPay', date: '2026-12-15' }]).data);
  await insere('payments', 'c6-t', { id: 'c6-t', provider: 'kkiapay', status: 'success', amountXof: 5000, clientId: 'c1', at: '2026-12-15T10:00:00.000Z',
    aRapprocher: 'trop_percu', aRapprocherXof: 2000, aRapprocherDe: { 'kkia-c6-t': { xof: 2000, raison: 'trop_percu' } } });
  dit('P24 la critique #6 voit la clé dérivée d un foyer déjà posée sur la pièce', ['porte_deja_la_transaction', 2000],
    [(await range('c6-t', 'kkia-c6-t', 'c6-b', true)).raison, Number((await relisLaLigne('c6-t')).data.aRapprocherDe?.['kkia-c6-t']?.xof)]);

  /* G2 : LA GARDE D'EMPREINTE. Une autre session a redéfini `range_au_registre` :
     0300 s'arrête avant toute écriture, et le dit. (P2 a vu le rejeu passer.) */
  await db.exec(`create or replace function public.range_au_registre(p_id text, p_cle text, p_xof numeric, p_raison text, p_detail jsonb default '{}'::jsonb)
    returns jsonb language plpgsql as $$ begin return jsonb_build_object('ok', true, 'autre', true); end $$;`);
  let garde = 'passée';
  try { await db.exec(lis('supabase/migrations/0300_le_soir_range.sql')); } catch (e) { garde = String((e as Error).message); }
  dit('P23 G2 : une range_au_registre redéfinie ailleurs arrête 0300 (ni 0266 ni 0300), et la sienne n est pas écrasée', [true, true],
    [/ni celle de 0266 ni celle de 0300/.test(garde), (await q1(`select public.range_au_registre('x', 'y', 0, null, null) as r`)).r?.autre === true]);
}

console.log(`RESULTAT ${JSON.stringify({ echecs, n })}`);
console.log(echecs ? `\n${echecs} echec(s) sur ${n}.` : `\nÀ ranger ce soir : tout tient (${n} controles).`);
process.exit(echecs ? 1 : 0);
