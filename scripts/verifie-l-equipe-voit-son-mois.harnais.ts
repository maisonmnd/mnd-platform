/* QUE L'ÉQUIPE VOIE SES TÂCHES ET SA PROGRESSION, ÉPROUVÉ — 3 décembre 2026
   (audit du Trône B15, « construis » de Yéman).
   A. Les tâches en tête de Mon mois : la liste (règles du Fil), l'ordre, le
      geste direct, la marque « C'est fait » et son « Annuler ».
   B. La progression vers la prime : la règle sortie de Personnel.tsx
      (production, compte, paliers), la même pour les deux écrans, et SA
      fiche seulement.
   C. L'objectif de l'équipe : l'objectif retenu (posé pour l'équipe, sinon
      celui des Prévisions, sinon rien), les jours d'ouverture, la jauge, les
      francs seulement pour qui voit les prix, l'encaissé du tableau de bord.
   D. Le câblage : l'ordre de Mon mois, aucun bloc retiré, les replis,
      Personnel & paie et Mes tâches sur la même règle, le jour du salon. */
import { readFileSync } from 'node:fs';
import {
  A_PRENDRE_DU_FIL, avecLObjectifDeLEquipe, ceQueCompteLaRegle, etatDeLaTache, gesteDeLaTache, jaugeDeLEquipe,
  joursDOuverture, lesTachesDe, marqueFaite, marqueRouverte, minuteDuSalonDite, objectifDeLEquipe, ordreDesTaches,
  phraseDeLaProgression, phrasesDeLaJauge, quandDeLaTache, tachesEnTete, TACHES_EN_TETE, type TacheLue,
} from '../src/shared/l-equipe-voit-son-mois-pur';
import {
  compteDeLaRegle, compteDit, primeDeSeuil, productionDuMois, progressionVersLaPrime,
  type PrestationDeLaProduction, type ReglePrime,
} from '../src/shared/primes-de-seuil-pur';
import { A_PRENDRE, demandeOuverte, messageVisible, type FilMessage } from '../src/shared/fil';
import type { Invoice } from '../src/shared/finance';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` → ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);
const lis = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
/** Le code sans ses commentaires : un câblage se juge sur ce qui s'exécute. */
const sansCommentaires = (f: string) => lis(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\s*\}/g, '{}');

/* Jeudi 3 décembre 2026 au salon. */
const AUJ = '2026-12-03';
const MOI = 'equipe.une@exemple.test';
const AUTRE = 'equipe.deux@exemple.test';
const B = 'br-1';

/* ── A. LES TÂCHES ──────────────────────────────────────────────────────── */

const t = (id: string, o: Partial<TacheLue> = {}): TacheLue => ({
  id, branchId: B, texte: `Tâche ${id}`, at: '2026-11-20T10:00', auteurNom: 'La direction', demandePour: MOI, ...o,
});

dit('A1 la sentinelle « à prendre » est celle du Fil', A_PRENDRE, A_PRENDRE_DU_FIL);

{
  const tous = [
    t('a'),
    t('b', { demandePour: AUTRE }),
    t('c', { demandePour: MOI.toUpperCase() }),
    t('d', { branchId: 'br-2' }),
    t('e', { faitAt: '2026-12-01T09:00' }),
    t('f', { demandePour: A_PRENDRE_DU_FIL }),
    t('g', { demandePour: undefined }),
    t('h', { demandePour: A_PRENDRE_DU_FIL, faitAt: '2026-12-01T09:00' }),
    t('i', { texte: 'cachée' }),
  ];
  const r = lesTachesDe(tous, {
    branchId: B, monMail: ` ${MOI.toUpperCase()} `,
    visible: (x) => x.texte !== 'cachée',
    ouverte: (x) => !x.faitAt,
  });
  dit('A2 les miennes : ma branche, mon adresse (casse et espaces ignorés), visibles', ['a', 'c', 'e'], r.miennes.map((x) => x.id));
  dit('A3 … ouvertes : la faite sort', ['a', 'c'], r.ouvertes.map((x) => x.id));
  dit('A4 à prendre : ouvertes, sans destinataire', ['f'], r.aPrendre.map((x) => x.id));
  dit('A5 sans adresse de session, rien n’est « à moi »', [], lesTachesDe(tous, { branchId: B, monMail: '', visible: () => true, ouverte: () => true }).miennes.map((x) => x.id));
}

{
  const tous = [
    t('sans', {}),
    t('plus-tard', { echeance: '2026-12-25' }),
    t('semaine', { echeance: '2026-12-08' }),
    t('jour', { echeance: AUJ }),
    t('retard-recent', { echeance: '2026-12-02' }),
    t('retard-vieux', { echeance: '2026-11-15' }),
    t('jour-haute', { echeance: AUJ, priorite: 'haute' }),
    t('sans-ancienne', { at: '2026-10-01T08:00' }),
  ];
  dit('A6 les états : retard, jour, 7 jours, plus tard, sans date',
    ['sans-date', 'plus-tard', 'semaine', 'jour', 'retard', 'retard', 'jour', 'sans-date'], tous.map((x) => etatDeLaTache(x, AUJ)));
  dit('A7 l’ordre : le retard le plus vieux d’abord, puis aujourd’hui (la haute en tête), les 7 jours, plus tard, sans date (la plus ancienne demande d’abord)',
    ['retard-vieux', 'retard-recent', 'jour-haute', 'jour', 'semaine', 'plus-tard', 'sans-ancienne', 'sans'], ordreDesTaches(tous, AUJ).map((x) => x.id));
  const tete = tachesEnTete(tous, AUJ);
  dit('A8 en tête : cinq au plus, le reste se compte, le retard et le jour se comptent', [TACHES_EN_TETE, 5, 3, 2, 2],
    [TACHES_EN_TETE, tete.montrees.length, tete.reste, tete.enRetard, tete.duJour]);
  dit('A9 ce que la ligne dit de l’échéance', ['prévue le 15 nov. 2026', 'pour aujourd’hui', 'pour le 8 déc. 2026', ''],
    [quandDeLaTache(tous[5], AUJ), quandDeLaTache(tous[3], AUJ), quandDeLaTache(tous[2], AUJ), quandDeLaTache(tous[0], AUJ)]);
}

{
  const tout = () => true;
  const rien = () => false;
  const sauf = (ferme: string) => (c: string) => c !== ferme;
  dit('A10 le geste direct : la facture, le rendez-vous, la fiche (pièce ou fil de la cliente), le projet, sinon le Fil', [
    { libelle: 'Ouvrir la facture', vers: '/factures?id=f-1' },
    { libelle: 'Voir le rendez-vous', vers: '/calendrier?rdv=rdv-1' },
    { libelle: 'Ouvrir la fiche', vers: '/customers?id=cl-1' },
    { libelle: 'Ouvrir la fiche', vers: '/customers?id=cl-2' },
    { libelle: 'Voir le projet', vers: '/projets?p=pr-1' },
    { libelle: 'Écrire au Fil', vers: '/fil' },
  ], [
    gesteDeLaTache({ piece: { kind: 'facture', id: 'f-1' } }, tout),
    gesteDeLaTache({ piece: { kind: 'rituel', id: 'rdv-1' } }, tout),
    gesteDeLaTache({ piece: { kind: 'cliente', id: 'cl-1' } }, tout),
    gesteDeLaTache({ canal: 'cliente:cl-2' }, tout),
    gesteDeLaTache({ projetId: 'pr-1' }, tout),
    gesteDeLaTache({ canal: 'maison' }, tout),
  ]);
  dit('A11 un écran fermé ne s’offre pas : la ligne garde « C’est fait » seul', [null, null, null, null],
    [gesteDeLaTache({ piece: { kind: 'facture', id: 'f-1' } }, sauf('/factures')), gesteDeLaTache({ piece: { kind: 'cliente', id: 'c' } }, sauf('/customers')),
      gesteDeLaTache({ piece: { kind: 'rituel', id: 'r' } }, sauf('/calendrier')), gesteDeLaTache({}, rien)]);
  const faite = marqueFaite(t('m'), '2026-12-03T09:05', 'Une de l’équipe');
  dit('A12 « C’est fait » pose la marque de Mes tâches : quand, qui', ['2026-12-03T09:05', 'Une de l’équipe'], [faite.faitAt, faite.faitPar]);
  const rouverte = marqueRouverte(faite);
  dit('A13 « Annuler » l’efface, rien d’autre ne bouge', [undefined, undefined, 'Tâche m', MOI], [rouverte.faitAt, rouverte.faitPar, rouverte.texte, rouverte.demandePour]);
  dit('A14 la minute du salon, écrite comme le Fil', ['2026-12-03T08:05', '2026-12-03T00:00', '2026-12-03T23:59'],
    [minuteDuSalonDite({ jour: AUJ, minutes: 485 }), minuteDuSalonDite({ jour: AUJ, minutes: 0 }), minuteDuSalonDite({ jour: AUJ, minutes: 1439 })]);
}

{
  /* Les vraies règles du Fil, branchées comme Mon mois les branche. */
  const msg = (id: string, o: Partial<FilMessage>): FilMessage => ({
    id, branchId: B, canal: 'maison', auteurMail: 'direction@exemple.test', auteurNom: 'La direction', texte: id, at: '2026-12-01T08:00', ...o,
  });
  const soldee = {
    id: 'f-soldee', kind: 'facture', status: 'payée', branchId: B, date: '2026-12-01', globalDiscountPct: 0,
    lines: [{ label: 'Rituel', qty: 1, unitXof: 10000, discountPct: 0 }],
    payments: [{ amountXof: 10000, date: '2026-12-01', method: 'Espèces' }],
  } as unknown as Invoice;
  const tous = [
    msg('pour-moi', { demandePour: MOI }),
    msg('pour-une-autre', { demandePour: AUTRE }),
    msg('argent', { demandePour: MOI, argent: true }),
    msg('facture-soldee', { demandePour: MOI, piece: { kind: 'facture', id: 'f-soldee', label: 'Facture' } }),
    msg('a-prendre', { demandePour: A_PRENDRE }),
    msg('note-privee', { demandePour: MOI, canal: `notes:${AUTRE}` }),
  ];
  const lire = (sansPrix: boolean) => lesTachesDe(tous, {
    branchId: B, monMail: MOI, visible: (m) => messageVisible(m, MOI, sansPrix), ouverte: (m) => demandeOuverte(m, [soldee]),
  });
  const auFauteuil = lire(true);
  dit('A15 au fauteuil (sans les prix) : ni la demande d’une autre, ni celle qui parle d’argent, ni la facture soldée, ni les notes d’une autre',
    [['pour-moi'], ['a-prendre']], [auFauteuil.ouvertes.map((m) => m.id), auFauteuil.aPrendre.map((m) => m.id)]);
  dit('A16 au comptoir (les prix) : celle qui parle d’argent revient', ['pour-moi', 'argent'], lire(false).ouvertes.map((m) => m.id));
}

/* ── B. LA PROGRESSION VERS LA PRIME ─────────────────────────────────── */

const prest = (id: string, categoryId: string, durationMin = 60): PrestationDeLaProduction => ({ id, categoryId, durationMin });
const prestations = new Map([
  ['sh', prest('sh', 'soins')],
  ['rep', prest('rep', 'reprises-fines', 120)],
  ['coif', prest('coif', 'coiffures', 30)],
]);
const equipe = [{ id: 'm1', name: 'Maîtresse É. Un' }, { id: 'm2', name: 'Maîtresse Deux' }, { id: 'm3', name: 'Maîtresse Trois' }];
const rdv = (o: Record<string, unknown>) => ({ branchId: B, status: 'honoré', date: '2026-12-02', serviceIds: ['sh'], master: '', ...o }) as {
  branchId: string; status: string; date: string; serviceIds: string[]; mains?: string[][]; master?: string; longueur?: string; net?: number;
};
const rdvs = [
  rdv({ serviceIds: ['sh', 'rep'], mains: [['m1'], ['m1', 'm2']], net: 30000 }),
  rdv({ serviceIds: ['sh'], master: '  MAITRESSE   e. un ', net: 5000 }),  // sans mains : le maître assigné, nom écrit autrement
  rdv({ serviceIds: ['coif'], mains: [['m3']], net: 8000 }),
  rdv({ serviceIds: ['sh'], mains: [['m1']], status: 'confirmé', net: 5000 }),  // pas honoré
  rdv({ serviceIds: ['sh'], mains: [['m1']], date: '2026-11-30', net: 5000 }),  // autre mois
  rdv({ serviceIds: ['sh'], mains: [['m1']], branchId: 'br-2', net: 5000 }),   // autre branche
  rdv({ serviceIds: ['inconnue'], mains: [['m1']], net: 5000 }),               // prestation retirée du catalogue
];
const sansValeur = productionDuMois(rdvs, { branchId: B, mois: '2026-12', prestations, equipe });
const avecValeur = productionDuMois(rdvs, {
  branchId: B, mois: '2026-12', prestations, equipe,
  partsDe: (a) => a.serviceIds.map(() => (a.net ?? 0) / a.serviceIds.length),
});
const m1 = sansValeur.get('m1');
const m2 = sansValeur.get('m2');
dit('B1 la production : un geste partagé compte pour moitié, la tête se partage, le maître assigné reprend un rendez-vous sans mains (nom normalisé)',
  { m1: [2.5, 1.5, 180], m2: [0.5, 0.5, 60] },
  { m1: [m1?.gestes, m1?.tetes, m1?.minutes], m2: [m2?.gestes, m2?.tetes, m2?.minutes] });
dit('B2 … ni un rendez-vous pas honoré, ni un autre mois, ni une autre branche, ni une prestation inconnue', ['m1', 'm2', 'm3'], [...sansValeur.keys()].sort());
dit('B3 la valeur vient de l’écran (Personnel) ; sans elle, zéro, et les comptes ne bougent pas',
  [0, 27500, 2.5], [m1?.valeur, avecValeur.get('m1')?.valeur, avecValeur.get('m1')?.gestes]);

const regles: ReglePrime[] = [
  { id: 'r-tetes', libelle: 'Têtes', cible: { kind: 'tetes' }, paliers: [{ seuil: 1, montantXof: 1000 }] },
  { id: 'r-tout', libelle: 'Gestes', cible: { kind: 'tout' }, paliers: [{ seuil: 40, montantXof: 7000 }, { seuil: 2, montantXof: 2000 }, { seuil: 0, montantXof: 99 }] },
  { id: 'r-sh', libelle: 'Shampoings', cible: { kind: 'service', id: 'sh' }, paliers: [{ seuil: 3, montantXof: 500 }] },
  { id: 'r-fam', libelle: 'Reprises', cible: { kind: 'categorie', id: 'reprises' }, paliers: [{ seuil: 1, montantXof: 800 }] },
];
const sousArbre = new Set(['reprises', 'reprises-fines']);
dit('B4 ce que compte une règle : les têtes, tous les gestes, une prestation, une famille avec ce qui est rangé sous elle',
  [1.5, 2.5, 2, 0.5], regles.map((r) => compteDeLaRegle(r, m1, r.cible.kind === 'categorie' ? sousArbre : undefined)));
dit('B5 … une famille sans son sous-arbre ne voit que sa propre catégorie ; une fiche absente compte zéro',
  [0, 0], [compteDeLaRegle(regles[3], m1), compteDeLaRegle(regles[0], undefined)]);
dit('B6 la prime due : le plus haut palier atteint (jamais la somme), jamais un palier à zéro',
  [{ seuil: 2, montantXof: 2000 }, { seuil: 40, montantXof: 7000 }, undefined, undefined],
  [primeDeSeuil(regles[1], 2.5), primeDeSeuil(regles[1], 45), primeDeSeuil(regles[1], 1), primeDeSeuil({ paliers: [{ seuil: 0, montantXof: 5 }] }, 10)]);
const p = progressionVersLaPrime(regles[1], 2.5);
dit('B7 la progression : les paliers triés (sans le zéro), l’atteint, le suivant, ce qui manque, la longueur de la jauge',
  [[2, 40], 2, 40, 37.5, 2.5 / 40], [p.paliers.map((x) => x.seuil), p.atteint?.seuil, p.suivant?.seuil, p.manque, p.part]);
const fmt = (x: number) => `${x.toLocaleString('fr-FR')} F`;
dit('B8 ce que dit la jauge, à elle', [
  `Palier de 2 atteint : ${fmt(2000)} acquis. Encore 37,5 pour ${fmt(7000)}.`,
  `Encore 2,5 pour ${fmt(5000)}.`,
  `Palier de 60 points atteint : ${fmt(4000)} acquis, la direction l’inscrit dans la paie.`,
  'Aucun palier réglé.',
], [
  phraseDeLaProgression(p, fmt),
  phraseDeLaProgression(progressionVersLaPrime({ paliers: [{ seuil: 25, montantXof: 5000 }] }, 22.5), fmt),
  phraseDeLaProgression(progressionVersLaPrime({ paliers: [{ seuil: 60, montantXof: 4000 }] }, 61), fmt, 'points'),
  phraseDeLaProgression(progressionVersLaPrime({ paliers: [] }, 3), fmt),
]);
dit('B9 un compte partagé se dit avec sa demi-unité', ['12,5', '3', '0,3'], [compteDit(12.5), compteDit(3), compteDit(1 / 3)]);
dit('B10 ce que compte la règle, dit en clair', ['les têtes (un rituel compte une fois)', 'tous les gestes', 'Shampoing', 'la famille Reprises'], [
  ceQueCompteLaRegle({ kind: 'tetes' }), ceQueCompteLaRegle({ kind: 'tout' }),
  ceQueCompteLaRegle({ kind: 'service', id: 'sh' }, { service: () => 'Shampoing' }), ceQueCompteLaRegle({ kind: 'categorie', id: 'x' }, { famille: () => 'Reprises' })]);
/* LE MÊME CALCUL POUR LES DEUX ÉCRANS : la direction (avec la valeur) et
   l'employée (sans) lisent le même compte, règle par règle, personne par personne. */
dit('B11 Personnel & paie et Mon mois disent le même compte pour chacune',
  equipe.map((m) => regles.map((r) => compteDeLaRegle(r, avecValeur.get(m.id), sousArbre))),
  equipe.map((m) => regles.map((r) => compteDeLaRegle(r, sansValeur.get(m.id), sousArbre))));

/* ── C. L'OBJECTIF DE L'ÉQUIPE ───────────────────────────────────────── */

const prevs = { '2026-10': 2_400_000 };
dit('C1 l’objectif retenu : celui posé pour l’équipe ce mois-ci', { xof: 1_500_000, source: 'equipe' },
  objectifDeLEquipe({ [B]: { '2026-12': 1_500_000 } }, prevs, B, '2026-12'));
dit('C2 … sinon celui des Prévisions (il se reporte de mois en mois)', { xof: 2_400_000, source: 'previsions' },
  objectifDeLEquipe({ [B]: { '2026-11': 1_000_000 } }, prevs, B, '2026-12'));
dit('C3 … 0 posé pour l’équipe tait l’objectif ce mois-ci, même s’il y en a un aux Prévisions', null,
  objectifDeLEquipe({ [B]: { '2026-12': 0 } }, prevs, B, '2026-12'));
dit('C4 … sans l’un ni l’autre, rien (la base du 3 décembre 2026 : aucun objectif posé)', null, objectifDeLEquipe({}, {}, B, '2026-12'));
dit('C5 … l’objectif d’une autre branche ne parle pas ici, ni un mois à venir', [null, null],
  [objectifDeLEquipe({ 'br-2': { '2026-12': 900_000 } }, {}, B, '2026-12'), objectifDeLEquipe({ [B]: { '2027-01': 900_000 } }, {}, B, '2026-12')]);
dit('C6 le geste de la direction : poser, taire, rendre la parole aux Prévisions, sans toucher aux autres branches',
  [{ 'br-2': { '2026-12': 5 }, [B]: { '2026-12': 1_234_567 } }, { 'br-2': { '2026-12': 5 }, [B]: { '2026-12': 0 } }, { [B]: {}, 'br-2': { '2026-12': 5 } }],
  [avecLObjectifDeLEquipe({ 'br-2': { '2026-12': 5 } }, B, '2026-12', 1_234_567.4),
    avecLObjectifDeLEquipe({ 'br-2': { '2026-12': 5 } }, B, '2026-12', 0),
    avecLObjectifDeLEquipe({ [B]: { '2026-12': 7 }, 'br-2': { '2026-12': 5 } }, B, '2026-12', null)]);

/* Décembre 2026 : fermé le dimanche et le lundi (le 7 décembre, un lundi). */
const ouvertureDe = (j: string) => {
  const jds = new Date(`${j}T12:00:00Z`).getUTCDay();
  return { closed: jds === 0 || jds === 1 };
};
dit('C7 les jours d’ouverture de décembre : 23 en tout, 21 restent le jeudi 3 (aujourd’hui compris)', { restants: 21, total: 23 }, joursDOuverture(AUJ, ouvertureDe));
dit('C8 … le dernier jour, un seul reste ; un jour fermé ne compte jamais', [{ restants: 1, total: 23 }, { restants: 0, total: 22 }],
  [joursDOuverture('2026-12-31', ouvertureDe), joursDOuverture('2026-12-31', (j) => (j === '2026-12-31' ? { closed: true } : ouvertureDe(j)))]);
const j1 = jaugeDeLEquipe({ encaisseXof: 995_999, objectifXof: 1_000_000, aujourdhui: AUJ, ouvertureDe });
dit('C9 la jauge : 99,6 % se dit 99 %, pas atteint, le reste, la part du mois passée',
  [99, false, 4001, 2 / 23], [j1.pct, j1.atteint, j1.resteXof, j1.partDuMois]);
const j2 = jaugeDeLEquipe({ encaisseXof: 1_250_000, objectifXof: 1_000_000, aujourdhui: AUJ, ouvertureDe });
dit('C10 … dépassé : 125 %, la jauge pleine sans déborder, plus rien à encaisser', [125, 1, true, 0], [j2.pct, j2.part, j2.atteint, j2.resteXof]);
const pourLEquipe = phrasesDeLaJauge(j1, { encaisseXof: 995_999, objectifXof: 1_000_000 });
dit('C11 l’équipe au fauteuil lit le pourcentage et les jours, aucun franc', {
  titre: '99 % de l’objectif du mois', jours: 'Encore 21 jours d’ouverture, aujourd’hui compris.', francs: null,
}, pourLEquipe);
vrai('C12 … et aucun montant ne se glisse dans ce qu’elle lit', !/\d\s?\d{3}|F\b|francs/.test(`${pourLEquipe.titre} ${pourLEquipe.jours}`));
dit('C13 qui voit les prix lit aussi les francs', `${fmt(995_999)} encaissés sur ${fmt(1_000_000)} · reste ${fmt(4001)}`,
  phrasesDeLaJauge(j1, { encaisseXof: 995_999, objectifXof: 1_000_000, fmt }).francs);
dit('C14 atteint ; le dernier jour ; le mois fini', ['Objectif atteint : 125 %', 'Encore 1 jour d’ouverture, aujourd’hui compris.', 'Le mois est fini : plus aucun jour d’ouverture.'], [
  phrasesDeLaJauge(j2, { encaisseXof: 1, objectifXof: 1 }).titre,
  phrasesDeLaJauge({ ...j1, restants: 1 }, { encaisseXof: 1, objectifXof: 1 }).jours,
  phrasesDeLaJauge({ ...j1, restants: 0 }, { encaisseXof: 1, objectifXof: 1 }).jours,
]);

/* ── D. LE CÂBLAGE ───────────────────────────────────────────────────── */

const EQ = 'src/apps/trone/routes/equipe/';
const monMois = sansCommentaires(`${EQ}MonMois.tsx`);
const comp = sansCommentaires(`${EQ}LEquipeVoitSonMois.tsx`);
const personnel = sansCommentaires(`${EQ}Personnel.tsx`);
const mesTaches = sansCommentaires(`${EQ}MesTaches.tsx`);
const dash = sansCommentaires('src/apps/trone/routes/pilotage/Dashboard.tsx');
const index = lis('src/apps/trone/routes/index.tsx');

const ordre = ['<MesTachesEnTete />', '<MaProgressionVersLaPrime moi={moi}', '<LObjectifDeLEquipe direction={gerant} />',
  '<MesPourboiresEnDirect moi={moi} />', '<MonEspace moi={moi}', 'id="mm-pointage"', 'Têtes à compléter'].map((x) => monMois.indexOf(x));
dit('D1 Mon mois s’ouvre sur les tâches, puis la progression, puis l’objectif ; les pourboires, Mon espace, le pointage et les têtes suivent', true,
  ordre.every((i) => i >= 0) && ordre.every((i, k) => k === 0 || i > ordre[k - 1]));
vrai('D2 … et les tâches viennent juste sous le titre', /mon espace\."\s*\/>\s*(\{\}\s*)?<MesTachesEnTete \/>/.test(monMois));
dit('D3 aucun bloc d’avant n’est retiré', [], ['<MesPourboiresEnDirect moi={moi} />', '<MonEspace moi={moi}', 'id="mm-pointage"', '<MaFacture', 'Mon journal',
  'Têtes à compléter', '<TrClassement', 'Corriger un pointage', 'Ce compte n’est rattaché à aucune fiche du personnel', 'Mes points', 'Prime du mois']
  .filter((x) => !monMois.includes(x)));
dit('D4 les blocs de chiffres se replient, ils ne disparaissent pas', [true, true, true], [
  monMois.includes('<Replie titre="Le détail de mes points"'), monMois.includes('<Replie titre={gerant ? \'Le mois de l’équipe\' : \'Mon mois en chiffres\'}>'),
  monMois.includes('<Replie titre="Corriger un pointage">')]);
vrai('D5 le pointage reste déplié (la cible du geste « Pointer »)', monMois.indexOf('id="mm-pointage"') < monMois.indexOf('<Replie titre="Le détail de mes points"'));

dit('D6 Personnel & paie lit la règle sortie, plus la sienne', [true, true, false, false], [
  personnel.includes('productionDuMois(appts, {'), personnel.includes('compteDeLaRegle(regle, production.get(staffId),'),
  personnel.includes('v.gestes += 1 / mains.length'), /createStore<ReglePrime\[\]>/.test(personnel)]);
const liaisons = ['src/apps/trone/routes/equipe/seuils.ts', `${EQ}Personnel.tsx`, `${EQ}MonMois.tsx`, `${EQ}LEquipeVoitSonMois.tsx`]
  .map((f) => (lis(f).match(/bindDocument\([^)]*'mnd_seuils_primes'\)/g) ?? []).length);
dit('D7 un seul magasin du barème, une seule liaison au document', [1, 0, 0, 0], liaisons);

vrai('D8 la progression ne lit que SA fiche', comp.includes('const maFiche = production.get(moi.id);')
  && (comp.match(/production\.get\(/g) ?? []).length === 1 && !/production\.(values|entries|forEach)\(/.test(comp));
dit('D9 ni salaire, ni primes inscrites, ni pourboires d’une autre dans les trois blocs', [false, false, false, false],
  [/salaire/i.test(comp), /usePrimes|mnd_primes/.test(comp), /useTips|tipsFor/.test(comp), /computePay|paieDuMois/.test(comp)]);
vrai('D10 les montants de la prime passent par fmtMoney', comp.includes('const fmt = (x: number) => fmtMoney(x, currency);') && comp.includes('phraseDeLaProgression(p, fmt)'));

dit('D11 l’encaissé est celui du tableau de bord : la même porte, les mêmes données, la même borne', [true, true, true], [
  comp.includes('revenuDuMois({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }, mk, { cut: aujourdhui })'),
  dash.includes('revenuDuMois({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }, thisMonth, { cut: today })'),
  ['const [invoices] = usePiecesDeLaMaison();', 'const appts = useBranchAppointments();', 'const byId = useServicesById();', 'const [apprenants] = useApprenants();', 'const [abonnes] = useSubscribers();']
    .every((x) => comp.includes(x) && dash.includes(x))]);
vrai('D12 … sans recompter l’encaissé à sa façon', !/encaisseDuMois|lignesEncaissees|invoiceReglements/.test(comp));
dit('D13 les francs seulement pour qui voit déjà les prix ; rien pour l’équipe sans objectif', [true, true, true], [
  comp.includes('voitLesFrancs: voitLesPrix(monProfil?.role, mesDomaines),'),
  comp.includes('fmt: voitLesFrancs ? fmt : undefined'),
  comp.includes('if (!objectif && !direction) return null;')]);
vrai('D14 l’objectif d’équipe : un document, lu de l’équipe, posé par la direction seule à l’écran',
  lis('src/shared/objectif-de-l-equipe.ts').includes("bindDocument(objectifDeLEquipeStore, 'mnd_objectif_de_l_equipe');")
  && comp.includes('{direction && (\n        <ReglageDeLObjectif'));

dit('D15 « C’est fait » en tête de Mon mois : la marque de Mes tâches, à la minute du salon, dix secondes pour « Annuler »', [true, true, true, true], [
  comp.includes('data-tmm="c-est-fait" onClick={() => cestFait(m)}'),
  comp.includes('const le = minuteDuSalonDite(momentDuSalon());') && comp.includes('marqueFaite(x, le, monNom)'),
  comp.includes('window.setTimeout(() => setRangee(null), 10_000)'),
  comp.includes('marqueRouverte(x)')]);
dit('D16 la liste de Mon mois est celle de Mes tâches (mêmes règles du Fil)', [true, true, true], [
  comp.includes('lesTachesDe(tous, {') && mesTaches.includes('lesTachesDe(tous, {'),
  [comp, mesTaches].every((f) => f.includes('ouverte: (m) => demandeOuverte(m, invoices),')),
  mesTaches.includes('marqueFaite(x, maintenant(), monNom)')]);
vrai('D17 le geste direct passe par la garde des écrans', comp.includes('const geste = gesteDeLaTache(m, peut);') && comp.includes('peut: (chemin: string) => peutVoir(monProfil?.role, chemin, mesDomaines),'));

dit('D18 le jour du salon, jamais l’horloge du poste', [true, false, false],
  [comp.includes('momentDuSalon().jour'), /getHours\(|todayISO\(|toISOString\(\)\.slice\(0, 10\)/.test(comp), /new Date\(\)/.test(comp)]);
dit('D19 aucune rubrique de plus dans la barre : la table des routes ignore ces blocs', [false, false],
  [index.includes('LEquipeVoitSonMois'), index.includes('objectif-de-l-equipe')]);
const textes = (comp.match(/>[^<>{}]+</g) ?? []).join(' ') + (comp.match(/'[^'\n]*'|`[^`\n]*`/g) ?? []).join(' ');
dit('D20 la copie vouvoie, sans émoji', [[], false], [
  textes.match(/(?<!\p{L})(tu|ton|ta|tes|toi|te)(?!\p{L})/giu) ?? [],
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(comp)]);

const textesDeMonMois = (monMois.match(/>[^<>{}]+</g) ?? []).join(' ') + (monMois.match(/'[^'\n]*'|`[^`\n]*`/g) ?? []).join(' ');
dit('D21 Mon mois vouvoie l’employée, comme le reste du Trône', [],
  textesDeMonMois.match(/(?<!\p{L})(tu|ton|ta|tes|toi|te)(?!\p{L})/giu) ?? []);

console.log(ko === 0 ? `\n${n}/${n} épreuves tiennent.` : `\n${ko} épreuve(s) sur ${n} en échec.`);
process.exitCode = ko === 0 ? 0 : 1;
