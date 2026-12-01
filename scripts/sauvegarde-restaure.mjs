import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, closeSync, createReadStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { PassThrough, Writable, pipeline } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { createGunzip } from 'node:zlib';
import {
  LONGUEUR_DU_SCEAU, LOT_D_INSERTION_OCTETS, NOM_D_ARCHIVE, TABLES_LAISSEES,
  adresseDuProjet, clePriveeDepuisPem, clesDuProjet, clientDeGestion, clientDuStockage, colonnesAInserer,
  ddlDeRestauration, dechiffreur, decoupeEnLignes, depotQuiContient, dossiersOneDrive, enLots, estSous, lisLaCleDeSecours,
  lisLEntete, nomDuManifeste, ouvre, ouvreUnBloc, qualifie, refDeLAdresse, requeteDInsertion,
} from './sauvegarde-commun.mjs';

/* LA RESTAURATION D'ESSAI (26 novembre 2026).

   « …Puis une restauration d'essai, pour savoir que ça marche » (audit du
   Trône). Une sauvegarde qu'on n'a jamais rouverte n'est qu'une promesse.

     verifie <archive|derniere>     ouvre l'archive avec la clé privée, vérifie
                                    le sceau, l'empreinte SHA-256 du manifeste,
                                    chaque ligne (JSON), les comptes table par
                                    table, et chaque fichier du Storage.
     charge <archive> --cible <ref> recharge tout dans un projet Supabase VIDE :
                                    schéma, données, comptes de connexion,
                                    seaux et fichiers ; compare les comptes ;
                                    essaie une connexion si on lui donne un
                                    compte d'essai.
     sql <archive> --vers <dossier> écrit le schéma et les données en SQL
                                    (pour une base hors Supabase) — en clair :
                                    jamais dans OneDrive ni dans le dépôt.
     projet-d-essai cree            crée le projet vide de l'essai (plan
     projet-d-essai supprime <ref>  gratuit : deux projets actifs au plus),
                                    puis l'efface une fois l'essai fait.

   LA MAISON N'EST JAMAIS LA CIBLE. `charge` refuse le projet d'où vient
   l'archive et celui du Trône (.env.local), sauf `--je-restaure-la-production`
   écrit en entier. Il refuse aussi une base qui a déjà des tables
   (`--sur-une-base-existante` pour passer outre). Les tâches cron ne sont
   JAMAIS reposées : elles appelleraient les fonctions de la Maison et
   enverraient des messages. Les déclencheurs ne sont posés qu'APRÈS les
   données : charger une ligne ne déclenche rien.

   La clé privée : --cle <pem> (défaut %USERPROFILE%\.mnd\sauvegarde-cle-privee.pem)
   et sa phrase (MND_SAUVEGARDE_PHRASE, sinon demandée sans écho) ; ou la clé
   de secours du papier, par MND_SAUVEGARDE_CLE_DE_SECOURS ; ou la fiche de
   secours elle-même, par --fiche <fichier> (rien ne s'affiche).
   Les mots de passe : `charge` compare l'empreinte de toutes les empreintes
   bcrypt de l'archive à celle de la cible (identiques = chaque compte se
   connecte comme avant, sans connaître aucun mot de passe).
   Le compte d'essai : MND_ESSAI_COURRIEL et MND_ESSAI_MOT_DE_PASSE. */

const MAISON = path.join(os.homedir(), '.mnd');
const RACINE_DU_DEPOT = path.resolve(import.meta.dirname, '..');
export const NOM_DU_PROJET_D_ESSAI = 'mnd-essai-restauration';
export const DRAPEAU_DE_LA_PRODUCTION = '--je-restaure-la-production';

/* ══ LIRE UNE ARCHIVE ═════════════════════════════════════════════════ */

function lisLaTete(chemin) {
  const taille = statSync(chemin).size;
  const fd = openSync(chemin, 'r');
  try {
    const debut = Buffer.alloc(Math.min(taille, 12 + 65536));
    readSync(fd, debut, 0, debut.length, 0);
    const lu = lisLEntete(debut);
    if (taille < lu.longueur + LONGUEUR_DU_SCEAU + 1) throw new Error('archive tronquée.');
    const sceau = Buffer.alloc(LONGUEUR_DU_SCEAU);
    readSync(fd, sceau, 0, LONGUEUR_DU_SCEAU, taille - LONGUEUR_DU_SCEAU);
    return { ...lu, sceau, taille };
  } finally {
    closeSync(fd);
  }
}

