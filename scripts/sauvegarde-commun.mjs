import {
  createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey,
  diffieHellman, generateKeyPairSync, hkdfSync, randomBytes,
} from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { Transform } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';

/* LA SAUVEGARDE HORS DE SUPABASE — LE CŒUR COMMUN (26 novembre 2026).

   « Sauvegarder hors de Supabase, et essayer une restauration » (audit du
   Trône, validé par Yéman). Jusqu'ici, la sauvegarde de nuit dormait dans
   une table de la base même qu'elle protège (`sauvegardes_nuit`, 0065), sans
   les comptes de connexion ni les fichiers, et aucune restauration n'avait
   jamais été essayée. Projet gratuit : si Supabase perd ou bloque le projet,
   les sauvegardes partent avec lui.

   Ce module est partagé par trois scripts : l'export de nuit
   (`sauvegarde-hors-supabase.mjs`), la clé (`sauvegarde-cle.mjs`) et la
   restauration (`sauvegarde-restaure.mjs`). L'installateur de la tâche le
   copie avec l'export dans %USERPROFILE%\.mnd\sauvegarde : il n'importe donc
   que Node lui-même, aucune dépendance.

   LE SCEAU, HYBRIDE. Chaque fichier a sa propre clé AES-256-GCM, tirée au
   hasard par un échange X25519 éphémère avec la clé PUBLIQUE de la Maison
   (HKDF-SHA256). La tâche de nuit ne tient que la clé publique : elle sait
   sceller, jamais ouvrir. La clé privée vit hors du dépôt et hors de
   OneDrive, et sur papier (la « clé de secours », 17 groupes de 4 signes).

   LE FORMAT D'UN FICHIER SCELLÉ :
     « MNDSAUV1 » (8 octets) · longueur de l'en-tête (4 octets, gros-boutiste)
     · en-tête JSON (algorithme, clé éphémère, iv, empreinte de la clé, genre)
     · contenu chiffré · sceau GCM (16 octets).
   L'en-tête entier est la donnée associée du GCM : en changer un octet rend
   le fichier illisible, comme en changer un du contenu.

   LE CONTENU D'UNE ARCHIVE : du JSON par lignes, compressé (gzip), puis
   scellé. Une ligne d'en-tête, le schéma (tables, fonctions, politiques…),
   chaque table (sa ligne de tête, ses lignes `{"l":…}`, son compte), la
   liste du Storage, et une ligne de fin qui récapitule les comptes : une
   archive sans sa ligne de fin est une archive tronquée. */

export const VERSION = '2026-12-01-a · les clichés de nuit par morceaux';

export const MAGIE = Buffer.from('MNDSAUV1', 'ascii');
export const ALGO = 'X25519-HKDF-SHA256/AES-256-GCM';
const INFO_HKDF = Buffer.from('mnd-sauvegarde-v1', 'ascii');
export const LONGUEUR_DU_SCEAU = 16;
const PKCS8_X25519 = Buffer.from('302e020100300506032b656e04220420', 'hex');

/** La table où l'export note son dernier passage (0261) : aucune donnée
    personnelle, une date, un poids, des comptes. */
export const TABLE_DES_NOTES = 'sauvegardes_hors_supabase';
export const NOTE_REUSSIE = 'derniere';
export const NOTE_TENTATIVE = 'tentative';

/** Jamais dans l'archive de nuit : les clichés de nuit sont la sauvegarde
    d'une sauvegarde (16 Mo chacun). `--avec-les-cliches` les prend, une fois,
    avant que 0261 ne les élague. */
export const TABLES_LAISSEES = ['sauvegardes_nuit'];

export const GARDER_PAR_DEFAUT = 30;
export const PAGE_VISEE_OCTETS = 6 * 1024 * 1024;
export const PAGE_MAX_LIGNES = 20000;
export const LOT_D_INSERTION_OCTETS = 1_500_000;
/** `--si-besoin` (le déclencheur à l'ouverture de session) ne refait rien si
    une archive a moins de vingt heures. */
export const DEJA_FAITE_MS = 20 * 3_600_000;

export const NOM_D_ARCHIVE = /^mnd-sauvegarde-(\d{4}-\d{2}-\d{2})-(\d{6})\.mndsauv$/;
export const NOM_DE_FICHIER = /^([0-9a-f]{40})\.mndf$/;
export const SUFFIXE_DU_MANIFESTE = '.manifeste.json';

/* ══ LES CLÉS ══════════════════════════════════════════════════════════ */

const brut = (cle) => Buffer.from(cle.export({ format: 'jwk' }).x, 'base64url');

/** L'empreinte d'une clé publique : 32 signes, écrits dans chaque en-tête et
    chaque manifeste, pour savoir sans rien ouvrir quelle clé ouvre quoi. */
export const empreinte = (clePublique) => createHash('sha256').update(brut(clePublique)).digest('hex').slice(0, 32);

export const clePubliqueDe = (pem) => createPublicKey(pem);

/** La clé de secours : les 32 octets de la clé privée en hexadécimal, plus
    quatre signes de contrôle, par groupes de quatre. Assez courte pour se
    recopier à la main ; le contrôle attrape une faute de recopie. */
export function ecritLaCleDeSecours(d) {
  const hex = d.toString('hex') + createHash('sha256').update(d).digest('hex').slice(0, 4);
  return hex.match(/.{4}/g).join(' ');
}

export function lisLaCleDeSecours(texte) {
  const hex = String(texte ?? '').toLowerCase().replace(/[^0-9a-f]/g, '');
  if (hex.length !== 68) throw new Error('la clé de secours compte 68 signes (17 groupes de 4).');
  const d = Buffer.from(hex.slice(0, 64), 'hex');
  if (createHash('sha256').update(d).digest('hex').slice(0, 4) !== hex.slice(64)) {
    throw new Error('la clé de secours est mal recopiée : le contrôle ne correspond pas.');
  }
  return createPrivateKey({ key: Buffer.concat([PKCS8_X25519, d]), format: 'der', type: 'pkcs8' });
}

/** Une phrase tirée au hasard (25 signes sans ambiguïté, ~124 bits), quand
    personne n'en tape une. */
export function phraseAuHasard() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const octets = randomBytes(25);
  let s = '';
  for (let i = 0; i < 25; i++) s += alphabet[octets[i] % alphabet.length] + (i % 5 === 4 && i < 24 ? '-' : '');
  return s;
}

/** La paire de la Maison. La privée sort CHIFFRÉE par la phrase (PKCS#8,
    lisible par OpenSSL) ; sans phrase, rien ne sort. */
export function genereLaPaire(phrase) {
  if (!phrase || String(phrase).length < 12) throw new Error('une phrase de douze signes au moins protège la clé privée.');
  const { publicKey, privateKey } = generateKeyPairSync('x25519');
  const d = Buffer.from(privateKey.export({ format: 'jwk' }).d, 'base64url');
  return {
    publique: publicKey.export({ type: 'spki', format: 'pem' }),
    privee: privateKey.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: String(phrase) }),
    secours: ecritLaCleDeSecours(d),
    empreinte: empreinte(publicKey),
  };
}

