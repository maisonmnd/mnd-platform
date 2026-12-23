/* LE DEVIS EN DIRECT, ÉPROUVÉ — `node scripts/verifie-le-devis-en-direct.mjs`.

   22 novembre 2026 : « le même système de connexion automatique entre le
   Trône et les portables de nos clients pour faire les devis […] des devis
   instantanés, avec « Valider », « Oui, j'accepte le devis », « Oui, je
   confirme ma place », prendre son rendez-vous et faire le paiement en
   ligne si possible » (Yéman). Maquette FCTFNSr748gq1ecEHxhDMj, lot 1.
   Ce que ce banc tient :
     - le calibre se lit du nombre de locks, et le prix du modèle le suit ;
     - les options viennent du catalogue, à leur prix pour SA longueur ;
     - la consultation déjà réglée se déduit une fois, jamais sous zéro ;
     - les trois oui, à leurs mots, dans l'ordre, et un seul par page ;
     - un devis ne sort pas sans le rendez-vous du jour ni la marque du
       fauteuil — la règle du 17 novembre ne se lève pas. */
import {
  acompteDuDevisEnDirect, apresLeGeste, calibreDit, calibreDuNombreDeLocks, dureeDite, dureeDuModele,
  etapeDeLaPiece, gesteAttendu, LES_TROIS_OUI, ligneDeLaConsultationDejaReglee, motDUneEtape, placeDite,
  prixDeLOption, prixDuModele, totalDuDevis,
} from '../src/shared/devis-en-direct-pur';
import {
  choixValable, dureeDeLOffre, etatDuDevisEnDirect, jetonDuParametreDuDevis, lignesDuChoix, pageDuDevisEnDirect,
  parametreDuDevis, totalDeLOffre, acompteAttendu, placeEncoreTenue, totalDeLaPieceDuDevis, lignesDuModele, deductionDuModele,
  type OffreDuDevis,
} from '../src/shared/devis-en-direct';
import { peutEtreRemis, peutEtreRemisAuFauteuil } from '../src/shared/devis-remis-pur';
import { readFileSync } from 'node:fs';
import { copieAttendue, copieDuServeur } from './devis-en-direct-copie-serveur.mjs';

const lis = (f: string): string => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const a = JSON.stringify(attendu);
  const o = JSON.stringify(obtenu);
  if (a === o) console.log(`OK     ${nom}`);
  else { ko++; console.log(`ECHEC  ${nom} -> attendu ${a}, obtenu ${String(o)}`); }
};
const vrai = (nom: string, oui: boolean) => dit(nom, true, oui || 'faux');

/* Les sept calibres du Trône (`MODEL_BANDS_SEED`, pricing.ts), recopiés ici
   comme un écran les passe : le module ne les invente pas. */
const BANDES = [
  { name: 'Jumbo', maxLocks: 80, coef: 0.8, durCoef: 0.7 },
  { name: 'Medium', maxLocks: 150, coef: 1, durCoef: 1 },
  { name: 'Mini', maxLocks: 250, coef: 1.4, durCoef: 1.4 },
  { name: 'Micro', maxLocks: 350, coef: 1.8, durCoef: 1.9 },
  { name: 'Nano', maxLocks: 450, coef: 2.2, durCoef: 2.4 },
  { name: 'Pico', maxLocks: 550, coef: 2.5, durCoef: 2.6 },
  { name: 'Galaxy', maxLocks: null, coef: 2.8, durCoef: 2.8 },
];

/* ── LE CALIBRE ─────────────────────────────────────────────────────────── */
dit('120 locks : Medium', { nom: 'Medium', min: 81, max: 150, coef: 1, durCoef: 1 }, calibreDuNombreDeLocks(120, BANDES));
dit('80 locks : Jumbo, la première tranche', { nom: 'Jumbo', min: 1, max: 80, coef: 0.8, durCoef: 0.7 }, calibreDuNombreDeLocks(80, BANDES));
dit('81 locks : Medium, pas Jumbo', 'Medium', calibreDuNombreDeLocks(81, BANDES)?.nom);
dit('700 locks : Galaxy, sans plafond', 'Galaxy', calibreDuNombreDeLocks(700, BANDES)?.nom);
dit('zéro lock ne fait pas un calibre', null, calibreDuNombreDeLocks(0, BANDES));
dit('un nombre qui n’en est pas un', null, calibreDuNombreDeLocks('beaucoup', BANDES));
dit('sans table de calibres, rien', null, calibreDuNombreDeLocks(120, []));
dit('le calibre se dit', 'Medium · 81 à 150 locks', calibreDit(calibreDuNombreDeLocks(120, BANDES)));
dit('le dernier calibre se dit sans plafond', 'Galaxy · 551 locks et plus', calibreDit(calibreDuNombreDeLocks(700, BANDES)));

