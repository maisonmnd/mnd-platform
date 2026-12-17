import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA GARDE DES VERSEMENTS DU SERVEUR (migration 0295), ÉPROUVÉE — les Portes
   du paiement, vague B des lots serveur, 16 décembre 2026.

   Ce banc vérifie :
   · LE TEXTE de 0295 : un déclencheur avant modification des pièces, à sa
     place (après les gardes de la cliente, avant `invoice_trace_modif` et
     l'heure), `security definer` sous `search_path = public, pg_temp`,
     retiré à l'équipe ; la règle des clés du serveur, celle du Trône
     (`estUneCleDuServeur`) ; la voie nommée, celle que 0282 ouvre ; jamais
     une erreur ; le retour arrière écrit ; l'essai à blanc qui porte le même
     bloc ; les chemins du Trône qui retirent un versement (Encaissements par
     la voie nommée, « Corriger un versement » qui garde la clé et le
     montant) ;
   · LE VRAI SQL, JOUÉ dans PGlite par le harnais
     (`verifie-la-garde-des-versements.harnais.ts`, construit par esbuild ;
     BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> ; sans
     lui, cette partie SAUTE, dite).
   `--prouve` pose des pannes EN MÉMOIRE dans la migration (et dans son
   essai, qui la porte à l'identique) et exige que chacune fasse crier le
   banc ; rien n'est écrit dans le dépôt.
   Lance : node scripts/verifie-la-garde-des-versements.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const MIG = 'supabase/migrations/0295_la_garde_des_versements.sql';
const ESSAI = 'supabase/essai_0295_a_blanc.sql';
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  if (!panne) return t;
  /* Une panne de la migration se pose aussi dans son essai (le même bloc). */
  if (rel === panne.fichier || (panne.fichier === MIG && rel === ESSAI)) return t.split(panne.cherche).join(panne.remplace);
  return t;
};
const sansCommentairesSql = (s) => s.replace(/--[^\n]*/g, '');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const bloc = (sql) => { const i = sql.indexOf('-- ⟨0295⟩\n'); const k = sql.indexOf('-- ⟨/0295⟩'); return i >= 0 && k > i ? sql.slice(i, k + '-- ⟨/0295⟩'.length) : ''; };
const fonction = (sql) => { const i = sql.indexOf('create or replace function public.garde_les_versements_du_serveur()'); const k = sql.indexOf('end $$;', i); return i < 0 ? '' : sql.slice(i, k + 7); };

/* ── LE TEXTE ─────────────────────────────────────────────────────────── */
const TEXTE = [
  ['T1 un déclencheur AVANT MODIFICATION des pièces, rejouable', (l) =>
    /drop trigger if exists garde_les_versements_du_serveur on public\.invoices;\s*create trigger garde_les_versements_du_serveur\s*before update on public\.invoices\s*for each row execute function public\.garde_les_versements_du_serveur\(\);/.test(l(MIG))],
  ['T2 security definer, search_path = public, pg_temp ; retirée à public, anon et authenticated', (l) => {
    const f = fonction(l(MIG));
    return /returns trigger\s*language plpgsql\s*security definer\s*set search_path = public, pg_temp\s*as \$\$/.test(f)
      && /revoke all on function public\.garde_les_versements_du_serveur\(\) from public, anon, authenticated;/.test(l(MIG));
  }],
  ['T3 les clés du serveur : la règle du Trône, `kkia-` ou `mtn-`, ou une clé que la trace connaît (réunie, d avant et d après)', (l) => {
    const f = fonction(l(MIG));
    const trone = sansCommentaires(l('src/shared/retire-le-versement.ts'));
    return /continue when not \(btrim\(v_cle\) ~ '\^\(kkia\|mtn\)-' or btrim\(v_cle\) = any\(v_ids_traces\)\);/.test(f)
      && /if \(\/\^\(kkia\|mtn\)-\/\.test\(c\)\) return true;/.test(trone)
      && /const c = String\(cle \?\? ''\)\.trim\(\);/.test(trone)
      && /for v_x in select x from jsonb_array_elements\(case when jsonb_typeof\(old\.data -> 'reglementsEnLigne'\) = 'array'/.test(f);
  }],
  ['T4 la voie nommée : la même chaîne que 0282 ouvre (`<pièce>:<clé>`), lue sans erreur quand elle est absente', (l) => {
    const f = fonction(l(MIG));
    return /v_retrait := coalesce\(current_setting\('mnd\.retrait_de_versement', true\), ''\);/.test(f)
      && /continue when v_retrait = new\.id \|\| ':' \|\| v_cle;/.test(f)
      && /perform set_config\('mnd\.retrait_de_versement', v_piece\.id \|\| ':' \|\| v_cle, true\);/.test(l('supabase/migrations/0282_retire_le_versement.sql'));
  }],
  ['T5 jamais une erreur : aucun raise exception, tout le travail dans un bloc qui laisse passer l écriture et le dit (warning)', (l) => {
    const f = sansCommentairesSql(fonction(l(MIG)));
    return !/raise\s+exception/i.test(f) && /exception when others then\s*raise warning 'garde_les_versements_du_serveur : la pièce % passe telle qu''elle est écrite \(% : %\)', new\.id, sqlstate, sqlerrm;\s*end;\s*return new;\s*end \$\$;$/.test(f.trim());
  }],
  ['T6 rien de ce qu elle tient ne change (versements, trace, merci, posés, retraits, notes, marque) : la garde sort aussitôt (aucun bloc ouvert)', (l) => {
    const champs = ['payments', 'reglementsEnLigne', 'tipXof', 'pourboiresPoses', 'versementsRetires', 'versementsRendus', 'versementsRetenus', 'doubleEncaissement'];
    const re = new RegExp(`if ${champs.map((c) => `\\(new\\.data -> '${c}'\\) is not distinct from \\(old\\.data -> '${c}'\\)`).join('\\s*and ')} then\\s*return new;`);
    return re.test(fonction(l(MIG)));
  }],
  ['T13 la clé de service : le rôle du jeton (request.jwt.claims, et l ancien request.jwt.claim.role), lu sans jamais lever ; l éditeur sans jeton n en est pas', (l) => {
    const f = fonction(l(MIG));
    return /begin\s*v_service := coalesce\(nullif\(current_setting\('request\.jwt\.claim\.role', true\), ''\),\s*nullif\(current_setting\('request\.jwt\.claims', true\), ''\)::jsonb ->> 'role', ''\) = 'service_role';\s*exception when others then\s*v_service := false;\s*end;/.test(f)
      && /if cardinality\(v_ids_retires\) > 0 and not v_service then/.test(f) && !/current_user/.test(sansCommentairesSql(f));
  }],
  ['T14 ce que seuls le serveur et la garde écrivent : les retraits en union, la marque et les deux notes d avant quand l écriture ne les porte pas', (l) => {
    const f = fonction(l(MIG));
    return /foreach v_champ in array array\['doubleEncaissement', 'versementsRendus', 'versementsRetenus'\] loop\s*if \(old\.data \? v_champ\) and not \(new\.data \? v_champ\) then/.test(f)
      && /if not exists \(select 1 from jsonb_array_elements\(v_retires\) y where y = v_x\) then/.test(f);
  }],
  ['T7 le retour arrière est écrit, une ligne', (l) => /--\s+drop trigger if exists garde_les_versements_du_serveur on public\.invoices;/.test(l(MIG))],
  ['T8 sa place parmi les déclencheurs des pièces du dépôt (0262 : par le nom, octet par octet)', (l) => {
    const octets = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
    const noms = new Set(['a_rien_a_ecrire', 'invoices_touch', 'z_l_heure_ne_bouge_pas']);
    for (const f of readdirSync(path.join(racine, 'supabase/migrations'))) {
      if (!f.endsWith('.sql') || f === path.basename(MIG)) continue;
      for (const m of l(`supabase/migrations/${f}`).matchAll(/create\s+trigger\s+([a-z_][a-z0-9_]*)\s+before[^;]*?\bon\s+public\.invoices\b/gi)) noms.add(m[1].toLowerCase());
    }
    const ici = 'garde_les_versements_du_serveur';
    const apres = ['a_rien_a_ecrire', 'garde_argent_cliente_biu', 'garde_de_la_piece_cliente_biud'];
    const avant = ['invoice_trace_modif', 'invoices_touch', 'z_l_heure_ne_bouge_pas'];
    return apres.every((n) => noms.has(n) && octets(n, ici) < 0) && avant.every((n) => noms.has(n) && octets(ici, n) < 0);
  }],
  ['T9 l essai à blanc porte le MÊME bloc, entre sa mesure d avant et ses cas, et finit par une exception qui annule tout ; ni commit, ni tiret long, rien que la mise en ligne refuse', (l) => {
    const e = l(ESSAI);
    const nu = sansCommentairesSql(e);
    return bloc(e) === bloc(l(MIG)) && bloc(l(MIG)).length > 3000
      && e.indexOf('do $avant$') > 0 && e.indexOf('do $avant$') < e.indexOf('-- ⟨0295⟩') && e.indexOf('do $essai$') > e.indexOf('-- ⟨/0295⟩')
      && /raise exception 'ESSAI 0295 : NE TIENT PAS : % \(avant la garde : \[%\]\)', array_to_string\(manque, ' ; '\), v_avant;\s*end \$essai\$;\s*$/.test(e)
      && !/\bcommit\b/i.test(nu) && !/—/.test(nu)
      && !/\b(drop\s+table|drop\s+schema|truncate|delete\s+from|drop\s+column)\b/i.test(nu)
      && !/\b(drop\s+table|drop\s+schema|truncate|delete\s+from|drop\s+column)\b/i.test(sansCommentairesSql(l(MIG)));
  }],
  ['T10 Encaissements : un versement du serveur se retire par la voie nommée (retire_le_versement), jamais en réécrivant la pièce', (l) => {
    const c = sansCommentaires(l('src/apps/trone/routes/finances/Encaissements.tsx'));
    /* Vague D (M2) : le refus d'un versement rangé passe avant, dans le même cas. */
    return /case 'facture': \{\s*(?:const leVersement = [^\n]*\n[^\n]*\n\s*const range = retraitRefusePourRangement\(leVersement\);\s*if \(range\) \{ toast\(range\); return; \}\s*)?const enLigne = versementDuServeur\(r\);\s*if \(enLigne\) \{ void retireEnLigne\(r, enLigne\); return; \}/.test(c)
      && /return estUneCleDuServeur\(piece, c\.paymentId\) \?/.test(c);
  }],
  ['T11 « Corriger un versement » (Factures) garde la clé et le montant : il ne change que le moyen, la caisse, la date', (l) => {
    const c = sansCommentaires(l('src/shared/caisse-du-versement.ts'));
    return /export type CorrectionDeVersement = Partial<Pick<InvoicePayment, 'method' \| 'cashbox' \| 'date'>>;/.test(c)
      && /if \(p\.id !== id\) return p;\s*const n: InvoicePayment = \{ \.\.\.p, \.\.\.c \};/.test(c)
      && /draft: corrigeLeVersement\(e\.draft, id, c\)/.test(l('src/apps/trone/routes/vente/Factures.tsx'));
  }],
  ['T12 aucun nom de cliente, aucune clé (dépôt public)', (l) => !/eyJ[A-Za-z0-9_-]{20,}|sk_live|service_role_key/i.test(l(MIG) + l(ESSAI))],
];

/* ── LES PANNES : posées en mémoire, chacune doit faire crier le banc ──── */
const P = (nom, cherche, remplace, fichier = MIG) => ({ nom, fichier, cherche, remplace });
const PANNES = [
  P('la voie nommée ignorée : un retrait de la direction revient', "      continue when v_retrait = new.id || ':' || v_cle;\n", ''),
  P('une clé connue de la trace seule n est plus du serveur', " or btrim(v_cle) = any(v_ids_traces));", ');'),
  P('MTN n est plus du serveur', "btrim(v_cle) ~ '^(kkia|mtn)-'", "btrim(v_cle) ~ '^kkia-'"),
  P('la trace ne se réunit plus', '        v_traces := v_traces || jsonb_build_array(v_x);\n        v_ids_traces := v_ids_traces || v_cle;\n        v_data := v_data || jsonb_build_object(\'reglementsEnLigne\', v_traces);\n',
    '        v_ids_traces := v_ids_traces || v_cle;\n'),
  P('le merci du versement rendu ne revient pas', '      v_cible := greatest(v_cible, least(v_tip_vieux, v_tip + v_merci_rendu));\n', ''),
  P('le merci peut doubler (pas borné par la pièce d avant)', 'least(v_tip_vieux, v_tip + v_merci_rendu)', 'v_tip + v_merci_rendu'),
  P('le plancher du merci oublié', '      v_cible := greatest(v_cible, least(v_plancher, v_tip_vieux));\n', ''),
  P('le plancher invente un merci (pas borné par la pièce d avant)', 'least(v_plancher, v_tip_vieux)', 'v_plancher'),
  P('le plancher compte les versements retirés', "       where coalesce(t ->> 'id', '') <> '' and t ->> 'id' = any(v_ids_neufs);", "       where coalesce(t ->> 'id', '') <> '';"),
  P('le statut ne suit plus l argent rendu', "        v_data := v_data || jsonb_build_object('status', 'payée');\n", ''),
  P('le retour noté deux fois au lieu de compter', "        if exists (select 1 from jsonb_array_elements(v_notes) n where n ->> 'id' = v_cle) then", '        if false then'),
  P('la note sans limite', '      if jsonb_array_length(v_notes) > 30 then', '      if jsonb_array_length(v_notes) > 3000 then'),
  P('une pièce annulée redevient payée', "    if coalesce(v_data ->> 'kind', 'facture') = 'facture'\n       and coalesce(v_data ->> 'status', '') <> 'annulée' then\n      if jsonb_array_length(v_rendus)", "    if coalesce(v_data ->> 'kind', 'facture') = 'facture'\n       then\n      if jsonb_array_length(v_rendus)"),
  P('un devis devient payé', "    if coalesce(v_data ->> 'kind', 'facture') = 'facture'\n       and coalesce(v_data ->> 'status', '') <> 'annulée' then\n      if jsonb_array_length(v_rendus)", "    if true\n       and coalesce(v_data ->> 'status', '') <> 'annulée' then\n      if jsonb_array_length(v_rendus)"),
  P('les retours ne sont pas notés', "    foreach v_champ in array array['versementsRendus', 'versementsRetenus'] loop\n      v_liste", "    foreach v_champ in array array['versementsRetenus'] loop\n      v_liste"),
  P('les retenues ne sont pas notées', "    foreach v_champ in array array['versementsRendus', 'versementsRetenus'] loop\n      v_liste", "    foreach v_champ in array array['versementsRendus'] loop\n      v_liste"),
  P('le merci seul qui change ne réveille plus la garde', "     and (new.data -> 'tipXof') is not distinct from (old.data -> 'tipXof')\n", ''),
  /* Après la contre-relecture (M1, M2, m4). */
  P('les posés seuls perdus ne réveillent plus la garde', "     and (new.data -> 'pourboiresPoses') is not distinct from (old.data -> 'pourboiresPoses')\n", ''),
  P('la marque seule perdue ne réveille plus la garde', "     and (new.data -> 'doubleEncaissement') is not distinct from (old.data -> 'doubleEncaissement') then", ' then'),
  P('la note seule perdue ne réveille plus la garde', "     and (new.data -> 'versementsRendus') is not distinct from (old.data -> 'versementsRendus')\n", ''),
  P('les retraits se perdent (pas d union)', "        v_retires := v_retires || jsonb_build_array(v_x);\n        v_n := v_n + 1;\n", ''),
  P('les retraits en doublon', "      if not exists (select 1 from jsonb_array_elements(v_retires) y where y = v_x) then", '      if true then'),
  P('la marque du double encaissement se perd à l écriture suivante', "    foreach v_champ in array array['doubleEncaissement', 'versementsRendus', 'versementsRetenus'] loop\n      if (old.data", "    foreach v_champ in array array['versementsRendus', 'versementsRetenus'] loop\n      if (old.data"),
  P('la note des retours se perd à l écriture suivante', "    foreach v_champ in array array['doubleEncaissement', 'versementsRendus', 'versementsRetenus'] loop\n      if (old.data", "    foreach v_champ in array array['doubleEncaissement', 'versementsRetenus'] loop\n      if (old.data"),
  P('une marque rangée (null) revient', "      if (old.data ? v_champ) and not (new.data ? v_champ) then", "      if (old.data ? v_champ) and jsonb_typeof(new.data -> v_champ) is distinct from 'object' and jsonb_typeof(new.data -> v_champ) is distinct from 'array' then"),
  P('le retrait ne tient plus', '    if cardinality(v_ids_retires) > 0 and not v_service then', '    if false then'),
  P('la clé de service ne repose plus un retrait', '    if cardinality(v_ids_retires) > 0 and not v_service then', '    if cardinality(v_ids_retires) > 0 then'),
  P('tout jeton passe pour la clé de service', "'role', '') = 'service_role';", "'role', '') is not null;"),
  P('le jeton de PostgREST (request.jwt.claims) ignoré', "                              nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role';", "                              null, '') = 'service_role';"),
  P('l ancien jeton (request.jwt.claim.role) ignoré', "coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),", 'coalesce(null,'),
  P('une clé encore sur la pièce d avant est retenue', "\n       and not exists (select 1 from jsonb_array_elements(v_vieux) p where btrim(coalesce(p ->> 'id', '')) = btrim(x ->> 'id'))", ''),
  P('la pièce retenue reste payée', "        v_data := v_data || jsonb_build_object('status', 'envoyée');\n", ''),
  P('la trace ramenée avec la clé retirée reste', '        if v_liste is distinct from v_traces then', '        if false then'),
  P('la trace d avant d une clé retirée part avec elle', "         where not (btrim(coalesce(z ->> 'id', '')) = any(v_ids_retires)\n                    and not (coalesce(z ->> 'id', '') = any(v_ids_traces_vieilles)));", "         where not (btrim(coalesce(z ->> 'id', '')) = any(v_ids_retires));"),
  P('le merci posé ne revient pas avec sa clé', '        v_poses := v_poses || jsonb_build_array(v_x);\n', ''),
  P('le merci posé d un versement absent revient', '        continue when v_cle = \'\' or v_cle = any(v_ids_poses) or not (v_cle = any(v_ids_neufs));', "        continue when v_cle = '' or v_cle = any(v_ids_poses);"),
  P('le merci posé d une clé du comptoir revient', "        continue when not (btrim(v_cle) ~ '^(kkia|mtn)-' or btrim(v_cle) = any(v_ids_traces));\n        v_poses", '        v_poses'),
  P('la ligne posée par l écriture doublée par celle d avant', "        continue when v_cle = '' or v_cle = any(v_ids_poses) or not", "        continue when v_cle = '' or not"),
  P('des posés illisibles réécrits', "       and coalesce(jsonb_typeof(new.data -> 'pourboiresPoses'), 'null') in ('array', 'null') then", ' then'),
  P('un versement sans identifiant compté ajouté', "     where btrim(coalesce(x ->> 'id', '')) <> '' and not (x ->> 'id' = any(v_ids_vieux));", "     where not (coalesce(x ->> 'id', '') = any(v_ids_vieux));"),
  P('le double encaissement n est plus marqué', "        v_data := v_data || jsonb_build_object('doubleEncaissement', jsonb_build_object(", "        v_data := v_data || jsonb_build_object('doubleEncaissementBanc', jsonb_build_object("),
  P('le double encaissement marqué sur une pièce qui n était pas soldée', '      if v_somme_v > 0 and v_somme_v >= v_total_v - 1\n', '      if true\n'),
  P('une marque déjà posée est écrasée', "       and jsonb_typeof(v_data -> 'doubleEncaissement') is distinct from 'object' then", '       then'),
  P('une pièce annulée marquée', "       and coalesce(v_data ->> 'status', '') <> 'annulée'\n       and jsonb_typeof", '       and jsonb_typeof'),
  P('une panne au milieu de la garde lève l écriture', "  exception when others then\n    raise warning 'garde_les_versements_du_serveur", "  exception when division_by_zero then\n    raise warning 'garde_les_versements_du_serveur"),
  P('la garde tourne avec les droits de l équipe (invoker)', 'language plpgsql\nsecurity definer\nset search_path = public, pg_temp\nas $$\ndeclare\n  v_data ', 'language plpgsql\nsecurity invoker\nset search_path = public, pg_temp\nas $$\ndeclare\n  v_data '),
  P('le comptoir aussi est gardé', "      continue when not (btrim(v_cle) ~ '^(kkia|mtn)-' or btrim(v_cle) = any(v_ids_traces));\n", ''),
  P('le déclencheur posé après la modification (il ne change plus rien)', '  before update on public.invoices\n  for each row execute function public.garde_les_versements_du_serveur();', '  after update on public.invoices\n  for each row execute function public.garde_les_versements_du_serveur();'),
  P('l essai à blanc ne dit plus ce que faisait le poste en retard', "raise exception 'ESSAI 0295 : TIENT (tout est annulé ; avant la garde, le poste en retard laissait [%])', v_avant;", "raise exception 'ESSAI 0295 : TIENT (tout est annulé ; avant la garde, le poste en retard laissait [%])', '';", ESSAI),
  P('Encaissements retire un versement du serveur en réécrivant la pièce', "if (enLigne) { void retireEnLigne(r, enLigne); return; }", 'if (enLigne) { /* plus de voie nommée */ }', 'src/apps/trone/routes/finances/Encaissements.tsx'),
  P('« Corriger un versement » change le montant', "Partial<Pick<InvoicePayment, 'method' | 'cashbox' | 'date'>>", "Partial<Pick<InvoicePayment, 'method' | 'cashbox' | 'date' | 'amountXof'>>", 'src/shared/caisse-du-versement.ts'),
  P('le Trône ne lit plus la clé sans ses blancs (la base et le Trône divergent)', "  const c = String(cle ?? '').trim();", "  const c = String(cle ?? '');", 'src/shared/retire-le-versement.ts'),
];

/* ── LE HARNAIS ───────────────────────────────────────────────────────── */
const dossier = mkdtempSync(path.join(tmpdir(), 'garde-des-versements-'));
const PGLITE = process.env.BANC_PGLITE ?? '';
const TEXTES = [MIG, ESSAI, 'supabase/migrations/0266_une_seule_porte.sql', 'supabase/migrations/0282_retire_le_versement.sql', 'supabase/migrations/0262_les_ecritures_qui_ne_changent_rien.sql'];

async function construis(panne) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-garde-des-versements.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: 'http://faux', VITE_SUPABASE_ANON_KEY: 'faux', BASE_URL: '/trone/' }) },
    plugins: [{
      name: 'sans-magasins-et-panne',
      setup(b) {
        /* Le harnais ne lit que deux règles pures du Trône (`estUneCleDuServeur`,
           `corrigeLeVersement`) : ni serveur, ni synchronisation, ni magasins
           (qui veulent un navigateur, que PGlite ne supporte pas). */
        const depuis = (a, f) => a.importer.split(path.sep).join('/').endsWith(`/src/shared/${f}`);
        b.onResolve({ filter: /^\.\/(supabase|sync)$/ }, (a) => (depuis(a, 'retire-le-versement.ts') ? { path: a.path.slice(2), namespace: 'bouchon' } : undefined));
        b.onResolve({ filter: /^\.\/finance$/ }, (a) => (depuis(a, 'caisse-du-versement.ts') ? { path: path.join(racine, 'src/shared/finance-pur.ts') } : undefined));
        b.onLoad({ filter: /.*/, namespace: 'bouchon' }, (a) => ({
          contents: a.path === 'supabase' ? 'export const supabase = {};' : 'export const appliqueCommeLeDirect = () => {}; export const repereDuDirect = () => null;',
          loader: 'ts',
        }));
        if (panne && /\.tsx?$/.test(panne.fichier)) {
          b.onLoad({ filter: /\.tsx?$/ }, (a) => {
            const rel = path.relative(racine, a.path).split(path.sep).join('/');
            if (rel !== panne.fichier) return undefined;
            return { contents: lis(rel, panne), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
          });
        }
      },
    }],
  });
  return sortie;
}

