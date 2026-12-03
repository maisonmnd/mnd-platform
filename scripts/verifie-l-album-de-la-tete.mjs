import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

/* L'ALBUM DE LA TÊTE, ÉPROUVÉ — `node scripts/verifie-l-album-de-la-tete.mjs [--prouve]`.

   3 décembre 2026, l'audit du Trône (B13), validé par Yéman : « deux photos
   prises en terminant la séance, rangées dans un espace de fichiers ; elles
   ne sortent que si le droit à l'image est signé ».

   ① LA RÈGLE PURE (`…harnais.ts`, src/shared/album-de-la-tete-pur.ts) : le
      droit, jamais plus permissif que le juge de la fiche ; le site, l'Atelier,
      la garde, la file hors ligne, la légende sans prénom.
   ② LE CÂBLAGE, lu : la prise au Carnet (séance du jour terminée, jamais dans
      le geste qui termine), la fiche, la consultation, l'Atelier (réseaux
      seulement), le site (section cachée, lecture en direct, rien par
      innerHTML), le module (file, adresses de dix minutes, garde prudente).
   ③ LA MIGRATION 0275, lue : compartiment privé, cinq règles, la table et
      ses quatre déclencheurs, les juges fermés au visiteur, ni secret ni
      adresse.
   ④ LA MIGRATION 0275, JOUÉE dans PGlite (`BANC_PGLITE=<dossier qui porte
      node_modules/@electric-sql/pglite>`) sur une maquette du schéma
      `storage` : les deux juges rendent la même raison que le Trône sur
      chaque cas ; le visiteur ne voit que le consenti et choisi, plus rien
      après un retrait ; la cliente voit les siennes ; le choix du site reste
      à la direction. Sans PGlite, la partie ④ SAUTE (dite).

   Aucune photo réelle : des chemins inventés, une signature de « s ».
   `--prouve` remet chaque faute dans le vrai fichier (copie gardée,
   restaurée dans un finally, empreintes comparées) ; le banc doit crier à
   chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const lis = (f) => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');

const PUR = 'src/shared/album-de-la-tete-pur.ts';
const MODULE = 'src/shared/album-de-la-tete.ts';
const PRISE = 'src/apps/trone/routes/clients/PhotosDeLaSeance.tsx';
const ALBUM = 'src/apps/trone/routes/clients/AlbumDeLaTete.tsx';
const CSS = 'src/apps/trone/routes/clients/album.css';
const CARNET = 'src/apps/trone/routes/clients/Carnet.tsx';
const FICHE = 'src/apps/trone/routes/clients/Customers.tsx';
const CONSULT = 'src/apps/trone/routes/clients/Consultations.tsx';
const ATELIER = 'src/apps/trone/routes/equipe/AtelierDesContenus.tsx';
const SITE = 'src/apps/revelateur/album-du-site.ts';
const SITE_MAIN = 'src/apps/revelateur/main.ts';
const GENERE = 'scripts/genere-revelateur.mjs';
const SQL_F = 'supabase/migrations/0275_l_album_de_la_tete.sql';

const PANNES = [
  ['le terme ne compte plus', PUR, "  if (fin < jour) return non('expire');", "  if (false) return non('expire');"],
  ['un retrait ne ferme plus', PUR, "  if (vraie(a.retireLe)) return non('retire');", "  if (false) return non('retire');"],
  ['une mineure sans parent passe', PUR, "  if (estMineureAuJour(fiche?.birthday, jour) && !nomme(a.pourEnfant)) return non('mineure-sans-parent');\n", ''],
  ['les dates posees a la main suffisent', PUR, "  if (!a || typeof a !== 'object' || Array.isArray(a)) return non('aucun-document');", "  if (!a || typeof a !== 'object' || Array.isArray(a)) return (fiche as { accordVitrine?: string })?.accordVitrine ? { valable: true, raison: 'valable' } : non('aucun-document');"],
  ['le choix d avant la signature compte', PUR, "  if (String(site.le).slice(0, 10) < at) return { oui: false, raison: 'choix-avant-la-signature' };\n", ''],
  ['une photo reprise reste sur le site', PUR, "  if (site.avant !== p!.avant!.chemin || site.apres !== p!.apres!.chemin) return { oui: false, raison: 'photo-changee' };\n", ''],
  ['le site sans le choix de la direction', PUR, "  if (!site || typeof site !== 'object' || !lisLeJour(site.le)) return { oui: false, raison: 'pas-choisie' };", "  if (!site || typeof site !== 'object' || !lisLeJour(site.le)) return { oui: true, raison: 'oui' };"],
  ['l atelier lit la vitrine', PUR, "export const USAGE_DE_L_ATELIER: CleUsage = 'reseaux';", "export const USAGE_DE_L_ATELIER: CleUsage = 'vitrine';"],
  ['la garde sans accord passe a deux ans', PUR, 'export const MOIS_DE_GARDE_SANS_ACCORD = 12;', 'export const MOIS_DE_GARDE_SANS_ACCORD = 24;'],
  ['un retrait efface sans les trente jours', PUR, "  return { jusquAu: apres > base ? apres : base, raison: 'apres-le-droit' };", "  return { jusquAu: base, raison: 'apres-le-droit' };"],
  ['une seance sans date s efface', PUR, "  if (!base) return { jusquAu: null, raison: 'jour-illisible' };", "  if (!base) return { jusquAu: '1900-01-01', raison: 'jour-illisible' };"],
  ['la file part sans reseau', PUR, '  if (!enLigne) return [];\n', ''],
  ['une adresse vit un jour', PUR, 'export const DUREE_DE_L_ADRESSE_S = 600;', 'export const DUREE_DE_L_ADRESSE_S = 86400;'],
  ['le chemin porte la fiche', MODULE, '      id: a, chemin: cheminDeLAlbum(a), moment: o.moment,', '      id: a, chemin: `${o.rdv.clientId}/${a}.jpg`, moment: o.moment,'],
  ['un envoi ecrase un fichier', MODULE, "upload(e.chemin, e.blob, { contentType: 'image/jpeg', upsert: false,", "upload(e.chemin, e.blob, { contentType: 'image/jpeg', upsert: true,"],
  ['la garde juge sans la fiche', MODULE, '.filter((p) => fiches.has(p.clientId) && aEffacer(p,', '.filter((p) => aEffacer(p,'],
  ['la prise oublie le Carnet', CARNET, '          <PhotosDeLaSeance rdv={a} />\n', ''],
  ['la prise s ouvre avant la fin de la seance', PRISE, "  if (!rdv.clientId || rdv.status !== 'honoré' || rdv.date !== momentDuSalon().jour) return null;", "  if (!rdv.clientId || rdv.date !== momentDuSalon().jour) return null;"],
  ['l atelier voit tout l album', ALBUM, '.filter((p) => fiches.has(p.clientId) && aLAtelier(p, fiches.get(p.clientId), jour).oui)', '.filter((p) => fiches.has(p.clientId))'],
  ['toute l equipe choisit le site', ALBUM, '{direction && !site.oui && choisissable && (', '{!site.oui && choisissable && ('],
  ['le site ecrit le texte du serveur en HTML', SITE, '  const t = el(\'b\'); t.textContent = geste;', '  const t = el(\'b\'); t.innerHTML = geste;'],
  ['la section du site se montre vide', GENERE, '<section class="aa" data-album-du-site hidden>', '<section class="aa" data-album-du-site>'],
  ['du cuivre en texte', CSS, '.trc-album-paire__dit b { font: 300 16px var(--font-serif); color: var(--color-indigo); }', '.trc-album-paire__dit b { font: 300 16px var(--font-serif); color: var(--color-copper); }'],
  ['le compartiment est public', SQL_F, "values ('album', 'album', false, 4000000,", "values ('album', 'album', true, 4000000,"],
  ['le visiteur voit tout l album', SQL_F, "  using (bucket_id = 'album' and public.album_peut_paraitre(name));", "  using (bucket_id = 'album');"],
  ['la base oublie le terme', SQL_F, "  if fin < jour then return 'expire'; end if;\n", ''],
  ['la base oublie un retrait ecrit', SQL_F, "       when 'string' then (r #>> '{}') <> ''", "       when 'string' then false"],
  ['la base oublie la photo reprise', SQL_F, "  if (s->'avant') is distinct from (p->'avant'->'chemin') or (s->'apres') is distinct from (p->'apres'->'chemin') then", "  if false then"],
  ['le choix du site s ouvre a l equipe', SQL_F, '  if auth.uid() is null or public.est_direction() then', '  if true then'],
  ['la cliente lit les paires des autres', SQL_F, "  using (public.est_ma_tete(data->>'clientId'));", '  using (true);'],
  ['les juges s ouvrent au visiteur', SQL_F, 'revoke all on function public.album_droit(jsonb, text, date) from public, anon, authenticated;\n', ''],
  ['le site rend plus que les chemins', SQL_F, "jsonb_build_object('avant', x.avant, 'apres', x.apres, 'geste', x.geste, 'detail', x.detail)", "jsonb_build_object('avant', x.avant, 'apres', x.apres, 'geste', x.geste, 'detail', x.detail, 'le', x.le)"],
  ['n importe quel nom se depose', SQL_F, "  with check (bucket_id = 'album' and public.is_staff() and name ~ '^seances/[a-z0-9]{24,64}\\.jpg$');", "  with check (bucket_id = 'album' and public.is_staff());"],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (prouve) {
  const propre = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout.slice(-6000), propre.stderr.slice(-3000)); process.exit(1); }
  if (!process.env.BANC_PGLITE) console.log('NB : PGlite absent, les pannes de 0275 ne sont jugées que sur le texte.');
  const fichiers = [...new Set(PANNES.map((x) => x[1]))];
  const gardes = new Map(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  const avant = new Map(fichiers.map((f) => [f, md5(f)]));
  let muettes = 0;
  let absentes = 0;
  try {
    for (const [nom, f, a, b] of PANNES) {
      const brut = gardes.get(f).toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (!texte.includes(a)) { console.log(`ABSENTE  ${nom} (le texte a remettre n est plus dans ${f})`); absentes++; continue; }
      const neuf = texte.replace(a, b);
      writeFileSync(path.join(racine, f), crlf ? neuf.replace(/\n/g, '\r\n') : neuf);
      const r = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      writeFileSync(path.join(racine, f), gardes.get(f));
      if (r.status === 0) { console.log(`MUETTE   ${nom}`); muettes++; } else console.log(`CRIEE    ${nom}`);
    }
  } finally {
    for (const [f, b] of gardes) writeFileSync(path.join(racine, f), b);
  }
  const intacts = fichiers.every((f) => md5(f) === avant.get(f));
  console.log(`\n${PANNES.length - muettes - absentes}/${PANNES.length} fautes criees${intacts ? ', fichiers rendus intacts' : ', FICHIERS ALTERES'}.`);
  process.exit(muettes || absentes || !intacts ? 1 : 0);
}

let ko = 0;
let n = 0;
const dit = (nom, attendu, obtenu) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${JSON.stringify(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

/* ══ ① LA RÈGLE PURE ════════════════════════════════════════════════════ */
const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-album-'));
let r;
try {
  const sortie = path.join(dossier, 'harnais.mjs');
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-l-album-de-la-tete.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    banner: { js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };` },
  });
  r = (await import(pathToFileURL(sortie).href)).resultat;
} finally {
  rmSync(dossier, { recursive: true, force: true });
}

const k = r.constantes;
dit('pur : le compartiment album, la table album_de_la_tete', ['album', 'album_de_la_tete'], [k.compartiment, k.table]);
dit('pur : douze mois sans accord, trente jours après la fin d un droit, dix minutes par adresse', [12, 30, 600], [k.garde, k.apres, k.adresse]);
dit('pur : le site lit « vitrine », l Atelier lit « réseaux », six paires au plus', ['vitrine', 'reseaux', 6], [k.site, k.atelier, k.auPlus]);
dit('pur : le terme d un accord sans champ est celui de la fiche (24 mois)', [24, 24], k.sansTerme);
dit('pur : 1 600 px, 4 Mo au plus (le plafond du compartiment)', [1600, 4000000], [k.cote, k.octets]);

dit('pur droit (vitrine, 3 décembre 2026) : chaque fiche inventée a sa raison', {
  vide: 'aucun-document', nulle: 'aucun-document', tableau: 'aucun-document', bonne: 'valable', reseauxSeul: 'usage-absent', vitrineSeule: 'valable',
  usagesTexte: 'usage-absent', retiree: 'retire', retireeVrai: 'retire', retireeVide: 'valable', retireeZero: 'valable', sansSignature: 'sans-signature',
  signatureCourte: 'sans-signature', sansNom: 'sans-nom', nomTabulation: 'sans-nom', sansDate: 'sans-date', dateFausse: 'sans-date', dateAncienne: 'sans-date',
  termeTexte: 'terme-illisible', termeDecimal: 'terme-illisible', termeZero: 'terme-illisible', sansTerme: 'valable', termeNul: 'valable', expiree: 'expire',
  debordement: 'valable', mineureSansParent: 'mineure-sans-parent', mineureAvecParent: 'valable', mineureCourte: 'mineure-sans-parent', majeureDuJour: 'valable',
  mineureDemain: 'mineure-sans-parent', naissanceSansAn: 'valable', aLaMainSeulement: 'aucun-document', resigneeLe4: 'valable',
}, r.droit);
dit('pur droit : valable jusqu au dernier jour du terme (cinq ans), expiré le lendemain', [{ valable: true, raison: 'valable', jusquAu: '2031-09-06' }, 'expire'], [r.bornes.finBonne, r.bornes.lendemain]);
dit('pur droit : un 31 août plus six mois déborde comme Date (3 mars 2027)', ['valable', 'expire'], r.bornes.debordement);
dit('pur droit : majeure le jour de ses dix-huit ans, mineure la veille', ['valable', 'mineure-sans-parent'], [r.bornes.majeureDuJour, r.bornes.mineureDemain]);
dit('pur droit : JAMAIS plus permissif que le juge de la fiche (accordePour, terme compris), sur tous les cas', [], r.plusPermissif);
dit('pur droit : le terme est celui de expireLe (droit-image) pour tout accord lisible', r.termes.map(([nm, , b]) => [nm, b, b]), r.termes);
dit('pur droit : les dates posées à la main valent pour la fiche, PAS pour l album', [true, 'aucun-document'], [r.aLaMain.fiche, r.aLaMain.album]);
dit('pur album : un droit vitrine, réseaux ou Couronne fait une photo consentie ; la simulation seule, non', [{ consentie: true, jusquAu: '2031-09-06' }, { consentie: false }], [r.album.bonne, r.album.simulation]);

const s = r.site;
dit('pur site : choisie, droit vitrine valable : oui', 'oui', s['choisie/bonne']);
dit('pur site : la paire non choisie ne sort pas', 'pas-choisie', s['nonChoisie/bonne']);
dit('pur site : il manque l après', 'paire-incomplete', s['sansApres/bonne']);
dit('pur site : une photo reprise après le choix ne sort plus', 'photo-changee', s['apresReprise/bonne']);
dit('pur site : un chemin qui n est pas de l album', 'paire-incomplete', s['cheminFaux/bonne']);
dit('pur site : réseaux seulement : pas le site', 'usage-absent', s['choisie/reseauxSeul']);
dit('pur site : retirée, expirée, mineure sans parent : non ; mineure avec parent : oui', ['retire', 'expire', 'mineure-sans-parent', 'oui'], [s['choisie/retiree'], s['choisie/expiree'], s['choisie/mineureSansParent'], s['choisie/mineureAvecParent']]);
dit('pur site : un choix sans jour, en texte, ou sans les deux chemins : non', ['pas-choisie', 'pas-choisie', 'photo-changee'], [s['siteSansJour/bonne'], s['siteTexte/bonne'], s['siteSansChemins/bonne']]);
dit('pur site : signée à nouveau après le choix : la paire attend un nouveau choix', ['choix-avant-la-signature', 'choix-avant-la-signature'], [s['choisieLe1/resigneeLe4'], r.siteLe5.resigneeLe4 === 'oui' ? 'oui' : s['choisieLe1/resigneeLe4']]);
dit('pur site : choisie le 3, signée le 4 : le 5, elle attend aussi', 'choix-avant-la-signature', r.siteLe5.resigneeLe4);
dit('pur site : la direction peut choisir (vitrine, deux photos) ; pas sur réseaux seul ; pas sans l après', [true, false, false], r.choisissable);
dit('pur atelier : réseaux oui ; vitrine seule non ; une photo suffit ; sans photo non ; retirée non',
  [{ oui: true, raison: 'oui' }, { oui: false, raison: 'usage-absent' }, { oui: true, raison: 'oui' }, { oui: false, raison: 'paire-incomplete' }, { oui: false, raison: 'retire' }], r.atelier);

const g = r.garde;
dit('pur garde : consentie (même réseaux seul) : tant que le droit vaut', [{ jusquAu: null, raison: 'consentie' }, { jusquAu: null, raison: 'consentie' }], [g.consentie, g.consentieReseauxSeul]);
dit('pur garde : sans accord, ou simulation seule, ou document incomplet : douze mois après la séance',
  [{ jusquAu: '2027-12-03', raison: 'sans-accord' }, { jusquAu: '2027-12-03', raison: 'sans-accord' }, { jusquAu: '2027-12-03', raison: 'sans-accord' }], [g.sansAccord, g.simulationSeule, g.incomplete]);
dit('pur garde : retirée tard : trente jours après le retrait ; retirée tôt : la séance plus douze mois',
  [{ jusquAu: '2027-12-20', raison: 'apres-le-droit' }, { jusquAu: '2027-12-03', raison: 'apres-le-droit' }], [g.retireeTard, g.retireeTot]);
dit('pur garde : expirée sur une vieille séance : trente jours après le terme (plus tard que la séance plus douze mois)', { jusquAu: '2022-02-09', raison: 'apres-le-droit' }, g.expireeVieille);
dit('pur garde : un retrait sans date se compte du jour (jamais effacé en avance)', { jusquAu: '2028-07-01', raison: 'apres-le-droit' }, g.retireeVraiVieille);
dit('pur garde : une séance sans date ne s efface jamais seule', { jusquAu: null, raison: 'jour-illisible' }, g.jourIllisible);
dit('pur effacer : pas le dernier jour, le lendemain oui ; consentie non ; sans date non ; un retrait d hier n efface rien, trente et un jours plus tard oui',
  { leJourMeme: false, leLendemain: true, consentieDansDixAns: false, sansDate: false, retireeErreurLeLendemain: false, retireeTrenteEtUn: true }, r.effacer);

const ge = r.gestes;
dit('pur gestes : la paire naît « alb-<rendez-vous> » ; reprendre rend l ancienne ; poser l après ne rend rien ; retirer rend le chemin et quitte le site',
  { pose1: ['alb-rdv9', true, null], pose2: [true, true], pose3: [true, null], ote: [false, false, true, true] }, ge);
dit('pur chemins : seances/<32 signes>.jpg, sans identifiant ; les autres formes refusées ; trop court : refusé',
  [`seances/${'a'.repeat(32)}.jpg`, [true, false, false, false], 'Un chemin d’album veut au moins vingt-quatre signes tirés au hasard.'], [r.chemins.A, r.chemins.forme, r.chemins.jette]);
dit('pur file : rien sans réseau ; le plus ancien d abord ; ce qui attend son heure attend',
  [[], ['1', '2'], ['3', '1', '2']], [r.file.horsLigne, r.file.enLigne, r.file.plusTard]);
dit('pur file : 30 s, puis le double, jamais plus d une demi-heure', [30, 60, 120, 960, 1800, 1800], r.file.attentes);
dit('pur légende : les gestes sans doublon, la durée ; sans geste, la Maison ; jamais un prénom',
  [{ geste: 'Le Souffle (lavage) · Retouche', detail: 'Une séance de 3 h 30' }, { geste: 'Un soin de la Maison', detail: 'Une séance' }, { geste: 'Un soin de la Maison', detail: 'Une séance de 1 h' }], r.legende);
const phrases = r.phrases.join(' ');
dit('pur phrases : la fiche dit la place et la garde, sans « ! » ni émoji', [false, false, true], [phrases.includes('!'), /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(phrases), r.phrases.every((x) => x.length > 10)]);
dit('pur phrases : ce que la fiche dit de six paires', [
  'Sur le site de la Maison, avec son droit à l’image.',
  'Son droit à l’image permet le site : la direction choisit.',
  'Reste au Trône, pour l’équipe : aucun droit à l’image signé.',
  'Une photo a été reprise depuis le choix : elle a quitté le site, à choisir de nouveau.',
  'Reste au Trône, pour l’équipe : il manque une des deux photos.',
  'Reste au Trône, pour l’équipe : son droit à l’image est retiré.',
  'Gardée tant que son droit à l’image vaut.',
  'Gardée au Trône jusqu’au 03/12/2027, puis effacée.',
  'Gardée : sa date est illisible, rien ne s’efface seul.',
], r.phrases.slice(0, 9));

/* ══ ② LE CÂBLAGE ═══════════════════════════════════════════════════════ */
const pur = lis(PUR);
const mod = lis(MODULE);
const prise = lis(PRISE);
const album = lis(ALBUM);
const css = lis(CSS);
const carnet = lis(CARNET);
const fiche = lis(FICHE);
const consult = lis(CONSULT);
const atelier = lis(ATELIER);
const site = lis(SITE);
const siteSansCommentaires = site.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const siteMain = lis(SITE_MAIN);
const genere = lis(GENERE);
const actions = lis('src/apps/trone/routes/clients/actions.tsx');

dit('pur : la règle n importe rien qu un type (droit-image)', ["import type { AccordImage, CleUsage } from './droit-image';"], pur.match(/^import .*$/gm));
dit('Carnet : la prise vit dans son composant, un seul point d appel, sous la ligne du rendez-vous', [1, 1], [(carnet.match(/<PhotosDeLaSeance /g) ?? []).length, (carnet.match(/import \{ PhotosDeLaSeance \} from '\.\/PhotosDeLaSeance';/g) ?? []).length]);
const termine = carnet.slice(carnet.indexOf('const termineLaSeance = '), carnet.indexOf('const honoreDuDoigt = '));
dit('Carnet : le geste qui termine la séance n attend aucune photo (rien de l album dedans)', [true, false, false], [termine.length > 100, /photo|album/i.test(termine), /photo|album/i.test(carnet.slice(carnet.indexOf('const honoreDuDoigt = '), carnet.indexOf('const annuleDuDoigt = ')))]);
dit('PayAppointmentModal et actions.tsx ne sont pas touchés (session sœur)', false, /album|PhotosDeLaSeance/.test(actions));
dit('prise : séance du jour du salon, honorée, avec fiche ; l après ouvre l appareil, l avant laisse la galerie',
  [true, true, true],
  [prise.includes("if (!rdv.clientId || rdv.status !== 'honoré' || rdv.date !== momentDuSalon().jour) return null;"), prise.includes("{...(m === 'apres' ? { capture: 'environment' as const } : {})}"), prise.includes('accept="image/*"')]);
dit('prise : la photo part par la file (prendsLaPhoto), jamais d envoi direct depuis l écran', [true, false], [prise.includes('await prendsLaPhoto({'), /storage|supabase/.test(prise)]);
dit('fiche et consultation : l album, une ligne chacune', [1, 1], [(fiche.match(/<AlbumDeLaTete client=\{client\} \/>/g) ?? []).length, (consult.match(/<AlbumDeLaTete client=\{client\} \/>/g) ?? []).length]);
dit('Atelier : un onglet « Avant / après » qui ne montre que AlbumDeLAtelier', [true, true], [atelier.includes("{ value: 'album', label: 'Avant / après' },"), atelier.includes("{onglet === 'album' && <AlbumDeLAtelier />}")]);
const partAtelier = album.slice(album.indexOf('export function AlbumDeLAtelier'));
dit('Atelier : seulement ce que aLAtelier permet (réseaux), sans prénom ni nom', [true, false], [partAtelier.includes('aLAtelier(p, fiches.get(p.clientId), jour).oui'), /\.name\b|\.prenom\b|phone|telephone/i.test(partAtelier)]);
dit('fiche : « Montrer sur le site » à la direction seule, et seulement si la paire peut être choisie', true, album.includes('{direction && !site.oui && choisissable && ('));
dit('fiche : la légende vient du catalogue (nomDuSoinDit, durée), jamais tapée', [true, false], [album.includes('legendeDuSite(soins)') && album.includes('nomDuSoinDit(s)'), /<input|<Textarea|<Input/.test(album)]);
dit('module : un nom tiré au hasard, sans écraser, dix minutes par adresse, aucune adresse publique',
  [true, true, true, false],
  [mod.includes('id: a, chemin: cheminDeLAlbum(a), moment: o.moment,'), mod.includes("upload(e.chemin, e.blob, { contentType: 'image/jpeg', upsert: false,"), mod.includes('createSignedUrls(manquent, DUREE_DE_L_ADRESSE_S)'), /getPublicUrl|public:\s*true/.test(mod + album + prise + site)]);
dit('module : la file vit dans IndexedDB, repart au retour du réseau, l onglet en pause ne fait rien',
  [true, true, true], [mod.includes("indexedDB.open(BASE, 1)"), mod.includes("window.addEventListener('online', () => { void videLaFile(); });"), mod.includes('if (enCours || !supabase || ongletEnPause()) return;')]);
dit('module : la garde juge avec la fiche, une fois par jour, vingt au plus, les fichiers avant la ligne',
  [true, true, true, true], [mod.includes('.filter((p) => fiches.has(p.clientId) && aEffacer(p,'), mod.includes('localStorage.getItem(GARDE_DU_JOUR) === jour'), mod.includes('.slice(0, 20);'), /remove\(chemins\)[\s\S]{0,200}if \(error\) continue;[\s\S]{0,200}albumStore\.set/.test(mod)]);
dit('module : le jour de la garde est celui du salon, pas l horloge du poste', [true, false], [mod.includes('const jour = momentDuSalon().jour;'), /todayISO\(\)|getDate\(\)/.test(mod)]);
dit('site : la section s écrit cachée, vide, sans ancre, quand le registre n a pas de paire', true, genere.includes('if (!AVANT_APRES?.length) return `<section class="aa" data-album-du-site hidden><div class="conteneur">'));
dit('site : lu en direct par album_du_site et des adresses signées de dix minutes ; rien par innerHTML',
  [true, true, true, false], [site.includes('/rest/v1/rpc/album_du_site'), site.includes('/storage/v1/object/sign/${COMPARTIMENT}'), site.includes('const DUREE_S = 600;'), /innerHTML|insertAdjacentHTML|outerHTML/.test(siteSansCommentaires)]);
dit('site : la page charge le lecteur seulement si la section existe, quand le navigateur souffle', true,
  siteMain.includes("const albumDuSite = document.querySelector<HTMLElement>('[data-album-du-site]');") && siteMain.includes("void import('./album-du-site').then((m) => m.montreLAlbum(albumDuSite))"));
dit('site : la bibliothèque Supabase ne se charge pas pour la section', false, /from '\.\.\/\.\.\/shared\/supabase'|@supabase/.test(site));
dit('marque : aucun cuivre en couleur de texte, rayons de 2 à 4 px, Jost et Cormorant seulement',
  [false, [], []], [/(^|[;{\s])color:\s*var\(--(color-copper|copper-[0-9]+)/m.test(css), [...css.matchAll(/border-radius:\s*(\d+)px/g)].map((x) => Number(x[1])).filter((x) => x < 2 || x > 4), [...css.matchAll(/font(?:-family)?:[^;]*?(var\(--[a-z-]+\)|'[^']+'|"[^"]+")/g)].map((x) => x[1]).filter((f) => !['var(--font-sans)', 'var(--font-serif)'].includes(f))]);
const textes = [prise, album, mod, site].join('\n');
dit('copie : ni « ! » dans un texte, ni émoji', [[], false], [[...textes.matchAll(/['`’]([^'`\n]*[A-Za-zé] ?!)['`]/g)].map((x) => x[1]), /[\u{1F300}-\u{1FAFF}]/u.test(textes)]);

/* ══ ③ LA MIGRATION 0275, LUE ═══════════════════════════════════════════ */
const SQL = lis(SQL_F);
const sansCommentaires = SQL.replace(/--[^\n]*/g, '');
dit('0275 : le compartiment album, privé, 4 Mo, images seulement, remis privé s il existait',
  true, SQL.includes("values ('album', 'album', false, 4000000, array['image/jpeg', 'image/png', 'image/webp'])") && SQL.includes('on conflict (id) do update set public = false,'));
dit('0275 : cinq règles du compartiment, aucune de mise à jour', [['album_equipe_voit', 'select'], ['album_elle_voit', 'select'], ['album_le_site_voit', 'select'], ['album_equipe_depose', 'insert'], ['album_equipe_retire', 'delete']],
  [...sansCommentaires.matchAll(/create policy (album_\w+) on storage\.objects for (\w+)/g)].map((x) => [x[1], x[2]]));
dit('0275 : le visiteur ne lit que par album_peut_paraitre ; le dépôt veut la forme du chemin',
  [true, true], [SQL.includes("create policy album_le_site_voit on storage.objects for select to anon, authenticated\n  using (bucket_id = 'album' and public.album_peut_paraitre(name));"), SQL.includes("with check (bucket_id = 'album' and public.is_staff() and name ~ '^seances/[a-z0-9]{24,64}\\.jpg$');")]);
dit('0275 : la table, la RLS, deux règles, quatre déclencheurs, le direct', [true, true, 2, 4, true], [
  SQL.includes('create table if not exists public.album_de_la_tete (\n  id         text primary key,\n  branch_id  text,\n  data       jsonb not null'),
  SQL.includes('alter table public.album_de_la_tete enable row level security;'),
  (sansCommentaires.match(/create policy \w+ on public\.album_de_la_tete/g) ?? []).length,
  (sansCommentaires.match(/create trigger \w+ before (?:update|insert or update) on public\.album_de_la_tete/g) ?? []).length,
  SQL.includes("execute 'alter publication supabase_realtime add table public.album_de_la_tete';"),
]);
dit('0275 : les déclencheurs de 0262 encadrent les autres (a_rien_a_ecrire, …, z_l_heure_ne_bouge_pas)', ['a_rien_a_ecrire', 'album_de_la_tete_touch', 'album_le_site_est_a_la_direction', 'z_l_heure_ne_bouge_pas'],
  [...sansCommentaires.matchAll(/create trigger (\w+) before/g)].map((x) => x[1]).sort());
dit('0275 : les sept juges et le déclencheur du site sont fermés au navigateur ; album_du_site et album_peut_paraitre ouverts au visiteur', [8, true, true],
  [(sansCommentaires.match(/revoke all on function public\.album_\w+\([^)]*\) from public, anon, authenticated;/g) ?? []).length,
    SQL.includes('grant execute on function public.album_du_site() to anon, authenticated;'), SQL.includes('grant execute on function public.album_peut_paraitre(text) to anon, authenticated;')]);
dit('0275 : ni secret, ni adresse, ni effacement de fichier par SQL, ni COMMIT', [false, false, false, false],
  [/eyJ[A-Za-z0-9_-]{10,}|service_role_key|sk_live|secret\s*=/.test(SQL), /https?:\/\/|supabase\.co|github\.io/.test(sansCommentaires), /delete\s+from\s+storage\./i.test(sansCommentaires), /\bcommit\b/i.test(sansCommentaires)]);
dit('0275 : un banc intérieur, puis une relecture de contrôle à la fin', [true, true], [SQL.includes('do $banc$') && SQL.includes("raise exception 'BANC 0275 :"), /-- ── 7\. CONTRÔLE[\s\S]*public\.album_du_site\(\)\s+as paires_au_site;\s*$/.test(SQL)]);

/* ══ ④ LA MIGRATION 0275, JOUÉE DANS PGLITE ═════════════════════════════ */
const chargePGlite = async () => {
  const d = process.env.BANC_PGLITE;
  if (!d) return null;
  try { const m = await import(pathToFileURL(path.join(d, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};
const U = { dir: '00000000-0000-0000-0000-00000000000a', m1: '00000000-0000-0000-0000-000000000001', cli: '00000000-0000-0000-0000-00000000000c' };
/* La maquette : les rôles du navigateur, l'identité, le personnel, les aides
   de la base servie (is_staff, est_direction, est_ma_tete ; les deux
   déclencheurs de 0262 réduits à « rends la ligne »), les fiches, et le
   schéma `storage` de Supabase réduit à ce que 0275 touche. */
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  create table public.staff (user_id uuid primary key, role text);
  insert into public.staff values ('${U.dir}', 'souverain'), ('${U.m1}', 'maitre');
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  create function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')) $$;
  create function public.est_ma_tete(cible text) returns boolean language sql stable security definer set search_path = public as $$ select cible = (auth.uid())::text $$;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
  create function public.a_rien_a_ecrire() returns trigger language plpgsql as $$ begin return new; end $$;
  create function public.l_heure_ne_bouge_pas() returns trigger language plpgsql as $$ begin return new; end $$;
  create table public.clients (id text primary key, branch_id text, data jsonb not null default '{}', updated_at timestamptz not null default now());
  alter table public.clients enable row level security;
  create policy cli_staff on public.clients for all to authenticated using (is_staff()) with check (is_staff());
  create policy cli_sel on public.clients for select to authenticated using (est_ma_tete(id));
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  insert into storage.buckets (id, name, public) values ('site', 'site', true);
  create table storage.objects (id bigserial primary key, bucket_id text references storage.buckets (id), name text, owner uuid);
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  grant usage, select on all sequences in schema storage to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
  alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;
const SIG = 's'.repeat(64);
const ch = (x) => `seances/${x.repeat(32)}.jpg`;
const accordSql = (x = {}) => JSON.stringify({ accordImage: { at: '2026-09-06', usages: ['vitrine', 'reseaux'], signePar: 'Signataire', signature: SIG, version: 'v2', mois: 1200, ...x } });
/* Un terme de cent ans : le scénario ne dépend pas du jour où le banc tourne
   (la base juge au jour du salon, `album_jour_du_salon()`). */
const paireSql = (cli, a, b, choisie) => JSON.stringify({ clientId: cli, rdvId: `r-${a}`, jour: '2026-12-01', avant: { chemin: ch(a), prisLe: 'x' }, apres: { chemin: ch(b), prisLe: 'y' },
  ...(choisie ? { site: { le: '2026-12-02T10:00:00Z', geste: 'Un geste', detail: 'Une séance', avant: ch(a), apres: ch(b) } } : {}) });

async function joue(PGlite, sql, jumeaux) {
  const base = new PGlite();
  await base.exec(MAQUETTE);
  try { await base.exec('create publication supabase_realtime;'); } catch { /* la maquette s'en passe */ }
  const r = { erreur: null };
  try { const res = await base.exec(sql); r.controle = res[res.length - 1]?.rows?.[0] ?? null; } catch (e) { r.erreur = String(e?.message ?? e).slice(0, 200); await base.close(); return r; }
  try { await base.exec(sql); r.rejoue = 'passe'; } catch (e) { r.rejoue = String(e?.message ?? e).slice(0, 160); }
  const q = async (s, p = []) => (await base.query(s, p)).rows;
  const comme = async (qui, s, p = []) => {
    await base.exec(qui === 'anon' ? `set role anon; select set_config('request.jwt.claim.sub', '', false);`
      : `set role authenticated; select set_config('request.jwt.claim.sub', '${U[qui]}', false);`);
    try { return await q(s, p); } catch (e) { return { erreur: String(e?.message ?? e).slice(0, 120) }; } finally { await base.exec('reset role;'); }
  };
  const noms = async (qui) => { const x = await comme(qui, `select name from storage.objects where bucket_id = 'album' order by name`); return Array.isArray(x) ? x.map((y) => y.name) : x; };
  const lettres = (l) => (Array.isArray(l) ? l.map((x) => x.slice(8, 9)).join('') : l);

  /* Les jumeaux : la même raison que le Trône, sur chaque cas. */
  r.ecartsDroit = [];
  for (const c of jumeaux.droit) {
    const [x] = await q('select public.album_droit($1::jsonb, $2, $3::date) as r', [JSON.stringify(jumeaux.fiches[c.fiche] ?? {}), c.usage, c.jour]);
    if (x.r !== c.raison) r.ecartsDroit.push(`${c.fiche}/${c.usage}/${c.jour} : base ${x.r}, Trône ${c.raison}`);
  }
  r.ecartsSite = [];
  for (const c of jumeaux.site) {
    const [x] = await q('select public.album_sur_le_site($1::jsonb, $2::jsonb, $3::date) as r', [JSON.stringify(jumeaux.paires[c.paire]), JSON.stringify(jumeaux.fiches[c.fiche] ?? {}), c.jour]);
    if (x.r !== c.raison) r.ecartsSite.push(`${c.paire}/${c.fiche}/${c.jour} : base ${x.r}, Trône ${c.raison}`);
  }
  r.nDroit = jumeaux.droit.length;
  r.nSite = jumeaux.site.length;

  /* Le monde : quatre paires, huit fichiers, un fichier d'un autre compartiment. */
  await q(`insert into public.clients (id, data) values ('c-ok', $1::jsonb), ('c-sans', '{}'::jsonb), ($2, $3::jsonb)`, [accordSql(), U.cli, accordSql()]);
  await q(`insert into public.album_de_la_tete (id, branch_id, data) values ('alb-1', 'b', $1::jsonb), ('alb-2', 'b', $2::jsonb), ('alb-3', 'b', $3::jsonb), ('alb-4', 'b', $4::jsonb)`,
    [paireSql('c-ok', 'a', 'b', true), paireSql('c-sans', 'c', 'd', true), paireSql('c-ok', 'e', 'f', false), paireSql(U.cli, 'g', 'h', true)]);
  await q(`insert into storage.objects (bucket_id, name) select 'album', 'seances/' || repeat(x, 32) || '.jpg' from unnest(array['a','b','c','d','e','f','g','h']) x`);
  await q(`insert into storage.objects (bucket_id, name) values ('site', 'accueil.jpg')`);

  r.P1 = { anon: lettres(await noms('anon')), equipe: lettres(await noms('m1')), cliente: lettres(await noms('cli')) };
  const lu = await comme('anon', 'select public.album_du_site() as a');
  const paires = Array.isArray(lu) ? lu[0].a : lu;
  r.P2 = { n: Array.isArray(paires) ? paires.length : paires, cles: Array.isArray(paires) ? [...new Set(paires.map((p) => Object.keys(p).sort().join(',')))] : null,
    rienDeLaFiche: !JSON.stringify(paires).includes('c-ok') && !JSON.stringify(paires).includes(U.cli) && !JSON.stringify(paires).includes('r-') };
  r.P2table = { anon: await comme('anon', 'select id from public.album_de_la_tete'), cliente: (await comme('cli', 'select id from public.album_de_la_tete order by id')).map?.((x) => x.id), equipe: (await comme('m1', 'select id from public.album_de_la_tete')).length };

  /* P3 · Elle retire son accord : la porte se ferme à l'instant. */
  await q(`update public.clients set data = jsonb_set(data, '{accordImage,retireLe}', '"2026-12-02"') where id = 'c-ok'`);
  const lu3 = await comme('anon', 'select public.album_du_site() as a');
  r.P3 = { anon: lettres(await noms('anon')), site: Array.isArray(lu3) ? lu3[0].a.length : lu3, equipe: lettres(await noms('m1')) };
  /* P4 · Le terme échu ferme aussi ; la cliente voit toujours les siennes. */
  await q(`update public.clients set data = $1::jsonb where id = $2`, [accordSql({ at: '2020-01-10', mois: 24 }), U.cli]);
  r.P4 = { anon: lettres(await noms('anon')), cliente: lettres(await noms('cli')) };
  /* P5 · Signée à nouveau : l'ancien choix ne revient pas seul. */
  await q(`update public.clients set data = $1::jsonb where id = $2`, [accordSql({ at: '2026-12-03' }), U.cli]);
  r.P5 = lettres(await noms('anon'));
  /* P6 · La direction choisit de nouveau : la paire revient ; une photo reprise la refait sortir. */
  await comme('dir', `update public.album_de_la_tete set data = jsonb_set(data, '{site,le}', '"2026-12-03T11:00:00Z"') where id = 'alb-4' returning id`);
  r.P6 = { revient: lettres(await noms('anon')) };
  await comme('m1', `update public.album_de_la_tete set data = jsonb_set(data, '{apres,chemin}', to_jsonb('seances/' || repeat('k', 32) || '.jpg')) where id = 'alb-4' returning id`);
  await q(`insert into storage.objects (bucket_id, name) values ('album', 'seances/' || repeat('k', 32) || '.jpg')`);
  r.P6.reprise = lettres(await noms('anon'));

  /* P7 · Le choix du site est à la direction. */
  const site = async (id) => (await q(`select data->'site' as s from public.album_de_la_tete where id = $1`, [id]))[0]?.s ?? null;
  await comme('m1', `insert into public.album_de_la_tete (id, branch_id, data) values ('alb-5', 'b', $1::jsonb) returning id`, [paireSql('c-ok', 'm', 'n', true)]);
  const apresInsert = await site('alb-5');
  await comme('dir', `update public.album_de_la_tete set data = jsonb_set(data, '{site}', $1::jsonb) where id = 'alb-5' returning id`, [JSON.stringify({ le: '2026-12-03T12:00:00Z', avant: ch('m'), apres: ch('n'), geste: 'g', detail: 'd' })]);
  const parLaDirection = await site('alb-5');
  await comme('m1', `update public.album_de_la_tete set data = jsonb_set(data, '{site,le}', '"2030-01-01"') where id = 'alb-5' returning id`);
  const apresLeMaitre = await site('alb-5');
  await comme('m1', `update public.album_de_la_tete set data = data - 'site' where id = 'alb-5' returning id`);
  const effaceParLeMaitre = await site('alb-5');
  r.P7 = { insertSansSite: apresInsert, direction: parLaDirection?.le ?? null, maitreChange: apresLeMaitre?.le ?? null, maitreEfface: effaceParLeMaitre?.le ?? null };

  /* P8 · Déposer, retirer. */
  const depose = async (qui, nom) => { const x = await comme(qui, `insert into storage.objects (bucket_id, name) values ('album', $1) returning name`, [nom]); return Array.isArray(x) ? x.length : 'refusé'; };
  const retire = async (qui, nom) => { const x = await comme(qui, `delete from storage.objects where bucket_id = 'album' and name = $1 returning name`, [nom]); return Array.isArray(x) ? x.length : 'refusé'; };
  r.P8 = {
    equipeBonNom: await depose('m1', ch('p')), equipeMauvaisNom: await depose('m1', 'c-ok/r-1/avant.jpg'), visiteur: await depose('anon', ch('q')), cliente: await depose('cli', ch('r')),
    visiteurRetire: await retire('anon', ch('a')), clienteRetire: await retire('cli', ch('g')), equipeRetire: await retire('m1', ch('p')),
    clienteEcritLaTable: Array.isArray(await comme('cli', `insert into public.album_de_la_tete (id, data) values ('alb-9', '{}') returning id`)) ? 'permis' : 'refusé',
    visiteurLitLeSite: Array.isArray(await comme('anon', `select name from storage.objects where bucket_id = 'site'`)) ? (await comme('anon', `select name from storage.objects where bucket_id = 'site'`)).length : 'refusé',
  };
  /* P9 · Les droits des fonctions. */
  r.P9 = (await q(`select has_function_privilege('anon', 'public.album_droit(jsonb, text, date)', 'execute') as a1,
    has_function_privilege('authenticated', 'public.album_sur_le_site(jsonb, jsonb, date)', 'execute') as a2,
    has_function_privilege('anon', 'public.album_du_site()', 'execute') as a3,
    has_function_privilege('anon', 'public.album_peut_paraitre(text)', 'execute') as a4,
    has_function_privilege('anon', 'public.album_est_a_moi(text)', 'execute') as a5,
    has_function_privilege('authenticated', 'public.album_le_site_est_a_la_direction()', 'execute') as a6`))[0];
  await base.close();
  return r;
}

/* Le harnais a posé un faux `window` pour les magasins du Trône : PGlite
   s'y croirait dans un navigateur. On le retire avant de le charger. */
delete globalThis.window;
delete globalThis.document;
delete globalThis.CustomEvent;
const PGlite = await chargePGlite();
if (!PGlite) {
  console.log('SAUTE la migration jouée dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const x = await joue(PGlite, SQL, r.jumeaux);
  dit('PGlite : 0275 passe sur la maquette, banc intérieur compris', null, x.erreur);
  if (!x.erreur) {
    dit('PGlite : rejouée, elle passe', 'passe', x.rejoue);
    const c = x.controle ?? {};
    dit('PGlite : la relecture de contrôle (privé, 4 Mo, 5 règles, RLS, 2 règles, 4 déclencheurs, direct, rien au site)',
      [false, 4000000, 5, true, 2, 4, true, []],
      [c.ouvert_au_public, Number(c.taille_max), Number(c.regles_du_compartiment), c.table_protegee, Number(c.regles_de_la_table), Number(c.declencheurs), c.direct, c.paires_au_site]);
    dit(`PGlite : le juge du droit de la base rend la raison du Trône sur les ${x.nDroit} cas`, [], x.ecartsDroit.slice(0, 8));
    dit(`PGlite : le juge du site de la base rend la raison du Trône sur les ${x.nSite} cas`, [], x.ecartsSite.slice(0, 8));
    dit('PGlite P1 : le visiteur ne voit que la paire consentie ET choisie ; l équipe voit tout ; la cliente voit les siennes (et ce que le site montre)',
      { anon: 'abgh', equipe: 'abcdefgh', cliente: 'abgh' }, x.P1);
    dit('PGlite P2 : le site lit deux paires, quatre clés (avant, après, détail, geste), rien de la fiche ni du rendez-vous',
      { n: 2, cles: ['apres,avant,detail,geste'], rienDeLaFiche: true }, x.P2);
    dit('PGlite P2 : la table : rien au visiteur, ses paires à la cliente, tout à l équipe', { anon: [], cliente: ['alb-4'], equipe: 4 }, x.P2table);
    dit('PGlite P3 : un retrait ferme la porte à l instant ; l équipe garde tout', { anon: 'gh', site: 1, equipe: 'abcdefgh' }, x.P3);
    dit('PGlite P4 : le terme échu ferme aussi ; la cliente voit toujours les siennes', { anon: '', cliente: 'gh' }, x.P4);
    dit('PGlite P5 : signée à nouveau, l ancien choix ne revient pas seul', '', x.P5);
    dit('PGlite P6 : choisie de nouveau par la direction : elle revient ; une photo reprise par l équipe : elle sort', { revient: 'gh', reprise: '' }, x.P6);
    dit('PGlite P7 : le choix du site est à la direction (posé, changé, effacé par l équipe : rendu tel quel)',
      { insertSansSite: null, direction: '2026-12-03T12:00:00Z', maitreChange: '2026-12-03T12:00:00Z', maitreEfface: '2026-12-03T12:00:00Z' }, x.P7);
    dit('PGlite P8 : l équipe dépose un bon nom, jamais un autre ; ni le visiteur ni la cliente ne déposent ni ne retirent ; l équipe retire',
      { equipeBonNom: 1, equipeMauvaisNom: 'refusé', visiteur: 'refusé', cliente: 'refusé', visiteurRetire: 0, clienteRetire: 0, equipeRetire: 1, clienteEcritLaTable: 'refusé', visiteurLitLeSite: 0 }, x.P8);
    dit('PGlite P9 : les juges fermés au navigateur ; le site et sa porte ouverts au visiteur ; la porte de la cliente fermée au visiteur',
      { a1: false, a2: false, a3: true, a4: true, a5: false, a6: false }, x.P9);
  }
}

console.log(`\n${n - ko}/${n} épreuves${ko ? ` · ${ko} en échec` : ''}${PGlite ? '' : ' (PGlite sauté)'}.`);
process.exit(ko ? 1 : 0);
