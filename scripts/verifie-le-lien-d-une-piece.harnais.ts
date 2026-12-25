/* LE LIEN « REGLER » D'UNE PIECE, EPROUVE — 17 decembre 2026.
   Les Portes du paiement, vague E (L03 : toute piece a son lien ; L02 : les
   relances le portent ; L06 : une seule adresse publique, jamais un domaine
   ecrit dans le depot).
   `node scripts/verifie-le-lien-d-une-piece.mjs` ; `--prouve` remet chaque faute.

     A. L'ADRESSE PUBLIQUE : l'origine lue (https seulement, jamais locale),
        l'adresse du reglement batie sur elle, la page du site qui la
        construit sur SA propre origine, Tap & Go sur le dossier du Trone ;
     B. LE CHOIX DU LIEN (critique #10) : la seule facture ouverte d'un
        rendez-vous garde le lien du rendez-vous, toute autre a le sien ;
     C. LE LIEN DU RENDEZ-VOUS GARDE (critique #8) et TAP & GO A COTE
        (critique #9) ; deux postes, deux jetons : la fusion garde les deux ;
     D. LA PORTE D'UNE PIECE : ce que la page recoit ;
     E. LE CABLAGE : le serveur seul tire un jeton de piece ; la page Regler
        lit la quatrieme porte et le registre ; les relances ; le Trone ;
        « Terminer la seance » n'envoie toujours rien (M08) ; les copies.
   Sortie ASCII. Aucun nom de cliente : des fiches inventees. */
import { readFileSync } from 'node:fs';
import {
  anciensDuLien, estUnePieceDeContrat, leLienDUnePiece, lienDuRdvPose, originePublique, reunisLesLiensDeReglement, tapgoLu, type PieceDuLien,
} from '../src/shared/lien-d-une-piece-pur';
import { adresseDuReglementDeLaFin, CHEMIN_DU_REGLEMENT_DE_LA_FIN } from '../src/shared/terminer-et-regler-pur';
import { pageDeLaPiece, referenceDuLien, type PieceLue } from '../src/shared/regler-la-seance-pur';
import { saitReglerLaPiece } from '../src/shared/regler-la-seance-serveur';
import { fusionneLesChamps } from '../src/shared/fusion-des-champs';
import { CHEMIN_TAPGO, lienTapGo, paiementTapGoDeLaPiece } from '../src/shared/mnd-pay-pur';
import { finLue } from '../src/apps/revelateur/billet-du-rdv-pur';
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
const compte = (texte: string, motif: string): number => texte.split(motif).length - 1;

/* Une origine d'essai : un domaine reserve aux exemples (RFC 2606), jamais celui de la Maison. */
const ORIGINE = 'https://exemple.test';
const J1 = 'k7m2p9q4x8z3wa';
const J2 = 'abcdefghjkmnpq';
const J3 = '23456789abcdef';

/* ── A. L'ADRESSE PUBLIQUE ─────────────────────────────────────────────── */
dit('A1', 'l origine lue : https, sans barre finale, en minuscules ; le port garde',
  ['https://exemple.test', 'https://exemple.test', 'https://exemple.test:8443'],
  [originePublique('https://exemple.test'), originePublique(' HTTPS://Exemple.test/ '), originePublique('https://exemple.test:8443')]);
dit('A2', 'jamais une adresse locale, jamais http, jamais un chemin, jamais rien',
  [null, null, null, null, null, null, null],
  [originePublique('http://exemple.test'), originePublique('https://localhost:5173'), originePublique('https://127.0.0.1'), originePublique('https://192.168.1.4'),
    originePublique('https://exemple.test/trone/'), originePublique(''), originePublique(undefined)]);
dit('A3', 'l adresse du reglement : <origine>/trone/payer.html?tg=r-<jeton>, sans aucun domaine ecrit',
  [`${ORIGINE}/trone/payer.html?tg=r-${J1}`, '/trone/payer.html?tg=r-'], [adresseDuReglementDeLaFin(J1, ORIGINE), CHEMIN_DU_REGLEMENT_DE_LA_FIN]);
dit('A4', 'la page du site batit l adresse sur SA propre origine, depuis le jeton rendu',
  { etat: 'a-regler', adresse: `${ORIGINE}/trone/payer.html?tg=r-${J1}` },
  finLue({ ok: true, etat: 'a-regler', jeton: J1, adresse: `https://ailleurs.test/trone/payer.html?tg=r-${J1}` }, 200, ORIGINE));
