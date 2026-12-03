/* SUGGÉRER UN RENDEZ-VOUS, ÉPROUVÉ : `node scripts/verifie-suggerer-un-rendez-vous.mjs`
   (et `--prouve` pour planter les pannes une à une, en mémoire).

   2 décembre 2026, « je veux que Opale lui propose un RDV » (Yéman). Quatre
   étages : I la règle pure (src/shared/suggerer-un-rendez-vous-pur) : depuis
   quand, le jour et l'heure (jamais aujourd'hui, jamais avant 08:30), qui
   peut en recevoir une, les dix d'Aujourd'hui ; II Aujourd'hui (la source,
   l'accès au Calendrier) et la voix des dix du lundi ; III la VRAIE fonction
   confirmation-rdv contre une base, un Meta, un Deno et une horloge simulés :
   le modèle du retour à froid, JAMAIS `proposition_rituel`, rien sans son
   secret ; IV les copies et les branchements (la carte, la fiche,
   Aujourd'hui, le webhook, la relance J-3). Fiches, prénoms et numéros
   inventés pour le banc. Sortie ASCII : la console de Windows. */
import {
  MODELE_DU_RETOUR, SECRET_DU_RETOUR, SEMAINES_A_FROID, SUGGESTIONS_PAR_JOUR, composantsDuRetour, derniereVenueDite, derniereVenueEnTete,
  dernieresVenuesDe, estUnJourPermisAFroid, estUneHeurePermiseAFroid, estUneSuggestionAFroid, laDerniereVenue, laPlaceAFroid, leJourProposeAFroid,
  leModeleDeLaProposition, lesClientesASuggerer, lesPucesAFroid, peutRecevoirUneSuggestion, raisonAFroid, texteDuRetour, voixDesDixDuLundi,
  type FicheASuggerer, type RdvASuggerer,
} from '../src/shared/suggerer-un-rendez-vous-pur';
import { actionsASuggerer, actionsDuJour, selonLesAcces, vueDuJour } from '../src/shared/aujourdhui-pur';
import { etatDeLaLigne, semaineIso, cleDeLaListe, type DocumentDuLundi } from '../src/shared/les-dix-du-lundi-pur';
import { MODELES_CONNUS } from '../src/shared/ce-qui-va-partir-pur';
import { ecartsDesCopies } from './terminer-copie-serveur.mjs';
import texteCR from '../supabase/functions/confirmation-rdv/index.ts?texte';
import texteSPR from '../src/apps/trone/routes/vente/SonProchainRituel.tsx?texte';
import texteCUS from '../src/apps/trone/routes/clients/Customers.tsx?texte';
import texteUA from '../src/apps/trone/prochaine-action/useActions.ts?texte';
import texteLDL from '../src/apps/trone/routes/clients/LesDixDuLundi.tsx?texte';
import texteWH from '../supabase/functions/whatsapp-webhook/index.ts?texte';
import texteRJ from '../supabase/functions/rappels-j1/index.ts?texte';
import texteCONV from '../src/shared/conversations.ts?texte';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)} (attendu ${ascii(attendu)})`}`);
};
const lf = (s: string) => s.replace(/\r\n/g, '\n');

const A = '2026-12-02';

/* ══ I. LA RÈGLE PURE ══════════════════════════════════════════════════ */
dit('I1 depuis quand, avec son unite : 57 j, 7 j, 13 j, 14 j, 84 j', ['8 semaines', '1 semaine', '1 semaine', '2 semaines', '12 semaines'],
  ['2026-10-06', '2026-11-25', '2026-11-19', '2026-11-18', '2026-09-09'].map((d) => derniereVenueDite(d, A)));
dit('I2 au-dela de douze semaines, des mois ; au-dela d un an, des ans ; moins d une semaine, des jours', ['3 mois', '4 mois', '1 an', '2 ans', '3 jours', '1 jour'],
  ['2026-09-08', '2026-08-04', '2025-12-02', '2024-10-01', '2026-11-29', '2026-12-01'].map((d) => derniereVenueDite(d, A)));
dit('I3 rien a dire : venue aujourd hui, une date a venir, illisible, absente', [null, null, null, null],
  [derniereVenueDite(A, A), derniereVenueDite('2026-12-05', A), derniereVenueDite('6 octobre', A), derniereVenueDite(undefined, A)]);
