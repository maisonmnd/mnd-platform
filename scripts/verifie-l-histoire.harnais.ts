/* LA FICHE ET LA LISTE, ÉPROUVÉES : 1er décembre 2026 (La prochaine action, lot 2).
   `node scripts/verifie-l-histoire.mjs` (et `--prouve`).

   1. La recherche (C10) : sans accents ni majuscules, les lettres fon, le
      téléphone avec ou sans indicatif, avec ou sans le « 01 » béninois, dans
      le premier comme dans le second numéro ; d'accord avec `telephoneNormalise`.
   2. Son histoire (C11) : tout mêlé, du plus récent au plus ancien, un échange
      WhatsApp par jour (de Cotonou), la facture d'une séance lue sur sa séance,
      chaque ligne vers son écran, les puces.
   3. Les écrans : la liste cherche dans toutes les clientes, « Ce qui l'attend »
      lit le socle, Dépensé se tait pour qui ne voit pas les prix, la fiche est
      une page qui déclare son contexte, ses sections, son histoire par trente.
   Les clientes sont inventées. */
import { readFileSync } from 'node:fs';
import {
  chiffresInternationaux, coeurDuNumero, laClienteRepond, memeNumero, numeroRepond, numeroVoile, plat, rechercheEnCours,
} from '../src/shared/recherche-des-clientes-pur';
import {
  PAR_PAGE_DE_L_HISTOIRE, aCotonou, compteParFiltre, court, filtreLHistoire, histoireDe, type EntreesDeLHistoire,
} from '../src/shared/histoire-pur';
import { telephoneNormalise } from '../src/shared/demandes';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const a = JSON.stringify(attendu); const o = JSON.stringify(obtenu);
  if (a === o) console.log(`OK    ${nom}`);
  else { ko++; console.log(`ECHEC ${nom}\n       obtenu  ${o}\n       attendu ${a}`); }
};
const lis = (f: string) => readFileSync(f, 'utf8');
const sansCommentaires = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

/* ══ 1. LA RECHERCHE ═══════════════════════════════════════════════════════ */
const H = { name: 'Houéfa Dansou', phone: '+229 01 97 12 41 27' };
const S = { name: 'Sɛ́na Ahouandjinou', phone: '+229 96 55 01 19' };                  // ancien numéro, huit chiffres
const K = { name: 'Kossiwa Nonvignon', phone: '+229 01 61 04 04 56', phone2: '+33 6 12 34 56 78', prenomUsage: 'Kossi' };
const O = { name: 'Olaïtan Hounkpè', phone: '0190664200' };                           // tapé sans indicatif
const qui = (q: string) => [H, S, K, O].filter((c) => laClienteRepond(c, q)).map((c) => c.name.split(' ')[0]);

dit('les accents et les majuscules ne comptent pas', [['Houéfa'], ['Houéfa'], ['Olaïtan'], ['Houéfa'], ['Houéfa', 'Sɛ́na', 'Olaïtan']], [
  qui('houe'), qui('HOUÉFA'), qui('olaitan hounkpe'), qui('dansou houe'), qui('Hou'),
]);
dit('les lettres fon se cherchent par leur sœur latine', [['Sɛ́na'], 'sena ahouandjinou'], [qui('sena'), plat('Sɛ́na Ahouandjinou')]);
dit('le prénom d’usage répond aussi', ['Kossiwa'], qui('kossi'));
dit('la fin du numéro, telle que la liste la montre', [['Houéfa'], ['Houéfa']], [qui('4127'), qui('41 27')]);
dit('avec ou sans l’indicatif, avec ou sans le « 01 »', [['Houéfa'], ['Houéfa'], ['Houéfa'], ['Houéfa'], ['Houéfa'], ['Houéfa']], [
  qui('97124127'), qui('0197124127'), qui('+229 97 12 41 27'), qui('+229 01 97 12 41 27'), qui('00229 0197124127'), qui('2290197124127'),
]);
dit('un ancien numéro à huit chiffres se trouve avec le « 01 » d’aujourd’hui', [['Sɛ́na'], ['Sɛ́na'], ['Sɛ́na']], [
  qui('0196550119'), qui('96550119'), qui('+2290196550119'),
]);
dit('un numéro tapé sans indicatif sur la fiche se trouve avec', [['Olaïtan'], ['Olaïtan']], [qui('+229 01 90 66 42 00'), qui('90664200')]);
dit('le second numéro répond, et le numéro d’ailleurs sans son 0', [['Kossiwa'], ['Kossiwa'], ['Kossiwa']], [
  qui('0612345678'), qui('+33 6 12 34 56 78'), qui('5678'),
]);
dit('le nom et le numéro ensemble ; un faux numéro ne répond pas', [['Kossiwa'], [], []], [qui('kossiwa 0456'), qui('kossiwa 4127'), qui('4128 99')]);
dit('un chiffre seul ne trie rien ; vide, tout le monde', [4, 4, false, true], [qui('4').length, qui('  ').length, rechercheEnCours('  '), rechercheEnCours('h')]);
const NUMEROS = ['97124127', '0197124127', '+229 01 97 12 41 27', '+22997124127', '00229 97 12 41 27', '+33 6 12 34 56 78'];
dit('d’accord avec telephoneNormalise : même cœur de numéro', NUMEROS.map(() => true),
  NUMEROS.map((n) => coeurDuNumero(telephoneNormalise(n)) === coeurDuNumero(n)));
