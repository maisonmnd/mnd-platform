import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* L EQUIPE A PART DES CLIENTES DANS LES CONVERSATIONS, EPROUVEE - 9 decembre 2026 (sur le modele de verifie-recus).
   « Dans Conversations, les communications avec l equipe doivent etre separees de celles
   avec les clientes. Faire une distinction claire pour recevoir les notifications. » (Yeman.)
   `node scripts/verifie-les-conversations-de-l-equipe.mjs` : le banc, dans un processus fils.
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie gardee,
   restauration dans un finally, empreintes comparees), et le banc doit crier a chacune.
   `--prouve --seulement=sonnette,webhook` : les seules fautes dont le nom porte l un de ces mots. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const seulement = (process.argv.find((a) => a.startsWith('--seulement=')) ?? '').slice('--seulement='.length).split(',').filter(Boolean);

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-les-conversations-de-l-equipe');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-les-conversations-de-l-equipe.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', external: ['esbuild'],
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
      },
    });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const PUR = 'src/shared/conversations-de-l-equipe-pur.ts';
const PARTAGE = 'src/shared/conversations.ts';
const WEBHOOK = 'supabase/functions/whatsapp-webhook/index.ts';
const ECRAN = 'src/apps/trone/routes/clients/LesConversations.tsx';
const SHELL = 'src/apps/trone/shell/Shell.tsx';
const CROCHET = 'src/apps/trone/shell/useRecus.ts';
/* [nom, fichier, chaine exacte, remplacement] : chaque panne doit faire crier le banc. */
const PANNES = [
  /* ── Le pur ── */
  ['l equipe tombe chez les clientes', PUR, '  for (const b of boites) (estDeLEquipe(b) ? equipe : clientes).push(b);', '  for (const b of boites) clientes.push(b);'],
  ['le personnel voit l equipe', PUR, "(f.tiroir === 'clientes' || o.direction) && ", ''],
  ['un fil prive se montre sans lien', PUR, ' && (!f.prive || (!!o.nDemande && f.numero === o.nDemande))', ''],
  ['un lien d equipe ouvre le fil au personnel', PUR, "(f.tiroir === 'clientes' || o.direction)", "(f.tiroir === 'clientes' || o.direction || f.numero === o.nDemande)"],
  ['les prestataires passent pour l equipe', PUR, "t === 'equipe' ? TIROIR_DIT.equipe : t === 'prestataires' ? 'Prestataire' : ''", "estReserve(t) ? TIROIR_DIT.equipe : ''"],
  ['la sonnette tait l equipe', PUR, 'estReserve(o.tiroir) ? `${etiquetteDuTiroir(o.tiroir)} · ${o.nom} vous écrit.` : `${o.nom} vous écrit.`', '`${o.nom} vous écrit.`'],
  ['la sonnette d une rafale tait l equipe', PUR, "${k > 0 ? `, dont ${k} de l’équipe` : ''}", ''],
  ['les recus de l equipe remontent deux mois', PUR, '.filter((r) => ms(r.quand) >= DEBUT_MS)', ''],
  ['le seuil des recus de l equipe a minuit UTC', PUR, "'2026-12-09T00:00:00+01:00'", "'2026-12-09T00:00:00Z'"],
  ['une recue parait deux fois dans la liste de l equipe', PUR, '  const reste = boites.filter((b) => !dejaLa.has(b.cle));', '  const reste = [...boites];'],
  ['les prestataires ranges avec l equipe', PUR, "    equipe: reste.filter((b) => b.tiroir === 'equipe').sort(parRecence),", "    equipe: reste.filter((b) => estReserve(b.tiroir)).sort(parRecence),"],
  ['l equipe rangee du plus ancien au plus recent', PUR, "(y.derniere?.quand ?? '').localeCompare(x.derniere?.quand ?? '')", "(x.derniere?.quand ?? '').localeCompare(y.derniere?.quand ?? '')"],
  ['la pastille de l equipe parle a zero', PUR, "(n > 0 ? `${n} message${n > 1 ? 's' : ''} de l’équipe à lire` : '')", '`${n} message${n > 1 ? \'s\' : \'\'} de l’équipe à lire`'],
  /* ── L alerte du telephone, et sa copie ── */
  ['l alerte du telephone ne dit plus l equipe', PARTAGE, "`${a.tiroir === 'equipe' ? 'Équipe' : 'Prestataire'} · ${prenomDe(a.nom)} vous écrit`", "'Un message WhatsApp réservé à la direction'"],
  ['l alerte ouvre l ancien ecran', PARTAGE, '`/trone/#/gerard?vue=conversations&n=${a.numero}&ouvre=1`', '`/trone/#/conversations?n=${a.numero}`'],
  ['l alerte de plusieurs personnes tait l equipe', PARTAGE, "corps: `${deLEquipe > 0 ? `Dont ${deLEquipe} de l’équipe. ` : ''}Vous avez 24 h pour leur répondre librement.`,", "corps: 'Vous avez 24 h pour leur répondre librement.',"],
  ['la copie du webhook diverge', WEBHOOK, 'Dont ${deLEquipe} de l’équipe. ', "Dont ${deLEquipe} de l'équipe. "],
  ['le webhook ne lit plus le nom de l equipe', WEBHOOK, 'nomsDeLEquipe.get(e.numero) ?? teteDuNumero(e.numero)?.nom', 'teteDuNumero(e.numero)?.nom'],
  /* ── Le branchement ── */
  ['la puce Equipe retiree de l ecran', ECRAN, "  { k: 'equipe', dit: TITRE_DE_L_EQUIPE },\n", ''],
  ['la puce Equipe offerte au personnel', ECRAN, "ONGLETS.filter((o) => o.k !== 'equipe' || estDirection).map", 'ONGLETS.map'],
  ['l ecran melange de nouveau les listes', ECRAN, 'const boites = partage.clientes;', 'const boites = rangees.actives;'],
  ['l ecran filtre ses fils a sa facon', ECRAN, 'filsVus(tous, { direction: estDirection, nDemande })', "tous.filter((f) => f.tiroir === 'clientes' || estDirection)"],
  ['le lien vers une boite de l equipe la cache', ECRAN, "    if (b && estReserve(b.tiroir)) { if (onglet !== 'equipe') { setFiltre('tout'); setOnglet('equipe'); } return; }\n", ''],
  ['la sonnette de l ecran ne dit plus d ou l on ecrit', ECRAN, 'toast(motDeLaSonnette({', 'toast(`${qui} vous écrit.`); void ({'],
  ['la barre ne compte plus l equipe', SHELL, "{it.path === '/gerard' && nbRecusEquipe > 0 && (", "{it.path === '/gerard' && false && ("],
  ['l onglet du navigateur oublie l equipe', SHELL, 'titreDeLOnglet(titreDuTrone, nbRecus + nbRecusEquipe)', 'titreDeLOnglet(titreDuTrone, nbRecus)'],
  ['le crochet de la barre prend les clientes pour l equipe', CROCHET, '.filter((f) => estReserve(f.tiroir) && !f.prive)', '.filter((f) => !f.prive)'],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (!prouve) {
  const r = await lanceLeBanc();
  process.stdout.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  process.exitCode = r.status ?? 1;
} else {
  const aProuver = seulement.length ? PANNES.filter(([nom]) => seulement.some((m) => nom.includes(m))) : PANNES;
  const fichiers = [...new Set(aProuver.map(([, f]) => f))];
  const gardes = Object.fromEntries(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  const avant = Object.fromEntries(fichiers.map((f) => [f, md5(f)]));
  const sain = await lanceLeBanc();
  if (sain.status !== 0) { console.log('Le banc ne passe pas sur le code sain : rien a prouver.'); process.stdout.write(sain.stdout ?? ''); process.exitCode = 1; }
  else {
    let muettes = 0;
    try {
      for (const [nom, fichier, a, b] of aProuver) {
        const brut = gardes[fichier].toString('utf8');
        const crlf = brut.includes('\r\n');
        const texte = brut.replace(/\r\n/g, '\n');
        if (!texte.includes(a)) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
        const casse = texte.replace(a, () => b);
        writeFileSync(path.join(racine, fichier), crlf ? casse.replace(/\n/g, '\r\n') : casse);
        try {
          const r = await lanceLeBanc();
          if (r.status === 0) { console.log(`MUETTE ${nom}`); muettes++; } else console.log(`CRIE  ${nom}`);
        } finally {
          writeFileSync(path.join(racine, fichier), gardes[fichier]);
        }
      }
    } finally {
      for (const f of fichiers) writeFileSync(path.join(racine, f), gardes[f]);
    }
    const intacts = fichiers.every((f) => md5(f) === avant[f]);
    console.log(intacts ? 'Fichiers rendus a l identique.' : 'ATTENTION : un fichier n est pas revenu a l identique.');
    console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${aProuver.length} fautes${seulement.length ? ` (les seules « ${seulement.join(', ')} », ${PANNES.length} en tout)` : ''}, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
    process.exitCode = muettes === 0 && intacts ? 0 : 1;
  }
}
