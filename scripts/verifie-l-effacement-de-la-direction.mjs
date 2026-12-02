import { build } from 'esbuild';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* L'EFFACEMENT RÉSERVÉ À LA DIRECTION, ÉPROUVÉ —
   `node scripts/verifie-l-effacement-de-la-direction.mjs [--prouve]`.

   1er décembre 2026, l'audit du Trône (A4), validé par Yéman : « réserver
   l'effacement à la direction, dans la base ». Tout compte de l'équipe
   pouvait effacer clientes, rendez-vous, dépenses et paiements par la base,
   et « Réinitialiser toute la Maison » s'ouvrait par un mot tapé.

   ① LA RÈGLE ET LA SYNCHRONISATION (`…harnais.ts`) : la règle pure, puis la
      vraie `bindCollection` sur le faux serveur dont la RLS garde en silence :
      la ligne revient, sort de la file et du journal, le poste le dit.
   ② LE CÂBLAGE, lu : les Paramètres (la souveraine seule voit ce qui
      efface), le bandeau du Shell, et chaque geste qui efface une table
      gardée demande AVANT de commencer (rendez-vous, série, fiche, fusion,
      dépense, partage, caisse).
   ③ LA MIGRATION 0264, lue : seize tables, une règle restrictive pour
      l'effacement seul, ses trois portes, et rien d'autre.
   ④ LA MIGRATION 0264, JOUÉE dans PGlite (`BANC_PGLITE=<dossier qui porte
      node_modules/@electric-sql/pglite>`) sur une maquette qui porte les
      règles de la base servie (relues le 1er décembre 2026) : un maître,
      une gérante, une souveraine, une cliente, un visiteur, AVANT et APRÈS.
      Sans PGlite, la partie ④ SAUTE (dite).

   `--prouve` pose chaque panne en mémoire (jamais dans le dépôt) et montre
   que le banc crie à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'effacement-direction-'));
const lis = (f) => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
const MIGRATION = readdirSync(path.join(racine, 'supabase/migrations')).find((f) => /^\d{4}_l_effacement_reserve_a_la_direction\.sql$/.test(f));
const SQL = MIGRATION ? lis(`supabase/migrations/${MIGRATION}`) : '';
const SQL_0156 = lis('supabase/migrations/0156_la_cloture_de_grenat.sql');
const ESSAI = lis('supabase/essai_0264_a_blanc.sql');

let ko = 0;
let muet = false;
const dit = (nom, attendu, obtenu) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  if (!muet || !ok) console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok && !muet) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const TABLES = ['clients', 'families', 'appointments', 'invoices', 'payments', 'tips', 'credit_movements', 'cartes_cadeaux',
  'subscribers', 'entrees_hors_activite', 'expenses', 'emprunts', 'avances_remboursements', 'cashboxes', 'coffre_movements', 'transferts_caisse'];
/* Les juges de l'argent, donnés au poste ET à la base : ils doivent dire la même chose. */
const ECHANTILLONS = [
  {}, { status: 'payée' }, { status: 'envoyée' }, { payments: [{ amountXof: 2000 }] }, { payments: [{ amountXof: 0 }] },
  { payments: [{ amountXof: '1500' }] }, { payments: 'x' }, { paidXof: 5000 }, { paidXof: 'abc' },
  { paidXof: 0, payments: [{ amountXof: -3 }] }, { paidXof: '12.5' }, { payments: [5, null, { amountXof: 'n' }] },
];