dit('I4 le corps du modele, mot pour mot', 'Bonjour Mme Awa, votre dernier rituel à la Maison MND date de 8 semaines. Pour garder le rythme de vos locks, nous vous proposons le samedi 12 décembre 2026 à 10 h : Rituel du banc. Cette date vous convient-elle ?',
  texteDuRetour({ appel: 'Mme Awa', depuis: '8 semaines', quand: 'samedi 12 décembre 2026 à 10 h', gestes: 'Rituel du banc' }));
{
  const c = composantsDuRetour({ appel: 'Mme Awa', depuis: '8 semaines', quand: 'le moment', gestes: 'les gestes', apptId: 'rdv-1' }) as any[];
  dit('I5 quatre variables dans l ordre : l appel, depuis quand, le moment, les gestes', ['Mme Awa', '8 semaines', 'le moment', 'les gestes'], c[0].parameters.map((p: any) => p.text));
  dit('I6 deux reponses rapides, les charges que le webhook lit deja : Je confirme, puis Un autre moment',
    [['0', 'quick_reply', 'REPRISE_OK:rdv-1'], ['1', 'quick_reply', 'REPRISE_AUTRE:rdv-1']], c.slice(1).map((b: any) => [b.index, b.sub_type, b.parameters[0].payload]));
}
{
  const o = { rituel: 'proposition_rituel', retour: 'proposition_retour', aujourdhui: A };
  dit('I7 apres une seance : le modele d apres la seance, comme le 15 novembre', { part: true, modele: 'proposition_rituel', aFroid: false },
    leModeleDeLaProposition({ suggereLe: 'x' } as never, { ...o, derniereVenue: '2026-10-06' }));
  dit('I8 a froid : le retour, et depuis quand', { part: true, modele: 'proposition_retour', aFroid: true, depuis: '8 semaines' },
    leModeleDeLaProposition({ suggereAFroid: true }, { ...o, derniereVenue: '2026-10-06' }));
  dit('I9 a froid sans le secret du retour : rien, JAMAIS proposition_rituel', { part: false, aFroid: true, pourquoi: 'sans-modele' },
    leModeleDeLaProposition({ suggereAFroid: true }, { ...o, retour: '', derniereVenue: '2026-10-06' }));
  dit('I10 a froid sans derniere venue lisible : rien non plus', { part: false, aFroid: true, pourquoi: 'sans-derniere-venue' },
    leModeleDeLaProposition({ suggereAFroid: true }, { ...o, derniereVenue: null }));
  dit('I11 la marque : seul suggereAFroid === true', [true, false, false], [estUneSuggestionAFroid({ suggereAFroid: true }), estUneSuggestionAFroid({ suggereAFroid: 'oui' }), estUneSuggestionAFroid(null)]);
}
dit('I12 la derniere venue honoree, au jour du salon : ni une seance a clore, ni une date a venir', [['cl-a', '2026-10-06'], ['cl-b', A]],
  [...dernieresVenuesDe([
    { clientId: 'cl-a', date: '2026-10-06', status: 'honoré' }, { clientId: 'cl-a', date: '2026-11-30', status: 'confirmé' },
    { clientId: 'cl-a', date: '2026-12-12', status: 'honoré' }, { clientId: 'cl-a', date: '2026-09-01', status: 'honoré' },
    { clientId: 'cl-b', date: A, status: 'honoré' }, null, { clientId: '', date: '2026-10-01', status: 'honoré' },
  ], A)].sort());

/* Le jour et l'heure. */
dit('I13 le jour d office : son rythme s il n est pas passe, sinon dans une semaine', [
  { vise: '2026-12-15', selon: 'rythme' }, { vise: '2026-12-09', selon: 'une-semaine' }, { vise: '2026-12-09', selon: 'une-semaine' }, { vise: '2026-12-09', selon: 'une-semaine' },
], [
  leJourProposeAFroid({ derniere: '2026-11-03', rythmeJours: 42, aujourdhui: A }),
  leJourProposeAFroid({ derniere: '2026-10-06', rythmeJours: 42, aujourdhui: A }),
  leJourProposeAFroid({ derniere: '2026-10-21', rythmeJours: 42, aujourdhui: A }),
  leJourProposeAFroid({ derniere: '2026-10-06', rythmeJours: null, aujourdhui: A }),
]);
dit('I14 jamais le jour meme : demain est le premier jour permis', [false, false, true], [estUnJourPermisAFroid(A, A), estUnJourPermisAFroid('2026-12-01', A), estUnJourPermisAFroid('2026-12-03', A)]);
dit('I15 jamais avant 08:30', [false, true, true], ['08:00', '08:30', '14:00'].map(estUneHeurePermiseAFroid));
{
  const places = (iso: string) => (iso === '2026-12-06' || iso === '2026-12-07' ? { ferme: true, heures: [] } : { ferme: false, heures: ['08:00', '09:00', '10:00', '15:00'] });
  dit('I16 vise aujourd hui : la place passe a demain, a son heure', { iso: '2026-12-03', heure: '10:00', vise: A, ecart: 'jour' }, laPlaceAFroid({ vise: A, aujourdhui: A, placesDe: places, heureHabituelle: '10:00' }));
  dit('I17 son heure de 08:00 n existe pas : l heure permise la plus proche (09:00)', { iso: '2026-12-09', heure: '09:00', vise: '2026-12-09', ecart: 'heure' },
    laPlaceAFroid({ vise: '2026-12-09', aujourdhui: A, placesDe: places, heureHabituelle: '08:00' }));
  dit('I18 un jour ferme passe au suivant', { iso: '2026-12-08', heure: '15:00', vise: '2026-12-06', ecart: 'jour' }, laPlaceAFroid({ vise: '2026-12-06', aujourdhui: A, placesDe: places, heureHabituelle: '15:00' }));
  dit('I19 les puces : dans 1, 2 et 3 semaines depuis aujourd hui', [[1, '2026-12-09'], [2, '2026-12-16'], [3, '2026-12-23']],
    lesPucesAFroid({ aujourdhui: A, placesDe: places, heureHabituelle: '10:00' }).map((p) => [p.n, p.place?.iso]));
  dit('I20 trois puces, pas plus', [1, 2, 3], [...SEMAINES_A_FROID]);
}
dit('I21 en tete de la carte', ['Dernière venue : il y a 8 semaines (6 octobre)', 'Dernière venue : il y a 1 an (2 décembre 2025)'],
  [derniereVenueEnTete('2026-10-06', A), derniereVenueEnTete('2025-12-02', A)]);
dit('I22 pourquoi cette date, pour l equipe', ['Son rythme (6 semaines) la ramène le J15.', 'Dans une semaine : son rythme (6 semaines) est déjà passé. Le J9 n’a pas de place pour sa durée : le J10, la première qui suit.'],
  [raisonAFroid({ selon: 'rythme', rythmeJours: 42, vise: '2026-12-15', jourDit: (i) => `J${Number(i.slice(8))}` }),
    raisonAFroid({ selon: 'une-semaine', rythmeJours: 42, vise: '2026-12-09', iso: '2026-12-10', jourDit: (i) => `J${Number(i.slice(8))}` })]);

