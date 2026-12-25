import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ecartsDesCopies } from './collecte-copie-serveur.mjs';
import { copieAttendue, copieDuServeur } from './regler-copie-serveur.mjs';

/* LES FRAIS OFFERTS, ÉPROUVÉS · Portes du paiement, lot VS (16 décembre 2026).
   La direction seule offre les 1,6 % de MTN : d'avance sur le rendez-vous
   (la case de sa fiche), ou au comptoir (la case sous « Payer par MTN » de
   la vente). Le serveur ne croit pas le navigateur : collecte-mtn relit la
   marque du rendez-vous en base, et la session de qui offre au comptoir.
   Le harnais (verifie-les-frais-offerts.harnais.ts) joue les règles pures,
   la VRAIE fonction collecte-mtn (faux Deno, fausse base, faux relais MTN)
   et la VRAIE fonction regler-la-seance (fausse base, faux KkiaPay), puis lit
   le Trône et la page Régler dans leur source.
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (une
   faute dans une règle pure l'est aussi dans les copies des fonctions,
   comme les scripts de copie l'y mettraient), le banc doit crier à chacune ;
   les fichiers sont rendus à l'identique (empreintes comparées).
   Après la contre-relecture (même jour) : la marque ne vaut que SCELLÉE par
   le serveur (src/shared/sceau-des-frais.ts, recopié dans les deux
   fonctions) ; les fautes du sceau, de `sceller-les-frais` et des lecteurs
   de la marque s'ajoutent à la liste. */

const racine = path.resolve(import.meta.dirname, '..');
process.chdir(racine);
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/collecte-mtn-pur.ts';
const REGLER_PUR = 'src/shared/regler-la-seance-pur.ts';
const PAIEMENT_PUR = 'src/shared/le-paiement-pur.ts';
const SCEAU = 'src/shared/sceau-des-frais.ts';
const FONCTION = 'supabase/functions/collecte-mtn/index.ts';
const FONCTION_REGLER = 'supabase/functions/regler-la-seance/index.ts';
const GESTES = 'src/apps/trone/routes/clients/GestesDuRendezVous.tsx';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const LE_PAIEMENT = 'src/apps/trone/routes/vente/LePaiement.tsx';
const TRONE_MTN = 'src/apps/trone/routes/clients/PayerParMtnAuTrone.tsx';
const CLIENT = 'src/apps/trone/routes/finances/collecte-mtn.ts';
const MTN_PAGE = 'src/apps/regler/Mtn.tsx';
const PAGE = 'src/apps/regler/App.tsx';

/** Les copies d'une règle pure dans les fonctions : la faute y est remise
    aussi. `true` : la copie doit la porter ; `false` : si elle la porte. */
const COPIES = {
  [PUR]: [[FONCTION, true]],
  [REGLER_PUR]: [[FONCTION_REGLER, true], [FONCTION, false]],
  [SCEAU]: [[FONCTION, true], [FONCTION_REGLER, true]],
};

