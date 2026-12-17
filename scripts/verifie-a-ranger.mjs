import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ecartsDesCopies as ecartsDeARanger } from './a-ranger-copie-serveur.mjs';
import { ecartsDesCopies as ecartsDeLaCollecte } from './collecte-copie-serveur.mjs';

/* À RANGER CE SOIR, ÉPROUVÉ — Portes du paiement, vague D, 17 décembre 2026
   (migration 0300, fonctions a-ranger et collecte-mtn 2026-12-17-a, la carte
   de La journée, L14 resserré, le pourboire supprimé).

   Ce banc vérifie :
   · LE TEXTE : la migration (en-tête, verrou, fonctions du serveur seul, la
     clé dérivée, la part consommée dans la même transaction, la critique #6,
     la règle de l'équipe), son essai (le même bloc) ; la fonction a-ranger
     (le rôle lu en base, `poser` toujours en équipe, `trancher` à la
     direction, jamais un numéro) ; collecte-mtn (l'action `rapprochee` de la
     direction, la lecture du jour) ; les copies ; le Trône (la carte dans La
     journée, qui ne touche pas la clôture ; la vente qui dit « rapprochée » ;
     le relevé ; le pourboire supprimé) ;
   · LES RÈGLES ET LE VRAI SQL, par le harnais (`verifie-a-ranger.harnais.ts`,
     construit par esbuild ; BANC_PGLITE pour la partie PGlite, sinon elle
     SAUTE, dite).
   APRÈS LA CONTRE-RELECTURE (17 décembre 2026) : la garde d'empreinte et
   range_au_registre qui ne recrée pas une part rangée (G2), la pièce trouvée
   par le serveur et la patience de la vente (G1), M1, M2 (meme_piece, la
   pièce relue, « Retirer » refusé), M3, M4, M5 (rendu, avoir, l'excédent
   MTN), la question 1, m1, m2, m4, m6, m7.
   `--prouve` pose des pannes EN MÉMOIRE (migration et essai ensemble, ou un
   fichier du Trône dans le regroupement) et exige que chacune fasse crier le
   banc ; rien n'est écrit dans le dépôt. Le texte ET le harnais passent pour
   chaque panne, et le banc dit lequel l'a vue (m9).
   Lance : node scripts/verifie-a-ranger.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const MIG = 'supabase/migrations/0300_le_soir_range.sql';
const ESSAI = 'supabase/essai_0300_a_blanc.sql';
const FN = 'supabase/functions/a-ranger/index.ts';
const MTN = 'supabase/functions/collecte-mtn/index.ts';
const PUR = 'src/shared/a-ranger-pur.ts';
const CARTE = 'src/apps/trone/routes/finances/ARangerCeSoir.tsx';
const JOURNEE = 'src/apps/trone/routes/finances/LaJournee.tsx';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const ENC = 'src/apps/trone/routes/finances/Encaissements.tsx';
const REVENU = 'src/apps/trone/routes/finances/RevenuDuJour.tsx';
const COLLECTE_TRONE = 'src/apps/trone/routes/finances/collecte-mtn.ts';

/* L'empreinte d'une fonction : le md5 de son corps (entre `as $$` et `$$;`),
   retours chariot ôtés, comme `md5(replace(prosrc, chr(13), ''))` en base. */
const empreinte = (sql, nom) => {
  const t = sql.replace(/\r/g, '');
  const i = t.indexOf(`create or replace function public.${nom}(`);
  if (i < 0) return '';
  const a = t.indexOf('as $$', i) + 'as $$'.length;
  return createHash('md5').update(t.slice(a, t.indexOf('$$;', a))).digest('hex');
};
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  if (!panne) return t;
  if (rel === panne.fichier || (panne.fichier === MIG && rel === ESSAI)) {
    const u = t.split(panne.cherche).join(panne.remplace);
    if (!panne.reempreinte) return u;
    /* L'empreinte suit le corps fautif : la garde le laisse passer, seul le comportement le voit. */
    return u.split(EMPREINTE_0300).join(empreinte(rel === ESSAI ? lis(MIG, panne) : u, 'range_au_registre'));
  }
  return t;
};
const sansCommentairesSql = (s) => s.replace(/--[^\n]*/g, '');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const bloc = (sql) => { const i = sql.indexOf('-- ⟨0300⟩\n'); const k = sql.indexOf('-- ⟨/0300⟩'); return i >= 0 && k > i ? sql.slice(i, k + '-- ⟨/0300⟩'.length) : ''; };
const fonctionSql = (sql, nom) => { const i = sql.indexOf(`create or replace function public.${nom}(`); const k = sql.indexOf('end $$;', i); return i < 0 ? '' : sql.slice(i, k + 7); };
const fonctionTs = (src, nom) => { const i = src.indexOf(`async function ${nom}(`); const k = src.indexOf('\n}\n', i); return i < 0 ? '' : src.slice(i, k + 2); };

