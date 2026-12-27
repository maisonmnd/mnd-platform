import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { createGzip } from 'node:zlib';
import {
  DEJA_FAITE_MS, GARDER_PAR_DEFAUT, MORCEAU_VISE_OCTETS, NOM_D_ARCHIVE, NOTE_REUSSIE, NOTE_TENTATIVE,
  REQUETE_DES_TABLES, REQUETE_DU_SCHEMA, REQUETE_DU_STOCKAGE, TABLES_EN_MORCEAUX, TABLES_LAISSEES, VERSION,
  ErreurSituee, estTropLongue, lignesParTranche, lotsDuCliche, recomposeLaLigne,
  requeteDeLaColonneEntiere, requeteDeLaTete, requeteDesMorceaux, requeteDUneTranche,
  adresseDuProjet, archivesAEffacer, chiffreur, clePubliqueDe, clesDuProjet, cleDeLaLigne, clientDeGestion,
  clientDuStockage, compteur, depotQuiContient, dossiersOneDrive, empreinte, estSous, fichiersOrphelins, idDuFichier,
  manifeste, nomDeLArchive, nomDuManifeste, pageSuivante, premierePage, refDeLAdresse, requeteDePage,
  requeteDeLaNote, scelle, scelleUnBloc,
} from './sauvegarde-commun.mjs';

/* LA SAUVEGARDE HORS DE SUPABASE, CHAQUE NUIT (26 novembre 2026).

   « Sauvegarder hors de Supabase, et essayer une restauration » (audit du
   Trône, validé par Yéman). La sauvegarde de nuit vivait dans la base même
   qu'elle protège ; ce script en sort une copie SCELLÉE, chaque nuit, dans un
   dossier OneDrive (hors du dépôt) : toutes les tables du schéma public, les
   comptes de connexion (auth.users et auth.identities, empreintes des mots
   de passe comprises), la liste du Storage et ses fichiers.

   Il ne tient que la clé PUBLIQUE : il scelle, il ne sait pas rouvrir. Il
   lit la base par l'API de gestion de Supabase, en lecture seule, page par
   page (le journal des gestes pèse plus de cent mégaoctets : jamais tout en
   mémoire). Il n'écrit dans la base qu'une ligne : la note de son passage
   (`sauvegardes_hors_supabase`, 0261), une date et un poids.

   IL ÉCHOUE BRUYAMMENT. Une archive s'écrit sous un nom provisoire
   (`.partiel`) et ne prend son vrai nom qu'entière ; à la moindre panne, le
   provisoire s'efface, une ligne ÉCHEC s'écrit au journal, la tentative
   ratée se note dans la base (le Trône le dit), et le script sort en erreur.

   Usage :
     node scripts/sauvegarde-hors-supabase.mjs                 la sauvegarde
       --dossier <d>        où ranger (défaut : %OneDrive%\Sauvegardes MND)
       --garder <n>         combien d'archives garder (défaut 30)
       --sans-fichiers      la liste du Storage seulement, pas ses fichiers
       --avec-les-cliches   prend aussi les clichés de nuit (une fois, avant 0261)
       --si-besoin          ne fait rien si une archive a moins de 20 heures
       --sans-noter         n'écrit rien dans la base (essai)
       --config <f>         défaut : %USERPROFILE%\.mnd\sauvegarde.json
   Réglages (fichier de config, posé par l'installateur de la tâche) :
     { "url", "dossier", "garder", "clePublique", "journal", "fichiers" } */

export const MAISON = path.join(os.homedir(), '.mnd');

const RACINE_DU_DEPOT = path.resolve(import.meta.dirname, '..');

function urlDuDepot() {
  const env = path.join(RACINE_DU_DEPOT, '.env.local');
  if (!existsSync(env)) return undefined;
  return readFileSync(env, 'utf8').match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]?.trim();
}

/** Les réglages : l'option, puis la variable d'environnement, puis le
    fichier de config, puis le défaut. */
