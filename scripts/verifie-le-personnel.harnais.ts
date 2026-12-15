/* LE PERSONNEL, UNE PERSONNE À LA FOIS, ÉPROUVÉ — 9 décembre 2026.
   `node scripts/verifie-le-personnel.mjs`

   Ce que la maquette 8quV7Kww… a promis, avec les sept choix de Yéman :
   · le bulletin porte le salaire DU MOIS : une augmentation à effet futur
     ne le touche pas, une augmentation passée est déjà sur la fiche (2) ;
   · une échéance de prêt reportée ne retient rien ce mois-là et le prêt
     dure un mois de plus ; jamais deux retenues sur un bulletin (3) ;
   · le fil d'une personne range avances, primes, retenues, prêts,
     augmentations et paies, du plus récent au plus ancien ;
   · ses papiers se lisent avec les mêmes règles sur la grille et le volet ;
   · le jour de paie suit la règle du 5 ;
   · la 0288 range `mnd_augmentations` parmi les clés privées de la direction, sans rien retirer de la 0166.
   Les attentes viennent de la PROMESSE, jamais du calcul du code. */
import { readFileSync } from 'node:fs';
import {
  COLONNES_DE_PAPIERS, compteDesPapiers, compteParOnglet, departAvantLaFin, echeancierDuPret, filDeLaPaie, jourDePaieDuBulletin, moisPrecedent, moisSuivant,
  papiersDe, parMois, resumeDeLaPersonne, salaireDeBaseDuMois, sousLeFiltre, type Augmentation,
} from '../src/shared/personnel-pur';
import { texteDeLAvenant, texteDeLaCreance, VERSION_AVENANT, VERSION_CREANCE } from '../src/shared/papiers-a-signer';
import { retenuePrevueDuMois, type Pret } from '../src/shared/foyer';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       attendu ${JSON.stringify(attendu)}\n       obtenu  ${JSON.stringify(obtenu)}`}`);
};
const lis = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/* ── 1. LE SALAIRE DU MOIS (choix 2) ── */
const aug = (effetLe: string, deXof: number, aXof: number): Augmentation => ({ id: effetLe, deXof, aXof, effetLe, creeLe: '2026-12-09', par: 'd' });
dit('sans augmentation, la fiche fait foi', 150000, salaireDeBaseDuMois(150000, [], '2026-12'));
dit('une augmentation à effet en janvier ne touche pas décembre', 150000, salaireDeBaseDuMois(170000, [aug('2027-01-01', 150000, 170000)], '2026-12'));
dit('le mois de la date d’effet porte déjà le nouveau salaire', 170000, salaireDeBaseDuMois(170000, [aug('2027-01-01', 150000, 170000)], '2027-01'));
dit('une augmentation passée ne change rien : la fiche la porte', 170000, salaireDeBaseDuMois(170000, [aug('2026-10-01', 150000, 170000)], '2026-12'));
dit('deux augmentations à venir : la plus proche dit le salaire d’avant', 150000,
  salaireDeBaseDuMois(200000, [aug('2027-03-01', 170000, 200000), aug('2027-01-01', 150000, 170000)], '2026-12'));
dit('entre les deux, c’est le palier intermédiaire', 170000,
  salaireDeBaseDuMois(200000, [aug('2027-03-01', 170000, 200000), aug('2027-01-01', 150000, 170000)], '2027-02'));
dit('le run de paie lit ce salaire-là, pour la base ET pour la part du prêt', [true, true, true], (() => {
  const paie = lis('src/apps/trone/routes/equipe/Paie.tsx');
  return [
    paie.includes('const baseDuMois = salaireDeBaseDuMois(s.salaireXof ?? 0, augmentationsDe(augmentations, s.id), period);'),
    paie.includes('base: baseDuMois, heuresSup: 0,'),
    paie.includes('{ id: s.id, nom: s.name, baseXof: baseDuMois }, period);'),
  ];
})());