/* ── LES PRIX ───────────────────────────────────────────────────────────── */
dit('un modèle au coefficient 1 garde sa base', 25_000, prixDuModele(25_000, 1));
dit('le calibre allonge le prix', 35_000, prixDuModele(25_000, 1.4));
dit('le prix se dit au demi-millier', 33_000, prixDuModele(23_400, 1.4));
dit('le prix ne descend pas sous le calibre le plus fin', 20_000, prixDuModele(25_000, 0.8));
dit('une durée au calibre 1 ne bouge pas', 150, dureeDuModele(150, 1));
dit('une durée au calibre 1,4 s’allonge', 210, dureeDuModele(150, 1.4));
dit('la durée se dit en heures', '3 h 30', dureeDite(210));
dit('la durée courte se dit en minutes', '45 min', dureeDite(45));
dit('une option à trois longueurs suit la sienne', 30_000, prixDeLOption([15_000, 22_000, 30_000], 'long'));
dit('la longueur courte est la première', 15_000, prixDeLOption([15_000, 22_000, 30_000], 'court'));
dit('une option d’un seul prix ne bouge pas', 2_000, prixDeLOption(2_000, 'long'));
dit('une option sans prix ne se propose pas', null, prixDeLOption(undefined, 'long'));

/* ── LES LIGNES ─────────────────────────────────────────────────────────── */
dit('la consultation réglée se déduit', { label: 'Consultation privée, déduite', xof: -15_000, genre: 'consultation' },
  ligneDeLaConsultationDejaReglee(15_000, 'Consultation privée, déduite'));
dit('une consultation non payée ne se déduit pas', null, ligneDeLaConsultationDejaReglee(0, 'Consultation privée, déduite'));
const lignes = [
  { label: 'Reprise Essentielle', xof: 25_000, genre: 'modele' as const },
  { label: 'DÀNDÀN™ · Le Soin Hydratant', xof: 22_000, genre: 'option' as const },
  { label: 'Consultation privée, déduite', xof: -15_000, genre: 'consultation' as const },
];
dit('le total, déduction faite', 32_000, totalDuDevis(lignes));
dit('un devis ne descend jamais sous zéro', 0, totalDuDevis([{ label: 'Consultation', xof: -15_000, genre: 'consultation' }]));
dit('l’acompte suit le taux du Trône', 9_600, acompteDuDevisEnDirect(32_000, 30));
dit('sans taux, pas d’acompte', 0, acompteDuDevisEnDirect(32_000, 0));

/* ── LES TROIS OUI ──────────────────────────────────────────────────────── */
dit('les mots exacts, tranchés par elle', { valider: 'Valider', accepter: 'Oui, j’accepte le devis', confirmer: 'Oui, je confirme ma place' }, LES_TROIS_OUI);
dit('le premier oui valide', 'valide', apresLeGeste('devis', 'valider'));
dit('le deuxième oui accepte', 'accepte', apresLeGeste('valide', 'accepter'));
dit('le troisième oui prend la place', 'place', apresLeGeste('accepte', 'confirmer'));
dit('on ne saute pas l’acceptation', null, apresLeGeste('devis', 'accepter'));
dit('on ne valide pas deux fois', null, apresLeGeste('valide', 'valider'));
dit('on n’accepte pas deux fois', null, apresLeGeste('accepte', 'accepter'));
dit('après la place, plus de geste', null, apresLeGeste('place', 'confirmer'));
dit('la page attend un seul geste : valider', 'valider', gesteAttendu('devis'));
dit('la page attend un seul geste : accepter', 'accepter', gesteAttendu('valide'));
dit('la page attend un seul geste : confirmer', 'confirmer', gesteAttendu('accepte'));
dit('la page n’attend plus rien une fois la place prise', null, gesteAttendu('place'));
dit('une pièce envoyée est validée', 'valide', etapeDeLaPiece('envoyée', false, false));
dit('une pièce acceptée', 'accepte', etapeDeLaPiece('acceptée', false, false));
dit('une pièce confirmée a sa place', 'place', etapeDeLaPiece('confirmé', false, false));
dit('une pièce payée est scellée', 'scelle', etapeDeLaPiece('payée', false, true));
dit('un brouillon est au début', 'devis', etapeDeLaPiece('brouillon', false, false));
dit('la place tenue se dit', 'tenue', placeDite('tenue'));
dit('la place confirmée se dit', 'confirmée', placeDite('confirmee'));
dit('le dernier mot est « Merci. »', 'Merci.', motDUneEtape('scelle'));

