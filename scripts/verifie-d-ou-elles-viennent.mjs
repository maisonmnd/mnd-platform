import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* D OU ELLES VIENNENT, EPROUVE (1er decembre 2026).

   Audit du Trone, point B5, valide par Yeman : la carte des canaux (la
   reponse a « Comment nous avez-vous connus ? », les premieres venues, les
   francs encaisses a 90 jours), le rendement des offres et des codes quelle
   que soit la porte, la marque de source des QR, et la question d un toucher
   au comptoir.

   Trois parties :
     1. les regles (src/shared/d-ou-elles-viennent-pur.ts, connue-par-pur.ts,
        compteur-des-remises-pur.ts), rejouees sur des cas inventes (des
        identifiants, jamais un nom) ;
     2. le chemin de la marque : le QR la pose, le site et Ma Couronne la
        gardent, la demande et la fiche la portent ;
     3. les ecrans : l onglet des Clientes a la direction seule, la page, la
        cliente de passage.

   `--prouve` casse chaque regle (dans le source, recompile en memoire) et
   chaque cablage (en memoire) et attend que son controle la voie. Rien n est
   ecrit dans le depot. */

const racine = path.resolve(import.meta.dirname, '..');
const lis = (f) => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
const prouve = process.argv.includes('--prouve');
let echecs = 0;
const dit = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok || !detail ? '' : `\n       ${detail}`}`);
};

const DOV = 'src/shared/d-ou-elles-viennent-pur.ts';
const CPP = 'src/shared/connue-par-pur.ts';
const CPT = 'src/shared/compteur-des-remises-pur.ts';
const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-d-ou-elles-viennent-'));
let numero = 0;
/* Le compteur lit agenda.ts et promos.ts, qui portent le magasin local : le
   paquet recoit le decor minimal des autres bancs. */
const DECOR = `const __m = new Map();
globalThis.localStorage = globalThis.localStorage ?? { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = globalThis.document ?? { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

/** Un module, compile depuis son texte (casse ou non), les autres fichiers remplaces par leur texte casse s il y a lieu. */
async function charge(entree, remplacements = {}) {
  const sortie = path.join(dossier, `pur-${numero++}.mjs`);
  await build({
    stdin: { contents: remplacements[entree] ?? lis(entree), resolveDir: path.dirname(path.join(racine, entree)), loader: 'ts', sourcefile: entree },
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', write: true,
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    banner: { js: DECOR },
    plugins: [{
      name: 'remplace',
      setup(b) {
        b.onLoad({ filter: /\.ts$/ }, (args) => {
          const rel = path.relative(racine, args.path).split(path.sep).join('/');
          return rel in remplacements && rel !== entree ? { contents: remplacements[rel], loader: 'ts' } : undefined;
        });
      },
    }],
  });
  return import(pathToFileURL(sortie).href);
}

/* ── 1. LES REGLES ── */
function lesRegles(d, c, k) {
  const res = [];
  const egal = (nom, attendu, obtenu) => res.push({ nom, ok: JSON.stringify(attendu) === JSON.stringify(obtenu), detail: `attendu ${JSON.stringify(attendu)}\n       obtenu  ${JSON.stringify(obtenu)}` });

  /* LA MARQUE */
  egal('la marque du QR : qr-<code>-<lieu>', ['qr-site-affiche', 'qr-couronne-comptoir', 'qr-prochain-couronne-comptoir'],
    [d.marqueDuQr('site', 'affiche'), d.marqueDuQr('couronne', 'comptoir'), d.marqueDuQr('prochain-couronne', 'comptoir')]);
  egal('l adresse marquee garde son chemin, ses parametres et son fragment',
    ['https://exemple.test/?campagne=qr-site-affiche', 'https://exemple.test/couronne/?campagne=qr-prochain-couronne-comptoir#/reserver', 'https://exemple.test/reserver/?besoin=entretien&campagne=qr-site-comptoir'],
    [d.avecLaMarque('https://exemple.test/', 'qr-site-affiche'), d.avecLaMarque('https://exemple.test/couronne/#/reserver', 'qr-prochain-couronne-comptoir'), d.avecLaMarque('https://exemple.test/reserver/?besoin=entretien', 'qr-site-comptoir')]);
  egal('une marque deja posee est remplacee, jamais doublee', 'https://exemple.test/?campagne=qr-site-affiche',
    d.avecLaMarque('https://exemple.test/?campagne=ancienne', 'qr-site-affiche'));
  egal('une adresse illisible ou une marque vide reviennent telles quelles', ['pas une adresse', 'https://exemple.test/'],
    [d.avecLaMarque('pas une adresse', 'qr-site-affiche'), d.avecLaMarque('https://exemple.test/', '  ')]);
  egal('la marque lue : utm_campaign d abord, puis campagne ; propre, sans accent', ['instagram-bio', 'qr-site-affiche', 'noel-2026', ''],
    [d.marqueDeLAdresse('?utm_campaign=Instagram%20Bio&campagne=qr-site-affiche'), d.marqueDeLAdresse('?campagne=qr-site-affiche'), d.marqueDeLAdresse('?campagne=No%C3%ABl%202026'), d.marqueDeLAdresse('?besoin=entretien')]);
  egal('la marque dite', ['QR du site · affiche imprimée', 'QR de Ma Couronne · écran du comptoir', 'QR vitrine', 'instagram-bio'],
    [d.marqueDite('qr-site-affiche').dit, d.marqueDite('qr-couronne-comptoir').dit, d.marqueDite('qr-vitrine').dit, d.marqueDite('Instagram Bio').dit]);
  egal('une marque tient en 80 signes, la mesure de demande-submit', [80, 80], [d.MARQUE_MAX, d.marquePropre('x'.repeat(200)).length]);

  /* LA PORTE DE NAISSANCE */
  egal('la porte de naissance', ['site', 'whatsapp', 'consultation', 'couronne', 'consultation', 'comptoir', 'comptoir'],
    [{ id: 'a', source: 'site' }, { id: 'b', source: 'whatsapp' }, { id: 'c', source: 'consultation' }, { id: 'd', segments: ['Ma Couronne', 'Nouvelle'] },
      { id: 'prospect-x' }, { id: 'e', source: 'maison' }, { id: 'f' }].map(d.porteDeNaissance));

  /* LA QUESTION DU COMPTOIR (connue-par-pur) */
  egal('le canal : sa reponse d abord, le code d une marraine ensuite, rien ne se devine',
    [['instagram', 'reponse'], ['marraine', 'code'], ['google', 'reponse'], ['non-dit', null], ['non-dit', null]],
    [{ connuePar: 'instagram' }, { parraineePar: 'AWA-12' }, { connuePar: 'google', parraineePar: 'AWA-12' }, { connuePar: 'ma cousine' }, { }].map((f) => { const x = c.canalDeLaFiche(f); return [x.canal, x.par]; }));
  const nov = c.nouvellesParCanal([
    { since: '2026-11-02', connuePar: 'instagram' }, { since: '2026-11-03', parraineePar: 'AWA-12' }, { since: '2026-11-04', connuePar: 'tiktok', essai: true },
    { since: '2026-11-05', segments: ['Enfant'] }, { since: '2026-11-06', archived: true, connuePar: 'google' }, { since: '2026-11-07' },
  ], '2026-11');
  egal('nouvellesParCanal : ni essai, ni enfant, ni archivee ; le code d une marraine compte', [1, 1, 0, 1, 3], [nov.instagram, nov.marraine, nov.tiktok, nov['non-dit'], nov.total]);

  /* LA CARTE DES CANAUX */
  const fiches = [
    { id: 'c1', since: '2026-11-02', connuePar: 'instagram' },
    { id: 'c2', since: '2026-10-20', connuePar: 'instagram' },
    { id: 'c3', since: '2026-11-04', source: 'site', campagne: 'qr-site-affiche' },
    { id: 'c4', since: '2026-11-05', segments: ['Ma Couronne', 'Nouvelle'] },
    { id: 'c5', since: '2026-11-06', connuePar: 'google', essai: true },
    { id: 'c6', since: '2025-03-01', connuePar: 'bouche-a-oreille' },
    { id: 'c7', since: '2026-11-10', parraineePar: 'AWA-12' },
    { id: 'c8', since: '2026-10-01' },
  ];
  const rdvs = [
    { clientId: 'c1', date: '2026-11-03', status: 'honoré' },
    { clientId: 'c1', date: '2026-12-20', status: 'honoré' },
    { clientId: 'c1', date: '2027-02-05', status: 'honoré' },
    { clientId: 'c1', date: '2026-11-20', status: 'annulé' },
    { clientId: 'c2', date: '2026-10-30', status: 'confirmé' },
    { clientId: 'c2', date: '2026-11-15', status: 'honoré' },
    { clientId: 'c3', date: '2026-11-12', status: 'honoré' },
    { clientId: 'c4', date: '2026-12-02', status: 'confirmé' },
    { clientId: 'c5', date: '2026-11-08', status: 'honoré' },
    { clientId: 'c6', date: '2025-03-02', status: 'honoré' },
    { clientId: 'c6', date: '2026-11-09', status: 'honoré' },
    { clientId: 'c7', date: '2026-11-11', status: 'honoré' },
    { clientId: 'c8', date: '2026-11-20', status: 'honoré' },
  ];
  const enc = [
    { clientId: 'c1', date: '2026-10-25', amountXof: 5000 },
    { clientId: 'c1', date: '2026-11-03', amountXof: 20000 },
    { clientId: 'c1', date: '2026-12-20', amountXof: 15000 },
    { clientId: 'c1', date: '2027-02-05', amountXof: 99000 },
    { clientId: 'c2', date: '2026-08-01', amountXof: 7000 },
    { clientId: 'c2', date: '2026-11-01', amountXof: 4000 },
    { clientId: 'c2', date: '2026-11-15', amountXof: 30000 },
    { clientId: 'c3', date: '2026-11-12', amountXof: 12000 },
    { clientId: 'c6', date: '2026-11-09', amountXof: 50000 },
    { clientId: 'c7', date: '2026-11-11', amountXof: 8000 },
  ];
  const carte = d.carteDesCanaux({ fiches, rdvs, encaissements: enc, mois: '2026-11', aujourdhui: '2026-12-01' });
  const ligne = (k) => carte.lignes.find((l) => l.canal === k);
  egal('instagram : deux nees, deux premieres venues (c1, c2)', [1, 2], [ligne('instagram').fichesNees, ligne('instagram').premieres]);
  egal('les rituels a 90 jours : honores seulement, dans la fenetre (c1 : 2 ; c2 : 1)', 3, ligne('instagram').venues);
  egal('l encaisse a 90 jours : l acompte d avant la venue compte, rien au dela de 90 jours, rien avant la naissance', 69000, ligne('instagram').encaisseXof);
  egal('une premiere venue d avant ne fait pas une nouvelle (c6, venue en 2025)', 0, ligne('bouche-a-oreille').premieres);
  egal('une fiche d essai ne compte nulle part', [0, 0], [ligne('google').fichesNees, ligne('google').premieres]);
  egal('le code d une marraine range la venue en « Une marraine », par code', [1, 1, 8000], [ligne('marraine').premieres, ligne('marraine').parCode, ligne('marraine').encaisseXof]);
  egal('non renseigne : deux nees (site, Ma Couronne), deux venues (c3, et c8 nee en octobre)', [2, 2, 12000], [ligne('non-dit').fichesNees, ligne('non-dit').premieres, ligne('non-dit').encaisseXof]);
  egal('la porte de naissance du manque, et la marque', [1, 1, 0, 1], [carte.nonDit.parPorte.site, carte.nonDit.parPorte.couronne, carte.nonDit.parPorte.comptoir, carte.nonDit.avecMarque]);
  egal('les fiches a renseigner : les nees et les venues sans reponse', ['c3', 'c4', 'c8'], carte.aRenseigner.map((x) => x.id).sort());
  egal('les fenetres encore ouvertes au 1er decembre', 5, carte.total.ouvertes);
  egal('le total', [4, 5, 6, 89000], [carte.total.fichesNees, carte.total.premieres, carte.total.venues, carte.total.encaisseXof]);
  egal('la part renseignee : 3 premieres venues sur 5 ont dit', 0.6, d.partRenseignee(carte));
  egal('les six mois, l annee franchie', ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02'], d.moisDeLaCarte('2026-02-10', 6));

  /* LES LIENS ET LES QR */
  const liens = d.liensDuMois({ fiches, rdvs, demandes: [{ createdAt: '2026-11-04T10:00:00Z', campagne: 'qr-site-affiche' }, { createdAt: '2026-10-30T10:00:00Z', campagne: 'qr-site-affiche' }, { createdAt: '2026-11-08T10:00:00Z' }], mois: '2026-11' });
  egal('les liens du mois : la fiche, sa venue, la demande du mois', [['qr-site-affiche', 1, 1, 1]], liens.map((l) => [l.marque, l.fiches, l.premieres, l.demandes]));

  /* LE RENDEMENT D UNE LIGNE */
  const r = d.rendementDeLaLigne({ usages: [{ source: 'caisse' }, { source: 'site' }, { source: 'whatsapp' }, { source: 'site' }], caEncaisseXof: 120000, remiseReelleXof: 20000 });
  egal('le rendement : usages par porte, net, rendement', [4, 1, 2, 0, 1, 100000, 6], [r.usages, r.parPorte.caisse, r.parPorte.site, r.parPorte.couronne, r.parPorte.whatsapp, r.netXof, r.rendement]);
  egal('sans remise, pas de rendement invente', null, d.rendementDeLaLigne({ usages: [], caEncaisseXof: 5000, remiseReelleXof: 0 }).rendement);

  /* POURQUOI LA PLACE NE S EST PAS POSEE — une offre comme PLACES15 */
  const offre = { id: 'of-p', code: 'PLACES15', active: true, discountPct: 15, du: '2026-11-05', joursDeLaVenue: ['Mar', 'Mer', 'Jeu', 'Ven'], placesParJour: 2, jourVideSeulement: true, horizonJours: 14, serviceIds: ['s1'] };
  const base = { status: 'confirmé', serviceIds: ['s1'] };
  const diag = d.pourquoiPasDePlace(offre, [
    { ...base, id: 'p1', date: '2026-11-10', creeLe: '2026-11-08T09:00:00Z', codeOffre: 'PLACES15' },
    { ...base, id: 'p2', date: '2026-11-10', creeLe: '2026-11-09T09:00:00Z' },
    { ...base, id: 'p3', date: '2026-11-11', creeLe: '2026-10-01T09:00:00Z' },
    { ...base, id: 'p4', date: '2026-11-12', creeLe: '2026-11-10T09:00:00Z', source: 'assistant' },
    { ...base, id: 'p5', date: '2026-11-13', creeLe: '2026-11-10T09:00:00Z', horsOffreDuJour: true },
    { ...base, id: 'p6', date: '2026-11-17', creeLe: '2026-11-10T09:00:00Z', coveredBySub: true },
    { ...base, id: 'p7', date: '2026-11-18', creeLe: '2026-11-10T09:00:00Z', remisesLignes: [{ xof: 2000 }] },
    { ...base, id: 'p8', date: '2026-11-19', creeLe: '2026-11-12T09:00:00Z' },
    { ...base, id: 'p8b', date: '2026-11-19', creeLe: '2026-11-10T09:00:00Z', serviceIds: ['s9'] },
    { ...base, id: 'p9', date: '2026-11-20' },
    { ...base, id: 'p10', date: '2026-11-14', creeLe: '2026-11-10T09:00:00Z' },
    { ...base, id: 'p11', date: '2026-11-24', creeLe: '2026-11-20T09:00:00Z', serviceIds: ['s9'] },
    { ...base, id: 'p12', date: '2026-11-25', creeLe: '2026-11-20T09:00:00Z', status: 'annulé' },
    { ...base, id: 'p13', date: '2026-11-04', creeLe: '2026-11-01T09:00:00Z' },
  ]);
  egal('le diagnostic : neuf rendez-vous concernes (ni samedi, ni annule, ni geste non couvert, ni avant la saison)', 9, diag.rdvs);
  egal('chacun sa raison (p2 : une place restait, rien ne l explique)', { posee: 1, couverte: 1, 'autre-code': 0, 'sans-date-de-pose': 1, 'hors-horizon': 1, 'jour-pris': 1, 'places-prises': 0, ecartee: 1, 'autre-remise': 1, porte: 1, 'hors-plage': 0, inexpliquee: 1 }, diag.parRaison);
  const plein = d.pourquoiPasDePlace({ ...offre, jourVideSeulement: false, placesParJour: 1 }, [
    { ...base, id: 'q1', date: '2026-11-10', creeLe: '2026-11-08T09:00:00Z', offreId: 'of-p' },
    { ...base, id: 'q2', date: '2026-11-10', creeLe: '2026-11-09T09:00:00Z' },
  ]);
  egal('les places prises : par l identifiant de l offre aussi', [1, 1], [plein.parRaison.posee, plein.parRaison['places-prises']]);
  egal('une offre sans jours de la venue n a rien a expliquer', 0, d.pourquoiPasDePlace({ ...offre, joursDeLaVenue: [] }, [{ ...base, id: 'x', date: '2026-11-10', creeLe: '2026-11-08T09:00:00Z' }]).rdvs);

  /* HORS DE LA PLAGE (18 decembre 2026). Yeman : « Change l'offre de saison
     de mardi a Vendredi a 2 jours le mercredi et le samedi de 16h a 18h ».
     Un rendez-vous d'un de ses jours qui commence hors de la plage (ou sans
     heure connue) ne pouvait pas la prendre : il le dit APRES toutes les
     autres raisons, juste avant « inexpliquee » (relecture du 18 decembre
     2026). Une offre sans plage ne lit pas l'heure. */
  const soir = { ...offre, joursDeLaVenue: ['Mer', 'Sam'], jourVideSeulement: false, heuresDeLaVenue: { de: '16:00', a: '18:00' } };
  const pose = '2026-11-08T09:00:00Z';
  const hp = d.pourquoiPasDePlace(soir, [
    { ...base, id: 'h1', date: '2026-11-11', time: '10:00', creeLe: pose },
    { ...base, id: 'h2', date: '2026-11-11', time: '16:30', creeLe: pose },
    { ...base, id: 'h3', date: '2026-11-14', time: '18:00', creeLe: pose },
    { ...base, id: 'h4', date: '2026-11-14', creeLe: pose },
    { ...base, id: 'h5', date: '2026-11-14', time: '16:00', creeLe: pose, codeOffre: 'PLACES15' },
    { ...base, id: 'h6', date: '2026-11-18', time: '10:00', creeLe: pose, codeOffre: 'ROSE15' },
    { ...base, id: 'h7', date: '2026-11-18', time: '09:00', creeLe: pose, coveredBySub: true },
    { ...base, id: 'h8', date: '2026-11-12', time: '10:00', creeLe: pose },
  ]);
  egal('hors de la plage : 10:00, 18:00 et sans heure ; 16:30 dans la plage reste inexpliquee ; le jeudi ne compte pas', [7, 3, 1, 1, 1, 1],
    [hp.rdvs, hp.parRaison['hors-plage'], hp.parRaison.inexpliquee, hp.parRaison.posee, hp.parRaison['autre-code'], hp.parRaison.couverte]);
  egal('... une offre sans plage ne dit jamais l heure', 0,
    d.pourquoiPasDePlace({ ...soir, heuresDeLaVenue: undefined }, [{ ...base, id: 'h9', date: '2026-11-11', time: '07:00', creeLe: pose }]).parRaison['hors-plage']);
  egal('... la raison se dit, et se range juste avant inexpliquee', ['pris à une heure hors de la plage de l’offre', 10, 11],
    [d.RAISON_DITE['hors-plage'], d.RAISONS_SANS_PLACE.indexOf('hors-plage'), d.RAISONS_SANS_PLACE.indexOf('inexpliquee')]);
  /* Hors de la plage ET ecarte, ou pris par WhatsApp, ou sans date de pose :
     l'autre raison se lit d'abord, l'heure n'explique que ce qui restait. */
  const hp2 = d.pourquoiPasDePlace(soir, [
    { ...base, id: 'h10', date: '2026-11-11', time: '10:00', creeLe: pose, horsOffreDuJour: true },
    { ...base, id: 'h11', date: '2026-11-11', time: '10:00', creeLe: pose, source: 'whatsapp' },
    { ...base, id: 'h12', date: '2026-11-11', time: '10:00' },
    { ...base, id: 'h13', date: '2026-11-11', time: '10:00', creeLe: pose, remisesLignes: [{ pct: 10 }] },
  ]);
  egal('... l ecart, la porte, la date de pose et la main passent avant l heure', [0, 1, 1, 1, 1],
    [hp2.parRaison['hors-plage'], hp2.parRaison.ecartee, hp2.parRaison.porte, hp2.parRaison['sans-date-de-pose'], hp2.parRaison['autre-remise']]);

  /* LES REMISES SANS CODE */
  const sc = d.remisesSansCode([
    { id: 'm1', date: '2026-11-03', status: 'honoré', remiseXof: 5000 },
    { id: 'm2', date: '2026-11-04', status: 'honoré', remiseFamille: true, remiseXof: 3000 },
    { id: 'm3', date: '2026-11-05', status: 'honoré', forfait: { totalXof: 1 }, remiseXof: 10000 },
    { id: 'm4', date: '2026-11-06', status: 'honoré', codeOffre: 'ROSE15', remiseXof: 4000 },
    { id: 'm5', date: '2026-11-07', status: 'annulé', remiseXof: 4000 },
    { id: 'm6', date: '2026-10-07', status: 'honoré', remiseXof: 4000 },
    { id: 'm7', date: '2026-11-08', status: 'honoré', offreId: 'of-p', remiseXof: 4000 },
  ], '2026-11');
  egal('les remises sans code : la main, la famille, le forfait ; ni code, ni offre, ni annule, ni autre mois', [[1, 5000], [1, 3000], [1, 10000], [3, 18000]],
    [[sc.main.rdvs, sc.main.xof], [sc.famille.rdvs, sc.famille.xof], [sc.forfait.rdvs, sc.forfait.xof], [sc.total.rdvs, sc.total.xof]]);

  /* LE COMPTEUR, QUELLE QUE SOIT LA PORTE */
  const paye = (n) => [{ id: `p${n}`, amountXof: n, date: '2026-11-10' }];
  const rdv = (o) => ({ status: 'honoré', creeLe: '2026-11-05T08:00:00Z', ...o });
  const cpt = k.compteParCode({
    codes: [], envois: [], demandes: [{ apptId: 'r-dem' }], maintenant: '2026-12-01T12:00:00Z',
    offres: [{ id: 'of-p', title: 'Places limitées', code: 'PLACES15', discountPct: 15, du: '2026-11-05', active: true }],
    pieces: [{ id: 'f1', number: 'F-1', date: '2026-11-12', clientId: 'x9', discountLabel: 'PLACES15 · 15 % hors gamme', globalDiscountXof: 1500, payments: [{ amountXof: 8500 }], kind: 'facture', status: 'payée' }],
    rdvs: [
      rdv({ id: 'r-tr', clientId: 'x1', date: '2026-11-10', codeOffre: 'PLACES15', source: 'trone', payments: paye(8000) }),
      rdv({ id: 'r-id', clientId: 'x2', date: '2026-11-11', offreId: 'of-p', source: 'couronne', payments: paye(9000) }),
      rdv({ id: 'r-wa', clientId: 'x3', date: '2026-11-12', codeOffre: 'places15', source: 'assistant', status: 'confirmé' }),
      rdv({ id: 'r-dem', clientId: 'x4', date: '2026-11-13', codeOffre: 'PLACES15', payments: paye(7000) }),
      rdv({ id: 'r-sans', clientId: 'x5', date: '2026-11-13', payments: paye(7000) }),
    ],
    remiseDuRdvXof: () => 1000,
  });
  const lp = cpt.lignes.find((l) => l.cle === 'offre:of-p');
  egal('le compteur : le code ou l identifiant de l offre, sur le rendez-vous ou la piece', 5, lp?.utilises);
  egal('le compteur : la porte se lit sur le rendez-vous', ['r-dem:site', 'r-id:couronne', 'r-tr:caisse', 'r-wa:whatsapp', 'x:caisse'],
    (lp?.usages ?? []).map((u) => `${u.rdvId ?? 'x'}:${u.source}`).sort());
  egal('le compteur : l encaisse de chaque venue honoree', [8500, 8000, 9000, 7000], ['x', 'r-tr', 'r-id', 'r-dem'].map((id) => (lp?.usages ?? []).find((u) => (u.rdvId ?? 'x') === id)?.encaisseXof));
  return res;
}

/* ── 2 et 3. LE CHEMIN DE LA MARQUE, LES ECRANS ── */
const FICHIERS = {
  routes: 'src/apps/trone/routes/index.tsx',
  page: 'src/apps/trone/routes/clients/DOuEllesViennent.tsx',
  toucher: 'src/apps/trone/routes/clients/ConnueParDUnToucher.tsx',
  passage: 'src/apps/trone/routes/clients/_shared.tsx',
  liensQr: 'src/apps/trone/routes/clients/liens-des-qr-codes.ts',
  qr: 'src/apps/trone/routes/clients/QrCodes.tsx',
  vitrine: 'src/apps/trone/routes/clients/Vitrine.tsx',
  siteMain: 'src/apps/revelateur/main.ts',
  siteMesure: 'src/apps/revelateur/mesure.ts',
  siteReserver: 'src/apps/revelateur/ilots/Reserver.tsx',
  couronneMain: 'src/apps/couronne/main.tsx',
  couronneLib: 'src/apps/couronne/lib.ts',
  navigateur: 'src/shared/marque-de-source.ts',
  demandes: 'src/shared/demandes.ts',
  fonction: 'supabase/functions/demande-submit/index.ts',
  offresEtRemises: 'src/apps/trone/routes/clients/OffresEtRemises.tsx',
  pur: DOV,
};
const sansCommentaires = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const remplace = (cle, avant, apres) => (s) => {
  if (!s[cle].includes(avant)) throw new Error(`introuvable dans ${cle} : ${avant.slice(0, 60)}`);
  return { ...s, [cle]: s[cle].split(avant).join(apres) };
};
const controles = [
  { dit: 'la page est une route hors de la barre, nee apres les departements',
    ok: (s) => /\{ path: '\/d-ou-elles-viennent', horsMenu: true, label: 'D’où elles viennent', icon: \w+, Component: lazy\(\(\) => import\('\.\/clients\/DOuEllesViennent'\)\) \}/.test(s.routes)
      && /ECRANS_NES_APRES_LES_DEPARTEMENTS: readonly string\[\] = \[[^\]]*'\/d-ou-elles-viennent'/.test(s.routes),
    casse: remplace('routes', "{ path: '/d-ou-elles-viennent', horsMenu: true,", "{ path: '/d-ou-elles-viennent'," ) },
  { dit: 'la page est un onglet des Clientes',
    ok: (s) => /hote: '\/customers'[^\n]*\{ path: '\/d-ou-elles-viennent', label: 'D’où elles viennent' \}/.test(s.routes),
    casse: remplace('routes', ", { path: '/d-ou-elles-viennent', label: 'D’où elles viennent' }", '') },
  { dit: 'la page est a la direction seule (ROUTES_DIRECTION, et l ecran le redit)',
    ok: (s) => /export const ROUTES_DIRECTION = \[[^\]]*'\/d-ou-elles-viennent'/.test(s.routes) && /if \(!direction\) \{/.test(s.page),
    /* En tête de la liste : les pannes des bancs voisins visent sa fin (« '/demander', '/tpe-de-poche'] »). */
    casse: remplace('routes', "ROUTES_DIRECTION = ['/d-ou-elles-viennent', ", 'ROUTES_DIRECTION = [') },
  { dit: 'la page lit la carte, le compteur et le registre des encaissements (l activite seule)',
    ok: (s) => s.page.includes('carteDesCanaux({ fiches, rdvs, encaissements, mois, aujourdhui })') && s.page.includes('compteParCode({')
      && s.page.includes('useRegistreEncaissements()') && s.page.includes('registre.filter((r) => EST_ACTIVITE[r.kind])'),
    casse: remplace('page', 'registre.filter((r) => EST_ACTIVITE[r.kind])', 'registre.filter(() => true)') },
  { dit: 'la page dit le jour du salon, jamais celui du poste',
    ok: (s) => s.page.includes('const aujourdhui = momentDuSalon().jour;') && !/todayISO|new Date\(\)\.get(Hours|Date|Month)/.test(sansCommentaires(s.page)),
    casse: remplace('page', 'const aujourdhui = momentDuSalon().jour;', 'const aujourdhui = todayISO();') },
  { dit: 'la page dit l argent par fmtMoney, et dessine a la main (aucune librairie de graphiques)',
    ok: (s) => (s.page.match(/fmtMoney\(/g) ?? []).length >= 8 && !/from '(recharts|chart\.js|d3|victory|nivo)/.test(s.page) && s.page.includes('<svg className="dov-barres"'),
    casse: remplace('page', "import { fmtMoney } from '../../../../shared/currency';", "import { fmtMoney } from '../../../../shared/currency';\nimport { BarChart } from 'recharts';") },
  { dit: 'la page rattrape la question d un toucher, ecrite au jour du salon',
    ok: (s) => s.page.includes('const champs = reponseDuComptoir(k, momentDuSalon().jour);') && s.page.includes('<ConnueParDUnToucher valeur={null} onChange={(k) => repond(f, k)}'),
    casse: remplace('page', 'const champs = reponseDuComptoir(k, momentDuSalon().jour);', "const champs = { connuePar: k };") },
  { dit: 'la question d un toucher : la liste fermee, jamais un texte libre',
    ok: (s) => s.toucher.includes('CANAUX_DE_CONNAISSANCE.map((k) => (') && !/<input|<textarea|Textarea|Input\b/.test(sansCommentaires(s.toucher)),
    casse: remplace('toucher', 'CANAUX_DE_CONNAISSANCE.map((k) => (', "[...CANAUX_DE_CONNAISSANCE, 'autre'].map((k) => (") },
  { dit: 'la question d un toucher reste facultative (un second toucher la retire)',
    ok: (s) => s.toucher.includes('onClick={() => onChange(valeur === k ? null : k)}') && s.toucher.includes('facultatif'),
    casse: remplace('toucher', 'onClick={() => onChange(valeur === k ? null : k)}', 'onClick={() => onChange(k)}') },
  { dit: 'la cliente de passage : la question posee dans le petit formulaire, ecrite avec la fiche',
    ok: (s) => /<ConnueParDUnToucher valeur=\{connuePar\} onChange=\{setConnuePar\} compact \/>/.test(s.passage)
      && s.passage.includes('clientsStore.set((prev) => [...prev, { ...c, ...reponseDuComptoir(connuePar, momentDuSalon().jour) }]);'),
    casse: remplace('passage', 'clientsStore.set((prev) => [...prev, { ...c, ...reponseDuComptoir(connuePar, momentDuSalon().jour) }]);', 'clientsStore.set((prev) => [...prev, c]);') },
  { dit: 'la cliente de passage ne bloque jamais sur la question (aucun refus sans reponse)',
    ok: (s) => { const i = s.passage.indexOf('const enregistrePassage = '); const bloc = s.passage.slice(i, i + 1600); return i > 0 && !/if \(!connuePar\)/.test(bloc); },
    casse: remplace('passage', '    const nom = (passage?.name ?? \'\').trim();\n    if (!nom) return;', '    const nom = (passage?.name ?? \'\').trim();\n    if (!nom) return;\n    if (!connuePar) return;') },
  { dit: 'les liens des QR : qrMarque, la marque et l adresse du module pur',
    ok: (s) => s.liensQr.includes('export const qrMarque = (adresse: string, code: QrMarque, lieu: LieuDuQr): string => avecLaMarque(adresse, marqueDuQr(code, lieu));'),
    casse: remplace('liensQr', 'avecLaMarque(adresse, marqueDuQr(code, lieu))', 'adresse') },
  { dit: 'les QR du site, de Ma Couronne et du prochain rituel portent la marque (affiche et comptoir)',
    ok: (s) => s.qr.includes("qr: qrMarque(lienSite, 'site', 'affiche')") && (s.qr.match(/qrMarque\(lienSite, 'site', 'comptoir'\)/g) ?? []).length === 2
      && (s.qr.match(/qrMarque\(lienCouronne, 'couronne', 'comptoir'\)/g) ?? []).length === 2
      && (s.qr.match(/qrMarque\(lienProchainCouronne, 'prochain-couronne', 'comptoir'\)/g) ?? []).length === 2,
    casse: remplace('qr', "qr: qrMarque(lienSite, 'site', 'affiche')", 'qr: lienSite') },
  { dit: 'le lien copie pour WhatsApp reste nu (seul le carre est marque)',
    ok: (s) => s.qr.includes("copier(lienSite, 'du site')") && s.qr.includes("copier(lienCouronne, 'de Ma Couronne')"),
    casse: remplace('qr', "copier(lienSite, 'du site')", "copier(qrMarque(lienSite, 'site', 'comptoir'), 'du site')") },
  { dit: 'la carte A5 de Ma Couronne porte la marque de l affiche',
    ok: (s) => s.vitrine.includes("qrMatrice(qrMarque(lienCouronne, 'couronne', 'affiche'))"),
    casse: remplace('vitrine', "qrMatrice(qrMarque(lienCouronne, 'couronne', 'affiche'))", 'qrMatrice(lienCouronne)') },
  { dit: 'le site garde la marque des la page d arrivee',
    ok: (s) => /function compte\(\) \{[\s\S]{0,400}?\n  campagne\(\);\n  mesure\('page_vue'\);/.test(s.siteMain),
    casse: remplace('siteMain', "  campagne();\n  mesure('page_vue');", "  mesure('page_vue');") },
  { dit: 'le site lit utm_campaign puis campagne, et garde a la cle commune',
    ok: (s, m) => s.siteMesure.includes(`q.get('utm_campaign') || q.get('${m.PARAMETRE_DE_LA_MARQUE}')`) && s.siteMesure.includes(`sessionStorage.setItem('${m.CLE_DE_LA_MARQUE}', c)`),
    casse: remplace('siteMesure', "sessionStorage.setItem('mnd_campagne', c)", "sessionStorage.setItem('mnd_campagne_site', c)") },
  { dit: 'la reservation du site envoie la marque a la demande',
    ok: (s) => s.siteReserver.includes('campagne: campagne() || undefined'),
    casse: remplace('siteReserver', 'campagne: campagne() || undefined', 'campagne: undefined') },
  { dit: 'demande-submit garde la campagne sur la demande (80 signes, la mesure du module)',
    ok: (s, m) => s.fonction.includes(`...(d.campagne ? { campagne: texte(d.campagne, ${m.MARQUE_MAX}) } : {}),`),
    casse: remplace('fonction', '...(d.campagne ? { campagne: texte(d.campagne, 80) } : {}),', '') },
  { dit: 'la fiche nee d une demande porte la campagne',
    ok: (s) => s.demandes.includes('if (d.campagne) fiche.campagne = d.campagne;'),
    casse: remplace('demandes', 'if (d.campagne) fiche.campagne = d.campagne;', '') },
  { dit: 'Ma Couronne retient la marque a l ouverture, a la cle commune',
    ok: (s) => s.couronneMain.includes('retiensLaMarque();') && s.navigateur.includes('sessionStorage.setItem(CLE_DE_LA_MARQUE, m)') && s.navigateur.includes('marqueDeLAdresse(window.location.search)'),
    casse: remplace('couronneMain', '\nretiensLaMarque();', '') },
  { dit: 'Ma Couronne pose la marque sur la fiche nee a l inscription',
    ok: (s) => /segments: \['Ma Couronne', 'Nouvelle'\],\n\s+priceCoef: 1, loyaltyPoints: 0,\n[\s\S]{0,120}?\.\.\.\(marqueRetenue\(\) \? \{ campagne: marqueRetenue\(\) \} : \{\}\),/.test(s.couronneLib),
    casse: remplace('couronneLib', '...(marqueRetenue() ? { campagne: marqueRetenue() } : {}),', '') },
  { dit: 'Offres et remises dit la porte WhatsApp',
    ok: (s) => s.offresEtRemises.includes("whatsapp: 'WhatsApp' };"),
    casse: remplace('offresEtRemises', ", whatsapp: 'WhatsApp' };", ' };') },
  { dit: 'aucun texte de la page ni du module ne crie (« ! ») ni ne porte d emoji',
    /* Le code garde ses « ! » (négation, différence, non-nul : `x!;`, `y!)`) ; un texte n'en porte aucun. */
    ok: (s) => [s.page, s.pur, s.toucher].every((t) => !/!/.test(sansCommentaires(t).replace(/!==?|!\(|!\w|!\[|!!|(?<=[\w)\]])!(?=[;),.\]])/g, '')) && !/\p{Extended_Pictographic}/u.test(t)),
    casse: remplace('page', 'title="D’où elles viennent"\n        sub="Les nouvelles', 'title="D’où elles viennent !"\n        sub="Les nouvelles') },
];

try {
  const [d, c, k] = await Promise.all([charge(DOV), charge(CPP), charge(CPT)]);
  const sources = Object.fromEntries(Object.entries(FICHIERS).map(([cle, f]) => [cle, lis(f)]));
  for (const r of lesRegles(d, c, k)) if (!prouve) dit(r.nom, r.ok, r.detail);
  if (!prouve) {
    for (const ctl of controles) dit(ctl.dit, ctl.ok(sources, d));
  } else {
    /* Les regles, cassees dans leur source et recompilees en memoire. */
    const PANNES_DES_REGLES = [
      ['la marque se double au lieu d etre remplacee', DOV, 'u.searchParams.set(PARAMETRE_DE_LA_MARQUE, m);', 'u.searchParams.append(PARAMETRE_DE_LA_MARQUE, m);'],
      ['la marque passe apres le fragment', DOV, '    u.searchParams.set(PARAMETRE_DE_LA_MARQUE, m);\n    return u.href;', "    return `${adresse}${adresse.includes('?') ? '&' : '?'}${PARAMETRE_DE_LA_MARQUE}=${m}`;"],
      ['campagne lue avant utm_campaign', DOV, "q.get('utm_campaign') || q.get(PARAMETRE_DE_LA_MARQUE)", "q.get(PARAMETRE_DE_LA_MARQUE) || q.get('utm_campaign')"],
      ['la marque garde ses accents et ses espaces', DOV, ".replace(/[^a-z0-9_-]+/g, '-')", ''],
      ['Ma Couronne passe pour le comptoir', DOV, "  if ((f.segments ?? []).includes('Ma Couronne')) return 'couronne';\n", ''],
      ['la file des consultations passe pour le comptoir', DOV, "  if (String(f.id ?? '').startsWith('prospect-')) return 'consultation';\n", ''],
      ['un rendez-vous confirme fait une premiere venue', DOV, "    if (r.status !== 'honoré' || !r.clientId) continue;\n    const d = jourIso(r.date);\n    if (!d) continue;\n    const p = m.get(r.clientId);", "    if (r.status === 'annulé' || !r.clientId) continue;\n    const d = jourIso(r.date);\n    if (!d) continue;\n    const p = m.get(r.clientId);"],
      ['les rituels comptes sans borne de 90 jours', DOV, 'l.venues += (honores.get(f.id) ?? []).filter((d) => d >= premiere && d < fin).length;', 'l.venues += (honores.get(f.id) ?? []).filter((d) => d >= premiere).length;'],
      ['l encaisse compte au dela de 90 jours', DOV, '.filter((v) => v.jour >= debut && v.jour < fin)', '.filter((v) => v.jour >= debut)'],
      ['l acompte d avant la venue oublie', DOV, "const debut = [plusJours(premiere, -JOURS_AVANT_LA_PREMIERE_VENUE), nee && nee < premiere ? nee : premiere].sort().pop() as string;", 'const debut = premiere;'],
      ['l encaisse remonte avant la naissance de la fiche', DOV, "[plusJours(premiere, -JOURS_AVANT_LA_PREMIERE_VENUE), nee && nee < premiere ? nee : premiere].sort().pop() as string", 'plusJours(premiere, -JOURS_AVANT_LA_PREMIERE_VENUE)'],
      ['la cohorte suit la naissance de la fiche, pas la premiere venue', DOV, "if (!premiere || !premiere.startsWith(o.mois)) continue;", 'if (!premiere || !neeCeMois) continue;'],
      ['la fenetre ouverte se lit a l envers', DOV, 'if (o.aujourdhui < fin) l.ouvertes += 1;', 'if (o.aujourdhui >= fin) l.ouvertes += 1;'],
      ['les fiches a renseigner oublient les venues sans reponse', DOV, "    if (canal === 'non-dit') aRenseigner.set(f.id, { id: f.id, porte: porteDeNaissance(f), premiereVenue: premiere, ...(marque ? { marque } : {}) });\n", ''],
      ['les six mois ne franchissent pas l annee', DOV, "out.push(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`);", "out.push(`${a}-${String((t % 12) + 1).padStart(2, '0')}`);"],
      ['les liens comptent les demandes de tous les mois', DOV, "if (m && String(d.createdAt ?? '').startsWith(o.mois)) ligne(m).demandes += 1;", 'if (m) ligne(m).demandes += 1;'],
      ['un rendement invente sans remise', DOV, 'rendement: remiseXof > 0 ? encaisseXof / remiseXof : null };', 'rendement: encaisseXof / Math.max(1, remiseXof) };'],
      ['le diagnostic compte le samedi', DOV, "if (!d || !laVenueTombeBien(offre, d)) continue;", 'if (!d) continue;'],
      ['le diagnostic compte les gestes non couverts', DOV, "    if (!(r.serviceIds ?? []).some((id) => couverts.has(id))) continue;\n", ''],
      ['le diagnostic compte les annules', DOV, "r.status !== 'annulé' && (!offre.branchId", '(!offre.branchId'],
      ['le jour vide ignore', DOV, "        if (offre.jourVideSeulement && autres.some((x) => !porteLOffre(offre, x))) return 'jour-pris';\n", ''],
      ['l horizon ignore', DOV, "      if (horizon > 0 && joursEntre(pose, d) > horizon) return 'hors-horizon';\n", ''],
      /* 18 decembre 2026 : l'heure hors de la plage. */
      ['l heure hors de la plage ignoree', DOV, "      if (!lHeureTombeBien(offre, r.time)) return 'hors-plage';\n", ''],
      ['la porte (WhatsApp, Opale) ignoree', DOV, "      if (r.source === 'assistant' || r.source === 'whatsapp') return 'porte';\n", ''],
      ['l offre posee par son identifiant ignoree', DOV, '(!!offre.id && r.offreId === offre.id) || (!!codeNormalise(offre.code)', '(!!codeNormalise(offre.code)'],
      ['les remises sans code comptent les codes', DOV, '    if (codeNormalise(r.codeOffre) || r.offreId) continue;\n', ''],
      ['les remises sans code comptent les annules', DOV, "if (r.status === 'annulé' || !String(r.date ?? '').startsWith(mois)) continue;", "if (!String(r.date ?? '').startsWith(mois)) continue;"],
      ['les fiches d essai comptent', CPP, '!f.archived && !f.essai && ', '!f.archived && '],
      ['le code d une marraine ne vaut plus reponse', CPP, "  if (String(f.parraineePar ?? '').trim()) return { canal: 'marraine', par: 'code' };\n", ''],
      ['un texte libre passe pour une reponse', CPP, "if (estConnuePar(f.connuePar)) return { canal: f.connuePar, par: 'reponse' };", "if (f.connuePar) return { canal: f.connuePar as ConnuePar, par: 'reponse' };"],
      ['le compteur oublie l identifiant de l offre', CPT, 'if (!(!!offre.id && a.offreId === offre.id) && (!a.codeOffre', 'if ((!a.codeOffre'],
      ['le compteur range le Trone avec Ma Couronne', CPT, "  if (a.source === 'trone') return 'caisse';\n", ''],
      ['le compteur range WhatsApp avec Ma Couronne', CPT, "  if (a.source === 'whatsapp' || a.source === 'assistant') return 'whatsapp';\n", ''],
      ['le compteur oublie l encaisse de la venue', CPT, 'if (e.rdv.status === \'honoré\' && paye > 0) { venuesGagnees += 1; ca += paye; e.usage.encaisseXof = paye; }', "if (e.rdv.status === 'honoré' && paye > 0) { venuesGagnees += 1; ca += paye; }"],
    ];
    let muettes = 0;
    for (const [nom, fichier, avant, apres] of PANNES_DES_REGLES) {
      const texte = lis(fichier);
      if (!texte.includes(avant)) { console.log(`INTROUVABLE (regle) ${nom}`); muettes++; continue; }
      const casse = { [fichier]: texte.split(avant).join(apres) };
      let tombees = 0;
      try {
        /* Seul le module touche se recompile ; la carte lit connue-par-pur, elle suit. */
        const [d2, c2, k2] = await Promise.all([fichier === CPT ? d : charge(DOV, casse), fichier === CPP ? charge(CPP, casse) : c, fichier === CPT ? charge(CPT, casse) : k]);
        tombees = lesRegles(d2, c2, k2).filter((r) => !r.ok).length;
      } catch { tombees = 1; }
      console.log(`${tombees > 0 ? 'CRIE ' : 'MUETTE'} (regle) ${nom}${tombees > 0 ? ` (${tombees})` : ''}`);
      if (tombees === 0) muettes++;
    }
    for (const ctl of controles) {
      let ok = true;
      try { ok = ctl.ok(ctl.casse(sources), d); } catch (e) { console.log(`INTROUVABLE ${ctl.dit} (${e.message})`); muettes++; continue; }
      console.log(`${ok ? 'MUETTE' : 'CRIE '} ${ctl.dit}`);
      if (ok) muettes++;
    }
    const intacts = controles.every((ctl) => ctl.ok(sources, d)) && lesRegles(d, c, k).every((r) => r.ok);
    const total = PANNES_DES_REGLES.length + controles.length;
    console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${total} pannes, le banc crie a chacune.` : `\n${muettes} panne(s) sans cri${intacts ? '' : ', et le banc n est pas vert sans panne'}.`);
    if (muettes > 0 || !intacts) process.exitCode = 1;
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}

if (!prouve) {
  console.log(echecs === 0 ? '\nD ou elles viennent : tout tient.' : `\n${echecs} echec(s).`);
  if (echecs > 0) process.exitCode = 1;
}
