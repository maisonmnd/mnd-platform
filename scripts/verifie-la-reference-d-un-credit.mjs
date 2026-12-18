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
const RECUS = 'src/shared/receipts.ts';
const MTN_PUR = 'src/shared/reference-mtn-pur.ts';
const MTN_APPEL = 'src/shared/reference-mtn.ts';
const LE_PAIEMENT = 'src/shared/le-paiement-pur.ts';
const RELEVE = 'src/shared/tpe-kkiapay.ts';
const SOIR = 'src/apps/trone/routes/finances/ARangerCeSoir.tsx';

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
  /* La contre-relecture : M3, G1, Q2, M2 (la règle) */
  ['un recu KkiaPay non verifie suffit a un credit', PUR, ' && (!!k.verifieeLe || !!k.choisi);', ';'],
  ['un recu KkiaPay non verifie se reserve pour un credit', PUR, "  if (!k.verifieeLe && !k.choisi) return { k: 'refus', message: k.injoignable ? KKIAPAY_INJOIGNABLE_POUR_UN_CREDIT : REFERENCE_EXIGEE.kkiapay };\n", ''],
  ['KkiaPay muet ne dit pas de reessayer', PUR, "  if (!v.ok && v.raison === 'injoignable') return KKIAPAY_INJOIGNABLE_POUR_UN_CREDIT;\n", ''],
  ['une reference inconnue de KkiaPay se garde pour un credit', PUR, "  if (!v.ok && v.raison === 'introuvable') return KKIAPAY_INTROUVABLE_POUR_UN_CREDIT;\n", ''],
  ['les recus pris par un credit oublient la forme', PUR, '    const n = normaliseLaReferenceKkiapay(l.id);\n    if (n) out.set(n, p);', "    const n = String(l.id ?? '');\n    if (n) out.set(n, p);"],
  ['les recus pris par un credit comptent un FedaPay', PUR, "    if (String(l.provider ?? '') !== 'kkiapay') continue;\n    const r = (l.rangeDe", '    const r = (l.rangeDe'],
  ['un porteur inconnu prend un recu', PUR, "    if (p !== 'contrat' && p !== 'carte' && p !== 'depot') continue;\n", '    if (!p) continue;\n'],
  ['trop tot perd son heure', PUR, "    ...(raison === 'trop_tot' && texte(d.liberableDes) && Number.isFinite(Date.parse(d.liberableDes as string)) ? { liberableDes: d.liberableDes as string } : {}),\n", ''],
  ['trop tot garde une heure illisible', PUR, ' && Number.isFinite(Date.parse(d.liberableDes as string)) ? { liberableDes', ' ? { liberableDes'],
  ['trop tot devient illisible', PUR, "'pas_a_vous', 'sans_qui', 'trop_tot'];", "'pas_a_vous', 'sans_qui'];"],
  ['trop tot ne dit pas le poste pas encore relie', PUR, ' : elle est peut-être écrite sur un poste pas encore relié.', '.'],
  ['la liste garde une piece', PUR, "    const p = r.porteur === 'contrat' || r.porteur === 'carte' || r.porteur === 'depot' ? r.porteur : null;", "    const p = (r.porteur as Exclude<Porteur, 'piece'>) || null;"],
  ['la liste garde une date illisible', PUR, ' || !Number.isFinite(Date.parse(cree)) || !Number.isFinite(Date.parse(des))) continue;', ') continue;'],
  ['Liberer se montre tout de suite', PUR, '  Date.parse(r.liberableDes) <= maintenantMs;', '  true;'],
  ['la carte neuve renait a chaque ouverture', PUR, '  if (id && Number.isFinite(le) && o.maintenantMs - le >= 0 && o.maintenantMs - le < CARTE_NEUVE_GARDEE_MS && !o.existe(id)) {', '  if (false) {'],
  ['la carte neuve reprend une carte vendue', PUR, ' && !o.existe(id)) {', ') {'],
  ['la carte neuve se garde sans fin', PUR, ' && o.maintenantMs - le < CARTE_NEUVE_GARDEE_MS', ''],
  ['une piece refusee par un credit dit de la liberer', MTN_PUR, "    ...(raison === 'prise' && !d.pieceId && PORTEURS_D_UN_CREDIT.includes(String(d.porteur ?? '')) ? { parUnCredit: true as const } : {}),\n", ''],
  ['le refus par un credit dit liberez-la', MTN_PUR, "  if (raison === 'prise' && o.parUnCredit) {", '  if (false) {'],
  ['le paiement oublie le credit qui tient la reference', LE_PAIEMENT, '{ enCours, parUnCredit }', '{ enCours }'],
  ['les encaissements comptent un recu pris par un credit', RECUS, "    if (p.rangeDe && typeof p.rangeDe === 'object' && p.rangeDe.credit) {\n      if (marque && marque.xof > 0) out.push(ligneARapprocher(`r-rap-${p.id}`, marque.xof, marque.raison));\n      continue;\n    }\n", '', true],
  /* L'appel */
  ['la reference du credit part brute', APPEL, 'p_ref: referenceGardee(o.fournisseur, o.ref),', 'p_ref: o.ref,'],
  ['une reference illisible part au serveur', APPEL, "  if (!referenceLisible(o.fournisseur, o.ref)) return { ok: false, raison: 'illisible' };\n", ''],
  ['hors ligne pris pour un refus', APPEL, "      if (estHorsLigne(error)) return { ok: false, raison: 'hors-ligne' };\n", ''],
  ['la base d avant 0299 prise pour un refus', APPEL, "      if (absente(error.message ?? '')) return { ok: false, raison: 'absente' };\n", ''],
  ['sans reponse a temps, pas de delai', APPEL, "erreur: 'le serveur n’a pas répondu à temps', delai: true }", "erreur: 'le serveur n’a pas répondu à temps' }"],
  ['la maison du poste ne part pas', APPEL, 'p_branch_id: o.branchId ?? null,', 'p_branch_id: null,'],
  ['la liberation oublie le fournisseur', APPEL, '{ p_fournisseur: fournisseur, p_versement_id: versementId }', "{ p_fournisseur: 'mtn', p_versement_id: versementId }"],
  ['la liberation en fermant sans keepalive', APPEL, '      keepalive: true,\n', ''],
  ['la liberation en fermant sans jeton', APPEL, 'authorization: `Bearer ${jeton}`', 'authorization: `Bearer ${cleAnonyme}`'],
  ['le jeton de l ancien tiroir se perd', APPEL, '    const s = (brut && (brut.currentSession as Record<string, unknown> | undefined)) ?? brut;', '    const s = brut;'],
  ['la liste du credit lue telle quelle', APPEL, '    return lesReferencesEnSuspensLues(data);', '    return data as ReferenceDUnCreditEnSuspens[];'],
  ['la liste du credit oublie le fournisseur', APPEL, '{ p_fournisseur: null, p_minutes: minutes }', '{ p_minutes: minutes }'],
  ['la liste MTN retire les credits', MTN_APPEL, "      .filter((r) => typeof r.ref_normalisee === 'string' && typeof r.versement_id === 'string')", "      .filter((r) => typeof r.ref_normalisee === 'string' && typeof r.versement_id === 'string' && typeof r.piece_id === 'string')"],
  ['le releve redemande une table absente', RELEVE, ' { if (minuterie) clearInterval(minuterie); minuterie = undefined; return; }', ' { return; }'],
  ['le releve garde les plus vieilles', RELEVE, "\n        .order('cree_le', { ascending: false }).limit(500);", '.limit(500);'],
  /* Les reçus KkiaPay proposés */
  ['les reservations ne comptent pas dans les recus', TPE, '  for (const r of autres) ajoute(r);\n', ''],
  ['la forme normalisee ne se reconnait pas', TPE, '    const n = normaliseLaReferenceKkiapay(r);\n    if (n) s.add(n);\n', ''],
  ['le poste garde « rcp_ »', TPE, ".replace(/^rcp_/i, '')", ''],
  ['le poste prend un point', TPE, '/^[A-Z0-9_-]{6,64}$/.test(normaliseLaReferenceKkiapay(s))', '/^[A-Z0-9_.-]{6,64}$/.test(normaliseLaReferenceKkiapay(s))'],
  /* L'essai */
  ['l essai ne porte plus la migration', ESSAI, 'revoke all on public.references_kkiapay from public, anon, authenticated;', 'revoke all on public.references_kkiapay from public, anon;'],
  ['l essai ne dit pas TIENT', ESSAI, "raise exception 'ESSAI 0299 : TIENT", "raise exception 'ESSAI 0299 : TOMBE"],
  /* La vente */
  ['la vente ne rend pas la reference d un credit', CAISSE, 'if (enFermant) libereLaReferenceDuCreditEnFermant(f, id); else void libereLaReferenceDuCredit(f, id);', ''],
  ['la page fermee libere sans keepalive', CAISSE, 'if (enFermant) libereLaReferenceDuCreditEnFermant(f, id); else ', ''],
  ['la vente quittee ne rend pas la reference d un credit', CAISSE, 'for (const [id, f] of reserveesDuCredit.current) if (!enVol.current.has(id)) void libereLaReferenceDuCredit(f, id);', ''],
  ['la vente quittee rend la reference en vol', CAISSE, 'for (const [id, f] of reserveesDuCredit.current) if (!enVol.current.has(id)) void', 'for (const [id, f] of reserveesDuCredit.current) void'],
  ['la page fermee rend la reference en vol', CAISSE, 'if (enVol.current.has(id)) continue;', ''],
  ['l echeance n est pas marquee en vol', CAISSE, 'if (porteurV5) enVol.current.add(porteurV5.versementId);', ''],
  ['un echec en vol garde la reference', CAISSE, 'if (porteurV5 && fournV5 && !r.ok) void libereLaReferenceDuCredit(fournV5, porteurV5.versementId);', ''],
  ['la carte neuve renait au rechargement', CAISSE, '      id = c.id;\n', ''],
  ['la carte vendue garde son identifiant', CAISSE, 'if (cleDeLaCarteNeuve.current) { try { localStorage.removeItem(cleDeLaCarteNeuve.current); }', 'if (false) { try { localStorage.removeItem(cleDeLaCarteNeuve.current); }'],
  ['la trace ne sait pas qu elle sert un credit', CAISSE, ' pourUnCredit={!!genreV5}', ''],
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
  ['la vente propose un recu reserve', TRACE, '...(dejaDansLePaiement ?? []), ...reservees, ...prisParUnCredit.keys()]', '...(dejaDansLePaiement ?? []), ...prisParUnCredit.keys()]'],
  ['la vente propose un recu marque par un credit', TRACE, ', ...reservees, ...prisParUnCredit.keys()]', ', ...reservees]'],
  ['le refus ne nomme pas le credit', TRACE, "          : credit ? (quiLaTient({ porteur: credit }) ?? 'une échéance, une carte cadeau ou un avoir versé')\n", ''],
  ['KkiaPay muet se garde pour un credit', TRACE, '    } else if (pourUnCredit) {', '    } else if (false) {'],
  ['le credit dit a pointer le soir', TRACE, '{k?.injoignable && (pourUnCredit\n        ? <span role="status"', '{k?.injoignable && (false\n        ? <span role="status"'],
  ['les references en suspens montrees a l equipe', SOIR, '{direction && <LesReferencesEnSuspens aujourdhui={aujourdhui} />}', '<LesReferencesEnSuspens aujourdhui={aujourdhui} />'],
  ['Liberer se montre avant six heures', SOIR, '{pret && <button type="button" className="lj-g"', '{true && <button type="button" className="lj-g"'],
  ['le refus de la liberation se tait', SOIR, ' : ditLeRefusDuCredit(v, r.fournisseur));', " : 'Refusé.');"],
  ['le TPE de poche propose un recu reserve', POCHE, 'refsDejaPrises(pieces, reserveesKkiapay)', 'refsDejaPrises(pieces)'],
  /* La base (0299) */
  ['la garde laisse passer une fonction changee', MIG, "if v_e is null or v_e not in ('418ba32d9f6794e88916508c7e6ff655', 'cea74c2bfbf7923802ffb8c94e261985') then", 'if false then', true],
  ['la garde oublie sa propre empreinte', MIG, "'d9d78eefde7bb47c975e7e9b0cd587ad', '98eff528af14b8f22c5f8331f2c35382'", "'d9d78eefde7bb47c975e7e9b0cd587ad', '00000000000000000000000000000000'", true],
  ['la base garde « rcp_ »', MIG, "'\\s', '', 'g'), '^rcp_', '', 'i'))", "'\\s', '', 'g'), '^xx_', '', 'i'))", true],
  ['la carte a regler se dit ecrite', MIG, "not in ('', 'a-regler', 'annulee')", "not in ('')", true],
  ['la carte reglee avec un autre credit se dit ecrite', MIG, "where c.id = p_porteur_id and c.data ->> 'creditId' = p_versement_id", 'where c.id = p_porteur_id', true],
  ['le depot ne se juge pas au registre', MIG, "    when 'depot' then exists (\n        select 1 from public.credit_movements m\n         where m.id = p_versement_id\n           and coalesce(m.data ->> 'holderType', '') || ':' || coalesce(m.data ->> 'holderId', '') = p_porteur_id)\n", '', true],
  ['le depot ecrit sous un autre compte', MIG, "\n           and coalesce(m.data ->> 'holderType', '') || ':' || coalesce(m.data ->> 'holderId', '') = p_porteur_id)", ')', true],
  ['la carte ecrite par le credit d une autre', MIG, "\n           and ((m.data ->> 'holderType' = 'carte' and m.data ->> 'holderId' = p_porteur_id)\n                or exists (select 1 from public.cartes_cadeaux c where c.id = p_porteur_id and c.data ->> 'creditId' = p_versement_id)))", ')', true],
  ['le contrat ne se juge pas par sa piece de formule', MIG, "         where (i.id = (select s.data ->> 'invoiceId' from public.subscribers s where s.id = p_porteur_id)\n                or i.data ->> 'subId' = p_porteur_id)\n", '         where false\n', true],
  ['la piece nommee par le contrat oubliee', MIG, "(i.id = (select s.data ->> 'invoiceId' from public.subscribers s where s.id = p_porteur_id)\n                or ", '(', true],
  ['la piece qui nomme le contrat oubliee', MIG, "\n                or i.data ->> 'subId' = p_porteur_id)", ')', true],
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
  ['une collegue libere la reservation d une autre', MIG, '  if not v_auteur and (v_serveur or not public.est_direction()) then', '  if false then', true],
  ['la direction ne libere pas', MIG, '  if not v_auteur and (v_serveur or not public.est_direction()) then', '  if not v_auteur then', true],
  ['l equipe libere la reservation d une collegue comme la sienne', MIG, '(not v_serveur and v_t.cree_par is not distinct from auth.uid())', '(not v_serveur)', true],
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
  ['un autre declarant libere la reservation du serveur', MIG, '(v_serveur and v_t.cree_par is null and v_t.declare_par is not distinct from v_par)', '(v_serveur)', true],
  /* La contre-relecture : G1, M1, Q2, m2, M2 (la base) */
  ['la marque ne se pose pas', MIG, "  if v_fourn = 'kkiapay' and v_porteur <> 'piece' then\n    perform public.marque_le_registre_d_un_credit(v_ref, v_porteur, v_pid, v_vers);\n  end if;\n", '', true],
  ['la marque ne se pose pas au reessai', MIG, "      -- Le même versement, rejoué : la ligne du registre arrivée depuis se marque.\n      if v_fourn = 'kkiapay' and coalesce(v_t.porteur, 'piece') <> 'piece' then\n        perform public.marque_le_registre_d_un_credit(v_ref, v_t.porteur, v_t.porteur_id, v_vers);\n      end if;\n", '', true],
  ['la marque d un credit se dit en ligne', MIG, "       and coalesce(p.data #>> '{rangeDe,credit,versementId}', '') = ''\n", '', true],
  ['la marque ecrase une autre cible', MIG, "     and (coalesce(btrim(p.data ->> 'cibleVisee'), '') = '' or p.data ->> 'cibleVisee' like 'credit:%')\n", '', true],
  ['la marque prend un paiement en ligne', MIG, "     and (coalesce(btrim(p.data ->> 'partnerId'), '') = '' or p.data ->> 'partnerId' like 'tpa-%')\n", '', true],
  ['la marque prend un FedaPay', MIG, "     and coalesce(p.data ->> 'provider', '') = 'kkiapay'\n     and (coalesce(btrim(p.data ->> 'cibleVisee'), '') = ''", "     and (coalesce(btrim(p.data ->> 'cibleVisee'), '') = ''", true],
  ['la marque se compare brute', MIG, "   where public.normalise_reference_kkiapay(p.id) = p_ref\n     and coalesce(p.data ->> 'provider', '') = 'kkiapay'\n     and (coalesce(btrim(p.data ->> 'cibleVisee'), '') = ''", "   where p.id = p_ref\n     and coalesce(p.data ->> 'provider', '') = 'kkiapay'\n     and (coalesce(btrim(p.data ->> 'cibleVisee'), '') = ''", true],
  ['la marque ne tombe pas a la liberation', MIG, "  if v_fourn = 'kkiapay' then\n    perform public.demarque_le_registre_d_un_credit(v_t.ref_normalisee, v_vers);\n  end if;\n", '', true],
  ['la marque ne tombe pas au changement de reference', MIG, "    if v_fourn = 'kkiapay' then\n      perform public.demarque_le_registre_d_un_credit(v_a.ref_normalisee, v_vers);\n    end if;\n", '', true],
  ['la demarque efface une autre part', MIG, "           when ((p.data -> 'rangeDe') - 'credit') = '{}'::jsonb and coalesce(p.data ->> 'cibleVisee', '') like 'credit:%'", '           when true', true],
  ['la demarque prend la marque d un autre credit', MIG, "\n     and p.data #>> '{rangeDe,credit,versementId}' = p_versement_id;", ';', true],
  ['la liberation juge sans attendre le contrat', MIG, '\n  perform public.attends_le_porteur(v_t.porteur, v_t.porteur_id);\n  if public.reference_ecrite', '\n  if public.reference_ecrite', true],
  ['la reservation juge sans attendre le contrat', MIG, '\n    perform public.attends_le_porteur(v_t.porteur, v_t.porteur_id);\n', '\n', true],
  ['le changement de reference juge sans attendre', MIG, '    perform public.attends_le_porteur(v_a.porteur, v_a.porteur_id);\n', '', true],
  ['l attente ne prend pas la ligne du contrat', MIG, '    perform 1 from public.subscribers where id = p_porteur_id for share;', '    null;', true],
  ['l attente prend aussi la carte', MIG, "  if coalesce(p_porteur, '') = 'contrat' and coalesce(p_porteur_id, '') <> '' then", "  if coalesce(p_porteur_id, '') <> '' then", true],
  ['la direction libere tout de suite la carte d une autre', MIG, "  if not v_auteur and coalesce(v_t.porteur, 'piece') in ('carte', 'depot') and v_t.cree_le > now() - interval '6 hours' then", '  if false then', true],
  ['l autrice attend six heures', MIG, "  if not v_auteur and coalesce(v_t.porteur, 'piece') in ('carte', 'depot') and v_t.cree_le", "  if coalesce(v_t.porteur, 'piece') in ('carte', 'depot') and v_t.cree_le", true],
  ['le contrat attend six heures', MIG, "coalesce(v_t.porteur, 'piece') in ('carte', 'depot') and v_t.cree_le", "coalesce(v_t.porteur, 'piece') in ('carte', 'depot', 'contrat') and v_t.cree_le", true],
  ['trop tot ne dit pas son heure', MIG, "'liberableDes', to_char(", "'liberable', to_char(", true],
  ['la carte se reprend', MIG, "       and v_porteur in ('piece', 'contrat')\n", '', true],
  ['la liste montre tout a l equipe', MIG, '   where public.est_direction()\n     and (p_fournisseur is null', '   where public.is_staff()\n     and (p_fournisseur is null', true],
  ['la liste MTN montre les pieces', MIG, "        from public.references_mtn r where r.porteur <> 'piece'", '        from public.references_mtn r where true', true],
  ['la liste KkiaPay montre les pieces', MIG, "        from public.references_kkiapay k where k.porteur <> 'piece'", '        from public.references_kkiapay k where true', true],
  ['la liste montre un credit ecrit', MIG, '     and not public.reference_ecrite_selon_le_porteur(x.porteur, x.porteur_id, null, x.versement_id)\n', '', true],
  ['la liste ignore le fournisseur', MIG, '     and (p_fournisseur is null or x.fournisseur = lower(btrim(p_fournisseur)))\n', '', true],
  ['la liste ignore l age', MIG, '     and x.cree_le <= now() - make_interval(mins => greatest(coalesce(p_minutes, 15), 0))\n', '', true],
  ['la liste ne dit pas qui', MIG, "coalesce(nullif(btrim(s.name), ''), x.declare_par, '') as qui", "'' as qui", true],
  ['la liste dit libre tout de suite la carte', MIG, "case when x.porteur in ('carte', 'depot') then x.cree_le + interval '6 hours' else x.cree_le end as liberable_des", 'x.cree_le as liberable_des', true],
  ['anon lit la liste de la direction', MIG, 'revoke all on function public.references_d_un_credit_en_suspens(text, integer) from public, anon, authenticated;', 'revoke all on function public.references_d_un_credit_en_suspens(text, integer) from authenticated;', true],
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
   prennent `./supabase` ; le harnais le pilote (`__fauxSupabase`). La porte
   de la base et le tiroir de la session : inventés (la libération en
   fermant la page, M2) ; le magasin des paiements (receipts) les importe aussi. */