export function clePriveeDepuisPem(pem, phrase) {
  try {
    return createPrivateKey({ key: pem, format: 'pem', passphrase: phrase ?? '' });
  } catch {
    throw new Error('clé privée illisible : la phrase est-elle la bonne ?');
  }
}

/* ══ LE SCEAU ══════════════════════════════════════════════════════════ */

const cleDeSession = (secret, ephBrut, destBrut) =>
  Buffer.from(hkdfSync('sha256', secret, Buffer.concat([ephBrut, destBrut]), INFO_HKDF, 32));

/** Scelle pour la clé publique : rend l'en-tête à écrire tel quel, et le
    chiffreur GCM dont l'en-tête est déjà la donnée associée. */
export function scelle(clePublique, { genre, compression }) {
  const eph = generateKeyPairSync('x25519');
  const secret = diffieHellman({ privateKey: eph.privateKey, publicKey: clePublique });
  const ephBrut = brut(eph.publicKey);
  const cle = cleDeSession(secret, ephBrut, brut(clePublique));
  const iv = randomBytes(12);
  const json = Buffer.from(JSON.stringify({
    v: 1, algo: ALGO, genre, compression,
    eph: ephBrut.toString('base64'), iv: iv.toString('base64'),
    empreinte: empreinte(clePublique), cree: new Date().toISOString(),
  }), 'utf8');
  const longueur = Buffer.alloc(4);
  longueur.writeUInt32BE(json.length);
  const entete = Buffer.concat([MAGIE, longueur, json]);
  const chiffre = createCipheriv('aes-256-gcm', cle, iv);
  chiffre.setAAD(entete);
  return { entete, chiffre };
}

/** Lit l'en-tête d'un fichier scellé (les premiers octets suffisent). */
export function lisLEntete(tete) {
  if (tete.length < 12 || !tete.subarray(0, 8).equals(MAGIE)) throw new Error('ce n\'est pas un fichier scellé de la Maison.');
  const n = tete.readUInt32BE(8);
  if (n <= 0 || n > 64 * 1024) throw new Error('en-tête illisible.');
  if (tete.length < 12 + n) throw new Error('en-tête tronqué.');
  const entete = tete.subarray(0, 12 + n);
  let json;
  try { json = JSON.parse(tete.subarray(12, 12 + n).toString('utf8')); } catch { throw new Error('en-tête illisible.'); }
  if (json.v !== 1 || json.algo !== ALGO) throw new Error(`format inconnu (${json.algo ?? '?'}).`);
  return { entete: Buffer.from(entete), json, longueur: 12 + n };
}

/** Ouvre avec la clé privée : rend le déchiffreur, sceau posé. */
export function ouvre({ entete, json }, clePrivee, sceau) {
  const destBrut = brut(createPublicKey(clePrivee));
  if (json.empreinte !== createHash('sha256').update(destBrut).digest('hex').slice(0, 32)) {
    throw new Error(`ce fichier a été scellé pour une autre clé (empreinte ${json.empreinte}).`);
  }
  const ephBrut = Buffer.from(json.eph, 'base64');
  const ephPub = createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: ephBrut.toString('base64url') }, format: 'jwk' });
  const secret = diffieHellman({ privateKey: clePrivee, publicKey: ephPub });
  const dechiffre = createDecipheriv('aes-256-gcm', cleDeSession(secret, ephBrut, destBrut), Buffer.from(json.iv, 'base64'));
  dechiffre.setAAD(entete);
  dechiffre.setAuthTag(sceau);
  return dechiffre;
}

/** Scelle un petit contenu d'un bloc (un fichier du Storage). */
export function scelleUnBloc(clePublique, contenu, genre = 'fichier') {
  const { entete, chiffre } = scelle(clePublique, { genre, compression: 'aucune' });
  return Buffer.concat([entete, chiffre.update(contenu), chiffre.final(), chiffre.getAuthTag()]);
}

export function ouvreUnBloc(tout, clePrivee) {
  const lu = lisLEntete(tout);
  if (tout.length < lu.longueur + LONGUEUR_DU_SCEAU) throw new Error('fichier tronqué.');
  const sceau = tout.subarray(tout.length - LONGUEUR_DU_SCEAU);
  const d = ouvre(lu, clePrivee, sceau);
  try {
    return Buffer.concat([d.update(tout.subarray(lu.longueur, tout.length - LONGUEUR_DU_SCEAU)), d.final()]);
  } catch {
    throw new Error('le sceau ne correspond pas : fichier abîmé, tronqué ou modifié.');
  }
}

/* Les flux : chiffrer en marchant, sans jamais tenir l'archive en mémoire. */
export const chiffreur = (chiffre) => new Transform({
  transform(c, _e, cb) { try { cb(null, chiffre.update(c)); } catch (e) { cb(e); } },
  flush(cb) {
    try { this.push(chiffre.final()); this.push(chiffre.getAuthTag()); cb(); } catch (e) { cb(e); }
  },
});

export const dechiffreur = (dechiffre) => new Transform({
  transform(c, _e, cb) { try { cb(null, dechiffre.update(c)); } catch (e) { cb(e); } },
  flush(cb) {
    try { this.push(dechiffre.final()); cb(); } catch { cb(new Error('le sceau ne correspond pas : archive abîmée, tronquée ou modifiée.')); }
  },
});

/** Compte et hache ce qui passe (l'empreinte SHA-256 du manifeste). */
export function compteur() {
  const hache = createHash('sha256');
  const t = new Transform({
    transform(c, _e, cb) { hache.update(c); t.octets += c.length; cb(null, c); },
  });
  t.octets = 0;
  t.empreinte = () => hache.digest('hex');
  return t;
}

/** Découpe en lignes, sans jamais refendre une ligne déjà lue (une ligne
    peut peser seize mégaoctets : un cliché de nuit). */
export function decoupeEnLignes() {
  const dec = new StringDecoder('utf8');
  let reste = '';
  return new Transform({
    readableObjectMode: true,
    transform(c, _e, cb) {
      const s = dec.write(c);
      let debut = 0;
      let i;
      while ((i = s.indexOf('\n', debut)) !== -1) {
        const l = reste + s.slice(debut, i);
        reste = '';
        if (l) this.push(l);
        debut = i + 1;
      }
      reste += s.slice(debut);
      cb();
    },
    flush(cb) {
      reste += dec.end();
      if (reste) this.push(reste);
      cb();
    },
  });
}

/* ══ LES NOMS, LA GARDE ════════════════════════════════════════════════ */

const formateurDuSalon = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Porto-Novo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** Le nom d'une archive, à l'heure de Cotonou (le poste peut être réglé
    ailleurs) : il se trie comme le temps. */
export function nomDeLArchive(ms) {
  const p = {};
  for (const x of formateurDuSalon.formatToParts(ms)) p[x.type] = x.value;
  return `mnd-sauvegarde-${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}${p.second}.mndsauv`;
}