/* Qui peut en recevoir une. */
const venue = (id: string, clientId: string, date: string, x: Partial<RdvASuggerer> = {}): RdvASuggerer =>
  ({ id, clientId, date, time: '10:00', status: 'honoré', serviceIds: ['sv-banc'], master: 'Team', ...x });
const fiche = (id: string, x: Partial<FicheASuggerer> = {}): FicheASuggerer => ({ id, phone: `0197${String(id.length).padStart(2, '0')}0000`, ...x });
const juge = (f: FicheASuggerer, rdvs: RdvASuggerer[], o: Partial<Parameters<typeof peutRecevoirUneSuggestion>[0]> = {}) =>
  peutRecevoirUneSuggestion({ fiche: f, rdvs, aujourdhui: A, depuis: 'fiche', ...o });
const raison = (v: ReturnType<typeof peutRecevoirUneSuggestion>) => (v.oui ? 'oui' : v.raison);
{
  const v = juge(fiche('cl-a'), [venue('v1', 'cl-a', '2026-10-06'), venue('v0', 'cl-a', '2026-08-01')]);
  dit('I23 une venue honoree, rien a venir : oui, et sa derniere venue', ['oui', 'v1'], [raison(v), v.oui ? v.derniere.id : '']);
  dit('I24 jamais venue', ['jamais-venue', 'Jamais venue : aucune séance honorée.'], (() => { const x = juge(fiche('cl-a'), []); return x.oui ? [] : [x.raison, x.dit]; })());
  dit('I25 venue aujourd hui : sa date se pose depuis sa seance', 'venue-aujourdhui', raison(juge(fiche('cl-a'), [venue('v1', 'cl-a', A)])));
  const aVenir = (status: RdvASuggerer['status'], x: Partial<RdvASuggerer> = {}) => juge(fiche('cl-a'), [venue('v1', 'cl-a', '2026-10-06'), venue('f1', 'cl-a', '2026-12-09', { status, ...x })]);
  dit('I26 deja un rendez-vous : confirme, en attente, deja suggere (la ligne le dit)', [
    'Déjà un rendez-vous le 9 déc.', 'Déjà un rendez-vous en attente le 9 déc.', 'Déjà une suggestion le 9 déc.',
  ], [aVenir('confirmé'), aVenir('en attente'), aVenir('confirmé', { suggereLe: '2026-12-01T10:00:00Z' })].map((x) => (x.oui ? '' : x.dit)));
  dit('I27 un rendez-vous annule ou passe ne compte pas ; un a reprogrammer, si', ['oui', 'oui', 'a-reprogrammer'], [
    raison(aVenir('annulé')),
    raison(juge(fiche('cl-a'), [venue('v1', 'cl-a', '2026-10-06'), venue('p1', 'cl-a', '2026-11-30', { status: 'confirmé' })])),
    raison(juge(fiche('cl-a'), [venue('v1', 'cl-a', '2026-10-06'), venue('r1', 'cl-a', '2026-11-20', { status: 'annulé', aReprogrammerDepuis: '2026-11-19T10:00:00Z' })])),
  ]);
  const vues = [venue('v1', 'cl-a', '2026-10-06')];
  dit('I28 STOP : le sien, ou celui de son numero sur une autre fiche', ['stop', 'stop', 'oui'], [
    raison(juge(fiche('cl-a', { nouvelles: { oui: false, par: 'stop' } }), vues)),
    raison(juge(fiche('cl-a', { phone: '+229 01 97 00 00 42' }), vues, { numerosEnStop: new Set(['22997000042']) })),
    raison(juge(fiche('cl-a', { nouvelles: { oui: true, par: 'comptoir' } }), vues)),
  ]);
  dit('I29 archivee, diaspora (champ ou segment), « de passage » pose a la main, sans locks', ['archivee', 'diaspora', 'diaspora', 'de-passage', 'sans-locks'], [
    raison(juge(fiche('cl-a', { archived: true }), vues)), raison(juge(fiche('cl-a', { diaspora: true }), vues)),
    raison(juge(fiche('cl-a', { segments: ['Diaspora'] }), vues)), raison(juge(fiche('cl-a', { passagePose: true }), vues)),
    raison(juge(fiche('cl-a', { locksDefaits: true }), vues)),
  ]);
  dit('I30 la fiche d essai : oui sur sa fiche (la chaine d essai), jamais dans Aujourd hui', ['oui', 'essai'],
    [raison(juge(fiche('cl-a', { essai: true }), vues)), raison(juge(fiche('cl-a', { essai: true }), vues, { depuis: 'aujourdhui' }))]);
  dit('I31 une seule voix en quatorze jours : ecrite il y a 13 jours, non ; il y a 14 jours, oui', ['recemment', 'oui'],
    [raison(juge(fiche('cl-a'), vues, { dernierMessage: '2026-11-19' })), raison(juge(fiche('cl-a'), vues, { dernierMessage: '2026-11-18' }))]);
  dit('I32 la ligne de la voix recente dit le jour et la reprise', 'La Maison lui a écrit le 25 nov. : une seule voix en quatorze jours, une suggestion à partir du 9 déc.',
    (() => { const x = juge(fiche('cl-a'), vues, { dernierMessage: '2026-11-25' }); return x.oui ? '' : x.dit; })());
  dit('I33 les dix du lundi : « plus tard » partout ; leur liste et leurs gestes, dans Aujourd hui seulement', ['plus-tard', 'oui', 'dix-du-lundi', 'dix-du-lundi'], [
    raison(juge(fiche('cl-a'), vues, { voixDuLundi: { raison: 'plus-tard', jusquau: '2027-02-01' } })),
    raison(juge(fiche('cl-a'), vues, { voixDuLundi: { raison: 'dans-la-liste' } })),
    raison(juge(fiche('cl-a'), vues, { voixDuLundi: { raison: 'dans-la-liste' }, depuis: 'aujourdhui' })),
    raison(juge(fiche('cl-a'), vues, { voixDuLundi: { raison: 'injoignable' }, depuis: 'aujourdhui' })),
  ]);
  dit('I34 « de passage » pose par la machine (une seule venue) n ecarte pas : sa deuxieme venue', 'oui', raison(juge(fiche('cl-a', { dePassage: true } as never), vues)));
  dit('I35 sa derniere venue : la plus tardive, au jour et a l heure', 'v3',
    laDerniereVenue([venue('v1', 'cl-a', '2026-10-06', { time: '09:00' }), venue('v3', 'cl-a', '2026-10-06', { time: '15:00' }), venue('v2', 'cl-b', '2026-11-01')], 'cl-a', A)?.id);
}

