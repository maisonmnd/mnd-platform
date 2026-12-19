import { build } from 'esbuild';
import fs, { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LES HEURES DE LA VENUE, EN BASE (18 décembre 2026, migration 0304).
   « Change l'offre de saison de mardi à vendredi à 2 jours le mercredi et le
   samedi de 16h à 18h » (Yéman).

   `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> node
   scripts/verifie-les-heures-de-la-venue.mjs`. Sans PGlite, le banc ÉCHOUE :
   tout ce qu'il garde vit dans la base.

   Il vérifie :
     1. la règle SQL (`minutes_de_la_venue`, `l_heure_tombe_bien`) contre la
        règle des portes (`minutesDeLHeure`, `lHeureTombeBien`, offres-pur),
        sur une grille d'heures et de plages, une à une ;
     2. la garde (`garde_des_places_limitees`, 0154 puis 0304 deux fois) :
        une place nouvelle se prend dans la plage ou pas du tout ; le comptoir
        décide ; une place tenue n'est pas rejugée ; une offre sans plage vaut
        toute la journée ; une plage illisible ne prend aucune heure ; les
        places restent par jour ;
     3. le contrôle de 0304 : neuf « oui ». */

const racine = path.resolve(import.meta.dirname, '..');
const lis = (rel) => readFileSync(path.join(racine, rel), 'utf8');
let echecs = 0;
let total = 0;
/* Un objet se compare clés triées : jsonb range ses clés à sa façon. */
const canon = (v) => (Array.isArray(v) ? v.map(canon)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const dit = (nom, attendu, obtenu) => {
  total++;
  const ok = JSON.stringify(canon(attendu)) === JSON.stringify(canon(obtenu));
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'}  ${nom}${ok ? '' : `\n       attendu ${JSON.stringify(attendu)}\n       obtenu  ${JSON.stringify(obtenu)}`}`);
};

/* La règle des portes, telle que le navigateur la charge. */
const tmp = mkdtempSync(path.join(tmpdir(), 'heures-venue-'));
const sortie = path.join(tmp, 'offres-pur.mjs');
await build({ entryPoints: [path.join(racine, 'src/shared/offres-pur.ts')], bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'silent' });
const R = await import(pathToFileURL(sortie).href);

const dossier = process.env.BANC_PGLITE;
let PGlite = null;
if (dossier) {
  try { PGlite = (await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href)).PGlite; } catch { PGlite = null; }
}
if (!PGlite) {
  console.log('ECHEC  PGlite absent (BANC_PGLITE) : ce banc ne vit que dans la base.');
  rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
}

const fonction = (sql, nom) => {
  const i = sql.indexOf(`create or replace function public.${nom}(`);
  if (i < 0) throw new Error(`fonction ${nom} introuvable`);
  const k = sql.indexOf('$$;', sql.indexOf('$$', i) + 2);
  const k2 = sql.indexOf('end $$;', i);
  const fin = k2 >= 0 && k2 < k + 10 ? k2 + 7 : k + 3;
  return sql.slice(i, fin);
};
const M0138 = lis('supabase/migrations/0138_le_parcours_de_l_abonnee.sql');
const M0154 = lis('supabase/migrations/0154_les_places_limitees.sql');
/* `HEURES_0304=<fichier>` : joue une copie en panne à la place (la preuve). */
const M0304 = process.env.HEURES_0304 ? readFileSync(process.env.HEURES_0304, 'utf8') : lis('supabase/migrations/0304_les_heures_de_la_venue.sql');

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  set check_function_bodies = off;
  create table public.documents (key text primary key, data jsonb, updated_at timestamptz default now());
  create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz default now());
  create table public.branches (id text primary key);
  create table public.clients (id text primary key, data jsonb);
  create table public.families (id text primary key, data jsonb);
  create table public.subscribers (id text primary key, data jsonb);
  create table public.plans (id text primary key, data jsonb);
  insert into public.branches values ('br-1');
  create function public.is_staff() returns boolean language sql stable as $$ select coalesce(current_setting('banc.staff', true), '') = 'oui' $$;
  create function public.numero_wa(brut text) returns text language sql immutable as $$ select regexp_replace(coalesce(brut, ''), '\\D', '', 'g') $$;
  create function public.abo_debut(s jsonb) returns date language sql immutable as $$ select null::date $$;
  create function public.abo_etat_de_la_formule(i text, s jsonb, p jsonb, d date) returns jsonb language sql immutable as $$ select '{}'::jsonb $$;
  ${fonction(M0138, 'abo_date')}
  ${fonction(M0138, 'abo_num')}
  ${fonction(M0138, 'abo_vrai')}