dit('A5', 'sans jeton, une adresse rendue n est crue que sur la meme origine ; une autre : panne',
  [{ etat: 'a-regler', adresse: `${ORIGINE}/trone/payer.html?tg=r-${J1}` }, { etat: 'panne' }, { etat: 'panne' }, { etat: 'panne' }],
  [finLue({ ok: true, etat: 'a-regler', adresse: `${ORIGINE}/trone/payer.html?tg=r-${J1}` }, 200, ORIGINE),
    finLue({ ok: true, etat: 'a-regler', adresse: `https://ailleurs.test/trone/payer.html?tg=r-${J1}` }, 200, ORIGINE),
    finLue({ ok: true, etat: 'a-regler', adresse: `${ORIGINE}/trone/payer.html?tg=r-${J1}x` }, 200, ORIGINE),
    finLue({ ok: true, etat: 'a-regler' }, 200, ORIGINE)]);
dit('A6', 'les autres reponses du site ne changent pas : fermee, trop, panne',
  [{ etat: 'ferme', raison: 'trop-tot' }, { etat: 'trop' }, { etat: 'panne' }],
  [finLue({ ok: true, etat: 'trop-tot' }, 200, ORIGINE), finLue({ error: 'trop' }, 429, ORIGINE), finLue(null, 500, ORIGINE)]);
const reglages = { tapgo: { code: '51166' } } as Parameters<typeof paiementTapGoDeLaPiece>[1];
const tg = paiementTapGoDeLaPiece(10000, reglages, `${ORIGINE}/trone/`);
dit('A7', 'Tap & Go se lie au dossier du Trone recu en parametre, jamais a un domaine ecrit ; sans dossier, le chemin seul',
  [`${ORIGINE}/trone/payer.html?tg=`, 'payer.html?tg=', true, true],
  [lienTapGo(`${ORIGINE}/trone/`), CHEMIN_TAPGO, !!tg && tg.qr.startsWith(`${ORIGINE}/trone/payer.html?tg=51166-`), (paiementTapGoDeLaPiece(10000, reglages)?.qr ?? '').startsWith('payer.html?tg=51166-')]);

/* ── B. LE CHOIX DU LIEN (critique #10) ────────────────────────────────── */
const piece = (id: string, o: Partial<PieceDuLien> = {}): PieceDuLien => ({
  id, kind: 'facture', status: 'envoyée', date: '2026-12-12', lines: [{ qty: 1, unitXof: 20000 }], payments: [], ...o,
});
const rdv = { id: 'rdv-1', status: 'honoré' };
dit('B1', 'la seule facture ouverte de son rendez-vous vivant : le lien du rendez-vous',
  { genre: 'rdv', rdvId: 'rdv-1', resteXof: 20000 }, leLienDUnePiece({ piece: piece('f1', { apptId: 'rdv-1' }), piecesDuRdv: [piece('f1', { apptId: 'rdv-1' })], rdv }));
dit('B2', 'une seconde facture ouverte du meme rendez-vous : chacune son lien (jamais la page d une autre)',
  [{ genre: 'piece', resteXof: 20000 }, { genre: 'piece', resteXof: 5000 }],
  [leLienDUnePiece({ piece: piece('f1', { apptId: 'rdv-1' }), piecesDuRdv: [piece('f1', { apptId: 'rdv-1' }), piece('f2', { apptId: 'rdv-1', lines: [{ qty: 1, unitXof: 5000 }] })], rdv }),
    leLienDUnePiece({ piece: piece('f2', { apptId: 'rdv-1', lines: [{ qty: 1, unitXof: 5000 }] }), piecesDuRdv: [piece('f1', { apptId: 'rdv-1' }), piece('f2', { apptId: 'rdv-1', lines: [{ qty: 1, unitXof: 5000 }] })], rdv })]);
dit('B3', 'une soeur soldee, annulee, ou un devis ne compte pas : le lien du rendez-vous reste',
  { genre: 'rdv', rdvId: 'rdv-1', resteXof: 20000 },
  leLienDUnePiece({ piece: piece('f1', { apptId: 'rdv-1' }), rdv, piecesDuRdv: [
    piece('f2', { apptId: 'rdv-1', payments: [{ amountXof: 20000 }] }), piece('f3', { apptId: 'rdv-1', status: 'annulée' }), piece('d1', { apptId: 'rdv-1', kind: 'devis' })] }));
dit('B4', 'sans rendez-vous, un rendez-vous annule, introuvable, ou un autre : son lien a elle',
  [{ genre: 'piece', resteXof: 20000 }, { genre: 'piece', resteXof: 20000 }, { genre: 'piece', resteXof: 20000 }, { genre: 'piece', resteXof: 20000 }],
  [leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null }),
    leLienDUnePiece({ piece: piece('f1', { apptId: 'rdv-1' }), piecesDuRdv: [], rdv: { id: 'rdv-1', status: 'annulé' } }),
    leLienDUnePiece({ piece: piece('f1', { apptId: 'rdv-1' }), piecesDuRdv: [], rdv: null }),
    leLienDUnePiece({ piece: piece('f1', { apptId: 'rdv-1' }), piecesDuRdv: [], rdv: { id: 'rdv-2' } })]);
