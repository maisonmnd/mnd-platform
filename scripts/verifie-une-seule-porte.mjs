import { build, transform } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* UNE SEULE PORTE POUR POSER L'ARGENT SUR UNE PIÈCE, ÉPROUVÉE —
   `node scripts/verifie-une-seule-porte.mjs [--prouve]`.

   1er décembre 2026, l'audit du Trône (A6), validé par Yéman : sept chemins
   écrivaient un versement sur une facture ; le plus servi (la page
   « Régler », Le Sceau, le TPE de poche, `regler-la-seance`) réécrivait la
   pièce entière sans regarder si elle avait bougé, et ce qui dépassait le
   reste devenait un pourboire sans le dire. La porte est dans la base
   (`verse_sur_la_piece`, migration 0266 ; remplacée par 0297 le 16
   décembre 2026, M1 : le merci payé en ligne posé à son jour).

   Le harnais (`verifie-une-seule-porte.harnais.ts`) juge la règle pure, le
   registre des encaissements, la porte JOUÉE dans PGlite contre le modèle
   en mémoire que les autres bancs utilisent (BANC_PGLITE=<dossier qui porte
   node_modules/@electric-sql/pglite> ; sans lui, cette partie SAUTE, dite),
   les vraies fonctions `regler-la-seance` et `kkiapay-webhook` sur une base
   simulée, et le câblage des écrans.

   `--prouve` pose chaque panne EN MÉMOIRE (jamais dans le dépôt : les
   textes, les fonctions transpilées et le bundle du harnais la portent) et
   montre que le banc crie à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'une-seule-porte-'));
const AVEC_PGLITE = !!process.env.BANC_PGLITE;

const MIG = 'supabase/migrations/0266_une_seule_porte.sql';
/* M1 (16 décembre 2026) : la porte remplacée, qui pose le merci à son jour. Une panne du corps de la porte se pose dans les deux. */
const M1 = 'supabase/migrations/0297_le_merci_a_son_jour.sql';
const MODELE = 'scripts/une-seule-porte.modele.ts';
const REGLE_PURE = 'src/shared/regler-la-seance-pur.ts';
const PORTE = [MIG, M1];
const REG = 'supabase/functions/regler-la-seance/index.ts';
const WEB = 'supabase/functions/kkiapay-webhook/index.ts';
const PUR = 'src/shared/une-seule-porte-pur.ts';
const REC = 'src/shared/receipts.ts';
const TPE = 'src/shared/tpe-kkiapay-pur.ts';
const APP = 'src/apps/regler/App.tsx';
const TRONE = 'src/apps/trone/routes/clients/KkiapayAuTrone.tsx';
const ENC = 'src/apps/trone/routes/finances/Encaissements.tsx';

/* Ce que le harnais lit en texte. */
const TEXTES = [MIG, M1, 'supabase/essai_0266_a_blanc.sql', REG, WEB, 'supabase/functions/kkiapay-verify/index.ts', APP, TRONE, 'src/shared/regler-la-seance-serveur.ts', ENC,
  'src/apps/trone/routes/finances/_shared.tsx', 'supabase/functions/collecte-mtn/index.ts', 'supabase/functions/mnd-pay/index.ts', 'supabase/functions/kkiapay-tpe/index.ts',
  'src/apps/regler/Mtn.tsx', 'supabase/migrations/0295_la_garde_des_versements.sql'];
const SERVEUR_PAGE = 'src/shared/regler-la-seance-serveur.ts';
const FOYER = 'src/shared/foyer.ts';
const SOIR = 'src/shared/caisse-du-soir-pur.ts';
const KTPE = 'supabase/functions/kkiapay-tpe/index.ts';
const MTN_FN = 'supabase/functions/collecte-mtn/index.ts';
const MTN_PUR = 'src/shared/collecte-mtn-pur.ts';

/* LES PANNES : le code d'avant (ou son effet), une à une. `pglite` : elle ne
   se voit que la base jouée. */