/* ── LA REMISE AU FAUTEUIL, ET CELLE QUI NE SE LÈVE PAS ─────────────────── */
const AUJ = '2026-11-22';
const rdvs = [
  { id: 'rdv1', clientId: 'cl1', status: 'confirmé', date: AUJ },
  { id: 'rdv2', clientId: 'cl2', status: 'annulé', date: AUJ },
  { id: 'rdv3', clientId: 'cl3', status: 'confirmé', date: '2026-11-23' },
];
const devis = (x: Record<string, unknown>) => ({ kind: 'devis', status: 'brouillon', date: AUJ, clientId: 'cl1', ...x });
dit('au fauteuil, le devis du jour sort', { ok: true, par: 'fauteuil' },
  peutEtreRemisAuFauteuil(devis({ auFauteuil: { le: '2026-11-22T10:00:00Z' } }), { rdvs, aujourdhui: AUJ }));
dit('sans la marque du fauteuil, il ne sort pas', { ok: false, raison: 'Ce devis n’est pas marqué au fauteuil : il se remet au rendez-vous.' },
  peutEtreRemisAuFauteuil(devis({}), { rdvs, aujourdhui: AUJ }));
dit('un rendez-vous annulé ne l’ouvre pas', { ok: false, raison: 'Elle n’a pas de rendez-vous aujourd’hui : le devis attend son rendez-vous.' },
  peutEtreRemisAuFauteuil(devis({ clientId: 'cl2', auFauteuil: { le: '2026-11-22T10:00:00Z' } }), { rdvs, aujourdhui: AUJ }));
dit('un rendez-vous demain ne l’ouvre pas non plus', { ok: false, raison: 'Elle n’a pas de rendez-vous aujourd’hui : le devis attend son rendez-vous.' },
  peutEtreRemisAuFauteuil(devis({ clientId: 'cl3', auFauteuil: { le: '2026-11-22T10:00:00Z' } }), { rdvs, aujourdhui: AUJ }));
dit('une commande de la Boutique reste hors de la règle', { ok: true, par: 'hors-regle' },
  peutEtreRemisAuFauteuil({ kind: 'facture', boutique: {}, auFauteuil: { le: AUJ } }, { rdvs, aujourdhui: AUJ }));
/* La règle du 17 novembre ne se lève PAS : une consultation pas encore tenue
   garde son refus, même avec la marque du fauteuil. */
const refus = peutEtreRemis(
  { kind: 'devis', status: 'brouillon', date: AUJ, clientId: 'cl1', consultationId: 'cons1', auFauteuil: { le: '2026-11-22T10:00:00Z' } },
  { consultations: [{ id: 'cons1', paidXof: 15_000, rdvId: 'rdv1' }], visios: [], rdvs: [{ id: 'rdv1', clientId: 'cl1', status: 'confirmé', date: AUJ }] },
);
dit('la règle ordinaire refuse toujours une consultation en cours', { ok: false, raison: 'La consultation privée n’est pas encore faite.' }, refus);

/* ── LA PIÈCE ET LA PAGE (`devis-en-direct.ts`) ────────────────────────── */
const offre = {
  modeleConseille: 'm2',
  modeles: [
    { id: 'm1', nom: 'Reprise Essentielle', xof: 25_000, dureeMin: 150 },
    { id: 'm2', nom: 'Reprise Longue Durée', xof: 35_000, dureeMin: 210, maison: 'SÍNSIN™ Élaboré' },
  ],
  options: [
    { id: 'o1', nom: 'DÀNDÀN™ · Le Soin Hydratant', xof: 22_000, etat: 'proposee' as const, dureeMin: 70 },
    { id: 'o2', nom: 'Styling · sortie soignée', xof: 2_000, etat: 'incluse' as const, dureeMin: 20 },
  ],
  locks: 120,
  calibre: 'Medium · 81 à 150 locks',
  deductionXof: 15_000,
};
dit('le paramètre du devis ne se confond pas avec celui du règlement', ['d-abcdefghjkmnpq', null, null],
  [parametreDuDevis('abcdefghjkmnpq'), jetonDuParametreDuDevis('r-abcdefghjkmnpq'), jetonDuParametreDuDevis('d-abc')]);