export function lisLesReglages(argv = process.argv.slice(2), env = process.env) {
  const opt = (nom) => {
    const i = argv.indexOf(nom);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const fichier = opt('--config') ?? env.MND_SAUVEGARDE_CONFIG ?? path.join(MAISON, 'sauvegarde.json');
  let c = {};
  if (existsSync(fichier)) {
    try { c = JSON.parse(readFileSync(fichier, 'utf8').replace(/^\uFEFF/, '')); } catch { throw new Error(`réglages illisibles : ${fichier}`); }
  }
  const oneDrive = dossiersOneDrive(env)[0];
  const url = (env.VITE_SUPABASE_URL ?? c.url ?? urlDuDepot() ?? '').trim();
  const garder = Number(opt('--garder') ?? env.MND_SAUVEGARDE_GARDER ?? c.garder ?? GARDER_PAR_DEFAUT);
  if (!Number.isFinite(garder) || garder < 1) throw new Error('la garde vaut au moins une archive.');
  return {
    url,
    ref: refDeLAdresse(url),
    dossier: opt('--dossier') ?? env.MND_SAUVEGARDE_DOSSIER ?? c.dossier ?? (oneDrive ? path.join(oneDrive, 'Sauvegardes MND') : undefined),
    garder,
    clePublique: opt('--cle-publique') ?? env.MND_SAUVEGARDE_CLE_PUBLIQUE ?? c.clePublique ?? path.join(MAISON, 'sauvegarde-cle-publique.pem'),
    journal: env.MND_SAUVEGARDE_JOURNAL ?? c.journal ?? path.join(MAISON, 'sauvegarde-journal.txt'),
    verrou: env.MND_SAUVEGARDE_VERROU ?? path.join(MAISON, 'sauvegarde.verrou'),
    fichiers: !argv.includes('--sans-fichiers') && c.fichiers !== false,
    avecLesCliches: argv.includes('--avec-les-cliches'),
    siBesoin: argv.includes('--si-besoin'),
    noter: !argv.includes('--sans-noter'),
    attenteMin: Math.max(0, Number(env.MND_SAUVEGARDE_ATTENTE_MIN ?? 30) || 0),
  };
}

function laCleDeGestion(env = process.env) {
  const e = (env.SUPABASE_ACCESS_TOKEN ?? '').trim();
  if (e) return e;
  const f = path.join(os.homedir(), '.supabase', 'access-token');
  return existsSync(f) ? readFileSync(f, 'utf8').trim() : '';
}

/** Où ranger : un dossier qui existe (ou dont le parent existe), jamais dans
    un dépôt git (le dépôt de la Maison est PUBLIC). */
export function verifieLeDossier(dossier) {
  if (!dossier) throw new Error('aucun dossier de sauvegarde : OneDrive introuvable, et rien dans les réglages.');
  const abs = path.resolve(dossier);
  const depot = depotQuiContient(abs);
  if (depot) throw new Error(`le dossier de sauvegarde est dans un dépôt de code (${depot}) : refusé.`);
  if (!existsSync(abs)) {
    if (!existsSync(path.dirname(abs))) throw new Error(`le dossier parent de ${abs} n'existe pas.`);
    mkdirSync(abs);
  }
  mkdirSync(path.join(abs, 'fichiers'), { recursive: true });
  const horsDeLaMachine = dossiersOneDrive().some((o) => estSous(abs, o, path.sep));
  return { dossier: abs, horsDeLaMachine };
}

/* ── La source : l'API de gestion (la vraie) ───────────────────────────
   Une source est un objet à six gestes ; le banc en donne une fausse. */
export function sourceDeSupabase({ gestion, stockage }) {
  return {
    tables: () => gestion.lis(REQUETE_DES_TABLES),
    schema: async () => JSON.parse((await gestion.lis(REQUETE_DU_SCHEMA))[0]?.schema ?? 'null'),
    page: (t, apres, n) => gestion.lis(requeteDePage({ schema: t.schema, nom: t.nom, cle: t.cle, apres, n }), { essais: 3 }),
    /* Les quatre gestes des tables lues par morceaux (les clichés de nuit). */
    tete: async (t, spec, apres) => (await gestion.lis(requeteDeLaTete({ ...t, ...spec, apres }), { essais: 4 }))[0] ?? null,
    morceaux: (t, spec, valeur, cles) => gestion.lis(requeteDesMorceaux({ ...t, ...spec, valeur, cles }), { essais: 4 }),
    tranche: async (t, spec, valeur, morceau, de, a) => (await gestion.lis(requeteDUneTranche({ ...t, ...spec, valeur, morceau, de, a }), { essais: 4 }))[0],
    colonneEntiere: async (t, spec, valeur) => (await gestion.lis(requeteDeLaColonneEntiere({ ...t, ...spec, valeur }), { essais: 4 }))[0]?.v ?? null,
    stockage: async () => {
      const [x] = await gestion.lis(REQUETE_DU_STOCKAGE);
      return { seaux: JSON.parse(x?.seaux ?? '[]'), objets: JSON.parse(x?.objets ?? '[]') };
    },
    telecharge: async (o) => (await stockage()).telecharge(o.bucket, o.nom),
    plateforme: async () => {
      const lis = async (chemin) => { try { return await gestion.get(chemin, { essais: 2 }); } catch { return null; } };
      const fonctions = await lis(`/projects/${gestion.ref}/functions`);
      const secrets = await lis(`/projects/${gestion.ref}/secrets`);
      return {
        fonctions: Array.isArray(fonctions) ? fonctions.map((f) => ({ slug: f.slug, version: f.version, verify_jwt: f.verify_jwt })) : null,
        secrets: Array.isArray(secrets) ? secrets.map((s) => s.name).sort() : null,
      };
    },
    note: (id, data) => gestion.ecris(requeteDeLaNote(id, data), { essais: 3 }),
  };
}

const ligne = (o) => Buffer.from(`${JSON.stringify(o)}\n`, 'utf8');

/** Toutes les pages d'une table, de clé en clé. Une page trop longue (le
    délai de deux minutes du rôle de lecture), un 5xx ou une panne de réseau
    la coupe en deux et recommence ; une page lente fait rapetisser la
    suivante. Toute erreur dit sa table. */
export async function* pagesDe(source, t, horloge = Date.now) {
  const q = `${t.schema}.${t.nom}`;
  let n = premierePage(t);
  let apres = null;
  let pannes = 0;
  for (;;) {
    let lignes;
    const debut = horloge();
    try {
      lignes = await source.page(t, apres, n);
    } catch (e) {
      if (estTropLongue(e) && pannes < 8 && n > 1) {
        pannes++;
        n = Math.max(1, Math.floor(n / 2));
        continue;
      }
      throw ErreurSituee(q, e);
    }
    const duree = horloge() - debut;
    if (lignes.length > n) throw new Error(`${q} : la page rend plus que demandé.`);
    let octets = 0;
    for (const l of lignes) {
      if (typeof l.r !== 'string' || l.r[0] !== '{') throw new Error(`${q} : ligne illisible.`);
      octets += l.r.length;
    }
    if (lignes.length) yield lignes;
    if (lignes.length < n) return;
    apres = cleDeLaLigne(lignes[lignes.length - 1], t.cle);
    n = pageSuivante(n, lignes.length, octets, duree);
  }
}

/** Une requête qui peut se recouper : réessayée moitié par moitié tant
    qu'elle est trop longue, puis l'erreur dit où elle est tombée. */
async function recoupe(ou, fn, liste, coupe) {
  try {
    return await fn(liste);
  } catch (e) {
    if (!estTropLongue(e) || !coupe(liste)) throw ErreurSituee(ou, e);
    const [a, b] = coupe(liste);
    return [...await recoupe(ou, fn, a, coupe), ...await recoupe(ou, fn, b, coupe)];
  }
}

/** Les lignes d'une table lue par morceaux (les clichés de nuit), une à une,
    chacune recomposée puis vérifiée (JSON, comptes, empreinte md5 de la
    base). */
export async function* lignesEnMorceaux(source, t, spec, budget = MORCEAU_VISE_OCTETS) {
  const q = `${t.schema}.${t.nom}`;
  let apres = null;
  for (;;) {
    let tete;
    try { tete = await source.tete(t, spec, apres); } catch (e) { throw ErreurSituee(`${q}, ligne après ${apres?.[0] ?? 'le début'}`, e); }
    if (!tete) return;
    const valeur = tete.k0;
    const ou = `${q}, cliché du ${valeur}`;
    let colonneEntiere;
    let cles = [];
    const parties = new Map();
    if (tete.genre !== 'object' || tete.genre_sous !== 'object') {
      try { colonneEntiere = await source.colonneEntiere(t, spec, valeur); } catch (e) { throw ErreurSituee(ou, e); }
    } else {
      cles = JSON.parse(tete.cles ?? '[]');
      const { lots, lourdes } = lotsDuCliche(cles, budget);
      for (const lot of lots) {
        const rendus = await recoupe(`${ou}, tables ${lot.join(', ')}`, (l) => source.morceaux(t, spec, valeur, l), lot,
          (l) => (l.length > 1 ? [l.slice(0, Math.ceil(l.length / 2)), l.slice(Math.ceil(l.length / 2))] : null));
        for (const r of rendus) parties.set(r.k, r.v);
        for (const k of lot) if (typeof parties.get(k) !== 'string') throw new Error(`${ou}, table ${k} : absente du morceau rendu.`);
      }
      for (const c of lourdes) {
        const ouT = `${ou}, table ${c.k}`;
        const bouts = [];
        const pas = lignesParTranche(c, budget);
        for (let de = 0; de < c.n; de += pas) {
          const a = Math.min(c.n, de + pas);
          const rendus = await recoupe(ouT, async ([x, y]) => [await source.tranche(t, spec, valeur, c.k, x, y)], [de, a],
            ([x, y]) => (y - x > 1 ? [[x, x + Math.floor((y - x) / 2)], [x + Math.floor((y - x) / 2), y]] : null));
          const lignesRendues = rendus.reduce((s, r) => s + (r?.n ?? 0), 0);
          if (lignesRendues !== a - de) throw new Error(`${ouT} : ${lignesRendues} ligne(s) rendue(s) pour la tranche ${de}-${a}.`);
          for (const r of rendus) if (r.v) bouts.push(r.v);
        }
        parties.set(c.k, `[${bouts.join(', ')}]`);
      }
    }
    const { ligne: r, texteDeSous } = recomposeLaLigne({ hors: tete.hors, colonne: spec.colonne, sous: spec.sous, tete: tete.tete, cles, parties, colonneEntiere });
    if (texteDeSous !== null && createHash('md5').update(texteDeSous, 'utf8').digest('hex') !== tete.empreinte) {
      throw new Error(`${ou} : le cliché recomposé ne correspond pas à l'empreinte de la base.`);
    }
    try { JSON.parse(r); } catch { throw new Error(`${ou} : le cliché recomposé n'est pas du JSON.`); }
    yield [{ k0: valeur, r }];
    apres = [valeur];
  }
}

/** Le contenu de l'archive, ligne à ligne. `bilan` se remplit en marchant. */
async function* contenu({ source, tables, schema, stockage, plateforme, projet, priseLe, bilan, morceauVise }) {
  yield ligne({ genre: 'entete', format: 1, maison: 'MND', projet, prise_le: priseLe, outil: VERSION });
  yield ligne({ genre: 'schema', schema });
  for (const t of tables) {
    const q = `${t.schema}.${t.nom}`;
    yield ligne({ genre: 'table', schema: t.schema, nom: t.nom, cle: t.cle, colonnes: t.colonnes });
    let n = 0;
    const spec = t.schema === 'public' ? TABLES_EN_MORCEAUX[t.nom] : undefined;
    for await (const page of spec ? lignesEnMorceaux(source, t, spec, morceauVise) : pagesDe(source, t)) {
      let morceau = '';
      for (const l of page) morceau += `{"l":${l.r}}\n`;
      n += page.length;
      yield Buffer.from(morceau, 'utf8');
    }
    bilan.tables[q] = n;
    yield ligne({ genre: 'fin_table', schema: t.schema, nom: t.nom, lignes: n });
  }
  yield ligne({ genre: 'stockage', seaux: stockage.seaux, objets: stockage.objets });
  yield ligne({ genre: 'plateforme', ...plateforme });
  yield ligne({ genre: 'fin', tables: bilan.tables, objets: stockage.objets.length });
}

/** Les fichiers du Storage : un fichier inchangé depuis une nuit précédente
    n'est ni retéléchargé ni rescellé ; un fichier effacé pendant la nuit est
    noté « disparu », pas une panne. */
async function rangeLesFichiers({ source, objets, dossier, clePub, avecFichiers, bilan }) {
  const rangement = path.join(dossier, 'fichiers');
  for (const o of objets) {
    bilan.stockage.objets++;
    bilan.stockage.octets += Number(o.taille) || 0;
    bilan.stockage.parSeau[o.bucket] = (bilan.stockage.parSeau[o.bucket] ?? 0) + 1;
    if (!avecFichiers) { o.blob = null; continue; }
    const id = idDuFichier(o);
    const final = path.join(rangement, `${id}.mndf`);
    if (!existsSync(final)) {
      const contenuDuFichier = await source.telecharge(o);
      if (contenuDuFichier === null) {
        o.blob = null;
        o.disparu = true;
        bilan.stockage.disparus++;
        continue;
      }
      if (o.taille != null && contenuDuFichier.length !== Number(o.taille)) {
        throw new Error(`Storage : un fichier du seau ${o.bucket} n'a pas la taille annoncée.`);
      }
      const provisoire = `${final}.partiel`;
      writeFileSync(provisoire, scelleUnBloc(clePub, contenuDuFichier));
      renameSync(provisoire, final);
      bilan.stockage.telecharges++;
    }
    o.blob = id;
    bilan.stockage.blobs.push(id);
    bilan.stockage.fichiers++;
  }
}

function noteAuJournal(journal, texte) {
  try {
    mkdirSync(path.dirname(journal), { recursive: true });
    appendFileSync(journal, `${new Date().toISOString()}  ${texte}\n`);
  } catch { /* le journal aide, il ne bloque jamais */ }
}

/** La garde : les archives de trop, leurs manifestes, puis les fichiers
    qu'aucun manifeste gardé ne cite. Un manifeste illisible suspend
    l'élagage des fichiers (mieux vaut garder trop que perdre). */
export function elague(dossier, garder) {
  const noms = readdirSync(dossier);
  const effacees = archivesAEffacer(noms, garder);
  for (const a of effacees) {
    rmSync(path.join(dossier, a), { force: true });
    rmSync(path.join(dossier, nomDuManifeste(a)), { force: true });
  }
  const gardees = readdirSync(dossier).filter((x) => NOM_D_ARCHIVE.test(x));
  const cites = new Set();
  for (const a of gardees) {
    try {
      const m = JSON.parse(readFileSync(path.join(dossier, nomDuManifeste(a)), 'utf8'));
      for (const b of m?.stockage?.blobs ?? []) cites.add(b);
    } catch {
      return { archives: effacees.length, fichiers: 0, suspendu: true };
    }
  }
  const rangement = path.join(dossier, 'fichiers');
  const orphelins = existsSync(rangement) ? fichiersOrphelins(readdirSync(rangement), cites) : [];
  for (const f of orphelins) rmSync(path.join(rangement, f), { force: true });
  /* Un provisoire de plus d'un jour est le reste d'une panne d'électricité. */
  const vieux = Date.now() - 86_400_000;
  for (const [d, liste] of [[dossier, readdirSync(dossier)], [rangement, existsSync(rangement) ? readdirSync(rangement) : []]]) {
    for (const x of liste) {
      if (x.endsWith('.partiel')) {
        try { if (statSync(path.join(d, x)).mtimeMs < vieux) rmSync(path.join(d, x), { force: true }); } catch { /* rien */ }
      }
    }
  }
  return { archives: effacees.length, fichiers: orphelins.length, suspendu: false };
}

/** La dernière archive entière, d'après son manifeste. */
export function derniereArchive(dossier) {
  if (!existsSync(dossier)) return null;
  const a = readdirSync(dossier).filter((x) => NOM_D_ARCHIVE.test(x)).sort().pop();
  if (!a) return null;
  try { return JSON.parse(readFileSync(path.join(dossier, nomDuManifeste(a)), 'utf8')); } catch { return null; }
}

/** Le processus qui tient le verrou vit-il encore ? Dans le doute, oui. */
function vitEncore(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try { process.kill(pid, 0); return true; } catch (e) { return e?.code !== 'ESRCH'; }
}

function prendsLeVerrou(verrou) {
  mkdirSync(path.dirname(verrou), { recursive: true });
  if (existsSync(verrou)) {
    let depuis = 0;
    let pid;
    try { ({ depuis = 0, pid } = JSON.parse(readFileSync(verrou, 'utf8'))); } catch { /* illisible : on le reprend */ }
    /* UNE SAUVEGARDE TUEE EN ROUTE NE BLOQUE PAS LA SUIVANTE (27 decembre
       2026) : elle n'a pas pu rendre son verrou, son processus n'est plus. */
    if (Date.now() - depuis < 3 * 3_600_000 && vitEncore(pid)) throw new Error('une autre sauvegarde tourne déjà (verrou de moins de trois heures).');
  }
  writeFileSync(verrou, JSON.stringify({ pid: process.pid, depuis: Date.now() }));
  return () => rmSync(verrou, { force: true });
}

/** LA SAUVEGARDE. Rend le bilan ; lève une erreur (avec `etape`) sinon. */
export async function sauvegarde({ source, projet, dossier, clePub, garder = GARDER_PAR_DEFAUT, fichiers = true, avecLesCliches = false, maintenant = Date.now, morceauVise = MORCEAU_VISE_OCTETS }) {
  const debut = maintenant();
  const priseLe = new Date(debut).toISOString();
  const nom = nomDeLArchive(debut);
  const final = path.join(dossier, nom);
  const provisoire = `${final}.partiel`;
  if (existsSync(final)) throw Object.assign(new Error(`${nom} existe déjà.`), { etape: 'ecriture' });
  const bilan = { tables: {}, stockage: { objets: 0, octets: 0, parSeau: {}, disparus: 0, fichiers: 0, telecharges: 0, blobs: [] } };
  let etape = 'lecture';
  try {
    const toutes = await source.tables();
    const tables = toutes.filter((t) => avecLesCliches || !(t.schema === 'public' && TABLES_LAISSEES.includes(t.nom)));
    if (!tables.some((t) => t.schema === 'auth' && t.nom === 'users')) throw new Error('les comptes de connexion (auth.users) ne se lisent pas.');
    const schema = await source.schema();
    if (!schema || !Array.isArray(schema.tables)) throw new Error('le schéma ne se lit pas.');
    etape = 'stockage';
    const stockage = await source.stockage();
    await rangeLesFichiers({ source, objets: stockage.objets, dossier, clePub, avecFichiers: fichiers, bilan });
    const plateforme = await source.plateforme();

    etape = 'ecriture';
    const { entete, chiffre } = scelle(clePub, { genre: 'archive', compression: 'gzip' });
    /* L'en-tête d'abord, puis le contenu compressé et chiffré ; le compteur
       voit passer le fichier entier (son empreinte va au manifeste). */
    const compte = compteur();
    await pipeline(
      Readable.from(contenu({ source, tables, schema, stockage, plateforme, projet, priseLe, bilan, morceauVise })),
      createGzip({ level: 6 }),
      chiffreur(chiffre),
      async function* (flux) { yield entete; for await (const c of flux) yield c; },
      compte,
      createWriteStream(provisoire, { flags: 'wx' }),
    );
    const octets = statSync(provisoire).size;
    if (octets !== compte.octets) throw new Error('la taille écrite ne correspond pas à la taille chiffrée.');
    const sha256 = compte.empreinte();
    renameSync(provisoire, final);
    const dureeS = Math.round((maintenant() - debut) / 1000);
    const m = manifeste({
      archive: nom, priseLe, dureeS, octets, sha256, empreinteDeLaCle: empreinte(clePub), tables: bilan.tables,
      stockage: bilan.stockage, projet,
    });
    const cheminDuManifeste = path.join(dossier, nomDuManifeste(nom));
    writeFileSync(`${cheminDuManifeste}.partiel`, `${JSON.stringify(m, null, 2)}\n`);
    renameSync(`${cheminDuManifeste}.partiel`, cheminDuManifeste);
    etape = 'garde';
    const elagage = elague(dossier, garder);
    return { nom, octets, dureeS, sha256, manifeste: m, elagage, telecharges: bilan.stockage.telecharges };
  } catch (e) {
    rmSync(provisoire, { force: true });
    throw Object.assign(e instanceof Error ? e : new Error(String(e)), { etape: e?.etape ?? etape });
  }
}

const lisible = (octets) => (octets >= 1024 * 1024 ? `${(octets / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo` : `${Math.round(octets / 1024)} ko`);

/* ── LE GESTE DE NUIT ─────────────────────────────────────────────────── */
export async function principal(argv = process.argv.slice(2), env = process.env, { fetch: f = globalThis.fetch } = {}) {
  let reglages;
  try {
    reglages = lisLesReglages(argv, env);
  } catch (e) {
    console.error(`ÉCHEC  réglages : ${e.message}`);
    return 1;
  }
  const { journal } = reglages;
  let source;
  let lache = () => {};
  const debut = Date.now();
  const etapeDe = (etape, fn) => {
    try { return fn(); } catch (e) { throw Object.assign(e, { etape }); }
  };
  try {
    if (!reglages.ref) throw Object.assign(new Error('adresse du projet introuvable (VITE_SUPABASE_URL, réglages ou .env.local).'), { etape: 'reglages' });
    const gestion = etapeDe('cle-de-gestion', () => clientDeGestion({ jeton: laCleDeGestion(env), ref: reglages.ref, fetch: f }));
    let stockageClient;
    const stockage = async () => {
      if (!stockageClient) {
        const { service } = await clesDuProjet(gestion);
        stockageClient = clientDuStockage({ url: adresseDuProjet(reglages.url, reglages.ref, reglages.ref), cle: service, fetch: f });
      }
      return stockageClient;
    };
    source = sourceDeSupabase({ gestion, stockage });
    if (!existsSync(reglages.clePublique)) {
      throw Object.assign(new Error(`la clé publique manque (${reglages.clePublique}) : node scripts/sauvegarde-cle.mjs genere`), { etape: 'cle' });
    }
    const clePub = etapeDe('cle', () => clePubliqueDe(readFileSync(reglages.clePublique, 'utf8')));
    const { dossier, horsDeLaMachine } = etapeDe('dossier', () => verifieLeDossier(reglages.dossier));
    if (reglages.siBesoin) {
      const d = derniereArchive(dossier);
      if (d && Date.now() - Date.parse(d.prise_le) < DEJA_FAITE_MS) {
        /* La tâche repasse chaque heure : ce passage-là ne s'écrit pas au
           journal, il y noierait les échecs. */
        console.log('Rien à faire : la dernière archive a moins de vingt heures.');
        return 0;
      }
    }
    lache = etapeDe('verrou', () => prendsLeVerrou(reglages.verrou));
    /* Le PC sort de veille : le réseau revient parfois une minute après la
       tâche. On l'attend (une demi-heure au plus) avant de commencer. */
    for (let minute = 0; ; minute++) {
      try { await gestion.get(`/projects/${reglages.ref}`, { essais: 1 }); break; } catch (e) {
        if (!e?.reseau || minute >= reglages.attenteMin) throw Object.assign(e, { etape: 'reseau' });
        await new Promise((r) => setTimeout(r, 60_000));
      }
    }
    if (!horsDeLaMachine) console.log(`ATTENTION : ${dossier} n'est pas dans OneDrive, la sauvegarde ne quitte pas ce poste.`);
    const r = await sauvegarde({
      source, projet: reglages.ref, dossier, clePub, garder: reglages.garder,
      fichiers: reglages.fichiers, avecLesCliches: reglages.avecLesCliches,
    });
    const lignes = r.manifeste.lignes;
    const texte = `OK     ${r.nom} · ${lisible(r.octets)} · ${r.dureeS} s · ${Object.keys(r.manifeste.tables).length} tables · ${lignes} lignes · ${r.manifeste.stockage.objets} objets (${r.telecharges} nouveaux) · ${r.elagage.archives} archive(s) élaguée(s)${horsDeLaMachine ? '' : ' · HORS ONEDRIVE'}`;
    noteAuJournal(journal, texte);
    console.log(texte);
    if (reglages.noter) {
      const note = { quand: r.manifeste.prise_le, ok: true, octets: r.octets, duree_s: r.dureeS, tables: Object.keys(r.manifeste.tables).length, lignes, objets: r.manifeste.stockage.objets, archive: r.nom, hors_de_la_machine: horsDeLaMachine, outil: VERSION };
      try {
        await source.note(NOTE_REUSSIE, note);
        await source.note(NOTE_TENTATIVE, { quand: r.manifeste.prise_le, ok: true });
      } catch (e) {
        noteAuJournal(journal, `NOTE   la note du Trône n'a pas pu s'écrire : ${String(e?.message ?? e).slice(0, 200)}`);
      }
    }
    return 0;
  } catch (e) {
    const etape = e?.etape ?? 'inconnue';
    const texte = `ÉCHEC  ${etape} : ${String(e?.message ?? e).replace(/\s+/g, ' ').slice(0, 300)} (après ${Math.round((Date.now() - debut) / 1000)} s)`;
    noteAuJournal(journal, texte);
    console.error(texte);
    if (source && reglages.noter) {
      try { await source.note(NOTE_TENTATIVE, { quand: new Date().toISOString(), ok: false, etape }); } catch { /* la base est peut-être la panne */ }
    }
    return 1;
  } finally {
    lache();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await principal();
}