export const nomDuManifeste = (archive) => archive.replace(/\.mndsauv$/, SUFFIXE_DU_MANIFESTE);

/** Les archives de trop : on garde les `garder` plus récentes, jamais moins
    d'une (une garde illisible vaut le défaut). Les fichiers qui ne portent
    pas un nom d'archive ne sont jamais touchés. */
export function archivesAEffacer(noms, garder) {
  const g = Number(garder);
  const n = Number.isFinite(g) ? Math.max(1, Math.floor(g)) : GARDER_PAR_DEFAUT;
  const archives = noms.filter((x) => NOM_D_ARCHIVE.test(x)).sort();
  return archives.length > n ? archives.slice(0, archives.length - n) : [];
}

/** Les fichiers du Storage qu'aucune archive gardée ne cite plus. */
export function fichiersOrphelins(noms, cites) {
  return noms.filter((x) => {
    const m = NOM_DE_FICHIER.exec(x);
    return m && !cites.has(m[1]);
  });
}

/** L'identifiant d'un fichier du Storage : un fichier inchangé (même seau,
    même chemin, même etag, même date, même taille) ne se retélécharge pas. */
export const idDuFichier = (o) => createHash('sha256')
  .update([o.bucket, o.nom, o.etag ?? '', o.maj ?? '', String(o.taille ?? '')].join('\0'))
  .digest('hex').slice(0, 40);

/** Le manifeste en clair : des dates, des poids, des noms de TABLES et de
    seaux, des comptes, l'empreinte. Ni un nom de cliente, ni un chemin de
    fichier : ceux-là ne vivent que dans l'archive scellée. */
export function manifeste({ archive, priseLe, dureeS, octets, sha256, empreinteDeLaCle, tables, stockage, projet }) {
  const lignes = Object.values(tables).reduce((s, n) => s + n, 0);
  return {
    format: 1,
    outil: VERSION,
    projet,
    archive,
    prise_le: priseLe,
    duree_s: dureeS,
    octets,
    sha256,
    empreinte: empreinteDeLaCle,
    tables,
    lignes,
    stockage: {
      objets: stockage.objets,
      octets: stockage.octets,
      par_seau: stockage.parSeau,
      disparus: stockage.disparus,
      fichiers: stockage.fichiers,
      blobs: stockage.blobs,
    },
  };
}

/* ══ LE SQL ════════════════════════════════════════════════════════════ */

export const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;
export const litteral = (s) => `'${String(s).replace(/'/g, "''")}'`;
export const qualifie = (schema, nom) => `${ident(schema)}.${ident(nom)}`;

/** Un guillemet dollar que le texte ne contient pas. */
export function dollar(texte) {
  let tag;
  do { tag = `$mnd${randomBytes(6).toString('hex')}$`; } while (String(texte).includes(tag));
  return tag;
}

/** Les tables à exporter : tout le schéma public, plus les comptes de
    connexion (auth.users et auth.identities, empreintes des mots de passe
    comprises : c'est tout l'intérêt). Leur clé primaire (pour avancer page
    par page), leurs colonnes (une colonne générée ne se réinsère pas), et une
    estimation du poids d'une ligne (pour la première page). */
export const REQUETE_DES_TABLES = `select n.nspname as schema, c.relname as nom,
  coalesce((select jsonb_agg(jsonb_build_object('nom', a.attname, 'type', format_type(a.atttypid, a.atttypmod)) order by array_position(i.indkey::int2[], a.attnum))
     from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
     where i.indrelid = c.oid and i.indisprimary), '[]'::jsonb) as cle,
  (select jsonb_agg(jsonb_build_object('nom', a.attname, 'type', format_type(a.atttypid, a.atttypmod),
       'genere', nullif(a.attgenerated::text, ''), 'identite', nullif(a.attidentity::text, '')) order by a.attnum)
     from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as colonnes,
  pg_total_relation_size(c.oid) as octets, greatest(c.reltuples, 0)::bigint as estime
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' and not c.relispartition
  and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in ('users', 'identities')))
order by case when n.nspname = 'public' then 0 when c.relname = 'users' then 1 else 2 end, c.relname`;

/** La première page d'une table : visée à six mégaoctets d'après son poids
    estimé (le JSON pèse environ trois fois le stockage compressé). */
export function premierePage(t) {
  const octets = Number(t.octets) || 0;
  const estime = Number(t.estime) || 0;
  if (!octets || !estime) return 500;
  const parLigne = (octets / estime) * 3;
  return Math.max(1, Math.min(2000, Math.floor(PAGE_VISEE_OCTETS / parLigne)));
}

/** La page suivante : ajustée sur ce que la précédente a vraiment pesé, ET
    sur le temps qu'elle a pris (1er décembre 2026) : le rôle de lecture de
    l'API coupe toute requête au bout de deux minutes ; une page vise vingt
    secondes au plus, la suivante rapetisse si celle-ci a traîné. */
export const PAGE_VISEE_MS = 20_000;
export function pageSuivante(n, lignes, octets, dureeMs = 0) {
  if (!lignes || !octets) return n;
  const parLePoids = Math.floor(PAGE_VISEE_OCTETS / (octets / lignes));
  const parLeTemps = dureeMs > 0 ? Math.floor((n * PAGE_VISEE_MS) / dureeMs) : Infinity;
  return Math.max(1, Math.min(PAGE_MAX_LIGNES, parLePoids, parLeTemps));
}

/** Une requête trop longue (le délai de deux minutes du rôle de lecture,
    code 57014), un 5xx ou une panne de réseau : on la recoupe plutôt que
    d'abandonner. */
export const estTropLongue = (e) => !!(e?.reseau || (e?.statut ?? 0) >= 500 || /57014|statement timeout|canceling statement/i.test(String(e?.message ?? '')));

/** Une erreur qui dit OÙ : la table (et le cliché) dans le message, sans
    perdre ce qui permet de la recouper. */
export const ErreurSituee = (ou, e) => Object.assign(new Error(`${ou} : ${String(e?.message ?? e)}`), { statut: e?.statut, reseau: e?.reseau });

/* ══ LES CLICHÉS DE NUIT, PAR MORCEAUX (1er décembre 2026) ═════════════

   La première mise en service a cassé là : une ligne de `sauvegardes_nuit`
   porte un cliché de ~16 Mo, et `to_jsonb(x)` la reconstruit entière (de 23
   à 55 s, une fois plus de deux minutes : le rôle de lecture coupe). On ne
   la lit donc plus d'un bloc : la tête du cliché (tout sauf `tables`) et la
   liste de ses tables, puis les tables par lots de quatre mégaoctets au
   plus, et une table trop lourde à elle seule par tranches de lignes.
   Chaque requête ne décompresse le cliché qu'une fois (CTE matérialisée).
   L'empreinte md5 du texte de `tables`, calculée par la base, est comparée
   à celle du texte recomposé : identiques à l'octet, ou l'export échoue. */