/** Les lignes d'une archive, une à une, déchiffrées en marchant. Une ligne
    de table rend `{ genre: 'ligne', texte }` (le JSON de la ligne, vérifié,
    tel que la base l'a écrit). Si le sceau ne correspond pas, la lecture
    échoue À LA FIN : c'est pourquoi `charge` vérifie tout d'abord. */
export async function* lignesDeLArchive(chemin, clePrivee) {
  const tete = lisLaTete(chemin);
  if (tete.json.genre !== 'archive') throw new Error('ce fichier n\'est pas une archive (un fichier du Storage ?).');
  const dechiffre = ouvre(tete, clePrivee, tete.sceau);
  let erreur;
  const fin = pipeline(
    createReadStream(chemin, { start: tete.longueur, end: tete.taille - LONGUEUR_DU_SCEAU - 1 }),
    dechiffreur(dechiffre),
    tete.json.compression === 'gzip' ? createGunzip() : new PassThrough(),
    decoupeEnLignes(),
    (e) => { if (e) erreur = e; },
  );
  let numero = 0;
  for await (const l of fin) {
    numero++;
    if (l.startsWith('{"l":')) {
      const texte = l.slice(5, -1);
      let r;
      try { r = JSON.parse(texte); } catch { throw new Error(`ligne ${numero} illisible.`); }
      if (!r || typeof r !== 'object' || Array.isArray(r) || l[l.length - 1] !== '}') throw new Error(`ligne ${numero} illisible.`);
      yield { genre: 'ligne', texte };
      continue;
    }
    let x;
    try { x = JSON.parse(l); } catch { throw new Error(`ligne ${numero} illisible.`); }
    yield x;
  }
  if (erreur) throw erreur;
}

export async function empreinteDuFichier(chemin) {
  const h = createHash('sha256');
  for await (const c of createReadStream(chemin)) h.update(c);
  return h.digest('hex');
}

/** VÉRIFIE : le sceau, l'empreinte, les comptes, les fichiers. Ne rend que
    des comptes (aucune donnée). */
export async function verifieLArchive(chemin, clePrivee, { avecFichiers = true } = {}) {
  const r = { entete: null, fin: null, tables: {}, schema: null, stockage: null, erreurs: [], fichiers: { attendus: 0, verifies: 0 } };
  let courante = null;
  let n = 0;
  for await (const x of lignesDeLArchive(chemin, clePrivee)) {
    if (x.genre === 'ligne') {
      if (!courante) { r.erreurs.push('une ligne hors de toute table.'); continue; }
      n++;
    } else if (x.genre === 'table') {
      if (courante) r.erreurs.push(`${courante} n'a pas de fin.`);
      courante = `${x.schema}.${x.nom}`;
      n = 0;
    } else if (x.genre === 'fin_table') {
      const q = `${x.schema}.${x.nom}`;
      if (q !== courante) r.erreurs.push(`fin de ${q} hors de sa table.`);
      if (x.lignes !== n) r.erreurs.push(`${q} : ${n} lignes lues, ${x.lignes} annoncées.`);
      r.tables[q] = n;
      courante = null;
    } else if (x.genre === 'entete') r.entete = x;
    else if (x.genre === 'schema') r.schema = x.schema;
    else if (x.genre === 'stockage') r.stockage = x;
    else if (x.genre === 'fin') r.fin = x;
  }
  if (!r.entete) r.erreurs.push('en-tête de contenu absent.');
  if (!r.schema) r.erreurs.push('schéma absent.');
  if (!r.fin) r.erreurs.push('ligne de fin absente : archive tronquée.');
  else {
    const annonce = r.fin.tables ?? {};
    for (const q of new Set([...Object.keys(annonce), ...Object.keys(r.tables)])) {
      if (annonce[q] !== r.tables[q]) r.erreurs.push(`${q} : ${r.tables[q] ?? 'absente'} lue(s), ${annonce[q] ?? 'absente'} au récapitulatif.`);
    }
  }
  const cheminDuManifeste = nomDuManifeste(chemin);
  if (existsSync(cheminDuManifeste)) {
    const m = JSON.parse(readFileSync(cheminDuManifeste, 'utf8'));
    const sha = await empreinteDuFichier(chemin);
    if (m.sha256 !== sha) r.erreurs.push('l\'empreinte SHA-256 ne correspond pas au manifeste.');
    for (const q of new Set([...Object.keys(m.tables ?? {}), ...Object.keys(r.tables)])) {
      if ((m.tables ?? {})[q] !== r.tables[q]) r.erreurs.push(`${q} : ${r.tables[q] ?? 'absente'} lue(s), ${(m.tables ?? {})[q] ?? 'absente'} au manifeste.`);
    }
    r.manifeste = true;
  } else {
    r.manifeste = false;
  }
  if (avecFichiers && r.stockage) {
    const rangement = path.join(path.dirname(chemin), 'fichiers');
    for (const o of r.stockage.objets ?? []) {
      if (!o.blob) continue;
      r.fichiers.attendus++;
      const f = path.join(rangement, `${o.blob}.mndf`);
      if (!existsSync(f)) { r.erreurs.push(`un fichier du seau ${o.bucket} manque au rangement.`); continue; }
      try {
        const contenu = ouvreUnBloc(readFileSync(f), clePrivee);
        if (o.taille != null && contenu.length !== Number(o.taille)) r.erreurs.push(`un fichier du seau ${o.bucket} n'a pas sa taille.`);
        else r.fichiers.verifies++;
      } catch (e) {
        r.erreurs.push(`un fichier du seau ${o.bucket} : ${e.message}`);
      }
    }
  }
  return r;
}

