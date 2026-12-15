/* Le harnais de `verifie-les-entrees-de-la-vente` (les Portes du paiement,
   V6, 15 décembre 2026) : les règles pures, sans magasin ni écran. Construit
   par esbuild, une panne à la fois. Toutes les données sont inventées. */
import {
  adresseDeLaVente, lisLAdresse, retourDe, retourDit, sansLaFicheDuRendezVous, type LecteursDeLAdresse,
} from '../src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur';
import {
  ouMeneLaCollecte, ouMeneLaLigne, retourALaFiche, retourDuCalendrier, vueDemandee,
  /* La contre-relecture du 15 décembre 2026. */
  DIT_DE_L_ARGENT_EN_LIGNE, annulerLEncaissement, ceQueLaDeclarationOffre, laCaptureEstEcrite, lesEspecesSePosent, partDesEspeces, peutEffacerUnEncaissement, porteUnArgentEnLigne,
} from '../src/apps/trone/routes/vente/caisse/les-entrees-de-la-vente-pur';
import { noteDesEspecesRemises } from '../src/shared/tpe-de-poche-pur';
import { VERS } from '../src/shared/prochaine-action-pur';

let echecs = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const vrai = (nom: string, ok: boolean, detail?: unknown) => dit(nom, true, ok ? true : detail ?? false);

/* ── I. L'ADRESSE DE LA VENTE, LE SEUL CONSTRUCTEUR ── */
dit('le rendez-vous seul : l adresse de VERS.encaisser', VERS.encaisser('r-1'), adresseDeLaVente({ rdv: 'r-1' }));
dit('la capture et les especes voyagent avec lui, encodees', '/caisse?rdv=r%201&capture=wamid.A%2FB&especes=esp-r1-x',
  adresseDeLaVente({ rdv: 'r 1', capture: 'wamid.A/B', especes: 'esp-r1-x' }));
dit('un champ vide ou d espaces ne s ecrit pas', '/caisse?rdv=r-1', adresseDeLaVente({ rdv: ' r-1 ', capture: '  ', especes: '' }));

/* ── II. CE QUE L'ADRESSE LIT : &capture= ET &especes= ── */
type R = { id: string; clientId?: string; branchId?: string; status?: string };
const RDVS: R[] = [
  { id: 'r-1', clientId: 'c1', branchId: 'b1', status: 'honoré' },
  { id: 'r-piece', clientId: 'c1', branchId: 'b1', status: 'honoré' },
  { id: 'r-regle', clientId: 'c1', branchId: 'b1', status: 'honoré' },
];
const PIECES = [
  { id: 'p-reste', clientId: 'c1', branchId: 'b1', kind: 'facture', reste: 5000, rdv: 'r-piece' },
  { id: 'p-regle', clientId: 'c1', branchId: 'b1', kind: 'facture', reste: 0, rdv: 'r-regle' },
];
const CAPTURES: Record<string, { id: string; statut?: string; lecture?: { estUnPaiement?: boolean; montantXof?: number; moyen?: string; jour?: string; reference?: string } }> = {
  'm-ok': { id: 'm-ok', statut: 'a-verifier', lecture: { estUnPaiement: true, montantXof: 20000, moyen: 'virement', jour: '2026-12-14', reference: 'REF-1' } },
  'm-inscrite': { id: 'm-inscrite', statut: 'inscrite', lecture: { estUnPaiement: true, montantXof: 20000, moyen: 'mtn', jour: '2026-12-14' } },
  'm-ecartee': { id: 'm-ecartee', statut: 'ecartee', lecture: { estUnPaiement: true, montantXof: 20000, moyen: 'mtn', jour: '2026-12-14' } },
  'm-pas-paiement': { id: 'm-pas-paiement', statut: 'a-verifier', lecture: { estUnPaiement: false } },
};
const ESPECES: Record<string, { id: string; rdvId?: string; statut?: string; montantXof: number; note: string }> = {
  'e-ok': { id: 'e-ok', rdvId: 'r-1', statut: 'a-remettre', montantXof: 25000, note: 'Espèces remises par Une employée, reçues sur son TPE' },
  'e-recue': { id: 'e-recue', rdvId: 'r-1', statut: 'recue', montantXof: 25000, note: 'x' },
  'e-refusee': { id: 'e-refusee', rdvId: 'r-1', statut: 'refusee', montantXof: 25000, note: 'x' },
  'e-autre': { id: 'e-autre', rdvId: 'r-2', statut: 'a-remettre', montantXof: 25000, note: 'x' },
};
let especesLues = true;
const L: LecteursDeLAdresse = {
  brancheId: 'b1',
  nomDeLaMaison: () => undefined,
  rdv: (id) => RDVS.find((r) => r.id === id),
  cliente: (id) => (id === 'c1' ? { id, branchId: 'b1' } : undefined),
  piece: (id) => PIECES.find((p) => p.id === id),
  pieceDuRdv: (a) => PIECES.find((p) => p.rdv === a.id),
  rdvDeLaPiece: (p) => RDVS.find((r) => r.id === PIECES.find((x) => x.id === p.id)?.rdv),
  resteDeLaPiece: (p) => PIECES.find((x) => x.id === p.id)?.reste ?? 0,
  duDuRdv: () => 25000,
  capture: (id) => CAPTURES[id],
  especes: (id) => (especesLues ? ESPECES[id] : null),
};
const g = (a: Parameters<typeof lisLAdresse>[0], l: LecteursDeLAdresse = L) => {
  const d = lisLAdresse(a, l);
  return d.geste === 'refus' ? ['refus', d.dit, !!d.attendre] : d;
};
dit('la capture lue voyage avec la vente du rendez-vous',
  { geste: 'vente-du-rdv', rdvId: 'r-1', clientId: 'c1', capture: { id: 'm-ok', montantXof: 20000, moyen: 'virement', jour: '2026-12-14', reference: 'REF-1' } },
  g({ rdv: 'r-1', capture: 'm-ok' }));