dit('memeNumero : deux écritures, un numéro ; deux numéros, non', [true, true, false, false], [
  memeNumero('+229 01 97 12 41 27', '97124127'), memeNumero('+22997124127', '0197124127'),
  memeNumero('+229 01 97 12 41 27', '+229 01 97 12 41 28'), memeNumero('', ''),
]);
dit('le numéro voilé de la liste', ['01 •• •• 41 27', '•• •• 01 19', '+33 •• •• 56 78', ''], [
  numeroVoile(H.phone), numeroVoile(S.phone), numeroVoile(K.phone2), numeroVoile(''),
]);
dit('les chiffres internationaux', ['2290197124127', '2290197124127', '33612345678'], [
  chiffresInternationaux('97124127'), chiffresInternationaux('0197124127'), chiffresInternationaux('+33 6 12 34 56 78'),
]);
dit('numeroRepond exige deux chiffres', [false, true], [numeroRepond(H.phone, '7'), numeroRepond(H.phone, '27')]);

/* ══ 2. SON HISTOIRE ═══════════════════════════════════════════════════════ */
const E: EntreesDeLHistoire = {
  aujourdhui: '2026-12-01',
  rdvs: [
    { id: 'r1', date: '2026-11-12', time: '10:00', status: 'honoré', soin: 'SÍNSIN™ Essentiel (entretien)', maitre: 'Team', note: 'Sommet fragile' },
    { id: 'r2', date: '2026-12-03', time: '14:00', status: 'confirmé', soin: 'Entretien', maitre: 'Expert', serie: { index: 2, total: 3 } },
    { id: 'r3', date: '2026-10-02', time: '09:00', status: 'annulé', soin: 'Couleur', maitre: 'Expert' },
    { id: 'r4', date: '2026-11-20', time: '11:00', status: 'en attente', soin: 'Lavage' },
    { id: 'r5', date: '2026-10-10', time: '15:00', status: 'honoré', soin: 'YÈKPÈ™ Couleur', maitre: 'Expert', reste: true },
  ],
  pieces: [
    { id: 'f1', kind: 'facture', number: 'F-1184', date: '2026-11-12', status: 'payée', quoi: 'SÍNSIN™', rdvId: 'r1' },
    { id: 'f2', kind: 'facture', number: 'F-1190', date: '2026-11-15', status: 'envoyée', quoi: 'Huile', reste: true },
    { id: 'd1', kind: 'devis', number: 'D-0042', date: '2026-10-03', status: 'acceptée', quoi: 'Couleur' },
  ],
  notes: [{ id: 'n1', at: '2026-11-25T08:00:00Z', auteur: 'Gérard', texte: 'Préfère le samedi', mienne: true }],
  messages: [
    { quand: '2026-11-27T09:00:00Z', sens: 'entrant', texte: 'Bonjour', numero: '+2290197124127' },
    { quand: '2026-11-27T09:05:00Z', sens: 'sortant', texte: 'Bonjour Madame', numero: '+2290197124127' },
    { quand: '2026-11-27T09:20:00Z', sens: 'entrant', texte: 'Vous avez une place samedi ?', numero: '+2290197124127' },
    { quand: '2026-11-30T23:30:00Z', sens: 'sortant', texte: 'Votre rappel', numero: '+2290197124127' },
  ],
  demandes: [{ id: 'q1', createdAt: '2026-11-27T08:00:00Z', source: 'site', besoin: 'reparation', mot: 'Elles s’affinent au sommet' }],
  consultations: [{ id: 'c1', createdAt: '2026-09-01T10:00:00Z', parcours: 'sos', status: 'traitée', modalite: 'visio' }],
  visios: [{ id: 'v1', debut: '2026-11-29T09:00:00Z', statut: 'tenue', rdvId: null, suite: 'devis' }, { id: 'v2', debut: '2026-12-04T15:00:00Z', statut: 'réservée', rdvId: 'r9' }],
};
const H1 = histoireDe(E);
dit('tout est mêlé, du plus récent au plus ancien ; la facture d’une séance ne fait pas sa ligne', [
  'visio:v2', 'rdv:r2', 'wa:2026-12-01', 'visio:v1', 'wa:2026-11-27', 'demande:q1', 'note:n1', 'rdv:r4', 'piece:f2',
  'note-rdv:r1', 'rdv:r1', 'rdv:r5', 'piece:d1', 'rdv:r3', 'consultation:c1',
], H1.map((x) => x.cle));
dit('un échange WhatsApp par jour de Cotonou (23 h 30 à Londres, c’est déjà demain)', [
  ['wa:2026-12-01', 'La Maison lui écrit', '1 message · « Votre rappel »'],
  ['wa:2026-11-27', 'Échange avec la Maison', '3 messages · « Vous avez une place samedi ? »'],
], H1.filter((x) => x.sorte === 'whatsapp').map((x) => [x.cle, x.titre, x.detail]));
dit('les rendez-vous : la séance réglée et sa facture, l’à-venir et sa série, l’annulé, le non clos, le reste dû', [
  ['Séance', 'SÍNSIN™ Essentiel (entretien) · Team', 'Réglée · facture F-1184', '/factures?id=f1'],
  ['Rendez-vous', 'Entretien · Expert', '14:00 · confirmé · séance 2/3', true],
  ['Annulé', 'Annulé · il était à 09:00'],
  ['Rendez-vous', 'Pas encore clos'],
  ['Séance', 'Reste à régler'],
], [
  (() => { const x = H1.find((y) => y.cle === 'rdv:r1')!; return [x.genre, x.titre, x.detail, x.second?.adresse]; })(),
  (() => { const x = H1.find((y) => y.cle === 'rdv:r2')!; return [x.genre, x.titre, x.detail, x.aVenir]; })(),
  (() => { const x = H1.find((y) => y.cle === 'rdv:r3')!; return [x.genre, x.detail]; })(),
  (() => { const x = H1.find((y) => y.cle === 'rdv:r4')!; return [x.genre, x.detail]; })(),
  (() => { const x = H1.find((y) => y.cle === 'rdv:r5')!; return [x.genre, x.detail]; })(),
]);
dit('chaque ligne mène à son écran', [
  { rdvId: 'r1' }, { rdvId: 'r1' }, { adresse: '/factures?id=d1' }, { adresse: '/factures?id=f2' }, { adresse: '/demandes?d=q1' },
  { adresse: '/conversations?n=%2B2290197124127' }, { noteId: 'n1' }, { adresse: '/consultations' }, { adresse: '/consultations' }, { rdvId: 'r9' },
], ['rdv:r1', 'note-rdv:r1', 'piece:d1', 'piece:f2', 'demande:q1', 'wa:2026-11-27', 'note:n1', 'consultation:c1', 'visio:v1', 'visio:v2']
  .map((k) => H1.find((x) => x.cle === k)!.vers));