dit('B5', 'rien pour une piece introuvable, un devis, une annulee, une soldee',
  [{ genre: 'aucun', raison: 'introuvable' }, { genre: 'aucun', raison: 'pas-une-facture' }, { genre: 'aucun', raison: 'annulee' }, { genre: 'aucun', raison: 'reglee' }],
  [leLienDUnePiece({ piece: null, piecesDuRdv: [], rdv: null }), leLienDUnePiece({ piece: piece('d1', { kind: 'devis' }), piecesDuRdv: [], rdv: null }),
    leLienDUnePiece({ piece: piece('f1', { status: 'annulée' }), piecesDuRdv: [], rdv: null }), leLienDUnePiece({ piece: piece('f1', { payments: [{ amountXof: 20000 }] }), piecesDuRdv: [], rdv: null })]);
/* LA CONTRE-RELECTURE DU 18 DÉCEMBRE : la pièce d'un contrat (G1) et une branche hors XOF (m9) n'ont pas de lien « Régler ». */
dit('B6', 'la piece d un contrat (un contrat la nomme, ou elle nomme le sien) : « formule », meme seule facture de son rendez-vous',
  [{ genre: 'aucun', raison: 'formule' }, { genre: 'aucun', raison: 'formule' }, { genre: 'aucun', raison: 'formule' }],
  [leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null, contrat: true }),
    leLienDUnePiece({ piece: piece('f1', { subId: 'sub-1' }), piecesDuRdv: [], rdv: null }),
    leLienDUnePiece({ piece: piece('f1', { apptId: 'rdv-1' }), piecesDuRdv: [piece('f1', { apptId: 'rdv-1' })], rdv, contrat: true })]);
dit('B7', 'une branche hors XOF : « devise » ; XOF (quelle que soit sa casse), une devise non dite : le lien comme avant',
  [{ genre: 'aucun', raison: 'devise' }, { genre: 'aucun', raison: 'devise' }, { genre: 'piece', resteXof: 20000 }, { genre: 'piece', resteXof: 20000 }, { genre: 'piece', resteXof: 20000 }, { genre: 'piece', resteXof: 20000 }],
  [leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null, devise: 'EUR' }), leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null, devise: 'usd' }),
    leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null, devise: 'XOF' }), leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null, devise: ' xof ' }),
    leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null, devise: '' }),
    leLienDUnePiece({ piece: piece('f1'), piecesDuRdv: [], rdv: null, contrat: false, devise: null })]);
dit('B8', 'le repli du Trone : une piece de contrat se reconnait a son subId ou a une abonnee qui la nomme ; une autre, non',
  [true, true, false, false],
  [estUnePieceDeContrat({ id: 'f1', subId: 'sub-1' }, []), estUnePieceDeContrat({ id: 'f1' }, [{ invoiceId: 'f9' }, { invoiceId: 'f1' }]),
    estUnePieceDeContrat({ id: 'f1' }, [{ invoiceId: 'f9' }, null, {}]), estUnePieceDeContrat(null, [{ invoiceId: 'f1' }])]);

/* ── C. LE LIEN DU RENDEZ-VOUS GARDE, TAP & GO A COTE, DEUX POSTES ─────── */
const T = { resteXof: 20000, parametre: '51166-20320', totalXof: 20320 };
dit('C1', 'Tap & Go se lit : reste positif, total au moins le reste, parametre « code-total » ; le reste refuse',
  [T, null, null, null, null],
  [tapgoLu(T), tapgoLu({ ...T, parametre: '51166-20000' }), tapgoLu({ ...T, resteXof: 0 }), tapgoLu({ ...T, totalXof: 100, parametre: '51166-100' }), tapgoLu('51166-20320')]);
const le = '2026-12-17T09:00:00.000Z';
dit('C2', 'un lien de rendez-vous qui a son jeton le garde (rien a ecrire) ; sans jeton, le neuf',
  [null, { jeton: J2, creeLe: le }],
  [lienDuRdvPose({ jeton: J1, envoyeLe: le }, { jetonNeuf: J2, le }), lienDuRdvPose(undefined, { jetonNeuf: J2, le })]);
dit('C3', 'Tap & Go se note quand on le donne ; le jeton, l envoi et les anciens restent ; un appel sans Tap & Go ne l efface jamais',
  [{ jeton: J1, envoyeLe: le, anciens: [J3], tapgo: T }, null],
  [lienDuRdvPose({ jeton: J1, envoyeLe: le, anciens: [J3] }, { jetonNeuf: J2, le, tapgo: T }), lienDuRdvPose({ jeton: J1, tapgo: T }, { jetonNeuf: J2, le, tapgo: null })]);