dit('la capture sur la piece reprise (V3) : la piece et la capture',
  { geste: 'vente-du-rdv', rdvId: 'r-piece', clientId: 'c1', pieceId: 'p-reste', capture: { id: 'm-ok', montantXof: 20000, moyen: 'virement', jour: '2026-12-14', reference: 'REF-1' } },
  g({ rdv: 'r-piece', capture: 'm-ok' }));
dit('une capture deja inscrite ne s encaisse pas deux fois', ['refus', 'Cette capture est déjà inscrite : rien ne s’encaisse deux fois.', false], g({ rdv: 'r-1', capture: 'm-inscrite' }));
dit('une capture ecartee, ou qui n est pas un paiement, est refusee', ['refus', 'refus'], [(g({ rdv: 'r-1', capture: 'm-ecartee' }) as unknown[])[0], (g({ rdv: 'r-1', capture: 'm-pas-paiement' }) as unknown[])[0]]);
dit('une capture pas encore sur le poste attend (l adresse reste)', true, (g({ rdv: 'r-1', capture: 'm-inconnue' }) as unknown[])[2]);
dit('les especes d un TPE voyagent avec la vente, au montant declare, avec leur note',
  { geste: 'vente-du-rdv', rdvId: 'r-1', clientId: 'c1', especes: { id: 'e-ok', montantXof: 25000, note: 'Espèces remises par Une employée, reçues sur son TPE' } },
  g({ rdv: 'r-1', especes: 'e-ok' }));
dit('des especes deja recues ne se posent pas deux fois', ['refus', 'Ces espèces sont déjà reçues et inscrites : rien ne s’encaisse deux fois.', false], g({ rdv: 'r-1', especes: 'e-recue' }));
dit('des especes notees non remises : rien a poser', 'refus', (g({ rdv: 'r-1', especes: 'e-refusee' }) as unknown[])[0]);
dit('des especes d un autre rendez-vous : refusees', 'refus', (g({ rdv: 'r-1', especes: 'e-autre' }) as unknown[])[0]);
dit('une declaration qui n est plus a remettre : refusee, sans attendre', ['refus', 'Cette déclaration d’espèces n’est plus à remettre : rien à poser.', false], g({ rdv: 'r-1', especes: 'e-inconnue' }));
especesLues = false;
dit('les especes pas encore lues : on attend', true, (g({ rdv: 'r-1', especes: 'e-ok' }) as unknown[])[2]);
especesLues = true;
dit('un rituel deja regle refuse une capture (il ne s ouvre que pour sa Gamme ou son pourboire, V7)', ['refus', 'Ce rituel est déjà réglé.', false], g({ rdv: 'r-regle', capture: 'm-ok' }));
dit('un poste qui ne lit ni captures ni especes le dit', ['refus', 'refus'],
  [(g({ rdv: 'r-1', capture: 'm-ok' }, { ...L, capture: undefined }) as unknown[])[0], (g({ rdv: 'r-1', especes: 'e-ok' }, { ...L, especes: undefined }) as unknown[])[0]]);
