/* MESURER OPALE, ÉPROUVÉ — `node scripts/verifie-mesurer-opale.mjs`.

   2 décembre 2026, audit du Trône B10 (validé par Yéman). La règle
   (src/shared/mesurer-opale-pur.ts), puis l'écran (routes/pilotage/
   MesurerOpale.tsx, sa feuille, sa place dans Les assistants). Numéros
   inventés (229 90 00 00 xx), aucun nom. Sortie ASCII : la console de Windows. */
import {
  JOURS_PAR_DEFAUT, NOTE_DES_PRIX, PORTE_DITE, PREMIER_MOIS_D_OPALE, auteurDuMessage, coutDuMois, coutsDOpale, dureeDite, jourDeLInstant,
  mediane, mesureDOpale, mesureSurLesFaits, moisDOpale, moisDit, periodeDes30Jours, periodeDite, periodeDuMois, porteDuRdv, prepareLesFaits,
  tauxDit, type FilLu, type MessageLu, type RdvLu,
} from '../src/shared/mesurer-opale-pur';
import { MOTIF_DIT, cleWa } from '../src/shared/automate-wa';
import { PREMIER_MOIS_DE_LA_TABLE_UNIQUE } from '../src/shared/mesurer-opale-pur';
import { readFileSync } from 'node:fs';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
const lit = (f: string) => readFileSync(f, 'utf8');
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* ══ 1. QUI A ÉCRIT ═══════════════════════════════════════════════════════ */
dit('qui a ecrit : elle ; Opale (meme marquee automate) ; l automate en reserve ; un modele parti tout seul ; Perle ; une personne, meme par un modele ; une sonde et le site : personne',
  ['cliente', 'opale', 'automate', 'automate', 'automatique', 'automatique', 'automatique', 'automatique', 'equipe', 'equipe', null, null, 'automatique'],
  [auteurDuMessage({ sens: 'entrant' }), auteurDuMessage({ sens: 'sortant', parQui: 'Opale', auto: 'automate' }),
    auteurDuMessage({ sens: 'sortant', parQui: 'Le Trône', auto: 'automate' }), auteurDuMessage({ sens: 'sortant', parQui: 'Assistant Maison', auto: 'automate' }),
    auteurDuMessage({ sens: 'sortant', parQui: 'Le Trône', modele: 'rappel_rdv' }), auteurDuMessage({ sens: 'sortant', parQui: 'Le Trône', auto: 'accord-demande' }),
    auteurDuMessage({ sens: 'sortant', parQui: 'Perle · l’équipe du matin', modele: 'x' }), auteurDuMessage({ sens: 'sortant', parQui: 'la Maison, automatiquement' }),
    auteurDuMessage({ sens: 'sortant', parQui: 'Une personne' }), auteurDuMessage({ sens: 'sortant', parQui: 'Une personne', modele: 'relance' }),
    auteurDuMessage({ sens: 'sonde' }), auteurDuMessage({ sens: 'entrant', canal: 'site' }), auteurDuMessage({ sens: 'sortant' })]);

/* ══ 2. LES PORTES ════════════════════════════════════════════════════════ */
dit('les portes : Opale sur WhatsApp seulement avec sa signature ; l automate sans signature ; Perle ; l Opale de l ordinateur reste aux assistants',
  ['opale', 'automate', 'perle', 'assistants', 'assistants', 'couronne', 'site', 'comptoir', 'comptoir', 'autre'],
  [porteDuRdv({ source: 'whatsapp', poseePar: 'Opale' }), porteDuRdv({ source: 'whatsapp' }), porteDuRdv({ source: 'whatsapp', poseePar: 'Perle' }),
    porteDuRdv({ source: 'assistant', poseePar: 'Opale' }), porteDuRdv({ source: 'assistant', poseePar: 'Onyx' }), porteDuRdv({ source: 'couronne' }),
    porteDuRdv({ source: 'site' }), porteDuRdv({ source: 'trone' }), porteDuRdv({}), porteDuRdv({ source: 'consultation' })]);