dit('C4', 'les anciens : des jetons lisibles, jamais le vivant, sans doublon, huit au plus',
  [[J2, J3], 8],
  [anciensDuLien({ jeton: J1, anciens: [J2, J1, 'pas-un-jeton', J2, J3] }), anciensDuLien({ jeton: J1, anciens: Array.from({ length: 12 }, (_, i) => `${'abcdefghjkmn'[i]}pqrstuvwxyz23`) }).length]);
dit('C5', 'deux postes, deux jetons : le gagnant garde le sien, celui du perdant (et ses anciens) entre dans anciens ; egaux : rien',
  [{ jeton: J1, envoyeLe: le, anciens: [J3, J2] }, { jeton: J1 }],
  [reunisLesLiensDeReglement({ jeton: J1, envoyeLe: le }, { jeton: J2, anciens: [J3] }), reunisLesLiensDeReglement({ jeton: J1 }, { jeton: J1, envoyeLe: le })]);
{
  const base = { status: 'confirmé' };
  const notre = { status: 'confirmé', lienDeReglement: { jeton: J2, creeLe: le } };
  const leur = { status: 'confirmé', lienDeReglement: { jeton: J1, creeLe: le, envoyeLe: le } };
  const f = fusionneLesChamps(base, notre, leur, true, 'appointments');
  const g = fusionneLesChamps(base, notre, leur, false, 'appointments');
  const h = fusionneLesChamps(base, notre, leur, true, 'clients');
  dit('C6', 'la synchronisation : deux jetons sur le meme rendez-vous, le perdant entre dans anciens des deux cotes, rien en conflit ; ailleurs, la regle du champ',
    [{ jeton: J1, creeLe: le, envoyeLe: le, anciens: [J2] }, [], { jeton: J2, creeLe: le, anciens: [J1] }, { jeton: J1, creeLe: le, envoyeLe: le }, ['lienDeReglement']],
    [(f.ligne as typeof leur).lienDeReglement, f.perdus, (g.ligne as typeof notre).lienDeReglement, (h.ligne as typeof leur).lienDeReglement, h.perdus]);
}

/* ── D. LA PORTE D'UNE PIECE ───────────────────────────────────────────── */
const maintenant = new Date('2026-12-17T10:00:00.000Z');
const pl = (o: Partial<PieceLue> = {}): PieceLue => ({ id: 'f9', kind: 'facture', status: 'envoyée', date: '2026-12-12', clientName: 'Essai Banc', lines: [{ label: 'Soin', qty: 1, unitXof: 20000 }], payments: [], ...o });
const page = pageDeLaPiece({ piece: pl(), lien: { jeton: J1, tapgo: T }, prenom: 'Essai', branchId: 'b1', maintenant });
dit('D1', 'la page d une piece : porte « piece », sa facture, son reste, son merci, sa reference reg-lien-, Tap & Go au meme reste',
  { etat: 'a-regler', porte: 'piece', prenom: 'Essai', maitre: '', jour: '2026-12-12', totalXof: 20000, recuXof: 0, resteXof: 20000, pourboire: true, reference: `reg-lien-${J1}`, branchId: 'b1', tapgo: { parametre: T.parametre, totalXof: T.totalXof } },
  { etat: page.etat, porte: page.porte, prenom: page.prenom, maitre: page.maitre, jour: page.jour, totalXof: page.totalXof, recuXof: page.recuXof, resteXof: page.resteXof, pourboire: page.pourboire, reference: page.reference, branchId: page.branchId, tapgo: page.tapgo });
dit('D2', 'le reste a bouge : plus de Tap & Go (son montant serait faux) ; la reference, elle, reste',
  [undefined, 15000, `reg-lien-${J1}`],
  (() => { const p = pageDeLaPiece({ piece: pl({ payments: [{ id: 'v1', amountXof: 5000 }] }), lien: { jeton: J1, tapgo: T }, maintenant }); return [p.tapgo, p.resteXof, referenceDuLien(J1)]; })());
dit('D3', 'les etats : introuvable, annulee, reglee ; jamais de Tap & Go hors « a regler »',
  [['introuvable', undefined], ['annule', undefined], ['reglee', undefined]],
  [null, pl({ status: 'annulée' }), pl({ payments: [{ id: 'v1', amountXof: 20000 }] })].map((p) => { const x = pageDeLaPiece({ piece: p, lien: { jeton: J1, tapgo: T }, maintenant }); return [x.etat, x.tapgo]; }));