dit('sans capture ni especes : la vente d aujourd hui, rien de plus', { geste: 'vente-du-rdv', rdvId: 'r-1', clientId: 'c1' }, g({ rdv: 'r-1' }));

/* ── III. LE RETOUR RAMÈNE À L'ÉCRAN, SEULEMENT (risque 1) ── */
dit('un retour qui porte rdv= ou confirmer= les perd ; le jour, la vue, la fiche restent',
  ['/calendrier', '/calendrier?jour=2026-12-15&vue=semaine', '/customers?id=c1&focus=compte', '/conversations?n=22990000000', '/calendrier?jour=2026-12-15#x'],
  [retourDe({ retour: '/calendrier?rdv=r-1' }), retourDe({ retour: '/calendrier?jour=2026-12-15&rdv=r-1&vue=semaine&confirmer=1' }),
    retourDe({ retour: '/customers?id=c1&focus=compte' }), retourDe({ retour: '/conversations?n=22990000000' }), sansLaFicheDuRendezVous('/calendrier?jour=2026-12-15&rdv=r-1#x')]);
dit('la Caisse et l ailleurs restent refuses', [null, null], [retourDe({ retour: '/caisse?rdv=r-1' }), retourDe({ retour: '//ailleurs.example' })]);

/* ── IV. « RETOUR » NOMME CHAQUE ÉCRAN DE DÉPART ── */
const ECRANS: [string, string][] = [
  ['/', 'Retour à Aujourd’hui'],
  [retourDuCalendrier('2026-12-15', 'semaine'), 'Retour au Calendrier'],
  ['/carnet', 'Retour au Carnet'],
  [retourALaFiche('c1'), 'Retour à sa fiche'],
  ['/tableau-de-bord', 'Retour au Tableau de bord'],
  ['/bilan-mensuel', 'Retour au bilan du mois'],
  ['/comptes', 'Retour aux comptes'],
  ['/la-journee', 'Retour à La journée'],
  ['/encaissements', 'Retour aux encaissements'],
  ['/mtn', 'Retour à MTN MoMo'],
  ['/tpe-de-poche', 'Retour au TPE de poche'],
  ['/conversations?n=22990000000', 'Retour à la conversation'],
  ['/perle?vue=conversations&n=22990000000', 'Retour à la conversation'],
];
dit('chaque ecran de depart a son « Retour »', ECRANS.map(([, d]) => d), ECRANS.map(([c]) => retourDit(c)));
dit('le retour du Calendrier : son jour et sa vue (la semaine reste la semaine)',
  ['/calendrier?jour=2026-12-15', '/calendrier?jour=2026-12-15&vue=semaine', '/calendrier?jour=2026-12-15&vue=mois'],
  [retourDuCalendrier('2026-12-15', 'jour'), retourDuCalendrier('2026-12-15', 'semaine'), retourDuCalendrier('2026-12-15', 'mois')]);
dit('la vue demandee par l adresse', ['jour', 'semaine', 'mois', 'jour'], [vueDemandee(null), vueDemandee('semaine'), vueDemandee('mois'), vueDemandee('annee')]);
dit('le retour a sa fiche ouvre la section Compte', '/customers?id=c%201&focus=compte', retourALaFiche('c 1'));

