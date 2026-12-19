/* LE CODE AU SERVEUR, ÉPROUVÉ — `node scripts/verifie-le-code-au-serveur.mjs`.

   `demande-submit` (fonction Edge) ne peut rien importer du dépôt : elle
   RECOPIE le noyau pur du code de l'offre. Deux calculs d'argent finissent
   toujours par diverger, et c'est au comptoir qu'on l'apprend. Ce harnais lit
   la copie entre ses deux repères, la fait tourner sur les mêmes cas que
   l'original (`src/shared/offres-pur.ts`) et exige le même résultat au franc.

   Il tient aussi les règles de sécurité à la lettre du fichier : le
   navigateur n'y dicte jamais un pourcentage ni une remise, la remise s'écrit
   PAR LIGNE et jamais en `discountPct` (qui porte sur tout le rendez-vous),
   et le code se lit dans `mnd_offers`. Les commentaires sont effacés avant
   la lecture : un exemple dans une explication n'est pas une instruction. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  codeNormalise, estAPlaces, gesteSansRemise, joursEntre, lHeureTombeBien, lignesDuCode, minutesDeLHeure, offreDuCode, offreDuJourDeLaVenue,
  placesRestantes, plageDeLaVenue, porteSurLHeureDeLaVenue,
} from '../src/shared/offres-pur';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const source = readFileSync(path.join(process.cwd(), 'supabase/functions/demande-submit/index.ts'), 'utf8');
/* Les commentaires effacés, les retours à la ligne gardés. */
const sansCommentaires = source
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
  .replace(/^[ \t]*\/\/.*$/gm, '');

/* ── La copie, extraite et exécutée ────────────────────────────────── */
const debut = source.indexOf('/* ══ COPIE DE offres-pur : DÉBUT ══ */');
const fin = source.indexOf('/* ══ COPIE DE offres-pur : FIN ══ */');
dit('la copie a ses deux reperes, dans l ordre', true, debut > 0 && fin > debut);
const bloc = source.slice(debut, fin);
/* Le second bloc : la résolution du code, qui ne touche ni la base ni le
   réseau, extraite pour tourner POUR DE VRAI plutôt que d'être jugée sur la
   lettre du fichier. Ce qui interroge la base reste dehors, et se juge, lui,
   à la lettre, plus bas. */