const PANNES = [
  { nom: 'la piece sans verrou', fichier: PORTE, avant: '  select * into v_piece from public.invoices where id = p_piece_id for update;', apres: '  select * into v_piece from public.invoices where id = p_piece_id;' },
  { nom: 'la porte attend un verrou sans limite', fichier: PORTE, avant: "set lock_timeout = '5s'\nas $$\ndeclare\n  v_piece", apres: "as $$\ndeclare\n  v_piece" },
  { nom: 'le meme versement se pose deux fois', fichier: PORTE, pglite: true, avant: '    if v_existant is not null\n       or (v_rdv', apres: '    if false and v_existant is not null\n       or (v_rdv' },
  { nom: 'la piece annulee se juge avant le versement deja pose', fichier: PORTE, pglite: true, avant: '  if v_piece.id is not null then\n    select x into v_existant', apres: '  if false then\n    select x into v_existant' },
  { nom: 'une aide de la porte reste ouverte a l equipe', fichier: MIG, pglite: true, avant: 'revoke all on function public.reste_de_la_piece(jsonb) from public, anon, authenticated;\n', apres: '' },
  { nom: 'la transaction d avance se pose une seconde fois', fichier: PORTE, pglite: true, avant: '     or (v_rdv is not null and exists (', apres: '     or (false and v_rdv is not null and exists (' },
  { nom: 'la transaction d avance se pose une seconde fois (le modele)', fichier: 'scripts/une-seule-porte.modele.ts', pglite: true, avant: '  const surLeRdv = !!rdvId && (db.appointments ?? [])', apres: '  const surLeRdv = false && !!rdvId && (db.appointments ?? [])' },
  { nom: 'le surplus devient un pourboire', fichier: MIG, pglite: true, avant: '  pourboire := least(choisi, au_dela);', apres: '  pourboire := au_dela;' },
  { nom: 'la porte ouverte a l equipe', fichier: MIG, pglite: true, avant: 'revoke all on function public.verse_sur_la_piece(text, jsonb) from public, anon, authenticated;', apres: 'revoke all on function public.verse_sur_la_piece(text, jsonb) from public, anon;' },
  { nom: 'le reste oublie la remise en francs', fichier: MIG, pglite: true, avant: "\n                       - public.porte_nombre(d -> 'globalDiscountXof'));", apres: ');' },
  { nom: 'l arrondi au pair', fichier: MIG, pglite: true, avant: '  select floor(x) + case when x - floor(x) >= 0.5 then 1 else 0 end;', apres: '  select round(x);' },
  { nom: 'un surplus sans place au registre', fichier: PORTE, pglite: true, avant: '  if v_rapproche > 0 and (v_registre is null or not exists', apres: '  if false and v_rapproche > 0 and (v_registre is null or not exists' },
  { nom: 'un argent court ne se pose pas', fichier: MIG, pglite: true, avant: "    return jsonb_build_object('versementXof', montant, 'pourboireXof', 0, 'aRapprocherXof', 0, 'raison', 'partiel');", apres: "    return jsonb_build_object('versementXof', 0, 'pourboireXof', 0, 'aRapprocherXof', montant, 'raison', 'partiel');" },
  { nom: 'l equipe passe la porte', fichier: MIG, pglite: true, avant: "  return v_claims is null or coalesce(v_claims ->> 'role', '') = 'service_role';", apres: '  return true;' },
  { nom: 'un versement repris garde son entree a rapprocher', fichier: PORTE, pglite: true, avant: '  if v_registre is not null and (v_rapproche > 0 or exists (', apres: '  if v_registre is not null and (v_rapproche > 0 or false and exists (' },
  { nom: 'la regle donne tout le surplus en merci', fichier: PUR, avant: '  const pourboire = Math.min(choisi, auDela);', apres: '  const pourboire = auDela;' },
  { nom: 'le foyer se compte deux fois', fichier: PUR, avant: '    if (pieceId && tx.endsWith(`-${pieceId}`)) ajoute(tx.slice(0, tx.length - pieceId.length - 1), xof);\n', apres: '' },
  { nom: 'le TPE sous sa seconde reference se compte deux fois', fichier: PUR, avant: "  return [r, /^rcp_/i.test(r) ? r.replace(/^rcp_/i, '') : `rcp_${r}`];", apres: '  return [r];' },
  { nom: 'une transaction portee se compte encore', fichier: REC, avant: '    if (portees.has(p.id)) {', apres: '    if (false) {' },
  { nom: 'le paiement sans maison reste invisible', fichier: REC, avant: '    if (sansMaison ? !s.recoitLesSansMaison : p.branchId !== s.branchId) continue;', apres: '    if (p.branchId !== s.branchId) continue;' },
  { nom: 'l argent a rapprocher compte au chiffre d affaires', fichier: REC, avant: "  'a-rapprocher': false,\n};", apres: "  'a-rapprocher': true,\n};" },
  { nom: 'le TPE de poche propose un paiement court', fichier: TPE, avant: "  if (String(d.cibleVisee ?? '').trim()) return null;\n", apres: '' },
  { nom: 'la piece reecrite entiere avant la porte', fichier: REG, avant: '  const pose = await verseSurLaPiece(piece.id, {', apres: "  await admin.from('invoices').update({ data: piece }).eq('id', piece.id);\n  const pose = await verseSurLaPiece(piece.id, {" },
  { nom: 'le merci devine', fichier: REG, avant: 'pourboireChoisiXof: choix.pourboireXof,', apres: 'pourboireChoisiXof: t.amountXof,' },
  { nom: 'le rendez-vous ecrase', fichier: REG, avant: "    if (frais.updated_at) q = q.eq('updated_at', frais.updated_at);\n    const { data: ecrites, error } = await q.select('id');", apres: "    const { data: ecrites, error } = await q.select('id');" },
  /* La relecture d'A6 : la fenêtre refermée, le paiement approuvé sur son téléphone. */
  { nom: 'le filet attend deux minutes (la page dit « a regler » et rouvre KkiaPay)', fichier: REG, avant: "    if (!assezVieux(d, plusVieuxQueMs)) continue;\n    /* Une porte en panne",
    apres: "    if (!assezVieux(d, plusVieuxQueMs)) continue;\n    if (Date.now() - Date.parse(String(d.at ?? '')) < 120000) continue;\n    /* Une porte en panne" },
  { nom: 'le filet ignore le merci dit a la lecture', fichier: REG, avant: ' : await rattrapeLeRegistre(rdv, choix);', apres: ' : await rattrapeLeRegistre(rdv);' },
  { nom: 'lire tait le paiement en verification', fichier: REG, avant: '  const verif = enVerification ? { enVerification } : {};', apres: '  const verif = {};' },
  { nom: 'une porte en panne fait tomber la lecture', fichier: REG, avant: "    } catch (e) {\n      console.error('regler-la-seance : le filet n a pas pose',", apres: "    } catch (e) {\n      throw e;\n      console.error('regler-la-seance : le filet n a pas pose'," },
  { nom: 'le surplus d un rendez-vous sans piece ne s efface pas', fichier: REG, avant: "    await rangeAuRegistre(t.id, v.id, partage.pourboireXof, 'trop_percu', { rdvId: rdv.id, le: quand.toISOString() });", apres: "    if (partage.pourboireXof > 0) await rangeAuRegistre(t.id, v.id, partage.pourboireXof, 'trop_percu', { rdvId: rdv.id, le: quand.toISOString() });" },
  { nom: 'un rejeu ne redonne pas son versement au rendez-vous', fichier: REG, avant: 'versementPose(piece, `${PREFIXE_DU_VERSEMENT}${t.id}`)', apres: 'null' },
  { nom: 'le foyer ne dit pas qu il reste', fichier: REG, avant: 'resteXof: resteDuFoyer, honore', apres: 'resteXof: 0, honore' },
  { nom: 'avantDeRouvrir ignore la verification', fichier: PUR, avant: "  if (nombre(r.enVerification?.montantXof) > 0) return 'en-verification';\n", apres: '' },
  { nom: 'le miroir du rendez-vous compte comme porte', fichier: PUR, avant: "if (!String(v?.invoiceId ?? '').trim()) parLeVersement(v?.id, v?.amountXof);", apres: 'parLeVersement(v?.id, v?.amountXof);' },
  { nom: 'la ligne a rapprocher sans plafond', fichier: REC, avant: '      const xof = marque ? Math.min(marque.xof, libre) : 0;', apres: '      const xof = marque ? marque.xof : 0;' },
  { nom: 'le Partage compte l argent a rapprocher', fichier: FOYER, avant: " && r.kind !== 'a-rapprocher'", apres: '' },
  { nom: 'le pointage du soir ignore la part a rapprocher', fichier: SOIR, avant: '/^r-rap-/.test(r.id) || ', apres: '' },
  { nom: 'la page rouvre KkiaPay pendant une verification', fichier: APP, avant: "      if (avantDeRouvrir(r) === 'en-verification') {", apres: '      if (false) {' },
  { nom: 'la page ne note pas son merci avant la fenetre', fichier: APP, avant: '    noteLeChoix(jeton, { pourboireXof: p.pourboire ? pourboire : 0, resteVuXof: p.resteXof });\n', apres: '' },
  { nom: 'la lecture ne porte pas le merci note', fichier: SERVEUR_PAGE, avant: "appel({ action: 'lire', jeton, ...champsDuChoix(choixEnVol.get(jeton)) })", apres: "appel({ action: 'lire', jeton })" },
  { nom: 'le Trone rouvre KkiaPay pendant une verification', fichier: TRONE, avant: '    if (r.ok && r.enVerification) return { erreur:', apres: '    if (false) return { erreur:' },
  { nom: 'kkiapay-tpe range un paiement court', fichier: KTPE, avant: " || String(deja.data?.cibleVisee ?? '').trim()", apres: '' },
  { nom: 'la version de regler-la-seance ne bouge pas', fichier: REG, avant: "const VERSION = '2026-12-25-a';", apres: "const VERSION = '2026-11-26-b';" },
  { nom: 'la Gamme ecrit sans condition', fichier: REG, avant: "    if (piece.updated_at) q = q.eq('updated_at', piece.updated_at);\n", apres: '' },
  { nom: 'le paiement court accuse en silence', fichier: WEB, avant: '        if (paid > 0) await noteLeSousPaiement(admin, { transactionId, tx, partnerId, branchId, clientId: state?.clientId, attenduXof: expected });\n', apres: '' },
  { nom: 'le paiement court porte sa cible', fichier: WEB, avant: "method: o.tx.source ?? undefined, partnerId: '', cibleVisee: o.partnerId,", apres: 'method: o.tx.source ?? undefined, partnerId: o.partnerId, cibleVisee: o.partnerId,' },
  { nom: 'la page tait son merci', fichier: APP, avant: '    const r = await regleLeLien(jeton, transactionId, { pourboireXof: p.pourboire ? pourboire : 0, resteVuXof: p.resteXof });', apres: '    const r = await regleLeLien(jeton, transactionId);' },
  { nom: 'le Trone tait le merci du comptoir', fichier: TRONE, avant: 'regleLeLien(prep.jeton, transactionId, { pourboireXof: pourboire, resteVuXof: prep.page.resteXof })', apres: 'regleLeLien(prep.jeton, transactionId)' },
  { nom: 'Encaissements sans le segment a rapprocher', fichier: ENC, avant: "  { k: 'a-rapprocher', l: 'À rapprocher' },\n", apres: '' },
  /* La seconde relecture d'A6 (1er décembre 2026). Point 1 : son merci, quand un autre a posé d'abord. */
  { nom: 'la porte ne rend jamais le merci', fichier: PORTE, pglite: true, avant: '          if v_bouge > 0 then\n            v_range', apres: '          if false then\n            v_range' },
  { nom: 'une lecture rend le merci (celui d une autre fenetre)', fichier: PORTE, pglite: true, avant: "         and (p_versement -> 'rendsLeMerci' = 'true'::jsonb or p_versement -> 'merciSeulement' = 'true'::jsonb)\n", apres: '' },
  { nom: 'la trace oublie le merci rendu (il se rend deux fois)', fichier: PORTE, pglite: true, avant: "|| jsonb_build_object('pourboireXof', round(public.porte_nombre(v_trace -> 'pourboireXof')::numeric) + v_bouge)", apres: "|| jsonb_build_object('pourboireXof', 0)" },
  { nom: 'le merci seul pose un versement', fichier: PORTE, pglite: true, avant: "  if p_versement -> 'merciSeulement' = 'true'::jsonb then\n    return", apres: "  if false then\n    return" },
  { nom: 'une piece annulee recoit le merci', fichier: PORTE, pglite: true, avant: "         and coalesce(v_data ->> 'kind', 'facture') = 'facture' and coalesce(v_data ->> 'status', '') <> 'annulée' then", apres: '         then' },
  { nom: 'son reglement ne rend pas le merci', fichier: REG, avant: 'const pourboireXof = parSonPaiement && dejaInscrit(piece, t.id) ? await rendsSonMerci(', apres: 'const pourboireXof = false && dejaInscrit(piece, t.id) ? await rendsSonMerci(' },
  { nom: 'le filet rend le merci d une autre fenetre', fichier: REG, avant: "source: d.method }, choix);\n      if (r.ok && !r.deja) poses += 1;\n    } catch (e) {\n      console.error('regler-la-seance : le filet n a pas pose',",
    apres: "source: d.method }, choix, true);\n      if (r.ok && !r.deja) poses += 1;\n    } catch (e) {\n      console.error('regler-la-seance : le filet n a pas pose'," },
  { nom: 'le foyer ne rend pas le merci', fichier: REG, avant: '    if (parSonPaiement && choix.pourboireXof > 0) {\n      /* Sur la pièce', apres: '    if (false) {\n      /* Sur la pièce' },
  { nom: 'la ligne a rapprocher recompte le merci', fichier: REC, avant: ' - (merciDejaDonne.get(p.id) ?? 0)', apres: '' },
  { nom: 'le merci des transactions ne se lit pas', fichier: PUR, avant: '      if (tx && xof > 0) m.set(tx, (m.get(tx) ?? 0) + xof);\n', apres: '' },
  /* Point 1 (c) et 3 : la veille du Trône, sans filet, sur son seau. */
  { nom: 'la veille du Trone pose sans laisser sa chance a la page', fichier: REG, avant: 'await rattrapeLeRegistre(rdv, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS)', apres: 'await rattrapeLeRegistre(rdv, SANS_CHOIX, 0)' },
  /* Troisième relecture. Point 1 : la veille pose passé 90 s ; le QR dit le paiement reçu et garde le comptoir fermé. */
  { nom: 'la veille ne pose jamais (le panneau attend sans fin)', fichier: REG, avant: '  const rattrapes = veille ? await rattrapeLeRegistre(rdv, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS) :', apres: '  const rattrapes = veille ? 0 :' },
  { nom: 'la veille du foyer ne pose jamais', fichier: REG, avant: '  const rattrapes = veille ? await rattrapeLeFoyer(jeton, rdvs, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS) :', apres: '  const rattrapes = veille ? 0 :' },
  { nom: 'la veille du foyer pose sans laisser sa chance a la page', fichier: REG, avant: 'await rattrapeLeFoyer(jeton, rdvs, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS)', apres: 'await rattrapeLeFoyer(jeton, rdvs, SANS_CHOIX, 0)' },
  { nom: 'le QR tait le paiement recu chez KkiaPay', fichier: TRONE, avant: "        if (vivant.current && r.ok && r.page && r.page.etat !== 'reglee') setRecuChezKkiapay(", apres: '        if (false) setRecuChezKkiapay(' },
  { nom: 'le comptoir se rouvre sur un paiement recu chez KkiaPay', fichier: TRONE, avant: "const occupe = etat.k === 'prepare' || etat.k === 'qr' || recuChezKkiapay !== null;", apres: "const occupe = etat.k === 'prepare' || etat.k === 'qr';" },
  /* Point 2 : le foyer. */
  { nom: 'le foyer rend le merci sur la premiere piece venue', fichier: REG, avant: '&& traceDe(y.piece)?.derniereDuFoyer === true);', apres: ');' },
  { nom: 'le foyer oublie le merci deja rendu', fichier: REG, avant: 'const resteARendre = choix.pourboireXof - dejaRendu;', apres: 'const resteARendre = choix.pourboireXof;' },
  { nom: 'la derniere part du foyer ne se dit pas', fichier: REG, avant: '        ...(estLaDerniere ? { derniereDuFoyer: true } : {}),\n', apres: '' },
  /* Point 3 et 5. */
  { nom: 'le verrou s ouvre quand le stockage est ferme', fichier: PUR, avant: '      enMemoire.set(cle, quand);\n', apres: '' },
  { nom: 'le merci passe sous la cle d une autre transaction', fichier: PORTE, pglite: true, avant: "         and starts_with(v_id, 'kkia-' || v_registre)\n", apres: '' },
  { nom: 'la veille du Trone epuise les lectures de la page', fichier: REG, avant: "if (!(await permis(ipOf(req), 'regler-veille', 150)))", apres: "if (!(await permis(ipOf(req), 'regler-lire', 60)))" },
  { nom: 'le QR du Trone relit avec le filet', fichier: TRONE, avant: 'void veilleLeLien(jeton).then((r) => {', apres: 'void lisLeLien(jeton).then((r) => {' },
  { nom: 'la veille lit comme la page', fichier: SERVEUR_PAGE, avant: "appel({ action: 'veiller', jeton })", apres: "appel({ action: 'lire', jeton })" },
  /* Points 2, 3, 4, 7 : la page. */
  { nom: 'une relecture en panne rouvre KkiaPay', fichier: PUR, avant: "  if (!r?.ok || !r.page) return 'relire';\n", apres: "  if (!r?.ok || !r.page) return 'ouvrir';\n" },
  { nom: 'la page ouvre KkiaPay sur une relecture en panne', fichier: APP, avant: "      if (avantDeRouvrir(r) === 'relire') {", apres: '      if (false) {' },
  { nom: 'un refus apres paiement laisse les rails ouverts', fichier: APP, avant: '    marqueEnVerification(true);\n    relisBientot();\n', apres: '' },
  { nom: 'MTN reste ouvert pendant une verification', fichier: APP, avant: 'onOuverte={setMtnOuvert} bloque={railsFermes}', apres: 'onOuverte={setMtnOuvert}' },
  { nom: 'MTN ignore son blocage', fichier: 'src/apps/regler/Mtn.tsx', avant: 'const demande = () => { if (bloque) return; void lance(', apres: 'const demande = () => { void lance(' },
  { nom: 'FedaPay reste ouvert pendant une verification', fichier: APP, avant: "retourFp === 'lecture' || railsFermes} />", apres: "retourFp === 'lecture'} />" },
  { nom: 'le sceau reste ouvert pendant une verification', fichier: APP, avant: "disabled={ecran.k === 'paiement' || mtnOccupe || railsFermes || (parMobile", apres: "disabled={ecran.k === 'paiement' || mtnOccupe || (parMobile" },
  { nom: 'la verification ne ferme rien', fichier: APP, avant: '  const railsFermes = enVerif || attenteJusqua !== null;', apres: '  const railsFermes = attenteJusqua !== null;' },
  { nom: 'l attente apres KkiaPay ne tient pas', fichier: PUR, avant: 'export const ATTENTE_APRES_KKIAPAY_MS = 90_000;', apres: 'export const ATTENTE_APRES_KKIAPAY_MS = 0;' },
  { nom: 'la page oublie l instant de la fenetre', fichier: APP, avant: '    noteLOuverture();\n    /* LE MOYEN', apres: '    /* LE MOYEN' },
  { nom: 'un rechargement oublie la fenetre ouverte', fichier: APP, avant: 'useState<number | null>(() => lisLOuverture())', apres: 'useState<number | null>(() => null)' },
  { nom: 'apres l attente, la fenetre se rouvre sans relire', fichier: APP, avant: '    aRenonce.current = true;\n    const t = window.setTimeout(', apres: '    const t = window.setTimeout(' },
  { nom: 'le sceau part au Trone pendant l attente', fichier: APP, avant: '  const poserLeSceau = async (p: PageDuLien): Promise<void> => {\n    /* Rien ne part, pas même le geste au Trône, dans les quatre-vingt-dix secondes. */\n    const fin = lisLOuverture();\n    if (fin !== null) { setAttenteJusqua(fin); return; }\n',
    apres: '  const poserLeSceau = async (p: PageDuLien): Promise<void> => {\n' },
  { nom: 'la page ne dit pas l attente', fichier: APP, avant: '{attenteJusqua !== null && ecran.k !== \'paiement\' && <p className="rg-souci" role="status">{ATTENTE_APRES_KKIAPAY_DITE}</p>}', apres: '' },
  /* Point 5 et 6. */
  { nom: 'kkiapay-tpe ne cherche que la forme tapee', fichier: KTPE, avant: 'const formes = [...new Set([...lesIdentifiantsPossibles(ref), idQuiRepond])];', apres: 'const formes = [ref];' },
  { nom: 'un trop-percu que rien ne porte se dit trop-percu', fichier: REC, avant: "const surAucunePiece = !marque || marque.raison === 'trop_percu';", apres: 'const surAucunePiece = !marque;' },
  /* L07 (Portes du paiement, 2 décembre 2026) : MTN demandé passe par la porte. */
  { nom: 'MTN reecrit la piece au lieu de passer par la porte', fichier: MTN_FN, avant: "  const r = await base('rpc/verse_sur_la_piece', { method: 'POST', body: JSON.stringify({ p_piece_id: pieceId, p_versement: versement }) });",
    apres: "  const r = await base(`invoices?id=eq.${enc(pieceId)}`, { method: 'PATCH', body: JSON.stringify({ data: versement }) });" },
  { nom: 'la version de collecte-mtn ne bouge pas', fichier: MTN_FN, avant: "const VERSION = '2026-12-17-a';", apres: "const VERSION = '2026-11-26-a';" },
  { nom: 'le brut MTN passe a la porte', fichier: MTN_PUR, pglite: true, avant: '    montantXof: montantPourLaPiece(c),', apres: '    montantXof: Math.round(Number(c.montant_xof) || 0),' },
  { nom: 'MTN lit un refus de la porte comme une pose', fichier: MTN_PUR, pglite: true, avant: "  return { k: 'a-rapprocher', raison: raison || 'rien_pose' };", apres: "  return { k: 'pose', versementXof: 0, pourboireXof: 0, resteXof: 0 };" },
  /* M1 (Portes du paiement, 16 décembre 2026) : le merci payé en ligne se pose à son jour (0297). */
  { nom: 'M1 la base ne pose pas le merci du versement', fichier: M1, pglite: true, avant: 'v_data := public.pose_le_merci_a_son_jour(v_data, v_ligne, v_pourboire::double precision);', apres: 'v_data := public.pose_le_merci_a_son_jour(v_data, v_ligne, 0);' },
  { nom: 'M1 le merci en ligne part au jour du premier versement (la base et le modele)', fichier: M1,
    avant: 'v_data := public.pose_le_merci_a_son_jour(v_data, v_ligne, v_pourboire::double precision);', apres: 'v_data := public.pose_le_merci_a_son_jour(v_data, v_ligne, 0);',
    aussi: [{ fichier: MODELE, avant: '      const poses = lesPosesAvecLeMerci(data, ligne, p.pourboireXof);', apres: '      const poses = lesPosesAvecLeMerci(data, ligne, 0);' }] },
  { nom: 'M1 le merci rendu apres coup ne se pose pas (la base et le modele)', fichier: M1, pglite: true,
    avant: "v_data := public.pose_le_merci_a_son_jour(v_data, v_existant, public.porte_nombre(v_trace -> 'pourboireXof'));", apres: 'v_data := public.pose_le_merci_a_son_jour(v_data, v_existant, 0);',
    aussi: [{ fichier: MODELE, avant: '            const posesBouge = lesPosesAvecLeMerci(data, existant, neuve.pourboireXof);', apres: '            const posesBouge = lesPosesAvecLeMerci(data, existant, 0);' }] },
  { nom: 'M1 un versement relu pose une seconde ligne (la base et la regle pure)', fichier: M1, pglite: true,
    avant: "   where (x -> 'versementId') is distinct from to_jsonb(v_cle);", apres: '   where true;',
    aussi: [{ fichier: REGLE_PURE, avant: '.filter((x) => !(objet(x) && x.versementId === cle))', apres: '.filter(() => true)' }] },
  { nom: 'M1 la base pose le merci d une piece en devise', fichier: M1, pglite: true, avant: "  if jsonb_typeof(d -> 'fx') = 'object' or jsonb_typeof(v -> 'fx') = 'object'\n", apres: '  if false\n' },
  { nom: 'M1 la regle pure pose le merci d une piece en devise', fichier: REGLE_PURE, pglite: true, avant: '  if (objet(p.fx) || objet(v.fx) || v.method', apres: '  if (v.method' },
  { nom: 'M1 la base pose le merci de l avoir', fichier: M1, pglite: true, avant: "v ->> 'method' in ('Avoir', 'Acompte')", apres: "v ->> 'method' in ('Acompte')" },
  { nom: 'M1 l aide du merci reste ouverte a l equipe', fichier: M1, pglite: true, avant: 'revoke all on function public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision) from public, anon, authenticated;\n', apres: '' },
  { nom: 'M1 la porte de 0297 n est plus celle de 0266', fichier: M1, avant: "  if v_id = '' or length(v_id) > 200 then", apres: "  if v_id = '' or length(v_id) > 300 then" },
  /* M1, la garde de 0297 (contre-relecture, M-1). */
  { nom: 'M1 la garde ne reconnait plus la porte de 0297 (le rejeu s arreterait)', fichier: M1, avant: "'0991eca07b51241d2bc503aa154296d3')", apres: "'00000000000000000000000000000000')" },
  { nom: 'M1 la garde laisse passer une porte inconnue', fichier: M1, pglite: true, avant: '  if v_empreinte is null or v_empreinte not in (', apres: '  if v_empreinte is null and v_empreinte not in (' },
  { nom: 'M1 l equipe (MTN sur un compte de la Maison) pose son merci au jour des especes', fichier: M1, pglite: true,
    avant: "  v_caisse text := case when jsonb_typeof(v -> 'cashbox') = 'string' then v ->> 'cashbox' else '' end;",
    apres: "  v_caisse text := case when jsonb_typeof(v -> 'cashbox') = 'string' and v ->> 'cashbox' <> 'MoMoPay Maison MND' then v ->> 'cashbox' else '' end;" },
];

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' }, setInterval() { return 0; }, clearInterval() {} };
globalThis.document = { body: { dataset: {} }, addEventListener() {}, removeEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

/** Les retouches d'une panne : la sienne (un fichier, ou plusieurs qui portent le même texte) et celles qu'elle porte `aussi`. */
const retouchesDe = (panne) => (!panne ? [] : [
  ...[].concat(panne.fichier).map((fichier) => ({ fichier, avant: panne.avant, apres: panne.apres })),
  ...(panne.aussi ?? []),
]);

async function seance(panne, k) {
  const retouches = retouchesDe(panne);
  const posees = new Set();
  const lit = (f) => {
    let t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
    for (const [i, r] of retouches.entries()) {
      if (r.fichier !== f) continue;
      if (!t.includes(r.avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${f}`);
      t = t.split(r.avant).join(r.apres);
      posees.add(i);
    }
    return t;
  };
  const env = { ...process.env };
  const textes = path.join(travail, `textes-${k}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lit(f)]))));
  env.PORTE_TEXTES = textes;
  for (const [f, cle] of [[REG, 'PORTE_REGLER'], [WEB, 'PORTE_WEBHOOK'], [KTPE, 'PORTE_TPE']]) {
    const src = lit(f).replace(/^import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2';$/m, '');
    const { code } = await transform(src, { loader: 'ts', format: 'cjs', target: 'es2022' });
    const sortie = path.join(travail, `${cle}-${k}.cjs`);
    writeFileSync(sortie, code);
    env[cle] = sortie;
  }
  const bundle = path.join(travail, `harnais-${k}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-une-seule-porte.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: { js: BANNIERE },
    plugins: [{
      name: 'panne-en-memoire',
      setup(b) {
        const visees = retouches.map((r) => r.fichier).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('supabase/'));
        if (visees.length === 0) return;
        b.onLoad({ filter: /\.tsx?$/ }, (a) => {
          const rel = path.relative(racine, a.path).split(path.sep).join('/');
          if (!visees.includes(rel)) return undefined;
          return { contents: lit(rel), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
        });
      },
    }],
  });
  if (posees.size !== retouches.length) throw new Error(`panne « ${panne.nom} » : une retouche n'a pas été posée`);
  try {
    const sortie = execFileSync(process.execPath, [bundle], { env, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
    const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT '));
    if (!ligne) return { ko: 1, sortie };
    return { ...JSON.parse(ligne.slice(9)), sortie };
  } catch (e) {
    /* Le harnais tombé : c'est un cri, dit tel quel. */
    return { ko: 1, sortie: `${e?.stdout ?? ''}\n${e?.stderr ?? ''}\n${e?.message ?? e}`, tombe: true };
  }
}

let code = 0;
try {
  if (!prouve) {
    const r = await seance(null, 0);
    process.stdout.write(r.sortie.split('\n').filter((l) => !l.startsWith('RESULTAT ')).join('\n'));
    code = r.ko ? 1 : 0;
  } else {
    let prouvees = 0;
    let jouees = 0;
    /* `--seulement=mot,mot` : les seules pannes dont le nom porte un de ces mots ; `--montre` : la sortie d'une panne qui fait tomber le harnais. */
    const seulement = (process.argv.find((a) => a.startsWith('--seulement=')) ?? '').slice('--seulement='.length).split(',').filter(Boolean);
    for (const [i, panne] of PANNES.entries()) {
      if (seulement.length && !seulement.some((m) => panne.nom.includes(m))) continue;
      if (panne.pglite && !AVEC_PGLITE) { console.log(`SAUTE      ${panne.nom} (PGlite absent : BANC_PGLITE=…)`); continue; }
      jouees++;
      const r = await seance(panne, i + 1);
      const cris = r.sortie.split('\n').filter((l) => l.startsWith('ECHEC')).map((l) => l.slice(6, 90));
      const prouvee = r.ko > 0;
      if (prouvee) prouvees++;
      console.log(`${prouvee ? 'PROUVÉ    ' : 'NON PROUVÉ'} ${panne.nom}${r.tombe ? ' (le harnais tombe)' : ` (${cris.length} cri(s) : ${cris[0] ?? ''})`}`);
      if (r.tombe && process.argv.includes('--montre')) console.log(r.sortie.split('\n').filter((l) => !/^\s+at /.test(l)).slice(-25).join('\n'));
    }
    console.log(prouvees === jouees ? `PROUVÉ : ${prouvees}/${jouees} pannes font crier le banc.` : `NON PROUVÉ : ${jouees - prouvees} panne(s) passent le banc.`);
    code = prouvees === jouees ? 0 : 1;
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}
process.exit(code);