dit('chaque porte se dit en mots', true, Object.values(PORTE_DITE).every((s) => s.length > 4));

/* ══ 3. LA PÉRIODE, AU SALON ══════════════════════════════════════════════ */
dit('trente jours, aujourd hui compris ; le mois jusqu a aujourd hui ; un mois passe en entier ; fevrier 2027 et 2028',
  [{ genre: '30-jours', du: '2026-11-03', au: '2026-12-02' }, { genre: 'mois', du: '2026-12-01', au: '2026-12-02', mois: '2026-12' },
    { genre: 'mois', du: '2026-11-01', au: '2026-11-30', mois: '2026-11' }, '2027-02-28', '2028-02-29', 30],
  [periodeDes30Jours('2026-12-02'), periodeDuMois('2026-12', '2026-12-02'), periodeDuMois('2026-11', '2026-12-02'),
    periodeDuMois('2027-02', '2027-03-10').au, periodeDuMois('2028-02', '2028-05-01').au, JOURS_PAR_DEFAUT]);
dit('les mois d Opale : depuis novembre 2026, du plus recent au premier ; rien avant elle',
  [['2026-12', '2026-11'], ['2027-01', '2026-12', '2026-11'], [], '2026-11'],
  [moisDOpale('2026-12-02'), moisDOpale('2027-01-05'), moisDOpale('2026-10-01'), PREMIER_MOIS_D_OPALE]);
dit('la periode en mots', ['du 3 novembre au 2 décembre 2026', 'novembre 2026', 'du 3 décembre 2026 au 1er janvier 2027'],
  [periodeDite(periodeDes30Jours('2026-12-02')), periodeDite(periodeDuMois('2026-11', '2026-12-02')), periodeDite(periodeDes30Jours('2027-01-01'))]);
dit('le jour d un instant se lit a Cotonou (23 h 30 UTC, c est deja demain) ; illisible : vide',
  ['2026-11-03', '2026-11-02', ''], [jourDeLInstant('2026-11-02T23:30:00Z'), jourDeLInstant('2026-11-02T22:00:00Z'), jourDeLInstant('pas une date')]);

/* ══ 4. LES MOTS ══════════════════════════════════════════════════════════ */
dit('les durees, les taux, la mediane', ['40 s', '3 min', '1 h 05', '2 j 4 h', '—', '38 %', '—', null, 2, 3],
  [dureeDite(40_000), dureeDite(180_000), dureeDite(3_900_000), dureeDite((52 * 60) * 60_000), dureeDite(null), tauxDit(0.375), tauxDit(null),
    mediane([]), mediane([3, 1, 2]), mediane([1, 2, 3, 4])]);