/* Les dix d'Aujourd'hui. */
{
  const fiches: FicheASuggerer[] = [];
  const rdvs: RdvASuggerer[] = [];
  const retards = new Map<string, number | null>();
  for (let i = 1; i <= 15; i += 1) {
    const id = `cl-${String(i).padStart(2, '0')}`;
    fiches.push(fiche(id));
    rdvs.push(venue(`v-${id}`, id, '2026-10-01'));
    retards.set(id, 7 + i);
  }
  /* Deux fiches en double (le registre peut les rendre deux fois) : une ligne chacune. */
  fiches.push(fiche('cl-15'), fiche('cl-14'));
  fiches.push(fiche('cl-tot'), fiche('cl-dort'), fiche('cl-sans'));
  rdvs.push(venue('v-tot', 'cl-tot', '2026-10-01'), venue('v-dort', 'cl-dort', '2026-05-01'), venue('v-sans', 'cl-sans', '2026-10-01'));
  retards.set('cl-tot', 6).set('cl-dort', 200).set('cl-sans', null);
  const doc: DocumentDuLundi = { listes: {
    [cleDeLaListe('br-1', semaineIso(A))]: { branchId: 'br-1', semaine: semaineIso(A), lundi: '2026-11-30', figeeLe: '2026-11-30T07:00:00Z', vivier: 1, hors: {}, lignes: [
      { clientId: 'cl-13', motif: 'retard', derniereVenue: '2026-10-01', venues: 4, apporteXof: 1 },
    ] },
    [cleDeLaListe('br-1', semaineIso('2026-11-03'))]: { branchId: 'br-1', semaine: semaineIso('2026-11-03'), lundi: '2026-11-02', figeeLe: '2026-11-02T07:00:00Z', vivier: 1, hors: {}, lignes: [
      { clientId: 'cl-12', motif: 'retard', derniereVenue: '2026-10-01', venues: 4, apporteXof: 1, geste: { quoi: 'plus-tard', le: '2026-11-03T10:00:00Z', par: 'Y', jusquau: '2027-02-01' } },
    ] },
  } };
  const voix = voixDesDixDuLundi(doc, 'br-1', A);
  dit('I36 la voix des dix du lundi : la liste de la semaine, « plus tard » et sa date', [['cl-12', { raison: 'plus-tard', jusquau: '2027-02-01' }], ['cl-13', { raison: 'dans-la-liste' }]],
    [...voix].sort((x, y) => x[0].localeCompare(y[0])));
  const liste = lesClientesASuggerer({
    fiches, rdvs, aujourdhui: A, retardDe: (id) => retards.get(id) ?? null, voixDuLundi: voix,
    derniersMessages: new Map([['cl-11', '2026-11-25']]),
  });
  dit('I37 dix au plus, les plus en retard d abord, une fois chacune ; ni les dix du lundi, ni la voix recente, ni le retard de moins de sept jours, ni l inactive, ni sans estimation',
    ['cl-15', 'cl-14', 'cl-10', 'cl-09', 'cl-08', 'cl-07', 'cl-06', 'cl-05', 'cl-04', 'cl-03'], liste.map((x) => x.clientId));
  dit('I38 chaque ligne dit sa derniere venue et son retard', { clientId: 'cl-15', derniere: '2026-10-01', retardJours: 22 }, liste[0]);
  dit('I39 la limite du jour', 10, SUGGESTIONS_PAR_JOUR);
  dit('I40 sept jours de retard suffisent, six non', ['cl-07'], lesClientesASuggerer({
    fiches: [fiche('cl-tot'), fiche('cl-07')], rdvs, aujourdhui: A, retardDe: (id) => (id === 'cl-07' ? 7 : 6),
  }).map((x) => x.clientId));

  /* ══ II. AUJOURD'HUI ═════════════════════════════════════════════════ */
  const noms = (id: string) => `Tete ${id.slice(3)}`;
  const actions = actionsASuggerer({ aSuggerer: [...liste, ...liste, { clientId: 'cl-x', derniere: '2026-09-29', retardJours: 3 }], aujourdhui: A, nomDe: noms });
  dit('II1 une ligne par cliente, dix au plus', [10, 10], [actions.length, new Set(actions.map((a) => a.cle)).size]);
  dit('II2 la ligne : sa cle, sa sorte, a attribuer, sans echeance, sa derniere venue, son geste vers sa fiche', {
    cle: 'suggerer:cl-15', sorte: 'autre', clientId: 'cl-15', nom: 'Tete 15', quoi: 'Suggérer un rendez-vous', detail: 'Dernière venue il y a 8 semaines',
    geste: { libelle: 'Suggérer un rendez-vous', vers: '/customers?id=cl-15&suggerer=1' },
  }, actions[0]);
  const maintenant = Date.parse('2026-12-02T09:05:00Z');
  const sans = actionsDuJour({ maintenant, aujourdhui: A, branchId: 'br-1', nomDe: noms, avisARelire: 2, bilansARemettre: 1 });
  const avec = actionsDuJour({ maintenant, aujourdhui: A, branchId: 'br-1', nomDe: noms, avisARelire: 2, bilansARemettre: 1, aSuggerer: liste });
  dit('II3 elle s ajoute aux autres sources sans rien leur retirer', [2, 12, sans.map((a) => a.cle)], [sans.length, avec.length, avec.filter((a) => !a.cle.startsWith('suggerer:')).map((a) => a.cle)]);
  const peut = (fermes: string[]) => (c: string) => !fermes.includes(c);
  dit('II4 le geste suit la fiche ET le Calendrier', [10, 0, 0], [
    selonLesAcces(actions, { voitLesPrix: false, peut: peut([]) }).length,
    selonLesAcces(actions, { voitLesPrix: true, peut: peut(['/calendrier']) }).length,
    selonLesAcces(actions, { voitLesPrix: true, peut: peut(['/customers']) }).length,
  ]);
  const vue = vueDuJour(avec, { maintenant, moi: 'Yeman', equipe: false });
  dit('II5 dans « A traiter », pour chacune (personne ne l a prise), sans retard', [10, 0], [vue.aTraiter.filter((a) => a.cle.startsWith('suggerer:')).length, vue.chiffres.enRetard]);
}

