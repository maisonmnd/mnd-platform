import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA RÉFÉRENCE D'UN CRÉDIT, ÉPROUVÉE — les Portes du paiement, vague C.
   17 décembre 2026. Une échéance de formule, une carte cadeau, un avoir à
   verser s'encaissent de nouveau par MTN noté, KkiaPay déjà reçu et le TPE
   KkiaPay : la référence est réservée au serveur, une seule fois, pour le
   PORTEUR du crédit (`reserve_la_reference_d_un_credit`, 0299), avant que la
   vente écrive ; les fonctions de 0281 deviennent ses enveloppes, inchangées
   pour qui les appelle. Ce banc vérifie, par son harnais :
   · LA RÈGLE (`src/shared/reference-d-un-credit-pur.ts`) ;
   · LES RÉSERVATIONS KKIAPAY dans les reçus proposés (`tpe-kkiapay-pur.ts`) ;
   · L'APPEL (`src/shared/reference-d-un-credit.ts`) avec un faux client, puis
     branché sur la base ;
   · LA BASE (0281 puis 0299) JOUÉE dans PGlite avec BANC_PGLITE=<dossier qui
     porte node_modules/@electric-sql/pglite> (sans lui, cette partie SAUTE,
     dite) : la garde d'empreinte, les quatre porteurs, la double réservation,
     le registre `payments`, la libération d'une orpheline, les enveloppes de
     0281 inchangées (la même série sur 0281 seule et sous 0299), l'essai à
     blanc ;
   · LE CÂBLAGE de la vente (Caisse, TraceDuMoyen, TpeDePoche, la règle des genres).
   `--prouve` plante des pannes EN MÉMOIRE (rien n'est écrit dans le dépôt :
   le bundle du harnais et le texte lu les portent) et exige que chacune
   fasse crier le banc. Les pannes `pglite` ne se voient que la base jouée.
   Lance : node scripts/verifie-la-reference-d-un-credit.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const AVEC_PGLITE = !!process.env.BANC_PGLITE;
const lis = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');

const PUR = 'src/shared/reference-d-un-credit-pur.ts';
const APPEL = 'src/shared/reference-d-un-credit.ts';
const TPE = 'src/shared/tpe-kkiapay-pur.ts';
const MIG = 'supabase/migrations/0299_la_reference_d_un_credit.sql';
const ESSAI = 'supabase/essai_0299_a_blanc.sql';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const TRACE = 'src/apps/trone/routes/vente/TraceDuMoyen.tsx';
const POCHE = 'src/apps/trone/routes/vente/TpeDePoche.tsx';
const REGLE = 'src/apps/trone/routes/vente/caisse/ce-qu-elle-prend-pur.ts';