const FAUX_SUPABASE = `export const supabase = { rpc: (...a) => globalThis.__fauxSupabase.rpc(...a), from: (...a) => globalThis.__fauxSupabase.from(...a) };
export const isRemote = false;
export const adresseDesFonctions = null;
export const adresseDuRest = 'http://banc/rest/v1';
export const cleAnonyme = 'cle-publique-du-banc';
export const cleDeSession = 'sb-banc-auth-token';
export const reglagesDeLaConnexion = async () => null;`;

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
globalThis.document = globalThis.document ?? { body: { dataset: {} }, hidden: true, visibilityState: 'hidden', addEventListener() {}, removeEventListener() {} };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
    },
    plugins: [{
      name: 'faux-supabase-et-panne',
      setup(b) {
        /* Le faux client pour les appels éprouvés ici seulement ; le reste (le
           registre des reçus, ses magasins) garde le vrai module, sans clés :
           aucun client, rien ne se synchronise. */
        b.onResolve({ filter: /^\.\/supabase$/ }, (args) => {
          const rel = path.relative(racine, args.importer).split(path.sep).join('/');
          return ['src/shared/reference-d-un-credit.ts', 'src/shared/reference-mtn.ts'].includes(rel) ? { path: 'faux-supabase', namespace: 'faux' } : null;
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