dit('le jeton du devis revient', 'abcdefghjkmnpq', jetonDuParametreDuDevis(parametreDuDevis('abcdefghjkmnpq')));
dit('sans lien, la pièce est un brouillon', 'brouillon', etatDuDevisEnDirect({ id: 'p1' }));
dit('envoyée, elle est un devis', 'devis', etatDuDevisEnDirect({ id: 'p1', status: 'envoyée', lienDuDevis: { jeton: 'abcdefghjkmnpq', creeLe: '2026-11-22T10:00:00Z' } }));
dit('acceptée', 'accepte', etatDuDevisEnDirect({ id: 'p1', lienDuDevis: { jeton: 'abcdefghjkmnpq', creeLe: '2026-11-22T10:00:00Z', accepteLe: '2026-11-22T10:10:00Z' } }));
const PLACE_LE = '2026-11-22T10:20:00Z';
const avecPlace = { id: 'p1', lines: [{ qty: 1, unitXof: 32_000, discountPct: 0 }], lienDuDevis: { jeton: 'abcdefghjkmnpq', creeLe: '2026-11-22T10:00:00Z', accepteLe: '2026-11-22T10:10:00Z', placeLe: PLACE_LE, place: { jour: '2026-12-01', heure: '10 h' } } };
dit('sa place est tenue, l acompte l attend', 'a-payer', etatDuDevisEnDirect(avecPlace, Date.parse('2026-11-22T12:00:00Z')));
dit('l acompte regle confirme la place', 'place', etatDuDevisEnDirect({ ...avecPlace, lienDuDevis: { ...avecPlace.lienDuDevis, paiement: { le: '2026-11-22T11:00:00Z', montantXof: 9_600, moyen: 'en-ligne' } } }, Date.parse('2026-11-22T12:00:00Z')));
dit('declare a l accueil, la place est confirmee aussi', 'place', etatDuDevisEnDirect({ ...avecPlace, lienDuDevis: { ...avecPlace.lienDuDevis, paiement: { le: '2026-11-22T11:00:00Z', montantXof: 9_600, moyen: 'accueil' } } }, Date.parse('2026-11-22T12:00:00Z')));
dit('passe vingt-quatre heures, la place se libere', 'accepte', etatDuDevisEnDirect(avecPlace, Date.parse('2026-11-23T10:20:00Z')));
dit('a la vingt-quatrieme heure, elle tient encore', 'a-payer', etatDuDevisEnDirect(avecPlace, Date.parse('2026-11-23T10:19:00Z')));
dit('sans heure de place, on ne libere pas', true, placeEncoreTenue({ payee: false, maintenant: Date.now() }));
dit('l acompte est le taux sur la piece', 9_600, acompteAttendu({ lignes: [{ qty: 1, unitXof: 32_000, discountPct: 0 }], pct: 30 }));
dit('sans taux, aucun acompte', 0, acompteAttendu({ lignes: [{ qty: 1, unitXof: 32_000, discountPct: 0 }], pct: 0 }));
dit('le total de la piece tient compte de ses remises', 22_000, totalDeLaPieceDuDevis([{ qty: 1, unitXof: 25_000, discountPct: 0 }, { qty: 1, unitXof: 12_000, discountPct: 0 }], 0, 15_000));
dit('une pièce introuvable', 'introuvable', etatDuDevisEnDirect(null));
dit('elle prend le modèle conseillé si elle n a rien choisi', 'm2', choixValable(offre, undefined)?.modele.id);
dit('elle prend celui qu elle a choisi', 'm1', choixValable(offre, { modele: 'm1' })?.modele.id);
dit('un modèle absent de l offre retombe sur le conseillé', 'm2', choixValable(offre, { modele: 'inconnu' })?.modele.id);
dit('une offre sans modèle ne se choisit pas', null, choixValable({ modeles: [], options: [] }, undefined));
dit('l option incluse est toujours dans son choix', ['o2'], choixValable(offre, { modele: 'm1', options: ['o1'] })?.options.filter((x) => x.etat === 'incluse').map((x) => x.id));
dit('ses options cochées vont avec l incluse', ['o1', 'o2'], choixValable(offre, { modele: 'm1', options: ['o1'] })?.options.map((x) => x.id));
const ecrit = lignesDuChoix(offre, { modele: 'm2', options: ['o1'] }, 15_000);
dit('la pièce porte le modèle et ses options', ['Reprise Longue Durée · SÍNSIN™ Élaboré', 'DÀNDÀN™ · Le Soin Hydratant', 'Styling · sortie soignée'], ecrit.lignes.map((l) => l.label));
dit('l option incluse est offerte sur sa ligne', [0, 0, 100], ecrit.lignes.map((l) => l.discountPct));
dit('la consultation se déduit une fois, sur la pièce', 15_000, ecrit.deductionXof);
dit('une consultation non payée ne se déduit pas', 0, lignesDuChoix(offre, { modele: 'm1' }, 0).deductionXof);
dit('un choix impossible ne fait pas de lignes', { lignes: [], deductionXof: 0, remiseXof: 0, libelle: '' }, lignesDuChoix({ modeles: [], options: [] }, undefined));
dit('le total de l offre, déduction faite', 44_000, totalDeLOffre(offre, { modele: 'm2', options: ['o1'] }));
dit('sans option cochée, l incluse compte quand même', 12_000, totalDeLOffre(offre, { modele: 'm1' }));
dit('la durée suit le modèle et ses options', 300, dureeDeLOffre(offre, { modele: 'm2', options: ['o1'] }));
const pageDevis = pageDuDevisEnDirect({ devis: { id: 'p1', status: 'envoyée', clientName: 'Awa Sossou', master: 'Team', devisDuFauteuil: offre, lienDuDevis: { jeton: 'abcdefghjkmnpq', creeLe: '2026-11-22T10:00:00Z' } }, maintenant: new Date('2026-11-22T10:00:00Z') });
dit('la page ne donne que le prénom', 'Awa', pageDevis.prenom);
dit('la page dit le conseillé', [false, true], pageDevis.modeles.map((m) => !!m.conseille));
dit('la page ne porte ni nom de famille ni numéro', false, JSON.stringify(pageDevis).includes('Sossou') || JSON.stringify(pageDevis).includes('01'));
dit('la page dit le maître tel quel', 'Team', pageDevis.maitre);