const PANNES = [
  /* La règle */
  ['le credit de la carte n est pas `cre-<carte>`', PUR, 'versementId: idDuCredit(c) }', 'versementId: geste }'],
  ['une echeance sans contrat a un porteur', PUR, "return g.subId ? { porteur: 'contrat', porteurId: g.subId, versementId: geste } : null;", "return { porteur: 'contrat', porteurId: g.subId, versementId: geste };"],
  ['le depot oublie le genre du compte', PUR, 'porteurId: `${o.compte.type}:${o.compte.id}`', 'porteurId: o.compte.id'],
  ['le mot seul suffit a un credit', PUR, "  if (f === 'mtn') return !!t?.momo && referencePlausible(t.momo.ref) && !t.momo.refusee;", "  if (f === 'mtn') return !!t?.momo;"],
  ['une reference refusee suffit a un credit', PUR, ' && referencePlausible(t.momo.ref) && !t.momo.refusee;', ' && referencePlausible(t.momo.ref);'],
  ['hors ligne, le MTN d un credit se reserve', PUR, "    if (o.horsLigne) return { k: 'refus', message: ditLeRefusDuCredit({ ok: false, raison: 'hors-ligne' }, 'mtn') };\n", ''],
  ['hors ligne, le KkiaPay d un credit se reserve', PUR, "  if (o.horsLigne) return { k: 'refus', message: ditLeRefusDuCredit({ ok: false, raison: 'hors-ligne' }, 'kkiapay') };\n", ''],
  ['une reference refusee repart au serveur', PUR, "    if (m.refusee) return { k: 'refus',", "    if (false) return { k: 'refus',"],
  ['la reference MTN part brute', PUR, "return { k: 'reserver', fournisseur: 'mtn', ref: normaliseLaReference(m.ref),", "return { k: 'reserver', fournisseur: 'mtn', ref: String(m.ref),"],
  ['le recu choisi se dit tape', PUR, "lue: k.choisi ? 'recu' : 'tapee'", "lue: 'tapee'"],
  ['la reponse crue sur parole', PUR, '  if (d.ok === true) return', '  if (d.ok) return'],
  ['une raison inconnue passe', PUR, "  const raison = RAISONS.includes(d.raison as RaisonDuCredit) ? (d.raison as RaisonDuCredit) : 'illisible';", '  const raison = d.raison as RaisonDuCredit;'],
  ['un porteur inconnu passe', PUR, '...(PORTEURS.includes(d.porteur as Porteur) ? { porteur: d.porteur as Porteur } : {}),', '...(d.porteur ? { porteur: d.porteur as Porteur } : {}),'],
  ['« en cours » se perd', PUR, "    ...(raison === 'prise' && d.enCours === true ? { enCours: true } : {}),\n", ''],
  ['« en cours » colle a tout refus', PUR, "...(raison === 'prise' && d.enCours === true ? { enCours: true } : {})", '...(d.enCours === true ? { enCours: true } : {})'],
  ['un refus du serveur se croit reserve', PUR, "v.ok || (v.raison === 'serveur' && 'delai' in v && v.delai === true);", "v.ok || v.raison === 'serveur';"],
  ['sans reponse a temps, rien ne se rend', PUR, "v.ok || (v.raison === 'serveur' && 'delai' in v && v.delai === true);", 'v.ok;'],
  ['le refus ne dit pas l echeance', PUR, "    case 'contrat': return 'une échéance de formule';\n", ''],
  ['le refus ne dit pas la carte', PUR, "    case 'carte': return 'une carte cadeau';\n", ''],
  ['la piece nommee se perd', PUR, "return nomDeLaPiece?.(v.pieceId) ?? 'une autre pièce';", "return 'une autre pièce';"],
  ['une reservation en cours se dit encaissee', PUR, "    case 'prise': return 'enCours' in v && v.enCours", "    case 'prise': return false"],
  ['un refus du serveur ecrit quand meme', PUR, '  if (!v.ok) return { k: \'refus\', message: ditLeRefusDuCredit(v, f, nomDeLaPiece) };\n', ''],
  ['le MTN reserve reste a pointer', PUR, 'traceMomoAEcrire({ ref: t.momo.ref, reservee: true,', 'traceMomoAEcrire({ ref: t.momo.ref, reservee: false,'],
  ['le mot seul s ecrit pour un credit', PUR, 'return m && !m.aPointer ? { momo: m } : undefined;', 'return m ? { momo: m } : undefined;'],
  /* L'appel */
  ['la reference du credit part brute', APPEL, 'p_ref: referenceGardee(o.fournisseur, o.ref),', 'p_ref: o.ref,'],
  ['une reference illisible part au serveur', APPEL, "  if (!referenceLisible(o.fournisseur, o.ref)) return { ok: false, raison: 'illisible' };\n", ''],
  ['hors ligne pris pour un refus', APPEL, "      if (estHorsLigne(error)) return { ok: false, raison: 'hors-ligne' };\n", ''],
  ['la base d avant 0299 prise pour un refus', APPEL, "      if (absente(error.message ?? '')) return { ok: false, raison: 'absente' };\n", ''],
  ['sans reponse a temps, pas de delai', APPEL, "erreur: 'le serveur n’a pas répondu à temps', delai: true }", "erreur: 'le serveur n’a pas répondu à temps' }"],
  ['la maison du poste ne part pas', APPEL, 'p_branch_id: o.branchId ?? null,', 'p_branch_id: null,'],
  ['la liberation oublie le fournisseur', APPEL, '{ p_fournisseur: fournisseur, p_versement_id: versementId }', "{ p_fournisseur: 'mtn', p_versement_id: versementId }"],
  /* Les reçus KkiaPay proposés */
  ['les reservations ne comptent pas dans les recus', TPE, '  for (const r of autres) ajoute(r);\n', ''],
  ['la forme normalisee ne se reconnait pas', TPE, '    const n = normaliseLaReferenceKkiapay(r);\n    if (n) s.add(n);\n', ''],
  ['le poste garde « rcp_ »', TPE, ".replace(/^rcp_/i, '')", ''],
  ['le poste prend un point', TPE, '/^[A-Z0-9_-]{6,64}$/.test(normaliseLaReferenceKkiapay(s))', '/^[A-Z0-9_.-]{6,64}$/.test(normaliseLaReferenceKkiapay(s))'],
  /* L'essai */
  ['l essai ne porte plus la migration', ESSAI, 'revoke all on public.references_kkiapay from public, anon, authenticated;', 'revoke all on public.references_kkiapay from public, anon;'],
  ['l essai ne dit pas TIENT', ESSAI, "raise exception 'ESSAI 0299 : TIENT", "raise exception 'ESSAI 0299 : TOMBE"],
  /* La vente */
  ['la vente ne rend pas la reference d un credit', CAISSE, 'for (const [id, f] of reserveesDuCredit.current) void libereLaReferenceDuCredit(f, id);', ''],
  ['la vente oublie la reservation tenue', CAISSE, '    if (peutEtreReserveeAuCredit(v)) reserveesDuCredit.current.set(p.versementId, f);', ''],
  ['la vente quittee pendant l attente garde la reference', CAISSE, '      if (peutEtreReserveeAuCredit(v)) void libereLaReferenceDuCredit(f, p.versementId);\n', ''],
  ['l echeance s ecrit sans garder sa reference', CAISSE, "        if (!(await gardeLaReference())) return;\n        const versement: VersementDuComptoir = {", '        const versement: VersementDuComptoir = {'],
  ['la carte s ecrit sans garder sa reference', CAISSE, "        if (!(await gardeLaReference())) return;\n        /* La preuve", '        /* La preuve'],
  ['le depot s ecrit sans garder sa reference', CAISSE, "      if (!(await gardeLaReference())) return;\n      /* La preuve", '      /* La preuve'],
  ['la reference se rend apres l ecriture', CAISSE, '      const referenceEcrite = () => { if (porteurV5) reserveesDuCredit.current.delete(porteurV5.versementId); };', '      const referenceEcrite = () => {};'],
  ['l echeance perd sa preuve', CAISSE, "note: `Abonnement${traceV5 ? ` · ${traceDite(traceV5)}` : ''}`,", "note: 'Abonnement',"],
  ['la carte perd sa preuve', CAISSE, '        if (traceV5) Object.assign(o, { suite: traceDite(traceV5) });\n', ''],
  ['le depot perd la Cagnotte', CAISSE, "[genreV5.cagnotteId ? NOTE_CAGNOTTE : '', traceDite(traceV5)]", "[traceDite(traceV5)]"],
  ['le credit se contente du mot', CAISSE, '\n    && (!fournisseurDuCredit || laReferenceDuCreditSuffit(fournisseurDuCredit, traceCaisse)));', ');'],
  ['le refus ne se dit pas', CAISSE, "    if (issue.k === 'refus') { setMessageMtn(issue.message); return null; }", '    if (issue.k === \'refus\') return null;'],
  ['la tuile Carte prend le terminal d un credit', CAISSE, 'if (ch.rail && !(genreV5 && moyenRefuseParLeGenre(genre, ch.rail))) {', 'if (ch.rail) {'],
  ['la sante des moyens redevient ecrite en dur', CAISSE, 'sante: santeDesMoyens,', ''],
  ['la note de la capture se perd sur la part', CAISSE, '      ...(noteDeLaPart ? { note: noteDeLaPart } : {}),\n', ''],
  ['la note de la capture se perd sur le reste', CAISSE, '        ...(noteDuReste ? { note: noteDuReste } : {}),\n', ''],
  ['la regle remasque MTN note', REGLE, "  m.set('terminal', RAISON_SANS_TERMINAL(g));", "  m.set('terminal', RAISON_SANS_TERMINAL(g));\n  m.set('momopay', RAISON_SANS_TERMINAL(g));"],
  ['la vente propose un recu reserve', TRACE, '...(dejaDansLePaiement ?? []), ...reservees]', '...(dejaDansLePaiement ?? [])]'],
  ['le TPE de poche propose un recu reserve', POCHE, 'refsDejaPrises(pieces, reserveesKkiapay)', 'refsDejaPrises(pieces)'],
  /* La base (0299) */
  ['la garde laisse passer une fonction changee', MIG, "if v_e is null or v_e not in ('418ba32d9f6794e88916508c7e6ff655', 'cea74c2bfbf7923802ffb8c94e261985') then", 'if false then', true],
  ['la garde oublie sa propre empreinte', MIG, "'d9d78eefde7bb47c975e7e9b0cd587ad', '98eff528af14b8f22c5f8331f2c35382'", "'d9d78eefde7bb47c975e7e9b0cd587ad', '00000000000000000000000000000000'", true],
  ['la base garde « rcp_ »', MIG, "'\\s', '', 'g'), '^rcp_', '', 'i'))", "'\\s', '', 'g'), '^xx_', '', 'i'))", true],
  ['la carte a regler se dit ecrite', MIG, "not in ('', 'a-regler', 'annulee')", "not in ('')", true],
  ['la carte reglee avec un autre credit se dit ecrite', MIG, "where c.id = p_porteur_id and c.data ->> 'creditId' = p_versement_id", 'where c.id = p_porteur_id', true],
  ['le depot ne se juge pas au registre', MIG, "    when 'depot' then exists (select 1 from public.credit_movements m where m.id = p_versement_id)\n", '', true],
  ['le contrat ne se juge pas', MIG, "       where s.id = p_porteur_id and v ->> 'id' = p_versement_id)", '       where false)', true],
  ['le contrat se juge sur un autre contrat', MIG, "       where s.id = p_porteur_id and v ->> 'id' = p_versement_id)", "       where v ->> 'id' = p_versement_id)", true],
  ['le registre en ligne oublie', MIG, "    if found then\n      return jsonb_build_object('ok', false, 'raison', 'en_ligne')", "    if false then\n      return jsonb_build_object('ok', false, 'raison', 'en_ligne')", true],
  ['l autre montant du TPE de poche se dit en ligne', MIG, " and coalesce(p.data ->> 'partnerId', '') not like 'tpa-%')", ')', true],
  ['un FedaPay du meme nom compte', MIG, "       and coalesce(p.data ->> 'provider', '') = 'kkiapay'\n", '', true],
  ['le registre se compare brut', MIG, '     where public.normalise_reference_kkiapay(p.id) = v_ref', '     where p.id = v_ref', true],
  ['la cible ne se dit pas', MIG, "then jsonb_build_object('cible', v_reg.cible) else", "then '{}'::jsonb else", true],
  ['un paiement a rapprocher se reprend', MIG, "\n            or coalesce(btrim(p.data ->> 'aRapprocher'), '') <> '')", ')', true],
  ['les pieces KkiaPay oubliees', MIG, 'from public.reference_kkiapay_sur_les_pieces(v_ref, v_vers) s;', 'from public.reference_kkiapay_sur_les_pieces(v_ref, v_vers) s where false;', true],
  ['les versements « kkia- » oublies', MIG, "\n            or (coalesce(v ->> 'id', '') like 'kkia-%' and public.normalise_reference_kkiapay(substr(v ->> 'id', 6)) = p_ref))", ')', true],
  ['les reglements en ligne oublies', MIG, "       and public.normalise_reference_kkiapay(t ->> 'transactionId') = p_ref", '       and false', true],
  ['un reglement MTN compte pour KkiaPay', MIG, "       and coalesce(t ->> 'moyen', '') !~* '^mtn$'\n", '', true],
  ['le versement qui la porte se refuse', MIG, "     where coalesce(v ->> 'id', '') <> coalesce(p_sauf, '')\n       and ((v #>", '     where true\n       and ((v #>', true],
  ['qui tient ne dit pas le porteur', MIG, "    else jsonb_build_object('porteur', p_porteur, 'porteurId', p_porteur_id) end;", "    else '{}'::jsonb end;", true],
  ['une collegue libere la reservation d une autre', MIG, '(not v_serveur and v_t.cree_par is distinct from auth.uid() and not public.est_direction())', '(false)', true],
  ['la direction ne libere pas', MIG, '(not v_serveur and v_t.cree_par is distinct from auth.uid() and not public.est_direction())', '(not v_serveur and v_t.cree_par is distinct from auth.uid())', true],
  ['un credit ecrit se libere', MIG, '  if public.reference_ecrite_selon_le_porteur(v_t.porteur, v_t.porteur_id, v_t.piece_id, v_vers) then', '  if false then', true],
  ['un credit ecrit change de reference', MIG, '    if public.reference_ecrite_selon_le_porteur(v_a.porteur, v_a.porteur_id, v_a.piece_id, v_vers) then', '    if false then', true],
  ['un credit ecrit se dit en cours', MIG, '    if public.reference_ecrite_selon_le_porteur(v_t.porteur, v_t.porteur_id, v_t.piece_id, v_t.versement_id) then', '    if false then', true],
  ['une collegue change la reference d une autre', MIG, '(not v_serveur and v_a.cree_par is distinct from auth.uid() and not public.est_direction())', '(false)', true],
  ['la reprise passe d un porteur a l autre', MIG, "       and coalesce(v_t.porteur, 'piece') = v_porteur\n", '', true],
  ['la reprise passe d un compte a l autre', MIG, "       and (case when v_porteur = 'piece' then v_t.piece_id else v_t.porteur_id end) = v_pid\n", '', true],
  ['la reprise tout de suite', MIG, "\n       and v_t.cree_le <= now() - interval '15 minutes' then\n      v_reprise", ' then\n      v_reprise', true],
  ['la maison du contrat oubliee', MIG, '    select s.branch_id into v_branche from public.subscribers s where s.id = v_pid;', '    null;', true],
  ['la maison de la carte oubliee', MIG, '    select c.branch_id into v_branche from public.cartes_cadeaux c where c.id = v_pid;', '    null;', true],
  ['la maison du poste ne sert pas', MIG, "  v_branche := coalesce(nullif(v_branche, ''), nullif(btrim(coalesce(p_branch_id, '')), ''));", "  v_branche := nullif(v_branche, '');", true],
  ['le porteur ne s ecrit pas', MIG, "          v_porteur, case when v_porteur = 'piece' then null else v_pid end;", "          'piece', null;", true],
  ['KkiaPay range dans la table MTN', MIG, "    v_table := 'references_kkiapay';", "    v_table := 'references_mtn';", true],
  ['le recu touche se dit tape', MIG, "    v_lue := case when p_lue = 'recu' then 'recu' else 'tapee' end;", "    v_lue := 'tapee';", true],
  ['hors de l equipe, on reserve', MIG, "  if not v_serveur and not public.is_staff() then\n    return jsonb_build_object('ok', false, 'raison', 'equipe');\n  end if;\n", '', true],
  ['le serveur reserve sans dire qui', MIG, "    return jsonb_build_object('ok', false, 'raison', 'sans_qui');\n  end if;\n  if v_fourn = 'mtn' then", "    null;\n  end if;\n  if v_fourn = 'mtn' then", true],
  ['un autre declarant libere la reservation du serveur', MIG, '  if (v_serveur and (v_t.cree_par is not null or v_t.declare_par is distinct from v_par))', '  if (false)', true],
  ['anon appelle la reservation d un credit', MIG, 'revoke all on function public.reserve_la_reference_d_un_credit(text, text, text, text, text, text, text, text) from public, anon, authenticated;', 'revoke all on function public.reserve_la_reference_d_un_credit(text, text, text, text, text, text, text, text) from public, authenticated;', true],
  ['l equipe ecrit la table KkiaPay', MIG, 'revoke all on public.references_kkiapay from public, anon, authenticated;', 'revoke all on public.references_kkiapay from public, anon;', true],
  ['la table KkiaPay se lit hors de l equipe', MIG, "create policy equipe_lit on public.references_kkiapay for select to authenticated\n  using (public.is_staff());", "create policy equipe_lit on public.references_kkiapay for select to authenticated\n  using (true);", true],
  ['l aide « ecrite » ouverte a l equipe', MIG, 'revoke all on function public.reference_ecrite_selon_le_porteur(text, text, text, text) from public, anon, authenticated;\n', '', true],
  ['les en suspens comptent un credit ecrit', MIG, '     and not public.reference_ecrite_selon_le_porteur(r.porteur, r.porteur_id, r.piece_id, r.versement_id)\n', '', true],
  ['l enveloppe reserve pour un autre porteur', MIG, "return public.reserve_la_reference_d_un_credit('mtn', p_ref, 'piece', p_piece_id,", "return public.reserve_la_reference_d_un_credit('mtn', p_ref, 'depot', p_piece_id,", true],
  ['l enveloppe perd sa valeur par defaut', MIG, "  p_ref text, p_versement_id text, p_piece_id text, p_lue text default 'tapee', p_branch_id text default null,", "  p_ref text, p_versement_id text, p_piece_id text, p_lue text default 'capture', p_branch_id text default null,", true],
].map(([nom, fichier, cherche, remplace, pglite]) => ({ nom, fichier, cherche, remplace, pglite: !!pglite }));

