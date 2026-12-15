import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fichierAttendu, CIBLE as FONCTION_DE_PERLE } from './assistant-maison-serveur.mjs';

/* LE GROUPE TEMOIN DES RELANCES, EPROUVE (3 decembre 2026, audit du Trone B12).

   « Mesurer le vrai effet des relances » : une cliente sur dix, toujours la
   meme (l empreinte md5 de son identifiant, salee), ne recoit aucune relance
   de Perle (en retard, une seule venue, endormie, jour creux) et n entre pas
   dans Les dix du lundi ; ses services et ses autres messages partent comme
   avant. Le jour ou la relance serait partie se note pour les deux groupes ;
   « Ce que ca rapporte » compare le taux de retour et l argent regle.

   Deux parties :
     1. les regles (groupe-temoin-pur, gerard-pur, les-dix-du-lundi-pur,
        le-vrai-effet-pur, assistant-lecture-pur), rejouees sur des fiches
        fabriquees (des initiales, aucun nom) ;
     2. les fils : la fonction serveur assistant-maison (sa source et son
        fichier regroupe), le passage de secours du Trone, Les dix du lundi,
        « Ce que ca rapporte », Aujourd hui, et la barre qui ne grandit pas.

   `--prouve` : chaque panne est injectee EN MEMOIRE (un greffon d esbuild
   remplace le texte lu, ou la source lue est cassee) et doit faire crier au
   moins une epreuve. Rien n est ecrit dans l arbre. */