export const TABLES_EN_MORCEAUX = { sauvegardes_nuit: { colonne: 'cliche', sous: 'tables' } };
export const MORCEAU_VISE_OCTETS = 4 * 1024 * 1024;

const laCleUnique = ({ schema, nom, cle }) => {
  if (!Array.isArray(cle) || cle.length !== 1) throw new Error(`${schema}.${nom} : une table lue par morceaux veut une clé primaire simple.`);
  return { k: `x.${ident(cle[0].nom)}`, type: cle[0].type };
};

/** La tête de la ligne suivante : sa clé, ses autres colonnes, la colonne
    lourde sans sa sous-clé, et la liste de ce qu'il y a sous la sous-clé
    (nom, poids, nombre de lignes), dans l'ordre même de la base. JAMAIS
    to_jsonb(x) sur la ligne entière. */
export function requeteDeLaTete({ schema, nom, cle, colonnes, colonne, sous, apres }) {
  const { k, type } = laCleUnique({ schema, nom, cle });
  const autres = (colonnes ?? []).filter((c) => c.nom !== colonne);
  const hors = `jsonb_build_object(${autres.map((c) => `${litteral(c.nom)}, x.${ident(c.nom)}`).join(', ')})`;
  const col = `x.${ident(colonne)}`;
  const ou = apres ? ` where ${k} > ${litteral(apres[0])}::${type}` : '';
  return `with c as materialized (select ${k}::text as k0, ${hors}::text as hors, jsonb_typeof(${col}) as genre,
    case when jsonb_typeof(${col}) = 'object' then (${col} - ${litteral(sous)})::text end as tete, ${col} -> ${litteral(sous)} as t
  from ${qualifie(schema, nom)} x${ou} order by ${k} limit 1)
select c.k0, c.hors, c.genre, c.tete, jsonb_typeof(c.t) as genre_sous,
  case when jsonb_typeof(c.t) = 'object' then md5(c.t::text) end as empreinte,
  case when jsonb_typeof(c.t) = 'object' then coalesce((select jsonb_agg(jsonb_build_object('k', s.k, 'o', pg_column_size(c.t -> s.k),
    'n', case when jsonb_typeof(c.t -> s.k) = 'array' then jsonb_array_length(c.t -> s.k) end) order by s.i)
    from jsonb_object_keys(c.t) with ordinality s(k, i)), '[]'::jsonb)::text end as cles
from c`;
}

/** Un lot de tables du cliché, chacune en texte. */
export function requeteDesMorceaux({ schema, nom, cle, colonne, sous, valeur, cles }) {
  const { k, type } = laCleUnique({ schema, nom, cle });
  return `with c as materialized (select x.${ident(colonne)} -> ${litteral(sous)} as t from ${qualifie(schema, nom)} x where ${k} = ${litteral(valeur)}::${type})
select s.k, (c.t -> s.k)::text as v from c, unnest(array[${cles.map(litteral).join(', ')}]::text[]) s(k)`;
}

/** Une tranche des lignes d'une table trop lourde du cliché (de exclu, a
    inclus), séparées comme la base les sépare : recollées, elles redonnent
    le texte exact du tableau. */
export function requeteDUneTranche({ schema, nom, cle, colonne, sous, valeur, morceau, de, a }) {
  const { k, type } = laCleUnique({ schema, nom, cle });
  return `with c as materialized (select x.${ident(colonne)} -> ${litteral(sous)} -> ${litteral(morceau)} as a from ${qualifie(schema, nom)} x where ${k} = ${litteral(valeur)}::${type})
select count(*)::int as n, coalesce(string_agg(z.e::text, ', ' order by z.i), '') as v
from c, jsonb_array_elements(c.a) with ordinality z(e, i) where z.i > ${Math.floor(de)} and z.i <= ${Math.floor(a)}`;
}

/** La colonne entière, quand elle n'a pas la forme attendue (pas un objet,
    ou pas de sous-clé objet) : rare, et alors petite. */
export function requeteDeLaColonneEntiere({ schema, nom, cle, colonne, valeur }) {
  const { k, type } = laCleUnique({ schema, nom, cle });
  return `select x.${ident(colonne)}::text as v from ${qualifie(schema, nom)} x where ${k} = ${litteral(valeur)}::${type}`;
}

/** Les lots : des tables dont le poids cumulé tient sous le budget ; une
    table-tableau plus lourde que le budget part à part, en tranches. */
export function lotsDuCliche(cles, budget = MORCEAU_VISE_OCTETS) {
  const lots = [];
  const lourdes = [];
  let lot = [];
  let poids = 0;
  for (const c of cles) {
    const o = Number(c.o) || 0;
    if (o > budget && c.n != null) { lourdes.push(c); continue; }
    if (lot.length && poids + o > budget) { lots.push(lot); lot = []; poids = 0; }
    lot.push(c.k);
    poids += o;
  }
  if (lot.length) lots.push(lot);
  return { lots, lourdes };
}

/** Le nombre de lignes d'une tranche, pour tenir sous le budget. */
export const lignesParTranche = (c, budget = MORCEAU_VISE_OCTETS) =>
  Math.max(1, Math.floor((Number(c.n) || 1) * budget / Math.max(1, Number(c.o) || 1)));

/** Recompose le texte JSON de la ligne : ses autres colonnes, puis la
    colonne lourde (sa tête, puis la sous-clé et ses tables dans l'ordre de
    la base, séparées comme la base les sépare). */
export function recomposeLaLigne({ hors, colonne, sous, tete, cles, parties, colonneEntiere }) {
  const ajoute = (objet, cle, valeur) => (objet === '{}' ? `{${JSON.stringify(cle)}: ${valeur}}` : `${objet.slice(0, -1)}, ${JSON.stringify(cle)}: ${valeur}}`);
  let texteDeLaColonne = colonneEntiere;
  let texteDeSous = null;
  if (texteDeLaColonne === undefined) {
    texteDeSous = `{${cles.map((c) => `${JSON.stringify(c.k)}: ${parties.get(c.k)}`).join(', ')}}`;
    texteDeLaColonne = ajoute(tete, sous, texteDeSous);
  }
  return { ligne: ajoute(hors, colonne, texteDeLaColonne ?? 'null'), texteDeSous };
}

/** Une page, par la clé primaire (jamais par décalage : une ligne ajoutée
    pendant la nuit ne fait ni doublon ni trou) ; une table sans clé primaire
    (les replis) avance par ctid. Chaque ligne sort en TEXTE JSON, recopiée
    telle quelle : aucun nombre ne passe par un flottant. */