/* ── V. LES ENCAISSEMENTS OUVRENT LA PIÈCE, JAMAIS SANS ELLE (critique 5.1) ── */
const lignes = (pieces: string[], rdvs: { id: string; piece?: string; paye: number }[]) => ({
  pieceExiste: (id: string) => pieces.includes(id),
  rdvExiste: (id: string) => rdvs.some((r) => r.id === id),
  pieceDuRdv: (id: string) => rdvs.find((r) => r.id === id)?.piece,
  payeXof: (id: string) => rdvs.find((r) => r.id === id)?.paye ?? 0,
});
const O = lignes(['p-1', 'p-2'], [{ id: 'r-a', piece: 'p-2', paye: 10000 }, { id: 'r-b', paye: 25000 }, { id: 'r-c', paye: 0 }, { id: 'r-d', piece: 'p-absente', paye: 0 }]);
dit('une ligne qui nomme sa piece l ouvre', { vers: 'facture', pieceId: 'p-1' }, ouMeneLaLigne({ invoiceId: 'p-1', apptId: 'r-a' }, O));
dit('un versement de rituel : la piece de son rendez-vous', { vers: 'facture', pieceId: 'p-2' }, ouMeneLaLigne({ apptId: 'r-a' }, O));
dit('un rituel regle sans piece : on emet d abord, puis Factures', { vers: 'emettre-puis-facture', rdvId: 'r-b' }, ouMeneLaLigne({ apptId: 'r-b' }, O));
dit('un rituel sans argent ni piece : sa fiche', { vers: 'rdv', rdvId: 'r-c' }, ouMeneLaLigne({ apptId: 'r-c' }, O));
dit('une piece que ce poste n a pas : jamais Factures', [{ vers: 'rdv', rdvId: 'r-d' }, { vers: 'rien' }, { vers: 'carnet' }],
  [ouMeneLaLigne({ apptId: 'r-d' }, O), ouMeneLaLigne({ invoiceId: 'p-absente' }, O), ouMeneLaLigne({ invoiceId: 'p-absente', apptId: 'r-inconnu' }, O)]);
{
  /* Tous les cas croisés : aucune issue « facture » ne nomme une pièce absente. */
  let fautes = 0;
  for (const inv of [undefined, 'p-1', 'p-absente']) for (const appt of [undefined, 'r-a', 'r-b', 'r-c', 'r-d', 'r-inconnu']) {
    const ou = ouMeneLaLigne({ invoiceId: inv, apptId: appt }, O);
    if (ou.vers === 'facture' && !O.pieceExiste(ou.pieceId)) fautes += 1;
  }
  dit('aucune ligne n envoie a /factures?id= sans piece (18 cas croises)', 0, fautes);
}

/* ── VI. LES COLLECTES MTN À RAPPROCHER (critique 5.2) : depuis V7, la vente,
   par le chemin de la direction (`&collecte=`), jamais comme un reste à
   encaisser ; rapprochée, sa pièce. ── */
dit('une collecte « a rapprocher » va au rapprochement de la direction, meme avec un reste', { vers: 'rapprocher', rdvId: 'r-1', reference: 'ref-1' },
  ouMeneLaCollecte({ reference: 'REF-1', rdv_id: 'r-1', etat: 'recu', a_rapprocher: 'deja_reglee' }, { rdvExiste: true, resteXof: 25000, pieceId: 'p-1' }));
dit('une collecte deja rapprochee mene a sa piece', { vers: 'facture', pieceId: 'p-2' },
  ouMeneLaCollecte({ reference: 'ref-1', rdv_id: 'r-1', etat: 'recu', a_rapprocher: 'deja_reglee' }, { rdvExiste: true, resteXof: 25000, pieceId: 'p-1', rapprocheeSur: 'p-2' }));
dit('rien de recu et un reste du : la vente', { vers: 'vente', rdvId: 'r-1' }, ouMeneLaCollecte({ rdv_id: 'r-1', etat: 'refuse' }, { rdvExiste: true, resteXof: 25000 }));
dit('recu et pose : sa piece', { vers: 'facture', pieceId: 'p-1' }, ouMeneLaCollecte({ rdv_id: 'r-1', etat: 'recu' }, { rdvExiste: true, resteXof: 0, pieceId: 'p-1' }));
dit('recu sans piece sur ce poste, sans rendez-vous, rendez-vous absent : rien, dit', ['rien', 'rien', 'rien'],
  [ouMeneLaCollecte({ rdv_id: 'r-1', etat: 'recu' }, { rdvExiste: true, resteXof: 25000 }).vers,
    ouMeneLaCollecte({ rdv_id: null, etat: 'refuse' }, { rdvExiste: false, resteXof: 0 }).vers,
    ouMeneLaCollecte({ rdv_id: 'r-1', etat: 'refuse' }, { rdvExiste: false, resteXof: 25000 }).vers]);
{
  let fautes = 0;
  for (const etat of ['demande', 'attente', 'recu', 'refuse', 'expire']) for (const ar of [null, 'deja_reglee', 'reste_change']) for (const reste of [0, 25000]) for (const piece of [undefined, 'p-1']) {
    const ou = ouMeneLaCollecte({ rdv_id: 'r-1', etat, a_rapprocher: ar }, { rdvExiste: true, resteXof: reste, pieceId: piece });
    if (ou.vers === 'vente' && (etat === 'recu' || reste <= 0)) fautes += 1;
    if (etat === 'recu' && ar && ou.vers !== 'rapprocher') fautes += 1;
  }
  dit('aucun argent recu par MTN ne va a la vente comme un reste ; « a rapprocher » va au rapprochement (60 cas croises)', 0, fautes);
}