const racine = path.resolve(import.meta.dirname, '..');
const GT = 'src/shared/groupe-temoin-pur.ts';
const GP = 'src/shared/gerard-pur.ts';
const DIX = 'src/shared/les-dix-du-lundi-pur.ts';
const EFFET = 'src/shared/le-vrai-effet-pur.ts';
const LECTURE = 'src/shared/assistant-lecture-pur.ts';
const lis = (f) => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
const prouve = process.argv.includes('--prouve');
let echecs = 0;
const dit = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok || !detail ? '' : `\n       ${detail}`}`);
};
const md5 = (t) => createHash('md5').update(t, 'utf8').digest('hex');

/* ── LE PAQUET DES REGLES, avec ou sans panne ── */
const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-groupe-temoin-'));
let rang = 0;
async function charge(panne) {
  const cible = panne ? path.normalize(path.join(racine, panne.fichier)) : null;
  let texte = null;
  if (panne) {
    texte = lis(panne.fichier);
    for (const [avant, apres] of panne.r) {
      if (!texte.includes(avant)) throw new Error(`panne introuvable : ${panne.nom} (${avant.slice(0, 70)})`);
      texte = texte.replace(avant, () => apres);
    }
  }
  const sortie = path.join(dossier, `regles-${rang++}.mjs`);
  await build({
    stdin: {
      contents: [
        "export * as t from './src/shared/groupe-temoin-pur.ts';",
        "export * as g from './src/shared/gerard-pur.ts';",
        "export * as dix from './src/shared/les-dix-du-lundi-pur.ts';",
        "export * as e from './src/shared/le-vrai-effet-pur.ts';",
        "export * as lec from './src/shared/assistant-lecture-pur.ts';",
      ].join('\n'),
      resolveDir: racine, loader: 'ts', sourcefile: 'harnais.ts',
    },
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', write: true,
    plugins: [{
      name: 'panne',
      setup(b) {
        if (!panne) return;
        b.onLoad({ filter: /\.ts$/ }, (args) => (path.normalize(args.path) === cible ? { contents: texte, loader: 'ts' } : undefined));
      },
    }],
  });
  return import(pathToFileURL(sortie).href);
}

/* ── LES EPREUVES DES REGLES : une liste de [nom, vrai ?, detail] ── */
function epreuves({ t, g, dix, e, lec }) {
  const out = [];
  const egal = (nom, attendu, obtenu) => out.push([nom, JSON.stringify(attendu) === JSON.stringify(obtenu), `attendu ${JSON.stringify(attendu)}\n       obtenu  ${JSON.stringify(obtenu)}`]);
  const vrai = (nom, ok, detail = '') => out.push([nom, !!ok, detail]);

  /* I. LE TIRAGE */
  const textes = ['', 'a', 'abc', 'é ɔ ɖ ɛ', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'w'.repeat(200), ...Array.from({ length: 1500 }, (_, i) => `mnd-temoin-des-relances:c${i}-${i * 7919}`)];
  const fausses = textes.filter((x) => t.md5Hex(x) !== md5(x));
  egal('I1 l empreinte md5 est celle de la base (et de Node), aux bords des blocs et en UTF-8', [], fausses.slice(0, 3));
  const rangAttendu = (id) => parseInt(md5(`mnd-temoin-des-relances:${id}`).slice(0, 8), 16) % 10;
  const ids = Array.from({ length: 20000 }, (_, i) => `id-${i.toString(36)}-${(i * 2654435761) % 1000003}`);
  egal('I2 le rang : les huit premiers chiffres de md5(« mnd-temoin-des-relances: » + id), modulo dix', [], ids.slice(0, 3000).filter((id) => t.rangDuTemoin(id) !== rangAttendu(id)).slice(0, 3));
  const part = ids.filter((id) => t.estDuTemoin(id)).length / ids.length;
  vrai('I3 une cliente sur dix : entre 9 et 11 % sur vingt mille identifiants', part >= 0.09 && part <= 0.11, `part ${part}`);
  egal('I4 stable et sur : la meme fiche, la meme reponse ; sans identifiant, jamais du temoin', [true, true, false, false, false],
    [t.estDuTemoin('c2'), t.estDuTemoin('c2'), t.estDuTemoin('c1'), t.estDuTemoin(''), t.estDuTemoin(undefined)]);
  egal('I5 une sur dix, sous un sel a elle', [10, 'mnd-temoin-des-relances'], [t.PART_DU_TEMOIN, t.SEL_DU_TEMOIN]);
  egal('I6 les genres tus sont les relances de Perle, ni plus ni moins', [...g.RELANCES].sort(), [...t.GENRES_DU_TEMOIN].sort());
  egal('I7 une ligne de Perle qui relancerait une temoin ; pas un garder, pas une autre voix, pas une relancee', [true, true, false, false, false, false],
    [t.estUneRelanceDuTemoin({ type: 'gerard', genre: 'retard', clientId: 'c2' }), t.estUneRelanceDuTemoin({ type: 'gerard', genre: 'creux', clientId: 'c4' }),
      t.estUneRelanceDuTemoin({ type: 'gerard', genre: 'garder', clientId: 'c2' }), t.estUneRelanceDuTemoin({ type: 'gerard', genre: 'envie', clientId: 'c2' }),
      t.estUneRelanceDuTemoin({ type: 'campagne', genre: 'retard', clientId: 'c2' }), t.estUneRelanceDuTemoin({ type: 'gerard', genre: 'retard', clientId: 'c1' })]);
  const ec = t.ligneEcarteeDuTemoin('2026-12-03T09:00:00.000Z');
  egal('I8 la ligne tue dit « ecarte » et sa raison comme la Maison qui se tait (le Trone la montre telle quelle)', ['écarté', true, true],
    [ec.statut, String(ec.detail).startsWith('la Maison ne lui écrit pas : groupe témoin'), ec.temoin]);

  /* II. PERLE SE TAIT, POUR LES RELANCES SEULEMENT */
  const A = '2026-10-26';
  const venue = (date, familles = ['resserrage']) => ({ id: `v-${date}`, date, time: '10:00', status: 'honoré', familles, venu: true });
  const fiche = (o = {}) => ({
    id: 'c1', appel: 'Madame K.', soinDit: 'resserrage des racines', accord: true, stop: false, couronne: false, telephone: true, ecartee: false,
    soucis: [], rdvs: [venue(g.plusJours(A, -100)), venue(g.plusJours(A, -30))], traces: [], cadence: { iso: g.plusJours(A, 26), rythmeJours: 56 }, ...o,
  });
  const places = [{ iso: '2026-10-28', heure: '10:00' }, { iso: '2026-10-29', heure: '14:00' }];
  const ctx = (o = {}) => ({ aujourdhui: A, creux: [], remisesRestantes: 8, placesDe: () => places, ...o });
  const creux = { creux: [{ iso: '2026-10-29', poses: 2, ordinaire: 5, manque: 3, remises: 3 }], placesDe: (_id, jour) => (jour ? [{ iso: jour, heure: '11:00' }] : places) };
  const sit = (f, c = ctx()) => g.situationDuJour(f, c)?.genre ?? null;
  const retard = fiche({ rdvs: [venue(g.plusJours(A, -90)), venue(g.plusJours(A, -55))], cadence: { iso: g.plusJours(A, -20), rythmeJours: 35 } });
  const unique = fiche({ rdvs: [venue(g.plusJours(A, -70))], cadence: { iso: g.plusJours(A, -40), rythmeJours: null } });
  const dort = fiche({ rdvs: [venue(g.plusJours(A, -200))], couronne: true });
  const T = (f) => ({ ...f, temoin: true });
  egal('II1 en retard, une seule venue, endormie, jour creux hors du fil : la relancee les recoit, la temoin rien', [['retard', null], ['une-venue', null], ['endormie', null], ['creux', null]],
    [[sit(retard), sit(T(retard))], [sit(unique), sit(T(unique))], [sit(dort), sit(T(dort))], [sit(retard, ctx(creux)), sit(T(retard), ctx(creux))]]);
  egal('II2 dans le fil, le jour creux de la temoin retombe sur son envie', ['creux', 'envie'], [sit(fiche(), ctx(creux)), sit(T(fiche()), ctx(creux))]);
  const rdvDans2 = { id: 'gd', date: g.plusJours(A, 2), time: '10:00', status: 'confirmé', familles: ['resserrage'], venu: false, creeLe: `${g.plusJours(A, -10)}T09:00:00.000Z` };
  const avant = fiche({ rdvs: [venue(g.plusJours(A, -100)), venue(g.plusJours(A, -49))], cadence: { iso: g.plusJours(A, 7), rythmeJours: 56 } });
  egal('II3 tout le reste lui parvient : garder son rendez-vous, sa carte d anniversaire, son envie, tout combiner', ['garder', 'anniversaire', 'envie', 'combiner'],
    [sit(T(fiche({ rdvs: [venue(g.plusJours(A, -40)), rdvDans2] }))), sit(T(fiche({ birthday: '1990-10-26' }))), sit(T(fiche())), sit(T(avant))]);
  const plan = g.planDuJour([retard, { ...T(retard), id: 'c2' }, { ...T(fiche({ rdvs: [venue(g.plusJours(A, -40)), rdvDans2] })), id: 'c4' }], ctx());
  egal('II4 le plan du jour : la relancee et le garder de la temoin, jamais sa relance', [['c4', 'garder'], ['c1', 'retard']], plan.map((s) => [s.clientId, s.genre]));

  /* III. LA LECTURE POSE LE TIRAGE */
  const tete = (id) => ({ id, branchId: 'b', name: `${id.toUpperCase()} X.`, phone: '+229 01 51 00 00 11', nouvelles: { oui: true, le: '2026-01-01', par: 'comptoir' }, segments: [] });
  const lu = lec.lisLAssistant({
    aujourdhui: A, maintenantMs: Date.parse('2026-10-26T09:00:00Z'), branche: { id: 'b', seats: 2 },
    clients: [tete('c1'), tete('c2')], rdvs: [], prestations: new Map(), signalements: [], abonnes: new Set(), envois: [], messages: [], pieces: [], blocages: [],
    familles: [], cartes: [], codes: [], reglagesGerard: { mode: 'ouvert' }, ouverture: () => ({ closed: false, openMin: 540, closeMin: 1140 }),
  });
  egal('III1 la lecture de Perle pose le tirage sur la fiche, et rien sur les autres', [undefined, true], lu.fiches.map((f) => f.temoin));

  /* IV. LE JOUR OU LA RELANCE SERAIT PARTIE, NOTE POUR LES DEUX GROUPES */
  const reglages = { mode: 'ouvert', approuves: ['assistant_maison_place', 'assistant_maison_endormie'] };
  const dues = t.eligiblesDuJour([retard, { ...T(retard), id: 'c2' }, { ...T(unique), id: 'c4', accord: false }, { ...dort, id: 'c5' }, { ...fiche(), id: 'c6' }], ctx(), reglages);
  egal('IV1 les dues du jour, des deux groupes, calculees pareil ; la voie de la relancee ; rien pour une cliente dans son fil',
    [['c1', false, 'retard', 'meta'], ['c2', true, 'retard', 'meta'], ['c4', true, 'une-venue', 'main'], ['c5', false, 'endormie', 'couronne']],
    dues.map((x) => [x.c, x.t, x.m, x.v]));
  egal('IV2 un jour creux dans le fil n est pas une relance de retour ; hors du fil, il vaut « en retard »', [null, 'retard'],
    [t.motifDeLaRelance(fiche(), A, 'creux'), t.motifDeLaRelance(retard, A, 'creux')]);
  const D = '2026-09-01';
  const du = (c, le, m = 'retard', tm = false) => ({ c, t: tm, m, g: m, le, v: 'main' });
  const ajoute = (doc, le, liste) => t.ajouteLesEligibles(doc, 'b', le, liste);
  let doc = ajoute({ branches: {} }, D, [du('a', D)]);
  const deuxFois = ajoute(doc, D, [du('a', D)]);
  egal('IV3 noter : le premier jour pose « depuis », le meme jour deux fois ne double rien', [D, [D], 1, 1], [doc.depuis, doc.branches.b.jours, doc.branches.b.eligibles.length, deuxFois.branches.b.eligibles.length]);
  const j27 = g.plusJours(D, 27); const j28 = g.plusJours(D, 28);
  egal('IV4 une cliente n est notee qu une fois par relance : pas avant quatre semaines ; « depuis » reste le premier jour', [1, 2, D, [D, j28]],
    [ajoute(doc, j27, [du('a', j27)]).branches.b.eligibles.length, ajoute(doc, j28, [du('a', j28)]).branches.b.eligibles.length,
      ajoute(doc, j28, [du('a', j28)]).depuis, ajoute(doc, j28, [du('a', j28)]).branches.b.jours]);
  const F = '2026-11-10';
  const docF = ajoute({ branches: {} }, F, [du('a', F)]);
  egal('IV5 en saison des fetes, deux semaines', [1, 2], [ajoute(docF, g.plusJours(F, 13), [du('a', g.plusJours(F, 13))]).branches.b.eligibles.length, ajoute(docF, g.plusJours(F, 14), [du('a', g.plusJours(F, 14))]).branches.b.eligibles.length]);
  let dd = ajoute({ branches: {} }, D, [du('z', D, 'endormie')]);
  const a28 = ajoute(dd, g.plusJours(D, 28), [du('z', g.plusJours(D, 28), 'endormie')]).branches.b.eligibles.length;
  for (const k of [42, 84, 126]) dd = ajoute(dd, g.plusJours(D, k), [du('z', g.plusJours(D, k), 'endormie')]);
  egal('IV6 une endormie : six semaines d ecart, trois fois au plus', [1, 3], [a28, dd.branches.b.eligibles.length]);
  egal('IV7 le document se lit sans confiance : une ligne abimee tombe, un jour faux aussi', { depuis: D, branches: { b: { jours: [D], eligibles: [{ c: 'a', t: true, m: 'retard', g: 'retard', le: D, v: 'main' }] } } },
    t.documentDuTemoinLu({ depuis: D, branches: { b: { jours: [D, 'hier'], eligibles: [{ c: 'a', t: true, m: 'retard', g: 'retard', le: D, v: 'x' }, { c: 'b', m: 'envie', g: 'envie', le: D }, { c: '', m: 'retard', g: 'retard', le: D }, null] }, x: null } }));
  egal('IV8 rien de lisible : un document vide', { branches: {} }, t.documentDuTemoinLu('n importe quoi'));

  /* V. LES DIX DU LUNDI */
  const AD = '2026-11-26';
  const venueD = (date, id) => ({ id, date, time: '10:00', status: 'honoré', familles: ['resserrage'], venu: true });
  const ficheD = (id, o = {}) => ({
    id, appel: 'Mme A.', soinDit: 'resserrage des racines', accord: false, stop: false, couronne: false, telephone: true, ecartee: false, soucis: [], traces: [],
    rdvs: [venueD(g.plusJours(AD, -122), `${id}-0`), venueD(g.plusJours(AD, -80), `${id}-1`)], cadence: { iso: g.plusJours(AD, -38), rythmeJours: 42 }, ...o,
  });
  const cands = Array.from({ length: 12 }, (_, i) => ({ fiche: ficheD(`k${i}`, i === 2 ? { temoin: true } : {}), marques: {}, apporteXof: 100000 - i * 1000 }));
  const choix = dix.choisisLesDix(cands, { aujourdhui: AD });
  egal('V1 la temoin n entre pas : la onzieme prend sa place (et le dit), la temoin est gardee a part, comptee dehors, hors du vivier',
    [['k0', 'k1', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10'], ['k10'], ['k2'], 1, 1, 11],
    [choix.lignes.map((l) => l.clientId), choix.lignes.filter((l) => l.remplacante).map((l) => l.clientId), choix.temoins.map((l) => l.clientId), choix.hors.temoin, choix.hors['hors-des-dix'], choix.vivier]);
  const sans = dix.choisisLesDix(cands.map((c) => ({ ...c, fiche: { ...c.fiche, temoin: undefined } })), { aujourdhui: AD });
  egal('V2 sans temoin dans les dix, rien ne change : ni remplacante, ni temoin', [10, 0, [], undefined], [sans.lignes.length, sans.lignes.filter((l) => l.remplacante).length, sans.temoins, sans.hors.temoin]);
  const ligneT = { clientId: 'k2', motif: 'retard', derniereVenue: g.plusJours(AD, -80), venues: 2, apporteXof: 98000 };
  const etat = dix.etatDeLaLigne(ligneT, ficheD('k2', { temoin: true }), { aujourdhui: AD, placesDe: () => [] });
  egal('V3 une ligne figee avant le tirage se tait, raison « temoin », et aucun message ne se prepare', ['tue', 'temoin', true, null],
    [etat.etat, etat.raison, /^Groupe témoin/.test(etat.dit ?? ''), dix.situationDuLundi(ficheD('k2', { temoin: true }), 'retard', { aujourdhui: AD, placesDe: () => [] })]);
  const lu2 = dix.documentDuLundiLu({ listes: {
    'b|2026-W49': { branchId: 'b', semaine: '2026-W49', lundi: '2026-11-30', figeeLe: '2026-11-30T08:00:00.000Z', lignes: [{ ...ligneT, clientId: 'k10', remplacante: true }], vivier: 1, hors: {}, avecTemoin: true, temoins: [{ ...ligneT, geste: { quoi: 'envoye', le: '2026-11-30T09:00:00Z', par: 'x', canal: 'whatsapp', envoiId: 'e' } }] },
    'b|2026-W48': { branchId: 'b', semaine: '2026-W48', lundi: '2026-11-23', figeeLe: '2026-11-23T08:00:00.000Z', lignes: [ligneT], vivier: 1, hors: {}, temoins: [ligneT] },
  } });
  egal('V4 le document garde le tirage d une liste (la remplacante, la temoin sans geste) ; une liste d avant n en a pas', [true, true, 'k2', false, false, 0],
    [lu2.listes['b|2026-W49'].avecTemoin, lu2.listes['b|2026-W49'].lignes[0].remplacante, lu2.listes['b|2026-W49'].temoins[0].clientId, 'geste' in lu2.listes['b|2026-W49'].temoins[0],
      lu2.listes['b|2026-W48'].avecTemoin === true, (lu2.listes['b|2026-W48'].temoins ?? []).length]);

  /* VI. LA MESURE */
  const [wl, wh] = e.wilson(5, 10);
  vrai('VI1 l intervalle de Wilson (5 sur 10 : 0,237 a 0,763)', Math.abs(wl - 0.2366) < 0.001 && Math.abs(wh - 0.7634) < 0.001, `${wl} ${wh}`);
  const nc = e.ecartDesTaux(56, 70, 48, 80);
  vrai('VI2 l ecart de Newcombe (56/70 contre 48/80 : 0,200, de 0,052 a 0,334, l exemple de 1998)', Math.abs(nc.d - 0.2) < 1e-9 && Math.abs(nc.bas - 0.0524) < 0.001 && Math.abs(nc.haut - 0.3339) < 0.001, JSON.stringify(nc));
  const W = e.ecartDesMoyennes([10, 20, 30], [0, 0, 0]);
  vrai('VI3 l ecart des francs (Welch), et rien sous deux valeurs', W !== null && Math.abs(W.d - 20) < 1e-9 && W.bas < 20 && W.haut > 20 && e.ecartDesMoyennes([1], [1, 2]) === null, JSON.stringify(W));

  const AJ = '2026-12-31';
  const rdv = (id, clientId, creeLe, date, status, regleXof = 0) => ({ id, clientId, creeLe, date, status, regleXof });
  const docM = { depuis: '2026-12-01', branches: { b: { jours: ['2026-12-01', '2026-12-02', '2026-12-25'], eligibles: [
    du('r1', '2026-12-01'), du('r2', '2026-12-01'), du('r3', '2026-12-25'), du('r4', '2026-12-01'),
    du('t1', '2026-12-01', 'retard', true), du('t2', '2026-12-02', 'retard', true), du('t3', '2026-12-02', 'retard', true), du('e1', '2026-12-01'),
  ] } } };
  const rdvsM = [
    rdv('x1', 'r1', '2026-12-05T10:00:00.000Z', '2026-12-10', 'honoré', 20000),
    rdv('x2', 'r2', '2026-12-20T10:00:00.000Z', '2026-12-22', 'honoré', 30000),
    rdv('x4', 'r4', '2026-12-10T10:00:00.000Z', '2027-01-05', 'confirmé'),
    rdv('y1', 't1', '2026-12-03T10:00:00.000Z', '2026-12-09', 'honoré', 15000),
    rdv('z1', 'e1', '2026-12-02T10:00:00.000Z', '2026-12-04', 'honoré', 99000),
  ];
  const envoisM = [
    { type: 'gerard', clientId: 'r1', genre: 'retard', statut: 'à-la-main', deposeLe: '2026-12-01T10:00:00.000Z' },
    { type: 'gerard', clientId: 'r2', genre: 'retard', statut: 'écarté', deposeLe: '2026-12-01T10:00:00.000Z' },
    { type: 'gerard', clientId: 't3', genre: 'retard', statut: 'envoyé', deposeLe: '2026-12-03T10:00:00.000Z' },
  ];
  const p = e.vraiEffetDePerle({ doc: docM, branchId: 'b', rdvs: rdvsM, envois: envoisM, aujourdhui: AJ, exclues: new Set(['e1']) });
  egal('VI4 Perle : pris sous quatorze jours et honore ; une fenetre ouverte ou un rendez-vous qui attend sa date reste « en cours » ; l essai ne compte pas',
    [[4, 2, 2, 1, 20000, 1], [3, 3, 0, 1, 15000, 1], 'trop-tot', 27, '2026-12-01', 3],
    [[p.relancees.dues, p.relancees.closes, p.relancees.enCours, p.relancees.revenues, p.relancees.francs, p.relancees.recues],
      [p.temoin.dues, p.temoin.closes, p.temoin.enCours, p.temoin.revenues, p.temoin.francs, p.temoin.recues], p.etat, p.manque, p.depuis, p.joursNotes]);
  const groupeDe = (n, revenues, temoin, pre) => Array.from({ length: n }, (_, i) => ({ e: du(`${pre}${i}`, '2026-11-01', 'retard', temoin), r: i < revenues ? rdv(`${pre}r${i}`, `${pre}${i}`, '2026-11-03T10:00:00.000Z', '2026-11-05', 'honoré', 10000) : null }));
  const scene = (gr, gt) => {
    const tout = [...gr, ...gt];
    return e.vraiEffetDePerle({ doc: { depuis: '2026-11-01', branches: { b: { jours: ['2026-11-01'], eligibles: tout.map((x) => x.e) } } }, branchId: 'b', rdvs: tout.flatMap((x) => (x.r ? [x.r] : [])), envois: [], aujourdhui: AJ });
  };
  const net = scene(groupeDe(40, 20, false, 'a'), groupeDe(40, 4, true, 'b'));
  const egaux = scene(groupeDe(40, 10, false, 'a'), groupeDe(40, 10, true, 'b'));
  const contre = scene(groupeDe(40, 2, false, 'a'), groupeDe(40, 20, true, 'b'));
  const juste = scene(groupeDe(40, 20, false, 'a'), groupeDe(29, 2, true, 'b'));
  egal('VI5 le verdict : net quand l intervalle a 95 % ne passe pas par zero, jamais avant trente temoins aux fenetres closes',
    ['net-positif', 40, 'pas-net', 'net-negatif', 'trop-tot', 1],
    [net.etat, net.ecart?.points, egaux.etat, contre.etat, juste.etat, juste.manque]);
  egal('VI6 l ecart regle par cliente : la difference des moyennes, avec son intervalle', [4000, true], [net.ecart?.francsParCliente, (net.ecart?.francsBas ?? 0) > 0]);
  const listeM = (o) => ({ branchId: 'b', semaine: '2026-W40', lundi: '2026-09-28', figeeLe: '2026-09-28T08:00:00.000Z', vivier: 2, hors: {}, ...o });
  const ld = (clientId, o = {}) => ({ clientId, motif: 'retard', derniereVenue: '2026-07-01', venues: 2, apporteXof: 1000, ...o });
  const d10 = e.vraiEffetDesDix({
    listes: [
      listeM({ avecTemoin: true, lignes: [ld('m1', { geste: { quoi: 'envoye', le: '2026-09-28T10:00:00Z', par: 'x', canal: 'whatsapp', envoiId: 'e' } }), ld('m2', { remplacante: true }), ld('m3')], temoins: [ld('n1')] }),
      listeM({ semaine: '2026-W39', lignes: [ld('o1')], temoins: [ld('o2')] }),
    ],
    branchId: 'b', aujourdhui: AJ,
    rdvs: [rdv('q1', 'm1', '2026-10-02T10:00:00.000Z', '2026-10-20', 'honoré', 25000), rdv('q2', 'n1', '2026-11-01T10:00:00.000Z', '2026-12-20', 'honoré', 9000), rdv('q3', 'm3', '2026-09-20T10:00:00.000Z', '2026-10-01', 'honoré', 5000)],
  });
  egal('VI7 les dix : depuis le lundi fige, soixante jours ; la remplacante et les listes d avant le tirage ne comptent pas ; « contactees »',
    [1, [2, 1, 25000, 1], [1, 0]], [d10.listes, [d10.relancees.closes, d10.relancees.revenues, d10.relancees.francs, d10.relancees.recues], [d10.temoin.closes, d10.temoin.revenues]]);
  const phrases = [net, egaux, contre, juste, p, e.vraiEffetDePerle({ doc: { branches: {} }, branchId: 'b', rdvs: [], envois: [], aujourdhui: AJ })].map((v) => v.dit);
  egal('VI8 la phrase : une forme fixe par etat, sans tiret cadratin ni point d exclamation, rien avant le debut', [false, 'pas-commence'],
    [phrases.some((x) => /—|!/.test(x) || !x), e.vraiEffetDePerle({ doc: { branches: {} }, branchId: 'b', rdvs: [], envois: [], aujourdhui: AJ }).etat]);
  return out;
}

/* ── LES PANNES DES REGLES, injectees en memoire ── */
const PANNES = [
  { nom: 'Perle relance la temoin', fichier: GP, r: [['    if (f.temoin && RELANCES.includes(genre)) return null;\n', '']] },
  { nom: 'Perle tait aussi garder et la carte', fichier: GP, r: [['    if (f.temoin && RELANCES.includes(genre)) return null;', "    if (f.temoin) return null;"]] },
  { nom: 'la lecture ne pose pas le tirage', fichier: LECTURE, r: [['...(estDuTemoin(c.id) ? { temoin: true } : {}),', '']] },
  { nom: 'une constante du md5 fausse', fichier: GT, r: [['let d = 0x10325476;', 'let d = 0x10325477;']] },
  { nom: 'le md5 oublie la longueur', fichier: GT, r: [['  mots[mots.length - 2] = (n * 8) >>> 0;\n', '']] },
  { nom: 'une sur cinq', fichier: GT, r: [['const PART_DU_TEMOIN = 10;', 'const PART_DU_TEMOIN = 5;']] },
  { nom: 'un autre sel', fichier: GT, r: [["const SEL_DU_TEMOIN = 'mnd-temoin-des-relances';", "const SEL_DU_TEMOIN = 'mnd-temoin';"]] },
  { nom: 'le jour creux oublie', fichier: GT, r: [["const GENRES_DU_TEMOIN: readonly string[] = ['retard', 'une-venue', 'endormie', 'creux'];", "const GENRES_DU_TEMOIN: readonly string[] = ['retard', 'une-venue', 'endormie'];"]] },
  { nom: 'la temoin jamais due (son plan n est pas refait)', fichier: GT, r: [['situationDuJour(f.temoin ? { ...f, temoin: false } : f, ctx)', 'situationDuJour(f, ctx)']] },
  { nom: 'le jour creux du fil compte comme relance', fichier: GT, r: [["return dansLeFil ? null : 'retard';", "return 'retard';"]] },
  { nom: 'notee tous les jours', fichier: GT, r: [['ecartJours(derniere, jour) < intervalleDesRelances(jour)', 'ecartJours(derniere, jour) < 1']] },
  { nom: 'une endormie sans plafond', fichier: GT, r: [['      if (endormies.length >= ENDORMIE_FOIS_MAX) continue;\n', '']] },
  { nom: 'depuis suit le dernier jour', fichier: GT, r: [['depuis: doc.depuis && doc.depuis <= jour ? doc.depuis : jour', 'depuis: jour']] },
  { nom: 'la temoin entre dans les dix', fichier: DIX, r: [['const sansLeTemoin = dans.filter((r) => !r.temoin);', 'const sansLeTemoin = dans;']] },
  { nom: 'la remplacante ne le dit pas', fichier: DIX, r: [['...(brutes.includes(r) ? {} : { remplacante: true })', '']] },
  { nom: 'la ligne figee de la temoin part quand meme', fichier: DIX, r: [["  if (f.temoin) return { etat: 'tue', raison: 'temoin',", "  if (false) return { etat: 'tue', raison: 'temoin',"]] },
  { nom: 'le document perd le tirage', fichier: DIX, r: [['...(x.avecTemoin === true ? { avecTemoin: true, temoins: temoins.slice(0, DIX) } : {}),', '']] },
  { nom: 'trente jours au lieu de quatorze', fichier: EFFET, r: [['export const FENETRE_DE_PERLE_JOURS = JOURS_DE_REPONSE;', 'export const FENETRE_DE_PERLE_JOURS = 30;']] },
  { nom: 'un rendez-vous qui attend sa date ferme la fenetre', fichier: EFFET, r: [['close: aujourdhui > dernierJour && !attend,', 'close: aujourdhui > dernierJour,']] },
  { nom: 'conclure a trois temoins', fichier: EFFET, r: [['export const FENETRES_POUR_CONCLURE = 30;', 'export const FENETRES_POUR_CONCLURE = 3;']] },
  { nom: 'l intervalle de Newcombe retourne', fichier: EFFET, r: [['bas: d - Math.sqrt((p1 - l1) ** 2 + (u2 - p2) ** 2)', 'bas: d - Math.sqrt((u1 - p1) ** 2 + (p2 - l2) ** 2)']] },
  { nom: 'la remplacante mesuree', fichier: EFFET, r: [['if (x.remplacante || o.exclues?.has(x.clientId)) continue;', 'if (o.exclues?.has(x.clientId)) continue;']] },
  { nom: 'les listes d avant le tirage mesurees', fichier: EFFET, r: [['if (l.branchId !== o.branchId || !l.avecTemoin || !l.figeeLe) continue;', 'if (l.branchId !== o.branchId || !l.figeeLe) continue;']] },
  { nom: 'les fiches d essai mesurees', fichier: EFFET, r: [['    if (o.exclues?.has(e.c)) continue;\n', '']] },
];

/* ── LES FILS (texte) ── */
const fonctions = path.join(racine, 'supabase/functions');
const copies = Object.fromEntries(readdirSync(fonctions).filter((n) => existsSync(path.join(fonctions, n, 'index.ts')))
  .map((n) => [n, lis(`supabase/functions/${n}/index.ts`)]).filter(([, s]) => s.includes('/* ⟨groupe-temoin⟩ */')));
const sources = {
  gt: lis(GT), gp: lis(GP), effet: lis(EFFET), lecture: lis(LECTURE),
  serveur: lis('scripts/serveur/assistant-maison.ts'),
  regroupe: lis(FONCTION_DE_PERLE), attendu: (await fichierAttendu()).replace(/\r\n/g, '\n'),
  trone: lis('src/shared/groupe-temoin.ts'), donnees: lis('src/apps/trone/routes/clients/gerard-donnees.ts'),
  dix: lis('src/apps/trone/routes/clients/LesDixDuLundi.tsx'), rapporte: lis('src/apps/trone/routes/clients/CeQueCaRapporte.tsx'),
  effetEcran: lis('src/apps/trone/routes/clients/LeVraiEffet.tsx'), css: lis('src/apps/trone/routes/clients/le-vrai-effet.css'),
  gerard: lis('src/apps/trone/routes/clients/Gerard.tsx'), copies,
};
const bloc = (s) => s.split('/* ⟨groupe-temoin⟩ */')[1]?.split('/* ⟨/groupe-temoin⟩ */')[0] ?? '';
const remplace = (t, avant, apres) => { if (!t.includes(avant)) throw new Error(`casse introuvable : ${avant.slice(0, 70)}`); return t.replace(avant, () => apres); };
const controles = [
  {
    dit: 'la regle se recopie entre ses marqueurs : toute fonction qui la porte la porte mot pour mot',
    ok: (s) => bloc(s.gt).length > 2000 && Object.values(s.copies).every((c) => bloc(c) === bloc(s.gt)),
    casse: (s) => ({ ...s, copies: { ...s.copies, 'une-fonction': `/* ⟨groupe-temoin⟩ */${bloc(s.gt).replace('PART_DU_TEMOIN = 10', 'PART_DU_TEMOIN = 9')}/* ⟨/groupe-temoin⟩ */` } }),
  },
  {
    dit: 'la base refait le tirage a l identique : la formule SQL du commentaire porte le sel et la part du code',
    ok: (s) => s.gt.includes("('x' || substr(md5('mnd-temoin-des-relances:' || id), 1, 8))::bit(32)::bigint % 10 = 0")
      && s.gt.includes("const SEL_DU_TEMOIN = 'mnd-temoin-des-relances';") && s.gt.includes('const PART_DU_TEMOIN = 10;'),
    casse: (s) => ({ ...s, gt: remplace(s.gt, "const SEL_DU_TEMOIN = 'mnd-temoin-des-relances';", "const SEL_DU_TEMOIN = 'mnd-temoin';") }),
  },
  {
    dit: 'les regles sont pures : ni magasin, ni reseau, ni horloge, ni React',
    ok: (s) => [s.gt, s.effet].every((x) => !/from '\.\/(store|sync|supabase|settings)'|from 'react'|Date\.now\(|new Date\(\)/.test(x)),
    casse: (s) => ({ ...s, effet: `${s.effet}\nexport const maintenant = () => Date.now();\n` }),
  },
  {
    dit: 'Perle se tait dans `fait`, apres « eteinte » et « jamais pour elle », avant le canal : pour toutes ses portes',
    ok: (s) => /const fait =\(genre[^]*?if \(ctx\.eteintes\?\.includes\(genre\) \|\| f\.jamais\?\.includes\(genre\)\) return null;\n[^]*?if \(f\.temoin && RELANCES\.includes\(genre\)\) return null;\n\s*const canal = canalDe\(f, genre\);/.test(s.gp),
    casse: (s) => ({ ...s, gp: remplace(s.gp, 'if (f.temoin && RELANCES.includes(genre)) return null;', '') }),
  },
  {
    dit: 'la fonction serveur assistant-maison : le plan sans la temoin, les dues des deux groupes notees, sa version, et le fichier regroupe a jour',
    ok: (s) => s.serveur.includes('dues.set(b.id, eligiblesDuJour(cerveau.fiches, cerveau.ctx, rg));') && s.serveur.includes('const temoin = await noteLesDues(sb, aujourdhui, dues);')
      && s.serveur.indexOf('dues.set(b.id,') < s.serveur.indexOf('if (neuves.length === 0) continue;')
      /* Sa version : 2026-12-01-b (le groupe témoin) ou une suivante (2026-12-15-a, refaite le 15 décembre 2026) ; le regroupé dit la même. */
      && (/const VERSION = '(\d{4}-\d{2}-\d{2}-[a-z])';/.exec(s.serveur)?.[1] ?? '') >= '2026-12-01-b' && /\/\* 2026-12-01-b : le groupe témoin \(audit B12/.test(s.serveur)
      && s.regroupe === s.attendu && s.regroupe.includes('var SEL_DU_TEMOIN = "mnd-temoin-des-relances";') && s.regroupe.includes(`var VERSION = "${/const VERSION = '([^']+)';/.exec(s.serveur)?.[1]}";`),
    casse: (s) => ({ ...s, regroupe: remplace(s.regroupe, `var VERSION = "${/const VERSION = '([^']+)';/.exec(s.serveur)?.[1]}";`, 'var VERSION = "2026-12-01-a";') }),
  },
  {
    dit: 'une panne du document ne refait pas le passage : elle va au journal, les lignes deposees restent',
    ok: (s) => /const temoin = await noteLesDues\(sb, aujourdhui, dues\);\n\s*if \(temoin\) console\.error\('assistant-maison: groupe témoin', temoin\);\n\s*return \{ deposees, plan, erreurs \};/.test(s.serveur),
    casse: (s) => ({ ...s, serveur: remplace(s.serveur, "if (temoin) console.error('assistant-maison: groupe témoin', temoin);", 'if (temoin) erreurs.push(temoin);') }),
  },
  {
    dit: 'le passage de secours du Trone note les dues comme le serveur, au jour du salon, sans magasin',
    ok: (s) => s.donnees.includes('void noteLesDuesDuJour(cerveau, branch.id, brut);')
      && s.donnees.indexOf('void noteLesDuesDuJour(') > s.donnees.indexOf('const lignes = lignesDuPassage(')
      && s.trone.includes("if (!sb || jour !== momentDuSalon().jour) return false;") && s.trone.includes('ajouteLesEligibles(documentDuTemoinLu(data?.data ?? null), branchId, jour, dues)')
      && !/createStore|useStore/.test(s.trone),
    casse: (s) => ({ ...s, trone: remplace(s.trone, "if (!sb || jour !== momentDuSalon().jour) return false;", 'if (!sb) return false;') }),
  },
  {
    dit: 'Les dix du lundi : la liste se fige sous le tirage, et la ligne de la temoin dit « Groupe temoin »',
    ok: (s) => s.dix.includes('avecTemoin: true, temoins: choix.temoins,') && s.dix.includes("if (e.etat === 'tue') return e.raison === 'temoin' ? TEMOIN_DIT : 'En attente';"),
    casse: (s) => ({ ...s, dix: remplace(s.dix, 'avecTemoin: true, temoins: choix.temoins,', '') }),
  },
  {
    dit: '« Ce que ca rapporte » : le vrai effet, a la direction seule ; les chiffres d avant s appellent « venues apres un message »',
    ok: (s) => s.rapporte.includes('{direction && <LeVraiEffet appts={appts} clients={clients} envois={envoisIci} aujourdhui={aujourdhui} />}')
      && !/venues? gagnée/.test(s.rapporte.replace(/\/\*[^]*?\*\//g, '')) && s.rapporte.includes('venue{t.venuesGagnees > 1 ? \'s\' : \'\'} après un message'),
    casse: (s) => ({ ...s, rapporte: remplace(s.rapporte, '{direction && <LeVraiEffet', '{<LeVraiEffet') }),
  },
  {
    dit: 'l ecran du vrai effet : les montants par fmtMoney, des barres SVG faites main, la marque (rayons 2 a 4, ni obsidienne, ni point d exclamation)',
    ok: (s) => (s.effetEcran.match(/fmtMoney\(/g) ?? []).length >= 4 && !/toLocaleString\(|francsDits/.test(s.effetEcran)
      && s.effetEcran.includes('<svg viewBox=') && !/from '(recharts|chart\.js|d3|victory|nivo)/.test(s.effetEcran)
      && [...s.css.matchAll(/border-radius:\s*(\d+)px/g)].every((m) => Number(m[1]) >= 2 && Number(m[1]) <= 4)
      && [...s.effetEcran.matchAll(/rx=\{(\d+)\}/g)].every((m) => Number(m[1]) >= 2 && Number(m[1]) <= 4)
      && !/obsidi/i.test(s.css + s.effetEcran) && !/[a-zé’]\s?!\s*['`<]/i.test(s.effetEcran) && s.effetEcran.includes('CLE_DU_TEMOIN'),
    casse: (s) => ({ ...s, effetEcran: remplace(s.effetEcran, 'fmtMoney(r.francsParCliente, currency)', "`${r.francsParCliente.toLocaleString('fr-FR')} F`") }),
  },
  {
    dit: 'Aujourd hui le dit d un mot, sans nom ; la barre ne grandit pas (sept vues, « Resultats » garde sa place)',
    ok: (s) => s.gerard.includes('const temoinsDuJour = useMemo(() => eligiblesDuJour(fiches.filter((f) => f.temoin), ctx, reglages).length, [fiches, ctx, reglages]);')
      && s.gerard.includes('{temoinsDuJour > 0 && <p className="trc-ger__doux">{`${TEMOIN_DIT} : ${temoinsDuJour} relance')
      && (s.gerard.split('const VUES: readonly { cle: Vue; titre: string }[] = [')[1]?.split('];')[0].match(/\{ cle: '/g) ?? []).length === 7
      && s.gerard.includes("{ cle: 'rapporte', titre: 'Résultats' },"),
    casse: (s) => ({ ...s, gerard: remplace(s.gerard, "  { cle: 'rapporte', titre: 'Résultats' },", "  { cle: 'rapporte', titre: 'Résultats' },\n  { cle: 'temoin', titre: 'Témoin' },") }),
  },
];

try {
  if (!prouve) {
    const t = await charge(null);
    for (const [nom, ok, detail] of epreuves(t)) dit(nom, ok, detail);
    for (const c of controles) dit(c.dit, c.ok(sources));
  } else {
    const net = await charge(null);
    const sains = epreuves(net).filter(([, ok]) => !ok);
    dit('prouve : les regles saines passent', sains.length === 0, sains.map(([n]) => n).join(' ; '));
    for (const p of PANNES) {
      const t = await charge(p);
      /* Une panne qui fait tomber une epreuve (une exception) crie aussi. */
      let crie;
      try { crie = epreuves(t).filter(([, ok]) => !ok).map(([n]) => n); } catch (err) { crie = [`exception : ${String(err?.message ?? err).slice(0, 80)}`]; }
      dit(`prouve : ${p.nom}`, crie.length > 0, 'la panne passe inapercue');
    }
    for (const c of controles) {
      const ok = c.ok(sources);
      const vu = !c.ok(c.casse(sources));
      dit(`prouve : ${c.dit}`, ok && vu, ok ? 'la panne passe inapercue' : 'le controle echoue deja sans panne');
    }
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}

console.log(`\n${echecs ? `${echecs} ECHEC(S)` : 'TOUT EST VERT'}${prouve ? ' (preuve)' : ''}`);
process.exit(echecs ? 1 : 0);