/* ══ 5. UN MOIS INVENTÉ ═══════════════════════════════════════════════════ */
const N = (k: number) => `2299000${String(k).padStart(4, '0')}`;
const E = (k: number, quand: string, x: Partial<MessageLu> = {}): MessageLu => ({ numero: N(k), sens: 'entrant', quand, ...x });
const O = (k: number, quand: string, etape: string, x: Partial<MessageLu> = {}): MessageLu => ({ numero: N(k), sens: 'sortant', parQui: 'Opale', auto: 'automate', quand, etape, ...x });
const P = (k: number, quand: string): MessageLu => ({ numero: N(k), sens: 'sortant', parQui: 'Une personne', quand });
const A = (k: number, quand: string, etape: string): MessageLu => ({ numero: N(k), sens: 'sortant', parQui: 'Le Trône', auto: 'automate', quand, etape });
const EQUIPE = '22997000001';
const messages: MessageLu[] = [
  /* A : deux reponses, conclue (5 min 20 du premier mot a la confirmation) */
  E(1, '2026-11-20T09:00:00Z'), O(1, '2026-11-20T09:00:30Z', 'besoin'), E(1, '2026-11-20T09:05:00Z'), O(1, '2026-11-20T09:05:20Z', 'confirme'),
  /* B : la main passe (sante), l equipe reprend en 29 min 20 */
  E(2, '2026-11-21T10:00:00Z'), O(2, '2026-11-21T10:00:40Z', 'main'), P(2, '2026-11-21T10:30:00Z'),
  /* C : la main passe (question), le plan part dans le meme tour, l equipe reprend en 14 min */
  E(3, '2026-11-22T10:00:00Z'), O(3, '2026-11-22T10:01:00Z', 'main'), O(3, '2026-11-22T10:01:05Z', 'besoin'), P(3, '2026-11-22T10:15:00Z'),
  E(3, '2026-11-22T10:20:00Z'), O(3, '2026-11-22T10:20:30Z', 'besoin'),
  /* D : un vocal pas compris, la main passe sans un mot (le fil seul le garde), personne ensuite */
  E(4, '2026-11-23T09:00:00Z'), O(4, '2026-11-23T09:00:20Z', 'besoin'), E(4, '2026-11-23T10:00:00Z', { type: 'audio' }),
  /* E : la main passe, mais le fil garde une main d octobre : motif non garde */
  E(5, '2026-11-24T10:00:00Z'), O(5, '2026-11-24T10:00:20Z', 'main'),
  /* F : Opale relance, elle n a rien ecrit sur la periode */
  E(6, '2026-10-20T10:00:00Z'), O(6, '2026-11-25T10:00:00Z', 'besoin'),
  /* G : l automate en reserve repond et passe la main */
  E(7, '2026-11-26T10:00:00Z'), A(7, '2026-11-26T10:00:10Z', 'main'),
  /* H : un numero de l equipe (son essai) ; I : une autre branche */
  { numero: EQUIPE, sens: 'entrant', quand: '2026-11-26T11:00:00Z' }, { numero: EQUIPE, sens: 'sortant', parQui: 'Opale', auto: 'automate', quand: '2026-11-26T11:00:10Z', etape: 'besoin' },
  E(9, '2026-11-26T12:00:00Z', { branchId: 'br-2' }), O(9, '2026-11-26T12:00:10Z', 'besoin', { branchId: 'br-2' }),
  /* J : un rappel part tout seul entre son mot et la reponse d Opale (2 min) */
  E(10, '2026-11-27T10:00:00Z', { branchId: 'br-1' }), { numero: N(10), sens: 'sortant', parQui: 'Le Trône', modele: 'rappel_rdv', quand: '2026-11-27T10:00:05Z' },
  O(10, '2026-11-27T10:02:00Z', 'besoin', { branchId: 'br-1' }),
  /* K : l equipe seule ; L : une demande du site ; une sonde */
  E(11, '2026-11-27T11:00:00Z'), P(11, '2026-11-27T11:05:00Z'), E(12, '2026-11-27T12:00:00Z', { canal: 'site' }),
  { sens: 'sonde', quand: '2026-11-27T12:30:00Z' },
  /* M : 23 h 30 UTC le 2 novembre = le 3 a Cotonou, dans les trente jours ; N : 23 h a Cotonou le 2, dehors */
  E(13, '2026-11-02T23:30:00Z'), O(13, '2026-11-02T23:30:10Z', 'besoin'),
  E(14, '2026-11-02T22:00:00Z'), O(14, '2026-11-02T22:00:10Z', 'besoin'),
  /* O : deux jours de silence, puis la confirmation en 3 min */
  E(15, '2026-11-10T10:00:00Z'), O(15, '2026-11-10T10:00:20Z', 'besoin'), E(15, '2026-11-12T10:00:00Z'), O(15, '2026-11-12T10:03:00Z', 'confirme'),
  /* P : la main passe il y a une heure : en attente */
  E(16, '2026-12-02T09:00:00Z'), O(16, '2026-12-02T09:00:20Z', 'main'),
  /* Q : Opale repond, puis l automate en reserve (Opale au plafond) passe la main */
  E(17, '2026-11-28T10:00:00Z'), O(17, '2026-11-28T10:00:20Z', 'besoin'), E(17, '2026-11-28T12:00:00Z'), A(17, '2026-11-28T12:00:10Z', 'main'),
  /* R : la main passe, personne en dix minutes, Opale reprend */
  E(18, '2026-11-29T10:00:00Z'), O(18, '2026-11-29T10:00:20Z', 'main'), E(18, '2026-11-29T10:15:00Z'), O(18, '2026-11-29T10:15:30Z', 'besoin'),
];
const F = (k: number, mainPasseeLe: string, motifMain: string, tour: string, deLaReception: boolean | undefined = true): FilLu =>
  ({ id: `fil-${N(k)}`, numero: N(k), etape: 'main', mainPasseeLe, motifMain, ...(deLaReception === undefined ? {} : { mainDeLaReception: deLaReception }), opale: { dernierTourLe: tour } });