export function requeteDePage({ schema, nom, cle, apres, n }) {
  const parCtid = !Array.isArray(cle) || cle.length === 0;
  const cols = parCtid ? ['x.ctid'] : cle.map((c) => `x.${ident(c.nom)}`);
  const types = parCtid ? ['tid'] : cle.map((c) => c.type);
  const k = cols.map((c, i) => `${c}::text as k${i}`).join(', ');
  let ou = '';
  if (apres) {
    if (apres.length !== cols.length) throw new Error(`clé de page incomplète pour ${schema}.${nom}`);
    const droite = apres.map((v, i) => `${litteral(v)}::${types[i]}`);
    ou = cols.length === 1 ? ` where ${cols[0]} > ${droite[0]}` : ` where (${cols.join(', ')}) > (${droite.join(', ')})`;
  }
  const limite = Math.max(1, Math.floor(n));
  return `select ${k}, to_jsonb(x)::text as r from ${qualifie(schema, nom)} x${ou} order by ${cols.join(', ')} limit ${limite}`;
}

export const cleDeLaLigne = (ligne, cle) => {
  const n = Array.isArray(cle) && cle.length ? cle.length : 1;
  return Array.from({ length: n }, (_, i) => ligne[`k${i}`]);
};

/** Le schéma, pour reconstruire une base vide : extensions, types, séquences,
    tables (colonnes, contraintes, index, droits, RLS), fonctions, vues,
    déclencheurs, politiques (public et storage), publication du direct, et
    les tâches cron (gardées pour mémoire : la restauration ne les repose
    JAMAIS, elles appelleraient les fonctions de la Maison). */
export const REQUETE_DU_SCHEMA = `select jsonb_build_object(
  'version', current_setting('server_version'),
  'extensions', coalesce((select jsonb_agg(jsonb_build_object('nom', e.extname, 'schema', n.nspname) order by e.extname)
      from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname <> 'plpgsql'), '[]'::jsonb),
  'enums', coalesce((select jsonb_agg(jsonb_build_object('nom', t.typname,
        'valeurs', (select jsonb_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid)) order by t.typname)
      from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype = 'e'), '[]'::jsonb),
  'sequences', coalesce((select jsonb_agg(jsonb_build_object('nom', s.sequencename, 'type', s.data_type::text,
        'debut', s.start_value::text, 'pas', s.increment_by::text, 'min', s.min_value::text, 'max', s.max_value::text,
        'cycle', s.cycle, 'derniere', s.last_value::text,
        'identite', exists (select 1 from pg_depend d where d.objid = (quote_ident(s.schemaname) || '.' || quote_ident(s.sequencename))::regclass and d.deptype = 'i'),
        'proprietaire', (select quote_ident(c2.relname) || '.' || quote_ident(a.attname) from pg_depend d
            join pg_class c2 on c2.oid = d.refobjid join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
            where d.objid = (quote_ident(s.schemaname) || '.' || quote_ident(s.sequencename))::regclass and d.deptype = 'a' limit 1)
      ) order by s.sequencename) from pg_sequences s where s.schemaname = 'public'), '[]'::jsonb),
  'tables', coalesce((select jsonb_agg(jsonb_build_object(
        'nom', c.relname, 'rls', c.relrowsecurity, 'rlsForcee', c.relforcerowsecurity, 'acl', c.relacl::text[],
        'colonnes', (select jsonb_agg(jsonb_build_object('nom', a.attname, 'type', format_type(a.atttypid, a.atttypmod),
            'nonNul', a.attnotnull, 'defaut', pg_get_expr(ad.adbin, ad.adrelid),
            'genere', nullif(a.attgenerated::text, ''), 'identite', nullif(a.attidentity::text, '')) order by a.attnum)
          from pg_attribute a left join pg_attrdef ad on ad.adrelid = a.attrelid and ad.adnum = a.attnum
          where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped),
        'contraintes', coalesce((select jsonb_agg(jsonb_build_object('nom', k.conname, 'genre', k.contype::text, 'def', pg_get_constraintdef(k.oid)) order by k.contype, k.conname)
          from pg_constraint k where k.conrelid = c.oid and k.contype in ('p', 'u', 'c', 'f', 'x')), '[]'::jsonb),
        'index', coalesce((select jsonb_agg(pg_get_indexdef(i.indexrelid) order by i.indexrelid)
          from pg_index i where i.indrelid = c.oid
            and not exists (select 1 from pg_constraint k where k.conindid = i.indexrelid and k.conrelid = c.oid)), '[]'::jsonb)
      ) order by c.relname)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relispartition), '[]'::jsonb),
  'vues', coalesce((select jsonb_agg(jsonb_build_object('nom', c.relname, 'genre', c.relkind::text, 'def', pg_get_viewdef(c.oid), 'acl', c.relacl::text[]) order by c.oid)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('v', 'm')), '[]'::jsonb),
  'fonctions', coalesce((select jsonb_agg(jsonb_build_object('signature', p.oid::regprocedure::text, 'def', pg_get_functiondef(p.oid), 'acl', p.proacl::text[]) order by p.proname, p.oid)
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind in ('f', 'p')
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')), '[]'::jsonb),
  'declencheurs', coalesce((select jsonb_agg(jsonb_build_object('schema', n.nspname, 'table', c.relname, 'nom', t.tgname,
        'def', pg_get_triggerdef(t.oid), 'actif', t.tgenabled::text) order by n.nspname, c.relname, t.tgname)
      from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
      join pg_proc p on p.oid = t.tgfoid join pg_namespace pn on pn.oid = p.pronamespace
      where not t.tgisinternal and (n.nspname = 'public' or pn.nspname = 'public')), '[]'::jsonb),
  'politiques', coalesce((select jsonb_agg(jsonb_build_object('schema', schemaname, 'table', tablename, 'nom', policyname,
        'permissive', permissive, 'roles', roles, 'commande', cmd, 'using', qual, 'check', with_check) order by schemaname, tablename, policyname)
      from pg_policies where schemaname in ('public', 'storage')), '[]'::jsonb),
  'publication', coalesce((select jsonb_agg(jsonb_build_object('schema', schemaname, 'table', tablename) order by schemaname, tablename)
      from pg_publication_tables where pubname = 'supabase_realtime'), '[]'::jsonb),
  'crons', case when to_regclass('cron.job') is null then '[]'::jsonb
      else (select coalesce(jsonb_agg(jsonb_build_object('nom', jobname, 'quand', schedule, 'commande', command, 'actif', active) order by jobid), '[]'::jsonb) from cron.job) end
)::text as schema`;

/** Le Storage : les seaux, et la liste des objets (seau, chemin, taille,
    type, etag, date). Les chemins ne quittent la machine que scellés. */
export const REQUETE_DU_STOCKAGE = `select
  (select coalesce(jsonb_agg(to_jsonb(b) order by b.id), '[]'::jsonb) from storage.buckets b)::text as seaux,
  (select coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'nom', o.name, 'taille', (o.metadata ->> 'size')::bigint,
      'type', o.metadata ->> 'mimetype', 'etag', o.metadata ->> 'eTag', 'maj', o.updated_at) order by o.bucket_id, o.name), '[]'::jsonb)
    from storage.objects o)::text as objets`;