dit('les mots : la demande dit son offre, le devis son état, la visio sa suite, la note son auteur', [
  'Demande du site : Réparer', 'Devis accepté : Couleur', 'Visio tenue', '10:00 · Suite : un devis', 'Note de Gérard', true, 'Visio prévue',
], [
  H1.find((x) => x.cle === 'demande:q1')!.titre, H1.find((x) => x.cle === 'piece:d1')!.titre,
  H1.find((x) => x.cle === 'visio:v1')!.titre, H1.find((x) => x.cle === 'visio:v1')!.detail,
  H1.find((x) => x.cle === 'note:n1')!.titre, H1.find((x) => x.cle === 'note:n1')!.mienne, H1.find((x) => x.cle === 'visio:v2')!.titre,
]);
dit('les puces : Rendez-vous, Échanges, Devis, Notes', { tout: 15, rdv: 7, echange: 4, devis: 2, note: 2 }, compteParFiltre(H1));
dit('filtrer garde l’ordre', ['note:n1', 'note-rdv:r1'], filtreLHistoire(H1, 'note').map((x) => x.cle));
dit('une histoire vide reste vide', [], histoireDe({ aujourdhui: '2026-12-01' }));
dit('l’heure de Cotonou et la phrase coupée', ['2026-12-01T00:30', '2026-11-12T00:00', 'Une phrase un peu…'], [
  aCotonou('2026-11-30T23:30:00Z'), aCotonou('2026-11-12'), court('Une phrase un peu longue', 18),
]);
dit('trente lignes, puis « Voir plus »', 30, PAR_PAGE_DE_L_HISTOIRE);