const fils: FilLu[] = [
  F(2, '2026-11-21T10:00:40Z', 'sante', '2026-11-21T10:00:40Z'),
  F(3, '2026-11-22T10:01:00Z', 'question', '2026-11-22T10:20:30Z'),
  F(4, '2026-11-23T10:00:15Z', 'media', '2026-11-23T10:00:15Z'),
  F(5, '2026-10-30T10:00:00Z', 'annulation', '2026-11-24T10:00:20Z'),
  F(16, '2026-12-02T09:00:20Z', 'demande', '2026-12-02T09:00:20Z'),
  F(17, '2026-11-28T12:00:10Z', 'ecarts', '2026-11-28T10:00:20Z', undefined),
  F(18, '2026-11-29T10:00:20Z', 'question', '2026-11-29T10:15:30Z'),
  { id: `main-${N(2)}`, numero: N(2), mainPasseeLe: '2026-11-21T10:00:40Z' },
];
const R = (source: string | undefined, poseePar: string | undefined, creeLe: string | undefined, status = 'confirmé', valeurXof = 0): RdvLu =>
  ({ ...(source === undefined ? {} : { source }), ...(poseePar ? { poseePar } : {}), ...(creeLe ? { creeLe } : {}), status, valeurXof });
const rdvs: RdvLu[] = [
  R('whatsapp', 'Opale', '2026-11-20T09:05:20Z', 'honoré', 30_000), R('whatsapp', 'Opale', '2026-11-12T10:03:00Z', 'annulé', 25_000),
  R('whatsapp', undefined, '2026-11-26T10:05:00Z'), R('whatsapp', 'Perle', '2026-11-28T08:00:00Z'), R('assistant', 'Opale', '2026-11-15T10:00:00Z', 'honoré', 99_000),
  R('trone', undefined, '2026-11-05T10:00:00Z'), R('trone', undefined, '2026-11-06T10:00:00Z'), R(undefined, undefined, '2026-11-07T10:00:00Z'),
  R('couronne', undefined, '2026-11-08T10:00:00Z'), R('site', undefined, '2026-11-09T10:00:00Z'), R('consultation', undefined, '2026-11-10T10:00:00Z'),
  R('whatsapp', 'Opale', '2026-10-15T10:00:00Z', 'honoré', 10_000), R('whatsapp', 'Opale', '2026-12-01T23:30:00Z', 'confirmé', 40_000),
  R('whatsapp', 'Opale', undefined, 'confirmé', 5_000),
];
const MAINTENANT = Date.parse('2026-12-02T10:00:00Z');
const AUJOURDHUI = '2026-12-02';
const entrees = { messages, fils, rdvs, branchId: 'br-1', ecartes: new Set([cleWa('0197000001')]) };
const faits = prepareLesFaits(entrees);
const m = mesureSurLesFaits(faits, periodeDes30Jours(AUJOURDHUI), MAINTENANT);