`);
await db.exec(M0154);
/* La lecture d'heure de 0125, que les gardes des créneaux appellent : 0304
   ne doit jamais la remplacer (18 décembre 2026 : la première version de
   0304 redéfinissait `minutes_de_l_heure`, ce que la base aurait refusé,
   ou pire accepté, sous un autre sens). */
const M0125 = lis('supabase/migrations/0125_la_maison_repond_sur_whatsapp.sql');
const debut0125 = M0125.indexOf('create or replace function public.minutes_de_l_heure(');
await db.exec(M0125.slice(debut0125, M0125.indexOf('$;', M0125.indexOf('$', debut0125) + 2) + 3));
/* Aucune fonction que 0304 pose ne doit déjà exister dans une migration
   d'avant, sauf la garde qu'elle remplace exprès. */
{
  const noms = (sql) => [...sql.matchAll(/create\s+or\s+replace\s+function\s+public\.(\w+)\s*\(/gi)].map((m) => m[1]);
  const dossierM = path.join(racine, 'supabase/migrations');
  const avant = new Set(fs.readdirSync(dossierM).filter((f) => /^\d{4}_.*\.sql$/.test(f) && f < '0304').flatMap((f) => noms(readFileSync(path.join(dossierM, f), 'utf8'))));
  dit('0304 ne redéfinit aucune fonction d avant, sauf la garde des places', ['garde_des_places_limitees'],
    [...new Set(noms(M0304))].filter((n) => avant.has(n)).sort());
}

/* 0304 passe, et se rejoue : son contrôle rend neuf « oui » les deux fois. */
const controle = async () => {
  const r = await db.exec(M0304);
  const ligne = r[r.length - 1]?.rows?.[0] ?? {};
  return Object.values(ligne).every((v) => v === true) && Object.keys(ligne).length === 9;
};
dit('0304 passe : son contrôle rend neuf oui', true, await controle());
dit('0304 se rejoue : neuf oui encore', true, await controle());
dit('la lecture d heure de 0125 est intacte : 16:00:00 vaut 960, 16h ne se lit pas', [960, null],
  [(await db.query("select public.minutes_de_l_heure('16:00:00') as m")).rows[0].m, (await db.query("select public.minutes_de_l_heure('16h') as m")).rows[0].m]);

/* ── 1. LA RÈGLE SQL CONTRE CELLE DES PORTES ─────────────────────────────── */
const HEURES = ['16:00', '16h', '16 h 30', '17:30', '17:59', '18:00', '18h00', '15:59', '10:00', '9:05', '00:00', '24:00', '24:01',
  '16:75', '25:00', '', 'midi', '16:5', ' 16:00 ', '1600', '16H30', '7'];
const PLAGES = [
  { de: '16:00', a: '18:00' }, { de: '16h', a: '18h' }, { de: '18:00', a: '16:00' }, { de: '16:00', a: '16:00' },
  { de: '', a: '18:00' }, { de: 'midi', a: '18:00' }, { de: '08:30', a: '12:00' }, {},
  /* Autre chose qu'un objet : une plage vide, jamais la journée entière ; null : pas de plage. */
  '16:00-18:00', ['16:00', '18:00'], [], null, 16, { de: 16, a: 18 },
];
let accords = 0;
let desaccords = [];
for (const h of HEURES) {
  const sql = (await db.query('select public.minutes_de_la_venue($1) as m', [h])).rows[0].m;
  const ts = R.minutesDeLHeure(h);
  if (sql === ts) accords++; else desaccords.push(`minutes ${JSON.stringify(h)} : sql ${sql}, portes ${ts}`);
  for (const p of PLAGES) {
    const o = { heuresDeLaVenue: p };
    const s = (await db.query('select public.l_heure_tombe_bien($1::jsonb, $2) as b', [JSON.stringify(o), h])).rows[0].b;
    const t = R.lHeureTombeBien(o, h);
    if (s === t) accords++; else desaccords.push(`plage ${JSON.stringify(p)} heure ${JSON.stringify(h)} : sql ${s}, portes ${t}`);
  }
  const sans = (await db.query('select public.l_heure_tombe_bien($1::jsonb, $2) as b', ['{"id":"x"}', h])).rows[0].b;
  if (sans === R.lHeureTombeBien({ id: 'x' }, h)) accords++; else desaccords.push(`sans plage ${JSON.stringify(h)}`);
}
dit(`la base et les portes jugent pareil (${HEURES.length * (PLAGES.length + 2)} cas)`, [], desaccords);
dit('la règle des portes : 16:00 et 17:30 oui ; 15:30, 18:00, 10:00, sans heure non', [true, true, false, false, false, false],
  ['16:00', '17:30', '15:30', '18:00', '10:00', undefined].map((h) => R.lHeureTombeBien({ heuresDeLaVenue: { de: '16:00', a: '18:00' } }, h)));

/* ── 2. LA GARDE ─────────────────────────────────────────────────────────── */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const prochain = (jsJour) => { const d = new Date(); d.setDate(d.getDate() + 2); while (d.getDay() !== jsJour) d.setDate(d.getDate() + 1); return iso(d); };
const MERCREDI = prochain(3);
const SAMEDI = prochain(6);
const OFFRE = {
  id: 'of-places', branchId: 'br-1', code: 'PLACES15', active: true, discountPct: 15, placesParJour: 2,
  joursDeLaVenue: ['Mer', 'Sam'], heuresDeLaVenue: { de: '16:00', a: '18:00' }, jourVideSeulement: false, horizonJours: 30, serviceIds: ['s1'],
};
const poseLOffre = async (o) => db.query("insert into public.documents (key, data) values ('mnd_offers', $1::jsonb) on conflict (key) do update set data = excluded.data", [JSON.stringify([o])]);
let n = 0;
const ecris = async (data, { staff = false, id } = {}) => {
  const rid = id ?? `a${++n}`;
  try {
    await db.exec(`set banc.staff = '${staff ? 'oui' : 'non'}'`);
    await db.query('insert into public.appointments (id, branch_id, data) values ($1, $2, $3::jsonb) on conflict (id) do update set data = excluded.data', [rid, 'br-1', JSON.stringify(data)]);
    return 'posé';
  } catch (e) {
    const m = String(e.message ?? e);
    return m.includes('à cette heure') ? 'refusé : heure' : m.includes('plus aucune place') ? 'refusé : places' : m;
  }
};
const rdv = (date, time, avecOffre = true) => ({ branchId: 'br-1', date, time, status: 'confirmé', serviceIds: ['s1'], ...(avecOffre ? { offreId: 'of-places', codeOffre: 'PLACES15' } : {}) });

await poseLOffre(OFFRE);
dit('G1 mercredi 16:00, à la remise : posé', 'posé', await ecris(rdv(MERCREDI, '16:00'), { id: 'g1' }));
dit('G2 mercredi 10:00, à la remise : refusé pour l heure', 'refusé : heure', await ecris(rdv(MERCREDI, '10:00')));
dit('G3 mercredi 18:00 (la fin est exclue) : refusé pour l heure', 'refusé : heure', await ecris(rdv(MERCREDI, '18:00')));
dit('G4 mercredi sans heure : refusé pour l heure', 'refusé : heure', await ecris({ ...rdv(MERCREDI, ''), time: undefined }));
dit('G5 mercredi 17:30 : posé (la seconde place)', 'posé', await ecris(rdv(MERCREDI, '17:30')));
dit('G6 mercredi 16:30 : refusé, plus de place (les places restent par jour)', 'refusé : places', await ecris(rdv(MERCREDI, '16:30')));
dit('G7 le comptoir décide : 10:00 à la remise posé par le personnel', 'posé', await ecris(rdv(MERCREDI, '10:00'), { staff: true, id: 'g7' }));
dit('G8 un rendez-vous sans remise à 10:00 : posé', 'posé', await ecris(rdv(MERCREDI, '10:00', false)));
/* Une place tenue, réécrite par upsert (le chemin du Trône et de Ma
   Couronne) : Postgres passe d'abord par le déclencheur d'insertion. */
dit('G9 la place tenue se déplace dans la plage le même jour, par upsert : 17:00 posé, sans recompter', 'posé', await ecris(rdv(MERCREDI, '17:00'), { id: 'g1' }));
dit('G9a ... une note sans changer d heure : posée', 'posé', await ecris({ ...rdv(MERCREDI, '17:00'), note: 'n' }, { id: 'g1' }));
/* Une place tenue ne survit pas à une heure sortie de la plage (18 décembre
   2026, la relecture) : le même jour aussi, à toute porte gardée. */
dit('G9h la place tenue déplacée à 11:00 le même jour, par upsert : refusée pour l heure', 'refusé : heure', await ecris(rdv(MERCREDI, '11:00'), { id: 'g1' }));
const metsAJour = async (id, data) => {
  try {
    await db.exec("set banc.staff = 'non'");
    await db.query('update public.appointments set data = $2::jsonb where id = $1', [id, JSON.stringify(data)]);
    return 'posé';
  } catch (e) { return String(e.message ?? e).includes('à cette heure') ? 'refusé : heure' : String(e.message ?? e); }
};
dit('G9b ni par une mise à jour nue, à 12:00', 'refusé : heure', await metsAJour('g1', rdv(MERCREDI, '12:00')));
dit('G9e une place hors plage posée par le comptoir, réécrite sans changer d heure (une note) : posée', 'posé', await ecris({ ...rdv(MERCREDI, '10:00'), note: 'n' }, { id: 'g7' }));
dit('G9f ... déplacée à 10:30 hors du comptoir : refusée pour l heure', 'refusé : heure', await ecris(rdv(MERCREDI, '10:30'), { id: 'g7' }));
dit('G9c déplacée à un autre jour, hors plage : une place neuve, refusée pour l heure', 'refusé : heure', await ecris(rdv(SAMEDI, '10:00'), { id: 'g1' }));
dit('G9d annulée puis rouverte hors plage : une place neuve, refusée', 'refusé : heure',
  await (async () => { await ecris({ ...rdv(MERCREDI, '12:00'), status: 'annulé' }, { id: 'g1' }); const r = await ecris(rdv(MERCREDI, '12:00'), { id: 'g1' }); await ecris(rdv(MERCREDI, '16:00'), { id: 'g1' }); return r; })());
dit('G10 samedi 16:00 : posé', 'posé', await ecris(rdv(SAMEDI, '16:00')));
dit('G11 samedi 15:30 : refusé pour l heure', 'refusé : heure', await ecris(rdv(SAMEDI, '15:30')));

const { heuresDeLaVenue: _plage, ...sansPlage } = OFFRE;
await poseLOffre(sansPlage);
dit('G12 offre sans plage : samedi 10:00 posé, comme avant', 'posé', await ecris(rdv(SAMEDI, '10:00')));

await poseLOffre({ ...OFFRE, heuresDeLaVenue: { de: '18:00', a: '16:00' } });
dit('G13 plage illisible (18:00 → 16:00) : samedi 17:00 refusé pour l heure', 'refusé : heure', await ecris(rdv(SAMEDI, '17:00')));

/* Le défaut de 0154 que 0304 corrige au passage : un jour vide, une place
   prise, puis un rendez-vous au plein tarif le même jour ; la cliente qui
   réécrit sa ligne par upsert était refusée (« le jour n'est plus vide »). */
const SAMEDI_SUIVANT = iso(new Date(new Date(`${SAMEDI}T12:00:00`).getTime() + 7 * 86400000));
await poseLOffre({ ...sansPlage, jourVideSeulement: true });
dit('G15 un jour vide : la place se prend', 'posé', await ecris(rdv(SAMEDI_SUIVANT, '10:00'), { id: 'v1' }));
dit('G16 un rendez-vous au plein tarif le même jour (le comptoir)', 'posé', await ecris(rdv(SAMEDI_SUIVANT, '11:00', false), { staff: true }));
dit('G17 une place neuve ce jour-là : refusée, le jour n est plus vide', 'refusé : places', await ecris(rdv(SAMEDI_SUIVANT, '12:00')));
dit('G18 la place tenue, réécrite par upsert : posée (0154 la refusait)', 'posé', await ecris(rdv(SAMEDI_SUIVANT, '10:00'), { id: 'v1' }));

await poseLOffre(OFFRE);
const places = (await db.query("select jour, places from public.places_de_la_remise('br-1', $1::date, $2::date) order by jour", [MERCREDI, SAMEDI])).rows;
/* Le mercredi : deux rendez-vous vivants portent l'offre (17:30, et celui
   du comptoir ; le premier a été annulé en G9d) ; le samedi : deux (16:00, et 10:00 posé
   quand l'offre n'avait pas de plage). Les places se comptent par jour, à
   toute heure : les deux jours sont pleins. Un jour sans rendez-vous garde
   ses deux places, et un jour hors de ses jours n'a pas de ligne. */
const ligne = (j) => places.find((p) => p.jour === j)?.places ?? null;
const JEUDI = iso(new Date(new Date(`${MERCREDI}T12:00:00`).getTime() + 86400000));
const MERCREDI_SUIVANT = iso(new Date(new Date(`${MERCREDI}T12:00:00`).getTime() + 7 * 86400000));
const apres = (await db.query("select jour, places from public.places_de_la_remise('br-1', $1::date, $2::date) order by jour", [MERCREDI, MERCREDI_SUIVANT])).rows;
dit('G14 places_de_la_remise reste par jour : mercredi 0, samedi 0, jeudi sans ligne, mercredi suivant 2', [0, 0, null, 2],
  [ligne(MERCREDI), ligne(SAMEDI), apres.find((p) => p.jour === JEUDI)?.places ?? null, apres.find((p) => p.jour === MERCREDI_SUIVANT)?.places ?? null]);

/* ── 3. LE RÉGLAGE DU 18 DÉCEMBRE ────────────────────────────────────────── */
/* Le tableau tel que la base le porte (sans les prestations réelles) : trois
   offres autour, la cible au milieu, avec ses réglages du 5 novembre. */
const CIBLE = {
  id: 'of-places-limitees', branchId: 'br-1', title: 'Places limitées', tag: 'Du mardi au vendredi', deal: '−15 %',
  sub: 'ancien', conditions: 'ancien', code: 'PLACES15', active: true, discountPct: 15, placesParJour: 2,
  joursDeLaVenue: ['Mar', 'Mer', 'Jeu', 'Ven'], jourVideSeulement: true, horizonJours: 14, du: '2026-11-05',
  days: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], heureDebut: '00h', heureFin: '22h', vitrine: true,
  serviceIds: Array.from({ length: 18 }, (_, i) => `s${i}`),
};
const AUTOUR = [{ id: 'of-a', code: 'RENTREE10', active: true }, { id: 'of-b', code: 'ROSE15', active: true }, { id: 'of-c', code: 'MERCREDI15', active: false, joursDeLaVenue: ['Mer'] }];
await db.query("update public.documents set data = $1::jsonb, updated_at = '2026-11-05' where key = 'mnd_offers'", [JSON.stringify([AUTOUR[0], AUTOUR[1], CIBLE, AUTOUR[2]])]);
const REGLAGE = lis('supabase/reglage_places_mercredi_samedi_20261218.sql');
const r1 = await db.exec(REGLAGE);
const lu = async () => (await db.query("select data, updated_at from public.documents where key = 'mnd_offers'")).rows[0];
const apres1 = await lu();
const cible = apres1.data.find((x) => x.id === 'of-places-limitees');
dit('R1 la cible : mercredi et samedi, 16:00-18:00, plus de jour vide', [['Mer', 'Sam'], { de: '16:00', a: '18:00' }, false],
  [cible.joursDeLaVenue, cible.heuresDeLaVenue, cible.jourVideSeulement]);
const { joursDeLaVenue: _j, heuresDeLaVenue: _h, jourVideSeulement: _v, tag: _t, sub: _s, conditions: _c, ...resteApres } = cible;
const { joursDeLaVenue: _j0, jourVideSeulement: _v0, tag: _t0, sub: _s0, conditions: _c0, ...resteAvant } = CIBLE;
dit('R2 le reste de la cible ne bouge pas (places, horizon, remise, code, 18 prestations, allumage)', resteAvant, resteApres);
dit('R3 les autres offres et l ordre du tableau ne bougent pas', [AUTOUR[0], AUTOUR[1], 'of-places-limitees', AUTOUR[2]],
  apres1.data.map((x) => (x.id === 'of-places-limitees' ? x.id : x)));
dit('R4 les mots disent les jours et les heures', [true, true, true],
  [/mercredi et le samedi de 16 h à 18 h/.test(cible.sub), /commence entre 16 h et 18 h/.test(cible.conditions), cible.tag === 'Mercredi et samedi, 16 h – 18 h']);
const ctl = r1[r1.length - 1]?.rows?.[0] ?? {};
dit('R5 le contrôle du réglage : 4 offres avant et après, une copie de repli', [4, 4, 1], [ctl.offres_avant, ctl.offres_apres, Number(ctl.repli)]);
dit('R6 la porte des clientes lit la nouvelle offre : la règle des portes la juge comme la base', [true, false, false, true],
  [R.lHeureTombeBien(cible, '16:00'), R.lHeureTombeBien(cible, '10:00'), R.laVenueTombeBien(cible, JEUDI), R.laVenueTombeBien(cible, SAMEDI)]);
await db.exec(REGLAGE);
dit('R7 rejoué, le réglage ne réécrit rien (la date de la ligne ne bouge pas)', String(apres1.updated_at), String((await lu()).updated_at));
await db.query("update public.documents set data = $1::jsonb where key = 'mnd_offers'", [JSON.stringify([AUTOUR[0], CIBLE, CIBLE])]);
let deux = 'passé';
try { await db.exec(REGLAGE); } catch (e) { deux = String(e.message ?? e).includes('ARRÊT') ? 'arrêté' : String(e.message); }
dit('R8 deux offres of-places-limitees : le réglage s arrête sans rien écrire', 'arrêté', deux);

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${total - echecs}/${total} vérifications tenues.`);
process.exit(echecs ? 1 : 0);