/* ══ CHARGER DANS UN PROJET VIDE ═══════════════════════════════════════ */

/** Les instructions, par lots ; un lot refusé se rejoue instruction par
    instruction, et ce qui échoue encore se rejoue au tour suivant (une
    fonction qui attend une table, une table qui attend une fonction). */
export async function executeLaListe(gestion, liste, prefixe = '') {
  let restantes = liste;
  for (let tour = 0; tour < 3 && restantes.length; tour++) {
    const ratees = [];
    for (const lot of enLots(restantes)) {
      try {
        await gestion.ecris(`${prefixe}${lot.map((i) => i.sql).join(';\n')};`);
      } catch {
        for (const i of lot) {
          try { await gestion.ecris(`${prefixe}${i.sql};`); } catch (e) { ratees.push({ ...i, erreur: String(e?.message ?? e).slice(0, 200) }); }
        }
      }
    }
    const avance = ratees.length < restantes.length;
    restantes = ratees;
    if (!avance) break;
  }
  return restantes;
}

/** Refuse la Maison comme cible. */
export function verifieLaCible(cible, protegees, argv = []) {
  if (!/^[a-z0-9]{20}$/.test(String(cible ?? ''))) throw new Error('--cible <référence du projet d\'essai> manque ou est invalide.');
  if (protegees.has(cible) && !argv.includes(DRAPEAU_DE_LA_PRODUCTION)) {
    throw new Error(`${cible} est le projet de la Maison : refusé (${DRAPEAU_DE_LA_PRODUCTION} pour passer outre, en connaissance de cause).`);
  }
}

const COLONNES_DE_LA_CIBLE = `select table_schema as schema, table_name as nom,
  jsonb_agg(jsonb_build_object('nom', column_name, 'genere', case when is_generated = 'ALWAYS' then 's' end,
    'identite', case identity_generation when 'ALWAYS' then 'a' when 'BY DEFAULT' then 'd' end) order by ordinal_position) as colonnes
from information_schema.columns where table_schema in ('public', 'auth') group by 1, 2`;

