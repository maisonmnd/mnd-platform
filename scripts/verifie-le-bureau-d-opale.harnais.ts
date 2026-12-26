/* LE BUREAU D'OPALE, ÉPROUVÉ — 25 décembre 2026 (mission « Opale, pilotage
   autonome des encaissements », phases C et F). Les sept états d'un dossier,
   les sept boîtes, les gestes sûrs, ce qui attend la direction, le rapport du
   soir, la relecture avant d'écrire. Aucun nom de cliente : des identifiants. */
import {
  questionsAPoser, FENETRE_DE_LA_QUESTION_JOURS, QUESTIONS_PAR_PERSONNE_ET_PASSAGE,
  BOITES, HORIZON_PAR_DEFAUT_JOURS, RATTRAPAGE_DU_RECU_PAR_DEFAUT_JOURS, PLAFOND_DE_REMISE_PCT,
  comptesDesBoites, dossiersAValiderEnGroupe, dossiersDuBureau, etatDeLaTransmission, etatDuRendezVous, gesteDuBureauToujoursValable,
  gestesSeule, prixEstSur, rapportDuSoir, remiseMaxPct, resteDeLaPiece, estElectronique, actionsDuBureau, faitsAGarderDuBureau, BOITES_A_TRAITER,
  chargeDuBoutonDuBureau, lisLeBoutonDuBureau, etatDitParLEquipe, questionALEquipe,
  type DossierDEncaissement, type FaitsDuBureau, type PieceDuBureau, type RdvDuBureau,
} from '../src/shared/bureau-d-opale-pur';
import type { FicheLue } from '../src/shared/cloture-du-jour-pur';
import { estDArgent, filtreDe } from '../src/shared/aujourdhui-pur';
import { seRange } from '../src/shared/actions-faites-pur';
import { readFileSync } from 'node:fs';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  /* Les montants dits portent une espace insécable (francsDits) : le banc les lit comme une espace. */
  const lisse = (v: unknown) => JSON.stringify(v)?.replace(/\u00a0/g, ' ');
  const ok = lisse(attendu) === lisse(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` → ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);

/* Vendredi 25 décembre 2026, 14 h 00 à Cotonou (13 h 00 UTC). */
const MAINTENANT = Date.parse('2026-12-25T13:00:00.000Z');
const AUJ = '2026-12-25';
const fiches: FicheLue[] = [
  { id: 'c1', nom: 'Cliente Une', aUnNumero: true },
  { id: 'c2', nom: 'Cliente Deux', aUnNumero: true, prixConvenus: true },
  { id: 'c3', nom: 'Cliente Trois', aUnNumero: false },
  { id: 'c4', nom: 'Cliente Quatre', aUnNumero: true, sansPapiersWa: true },
];
const rdv = (o: Partial<RdvDuBureau> & { id: string }): RdvDuBureau => ({
  branchId: 'b1', clientId: 'c1', date: '2026-12-20', time: '09:00', dureeMin: 120, status: 'honoré', prixXof: 45_000, prixFige: true, ...o,
});
const piece = (o: Partial<PieceDuBureau> & { id: string }): PieceDuBureau => ({
  branchId: 'b1', kind: 'facture', number: `MND-${o.id}`, clientId: 'c1', date: '2026-12-20', status: 'payée',
  lines: [{ qty: 1, unitXof: 45_000 }], globalDiscountPct: 0,
  payments: [{ id: `ip-${o.id}`, date: '2026-12-20', amountXof: 45_000, method: 'Espèces' }],
  ...o,
});
const faits = (o: Partial<FaitsDuBureau>): FaitsDuBureau => ({ aujourdhui: AUJ, maintenantMs: MAINTENANT, branchId: 'b1', rdvs: [], pieces: [], fiches, ...o });
const un = (f: Partial<FaitsDuBureau>): DossierDEncaissement | undefined => dossiersDuBureau(faits(f))[0];
const etats = (d?: DossierDEncaissement) => d && Object.values(d.etats);

/* ── ① L'ÉTAT DU RENDEZ-VOUS À L'INSTANT ──────────────────────────────── */
{
  const base = { aujourdhui: AUJ, maintenantMs: MAINTENANT };
  dit('annulé → annule ; absente → absente ; honoré → honore', ['annule', 'absente', 'honore'],
    [etatDuRendezVous(rdv({ id: 'a', status: 'annulé' }), base), etatDuRendezVous(rdv({ id: 'a', status: 'annulé', absente: { le: 'x' } }), base), etatDuRendezVous(rdv({ id: 'a' }), base)]);
  dit('aujourd hui 15 h, confirmé → a-venir ; 13 h de 2 h → en-cours ; 10 h de 2 h → passe-sans-etat', ['a-venir', 'en-cours', 'passe-sans-etat'], [
    etatDuRendezVous(rdv({ id: 'a', status: 'confirmé', date: AUJ, time: '15:00' }), base),
    etatDuRendezVous(rdv({ id: 'a', status: 'confirmé', date: AUJ, time: '13:00' }), base),
    etatDuRendezVous(rdv({ id: 'a', status: 'confirmé', date: AUJ, time: '10:00' }), base),
  ]);
  dit('hier confirmé → passé ; demain → à venir', ['passe-sans-etat', 'a-venir'],
    [etatDuRendezVous(rdv({ id: 'a', status: 'confirmé', date: '2026-12-24', time: '18:00' }), base), etatDuRendezVous(rdv({ id: 'a', status: 'confirmé', date: '2026-12-26', time: '08:30' }), base)]);
  dit('un rendez-vous à venir ou en cours ne fait pas de dossier', 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'a', status: 'confirmé', date: AUJ, time: '15:00' }), rdv({ id: 'b', status: 'confirmé', date: AUJ, time: '13:00' })] })).length);
}

/* ── ② PASSÉ SANS ÉTAT : la question à l'équipe, ou Grenat seul ────────── */
{
  const d = un({ rdvs: [rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' })] });
  dit('passé sans état, rien reçu : boîte « attend », geste « demander à l équipe », décision « venue »', ['attend', 'demander-a-l-equipe', 'venue', 'enc:rdv:r1'], [d?.boite, d?.gesteSur?.genre, d?.decision?.genre, d?.reference]);
  dit('... ses sept états', ['passe-sans-etat', 'prevues', 'absent', 'aucune', 'rien', 'sans-objet', 'sans-objet'], etats(d));
  dit('... l argent en jeu : le prix du rendez-vous ; priorité = 3 jours + 4 points', [45_000, 3 + 5], [d?.argentXof, d?.priorite]);
  const demande = un({ rdvs: [rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' })], demandes: [{ rdvId: 'r1', le: '2026-12-22T18:00:00Z' }] });
  dit('la question posée : plus de geste, le dossier attend la réponse', ['attend', undefined, 'La question est posée à l’équipe ; Opale attend sa réponse.'], [demande?.boite, demande?.gesteSur, demande?.proposition]);
  vrai('... et le dossier dit quand elle a été posée', !!demande?.trouve.some((t) => t.includes('2026-12-22')));
  const repondu = un({ rdvs: [rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' })], demandes: [{ rdvId: 'r1', le: '2026-12-22T18:00:00Z', reponse: 'venue', repondueLe: '2026-12-22T18:30:00Z' }] });
  dit('la réponse « venue » : prêt, geste sûr « noter l état » honoré, proposition honoré puis facture', ['pret', 'Passer honoré, puis préparer la facture.', 'noter-l-etat', 'honoré', 'etat:r1'], [repondu?.boite, repondu?.proposition, repondu?.gesteSur?.genre, repondu?.gesteSur?.genre === 'noter-l-etat' ? repondu.gesteSur.etat : null, repondu?.gesteSur?.cle]);
  const absente = un({ rdvs: [rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' })], demandes: [{ rdvId: 'r1', le: 'x', reponse: 'absente' }] });
  dit('la réponse « absente » : noter absente, un geste sûr que la routine fait seule', ['Noter absente.', 'absente'], [absente?.proposition, absente?.gesteSur?.genre === 'noter-l-etat' ? absente.gesteSur.etat : null]);
  dit('la réponse « annulée » : noter annulé', 'annulé', (() => { const g = un({ rdvs: [rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' })], demandes: [{ rdvId: 'r1', le: 'x', reponse: 'annulee' }] })?.gesteSur; return g?.genre === 'noter-l-etat' ? g.etat : null; })());
  vrai('le dossier « l équipe a répondu » entre dans le lot « Valider les N prêts »', dossiersAValiderEnGroupe([repondu!]).length === 1);
  vrai('... et la routine le fait seule', gestesSeule([repondu!], { emissionSeule: false }).some((g) => g.genre === 'noter-l-etat'));
  dit('le geste relu vaut tant que la réponse est là, plus quand le rendez-vous est honoré', [true, false], [
    gesteDuBureauToujoursValable(repondu!.gesteSur!, faits({ rdvs: [rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' })], demandes: [{ rdvId: 'r1', le: 'x', reponse: 'venue' }] })),
    gesteDuBureauToujoursValable(repondu!.gesteSur!, faits({ rdvs: [rdv({ id: 'r1', status: 'honoré', date: '2026-12-22', time: '10:00' })], demandes: [{ rdvId: 'r1', le: 'x', reponse: 'venue' }] })),
  ]);
  const regle = un({ rdvs: [rdv({ id: 'r2', status: 'confirmé', date: '2026-12-22', time: '10:00', payments: [{ id: 'p', amountXof: 45_000, method: 'Espèces', date: '2026-12-22' }] })] });
  dit('réglé en entier, encore confirmé : prêt, Grenat le passe honoré seul', ['pret', 'passer-honore', 'honore:r2', 'complet'], [regle?.boite, regle?.gesteSur?.genre, regle?.gesteSur?.cle, regle?.etats.paiement]);
  const partiel = un({ rdvs: [rdv({ id: 'r3', status: 'confirmé', date: '2026-12-22', time: '10:00', payments: [{ id: 'p', amountXof: 20_000, method: 'Espèces', date: '2026-12-22' }] })] });
  dit('réglé en partie, sans état : attend quand même l équipe ; l argent en jeu est le reste', ['attend', 25_000, 'partiel'], [partiel?.boite, partiel?.argentXof, partiel?.etats.paiement]);

  /* LE GARDE-FOU DE LA QUESTION (26 décembre 2026). */
  dit('la fenêtre : sept jours ; cinq questions par personne et par passage', [7, 5], [FENETRE_DE_LA_QUESTION_JOURS, QUESTIONS_PAR_PERSONNE_ET_PASSAGE]);
  const vieux = un({ rdvs: [rdv({ id: 'r9', status: 'confirmé', date: '2026-12-10', time: '10:00' })] });
  dit('passé depuis quinze jours sans état : plus de question, l arbitrage « venue » de la direction, aucun geste', ['arbitrage', 'venue', 'venue:r9', undefined, 'Passé depuis 15 jours sans état'], [vieux?.boite, vieux?.decision?.genre, vieux?.cleDeDecision, vieux?.gesteSur, vieux?.probleme]);
  vrai('... et il dit pourquoi l équipe n est plus demandée', (vieux?.trouve ?? []).some((t) => t.includes('Plus de 7 jours')));
  const limite = un({ rdvs: [rdv({ id: 'r9', status: 'confirmé', date: '2026-12-18', time: '10:00' })] });
  dit('sept jours tout juste : la question part encore', ['attend', 'demander-a-l-equipe'], [limite?.boite, limite?.gesteSur?.genre]);
  dit('la fenêtre se règle (trente jours) : le même vieux rendez-vous attend l équipe', 'attend', un({ rdvs: [rdv({ id: 'r9', status: 'confirmé', date: '2026-12-10', time: '10:00' })], fenetreDeLaQuestionJours: 30 })?.boite);
  dit('une question déjà posée reste posée, même vieille', 'attend', un({ rdvs: [rdv({ id: 'r9', status: 'confirmé', date: '2026-12-10', time: '10:00' })], demandes: [{ rdvId: 'r9', le: '2026-12-10T18:00:00Z' }] })?.boite);
  dit('tranché par la direction : le dossier sort', 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'r9', status: 'confirmé', date: '2026-12-10', time: '10:00' })], decisions: [{ cle: 'venue:r9' }] })).length);
  const ditParLaDirection = { genre: 'noter-l-etat' as const, cle: 'etat:r9', rdvId: 'r9', etat: 'honoré' as const, dit: 'x', parLaDirection: true };
  dit('l état dit par la direction vaut tant que le rendez-vous est sans état, plus après', [true, false], [
    gesteDuBureauToujoursValable(ditParLaDirection, faits({ rdvs: [rdv({ id: 'r9', status: 'confirmé', date: '2026-12-10', time: '10:00' })] })),
    gesteDuBureauToujoursValable(ditParLaDirection, faits({ rdvs: [rdv({ id: 'r9', status: 'honoré', date: '2026-12-10', time: '10:00' })] })),
  ]);
  vrai('sans « parLaDirection », le même geste ne vaut pas (il n y a pas de réponse de l équipe)', !gesteDuBureauToujoursValable({ ...ditParLaDirection, parLaDirection: false }, faits({ rdvs: [rdv({ id: 'r9', status: 'confirmé', date: '2026-12-10', time: '10:00' })] })));
  const q = (id: string, jour: string, maitre: string) => ({ genre: 'demander-a-l-equipe' as const, cle: `venue:${id}`, rdvId: id, dit: 'q', jour, maitre });
  const lot = [q('a1', '2026-12-19', 'A'), q('a2', '2026-12-20', 'A'), q('a3', '2026-12-21', 'A'), q('a4', '2026-12-22', 'A'), q('a5', '2026-12-23', 'A'), q('a6', '2026-12-24', 'A'), q('a7', '2026-12-25', 'A'), q('b1', '2026-12-20', 'B'), q('b2', '2026-12-24', 'B'), { genre: 'envoyer-le-papier' as const, cle: 'recu:p1', dit: 'r', jour: '', maitre: '' }];
  const tri = questionsAPoser(lot, { maitreDe: (id) => lot.find((g) => g.rdvId === id)?.maitre, jourDe: (id) => lot.find((g) => g.rdvId === id)?.jour });
  dit('sept questions à A, deux à B, un reçu : huit gestes gardés, les deux plus vieilles de A écartées, le reçu passe', [8, ['a1', 'a2'], true, false], [
    tri.gardes.length, tri.ecartes.map((e) => e.geste.rdvId).sort(), tri.gardes.some((g) => g.cle === 'recu:p1'), tri.gardes.some((g) => g.rdvId === 'a1'),
  ]);
  vrai('... et l écart dit pourquoi', tri.ecartes.every((e) => e.pourquoi.includes('5 questions déjà à cette personne')));
  vrai('... dans l ordre d origine', tri.gardes.map((g) => g.cle).join() === lot.filter((g) => !['a1', 'a2'].includes(g.rdvId ?? '')).map((g) => g.cle).join());
  dit('sans maître connu, la limite tient quand même (une seule personne inconnue)', 5, questionsAPoser(lot.slice(0, 7), { maitreDe: () => undefined }).gardes.length);
  dit('la limite se règle', 2, questionsAPoser(lot.slice(0, 7), { maitreDe: () => 'A', max: 2 }).gardes.length);
}

/* ── ③ HONORÉ SANS FACTURE : émettre au prix sûr, ou trancher ──────────── */
{
  const d = un({ rdvs: [rdv({ id: 'h1' })] });
  dit('honoré sans facture, prix figé : prêt, « émettre la facture » à 45 000 F', ['pret', 'emettre-la-facture', 45_000, 'facture:h1'], [d?.boite, d?.gesteSur?.genre, d?.gesteSur?.genre === 'emettre-la-facture' ? d.gesteSur.montantXof : null, d?.gesteSur?.cle]);
  dit('... ses états : honoré, déclarées, ticket prêt, aucune facture', ['honore', 'declarees', 'pret', 'aucune', 'rien', 'sans-objet', 'sans-objet'], etats(d));
  vrai('... la proposition dit le montant', !!d?.proposition.replace(/\u00a0/g, ' ').includes('45 000'));
  const convenu = un({ rdvs: [rdv({ id: 'h2', clientId: 'c2', prixFige: false })] });
  dit('prix relu du tarif chez une cliente à prix convenus : arbitrage, décision « prix », deux options', ['arbitrage', 'prix', 2, 'douteux'], [convenu?.boite, convenu?.decision?.genre, convenu?.decision?.genre === 'prix' ? convenu.decision.options.length : 0, convenu?.etats.ticket]);
  const figeConvenu = un({ rdvs: [rdv({ id: 'h2b', clientId: 'c2', prixFige: true })] });
  dit('... mais un prix FIGÉ chez elle est sûr', 'pret', figeConvenu?.boite);
  const deuxRemises = un({ rdvs: [rdv({ id: 'h3', discountPct: 10, codeOffre: 'ROSE15' })] });
  dit('deux remises (code et main) : arbitrage', ['arbitrage', true], [deuxRemises?.boite, !!deuxRemises?.trouve.some((t) => t.startsWith('deux remises'))]);
  const forte = un({ rdvs: [rdv({ id: 'h4', discountPct: 60 })] });
  dit('remise de 60 % : arbitrage, au-delà de 49 %', ['arbitrage', `remise de 60 %, au-delà de ${PLAFOND_DE_REMISE_PCT} %`], [forte?.boite, forte?.trouve[0]]);
  dit('remiseMaxPct lit l ensemble et les lignes', 30, remiseMaxPct(rdv({ id: 'x', discountPct: 10, remisesLignes: [null, { pct: 30 }] })));
  dit('prixEstSur : inconnu', ['prix inconnu'], prixEstSur(rdv({ id: 'x', prixXof: undefined })).pourquoi);
  dit('honoré sans prix ni argent (une séance de suite, un geste) : pas de dossier', 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'h5', prixXof: 0 })] })).length);
  dit('tranché par la direction (sans-facture:h1) : plus de dossier', 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'h1' })], decisions: [{ cle: 'sans-facture:h1' }] })).length);
  const recu = un({ rdvs: [rdv({ id: 'h6', payments: [{ id: 'p', amountXof: 45_000, method: 'MTN MoMo', date: '2026-12-20' }] })] });
  dit('honoré sans facture, déjà réglé au Carnet : prêt à émettre, paiement complet, l argent reçu dit', ['pret', 'complet', true], [recu?.boite, recu?.etats.paiement, !!recu?.trouve.some((t) => t.includes('déjà reçus'))]);
}

/* ── ④ L'ORPHELINE : relier quand un seul candidat ─────────────────────── */
{
  const d = un({ rdvs: [rdv({ id: 'o1' })], pieces: [piece({ id: 'p1' })] });
  dit('une facture du même jour, même cliente, même prix, reliée à rien : prêt, « relier la pièce »', ['pret', 'relier-la-piece', 'p1', 'MND-p1'], [d?.boite, d?.gesteSur?.genre, d?.gesteSur?.genre === 'relier-la-piece' ? d.gesteSur.pieceId : null, d?.numero]);
  dit('... un seul dossier : la pièce reliée ne fait pas le sien', 1, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'o1' })], pieces: [piece({ id: 'p1' })] })).length);
  const deux = dossiersDuBureau(faits({ rdvs: [rdv({ id: 'o2' })], pieces: [piece({ id: 'p1' }), piece({ id: 'p2' })] }));
  dit('deux candidates : arbitrage « quelle facture est la sienne »', ['arbitrage', 'trancher', 2], [deux[0]?.boite, deux[0]?.decision?.genre, deux[0]?.trouve.length]);
  const autrePrix = un({ rdvs: [rdv({ id: 'o3' })], pieces: [piece({ id: 'p1', lines: [{ qty: 1, unitXof: 40_000 }], payments: [{ id: 'x', amountXof: 40_000, method: 'Espèces', date: '2026-12-20' }] })] });
  dit('une pièce à un autre prix n est pas candidate : le rendez-vous est prêt à facturer', ['pret', 'emettre-la-facture'], [autrePrix?.boite, autrePrix?.gesteSur?.genre]);
}

/* ── ⑤ HONORÉ AVEC SA FACTURE : paiement, transmission, contradictions ─── */
{
  const soldee = un({ rdvs: [rdv({ id: 'f1', invoiceId: 'p1', payments: [{ id: 'ip-p1', amountXof: 45_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p1', whatsapp: { partieLe: '2026-12-20T12:00:00Z' } })] });
  dit('soldée et transmise : fait', ['fait', 'honore', 'figees', 'fige', 'soldee', 'complet', 'sans-objet', 'transmise'], [soldee?.boite, ...(etats(soldee) ?? [])]);
  const recuPasParti = un({ rdvs: [rdv({ id: 'f2', invoiceId: 'p2', payments: [{ id: 'ip-p2', amountXof: 45_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p2' })] });
  dit('soldée il y a 5 jours, reçu pas parti : prêt, le reçu part par la salle', ['pret', 'envoyer-le-papier', 'recu', 'a-transmettre'], [recuPasParti?.boite, recuPasParti?.gesteSur?.genre, recuPasParti?.gesteSur?.genre === 'envoyer-le-papier' ? recuPasParti.gesteSur.papier : null, recuPasParti?.etats.transmission]);
  const vieux = un({ rdvs: [rdv({ id: 'f3', date: '2026-12-01', invoiceId: 'p3', payments: [{ id: 'ip-p3', amountXof: 45_000, method: 'Espèces', date: '2026-12-01' }] })], pieces: [piece({ id: 'p3', date: '2026-12-01', payments: [{ id: 'ip-p3', date: '2026-12-01', amountXof: 45_000, method: 'Espèces' }] })] });
  dit(`réglée il y a 24 jours (> ${RATTRAPAGE_DU_RECU_PAR_DEFAUT_JOURS}) : le reçu attend son oui, boîte « à transmettre »`, ['a-transmettre', 'a-autoriser', 'autoriser-le-papier', 'recu'], [vieux?.boite, vieux?.etats.transmission, vieux?.decision?.genre, vieux?.gesteSur?.genre === 'envoyer-le-papier' ? vieux.gesteSur.papier : null]);
  const nonReglee = un({ rdvs: [rdv({ id: 'f4', invoiceId: 'p4', payments: [] })], pieces: [piece({ id: 'p4', status: 'envoyée', payments: [] })] });
  dit('émise non réglée, pas partie : « à transmettre » sur son oui (règle du 14 novembre), 45 000 dus', ['a-transmettre', 'facture', 45_000, 'emise', 'rien'], [nonReglee?.boite, nonReglee?.gesteSur?.genre === 'envoyer-le-papier' ? nonReglee.gesteSur.papier : null, nonReglee?.argentXof, nonReglee?.etats.facture, nonReglee?.etats.paiement]);
  const transmiseDue = un({ rdvs: [rdv({ id: 'f5', invoiceId: 'p5', payments: [{ id: 'ip-p5', amountXof: 20_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p5', status: 'envoyée', payments: [{ id: 'ip-p5', date: '2026-12-20', amountXof: 20_000, method: 'Espèces' }], whatsapp: { partieLe: '2026-12-20T12:00:00Z' } })] });
  dit('transmise, 25 000 restent : solde à recouvrer, paiement partiel', ['a-recouvrer', 25_000, 'partiel', 'transmise'], [transmiseDue?.boite, transmiseDue?.argentXof, transmiseDue?.etats.paiement, transmiseDue?.etats.transmission]);
  const sansNumero = un({ rdvs: [rdv({ id: 'f6', clientId: 'c3', invoiceId: 'p6', payments: [{ id: 'ip-p6', amountXof: 45_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p6', clientId: 'c3' })] });
  dit('sans numéro sur sa fiche : transmission exceptée, dossier fait', ['fait', 'exceptee'], [sansNumero?.boite, sansNumero?.etats.transmission]);
  const sansPapiers = un({ rdvs: [rdv({ id: 'f7', clientId: 'c4', invoiceId: 'p7', payments: [{ id: 'ip-p7', amountXof: 45_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p7', clientId: 'c4' })] });
  dit('« pas de papiers par WhatsApp » : exceptée', 'exceptee', sansPapiers?.etats.transmission);
  const enSalle = un({ rdvs: [rdv({ id: 'f8', invoiceId: 'p8', payments: [{ id: 'ip-p8', amountXof: 45_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p8' })], envois: [{ id: 'env-piece-p8', type: 'papier-de-la-piece', statut: 'en-attente', invoiceId: 'p8' }] });
  dit('papier déjà en salle : transmise (en route), rien à faire', ['fait', 'transmise'], [enSalle?.boite, enSalle?.etats.transmission]);
  const prixDiff = un({ rdvs: [rdv({ id: 'f9', invoiceId: 'p9', prixXof: 50_000, payments: [{ id: 'ip-p9', amountXof: 45_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p9' })] });
  dit('prix différent entre le Carnet et la pièce : arbitrage', ['arbitrage', 'Prix différent : 50 000 F au rendez-vous, 45 000 F sur MND-p9'], [prixDiff?.boite, prixDiff?.probleme]);
  const argentDiff = un({ rdvs: [rdv({ id: 'f10', invoiceId: 'p10', payments: [] })], pieces: [piece({ id: 'p10' })] });
  dit('argent différent (0 au Carnet, 45 000 sur la pièce) : arbitrage « le Carnet ou la facture ? »', ['arbitrage', 'Le Carnet ou la facture ?'], [argentDiff?.boite, argentDiff?.decision?.dit]);
  dit('... tranché (argent:f10) : le dossier passe au suivant (ici fait, reçu de 5 jours à envoyer → prêt)', 'pret', un({ rdvs: [rdv({ id: 'f10', invoiceId: 'p10', payments: [] })], pieces: [piece({ id: 'p10' })], decisions: [{ cle: 'argent:f10' }] })?.boite);
  const deuxFactures = un({ rdvs: [rdv({ id: 'f11' })], pieces: [piece({ id: 'p11', apptId: 'f11' }), piece({ id: 'p12', apptId: 'f11' })] });
  dit('deux factures pour un rendez-vous : arbitrage, facture « plusieurs »', ['arbitrage', 'plusieurs', '2 factures pour un seul rendez-vous'], [deuxFactures?.boite, deuxFactures?.etats.facture, deuxFactures?.probleme]);
  const brouillon = un({ rdvs: [rdv({ id: 'f12', invoiceId: 'p13', payments: [] })], pieces: [piece({ id: 'p13', status: 'brouillon', payments: [] })] });
  dit('brouillon au prix sûr : prêt, « émettre la facture » (la terminer)', ['pret', 'emettre-la-facture', 'brouillon'], [brouillon?.boite, brouillon?.gesteSur?.genre, brouillon?.etats.facture]);
  const signale = un({ rdvs: [rdv({ id: 'f13', invoiceId: 'p14', payments: [] })], pieces: [piece({ id: 'p14', status: 'envoyée', payments: [], signales: [{ id: 's1', pieceId: 'p14', amountXof: 45_000, method: 'MTN MoMo', reference: 'ABC' }] })] });
  dit('un versement signalé : « paiement à vérifier », la capture ne suffit pas', ['a-verifier', 'a-verifier', 'verifier-le-paiement', 45_000], [signale?.boite, signale?.etats.paiement, signale?.decision?.genre, signale?.argentXof]);
  const trop = un({ rdvs: [rdv({ id: 'f14', invoiceId: 'p15', payments: [{ id: 'ip-p15', amountXof: 50_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'p15', payments: [{ id: 'ip-p15', date: '2026-12-20', amountXof: 50_000, method: 'Espèces' }] })] });
  dit('plus reçu que facturé : arbitrage', ['arbitrage', 'trop-percu'], [trop?.boite, trop?.etats.paiement]);
  const electronique = un({ rdvs: [rdv({ id: 'f15', invoiceId: 'p16', payments: [{ id: 'kkia-1', amountXof: 45_000, method: 'KkiaPay, en ligne', date: '2026-12-20' }] })], pieces: [piece({ id: 'p16', payments: [{ id: 'kkia-1', date: '2026-12-20', amountXof: 45_000, method: 'KkiaPay, en ligne' }], whatsapp: { partieLe: 'x' } })] });
  dit('argent électronique sur sa pièce : rapproché ; espèces : sans objet', ['rapproche', 'sans-objet'], [electronique?.etats.rapprochement, soldee?.etats.rapprochement]);
  dit('estElectronique', [true, true, false, false], [estElectronique({ method: 'MTN MoMo' }), estElectronique({ method: 'Carte' }), estElectronique({ method: 'Espèces' }), estElectronique({ method: 'Acompte' })]);
}

/* ── ⑥ ANNULÉ AVEC DE L'ARGENT ─────────────────────────────────────────── */
{
  dit('annulé sans argent : rien', 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'x1', status: 'annulé' })] })).length);
  const acompte = un({ rdvs: [rdv({ id: 'x2', status: 'annulé', depositXof: 10_000, depositConfirmed: true })] });
  dit('annulé, acompte reçu : arbitrage « que devient cet argent ? »', ['arbitrage', 10_000, 'Annulé, 10 000 F reçus'], [acompte?.boite, acompte?.argentXof, acompte?.probleme]);
  dit('... tranché (acompte:x2) : rien', 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'x2', status: 'annulé', depositXof: 10_000, depositConfirmed: true })], decisions: [{ cle: 'acompte:x2' }] })).length);
}

/* ── ⑦ PIÈCES SANS RENDEZ-VOUS, DEVIS, COLLECTES ───────────────────────── */
{
  const libre = un({ pieces: [piece({ id: 'v1', status: 'envoyée', payments: [] })] });
  dit('vente libre émise non réglée : à transmettre sur son oui, sans rendez-vous', ['a-transmettre', 'sans-rendez-vous', 'enc:piece:v1', 'piece'], [libre?.boite, libre?.etats.rendezVous, libre?.reference, libre?.genre]);
  const libreSoldee = un({ pieces: [piece({ id: 'v2' })] });
  dit('vente libre soldée, reçu de 5 jours pas parti : prêt', ['pret', 'envoyer-le-papier'], [libreSoldee?.boite, libreSoldee?.gesteSur?.genre]);
  dit('vente libre soldée et transmise : rien', 0, dossiersDuBureau(faits({ pieces: [piece({ id: 'v3', whatsapp: { partieLe: 'x' } })] })).length);
  const brouillonLibre = un({ pieces: [piece({ id: 'v4', status: 'brouillon', payments: [] })] });
  dit('un brouillon oublié : attend « terminer ou effacer ? »', ['attend', 'Terminer ou effacer ?'], [brouillonLibre?.boite, brouillonLibre?.decision?.dit]);
  const devis = un({ pieces: [piece({ id: 'd1', kind: 'devis', number: 'MND-D-1', status: 'acceptée', payments: [] })] });
  dit('devis accepté sans rendez-vous : attend « poser le rendez-vous ? »', ['attend', 'devis', 'enc:devis:d1', 'Devis accepté sans rendez-vous', 45_000], [devis?.boite, devis?.genre, devis?.reference, devis?.probleme, devis?.argentXof]);
  dit('devis accepté dont le rendez-vous existe (apptId) : rien', 0, dossiersDuBureau(faits({ pieces: [piece({ id: 'd2', kind: 'devis', status: 'acceptée', apptId: 'r', payments: [] })], rdvs: [rdv({ id: 'r', status: 'confirmé', date: '2027-01-10' })] })).filter((d) => d.genre === 'devis').length);
  dit('devis accepté dont le rendez-vous le nomme (devisId) : rien', 0, dossiersDuBureau(faits({ pieces: [piece({ id: 'd3', kind: 'devis', status: 'acceptée', payments: [] })], rdvs: [{ ...rdv({ id: 'r', status: 'confirmé', date: '2027-01-10' }), devisId: 'd3' } as RdvDuBureau] })).filter((d) => d.genre === 'devis').length);
  dit('devis envoyé ou refusé : pas un dossier du bureau', 0, dossiersDuBureau(faits({ pieces: [piece({ id: 'd4', kind: 'devis', status: 'envoyée', payments: [] }), piece({ id: 'd5', kind: 'devis', status: 'refusée', payments: [] })] })).length);
  const collecte = dossiersDuBureau(faits({ collectes: [{ id: 'k1', montantXof: 25_000, moyen: 'MTN MoMo', le: '2026-12-23T10:00:00Z', clientId: 'c1', reference: 'MP123' }], pieces: [piece({ id: 'p5', status: 'envoyée', payments: [{ id: 'ip-p5', date: '2026-12-20', amountXof: 20_000, method: 'Espèces' }] })] })).find((d) => d.reference === 'enc:collecte:k1');
  dit('collecte sans pièce : à vérifier, « sur quelle pièce ? », la candidate au même reste nommée, jamais rangée seule', ['a-verifier', 'ranger-la-collecte', 'a-rapprocher', true, true],
    [collecte?.boite, collecte?.decision?.genre, collecte?.etats.rapprochement, !!collecte?.trouve.some((t) => t.includes('MND-p5')), !!collecte?.proposition.includes('votre oui')]);
  const inconnue = un({ collectes: [{ id: 'k2', montantXof: 25_000, moyen: 'MTN MoMo', le: '2026-12-23T10:00:00Z' }] });
  vrai('collecte d une payeuse non identifiée : dit', !!inconnue?.trouve[0].includes('payeuse non identifiée'));
}

/* ── ⑧ L'HORIZON, LA BRANCHE, L'ORDRE ──────────────────────────────────── */
{
  dit(`un rendez-vous de plus de ${HORIZON_PAR_DEFAUT_JOURS} jours ne fait pas de dossier`, 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'z', date: '2026-07-01' })] })).length);
  dit('... sauf réglage de l horizon', 1, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'z', date: '2026-07-01' })], horizonJours: 365 })).length);
  dit('un reste dû n a pas d horizon', 'a-recouvrer', un({ pieces: [piece({ id: 'z2', date: '2026-01-10', status: 'envoyée', payments: [], whatsapp: { partieLe: 'x' } })] })?.boite);
  dit('une autre maison : rien', 0, dossiersDuBureau(faits({ rdvs: [rdv({ id: 'z3', branchId: 'b2' })] })).length);
  const liste = dossiersDuBureau(faits({ rdvs: [rdv({ id: 'a', date: '2026-12-24' }), rdv({ id: 'b', date: '2026-12-01' }), rdv({ id: 'c', date: '2026-12-24', prixXof: 300_000 })] }));
  dit('l ordre : la priorité d abord (le plus vieux, le plus d argent)', ['enc:rdv:c', 'enc:rdv:b', 'enc:rdv:a'], liste.map((d) => d.reference));
  dit('le journal du bureau se lit par dossier, dans l ordre', ['hier : demandé', 'ce matin : relancé'], un({ rdvs: [rdv({ id: 'a' })], faits: [{ reference: 'enc:rdv:a', le: '2026-12-25T06:00:00Z', dit: 'ce matin : relancé' }, { reference: 'enc:rdv:a', le: '2026-12-24T18:00:00Z', dit: 'hier : demandé' }] })?.fait);
}

/* ── ⑨ LES BOÎTES, LE LOT, LES GESTES SEULE, LE RAPPORT ────────────────── */
{
  const tout = dossiersDuBureau(faits({
    rdvs: [
      rdv({ id: 'h1' }),                                                                                                   // prêt : émettre
      rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' }),                                            // attend : demander
      rdv({ id: 'h4', discountPct: 60 }),                                                                                  // arbitrage
      rdv({ id: 'f2', invoiceId: 'p2', payments: [{ id: 'ip-p2', amountXof: 45_000, method: 'Espèces', date: '2026-12-20' }] }), // prêt : reçu
      rdv({ id: 'f4', invoiceId: 'p4', payments: [] }),                                                                    // à transmettre
    ],
    pieces: [piece({ id: 'p2' }), piece({ id: 'p4', status: 'envoyée', payments: [] }), piece({ id: 'z2', date: '2026-10-10', status: 'envoyée', payments: [], whatsapp: { partieLe: 'x' } })],
    collectes: [{ id: 'k1', montantXof: 25_000, moyen: 'MTN MoMo', le: '2026-12-23T10:00:00Z' }],
  }));
  dit('sept boîtes, dans l ordre de la charte', BOITES.map((b) => b.k), comptesDesBoites(tout).map((c) => c.boite));
  dit('les comptes', [0, 2, 1, 1, 1, 1, 1], comptesDesBoites(tout).map((c) => c.n));
  dit('l argent des boîtes : à transmettre 45 000, à recouvrer 45 000, à vérifier 25 000', [45_000, 45_000, 25_000], [comptesDesBoites(tout)[5].argentXof, comptesDesBoites(tout)[6].argentXof, comptesDesBoites(tout)[4].argentXof]);
  dit('le lot à valider d un oui : les deux prêts à geste sûr', ['enc:rdv:f2', 'enc:rdv:h1'], dossiersAValiderEnGroupe(tout).map((d) => d.reference).sort());
  dit('ce qu Opale fait seule, émission en carte : le reçu, et la question à l équipe ; jamais la facture non réglée', ['demander-a-l-equipe', 'envoyer-le-papier'], gestesSeule(tout, { emissionSeule: false }).map((g) => g.genre).sort());
  dit('... émission « seule » accordée par la charte : la facture s émet aussi', ['demander-a-l-equipe', 'emettre-la-facture', 'envoyer-le-papier'], gestesSeule(tout, { emissionSeule: true }).map((g) => g.genre).sort());
  vrai('... et la facture non réglée (règle du 14 novembre) ne part jamais seule', !gestesSeule(tout, { emissionSeule: true }).some((g) => g.genre === 'envoyer-le-papier' && g.papier === 'facture'));
  dit('le rapport du soir : des nombres, jamais un nom', 'Bureau d’Opale : 3 gestes faits aujourd’hui, 2 dossiers prêts à valider, 1 arbitrage, 1 attend une réponse, 1 paiement à vérifier (25 000 F), 1 papier à transmettre sur votre oui, 1 solde à recouvrer (45 000 F).', rapportDuSoir(tout, 3));
  dit('rien à dire', 'Bureau d’Opale : tout est en ordre.', rapportDuSoir([], 0));
  vrai('aucun nom de fiche dans le rapport', !/Cliente/.test(rapportDuSoir(tout, 0)));
}

/* ── ⑩ RELIRE AVANT D'ÉCRIRE ───────────────────────────────────────────── */
{
  const f = faits({ rdvs: [rdv({ id: 'h1' })] });
  const g = dossiersDuBureau(f)[0].gesteSur!;
  vrai('le geste vaut sur les faits qui l ont fait naître', gesteDuBureauToujoursValable(g, f));
  vrai('... plus quand la facture est apparue entre-temps', !gesteDuBureauToujoursValable(g, faits({ rdvs: [rdv({ id: 'h1', invoiceId: 'p1' })], pieces: [piece({ id: 'p1' })] })));
  vrai('... plus quand la direction a tranché', !gesteDuBureauToujoursValable(g, faits({ rdvs: [rdv({ id: 'h1' })], decisions: [{ cle: 'sans-facture:h1' }] })));
  const t = etatDeLaTransmission(piece({ id: 'p' }), { fiche: fiches[0], envois: [], aujourdhui: AUJ, rattrapageJours: 7 });
  dit('etatDeLaTransmission : le reçu de 5 jours part', ['a-transmettre', 'recu'], [t.etat, t.papier]);
  dit('resteDeLaPiece : « payée » sans versement écrit vaut soldée (lecture ancienne) ; émise sans versement, tout reste', [0, 0, 45_000, 20_000],
    [resteDeLaPiece(piece({ id: 'p' })), resteDeLaPiece(piece({ id: 'p', payments: [] })), resteDeLaPiece(piece({ id: 'p', status: 'envoyée', payments: [] })), resteDeLaPiece(piece({ id: 'p', status: 'envoyée', payments: [{ id: 'v', date: '2026-12-20', amountXof: 25_000, method: 'Espèces' }] }))]);
}

/* ── ⑪ LA CLÉ DE LA DÉCISION, LE PRIX CONFIRMÉ ─────────────────────────── */
{
  const douteux = un({ rdvs: [rdv({ id: 'd1', discountPct: 60 })] });
  dit('un arbitrage de prix porte sa clé « prix-confirme »', ['arbitrage', 'prix-confirme:d1'], [douteux?.boite, douteux?.cleDeDecision]);
  const confirme = un({ rdvs: [rdv({ id: 'd1', discountPct: 60 })], decisions: [{ cle: 'prix-confirme:d1' }] });
  dit('... confirmé par la direction : prêt, la facture s émet au prix du rendez-vous', ['pret', 'emettre-la-facture', 45_000], [confirme?.boite, confirme?.gesteSur?.genre, confirme?.gesteSur?.genre === 'emettre-la-facture' ? confirme.gesteSur.montantXof : null]);
  vrai('... et le dossier le dit', !!confirme?.trouve.some((x) => x.includes('confirmé par la direction')));
  const annule = un({ rdvs: [rdv({ id: 'x2', status: 'annulé', depositXof: 10_000, depositConfirmed: true })] });
  dit('l acompte d un annulé : clé « acompte »', 'acompte:x2', annule?.cleDeDecision);
  const deux = un({ rdvs: [rdv({ id: 'g1', invoiceId: 'q1' })], pieces: [piece({ id: 'q1' }), piece({ id: 'q2', apptId: 'g1' })] });
  dit('deux factures : clé « deux-factures »', 'deux-factures:g1', deux?.cleDeDecision);
  const prixDiff = un({ rdvs: [rdv({ id: 'f9', invoiceId: 'p9', prixXof: 50_000 })], pieces: [piece({ id: 'p9' })] });
  dit('prix différent : clé « prix »', 'prix:f9', prixDiff?.cleDeDecision);
  const trop = un({ rdvs: [rdv({ id: 't1', invoiceId: 'pt', payments: [{ id: 'v', amountXof: 50_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'pt', payments: [{ id: 'v', date: '2026-12-20', amountXof: 50_000, method: 'Espèces' }] })] });
  dit('trop perçu : clé « trop-percu »', ['arbitrage', 'trop-percu:t1'], [trop?.boite, trop?.cleDeDecision]);
  const tropTranche = dossiersDuBureau(faits({ rdvs: [rdv({ id: 't1', invoiceId: 'pt', payments: [{ id: 'v', amountXof: 50_000, method: 'Espèces', date: '2026-12-20' }] })], pieces: [piece({ id: 'pt', payments: [{ id: 'v', date: '2026-12-20', amountXof: 50_000, method: 'Espèces' }] })], decisions: [{ cle: 'trop-percu:t1' }] }));
  vrai('... tranché : plus d arbitrage', !tropTranche.some((d) => d.boite === 'arbitrage'));
}

/* ── ⑫ LA BOÎTE DANS « À TRAITER » ──────────────────────────────────────── */
{
  const tout = dossiersDuBureau(faits({
    rdvs: [rdv({ id: 'h1' }), rdv({ id: 'h2', date: '2026-12-18' }), rdv({ id: 'r1', status: 'confirmé', date: '2026-12-22', time: '10:00' }), rdv({ id: 'h4', discountPct: 60 }), rdv({ id: 'f4', invoiceId: 'p4', payments: [] })],
    pieces: [piece({ id: 'p4', status: 'envoyée', payments: [] }), piece({ id: 'z2', date: '2026-10-10', status: 'envoyée', payments: [], whatsapp: { partieLe: 'x' } })],
    collectes: [{ id: 'k1', montantXof: 25_000, moyen: 'MTN MoMo', le: '2026-12-23T10:00:00Z' }],
  }));
  const lignes = actionsDuBureau(tout);
  dit('une ligne par boîte qui appelle une main, jamais pour un solde à recouvrer ni pour le fait', ['bureau:pret', 'bureau:arbitrage', 'bureau:attend', 'bureau:a-verifier', 'bureau:a-transmettre'], lignes.map((a) => a.cle));
  dit('les boîtes à traiter, dans l ordre', ['pret', 'arbitrage', 'attend', 'a-verifier', 'a-transmettre'], [...BOITES_A_TRAITER]);
  dit('la sorte « encaissement », de l argent, sous le filtre Paiements, ne se range pas à la main', ['encaissement', true, 'paiements', false], [lignes[0].sorte, estDArgent(lignes[0]), filtreDe(lignes[0]), seRange(lignes[0])]);
  dit('le verbe compte les dossiers', 'Valider 2 dossiers prêts', lignes[0].quoi);
  dit('l échéance est la fin du jour du plus ancien (le 18, 20 h 30 à Cotonou)', '2026-12-18T19:30:00.000Z', lignes[0].echeance);
  vrai('le geste ouvre le bureau sur sa boîte', lignes[0].geste.vers === '/la-journee?bureau=pret' && lignes[0].geste.libelle === 'Ouvrir le bureau');
  vrai('l argent de la boîte se dit dans le détail (45 000 F à facturer × 2)', !!lignes[0].detail?.replace(/\u00a0/g, ' ').includes('90 000'));
  vrai('aucun nom de cliente dans les lignes', !lignes.some((a) => /Cliente/.test(`${a.nom} ${a.quoi} ${a.detail ?? ''}`)));
  dit('rien : aucune ligne', 0, actionsDuBureau([]).length);
  dit('le journal garde 120 jours', ['b'], faitsAGarderDuBureau([{ le: '2026-08-01T00:00:00Z', reference: 'a' }, { le: '2026-12-20T00:00:00Z', reference: 'b' }], MAINTENANT).map((x) => x.reference));
}

/* ── ⑬ LE TRÔNE PORTE LE BUREAU (le texte des écrans) ──────────────────── */
{
  const auj = readFileSync('src/apps/trone/routes/aujourdhui/Aujourdhui.tsx', 'utf8');
  const lj = readFileSync('src/apps/trone/routes/finances/LaJournee.tsx', 'utf8');
  const crochet = readFileSync('src/apps/trone/prochaine-action/useActions.ts', 'utf8');
  const panneau = readFileSync('src/apps/trone/routes/finances/BureauDOpale.tsx', 'utf8');
  const gestes = readFileSync('src/apps/trone/routes/finances/useGestesDuBureau.ts', 'utf8');
  vrai('Aujourd hui monte le bureau, pour qui voit les prix', /\{prix && \([\s\S]{0,200}<BureauDOpale compact \/>/.test(auj));
  vrai('La journée monte le bureau, ouvert sur la boîte de l adresse', lj.includes('<BureauDOpale boiteOuverte={boiteDemandee} />') && lj.includes("adresse.get('bureau')"));
  vrai('la boîte entre dans À traiter par la même prise, pour qui voit les prix', crochet.includes('const duBureau = prix ? actionsDuBureau(bureau.dossiers') && crochet.includes('...duBureau]'));
  vrai('« Valider les N prêts » passe chaque dossier un à un et dit chacun', gestes.includes('for (const d of dossiersAValiderEnGroupe(dossiers)) out.push(await applique(d, faitsFrais));'));
  vrai('chaque geste se relit avant d écrire', gestes.includes('if (!gesteDuBureauToujoursValable(g, faitsFrais)) return'));
  vrai('la règle du 14 novembre tient au Trône : la facture non réglée ne part que par la direction', gestes.includes("if (!souverain) return { reference: d.reference, ok: false, dit: 'Une facture non réglée ne part que par la direction (règle du 14 novembre).' };")
    && panneau.includes("d.gesteSur && souverain && <button type=\"button\" className=\"bo__btn bo__btn--plein\""));
  vrai('le rapport du soir se lit en tête du panneau', panneau.includes('data-bo="rapport">{rapport}'));
  vrai('aucun émoji dans le panneau', !/[\u{1F300}-\u{1FAFF}]/u.test(panneau));
  vrai('le Trône écrit l état que l équipe a dit (noter-l-etat) : honoré avec la marque « equipe » (« direction » quand elle le dit elle-même), absente datée, annulé', gestes.includes("case 'noter-l-etat':")
    && gestes.includes("honoreParGrenat: { le, moment: g.parLaDirection ? 'direction' : 'equipe' }") && gestes.includes("absente: { le: jour, par: g.parLaDirection ? 'la direction' : 'l’équipe' }"));
  vrai('le garde-fou au panneau : trois boutons de la direction (Venue, Absente, Annulé) sur l arbitrage « venue », le geste marqué parLaDirection', ['data-bo="dire-venue"', 'data-bo="dire-absente"', 'data-bo="dire-annule"'].every((t) => panneau.includes(t))
    && panneau.includes("if (!direction) { toast('La direction seule dit l’état d’un rendez-vous passé.'); return; }") && panneau.includes("parLaDirection: true"));
  vrai('la direction règle la routine (mode) et l émission seule (O03) depuis le panneau, et elle seule', panneau.includes('data-bo="mode"') && panneau.includes('data-bo="emission-seule"') && panneau.includes('if (!souverain) return;'));
  const reglages = readFileSync('src/shared/settings.ts', 'utf8');
  vrai('le réglage vit dans mnd_settings.bureau : mode essai | actif | eteint, emissionSeule', reglages.includes("bureau?: { mode?: 'essai' | 'actif' | 'eteint'; emissionSeule?: boolean };"));
}

/* ── ⑭ LE BOUTON DE L'ÉQUIPE ET LA QUESTION ─────────────────────────────── */
{
  dit('le bouton porte le rendez-vous et la réponse, et se relit', { rdvId: 'r1', reponse: 'absente' }, lisLeBoutonDuBureau(chargeDuBoutonDuBureau('r1', 'absente')));
  dit('un bouton étranger, une réponse inconnue, un identifiant trop long : rien', [null, null, null], [lisLeBoutonDuBureau('EQUIPE_TARD:2026-12-25:9'), lisLeBoutonDuBureau('BUREAU_VENUE:r1:venue2'), lisLeBoutonDuBureau(`BUREAU_VENUE:${'a'.repeat(65)}:venue`)]);
  dit('la réponse dit l état du Carnet', ['honoré', 'absente', 'annulé'], [etatDitParLEquipe('venue'), etatDitParLEquipe('absente'), etatDitParLEquipe('annulee')]);
  const q = questionALEquipe({ appel: 'Awa', jour: '2026-12-22', heure: '10:00', prenom: 'C.', soin: 'Lavage doux' });
  dit('les trois variables du modèle : qui, le rendez-vous en clair, le soin', ['Awa', 'mardi 22 décembre à 10 h 00, C.', 'Lavage doux'], q.variables);
  vrai('le texte au fil pose la question et nomme les trois boutons', q.texte.includes('a-t-il eu lieu ?') && q.texte.includes('Venue, Absente ou Annulé'));
  dit('sans heure ni prénom ni soin : la phrase tient', ['vous', 'lundi 21 décembre', 'le soin prévu'], questionALEquipe({ appel: 'vous', jour: '2026-12-21' }).variables);
}

/* ── ⑮ LA ROUTINE SERVEUR : la copie, les gestes, le webhook, le cron ───── */
{
  const lf = (s: string) => s.replace(/\r\n/g, '\n');
  const entre = (src: string, nom: string): string | null => {
    const ouvre = `/* ⟨${nom}⟩ */\n`;
    const i = src.indexOf(ouvre);
    const k = src.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
    return i < 0 || k < 0 ? null : src.slice(i + ouvre.length, k);
  };
  const original = entre(lf(readFileSync('src/shared/bureau-d-opale-pur.ts', 'utf8')), 'bureau-d-opale');
  const fonction = lf(readFileSync('supabase/functions/cloture-du-jour/index.ts', 'utf8'));
  const webhook = lf(readFileSync('supabase/functions/whatsapp-webhook/index.ts', 'utf8'));
  const sql = lf(readFileSync('supabase/migrations/0305_le_bureau_d_opale.sql', 'utf8'));
  vrai('l original porte son bloc', !!original && original.length > 1000);
  dit('la fonction cloture-du-jour porte la copie du bloc, caractère pour caractère', original, entre(fonction, 'bureau-d-opale'));
  vrai('la copie suit le bloc ⟨cloture-du-jour⟩ dont elle dépend', fonction.indexOf('/* ⟨/cloture-du-jour⟩ */') < fonction.indexOf('/* ⟨bureau-d-opale⟩ */'));
  const boutonOriginal = (original ?? '').slice((original ?? '').indexOf('export const PREFIXE_DU_BOUTON_DU_BUREAU'), (original ?? '').indexOf('\n}\n', (original ?? '').indexOf('export function lisLeBoutonDuBureau')) + 2);
  dit('le webhook porte la copie du bouton du bureau', boutonOriginal, entre(webhook, 'bouton-du-bureau'));
  const routine = fonction.slice(fonction.indexOf('/* ⟨/bureau-d-opale⟩ */'));
  const sectionDuBureau = fonction.slice(fonction.indexOf('/* ══ LE BUREAU D\'OPALE · 25 décembre 2026'), fonction.indexOf('/* ⟨cle-du-cron⟩ */'));
  vrai('la section du bureau existe, avant la clé du cron', sectionDuBureau.length > 2000);
  vrai('le moment « bureau » a son passage, sous le réglage de la direction (mnd_settings.bureau)', routine.includes("if (corps.moment === 'bureau') {") && routine.includes('reglagesDuBureau(') && routine.includes("if (reglagesBureau.mode === 'eteint')"));
  vrai('le mode absent vaut « essai » : rien n est écrit que le compte rendu', routine.includes("const mode: ModeDuBureau = o.mode === 'actif' || o.mode === 'eteint' ? o.mode : 'essai';")
    && routine.includes("if (o.essai) { faits.push({ genre: g.genre, cle: g.cle, dit: `(essai, rien écrit) ${g.dit}` }); continue; }"));
  vrai('la routine joue la règle recopiée : dossiersDuBureau, gestesSeule, rapportDuSoir, comptesDesBoites', ['dossiersDuBureau(faitsDe())', 'gestesSeule(dossiers, { emissionSeule: o.reglages.emissionSeule })', 'rapportDuSoir(finale, faitsDuJour)', 'comptesDesBoites(finale)'].every((t) => routine.includes(t)));
  vrai('chaque geste se relit sur la ligne fraîche (gesteDuBureauToujoursValable) et s écrit sous condition updated_at', routine.includes('gesteDuBureauToujoursValable(g, { ...faitsDe(), rdvs: rdvsFrais, pieces: piecesFraiches })')
    && routine.includes("honoreParGrenat: { le, moment: 'bureau' } };\n        const { data: ecrit } = await sb.from('appointments').update({ data }).eq('id', frais.id).eq('updated_at', frais.updated_at).select('id');")
    && routine.includes("const data = rdvAvecLEtatDit(frais.data ?? {}, g.etat, le, jour, 'equipe');\n        const { data: ecrit } = await sb.from('appointments').update({ data }).eq('id', frais.id).eq('updated_at', frais.updated_at).select('id');"));
  vrai('la routine limite les questions par personne et par passage (questionsAPoser), et dit les écartées dans les passes', routine.includes("const { gardes: gestesDuPassage, ecartes } = questionsAPoser([...gestes, ...gestesDesQuestions], { maitreDe: (id) => rdvs.find((r) => r.id === id)?.maitre, jourDe: (id) => rdvs.find((r) => r.id === id)?.date });")
    && routine.includes("for (const e of ecartes) passes.push({ cle: e.geste.cle, pourquoi: e.pourquoi });\n    for (const g of gestesDuPassage) {") && routine.includes("...(maitre ? { maitre } : {}) };"));
  vrai('la routine n émet jamais une facture : elle passe la main au Trône', routine.includes("if (g.genre === 'emettre-la-facture') { passes.push({ cle: g.cle, pourquoi: 'l’émission d’une facture se fait au Trône (« Valider »)' }); continue; }"));
  vrai('la règle du 14 novembre tient au serveur : seul le reçu part seul', routine.includes("if (g.genre === 'envoyer-le-papier' && g.papier !== 'recu') { passes.push({ cle: g.cle, pourquoi: 'une facture non réglée ne part que par la direction (14 novembre 2026)' }); continue; }"));
  vrai('la question part au maître du rendez-vous, par le modèle WA_TEMPLATE_RDV_A_EU_LIEU, une ligne de salle par rendez-vous', routine.includes("Deno.env.get('WA_TEMPLATE_RDV_A_EU_LIEU')") && routine.includes("const idDeLaQuestion = (rdvId: string): string => `bureau-venue-${rdvId}`") && routine.includes("if (deja && String(deja.data?.statut ?? '') !== 'échec') return { ok: true, appel, deja: true };"));
  vrai('la question part par la salle d attente (colis whatsapp, le facteur) : cette fonction ne parle jamais à Meta, comme la clôture', routine.includes("colis: { genre: 'whatsapp', numero, modele: o.meta.modele, parQui: PAR_QUI_DU_BUREAU, texteAuFil: q.texte, composants },") && !/graph\.facebook\.com/.test(sectionDuBureau));
  vrai('sans modèle, la question ne part pas et la demande ne se note pas (rien de faux au Trône)', routine.includes("if (!o.meta.modele) return { ok: false, motif: 'le modèle WhatsApp de la question (WA_TEMPLATE_RDV_A_EU_LIEU) n’est pas posé' };")
    && routine.includes("if (!r.ok) { passes.push({ cle: g.cle, pourquoi: r.motif }); continue; }\n        if (!lu.demandes.some((x) => x.rdvId === frais.id)"));
  vrai('les trois boutons du modèle portent la charge BUREAU_VENUE', ['venue', 'absente', 'annulee'].every((r) => routine.includes(`chargeDuBoutonDuBureau(o.rdv.id, '${r}')`)));
  vrai('la réponse : le numéro questionné seul, une seule réponse, l état sur le rendez-vous encore « confirmé » sous condition', routine.includes("if (!numero || numeroDuBureau(envoi.data?.numero).slice(-8) !== numero.slice(-8)) return { ok: false, code: 'pas-le-numero-questionne' };")
    && routine.includes("if (d?.reponse) return null;") && routine.includes("if (frais && statut !== 'honoré' && statut !== 'annulé') {") && /rdvAvecLEtatDit\(\(frais as Ligne\)\.data \?\? \{\}, etat, le, jour, 'equipe'\) \}\)\.eq\('id', rdvId\)\.eq\('updated_at'/.test(routine));
  vrai('la réponse est réservée au webhook (clé service)', routine.includes("if (corps.geste === 'bureau-reponse') {\n      if (porte !== 'cron') return json({ ok: false, motif: 'reserve-au-webhook', version: VERSION }, 403);"));
  vrai('le webhook relaie le bouton à cloture-du-jour (geste bureau-reponse) et le tient hors des conversations', webhook.includes("body: JSON.stringify({ geste: 'bureau-reponse', rdvId: b.rdvId, reponse: b.reponse, numero: e.numero }),") && webhook.includes('if (lisLeBoutonDuBureau(e.bouton?.id)) continue;'));
  vrai('le journal et les demandes s écrivent sur ce qu ils sont (relus, écrits sous condition updated_at, trois fois)', routine.includes("async function changeLeDocumentDuBureau<T>(sb: Base, cle: string, transforme: (v: T[]) => T[] | null): Promise<boolean> {\n  for (let essai = 0; essai < 3; essai += 1) {")
    && routine.includes(".eq('key', cle).eq('updated_at', lu.updated_at).select('key')"));
  vrai('le rapport du soir : à 19 h, une fois par jour et par maison, à la direction, jamais à l essai, des nombres seulement', routine.includes('const HEURE_DU_RAPPORT = 19;') && routine.includes("if (!o.essai && (ici.heure === HEURE_DU_RAPPORT || o.rapport === true)) {")
    && routine.includes("const idRapport = `${branche}|${jour}|bureau-rapport`;") && routine.includes("body: corps, url: ADRESSE_DU_BUREAU, tag: ETIQUETTE_DU_BUREAU") && !/previensLaDirectionDuBureau\([^)]*qui\b/.test(routine));
  vrai('le compte rendu de chaque passage s écrit dans clotures_de_grenat, par maison, jour et heure', routine.includes("const idCr = `${branche}|${jour}|bureau-${String(ici.heure).padStart(2, '0')}`;"));
  vrai('la routine lit l horizon entier et toute pièce non soldée, hors fiches d essai', routine.includes(".gte('data->>date', debut).lte('data->>date', o.aujourdhui)") && routine.includes(".neq('data->>status', 'payée')") && routine.includes("const fichesDEssai = new Set(lignesFiches.filter((l) => l.data?.essai === true)"));
  vrai('la routine se dit à GET (version du bureau, le modèle posé ou non, jamais sa valeur)', fonction.includes('bureau: VERSION_DU_BUREAU') && fonction.includes("modeleDeLaQuestion: !!(Deno.env.get('WA_TEMPLATE_RDV_A_EU_LIEU') ?? '').trim(),"));
  vrai('la devise de la fonction est celle de la Maison', fonction.includes("const DEVISE_DU_BUREAU = 'mi nyɔ́ ɖɛkpɛ, votre beauté est déjà là';") && readFileSync('src/shared/identite.ts', 'utf8').includes("export const DEVISE_COMPLETE = 'mi nyɔ́ ɖɛkpɛ, votre beauté est déjà là';"));
  vrai('0305 pose le cron du bureau, chaque heure de 6 h à 19 h UTC, sur cloture-du-jour au moment « bureau », et rien d autre (aucune table)', sql.includes("select cron.schedule('le-bureau-d-opale', '7 6-19 * * *',") && sql.includes(`appelle_fonction_edge('cloture-du-jour', '{"source":"cron","moment":"bureau"}'::jsonb)`)
    && sql.includes("select cron.unschedule(jobid) from cron.job where jobname = 'le-bureau-d-opale';") && !/create table/i.test(sql));
  vrai('aucun nom de cliente dans la fonction, la migration ni le banc : des identifiants et des initiales', !/clientName\s*\}\)/.test(routine) && routine.includes('prenom: initialesDe(lu.nomDe(d.forClientId ?? d.clientId))'));
}

console.log(`\n${n - ko}/${n} vérifications tiennent.`);
process.exit(ko ? 1 : 0);
