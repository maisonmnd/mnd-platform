import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LA PLACE DE LA BASE, EPROUVEE (1er decembre 2026).
   `node scripts/verifie-la-place-de-la-base.mjs [--prouve]`

   « Liberer la base avant son plafond de 500 Mo » (audit du Trone, A2,
   valide par Yeman) : la base pesait 329 Mo, dont 128 pour le journal des
   gestes (182 108 « modifie » sans aucun champ, 164 890 de l'orage du
   28 septembre au 1er octobre) ; au-dela de 500 Mo, plus rien ne
   s'enregistre.
     A. LE PUR (src/shared/place-de-la-base-pur.ts) : la ligne, le rouge a
        400 Mo, la base pleine a 500, la table la plus lourde par son nom.
     B. LA MIGRATION 0263, LUE : la garde avant tout effacement, seules les
        tables permises touchees, les verbes gardes, les deux regles de
        trente jours, la liste des replis, lock_timeout, la place rendue,
        la relecture en dernier.
     C. LA MIGRATION 0263, JOUEE dans PGlite (un Postgres en memoire) quand
        `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>`
        le permet : chaque refus de la garde ne touche a rien ; puis ce qui
        part, ce qui reste, les replis, la reecriture, la relecture, la
        fonction et ses portes, la seconde passe. Sans PGlite, C saute (dit).
     D. LE TRONE : la ligne de Systeme › Parametres et son branchement.
     E. LE CONSEIL DU MATIN : le point qui presse a 400 Mo, branche (le
        comportement est eprouve par verifie-le-conseil-du-matin).
     F. AUCUN SECRET, AUCUNE ADRESSE EN DUR.

   `--prouve` rejoue le banc sur une COPIE des fichiers ou une panne est
   posee (jamais dans le depot) : chaque panne doit le faire crier. Sortie
   en ASCII. */

const depot = path.resolve(import.meta.dirname, '..');
const racine = process.env.PLACE_BANC_RACINE ?? depot;
const R = (rel) => path.join(racine, rel);
const lis = (rel) => readFileSync(R(rel), 'utf8').replace(/\r\n/g, '\n');

const SQL = 'supabase/migrations/0263_la_place_de_la_base.sql';
const PUR = 'src/shared/place-de-la-base-pur.ts';
const LIGNE = 'src/apps/trone/routes/systeme/PlaceDeLaBase.tsx';
const PARAMS = 'src/apps/trone/routes/systeme/Parametres.tsx';
const CSS = 'src/apps/trone/routes/systeme/systeme.css';
const CONSEIL = 'src/shared/conseil-du-matin-pur.ts';
const SERVEUR = 'scripts/serveur/conseil-du-matin.ts';
const FONCTION = 'supabase/functions/conseil-du-matin/index.ts';
const FICHIERS = [SQL, PUR, LIGNE, PARAMS, CSS, CONSEIL, SERVEUR, FONCTION];

/* Les quatorze replis de plus de trente jours, et leur migration d'origine
   (passee : compte rendu garde avec elles, ou journal de mise en ligne). */
const REPLIS = {
  repli_0118_appointments: '0118_le_carnet_retrouve', repli_0118_compte_rendu: '0118_le_carnet_retrouve',
  repli_0119_appointments: '0119_le_carnet_et_ses_factures', repli_0119_invoices: '0119_le_carnet_et_ses_factures', repli_0119_compte_rendu: '0119_le_carnet_et_ses_factures',
  repli_0124_clients: '0124_les_douze_lunes',
  repli_0141_appointments: '0141_les_factures_retrouvent_leur_rdv', repli_0141_invoices: '0141_les_factures_retrouvent_leur_rdv', repli_0141_compte_rendu: '0141_les_factures_retrouvent_leur_rdv',
  repli_0142_appointments: '0142_les_derniers_rdv_a_leur_place', repli_0142_invoices: '0142_les_derniers_rdv_a_leur_place', repli_0142_compte_rendu: '0142_les_derniers_rdv_a_leur_place',
  repli_mnd_settings_20261031: '0145_dictee_jeton_du_bureau',
  repli_0146_finfin_legere: '0146_finfin_legere_a_20000',
};
/* Ceux qui RESTENT : moins de trente jours au 1er decembre, ou hors de la regle. */
const LEURRES = ['repli_0195_appointments', 'repli_mnd_offers_20261102', 'repli_caisses_ancien_logiciel_20261201', 'menage_0020_secours'];

let ko = 0;
let vus = 0;
const ascii = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'").replace(/[«»]/g, '"').replace(/[^\x00-\x7f]/g, '?');
const egal = (nom, attendu, obtenu) => {
  vus++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(JSON.stringify(obtenu))}\n       attendu ${ascii(JSON.stringify(attendu))}`}`);
};
const dit = (nom, vrai) => egal(nom, true, !!vrai);