dit('les conversations : treize ont ecrit (ni l equipe, ni l autre branche, ni le site, ni la veille du 3 a Cotonou) ; Opale en a tenu onze',
  [13, 11], [m.ontEcrit, m.demandes]);
dit('l issue : deux conclues, six a la main, trois en cours ou sans suite', [2, 6, 3], [m.conclues, m.aLaMain, m.sansSuite]);
dit('les rendez-vous d Opale : trois poses (le 2 decembre a 0 h 30 a Cotonou compris, ni l ordinateur, ni l automate, ni Perle), un honore, un annule, un a venir ; la valeur sans l annule',
  { poses: 3, honores: 1, annules: 1, enCours: 1, valeurXof: 70_000 }, m.rdv);
dit('le taux : ses rendez-vous poses sur ses demandes', 0.273, m.taux);
dit('les mains : six passages dont un sans un mot, six demandes, le motif de la derniere main du fil (une d octobre ne se garde pas)', {
  passages: 6, silencieuses: 1, conversations: 6,
  parMotif: [{ motif: 'question', dit: MOTIF_DIT.question, n: 2 }, { motif: 'demande', dit: MOTIF_DIT.demande, n: 1 }, { motif: 'media', dit: MOTIF_DIT.media, n: 1 }, { motif: 'sante', dit: MOTIF_DIT.sante, n: 1 }],
  motifNonGarde: 1,
}, { passages: m.mains.passages, silencieuses: m.mains.silencieuses, conversations: m.mains.conversations, parMotif: m.mains.parMotif, motifNonGarde: m.mains.motifNonGarde });
dit('les reprises : deux par l equipe (le plan du meme tour ne reprend pas), une par Opale, deux sans personne en 24 h, une en attente ; mediane 21 min 40',
  [2, 1, 2, 1, 1_300_000], [m.mains.repriseEquipe, m.mains.repriseOpale, m.mains.sansReprise, m.mains.enAttente, m.mains.delaiDeRepriseMs]);
dit('les delais : quinze reponses d Opale (un rappel parti tout seul ne repond pas ; ce que l automate a pris ne compte pas), mediane 20 s ; jusqu au rendez-vous, l echange repart apres 24 h de silence',
  { reponseMs: 20_000, reponses: 15, jusquAuRdvMs: 250_000, echanges: 2 }, m.delais);
dit('l automate en reserve et l equipe : deux conversations, deux mains (dont celle qui suit Opale), un rendez-vous ; l equipe a ecrit dans trois',
  [{ conversations: 2, mains: 2, rdv: 1 }, 3], [m.automate, m.equipe]);
dit('par porte, sur la periode', 'opale:3 automate:1 perle:1 assistants:1 couronne:1 site:1 comptoir:3 autre:1',
  m.parPorte.map((x) => `${x.porte}:${x.n}`).join(' '));
dit('la meme mesure par l entree d un seul tenant', JSON.stringify(m), JSON.stringify(mesureDOpale({ ...entrees, periode: periodeDes30Jours(AUJOURDHUI), maintenantMs: MAINTENANT })));
const nov = mesureSurLesFaits(faits, periodeDuMois('2026-11', AUJOURDHUI), MAINTENANT);
dit('novembre en entier : onze demandes (le 2 a Cotonou compris), deux rendez-vous', [11, 2], [nov.demandes, nov.rdv.poses]);
const vide = mesureDOpale({ messages: [], fils: [], rdvs: [], periode: periodeDes30Jours(AUJOURDHUI), maintenantMs: MAINTENANT });
dit('sans rien : zero partout, ni taux ni delai', [0, 0, null, null, null], [vide.demandes, vide.rdv.poses, vide.taux, vide.delais.reponseMs, vide.mains.delaiDeRepriseMs]);