/* ── 2. L’ÉCHÉANCIER ET LES MOIS REPORTÉS (choix 3) ── */
const e1 = echeancierDuPret({ resteXof: 100000, mensXof: 30000, depuisMois: '2026-12' });
dit('100 000 à 30 000 par mois : quatre bulletins, le dernier plus petit', [30000, 30000, 30000, 10000], e1.map((e) => e.retenueXof));
dit('le reste descend à zéro', [70000, 40000, 10000, 0], e1.map((e) => e.resteApresXof));
dit('les mois se suivent', ['2026-12', '2027-01', '2027-02', '2027-03'], e1.map((e) => e.mois));
const e2 = echeancierDuPret({ resteXof: 100000, mensXof: 30000, depuisMois: '2026-12', moisSautes: ['2027-01'] });
dit('un mois reporté ne retient rien et le prêt dure un mois de plus', [30000, 0, 30000, 30000, 10000], e2.map((e) => e.retenueXof));
dit('le mois reporté est marqué, les autres gardent leur rang', [false, true, false, false, false], e2.map((e) => e.sautee));
dit('jamais deux retenues sur un même bulletin : le rang saute le mois reporté', [1, 0, 2, 3, 4], e2.map((e) => e.rang));
dit('sans mensualité, aucun échéancier', 0, echeancierDuPret({ resteXof: 100000, mensXof: 0, depuisMois: '2026-12' }).length);

const pret = (o: Partial<Pret> = {}): Pret => ({
  id: 'p1', branchId: 'b', date: '2026-11-10', type: 'pret', associe: 'A. B.', motif: 'avance', amountXof: 100000, personneId: 's1',
  genre: 'equipe', retenue: { partPct: 20, premierMois: '2026-12' }, ...o,
} as Pret);
const membre = { id: 's1', nom: 'A. B.', baseXof: 150000 };
dit('la retenue prévue du mois : la part du salaire de base', 30000, retenuePrevueDuMois([pret()], 'b', membre, '2026-12')?.prevuXof ?? null);
dit('le mois reporté ne propose rien', null, retenuePrevueDuMois([pret({ retenue: { partPct: 20, premierMois: '2026-12', moisSautes: ['2026-12'] } })], 'b', membre, '2026-12'));
dit('le mois d’après reprend', 30000, retenuePrevueDuMois([pret({ retenue: { partPct: 20, premierMois: '2026-12', moisSautes: ['2026-12'] } })], 'b', membre, '2027-01')?.prevuXof ?? null);
dit('les prêts d’avant, sans moisSautes, retiennent comme avant', 30000, retenuePrevueDuMois([pret()], 'b', membre, '2027-01')?.prevuXof ?? null);