/* ══ ① LA RÈGLE ET LA SYNCHRONISATION ═════════════════════════════════ */
async function construis(sortie, panne) {
  let posee = !panne;
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-l-effacement-de-la-direction.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: 'http://faux', VITE_SUPABASE_ANON_KEY: 'faux', BASE_URL: '/trone/' }) },
    plugins: [{
      name: 'faux-supabase',
      setup(b) {
        b.onResolve({ filter: /\/supabase$/ }, (a) => (a.importer.includes(`${path.sep}src${path.sep}`) || a.importer.includes('/src/')
          ? { path: path.join(racine, 'scripts/faux-supabase.ts') } : undefined));
        if (panne) {
          b.onLoad({ filter: /[\\/]src[\\/]shared[\\/](sync|effacement-de-la-direction-pur)\.ts$/ }, (a) => {
            const nom = path.basename(a.path);
            let source = readFileSync(a.path, 'utf8').replace(/\r\n/g, '\n');
            for (const [fichier, avant, apres] of panne.remplacements) {
              if (fichier !== nom) continue;
              if (!source.includes(avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${nom} : ${avant.slice(0, 80)}`);
              source = source.split(avant).join(apres);
              posee = true;
            }
            return { contents: source, loader: 'ts', resolveDir: path.dirname(a.path) };
          });
        }
      },
    }],
  });
  if (!posee) throw new Error(`panne « ${panne.nom} » : rien n'a été posé`);
}
const lance = (seance) => {
  const sortie = execFileSync(process.execPath, [seance], {
    env: { ...process.env, FAUX_LATENCE_MS: '20', FAUX_ECHO_MS: '5', A4_ECHANTILLONS: JSON.stringify(ECHANTILLONS) },
    encoding: 'utf8', timeout: 180_000, maxBuffer: 32 * 1024 * 1024,
  });
  const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT '));
  if (!ligne) throw new Error(`séance sans résultat :\n${sortie.slice(-3000)}`);
  return JSON.parse(ligne.slice(9));
};

function jugeLaRegle(r) {
  const p = r.pur;
  dit('pur : seize tables gardées, dans l ordre de 0264', TABLES, p.tables);
  dit('pur : la main efface ce qu elle vient de poser pendant 30 minutes', 30, p.fenetre);
  dit('pur : la direction, c est la souveraine et le gérant (souverain, gerant, maitre, personne)', [true, true, false, false], p.direction);
  dit('pur : ce qui efface s ouvre au mot ET à la souveraine seule', [true, false, false, false, false], p.ceQuiEfface);
  const a = p.avant;
  const RDV = 'Seule la direction supprime un rendez-vous posé il y a plus de 30 minutes, ou encaissé. Annulez-le, ou mettez-le à reprogrammer.';
  dit('pur avant : la direction efface tout', null, a.directionRdvVieux);
  dit('pur avant : un maître, un rendez-vous ancien : refusé, et l on dit quoi faire', RDV, a.maitreRdvVieux);
  dit('pur avant : un maître, un rendez-vous posé à l instant sans argent : permis', null, a.maitreRdvFrais);
  dit('pur avant : … mais pas s il est payé, ni versé', [RDV, RDV], [a.maitreRdvFraisPaye, a.maitreRdvFraisVerse]);
  dit('pur avant : sans heure de pose, ou posé « dans le futur » au-delà de la tolérance : refusé', [RDV, RDV], [a.maitreRdvSansHeure, a.maitreRdvAvenir]);
  dit('pur avant : une série où un seul est ancien : refusée entière', RDV, a.maitreSerieMelee);
  dit('pur avant : rien à effacer ne promet rien', RDV, a.maitreRien);
  dit('pur avant : une fiche cliente : refusée, archivez-la', 'Seule la direction supprime une fiche cliente. Archivez-la : elle sort des listes sans rien perdre.', a.maitreFiche);
  dit('pur avant : une facture payée ou versée : refusée ; sans argent : permise',
    ['Seule la direction supprime une facture où de l’argent est entré.', 'Seule la direction supprime une facture où de l’argent est entré.', null],
    [a.maitreFacturePayee, a.maitreFactureVersee, a.maitreFactureSansArgent]);
  dit('pur avant : une dépense en attente : permise ; validée ou acquise : refusée',
    [null, 'Seule la direction supprime une dépense qui n’est plus en attente.', 'Seule la direction supprime une dépense qui n’est plus en attente.'],
    [a.maitreDepenseAttente, a.maitreDepenseValidee, a.maitreDepenseAcquise]);
  dit('pur avant : un paiement partagé dont une part est acquise : refusé', 'Seule la direction supprime une dépense qui n’est plus en attente.', a.maitrePartsMelees);
  dit('pur avant : une caisse : refusée ; une table hors liste : permise', ['Seule la direction supprime une caisse.', null], [a.maitreCaisse, a.maitreTableLibre]);
  const ph = p.phrases;
  dit('pur phrase : un rendez-vous gardé', 'Seule la direction peut supprimer un rendez-vous que vous n’avez pas posé à l’instant : il est remis à sa place. Annulez-le, ou mettez-le à reprogrammer.', ph.rdv1);
  dit('pur phrase : trois rendez-vous gardés', 'Seule la direction peut supprimer des rendez-vous que vous n’avez pas posés à l’instant : 3 sont remis à leur place. Annulez-les, ou mettez-les à reprogrammer.', ph.rdv3);
  dit('pur phrase : une fiche, au féminin', 'Seule la direction peut supprimer une fiche cliente : elle est remise à sa place. Archivez-la : elle sort des listes sans rien perdre.', ph.fiche1);
  dit('pur phrase : deux fiches', 'Seule la direction peut supprimer des fiches clientes : 2 sont remises à leur place. Archivez-les : elles sortent des listes sans rien perdre.', ph.fiche2);
  dit('pur phrase : une dépense, une caisse', ['Seule la direction peut supprimer une dépense qui n’est plus en attente : elle est remise à sa place.', 'Seule la direction peut supprimer une caisse : elle est remise à sa place.'], [ph.depense1, ph.caisse1]);
  dit('pur phrase : une table hors liste, une puis deux lignes', [
    'La base a gardé une ligne que ce poste voulait supprimer : ce compte n’a pas ce droit. Elle est remise à sa place.',
    'La base a gardé 2 lignes que ce poste voulait supprimer : ce compte n’a pas ce droit. Elles sont remises à leur place.',
  ], [ph.libre1, ph.libre2]);
  const phrases = Object.values(ph).join(' ');
  dit('pur phrase : ni « ! » ni émoji', [false, false], [phrases.includes('!'), /[\u{1F300}-\u{1FAFF}]/u.test(phrases)]);
  return p;
}

function jugeLaSynchro(r) {
  const RDV1 = 'Seule la direction peut supprimer un rendez-vous que vous n’avez pas posé à l’instant : il est remis à sa place. Annulez-le, ou mettez-le à reprogrammer.';
  dit('G1 table gardée : la ligne revient à l écran telle que la base la porte, la base la garde, la file est vide, le journal se tait, le poste le dit, la table reste verte', {
    ecran: ['r1', 'r2'], serveur: ['r1', 'r2'], efface: [], envois: [], alertes: [{ ids: ['r1'], phrase: RDV1 }], file: 0, attente: false, echec: false, nomRevenu: 'Shadé',
  }, r.G1);
  dit('G1b revenue, elle ne repart pas en « posée » au geste suivant', { efface: [], envois: ['r2'], alertes: [], file: 0 }, r.G1b);
  dit('G2 la base accepte : la ligne part, le journal dit « efface », rien n est dit', {
    ecran: ['c2'], serveur: ['c2'], efface: ['c1'], envois: [], alertes: [], file: 0, attente: false, echec: false,
  }, r.G2);
  dit('G3 deux suppressions, l une gardée : seule elle revient, le journal ne dit que l autre', {
    ecran: ['e1', 'e3'], serveur: ['e1', 'e3'], efface: ['e2'], envois: [],
    alertes: [{ ids: ['e1'], phrase: 'Seule la direction peut supprimer une dépense qui n’est plus en attente : elle est remise à sa place.' }],
    file: 0, attente: false, echec: false,
  }, r.G3);
  dit('G4 déjà effacée ailleurs : elle ne revient pas, rien n est dit', { ecran: ['i2'], serveur: ['i2'], efface: ['i1'], envois: [], alertes: [], file: 0 }, r.G4);
  dit('G5 une table hors liste, gardée quand même : la ligne revient, la phrase générale', {
    ecran: ['m1', 'm2'], serveur: ['m1', 'm2'], efface: [], envois: [],
    alertes: [{ ids: ['m1'], phrase: 'La base a gardé une ligne que ce poste voulait supprimer : ce compte n’a pas ce droit. Elle est remise à sa place.' }], file: 0,
  }, r.G5);
}

/* ══ ② LE CÂBLAGE, LU ═════════════════════════════════════════════════ */
const FICHIERS = {
  parametres: 'src/apps/trone/routes/systeme/Parametres.tsx',
  shell: 'src/apps/trone/shell/Shell.tsx',
  rdv: 'src/apps/trone/routes/clients/_shared.tsx',
  carnet: 'src/apps/trone/routes/clients/Carnet.tsx',
  serie: 'src/apps/trone/routes/clients/SerieModal.tsx',
  clientes: 'src/apps/trone/routes/clients/Customers.tsx',
  depenses: 'src/apps/trone/routes/finances/Depenses.tsx',
  sync: 'src/shared/sync.ts',
  reset: 'src/apps/trone/houseReset.ts',
};
const SOURCES = Object.fromEntries(Object.entries(FICHIERS).map(([k, f]) => [k, lis(f)]));
/** Dans `source`, après `debut`, la garde vient-elle avant le geste ? */
const avant = (source, debut, garde, geste) => {
  const i0 = source.indexOf(debut);
  if (i0 < 0) return `début introuvable : ${debut.slice(0, 50)}`;
  const g = source.indexOf(garde, i0);
  const x = source.indexOf(geste, i0);
  if (x < 0) return `geste introuvable : ${geste.slice(0, 50)}`;
  return g > i0 && g < x;
};
function litLeCablage(s) {
  const p = s.parametres;
  dit('Paramètres : ce qui efface s ouvre par le mot ET la souveraine', [true, false],
    [p.includes("const deverrouille = ceQuiEffaceSOuvre(souveraineIci ? 'souverain' : undefined, verrouOuvert(mot));"), p.includes('const deverrouille = verrouOuvert(mot);')]);
  dit('Paramètres : hors souveraine, le champ du mot ne se montre pas (la phrase le dit)', true,
    avant(p, '{!souveraineIci ? (', 'ces gestes sont réservés à un compte souverain.', 'aria-label={`Écrire ${MOT_DU_VERROU} pour montrer ce qui efface`}'));
  dit('Paramètres : la carte « réinitialiser toute la Maison » ne se rend qu à la souveraine, et son geste le redemande', [true, true],
    [avant(p, 'function FactoryResetCard() {', 'if (!souveraineIci) return null;', '<Card className="sys-section" style={{ marginTop: 18, borderColor: \'#8f3b30\' }}>'),
      avant(p, 'function FactoryResetCard() {', "if (!souveraineIci) { toast('Réinitialiser la Maison est réservé à un compte souverain.'); setStep(0); return; }", 'await factoryResetServer()')]);
  dit('Paramètres : vider les rendez-vous et annuler les encaissements restent sous le verrou', true,
    avant(p, '{deverrouille && (\n              <>', '<ResetEncaissementsCard />', '<FactoryResetCard />') === true && p.includes('<ViderRdvCard />'));
  dit('Shell : ce que la base garde se dit en bandeau', true, avant(s.shell, 'function SyncDot() {', 'useEffect(() => ecouteLesEffacementsGardes((e) => alerte(e.phrase)), []);', 'if (!s.enabled) return null;'));
  dit('Rendez-vous : la garde passe avant la question, le rembobinage et la suppression', [true, true],
    [avant(s.rdv, 'const remove = async () => {', "refusAvantDEffacer(estDirection, 'appointments', [appt], Date.now())", 'if (!await demande({'),
      avant(s.rdv, 'const remove = async () => {', 'if (refusA4) { toast(refusA4); return; }', 'rembobinerRituel(appt.id);')]);
  dit('Carnet : la garde passe avant la question et l annulation de l encaissement', [true, true],
    [avant(s.carnet, 'const deleteAppt = async (a: Appointment) => {', "refusAvantDEffacer(estDeLaDirection(moiCarnet?.role), 'appointments', [a], Date.now())", 'if (!await demande({'),
      avant(s.carnet, 'const deleteAppt = async (a: Appointment) => {', 'if (refusA4) { toast(refusA4); return; }', 'if (aEteEncaisse(a)) cancelAppointmentPayment(a);')]);
  dit('Série : la garde passe avant le laissez-passer de purge', true,
    avant(s.serie, 'const retirerLaSerie = (marque: string) => {', "refusAvantDEffacer(estDirection, 'appointments', appts.filter((a) => s.retirables.includes(a.id)), Date.now())", "autoriserLaPurge('appointments')"));
  dit('Fiche : la suppression demande d abord (l archive reste à tous)', true,
    avant(s.clientes, 'const deleteClient = async () => {', "refusAvantDEffacer(estDirection, 'clients', [client], Date.now())", 'clientsStore.set((prev) => prev.filter((c) => c.id !== client.id));'));
  dit('Fusion : la garde passe avant la question et la fusion', [true, true],
    [avant(s.clientes, 'const fusionner = async () => {', "refusAvantDEffacer(directionIci, 'clients', [paire.absorbee], Date.now())", 'const ok = await demande({'),
      avant(s.clientes, 'const fusionner = async () => {', '{ toast(REFUS_DE_LA_FUSION); return; }', 'fusionnerFiches(paire.survivant.id, paire.absorbee.id);')]);
  dit('Dépenses : supprimer, partager, réunir, retirer une caisse demandent d abord', [true, true, true, true],
    [avant(s.depenses, 'const removeExpense = async (e: Expense) => {', "refusAvantDEffacer(estDeLaDirection(monProfil?.role), 'expenses', parts, Date.now())", 'setExpenses((prev) => prev.filter((x) => !aEffacer.has(x.id)));'),
      avant(s.depenses, 'const ouvreLePartage = (e: Expense) => {', "refusAvantDEffacer(estDeLaDirection(monProfil?.role), 'expenses', partsDuMemePaiement(e), Date.now())", 'setAPartager({ base: parts[0], parts })'),
      avant(s.depenses, 'const reunirLePaiement = async (e: Expense) => {', "refusAvantDEffacer(estDeLaDirection(monProfil?.role), 'expenses', parts, Date.now())", 'remplaceLesLignes([une], parts);'),
      avant(s.depenses, 'const deleteBox = async (c: Cashbox) => {', "refusAvantDEffacer(estDeLaDirection(monProfil?.role), 'cashboxes', [c], Date.now())", 'setCashboxes((prev) => prev.filter((b) => b.id !== c.id));')]);
  dit('Synchro : la suppression demande à la base ce qu elle a effacé, et seule une suppression acceptée va au journal', [true, true],
    [s.sync.includes("await sb.from(table).delete().in('id', deletes).select('id');"), s.sync.includes('effacees = deletes.length > 0;')]);
  /* Ce que la réinitialisation vide : les tables gardées y sont, les autres le restent à l'équipe par la base (dit au rapport). */
  const wipe = (s.reset.match(/const WIPE_TABLES = \[([\s\S]*?)\];/)?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').match(/'([a-z_]+)'/g)?.map((x) => x.slice(1, -1)) ?? [];
  dit('Réinitialisation : les tables gardées qu elle vide (la base refuse désormais les autres comptes)',
    ['appointments', 'invoices', 'clients', 'families', 'expenses', 'cashboxes', 'coffre_movements', 'credit_movements', 'tips', 'subscribers', 'payments', 'cartes_cadeaux'],
    wipe.filter((t) => TABLES.includes(t)));
}

/* ══ ③ LA MIGRATION, LUE ══════════════════════════════════════════════ */
function litLaMigration(sql, fenetre) {
  const sans = sql.replace(/--[^\n]*/g, '');
  dit('0264 : la migration existe', true, !!MIGRATION && sql.length > 0);
  const bloc = sql.match(/-- ⟨tables-gardees⟩([\s\S]*?)-- ⟨\/tables-gardees⟩/)?.[1] ?? '';
  const creees = [...bloc.matchAll(/create policy effacement_par_la_direction on public\.([a-z_]+)\n {2}as restrictive for delete to anon, authenticated\n/g)].map((m) => m[1]);
  dit('0264 : seize règles restrictives, pour l effacement seul, aux visiteurs et aux comptes, dans l ordre du poste', TABLES, creees);
  dit('0264 : chaque règle est d abord retirée (rejouable)', TABLES.map(() => true),
    TABLES.map((t) => { const d = bloc.indexOf(`drop policy if exists effacement_par_la_direction on public.${t};`); const c = bloc.indexOf(`create policy effacement_par_la_direction on public.${t}\n`); return d >= 0 && d < c; }));
  dit('0264 : aucune autre règle créée, retirée ou modifiée ; aucun déclencheur, aucune table touchée', [16, 16, 0, 0, 0, 0],
    [(sans.match(/create policy /g) ?? []).length, (sans.match(/drop policy /g) ?? []).length, (sans.match(/alter policy|alter table|create trigger|drop trigger/g) ?? []).length,
      (sans.match(/create policy (?!effacement_par_la_direction )/g) ?? []).length, (sans.match(/drop policy if exists (?!effacement_par_la_direction )/g) ?? []).length,
      (sans.match(/disable row level security|no force row level security/g) ?? []).length]);
  const regle = (t) => bloc.match(new RegExp(`create policy effacement_par_la_direction on public\\.${t}\\n[^\\n]*\\n {2}using \\(([\\s\\S]*?)\\);\\n`))?.[1]?.replace(/\s+/g, ' ') ?? null;
  const seule = TABLES.filter((t) => !['clients', 'appointments', 'invoices', 'expenses'].includes(t));
  dit('0264 : douze tables à la direction seule', seule.map(() => 'public.est_direction()'), seule.map(regle));
  dit('0264 : les quatre portes, exactement', [
    "public.est_direction() or public.pose_par_moi_a_l_instant('clients', id)",
    "public.est_direction() or public.est_ma_tete(data ->> 'clientId') or (public.pose_par_moi_a_l_instant('appointments', id) and not public.rdv_a_de_l_argent(data))",
    "public.est_direction() or public.est_ma_tete(data ->> 'clientId') or (public.is_staff() and not public.piece_a_de_l_argent(data))",
    "public.est_direction() or (public.is_staff() and coalesce(data -> 'validation' ->> 'etat', '') = 'attente')",
  ], ['clients', 'appointments', 'invoices', 'expenses'].map(regle));
  const pose = sql.match(/create or replace function public\.pose_par_moi_a_l_instant[\s\S]*?\$\$;/)?.[0] ?? '';
  dit('0264 : la main se juge par la trace, son compte et son heure, en lecture privilégiée', [true, true, true, true, true],
    [pose.includes('stable security definer set search_path = public'), pose.includes("t.operation = 'pose'"), pose.includes('t.compte = auth.uid()'),
      pose.includes(`t.fait_le > now() - interval '${fenetre} minutes'`), pose.includes('auth.uid() is not null')]);
  dit('0264 : la fonction de la main ne s ouvre qu aux rôles des règles', [true, true],
    [sql.includes('revoke execute on function public.pose_par_moi_a_l_instant(text, text) from public;'), sql.includes('grant execute on function public.pose_par_moi_a_l_instant(text, text) to anon, authenticated;')]);
  dit('0264 : le juge du rendez-vous reprend celui de la pièce (0156) et lit les nombres sans erreur', [true, true],
    [/public\.piece_a_de_l_argent\(d\)\s+or \(case when \(d ->> 'paidXof'\) ~ '\^-\?\[0-9\]\+\(\\\.\[0-9\]\+\)\?\$' then/.test(sql), sql.includes('language sql immutable set search_path = public')]);
  dit('0264 : sous lock_timeout, en tête', true, sans.trim().startsWith("set local lock_timeout = '5s';"));
  dit('0264 : un banc intérieur compare toutes les règles avant et après, et lève une erreur', [true, true, true],
    [sql.includes('create temp table politiques_avant_0264 on commit drop as'), /except\s+select tablename::text, policyname::text, permissive, cmd, roles::text, qual, with_check\s+from pg_policies/.test(sql),
      /do \$banc\$[\s\S]*raise exception 'BANC 0264 : une autre règle que celle de l''effacement a changé'[\s\S]*end \$banc\$;/.test(sql)]);
  dit('0264 : une relecture de contrôle à la fin, une ligne par table gardée', true, /-- ── 4\. CONTRÔLE[\s\S]*select p\.tablename,[\s\S]*group by p\.tablename\s+order by p\.tablename;\s*$/.test(sql));
  /* « on commit drop » n'est pas un COMMIT : la table temporaire part à la fin de la transaction. */
  dit('0264 : aucun COMMIT', false, /\bcommit\b/i.test(sans.replace(/\bon\s+commit\s+drop\b/gi, '')));
}

/* ══ ④ LA MIGRATION, JOUÉE DANS PGLITE ════════════════════════════════ */
const chargePGlite = async () => {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try { const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};
const PIECE_A_DE_L_ARGENT = SQL_0156.match(/create or replace function public\.piece_a_de_l_argent[\s\S]*?\$\$;/)?.[0] ?? '';
const U = { souv: '00000000-0000-0000-0000-00000000000a', ger: '00000000-0000-0000-0000-00000000000b', m1: '00000000-0000-0000-0000-000000000001', m2: '00000000-0000-0000-0000-000000000002', cli: '00000000-0000-0000-0000-00000000000c' };
const TRACEES = ['appointments', 'clients', 'invoices', 'expenses', 'payments', 'cashboxes', 'coffre_movements', 'credit_movements', 'entrees_hors_activite', 'subscribers', 'transferts_caisse', 'cartes_cadeaux'];
const CC_DEPOT = `((id ~ '^cc-[a-z0-9]{8,32}$'::text) AND (length((data)::text) < 4000) AND ((data ->> 'statut'::text) = 'a-regler'::text) AND ((data ->> 'code'::text) IS NULL) AND ((data ->> 'transactionId'::text) IS NULL) AND ((data ->> 'payeLe'::text) IS NULL) AND ((data ->> 'creditId'::text) IS NULL) AND ((data ->> 'clientId'::text) IS NULL) AND ((((data ->> 'objet'::text) = 'geste'::text) AND ((data -> 'montantXof'::text) IS NULL)) OR (((data ->> 'objet'::text) = 'montant'::text) AND (jsonb_typeof((data -> 'montantXof'::text)) = 'number'::text) AND ((((data ->> 'montantXof'::text))::numeric >= (5000)::numeric) AND (((data ->> 'montantXof'::text))::numeric <= (500000)::numeric)))))`;
/* La maquette : les tables gardées, leurs règles TELLES QUE LA BASE SERVIE LES PORTE (pg_policies, 1er décembre 2026), les rôles, la trace. */
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  create table public.staff (user_id uuid primary key, name text, role text);
  insert into public.staff values ('${U.souv}', 'S', 'souverain'), ('${U.ger}', 'G', 'gerant'), ('${U.m1}', 'M1', 'maitre'), ('${U.m2}', 'M2', 'maitre');
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  create function public.is_souverain() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid() and role = 'souverain') $$;
  create function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')) $$;
  create function public.est_ma_tete(cible text) returns boolean language sql stable security definer set search_path = public as $$ select cible = (auth.uid())::text $$;
  create function public.est_ma_famille(f text) returns boolean language sql stable as $$ select false $$;
  create function public.piece_lisible_par_elle(d jsonb) returns boolean language sql stable as $$ select true $$;
  ${PIECE_A_DE_L_ARGENT}
  create table public.traces (id bigserial primary key, fait_le timestamptz not null default now(), table_name text, piece_id text, operation text, compte uuid);
  alter table public.traces enable row level security;
  create policy traces_lecture on public.traces for select to authenticated using (public.est_direction());
  create function public.trace_le_geste() returns trigger language plpgsql security definer set search_path = public as $$
  begin
    insert into public.traces (table_name, piece_id, operation, compte)
    values (tg_table_name, coalesce(case when tg_op <> 'DELETE' then to_jsonb(new) ->> 'id' end, to_jsonb(old) ->> 'id'),
            case tg_op when 'INSERT' then 'pose' when 'DELETE' then 'efface' else 'modifie' end, auth.uid());
    return null;
  end $$;
  ${TABLES.map((t) => `create table public.${t} (id text primary key, branch_id text, data jsonb not null default '{}', updated_at timestamptz not null default now());
  alter table public.${t} enable row level security;${TRACEES.includes(t) ? `
  create trigger trace_le_geste after insert or update or delete on public.${t} for each row execute function public.trace_le_geste();` : ''}`).join('\n  ')}
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
  grant usage, select on all sequences in schema public to anon, authenticated;
  ${['appointments', 'invoices'].map((t) => `
  create policy own_del on public.${t} for delete to authenticated using (is_staff() OR est_ma_tete((data ->> 'clientId'::text)));
  create policy own_ins on public.${t} for insert to authenticated with check (is_staff() OR est_ma_tete((data ->> 'clientId'::text)));
  create policy own_sel on public.${t} for select to authenticated using (is_staff() OR est_ma_tete((data ->> 'clientId'::text)));
  create policy own_upd on public.${t} for update to authenticated using (is_staff() OR est_ma_tete((data ->> 'clientId'::text))) with check (is_staff() OR est_ma_tete((data ->> 'clientId'::text)));`).join('')}
  create policy devis_remis_seulement on public.invoices as restrictive for select to authenticated using (is_staff() OR piece_lisible_par_elle(data));
  create policy cli_del on public.clients for delete to authenticated using (is_staff());
  create policy cli_ins on public.clients for insert to authenticated with check (is_staff() OR (id = (auth.uid())::text));
  create policy cli_sel on public.clients for select to authenticated using (is_staff() OR est_ma_tete(id));
  create policy cli_upd on public.clients for update to authenticated using (is_staff() OR (id = (auth.uid())::text)) with check (is_staff() OR (id = (auth.uid())::text));
  create policy fam_sel on public.families for select to authenticated using (is_staff() OR est_ma_famille(id));
  create policy abo_sel on public.subscribers for select to authenticated using (is_staff() OR est_ma_tete(COALESCE((data ->> 'clientId'::text), ''::text)));
  create policy abo_staff on public.subscribers for all to authenticated using (is_staff()) with check (is_staff());
  create policy cc_depot on public.cartes_cadeaux for insert to anon, authenticated with check ${CC_DEPOT};
  create policy cc_maison on public.cartes_cadeaux for all to authenticated using (is_staff()) with check (is_staff());
  create policy staff_all on public.coffre_movements for all to authenticated
    using (is_staff() AND ((COALESCE((data ->> 'origine'::text), ''::text) <> 'reserve'::text) OR is_souverain()))
    with check (is_staff() AND ((COALESCE((data ->> 'origine'::text), ''::text) <> 'reserve'::text) OR is_souverain()));
  create policy transferts_caisse_staff on public.transferts_caisse for all to authenticated using (is_staff()) with check (is_staff());
  ${['families', 'payments', 'expenses', 'cashboxes', 'credit_movements', 'emprunts', 'entrees_hors_activite', 'tips', 'avances_remboursements']
    .map((t) => `create policy staff_all on public.${t} for all to authenticated using (is_staff()) with check (is_staff());`).join('\n  ')}
`;

async function joueLaMaquette(PGlite, sql) {
  const base = new PGlite();
  await base.exec(MAQUETTE);
  const r = { erreur: null };
  if (sql !== null) {
    try { await base.exec(sql); } catch (e) { r.erreur = String(e?.message ?? e); }
    if (r.erreur) { await base.close(); return r; }
  }
  const q = async (s) => (await base.query(s)).rows;
  const commeQui = async (qui, s) => {
    await base.exec(qui === 'anon' ? `set role anon; select set_config('request.jwt.claim.sub', '', false);`
      : `set role authenticated; select set_config('request.jwt.claim.sub', '${U[qui]}', false);`);
    try { return await q(s); } catch (e) { return { erreur: String(e?.message ?? e).slice(0, 120) }; } finally { await base.exec('reset role;'); }
  };
  const pose = async (t, id, data) => base.query(`insert into public.${t} (id, branch_id, data) values ($1, 'b', $2::jsonb)`, [id, JSON.stringify(data)]);
  const efface = async (qui, t, id) => { const x = await commeQui(qui, `delete from public.${t} where id = '${id}' returning id`); return Array.isArray(x) ? x.length : x; };

  /* Les lignes d'hier, posées par la base (aucun compte). */
  const DONNEES = { invoices: { status: 'payée' }, expenses: { validation: { etat: 'validee' } }, appointments: { clientId: 'autre' } };
  for (const t of TABLES) for (const id of ['v1', 'd1']) await pose(t, id, DONNEES[t] ?? {});

  /* P1 · Un maître ne peut plus rien effacer d'hier. */
  r.P1 = {};
  for (const t of TABLES) r.P1[t] = await efface('m1', t, 'v1');
  /* P2 · La souveraine efface tout. */
  r.P2 = {};
  for (const t of TABLES) r.P2[t] = await efface('souv', t, 'd1');
  /* P3 · Lire, poser, modifier : le maître, comme avant. */
  r.P3 = {};
  for (const t of TABLES) {
    const ins = await commeQui('m1', `insert into public.${t} (id, branch_id, data) values ('n1', 'b', '{}') returning id`);
    const upd = await commeQui('m1', `update public.${t} set data = '{"x":1}' where id = 'n1' returning id`);
    const sel = await commeQui('m1', `select id from public.${t} where id = 'n1'`);
    r.P3[t] = [Array.isArray(ins) ? ins.length : ins, Array.isArray(upd) ? upd.length : upd, Array.isArray(sel) ? sel.map((x) => x.id) : sel];
  }
  /* P4 · Ce que la main vient de poser : 'n1', posé par m1 à l'instant. */
  r.P4 = {};
  for (const t of TABLES) r.P4[t] = await efface('m1', t, 'n1');
  /* P5 · Le rendez-vous posé à l'instant : payé, posé par une autre, trop vieux, juste à temps. */
  await commeQui('m1', `insert into public.appointments (id, branch_id, data) values ('p5', 'b', '{"paidXof":5000}'), ('pv', 'b', '{"payments":[{"amountXof":1000}]}'), ('p31', 'b', '{}'), ('p29', 'b', '{}')`);
  await commeQui('m2', `insert into public.appointments (id, branch_id, data) values ('p2', 'b', '{}')`);
  await base.exec(`update public.traces set fait_le = now() - interval '31 minutes' where piece_id = 'p31'; update public.traces set fait_le = now() - interval '29 minutes' where piece_id = 'p29';`);
  r.P5 = { paye: await efface('m1', 'appointments', 'p5'), verse: await efface('m1', 'appointments', 'pv'), autre: await efface('m1', 'appointments', 'p2'),
    trente_et_une: await efface('m1', 'appointments', 'p31'), vingt_neuf: await efface('m1', 'appointments', 'p29'), parSonAuteur: await efface('m2', 'appointments', 'p2') };
  /* P6 · Les pièces, les dépenses (posées hier par la base). */
  await pose('invoices', 'f0', { status: 'envoyée' });
  await pose('invoices', 'fv', { status: 'envoyée', payments: [{ amountXof: 1000 }] });
  await pose('expenses', 'e-att', { validation: { etat: 'attente' } });
  await pose('expenses', 'e-ref', { validation: { etat: 'refusee' } });
  await pose('expenses', 'e-acq', {});
  r.P6 = { factureSansArgent: await efface('m1', 'invoices', 'f0'), factureVersee: await efface('m1', 'invoices', 'fv'),
    depenseEnAttente: await efface('m1', 'expenses', 'e-att'), depenseRefusee: await efface('m1', 'expenses', 'e-ref'), depenseAcquise: await efface('m1', 'expenses', 'e-acq') };
  /* P7 · La cliente (Ma Couronne) : ses droits, à l'identique. */
  await pose('clients', U.cli, {});
  await pose('appointments', 'own', { clientId: U.cli });
  await pose('appointments', 'v2', { clientId: 'autre' });
  await pose('invoices', 'own-f', { clientId: U.cli, status: 'envoyée' });
  await pose('subscribers', 'own-s', { clientId: U.cli });
  const lit = async (s) => { const x = await commeQui('cli', s); return Array.isArray(x) ? x.map((y) => y.id) : x; };
  r.P7 = {
    voitSesRdv: await lit(`select id from public.appointments order by id`),
    voitSaFiche: await lit(`select id from public.clients order by id`),
    voitSesPieces: await lit(`select id from public.invoices order by id`),
    voitSonContrat: await lit(`select id from public.subscribers order by id`),
    poseUnRdv: await lit(`insert into public.appointments (id, branch_id, data) values ('own2', 'b', '{"clientId":"${U.cli}"}') returning id`),
    corrigeSaFiche: await lit(`update public.clients set data = '{"nom":"x"}' where id = '${U.cli}' returning id`),
    effaceSonRdv: await efface('cli', 'appointments', 'own'),
    effaceLeRdvDUneAutre: await efface('cli', 'appointments', 'v2'),
    effaceSaPiece: await efface('cli', 'invoices', 'own-f'),
    effaceSaFiche: await efface('cli', 'clients', U.cli),
    effaceSonContrat: await efface('cli', 'subscribers', 'own-s'),
  };
  /* P8 · Le visiteur : la carte cadeau se dépose, rien ne s'efface. */
  r.P8 = {
    depot: await commeQui('anon', `insert into public.cartes_cadeaux (id, data) values ('cc-abcdefgh12', '{"statut":"a-regler","objet":"geste"}')`).then((x) => (Array.isArray(x) ? 'reçue' : x)),
    efface: await efface('anon', 'cartes_cadeaux', 'cc-abcdefgh12'),
  };
  /* P9 · Le coffre : la réserve reste à la souveraine (0040), le gérant efface le reste. */
  await pose('coffre_movements', 'res', { origine: 'reserve' });
  await pose('coffre_movements', 'res2', { origine: 'reserve' });
  await pose('coffre_movements', 'nor', {});
  r.P9 = { gerantReserve: await efface('ger', 'coffre_movements', 'res'), gerantOrdinaire: await efface('ger', 'coffre_movements', 'nor'), souveraineReserve: await efface('souv', 'coffre_movements', 'res2') };
  /* P10 · Les juges de l'argent, sur les échantillons du poste. */
  r.P10 = [];
  for (const e of ECHANTILLONS) {
    const [x] = await q(`select public.piece_a_de_l_argent('${JSON.stringify(e)}'::jsonb) as p${sql !== null ? `, public.rdv_a_de_l_argent('${JSON.stringify(e)}'::jsonb) as r` : ''}`);
    r.P10.push(sql !== null ? [x.p, x.r] : [x.p]);
  }
  if (sql !== null) {
    /* P11 · Rejouée : rien ne casse, seize règles. Et la relecture finale. */
    try { await base.exec(sql); r.P11 = (await q(`select count(*)::int as n from pg_policies where policyname = 'effacement_par_la_direction' and permissive = 'RESTRICTIVE' and cmd = 'DELETE'`))[0].n; }
    catch (e) { r.P11 = String(e?.message ?? e).slice(0, 120); }
    const res = await base.exec(sql);
    r.controle = res[res.length - 1]?.rows?.length ?? 0;
    /* P12 · L'essai à blanc de la mise en ligne, joué ici : il doit dire TIENT, et tout annuler. */
    await base.exec(`${TABLES.map((t) => `update public.${t} set updated_at = now() - interval '2 days';`).join(' ')}`);
    const avantEssai = (await q(`select count(*)::int as n from public.appointments`))[0].n;
    try { await base.exec(ESSAI); r.P12 = 'sans exception'; } catch (e) { r.P12 = String(e?.message ?? e); }
    r.P12bis = (await q(`select count(*)::int as n from public.appointments`))[0].n === avantEssai;
  }
  await base.close();
  return r;
}

function jugeLaMaquette(avantR, apres, pur) {
  dit('PGlite : la maquette (règles servies) se monte, sans 0264', null, avantR.erreur);
  dit('PGlite : la migration passe, banc intérieur compris', null, apres.erreur);
  if (apres.erreur) return;
  const zero = Object.fromEntries(TABLES.map((t) => [t, 0]));
  const un = Object.fromEntries(TABLES.map((t) => [t, 1]));
  dit('PGlite AVANT : un maître effaçait tout ce qui était d hier (le trou de l audit)', un, avantR.P1);
  dit('PGlite P1 : un maître n efface plus rien d hier, sur les seize tables, sans erreur', zero, apres.P1);
  dit('PGlite P2 : la souveraine efface tout', un, apres.P2);
  dit('PGlite P3 : lire, poser, modifier restent au maître, à l identique d avant', avantR.P3, apres.P3);
  dit('PGlite P3 : … et c est bien un oui partout', Object.fromEntries(TABLES.map((t) => [t, [1, 1, ['n1']]])), apres.P3);
  dit('PGlite P4 : ce que la main vient de poser : un rendez-vous et une fiche ; une pièce sans argent ; rien d autre',
    { ...zero, clients: 1, appointments: 1, invoices: 1 }, apres.P4);
  dit('PGlite P5 : le rendez-vous de la main : payé ou versé non, posé par une autre non, à 31 min non, à 29 min oui, par son autrice oui',
    { paye: 0, verse: 0, autre: 0, trente_et_une: 0, vingt_neuf: 1, parSonAuteur: 1 }, apres.P5);
  dit('PGlite P6 : facture sans argent oui, versée non ; dépense en attente oui, refusée ou acquise non',
    { factureSansArgent: 1, factureVersee: 0, depenseEnAttente: 1, depenseRefusee: 0, depenseAcquise: 0 }, apres.P6);
  dit('PGlite P7 : la cliente garde exactement ses droits (avant = après)', avantR.P7, apres.P7);
  dit('PGlite P7 : … elle voit les siens, efface ses rendez-vous et ses pièces, jamais ceux d une autre, ni sa fiche, ni son contrat', {
    voitSesRdv: ['own'], voitSaFiche: [U.cli], voitSesPieces: ['own-f'], voitSonContrat: ['own-s'], poseUnRdv: ['own2'], corrigeSaFiche: [U.cli],
    effaceSonRdv: 1, effaceLeRdvDUneAutre: 0, effaceSaPiece: 1, effaceSaFiche: 0, effaceSonContrat: 0,
  }, apres.P7);
  dit('PGlite P8 : le visiteur dépose sa carte cadeau, n efface rien (avant = après)', [{ depot: 'reçue', efface: 0 }, avantR.P8], [apres.P8, apres.P8]);
  dit('PGlite P9 : la réserve du coffre reste à la souveraine ; le gérant efface le reste', { gerantReserve: 0, gerantOrdinaire: 1, souveraineReserve: 1 }, apres.P9);
  dit('PGlite P10 : les juges de l argent disent la même chose au poste et à la base', pur.argent, apres.P10);
  dit('PGlite P11 : rejouée, elle passe et garde seize règles', 16, apres.P11);
  dit('PGlite : la relecture finale rend une ligne par table gardée', 16, apres.controle);
  dit('PGlite P12 : l essai à blanc de la mise en ligne dit TIENT sur les seize tables, et n efface rien', ['ESSAI 0264 : TIENT (16 tables essayées sur 16). Tout est annule.', true], [apres.P12, apres.P12bis]);
}

/* ══ LES PANNES (`--prouve`) ═══════════════════════════════════════════ */
const PANNES_SYNC = [
  { nom: 'la ligne gardée ne revient pas à l écran', remplacements: [['sync.ts', '            store.set([...store.get().filter((it) => !gardees.has(it.id)), ...gardees.values()]);\n', '']] },
  { nom: 'la ligne gardée reste au journal', remplacements: [['sync.ts', '            for (let i = deletes.length - 1; i >= 0; i -= 1) if (gardees.has(deletes[i])) deletes.splice(i, 1);\n', '']] },
  { nom: 'la ligne revenue repart en « posée »', remplacements: [['sync.ts', '            for (const [id, d] of gardees) next.set(id, JSON.stringify(d));\n', '']] },
  { nom: 'le poste se tait', remplacements: [['sync.ts', '            annonceLEffacementGarde(table, ids);\n', '']] },
  { nom: 'la suppression refusée reste en file', remplacements: [['sync.ts', '            refuseeAuxDroits(ids);\n', '']] },
  { nom: 'la relecture ne garde rien', remplacements: [['sync.ts', '    for (const [id, r] of lues) gardees.set(id, r.data as T);', '    void lues;']] },
  { nom: 'pur : la fenêtre passe à une heure', remplacements: [['effacement-de-la-direction-pur.ts', 'export const FENETRE_DE_LA_MAIN_MIN = 30;', 'export const FENETRE_DE_LA_MAIN_MIN = 60;']] },
  { nom: 'pur : le maître compte pour la direction', remplacements: [['effacement-de-la-direction-pur.ts', "role === 'souverain' || role === 'gerant';", "role === 'souverain' || role === 'gerant' || role === 'maitre';"]] },
  { nom: 'pur : une table oubliée (les pourboires)', remplacements: [['effacement-de-la-direction-pur.ts', "  tips: { un: 'un pourboire', des: 'des pourboires', feminin: false },\n", '']] },
  { nom: 'pur : toute dépense validée s efface', remplacements: [['effacement-de-la-direction-pur.ts', "return !!v && v.etat === 'attente';", 'return true;']] },
  { nom: 'pur : une pièce « payée » sans versement passe pour vide', remplacements: [['effacement-de-la-direction-pur.ts', "d.status === 'payée' || versements(d)", 'versements(d)']] },
  { nom: 'pur : le gérant ouvre ce qui efface', remplacements: [['effacement-de-la-direction-pur.ts', "role === 'souverain' && motEcrit", "(role === 'souverain' || role === 'gerant') && motEcrit"]] },
  { nom: 'pur : la phrase perd sa raison', remplacements: [['effacement-de-la-direction-pur.ts', 'return `Seule la direction peut supprimer ${quoi}', 'return `Impossible de supprimer ${quoi}']] },
];
const casseLeCablage = (cle, a, b) => () => {
  if (!SOURCES[cle].includes(a)) throw new Error(`panne de câblage : texte introuvable dans ${cle} : ${a.slice(0, 80)}`);
  return { ...SOURCES, [cle]: SOURCES[cle].split(a).join(b) };
};
const PANNES_CABLAGE = [
  ['les Paramètres s ouvrent au seul mot', casseLeCablage('parametres', "const deverrouille = ceQuiEffaceSOuvre(souveraineIci ? 'souverain' : undefined, verrouOuvert(mot));", 'const deverrouille = verrouOuvert(mot);')],
  ['la carte de réinitialisation se rend à tous', casseLeCablage('parametres', '  if (!souveraineIci) return null;\n  return (\n    <Card className="sys-section" style={{ marginTop: 18, borderColor: \'#8f3b30\' }}>', '  return (\n    <Card className="sys-section" style={{ marginTop: 18, borderColor: \'#8f3b30\' }}>')],
  ['le Shell n écoute plus la base', casseLeCablage('shell', 'useEffect(() => ecouteLesEffacementsGardes((e) => alerte(e.phrase)), []);', '')],
  ['le rendez-vous ne demande plus', casseLeCablage('rdv', '    if (refusA4) { toast(refusA4); return; }\n    if (!await demande({', '    if (!await demande({')],
  ['le carnet ne demande plus', casseLeCablage('carnet', "    const refusA4 = refusAvantDEffacer(estDeLaDirection(moiCarnet?.role), 'appointments', [a], Date.now());\n", '')],
  ['la série ne demande plus', casseLeCablage('serie', "    const refusA4 = refusAvantDEffacer(estDirection, 'appointments', appts.filter((a) => s.retirables.includes(a.id)), Date.now());\n", '')],
  ['la fiche ne demande plus', casseLeCablage('clientes', "    const refusA4 = refusAvantDEffacer(estDirection, 'clients', [client], Date.now());\n", '')],
  ['la fusion ne demande plus', casseLeCablage('clientes', "    if (refusAvantDEffacer(directionIci, 'clients', [paire.absorbee], Date.now())) { toast(REFUS_DE_LA_FUSION); return; }\n", '')],
  ['la dépense ne demande plus', casseLeCablage('depenses', "    const refusA4 = refusAvantDEffacer(estDeLaDirection(monProfil?.role), 'expenses', parts, Date.now());\n    if (refusA4) { alerte(refusA4); return; }\n    const totalDuPaiement", '    const totalDuPaiement')],
  ['le partage ne demande plus', casseLeCablage('depenses', "    const refusA4 = refusAvantDEffacer(estDeLaDirection(monProfil?.role), 'expenses', partsDuMemePaiement(e), Date.now());\n", '')],
  ['la caisse ne demande plus', casseLeCablage('depenses', "    const refusA4 = refusAvantDEffacer(estDeLaDirection(monProfil?.role), 'cashboxes', [c], Date.now());\n", '')],
  ['la synchro ne demande plus ce qui est effacé', casseLeCablage('sync', ".delete().in('id', deletes).select('id');", ".delete().in('id', deletes);")],
];
const casse = (a, b) => () => {
  if (!SQL.includes(a)) throw new Error(`panne SQL : texte introuvable : ${a.slice(0, 80)}`);
  return SQL.split(a).join(b);
};
const PANNES_SQL = [
  ['une table oubliée (les pourboires)', casse('drop policy if exists effacement_par_la_direction on public.tips;\ncreate policy effacement_par_la_direction on public.tips\n  as restrictive for delete to anon, authenticated\n  using (public.est_direction());\n', '')],
  ['permissive au lieu de restrictive (dépenses)', casse('on public.expenses\n  as restrictive', 'on public.expenses\n  as permissive')],
  ['pour tout au lieu de l effacement (fiches)', casse('on public.clients\n  as restrictive for delete', 'on public.clients\n  as restrictive for all')],
  ['la pièce versée passe', casse('(public.is_staff() and not public.piece_a_de_l_argent(data))', '(public.is_staff())')],
  ['la dépense refusée passe', casse("coalesce(data -> 'validation' ->> 'etat', '') = 'attente'", "coalesce(data -> 'validation' ->> 'etat', '') <> 'validee'")],
  ['la main d une autre passe', casse('          and t.compte = auth.uid()\n', '')],
  ['la fenêtre passe à trente jours', casse("interval '30 minutes'", "interval '30 days'")],
  ['la trace se lit sans privilège', casse('language sql stable security definer set search_path = public as $$\n  select auth.uid() is not null', 'language sql stable set search_path = public as $$\n  select auth.uid() is not null')],
  ['le rendez-vous payé passe pour sa main', casse(" and not public.rdv_a_de_l_argent(data))", ')')],
  ['la cliente perd ses rendez-vous', casse("  using (public.est_direction()\n         or public.est_ma_tete(data ->> 'clientId')\n         or (public.pose_par_moi_a_l_instant('appointments', id)", "  using (public.est_direction()\n         or (public.pose_par_moi_a_l_instant('appointments', id)")],
  ['une autre règle change en passant', casse('-- ⟨/tables-gardees⟩', 'drop policy if exists cli_del on public.clients;\n-- ⟨/tables-gardees⟩')],
  ['le banc intérieur ne compare plus', casse("    raise exception 'BANC 0264 : une autre règle que celle de l''effacement a changé';", '    null;')],
  ['sans lock_timeout', casse("set local lock_timeout = '5s';", '')],
];

/* ══ LE DÉROULÉ ═════════════════════════════════════════════════════════ */
try {
  const PGlite = await chargePGlite();
  if (!prouve) {
    const seance = path.join(travail, 'seance.mjs');
    await construis(seance, null);
    const r = lance(seance);
    const pur = jugeLaRegle(r);
    jugeLaSynchro(r);
    litLeCablage(SOURCES);
    litLaMigration(SQL, pur.fenetre);
    if (PGlite) jugeLaMaquette(await joueLaMaquette(PGlite, null), await joueLaMaquette(PGlite, SQL), pur);
    else console.log('SAUTE la migration jouée dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
  } else {
    muet = true;
    let prouvees = 0;
    let total = 0;
    const note = (genre, nom, avantKo) => {
      total++;
      const cris = ko - avantKo;
      if (cris > 0) prouvees++;
      console.log(`${cris > 0 ? 'PROUVÉ    ' : 'NON PROUVÉ'} ${genre} : ${nom} (${cris} cri(s))`);
    };
    /* La séance saine, une fois : la référence de la migration lue et jouée. */
    const seance0 = path.join(travail, 'seance-0.mjs');
    await construis(seance0, null);
    const pur0 = lance(seance0).pur;
    const avantR = PGlite ? await joueLaMaquette(PGlite, null) : null;
    for (const panne of PANNES_SYNC) {
      const avantKo = ko;
      const seance = path.join(travail, `panne-${total + 1}.mjs`);
      await construis(seance, panne);
      const r = lance(seance);
      const pur = jugeLaRegle(r);
      jugeLaSynchro(r);
      litLaMigration(SQL, pur.fenetre);
      if (PGlite && panne.nom.startsWith('pur : une pièce')) jugeLaMaquette(avantR, await joueLaMaquette(PGlite, SQL), pur);
      note('synchro et règle', panne.nom, avantKo);
    }
    for (const [nom, fabrique] of PANNES_CABLAGE) {
      const avantKo = ko;
      litLeCablage(fabrique());
      note('câblage', nom, avantKo);
    }
    for (const [nom, fabrique] of PANNES_SQL) {
      const avantKo = ko;
      const sql = fabrique();
      litLaMigration(sql, pur0.fenetre);
      if (PGlite) jugeLaMaquette(avantR, await joueLaMaquette(PGlite, sql), pur0);
      note('0264', nom, avantKo);
    }
    if (!PGlite) console.log('NB : PGlite absent, les pannes de 0264 ne sont jugées que sur le texte.');
    console.log(prouvees === total ? `PROUVÉ : ${prouvees}/${total} pannes font crier le banc.` : `NON PROUVÉ : ${total - prouvees} panne(s) passent le banc.`);
    process.exit(prouvees === total ? 0 : 1);
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}

console.log(ko ? `${ko} échec(s).` : 'L effacement est à la direction : dans la base, au poste qui le dit, et à l écran qui ne commence plus ce que la base refuserait.');
process.exit(ko ? 1 : 0);