/** La note du dernier passage (sans donnée personnelle). */
export function requeteDeLaNote(id, data) {
  if (id !== NOTE_REUSSIE && id !== NOTE_TENTATIVE) throw new Error(`note inconnue : ${id}`);
  const json = JSON.stringify(data);
  const tag = dollar(json);
  return `insert into public.${TABLE_DES_NOTES} (id, branch_id, data, updated_at) values (${litteral(id)}, null, ${tag}${json}${tag}::jsonb, now())
on conflict (id) do update set data = excluded.data, updated_at = now()`;
}

/* ══ LA RESTAURATION : LE SCHÉMA, LES DROITS, LES LOTS ═════════════════ */

const DROITS_DE_TABLE = { r: 'select', a: 'insert', w: 'update', d: 'delete', D: 'truncate', x: 'references', t: 'trigger' };
const ROLES_DE_SUPABASE = ['anon', 'authenticated', 'service_role'];

/** « anon=arwdDxtm/postgres » → { role: 'anon', lettres: 'arwdDxtm' }.
    Le bénéficiaire vide est PUBLIC. */
export function droitsDe(acl) {
  if (!Array.isArray(acl)) return [];
  const out = [];
  for (const brute of acl) {
    const m = /^("?)((?:[^"=]|"")*)\1=([A-Za-z*]*)\//.exec(String(brute));
    if (!m) continue;
    out.push({ role: m[2] === '' ? 'public' : m[2].replace(/""/g, '"'), lettres: m[3].replace(/\*/g, '') });
  }
  return out;
}

const pourQui = (role) => (role === 'public' ? 'public' : ident(role));

/** Les droits d'une table, reproduits à l'identique pour les rôles de
    Supabase (une ACL vide = les droits par défaut : rien à écrire). */
export function droitsDeTable(objet, acl) {
  if (!Array.isArray(acl)) return [];
  const out = [`revoke all on table ${objet} from public, anon, authenticated, service_role`];
  for (const { role, lettres } of droitsDe(acl)) {
    if (role !== 'public' && !ROLES_DE_SUPABASE.includes(role)) continue;
    const droits = [...new Set([...lettres].map((l) => DROITS_DE_TABLE[l]).filter(Boolean))];
    if (droits.length) out.push(`grant ${droits.join(', ')} on table ${objet} to ${pourQui(role)}`);
  }
  return out;
}

/** Les droits d'une fonction : une ACL posée (0065 révoque, par exemple) se
    reproduit ; une ACL nulle laisse le défaut. */
export function droitsDeFonction(signature, acl) {
  if (!Array.isArray(acl)) return [];
  const out = [`revoke all on function ${signature} from public, anon, authenticated, service_role`];
  for (const { role, lettres } of droitsDe(acl)) {
    if (role !== 'public' && !ROLES_DE_SUPABASE.includes(role)) continue;
    if (lettres.includes('X')) out.push(`grant execute on function ${signature} to ${pourQui(role)}`);
  }
  return out;
}

const sansPointVirgule = (s) => String(s).trim().replace(/;\s*$/, '');

/** Le schéma d'une archive, en deux temps autour des données : AVANT
    (extensions, types, séquences, fonctions, tables, contraintes sauf les
    clés étrangères) et APRÈS (valeurs des séquences, clés étrangères, index,
    vues, déclencheurs, RLS, politiques, droits, publication). Les
    déclencheurs viennent APRÈS les données : charger une ligne ne doit rien
    déclencher. Les tâches cron ne sont JAMAIS reposées.
    `refSource` → `refCible` : une adresse de la Maison écrite dans une
    fonction devient celle du projet restauré (il n'appellera jamais la
    Maison). */
export function ddlDeRestauration(schema, { refSource, refCible } = {}) {
  const r = (s) => (refSource && refCible ? String(s).split(refSource).join(refCible) : String(s));
  const avant = [];
  const apres = [];
  const pose = (liste, genre, sql, objet) => liste.push({ genre, objet, sql: r(sansPointVirgule(sql)) });

  for (const e of schema.extensions ?? []) {
    pose(avant, 'extension', `create extension if not exists ${ident(e.nom)} with schema ${ident(e.schema)}`, e.nom);
  }
  for (const t of schema.enums ?? []) {
    pose(avant, 'type', `do $mndtype$ begin create type public.${ident(t.nom)} as enum (${(t.valeurs ?? []).map(litteral).join(', ')}); exception when duplicate_object then null; end $mndtype$`, t.nom);
  }
  for (const s of schema.sequences ?? []) {
    if (s.identite) continue;
    pose(avant, 'sequence', `create sequence if not exists public.${ident(s.nom)} as ${s.type} increment by ${s.pas} minvalue ${s.min} maxvalue ${s.max} start with ${s.debut}${s.cycle ? ' cycle' : ' no cycle'}`, s.nom);
  }
  for (const f of schema.fonctions ?? []) {
    pose(avant, 'fonction', f.def, f.signature);
  }
  for (const t of schema.tables ?? []) {
    const q = `public.${ident(t.nom)}`;
    const colonnes = (t.colonnes ?? []).map((c) => {
      let s = `${ident(c.nom)} ${c.type}`;
      if (c.genere === 's') s += ` generated always as (${c.defaut}) stored`;
      else if (c.identite === 'a') s += ' generated always as identity';
      else if (c.identite === 'd') s += ' generated by default as identity';
      else if (c.defaut != null) s += ` default ${c.defaut}`;
      if (c.nonNul) s += ' not null';
      return s;
    });
    pose(avant, 'table', `create table if not exists ${q} (${colonnes.join(', ')})`, t.nom);
    for (const k of t.contraintes ?? []) {
      if (k.genre === 'f') continue;
      pose(avant, 'contrainte', `alter table ${q} add constraint ${ident(k.nom)} ${k.def}`, `${t.nom}.${k.nom}`);
    }
  }

  for (const s of schema.sequences ?? []) {
    if (s.proprietaire && !s.identite) pose(apres, 'sequence', `alter sequence public.${ident(s.nom)} owned by public.${s.proprietaire}`, s.nom);
    if (s.derniere != null) pose(apres, 'sequence', `select setval(${litteral(`public.${ident(s.nom)}`)}, ${s.derniere}, true)`, s.nom);
  }
  for (const t of schema.tables ?? []) {
    for (const k of t.contraintes ?? []) {
      if (k.genre !== 'f') continue;
      pose(apres, 'cle-etrangere', `alter table public.${ident(t.nom)} add constraint ${ident(k.nom)} ${k.def}`, `${t.nom}.${k.nom}`);
    }
    for (const def of t.index ?? []) {
      pose(apres, 'index', String(def).replace(/^CREATE (UNIQUE )?INDEX /, (_m, u) => `CREATE ${u ?? ''}INDEX IF NOT EXISTS `), t.nom);
    }
  }
  for (const v of schema.vues ?? []) {
    const corps = sansPointVirgule(v.def);
    pose(apres, 'vue', v.genre === 'm'
      ? `create materialized view if not exists public.${ident(v.nom)} as ${corps}`
      : `create or replace view public.${ident(v.nom)} as ${corps}`, v.nom);
  }
  for (const d of schema.declencheurs ?? []) {
    const q = qualifie(d.schema, d.table);
    pose(apres, 'declencheur', `drop trigger if exists ${ident(d.nom)} on ${q}; ${sansPointVirgule(d.def)}`, `${d.table}.${d.nom}`);
    if (d.actif === 'D') pose(apres, 'declencheur', `alter table ${q} disable trigger ${ident(d.nom)}`, `${d.table}.${d.nom}`);
  }
  for (const t of schema.tables ?? []) {
    const q = `public.${ident(t.nom)}`;
    if (t.rls) pose(apres, 'rls', `alter table ${q} enable row level security`, t.nom);
    if (t.rlsForcee) pose(apres, 'rls', `alter table ${q} force row level security`, t.nom);
    for (const g of droitsDeTable(q, t.acl)) pose(apres, 'droits', g, t.nom);
  }
  for (const p of schema.politiques ?? []) {
    const q = qualifie(p.schema, p.table);
    const roles = (p.roles ?? ['public']).map(pourQui).join(', ');
    pose(apres, 'politique', `drop policy if exists ${ident(p.nom)} on ${q}; create policy ${ident(p.nom)} on ${q} as ${String(p.permissive).toLowerCase()} for ${String(p.commande).toLowerCase()} to ${roles}${p.using ? ` using (${p.using})` : ''}${p.check ? ` with check (${p.check})` : ''}`, `${p.table}.${p.nom}`);
  }
  for (const f of schema.fonctions ?? []) {
    for (const g of droitsDeFonction(f.signature, f.acl)) pose(apres, 'droits', g, f.signature);
  }
  for (const v of schema.vues ?? []) {
    for (const g of droitsDeTable(`public.${ident(v.nom)}`, v.acl)) pose(apres, 'droits', g, v.nom);
  }
  for (const p of schema.publication ?? []) {
    pose(apres, 'publication', `do $mndpub$ begin alter publication supabase_realtime add table ${qualifie(p.schema, p.table)}; exception when duplicate_object or undefined_object then null; end $mndpub$`, p.table);
  }
  return { avant, apres, cronsNonReposes: (schema.crons ?? []).map((c) => c.nom) };
}