const debutR = source.indexOf('/* ══ RÉSOLUTION DU CODE : DÉBUT ══ */');
const finR = source.indexOf('/* ══ RÉSOLUTION DU CODE : FIN ══ */');
dit('la resolution a ses deux reperes, apres la copie', true, debutR > fin && finR > debutR);
const blocR = source.slice(debutR, finR);
dit('... et ne touche ni la base ni le reseau', [false, false],
  [/\badmin\./.test(blocR), /\bfetch\(/.test(blocR)]);
/* esbuild, par son chemin dans le dépôt : le lanceur empaquette ce harnais
   dans un dossier temporaire, d'où « esbuild » ne se résout pas. */
const { transform } = await import(pathToFileURL(path.join(process.cwd(), 'node_modules/esbuild/lib/main.js')).href) as typeof import('esbuild');
const { code: js } = await transform(
  `${bloc}${blocR}\nexport { codeNormalise, offreDuCode, lignesDuCode, dansLaSaison, remiseDuCode, raisonEnClair, estAPlaces, placesRestantes, gesteSansRemise, offreDuJourDeLaVenue, joursEntre, minutesDeLHeure, porteSurLHeureDeLaVenue, plageDeLaVenue, lHeureTombeBien, laPlaceCandidate };`,
  { loader: 'ts', format: 'esm' },
);
const banc = mkdtempSync(path.join(os.tmpdir(), 'code-au-serveur-'));
const fichier = path.join(banc, 'copie.mjs');
writeFileSync(fichier, js);
type Copie = {
  codeNormalise: (v: unknown) => string;
  offreDuCode: (o: readonly any[], c: unknown, j: string, v?: string | null, h?: string | null) => any;
  lignesDuCode: (l: readonly any[], o: any) => any[];
  dansLaSaison: (o: any, j: string) => boolean;
  remiseDuCode: (o: any) => { code: string; offreId?: string; remisesLignes?: ({ pct: number } | null)[]; raison?: string };
  raisonEnClair: (v: any) => string;
  estAPlaces: (o: any) => boolean;
  placesRestantes: (o: any, d: string | null | undefined, occ: any, auj: string) => number | null;
  gesteSansRemise: (s: any) => boolean;
  offreDuJourDeLaVenue: (o: readonly any[], v: any) => any;
  joursEntre: (a: string, b: string) => number;
  minutesDeLHeure: (v: unknown) => number | null;
  porteSurLHeureDeLaVenue: (o: any) => boolean;
  plageDeLaVenue: (o: any) => { de: number; a: number } | null;
  lHeureTombeBien: (o: any, h: unknown) => boolean;
  laPlaceCandidate: (o: any) => any;
};
let copie: Copie;
try {
  copie = await import(pathToFileURL(fichier).href);
} finally {
  rmSync(banc, { recursive: true, force: true });
}

const raisonEnClairDe = (v: unknown) => copie.raisonEnClair(v);

/* ── Les mêmes cas, le même franc ──────────────────────────────────── */
for (const v of ['rentree 10', 'Rentree10', ' RENTREE10 ', 'x'.repeat(30), '', null, undefined, 42]) {
  dit(`codeNormalise(${JSON.stringify(v)}) : la meme main`, codeNormalise(v), copie.codeNormalise(v));
}

const LIGNES = [
  { id: 'lavage', prixXof: 12000, ferme: true },
  { id: 'reprise', prixXof: 20000, ferme: true },
  { id: 'styling', prixXof: 2000, ferme: true },
  { id: 'gbeji', prixXof: 0, ferme: false },
  { id: 'lavage', prixXof: 12000, ferme: true },
];
const OFFRES = [
  { id: 'rentree', active: true, du: '2026-09-01', au: '2026-09-30', code: 'RENTREE10', discountPct: 10, serviceIds: ['lavage', 'reprise', 'gbeji'] },
  { id: 'rose', active: true, du: '2026-10-01', au: '2026-10-31', code: 'ROSE15', discountPct: 15, serviceIds: ['soin'] },
  { id: 'noel', active: true, code: 'NOEL', serviceIds: ['styling'] },
  { id: 'vide', active: true, code: 'VIDE', discountPct: 20 },
  { id: 'fou', active: true, code: 'FOU', discountPct: 200, serviceIds: ['lavage'] },
  { id: 'dort', active: false, code: 'DORT', discountPct: 10, serviceIds: ['lavage'] },
];
for (const o of [OFFRES[0], OFFRES[2], OFFRES[3], OFFRES[4], null]) {
  dit(`lignesDuCode, offre ${o ? o.id : 'aucune'} : au franc pres`, lignesDuCode(LIGNES, o), copie.lignesDuCode(LIGNES, o));
}
dit('un panier de 34 000 avec RENTREE10 fait 30 800 : deux lignes couvertes, jamais le styling',
  30800, copie.lignesDuCode(LIGNES.slice(0, 3), OFFRES[0]).reduce((t: number, l: any) => t + l.net, 0));

const LE_15 = new Date('2026-09-15T10:00:00');
const LE_15_ISO = '2026-09-15';
for (const c of ['RENTREE10', 'rentree 10', 'ROSE15', 'NOEL', 'DORT', 'INCONNU', '']) {
  dit(`offreDuCode(${JSON.stringify(c)}) le 15 septembre : la meme offre`,
    offreDuCode(OFFRES, c, LE_15)?.id ?? null, copie.offreDuCode(OFFRES, c, LE_15_ISO)?.id ?? null);
}
dit('le 1er octobre, ROSE15 court et RENTREE10 ne court plus',
  ['rose', null], [copie.offreDuCode(OFFRES, 'ROSE15', '2026-10-01')?.id ?? null, copie.offreDuCode(OFFRES, 'RENTREE10', '2026-10-01')?.id ?? null]);

/* ── UNE FOIS PAR PERSONNE, ET JAMAIS CUMULÉ ───────────────────────
   « Le code est utilisable une fois par personne. Non cumulable » (Yéman,
   24 septembre 2026). Ce qui se juge ici pour de vrai : quelle remise le
   serveur accorde, et quelle RAISON il donne quand il n'accorde rien. Une
   remise refusée sans raison se découvre au comptoir, devant la cliente. */
const CATALOGUE = [
  { id: 'lavage', data: { priceXof: 12000, priceMode: 'fixe' } },
  { id: 'reprise', data: { priceXof: 20000, priceMode: 'fixe' } },
  { id: 'styling', data: { priceXof: 2000, priceMode: 'fixe' } },
  { id: 'gbeji', data: { priceXof: 30000, priceMode: 'devis' } },
];
const LA_MAISON = 'br-maison';
const OFFRES_DU_JOUR = [
  { id: 'off-rentree', active: true, code: 'RENTREE10', discountPct: 10, serviceIds: ['lavage', 'reprise'] },
  { id: 'off-noel', active: true, code: 'NOEL', serviceIds: ['styling'] },
  { id: 'off-gbeji', active: true, code: 'GBEJI10', discountPct: 10, serviceIds: ['gbeji'] },
  { id: 'off-passee', active: true, code: 'ETE20', discountPct: 20, du: '2026-06-01', au: '2026-08-31', serviceIds: ['lavage'] },
  { id: 'off-ailleurs', active: true, branchId: 'br-autre', code: 'AILLEURS10', discountPct: 10, serviceIds: ['lavage'] },
];
const verdict = (code: unknown, serviceIds: string[], branchId = LA_MAISON) =>
  copie.remiseDuCode({ code, serviceIds, branchId, catalogue: CATALOGUE, offres: OFFRES_DU_JOUR });

dit('le code qui mord ne remise QUE les lignes couvertes, dans l ordre des prestations',
  { code: 'RENTREE10', offreId: 'off-rentree', remisesLignes: [{ pct: 10 }, null, { pct: 10 }] },
  verdict('RENTREE10', ['lavage', 'styling', 'reprise']));
dit('... et sans raison, puisqu il a mordu', undefined, verdict('RENTREE10', ['lavage']).raison);
dit('un code inconnu s inscrit et se dit inconnu',
  { code: 'JAMAISVU', raison: 'inconnu' }, verdict('JAMAISVU', ['lavage']));
dit('un code hors saison se dit inconnu lui aussi', 'inconnu', verdict('ETE20', ['lavage']).raison);
dit('le code d une autre branche ne mord pas ici', 'inconnu', verdict('AILLEURS10', ['lavage']).raison);
dit('un cadeau garde son offre, ne retire rien, et se dit CADEAU',
  { code: 'NOEL', offreId: 'off-noel', raison: 'cadeau' }, verdict('NOEL', ['styling']));
dit('... un cadeau et un code sans effet ne se confondent pas', ['cadeau', 'sans-effet'],
  [verdict('NOEL', ['styling']).raison, verdict('RENTREE10', ['styling']).raison]);
dit('un code qui ne porte sur aucun geste choisi le dit', 'sans-effet', verdict('RENTREE10', ['styling']).raison);
dit('un prix qui se dit au salon ne se remise pas', 'sans-effet', verdict('GBEJI10', ['gbeji']).raison);
dit('un cadeau qui ne couvre meme pas le geste choisi reste un cadeau', 'cadeau', verdict('NOEL', ['lavage']).raison);
dit('sans code, rien a dire', { code: '' }, verdict('', ['lavage']));
dit('la casse et les espaces ne changent rien', 'off-rentree', verdict(' rentree 10 ', ['lavage']).offreId);

dit('la note dit la raison en clair, pour qui ne connait pas nos mots',
  ['code RENTREE10', 'code RENTREE10 déjà utilisé par ce numéro', 'code JAMAISVU (aucune offre en cours)',
    "code CREATION (cadeau de l'offre, à appliquer à la Maison)",
    'code RENTREE10 (ne porte sur aucun geste choisi)', ''],
  [raisonEnClairDe({ code: 'RENTREE10' }), raisonEnClairDe({ code: 'RENTREE10', raison: 'deja-utilise' }),
    raisonEnClairDe({ code: 'JAMAISVU', raison: 'inconnu' }), raisonEnClairDe({ code: 'CREATION', raison: 'cadeau' }),
    raisonEnClairDe({ code: 'RENTREE10', raison: 'sans-effet' }), raisonEnClairDe({ code: '' })]);

/* ── LES PLACES LIMITÉES, LA MÊME RÈGLE — 4 novembre 2026 ─────────────
   La copie d'`estAPlaces`, `placesRestantes`, `gesteSansRemise` et
   `offreDuJourDeLaVenue` répond comme l'original, cas pour cas : le
   décompte, le jour vide, le samedi, l'horizon, le passé, une seule
   remise, la place tenue, les places lues de la base. */
const PLACES = {
  id: 'of-places', active: true, code: 'PLACES15', discountPct: 15, serviceIds: ['lavage', 'soin'],
  joursDeLaVenue: ['Mar', 'Mer', 'Jeu', 'Ven'], placesParJour: 3, jourVideSeulement: true, horizonJours: 14, du: '2026-11-05',
};
const AUJ_P = '2026-11-05';
const CAS_DES_PLACES: [string, string, { prises: number; autres: number } | null, Record<string, unknown>][] = [
  ['mardi vide', '2026-11-10', { prises: 0, autres: 0 }, {}],
  ['une prise', '2026-11-10', { prises: 1, autres: 0 }, {}],
  ['trois prises', '2026-11-10', { prises: 3, autres: 0 }, {}],
  ['jour occupe', '2026-11-10', { prises: 0, autres: 1 }, {}],
  ['samedi', '2026-11-14', { prises: 0, autres: 0 }, {}],
  ['quinzieme jour', '2026-11-20', { prises: 0, autres: 0 }, {}],
  ['jour passe', '2026-11-03', { prises: 0, autres: 0 }, { du: undefined }],
  ['sans occupation', '2026-11-10', null, {}],
  ['eteinte', '2026-11-10', { prises: 0, autres: 0 }, { active: false }],
  ['cinq places au reglage', '2026-11-10', { prises: 1, autres: 0 }, { placesParJour: 5 }],
];
for (const [nom, jour, occ, autre] of CAS_DES_PLACES) {
  const o = { ...PLACES, ...autre };
  dit(`placesRestantes, ${nom} : la meme reponse`, placesRestantes(o, jour, occ, AUJ_P), copie.placesRestantes(o, jour, occ, AUJ_P));
}
dit('estAPlaces, gesteSansRemise, joursEntre : les memes',
  [estAPlaces(PLACES), estAPlaces({}), gesteSansRemise({ sansRemise: true }), gesteSansRemise({}), joursEntre('2026-11-05', '2026-11-19')],
  [copie.estAPlaces(PLACES), copie.estAPlaces({}), copie.gesteSansRemise({ sansRemise: true }), copie.gesteSansRemise({}), copie.joursEntre('2026-11-05', '2026-11-19')]);
const VENUES: [string, Record<string, unknown>][] = [
  ['places lues 2', { dateIso: '2026-11-10', placesConnues: 2 }],
  ['places lues 0', { dateIso: '2026-11-10', placesConnues: 0 }],
  ['rien de lu', { dateIso: '2026-11-10', placesConnues: null }],
  ['samedi lu 3', { dateIso: '2026-11-14', placesConnues: 3 }],
  ['prix convenus', { dateIso: '2026-11-10', placesConnues: 3, prixConvenus: true }],
  ['autre remise', { dateIso: '2026-11-10', placesConnues: 3, autreRemise: true }],
  ['autre code', { dateIso: '2026-11-10', placesConnues: 3, dejaUnCode: true }],
  ['place tenue, jour plein', { dateIso: '2026-11-10', placesConnues: 0, offreTenue: 'of-places' }],
  ['occupation comptee', { dateIso: '2026-11-10', occupation: { prises: 2, autres: 0 }, aujourdhui: AUJ_P }],
  ['geste non couvert', { dateIso: '2026-11-10', placesConnues: 3, serviceIds: ['reprise'] }],
];
for (const [nom, v] of VENUES) {
  const venue = { serviceIds: ['lavage', 'reprise'], aujourdhui: AUJ_P, ...v };
  dit(`offreDuJourDeLaVenue, ${nom} : la meme offre`, offreDuJourDeLaVenue([PLACES], venue as any)?.id ?? null, copie.offreDuJourDeLaVenue([PLACES], venue)?.id ?? null);
}

/* ── LES HEURES DE LA VENUE, LA MÊME RÈGLE — 18 décembre 2026 ─────────
   « Le mercredi et le samedi de 16h à 18h » (Yéman) : une offre bornée en
   heures (`heuresDeLaVenue`, `de` comprise, `a` exclue) ne prend que le
   rendez-vous qui commence dans sa plage. La copie lit l'heure comme
   l'original, cas pour cas ; le code tapé et la place limitée la jugent sur
   l'heure du rendez-vous ; une offre sans plage ne bouge pas d'un franc. */
const HEURES_LUES: unknown[] = ['16:00', '17:30', '9', '9h', '09h30', '16 h 00', '24:00', '24:01', '16:60', 'x', '', null, undefined, 42];
dit('minutesDeLHeure : la meme lecture', HEURES_LUES.map((h) => minutesDeLHeure(h)), HEURES_LUES.map((h) => copie.minutesDeLHeure(h)));
const PLAGES: unknown[] = [{ de: '16:00', a: '18:00' }, { de: '18:00', a: '16:00' }, { de: 'x', a: '18:00' }, {}, null, undefined, 'soir',
  '16:00-18:00', ['16:00', '18:00'], [], 42, 0, false, true, ''];
dit('porteSurLHeureDeLaVenue et plageDeLaVenue : les memes, une plage illisible est vide',
  PLAGES.map((p) => [porteSurLHeureDeLaVenue({ heuresDeLaVenue: p as any }), plageDeLaVenue({ heuresDeLaVenue: p as any })]),
  PLAGES.map((p) => [copie.porteSurLHeureDeLaVenue({ heuresDeLaVenue: p }), copie.plageDeLaVenue({ heuresDeLaVenue: p })]));
/* LA RÈGLE COMMUNE (18 décembre 2026) : toute plage POSÉE compte. Seules
   `undefined` et `null` laissent l'offre valoir toute la journée ; un texte, une
   liste, un nombre, même vide ou faux, font une plage VIDE, qui ne prend aucune
   heure (la base dit de même, `l_heure_tombe_bien`, 0304). */
const POSEES: [string, unknown][] = [['un texte', '16:00-18:00'], ['une liste', ['16:00', '18:00']], ['un nombre', 42], ['un texte vide', ''], ['null', null], ['absente', undefined]];
dit('la copie : un texte, une liste, un nombre ou un texte vide sont une plage vide (aucune heure, pas meme 17:00) ; null ou absente, toute la journee',
  [[true, { de: 0, a: 0 }, false], [true, { de: 0, a: 0 }, false], [true, { de: 0, a: 0 }, false], [true, { de: 0, a: 0 }, false], [false, null, true], [false, null, true]],
  POSEES.map(([, p]) => [copie.porteSurLHeureDeLaVenue({ heuresDeLaVenue: p }), copie.plageDeLaVenue({ heuresDeLaVenue: p }), copie.lHeureTombeBien({ heuresDeLaVenue: p }, '17:00')]));
dit('... comme l original, cas pour cas',
  POSEES.map(([, p]) => [porteSurLHeureDeLaVenue({ heuresDeLaVenue: p as any }), plageDeLaVenue({ heuresDeLaVenue: p as any }), lHeureTombeBien({ heuresDeLaVenue: p as any }, '17:00')]),
  POSEES.map(([, p]) => [copie.porteSurLHeureDeLaVenue({ heuresDeLaVenue: p }), copie.plageDeLaVenue({ heuresDeLaVenue: p }), copie.lHeureTombeBien({ heuresDeLaVenue: p }, '17:00')]));
const SOIR = {
  id: 'of-soir', active: true, code: 'SOIR15', discountPct: 15, serviceIds: ['lavage', 'soin'],
  joursDeLaVenue: ['Mer', 'Sam'], heuresDeLaVenue: { de: '16:00', a: '18:00' }, placesParJour: 3, jourVideSeulement: false, horizonJours: 14,
};
const MER_23 = '2026-12-23';
const SAM_19 = '2026-12-19';
const MAR_22 = '2026-12-22';
const LE_18 = new Date('2026-12-18T10:00:00');
const LE_18_ISO = '2026-12-18';
const A_L_HEURE: (string | null)[] = ['16:00', '17:30', '17:59', '15:30', '18:00', '10:00', null];
dit('lHeureTombeBien : 16:00, 17:30 et 17:59 oui ; 15:30, 18:00, 10:00 et sans heure non',
  [true, true, true, false, false, false, false], A_L_HEURE.map((h) => copie.lHeureTombeBien(SOIR, h)));
dit('... comme l original', A_L_HEURE.map((h) => lHeureTombeBien(SOIR, h)), A_L_HEURE.map((h) => copie.lHeureTombeBien(SOIR, h)));
dit('... et sans plage, toute heure tombe bien, meme sans heure', [true, true, true, true, true, true, true],
  A_L_HEURE.map((h) => copie.lHeureTombeBien(OFFRES[0], h)));
const CODES_A_L_HEURE: [string, string, string | null][] = [
  ['SOIR15', MER_23, '16:00'], ['SOIR15', MER_23, '17:30'], ['SOIR15', SAM_19, '16:00'], ['SOIR15', MER_23, '15:30'],
  ['SOIR15', MER_23, '18:00'], ['SOIR15', MER_23, '10:00'], ['SOIR15', MER_23, null], ['SOIR15', MAR_22, '16:00'],
  ['NOEL', MER_23, '10:00'], ['NOEL', MER_23, null], ['VIDE', MAR_22, '16:00'],
];
dit('offreDuCode borne en heures : le mercredi et le samedi a 16:00 et 17:30, jamais a 15:30, 18:00, 10:00, sans heure, ni un mardi',
  ['of-soir', 'of-soir', 'of-soir', null, null, null, null, null, 'noel', 'noel', 'vide'],
  CODES_A_L_HEURE.map(([c, v, h]) => copie.offreDuCode([...OFFRES, SOIR], c, LE_18_ISO, v, h)?.id ?? null));
dit('... comme l original, la venue et l heure dites',
  CODES_A_L_HEURE.map(([c, v, h]) => offreDuCode([...OFFRES, SOIR] as any[], c, LE_18, v, h)?.id ?? null),
  CODES_A_L_HEURE.map(([c, v, h]) => copie.offreDuCode([...OFFRES, SOIR], c, LE_18_ISO, v, h)?.id ?? null));
const VENUES_A_L_HEURE: [string, Record<string, unknown>][] = [
  ['mercredi 16:00', { dateIso: MER_23, heure: '16:00' }],
  ['mercredi 17:30', { dateIso: MER_23, heure: '17:30' }],
  ['samedi 16:00', { dateIso: SAM_19, heure: '16:00' }],
  ['mercredi 15:30', { dateIso: MER_23, heure: '15:30' }],
  ['mercredi 18:00', { dateIso: MER_23, heure: '18:00' }],
  ['mercredi 10:00', { dateIso: MER_23, heure: '10:00' }],
  ['mercredi sans heure', { dateIso: MER_23, heure: null }],
  ['mercredi heure muette', { dateIso: MER_23 }],
  ['mercredi 16:00, jour plein', { dateIso: MER_23, heure: '16:00', placesConnues: 0 }],
  ['mardi 16:00', { dateIso: MAR_22, heure: '16:00' }],
];
const venueDuSoir = (v: Record<string, unknown>) => ({ serviceIds: ['lavage'], aujourdhui: LE_18_ISO, placesConnues: 3, ...v });
dit('offreDuJourDeLaVenue borne en heures : la place a 16:00 et 17:30, rien hors de la plage ni sans heure',
  ['of-soir', 'of-soir', 'of-soir', null, null, null, null, null, null, null],
  VENUES_A_L_HEURE.map(([, v]) => copie.offreDuJourDeLaVenue([SOIR], venueDuSoir(v))?.id ?? null));
for (const [nom, v] of VENUES_A_L_HEURE) {
  dit(`offreDuJourDeLaVenue, ${nom} : la meme offre`, offreDuJourDeLaVenue([SOIR], venueDuSoir(v) as any)?.id ?? null,
    copie.offreDuJourDeLaVenue([SOIR], venueDuSoir(v))?.id ?? null);
}
dit('une offre a places sans plage ne lit pas l heure : 10:00, 16:00 ou sans heure, la meme place',
  ['of-places', 'of-places', 'of-places', 'of-places'],
  [{ heure: '10:00' }, { heure: '16:00' }, { heure: null }, {}].map((h) => copie.offreDuJourDeLaVenue([PLACES], { serviceIds: ['lavage'], aujourdhui: AUJ_P, dateIso: '2026-11-10', placesConnues: 3, ...h })?.id ?? null));
/* Une plage écrite en texte ou en liste (une faute de saisie) : ni le code, ni la place, à aucune heure ; `null` : toute la journée. */
const MAL_ECRITES: [unknown, string][] = [['16:00-18:00', '17:00'], [['16:00', '18:00'], '17:00'], [null, '10:00']];
dit('une plage posee en texte ou en liste ne remise aucune heure, ni par le code ni par la place (17:00 un mercredi) ; null, toute la journee',
  [[null, null], [null, null], ['of-soir', 'of-soir']],
  MAL_ECRITES.map(([p, h]) => [copie.offreDuCode([{ ...SOIR, heuresDeLaVenue: p }], 'SOIR15', LE_18_ISO, MER_23, h)?.id ?? null,
    copie.offreDuJourDeLaVenue([{ ...SOIR, heuresDeLaVenue: p }], venueDuSoir({ dateIso: MER_23, heure: h }))?.id ?? null]));
dit('... comme l original',
  MAL_ECRITES.map(([p, h]) => [offreDuCode([{ ...SOIR, heuresDeLaVenue: p }] as any[], 'SOIR15', LE_18, MER_23, h)?.id ?? null,
    offreDuJourDeLaVenue([{ ...SOIR, heuresDeLaVenue: p }] as any[], venueDuSoir({ dateIso: MER_23, heure: h }) as any)?.id ?? null]),
  MAL_ECRITES.map(([p, h]) => [copie.offreDuCode([{ ...SOIR, heuresDeLaVenue: p }], 'SOIR15', LE_18_ISO, MER_23, h)?.id ?? null,
    copie.offreDuJourDeLaVenue([{ ...SOIR, heuresDeLaVenue: p }], venueDuSoir({ dateIso: MER_23, heure: h }))?.id ?? null]));
const verdictDuSoir = (heure?: string, date = MER_23) => copie.remiseDuCode({
  code: 'SOIR15', serviceIds: ['lavage', 'styling'], branchId: LA_MAISON, catalogue: CATALOGUE, offres: [SOIR], date, ...(heure !== undefined ? { heure } : {}),
});
dit('remiseDuCode a 16:00 un mercredi : le lavage remise, a chaque venue',
  { code: 'SOIR15', offreId: 'of-soir', chaqueVenue: true, remisesLignes: [{ pct: 15 }, null] }, verdictDuSoir('16:00'));
dit('... a 17:30 aussi ; a 15:30, 18:00, 10:00 ou sans heure, le code ne court pas',
  [true, 'inconnu', 'inconnu', 'inconnu', 'inconnu'],
  [!!verdictDuSoir('17:30').remisesLignes, verdictDuSoir('15:30').raison, verdictDuSoir('18:00').raison, verdictDuSoir('10:00').raison, verdictDuSoir(undefined).raison]);
dit('... un code sans plage tape pour 10:00 mord comme avant', 'off-rentree',
  copie.remiseDuCode({ code: 'RENTREE10', serviceIds: ['lavage'], branchId: LA_MAISON, catalogue: CATALOGUE, offres: OFFRES_DU_JOUR, date: MER_23, heure: '10:00' }).offreId);
const placeDuSoir = (heure?: string, offres: any[] = [SOIR], date = MER_23) => copie.laPlaceCandidate({
  offres, places: [{ jour: date, offre: offres[0].id, places: 3 }], date, serviceIds: ['lavage'], branchId: LA_MAISON,
  catalogue: CATALOGUE, aujourdhui: LE_18_ISO, ...(heure !== undefined ? { heure } : {}),
})?.offre?.id ?? null;
dit('laPlaceCandidate : la place a 16:00 et 17:30, aucune a 15:30, 18:00, 10:00 ni sans heure',
  ['of-soir', 'of-soir', null, null, null, null],
  [placeDuSoir('16:00'), placeDuSoir('17:30'), placeDuSoir('15:30'), placeDuSoir('18:00'), placeDuSoir('10:00'), placeDuSoir(undefined)]);
const PLACES_SANS_PLAGE = { ...SOIR, id: 'of-sans-plage', heuresDeLaVenue: undefined };
dit('... et une offre a places sans plage la donne a toute heure, comme avant', ['of-sans-plage', 'of-sans-plage', 'of-sans-plage'],
  [placeDuSoir('10:00', [PLACES_SANS_PLAGE]), placeDuSoir('16:00', [PLACES_SANS_PLAGE]), placeDuSoir(undefined, [PLACES_SANS_PLAGE])]);
dit('le site et Ma Couronne passent l heure du rendez-vous au code et a la place', [true, true, true], [
  /remiseDuCode\(\{ code: codeEcrit, serviceIds, branchId, catalogue: verdict\.catalogue, offres: verdict\.offres, date, heure: time \}\)/.test(sansCommentaires),
  /laPlaceCandidate\(\{\s*offres: verdict\.offres, places: verdict\.placesDeLaRemise, date, heure: time,/.test(sansCommentaires),
  /date: seances\[0\]\.date, heure: seances\[0\]\.time,/.test(sansCommentaires),
]);
dit('le deplacement depuis le site juge l heure choisie', true,
  /if \(!\(await jugeDeLaRemise\(a\)\)\(date, time\)\) return json\(\{ ok: false, error: 'remise_perdue' \}\);/.test(sansCommentaires));

dit('le Sowa marque sansRemise ne prend aucune remise de code au serveur', 'sans-effet',
  copie.remiseDuCode({ code: 'SOWA10', serviceIds: ['sowa'], branchId: LA_MAISON, catalogue: [{ id: 'sowa', data: { priceXof: 25000, priceMode: 'fixe', sansRemise: true } }],
    offres: [{ id: 'off-sowa', active: true, code: 'SOWA10', discountPct: 10, serviceIds: ['sowa'] }] }).raison);

/* ── Les règles à la lettre du fichier, commentaires effacés ──────── */
dit('le navigateur ne dicte jamais un pourcentage ni une remise', false,
  /\b(?:d|body)\.(?:discountPct|remisesLignes|discountXof|pct)\b/.test(sansCommentaires));
dit('la remise du code s ecrit par ligne sur le rendez-vous', true, /remisesLignes:\s*duCode\.remisesLignes/.test(sansCommentaires));
/* Une seule exception, nommée : l'offre de bienvenue d'une marraine, passée
   à `lignesDuCode` pour calculer les remises DE LIGNE (7 octobre 2026). Elle
   ne s'écrit sur rien ; tout autre `discountPct:` reste refusé. */
dit('... et jamais en discountPct, qui porte sur tout le rendez-vous', false,
  /discountPct\s*:/.test(sansCommentaires.replace('{ active: true, discountPct: remise.pct, serviceIds: remise.serviceIds }', '')));
dit('le code se lit dans mnd_offers', true, sansCommentaires.includes("'mnd_offers'"));
dit('le code se compte sur la demande et sur le rendez-vous, meme sans remise', true,
  /code:\s*duCode\.code/.test(sansCommentaires) && /codeOffre:\s*duCode\.code/.test(sansCommentaires));
dit('le jour de la saison se calcule dans le fuseau de la Maison', true, sansCommentaires.includes("timeZone: 'Africa/Porto-Novo'"));
dit('la copie ne dit pas plus que l original : pas de remise en francs inventee', false, /\bxof\s*:/.test(bloc));

/* Ce qui interroge la base ne s'exécute pas ici : il se juge à la lettre. */
dit('l usage se cherche sur le numero, le code, et le code REELLEMENT applique', true,
  /'data->>telephone'/.test(sansCommentaires) && /'data->>code'/.test(sansCommentaires)
    && /'data->>codeApplique'/.test(sansCommentaires));
/* UNE OFFRE DU JOUR DE LA VENUE (2 novembre 2026, le mercredi de la Maison)
   vaut à chaque venue : elle seule passe outre, et nommément. */
dit('la remise ne s accorde qu APRES avoir cherche un usage anterieur', true,
  /if \(duCode\.remisesLignes && !duCode\.chaqueVenue && await codeDejaUtilise\(duCode\.code, telephone\)\)/.test(sansCommentaires));
dit('... et un usage trouve retire les remises, en gardant le code et sa raison', true,
  /duCode = \{ code: duCode\.code, offreId: duCode\.offreId, raison: 'deja-utilise' \}/.test(sansCommentaires));
dit('le navigateur ne dicte jamais l usage deja pris', false, /\b(?:d|body)\.code(?:Applique|Raison)\b/.test(sansCommentaires));
dit('une remise deja prise ne refuse JAMAIS la reservation', false,
  /error:\s*'[^']*(?:code|deja|utilis)/i.test(sansCommentaires));
dit('l usage ne se pose qu apres un rendez-vous reellement inscrit', true,
  /apptId = candidat;[\s\S]{0,400}codeApplique: true/.test(sansCommentaires));
dit('... et seulement quand la remise a porte', true,
  /duCode\.remisesLignes \? \{ codeApplique: true \}/.test(sansCommentaires));
/* ANCRÉ SUR LA RÉPONSE, et non sur le fichier : « codeRaison » s'écrit aussi
   sur la demande et sur le rendez-vous, donc le chercher n'importe où ne
   prouvait pas qu'il remonte à la page. Éprouvé en le retirant. */
const reponse = sansCommentaires.slice(sansCommentaires.lastIndexOf('return json({'));
dit('la raison remonte a la page, pour se dire au clic', true,
  /codeRaison: duCode\.raison/.test(reponse) && /codeApplique: !!duCode\.remisesLignes/.test(reponse));
/* « QUI » AVANT LE SEAU DES DÉPÔTS — 9 octobre 2026 (De main en main). La
   page d'une amie demande « qui offre ? » à chaque ouverture de
   `/reserver/?code=` : dans le seau des dépôts (six par dix minutes), trois
   ouvertures refusaient la réservation qui suivait. « Qui » a son seau, et le
   dépôt garde le sien, compté par seau. */
const aiguillage = sansCommentaires.slice(sansCommentaires.indexOf('Deno.serve('));
const qui = aiguillage.indexOf("if (body.parrainage === 'qui') {");
const seauDesDepots = aiguillage.indexOf("if (!(await allowRate(ip))) return json({ error: 'rate_limited' }, 429);");
dit('« qui » passe avant le seau des depots, avec le sien', [true, true],
  [qui > -1 && seauDesDepots > qui, /if \(body\.parrainage === 'qui'\) \{\s*if \(!\(await allowRate\(ip, 'parrainage_qui', \d+\)\)\) return json\(\{ error: 'rate_limited' \}, 429\);\s*return await quiOffre\(body\);/.test(aiguillage)]);
dit('... et le depot reste borne par le sien, avant toute lecture du formulaire', true,
  seauDesDepots > -1 && seauDesDepots < aiguillage.indexOf('const genre = String(body.genre'));
dit('... chaque seau se compte a part', true,
  /\.eq\('bucket', seau\)/.test(sansCommentaires) && /\.insert\(\{ bucket: seau, ip \}\)/.test(sansCommentaires));
dit('une lecture d usage impossible laisse passer la remise plutot que de la refuser', true,
  /if \(error\) \{\s*console\.error\([^)]*\);\s*return false;/.test(sansCommentaires));

if (ko) { console.log(`\n${ko} ECHEC(S).`); process.exit(1); }
console.log('\nTout est juste.');