/* ── VII. LA NOTE DES ESPÈCES REMISES : celle que la fenêtre écrivait (P2) ── */
const argent = (n: number) => `${n.toLocaleString('fr-FR').replace(/ /g, ' ')} F`;
const vieilleNote = (l: { nom: string; source?: string | null; moyen?: string | null; pourboire_xof?: number | null }, appareil?: string) => (l.source === 'whatsapp'
  ? `${l.moyen === 'mtn-employe' ? `MoMo reçu sur le numéro de ${l.nom}` : `Espèces remises par ${l.nom}`}, déclaré sur WhatsApp${(Number(l.pourboire_xof) || 0) > 0 ? ` ; pourboire de ${argent(Number(l.pourboire_xof) || 0)} remis aussi, à porter à l’étape Pourboire` : ''}`
  : `Espèces remises par ${l.nom}, reçues sur son TPE${appareil ? ` (${appareil})` : ''}`);
const CAS = [
  { nom: 'Une employée', source: 'tpe' as const, moyen: 'especes' as const, pourboire_xof: 0 },
  { nom: 'Une employée', source: null, moyen: null, pourboire_xof: null },
  { nom: 'Une employée', source: 'whatsapp' as const, moyen: 'especes' as const, pourboire_xof: 2000 },
  { nom: 'Une employée', source: 'whatsapp' as const, moyen: 'mtn-employe' as const, pourboire_xof: 0 },
];
dit('la note des especes est mot pour mot celle de la fenetre (TPE, appareil, WhatsApp, MoMo de l employee, pourboire)',
  CAS.flatMap((c) => [vieilleNote(c, 'Téléphone A'), vieilleNote(c)]),
  CAS.flatMap((c) => [noteDesEspecesRemises(c, { appareil: 'Téléphone A', argent }), noteDesEspecesRemises(c, { argent })]));
vrai('la note dit toujours qui a remis l argent', CAS.every((c) => noteDesEspecesRemises(c, { argent }).includes('Une employée')));

/* ══ VIII. LA CONTRE-RELECTURE DU 15 DÉCEMBRE 2026 ══ */
/* Constat 1 : effacer un encaissement, le souverain seul (0156). */
dit('C1 effacer un encaissement : le souverain seul, jamais le gerant (0156 lui refuse la piece payee)', [true, false, false, false],
  ['souverain', 'gerant', 'maitre', undefined].map((r) => peutEffacerUnEncaissement(r)));
dit('C1 « Annuler l encaissement » : cache au gerant, a l equipe, sur un rendez-vous qui n a rien recu ; offert au souverain',
  ['cache', 'cache', 'cache', 'offert'],
  [annulerLEncaissement({ role: 'gerant', payeXof: 25000, enLigne: false }).geste, annulerLEncaissement({ role: 'maitre', payeXof: 25000, enLigne: false }).geste,
    annulerLEncaissement({ role: 'souverain', payeXof: 0, enLigne: false }).geste, annulerLEncaissement({ role: 'souverain', payeXof: 25000, enLigne: false }).geste]);
/* Constat 8 : un argent reçu en ligne ne s'annule pas d'ici. */
dit('C8 un argent recu en ligne (trace en ligne, mtn-, kkia-, reg-, sur la piece ou au carnet) se reconnait ; le comptoir non',
  [true, true, true, true, true, false],
  [porteUnArgentEnLigne([{ reglementsEnLigne: [{ id: 'x' }], payments: [] }]), porteUnArgentEnLigne([{ payments: [{ id: 'mtn-1' }] }]),
    porteUnArgentEnLigne([{ payments: [{ id: 'kkia-1' }] }]), porteUnArgentEnLigne([{ payments: [{ id: 'reg-1' }] }]),
    porteUnArgentEnLigne([], [{ id: 'mtn-2' }]), porteUnArgentEnLigne([{ payments: [{ id: 'ip-1' }] }], [{ id: 'ip-2' }])]);