/** Les colonnes à insérer : celles de l'archive que la cible connaît, sans
    les colonnes générées (la base les recalcule ; les écrire est refusé). */
export function colonnesAInserer(colonnesDeLArchive, colonnesDeLaCible) {
  const cible = colonnesDeLaCible ? new Map(colonnesDeLaCible.map((c) => [c.nom, c])) : null;
  return (colonnesDeLArchive ?? []).filter((c) => {
    if (c.genere) return false;
    if (!cible) return true;
    const t = cible.get(c.nom);
    return !!t && !t.genere;
  }).map((c) => c.nom);
}

/** Un lot d'insertion : les lignes (texte JSON tel que sorti de la base)
    repassent par jsonb_populate_recordset. Une colonne « generated always as
    identity » exige « overriding system value ». */
export function requeteDInsertion({ schema, nom, colonnes, lignes, identiteToujours }) {
  const q = qualifie(schema, nom);
  const cols = colonnes.map(ident).join(', ');
  const corps = `[${lignes.join(',')}]`;
  const tag = dollar(corps);
  return `insert into ${q} (${cols})${identiteToujours ? ' overriding system value' : ''} select ${cols} from jsonb_populate_recordset(null::${q}, ${tag}${corps}${tag}::jsonb) on conflict do nothing`;
}

/** Les instructions, par lots d'au plus `max` octets. */
export function enLots(liste, max = 400_000) {
  const lots = [];
  let lot = [];
  let taille = 0;
  for (const x of liste) {
    const t = Buffer.byteLength(x.sql);
    if (lot.length && taille + t > max) { lots.push(lot); lot = []; taille = 0; }
    lot.push(x);
    taille += t;
  }
  if (lot.length) lots.push(lot);
  return lots;
}

/* ══ LES CHEMINS ═══════════════════════════════════════════════════════ */

/** Un chemin est-il sous ce dossier (sans tenir compte de la casse, Windows) ? */
export function estSous(chemin, dossier, sep = '\\') {
  const norme = (p) => String(p).replace(/[\\/]+/g, sep).replace(/[\\/]+$/, '').toLowerCase();
  const c = norme(chemin);
  const d = norme(dossier);
  return !!d && (c === d || c.startsWith(d + sep));
}

/** Le dépôt de code qui contient ce chemin, s'il y en a un : un dossier dont
    le `.git` est une copie de travail (un fichier `.git`), qui a un dépôt
    distant, ou qui porte un package.json. Le `.git` vide posé un jour dans
    le dossier de l'utilisateur (sans distant, sans code) ne compte pas : il
    ne part nulle part. Le dépôt de la Maison est PUBLIC : rien de la
    sauvegarde ne s'y écrit jamais. */