/* ── 3. LE FIL D’UNE PERSONNE ── */
const fil = filDeLaPaie({
  staffId: 's1',
  avances: [{ id: 'av1', employeeId: 's1', amountXof: 20000, date: '2026-12-03', period: '2026-12' }, { id: 'av2', employeeId: 's2', amountXof: 5000, date: '2026-12-04', period: '2026-12' }],
  primes: [{ id: 'pr1', type: 'exceptionnelle', amountXof: 10000, date: '2026-11-20' }],
  retenues: [{ id: 'rt1', type: 'absence', amountXof: 5000, date: '2026-11-15' }],
  prets: [{ id: 'p1', type: 'pret', date: '2026-11-10', amountXof: 100000, motif: 'avance', personneId: 's1', retenue: { partPct: 20, premierMois: '2026-12' } }],
  augmentations: [aug('2027-01-01', 150000, 170000)],
  runs: [{ id: 'r11', period: '2026-11', status: 'paye', paidAt: '2026-12-05', lines: [{ employeeId: 's1', result: { net: 155000 }, deductions: { avance: 0 } }] }],
});
dit('le fil va du plus récent au plus ancien', true, fil.every((l, i) => i === 0 || fil[i - 1].date >= l.date));
dit('il porte chaque genre une fois, et rien d’une autre personne', ['augmentation', 'paie', 'avance', 'prime', 'retenue', 'pret'], fil.map((l) => l.genre));
dit('l’avance d’une autre personne n’y est pas', false, fil.some((l) => l.id.includes('av2')));
dit('le filtre « argent » garde augmentations, avances, primes et retenues', ['augmentation', 'avance', 'prime', 'retenue'], fil.filter((l) => sousLeFiltre(l, 'argent')).map((l) => l.genre));
dit('le filtre « prêt » garde le prêt', ['pret'], fil.filter((l) => sousLeFiltre(l, 'pret')).map((l) => l.genre));
dit('le filtre « paies » garde les bulletins', ['paie'], fil.filter((l) => sousLeFiltre(l, 'paies')).map((l) => l.genre));
dit('par mois, du plus récent au plus ancien', ['2027-01', '2026-12', '2026-11'], parMois(fil).map((m) => m.mois));
const filNegatif = filDeLaPaie({
  staffId: 's1', avances: [], primes: [], retenues: [], prets: [], augmentations: [],
  runs: [{ id: 'r12', period: '2026-12', status: 'brouillon', lines: [{ employeeId: 's1', result: { net: -30000 }, deductions: { avance: 0, retenuePret: 30000 } }] }],
});
dit('un net négatif se dit négatif dans le fil, jamais comme une somme à toucher', ['moins', -30000],
  [filNegatif.find((l) => l.genre === 'paie')?.sens, filNegatif.find((l) => l.genre === 'paie')?.montantXof]);

/* ── 4. LE RÉSUMÉ DE LA LIGNE REPLIÉE ── */
dit('rien en attente', [{ ton: 'doux', texte: 'Rien en attente' }], resumeDeLaPersonne({ restePretXof: 0, avanceDuMoisXof: 0, primeDuMoisXof: 0, aSigner: 0, manquants: 0 }));
dit('à signer passe devant, puis le prêt, puis l’avance ; jamais plus de trois', ['1 à signer', 'Prêt · reste 70 000 F', 'Avance 20 000 F'],
  resumeDeLaPersonne({ restePretXof: 70000, avanceDuMoisXof: 20000, primeDuMoisXof: 10000, aSigner: 1, manquants: 2 }).map((p) => p.texte));

/* ── 5. SES PAPIERS ── */
const jour = '2026-12-09';
const cdi = papiersDe({ fiche: { contractType: 'CDI', cnssNum: '12' }, pieces: [], reglementEnVigueur: 'v2', identite: 'non', pret: null, jour });
dit('les papiers suivent l’ordre des colonnes', COLONNES_DE_PAPIERS.filter(([c]) => c !== 'avenant' && c !== 'lettres-du-pret').map(([c]) => c), cdi.map((p) => p.colonne));
dit('une CDI sans rien : contrat, fiche de poste, aptitude manquent ; règlement jamais remis ; CNSS déposé', ['manquant', 'manquant', 'manquant', 'manquant', 'manquant', 'depose'], cdi.map((p) => p.etat));
dit('le contrat et la fiche de poste se préparent depuis un modèle, le règlement se signe à l’écran', [true, true, true], [cdi[0].aPreparer, cdi[2].aPreparer, cdi[1].aSigner]);
dit('la ligne repliée compte 1 à signer (le règlement) et 4 manquants (contrat, fiche, aptitude, identité)', { aSigner: 1, manquants: 4 }, compteDesPapiers(cdi));
const signe = papiersDe({
  fiche: { contractType: 'CDI', cnssNum: '12', reglement: { at: '2026-09-06', version: 'v2', signature: 'x' }, aptitude: { apte: true, le: '2026-09-01' } },
  pieces: [{ id: 'c1', type: 'contrat', titre: 'Contrat de travail', le: '2026-09-01', fichier: { url: 'x' } }, { id: 'a1', type: 'avenant', titre: 'Avenant · salaire', le: '2026-12-09' }],
  reglementEnVigueur: 'v2', identite: 'oui', pret: { signees: true, vierges: false }, jour,
});
dit('contrat signé, avenant préparé qui attend, lettres au coffre, règlement signé, aptitude valide, identité déposée', ['signe', 'attend', 'signe', 'signe', 'manquant', 'valide', 'depose', 'depose'], signe.map((p) => p.etat));
dit('l’avenant préparé attend sa signature à l’écran', [true, 'a1'], [signe[1].aSigner, signe[1].pieceId]);
dit('un règlement d’une version dépassée attend la nouvelle', 'attend',
  papiersDe({ fiche: { contractType: 'CDD', reglement: { at: '2026-01-01', version: 'v1', signature: 'x' } }, pieces: [], reglementEnVigueur: 'v2', identite: 'inconnu', jour }).find((p) => p.colonne === 'reglement')?.etat);