/* ── LE TEXTE ─────────────────────────────────────────────────────────── */
const EMPREINTE_0300 = '53be3eb48e1342399cc61292c18cb708';
const QUATRE = ['range_sur_sa_piece(text, text, text, jsonb)', 'marque_pas_a_elle(text, text, jsonb, text)', 'tranche_la_part(text, text, jsonb, jsonb)', 'tranche_l_excedent_mtn(text, jsonb, jsonb)'];
const PORTE_DU_SERVEUR = /if not public\.porte_du_serveur\(\) then\s*return jsonb_build_object\('ok', false, 'raison', 'reserve_au_serveur'\);/;
const TEXTE = [
  ['T1 l en-tête de 0300 dit ce qu elle fait, ce qu elle suppose, son retour arrière', (l) =>
    /CE QUE FAIT CE FICHIER/.test(l(MIG)) && /CE QU'ELLE SUPPOSE/.test(l(MIG)) && /RETOUR ARRIÈRE/.test(l(MIG))
      && /drop function if exists public\.range_sur_sa_piece\(text, text, text, jsonb\);/.test(l(MIG))
      && /drop function if exists public\.tranche_la_part\(text, text, jsonb, jsonb\);/.test(l(MIG))
      && /drop function if exists public\.tranche_l_excedent_mtn\(text, jsonb, jsonb\);/.test(l(MIG))],
  ['T2 un verrou court ; la garde d empreinte AVANT range_au_registre (0266 ou 0300, rien d autre) ; aucune autre fonction existante remplacée', (l) => {
    const m = l(MIG);
    return /^set local lock_timeout = '5s';$/m.test(m)
      && /do \$garde\$[\s\S]*md5\(replace\(prosrc, chr\(13\), ''\)\)[\s\S]*to_regprocedure\('public\.range_au_registre\(text, text, numeric, text, jsonb\)'\)[\s\S]*v_empreinte is null or v_empreinte not in \('b03f87b7aa08a38c2522bde46c4fec09', '[0-9a-f]{32}'\) then\s*raise exception[\s\S]*end \$garde\$;/.test(m)
      && m.indexOf('do $garde$') < m.indexOf('create or replace function public.range_au_registre(')
      && !/create or replace function public\.(verse_sur_la_piece|partage_a_la_piece|reste_de_la_piece|garde_les_versements_du_serveur)\(/.test(m);
  }],
  ['T2b les deux empreintes de la garde sont celles des textes (0266, et le corps que pose 0300)', (l) => {
    const m = l(MIG);
    const lue = (/not in \('([0-9a-f]{32})', '([0-9a-f]{32})'\)/.exec(m) ?? []).slice(1);
    return lue[0] === empreinte(l('supabase/migrations/0266_une_seule_porte.sql'), 'range_au_registre') && lue[1] === empreinte(m, 'range_au_registre');
  }],
  ['T3 les quatre fonctions neuves : security definer, search_path, au serveur seul (retirées à public, anon, authenticated) ; range_au_registre garde sa porte', (l) =>
    QUATRE.every((f) => {
      const nom = f.slice(0, f.indexOf('('));
      return /security definer\s*set search_path = public, pg_temp\s*set lock_timeout = '5s'/.test(fonctionSql(l(MIG), nom))
        && l(MIG).includes(`revoke all on function public.${f} from public, anon, authenticated;`)
        && l(MIG).includes(`grant execute on function public.${f} to service_role;`)
        && PORTE_DU_SERVEUR.test(fonctionSql(l(MIG), nom));
    }) && PORTE_DU_SERVEUR.test(fonctionSql(l(MIG), 'range_au_registre'))],
  ['T4 la clé dérivée, et la part consommée DANS la même transaction (une erreur annule tout)', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return f.includes("v_cle := 'kkia-' || v_reg || '-' || v_piece_id;")
      && /public\.range_au_registre\(v_reg, v_cle_in, 0::numeric, null, null\)/.test(f)
      && /exception when sqlstate 'MNRAN' then/.test(f);
  }],
  ['T4b M2 : la clé dérivée n est jamais l entrée même (meme_piece), ne sert qu une fois, et la pièce est RELUE après la porte', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return /if v_cle_in = v_cle then\s*return jsonb_build_object\('ok', false, 'raison', 'meme_piece'\);/.test(f)
      && f.includes("where e.key = v_cle or (jsonb_typeof(e.value) = 'object' and e.value ->> 'cle' = v_cle)) then")
      && /where i\.id = v_piece_id and jsonb_typeof\(x\) = 'object' and x ->> 'id' = v_cle\) then\s*raise exception using errcode = 'MNRAN', message = 'versement_non_pose';/.test(f)
      && f.indexOf("message = 'versement_non_pose'") > f.indexOf('v_range := public.range_au_registre(v_reg, v_cle_in, 0::numeric, null, null);');
  }],
  ['T5 la critique #6 : la pièce ou son rendez-vous qui porte déjà la transaction refuse ; l exception étroite de la question 1', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return /'porte_deja_la_transaction'/.test(f)
      && f.includes("v_propre := v_direction and coalesce(nullif(btrim(coalesce(v_entree ->> 'pieceId', '')), '') = v_piece_id, false);")
      && f.includes("and not (v_propre and coalesce(x ->> 'id', '') = v_cle_in)");
  }],
  ['T6 la règle de l équipe en base : trop-perçu ET déjà réglée (M1), pas à elle, cliente inconnue, autre cliente, reste dépassé', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return ["'pourquoi', 'trop_percu'", "'pourquoi', 'pas_a_elle'", "'pourquoi', 'cliente_inconnue'", "'autre_cliente'", "'depasse_le_reste'"].every((x) => f.includes(x))
      && f.includes("if v_raison in ('trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee') then");
  }],
  ['T7 la ligne rangée perd sa cible et garde sa trace ; la trace du versement ne dit pas « reçu parti » (m1)', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return f.includes("set data = (v_ld - 'partnerId' - 'pasAElle' - 'rangeDe')") && f.includes("'partnerId', ''") && f.includes("'rangee', true") && f.includes("'rangeDe'")
      && f.includes("'trace', jsonb_build_object('transactionId', v_reg, 'payeLe', v_payele, 'rangeDe', v_marque),") && !/recuLe/.test(sansCommentairesSql(f));
  }],
  ['T7b G2 : sous le verrou, range_au_registre ne recrée pas une clé que le soir a rangée', (l) => {
    const f = fonctionSql(l(MIG), 'range_au_registre');
    return /if v_xof > 0 and not \(v_de \? p_cle\)\s*and jsonb_typeof\(v_ligne\.data -> 'rangeDe'\) = 'object' and \(v_ligne\.data -> 'rangeDe'\) \? p_cle then\s*return jsonb_build_object\('ok', true, 'deja', true, 'rangee', true/.test(f)
      && f.indexOf("(v_ligne.data -> 'rangeDe') ? p_cle") > f.indexOf('for update;');
  }],
  ['T7c M5 : rendu = entrée hors activité ET sortie, d un tenant ; avoir = dépôt au compte ; la direction seule ; l excédent MTN une fois, sous verrou', (l) => {
    const t = fonctionSql(l(MIG), 'tranche_la_part'); const x = fonctionSql(l(MIG), 'tranche_l_excedent_mtn');
    const tenant = t.slice(t.indexOf("    if v_geste = 'rendu' then"), t.indexOf("exception when sqlstate 'MNRAN' then"));
    return [t, x].every((f) => /if not v_direction then\s*return jsonb_build_object\('ok', false, 'raison', 'reserve_a_la_direction'\);/.test(f))
      && tenant.includes('insert into public.entrees_hors_activite') && tenant.includes("'-entree'") && tenant.includes("'-sortie'") && tenant.includes('insert into public.credit_movements')
      && tenant.includes('public.range_au_registre(v_reg, v_cle, 0::numeric, null, null)')
      && /if jsonb_typeof\(v_r -> 'excedent'\) = 'object' then\s*return jsonb_build_object\('ok', false, 'raison', 'deja_tranche'/.test(x) && x.includes('for update;');
  }],
  ['T8 la colonne rapprochee, et l essai qui porte le même bloc et dit TIENT', (l) =>
    /alter table public\.collectes_mtn add column if not exists rapprochee jsonb;/.test(l(MIG))
      && bloc(l(MIG)).length > 1000 && bloc(l(MIG)) === bloc(l(ESSAI)) && l(ESSAI).includes("'ESSAI 0300 : TIENT (tout est annulé)'")],
  ['T9 a-ranger : 2026-12-17-a ; le rôle et la maison lus en base, jamais la clé de service ; `liste` refuse une autre maison (m4), dans un ordre stable', (l) => {
    const f = sansCommentaires(l(FN));
    const li = fonctionTs(f, 'liste');
    return f.includes("const VERSION = '2026-12-17-a';") && /base\(`staff\?user_id=eq\.\$\{uid\}&select=role,name&limit=1`\)/.test(f)
      && /if \(!jwt \|\| CLES_DE_SERVICE\(\)\.some\(\(cle\) => memeCle\(jwt, cle\)\)\) return null;/.test(f)
      && /if \(!moi\) return json\(\{ ok: false, raison: 'personnel_seulement' \}, 401\);/.test(f)
      && /base\(`staff_branches\?user_id=eq\.\$\{uid\}&select=branch_id&limit=50`\)/.test(f)
      && /if \(!yTravaille\(moi, branchId\)\) return json\(\{ ok: false, raison: 'autre_maison_du_personnel' \}, 403\);/.test(li)
      && (li.match(/&order=id\.asc&/g) ?? []).length === 2 && li.includes('&order=reference.asc&');
  }],
  ['T10 a-ranger : `poser` toujours en équipe ; `trancher` (ranger, rendu, avoir, excédent) à la direction seule', (l) => {
    const f = sansCommentaires(l(FN));
    return /const enEquipe = \{ \.\.\.moi, direction: false \};/.test(f)
      && /if \(action === 'trancher'\) \{\s*if \(!moi\.direction\) return json\(\{ ok: false, raison: 'reserve_a_la_direction' \}, 403\);/.test(f)
      && /if \(geste === 'rendu' \|\| geste === 'avoir'\) return trancheLaPart\(moi, geste, corps\);/.test(f)
      && /if \(!moi\.direction && mot\.length < 3\) return json\(\{ ok: false, raison: 'mot_trop_court' \}\);/.test(f);
  }],
  ['T11 a-ranger : jamais un numéro de téléphone ; aucune écriture hors des fonctions de la base (plus aucun PATCH)', (l) => {
    const f = sansCommentaires(l(FN));
    return !/msisdn|telephone|phone/i.test(f) && !/rest\/v1\/invoices|`invoices\?/.test(f) && !/method: 'PATCH'/.test(f)
      && fonctionTs(f, 'excedent').includes("rpc('tranche_l_excedent_mtn'") && fonctionTs(f, 'trancheLaPart').includes("rpc('tranche_la_part'");
  }],
  ['T12 collecte-mtn : 2026-12-17-a, l action `rapprochee` de la direction, conditionnée (une fois)', (l) => {
    const f = sansCommentaires(l(MTN));
    const r = fonctionTs(f, 'rapprochee');
    return f.includes("const VERSION = '2026-12-17-a';") && /const qui = await direction\(req\);\s*if \(!qui\)/.test(r)
      && r.includes('&rapprochee=is.null`') && f.includes("if (action === 'rapprochee') return rapprochee(req, corps);");
  }],
  ['T12b collecte-mtn : la pièce trouvée par le serveur (G1), seulement « à rapprocher » et sa pièce (m6), et sans 0300 rien ne tombe (M4)', (l) => {
    const f = sansCommentaires(l(MTN));
    const r = fonctionTs(f, 'rapprochee');
    return r.includes('data->payments=cs.${enc(JSON.stringify([{ id: cle }]))}') && r.includes('.find((p: any) => porteLaPart(p) && laSienne(p)) ?? null;')
      && r.includes("if (!piece) return json({ erreur: 'pas_sur_la_piece' }, 409);") && r.includes("if (!laSienne(piece)) return json({ erreur: 'pas_sa_piece' }, 409);")
      && r.includes("if (!c.a_rapprocher) return json({ erreur: c.pose_le ? 'deja_posee' : 'pas_a_rapprocher' }, 409);")
      && r.includes("if (!Object.prototype.hasOwnProperty.call(c, 'rapprochee')) return json({ erreur: 'pas_encore_ouverte' }, 503);")
      && f.includes("const LUES_DU_JOUR = 'select=etat,genre,demande_le,repondu_le,rdv_id,pose_le,a_rapprocher';")
      && /if \(r\.ok \|\| !laColonneManque\(r\)\) return r;\s*return await base\(`collectes_mtn\?\$\{LUES_DU_JOUR\}&\$\{filtre\}`\);/.test(f)
      && (f.match(/await lisSansPerdreLaColonne\(/g) ?? []).length === 2;
  }],
  ['T13 les copies : a-ranger et collecte-mtn à jour de leurs originaux (lues sur le disque : une panne posée en mémoire ne les change pas)', () => ecartsDeARanger(racine).length === 0 && ecartsDeLaCollecte(racine).length === 0],
  ['T14 La journée porte la carte ; la carte LIT les clôtures (m2) sans décider de la clôture (ni pourquoiPasEncore, ni useClotureDuJour)', (l) =>
    /<ARangerCeSoir aujourdhui=\{aujourdhui\} \/>/.test(l(JOURNEE)) && !/pourquoiPasEncore|useClotureDuJour|setClotures/.test(sansCommentaires(l(CARTE)))
      && /const \[clotures\] = useClotures\(\);/.test(l(CARTE)) && /const clos = e\.genre === 'part' \? jourDejaClos\(e, clotures, branch\.id\) : null;/.test(l(CARTE))],
  ['T15 la carte : tout montant par fmtMoney, le rôle du serveur d abord, les gestes existants ; une pièce sans numéro ne la casse pas (m7)', (l) => {
    const c = sansCommentaires(l(CARTE));
    /* La seule mention permise de XOF : la caisse qui rend doit être en francs (M5), ce n'est pas un montant affiché. */
    return /const f = \(x: number\) => fmtMoney\(x, currency\);/.test(c) && !/toLocaleString|F CFA|XOF/.test(c.split("cashboxCurrency(b) === 'XOF'").join(''))
      && c.includes("lecture.liste.role === 'direction'") && c.includes("navigate('/mtn')") && c.includes("navigate('/encaissements?releve=1')")
      && c.includes("navigate('/caisse')") && c.includes('[data-mnd-pay="journal"]')
      && c.includes("invoices.find((i) => String(i.number ?? '').trim().toLowerCase() === n)");
  }],
  ['T15b la carte : « posée, à marquer » et « Marquer rapprochée » pour la direction (G1) ; rendu, en avoir, et l excédent MTN (M5)', (l) => {
    const c = sansCommentaires(l(CARTE));
    return c.includes("const posee = c.genre === 'mtn-a-rapprocher' ? laPieceQuiPorteLaCollecte(c.reference, invoices) : undefined;")
      && /\{direction && posee && <button[^\n]*data-geste="marquer" onClick=\{\(\) => void marqueRapprochee\(c, posee\.id\)\}>Marquer rapprochée<\/button>\}/.test(c)
      && ['rendu', 'avoir', 'excedent-rendu', 'excedent-avoir', 'excedent'].every((g) => c.includes(`data-geste="${g}"`));
  }],
  ['T16 la vente dit « rapprochée » au serveur, avec patience (G1), après les frais, sur la pièce qui porte la part', (l) =>
    /const porteuse = lesPiecesDuMagasin\.get\(\)\.find\(\(i\) => \(i\.payments \?\? \[\]\)\.some\(\(x\) => x\.id === v\.partMtn\)\);\s*if \(porteuse\) \{\s*void rapprocheeAvecPatience\(v\.collecte\.reference, porteuse\.id\)/.test(l(CAISSE))
      && /export const rapprocheeAvecPatience = async \(reference: string, pieceId: string\) =>\s*\(await avecPatience\(\(\) => rapprocheeAuServeur\(reference, pieceId\), pasEncoreSurLaPiece\)\)\.r;/.test(l(COLLECTE_TRONE))],
  ['T17 Encaissements : le pourboire supprimé garde le merci en ligne ; `?releve=1` ouvre le relevé ; « Retirer » refuse un versement rangé (M2)', (l) => {
    const e = l(ENC);
    return /const e = pourboireEfface\(i\);\s*return \{ \.\.\.i, tipXof: e\.tipXof, pourboiresPoses: e\.pourboiresPoses as Invoice\['pourboiresPoses'\] \};/.test(e)
      && e.includes('data-retrait="merci-en-ligne"') && e.includes("useState(() => parametres.get('releve') === '1')")
      && /const range = retraitRefusePourRangement\(leVersement\);\s*if \(range\) \{ toast\(range\); return; \}\s*const enLigne = versementDuServeur\(r\);/.test(e)
      && e.includes('disabled={!!rangeIci || (');
  }],
  ['T18 le revenu du jour : « Au relevé » au lieu de « Pointer » pour un MTN noté sans référence', (l) =>
    /e === 'a-pointer' && r\.aPointerAuReleve \? \(/.test(l(REVENU)) && l(REVENU).includes("navigate('/encaissements?releve=1')")],
  ['T19 M3 : la page Régler et le Trône disent « déjà reçu » à une transaction déjà rangée, pas une erreur', (l) =>
    /: r\.error === 'transaction_deja_utilisee'\s*\? 'Ce paiement est déjà reçu par la Maison\./.test(l('src/apps/regler/App.tsx'))
      && /: r\.error === 'transaction_deja_utilisee'\s*\? 'Ce paiement est déjà reçu par la Maison/.test(l('src/apps/trone/routes/clients/KkiapayAuTrone.tsx'))],
  ['T20 la Trésorerie ne garde plus à part un excédent MTN rendu ou mis en avoir (M5)', (l) => {
    const t = l('src/apps/trone/routes/finances/tresorerie-donnees.ts');
    return t.includes('const x = /^rendu-mtn-(.+)-sortie$/.exec(m.id);') && t.includes('const x = /^avoir-mtn-(.+)$/.exec(m.id);')
      && t.includes('if (rapp.rapprochee && excedentsTranches.has(String(c.reference).toLowerCase())) continue;');
  }],
];

/* ── LES PANNES ───────────────────────────────────────────────────────── */
/* `reempreinte` : la panne touche le corps de range_au_registre ; l'empreinte
   de la garde est recalculée avec elle, pour que seul le COMPORTEMENT la voie
   (sans quoi la garde de 0300, ou T2b, la verraient toujours). */
const P = (nom, cherche, remplace, fichier = MIG, plus = {}) => ({ nom, cherche, remplace, fichier, ...plus });
const PANNES = [
  P('la part n est plus consommée', '    v_range := public.range_au_registre(v_reg, v_cle_in, 0::numeric, null, null);', "    v_range := jsonb_build_object('ok', true);"),
  P('la critique #6 ne voit plus la clé dérivée sur la pièce', "            or starts_with(coalesce(x ->> 'id', ''), 'kkia-' || v_reg || '-')\n            or regexp_replace", '            or regexp_replace'),
  P('l équipe range un trop-perçu', "    if v_raison in ('trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee') then", "    if v_raison in ('deja_reglee', 'devis_deja_regle', 'commande_deja_reglee') then"),
  P('M1 : l équipe range le paiement d une séance déjà réglée', "    if v_raison in ('trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee') then", "    if v_raison in ('trop_percu') then"),
  P('l équipe dépasse le reste', '    if v_xof > round(v_reste::numeric) then', '    if false then'),
  P('l équipe range sur une autre cliente', "       and v_client is distinct from nullif(btrim(coalesce(v_pd ->> 'forClientId', '')), '') then\n      return jsonb_build_object('ok', false, 'raison', 'autre_cliente');", "       and false then\n      return jsonb_build_object('ok', false, 'raison', 'autre_cliente');"),
  P('la ligne rangée garde sa cible', "set data = (v_ld - 'partnerId' - 'pasAElle' - 'rangeDe')", "set data = (v_ld - 'pasAElle' - 'rangeDe')"),
  P('la fonction ouverte à l équipe', 'revoke all on function public.range_sur_sa_piece(text, text, text, jsonb) from public, anon, authenticated;', 'revoke all on function public.range_sur_sa_piece(text, text, text, jsonb) from public, anon;'),
  P('l essai ne dit plus TIENT', "'ESSAI 0300 : TIENT (tout est annulé)'", "'ESSAI 0300 : FINI'", ESSAI),
  P('G2 : une part rangée renaît au registre (porte rejouée)', "     and jsonb_typeof(v_ligne.data -> 'rangeDe') = 'object' and (v_ligne.data -> 'rangeDe') ? p_cle then", '     and false then', MIG, { reempreinte: true }),
  P('G2 : la garde d empreinte laisse passer une fonction inconnue', '  if v_empreinte is null or v_empreinte not in (', '  if v_empreinte is null and v_empreinte not in ('),
  P('M2 : le surplus se range sur sa propre pièce', "  if v_cle_in = v_cle then\n    return jsonb_build_object('ok', false, 'raison', 'meme_piece');", "  if false then\n    return jsonb_build_object('ok', false, 'raison', 'meme_piece');"),
  P('M2 : une clé dérivée déjà servie ressert', "        where e.key = v_cle or (jsonb_typeof(e.value) = 'object' and e.value ->> 'cle' = v_cle)) then", '        where false) then'),
  P('M2 : la pièce n est plus relue après la porte', "      raise exception using errcode = 'MNRAN', message = 'versement_non_pose';", '      null;'),
  P('question 1 : la direction ne range plus un trop-perçu sur sa pièce grandie', '  v_propre := v_direction and coalesce(', '  v_propre := false and coalesce('),
  P('m1 : la trace du versement rangé dit « reçu parti »', "'trace', jsonb_build_object('transactionId', v_reg, 'payeLe', v_payele, 'rangeDe', v_marque),", "'trace', jsonb_build_object('transactionId', v_reg, 'payeLe', v_payele, 'recuLe', v_le, 'rangeDe', v_marque),"),
  P('M5 : l équipe tranche (rendu, avoir, excédent)', "  if not v_direction then\n    return jsonb_build_object('ok', false, 'raison', 'reserve_a_la_direction');", "  if false then\n    return jsonb_build_object('ok', false, 'raison', 'reserve_a_la_direction');"),
  P('M5 : le rendu sort d une caisse en devise', "           and coalesce(nullif(btrim(coalesce(b.data ->> 'currency', '')), ''), 'XOF') = 'XOF') then\n        raise exception using errcode = 'MNRAN', message = 'caisse_inconnue';", "           ) then\n        raise exception using errcode = 'MNRAN', message = 'caisse_inconnue';"),
  P('M5 : l avoir va à la cliente, pas à sa famille', "'holderType', case when v_famille is not null then 'family' else 'client' end, 'holderId', coalesce(v_famille, v_client),", "'holderType', 'client', 'holderId', v_client,"),
  P('M5 : l excédent MTN se tranche deux fois', "  if jsonb_typeof(v_r -> 'excedent') = 'object' then\n    return jsonb_build_object('ok', false, 'raison', 'deja_tranche', 'rapprochee', v_r);", "  if false then\n    return jsonb_build_object('ok', false, 'raison', 'deja_tranche', 'rapprochee', v_r);"),
  P('la carte laisse l équipe dépasser le reste', '  return e.xof <= Math.round(p.resteXof);', '  return true;', PUR),
  P('la carte offre un trop-perçu à l équipe', "const RAISONS_DE_LA_DIRECTION = new Set(['trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee']);", "const RAISONS_DE_LA_DIRECTION = new Set(['deja_reglee', 'devis_deja_regle', 'commande_deja_reglee']);", PUR),
  P('M1 : la carte offre à l équipe une séance déjà réglée', "const RAISONS_DE_LA_DIRECTION = new Set(['trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee']);", "const RAISONS_DE_LA_DIRECTION = new Set(['trop_percu']);", PUR),
  P('la carte remontre une ligne rangée en entière', '  if (texteAR(d.partnerId) || texteAR(d.cibleVisee) || d.rangee === true || texteAR(d.poseLe)) return [];', '  if (texteAR(d.partnerId) || texteAR(d.cibleVisee) || texteAR(d.poseLe)) return [];', PUR),
  P('la carte garde une collecte rapprochée', "    if (!r) return { genre: 'mtn-a-rapprocher'", "    if (true) return { genre: 'mtn-a-rapprocher'", PUR),
  P('G1 : la vente ne réessaie plus « pas sur la pièce »', "  !r.ok && !r.deja && r.erreur === 'pas_sur_la_piece';", '  false;', PUR),
  P('G1 : la carte ne voit plus la collecte posée, à marquer', "  return pieces.find((p) => (p.payments ?? []).some((x) => String(x?.id ?? '').trim().toLowerCase() === cle));", '  return undefined;', PUR),
  P('M2 : « Retirer » ne voit plus le rangement', '  if (!r) return null;\n  const le = typeof r.le', '  return null;\n  const le = typeof r.le', PUR),
  P('m2 : la carte ne prévient plus d un jour clôturé à Cotonou', '  const jour = jourDeCotonou(e.at || e.le);', '  const jour = String(e.at || e.le).slice(0, 10);', PUR),
  P('a-ranger pose en direction', '    const enEquipe = { ...moi, direction: false };', '    const enEquipe = { ...moi };', FN),
  P('a-ranger laisse l équipe trancher', "    if (!moi.direction) return json({ ok: false, raison: 'reserve_a_la_direction' }, 403);\n    if (geste === 'ranger')", "    if (geste === 'ranger')", FN),
  P('a-ranger lit le numéro', 'select=reference,genre,etat,rdv_id,piece_id,', 'select=reference,genre,etat,msisdn,rdv_id,piece_id,', FN),
  P('m4 : a-ranger liste une autre maison', "  if (!yTravaille(moi, branchId)) return json({ ok: false, raison: 'autre_maison_du_personnel' }, 403);\n  const recoitLesSansMaison", '  const recoitLesSansMaison', FN),
  P('collecte-mtn : le jour reste bloqué après le rapprochement', ' && !!c.a_rapprocher && !c.rapprochee && jourDeLaCollecte(c) === jour);', ' && !!c.a_rapprocher && jourDeLaCollecte(c) === jour);', 'src/shared/collecte-mtn-pur.ts'),
  P('collecte-mtn : l équipe rapproche', 'async function rapprochee(req: Request, corps: any) {\n  const qui = await direction(req);', 'async function rapprochee(req: Request, corps: any) {\n  const qui = await personnel(req);', MTN),
  P('G1 : collecte-mtn ne cherche plus la pièce lui-même', '    piece = (lues.ok && Array.isArray(lues.corps) ? lues.corps : []).find((p: any) => porteLaPart(p) && laSienne(p)) ?? null;', '    piece = null;', MTN),
  P('m6 : collecte-mtn marque une collecte qui n est pas à rapprocher', "  if (!c.a_rapprocher) return json({ erreur: c.pose_le ? 'deja_posee' : 'pas_a_rapprocher' }, 409);\n", '', MTN),
  P('M4 : collecte-mtn tombe sans la colonne', '  if (r.ok || !laColonneManque(r)) return r;', '  return r;', MTN),
  P('le rapprochement du Trône ignore la marque du serveur', '(c.a_rapprocher && (!!c.rapprochee || etatDuRapprochement(c, pieces).rapprochee)', '(c.a_rapprocher && (etatDuRapprochement(c, pieces).rapprochee)', 'src/apps/trone/routes/vente/caisse/ce-que-savait-la-fenetre-pur.ts'),
  P('le pourboire supprimé remet tout à zéro', '  const tipXof = Math.min(merciEnLigne, francs(piece.tipXof));', '  const tipXof = 0 * merciEnLigne;', 'src/shared/pourboire-efface-pur.ts'),
  P('le pourboire supprimé laisse la ligne du comptoir', "    if (!objet(x) || typeof x.versementId !== 'string') return false;", "    if (!objet(x)) return false;\n    if (typeof x.versementId !== 'string') return true;", 'src/shared/pourboire-efface-pur.ts'),
  P('une coche à la main pointe le MTN sans référence', "  if (p && !(p.comment === 'main' && r.aPointerAuReleve)) return p.comment;", '  if (p) return p.comment;', 'src/shared/caisse-du-soir-pur.ts'),
  P('le registre ne marque plus le MTN sans référence', '        ...(p.trace?.momo?.aPointer === true && !p.trace.momo.pointeLe ? { aPointerAuReleve: true } : {}),\n', '', 'src/shared/receipts.ts'),
  P('G2 : le registre recompte une transaction rendue ou mise en avoir', "    if (p.rangeDe && typeof p.rangeDe === 'object' && Object.keys(p.rangeDe).length > 0 && !String(p.partnerId ?? '').trim()) {", '    if (false) {', 'src/shared/receipts.ts'),
  P('m2 : l avis « à rapprocher » daté au jour UTC', "      id, kind: 'a-rapprocher', date: jourDeCotonouDe(p.at),", "      id, kind: 'a-rapprocher', date: String(p.at ?? '').slice(0, 10),", 'src/shared/receipts.ts'),
  P('m1 : un versement rangé envoie un reçu', '      const recu = !r.recuLe && !range && jourDuReglement(r.payeLe) === aujourdhui;', '      const recu = !r.recuLe && jourDuReglement(r.payeLe) === aujourdhui;', 'src/shared/reglements-en-ligne-pur.ts'),
  P('la vente ne dit plus « rapprochée »', '        void rapprocheeAvecPatience(v.collecte.reference, porteuse.id)', '        void Promise.resolve({ ok: true, deja: true, raison: undefined, erreur: undefined })', CAISSE),
  P('M2 : Encaissements retire un versement rangé', '        if (range) { toast(range); return; }\n', '', ENC),
  P('M3 : la page Régler crie à l erreur sur une transaction déjà rangée', "      : r.error === 'transaction_deja_utilisee'\n        ? 'Ce paiement est déjà reçu par la Maison. Inutile de payer une seconde fois.'\n        : ", "      : false ? '' : ", 'src/apps/regler/App.tsx'),
  P('M5 : la Trésorerie garde à part un excédent rendu', '      if (rapp.rapprochee && excedentsTranches.has(String(c.reference).toLowerCase())) continue;\n', '', 'src/apps/trone/routes/finances/tresorerie-donnees.ts'),
  P('la carte quitte La journée', '      <ARangerCeSoir aujourdhui={aujourdhui} />', '', JOURNEE),
  P('G1 : la carte n offre plus « Marquer rapprochée »', '{direction && posee && <button', '{false && posee && <button', CARTE),
];

/* ── LE HARNAIS ───────────────────────────────────────────────────────── */
const dossier = mkdtempSync(path.join(tmpdir(), 'a-ranger-'));
const PGLITE = process.env.BANC_PGLITE ?? '';
const TEXTES = [MIG, ESSAI, 'supabase/migrations/0266_une_seule_porte.sql', 'supabase/migrations/0282_retire_le_versement.sql', 'supabase/migrations/0295_la_garde_des_versements.sql', 'supabase/migrations/0297_le_merci_a_son_jour.sql', 'supabase/migrations/0262_les_ecritures_qui_ne_changent_rien.sql'];

async function construis(panne) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-a-ranger.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    banner: {
      js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
    },
    plugins: [{
      name: 'panne',
      setup(b) {
        if (!panne || !/\.tsx?$/.test(panne.fichier)) return;
        b.onLoad({ filter: /\.tsx?$/ }, (a) => {
          const rel = path.relative(racine, a.path).split(path.sep).join('/');
          if (rel !== panne.fichier) return undefined;
          return { contents: lis(rel, panne), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
        });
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
    env: { ...process.env, RANGER_TEXTES: textes, RANGER_RACINE: racine, BANC_PGLITE: PGLITE },
  });
  if (!muet) { process.stdout.write(r.stdout ?? ''); if (r.stderr) process.stderr.write(r.stderr); }
  return r.status === 0;
}

function leTexte(panne, muet) {
  let ok = true; let n = 0;
  for (const [nom, juge] of TEXTE) {
    let tient = false;
    try { tient = !!juge((rel) => lis(rel, panne)); } catch { tient = false; }
    n += 1;
    if (!muet) console.log(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ok = false;
  }
  if (!muet) console.log(`(${n} controles de texte)`);
  return ok;
}

async function passe(panne, muet) {
  /* LE TEXTE ET LE HARNAIS, TOUJOURS LES DEUX (m9) : une panne vue par le
     texte passe aussi par le harnais, et le banc dit qui l'a vue. Les copies
     (T13) se jugent sur le disque : une panne posée en mémoire ne les change
     pas, elles ne la voient donc jamais. */
  const texte = leTexte(panne, muet);
  const harnais = lanceLeHarnais(await construis(panne), panne, muet);
  return { ok: texte && harnais, texte, harnais };
}

let code = 0;
try {
  if (!PGLITE) console.log('(BANC_PGLITE absent : la migration et l essai ne seront pas joués, et les pannes que seul le SQL voit resteront muettes)');
  if (!prouve) {
    const { ok } = await passe(null, false);
    console.log(ok ? '\nTOUT EST VERT.' : '\nDES ECHECS.');
    if (!ok) code = 1;
  } else if (!(await passe(null, true)).ok) {
    console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1;
  } else {
    let vues = 0;
    for (const p of PANNES) {
      if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
      const r = await passe(p, true);
      const qui = [r.texte ? '' : 'texte', r.harnais ? '' : 'harnais'].filter(Boolean).join(' + ');
      console.log(`${r.ok ? 'MUETTE ' : 'VUE    '} ${p.nom}${r.ok ? '' : ` (${qui})`}`);
      if (r.ok) code = 1; else vues += 1;
    }
    console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