export function depotQuiContient(chemin, { existe = existsSync, lis = (f) => readFileSync(f, 'utf8'), estUnFichier = (f) => statSync(f).isFile() } = {}) {
  for (let d = path.resolve(chemin); ; d = path.dirname(d)) {
    const git = path.join(d, '.git');
    if (existe(git)) {
      if (estUnFichier(git)) return d;
      const config = path.join(git, 'config');
      if (existe(config) && /^\s*\[remote\s/m.test(lis(config))) return d;
      if (existe(path.join(d, 'package.json'))) return d;
    }
    if (path.dirname(d) === d) return null;
  }
}

/** Les dossiers OneDrive de ce poste (variables posées par OneDrive). */
export function dossiersOneDrive(env = process.env) {
  return [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].filter((x) => typeof x === 'string' && x.trim());
}

/* ══ LES PORTES : L'API DE GESTION DE SUPABASE, LE STORAGE ═════════════

   La même clé personnelle que `mise-en-ligne.mjs` (SUPABASE_ACCESS_TOKEN,
   sinon ~/.supabase/access-token) : elle ne vit jamais dans le dépôt. La clé
   de service, pour lire les fichiers du Storage, est demandée à l'API au
   moment même (`api-keys?reveal=true`) et ne s'écrit nulle part. */

export const API_DE_GESTION = 'https://api.supabase.com/v1';

const attendsPar = (ms) => new Promise((r) => setTimeout(r, ms));

export class ErreurDePorte extends Error {
  constructor(message, { statut, reseau } = {}) {
    super(message);
    this.statut = statut;
    this.reseau = !!reseau;
  }
}

const messageDe = (texte) => {
  try {
    const d = JSON.parse(texte);
    return String(d?.message ?? d?.error ?? texte).slice(0, 300);
  } catch {
    return String(texte).slice(0, 300);
  }
};

/** Patiente sur un 429 (le plafond est de 120 appels par minute), réessaie
    sur une panne de réseau ou un 5xx, s'arrête net sur un refus. */
export function clientDeGestion({ jeton, ref, base = API_DE_GESTION, fetch: f = globalThis.fetch, attends = attendsPar, essais = 5 }) {
  if (!jeton) throw new Error('aucune clé de l\'API de gestion Supabase sur ce poste (SUPABASE_ACCESS_TOKEN ou ~/.supabase/access-token).');
  if (!/^[a-z0-9]{20}$/.test(String(ref ?? ''))) throw new Error(`référence de projet invalide : ${ref}`);
  async function appel(methode, chemin, corps, { essais: n = essais } = {}) {
    let derniere;
    let patiences = 0;
    for (let i = 0; i < n; i++) {
      let r;
      try {
        r = await f(`${base}${chemin}`, {
          method: methode,
          headers: { authorization: `Bearer ${jeton}`, ...(corps ? { 'content-type': 'application/json' } : {}) },
          body: corps ? JSON.stringify(corps) : undefined,
        });
      } catch (e) {
        derniere = new ErreurDePorte(`réseau : ${e?.cause?.code ?? e?.message ?? 'injoignable'}`, { reseau: true });
        if (i < n - 1) await attends(Math.min(90_000, 5_000 * 3 ** i));
        continue;
      }
      const texte = await r.text();
      if (r.status === 429 && patiences < 30) {
        patiences++;
        const s = Number(r.headers.get('retry-after') ?? r.headers.get('x-ratelimit-reset') ?? 30);
        await attends((Number.isFinite(s) ? Math.min(120, Math.max(1, s)) : 30) * 1000 + 500);
        i--;
        continue;
      }
      if (r.status >= 500) {
        derniere = new ErreurDePorte(`le serveur a répondu ${r.status} : ${messageDe(texte)}`, { statut: r.status });
        if (i < n - 1) await attends(Math.min(90_000, 5_000 * 3 ** i));
        continue;
      }
      if (!r.ok) throw new ErreurDePorte(`refusé (${r.status}) : ${messageDe(texte)}`, { statut: r.status });
      try {
        return texte ? JSON.parse(texte) : null;
      } catch {
        throw new ErreurDePorte('réponse illisible de l\'API de gestion.', { statut: r.status });
      }
    }
    throw derniere ?? new ErreurDePorte('aucune réponse.');
  }
  const requete = async (sql, lectureSeule, o) => {
    const d = await appel('POST', `/projects/${ref}/database/query`, lectureSeule ? { query: sql, read_only: true } : { query: sql }, o);
    return Array.isArray(d) ? d : [];
  };
  return {
    ref,
    lis: (sql, o) => requete(sql, true, o),
    ecris: (sql, o) => requete(sql, false, o),
    get: (chemin, o) => appel('GET', chemin, null, o),
    appel,
  };
}

/** Les clés d'API d'un projet, demandées au moment même. */
export async function clesDuProjet(gestion) {
  const cles = await gestion.get(`/projects/${gestion.ref}/api-keys?reveal=true`);
  const liste = Array.isArray(cles) ? cles : [];
  const prends = (pred) => liste.find(pred)?.api_key;
  return {
    service: prends((k) => k.type === 'secret' && k.name === 'default') ?? prends((k) => k.type === 'secret') ?? prends((k) => k.name === 'service_role'),
    publique: prends((k) => k.type === 'publishable') ?? prends((k) => k.name === 'anon'),
  };
}

export const cheminDObjet = (bucket, nom) => `${encodeURIComponent(bucket)}/${String(nom).split('/').map(encodeURIComponent).join('/')}`;

const introuvable = (statut, texte) => statut === 404 || (statut === 400 && /not.?found/i.test(texte));

export function clientDuStockage({ url, cle, fetch: f = globalThis.fetch, attends = attendsPar, essais = 4 }) {
  if (!url || !cle) throw new Error('le Storage demande son adresse et sa clé.');
  const enTetes = { apikey: cle, authorization: `Bearer ${cle}` };
  const reseau = (e) => new ErreurDePorte(`réseau : ${e?.cause?.code ?? e?.message ?? 'injoignable'}`, { reseau: true });
  async function avecEssais(fn) {
    let derniere;
    for (let i = 0; i < essais; i++) {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ErreurDePorte && e.statut && e.statut < 500 && e.statut !== 429) throw e;
        derniere = e;
        if (i < essais - 1) await attends(Math.min(60_000, 3_000 * 3 ** i));
      }
    }
    throw derniere;
  }
  const envoie = async (adresse, init) => {
    try { return await f(adresse, init); } catch (e) { throw reseau(e); }
  };
  return {
    /** Le contenu d'un fichier, ou null s'il a disparu entre la liste et le
        téléchargement (effacé pendant la nuit). */
    telecharge: (bucket, nom) => avecEssais(async () => {
      const r = await envoie(`${url}/storage/v1/object/${cheminDObjet(bucket, nom)}`, { headers: enTetes });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      const texte = await r.text();
      if (introuvable(r.status, texte)) return null;
      throw new ErreurDePorte(`Storage : ${r.status} ${messageDe(texte)}`, { statut: r.status });
    }),
    creeLeSeau: (s) => avecEssais(async () => {
      const r = await envoie(`${url}/storage/v1/bucket`, {
        method: 'POST',
        headers: { ...enTetes, 'content-type': 'application/json' },
        body: JSON.stringify({ id: s.id, name: s.name ?? s.id, public: !!s.public, file_size_limit: s.file_size_limit ?? null, allowed_mime_types: s.allowed_mime_types ?? null }),
      });
      if (r.ok) return 'cree';
      const texte = await r.text();
      if (r.status === 409 || /already exists|duplicate/i.test(texte)) return 'deja';
      throw new ErreurDePorte(`Storage, seau ${s.id} : ${r.status} ${messageDe(texte)}`, { statut: r.status });
    }),
    depose: (bucket, nom, contenu, type) => avecEssais(async () => {
      const r = await envoie(`${url}/storage/v1/object/${cheminDObjet(bucket, nom)}`, {
        method: 'POST',
        headers: { ...enTetes, 'content-type': type || 'application/octet-stream', 'x-upsert': 'true' },
        body: contenu,
      });
      if (r.ok) return true;
      throw new ErreurDePorte(`Storage, dépôt : ${r.status} ${messageDe(await r.text())}`, { statut: r.status });
    }),
  };
}

/** L'adresse d'un projet, déduite de celle de la Maison (jamais écrite en
    dur) : même forme, autre référence. */
export function adresseDuProjet(adresseDeReference, refDeReference, ref) {
  const a = String(adresseDeReference ?? '').replace(/\/$/, '');
  if (!a || !refDeReference || !a.includes(refDeReference)) throw new Error('adresse du projet introuvable (VITE_SUPABASE_URL).');
  return a.split(refDeReference).join(ref);
}

export const refDeLAdresse = (url) => /^https:\/\/([a-z0-9]{20})\./.exec(String(url ?? ''))?.[1];