/* ── LES PROPOSITIONS DE RUBIS (18 décembre 2026, lot 2) ───────────────────
   Une proposition n'est pas un modèle d'une ligne : elle porte ses lignes du
   Catalogue. Celle qu'elle choisit devient la pièce LIGNE À LIGNE, au prix
   qu'elle a lu ; le téléphone ne renvoie toujours qu'un identifiant. */
const PRIVEE = { label: 'Consultation privée du 18 décembre', qty: 1, unitXof: 0, discountPct: 0, evaluation: { sorte: 'privee' as const, jour: '2026-12-18', deduiteXof: 10_000 } };
const propositions: OffreDuDevis = {
  modeleConseille: 'p2', propositions: true, version: '2026-12-18T10:00:00.000Z', options: [], deductionXof: 10_000, acomptePct: 30,
  places: [{ jour: '2026-12-21', heure: '10:00' }],
  modeles: [
    { id: 'p1', nom: 'Essentiel', xof: 30_000, dureeMin: 120, lignes: [{ label: 'Reprise', qty: 1, unitXof: 30_000, serviceId: 'sv-reprise' }, PRIVEE], contenu: ['Reprise des racines'], prestations: ['sv-reprise'] },
    {
      id: 'p2', nom: 'Confort', xof: 43_000, dureeMin: 150, remiseXof: 2_000, remiseNom: 'Code BIENVENUE',
      lignes: [
        { label: 'Reprise', qty: 1, unitXof: 30_000, serviceId: 'sv-reprise', enClair: 'Reprise des racines' },
        { label: 'Soin', qty: 1, unitXof: 13_000, serviceId: 'sv-soin', semaine: 4, detail: ['Bain', 'Brume'] },
        { label: 'Brume', qty: 2, unitXof: 1_000, produitId: 'pr-brume' },
        PRIVEE,
      ],
      contenu: ['Reprise des racines', 'Soin · dans 4 semaines', 'Brume × 2'], prestations: ['sv-reprise'],
    },
    /* Une proposition dont les lignes ne retombent pas sur son prix : la pièce s'écrit en une ligne, à ce prix. */
    { id: 'p3', nom: 'Signature', xof: 60_000, dureeMin: 200, lignes: [{ label: 'Reprise', qty: 1, unitXof: 30_000, serviceId: 'sv-reprise' }] },
  ],
};
const choisie = lignesDuChoix(propositions, { modele: 'p2' }, 10_000);
dit('la proposition choisie s ecrit ligne a ligne', ['Reprise', 'Soin', 'Brume', 'Consultation privée du 18 décembre'], choisie.lignes.map((l) => l.label));
dit('ses lignes gardent leur prestation et leur produit', ['sv-reprise', 'sv-soin', 'pr-brume', undefined], choisie.lignes.map((l) => l.serviceId ?? l.produitId));
dit('la venue d apres garde sa semaine', [undefined, 4, undefined, undefined], choisie.lignes.map((l) => l.semaine));
dit('la consultation reglee reste une ligne a zero, qui dit ce qu elle deduit', { sorte: 'privee', jour: '2026-12-18', deduiteXof: 10_000 }, choisie.lignes[3].evaluation);
dit('sa remise en francs rejoint la remise de la piece', 2_000, choisie.remiseXof);
dit('la consultation se deduit apres la remise', 10_000, choisie.deductionXof);
dit('la remise de la piece porte ses deux noms', 'Consultation privée, déduite · Code BIENVENUE', choisie.libelle);
dit('la piece vaut ce que sa page a montre, au franc pres', totalDeLOffre(propositions, { modele: 'p2' }),
  totalDeLaPieceDuDevis(choisie.lignes, 0, choisie.deductionXof + choisie.remiseXof));
