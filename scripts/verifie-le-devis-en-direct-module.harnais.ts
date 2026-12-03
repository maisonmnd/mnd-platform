/* LE DEVIS EN DIRECT, SON MODULE — la règle de la file (3 décembre 2026).
   Lancé par `scripts/verifie-le-devis-en-direct-module.mjs`. */
import { etapeDuDevis, laFileDuJour, plusPetitPrix, heureDuRdv, heureDeMaintenant, SANS_REPONSE_MS } from '../src/shared/le-devis-en-direct-pur';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${JSON.stringify(obtenu)} (attendu ${JSON.stringify(attendu)})`}`);
};

const MAINTENANT = Date.parse('2026-12-03T14:00:00+01:00');
const il = (min: number) => new Date(MAINTENANT - min * 60_000).toISOString();
const AUJ = '2026-12-03';

/* ── L'étape d'un devis parti ── */
dit('envoye il y a 10 min : envoye, en attente qu elle l ouvre', [1, ''], (({ etape, ton }) => [etape, ton])(etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(10), envoyeLe: il(10) } }, MAINTENANT)));
dit('envoye il y a une heure sans etre ouvert : a relancer, en attente (D5)', [1, 'attente', true],
  (({ etape, ton, dit: d }) => [etape, ton, /à relancer/.test(d)])(etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(61), envoyeLe: il(61) } }, MAINTENANT)));
dit('le seuil est d une heure', 60 * 60 * 1000, SANS_REPONSE_MS);
dit('ouvert : etape 2', 2, etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(90), ouvertLe: il(80) } }, MAINTENANT).etape);
dit('valide : etape 3', 3, etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(90), ouvertLe: il(80), valideLe: il(70) } }, MAINTENANT).etape);
dit('accepte : etape 4, en attente de sa place', [4, 'attente'], (({ etape, ton }) => [etape, ton])(etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(90), accepteLe: il(60) } }, MAINTENANT)));
dit('place choisie : etape 5, l acompte attendu', [5, 'attente'], (({ etape, ton }) => [etape, ton])(etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(90), place: { jour: '2026-12-09', heure: '14 h' }, placeLe: il(50) } }, MAINTENANT)));
dit('acompte regle : etape 6, ok', [6, 'ok', 'Place confirmée · acompte réglé'],
  (({ etape, ton, dit: d }) => [etape, ton, d])(etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(90), place: { jour: '2026-12-09', heure: '14 h' }, paiement: { le: il(40), montantXof: 15000, moyen: 'en-ligne' } } }, MAINTENANT)));
dit('reglera a l accueil : etape 6, dit l accueil', 'Place confirmée · réglera à l’accueil',
  etapeDuDevis({ lienDuDevis: { jeton: 'j', creeLe: il(90), paiement: { le: il(40), montantXof: 0, moyen: 'accueil' } } }, MAINTENANT).dit);

/* ── La file ── */
const offre = (prix: number[]) => ({ modeles: prix.map((xof, i) => ({ id: `m${i}`, nom: `Modèle ${i}`, xof })), options: [] });
const piece = (id: string, date: string, lien: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  kind: 'devis' as const, apptId: id, branchId: 'maison', date, clientId: `c-${id}`, clientName: `Cliente ${id}`,
  lienDuDevis: { jeton: `j-${id}`, ...lien } as never, devisDuFauteuil: offre([45000, 52000]) as never, ...extra,
});
const rdv = (id: string, date: string, time: string, extra: Record<string, unknown> = {}) => ({ id, branchId: 'maison', clientId: `c-${id}`, clientName: `Cliente ${id}`, date, time, status: 'confirmé' as const, ...extra });
const pieces = [
  piece('a', AUJ, { creeLe: il(20), envoyeLe: il(20) }),
  piece('b', AUJ, { creeLe: il(120), envoyeLe: il(120) }),
  piece('c', '2026-11-30', { creeLe: il(3 * 24 * 60), ouvertLe: il(3 * 24 * 60 - 10), accepteLe: il(3 * 24 * 60 - 5) }),
  piece('d', '2026-11-30', { creeLe: il(3 * 24 * 60), paiement: { le: il(3 * 24 * 60 - 5), montantXof: 1, moyen: 'en-ligne' } }),
  piece('e', '2026-11-10', { creeLe: il(23 * 24 * 60) }),
  piece('f', AUJ, { creeLe: il(5) }, { branchId: 'autre' }),
  piece('g', AUJ, { creeLe: il(30), ouvertLe: il(25), valideLe: il(24) }, { choixDeLaCliente: { modele: 'm1' } }),
  { ...piece('h', AUJ, { creeLe: il(5) }), kind: 'facture' as const },
];
const rdvs = [
  rdv('a', AUJ, '13:30'), rdv('b', AUJ, '11:00'), rdv('c', '2026-11-30', '10:00'), rdv('g', AUJ, '13:00'),
  rdv('r', AUJ, '14:00', { devisARelire: { offre: offre([60000, 40000]), par: 'Maître', le: il(3) } }),
  rdv('x', AUJ, '15:00', { status: 'annulé', devisARelire: { offre: offre([1000]), le: il(2) } }),
  rdv('y', AUJ, '15:00', { branchId: 'autre', devisARelire: { offre: offre([1000]), le: il(2) } }),
];
const file = laFileDuJour({ pieces: pieces as never, rdvs: rdvs as never, branchId: 'maison', aujourdhui: AUJ, maintenant: MAINTENANT, nomDe: (_id, repli) => repli ?? '?' });
dit('la file : les devis du jour, l accepte d il y a trois jours, le devis a relire ; ni le fini ancien, ni le perime, ni une autre maison, ni une facture, ni un rendez-vous annule',
  ['a', 'b', 'c', 'g', 'r'].sort(), file.map((l) => l.apptId).sort());
dit('en tete : ce qui attend une main (a relire, a relancer), puis le plus recent', ['r', 'b'], file.slice(0, 2).map((l) => l.apptId));
dit('le devis a relire dit l accueil et son heure, prix des 40 000', [0, 'attente', true, 40000],
  (({ etape, ton, dit: d, montantXof }) => [etape, ton, /À relire par l’accueil · composé à \d\d h \d\d/.test(d), montantXof])(file.find((l) => l.apptId === 'r')!));
dit('le prix d une ligne : son modele choisi, sinon le plus petit propose', [52000, 45000], [file.find((l) => l.apptId === 'g')!.montantXof, file.find((l) => l.apptId === 'a')!.montantXof]);
dit('le rendez-vous se dit : aujourd hui a son heure, ou son jour', ['Aujourd’hui · 13 h 30', '30 nov.'], [file.find((l) => l.apptId === 'a')!.rdv, file.find((l) => l.apptId === 'c')!.rdv.split(' · ')[0]]);
dit('plus petit prix : 0 sans modele', [0, 40000], [plusPetitPrix([]), plusPetitPrix([{ xof: 60000 }, { xof: 40000 }])]);
dit('l heure d un rendez-vous : 9:05 -> 09 h 05 ; rien sans heure', ['09 h 05', ''], [heureDuRdv('9:05'), heureDuRdv('')]);
dit('la consultation posee a l instant : aux cinq minutes d avant', '14:05', heureDeMaintenant(new Date(2026, 11, 3, 14, 9)));

console.log(ko === 0 ? `\nLa file du Devis en direct tient : ${n} epreuves.` : `\n${ko} ECHEC(S) sur ${n}.`);
process.exit(ko === 0 ? 0 : 1);
