import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LE LIEN « RÉGLER » D'UNE PIÈCE, ÉPROUVÉ — les Portes du paiement, vague E,
   17 décembre 2026.
   `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> node scripts/verifie-le-lien-d-une-piece.mjs [--prouve]`
   Sans PGlite, la partie SQL saute (dite) ; le reste se vérifie quand même.

   Trois parties :
   · LES RÈGLES ET LE CÂBLAGE (`verifie-le-lien-d-une-piece.harnais.ts`), dans
     un PROCESSUS FILS dont le dossier temporaire s'efface dans un `finally` ;
   · LE TEXTE de la migration 0301 et de son essai à blanc : le même bloc,
     l'en-tête (ce qu'elle fait, ce qu'elle suppose, le retour arrière), le
     `lock_timeout`, rien que la mise en ligne refuse, aucun nom de domaine,
     aucune clé ;
   · LE VRAI SQL, dans PGlite : l'essai à blanc joué AVANT 0301 TIENT et ne
     laisse rien (pas même la table) ; 0301 passe, se rejoue, rend son
     contrôle ; l'essai rejoué APRÈS tient encore et laisse la table vide ;
     ce que lisent les fonctions (le vivant d'une pièce, un jeton d'avant)
     se retrouve.

   `--prouve` remet chaque faute UNE À UNE et exige que le banc crie : les
   fautes du code sur le bon constat (« ECHEC #<n> »), servies à esbuild au
   chargement et au banc quand il lit une source (LA FAUTE NE S'ÉCRIT JAMAIS
   DANS LE DÉPÔT : l'empreinte md5 de chaque fichier est comparée avant et
   après) ; les pannes du SQL dans la migration ET dans son essai, en mémoire. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/lien-d-une-piece-pur.ts';
const RSP = 'src/shared/regler-la-seance-pur.ts';
const TER = 'supabase/functions/terminer-et-regler/index.ts';
const REG = 'supabase/functions/regler-la-seance/index.ts';
const REL = 'supabase/functions/relances-factures/index.ts';
const FUS = 'src/shared/fusion-des-champs.ts';
const BIL = 'src/apps/revelateur/billet-du-rdv-pur.ts';
const FAC = 'src/apps/trone/routes/vente/Factures.tsx';
const ENV = 'src/apps/trone/routes/vente/envoi-de-la-piece.ts';
const APP = 'src/apps/regler/App.tsx';
const SRV = 'src/shared/regler-la-seance-serveur.ts';
const SRVL = 'src/shared/regler-la-seance.ts';

const FAUTES = [
  { n: 'A2', fichier: PUR, avant: "  if (/^https:\\/\\/(localhost|127\\.|10\\.|192\\.168\\.|0\\.)/.test(t)) return null;\n", apres: '' },
  { n: 'A1', fichier: PUR, avant: "const t = String(s ?? '').trim().replace(/\\/+$/, '').toLowerCase();", apres: "const t = String(s ?? '').trim();" },
  { n: 'A4', fichier: BIL, avant: "if (estUnJetonDeLaFin(x.jeton)) return { etat: 'a-regler', adresse: adresseDuReglementDeLaFin(x.jeton, origine) };", apres: '' },
  { n: 'A5', fichier: BIL, avant: 'return origine && a.startsWith(debut) && estUnJetonDeLaFin(a.slice(debut.length))', apres: 'return a.includes(CHEMIN_DU_REGLEMENT_DE_LA_FIN)' },
  { n: 'B2', fichier: PUR, avant: 'return ouvertes.length === 1 ? ', apres: 'return ouvertes.length >= 1 ? ' },
  { n: 'B4', fichier: PUR, avant: " || rdv.status === 'annulé') return { genre: 'piece', resteXof };", apres: ") return { genre: 'piece', resteXof };" },
  { n: 'B3', fichier: PUR, avant: ".filter((x) => x.apptId === rdv.id && (x.kind ?? 'facture') === 'facture' && x.status !== 'annulée' && resteDeLaPieceDeLaFin(x) > 0);", apres: '.filter((x) => x.apptId === rdv.id);' },
  { n: 'C1', fichier: PUR, avant: " || !parametre.endsWith(`-${totalXof}`)) return null;", apres: ') return null;' },
  { n: 'C3', fichier: PUR, avant: "    ...(tapgo ? { tapgo } : {}),\n  } as L & { jeton: string; creeLe: string };", apres: "  } as L & { jeton: string; creeLe: string };" },
  { n: 'C2', fichier: PUR, avant: '  if (garde && memeTapgo) return null;\n', apres: '' },
  { n: 'C4', fichier: PUR, avant: 'estUnJetonDeLaFin(j) && j !== x.jeton))].slice(-8);', apres: 'estUnJetonDeLaFin(j)))].slice(-8);' },
  { n: 'C5', fichier: PUR, avant: '...anciensDuLien(perdant), jp] });', apres: '...anciensDuLien(perdant)] });' },
  { n: 'C6', fichier: FUS, avant: "&& table === 'appointments' && k === 'lienDeReglement'", apres: "&& table === 'aucune' && k === 'lienDeReglement'" },
  { n: 'D2', fichier: RSP, avant: "const tapgo = t && etat === 'a-regler' && Math.round(n(t.resteXof)) === resteXof && typeof t.parametre", apres: "const tapgo = t && etat === 'a-regler' && typeof t.parametre" },
  { n: 'D1', fichier: RSP, avant: "    porte: 'piece' as const,\n", apres: '' },
  { n: 'D4', fichier: RSP, avant: "    reference: referenceDuLien(o.lien.jeton),\n", apres: "    reference: referenceDuLien(o.lien.jeton),\n    ...((o as { fraisScelles?: boolean }).fraisScelles === true ? { fraisMtnOfferts: true } : {}),\n" },
  { n: 'D5', fichier: SRV, avant: "export const saitReglerLaPiece = (v: string): boolean => v >= '2026-12-17-a';", apres: "export const saitReglerLaPiece = (v: string): boolean => v >= '2026-11-01-a';" },
  { n: 'E2', fichier: TER, avant: "if (b.action === 'lien') return await lienDUnePiece(req, b);", apres: '' },
  { n: 'E3', fichier: TER, avant: "if (!(await permis(`equipe-${uid}`, 'fin-lien', 120))) return json({ ok: false, error: 'trop' }, 429);", apres: '' },
  { n: 'E3', fichier: TER, avant: 'const tapgo = tapgoDemande && tapgoDemande.resteXof === choix.resteXof ? tapgoDemande : null;', apres: 'const tapgo = tapgoDemande;' },
  { n: 'E4', fichier: TER, avant: "  const origine = adressePubliqueDuSecret();\n", apres: "  const origine = adressePubliqueDuSecret() ?? originePublique(req.headers.get('Origin'));\n" },
  { n: 'E4', fichier: TER, avant: "adressePublique: !!adressePubliqueDuSecret() } });", apres: "adressePublique: true } });" },
  { n: 'E5', fichier: REG, avant: "    if (lienDUnePiece) return await lireLaPiece(lienDUnePiece, noteLOuverture, choix, veille);\n", apres: '' },
  { n: 'E5', fichier: REG, avant: "  } else if (l.genre === 'lien') {", apres: "  } else if (l.genre === 'aucun') {" },
  { n: 'E6', fichier: REG, avant: "pieceId: lien.cible,\n      status: 'success', at: new Date().toISOString(),\n    },\n  });\n  if (insErr) {\n    if (insErr.code !== '23505') throw new Error(insErr.message);\n    const { data: inscrit } = await admin.from('payments').select('data').eq('id', t.id).maybeSingle();\n    if (!references.has(String(inscrit?.data?.partnerId ?? ''))) return { ok: false, erreur: 'transaction_deja_utilisee', status: 409 };\n", apres: "pieceId: lien.cible,\n      status: 'success', at: new Date().toISOString(),\n    },\n  });\n  if (insErr) {\n    if (insErr.code !== '23505') throw new Error(insErr.message);\n    const { data: inscrit } = await admin.from('payments').select('data').eq('id', t.id).maybeSingle();\n" },
  { n: 'E7', fichier: REL, avant: "if (reglerPossible && e.forme === 'seule' && !e.membres && !e.subId) {", apres: 'if (reglerPossible) {' },
  { n: 'E7', fichier: REL, avant: "if (!jetonDuLien && !tapgoOuvert) { saute('sans-lien'); return false; }", apres: '' },
  { n: 'E8', fichier: FAC, avant: 'const parLaPiece = saitReglerLaPiece(versionDeRegler);', apres: 'const parLaPiece = false;' },
  { n: 'E8', fichier: ENV, avant: "      const choix = leLienDUnePiece({\n        piece: p.piece, piecesDuRdv: invoicesStore.get().filter((i) => i.apptId === p.piece.apptId), rdv,\n        contrat: estUnePieceDeContrat(p.piece, subscribersStore.get()),\n      });", apres: "      const choix = { genre: 'rdv' as const, rdvId: p.piece.apptId };" },
  /* La contre-relecture du 18 décembre : G1, M1 à M6, les mineurs. */
  { n: 'B6', fichier: PUR, avant: "  if (o.contrat === true || String(p.subId ?? '').trim() !== '') return { genre: 'aucun', raison: 'formule' };\n", apres: '' },
  { n: 'B6', fichier: PUR, avant: "  if (o.contrat === true || String(p.subId ?? '').trim() !== '') return", apres: "  if (o.contrat === true) return" },
  { n: 'B7', fichier: PUR, avant: "  if (typeof o.devise === 'string' && o.devise.trim() !== '' && o.devise.trim().toUpperCase() !== 'XOF') return { genre: 'aucun', raison: 'devise' };\n", apres: '' },
  { n: 'B7', fichier: PUR, avant: "o.devise.trim().toUpperCase() !== 'XOF') return { genre: 'aucun', raison: 'devise' };", apres: "o.devise.trim() !== 'XOF') return { genre: 'aucun', raison: 'devise' };" },
  { n: 'B8', fichier: PUR, avant: "abonnees.some((s) => !!s && s.invoiceId === piece.id);", apres: 'false;' },
  { n: 'E3', fichier: TER, avant: "const [contrat, devise] = piece ? await Promise.all([unContratPorteLaPiece(pieceId), laDeviseDeLaBranche(brancheDeLaPiece)]) : [false, 'XOF'];", apres: "const [contrat, devise] = [false, 'XOF'];" },
  { n: 'E3', fichier: TER, avant: "const brancheDeLaPiece = String(pl?.branch_id || piece?.branchId || '');", apres: "const brancheDeLaPiece = String(pl?.branch_id ?? piece?.branchId ?? '');" },
  { n: 'E6b', fichier: REG, avant: "  if (await unContratPorteLaPiece(pieceLigne)) {", apres: "  if (false && await unContratPorteLaPiece(pieceLigne)) {" },
  { n: 'E6b', fichier: REG, avant: "  const honore = await suisLeRdvDeLaPiece(pieceLigne, { ...v, amountXof: verse }, quand);", apres: '  const honore = false;' },
  { n: 'E6b', fichier: REG, avant: ".in('data->>partnerId', lesReferencesDuLien(lien)).limit(20);", apres: ".eq('data->>partnerId', referenceDuLien(lien.jeton)).limit(20);" },
  { n: 'E6b', fichier: REG, avant: "  const reference = referenceDemandee ?? referenceDuLien(estUnJeton(lien.demande ?? '') ? String(lien.demande) : lien.jeton);", apres: '  const reference = referenceDuLien(lien.jeton);' },
  { n: 'E6b', fichier: REG, avant: '  const branche = lien.branch_id || pieceLigne?.branch_id || null;', apres: '  const branche = lien.branch_id ?? pieceLigne?.branch_id ?? null;' },
  { n: 'E7b', fichier: REL, avant: 'if (vivantes.length === 1 && lesPieces.has(vivantes[0].id))', apres: 'if (vivantes.length >= 1 && lesPieces.has(vivantes[0].id))' },
  { n: 'E7b', fichier: REL, avant: "const f = lesPieces.get(nommee || (pieceDeLaReference.get(String(l.data?.partnerId ?? '')) ?? ''));", apres: "const f = lesPieces.get(pieceDeLaReference.get(String(l.data?.partnerId ?? '')) ?? '');" },
  { n: 'E7b', fichier: REL, avant: "      if ((facturesDuRdv.get(String(f.apptId ?? '')) ?? []).some((s) => s.id !== f.id && (s.payments ?? []).some(posee))) continue;\n", apres: '' },
  { n: 'E8', fichier: FAC, avant: 'await demandeLeLienDUnePiece(selected.id, tapgoDuLien ?? null)', apres: 'await demandeLeLienDUnePiece(selected.id)' },
  { n: 'E8', fichier: FAC, avant: '          contrat: estUnePieceDeContrat(selected, subscribersStore.get()),\n', apres: '' },
  { n: 'E8', fichier: ENV, avant: '        contrat: estUnePieceDeContrat(p.piece, subscribersStore.get()),\n', apres: '' },
  { n: 'E8', fichier: FAC, avant: 'poseLeLienDeReglement(choix.rdvId, tapgoDuLien)', apres: 'poseLeLienDeReglement(choix.rdvId)' },
  { n: 'E8b', fichier: ENV, avant: "if (s && (s.etat === 'reglee' || s.etat === 'annulee')) {", apres: "if (s && s.etat === 'pas-une-facture') {" },
  { n: 'E8b', fichier: ENV, avant: 'if (!jeton && !horsDuLien && p.piece.apptId && saitRegler(version)) {', apres: 'if (!jeton && p.piece.apptId && saitRegler(version)) {' },
  { n: 'E8b', fichier: FAC, avant: "resteDit: s.resteXof ?? reste", apres: 'resteDit: reste' },
  { n: 'E8c', fichier: SRVL, avant: 'const reponse = await Promise.race([appel, tropTard]);', apres: 'const reponse = await appel;' },
  { n: 'E8c', fichier: SRVL, avant: " || r.etat === 'formule' || r.etat === 'devise') return { etat: r.etat };", apres: ') return { etat: r.etat };' },
  { n: 'E10b', fichier: APP, avant: "(ecran.k === 'page' && !railsFermes && !mtnOccupe && retourFp === null\n", apres: "(true\n" },
  { n: 'E10b', fichier: APP, avant: ': railsFermes ? <p className="rg-doux rg-petit rg-centre">{railsFermesDit}</p> : null)}', apres: ': null)}' },
  { n: 'E10', fichier: APP, avant: "const simple = !!p.sansPiece || !!p.tetes || p.porte === 'piece';", apres: 'const simple = !!p.sansPiece || !!p.tetes;' },
  { n: 'E10', fichier: APP, avant: "const etape = auTpe() || ecran.page.porte ? 'merci'", apres: "const etape = auTpe() ? 'merci'" },
  { n: 'E13', fichier: TER, avant: "  if (/^https:\\/\\/(localhost|127\\.|10\\.|192\\.168\\.|0\\.)/.test(t)) return null;\n", apres: '' },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, location: { href: '', hash: '', origin: '' }, setTimeout: () => 0 };
globalThis.document = { body: { dataset: {}, appendChild() {} }, addEventListener() {}, createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [] };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

async function banc(faute) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-lien-d-une-piece-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-le-lien-d-une-piece.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      plugins: faute ? [{
        name: 'la-faute-remise',
        setup(b) {
          b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
            const rel = path.relative(racine, args.path).split(path.sep).join('/');
            if (rel !== faute.fichier) return undefined;
            const contents = readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n').split(faute.avant).join(faute.apres);
            return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
          });
        },
      }] : [],
      define: {
        'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }),
        __FAUTE__: JSON.stringify(faute ?? null),
      },
      banner: { js: BANNIERE },
    });
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { status: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/* ── LE TEXTE DE 0301 ET LE VRAI SQL ──────────────────────────────────── */
const lis = (f) => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
let n = 0; let ko = 0;
const dit = (nom, attendu, obtenu) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const MIG = lis('supabase/migrations/0301_les_liens_de_reglement.sql');
const ESSAI = lis('supabase/essai_0301_a_blanc.sql');
const bloc = (sql) => { const i = sql.indexOf('-- ⟨0301⟩\n'); const k = sql.indexOf('-- ⟨/0301⟩'); return i >= 0 && k > i ? sql.slice(i, k + '-- ⟨/0301⟩'.length) : ''; };

async function leTexte() {
  /* Le retour arrière ne supprime JAMAIS la table (contre-relecture du 18 décembre, M4) : elle seule relie un
     jeton à sa pièce. Ni en commentaire, ni ailleurs dans le fichier. */
  dit('0301 : l en-tete dit ce qu elle fait, ce qu elle suppose (relu au catalogue), ses droits, et son retour arriere (jamais supprimer la table)',
    [true, true, true, true, false],
    [/0301 · LES LIENS DE RÈGLEMENT/.test(MIG), /CE QUE LA BASE PORTE DÉJÀ \(relu au catalogue/.test(MIG), /DROITS : la clé de service seule écrit/.test(MIG),
      /RETOUR ARRIÈRE : JAMAIS SUPPRIMER LA TABLE[\s\S]*la requête de docs\/REPRENDRE\.md/.test(MIG), /drop table/i.test(MIG + ESSAI)]);
  dit('0301 : lock_timeout avant le bloc ; tout est rejouable (if not exists, drop … if exists)',
    [true, 3, 2],
    [MIG.indexOf("set local lock_timeout = '5s';") > 0 && MIG.indexOf("set local lock_timeout = '5s';") < MIG.indexOf('-- ⟨0301⟩'),
      (bloc(MIG).match(/if not exists/g) ?? []).length, (bloc(MIG).match(/drop (trigger|policy) if exists/g) ?? []).length]);
  dit('0301 : son essai a blanc porte le MEME bloc, le rejoue, et finit par une exception qui annule tout ; aucun commit',
    [true, true, true, false],
    [bloc(ESSAI) === bloc(MIG) && bloc(MIG).length > 1500, ESSAI.indexOf('-- ── REJOUÉE') > ESSAI.indexOf('-- ⟨/0301⟩'),
      /raise exception 'ESSAI 0301 : TIENT \(tout est annulé\)';\s*end if;\s*raise exception 'ESSAI 0301 : NE TIENT PAS : %', array_to_string\(manque, ' ; '\);\s*end \$essai\$;\s*$/.test(ESSAI), /\bcommit\b/i.test(nuDuSql(ESSAI))]);
  dit('0301 et son essai : rien que la mise en ligne refuse (ni drop table, ni truncate, ni delete from, ni drop column, hors commentaire)', [false, false, false, false],
    [/drop table/i.test(nuDuSql(MIG + ESSAI)), /truncate/i.test(nuDuSql(MIG + ESSAI)), /delete from/i.test(nuDuSql(MIG + ESSAI)), /drop column/i.test(nuDuSql(MIG + ESSAI))]);
  dit('0301 : aucun nom de domaine, aucune cle (depot public) ; aucun numero de migration dans un nom de fonction', [false, false, false],
    [/https?:\/\/|\.com\b|\.bj\b/i.test(MIG + ESSAI), /eyJ[A-Za-z0-9_-]{20,}|sk_live|service_role_key/i.test(MIG + ESSAI), /function public\.[a-z_]*0301/i.test(MIG + ESSAI)]);
  dit('0301 : la table fermee (RLS, rien a anon ni a l equipe en ecriture), lue par l equipe seule, ecrite par la cle de service',
    [true, true, true, true],
    [bloc(MIG).includes('alter table public.liens_de_reglement enable row level security;'), bloc(MIG).includes('revoke all on public.liens_de_reglement from public, anon, authenticated;'),
      bloc(MIG).includes('grant select on public.liens_de_reglement to authenticated;') && bloc(MIG).includes('grant all on public.liens_de_reglement to service_role;'),
      /for select to authenticated using \(public\.is_staff\(\)\);/.test(bloc(MIG))]);
}
const nuDuSql = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ');

const chargePGlite = async () => {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try { const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};

/* La maquette : ce que la base porte et que 0301 appelle (lu au catalogue) :
   les rôles, `auth.uid()`, `staff`, `is_staff()` (0001), `touch_updated_at()` (0001). */
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid $$;
  create table public.staff (user_id uuid primary key, role text, created_at timestamptz default now());
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  create or replace function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on all functions in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  insert into public.staff (user_id, role) values ('11111111-1111-4111-8111-111111111111', 'souverain');`;

async function leSql(PGlite, mig, essai, ditOuPas) {
  const d = ditOuPas ?? dit;
  let crie = false;
  const attends = (nom, a, o) => { if (JSON.stringify(a) !== JSON.stringify(o)) crie = true; d(nom, a, o); };
  const nouvelleBase = async (dabord = '') => { const base = new PGlite(); await base.exec(MAQUETTE); if (dabord) await base.exec(dabord); return base; };
  const joueLEssai = async (dabord) => {
    const base = await nouvelleBase(dabord);
    let message = '(aucun verdict)';
    try { await base.exec(essai); } catch (e) { message = String(e?.message ?? e); }
    const table = (await base.query("select to_regclass('public.liens_de_reglement') is not null as t")).rows[0].t;
    const lignes = table ? (await base.query('select count(*)::int as n from public.liens_de_reglement')).rows[0].n : 0;
    await base.close();
    return { message, table, lignes };
  };
  const avant = await joueLEssai('');
  if (process.env.BANC_DIT) console.log(`[avant] ${avant.message}`);
  attends('essai 0301 joue AVANT la migration : TIENT, et ne laisse rien, pas meme la table', ['ESSAI 0301 : TIENT (tout est annulé)', false, 0], [avant.message, avant.table, avant.lignes]);
  const base = await nouvelleBase();
  let erreur = null;
  let controle = null;
  try {
    /* Envoyée d'un seul tenant, comme la mise en ligne : son contrôle est le dernier résultat. */
    await base.exec(mig);
    const r = await base.exec(mig);
    controle = r[r.length - 1]?.rows?.[0] ?? null;
  } catch (e) { erreur = String(e?.message ?? e); }
  attends('0301 passe, se rejoue sans erreur, et rend son controle (table posee, RLS, anon ne lit pas, l equipe n ecrit pas, le serveur ecrit, une regle, trois index, le declencheur, 5 s)',
    [null, { table_posee: true, rls: true, anon_lit: false, equipe_ecrit: false, service_ecrit: true, regles: 1, index: 3, declencheur: true, lock_timeout: '5s' }],
    [erreur, controle && { ...controle, regles: Number(controle.regles), index: Number(controle.index) }]);
  if (!erreur) {
    /* Ce que les fonctions lisent : le vivant d'une pièce, un jeton d'avant. */
    await base.exec(`insert into public.liens_de_reglement (jeton, porte, cible, anciens) values ('abcdefghjkmnpq', 'piece', 'f-1', array['23456789abcdef']);
      update public.liens_de_reglement set remplace_par = 'k7m2p9q4x8z3wa' where jeton = 'abcdefghjkmnpq';
      insert into public.liens_de_reglement (jeton, porte, cible, anciens) values ('k7m2p9q4x8z3wa', 'piece', 'f-1', array['abcdefghjkmnpq', '23456789abcdef']);`);
    const vivant = (await base.query("select jeton from public.liens_de_reglement where porte = 'piece' and cible = 'f-1' and remplace_par is null")).rows.map((x) => x.jeton);
    const parAncien = (await base.query("select jeton from public.liens_de_reglement where porte = 'piece' and remplace_par is null and anciens @> array['23456789abcdef']")).rows.map((x) => x.jeton);
    attends('ce que les fonctions lisent : le vivant d une piece, et un jeton d avant qui mene a lui seul', [['k7m2p9q4x8z3wa'], ['k7m2p9q4x8z3wa']], [vivant, parAncien]);
  }
  await base.close();
  const apres = await joueLEssai(mig);
  attends('essai 0301 rejoue APRES la migration : il tient encore, la table reste vide', ['ESSAI 0301 : TIENT (tout est annulé)', true, 0], [apres.message, apres.table, apres.lignes]);
  return crie;
}

const PANNES_SQL = [
  ['deux liens vivants pour la meme piece (l index unique oublie)', "create unique index if not exists liens_de_reglement_un_vivant\n  on public.liens_de_reglement (porte, cible) where remplace_par is null;", "create index if not exists liens_de_reglement_un_vivant\n  on public.liens_de_reglement (porte, cible) where remplace_par is null;"],
  ['un jeton illisible entre (un « o » permis)', "check (jeton ~ '^[23456789abcdefghjkmnpqrstuvwxyz]{14}$')", "check (jeton ~ '^[0-9a-z]{14}$')"],
  ['une porte inconnue entre', "check (porte in ('piece', 'point'))", "check (porte <> '')"],
  ['la porte « point » refusee', "check (porte in ('piece', 'point'))", "check (porte in ('piece'))"],
  ['un montant negatif entre', 'check (montant_xof is null or montant_xof >= 0)', 'check (montant_xof is null or montant_xof >= -100)'],
  ['l equipe ecrit les liens', 'grant select on public.liens_de_reglement to authenticated;', 'grant select, insert on public.liens_de_reglement to authenticated;'],
  ['tout compte lit les liens (la regle ouverte)', 'for select to authenticated using (public.is_staff());', 'for select to authenticated using (true);'],
  ['la RLS eteinte', 'alter table public.liens_de_reglement enable row level security;', 'alter table public.liens_de_reglement disable row level security;'],
  ['l heure ne suit pas l ecriture (pas de declencheur)', "create trigger liens_de_reglement_touch\n  before update on public.liens_de_reglement\n  for each row execute function public.touch_updated_at();\n", ''],
  ['anon lit les liens', 'revoke all on public.liens_de_reglement from public, anon, authenticated;', 'revoke all on public.liens_de_reglement from public, authenticated; grant select on public.liens_de_reglement to anon;'],
];

if (!prouve) {
  const r = await banc(null);
  process.stdout.write(r.sortie);
  const harnaisEnEchec = (r.status ?? 1) !== 0;
  await leTexte();
  const PGlite = await chargePGlite();
  if (!PGlite) console.log('SAUTE la partie SQL : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
  else await leSql(PGlite, MIG, ESSAI);
  console.log(ko ? `\n${ko} echec(s) sur ${n} (texte et SQL).` : `\nTexte et SQL : tout tient (${n} controles).`);
  /* Le verdict APRES PGlite (18 décembre) : sa fermeture (emscripten) remet process.exitCode à zéro, et un harnais en échec sortait vert. */
  if (harnaisEnEchec) console.log('Le harnais est en echec (voir plus haut).');
  process.exitCode = harnaisEnEchec || ko ? 1 : 0;
} else {
  let tiennent = 0;
  let total = 0;
  for (const f of FAUTES) {
    total++;
    const texte = readFileSync(path.join(racine, f.fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(f.avant).length - 1;
    const avant = md5(f.fichier);
    let verdict;
    try {
      if (fois !== 1) {
        verdict = `LA FAUTE NE SE POSE PLUS (${fois} occurrence(s) du texte)`;
      } else {
        const r = await banc(f);
        const ligne = r.sortie.split(/\r?\n/).find((l) => l.startsWith(`ECHEC #${f.n} `));
        verdict = r.status !== 0 && ligne ? `crie (${ligne.slice(0, 110)})` : `NE CRIE PAS (statut ${r.status})`;
      }
    } finally {
      if (md5(f.fichier) !== avant) verdict = `LE FICHIER A CHANGE PENDANT LA PREUVE (${verdict})`;
    }
    const ok = verdict.startsWith('crie');
    if (ok) tiennent++;
    console.log(`${ok ? 'OK   ' : 'ECHEC'} faute #${f.n} ${f.avant.slice(0, 60).replace(/[^\x20-\x7e]/g, '?')} : ${verdict}`);
  }
  const PGlite = await chargePGlite();
  if (!PGlite) {
    console.log('SAUTE les pannes du SQL : PGlite absent');
  } else {
    for (const [nom, a, b] of PANNES_SQL) {
      total++;
      const fois = MIG.split(a).length - 1;
      const foisEssai = ESSAI.split(a).length - 1;
      let crie = false;
      /* L'essai porte le bloc, puis le rejoue en partie (REJOUÉE) : la panne s'y pose partout où son texte paraît. */
      if (fois !== 1 || foisEssai < 1) {
        console.log(`ECHEC panne SQL « ${nom} » : LA PANNE NE SE POSE PLUS (${fois}/${foisEssai})`);
        continue;
      }
      try { crie = await leSql(PGlite, MIG.split(a).join(b), ESSAI.split(a).join(b), () => {}); } catch { crie = true; }
      if (crie) tiennent++;
      console.log(`${crie ? 'OK   ' : 'ECHEC'} panne SQL « ${nom} » : ${crie ? 'crie' : 'NE CRIE PAS'}`);
    }
  }
  console.log(`${tiennent}/${total} fautes font crier le banc.`);
  process.exitCode = tiennent !== total ? 1 : 0;
}