dit('ce total est le prix de la proposition moins la consultation', 33_000, totalDeLOffre(propositions, { modele: 'p2' }));
const enUneLigne = lignesDuChoix(propositions, { modele: 'p3' }, 10_000);
dit('des lignes qui ne retombent pas sur le prix ne s ecrivent pas', null, lignesDuModele(propositions.modeles[2]));
dit('la piece s ecrit alors en une ligne, au prix lu', [['Signature', 60_000]], enUneLigne.lignes.map((l) => [l.label, l.unitXof]));
dit('et son total reste celui de sa page', totalDeLOffre(propositions, { modele: 'p3' }), totalDeLaPieceDuDevis(enUneLigne.lignes, 0, enUneLigne.deductionXof + enUneLigne.remiseXof));
dit('une ligne sans nom rend la proposition illisible', null, lignesDuModele({ id: 'x', nom: 'X', xof: 1_000, lignes: [{ label: ' ', qty: 1, unitXof: 1_000 }] }));
dit('un prix negatif rend la proposition illisible', null, lignesDuModele({ id: 'x', nom: 'X', xof: 1_000, lignes: [{ label: 'A', qty: 1, unitXof: 2_000 }, { label: 'B', qty: 1, unitXof: -1_000 }] }));
dit('un modele d avant, sans lignes, s ecrit comme avant', ['Reprise Longue Durée · SÍNSIN™ Élaboré'], lignesDuChoix(offre, { modele: 'm2' }, 0).lignes.slice(0, 1).map((l) => l.label));
dit('un modele d avant ne nomme aucune remise', '', lignesDuChoix(offre, { modele: 'm2', options: ['o1'] }, 15_000).libelle);
const pageProp = pageDuDevisEnDirect({ devis: { id: 'p9', status: 'envoyée', clientName: 'Awa Sossou', devisDuFauteuil: propositions, lienDuDevis: { jeton: 'abcdefghjkmnpq', creeLe: '2026-12-18T10:00:00Z' } }, maintenant: new Date('2026-12-18T10:00:00Z') });
dit('sa page dit que ce sont des propositions', true, (pageProp as { propositions?: boolean }).propositions);
dit('sa page porte la marque de l offre', '2026-12-18T10:00:00.000Z', (pageProp as { version?: string }).version);
dit('sa page dit ce que chaque proposition contient', ['Reprise des racines', 'Soin · dans 4 semaines', 'Brume × 2'], pageProp.modeles[1].contenu);
dit('sa page sait les prestations de sa seance', ['sv-reprise'], pageProp.modeles[1].prestations);
dit('sa page ne recoit pas les lignes de la piece', false, JSON.stringify(pageProp).includes('"lignes"') || JSON.stringify(pageProp).includes('remiseXof'));
dit('la conseillee est dite', [false, true, false], pageProp.modeles.map((m) => !!m.conseille));

/* ── LA CONSULTATION NE SE DÉDUIT QUE DU MODÈLE QUI LA PORTE (Rubis, 23 décembre 2026) ──
   Dans une échelle de voies, le Nouveau départ seul la déduit : chaque modèle
   porte sa `deductionXof` (0 : rien), l'offre n'en porte pas de globale. */