dit('un prestataire : contrat à préparer, règlement, fiche, aptitude et CNSS sans objet', ['manquant', 'sans-objet', 'sans-objet', 'sans-objet', 'manquant', 'sans-objet'],
  papiersDe({ fiche: { contractType: 'prestataire' }, pieces: [], reglementEnVigueur: 'v2', identite: 'non', jour }).map((p) => p.etat));
dit('un associé sans contrat : le contrat est sans objet', 'sans-objet', papiersDe({ fiche: { associe: true }, pieces: [], reglementEnVigueur: 'v2', identite: 'oui', jour })[0].etat);
dit('les lettres du prêt préparées mais pas signées sont à signer', [true, false],
  (() => { const p = papiersDe({ fiche: {}, pieces: [], reglementEnVigueur: 'v2', identite: 'oui', pret: { signees: false, vierges: true }, jour }).find((x) => x.colonne === 'lettres-du-pret')!; return [p.aSigner, p.aPreparer]; })());

/* ── 6. LES MOIS ET LE JOUR DE PAIE ── */
dit('le mois suivant et le mois d’avant passent l’année', ['2027-01', '2026-11', '2025-12'], [moisSuivant('2026-12'), moisPrecedent('2026-12'), moisPrecedent('2026-01')]);
dit('le bulletin de novembre 2026 se paie le samedi 5 décembre', '2026-12-05', jourDePaieDuBulletin('2026-11'));
dit('un 5 qui tombe un dimanche passe au samedi 4 (bulletin d’août 2027)', '2027-09-04', jourDePaieDuBulletin('2027-08'));
dit('un 5 qui tombe un lundi passe au mardi 6 (bulletin de juin 2027)', '2027-07-06', jourDePaieDuBulletin('2027-06'));
dit('un 5 qui tombe un lundi passe au mardi 6 (bulletin de mars 2027)', '2027-04-06', jourDePaieDuBulletin('2027-03'));

/* ── 7. CE QUE LE CODE PROMET ── */
const sql = lis('supabase/migrations/0288_les_augmentations_du_personnel.sql');
dit('la 0288 garde toute la liste de la 0166 et y ajoute mnd_augmentations', ['mnd_paie_overrides', 'mnd_primes', 'mnd_paie_confirm', 'mnd_retenues', 'mnd_les_paiements', 'mnd_paiements_factures', 'mnd_augmentations'],
  [...sql.matchAll(/'(mnd_[a-z_]+)'/g)].map((m) => m[1]));