/* La ligne des dix du lundi se tait devant une suggestion, et le dit. */
{
  const f = (suggere: boolean) => ({ id: 'cl-a', archivee: false, traces: [], rdvs: [{ id: 'r', date: '2026-12-12', time: '10:00', status: 'confirmé', familles: [], venu: false, ...(suggere ? { suggere: true } : {}) }] });
  const l = { clientId: 'cl-a', motif: 'retard' as const, derniereVenue: '2026-10-01', venues: 3, apporteXof: 1 };
  const o = { aujourdhui: A, placesDe: () => [] };
  dit('II6 les dix du lundi : une suggestion posee tait la ligne et se dit suggestion ; une reprise d elle-meme reste « revenue seule »',
    [{ etat: 'a-repris', date: '2026-12-12', suggere: true }, { etat: 'a-repris', date: '2026-12-12' }],
    [etatDeLaLigne(l, f(true) as never, o), etatDeLaLigne(l, f(false) as never, o)]);
}

/* ══ III. LA VRAIE FONCTION confirmation-rdv ══════════════════════════════ */
type Ligne = Record<string, any>;
let TABLES: Record<string, Ligne[]> = {};
const table = (t: string): Ligne[] => (TABLES[t] ??= []);
const cleDe = (t: string): string => (t === 'documents' ? 'key' : 'id');
function valeur(l: Ligne, col: string): unknown {
  const m = /^data((?:->[A-Za-z0-9_]+)*)->>([A-Za-z0-9_]+)$/.exec(col);
  if (!m) return l[col];
  let v: any = l.data;
  for (const k of m[1].split('->').filter(Boolean)) v = v?.[k];
  v = v?.[m[2]];
  return v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function projette(l: Ligne, cols: string): Ligne {
  if (!cols || cols.trim() === '*') return structuredClone(l);
  const r: Ligne = {};
  for (const brut of cols.split(',').map((c) => c.trim()).filter(Boolean)) r[brut] = structuredClone(valeur(l, brut));
  return r;
}
class Requete {
  private filtres: ((l: Ligne) => boolean)[] = [];
  private mode: 'select' | 'update' | 'upsert' | 'insert' = 'select';
  private cols = '*';
  private rendre = false;
  private plafond = Infinity;
  private debut = 0;
  private seule = false;
  private charge: any = null;
  private options: any = {};
  constructor(private t: string) {}
  select(cols = '*') { if (this.mode === 'select') this.cols = cols; else { this.rendre = true; this.cols = cols; } return this; }
  eq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) === String(v)); return this; }
  neq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) !== String(v)); return this; }
  gt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') > String(v)); return this; }
  gte(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') >= String(v)); return this; }
  lt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') < String(v)); return this; }
  lte(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') <= String(v)); return this; }
  in(c: string, vs: unknown[]) { const s = new Set(vs.map(String)); this.filtres.push((l) => s.has(String(valeur(l, c)))); return this; }
  is(c: string, v: unknown) { this.filtres.push((l) => (v === null ? valeur(l, c) === null || valeur(l, c) === undefined : valeur(l, c) === v)); return this; }
  not() { return this; }
  or() { return this; }
  order() { return this; }
  limit(k: number) { this.plafond = k; return this; }
  range(a: number, b: number) { this.debut = a; this.plafond = b - a + 1; return this; }
  maybeSingle() { this.seule = true; return this; }
  single() { this.seule = true; return this; }
  update(d: any) { this.mode = 'update'; this.charge = d; return this; }
  upsert(d: any, o: any = {}) { this.mode = 'upsert'; this.charge = d; this.options = o; return this; }
  insert(d: any) { this.mode = 'insert'; this.charge = d; return this; }
  private execute(): { data: any; error: any } {
    const lignes = table(this.t);
    const cle = this.options.onConflict ?? cleDe(this.t);
    if (this.mode === 'insert' || this.mode === 'upsert') {
      const poses: Ligne[] = [];
      for (const brut of [].concat(this.charge)) {
        const l: Ligne = structuredClone(brut);
        const i = lignes.findIndex((x) => x[cle] !== undefined && x[cle] === l[cle]);
        if (i >= 0 && this.options.ignoreDuplicates) continue;
        if (i >= 0) lignes[i] = l; else lignes.push(l);
        poses.push(l);
      }
      return { data: this.rendre ? poses.map((l) => projette(l, this.cols)) : null, error: null };
    }
    const vues = lignes.filter((l) => this.filtres.every((f) => f(l)));
    if (this.mode === 'update') {
      for (const l of vues) Object.assign(l, structuredClone(this.charge));
      return { data: this.rendre ? vues.map((l) => projette(l, this.cols)) : null, error: null };
    }
    const data = vues.slice(this.debut, this.debut + this.plafond).map((l) => projette(l, this.cols));
    return this.seule ? { data: data[0] ?? null, error: null } : { data, error: null };
  }
  then(ok: (r: any) => unknown, ko2?: (e: unknown) => unknown) {
    try { return Promise.resolve(this.execute()).then(ok, ko2); } catch (e) { return Promise.reject(e).then(ok, ko2); }
  }
}
const client = { from: (t: string) => new Requete(t), rpc: async () => ({ data: null, error: { message: 'rpc absente du banc' } }) };

const VraieDate = Date;
let MAINTENANT = VraieDate.parse('2026-12-02T09:05:00Z');
class DateDuBanc extends VraieDate {
  constructor(...a: unknown[]) {
    if (a.length === 0) super(MAINTENANT);
    else super(...(a as [string]));
  }
  static now() { return MAINTENANT; }
}
(globalThis as any).Date = DateDuBanc;
const iso = (ms: number) => new VraieDate(ms).toISOString();

const ENV: Record<string, string | undefined> = {
  SUPABASE_URL: 'http://faux.local', SUPABASE_SERVICE_ROLE_KEY: 'le-secret-de-la-plateforme', CLE_SERVICE: 'la-cle-de-la-maison',
  WA_TOKEN: 'jeton-meta-de-banc', WA_PHONE_ID: '1234', WA_TEMPLATE_PROPOSITION: 'proposition_rituel', WA_TEMPLATE_RETOUR: 'proposition_retour',
};
const SERVIS: ((req: Request) => Promise<Response>)[] = [];
let META: { modele: string; to: string; composants: any[] }[] = [];
(globalThis as any).__faux = { client: () => client };
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { SERVIS.push(h); } };
let numeroMeta = 0;
(globalThis as any).fetch = async (url: string, init?: { body?: string }) => {
  if (String(url).includes('graph.facebook.com')) {
    const corps = JSON.parse(String(init?.body ?? '{}'));
    META.push({ modele: corps.template?.name, to: corps.to, composants: corps.template?.components ?? [] });
    return new Response(JSON.stringify({ messages: [{ id: `wamid.froid${++numeroMeta}` }] }), { status: 200 });
  }
  return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
};
console.error = () => {};