export async function charge({ chemin, clePrivee, gestion, stockageCible, urlCible, refSource, avecFichiers = true, avecComptes = true, surUneBaseExistante = false, essai = null, dis = console.log }) {
  dis('1/6  Vérification complète de l\'archive…');
  const verif = await verifieLArchive(chemin, clePrivee, { avecFichiers });
  if (verif.erreurs.length) throw new Error(`l'archive ne se vérifie pas : ${verif.erreurs.slice(0, 3).join(' ; ')}`);
  const [{ n: deja } = { n: 0 }] = await gestion.lis('select count(*)::int as n from information_schema.tables where table_schema = \'public\'');
  if (Number(deja) > 0 && !surUneBaseExistante) throw new Error(`la cible a déjà ${deja} table(s) dans public : elle n'est pas vide (--sur-une-base-existante pour passer outre).`);

  const ddl = ddlDeRestauration(verif.schema, { refSource, refCible: gestion.ref });
  dis(`2/6  Le schéma (${ddl.avant.length} instructions avant les données)…`);
  const rateesAvant = await executeLaListe(gestion, ddl.avant, 'set check_function_bodies = false;\n');
  const cibles = new Map((await gestion.lis(COLONNES_DE_LA_CIBLE)).map((t) => [`${t.schema}.${t.nom}`, t.colonnes]));

  dis('3/6  Les données…');
  const chargees = {};
  const laissees = [];
  const absentes = [];
  const motsDePasse = [];
  let table = null;
  let lot = [];
  let taille = 0;
  /* Un lot trop gros pour l'API (413) se coupe en deux, jusqu'à la ligne. */
  const insere = async (t, lignes) => {
    try {
      await gestion.ecris(requeteDInsertion({ schema: t.schema, nom: t.nom, colonnes: t.colonnes, lignes, identiteToujours: t.identiteToujours }));
    } catch (e) {
      if (lignes.length < 2 || !(e?.statut === 413 || /too large|payload/i.test(String(e?.message)))) throw e;
      const m = Math.ceil(lignes.length / 2);
      await insere(t, lignes.slice(0, m));
      await insere(t, lignes.slice(m));
    }
  };
  const vide = async () => {
    if (!table || !lot.length) return;
    await insere(table, lot);
    lot = [];
    taille = 0;
  };
  for await (const x of lignesDeLArchive(chemin, clePrivee)) {
    if (x.genre === 'table') {
      const q = `${x.schema}.${x.nom}`;
      const laisser = (x.schema === 'public' && TABLES_LAISSEES.includes(x.nom)) || (x.schema === 'auth' && !avecComptes);
      if (laisser) { laissees.push(q); table = null; continue; }
      if (!cibles.has(q)) { absentes.push(q); table = null; continue; }
      const colsCible = cibles.get(q);
      const colonnes = colonnesAInserer(x.colonnes, colsCible);
      const identiteToujours = colsCible.some((c) => c.identite === 'a' && colonnes.includes(c.nom));
      table = { schema: x.schema, nom: x.nom, q, colonnes, identiteToujours };
      chargees[q] = 0;
    } else if (x.genre === 'ligne') {
      if (!table) continue;
      lot.push(x.texte);
      taille += x.texte.length;
      chargees[table.q]++;
      if (table.q === 'auth.users') {
        const u = JSON.parse(x.texte);
        motsDePasse.push(`${u.id}:${u.encrypted_password ?? ''}`);
      }
      if (taille >= LOT_D_INSERTION_OCTETS) await vide();
    } else if (x.genre === 'fin_table') {
      await vide();
      table = null;
    }
  }

  /* LES MOTS DE PASSE, À L'OCTET PRÈS : l'empreinte de toutes les empreintes
     (bcrypt) de l'archive contre celle de la cible. Identiques, chaque compte
     se connecte avec son mot de passe d'avant. */
  let empreintesDesMotsDePasse = null;
  if (chargees['auth.users'] !== undefined) {
    const locale = createHash('md5').update(motsDePasse.sort().join(',')).digest('hex');
    /* `order by id` (l'ordre de l'uuid, octet par octet) : c'est l'ordre du
       texte en minuscules, celui du tri de Node ; jamais l'ordre d'une
       collation, qui ignorerait les tirets. */
    const [d] = await gestion.lis('select md5(coalesce(string_agg(id::text || \':\' || coalesce(encrypted_password, \'\'), \',\' order by id), \'\')) as m from auth.users');
    empreintesDesMotsDePasse = { comptes: motsDePasse.length, identiques: d?.m === locale };
  }

  dis(`4/6  Le schéma après les données (${ddl.apres.length} instructions : clés étrangères, index, déclencheurs, RLS, politiques, droits)…`);
  const rateesApres = await executeLaListe(gestion, ddl.apres);

  let stockage = { seaux: 0, deposes: 0, attendus: 0 };
  if (avecFichiers && stockageCible && verif.stockage) {
    dis('5/6  Les seaux et les fichiers du Storage…');
    for (const s of verif.stockage.seaux ?? []) { await stockageCible.creeLeSeau(s); stockage.seaux++; }
    const rangement = path.join(path.dirname(chemin), 'fichiers');
    for (const o of verif.stockage.objets ?? []) {
      if (!o.blob) continue;
      stockage.attendus++;
      const contenu = ouvreUnBloc(readFileSync(path.join(rangement, `${o.blob}.mndf`)), clePrivee);
      await stockageCible.depose(o.bucket, o.nom, contenu, o.type);
      stockage.deposes++;
    }
  } else dis('5/6  Storage : laissé.');

  dis('6/6  Les comptes, table par table…');
  const ecarts = absentes.map((q) => `${q} : absente de la cible (sa création a échoué), ${verif.tables[q]} ligne(s) non rechargée(s)`);
  const qs = Object.keys(chargees);
  for (let i = 0; i < qs.length; i += 60) {
    const morceau = qs.slice(i, i + 60);
    const sql = morceau.map((q) => {
      const [s, ...reste] = q.split('.');
      return `select ${`'${q.replace(/'/g, "''")}'`} as t, count(*)::bigint as n from ${qualifie(s, reste.join('.'))}`;
    }).join(' union all ');
    for (const l of await gestion.lis(sql)) {
      if (Number(l.n) !== verif.tables[l.t]) ecarts.push(`${l.t} : ${l.n} dans la cible, ${verif.tables[l.t]} dans l'archive`);
    }
  }

  let connexion = null;
  if (essai?.courriel && essai?.mot && essai?.clePublique && urlCible) {
    const r = await fetch(`${urlCible}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: essai.clePublique, 'content-type': 'application/json' },
      body: JSON.stringify({ email: essai.courriel, password: essai.mot }),
    });
    const d = await r.json().catch(() => null);
    connexion = { ok: r.ok && typeof d?.access_token === 'string', statut: r.status };
    if (connexion.ok) {
      const lu = await fetch(`${urlCible}/rest/v1/staff?select=id&limit=1`, { headers: { apikey: essai.clePublique, authorization: `Bearer ${d.access_token}` } });
      connexion.lecture = lu.status;
    }
  }
  return { verif, chargees, laissees, rateesAvant, rateesApres, stockage, ecarts, connexion, empreintesDesMotsDePasse, cronsNonReposes: ddl.cronsNonReposes };
}

/* ══ ÉCRIRE LE SQL (une base hors Supabase) ════════════════════════════ */

export function verifieUnDossierEnClair(dossier, env = process.env) {
  const abs = path.resolve(dossier);
  if (dossiersOneDrive(env).some((o) => estSous(abs, o, path.sep))) throw new Error('le SQL en clair ne s\'écrit jamais dans OneDrive (il porte les données des clientes).');
  const depot = depotQuiContient(abs);
  if (depot) throw new Error(`le SQL en clair ne s'écrit jamais dans un dépôt de code (${depot}).`);
  return abs;
}

export async function ecrisLeSql({ chemin, clePrivee, vers }) {
  const verif = await verifieLArchive(chemin, clePrivee, { avecFichiers: false });
  if (verif.erreurs.length) throw new Error(`l'archive ne se vérifie pas : ${verif.erreurs.slice(0, 3).join(' ; ')}`);
  mkdirSync(vers, { recursive: true });
  const ddl = ddlDeRestauration(verif.schema);
  writeFileSync(path.join(vers, '1-schema-avant.sql'), `set check_function_bodies = false;\n${ddl.avant.map((i) => `${i.sql};`).join('\n')}\n`);
  writeFileSync(path.join(vers, '3-schema-apres.sql'), `${ddl.apres.map((i) => `${i.sql};`).join('\n')}\n`);
  const donnees = path.join(vers, '2-donnees.sql');
  writeFileSync(donnees, '');
  let table = null;
  let lot = [];
  let taille = 0;
  const vide = () => {
    if (!table || !lot.length) return;
    appendFileSync(donnees, `${requeteDInsertion({ ...table, lignes: lot })};\n`);
    lot = [];
    taille = 0;
  };
  for await (const x of lignesDeLArchive(chemin, clePrivee)) {
    if (x.genre === 'table') {
      table = x.schema === 'public' && TABLES_LAISSEES.includes(x.nom) ? null : {
        schema: x.schema, nom: x.nom, colonnes: colonnesAInserer(x.colonnes, null),
        identiteToujours: (x.colonnes ?? []).some((c) => c.identite === 'a'),
      };
    } else if (x.genre === 'ligne' && table) {
      lot.push(x.texte);
      taille += x.texte.length;
      if (taille >= LOT_D_INSERTION_OCTETS) vide();
    } else if (x.genre === 'fin_table') { vide(); table = null; }
  }
  return { fichiers: ['1-schema-avant.sql', '2-donnees.sql', '3-schema-apres.sql'], tables: Object.keys(verif.tables).length };
}

/* ══ LE PROJET D'ESSAI ════════════════════════════════════════════════ */

const ACTIF = (p) => !/INACTIVE|PAUSED|PAUSING|REMOVED|GOING_DOWN/i.test(String(p.status ?? ''));
const refDe = (p) => p.id ?? p.ref;

export async function creeLeProjetDEssai({ gestion, refMaison, attends = (ms) => new Promise((r) => setTimeout(r, ms)), dis = console.log, minutes = 20 }) {
  const projets = await gestion.get('/projects');
  const maison = (projets ?? []).find((p) => refDe(p) === refMaison);
  if (!maison) throw new Error('le projet de la Maison est introuvable avec cette clé.');
  const memeOrg = projets.filter((p) => p.organization_id === maison.organization_id);
  const existant = memeOrg.find((p) => p.name === NOM_DU_PROJET_D_ESSAI);
  if (existant) throw new Error(`un projet d'essai existe déjà (${refDe(existant)}, ${existant.status}) : le supprimer d'abord.`);
  if (memeOrg.filter(ACTIF).length >= 2) throw new Error('l\'organisation a déjà deux projets actifs : le plan gratuit n\'en permet pas un troisième.');
  const cree = await gestion.appel('POST', '/projects', {
    name: NOM_DU_PROJET_D_ESSAI, organization_id: maison.organization_id, region: maison.region,
    db_pass: randomBytes(24).toString('base64url'),
  }, { essais: 1 });
  const ref = refDe(cree ?? {});
  if (!/^[a-z0-9]{20}$/.test(String(ref ?? ''))) throw new Error('le projet a été demandé, mais sa référence ne revient pas.');
  dis(`Projet d'essai demandé : ${ref}. Attente qu'il soit debout…`);
  for (let i = 0; i < minutes * 4; i++) {
    const p = await gestion.get(`/projects/${ref}`).catch(() => null);
    if (p?.status === 'ACTIVE_HEALTHY') return ref;
    await attends(15_000);
  }
  throw new Error(`le projet ${ref} n'est pas debout après ${minutes} minutes.`);
}

export async function supprimeLeProjetDEssai({ gestion, ref, protegees }) {
  if (protegees.has(ref)) throw new Error(`${ref} est le projet de la Maison : jamais supprimé par ce script.`);
  const projets = await gestion.get('/projects');
  const p = (projets ?? []).find((x) => refDe(x) === ref);
  if (!p) throw new Error(`${ref} introuvable.`);
  if (p.name !== NOM_DU_PROJET_D_ESSAI) throw new Error(`${ref} s'appelle « ${p.name} », pas « ${NOM_DU_PROJET_D_ESSAI} » : refusé.`);
  await gestion.appel('DELETE', `/projects/${ref}`, null, { essais: 1 });
  return ref;
}

/* ══ LA CLÉ, LA LIGNE DE COMMANDE ══════════════════════════════════════ */

function demandeSansEcho(question) {
  if (!process.stdin.isTTY) throw new Error('la phrase de la clé manque (MND_SAUVEGARDE_PHRASE).');
  return new Promise((resolve) => {
    process.stdout.write(question);
    const rl = readline.createInterface({ input: process.stdin, output: new Writable({ write(_c, _e, cb) { cb(); } }), terminal: true });
    rl.question('', (r) => { rl.close(); process.stdout.write('\n'); resolve(r); });
  });
}

/** La clé de secours lue sur la fiche (le fichier texte que `sauvegarde-cle`
    a écrit) : les deux lignes de groupes de quatre signes. */
export function cleDeLaFiche(texte) {
  const groupes = String(texte).split(/\r?\n/).filter((l) => /^ {4}[0-9a-f]{4}( [0-9a-f]{4})*\s*$/.test(l)).join(' ');
  return lisLaCleDeSecours(groupes);
}

export async function laClePrivee(argv = process.argv.slice(2), env = process.env) {
  const secours = (env.MND_SAUVEGARDE_CLE_DE_SECOURS ?? '').trim();
  if (secours) return lisLaCleDeSecours(secours);
  const f = argv.indexOf('--fiche');
  if (f >= 0) return cleDeLaFiche(readFileSync(argv[f + 1], 'utf8'));
  const i = argv.indexOf('--cle');
  const fichier = i >= 0 ? argv[i + 1] : path.join(MAISON, 'sauvegarde-cle-privee.pem');
  if (!existsSync(fichier)) throw new Error(`clé privée introuvable (${fichier}) : --cle <fichier.pem>, ou MND_SAUVEGARDE_CLE_DE_SECOURS.`);
  const phrase = env.MND_SAUVEGARDE_PHRASE ?? await demandeSansEcho('Phrase de la clé : ');
  return clePriveeDepuisPem(readFileSync(fichier, 'utf8'), phrase);
}

function urlDuDepot() {
  const env = path.join(RACINE_DU_DEPOT, '.env.local');
  return existsSync(env) ? readFileSync(env, 'utf8').match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]?.trim() : undefined;
}

