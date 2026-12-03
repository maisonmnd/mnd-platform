import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LE FILET DES RENDEZ-VOUS, ÉPROUVÉ — 3 décembre 2026 (carte D-7 de « La
   dernière minute », validée par Yéman). Un rendez-vous d'aujourd'hui ou de
   demain laissé sans place plus de dix minutes prévient la direction
   (0284) ; au Calendrier, « Le remettre à son heure » le rétablit à sa place
   d'origine.
   Ce banc vérifie :
   ① LA MIGRATION 0284, sur son texte : ni mot d'effacement (le garde de
      mise-en-ligne.mjs), ni secret, ni adresse, ni COMMIT ; le chemin des
      alertes de la direction (appelle_fonction_edge → push-notify, mode
      `direction`) ; les juges fermés au navigateur ; le réveil toutes les
      cinq minutes de 7 h à 20 h UTC ;
   ② LE GESTE DU TRÔNE (`le-filet-pur.ts`, bundle en mémoire) : qui peut
      revenir à son heure, le juge à la place d'origine (sa date, son heure,
      son maître), l'écriture (confirmé, marques du report tombées) ;
   ③ LE CALENDRIER, sur son texte : le bouton juge et relit la base à la
      date, l'heure et le maître d'origine, puis écrit par `remetsASonHeure` ;
   ④ 0284 JOUÉE dans PGlite (BANC_PGLITE=<dossier qui porte
      node_modules/@electric-sql/pglite> ; sans lui, cette partie SAUTE,
      dite) : signalé après dix minutes, pas avant ; une seule fois ; jamais
      après-demain, ni un rendez-vous confirmé, ni une vraie annulation, ni
      une heure passée ; un nouveau report se signale à nouveau ; une alerte
      refusée se note sans se rejouer ; la direction seule lit les marques.
   `--prouve` plante des pannes EN MÉMOIRE et exige que chacune fasse crier
   le banc (les fichiers sont rendus intacts).
   Lance : node scripts/verifie-le-filet-des-rendez-vous.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const lis = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');

const MIG = 'supabase/migrations/0284_le_filet_des_rendez_vous.sql';
const PUR = 'src/apps/trone/routes/clients/le-filet-pur.ts';
const CAL = 'src/apps/trone/routes/clients/Calendrier.tsx';
const REP = 'src/apps/trone/routes/clients/a-reprogrammer.ts';

const PANNES = [
  ['le filet signale avant dix minutes', MIG, "<= p_maintenant - interval '10 minutes'", "<= p_maintenant - interval '1 minute'"],
  ['le filet oublie la borne des deux jours', MIG, "     and r.depuis >= p_maintenant - interval '2 days'\n", ''],
  ['le filet signale apres-demain', MIG, "     and (r.d->>'date' = ici.demain", "     and (r.d->>'date' >= ici.demain"],
  ['le filet signale une heure passee', MIG, 'and r.debut_min > ici.minute))', 'and r.debut_min > -1))'],
  ['le filet lit un report illisible', MIG, "                then btrim(a.data->>'aReprogrammerDepuis')::timestamptz end as depuis,",
    "                then btrim(a.data->>'aReprogrammerDepuis')::timestamptz else nullif(btrim(coalesce(a.data->>'aReprogrammerDepuis', '')), '')::timestamptz end as depuis,"],
  ['le filet prend un rendez-vous confirme', MIG, "     where coalesce(a.data->>'status', '') = 'annulé'\n", '     where true\n'],
  ['le filet signale deux fois si deux reveils se croisent', MIG, "    if not found then\n      continue;\n    end if;\n", ''],
  ['la selection oublie les marques', MIG, "     and not exists (select 1 from public.filet_des_rendez_vous f where f.id = r.id || '|' || r.depuis_txt)\n", ''],
  ['la marque oublie le report', MIG, "r.id || '|' || r.depuis_txt,", 'r.id,'],
  ['l alerte part a tout le personnel', MIG, "        'mode', 'direction',", "        'mode', 'staff',"],
  ['le guet s ouvre au navigateur', MIG, 'revoke all on function public.guette_les_rendez_vous_en_danger(timestamptz) from public, anon, authenticated;\n', ''],
  ['les marques s ouvrent a l equipe', MIG, '  using (public.est_direction());', '  using (public.is_staff());'],
  ['le reveil dort une heure', MIG, "'*/5 7-20 * * *'", "'0 7-20 * * *'"],
  ['les prestations perdent leur clair', MIG, "coalesce(nullif(btrim(coalesce(s.data->>'enClair', '')), ''), s.data->>'name')", "s.data->>'name'"],
  ['le Trone remet un rendez-vous d apres-demain', PUR, '  if (a.date === lendemain(aujourdhui)) return true;', '  if (a.date >= lendemain(aujourdhui)) return true;'],
  ['le Trone remet une heure passee', PUR, '  return a.date === aujourdhui && debut > minuteDeCotonou(maintenantMs);', '  return a.date === aujourdhui;'],
  ['le Trone remet un rendez-vous qui n est pas a reprogrammer', PUR, '  if (!estAReprogrammer(a)) return false;\n', ''],
  ['le juge prend un autre maitre', PUR, "  const maitre = String(a.master ?? '');", "  const maitre = '';"],
  ['l ecriture garde le report', PUR, '  const copie = { ...sansLeReport(a as T & Record<string, unknown>) } as Record<string, unknown>;', '  const copie = { ...a } as Record<string, unknown>;'],
  ['l ecriture reste annulee', PUR, "    status: 'confirmé',", "    status: a.status,"],
  ['le Calendrier ne relit pas la base', CAL, '      const lu = await litLesPlacesALaBase(branch.id, a.date);', "      const lu = { lu: false, pourquoi: 'sans-base' } as const;"],
  ['le Calendrier juge une autre heure', CAL, 'creneaux: lu.creneaux, iso: a.date, heure: a.time, durationMin: duree', 'creneaux: lu.creneaux, iso: a.date, heure: \'08:30\', durationMin: duree'],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (prouve) {
  const propre = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout.slice(-6000), propre.stderr.slice(-3000)); process.exit(1); }
  if (!process.env.BANC_PGLITE) console.log('NB : PGlite absent, les pannes de 0284 ne sont jugées que sur le texte.');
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

