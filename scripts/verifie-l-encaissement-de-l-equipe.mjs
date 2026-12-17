import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* L'ENCAISSEMENT PAR L'EQUIPE, EPROUVE (3 decembre 2026, lot 3 des demandes
   de l'equipe a Opale). `node scripts/verifie-l-encaissement-de-l-equipe.mjs`
   lance le harnais ; `--prouve` le relance sur chaque panne ci-dessous, et
   chaque panne doit le faire crier. Les pannes vivent dans la memoire du
   bundle (un greffon d'esbuild remplace le texte lu) ou dans une copie hors
   du depot pour les fichiers que le harnais LIT : rien de l'arbre partage ne
   bouge. Avec BANC_PGLITE, la 0271 se joue (et ses pannes crient). */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/encaissement-de-l-equipe-pur.ts';
const FN = 'supabase/functions/whatsapp-automate/index.ts';
const POSTE = 'src/apps/trone/shell/useLesEncaissementsDeLEquipe.ts';
const SQL = 'supabase/migrations/0271_l_encaissement_de_l_equipe.sql';

const PANNES = [
  { nom: 'un moyen inconnu se lit', fichier: PUR, r: [["  const moyen: MoyenDitEnc = moyens.includes(b.moyen as MoyenDitEnc) ? (b.moyen as MoyenDitEnc) : 'inconnu';", '  const moyen = String(b.moyen) as MoyenDitEnc;']] },
  { nom: 'un montant negatif se lit', fichier: PUR, r: [['  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;', '  return Number.isFinite(n) ? Math.round(n) : 0;']] },
  { nom: 'bonjour coute un appel', fichier: PUR, r: [['  return (montant || francs) && (argent || francs);', '  return true;']] },
  { nom: 'un annule s encaisse', fichier: PUR, r: [["  let vus = o.rdvs.filter((r) => r.status === 'confirmé' || r.status === 'honoré');", '  let vus = [...o.rdvs];']] },
  { nom: 'un honore passe devant un confirme', fichier: PUR, r: [["  if (vus.some((r) => r.status === 'confirmé')) vus = vus.filter((r) => r.status === 'confirmé');\n", '']] },
  { nom: 'toutes les notes gardees', fichier: PUR, r: [['    vus = notes.filter((x) => x.n === meilleure).map((x) => x.r);', '    vus = notes.map((x) => x.r);']] },
  { nom: 'sans nom ni heure, tout le jour', fichier: PUR, r: [["  } else {\n    return { genre: 'introuvable' };\n  }", '  } else {\n  }']] },
  { nom: 'une piece annulee compte', fichier: PUR, r: [["(p.kind ?? 'facture') === 'facture' && p.status !== 'annulée');", "(p.kind ?? 'facture') === 'facture');"]] },
  { nom: 'le reste oublie la remise globale en francs', fichier: PUR, r: [['(1 - nombreEnc(p.globalDiscountPct) / 100)) - nombreEnc(p.globalDiscountXof));', '(1 - nombreEnc(p.globalDiscountPct) / 100)));']] },
  { nom: 'deja regle passe', fichier: PUR, r: [["  if (reste <= 0) return { cas: 'deja-regle' };\n", '']] },
  { nom: 'le plafond en francs oublie', fichier: PUR, r: [['    if (o.remisePct > plafondPct || remiseXof > plafondXof) return', '    if (o.remisePct > plafondPct) return']] },
  { nom: 'une seconde remise passe', fichier: PUR, r: [["    if (o.remiseDejaLa) return { cas: 'remise-a-la-direction', remiseXof, plafondXof, pourquoi: 'deja-une-remise' };\n", '']] },
  { nom: 'le pourboire compte dans la note', fichier: PUR, r: [['  const noteXof = Math.max(0, Math.round(o.montantXof) - pourboireXof);', '  const noteXof = Math.max(0, Math.round(o.montantXof));']] },
  { nom: 'une remise possible au-dela de la moitie', fichier: PUR, r: [['remisePossible: remiseXof === 0 && !o.remiseDejaLa && ecartXof <= plafondXof };', 'remisePossible: remiseXof === 0 && !o.remiseDejaLa };']] },
  { nom: 'le MoMo de la Maison a remettre', fichier: PUR, r: [["(m === 'especes' ? 'especes' : m === 'momo-employe' ? 'mtn-employe' : null);", "(m === 'especes' ? 'especes' : m === 'momo-employe' || m === 'momo' ? 'mtn-employe' : null);"]] },
  { nom: 'un bouton sans prefixe enc', fichier: PUR, r: [['const ID_DE_L_ENC = /^enc-[A-Za-z0-9_.:-]{1,160}$/;', 'const ID_DE_L_ENC = /^.{1,160}$/;']] },
  { nom: 'une reservation fraiche se reprend', fichier: PUR, r: [['  return !Number.isFinite(t) || maintenantMs - t >= ATTENTE_DU_POSTE_MS;', '  return true;']] },
  { nom: 'le recapitulatif oublie le pourboire', fichier: PUR, r: [['    ...(o.pourboireXof > 0 ? [`· pourboire : ${francsEnc(o.pourboireXof)} ;`] : []),\n', '']] },
  { nom: 'le tri ne laisse pas passer l encaissement', fichier: FN, r: [['const demandeOuArgent = ressembleAUneDemande(texte) || ressembleAUnEncaissement(texte);', 'const demandeOuArgent = ressembleAUneDemande(texte);']] },
  /* Lot 3b. */
  { nom: 'le compte non dit se devine', fichier: PUR, r: [["  return comptes.length === 1 ? comptes[0].moyen : 'mtn-maison';", '  return comptes[0].moyen;']] },
  { nom: 'la caisse du MoMoPay change', fichier: PUR, r: [["method: 'MTN MoMo', cashbox: 'MoMoPay Maison MND' }", "method: 'MTN MoMo', cashbox: 'MTN Collection' }"]] },
  { nom: 'une reference refusee prouve', fichier: PUR, r: [['  if (ref && o.reservee && !o.refusee) return { ref, lue:', '  if (ref) return { ref, lue:']] },
  { nom: 'un numero de telephone passe pour une reference', fichier: PUR, r: [['const estUnNumeroEnc = (r: string): boolean => /^(229)?01[0-9]{8}$/.test(r);', 'const estUnNumeroEnc = (r: string): boolean => r === "";']] },
  { nom: 'un montant repond a la reference', fichier: PUR, r: [['  if (o.reponse && /\\d\\s?(f|fcfa|cfa|francs?|xof)\\b/.test(plat)) return null;\n', '']] },
  { nom: 'l erreur passe la porte', fichier: PUR, r: [['    montantXof: o.arrete.noteXof + o.arrete.pourboireXof,', '    montantXof: o.arrete.totalXof,']] },
  { nom: 'la ligne sans sa trace momo', fichier: PUR, r: [[", trace: { momo: o.momo },\n    },", ',\n    },']] },
  { nom: 'le versement recopie deux fois', fichier: PUR, r: [['  if (payes.some((x) => x && x.id === v.id)) return d;\n', '']] },
  { nom: 'pourboire et reste du passent', fichier: PUR, r: [['export const pourboireEtResteDuEnc = (a: ArreteEnc): boolean => a.resteDuXof > 0 && a.pourboireXof > 0;', 'export const pourboireEtResteDuEnc = (a: ArreteEnc): boolean => a.resteDuXof < 0;']] },
  { nom: 'le serveur dit une reponse inconnue ok', fichier: PUR, r: [["  if (d.ok === true) return { ok: true, deja: d.deja === true, ref: String(d.ref ?? '') };", "  if (d.ok !== false) return { ok: true, deja: d.deja === true, ref: String(d.ref ?? '') };"]] },
  { nom: 'la porte sans relire le reste', fichier: FN, r: [['!== arrete.noteXof + arrete.resteDuXof) return await rate(TEXTE_NOTE_BOUGEE_ENC);', '!== -1) return await rate(TEXTE_NOTE_BOUGEE_ENC);']] },
  { nom: 'la porte sans tenir la reference', fichier: FN, r: [['    if (!v?.ok) return await rate(`${texteDuRefusMtnEnc(', '    if (false) return await rate(`${texteDuRefusMtnEnc(']] },
  { nom: 'Corriger garde la reference', fichier: FN, r: [['    if (ok) await libereLaReferenceEncWa(c.sb, l);\n', '']] },
  { nom: 'le serveur reserve sans dire qui', fichier: FN, r: [["    p_branch_id: l.branch_id, p_par: parDeLaDeclarationEnc(l.staff_id, String(l.data?.parQui ?? '')),", '    p_branch_id: l.branch_id,']] },
  { nom: 'un autre membre repond a la reference', fichier: FN, r: [['if (attend && reponse && attend.staff_id === qui.staffId) {', 'if (attend && reponse) {']] },
  { nom: 'le MoMo de la Maison passe par les especes', fichier: FN, r: [['  if (estUnMoyenDeLaMaisonEnc(moyenDeLaLigneEnc(l))) return await inscrisLeMtnDeLaMaisonWa(k, l, arrete);\n', '']] },
  { nom: 'l honneur oublie le versement', fichier: FN, r: [['const d = en.versement && l.piece_id ? rdvAvecLeVersementEnc(row.data, en.versement, l.piece_id) : row.data;', 'const d = row.data;']] },
  { nom: 'le compte choisi par un autre', fichier: FN, r: [["l.staff_id !== c.qui.staffId || l.etat !== 'a-confirmer' || moyenDeLaLigneEnc(l) !== 'mtn-maison'", "l.etat !== 'a-confirmer' || moyenDeLaLigneEnc(l) !== 'mtn-maison'"]] },
  { nom: 'Confirmer sans reference', fichier: FN, r: [['(estUnMoyenDeLaMaisonEnc(moyenDit) && (!momoSuffitEnc(d.momo) || pourboireEtResteDuEnc(arrete)))) return', '(estUnMoyenDeLaMaisonEnc(moyenDit) && pourboireEtResteDuEnc(arrete))) return']] },
  { nom: 'le recapitulatif avant la reference', fichier: FN, r: [['    if (!momoSuffitEnc(d.momo)) return await prendsLaReferenceEncWa(k, l, d.referenceLue ? null : referenceOuMotEnc(d.reference));\n', '']] },
  /* Lot 3e. */
  { nom: 'le rendez-vous ne garde pas l encaissement', fichier: FN, r: [['demande: l.id, le, ...(en.encaisse ?? {}) },', 'demande: l.id, le },']] },
  { nom: 'l erreur se tait dans En direct', fichier: 'src/shared/perle-pur.ts', r: [['      ...(g.erreurXof ? [`dont ${francsDits(g.erreurXof)} reçus en trop, à rendre`] : []),\n', '']] },
  { nom: 'les gestes d hier comptent', fichier: 'src/shared/perle-pur.ts', r: [['    if (e?.le && jourACotonouPerle(e.le) === jour) {', '    if (e?.le) {']] },
  { nom: 'En direct oublie l equipe', fichier: 'src/shared/perle-pur.ts', r: [['  for (const g of f.parLEquipe ?? []) lignes.push(ligneDuGesteDeLEquipe(g));\n', '']] },
  { nom: 'effacer se tait sur l encaissement de l equipe', fichier: PUR, r: [['  if (!e?.prenom) return \'\';', "  if (e || !e) return '';"]] },
  { nom: 'le Carnet efface sans le dire', fichier: 'src/apps/trone/routes/clients/Carnet.tsx', r: [['suite: [encaisseParLEquipeAvantDEffacer(a), ', 'suite: [']] },
  { nom: 'la fiche efface sans le dire', fichier: 'src/apps/trone/routes/clients/_shared.tsx', r: [['suite: [encaisseParLEquipeAvantDEffacer(appt), ', 'suite: [']] },
  { nom: 'la fiche ne dit pas ce que l equipe a fait', fichier: 'src/apps/trone/routes/clients/_shared.tsx', r: [['              {lignes.map((t) => <span key={t}>{t}</span>)}\n', '']] },
  { nom: 'le recapitulatif sans condition', fichier: FN, r: [["  if (!(await avanceLEncWa(sb, id, l.etat, 'a-confirmer', data))) return { pris: true };\n", "  await avanceLEncWa(sb, id, l.etat, 'a-confirmer', data);\n"]] },
  { nom: 'avancer sans condition', fichier: FN, r: [[".eq('id', id).eq('etat', de).select('id');", ".eq('id', id).select('id');"]] },
  { nom: 'Confirmer ecrit sans prendre la declaration', fichier: FN, r: [["  if (!(await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-remettre', { ...d, arrete }))) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);\n", '']] },
  { nom: 'la ligne passe pour une ligne du TPE', fichier: FN, r: [["statut: 'a-remettre', source: 'whatsapp', moyen,", "statut: 'a-remettre', moyen,"]] },
  { nom: 'le pourboire monte sur la piece', fichier: FN, r: [['montant_xof: arrete.noteXof, pourboire_xof: arrete.pourboireXof,', 'montant_xof: arrete.totalXof, pourboire_xof: arrete.pourboireXof,']] },
  /* Lot 3c. */
  { nom: 'un surplus sans choix s inscrit', fichier: PUR, r: [["    return null;\n  }\n  if (p.cas === 'manque') {", "    return fait(p.noteXof, p.pourboireXof, 0, p.remiseXof, 0);\n  }\n  if (p.cas === 'manque') {"]] },
  { nom: 'la remise impossible passe', fichier: PUR, r: [["if (choix === 'remise' && p.remisePossible)", "if (choix === 'remise')"]] },
  { nom: 'l erreur monte sur la piece', fichier: PUR, r: [["if (choix === 'erreur') return fait(p.noteXof, p.pourboireXof, p.ecartXof, p.remiseXof, 0);", "if (choix === 'erreur') return fait(p.noteXof + p.ecartXof, p.pourboireXof, 0, p.remiseXof, 0);"]] },
  { nom: 'le geste de la Maison ne compte pas', fichier: PUR, r: [['(!!piece.gesteDeLaMaison || n(piece.globalDiscountXof) > 0', '(n(piece.globalDiscountXof) > 0']] },
  { nom: 'la famille ne compte pas', fichier: PUR, r: [['code || !!r.remiseFamille || famille > 0 || main', 'code || main']] },
  { nom: 'la remise s inscrit sans le Trone', fichier: FN, r: [['if (arrete.remiseXof > 0 && d.gestePose !== true) {', 'if (false) {']] },
  { nom: 'le reste apres le geste n est pas relu', fichier: FN, r: [['if (Math.round(Number(l.reste_vu_xof) || 0) !== arrete.noteXof + arrete.resteDuXof) {', 'if (false) {']] },
  { nom: 'apres le geste, la direction ne sait rien', fichier: FN, r: [['  if (r.alerte) await alerteALaDirectionEncWa(r.alerte);\n', '']] },
  { nom: 'un choix sans condition', fichier: FN, r: [["  if (!(await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-confirmer', data))) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);\n  return await montreLaDeclarationEncWa(k, { ...l, data }, p);", "  if (!(await Promise.resolve(true))) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);\n  return await montreLaDeclarationEncWa(k, { ...l, data }, p);"]] },
  { nom: 'le bouton Remise toujours', fichier: FN, r: [["...(p.remisePossible ? [{ id: idDuBoutonDeLEncaissement('remise', l.id), titre: 'Remise' }] : []),", "{ id: idDuBoutonDeLEncaissement('remise', l.id), titre: 'Remise' },"]] },
  { nom: 'le geste pose deux fois', fichier: POSTE, r: [['fraiche.gesteDeLaMaison?.demande === l.id : !!fraiche.gesteDeLaMaison;', 'fraiche.gesteDeLaMaison?.demande === l.id : false;']] },
  /* Lot 3d. */
  { nom: 'la seconde remise accordee posee deux fois', fichier: POSTE, r: [['const dejaPose = accordee ? fraiche.gesteDeLaMaison?.demande === l.id :', 'const dejaPose = accordee ? false :']] },
  { nom: 'l accord ne compte pas', fichier: PUR, r: [['  return partageDeLaDeclaration(oui ? { ...o, remiseDejaLa: false, plafondPct: 100 } : o);', '  return partageDeLaDeclaration(o);']] },
  { nom: 'Refuser vaut Accepter', fichier: PUR, r: [["  return { oui: p[0] === 'A', id: p[1] };", '  return { oui: true, id: p[1] };']] },
  { nom: 'la remise hors regle s annule encore', fichier: FN, r: [['    return await demandeLaRemiseALaDirectionWa(k, l, p);', "    await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'annule'); return { pris: true };"]] },
  { nom: 'le Trone accorde sans la direction', fichier: FN, r: [['if (errDir || estDir !== true) return jsonCors(', 'if (false) return jsonCors(']] },
  { nom: 'un autre numero accorde', fichier: FN, r: [['if (!direction.some((x) => x.teamId === c.qui.staffId)) {', 'if (false) {']] },
  { nom: 'deux reponses de la direction', fichier: FN, r: [[" || !l.data?.aAccorder || l.data?.accord) return", ' || !l.data?.aAccorder) return']] },
  { nom: 'WhatsApp fenetre fermee', fichier: FN, r: [['if (await fenetreOuverteWa(k.sb, dir.numero, ms)) {', 'if (true) {']] },
  { nom: 'la direction sans alerte', fichier: FN, r: [["  await alerteALaDirectionEncWa({ titre: 'Une remise à accorder', corps, url: '/trone/#/demander-a-perle' });\n", '']] },
  { nom: 'la ligne oublie l accord', fichier: FN, r: [['  }, d.accord);', '  });']] },
  { nom: 'la carte n est pas dans En direct', fichier: 'src/apps/trone/routes/pilotage/DemanderAPerle.tsx', r: [['          <RemisesAAccorder />\n', '']] },
  { nom: 'l honneur sans condition', fichier: FN, r: [[".eq('id', l.rdv_id).eq('updated_at', row.updated_at).select('id');", ".eq('id', l.rdv_id).select('id');"]] },
  { nom: 'un annule s honore', fichier: FN, r: [["if (d.status !== 'confirmé' && d.status !== 'honoré') return false;", 'if (false) return false;']] },
  { nom: 'un autre numero confirme', fichier: FN, r: [['cleWa(l.numero) !== cleWa(c.o.numero) || l.staff_id !== c.qui.staffId', 'false']] },
  { nom: 'le lien s inscrit a la main', fichier: FN, r: [["  if (enc.moyen === 'lien') return await dit(TEXTE_LIEN_PAS_VU_ENC);\n", '']] },
  { nom: 'la declaration honore deja', fichier: FN, r: [["  dis('encaissement · declare', { avecPiece: !!piece, moyen });", "  dis('encaissement · declare', { avecPiece: !!piece, moyen }); void honoreLeRdvEncWa;"]] },
  { nom: 'la copie derive', fichier: FN, r: [['export const PLAFOND_DE_LA_REMISE_PCT = 50;', 'export const PLAFOND_DE_LA_REMISE_PCT = 60;']] },
  /* Vague C (17 décembre 2026) : l'enveloppe de 0299 garde les noms que la fonction envoie. */
  { nom: '[C] l enveloppe de 0299 renomme un parametre', fichier: 'supabase/migrations/0299_la_reference_d_un_credit.sql', r: [['  p_ref text, p_versement_id text, p_piece_id text, p_lue text default', '  p_reference text, p_versement_id text, p_piece_id text, p_lue text default']] },
  { nom: '[C] l enveloppe de 0299 ne passe plus par la piece', fichier: 'supabase/migrations/0299_la_reference_d_un_credit.sql', r: [["reserve_la_reference_d_un_credit('mtn', p_ref, 'piece', p_piece_id,", "reserve_la_reference_d_un_credit('mtn', p_ref, 'contrat', p_piece_id,"]] },
  { nom: 'la direction n est pas alertee', fichier: FN, r: [['  return { pris: true, alerte: alerteDeLEncaissementEnc(', '  return { pris: true, sansAlerte: alerteDeLEncaissementEnc(']] },
  { nom: 'le rappel de la base se perd', fichier: FN, r: [["  if (corps.geste === 'encaissement-equipe') {", "  if (corps.geste === 'encaissement-equipe' && numero.length < 0) {"]] },
  { nom: 'le poste ecrit sans reserver', fichier: POSTE, r: [
    ["sb.rpc('reserve_l_encaissement', { p_id: l.id })", 'Promise.resolve({ data: true, error: null })'],
    ["sb.rpc('reserve_l_encaissement', { p_id: l.id })", 'Promise.resolve({ data: true, error: null })'],
  ] },
  { nom: 'le poste honore', fichier: POSTE, r: [['(x.id === a.id ? { ...x, ...prixAFiger(x, byId) } : x)', "(x.id === a.id ? { ...x, ...prixAFiger(x, byId), status: 'honoré' as const } : x)"]] },
  { nom: 'deux declarations ouvertes', fichier: SQL, r: [['create unique index if not exists encaissements_de_l_equipe_un_ouvert', 'create index if not exists encaissements_de_l_equipe_un_ouvert']] },
  { nom: 'la reprise sans attendre', fichier: SQL, r: [["     and (reserve_le is null or reserve_le < now() - interval '90 seconds');", '     and true;']] },
  { nom: 'preparer sans reserver', fichier: SQL, r: [["   where id = p_id and etat = 'a-preparer' and reserve_le is not null;", "   where id = p_id and etat = 'a-preparer';"]] },
  { nom: 'le rappel oublie la piece', fichier: SQL, r: [["new.etat in ('prepare', 'geste-pose') then", "new.etat in ('geste-pose') then"]] },
  { nom: 'l equipe ecrit la table', fichier: SQL, r: [['revoke insert, update, delete on public.encaissements_de_l_equipe from anon, authenticated;\n', '']] },
  { nom: 'anon reserve', fichier: SQL, r: [['revoke execute on function public.reserve_l_encaissement(text) from public, anon;\n', '']] },
  { nom: 'hors du personnel, on reserve', fichier: SQL, r: [['  if not coalesce(public.is_staff(), false) then', '  if false then']] },
];

const lisLF = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
const applique = (panne) => {
  let t = lisLF(panne.fichier);
  for (const [avant, apres] of panne.r) {
    if (!t.includes(avant)) throw new Error(`panne introuvable : ${panne.nom} (${avant.slice(0, 60)})`);
    t = t.replace(avant, () => apres);
  }
  return t;
};

const lance = async (panne) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-encaissement-equipe-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    const texte = panne ? applique(panne) : null;
    const cible = panne ? path.normalize(path.join(racine, panne.fichier)) : null;
    const greffon = {
      name: 'panne',
      setup(b) {
        if (!panne) return;
        b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
          if (path.normalize(args.path) !== cible) return undefined;
          return { contents: texte, loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' };
        });
      },
    };
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-l-encaissement-de-l-equipe.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.ENC_PANNE_FICHIER;
    delete env.ENC_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.ENC_PANNE_FICHIER = panne.fichier;
      env.ENC_PANNE_COPIE = copie;
    }
    return spawnSync(process.execPath, [sortie], { cwd: racine, env, encoding: 'utf8' });
  } finally {
    setTimeout(() => rmSync(dossier, { recursive: true, force: true }), 0);
  }
};

const prouve = process.argv.includes('--prouve');
const net = await lance(null);
process.stdout.write(net.stdout);
if (net.status !== 0) { process.stderr.write(net.stderr); process.exit(1); }
if (prouve) {
  let muettes = 0;
  for (const p of PANNES) {
    let r;
    try { r = await lance(p); } catch (e) { console.log(`INTROUVABLE ${p.nom} : ${String(e?.message ?? e).slice(0, 120)}`); muettes++; continue; }
    const epreuve = (r.stdout ?? '').split('\n').find((l) => l.startsWith('ECHEC'));
    const crie = r.status !== 0 && !!epreuve;
    if (!crie) muettes++;
    const chute = String(r.stderr ?? '').split(/\r?\n/).find((l) => /Error/.test(l))?.trim().slice(0, 140) ?? '';
    console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${p.nom}${epreuve ? `  (${epreuve.slice(6).split(' -> ')[0].trim()})` : r.status !== 0 ? `  (le harnais tombe : ${chute})` : ''}`);
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
}