/* ══ 6. LE COÛT, AU MOIS ══════════════════════════════════════════════════ */
const compte = { '2026-11': { usd: 7.92, appels: 252, entree: 1 }, '2026-12': { usd: 0.8, appels: 21 } };
dit('le cout de chaque mois : la depense du mois sur ses rendez-vous du mois ; novembre compte par sa table, aux memes prix',
  [
    { mois: '2026-12', usd: 0.8, appels: 21, demandes: 1, rdv: 1, parRendezVous: 0.8, parDemande: 0.8, enCours: true, prix: 'table-unique' },
    { mois: '2026-11', usd: 7.92, appels: 252, demandes: 11, rdv: 2, parRendezVous: 3.96, parDemande: 0.72, enCours: false, prix: 'table-d-opale' },
  ], coutsDOpale(faits, compte, AUJOURDHUI, MAINTENANT));
dit('un mois sans rendez-vous ni demande : ni cout par rendez-vous ni par demande ; un compte abime vaut zero',
  [[null, null, 0], [0, 0], [0, 0]],
  [[coutDuMois(faits, compte, '2027-01', '2027-01-05', MAINTENANT).parRendezVous, coutDuMois(faits, compte, '2027-01', '2027-01-05', MAINTENANT).parDemande, coutDuMois(faits, compte, '2027-01', '2027-01-05', MAINTENANT).usd],
    [coutDuMois(faits, null, '2026-11', AUJOURDHUI, MAINTENANT).usd, coutDuMois(faits, null, '2026-11', AUJOURDHUI, MAINTENANT).appels],
    [coutDuMois(faits, { '2026-11': { usd: -3, appels: 'abc' } }, '2026-11', AUJOURDHUI, MAINTENANT).usd, coutDuMois(faits, [1, 2], '2026-11', AUJOURDHUI, MAINTENANT).usd]]);
dit('la table unique commence en decembre 2026 ; la note dit que novembre se compare', ['2026-12', true, true],
  [PREMIER_MOIS_DE_LA_TABLE_UNIQUE, NOTE_DES_PRIX['table-d-opale'].includes('il se compare'), NOTE_DES_PRIX['table-d-opale'].includes('Opus 5.5')]);