await import('../supabase/functions/confirmation-rdv/index.ts');
const [servirConfirmation] = SERVIS;
const confirmation = async () =>
  (await servirConfirmation(new Request('http://faux.local/', { method: 'POST', headers: { authorization: `Bearer ${ENV.CLE_SERVICE}` } }))).json();

/* Awa : une suggestion à froid, venue il y a 8 semaines (et une séance à
   clore depuis, qui n'est pas une venue). Bea : une suggestion d'après la
   séance (le chemin du 15 novembre). Cleo : à froid, mais elle a dit STOP.
   Dina : à froid, jamais venue. */
const T_AWA = '2290197000011';
const T_BEA = '2290197000022';
const T_CLEO = '2290197000033';
const T_DINA = '2290197000044';
const suggestion = (id: string, clientId: string, x: Ligne = {}) => ({ id, branch_id: 'br-1', updated_at: iso(MAINTENANT - 5 * 60_000), data: {
  id, branchId: 'br-1', clientId, date: '2026-12-12', time: '10:00', status: 'confirmé', source: 'trone', creeLe: iso(MAINTENANT - 5 * 60_000),
  suggereLe: iso(MAINTENANT - 5 * 60_000), serviceIds: ['sv-banc'], master: 'Team', ...x,
} });
const honore = (id: string, clientId: string, date: string) => ({ id, branch_id: 'br-1', data: { id, branchId: 'br-1', clientId, date, time: '10:00', status: 'honoré', serviceIds: ['sv-banc'] } });
function laBase(facteurVivant: boolean) {
  TABLES = {};
  META = [];
  table('clients').push(
    { id: 'cl-awa', data: { name: 'Awa Banc', civilite: 'madame', phone: '+229 01 97 00 00 11' } },
    { id: 'cl-bea', data: { name: 'Bea Banc', civilite: 'madame', phone: '+229 01 97 00 00 22' } },
    { id: 'cl-cleo', data: { name: 'Cleo Banc', phone: '+229 01 97 00 00 33', nouvelles: { oui: false, le: '2026-11-30', par: 'stop' } } },
    { id: 'cl-dina', data: { name: 'Dina Banc', phone: '+229 01 97 00 00 44' } },
  );
  table('catalog_services').push({ id: 'sv-banc', data: { name: 'Rituel du banc · lavage', enClair: 'lavage doux' } });
  table('appointments').push(
    honore('h-awa', 'cl-awa', '2026-10-06'),
    { id: 'clore-awa', branch_id: 'br-1', data: { id: 'clore-awa', clientId: 'cl-awa', date: '2026-11-30', time: '10:00', status: 'confirmé' } },
    honore('h-bea', 'cl-bea', A), honore('h-cleo', 'cl-cleo', '2026-09-01'),
    suggestion('sug-awa', 'cl-awa', { suggereAFroid: true }), suggestion('sug-bea', 'cl-bea', { repriseDe: 'h-bea' }),
    suggestion('sug-cleo', 'cl-cleo', { suggereAFroid: true }), suggestion('sug-dina', 'cl-dina', { suggereAFroid: true }),
  );
  table('documents').push({ key: 'mnd_facteur', data: { vuLe: iso(MAINTENANT - (facteurVivant ? 60_000 : 3_600_000)) } });
}
const ligne = (id: string) => table('envois').find((x) => x.id === id)?.data;
const auNumero = (to: string) => META.filter((m) => m.to === to);
const corps = (m: { composants: any[] } | undefined) => (m?.composants ?? []).find((c: any) => c.type === 'body')?.parameters?.map((p: any) => p.text) ?? [];