function laCleDeGestion(env, nom = 'SUPABASE_ACCESS_TOKEN') {
  const e = (env[nom] ?? '').trim();
  if (e) return e;
  const f = path.join(os.homedir(), '.supabase', 'access-token');
  return existsSync(f) ? readFileSync(f, 'utf8').trim() : '';
}

function quelleArchive(nom, env) {
  if (nom !== 'derniere') return nom;
  let dossier = env.MND_SAUVEGARDE_DOSSIER;
  const config = path.join(MAISON, 'sauvegarde.json');
  if (!dossier && existsSync(config)) dossier = JSON.parse(readFileSync(config, 'utf8').replace(/^\uFEFF/, '')).dossier;
  if (!dossier) dossier = path.join(dossiersOneDrive(env)[0] ?? '.', 'Sauvegardes MND');
  const a = existsSync(dossier) ? readdirSync(dossier).filter((x) => NOM_D_ARCHIVE.test(x)).sort().pop() : undefined;
  if (!a) throw new Error(`aucune archive dans ${dossier}.`);
  return path.join(dossier, a);
}

const opt = (argv, nom) => {
  const i = argv.indexOf(nom);
  return i >= 0 ? argv[i + 1] : undefined;
};

export async function principal(argv = process.argv.slice(2), env = process.env) {
  const [action, ...reste] = argv;
  const dis = (t) => console.log(t);
  try {
    if (action === 'verifie') {
      const chemin = quelleArchive(reste[0], env);
      const cle = await laClePrivee(reste, env);
      const t0 = Date.now();
      const r = await verifieLArchive(chemin, cle, { avecFichiers: !reste.includes('--sans-fichiers') });
      const lignes = Object.values(r.tables).reduce((s, n) => s + n, 0);
      dis(`Archive ${path.basename(chemin)} · prise le ${r.entete?.prise_le ?? '?'} · projet ${r.entete?.projet ?? '?'}`);
      dis(`  ${Object.keys(r.tables).length} tables, ${lignes} lignes, dont auth.users ${r.tables['auth.users'] ?? 'ABSENTE'} et auth.identities ${r.tables['auth.identities'] ?? 'ABSENTE'}`);
      dis(`  manifeste ${r.manifeste ? 'présent, comparé' : 'absent'} · fichiers du Storage ${r.fichiers.verifies}/${r.fichiers.attendus} ouverts et mesurés · ${Math.round((Date.now() - t0) / 1000)} s`);
      if (reste.includes('--detail')) for (const [q, n] of Object.entries(r.tables)) dis(`  ${q.padEnd(48)} ${n}`);
      if (r.erreurs.length) { for (const e of r.erreurs) console.error(`ÉCART  ${e}`); return 1; }
      dis('L\'archive est entière : elle s\'ouvre, et chaque compte correspond.');
      return 0;
    }
    if (action === 'charge') {
      const chemin = quelleArchive(reste[0], env);
      const cible = opt(reste, '--cible') ?? env.MND_CIBLE_REF;
      const cle = await laClePrivee(reste, env);
      const lecture = lignesDeLArchive(chemin, cle);
      const entete = (await lecture.next()).value;
      await lecture.return();
      const urlMaison = urlDuDepot() ?? env.VITE_SUPABASE_URL;
      const protegees = new Set([entete?.projet, refDeLAdresse(urlMaison), env.MND_PROJET_PROTEGE].filter(Boolean));
      verifieLaCible(cible, protegees, reste);
      const gestion = clientDeGestion({ jeton: laCleDeGestion(env, env.MND_CIBLE_JETON ? 'MND_CIBLE_JETON' : 'SUPABASE_ACCESS_TOKEN'), ref: cible });
      const urlCible = env.MND_CIBLE_URL ?? (urlMaison && entete?.projet ? adresseDuProjet(urlMaison, refDeLAdresse(urlMaison), cible) : undefined);
      const cles = await clesDuProjet(gestion);
      const avecFichiers = !reste.includes('--sans-fichiers');
      const stockageCible = avecFichiers && urlCible && cles.service ? clientDuStockage({ url: urlCible, cle: cles.service }) : null;
      const essai = env.MND_ESSAI_COURRIEL && env.MND_ESSAI_MOT_DE_PASSE
        ? { courriel: env.MND_ESSAI_COURRIEL, mot: env.MND_ESSAI_MOT_DE_PASSE, clePublique: cles.publique } : null;
      const t0 = Date.now();
      const r = await charge({
        chemin, clePrivee: cle, gestion, stockageCible, urlCible, refSource: entete?.projet,
        avecFichiers, avecComptes: !reste.includes('--sans-comptes'),
        surUneBaseExistante: reste.includes('--sur-une-base-existante'), essai, dis,
      });
      const total = Object.values(r.chargees).reduce((s, n) => s + n, 0);
      dis(`\nChargé dans ${cible} en ${Math.round((Date.now() - t0) / 1000)} s : ${Object.keys(r.chargees).length} tables, ${total} lignes ; laissées : ${r.laissees.join(', ') || 'aucune'}.`);
      dis(`Storage : ${r.stockage.seaux} seaux, ${r.stockage.deposes}/${r.stockage.attendus} fichiers déposés.`);
      dis(`Tâches cron NON reposées (${r.cronsNonReposes.length}) : ${r.cronsNonReposes.join(', ') || 'aucune'}.`);
      for (const x of [...r.rateesAvant, ...r.rateesApres]) console.error(`RATÉ   ${x.genre} ${x.objet} : ${x.erreur}`);
      for (const e of r.ecarts) console.error(`ÉCART  ${e}`);
      if (r.connexion) dis(`Connexion du compte d'essai : ${r.connexion.ok ? `RÉUSSIE (lecture de staff : ${r.connexion.lecture})` : `REFUSÉE (${r.connexion.statut})`}.`);
      else dis('Connexion : pas essayée (MND_ESSAI_COURRIEL et MND_ESSAI_MOT_DE_PASSE).');
      const mdp = r.empreintesDesMotsDePasse;
      if (mdp) dis(`Mots de passe : ${mdp.identiques ? `les ${mdp.comptes} empreintes sont identiques à l'octet près (chaque compte se connecte comme avant)` : 'DIFFÉRENTS de l\'archive'}.`);
      const ratees = r.rateesAvant.length + r.rateesApres.length;
      const ok = !r.ecarts.length && !ratees && (!r.connexion || r.connexion.ok) && (!mdp || mdp.identiques) && r.stockage.deposes === r.stockage.attendus;
      dis(ok ? 'La restauration tient : chaque compte correspond, tout le schéma est posé.'
        : `La restauration a des écarts (${r.ecarts.length} compte(s), ${ratees} instruction(s) de schéma) : voir ci-dessus.`);
      return ok ? 0 : 1;
    }
    if (action === 'sql') {
      const chemin = quelleArchive(reste[0], env);
      const vers = verifieUnDossierEnClair(opt(reste, '--vers') ?? '', env);
      const cle = await laClePrivee(reste, env);
      const r = await ecrisLeSql({ chemin, clePrivee: cle, vers });
      dis(`Écrit dans ${vers} : ${r.fichiers.join(', ')} (${r.tables} tables). Ce sont des données EN CLAIR : effacez-les après usage.`);
      return 0;
    }
    if (action === 'projet-d-essai') {
      const urlMaison = urlDuDepot() ?? env.VITE_SUPABASE_URL;
      const refMaison = refDeLAdresse(urlMaison);
      if (!refMaison) throw new Error('adresse du projet de la Maison introuvable (.env.local).');
      const gestion = clientDeGestion({ jeton: laCleDeGestion(env), ref: refMaison });
      if (reste[0] === 'cree') { dis(`Projet d'essai debout : ${await creeLeProjetDEssai({ gestion, refMaison, dis })}`); return 0; }
      if (reste[0] === 'supprime') {
        const ref = await supprimeLeProjetDEssai({ gestion, ref: reste[1], protegees: new Set([refMaison]) });
        dis(`Projet d'essai ${ref} supprimé.`);
        return 0;
      }
      throw new Error('projet-d-essai cree | supprime <ref>');
    }
    throw new Error('action : verifie, charge, sql ou projet-d-essai (voir l\'en-tête du script).');
  } catch (e) {
    console.error(`ÉCHEC  ${e?.message ?? e}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await principal();
}