/* ══ 3. LES ÉCRANS ═════════════════════════════════════════════════════════ */
const CU = sansCommentaires(lis('src/apps/trone/routes/clients/Customers.tsx'));
const HI = sansCommentaires(lis('src/apps/trone/routes/clients/fiche/SonHistoire.tsx'));
const LI = sansCommentaires(lis('src/apps/trone/routes/clients/fiche/la-liste.tsx'));
dit('la liste : dès qu’on tape, toutes les clientes, par la règle pure', [true, true], [
  /const base = rechercheEnCours\(q\)\s*\?\s*clients\s*:/.test(CU),
  /list = list\.filter\(\(c\) => laClienteRepond\(c, q\)\)/.test(CU),
]);
dit('la liste : « Ce qui l’attend » lit le socle, et Dépensé se tait sans les prix', [true, true, true], [
  /ceQuiAttend\(actions, c\.id, maintenant\)/.test(CU),
  /useActions\(\)/.test(CU),
  /prixVisibles && colonnes\.depense/.test(CU),
]);
dit('la liste : ni « + RDV » ni fenêtre de rendez-vous sur la ligne ; « Au dernier RDV » reste', [false, true, true], [
  />\s*\+ RDV\s*</.test(CU), /Au dernier RDV/.test(CU), /Prochain rendez-vous/.test(LI),
]);
dit('le retour : la vue de la liste se garde par poste, et la position revient', [true, true], [
  /sessionStorage/.test(LI) && /gardeLaVue|reprendsLaVue/.test(CU),
  /reprendsLaPosition|rendsLaPosition/.test(CU),
]);
dit('la fiche est une page à son adresse, sans tiroir, qui déclare son contexte', [false, true, true, true], [
  /<Drawer\b/.test(CU),
  /useDeclareLeContexte\(\{ clientId: client\.id/.test(CU),
  /dossiersOuvertsDe\(useDossiers\(\), client\.id\)/.test(CU),
  /VERS\.nouvelleDemande\(client\.id\)/.test(CU),
]);
dit('la fiche : plus d’onglets, des sections ; « Ce qui presse » pour qui voit les prix', [false, false, true, true], [
  /tab === '/.test(CU), /C360_TABS/.test(CU),
  /<Section\b/.test(CU) && ['couronne', 'profil', 'photos', 'preferences', 'avantages', 'foyer', 'compte', 'documents'].every((k) => CU.includes(`cle="${k}"`)),
  /\{prixVisibles && \(\s*<div className=\{`trc-presse/.test(CU),
]);
dit('l’histoire : la règle pure, trente par trente, les puces', [true, true, true], [
  /histoireDe\(/.test(HI), /PAR_PAGE_DE_L_HISTOIRE/.test(HI), /FILTRES_DE_L_HISTOIRE/.test(HI),
]);
dit('l’histoire dit le soin en clair', true, /apptLabelDit\(a, byId\)/.test(HI));

console.log(ko === 0 ? '\nLa fiche et la liste tiennent.' : `\n${ko} contrôle(s) en échec.`);
process.exitCode = ko === 0 ? 0 : 1;
