import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* « ELLE L'A DÉJÀ ENVOYÉ », ÉPROUVÉ — les Portes du paiement, L12 (P3, D1).
   2 décembre 2026. Au comptoir, le MTN reçu sur le téléphone de la Maison
   puis noté à la main demande sa référence MTN (lue sur la capture, ou
   tapée) ; une référence déjà prise est refusée par le SERVEUR
   (`reserve_la_reference_mtn`, migration 0281) ; sans référence, un mot
   suffit et la ligne attend le pointage du soir. MoMo Privé ne s'offre plus.
   Ce banc vérifie, par son harnais :
   · LA RÈGLE (`src/shared/reference-mtn-pur.ts`) : la référence normalisée,
     le mot, la famille « momo » tirée du geste (jamais du texte du moyen),
     le pré-contrôle sur les pièces, la trace à écrire, la réponse du serveur ;
   · MOMO PRIVÉ (`caisses-des-caissiers-pur.ts`) : il ne s'offre plus, ses
     anciens versements restent lisibles ;
   · L'APPEL (`src/shared/reference-mtn.ts`) avec un faux client, puis
     branché sur la base ;
   · LA BASE (0281) JOUÉE dans PGlite avec BANC_PGLITE=<dossier qui porte
     node_modules/@electric-sql/pglite> (sans lui, cette partie SAUTE, dite),
     l'essai à blanc compris.
   `--prouve` plante des pannes EN MÉMOIRE (rien n'est écrit dans le dépôt :
   le bundle du harnais et le texte du SQL les portent) et exige que chacune
   fasse crier le banc. Les pannes `pglite` ne se voient que la base jouée.
   Lance : node scripts/verifie-elle-l-a-deja-envoye.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const AVEC_PGLITE = !!process.env.BANC_PGLITE;
const lis = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');

const PUR = 'src/shared/reference-mtn-pur.ts';
const APPEL = 'src/shared/reference-mtn.ts';
const CAISSES = 'src/shared/caisses-des-caissiers-pur.ts';
const TRACE = 'src/shared/trace-du-moyen-pur.ts';
const MIG = 'supabase/migrations/0281_les_references_mtn.sql';
/* Vague C (17 décembre 2026) : 0299 fait de 0281 des enveloppes ; la même série la rejoue par-dessus. */
const MIG_C = 'supabase/migrations/0299_la_reference_d_un_credit.sql';