/* ── Scène A : le facteur se tait, la fonction envoie elle-même ; les deux secrets posés. ── */
{
  ENV.WA_TEMPLATE_RETOUR = 'proposition_retour';
  laBase(false);
  await confirmation();
  const awa = auNumero(T_AWA);
  dit('IIIA1 a froid : un message, le modele du retour, jamais proposition_rituel', [1, 'proposition_retour'], [awa.length, awa[0]?.modele]);
  dit('IIIA2 ... ses quatre variables : l appel, « 8 semaines » (sa derniere venue honoree, pas la seance a clore), le moment, les gestes en clair',
    ['Mme Awa', '8 semaines', true, 'Rituel du banc (lavage doux)'], (() => { const c = corps(awa[0]); return [c[0], c[1], /^samedi 12 d.cembre 2026 . 10/.test(c[2] ?? ''), c[3]]; })());
  dit('IIIA3 ... ses deux boutons rapportent les charges du webhook', ['REPRISE_OK:sug-awa', 'REPRISE_AUTRE:sug-awa'],
    (awa[0]?.composants ?? []).filter((c: any) => c.type === 'button').map((b: any) => b.parameters[0].payload));
  const l = ligne('conf-sug-awa-whatsapp');
  dit('IIIA4 la ligne conf-<rdv>-whatsapp telle que le Trone la lit : type proposition, canal, statut, apptId, quand, le modele, a froid',
    ['proposition', 'whatsapp', 'envoyé', 'sug-awa', true, 'proposition_retour', true], [l?.type, l?.canal, l?.statut, l?.apptId, typeof l?.quand === 'string', l?.modele, l?.aFroid]);
  const fil = table('messages_wa').find((m) => m.data?.numero === T_AWA)?.data;
  dit('IIIA5 le fil dit le texte du retour, mot pour mot', [true, 'proposition_retour'],
    [fil?.texte === texteDuRetour({ appel: 'Mme Awa', depuis: '8 semaines', quand: corps(awa[0])[2], gestes: 'Rituel du banc (lavage doux)' }), fil?.modele]);
  dit('IIIA6 apres la seance : la proposition du 15 novembre, inchangee (trois variables)', [1, 'proposition_rituel', 3], [auNumero(T_BEA).length, auNumero(T_BEA)[0]?.modele, corps(auNumero(T_BEA)[0]).length]);
  dit('IIIA7 a froid a qui a dit STOP : rien, la ligne « ecarte » (A9 tient)', [0, 'écarté', true], [auNumero(T_CLEO).length, ligne('conf-sug-cleo-whatsapp')?.statut, /STOP/.test(String(ligne('conf-sug-cleo-whatsapp')?.detail ?? ''))]);
  dit('IIIA8 a froid, jamais venue : rien sur WhatsApp, la ligne le dit', [0, 'écarté', true], [auNumero(T_DINA).length, ligne('conf-sug-dina-whatsapp')?.statut, /derni.re venue/.test(String(ligne('conf-sug-dina-whatsapp')?.detail ?? ''))]);
  dit('IIIA9 proposition_rituel n est parti qu a la cliente d apres la seance', [T_BEA], META.filter((m) => m.modele === 'proposition_rituel').map((m) => m.to));
  const avant = META.length;
  await confirmation();
  dit('IIIA10 un second passage n ecrit plus rien a personne', avant, META.length);
}

/* ── Scène B : le secret du retour n'est pas posé (Meta ne l'a pas encore approuvé). ── */
{
  delete ENV.WA_TEMPLATE_RETOUR;
  laBase(false);
  await confirmation();
  const l = ligne('conf-sug-awa-whatsapp');
  dit('IIIB1 sans son secret : aucun WhatsApp a froid, ni le retour ni proposition_rituel', [0, 0], [auNumero(T_AWA).length, auNumero(T_DINA).length]);
  dit('IIIB2 ... la ligne le dit, « ecarte » (jamais retentee), le nom du modele et du secret', ['écarté', 'proposition', true, true],
    [l?.statut, l?.type, /proposition_retour/.test(String(l?.detail ?? '')), new RegExp(SECRET_DU_RETOUR).test(String(l?.detail ?? ''))]);
  dit('IIIB3 ... la notification de Ma Couronne part comme avant (type proposition)', ['proposition', true], [ligne('conf-sug-awa-push')?.type, !!ligne('conf-sug-awa-push')?.statut]);
  dit('IIIB4 la suggestion d apres la seance part toujours', ['proposition_rituel'], auNumero(T_BEA).map((m) => m.modele));
  await confirmation();
  dit('IIIB5 un second passage ne rattrape rien a froid', 0, auNumero(T_AWA).length);
  ENV.WA_TEMPLATE_RETOUR = 'proposition_retour';
}