async function harnais() {
  const banc = mkdtempSync(path.join(tmpdir(), 'verifie-la-place-'));
  try {
    /* ══ A. LE PUR ═══════════════════════════════════════════════════ */
    const t = await build({ entryPoints: [R(PUR)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error' });
    const mod = path.join(banc, 'pur.mjs');
    writeFileSync(mod, t.outputFiles[0].text);
    const P = await import(pathToFileURL(mod).href);
    const Mo = 1024 * 1024;
    egal('A1 le plafond 500, l alerte 400, en Mo de Postgres', [500, 400, 1048576], [P.PLAFOND_DE_LA_BASE_MO, P.ALERTE_DE_LA_BASE_MO, P.OCTETS_PAR_MO]);
    egal('A2 le poids lu : nombre, texte de chiffres ; rien de lisible = null', [329, 343, null, null, null, null],
      [P.moDeLaBase({ octets: 344886419 }), P.moDeLaBase({ octets: String(360160053) }), P.moDeLaBase({ octets: 'beaucoup' }), P.moDeLaBase({ octets: 0 }), P.moDeLaBase({ octets: -5 }), P.moDeLaBase(null)]);
    const calme = P.ligneDeLaPlace({ octets: 344 * Mo, lourdes: [{ nom: 'public.journal_gestes', octets: 128 * Mo }] });
    egal('A3 sous 400 Mo : une ligne calme, sans la table la plus lourde', ['Place de la base : 344 Mo sur les 500 du plan gratuit (69 %).', false, false],
      [calme?.texte, calme?.alerte, calme?.pleine]);
    egal('A4 399 Mo se tait, 400 Mo alerte (le Mo arrondi)', [false, true, false, true],
      [P.ligneDeLaPlace({ octets: 399 * Mo })?.alerte, P.ligneDeLaPlace({ octets: 400 * Mo })?.alerte, P.ligneDeLaPlace({ octets: 399.4 * Mo })?.alerte, P.ligneDeLaPlace({ octets: 399.6 * Mo })?.alerte]);
    const haut = P.ligneDeLaPlace({ octets: 412 * Mo, lourdes: [{ nom: 'public.journal_gestes', octets: 130 * Mo }, { nom: 'public.traces', octets: Mo }] });
    egal('A5 a 412 Mo : en rouge, la lecture seule dite, la plus lourde nommee en francais', [
      'Place de la base : 412 Mo sur les 500 du plan gratuit (82 %). Au-delà de 500 Mo, elle passe en lecture seule : plus aucun rendez-vous ni paiement ne s’enregistre. Le plus lourd : le journal des gestes, 130 Mo.',
      true, false], [haut?.texte, haut?.alerte, haut?.pleine]);
    const pleine = P.ligneDeLaPlace({ octets: 503 * Mo });
    egal('A6 a 500 Mo et plus : la base pleine, dite', [true, true, true], [pleine?.alerte, pleine?.pleine, /Elle est pleine/.test(pleine?.texte ?? '')]);
    egal('A7 la plus lourde : un nom sage, sinon rien (jamais un texte libre)', ['la table repli_x, 2 Mo', 'le registre des tâches du serveur, 40 Mo', null, null, null], [
      P.laPlusLourde({ lourdes: [{ nom: 'public.repli_x', octets: 2 * Mo }] }),
      P.laPlusLourde({ lourdes: [{ nom: 'cron.job_run_details', octets: 40 * Mo }] }),
      P.laPlusLourde({ lourdes: [{ nom: 'public.x; drop table y', octets: Mo }] }),
      P.laPlusLourde({ lourdes: [{ nom: 'Public.Clients', octets: Mo }] }),
      P.laPlusLourde({ lourdes: 'public.journal_gestes' }),
    ]);
    egal('A8 le matin : rien sous 400, l alerte a 400, la base pleine a 503', [null,
      'La base pèse 400 Mo sur 500 : au-delà, plus aucun rendez-vous ni paiement ne s’enregistre. Système › Paramètres en dit le détail.',
      'La base est pleine (503 Mo sur 500) : plus aucun rendez-vous ni paiement ne s’enregistre. Système › Paramètres en dit le détail.'],
    [P.alerteDuMatin({ octets: 399 * Mo }), P.alerteDuMatin({ octets: 400 * Mo }), P.alerteDuMatin({ octets: 503 * Mo })]);
    egal('A9 rien de lu, rien de dit', [null, null], [P.ligneDeLaPlace(undefined), P.alerteDuMatin(null)]);
    const pur = lis(PUR);
    dit('A10 aucune exclamation ni emoji dans les mots', !/!\s*[`'"]/.test(pur) && !/[\u{1F300}-\u{1FAFF}]/u.test(pur));

    /* ══ B. LA MIGRATION 0263, LUE ═════════════════════════════════════ */
    const sql = lis(SQL);
    const code = sql.replace(/--[^\n]*/g, '');
    const indice = (s) => code.indexOf(s);
    const avantLEffacement = (s) => indice(s) >= 0 && indice(s) < indice('delete from public.journal_gestes j');
    dit('B1 la garde avant tout effacement : 0261 presente, une note ok, de moins de 24 h, sortie du PC, autant de lignes que le journal',
      avantLEffacement("if to_regclass('public.sauvegardes_hors_supabase') is null then")
      && avantLEffacement("select data into v_note from public.sauvegardes_hors_supabase where id = 'derniere';")
      && avantLEffacement("if v_note is null or v_note ->> 'ok' is distinct from 'true' then")
      && avantLEffacement("v_quand < now() - interval '24 hours'")
      && avantLEffacement("if v_note ->> 'hors_de_la_machine' is distinct from 'true' then")
      && avantLEffacement('if v_lignes < v_journal then'));
    dit('B2 chaque refus leve une erreur (tout s annule) et le dit en clair', (code.match(/raise exception '0263 refusée : /g) ?? []).length === 5);
    const cibles = (re) => [...new Set([...code.matchAll(re)].map((m) => m[1].toLowerCase()))].sort();
    egal('B3 effacer : le journal et la table de relecture, rien d autre', ['pg_temp.place_0263', 'public.journal_gestes'], cibles(/\bdelete\s+from\s+([a-z_.0-9]+)/gi));
    egal('B4 ecrire : la table de relecture seule', [['pg_temp.place_0263'], ['pg_temp.place_0263']], [cibles(/\binsert\s+into\s+([a-z_.0-9]+)/gi), cibles(/\bupdate\s+([a-z_.0-9]+)\s+set\b/gi)]);
    egal('B5 reecrire : le journal seul, par CLUSTER (permis en transaction), jamais VACUUM ni TRUNCATE', [['public.journal_gestes'], false, false, false],
      [cibles(/\bcluster\s+([a-z_.0-9]+)/gi), /\bvacuum\b/i.test(code), /\btruncate\b/i.test(code), /\balter\s+table\b/i.test(code)]);
    const drops = [...code.matchAll(/\bdrop\s+(table|schema|function|index|trigger|policy|view)\b[^;]*/gi)].map((m) => m[0].replace(/\s+/g, ' '));
    egal('B6 detruire : une seule forme, les replis de la liste, un a un', ["drop table if exists public.%I', v_t)"], drops);
    dit('B7 la boucle des drops parcourt la liste, rien qu elle', /foreach v_t in array v_replis loop\s+execute format\('drop table if exists public\.%I', v_t\);\s+end loop;/.test(code));
    dit('B8 ni auth, ni storage, ni les cliches de nuit en ecriture', !/\b(auth|storage)\.[a-z_]+/.test(code.replace(/has_function_privilege|has_database_privilege/g, ''))
      && !/(delete\s+from|update|insert\s+into|truncate|drop\s+table[^;]*|cluster)\s+public\.sauvegardes_nuit/i.test(code));
    const liste = (/v_replis\s+constant text\[\] := array\[([\s\S]*?)\];/.exec(code)?.[1] ?? '').match(/'([a-z0-9_]+)'/g)?.map((s) => s.slice(1, -1)) ?? [];
    egal('B9 la liste des replis : les quatorze, pas un de plus', Object.keys(REPLIS).sort(), [...liste].sort());
    dit('B10 aucun repli de moins de trente jours (migration au-dela de 0146, ou date de novembre ou decembre)', liste.length > 0 && liste.every((n) => {
      const num = /^repli_(\d{4})_/.exec(n)?.[1]; const date = /_(20\d{6})(?:_|$)/.exec(n)?.[1];
      return (!num || Number(num) <= 146) && (!date || date <= '20261031');
    }));
    dit('B11 chaque repli nomme sa migration d origine dans l en-tete, et celle-ci existe au depot', Object.entries(REPLIS).every(([n, m]) => sql.includes(n) && sql.includes(m)
      && existsSync(path.join(depot, 'supabase/migrations', `${m}.sql`))));
    const efface = /delete from public\.journal_gestes j([\s\S]*?)returning/.exec(code)?.[1] ?? '';
    dit('B12 les verbes gardes : seul « modifie » part, et seulement sans aucun champ', /j\.data ->> 'verbe' = 'modifie'/.test(efface)
      && /coalesce\(j\.data -> 'champs', 'null'::jsonb\) in \('null'::jsonb, '\[\]'::jsonb\)/.test(efface) && !/'(pose|efface|lit)'/.test(efface));
    dit('B13 l orage (28 septembre - 1er octobre) et plus de trente jours ; l heure lisible ; avant l archive', /j\.data ->> 'quand' >= '2026-09-28' and j\.data ->> 'quand' < '2026-10-02'/.test(efface)
      && /or j\.data ->> 'quand' < v_trente/.test(efface) && /v_trente\s+text := to_char\(\(now\(\) - interval '30 days'\) at time zone 'UTC'/.test(code)
      && /j\.data ->> 'quand' ~ '\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}T'/.test(efface) && /j\.data ->> 'quand' < v_archive/.test(efface));
    dit('B14 lock_timeout : pose en tete, repose dans le bloc avant la garde, et de nouveau avant la reecriture ; le journal verrouille avant de compter',
      /^\s*set local lock_timeout = '5s';/.test(code.replace(/^\s+/, '')) && indice("perform set_config('lock_timeout', '5s', true);") >= 0
      && indice("perform set_config('lock_timeout', '5s', true);") < indice("if to_regclass('public.sauvegardes_hors_supabase') is null then")
      && avantLEffacement('lock table public.journal_gestes in exclusive mode;')
      && /commit;\s+set local lock_timeout = '5s';\s+set local statement_timeout = '15min';\s+cluster public\.journal_gestes/.test(code));
    dit('B15 tout ce qui efface tient dans UNE instruction (un bloc do)', (() => {
      const debut = indice('do $place$'); const fin = indice('$place$;');
      return debut >= 0 && fin > debut && ['delete from public.journal_gestes j', 'drop table if exists'].every((s) => indice(s) > debut && indice(s) < fin);
    })());
    dit('B18 la reecriture APRES le commit de l effacement (un CLUSTER dans la meme transaction recopierait les lignes effacees)', (() => {
      const fin = indice('$place$;'); const commit = code.indexOf('\ncommit;', fin); const cluster = indice('cluster public.journal_gestes using journal_gestes_pkey;');
      return fin > 0 && commit > fin && cluster > commit && (code.match(/\bcommit;/g) ?? []).length === 1 && !/\bbegin;/i.test(code);
    })());
    dit('B16 la fonction : definer, direction ou cle de service, fermee aux clientes', /create or replace function public\.place_de_la_base\(\)\s+returns jsonb[\s\S]*security definer[\s\S]*'service_role'\s+and not public\.est_direction\(\) then\s+return null;/.test(code)
      && code.includes('revoke execute on function public.place_de_la_base() from public, anon;')
      && code.includes('grant execute on function public.place_de_la_base() to authenticated, service_role;'));
    dit('B17 la relecture en dernier : avant et apres, ce qui part, ce qui reste', /select 'la place de la base' as etat,[\s\S]*effaces_de_l_orage[\s\S]*autres_gestes_intacts[\s\S]*vieux_sans_champ_restants[\s\S]*replis_partis[\s\S]*cliches_intacts[\s\S]*base_apres_au_commit[\s\S]*fonction_fermee_aux_clientes;\s*$/.test(code));

    /* ══ C. LA MIGRATION 0263, JOUEE DANS PGLITE ═══════════════════════ */
    const PGlite = await chargePGlite();
    if (!PGlite) console.log('SAUTE C : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>).');
    else await joue(PGlite, sql);

    /* ══ D. LE TRONE ═══════════════════════════════════════════════════ */
    const params = lis(PARAMS);
    const carte = params.slice(params.indexOf('function SauvegardeCard('), params.indexOf('/* ── CET APPAREIL'));
    dit('D1 la ligne vit dans la carte Sauvegarde, sous la sauvegarde hors de Supabase', params.includes("import { LigneDeLaPlaceDeLaBase } from './PlaceDeLaBase';")
      && carte.indexOf('<LigneDeLaPlaceDeLaBase />') > carte.indexOf('<LigneDeLaSauvegardeHors />') && carte.indexOf('<LigneDeLaSauvegardeHors />') >= 0);
    const ligne = lis(LIGNE);
    dit('D2 elle lit place_de_la_base une fois, et se tait sur un refus ou un null', ligne.includes("supabase.rpc('place_de_la_base')") && ligne.includes('if (!vivant || error) return;')
      && ligne.includes('const l = ligneDeLaPlace(place);') && ligne.includes('if (!l) return null;') && /useEffect\([\s\S]*\}, \[\]\);/.test(ligne));
    dit('D3 le rouge par la classe et le jeton des erreurs, jamais une couleur en dur ni le cuivre', ligne.includes("l.alerte ? 'sys-row__sub is-alerte' : 'sys-row__sub'")
      && !/#[0-9a-f]{3,8}\b/i.test(ligne) && !/copper|cuivre/i.test(ligne)
      && /\.sys-row__sub\.is-alerte \{ color: var\(--trv-error, #8c3b2e\); \}/.test(lis(CSS)));

    /* ══ E. LE CONSEIL DU MATIN ════════════════════════════════════════ */
    const conseil = lis(CONSEIL);
    dit('E1 le Conseil presse a 400 Mo, au rang des taches, en alerte', conseil.includes("import { alerteDuMatin, type PlaceDeLaBase } from './place-de-la-base-pur';")
      && /const place = alerteDuMatin\(f\.placeDeLaBase\);\s+if \(place\) points\.push\(\{ rang: 1, ton: 'alerte', texte: place \}\);/.test(conseil)
      && conseil.includes("place: 'la place de la base'"));
    const serveur = lis(SERVEUR);
    dit('E2 la fonction lit la place par la cle service, une lecture manquee se dit', /const placeDeLaBase = await essaie\('place', null as PlaceDeLaBase \| null, async \(\) => \{\s+const \{ data, error \} = await sb\.rpc\('place_de_la_base'\);/.test(serveur)
      && /envoisMeta,\s+placeDeLaBase,/.test(serveur));
    dit('E3 la version de la fonction a bouge, et le fichier deploye suit', serveur.includes("const VERSION = '2026-12-01-a';") && lis(FONCTION).includes('var VERSION = "2026-12-01-a";')
      && lis(FONCTION).includes('await sb.rpc("place_de_la_base")') && lis(FONCTION).includes('function alerteDuMatin(p)'));
    egal('E4 un seul nom de fonction, de la base au Trone et au Conseil', [true, true, true],
      [code.includes('function public.place_de_la_base()'), ligne.includes("'place_de_la_base'"), serveur.includes("'place_de_la_base'")]);

    /* ══ F. AUCUN SECRET ═══════════════════════════════════════════════ */
    const nouveaux = [SQL, PUR, LIGNE].map(lis).join('\n');
    dit('F1 aucune cle, aucun jeton, aucune adresse de projet', !/sb_secret_[A-Za-z0-9]|sb_publishable_[A-Za-z0-9]|eyJhbGci|sbp_[0-9a-f]{8}/.test(nouveaux) && !/[a-z0-9]{20}\.supabase\.co/.test(nouveaux));
  } finally {
    rmSync(banc, { recursive: true, force: true });
  }
}

/* ══ C, LE DETAIL ═════════════════════════════════════════════════════ */
async function chargePGlite() {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try { const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
}

/* Une petite Maison rangee comme la vraie : les roles de Supabase (et leurs
   droits par defaut sur les fonctions), le journal de 0070 et ses index,
   les cliches, une table de donnees, les quatorze replis et des leurres. */
const forme = '(id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now())';
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create function public.est_direction() returns boolean language sql stable as $$ select coalesce(current_setting('banc.direction', true), '') = 'oui' $$;
  create table public.journal_gestes (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create index journal_gestes_branch_idx on public.journal_gestes (branch_id);
  create index journal_gestes_quand_idx on public.journal_gestes ((data ->> 'quand') desc);
  create table public.sauvegardes_nuit (jour date primary key, cliche jsonb not null, prise_le timestamptz not null default now());
  insert into public.sauvegardes_nuit values (current_date, '{"tables":{}}'), (current_date - 1, '{"tables":{}}');
  create table public.clients ${forme};
  insert into public.clients values ('c1', 'b', '{"name":"Fiche de banc"}', '2000-01-01');
  ${Object.keys(REPLIS).map((n) => `create table public.${n} ${forme}; insert into public.${n} values ('x', 'b', '{}', '2000-01-01');`).join('\n  ')}
  ${LEURRES.map((n) => `create table public.${n} ${forme};`).join('\n  ')}
`;
const q = (s) => `to_char((now() - interval '${s}') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const geste = (id, verbe, quand, champs) => `('${id}', 'b', jsonb_build_object('verbe', '${verbe}', 'quand', ${quand}, 'table', 'clients'${champs === undefined ? '' : `, 'champs', '${champs}'::jsonb`}))`;
/* Le journal de banc : ce qui doit partir (P) et ce qui doit rester (G). */
const JOURNAL = `
  insert into public.journal_gestes (id, branch_id, data)
    select 'orage-' || g, 'b', jsonb_build_object('verbe', 'modifie', 'quand', '2026-09-30T10:' || lpad((g % 60)::text, 2, '0') || ':00.000Z', 'table', 'clients',
                                                  'piece', 'Fiche · ' || md5(g::text) || md5((g + 1)::text) || md5((g + 2)::text))
      from generate_series(1, 3000) g;                                                             -- P 3 000, l orage
  insert into public.journal_gestes (id, branch_id, data) values
    ${geste('orage-pose', 'pose', "'2026-09-29T08:00:00.000Z'")},                                   -- G une pose dans l orage
    ${geste('orage-efface', 'efface', "'2026-09-30T08:00:00.000Z'")},                               -- G un effacement dans l orage
    ${geste('orage-champ', 'modifie', "'2026-10-01T08:00:00.000Z'", '[{"champ":"Statut","avant":"a","apres":"b"}]')}, -- G un champ nomme
    ${geste('apres-orage', 'modifie', "'2026-10-03T08:00:00.000Z'")},                               -- P hors de l orage, plus de 30 jours
    ${geste('vieux-1', 'modifie', q('40 days'))},                                                   -- P
    ${geste('vieux-vide', 'modifie', q('45 days'), '[]')},                                          -- P champs vides
    ${geste('vieux-null', 'modifie', q('50 days'), 'null')},                                        -- P champs null
    ${geste('limite-31', 'modifie', q('31 days'))},                                                 -- P
    ${geste('limite-29', 'modifie', q('29 days'))},                                                 -- G moins de 30 jours
    ${geste('recent', 'modifie', q('10 days'))},                                                    -- G
    ${geste('vieux-champ', 'modifie', q('60 days'), '[{"champ":"Prix"}]')},                         -- G
    ${geste('vieux-pose', 'pose', q('60 days'))},                                                   -- G
    ${geste('vieux-lit', 'lit', q('60 days'))},                                                     -- G
    ${geste('vieux-efface', 'efface', q('60 days'))},                                               -- G
    ${geste('bizarre', 'modifie', "'01/10/2026'")};                                                 -- G une heure illisible (qui se range avant tout)
`;
const TOUT = 3015;
const PARTENT = 3000 + 5;
const NOTE = (quand, plus = '') => `insert into public.sauvegardes_hors_supabase (id, data) values ('derniere', jsonb_build_object('quand', ${quand}, 'ok', true, 'hors_de_la_machine', true, 'lignes', 100000${plus}))
  on conflict (id) do update set data = excluded.data;`;
const TABLE_DES_NOTES = `create table if not exists public.sauvegardes_hors_supabase (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());`;

async function joue(PGlite, sql) {
  const base = new PGlite();
  try {
    await base.exec(MAQUETTE + JOURNAL);
    const v = async (s) => (await base.query(s)).rows;
    const un = async (s) => (await v(s))[0];
    const etat = async () => ({
      journal: (await un('select count(*)::int as n from public.journal_gestes')).n,
      replis: (await un(`select count(*)::int as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and (relname like 'repli%' or relname like 'menage%')`)).n,
      fonction: !!(await un(`select to_regprocedure('public.place_de_la_base()') is not null as f`)).f,
    });
    const avant = await etat();
    egal('C0 la maquette : 3 015 gestes, 18 copies de reparation, pas de fonction', { journal: TOUT, replis: 18, fonction: false }, avant);
    const passe = async () => { try { const r = await base.exec(sql); return { ok: true, relu: r.at(-1)?.rows?.[0] ?? null }; } catch (e) { return { ok: false, erreur: String(e?.message ?? e) }; } };
    const refuse = async (nom, motif, prepare) => {
      if (prepare) await base.exec(prepare);
      const r = await passe();
      egal(`C1 ${nom} : refuse, rien ne bouge`, [false, true, avant], [r.ok, motif.test(r.erreur ?? ''), await etat()]);
    };
    await refuse('sans 0261 (la table des notes n existe pas)', /0261/);
    await refuse('0261 passee, aucune note', /aucune sauvegarde hors de Supabase réussie/, TABLE_DES_NOTES);
    await refuse('une note ratee', /aucune sauvegarde hors de Supabase réussie/, `insert into public.sauvegardes_hors_supabase (id, data) values ('derniere', jsonb_build_object('quand', ${q('1 hour')}, 'ok', false, 'hors_de_la_machine', true, 'lignes', 100000));`);
    await refuse('une archive de trente heures', /vingt-quatre heures/, NOTE(q('30 hours')));
    await refuse('une archive sans date lisible', /vingt-quatre heures/, NOTE("'hier'"));
    await refuse('une archive restee sur le PC', /OneDrive/, `${NOTE(q('2 hours'))} update public.sauvegardes_hors_supabase set data = data || '{"hors_de_la_machine": false}' where id = 'derniere';`);
    await refuse('une archive plus petite que le journal', /moins que les 3015 du journal à son heure/, `${NOTE(q('2 hours'))} update public.sauvegardes_hors_supabase set data = data || '{"lignes": 12}' where id = 'derniere';`);

    await base.exec(NOTE(q('2 hours')));
    const { f: noeud, t: poids } = await un(`select pg_relation_filenode('public.journal_gestes')::text as f, pg_relation_size('public.journal_gestes')::int as t`);
    const clients = await v('select * from public.clients');
    const cliches = await v('select jour::text, cliche from public.sauvegardes_nuit order by jour');
    const r = await passe();
    egal('C2 une archive de deux heures, sortie du PC : la migration passe', [true, null], [r.ok, r.erreur ?? null]);
    if (!r.ok) return;
    const restants = (await v('select id from public.journal_gestes order by id')).map((x) => x.id);
    egal('C3 partent : l orage, et les « modifie » sans champ de plus de trente jours (vides et null compris)', TOUT - PARTENT, restants.length);
    egal('C4 restent : toute pose, tout effacement, toute lecture, tout champ nomme, les trente derniers jours, l heure illisible',
      ['bizarre', 'limite-29', 'orage-champ', 'orage-efface', 'orage-pose', 'recent', 'vieux-champ', 'vieux-efface', 'vieux-lit', 'vieux-pose'], restants);
    const tables = (await v(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`)).map((x) => x.relname);
    egal('C5 les quatorze replis partis, les leurres gardes', [[], LEURRES.every((n) => tables.includes(n))], [Object.keys(REPLIS).filter((n) => tables.includes(n)), true]);
    egal('C6 ni la table de donnees, ni les cliches de nuit ne bougent', [clients, cliches],
      [await v('select * from public.clients'), await v('select jour::text, cliche from public.sauvegardes_nuit order by jour')]);
    const apres = await un(`select pg_relation_filenode('public.journal_gestes')::text as f, pg_relation_size('public.journal_gestes')::int as t,
      (select indisclustered from pg_index where indexrelid = 'public.journal_gestes_pkey'::regclass) as c`);
    egal('C7 le journal reecrit (nouveau fichier, range sur sa cle), et la place vraiment rendue (moins d un dixieme)', [true, true, true],
      [apres.f !== noeud, apres.c, apres.t * 10 < poids]);
    const relu = r.relu ?? {};
    egal('C8 la relecture : ce qui part, l orage, les autres intacts, plus rien de vieux, les replis, les cliches, la fonction fermee', {
      effaces_de_l_orage: 3000, effaces_en_tout: PARTENT, journal_lignes_avant: TOUT, journal_lignes_apres: TOUT - PARTENT,
      autres_gestes_intacts: true, vieux_sans_champ_restants: 0, replis_partis: 14, replis_restants: 3, cliches_intacts: true, fonction_fermee_aux_clientes: true,
    }, Object.fromEntries(['effaces_de_l_orage', 'effaces_en_tout', 'journal_lignes_avant', 'journal_lignes_apres', 'autres_gestes_intacts',
      'vieux_sans_champ_restants', 'replis_partis', 'replis_restants', 'cliches_intacts', 'fonction_fermee_aux_clientes'].map((k) => [k, typeof relu[k] === 'bigint' ? Number(relu[k]) : relu[k]])));
    dit('C9 la relecture dit l archive, le poids d avant et celui du commit', /^\d{4}-\d{2}-\d{2} /.test(String(relu.archive_du ?? '')) && !!relu.base_avant && !!relu.base_apres_au_commit && !!relu.journal_avant && !!relu.journal_apres);

    /* La fonction et ses portes. */
    const appelle = async (role, claims, direction) => {
      try {
        await base.exec(`select set_config('request.jwt.claims', '${claims}', false); select set_config('banc.direction', '${direction}', false); set role ${role};`);
        return (await un('select public.place_de_la_base() as p')).p;
      } catch (e) { return `refus : ${String(e?.message ?? e).slice(0, 40)}`; } finally { await base.exec('reset role;'); }
    };
    const dir = await appelle('authenticated', '{"role":"authenticated"}', 'oui');
    const srv = await appelle('service_role', '{"role":"service_role"}', 'non');
    egal('C10 la direction et la cle de service lisent le poids, trois tables au plus, par leur nom', [true, true, true, true],
      [Number(dir?.octets) > 0 && Number(dir?.base) > 0, Array.isArray(dir?.lourdes) && dir.lourdes.length <= 3 && dir.lourdes.length > 0,
        dir?.lourdes?.every((l) => /^[a-z_]+\.[a-z_0-9]+$/.test(l.nom) && Number(l.octets) > 0), Number(srv?.octets) > 0]);
    egal('C11 un compte de l equipe recoit null ; une cliente sans compte est refusee', [null, true],
      [await appelle('authenticated', '{"role":"authenticated"}', 'non'), /^refus : permission denied/.test(String(await appelle('anon', '{"role":"anon"}', 'non')))]);

    /* La seconde passe : rien de plus a effacer, rien a detruire, la fonction remplacee. */
    await base.exec(NOTE(q('1 hour')));
    const r2 = await passe();
    egal('C12 rejouable : une seconde passe n efface rien et ne detruit rien', [true, 0, 0, 0, TOUT - PARTENT],
      [r2.ok, Number(r2.relu?.effaces_en_tout), Number(r2.relu?.effaces_de_l_orage), Number(r2.relu?.replis_partis), Number(r2.relu?.journal_lignes_apres)]);
  } finally {
    await base.close();
  }
}

/* ══ LE BANC, ET SA PREUVE ════════════════════════════════════════════ */
const PANNES = [
  { nom: 'la garde ne cherche plus 0261', fichier: SQL, r: [["  if to_regclass('public.sauvegardes_hors_supabase') is null then", '  if false then']] },
  { nom: 'une archive ratee passe', fichier: SQL, r: [["  if v_note is null or v_note ->> 'ok' is distinct from 'true' then", '  if v_note is null then']] },
  { nom: 'une archive de plusieurs jours passe', fichier: SQL, r: [["v_quand < now() - interval '24 hours'", "v_quand < now() - interval '24 days'"]] },
  { nom: 'une archive restee sur le PC passe', fichier: SQL, r: [["  if v_note ->> 'hors_de_la_machine' is distinct from 'true' then", '  if false then']] },
  { nom: 'une archive plus petite que le journal passe', fichier: SQL, r: [['  if v_lignes < v_journal then', '  if false then']] },
  { nom: 'les poses partent aussi', fichier: SQL, r: [["     where j.data ->> 'verbe' = 'modifie'", "     where j.data ->> 'verbe' in ('modifie', 'pose')"]] },
  { nom: 'un geste qui nomme un champ part', fichier: SQL, r: [["       and coalesce(j.data -> 'champs', 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb)\n       and j.data ->> 'quand' ~", "       and j.data ->> 'quand' ~"]] },
  { nom: 'trois jours au lieu de trente', fichier: SQL, r: [["v_trente   text := to_char((now() - interval '30 days')", "v_trente   text := to_char((now() - interval '3 days')"]] },
  { nom: 'l orage deborde sur le 3 octobre', fichier: SQL, r: [["   (j.data ->> 'quand' >= '2026-09-28' and j.data ->> 'quand' < '2026-10-02')\n            or", "   (j.data ->> 'quand' >= '2026-09-28' and j.data ->> 'quand' < '2026-10-05')\n            or"],
    ["    returning (j.data ->> 'quand' >= '2026-09-28' and j.data ->> 'quand' < '2026-10-02') as de_l_orage", "    returning (j.data ->> 'quand' >= '2026-09-28' and j.data ->> 'quand' < '2026-10-05') as de_l_orage"]] },
  { nom: 'une heure illisible part', fichier: SQL, r: [["       and j.data ->> 'quand' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'\n       and j.data ->> 'quand' < v_archive", "       and j.data ->> 'quand' < v_archive"]] },
  { nom: 'un repli de sept jours ajoute a la liste', fichier: SQL, r: [["    'repli_0146_finfin_legere'\n  ];", "    'repli_0146_finfin_legere', 'repli_0195_appointments'\n  ];"]] },
  { nom: 'un repli trouve au passage', fichier: SQL, r: [["    execute format('drop table if exists public.%I', v_t);\n  end loop;", "    execute format('drop table if exists public.%I', v_t);\n  end loop;\n  drop table if exists public.repli_mnd_offers_20261102;"]] },
  { nom: 'les cliches de nuit purges au passage', fichier: SQL, r: [["  -- ③ LES REPLIS : la liste, rien qu'elle", "  delete from public.sauvegardes_nuit where jour < current_date;\n  -- ③ LES REPLIS : la liste, rien qu'elle"]] },
  { nom: 'la place n est pas rendue (pas de reecriture)', fichier: SQL, r: [['\ncluster public.journal_gestes using journal_gestes_pkey;\n', '\n']] },
  { nom: 'la reecriture dans la transaction de l effacement (pas de commit)', fichier: SQL, r: [['\ncommit;\n', '\n']] },
  { nom: 'sans lock_timeout en tete', fichier: SQL, r: [["set local lock_timeout = '5s';\n", '']] },
  { nom: 'le journal n est pas verrouille avant de compter', fichier: SQL, r: [['  lock table public.journal_gestes in exclusive mode;\n', '']] },
  { nom: 'la relecture oublie les replis', fichier: SQL, r: [["       (select count(*) from pg_temp.place_0263 where quoi like 'repli\\_%' and to_regclass('public.' || quoi) is null) as replis_partis,\n", '']] },
  { nom: 'la fonction ouverte aux clientes', fichier: SQL, r: [['revoke execute on function public.place_de_la_base() from public, anon;', 'revoke execute on function public.place_de_la_base() from public;']] },
  { nom: 'la fonction ouverte a toute l equipe', fichier: SQL, r: [['     and not public.est_direction() then', '     and false then']] },
  { nom: 'l alerte attend 450 Mo', fichier: PUR, r: [['export const ALERTE_DE_LA_BASE_MO = 400;', 'export const ALERTE_DE_LA_BASE_MO = 450;']] },
  { nom: 'le plafond dit 512', fichier: PUR, r: [['export const PLAFOND_DE_LA_BASE_MO = 500;', 'export const PLAFOND_DE_LA_BASE_MO = 512;']] },
  { nom: 'la base pleine ne se dit plus', fichier: PUR, r: [['  if (mo >= PLAFOND_DE_LA_BASE_MO) {', '  if (false) {']] },
  { nom: 'un nom de table brut passe', fichier: PUR, r: [["  if (!/^[a-z_][a-z0-9_]{0,62}\\.[a-z_][a-z0-9_]{0,62}$/.test(nom) || !Number.isFinite(octets) || octets <= 0) return null;", '  if (!Number.isFinite(octets) || octets <= 0) return null;']] },
  { nom: 'la ligne en cuivre', fichier: LIGNE, r: [["className={l.alerte ? 'sys-row__sub is-alerte' : 'sys-row__sub'} style={{ marginTop: 8 }}", "className=\"sys-row__sub\" style={{ marginTop: 8, color: l.alerte ? 'var(--copper-700)' : undefined }}"]] },
  { nom: 'la ligne parle sur un refus', fichier: LIGNE, r: [['      if (!vivant || error) return;', '      if (!vivant) return;']] },
  { nom: 'la ligne absente des Parametres', fichier: PARAMS, r: [['      <LigneDeLaPlaceDeLaBase />\n', '']] },
  { nom: 'le rouge des erreurs perdu', fichier: CSS, r: [['.sys-row__sub.is-alerte { color: var(--trv-error, #8c3b2e); }', '.sys-row__sub.is-alerte { font-weight: 600; }']] },
  { nom: 'le Conseil se tait a 400 Mo', fichier: CONSEIL, r: [["  if (place) points.push({ rang: 1, ton: 'alerte', texte: place });", "  if (place) points.push({ rang: 6, ton: 'attention', texte: place });"]] },
  { nom: 'la fonction du matin ne lit plus la place', fichier: SERVEUR, r: [["await sb.rpc('place_de_la_base')", "await sb.rpc('place_de_la_maison')"]] },
  { nom: 'le fichier deploye garde l ancienne version', fichier: FONCTION, r: [['var VERSION = "2026-12-01-a";', 'var VERSION = "2026-11-17-a";']] },
];

const prouve = process.argv.includes('--prouve');
const lisLF = (rel) => readFileSync(path.join(depot, rel), 'utf8').replace(/\r\n/g, '\n');

if (!process.env.PLACE_BANC_RACINE && prouve) {
  const net = spawnSync(process.execPath, [import.meta.filename], { cwd: depot, encoding: 'utf8' });
  process.stdout.write(net.stdout);
  if (net.status !== 0) { process.stderr.write(net.stderr); process.exit(1); }
  if (!process.env.BANC_PGLITE) console.log('\nATTENTION : sans BANC_PGLITE, les pannes du SQL ne sont prises qu a la lecture.');
  let muettes = 0;
  for (const p of PANNES) {
    const copie = mkdtempSync(path.join(tmpdir(), 'verifie-la-place-panne-'));
    try {
      for (const f of FICHIERS) {
        mkdirSync(path.dirname(path.join(copie, f)), { recursive: true });
        writeFileSync(path.join(copie, f), lisLF(f));
      }
      let t = lisLF(p.fichier);
      for (const [avant, apres] of p.r) {
        if (!t.includes(avant)) throw new Error(`panne introuvable : ${p.nom} (${avant.slice(0, 60)})`);
        t = t.replace(avant, () => apres);
      }
      writeFileSync(path.join(copie, p.fichier), t);
      const r = spawnSync(process.execPath, [import.meta.filename], { cwd: depot, encoding: 'utf8', env: { ...process.env, PLACE_BANC_RACINE: copie } });
      const echecs = (r.stdout ?? '').split('\n').filter((l) => l.startsWith('ECHEC') && !l.startsWith('ECHEC :'));
      const epreuve = echecs[0];
      const crie = r.status !== 0 && (!!epreuve || !!r.stderr);
      if (!crie) muettes++;
      /* Les épreuves qui ont crié : la première dite, et celles de PGlite (C) comptées à part. */
      const enBase = echecs.filter((l) => /^ECHEC C\d/.test(l)).length;
      console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${ascii(p.nom)}${epreuve ? `  (${epreuve.slice(6).split(' -> ')[0].trim().split(' ')[0]}${echecs.length > 1 ? ` +${echecs.length - 1}` : ''}${enBase ? `, dont ${enBase} dans PGlite` : ''})` : r.status !== 0 ? '  (le harnais tombe)' : ''}`);
    } finally {
      rmSync(copie, { recursive: true, force: true });
    }
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
} else {
  try {
    await harnais();
  } catch (e) {
    ko++;
    console.log(`ECHEC le harnais tombe -> ${ascii(e?.stack ?? e)}`);
  }
  console.log(`\n${vus} verifications.`);
  if (ko) { console.log(`ECHEC : ${ko} verification(s) en defaut.`); process.exit(1); }
  console.log('La place de la base tient.');
}