/* ══ ① LA MIGRATION, SUR SON TEXTE ═══════════════════════════════════════ */
const SQL = lis(MIG);
const sansCommentaires = SQL.replace(/--[^\n]*/g, '');
dit('0284 : aucun mot que le garde de mise-en-ligne prend pour un effacement',
  false, /\b(drop\s+table|drop\s+schema|truncate|delete\s+from|drop\s+column)\b/i.test(sansCommentaires));
dit('0284 : ni secret, ni adresse, ni COMMIT', [false, false, false],
  [/eyJ[A-Za-z0-9_-]{10,}|service_role_key|sk_live|secret\s*=/.test(SQL), /https?:\/\/|supabase\.co|github\.io/.test(sansCommentaires), /\bcommit\b/i.test(sansCommentaires)]);
dit('0284 : l alerte prend le chemin des alertes de la direction (appelle_fonction_edge, push-notify, mode direction)', true,
  /perform public\.appelle_fonction_edge\('push-notify', jsonb_build_object\(\s*'mode', 'direction',\s*'title', 'Un rendez-vous en danger',/.test(sansCommentaires));
dit('0284 : la notification mène au Calendrier', true, sansCommentaires.includes("'url', '/trone/#/calendrier'"));
dit('0284 : les deux juges fermés au navigateur', 2,
  (sansCommentaires.match(/revoke all on function public\.(rendez_vous_en_danger|guette_les_rendez_vous_en_danger)\(timestamptz\) from public, anon, authenticated;/g) ?? []).length);
dit('0284 : le réveil toutes les cinq minutes, de 7 h à 20 h UTC, posé une seule fois', [true, true],
  [sansCommentaires.includes("select cron.unschedule(jobid) from cron.job where jobname = 'filet-des-rendez-vous';"),
    sansCommentaires.includes("select cron.schedule('filet-des-rendez-vous', '*/5 7-20 * * *', $$select public.guette_les_rendez_vous_en_danger();$$);")]);
dit('0284 : la marque vit à côté, jamais sur la ligne du rendez-vous', false, /update\s+public\.appointments/i.test(sansCommentaires));
dit('0284 : la marque avant l alerte, une seule fois même si deux réveils se croisent', true,
  /on conflict \(id\) do nothing;\s*if not found then\s*continue;\s*end if;/.test(sansCommentaires));
dit('0284 : aucun nom ni numéro de cliente en dur', false, /\+?229\s?\d{8,}|\b01\s?\d{2}\s?\d{2}\s?\d{2}\s?\d{2}\b/.test(SQL));

/* ══ ② LE GESTE DU TRÔNE, BUNDLE EN MÉMOIRE ═══════════════════════════════ */
const bundle = await build({
  entryPoints: [path.join(racine, PUR)], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error',
});
const P = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
/* 16 h 59 à Cotonou le jeudi 3 décembre 2026. */
const MAINTENANT = Date.parse('2026-12-03T15:59:00Z');
const REPORT = { status: 'annulé', aReprogrammerDepuis: '2026-12-03T15:48:00.345Z', aReprogrammerPar: 'opale', placesProposees: ['2026-12-04 17:00'] };
const rdv = (x) => ({ id: 'rdv-x', date: '2026-12-03', time: '18:00', master: 'Team', serviceIds: ['sv-a', 'sv-b'], ...REPORT, ...x });
dit('Trône : le jour et la minute de Cotonou', ['2026-12-03', 16 * 60 + 59], [P.jourDeCotonou(MAINTENANT), P.minuteDeCotonou(MAINTENANT)]);
dit('Trône : qui peut revenir à son heure (ce soir, demain, pas après-demain, pas une heure passée, pas confirmé, pas une vraie annulation)',
  [true, true, false, false, false, false, false],
  [P.peutRevenirASonHeure(rdv({}), MAINTENANT),
    P.peutRevenirASonHeure(rdv({ date: '2026-12-04', time: '08:30' }), MAINTENANT),
    P.peutRevenirASonHeure(rdv({ date: '2026-12-05' }), MAINTENANT),
    P.peutRevenirASonHeure(rdv({ time: '16:30' }), MAINTENANT),
    P.peutRevenirASonHeure(rdv({ status: 'confirmé', aReprogrammerDepuis: undefined }), MAINTENANT),
    P.peutRevenirASonHeure(rdv({ aReprogrammerDepuis: undefined }), MAINTENANT),
    P.peutRevenirASonHeure(rdv({ time: undefined }), MAINTENANT)]);
const ouverture = { closed: false, openMin: 8 * 60, closeMin: 20 * 60 + 30 };
const juge = (a, occupes = []) => P.laPlaceDOrigine(a, { durationMin: 140, ouverture, occupes, bloques: [], sieges: 2, lourde: false });
const j0 = juge(rdv({}));
dit('Trône : le juge regarde la place d origine (sa date, son heure, son maître), libre sur un jour vide',
  ['2026-12-03', '18:00', 'Team', true], [j0.iso, j0.heure, j0.maitre, j0.verdict.libre]);
const jPrise = juge(rdv({ master: 'Awa' }), [{ maitre: 'Awa', debutMin: 17 * 60, dureeMin: 120 }]);
dit('Trône : une autre cliente chez la même personne à cette heure : la place ne tient plus, la raison dite', [false, 'maitre'],
  [jPrise.verdict.libre, jPrise.verdict.motifs[0]?.genre]);
dit('Trône : une autre personne occupée ne la gêne pas', true, juge(rdv({ master: 'Awa' }), [{ maitre: 'Kofi', debutMin: 17 * 60, dureeMin: 120 }]).verdict.libre);
const ecrit = P.remiseASonHeure({ ...rdv({}), annuleeLe: '2026-12-03T15:48:00Z', annuleePar: 'cliente' }, '2026-12-03T16:00:00.000Z');
dit('Trône : l écriture : confirmé, à sa date, son heure et son maître d origine',
  ['confirmé', '2026-12-03', '18:00', 'Team', ['sv-a', 'sv-b']], [ecrit.status, ecrit.date, ecrit.time, ecrit.master, ecrit.serviceIds]);
dit('Trône : les marques du report et de l annulation tombent', [],
  ['aReprogrammerDepuis', 'aReprogrammerPar', 'placesProposees', 'annuleeLe', 'annuleePar'].filter((k) => k in ecrit));
dit('Trône : la reprise se note comme au comptoir, et le filet la signe',
  ['trone', { date: '2026-12-03', time: '18:00' }, '2026-12-03T16:00:00.000Z'], [ecrit.reprogrammePar, ecrit.reprogrammeDe, ecrit.remisASonHeureLe]);

/* ══ ③ LE CALENDRIER, SUR SON TEXTE ══════════════════════════════════════ */
const C = lis(CAL);
const R = lis(REP);
const geste = C.slice(C.indexOf('const remetsLe = async'), C.indexOf('/** « DÉFAIRE »'));
dit('Calendrier : le bouton « Le remettre à son heure » n apparaît que pour qui peut revenir', true,
  /\{peutRevenirASonHeure\(a, Date\.now\(\)\) && \(\s*<button type="button" className="trc-report__btn trc-report__btn--plein" onClick=\{\(\) => void remetsLe\(a\)\}>Le remettre à son heure<\/button>/.test(C));
dit('Calendrier : le juge du poste regarde la date, l heure et le maître d origine', [true, true],
  [geste.includes('laPlaceDOrigine(a, {'), geste.includes('plagesBloquees(blocages, branch.id, a.date, a.master ?? \'\')')]);
dit('Calendrier : la base relue au jour d origine, puis jugée à l heure et au maître d origine', [true, true],
  [geste.includes('await litLesPlacesALaBase(branch.id, a.date);'),
    geste.includes('laPlaceALaBase({ creneaux: lu.creneaux, iso: a.date, heure: a.time, durationMin: duree, sieges, maitre: a.master, lourde: lourdeDuRdv(a) })')]);
dit('Calendrier : l écriture passe par remetsASonHeure, jamais par un effacement', [true, false],
  [geste.includes('remetsASonHeure(a.id)'), /\.filter\(\(x\) => x\.id !==/.test(geste)]);
dit('Calendrier : une place qui ne tient plus se dit, « Remettre quand même » ou « Le laisser à reprogrammer »', [true, true],
  [C.includes('onClick={() => void remetsLe(aRemettre.a, true)}>Remettre quand même</button>'), C.includes('>Le laisser à reprogrammer</button>')]);
dit('a-reprogrammer : remetsASonHeure écrit remiseASonHeure, seulement sur un rendez-vous encore à reprogrammer', true,
  /if \(a\.id !== id \|\| !estAReprogrammer\(a\)\) return a;\s*fait = true;\s*return remiseASonHeure\(a, le\);/.test(R));

/* ══ ④ 0284 JOUÉE DANS PGLITE ════════════════════════════════════════════ */
const chargePGlite = async () => {
  const d = process.env.BANC_PGLITE;
  if (!d) return null;
  try { const m = await import(pathToFileURL(path.join(d, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};
const U = { dir: '00000000-0000-0000-0000-00000000000a', m1: '00000000-0000-0000-0000-000000000001' };
/* La maquette : les rôles, l'identité, le personnel et ses deux juges, les
   rendez-vous, le catalogue, le cron de Supabase réduit à sa table, et la
   porte vers les fonctions Edge qui note ses appels (ou refuse, au besoin). */
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  create table public.staff (user_id uuid primary key, role text);
  insert into public.staff values ('${U.dir}', 'souverain'), ('${U.m1}', 'maitre');
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  create function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')) $$;
  create table public.appointments (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.catalog_services (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  insert into public.catalog_services values
    ('sv-r', null, '{"name":"SÍNSIN™ Essentiel · La Reprise","enClair":"reprise des racines"}'),
    ('sv-l', null, '{"name":"KLƆKLƆ™ Essentiel · Le Souffle","enClair":"lavage doux"}'),
    ('sv-n', null, '{"name":"Un geste sans clair"}');
  create table public.appels (n bigserial primary key, nom text, corps jsonb);
  create table public.panne (refuse boolean);
  insert into public.panne values (false);
  create function public.appelle_fonction_edge(nom text, corps jsonb default '{}'::jsonb) returns bigint language plpgsql security definer set search_path = public as $$
  begin
    if (select refuse from public.panne) then raise exception 'Vault : le secret manque'; end if;
    insert into public.appels (nom, corps) values (nom, corps);
    return 1;
  end $$;
  create schema cron;
  create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid $$;
  create function cron.unschedule(id bigint) returns boolean language plpgsql as $$ begin delete from cron.job where jobid = id; return found; end $$;
  grant usage on schema public to anon, authenticated;
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
  alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;
const rdvSql = (id, x) => `insert into public.appointments (id, branch_id, data) values ('${id}', 'br', '${JSON.stringify({ branchId: 'br', clientName: 'Essai Filet', serviceIds: ['sv-r', 'sv-l'], master: 'Team', ...x }).replace(/'/g, "''")}');`;

async function joue(PGlite) {
  const base = new PGlite();
  const r = {};
  await base.exec(MAQUETTE);
  try { await base.exec(SQL); } catch (e) { r.erreur = String(e?.message ?? e).slice(0, 200); await base.close(); return r; }
  try { await base.exec(SQL); r.rejoue = 'passe'; } catch (e) { r.rejoue = String(e?.message ?? e).slice(0, 160); }
  const q = async (s, p = []) => (await base.query(s, p)).rows;
  r.reveil = await q(`select jobname, schedule from cron.job`);
  /* Le jeudi 3 décembre 2026, 16 h 59 à Cotonou. */
  const T = '2026-12-03T15:59:00Z';
  const rep = (depuis) => ({ status: 'annulé', aReprogrammerDepuis: depuis, aReprogrammerPar: 'opale' });
  await base.exec([
    rdvSql('rdv-a', { date: '2026-12-03', time: '18:00', ...rep('2026-12-03T15:48:00.345Z') }),
    rdvSql('rdv-b', { date: '2026-12-03', time: '19:00', ...rep('2026-12-03T15:52:00.000Z') }),
    rdvSql('rdv-c', { date: '2026-12-04', time: '10:30', ...rep('2026-12-02T20:00:00.000Z'), serviceIds: ['sv-n'] }),
    rdvSql('rdv-d', { date: '2026-12-05', time: '10:00', ...rep('2026-12-03T10:00:00.000Z') }),
    rdvSql('rdv-e', { date: '2026-12-03', time: '19:00', status: 'confirmé', aReprogrammerDepuis: '2026-12-03T15:00:00.000Z' }),
    rdvSql('rdv-f', { date: '2026-12-03', time: '16:30', ...rep('2026-12-03T14:00:00.000Z') }),
    rdvSql('rdv-g', { date: '2026-12-03', time: '18:30', status: 'annulé', annuleeLe: '2026-12-03T14:00:00Z' }),
    rdvSql('rdv-h', { date: '2026-12-04', time: '11:00', ...rep('2026-11-30T10:00:00.000Z') }),
    rdvSql('rdv-j', { date: '2026-12-03', time: '19:30', ...rep('hier soir') }),
  ].join('\n'));
  r.enDanger = (await q(`select rdv_id, quand, prenom, prestations from public.rendez_vous_en_danger($1)`, [T]));
  r.premier = (await q(`select public.guette_les_rendez_vous_en_danger($1) as v`, [T]))[0].v;
  r.appels = await q(`select nom, corps from public.appels order by n`);
  r.selectionApres = (await q(`select count(*)::int as n from public.rendez_vous_en_danger($1)`, [T]))[0].n;
  r.second = (await q(`select public.guette_les_rendez_vous_en_danger($1) as v`, [T]))[0].v;
  r.nAppelsApresSecond = (await q(`select count(*)::int as n from public.appels`))[0].n;
  /* Quatre minutes plus tard : le report de 15 h 52 a dix minutes passées. */
  r.plusTard = (await q(`select public.guette_les_rendez_vous_en_danger($1) as v`, ['2026-12-03T16:03:00Z']))[0].v;
  /* Le même rendez-vous remis, puis laissé de nouveau sans place : un nouveau report. */
  await base.exec(`update public.appointments set data = data || '{"aReprogrammerDepuis":"2026-12-03T16:10:00.000Z"}' where id = 'rdv-a';`);
  r.nouveauReport = (await q(`select public.guette_les_rendez_vous_en_danger($1) as v`, ['2026-12-03T16:21:00Z']))[0].v;
  /* La porte refuse : la marque se note, l'alerte ne se rejoue pas. */
  await base.exec(`update public.panne set refuse = true;`);
  await base.exec(rdvSql('rdv-i', { date: '2026-12-04', time: '14:00', ...rep('2026-12-03T16:00:00.000Z') }));
  r.refuse = (await q(`select public.guette_les_rendez_vous_en_danger($1) as v`, ['2026-12-03T16:30:00Z']))[0].v;
  r.refuseRejoue = (await q(`select public.guette_les_rendez_vous_en_danger($1) as v`, ['2026-12-03T16:35:00Z']))[0].v;
  r.marqueRefusee = (await q(`select data->>'issue' as issue from public.filet_des_rendez_vous where data->>'rdvId' = 'rdv-i'`))[0]?.issue ?? null;
  /* Les droits : le navigateur n'appelle pas le guet ; la direction seule lit les marques. */
  const en = async (qui, s) => {
    await base.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${qui}', false);`);
    try { return await q(s); } catch (e) { return { erreur: String(e?.message ?? e).slice(0, 80) }; } finally { await base.exec('reset role;'); }
  };
  const g = await en(U.m1, `select public.guette_les_rendez_vous_en_danger()`);
  r.guetAuNavigateur = !!g.erreur && /permission denied/i.test(g.erreur);
  const j = await en(U.m1, `select * from public.rendez_vous_en_danger()`);
  r.jugeAuNavigateur = !!j.erreur && /permission denied/i.test(j.erreur);
  r.marquesMaitre = (await en(U.m1, `select count(*)::int as n from public.filet_des_rendez_vous`))[0]?.n ?? null;
  r.marquesDirection = (await en(U.dir, `select count(*)::int as n from public.filet_des_rendez_vous`))[0]?.n ?? null;
  await base.close();
  return r;
}

const PGlite = await chargePGlite();
if (!PGlite) {
  console.log('SAUTE la migration jouée dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const x = await joue(PGlite);
  dit('PGlite : 0284 passe sur la maquette', undefined, x.erreur);
  if (!x.erreur) {
    dit('PGlite : rejouée, elle passe, et le réveil reste unique', ['passe', [{ jobname: 'filet-des-rendez-vous', schedule: '*/5 7-20 * * *' }]], [x.rejoue, x.reveil]);
    dit('PGlite : à 16 h 59, en danger : le 18 h de ce soir (11 min) et le 10 h 30 de demain ; ni le report de 7 min, ni après-demain, ni confirmé (même avec une marque oubliée), ni une heure passée, ni une vraie annulation, ni un report illisible, ni un report de plus de deux jours',
      [{ rdv_id: 'rdv-a', quand: "aujourd'hui", prenom: 'Essai', prestations: 'reprise des racines et lavage doux' },
        { rdv_id: 'rdv-c', quand: 'demain', prenom: 'Essai', prestations: 'Un geste sans clair' }], x.enDanger);
    dit('PGlite : le premier guet signale les deux, l alerte part', ['rdv-a:parti', 'rdv-c:parti'], (x.premier?.signales ?? []).map((s) => `${s.rdv}:${s.issue}`));
    const a0 = x.appels?.[0]?.corps ?? {};
    dit('PGlite : l alerte va à la direction seule, mène au Calendrier, dit le prénom, les prestations en clair, le jour et l heure',
      ['push-notify', 'direction', 'Un rendez-vous en danger', '/trone/#/calendrier',
        "Essai : reprise des racines et lavage doux, aujourd'hui à 18 h, sans place depuis 10 min. Calendrier › À reprogrammer : « Le remettre à son heure »."],
      [x.appels?.[0]?.nom, a0.mode, a0.title, a0.url, a0.body]);
    dit('PGlite : l heure se dit à la française (10 h 30)', true, String(x.appels?.[1]?.corps?.body ?? '').includes('demain à 10 h 30'));
    dit('PGlite : un rendez-vous signalé sort de la liste des rendez-vous en danger', 0, x.selectionApres);
    dit('PGlite : un second guet au même instant ne signale rien de plus', [[], 2], [x.second?.signales, x.nAppelsApresSecond]);
    dit('PGlite : quatre minutes plus tard, le report de 15 h 52 se signale à son tour, seul', ['rdv-b'], (x.plusTard?.signales ?? []).map((s) => s.rdv));
    dit('PGlite : un nouveau report du même rendez-vous se signale à nouveau', ['rdv-a'], (x.nouveauReport?.signales ?? []).map((s) => s.rdv));
    dit('PGlite : une alerte refusée se note, la marque reste, elle ne se rejoue pas',
      [['rdv-i'], true, [], true], [(x.refuse?.signales ?? []).map((s) => s.rdv), /^refuse : /.test(String(x.refuse?.signales?.[0]?.issue)), x.refuseRejoue?.signales, /^refuse : /.test(String(x.marqueRefusee))]);
    dit('PGlite : le navigateur n appelle ni le guet ni le juge', [true, true], [x.guetAuNavigateur, x.jugeAuNavigateur]);
    dit('PGlite : les marques, la direction seule les lit', [0, 5], [x.marquesMaitre, x.marquesDirection]);
  }
}

console.log(`\n${n - ko}/${n} épreuves${ko ? ` · ${ko} en échec` : ''}${PGlite ? '' : ' (PGlite sauté)'}.`);
process.exit(ko ? 1 : 0);