/* ── Scène C : le facteur est vivant : la ligne va en salle, son colis porte le retour. ── */
{
  laBase(true);
  await confirmation();
  const l = ligne('conf-sug-awa-whatsapp');
  dit('IIIC1 en salle : en attente, le colis porte proposition_retour, ses quatre variables et le texte du retour', ['en-attente', 'proposition_retour', 4, true, 0],
    [l?.statut, l?.colis?.modele, corps({ composants: l?.colis?.composants }).length, /^Bonjour Mme Awa, votre dernier rituel . la Maison MND date de 8 semaines\./.test(String(l?.colis?.texteAuFil ?? '')), META.length]);
}

/* ══ IV. LES COPIES ET LES BRANCHEMENTS ══════════════════════════════════ */
{
  dit('IV1 la copie ⟨suggestion-a-froid⟩ de confirmation-rdv est identique a l original', [], ecartsDesCopies(process.cwd()).filter((e: string) => /suggestion-a-froid/.test(e)));
  const cr = lf(texteCR);
  dit('IV2 confirmation-rdv dit sa version du 2 decembre et lit le secret du retour', [true, true, true],
    [/const VERSION = '2026-12-0[2-9]-[a-z] · /.test(cr), cr.includes('const MODELE_RETOUR = (Deno.env.get(SECRET_DU_RETOUR) ?? \'\').trim();'), cr.includes("const silence = peutOnLuiEcrire({ type: 'proposition'")]);
  const spr = lf(texteSPR);
  dit('IV3 la carte a froid : le modele du retour, la marque posee, jamais le jour meme, les puces depuis aujourd hui, pas de « qui a choisi », son maitre garde', [true, true, true, true, true, true, true], [
    spr.includes("const maitre = maitreDuRituel || (froid && rituel ? rituel.maitre : '');"),
    spr.includes("useModeleApprouve(froid ? MODELE_DU_RETOUR : 'proposition_rituel')"),
    spr.includes('return froid ? { ...rdv, suggereAFroid: true } : rdv;'),
    spr.includes('if (froid && !estUnJourPermisAFroid(p.iso, aujourdhui)) {'),
    spr.includes('if (froid) return lesPucesAFroid({ aujourdhui, placesDe: lit, heureHabituelle: sonHeure });'),
    spr.includes('const quiDecide = !froid && !carte.dejaLa'),
    spr.includes('export function FenetreDeLaSuggestion('),
  ]);
  dit('IV4 la carte dit les soins en clair (nomDuSoinDit), le nom nu reste a ce qui s ecrit', [true, true],
    [spr.includes("nom: sv ? nomDuSoinDit(sv) : 'Prestation'"), spr.includes('return sv ? nomCourtDuSoinDit(sv) : \'\';')]);
  const cus = lf(texteCUS);
  dit('IV5 la fiche : le cinquieme geste, grise avec sa raison, l adresse &suggerer=1, la fenetre, l acces au Calendrier', [true, true, true, true, true], [
    cus.includes('onClick={() => setSuggerer(true)}>Suggérer un rendez-vous</Button>'),
    cus.includes("<p className=\"trv-lafiche-gestes__pourquoi\" data-suggestion={verdictDeLaSuggestion.raison}>{verdictDeLaSuggestion.dit}</p>"),
    cus.includes("if (paramsDeLaFiche.get('suggerer') !== '1' || !suggestionPrete) return;"),
    cus.includes('{suggerer && <FenetreDeLaSuggestion clientId={client.id} onClose={() => setSuggerer(false)} />}'),
    cus.includes("const voitLeCalendrier = peutVoir(monProfilDeLaFiche?.role, '/calendrier',"),
  ]);
  const ua = lf(texteUA);
  dit('IV6 Aujourd hui lit la source, une fois tout descendu (hors ligne : la copie de l appareil apres quatre secondes)', [true, true, true, true],
    [ua.includes('      aSuggerer,\n    });'), ua.includes('return lesClientesASuggerer({'), ua.includes('if (!suggestionPrete) return [];'),
      ua.includes('void serveurInjoignable().then((hors) => { if (vivant && hors) setPret(true); });')]);
  dit('IV7 les dix du lundi disent « Suggestion posee »', true, lf(texteLDL).includes('e.suggere ? `Suggestion posée · ${dateCourte(e.date)}`'));
  const wh = lf(texteWH);
  dit('IV8 le webhook reconnait les boutons par leur charge (la meme pour les deux modeles) : rien a y changer', [true, true],
    [wh.includes('const id = m.button?.payload ? String(m.button.payload) : undefined;'), wh.includes("const m = (e.bouton?.id ?? '').match(/^REPRISE_(OK|AUTRE):(.+)$/);")]);
  const rj = lf(texteRJ);
  dit('IV9 la relance J-3 vise toute suggestion sans reponse (a froid comprise) et ne dit ni « merci pour votre visite » ni « votre rendez-vous »', [true, true, false],
    [rj.includes('&& !!a.clientId && !!a.suggereLe\n    && !a.confirmeeParLaClienteLe'), rj.includes('notre proposition du ${o.quand} pour votre prochain rituel (${o.gestes}) vous convient-elle ?'),
      (/const reprisesAProposer = [\s\S]*?;\n/.exec(rj)?.[0] ?? 'repriseDe').includes('repriseDe')]);
  dit('IV10 le Trone connait le modele (Ce qui va partir, Modeles chez Meta) et sa categorie Marketing', [true, 'rdv', true],
    [!!MODELES_CONNUS[MODELE_DU_RETOUR], MODELES_CONNUS[MODELE_DU_RETOUR]?.sorte, lf(texteCONV).includes("proposition_retour: 'marketing',")]);
}

console.log(`\n${n - ko}/${n} epreuves tenues.`);