const PANNES = [
  /* Les règles pures, et leurs copies dans collecte-mtn */
  ['la marque du rendez-vous oubliee', PUR, "  if (marque) return { offerts: true, source: 'rdv', par: marque.par };\n", ''],
  ['l offre du comptoir crue sans la direction', PUR, '  if (o.demandee === true && o.direction) return', '  if (o.demandee === true) return'],
  ['l offre refusee en silence', PUR, '  return o.demandee === true ? { offerts: false, refuses: true } : { offerts: false };', '  return { offerts: false };'],
  ['les frais ajoutes malgre l offre', PUR, '  const fraisAjoutes = o.fraisOfferts ? 0 : fraisAjoutesMtn(reste + pourboire, o.tauxAjoutePct);', '  const fraisAjoutes = fraisAjoutesMtn(reste + pourboire, o.tauxAjoutePct);'],
  ['la marque du registre perdue', PUR, '    etat: \'demande\', demande_par: demandeParDit(qui, o.fraisOfferts ?? null),', '    etat: \'demande\', demande_par: demandeParDit(qui, null),'],
  ['la marque coupee par un nom long', PUR, '  return `${b.slice(0, 80 - queue.length)}${queue}`;', '  return `${b}${queue}`.slice(0, 80);'],
  ['une collecte avec des frais ajoutes se dit offerte', PUR, "  c.genre === 'reglement' && !(Number(c.frais_ajoutes_xof) > 0) && String(c.demande_par ?? '').includes(MARQUE_DES_FRAIS_OFFERTS);", "  c.genre === 'reglement' && String(c.demande_par ?? '').includes(MARQUE_DES_FRAIS_OFFERTS);"],
  ['le versement ne dit pas les frais offerts', PUR, "${o.fraisOfferts ? ' · frais offerts par la Maison' : ''}", ''],
  ['la trace ne dit pas les frais offerts', PUR, '    ...(o.fraisOfferts && !(ajoutes > 0) ? { fraisOfferts: true as const } : {}),\n', ''],
  ['le comptoir oublie la marque', PUR, '        ...(fraisOffertsDuRdv(x.rdv, x.fraisScelles === true) ? { fraisOfferts: true as const } : {}),\n', ''],
  ['la demande croit la marque sans le verdict du sceau', PUR, '  const marque = fraisOffertsDuRdv(o.rdv, o.scellee === true);', '  const marque = fraisOffertsDuRdv(o.rdv, true);'],
  ['le comptoir croit la marque sans le verdict du sceau', PUR, 'fraisOffertsDuRdv(x.rdv, x.fraisScelles === true)', 'fraisOffertsDuRdv(x.rdv, true)'],
  ['la page du comptoir tait les frais offerts', PUR, ", ...(t.fraisOfferts && t.etat === 'a-regler' ? { fraisOfferts: true as const } : {}) }));", ' }));'],
  ['la page du comptoir dit offerts sur une seance reglee', PUR, "t.fraisOfferts && t.etat === 'a-regler' ? { fraisOfferts", 't.fraisOfferts ? { fraisOfferts'],
  /* La règle de la marque, et ses copies (regler-la-seance, collecte-mtn) */
  ['une marque sans date vaut offerte', REGLER_PUR, '  if (!le || !Number.isFinite(Date.parse(le))) return null;\n', ''],
  ['une marque sans nom reste sans nom', REGLER_PUR, "  return { par: par || 'la direction', le, sceau };", '  return { par, le, sceau };'],
  ['une marque sans sceau se lit', REGLER_PUR, '  if (!sceau) return null;\n', ''],
  ['la regle du serveur oublie le verdict du sceau', REGLER_PUR, '  return scellee === true ? laMarqueDesFrais(rdv) : null;', '  return laMarqueDesFrais(rdv);'],
  ['la page Regler ne dit pas les frais offerts', REGLER_PUR, "    ...(e.etat === 'a-regler' && fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts: true } : {}),\n", ''],
  ['la page Regler dit les frais offerts sur une seance reglee', REGLER_PUR, "e.etat === 'a-regler' && fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts", 'fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts'],
  ['la page Regler montre qui a offert et quand', REGLER_PUR, "    ...(e.etat === 'a-regler' && fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts: true } : {}),", "    ...(e.etat === 'a-regler' && fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts: true, fraisOffertsPar: fraisOffertsDuRdv(o.rdv, true) } : {}),"],
  ['la page Regler croit la marque sans le verdict du sceau', REGLER_PUR, 'fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts: true } : {}),', 'fraisOffertsDuRdv(o.rdv, true) ? { fraisMtnOfferts: true } : {}),'],
  /* Le sceau (src/shared/sceau-des-frais.ts), et ses copies dans les deux fonctions */
  ['le sceau ne lie pas le rendez-vous', SCEAU, '`frais-offerts|${rdvId}|${le}|${par}`', '`frais-offerts|${le}|${par}`'],
  ['le sceau ignore qui offre', SCEAU, '`frais-offerts|${rdvId}|${le}|${par}`', '`frais-offerts|${rdvId}|${le}`'],
  ['la cle du sceau n est pas derivee de la cle de service', SCEAU, "  const k = await hmacDuSceau(new TextEncoder().encode(cleDeService), 'mnd-frais-offerts-v1');", '  const k = new TextEncoder().encode(cleDeService);'],
  ['le sceau compare a temps variable', SCEAU, '    return attendu !== null && memeCle(attendu, m.sceau);', '    return attendu !== null && attendu === m.sceau;'],
  ['un sceau sans cle ou sans rendez-vous', SCEAU, '  if (!cleDeService || !rdvId) return null;\n', ''],
  /* La fonction collecte-mtn */
  ['la marque lue dans la requete, pas en base', FONCTION, '  const offerts = lesFraisOfferts({ rdv: rdv.data, scellee, demandee:', "  const offerts = lesFraisOfferts({ rdv: corps, scellee: await marqueScellee(env('SUPABASE_SERVICE_ROLE_KEY'), rdv.id, corps), demandee:"],
  ['la demande ne verifie pas le sceau', FONCTION, "  const scellee = await marqueScellee(env('SUPABASE_SERVICE_ROLE_KEY'), rdv.id, rdv.data);", '  const scellee = !!rdv.data?.fraisOfferts;'],
  ['le comptoir ne verifie pas le sceau', FONCTION, "    const fraisScelles = await marqueScellee(env('SUPABASE_SERVICE_ROLE_KEY'), l.id, l.data);", '    const fraisScelles = !!l.data?.fraisOfferts;'],
  ['sceller-les-frais ouverte a toute l equipe', FONCTION, "  const qui = await direction(req);\n  if (!qui) return json({ erreur: 'Seule la direction offre les frais MTN.' }, 403);", "  const qui = await personnel(req);\n  if (!qui) return json({ erreur: 'Seule la direction offre les frais MTN.' }, 403);"],
  ['sceller-les-frais croit le nom du navigateur', FONCTION, "  const par = String(qui.par ?? '')", "  const par = String(corps.par ?? qui.par ?? '')"],
  ['sceller-les-frais croit l heure du navigateur', FONCTION, '  const le = new Date().toISOString();\n  const sceau = await sceauDesFrais(', '  const le = String(corps.le ?? new Date().toISOString());\n  const sceau = await sceauDesFrais('],
  ['sceller-les-frais scelle un rendez-vous absent', FONCTION, "  if (!premiere(lu)) return json({ erreur: 'Ce rendez-vous n’est pas encore au serveur : réessayez dans un instant.' }, 404);\n", ''],
  ['sceller-les-frais scelle d une autre cle quand la sienne manque', FONCTION, "  const cle = env('SUPABASE_SERVICE_ROLE_KEY');\n  if (!cle)", "  const cle = env('SUPABASE_SERVICE_ROLE_KEY') || env('SERVICE_KEY');\n  if (!cle)"],
  ['la cle de service passe a cote du sceau', FONCTION, "  if (action === 'sceller-les-frais') return scellerLesFrais(req, corps);", "  if (action === 'sceller-les-frais' && !estLePassage(req)) return scellerLesFrais(req, corps);"],
  ['la page Regler ne verifie pas le sceau', FONCTION_REGLER, "  const fraisScelles = await marqueScellee(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', rdv.id, rdv.data);", '  const fraisScelles = !!rdv.data?.fraisOfferts;'],
  ['la direction pas verifiee au comptoir', FONCTION, '  const offrePar = offreDemandee ? await direction(req) : null;', '  const offrePar = offreDemandee ? qui : null;'],
  ['le nom envoye par le navigateur cru', FONCTION, '  const offrePar = offreDemandee ? await direction(req) : null;', "  const offrePar = offreDemandee && (await direction(req)) ? { par: String(corps.offertsPar ?? '') } : null;"],
  ['l offre du comptoir jamais transmise', FONCTION, '{ demandee: offreDemandee, direction: offrePar });', '{ demandee: false, direction: null });'],
  ['la page de la cliente peut offrir', FONCTION, '  return demandePourLeRdv(rdv, msisdn, origine, corps, reglage.rappel);', "  return demandePourLeRdv(rdv, msisdn, origine, corps, reglage.rappel, undefined, { demandee: corps.fraisOfferts === true, direction: corps.fraisOfferts === true ? { par: 'la cliente' } : null });"],
  ['la pose oublie les frais offerts', FONCTION, '  const offerts = fraisOffertsDeLaCollecte(c);', '  const offerts = false;'],
  ['la reponse ne dit ni l offre ni le refus', FONCTION, '    ...(offerts.offerts ? { fraisOfferts: true } : {}), ...(!offerts.offerts && offerts.refuses ? { fraisOffertsRefuses: true } : {}),\n  });', '  });'],
  ['la version de collecte-mtn ne bouge pas', FONCTION, "const VERSION = '2026-12-17-a';", "const VERSION = '2026-12-02-a';"],
  ['la version de regler-la-seance ne bouge pas', FONCTION_REGLER, "const VERSION = '2026-12-25-a';", "const VERSION = '2026-12-02-a';"],
  ['le reglement KkiaPay lit la marque', FONCTION_REGLER, 'async function regler(req: Request, b: any) {\n', 'async function regler(req: Request, b: any) {\n  if (b?.fraisOfferts) return json({ error: \'frais\' }, 400);\n'],
  /* Qui peut offrir */
  ['MTN ne s offre pas', PAIEMENT_PUR, " || moyen === 'tapgo' || moyen === 'mtn');", " || moyen === 'tapgo');"],
  ['l equipe offre les frais MTN', PAIEMENT_PUR, '  return estDirection && (moyen ===', "  return (estDirection || moyen === 'mtn') && (moyen ==="],
  ['KkiaPay s offre', PAIEMENT_PUR, " || moyen === 'tapgo' || moyen === 'mtn');", " || moyen === 'tapgo' || moyen === 'mtn' || moyen === 'kkiapay');"],
  /* Le Trône : la fiche du rendez-vous */
  ['la direction prise au premier venu', GESTES, "  const direction = moi?.role === 'souverain' || moi?.role === 'gerant';", '  const direction = !!moi;'],
  ['la case ecrit sans etre la direction', GESTES, '    if (!direction || enScellement) return;\n', '    if (enScellement) return;\n'],
  ['la case montree a toute l equipe', GESTES, '          {direction ? (', '          {true ? ('],
  ['la marque ne se retire pas', GESTES, '{ ...a, fraisOfferts: undefined }', '{ ...a }'],
  ['la case ecrit un trio du navigateur', GESTES, '    const trio = { par: r.par, le: r.le, sceau: r.sceau };', "    const trio = { par: String(moi?.name ?? ''), le: new Date().toISOString(), sceau: r.sceau };"],
  ['la case ecrit un refus du serveur', GESTES, '    if (r.erreur || !r.par || !r.le || !r.sceau) {', '    if (!r.sceau && false) {'],
  ['hors ligne, la case appelle quand meme', GESTES, "    if (horsLigne()) { setAvisDuSceau('Il faut le réseau pour offrir les frais.'); return; }\n", ''],
  ['le refus du sceau tu', GESTES, '          {avisDuSceau && <span role="alert"', '          {false && <span role="alert"'],
  ['la fiche lit une marque sans sceau', GESTES, '  const marque = laMarqueDesFrais(appt);', '  const marque = appt.fraisOfferts ?? null;'],
  ['la case reste ouverte pendant le sceau', GESTES, 'checked={!!marque} disabled={enScellement}', 'checked={!!marque}'],
  ['la case tait KkiaPay', GESTES, ' KkiaPay garde les siens.', ''],
  ['la case cachee des qu il ne reste rien, marque comprise', GESTES, '  const offreVisible = !!marque || (direction && apptDueXof(appt, byId) > 0);', '  const offreVisible = direction && apptDueXof(appt, byId) > 0;'],
  /* Le Trône : la vente */
  ['la vente offre sans la direction', CAISSE, " && !marqueMtnDuRdv && peutOffrirLesFrais(estDirection, 'mtn');", ' && !marqueMtnDuRdv;'],
  ['la vente oublie la marque du rendez-vous', CAISSE, '? laMarqueDesFrais(rituelChoisi) : null;', '? null : null;'],
  ['la vente lit une marque sans sceau', CAISSE, '? laMarqueDesFrais(rituelChoisi) : null;', '? (rituelChoisi.fraisOfferts ?? null) : null;'],
  ['la tuile MTN tait les frais offerts', CAISSE, "option === 'mtn' ? (fraisMtnOfferts ? 'frais offerts, se confirme seul' : ", "option === 'mtn' ? (false ? 'frais offerts, se confirme seul' : "],
  ['la marque MTN dite sur une vente KkiaPay', CAISSE, "  const marqueMtnDuRdv = optionDuPay === 'mtn' && rituelChoisi ?", '  const marqueMtnDuRdv = rituelChoisi ?'],
  ['l offre touche tous les moyens de la vente', CAISSE, "|| (moyenDesFrais === 'mtn' && !!fraisMtnOfferts)", '|| !!fraisMtnOfferts'],
  ['Payer par MTN ne recoit pas l offre', CAISSE, '                      fraisOfferts={fraisMtnOfferts}\n', ''],
  ['la case de la vente reste cochee d une vente a l autre', CAISSE, '    setSansFraisMtn(false);\n', ''],
  ['la case MTN reste ouverte pendant la demande', LE_PAIEMENT, 'checked={p.offrirMtn.offerts} disabled={p.occupe}', 'checked={p.offrirMtn.offerts}'],
  ['Payer par MTN au Trone ajoute les frais offerts', TRONE_MTN, '  const frais = fraisOfferts ? 0 : fraisAjoutesMtn(', '  const frais = fraisAjoutesMtn('],
  ['l offre du comptoir ne part pas', TRONE_MTN, "fraisOfferts === 'comptoir' ? { fraisOfferts: true, offertsPar: quiEncaisse() ?? 'la direction' } : undefined", 'undefined'],
  ['le refus du serveur tu', TRONE_MTN, '        if (fraisOfferts && !r.fraisOfferts) {', '        if (false) {'],
  ['l offre du serveur tue', TRONE_MTN, '        if (!fraisOfferts && r.fraisOfferts) {', '        if (false) {'],
  ['la requete du Trone perd l offre', CLIENT, '...(offre ? { fraisOfferts: true, offertsPar: offre.offertsPar } : {})', '...{}'],
  ['la demande du sceau envoie un nom', CLIENT, "{ action: 'sceller-les-frais', rdvId }", "{ action: 'sceller-les-frais', rdvId, par: 'la direction' }"],
  /* La page Régler */
  ['la page ajoute les frais offerts', MTN_PAGE, '  const frais = fraisOfferts ? 0 : fraisAjoutesMtn(totalXof, tauxMtn);', '  const frais = fraisAjoutesMtn(totalXof, tauxMtn);'],
  ['le comptoir ajoute les frais offerts', MTN_PAGE, '  const frais = choisi?.fraisOfferts ? 0 : fraisAjoutesMtn(avantFrais, tauxMtn);', '  const frais = fraisAjoutesMtn(avantFrais, tauxMtn);'],
  ['la page ne passe pas la marque a Payer par MTN', PAGE, ' fraisOfferts={p.fraisMtnOfferts === true}', ''],
  ['KkiaPay prend la marque sur la page', PAGE, 'const total = p.resteXof + (p.pourboire ? pourboire : 0)', 'const total = p.fraisMtnOfferts ? p.resteXof : p.resteXof + (p.pourboire ? pourboire : 0)'],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');
const copiesIntactes = () => ecartsDesCopies(racine).length === 0 && copieAttendue(racine) === copieDuServeur(racine);

if (prouve) {
  const propre = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8', timeout: 120_000 });
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout, propre.stderr); process.exit(1); }
  const fichiers = [...new Set([...PANNES.map((x) => x[1]), FONCTION, FONCTION_REGLER])];
  const gardes = new Map(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  const avant = new Map(fichiers.map((f) => [f, md5(f)]));
  let muettes = 0;
  const casse = (f, a, b) => {
    const brut = gardes.get(f).toString('utf8');
    const crlf = brut.includes('\r\n');
    const texte = brut.replace(/\r\n/g, '\n');
    if (!texte.includes(a)) return false;
    if (texte.indexOf(a) !== texte.lastIndexOf(a)) return 'double';
    const neuf = texte.replace(a, b);
    writeFileSync(path.join(racine, f), crlf ? neuf.replace(/\n/g, '\r\n') : neuf);
    return true;
  };
  const rends = () => { for (const [f, g] of gardes) writeFileSync(path.join(racine, f), g); };
  try {
    for (const [nom, f, a, b] of PANNES) {
      const ici = casse(f, a, b);
      if (ici !== true) { console.log(`${ici === 'double' ? 'AMBIGUE' : 'INTROUVABLE'} ${nom}`); muettes++; rends(); continue; }
      /* Une faute dans l'original d'une règle vit aussi dans ses copies. */
      let perdue = false;
      for (const [copie, requise] of COPIES[f] ?? []) {
        const la = casse(copie, a, b);
        if (la === 'double' || (requise && la !== true)) { console.log(`INTROUVABLE (copie ${copie}) ${nom}`); perdue = true; }
      }
      if (perdue) { muettes++; rends(); continue; }
      try {
        /* Un banc qui ne rend plus la main ne prouve rien : deux minutes, puis « DELAI ». */
        const r = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8', timeout: 120_000 });
        if (r.signal || r.error) { console.log(`DELAI  ${nom}`); muettes++; } else if (r.status === 0) { console.log(`MUETTE ${nom}`); muettes++; } else console.log(`CRIE  ${nom}`);
      } finally {
        rends();
      }
    }
  } finally {
    rends();
  }
  const intacts = fichiers.every((f) => md5(f) === avant.get(f)) && copiesIntactes();
  console.log(intacts ? 'Fichiers rendus a l identique.' : 'ATTENTION : un fichier n est pas revenu a l identique.');
  console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
  process.exit(muettes === 0 && intacts ? 0 : 1);
}

const dossier = path.join(racine, 'node_modules', '.cache', `verifie-les-frais-offerts-${process.pid}`);
mkdirSync(dossier, { recursive: true });
try {
  const collecte = path.join(dossier, 'collecte.mjs');
  writeFileSync(collecte, (await transform(readFileSync(path.join(racine, FONCTION), 'utf8'), { loader: 'ts', format: 'esm' })).code);
  const regler = path.join(dossier, 'regler.cjs');
  const source = readFileSync(path.join(racine, FONCTION_REGLER), 'utf8')
    .replace(/^import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2';$/m, '');
  writeFileSync(regler, (await transform(source, { loader: 'ts', format: 'cjs', target: 'es2022' })).code);
  const sortie = path.join(dossier, 'harnais.mjs');
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-les-frais-offerts.harnais.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: sortie,
    logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: {
      js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' }, setInterval() { return 0; }, clearInterval() {} };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
    },
  });
  process.env.FRAIS_COLLECTE = collecte;
  process.env.FRAIS_REGLER = regler;
  await import(pathToFileURL(sortie).href);
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(process.exitCode ?? 0);