const marque = { fraisOfferts: { par: 'Direction', le, sceau: 'sceau-essai' } };
/* m2 (contre-relecture du 18 décembre) : pas de frais offerts sur la porte d'une pièce, même une marque scellée tendue. */
const avecUneMarque = (o: Parameters<typeof pageDeLaPiece>[0]) => ({ ...o, rdvDesFrais: marque, fraisScelles: true }) as Parameters<typeof pageDeLaPiece>[0];
dit('D4', 'jamais de frais MTN offerts sur la porte d une piece (m2), meme une marque scellee de son rendez-vous tendue',
  [false, false],
  [Object.hasOwn(pageDeLaPiece(avecUneMarque({ piece: pl(), lien: { jeton: J1 }, maintenant })), 'fraisMtnOfferts'),
    Object.hasOwn(pageDeLaPiece(avecUneMarque({ piece: pl({ payments: [{ id: 'v1', amountXof: 5000 }] }), lien: { jeton: J1, tapgo: T }, maintenant })), 'fraisMtnOfferts')]);
dit('D5', 'le Trone ne demande le lien d une piece qu a une fonction qui sait la porte (2026-12-17-a et apres)',
  [false, true, true], [saitReglerLaPiece('2026-12-16-b'), saitReglerLaPiece('2026-12-17-a'), saitReglerLaPiece('2027-01-02-a')]);

/* ── E. LE CABLAGE ─────────────────────────────────────────────────────── */
const TER = lis('supabase/functions/terminer-et-regler/index.ts');
const REG = lis('supabase/functions/regler-la-seance/index.ts');
const REL = lis('supabase/functions/relances-factures/index.ts');
const KKW = lis('supabase/functions/kkiapay-webhook/index.ts');
const FAC = lis('src/apps/trone/routes/vente/Factures.tsx');
const ENV = lis('src/apps/trone/routes/vente/envoi-de-la-piece.ts');
const APP = lis('src/apps/regler/App.tsx');
const SRV = lis('src/shared/regler-la-seance.ts');
const FUS = lis('src/shared/fusion-des-champs.ts');
const GES = lis('src/apps/trone/routes/clients/GestesDuRendezVous.tsx');
const CAR = lis('src/apps/trone/routes/clients/Carnet.tsx');
const MRV = lis('src/apps/revelateur/ilots/MonRendezVous.tsx');
const TGW = lis('src/shared/tapgo-whatsapp.ts');