function lanceLeHarnais(bundle, panne, muet) {
  const textes = path.join(dossier, `textes-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lis(f, panne)]))));
  const r = spawnSync(process.execPath, [bundle], {
    encoding: 'utf8', timeout: 300_000,
    env: { ...process.env, GARDE_TEXTES: textes, GARDE_RACINE: racine, BANC_PGLITE: PGLITE },
  });
  if (!muet) { process.stdout.write(r.stdout ?? ''); if (r.stderr) process.stderr.write(r.stderr); }
  return r.status === 0;
}

function leTexte(panne, muet) {
  let ok = true;
  for (const [nom, juge] of TEXTE) {
    let tient = false;
    try { tient = !!juge((rel) => lis(rel, panne)); } catch { tient = false; }
    if (!muet) console.log(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ok = false;
  }
  return ok;
}

async function passe(panne, muet) {
  let ok = leTexte(panne, muet);
  /* Une panne vue par le texte suffit ; sinon le harnais doit la voir. */
  if (muet && !ok) return false;
  const bundle = await construis(panne);
  if (!lanceLeHarnais(bundle, panne, muet)) ok = false;
  return ok;
}

let code = 0;
try {
  if (!PGLITE) console.log('(BANC_PGLITE absent : la garde ne sera pas jouée, et les pannes que seul le SQL voit resteront muettes)');
  if (!prouve) {
    const ok = await passe(null, false);
    console.log(ok ? '\nTOUT EST VERT.' : '\nDES ECHECS.');
    if (!ok) code = 1;
  } else if (!await passe(null, true)) {
    console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1;
  } else {
    let vues = 0;
    for (const p of PANNES) {
      if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
      const tient = await passe(p, true);
      console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
      if (tient) code = 1; else vues += 1;
    }
    console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