dit('le magasin des augmentations porte cette clé et se lie aux documents', [true, true], (() => {
  const a = lis('src/apps/trone/routes/equipe/augmentations.ts');
  return [a.includes("'mnd_augmentations'"), a.includes('bindDocument(')];
})());
dit('le Personnel ouvre sur L’équipe, avec les cinq entrées et Plus', [true, true, true, true, true], (() => {
  const p = lis('src/apps/trone/routes/equipe/Personnel.tsx');
  return [p.includes("useState<Tab>('personnel')"), p.includes('className="rh-barre"'), p.includes('La paie du mois'), p.includes("navigate('/prets-personnel')"), p.includes('ENTREES_SOUS_PLUS')];
})());
dit('aucun tiret cadratin dans ce que les écrans du personnel disent', [], ['LEquipe', 'LesPapiers'].filter((f) => /[>'"][^<'"]*—[^<'"]*['"<]/.test(lis(`src/apps/trone/routes/equipe/rh/${f}.tsx`).replace(/\/\*[\s\S]*?\*\//g, ''))));

/* ── 8. LE LOT 2 (15 décembre 2026) ── */
/* Le départ avant la fin du prêt (choix 4). */
dit('reste dû 140 000, solde estimé 200 000, plafond 30 % : 60 000 retenus, 80 000 en créance', { retenuXof: 60000, creanceXof: 80000, plafondXof: 60000 },
  departAvantLaFin({ resteDuPretXof: 140000, soldeNetXof: 200000, plafondPct: 30 }));
dit('un reste dû sous le plafond se retient en entier, sans créance', { retenuXof: 20000, creanceXof: 0, plafondXof: 60000 },
  departAvantLaFin({ resteDuPretXof: 20000, soldeNetXof: 200000, plafondPct: 30 }));
dit('sans plafond réglé, tout le reste dû se retient, jamais plus que le solde', [{ retenuXof: 140000, creanceXof: 0, plafondXof: null }, { retenuXof: 50000, creanceXof: 90000, plafondXof: null }],
  [departAvantLaFin({ resteDuPretXof: 140000, soldeNetXof: 200000 }), departAvantLaFin({ resteDuPretXof: 140000, soldeNetXof: 50000, plafondPct: null })]);
dit('aucun prêt : rien à retenir, rien en créance', { retenuXof: 0, creanceXof: 0, plafondXof: 60000 }, departAvantLaFin({ resteDuPretXof: 0, soldeNetXof: 200000, plafondPct: 30 }));
/* Les compteurs de « Plus ». */
dit('les compteurs se font par onglet, les urgents à part', { entretiens: { n: 2, urgents: 1 }, temps: { n: 1, urgents: 0 } },
  compteParOnglet([{ onglet: 'entretiens', urgent: true }, { onglet: 'entretiens' }, { onglet: 'temps', urgent: false }]));
dit('rien à regarder : aucun compteur', {}, compteParOnglet([]));
/* Les textes préparés. */
const av = texteDeLAvenant({ maison: 'Maison MND', ville: 'Cotonou', nom: 'A. B.', fonction: 'Praticienne', deXof: 150000, aXof: 170000, effetLe: '2027-01-01', note: 'un an de Maison' });
dit('l’avenant : trois articles ; la rémunération dit d’où, vers où, depuis quand, et le motif', [3, true, true, 'Motif : un an de Maison.'],
  [av.articles.length, av.articles[1].lignes[0].includes('150 000 F CFA') && av.articles[1].lignes[0].includes('170 000 F CFA'), /janvier/.test(av.articles[1].lignes[0]), av.articles[1].lignes[1]]);
dit('l’avenant porte sa version, son fichier daté de l’effet, et pas de signature de la Maison sans tracé gardé', [VERSION_AVENANT, 'avenant-2027-01-01.pdf', false],
  [av.version, av.fichier, 'signatureMaison' in av]);
dit('avec le tracé gardé, l’avenant le porte', 'Y. B.', texteDeLAvenant({ maison: 'Maison MND', nom: 'A. B.', deXof: 1, aXof: 2, effetLe: '2027-01-01', signatureMaison: { trace: 'data:image/png;base64,x', nom: 'Y. B.' } }).signatureMaison?.nom);
const cr = texteDeLaCreance({ maison: 'Maison MND', ville: 'Cotonou', nom: 'A. B.', pretXof: 200000, pretLe: '2026-10-01', rembourseXof: 60000, retenuXof: 60000, creanceXof: 80000, dernierJour: '2026-12-31' });
dit('la créance : le prêt, ce qui a été rendu (bulletins et solde de tout compte), ce qui reste dû, sans intérêt', [3, true, true, true, VERSION_CREANCE],
  [cr.articles.length, cr.articles[1].lignes[0].includes('60 000 F CFA ont été remboursés') && cr.articles[1].lignes[0].includes('solde de tout compte'), cr.articles[2].lignes[0].includes('80 000 F CFA'), cr.articles[2].lignes[0].includes('sans intérêt'), cr.version]);
dit('sans retenue au solde, la créance ne la mentionne pas', false, texteDeLaCreance({ maison: 'M', nom: 'A', pretXof: 1, pretLe: '2026-10-01', rembourseXof: 0, retenuXof: 0, creanceXof: 1, dernierJour: '2026-12-31' }).articles[1].lignes[0].includes('solde de tout compte'));
/* Un papier préparé (texte, sans fichier) attend sa signature, dans la grille comme dans le volet. */
dit('une pièce préparée sans fichier attend sa signature à l’écran', ['attend', true],
  (() => { const p = papiersDe({ fiche: { contractType: 'CDI' }, pieces: [{ id: 'a2', type: 'avenant', titre: 'Avenant', le: '2026-12-15' }], reglementEnVigueur: 'v2', identite: 'oui', jour }).find((x) => x.colonne === 'avenant')!; return [p.etat, p.aSigner]; })());
/* Ce que le code promet. */
const sql2 = lis('supabase/migrations/0289_la_personne_signe_son_papier.sql');
dit('la 0289 laisse la personne poser le fichier sur SA pièce partagée sans fichier, et rien d’autre', [true, true, true, true, true], [
  /create policy rh_signer_ma_piece on public\.rh for update/.test(sql2),
  /using \([\s\S]*not \(data \? 'fichier'\)/.test(sql2),
  /with check \([\s\S]*\(data \? 'fichier'\)/.test(sql2),
  (sql2.match(/public\.est_ma_fiche\(data ->> 'staffId'\)/g) ?? []).length === 2,
  /rh_fichiers_deposer_le_mien[\s\S]*\(storage\.foldername\(name\)\)\[2\] = 'partage'/.test(sql2),
]);
const lequipe = lis('src/apps/trone/routes/equipe/rh/LEquipe.tsx');
dit('la même fenêtre de signature sert à la direction et à Mon espace', [true, true, true], [
  lequipe.includes('<SignerLaPiece personne={signerPiece.m} piece={signerPiece.piece} texte={signerPiece.texte} parLaDirection'),
  lis('src/apps/trone/routes/equipe/rh/MonEspace.tsx').includes('parLaDirection={false}'),
  lis('src/apps/trone/routes/equipe/rh/SignerLaPiece.tsx').includes('deposeLaPiece(personne.id, piece.id, true, pris.fichier)'),
]);
dit('l’avenant préparé porte son texte ; les lettres du prêt se signent depuis Son prêt ; le départ règle le prêt ; Plus compte', [true, true, true, true], [
  lequipe.includes('le: effetLe, partage: true, par: moi, texte,'),
  lequipe.includes('const signable = !!courant.retenue && peutSignerALEcran(termes, termes, { trop, mensXof: mens, baseXof: base });'),
  lis('src/apps/trone/routes/equipe/rh/ArriveesDeparts.tsx').includes("motif: 'Retenue sur le solde de tout compte', amountXof: fin.retenuXof"),
  lis('src/apps/trone/routes/equipe/Personnel.tsx').includes('const compteurs = compteParOnglet(ceQuiAttend);'),
]);
dit('aucun tiret cadratin dans les nouveaux écrans', [], ['SignerLaPiece', 'MonEspace'].filter((f) => /[>'"][^<'"]*—[^<'"]*['"<]/.test(lis(`src/apps/trone/routes/equipe/rh/${f}.tsx`).replace(/\/\*[\s\S]*?\*\//g, ''))));

console.log(ko ? `\n${ko} controle(s) en echec.` : '\nTout passe.');
if (ko) process.exitCode = 1;