const { deductionXof: _globale, ...sansGlobale } = propositions;
const voies: OffreDuDevis = { ...sansGlobale, modeles: propositions.modeles.map((m, i) => ({ ...m, deductionXof: i === 2 ? 10_000 : 0 })) };
dit('un modele qui porte sa deduction la deduit seul', [0, 0, 10_000], voies.modeles.map((m) => deductionDuModele(voies, m)));
dit('sans deduction propre, celle de l offre vaut pour tous', [10_000, 10_000, 10_000], propositions.modeles.map((m) => deductionDuModele(propositions, m)));
dit('un modele a zero ne deduit rien, meme si l offre en porte une', 0, deductionDuModele(propositions, { ...propositions.modeles[0], deductionXof: 0 }));
dit('le total de la page suit le modele touche', [30_000, 43_000, 50_000], ['p1', 'p2', 'p3'].map((id) => totalDeLOffre(voies, { modele: id })));
dit('la piece aussi : rien pour une reparation, la consultation pour le nouveau depart', [0, 10_000], [lignesDuChoix(voies, { modele: 'p2' }, 10_000).deductionXof, lignesDuChoix(voies, { modele: 'p3' }, 10_000).deductionXof]);
dit('la piece du nouveau depart vaut ce que sa page a montre', totalDeLOffre(voies, { modele: 'p3' }), (() => { const x = lignesDuChoix(voies, { modele: 'p3' }, 10_000); return totalDeLaPieceDuDevis(x.lignes, 0, x.deductionXof + x.remiseXof); })());
const pageVoies = pageDuDevisEnDirect({ devis: { id: 'p10', status: 'envoyée', clientName: 'Awa Sossou', devisDuFauteuil: voies, choixDeLaCliente: { modele: 'p3', options: [] }, lienDuDevis: { jeton: 'abcdefghjkmnpq', creeLe: '2026-12-23T10:00:00Z' } }, maintenant: new Date('2026-12-23T10:00:00Z') });
dit('sa page porte la deduction de chaque modele, et celle de son choix', [[0, 0, 10_000], 10_000], [pageVoies.etat === 'introuvable' ? null : pageVoies.modeles.map((m) => m.deductionXof), pageVoies.etat === 'introuvable' ? null : pageVoies.deductionXof]);
dit('sans choix, la page dit la deduction de l offre, et une page d avant ne change pas', [10_000, undefined], [pageProp.etat === 'introuvable' ? null : pageProp.deductionXof, pageProp.etat === 'introuvable' ? null : pageProp.modeles[0].deductionXof]);

/* ── LA FONCTION ───────────────────────────────────────────────────────── */
const fn = lis('supabase/functions/devis-en-direct/index.ts');
vrai('la fonction a ses quatre gestes', ["if (b.action === 'lire')", "if (b.action === 'valider')", "if (b.action === 'accepter')", "if (b.action === 'confirmer')"].every((x) => fn.includes(x)));
/* SA PROPRE DATE (3 décembre 2026, Yéman : « donner la possibilité au client de choisir sa propre date ») :
   une place hors de l'offre n'est plus refusée d'office, elle se JUGE (forme, horizon, ouverture, 08:30). */
vrai('la fonction juge une place qui n est pas proposee, et la refuse si elle ne tient pas', fn.includes('if (!proposees.some((x) => x.jour === jour && x.heure === heure)) {')
  && fn.includes('const refus = await saPropreDateSeTient(jour, heure, dureeDeLOffre(d.devisDuFauteuil, d.choixDeLaCliente));')
  && fn.includes('if (refus) return json({ error: refus }, 400);'));
vrai('la fonction ne laisse pas remodeler un devis accepte', fn.includes("if (d.lienDuDevis.accepteLe) return json({ error: 'deja_accepte' }, 409);"));
vrai('la fonction exige l acceptation avant la place', fn.includes("if (!l.accepteLe) return json({ error: 'pas_accepte' }, 409);"));
/* La première place tient tant qu'elle est réglée, tenue (vingt-quatre heures) ou qu'un paiement de son devis attend au registre (16 décembre 2026, les Portes du paiement, A1). */
vrai('la fonction garde la premiere place', fn.includes('  if (l.place && (l.paiement?.le || attente.length > 0 || placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant: Date.now() }))) {\n    return json({ ok: true, deja: true, page: pageVue({ d, recuXof }) });'));
vrai('la fonction ecrit les lignes de son choix, jamais un montant recu', fn.includes('const { lignes, deductionXof, remiseXof, libelle } = lignesDuChoix(') && fn.includes("if (b.action === 'regler')") === false);
vrai('la fonction ecrit la remise de la proposition avec la consultation', fn.includes('globalDiscountXof: deductionXof + remiseXof,') && fn.includes("...(libelle ? { discountLabel: libelle } : {}),"));
vrai('la fonction garde les prestations des lignes', fn.includes('      lines: lignes.map((l, i) => ({\n        ...l,\n'));
vrai('un devis ajuste se relit avant de se valider', fn.includes("if (versionDeLOffre && b.version != null && String(b.version) !== versionDeLOffre) {\n      return json({ error: 'devis_change', page: page(d) }, 409);"));
vrai('la fonction relit la transaction chez KkiaPay', fn.includes('KKIA_VERIFY_PATH') && fn.includes('await transaction(transactionId)'));
/* Le paiement court à la référence prouvée entre au registre, puis se range « à rapprocher » ; sans référence, il est
   refusé avant (A1 et sa contre-relecture ; le banc verifie-les-paiements-en-ligne-se-posent joue la fonction elle-même). */