dit('les prix que la note annonce sont ceux de la table unique pour Opus 5.5 (4 $ et 20 $)', [true, true],
  [/'claude-opus-5-5': \{ entree: 4, sortie: 20, cacheLu: 0\.2, cacheEcrit: 5,/.test(lit('src/shared/ia-budget-pur.ts')), lit('src/shared/opale-pur.ts').includes("export const MODELE_D_OPALE = 'claude-opus-5-5';")]);
dit('le mois en mots', ['novembre 2026', 'décembre 2026'], [moisDit('2026-11'), moisDit('2026-12')]);

/* ══ 7. LE MODULE EST PUR ═════════════════════════════════════════════════ */
const pur = sansCommentaires(lit('src/shared/mesurer-opale-pur.ts'));
dit('la regle ne lit rien, n ecrit rien, ne lit pas l horloge', [false, false, false, false, false],
  [/from '\.\/(store|sync|supabase|conversations|opale)'/.test(pur), /from 'react'/.test(pur), /Date\.now\(\)|new Date\(\)/.test(pur), /getHours|toISOString\(\)\.slice\(0, 10\)/.test(pur), /fetch\(|invoke\(/.test(pur)]);

/* ══ 8. L'ÉCRAN ═══════════════════════════════════════════════════════════ */
const ECRAN = 'src/apps/trone/routes/pilotage/MesurerOpale.tsx';
const ecran = lit(ECRAN);
const code = sansCommentaires(ecran);
dit('l ecran : le jour au salon, jamais l horloge du poste', [true, false],
  [code.includes('const aujourdhui = momentDuSalon(maintenant).jour;'), /new Date\(\)|getHours\(|todayISO|Date\.now\(\)/.test(code)]);
dit('l ecran ne fait que lire : ni base, ni fonction, ni Claude, ni ecriture d un magasin', false,
  /supabase|\.from\(|invoke\(|fetch\(|\.set\(|upsert|anthropic|ia-maison/i.test(code));
dit('l ecran lit les magasins du Trone : messages, fils, rendez-vous de la branche sans les essais, compte d Opale', [true, true, true, true],
  [code.includes('useMessagesWa()'), code.includes('useFilsAutomate()'), code.includes('useBranchAppointments()'), code.includes('useCompteDOpale()')]);
dit('l equipe et ses numeros d essai sont ecartes', [true, true],
  [code.includes('...equipe.map((x) => cleWa(x.phone)),'), code.includes('...reglageDeLAutomate(configAuto.automateWa).numerosEssai.map((n) => cleWa(n)),')]);
dit('la branche filtre, la valeur passe par le catalogue du jour et fmtMoney, le cout en dollars du livre', [true, true, true, true],
  [code.includes('branchId: branch.id'), code.includes('valeurXof: apptNetXof(a, parId)'), code.includes('fmtMoney(m.rdv.valeurXof, currency)'), code.includes('dollarsDits(coutVu.parRendezVous)')]);
dit('aucun nom ni numero a l ecran : ni nom, ni texte de message, ni numero rendu', false,
  /\.(name|clientName|nomProfil|texte|numero)\b/.test(code));
dit('l ecran dit comment chaque mois a ete compte, et que le compteur se tient au mois', [true, true],
  [code.includes("{avantLaTable.map((c) => ` ${moisDit(c.mois)} : ${NOTE_DES_PRIX[c.prix]}.`).join('')}"), code.includes("' · le compteur se tient au mois'")]);
dit('les dessins sont faits main en SVG, sans librairie', [true, false],
  [(code.match(/<svg /g) ?? []).length === 2, /recharts|chart\.js|from 'd3|victory|nivo/i.test(code)]);
const texteVu = (ecran.match(/>[^<>{}]+</g) ?? []).join(' ') + ' ' + (ecran.match(/'[^'\n]*'|`[^`\n]*`/g) ?? []).join(' ');
dit('la copie : sans point d exclamation, sans emoji, sans tiret long', [false, false, false],
  [/[a-zà-ÿ] ?!(?!=)/i.test(texteVu.replace(/!==?|!\w/g, '')), /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ecran), ecran.includes('— ') && /[a-z] — [a-z]/.test(texteVu)]);
const css = lit('src/apps/trone/routes/pilotage/mesurer-opale.css');
dit('la feuille : pas d obsidienne, le cuivre jamais en texte, des rayons de 2 a 4 px', [false, false, false],
  [/obsidian/i.test(css), /(^|[^-])color:\s*var\(--(color-copper|copper-\d+)/m.test(css), /border-radius:\s*(?:[5-9]|\d{2,})px/.test(css)]);
const assistants = lit('src/apps/trone/routes/pilotage/Assistants.tsx');
dit('la place : sous le livre des credits, dans Les assistants, pour la direction seule', [true, true, true],
  [assistants.includes("import MesurerOpale from './MesurerOpale';"),
    assistants.includes('{(!monProfil || estSouverain) && <MesurerOpale maintenant={maintenant} />}'),
    assistants.indexOf('<MesurerOpale') > assistants.indexOf('<LivreDesCredits livre={livre}')]);
const routes = lit('src/apps/trone/routes/index.tsx');
dit('aucune rubrique de plus a la barre : Les assistants restent au souverain', [false, true],
  [/MesurerOpale|mesurer-opale/.test(routes), /ROUTES_SOUVERAIN = \[[^\]]*'\/assistants'/.test(routes)]);

console.log(ko === 0 ? `\n${n} epreuves : Mesurer Opale tient.` : `\n${ko} ECHEC sur ${n}.`);
process.exit(ko ? 1 : 0);
