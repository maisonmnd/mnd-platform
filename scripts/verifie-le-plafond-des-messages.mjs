import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* UN PLAFOND DE MESSAGES PAR CLIENTE, ÉPROUVÉ (3 décembre 2026, audit B11).
   `node scripts/verifie-le-plafond-des-messages.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier. Les pannes vivent dans la mémoire du bundle (un greffon
   d'esbuild remplace le texte lu), jamais dans le dépôt : l'empreinte de
   chaque fichier est comparée avant et après. Une panne dont le texte ne se
   trouve pas exactement une fois dans chacun de ses fichiers fait échouer la
   preuve : elle ne prouverait rien. Une panne qui vise la règle la casse dans
   l'original ET dans ses six copies, comme une règle fausse au dépôt le
   serait partout (la comparaison des copies ne la voit donc pas : seuls les
   effets parlent). `--voir <n>` : la sortie du banc sous la panne n. */

const racine = path.resolve(import.meta.dirname, '..');
const HARNAIS = path.join(racine, 'scripts/verifie-le-plafond-des-messages.harnais.ts');
const PUR = 'src/shared/peut-on-lui-ecrire-pur.ts';
const ETOILES = 'src/shared/etoiles-pur.ts';
const MESURE = 'src/shared/mesure-des-modeles-pur.ts';
const EP = 'supabase/functions/envois-partent/index.ts';
const RJ = 'supabase/functions/rappels-j1/index.ts';
const CR = 'supabase/functions/confirmation-rdv/index.ts';
const AG = 'supabase/functions/avis-google/index.ts';
const FC = 'supabase/functions/fete-de-couronne/index.ts';
const WE = 'supabase/functions/whatsapp-envoi/index.ts';
const MM = 'src/apps/trone/routes/clients/ModelesMeta.tsx';
const PA = 'src/apps/trone/routes/systeme/Parametres.tsx';
const PARTOUT = [PUR, EP, RJ, CR, AG, FC, WE];

/** { nom, mutations: [{ fichiers, avant, apres }] } */
const PANNES = [
  { nom: 'le plafond du jour oublie', mutations: [{ fichiers: PARTOUT,
    avant: "  if ((ceJour?.size ?? 0) >= SOLLICITATIONS_PAR_JOUR) return 'plafond-du-jour';\n", apres: '' }] },
  { nom: 'le plafond de la semaine oublie', mutations: [{ fichiers: PARTOUT,
    avant: "  if (dansLaSemaineQuiFinit(parJour, aujourdhui) >= SOLLICITATIONS_PAR_SEMAINE) return 'plafond-de-la-semaine';\n", apres: '' }] },
  { nom: 'quatre par semaine au lieu de trois', mutations: [{ fichiers: PARTOUT, avant: 'const SOLLICITATIONS_PAR_SEMAINE = 3;', apres: 'const SOLLICITATIONS_PAR_SEMAINE = 4;' }] },
  { nom: 'un meme evenement par deux canaux compte deux fois', mutations: [{ fichiers: PARTOUT,
    avant: "  if (cle !== '' && ceJour?.has(cle)) return null;\n", apres: '' }] },
  { nom: 'un service compte dans le plafond', mutations: [{ fichiers: PARTOUT,
    avant: "    if (nature !== 'sollicitation' && nature !== 'nouvelle') continue;\n    if (!STATUTS_QUI_COMPTENT", apres: '    if (!STATUTS_QUI_COMPTENT' }] },
  { nom: 'ce qui n est pas parti compte', mutations: [{ fichiers: PARTOUT,
    avant: "const STATUTS_QUI_COMPTENT: readonly string[] = ['envoyé', 'à-la-main', 'en-envoi'];", apres: "const STATUTS_QUI_COMPTENT: readonly string[] = ['envoyé', 'à-la-main', 'en-envoi', 'écarté', 'en-attente'];" }] },
  { nom: 'le numero ne compte plus', mutations: [{ fichiers: PARTOUT, avant: '  if (k && numero) return k === numero;', apres: '  if (k && numero) return false;' }] },
  { nom: 'sans cle de numero, la fiche ne compte plus', mutations: [{ fichiers: PARTOUT, avant: "  return qui !== '' && fiches.has(qui);", apres: '  return false;' }] },
  { nom: 'le jour UTC au lieu du jour du salon', mutations: [{ fichiers: PARTOUT, avant: 'const DECALAGE_DU_SALON_MS = 3_600_000;', apres: 'const DECALAGE_DU_SALON_MS = 0;' }] },
  { nom: 'repousse sans limite de sens', mutations: [{ fichiers: PARTOUT,
    avant: '  let auPlusTard = jourPlusN(jourDuSalonDe(origineMs), joursDeReport(l.type, l.genre));', apres: '  let auPlusTard = jourPlusN(jourDuSalonDe(origineMs), 30);' }] },
  { nom: 'le sens compte depuis maintenant, pas depuis le premier depart', mutations: [{ fichiers: PARTOUT,
    avant: "  const lu = Date.parse(String(l.partAOrigine ?? l.partA ?? ''));", apres: "  const lu = Date.parse(String(l.partA ?? ''));" }] },
  { nom: 'repousse au jour du rendez-vous', mutations: [{ fichiers: PARTOUT, avant: '    if (veille < auPlusTard) auPlusTard = veille;', apres: '    if (false) auPlusTard = veille;' }] },
  { nom: 'repousse a minuit au lieu de la meme heure', mutations: [{ fichiers: PARTOUT,
    avant: '  const heureMs = ((origineMs + DECALAGE_DU_SALON_MS) % 86_400_000 + 86_400_000) % 86_400_000;', apres: '  const heureMs = 0;' }] },
  { nom: 'la fete se repousse', mutations: [{ fichiers: PARTOUT, avant: "  'fete-de-couronne': 0,", apres: "  'fete-de-couronne': 2," }] },
  { nom: 'l anniversaire de Perle se repousse', mutations: [{ fichiers: PARTOUT, avant: '  anniversaire: 0, retard: 0,', apres: '  anniversaire: 2, retard: 0,' }] },
  { nom: 'le repousse garde son annonce (personne n est prevenu de la nouvelle heure)', mutations: [{ fichiers: PARTOUT,
    avant: '    annonceLe: undefined, repousseLe: maintenantIso,', apres: '    repousseLe: maintenantIso,' }] },
  { nom: 'le STOP de sa fiche oublie quand le plafond est lu', mutations: [{ fichiers: PARTOUT,
    avant: '  if (aDitStop(d.fiche) || aDitStop(d.destinataire) ||', apres: '  if ((!d.recues && aDitStop(d.fiche)) || aDitStop(d.destinataire) ||' }] },
  { nom: 'le facteur ne juge pas le plafond', mutations: [{ fichiers: [EP],
    avant: '        ...(recues ? { recues, cle: cleDeLaSollicitation({ ...d, id: l.id }), maintenantMs: Date.now() } : {}),', apres: '' }] },
  { nom: 'le facteur ne compte pas ce qu il vient d envoyer', mutations: [{ fichiers: [EP],
    avant: "        envoisDeLaSemaine.push({ ...(base as Record<string, unknown>), id: l.id, statut: 'envoyé', quand: new Date().toISOString() });",
    apres: "        void ({ ...(base as Record<string, unknown>), id: l.id, statut: 'envoyé', quand: new Date().toISOString() });" }] },
  { nom: 'une main qui dit maintenant est bornee', mutations: [{ fichiers: [EP], avant: 'const borne = l.data.parLaMain !== true;', apres: 'const borne = true;' }] },
  { nom: 'le facteur ecarte au lieu de repousser', mutations: [{ fichiers: [EP],
    avant: 'const auPlafond = ligneAuPlafond(silence, l.data, recues, Date.now());', apres: 'const auPlafond = ligneEcarteeParLeSilence(silence, new Date().toISOString());' }] },
  { nom: 'le facteur oublie le numero de la fiche pour une notification', mutations: [{ fichiers: [EP],
    avant: "const numeroDuPlafond = 'numero' in colis && colis.numero ? colis.numero : String(quiRecoit?.phone ?? '');",
    apres: "const numeroDuPlafond = 'numero' in colis && colis.numero ? colis.numero : '';" }] },
  { nom: 'le facteur n ecrit plus la cle du numero', mutations: [{ fichiers: [EP],
    avant: '      if (cleDuNumeroDuPlafond) (base as Record<string, unknown>).numeroCle = cleDuNumeroDuPlafond;\n', apres: '' }] },
  { nom: 'le facteur porte sans la semaine lue', mutations: [{ fichiers: [EP],
    avant: '      if (borne && !envoisDeLaSemaine) {', apres: '      if (false) {' }] },
  { nom: 'avis-google part tout de suite, le facteur muet', mutations: [{ fichiers: [AG], avant: 'if (salleOuverte || sonHeureNEstPasVenue) {', apres: 'if (salleOuverte) {' }] },
  { nom: 'avis-google muet ne lit pas le plafond', mutations: [{ fichiers: [AG],
    avant: "      recues, cle: cleDeLaSollicitation({ type: 'avis-google', invoiceId: p.id }), maintenantMs: Date.now(),\n", apres: '' }] },
  { nom: 'les etoiles le soir meme par defaut', mutations: [{ fichiers: [ETOILES, AG],
    avant: "const ETOILES_PAR_DEFAUT: ReglagesDesEtoiles = { moment: 'lendemain', heure: HEURE_LA_PLUS_TARDIVE_DES_ETOILES, rappel: true };", apres: "const ETOILES_PAR_DEFAUT: ReglagesDesEtoiles = { moment: 'soir', heure: HEURE_LA_PLUS_TARDIVE_DES_ETOILES, rappel: true };" }] },
  { nom: 'un toucher ne retient pas la demande en salle', mutations: [{ fichiers: [AG], avant: "      : d.statut === 'en-attente'\n", apres: "      : d.statut === 'jamais'\n" }] },
  { nom: 'rappels-j1 muet ne borne pas le point d apres', mutations: [{ fichiers: [RJ],
    avant: "if (!salleOuverte && natureDuMessage(`point-${p.type}`) !== 'service') {", apres: 'if (false) {' }] },
  { nom: 'rappels-j1 muet ne borne pas la relance', mutations: [{ fichiers: [RJ],
    avant: "const auPlafond = peutOnLuiEcrire({ type: 'reprise-j3', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop, recues,",
    apres: "const auPlafond = peutOnLuiEcrire({ type: 'rappel-j1', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop, recues," }] },
  { nom: 'la fete muette ne borne pas', mutations: [{ fichiers: [FC], avant: "      recues, cle: cleDeLaSollicitation(aDeposer), maintenantMs,\n", apres: '' }] },
  { nom: 'whatsapp-envoi ne borne pas le merci ni la fin de paquet', mutations: [{ fichiers: [WE],
    avant: 'if (!auPlafond.oui) return refus(`${MARQUE_DU_SILENCE} : ${auPlafond.motif}`, 409);', apres: 'if (false) return refus(`${MARQUE_DU_SILENCE} : ${auPlafond.motif}`, 409);' }] },
  { nom: 'le Trone montre la mesure a toute l equipe', mutations: [{ fichiers: [MM], avant: '{direction && <MesureDesModeles />}', apres: '<MesureDesModeles />' }] },
  { nom: 'les Parametres n offrent plus le lendemain', mutations: [{ fichiers: [PA],
    avant: '<option key={`l${h}`} value={`l${h}`}>Le lendemain à {heureDite(h)}</option>', apres: '<option key={`l${h}`} value={`l${h}`}>Le soir même à {heureDite(h)}</option>' }] },
  { nom: 'une reponse comptee deux fois', mutations: [{ fichiers: [MESURE],
    avant: 'if (!dernier.repondu && t - dernier.t <= DELAI_DE_LA_REPONSE_MS)', apres: 'if (t - dernier.t <= DELAI_DE_LA_REPONSE_MS)' }] },
  { nom: 'un message du site compte comme reponse', mutations: [{ fichiers: [MESURE],
    avant: "if (sens !== 'entrant' || m.canal === 'site') continue;", apres: "if (sens !== 'entrant') continue;" }] },
  { nom: 'un STOP attribue au-dela de sept jours', mutations: [{ fichiers: [MESURE],
    avant: 'if (stop && !dernier.stop && t - dernier.t <= DELAI_DU_STOP_MS)', apres: 'if (stop && !dernier.stop)' }] },
  { nom: 'un message non remis compte comme remis', mutations: [{ fichiers: [MESURE], avant: "if (m.etat !== 'non-remis') c.remis += 1;", apres: 'c.remis += 1;' }] },
];

const CIBLES = /(peut-on-lui-ecrire-pur|etoiles-pur|mesure-des-modeles-pur|shared[\\/]envois)\.ts$|supabase[\\/]functions[\\/](envois-partent|rappels-j1|confirmation-rdv|avis-google|fete-de-couronne|whatsapp-envoi)[\\/]index\.ts$/;

const greffon = (panne) => ({
  name: 'faux-et-pannes',
  setup(b) {
    /* Le texte d'un fichier, panne comprise : les branchements le lisent par `?texte`. */
    const sourceAvecLaPanne = (chemin) => {
      const rel = path.relative(racine, chemin).replace(/\\/g, '/');
      let src = readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n');
      for (const m of panne?.mutations ?? []) {
        if (!m.fichiers.includes(rel)) continue;
        if (src.split(m.avant).length !== 2) throw new Error(`PANNE INTROUVABLE : ${panne.nom} dans ${rel}`);
        src = src.replace(m.avant, m.apres);
      }
      return src;
    };
    b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: 'faux' }));
    b.onLoad({ filter: /.*/, namespace: 'faux' }, () => ({ loader: 'js', contents: 'export const createClient = (...a) => globalThis.__faux.client(...a);' }));
    b.onResolve({ filter: /\?texte$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?texte$/, '')), namespace: 'texte' }));
    b.onLoad({ filter: /.*/, namespace: 'texte' }, (a) => ({ contents: sourceAvecLaPanne(a.path), loader: 'text' }));
    b.onLoad({ filter: CIBLES }, (a) => ({ contents: sourceAvecLaPanne(a.path), loader: 'ts' }));
  },
});

async function tourne(panne) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-plafond-des-messages-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    /* Chaque fichier visé doit porter le texte de la panne : vérifié avant le bundle. */
    for (const m of panne?.mutations ?? []) {
      for (const f of m.fichiers) {
        const t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
        if (t.split(m.avant).length !== 2) return { code: 3, sortie: `PANNE INTROUVABLE : ${panne.nom} dans ${f}\n` };
      }
    }
    await build({
      entryPoints: [HARNAIS], bundle: true, format: 'esm', platform: 'node', target: 'es2022',
      outfile: sortie, logLevel: 'silent', plugins: [greffon(panne)],
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    });
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { code: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } catch (e) {
    return { code: 3, sortie: String(e?.message ?? e) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');
const SURVEILLES = ['scripts/verifie-le-plafond-des-messages.harnais.ts', PUR, ETOILES, MESURE, EP, RJ, CR, AG, FC, WE, MM, PA];
const empreintes = Object.fromEntries(SURVEILLES.map((f) => [f, md5(f)]));

const voir = process.argv.indexOf('--voir');
if (voir > 0) {
  const r = await tourne(PANNES[Number(process.argv[voir + 1]) - 1] ?? null);
  process.stdout.write(r.sortie);
  process.exit(0);
}

const juste = await tourne(null);
process.stdout.write(juste.sortie);
if (juste.code !== 0) process.exitCode = 1;

if (process.argv.includes('--prouve')) {
  let criees = 0;
  for (const panne of PANNES) {
    const r = await tourne(panne);
    const introuvable = /PANNE INTROUVABLE/.test(r.sortie);
    const criee = !introuvable && r.code !== 0 && /ECHEC/.test(r.sortie);
    if (criee) criees++;
    else process.exitCode = 1;
    console.log(`${criee ? 'CRIEE  ' : introuvable ? 'ABSENTE' : 'MUETTE '} ${panne.nom}${criee ? ` (${(r.sortie.match(/^ECHEC.*$/m) ?? [''])[0].slice(6, 90)})` : introuvable ? ` : ${r.sortie.trim().slice(0, 140)}` : ''}`);
  }
  const bouges = SURVEILLES.filter((f) => md5(f) !== empreintes[f]);
  console.log(`\nPreuve : ${criees}/${PANNES.length} pannes crient.${bouges.length ? ` FICHIERS MODIFIES : ${bouges.join(', ')}` : ' Aucun fichier n a bouge.'}`);
  if (bouges.length) process.exitCode = 1;
}