const dossier = mkdtempSync(path.join(tmpdir(), 'reference-d-un-credit-'));

/* Le faux client Supabase : `reference-d-un-credit.ts` et ce qu'il importe
   prennent `./supabase` ; le harnais le pilote (`__fauxSupabase`). */
const FAUX_SUPABASE = 'export const supabase = { rpc: (...a) => globalThis.__fauxSupabase.rpc(...a), from: (...a) => globalThis.__fauxSupabase.from(...a) };';

async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-reference-d-un-credit.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    banner: {
      js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
    },
    plugins: [{
      name: 'faux-supabase-et-panne',
      setup(b) {
        b.onResolve({ filter: /^\.\/supabase$/ }, (args) => {
          const rel = path.relative(racine, args.importer).split(path.sep).join('/');
          return rel.startsWith('src/shared/') ? { path: 'faux-supabase', namespace: 'faux' } : null;
        });
        b.onLoad({ filter: /.*/, namespace: 'faux' }, () => ({ contents: FAUX_SUPABASE, loader: 'js' }));
        if (panne) {
          b.onLoad({ filter: /\.tsx?$/ }, (args) => {
            const rel = path.relative(racine, args.path).split(path.sep).join('/');
            if (rel !== panne.fichier) return null;
            return { contents: lis(rel).split(panne.cherche).join(panne.remplace), loader: args.path.endsWith('x') ? 'tsx' : 'ts' };
          });
        }
      },
    }],
  });
  const r = spawnSync(process.execPath, [sortie], {
    encoding: 'utf8', cwd: racine, timeout: 600_000,
    env: { ...process.env, BANC_RACINE: racine, ...(panne ? { BANC_PANNE: JSON.stringify({ fichier: panne.fichier, cherche: panne.cherche, remplace: panne.remplace }) } : { BANC_PANNE: '' }) },
  });
  if (!muet) process.stdout.write(r.stdout ?? '');
  if (!muet && r.stderr) process.stderr.write(r.stderr);
  /* Le harnais dit lui-même son verdict ; une sortie muette (plantage) n'est pas un vert. */
  return r.status === 0 && /La reference d un credit tient\./.test(r.stdout ?? '');
}

let code = 0;
try {
  if (!prouve) {
    const ok = await passe(null, false);
    console.log(ok ? `\nTOUT EST VERT.${AVEC_PGLITE ? '' : ' (la base jouee a SAUTE : BANC_PGLITE absent)'}` : '\nDES ECHECS.');
    if (!ok) code = 1;
  } else if (!await passe(null, true)) {
    console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1;
  } else {
    let vues = 0;
    let sautees = 0;
    for (const p of PANNES) {
      const t = lis(p.fichier);
      if (!t.includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
      if (p.pglite && !AVEC_PGLITE) { console.log(`SAUTEE  ${p.nom} (la base jouee : BANC_PGLITE)`); sautees += 1; continue; }
      const tient = await passe(p, true);
      console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
      if (tient) code = 1; else vues += 1;
    }
    console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length - sautees}${sautees ? ` (${sautees} sautee(s) sans PGlite)` : ''}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