vrai('l acompte ne vient pas du telephone', fn.includes('acompteAttendu({') && fn.includes("  if (montantXof + 1 < attendu) return { pose: false, raison: 'sous_paye', attenduXof: attendu };")
  && fn.includes('    if (!j.pose) return await range(j.raison, j.attenduXof);'));
/* La place tombée se LIT (la lecture n'écrit plus) ; elle se remplace au « Oui, je confirme ma place » suivant, et
   l'argent arrivé après sa chute se range au lieu de se poser. */
vrai('la place tombe au bout de vingt-quatre heures, au serveur', fn.includes("lienDuDevis: { ...lienLu, ...(l.place ? { libereLe: quand } : {}), place: { jour, heure }, placeLe: quand },")
  && fn.includes('if (!l.accepteLe || !l.place || !placeEncoreTenue({ placeLe: l.placeLe, payee: !!l.paiement?.le, maintenant: arrivee })) {'));
vrai('l accueil confirme la place sans argent', fn.includes("moyen: 'accueil'") && fn.includes('async function aLAccueil'));
vrai('la fonction se freine', fn.includes("permis(ipOf(req), 'devis-valider', 30)"));
dit('la regle recopiee est la meme, mot pour mot', copieAttendue(process.cwd()), copieDuServeur(process.cwd()));
/* ── LA PAGE CLIENTE ET SON PONT ──────────────────────────────────────── */
const pageHtml = lis('devis.html');
vrai('la page du devis existe et porte sa surface', pageHtml.includes('data-surface="devis"') && pageHtml.includes('/src/apps/devis/main.tsx'));
vrai('la page est enregistree a la construction', lis('vite.config.ts').includes("devis: resolve(__dirname, 'devis.html')"));
const pont = lis('public/payer.html');
vrai('le bouton d- mene a la page du devis', pont.includes('devis.html?d=') && pont.includes('/^d-([23456789abcdefghjkmnpqrstuvwxyz]{14})$/'));
vrai('le pont ne prend pas un devis pour un Tap & Go', pont.includes("if (p.has('tg') && !rj && !ej && !dj) {"));
const pageApp = lis('src/apps/devis/App.tsx');
vrai('les trois oui sont sur la page, a ses mots', pageApp.includes('Valider') && pageApp.includes('Oui, j’accepte le devis') && pageApp.includes('Oui, je confirme ma place'));
vrai('la page ne fabrique aucun prix', pageApp.includes('valideLeDevis(jeton, modele, options, page.version)') && !/valideLeDevis\([^)]*xof/i.test(pageApp));
vrai('la page dit « Vos propositions » quand ce sont des propositions', pageApp.includes("page.propositions ? 'Vos propositions' : 'Votre modèle'"));
vrai('la page lit les places de la seance d une proposition', pageApp.includes('const deLaProposition = p.modeles.find((m) => m.id === modele)?.prestations;'));
vrai('la page dit le devis ajuste', lis('src/shared/devis-en-direct-serveur.ts').includes("devis_change: 'La Maison vient d’ajuster votre devis. Relisez-le, puis validez.'"));
vrai('la page ne propose que les places recues', pageApp.includes('page.places') || pageApp.includes('p?.places'));
vrai('le dernier ecran dit Merci et signe la Maison', pageApp.includes('>Merci.</h2>') && pageApp.includes('>Maison MND</p>'));
/* ── LE COMPOSEUR DU TRÔNE ────────────────────────────────────────────── */
const composeur = lis('src/apps/trone/routes/clients/DevisEnDirect.tsx');
vrai('le Trône compose le devis devant elle', composeur.includes('Composer son devis') && composeur.includes('Envoyer le devis'));
vrai('les prix du devis viennent du Trône', composeur.includes('prixDuService(sv)'));
vrai('la piece nait sans lignes', composeur.includes('lines: [], globalDiscountPct: 0'));
vrai('le lien du devis est pose sur la piece', composeur.includes('lienDuDevis: { jeton, creeLe: quand, envoyeLe: quand }'));
vrai('le devis est marque au fauteuil', composeur.includes('auFauteuil: { le: quand }'));
/* La fenêtre « Encaisser le rituel » est retirée (Portes, V7) : le composeur vit sous « En direct » du rendez-vous (V6). */
vrai('le composeur est sous « En direct » du rendez-vous', lis('src/apps/trone/routes/clients/EnDirect.tsx').includes('<DevisEnDirect appt={appt}'));
console.log(`\n${n - ko}/${n} vérifications${ko ? `, ${ko} en échec` : ''}.`);
process.exit(ko ? 1 : 0);