dit('E1', 'les versions : terminer-et-regler a 2026-12-22-a, regler-la-seance a 2026-12-25-a, relances-factures a 2026-12-18-b (apres la 2026-12-18-a du tronc, gardee dans son historique)',
  [true, true, true], [/const VERSION = '2026-12-22-a · /.test(TER), /const VERSION = '2026-12-25-a';/.test(REG), /const VERSION = '2026-12-18-b · [^']* ; 2026-12-18-a · /.test(REL)]);
dit('E2', 'un seul endroit tire le jeton d une piece : l action lien de terminer-et-regler (critique #8) ; ni la page, ni les relances, ni le Trone n ecrivent la table',
  [1, 0, 0, 0, 0, true],
  [compte(TER, ".from('liens_de_reglement').insert("), compte(REG, ".from('liens_de_reglement').insert("), compte(REL, ".from('liens_de_reglement').insert("), compte(FAC + ENV + SRV, 'liens_de_reglement'),
    compte(REL, ".from('liens_de_reglement').update("), /if \(b\.action === 'lien'\) return await lienDUnePiece\(req, b\);/.test(TER)]);
dit('E3', 'l action lien : la cle de service ou un compte de l equipe, un frein par compte ; la regle partagee choisit, le contrat et la devise lus (G1, m9) ; Tap & Go au seul reste qu il compose ; la branche par || (m10)',
  [true, true, true, true, true, true],
  [/if \(!parLeService\(req\)\) \{\n\s+const uid = await compteDeLaRequete\(req\);/.test(TER), /permis\(`equipe-\$\{uid\}`, 'fin-lien', 120\)/.test(TER),
    /const choix = leLienDUnePiece\(\{ piece, piecesDuRdv, rdv: [^\n]*, contrat, devise \}\);/.test(TER), /const tapgo = tapgoDemande && tapgoDemande\.resteXof === choix\.resteXof \? tapgoDemande : null;/.test(TER),
    /const \[contrat, devise\] = piece \? await Promise\.all\(\[unContratPorteLaPiece\(pieceId\), laDeviseDeLaBranche\(brancheDeLaPiece\)\]\) : \[false, 'XOF'\];/.test(TER)
      && /\.from\('subscribers'\)\.select\('id'\)\.eq\('data->>invoiceId', pieceId\)\.limit\(1\);/.test(TER),
    /const brancheDeLaPiece = String\(pl\?\.branch_id \|\| piece\?\.branchId \|\| ''\);/.test(TER) && /branch_id: brancheDeLaPiece \|\| null,/.test(TER)]);
/* Le lien du billet (/rdv/, bloc ⟨lien-du-rdv⟩ partage par trois fonctions) garde son adresse ecrite : hors de cette vague, dit au rapport. */
dit('E4', 'une seule adresse publique : le secret MND_ADRESSE_PUBLIQUE seul (m1 : jamais l origine de la requete), sinon rien (la reponse n a pas d adresse, le controle le dit) ; aucune autre adresse ecrite',
  [true, false, true, 0, true],
  [/const adressePubliqueDuSecret = \(\): string \| null => originePublique\(Deno\.env\.get\('MND_ADRESSE_PUBLIQUE'\)\);/.test(TER),
    /origineDeLaRequete|headers\.get\('Origin'\)/i.test(TER.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/[^\n]*$/gm, '')),
    /\(origine && estUnJetonDeLaFin\(jeton\) \? \{ adresse: adresseDuReglementDeLaFin\(jeton, origine\) \} : \{\}\)/.test(TER) && /const origine = adressePubliqueDuSecret\(\);/.test(TER),
    (TER + REG + REL).split('\n').filter((l) => /https:\/\/[a-z0-9-]+\.[a-z]{2,}/i.test(l) && !/^export const URL_D(U_RDV|E_L_AGENDA) = /.test(l) && !/esm\.sh|deno\.land|graph\.facebook\.com|api\.kkiapay|kkiapay\.me|fedapay\.com|api\.groq|api\.openai|api\.anthropic|supabase\.co|googleapis|jsr\.io|exemple\.test/.test(l)).length,
    /secrets: \{ service: !!SERVICE_KEY, liens: !!SECRET_DES_LIENS, adressePublique: !!adressePubliqueDuSecret\(\) \}/.test(TER)]);
dit('E5', 'la page Regler : la quatrieme porte apres le foyer ; un jeton d avant mene au vivant ; la releve connait reg-lien- ; la table absente ne fait rien tomber',
  [true, true, true, true, true],
  [/const lienDUnePiece = await leLienDuJeton\(jeton\);\n\s+if \(lienDUnePiece\) return await lireLaPiece\(/.test(REG),
    /\.eq\('porte', 'piece'\)\.is\('remplace_par', null\)\.contains\('anciens', \[jeton\]\)/.test(REG),
    /\.filter\('data->lienDeReglement->anciens', 'cs', JSON\.stringify\(\[jeton\]\)\)/.test(REG),
    /else if \(l\.genre === 'lien'\)/.test(REG), /const sansLaTableDesLiens = /.test(REG)]);
dit('E6', 'le paiement d une piece : au registre sous reg-lien- (le jeton DEMANDE, M6), pose par verse_sur_la_piece avec son merci, jamais une transaction d ailleurs ; le webhook n a rien appris (il enregistre, la page pose)',
  [true, true, true, false],
  [/partnerId: reference, clientId: pieceLigne\?\.data\?\.clientId \|\| undefined, pieceId: lien\.cible,/.test(REG), /const pose = await verseSurLaPiece\(lien\.cible, \{/.test(REG),
    /pieceId: lien\.cible,[\s\S]{0,400}?if \(!references\.has\(String\(inscrit\?\.data\?\.partnerId \?\? ''\)\)\) return \{ ok: false, erreur: 'transaction_deja_utilisee', status: 409 \};/.test(REG), KKW.includes('liens_de_reglement')]);
/* LA CONTRE-RELECTURE DU 18 DÉCEMBRE, dans la porte (le jeu réel est au banc de la relève, F11i à F11k). */
{
  const app = (() => { const i = REG.indexOf('async function appliquerALaPiece('); return i < 0 ? '' : REG.slice(i, REG.indexOf('\n}\n', i)); })();
  dit('E6b', 'la porte d une piece : la piece d un contrat n est jamais posee (rangee « contrat », 409, avant verse_sur_la_piece) ; son rendez-vous vivant suit (M3, trois chemins) ; la chaine entiere du lien lue (M6) ; la branche par || (m10)',
    [true, true, 3, true, true, true],
    [/if \(await unContratPorteLaPiece\(pieceLigne\)\) \{\n\s+await rangeAuRegistre\(t\.id, `\$\{PREFIXE_DU_VERSEMENT\}\$\{t\.id\}`, t\.amountXof, 'contrat', /.test(app)
      && app.indexOf('unContratPorteLaPiece(pieceLigne)') < app.indexOf('verseSurLaPiece(lien.cible'),
      /return \{ ok: false, erreur: 'contrat', status: 409 \};/.test(app), compte(app, 'await suisLeRdvDeLaPiece('),
      /\.in\('data->>partnerId', lesReferencesDuLien\(lien\)\)/.test(REG) && /paiementEnVerification\(lesReferencesDuLien\(lien\), /.test(REG),
      /const reference = referenceDemandee \?\? referenceDuLien\(estUnJeton\(lien\.demande \?\? ''\) \? String\(lien\.demande\) : lien\.jeton\);/.test(app),
      /const branche = lien\.branch_id \|\| pieceLigne\?\.branch_id \|\| null;/.test(app)]);
}
dit('E7', 'les relances : le modele du lien nomme par WA_TEMPLATE_RELANCE_REGLER, une facture seule hors formule, le bouton r-<jeton> ; sans lien, l ancien bouton',
  [true, true, true, true, true],
  [/const MODELE_REGLER = \(Deno\.env\.get\('WA_TEMPLATE_RELANCE_REGLER'\) \?\? ''\)\.trim\(\);/.test(REL),
    /if \(reglerPossible && e\.forme === 'seule' && !e\.membres && !e\.subId\) \{/.test(REL), /const parametre = jetonDuLien \? `r-\$\{jetonDuLien\}` : parametreTapGo;/.test(REL),
    /const modele = auPoint \? MODELE_POINT : jetonDuLien \? MODELE_REGLER : MODELE;/.test(REL), /if \(!jetonDuLien && !tapgoOuvert\) \{ saute\('sans-lien'\); return false; \}/.test(REL)]);
/* M2 (contre-relecture du 18 décembre) : le jeu réel est au banc des relances (section 3). */
dit('E7b', 'les relances : reg-<rdv> ne compte que pour la seule facture vivante du rendez-vous en base ; la piece nommee par la ligne fait foi ; une ligne posee sur une soeur ne compte pas',
  [true, true, true],
  [/if \(vivantes\.length === 1 && lesPieces\.has\(vivantes\[0\]\.id\)\) pieceDeLaReference\.set\(`reg-\$\{rdvId\}`, vivantes\[0\]\.id\);/.test(REL)
      && /\.from\('invoices'\)\.select\('id, data'\)\.in\('data->>apptId', rdvsEnLice\.slice\(i, i \+ 200\)\)/.test(REL),
    /const f = lesPieces\.get\(nommee \|\| \(pieceDeLaReference\.get\(String\(l\.data\?\.partnerId \?\? ''\)\) \?\? ''\)\);/.test(REL),
    /if \(\(facturesDuRdv\.get\(String\(f\.apptId \?\? ''\)\) \?\? \[\]\)\.some\(\(s\) => s\.id !== f\.id && \(s\.payments \?\? \[\]\)\.some\(posee\)\)\) continue;/.test(REL)]);
dit('E8', 'le Trone : Factures et l envoi de la piece demandent le lien au serveur (Tap & Go note des deux cotes, m3), la fonction qui sait d abord ; le repli d avant suit la meme regle (critique #10), contrat compris (G1)',
  [true, true, true, true, true],
  [/const parLaPiece = saitReglerLaPiece\(versionDeRegler\);/.test(FAC) && /await demandeLeLienDUnePiece\(selected\.id, tapgoDuLien \?\? null\)/.test(FAC),
    /if \(saitReglerLaPiece\(version\)\) \{\n\s+const s = await demandeLeLienDUnePiece\(p\.piece\.id, tapgoDuLien \?\? null\);/.test(ENV),
    /const choix = leLienDUnePiece\(\{\n\s+piece: selected, piecesDuRdv: invoicesStore\.get\(\)\.filter\(\(i\) => i\.apptId === selected\.apptId\), rdv,\n\s+contrat: estUnePieceDeContrat\(selected, subscribersStore\.get\(\)\),\n\s+\}\);/.test(FAC),
    /const choix = leLienDUnePiece\(\{\n\s+piece: p\.piece, piecesDuRdv: invoicesStore\.get\(\)\.filter\(\(i\) => i\.apptId === p\.piece\.apptId\), rdv,\n\s+contrat: estUnePieceDeContrat\(p\.piece, subscribersStore\.get\(\)\),\n\s+\}\);/.test(ENV),
    /const tapgoDuLien = tg \? \{ resteXof: reste, parametre: parametreTapGo\(tg\.totalXof, reglages\), totalXof: tg\.totalXof \} : undefined;/.test(FAC)
      && /poseLeLienDeReglement\(choix\.rdvId, tapgoDuLien\)/.test(FAC)]);
dit('E8b', 'le Trone : soldee ou annulee au serveur, l envoi de la facture ne part pas et le dit (M5) ; introuvable garde le repli (le geste unique du Carnet) ; formule et devise gardent Tap & Go ; le reste du serveur dans le message (m5)',
  [true, true, true, true],
  [/if \(s && \(s\.etat === 'reglee' \|\| s\.etat === 'annulee'\)\) \{\n\s+toast\(s\.etat === 'reglee'\n\s+\? `Facture \$\{p\.piece\.number\} déjà réglée au serveur : rien n’est parti\.`\n\s+: `Facture \$\{p\.piece\.number\} annulée au serveur : rien n’est parti\.`\);\n\s+return;\n\s+\}/.test(ENV),
    /horsDuLien = !!s && \(s\.etat === 'formule' \|\| s\.etat === 'devise'\);/.test(ENV) && /if \(!jeton && !horsDuLien && p\.piece\.apptId && saitRegler\(version\)\) \{/.test(ENV)
      && /horsDuLien = !!s && \(s\.etat === 'formule' \|\| s\.etat === 'devise'\);/.test(FAC) && /if \(parLeRdv && !horsDuLien\) \{/.test(FAC),
    /if \(typeof s\.resteXof === 'number' && s\.resteXof > 0\) resteDuLien = s\.resteXof;/.test(ENV) && /resteDit: s\.resteXof \?\? reste/.test(FAC),
    !/s\.etat === 'introuvable'/.test(ENV)]);
dit('E8c', 'le Trone : la demande du lien attend huit secondes au plus (m4), puis le repli ; « formule » et « devise » se lisent',
  [true, true, true],
  [/export const DELAI_DE_LA_DEMANDE_DU_LIEN_MS = 8000;/.test(SRV) && /const reponse = await Promise\.race\(\[appel, tropTard\]\);\n\s+if \(!reponse\) return null;/.test(SRV),
    /minuterie = setTimeout\(\(\) => ok\(null\), DELAI_DE_LA_DEMANDE_DU_LIEN_MS\);/.test(SRV) && /\} finally \{\n\s+if \(minuterie !== undefined\) clearTimeout\(minuterie\);/.test(SRV),
    /r\.etat === 'reglee' \|\| r\.etat === 'formule' \|\| r\.etat === 'devise'\) return \{ etat: r\.etat \};/.test(SRV)]);
dit('E9', '« Terminer la seance » n envoie toujours rien (M08) : ni le geste du rendez-vous ni le Carnet ne demandent un lien',
  [0, 0], [compte(GES, 'demandeLeLienDUnePiece') + compte(GES, 'poseLeLienDeReglement'), compte(CAR, 'demandeLeLienDUnePiece')]);
dit('E10', 'la page Regler d une piece : ni Gamme, ni MTN direct, ni FedaPay, ni regler a deux, ni sceau au Trone, ni etoiles ; Tap & Go a cote, a son montant',
  [true, true, true, true, true, true],
  [APP.includes("const simple = !!p.sansPiece || !!p.tetes || p.porte === 'piece';"), APP.includes('!ecran.page.parInvitee && !ecran.page.porte && !auTpe();'),
    APP.includes('if (!p.tetes && !p.sansPiece && !p.porte) {'), APP.includes("const etape = auTpe() || ecran.page.porte ? 'merci'"),
    APP.includes('href={`payer.html?tg=${encodeURIComponent(p.tapgo.parametre)}`}'), APP.includes('{!p.parInvitee && !auTpe() && !p.porte && (')]);
dit('E10b', 'la page Regler d une piece : Tap & Go seulement page posee, rails ouverts, ni MTN ni FedaPay en cours (M1) ; pendant la verification, la phrase des rails fermes a sa place',
  [true, true],
  [APP.includes("{p.porte === 'piece' && p.tapgo && !auTpe() && (ecran.k === 'page' && !railsFermes && !mtnOccupe && retourFp === null\n              ? ("),
    APP.includes(': railsFermes ? <p className="rg-doux rg-petit rg-centre">{railsFermesDit}</p> : null)}')]);
dit('E11', 'la fusion connait les deux jetons ; le site batit l adresse sur sa propre origine ; Tap & Go sur WhatsApp suit le dossier du Trone',
  [true, true, true],
  [FUS.includes("table === 'appointments' && k === 'lienDeReglement'"), compte(MRV, 'statut, window.location.origin)') === 2, TGW.includes('lienTapGo(dossierDuTrone())')]);
dit('E12', 'les copies du serveur sont a jour (le bloc lien-d-une-piece dans terminer-et-regler)', [],
  ecartsDesCopies(process.cwd()).filter((e: string) => e.includes('lien-d-une-piece') || e.includes('terminer-et-regler/index.ts')));
dit('E13', 'le bloc du lien recopie a l identique dans terminer-et-regler', true,
  (() => {
    const src = lis('src/shared/lien-d-une-piece-pur.ts');
    const b = (t: string) => { const i = t.indexOf('/* ⟨lien-d-une-piece⟩ */'); const k = t.indexOf('/* ⟨/lien-d-une-piece⟩ */'); return i >= 0 && k > i ? t.slice(i, k) : ''; };
    return b(src).length > 2000 && b(src) === b(TER);
  })());

console.log(ko ? `\n${ko} echec(s) sur ${vus}.` : `\nTout tient (${vus} controles).`);