const PANNES = [
  /* La règle */
  ['la normalisation garde les tirets', PUR, ".replace(/[^A-Za-z0-9]/g, '').toUpperCase();", ".replace(/\\s/g, '').toUpperCase();"],
  ['la normalisation garde la casse', PUR, ".replace(/[^A-Za-z0-9]/g, '').toUpperCase();", ".replace(/[^A-Za-z0-9]/g, '');"],
  ['une reference sans chiffre passe', PUR, ' && /[0-9]/.test(r);', ';'],
  ['un mot de deux lettres suffit', PUR, 'export const MOT_LETTRES_MIN = 3;', 'export const MOT_LETTRES_MIN = 2;'],
  ['la famille se tire du texte du moyen', PUR, "  if (exigeLaTraceMomo(g)) return 'momo';", "  if (exigeLaTraceMomo(g) || /mtn|momo/i.test(g.methode ?? '')) return 'momo';"],
  ['la tuile « MTN Collection » exige une reference', PUR, "  if (String(moyen ?? '').trim() === MOYEN_DU_SERVEUR) return false;\n", ''],
  ['le rail MoMoPay en secours n exige rien', PUR, "  if (!g.aLaMain && g.rail === 'momopay') return true;\n", ''],
  ['un autre rail a la main garde l exigence du secours', PUR, "  if (!g.aLaMain && g.rail === 'momopay') return true;", "  if (g.rail === 'momopay') return true;"],
  ['le pre-controle prend un morceau pour la reference', PUR, 'if (referencesDeLaNote(v.note).includes(r))', 'if (referencesDeLaNote(v.note).some((x) => x.startsWith(r) || r.startsWith(x)))'],
  ['le pre-controle oublie la trace d un MTN note', PUR, "      if (v.trace?.momo?.ref && normaliseLaReference(v.trace.momo.ref) === r) return { ...base, ...(v.id ? { versementId: v.id } : {}), ou: 'trace' };\n", ''],
  ['le pre-controle oublie les reglements par MTN', PUR, "      if (normaliseLaReference(t.transactionId) === r) return", "      if (false) return"],
  ['le pre-controle prend le reglement d un autre moyen', PUR, "      if (!/^mtn$/i.test(String(t.moyen ?? '')) && !t.referenceMtn) continue;\n", ''],
  ['le versement qu on ecrit se refuse lui-meme', PUR, '      if (o.sauf && v.id === o.sauf) continue;\n', ''],
  ['la note de capture garde ce qui suit « · »', PUR, "  const queue = m[1].split(' · ')[0];", '  const queue = m[1];'],
  ['une reference refusee prouve', PUR, '  if (ref && o.reservee && !o.refusee) return', '  if (ref && o.reservee) return'],
  ['une reference non reservee prouve', PUR, '  if (ref && o.reservee && !o.refusee) return', '  if (ref && !o.refusee) return'],
  ['une reference refusee se perd avec le mot', PUR, '  return { ...(ref ? { ref } : {}), lue: o.lue, mot, aPointer: true,', '  return { ...(ref && !o.refusee ? { ref } : {}), lue: o.lue, mot, aPointer: true,'],
  ['une reference refusee ne se marque pas', PUR, ', ...(ref && o.refusee ? { refusee: o.refusee } : {}) };', ' };'],
  ['une reference refusee suffit seule', PUR, '  if (!t.aPointer) return !t.refusee && referencePlausible(t.ref);', '  if (!t.aPointer) return referencePlausible(t.ref);'],
  ['la reponse du serveur crue sur parole', PUR, '  if (d.ok === true) {', '  if (d.ok) {'],
  ['une raison inconnue passe', PUR, "  const raison = RAISONS.includes(d.raison as RaisonDuRefus) ? (d.raison as RaisonDuRefus) : 'illisible';", '  const raison = d.raison as RaisonDuRefus;'],
  ['« en cours » se perd', PUR, "    ...(raison === 'prise' && d.enCours === true ? { enCours: true } : {}),\n", ''],
  ['la reprise se perd', PUR, "...(typeof d.reprisDe === 'string' && d.reprisDe ? { reprisDe: d.reprisDe } : {})", ''],
  ['une reservation en cours se dit encaissee', PUR, "    case 'prise': return o.enCours", "    case 'prise': return false"],
  /* Le pointage du soir (L14) */
  ['le pointage croit le drapeau', PUR, "  return o.reservees.get(v.id) === ref ? 'prouvee' : 'non-reservee';", "  return 'prouvee';"],
  ['le pointage croit le drapeau sans lecture', PUR, "  if (!o.reservees) return 'a-verifier';", "  if (!o.reservees) return 'prouvee';"],
  ['le pointage oublie les MTN sans trace', PUR, "  if (!m) return 'sans-trace';", '  if (!m) return null;'],
  ['le pointage oublie une reference refusee', PUR, "  if (m.refusee) return 'refusee';\n", ''],
  ['le pointage garde ce qui est pointe', PUR, "  if (m?.pointeLe) return 'pointee';\n", ''],
  ['le pointage prend tout moyen', PUR, "  if (!estUnCompteMtnDeLaMaison(String(v.method ?? ''))) return null;\n", ''],
  ['le pointage prend MTN Collection', PUR, "String(v.method ?? '').trim() === MOYEN_DU_SERVEUR || String(v.cashbox ?? '').trim() === MOYEN_DU_SERVEUR\n", 'false\n'],
  ['le pointage prend la caisse MTN Collection', PUR, " || String(v.cashbox ?? '').trim() === MOYEN_DU_SERVEUR\n", '\n'],
  ['le pointage prend les versements mtn-', PUR, "  || /^mtn-/.test(String(v.id ?? '')) || (!!v.id && duServeur.has(v.id) && !v.trace?.momo);", '  || (!!v.id && duServeur.has(v.id) && !v.trace?.momo);'],
  ['le pointage prend les reglements en ligne', PUR, " || (!!v.id && duServeur.has(v.id) && !v.trace?.momo);", ';'],
  /* Lot 3b des demandes de l'équipe : un MTN de l'équipe passé par la porte, au mot, se pointe. */
  ['le MTN de l equipe passe par la porte echappe au pointage', PUR, ' && duServeur.has(v.id) && !v.trace?.momo);', ' && duServeur.has(v.id));'],
  ['attendLePointage revient au drapeau', PUR, "  return e !== null && e !== 'pointee' && e !== 'prouvee';", '  return !!v.trace?.momo?.aPointer;'],
  ['le pointage oublie le jour', PUR, '      if (o.du && jour < o.du) continue;\n', ''],
  ['le pointage oublie la maison', PUR, '    if (o.branchId && p.branchId && p.branchId !== o.branchId) continue;\n    const duServeur', '    const duServeur'],
  /* L'appel */
  ['hors ligne pris pour un refus', APPEL, "      if (estHorsLigne(error)) return { ok: false, raison: 'hors-ligne' };\n", ''],
  ['la base d avant 0281 prise pour un refus', APPEL, "      if (absente(error.message ?? '')) return { ok: false, raison: 'absente' };\n", ''],
  ['la reference part brute', APPEL, 'p_ref: normaliseLaReference(o.ref),', 'p_ref: o.ref,'],
  ['une reference illisible part au serveur', APPEL, "  if (!referencePlausible(o.ref)) return { ok: false, raison: 'illisible' };\n", ''],
  ['le navigateur hors ligne appelle quand meme', APPEL, "  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, raison: 'hors-ligne' };\n", ''],
  ['une lecture en echec prise pour aucune reservation', APPEL, '      if (error || !Array.isArray(data)) return null;\n      for (const r of data', '      if (error || !Array.isArray(data)) return out;\n      for (const r of data'],
  ['les reservations lues d un seul tenant', APPEL, "in('versement_id', ids.slice(i, i + PAR_PAQUET))", "in('versement_id', ids)"],
  ['les reservations en suspens sans delai', APPEL, 'lesReferencesEnSuspens(minutes = 15)', 'lesReferencesEnSuspens(minutes = 0)'],
  /* Les deux comptes MTN de la Maison (3 décembre 2026) : MoMo Privé reste offert, et sa note exige aussi la référence. */
  ['MoMo Prive ne s offre plus', CAISSES, "  if (!out.some((m) => familleDuMoyen(m) === 'momoPrive')) {", '  if (false) {'],
  ['KkiaPay tombe en fin de liste', CAISSES, "    const i = out.findIndex((m) => familleDuMoyen(m) === 'momoPrive');\n    out.splice(i >= 0 ? i + 1 : out.length, 0, MOYEN_KKIAPAY);",
    "    out.splice(out.length, 0, MOYEN_KKIAPAY);"],
  ['MoMo Prive perd sa caisse', CAISSES, "if (mobile && /prive|perso/.test(m)) return 'momoPrive';", "if (mobile && /prive|perso/.test(m)) return 'momo';"],
  ['un MTN note sur le compte perso n exige plus sa reference', PUR, "  return f === 'momo' || f === 'momoPrive';", "  return f === 'momo';"],
  ['le serveur reserve sans dire qui', MIG, "  if v_serveur and v_par is null then\n    return jsonb_build_object('ok', false, 'raison', 'sans_qui');\n  end if;\n  if not public.reference_mtn_plausible", "  if not public.reference_mtn_plausible", true],
  ['un autre declarant libere la reservation du serveur', MIG, "  if (v_serveur and (v_tient.cree_par is not null or v_tient.declare_par is distinct from v_par))\n     or (not v_serveur", "  if (false)\n     or (not v_serveur", true],
  ['la trace MTN ne se dit pas', TRACE, '  if (t.momo) {', '  if (false) {'],
  /* La base */
  ['la base garde les tirets', MIG, "regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')", "regexp_replace(coalesce(p, ''), '[^A-Za-z0-9-]', '', 'g')", true],
  ['la base accepte une reference sans chiffre', MIG, "  select char_length(public.normalise_reference_mtn(p)) between 6 and 40\n     and public.normalise_reference_mtn(p) ~ '[0-9]';", '  select char_length(public.normalise_reference_mtn(p)) between 6 and 40;', true],
  ['la base lit une note qui n est pas une capture', MIG, "'(?i)^\\s*Capture lue · réf\\. (.+)$'", "'(?i)réf\\. (.+)$'", true],
  ['la reservation ouverte a tous', MIG, "  if not v_serveur and not public.is_staff() then\n    return jsonb_build_object('ok', false, 'raison', 'equipe');\n  end if;\n  if v_serveur and v_par is null then", '  if v_serveur and v_par is null then', true],
  ['la transaction MTN comparee brute', MIG, '     and public.normalise_reference_mtn(c.transaction_mtn) = v_ref', '     and c.transaction_mtn = v_ref', true],
  ['le reglement par MTN oublie', MIG, "  if found then\n    return jsonb_build_object('ok', false, 'raison', 'collecte')", "  if false then\n    return jsonb_build_object('ok', false, 'raison', 'collecte')", true],
  ['une reference prise par un autre se rend', MIG, '    if v_tient.versement_id = v_vers then\n      return jsonb_build_object(\'ok\', true, \'deja\', true', '    if true then\n      return jsonb_build_object(\'ok\', true, \'deja\', true', true],
  ['le rejeu du meme versement est refuse', MIG, "    if v_tient.versement_id = v_vers then\n      return jsonb_build_object('ok', true, 'deja', true, 'ref', v_ref);\n    end if;\n    if public.versement_mtn_ecrit(v_tient.piece_id, v_tient.versement_id) then",
    '    if public.versement_mtn_ecrit(v_tient.piece_id, v_tient.versement_id) then', true],
  /* La revue du 3 décembre : la garde de libérer, la réservation restée en route. */
  ['une collegue change la reference d une autre', MIG, '       or (not v_serveur and v_avant.cree_par is distinct from auth.uid() and not public.est_direction()) then', '       or (false) then', true],
  ['la direction ne change pas la reference d une autre', MIG, '       or (not v_serveur and v_avant.cree_par is distinct from auth.uid() and not public.est_direction()) then', '       or (not v_serveur and v_avant.cree_par is distinct from auth.uid()) then', true],
  ['la reservation en route se reprend tout de suite', MIG, "\n       and v_tient.cree_le <= now() - interval '15 minutes' then", ' then', true],
  ['une autre reprend la reservation en route', MIG, '    if ((not v_serveur and v_tient.cree_par = auth.uid())', '    if ((not v_serveur)', true],
  ['la reservation en route se reprend sur une autre piece', MIG, '       and v_tient.piece_id = v_piece\n', '', true],
  ['un versement ecrit se reprend', MIG, '    if public.versement_mtn_ecrit(v_tient.piece_id, v_tient.versement_id) then', '    if false then', true],
  ['la reservation en route se dit encaissee', MIG, "'versementId', v_tient.versement_id, 'enCours', true)", "'versementId', v_tient.versement_id)", true],
  ['la reservation reprise reste a l ancien versement', MIG, '    delete from public.references_mtn where ref_normalisee = v_ref and versement_id = v_reprise;\n', '', true],
  ['la reprise ne se dit pas', MIG, "\n    || case when v_reprise is not null then jsonb_build_object('reprisDe', v_reprise) else '{}'::jsonb end;", ';', true],
  ['les en suspens comptent les versements ecrits', MIG, '\n     and not public.versement_mtn_ecrit(r.piece_id, r.versement_id)', '', true],
  ['les en suspens ouverts hors de l equipe', MIG, '   where public.is_staff()\n     and r.cree_le', '   where true\n     and r.cree_le', true],
  ['les en suspens oublient le delai', MIG, '     and r.cree_le <= now() - make_interval(mins => greatest(coalesce(p_minutes, 15), 0))\n', '', true],
  ['anon lit les en suspens', MIG, 'revoke all on function public.references_mtn_en_suspens(integer) from public, anon, authenticated;', 'revoke all on function public.references_mtn_en_suspens(integer) from public, authenticated;', true],
  ['la base ne lit pas les pieces', MIG, '  select s.piece_id, s.versement_id into v_sur from public.reference_mtn_sur_les_pieces(v_ref, v_vers) s;\n  if found then', '  select s.piece_id, s.versement_id into v_sur from public.reference_mtn_sur_les_pieces(v_ref, v_vers) s;\n  if false then', true],
  ['le tri des versements oublie les notes de capture', MIG, "     and (v #> '{trace,momo,ref}' is not null or coalesce(v ->> 'note', '') ilike '%capture lue%')", "     and (v #> '{trace,momo,ref}' is not null)", true],
  ['le tri des versements oublie les traces MTN', MIG, "     and (v #> '{trace,momo,ref}' is not null or coalesce(v ->> 'note', '') ilike '%capture lue%')", "     and (coalesce(v ->> 'note', '') ilike '%capture lue%')", true],
  ['la base refuse au versement sa propre reference', MIG, "   where coalesce(v ->> 'id', '') <> coalesce(p_sauf, '')\n", '   where true\n', true],
  ['un versement non ecrit garde deux references', MIG, '    delete from public.references_mtn where ref_normalisee = v_avant.ref_normalisee;\n', '', true],
  ['un versement ecrit change de reference', MIG, '    if public.versement_mtn_ecrit(v_avant.piece_id, v_vers) then', '    if false then', true],
  ['une collegue libere la reservation d une autre', MIG, '     or (not v_serveur and v_tient.cree_par is distinct from auth.uid() and not public.est_direction()) then', '     or (false) then', true],
  ['la reference d un versement ecrit se libere', MIG, '  if public.versement_mtn_ecrit(v_tient.piece_id, v_vers) then', '  if false then', true],
  ['l equipe ecrit la table', MIG, 'revoke all on public.references_mtn from public, anon, authenticated;', 'revoke all on public.references_mtn from public, anon;', true],
  ['la table se lit hors de l equipe', MIG, "create policy equipe_lit on public.references_mtn for select to authenticated\n  using (public.is_staff());", "create policy equipe_lit on public.references_mtn for select to authenticated\n  using (true);", true],
  ['anon appelle la reservation', MIG, 'revoke all on function public.reserve_la_reference_mtn(text, text, text, text, text, text) from public, anon, authenticated;', 'revoke all on function public.reserve_la_reference_mtn(text, text, text, text, text, text) from public, authenticated;', true],
  ['l aide de la piece ouverte a l equipe', MIG, 'revoke all on function public.versement_mtn_ecrit(text, text) from public, anon, authenticated;\n', '', true],
  ['la migration ne se rejoue pas', MIG, 'create table if not exists public.references_mtn (', 'create table public.references_mtn (', true],
  /* Vague C : les enveloppes de 0299 rendent les mêmes réponses que 0281 (la seconde passe). */
  ['[C] l enveloppe oublie qui a declare', MIG_C, "p_lue, p_branch_id, p_par);\nend $$;", "p_lue, p_branch_id, null);\nend $$;", true],
  ['[C] l enveloppe pose la piece hors de piece_id', MIG_C, "using v_ref, v_vers, case when v_porteur = 'piece' then v_pid end, v_branche,", 'using v_ref, v_vers, null, v_branche,', true],
  ['[C] l enveloppe libere un versement ecrit', MIG_C, "  if public.reference_ecrite_selon_le_porteur(v_t.porteur, v_t.porteur_id, v_t.piece_id, v_vers) then", '  if false then', true],
  ['[C] l enveloppe reprend sur une autre piece', MIG_C, "       and (case when v_porteur = 'piece' then v_t.piece_id else v_t.porteur_id end) = v_pid\n", '', true],
  ['[C] l enveloppe compte les versements ecrits en suspens', MIG_C, '     and not public.reference_ecrite_selon_le_porteur(r.porteur, r.porteur_id, r.piece_id, r.versement_id)\n', '', true],
  ['[C] la piece ecrite ne se juge plus sur la piece', MIG_C, "    when 'piece' then public.versement_mtn_ecrit(coalesce(p_piece_id, p_porteur_id), p_versement_id)", "    when 'piece' then false", true],
  ['la maison de la reservation oubliee', MIG, "  v_branche := coalesce(nullif(v_branche, ''), nullif(btrim(coalesce(p_branch_id, '')), ''));", "  v_branche := nullif(v_branche, '');", true],
].map(([nom, fichier, cherche, remplace, pglite]) => ({ nom, fichier, cherche, remplace, pglite: !!pglite }));

const dossier = mkdtempSync(path.join(tmpdir(), 'elle-l-a-deja-envoye-'));

/* Le faux client Supabase : `reference-mtn.ts` et `appels-en-attente.ts`
   importent `./supabase` ; le harnais le pilote (`__fauxSupabase`). */
const FAUX_SUPABASE = 'export const supabase = { rpc: (...a) => globalThis.__fauxSupabase.rpc(...a), from: (...a) => globalThis.__fauxSupabase.from(...a) };';

async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-elle-l-a-deja-envoye.harnais.ts')],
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
    encoding: 'utf8', cwd: racine,
    env: { ...process.env, BANC_RACINE: racine, ...(panne ? { BANC_PANNE: JSON.stringify({ fichier: panne.fichier, cherche: panne.cherche, remplace: panne.remplace }) } : { BANC_PANNE: '' }) },
  });
  if (!muet) process.stdout.write(r.stdout ?? '');
  if (!muet && r.stderr) process.stderr.write(r.stderr);
  /* Le harnais dit lui-même son verdict ; une sortie muette (plantage) n'est pas un vert. */
  return r.status === 0 && /« Elle l a déjà envoyé » tient\./.test(r.stdout ?? '');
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
      if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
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