dit('C8 le souverain, devant un argent recu en ligne : refuse, renvoye aux Encaissements', { geste: 'en-ligne', dit: DIT_DE_L_ARGENT_EN_LIGNE },
  annulerLEncaissement({ role: 'souverain', payeXof: 25000, enLigne: true }));
vrai('C8 la phrase nomme la voie : Encaissements, « Supprimer », un motif', /Encaissements, « Supprimer », avec un motif/.test(DIT_DE_L_ARGENT_EN_LIGNE));
/* Constat 3 : une part par déclaration, jamais deux. */
dit('C3 la part des especes porte l identifiant de sa declaration', 'esp-esp-r1-x', partDesEspeces('esp-r1-x'));
dit('C3 une declaration dont une piece porte deja la part : refusee, renvoyee au TPE de poche', 'refus',
  (g({ rdv: 'r-1', especes: 'e-posee' }, { ...L, especes: (id) => (id === 'e-posee' ? { ...ESPECES['e-ok'], id, dejaPosee: true } : undefined) }) as unknown[])[0]);
dit('C3 le TPE de poche : « Marquer recue » quand la part est deja ecrite ou que le rituel ne doit plus rien ; sinon « Encaisser »',
  ['marquer-recue', 'marquer-recue', 'encaisser', 'encaisser'],
  [ceQueLaDeclarationOffre({ partPosee: true, resteXof: 25000 }), ceQueLaDeclarationOffre({ partPosee: false, resteXof: 0 }),
    ceQueLaDeclarationOffre({ partPosee: false, resteXof: 25000 }), ceQueLaDeclarationOffre({ partPosee: false, resteXof: null })]);
/* Constat 4 : la déclaration se pose entière, ou pas du tout. */
dit('C4 au-dela du reste, rien n est pose, l ecart se dit', { refus: `${argent(30000)} déclarés, ${argent(25000)} dus : réglez l’écart avec la directrice. Rien n’est posé.` }, lesEspecesSePosent(30000, 25000, argent));
dit('C4 dans le reste, la declaration entiere', [{ pose: 25000 }, { pose: 20000 }], [lesEspecesSePosent(25000, 25000, argent), lesEspecesSePosent(20000, 25000, argent)]);
dit('C4 rien de declare, ou rien de du : rien n est pose', ['refus', 'refus'], [Object.keys(lesEspecesSePosent(0, 25000, argent))[0], Object.keys(lesEspecesSePosent(25000, 0, argent))[0]]);
/* Constat 11 : la capture n'est inscrite que si son versement est écrit. */
const CONNUS = new Set(['ip-avant']);
dit('C11 la capture est ecrite : un versement neuf, de l argent, au moyen lu', [true, false, false, false, true],
  [laCaptureEstEcrite({ versements: [{ id: 'ip-avant', method: 'Virement bancaire', amountXof: 25000 }, { id: 'ip-neuf', method: 'Virement bancaire', amountXof: 25000 }], connus: CONNUS, methode: 'Virement bancaire' }),
    laCaptureEstEcrite({ versements: [{ id: 'ip-avant', method: 'Virement bancaire', amountXof: 25000 }], connus: CONNUS, methode: 'Virement bancaire' }),
    laCaptureEstEcrite({ versements: [{ id: 'ip-neuf', method: 'Avoir', amountXof: 25000 }], connus: CONNUS }),
    laCaptureEstEcrite({ versements: [{ id: 'ip-neuf', method: 'Espèces', amountXof: 25000 }], connus: CONNUS, methode: 'Virement bancaire' }),
    laCaptureEstEcrite({ versements: [{ id: 'ip-neuf', method: 'Espèces', amountXof: 25000 }], connus: CONNUS })]);

console.log(`\n${echecs ? `${echecs} épreuve(s) en échec.` : 'Toutes les épreuves des entrées passent.'}`);
process.exit(echecs ? 1 : 0);
