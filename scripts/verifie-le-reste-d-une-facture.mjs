import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE RESTE D'UNE FACTURE, ÉPROUVÉ · 10 décembre 2026 (les Portes du paiement,
   V4, P7, écran E, choix M09 et M12). « Encaisser le reste » d'une facture et
   « Solder par l'avoir » passent par la vente de la Caisse (`/caisse?facture=`) :
   le versement s'inscrit sur CETTE pièce, le rendez-vous lié suit. La règle vit
   dans vente/caisse/adresse-de-la-caisse-pur.ts (`lisLAdresse`, `retourDit`),
   vente/encaissement-pur.ts (`repriseDeLaPiece`, `verseSurLaPiece`,
   `versementsDuTicket`, `soldeDeLaPiece` inchangé), shared/caisse-du-versement.ts
   (`estLieALaPiece`, `inscritAuCarnet`), shared/deja-reglee-pur.ts (la garde),
   shared/le-paiement-pur.ts (`lAvoirDeLaVente`), shared/prochaine-action-pur.ts
   (`VERS.encaisserLaPiece`). Le harnais la JOUE sur des données, puis lit le
   câblage (la vente, la journée, Comptes, Factures).

   `node scripts/verifie-le-reste-d-une-facture.mjs [--prouve]`

   Le banc tourne dans un PROCESSUS FILS ; son dossier temporaire s'efface
   dans un `finally`. `--prouve` remet chaque faute UNE À UNE et exige que le
   banc crie. LA FAUTE NE S'ÉCRIT JAMAIS DANS LE DÉPÔT (d'autres équipes y
   écrivent, et le verrou de OneDrive peut garder une panne écrite) : elle est
   servie à esbuild au chargement du fichier, et au harnais quand il lit une
   source (`__FAUTE__`). Les empreintes des fichiers sont comparées avant et
   après. Une faute dont le texte ne se trouve plus (exactement une fois)
   fait échouer la preuve : elle ne prouverait rien. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const ADRESSE = 'src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur.ts';
const ENC = 'src/apps/trone/routes/vente/encaissement-pur.ts';
const VERSEMENT = 'src/shared/caisse-du-versement.ts';
const GARDE = 'src/shared/deja-reglee-pur.ts';
const VERS = 'src/shared/prochaine-action-pur.ts';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const JOURNEE = 'src/apps/trone/routes/vente/caisse/LaJournee.tsx';
const COMPTES = 'src/apps/trone/routes/finances/Comptes.tsx';
const FACTURES = 'src/apps/trone/routes/vente/Factures.tsx';
const PANNES = [
  /* I. L'adresse */
  /* V5 (14 décembre 2026) : la pièce d'une formule mène à l'échéance (la RPC écrit), jamais à un reste posé à la main. */
  ['la piece d une formule se paie comme un reste a la main (le double registre)', ADRESSE, '    if (p.subId) return lEcheance(l, p.subId, { pieceId: p.id });\n', ''],
  ['la piece liee a un rendez-vous ne suit plus la reprise', ADRESSE, "      return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id };", "      return { geste: 'reste-de-la-piece', pieceId: p.id, clientId: r.clientId };"],
  ['la vente s ouvre au nom du parent payeur', ADRESSE, "    const cliente = (p.forClientId ?? p.clientId ?? '').trim();", "    const cliente = (p.clientId ?? '').trim();"],
  ['Solder par l avoir ne prend plus la tuile Avoir', ADRESSE, "...(moyen === 'avoir' ? { tuile: 'avoir' as const } : {}) };", '};'],
  ['Retour aux comptes muet', ADRESSE, "    '/comptes': 'aux comptes',\n", ''],
  ['un devis s encaisse', ADRESSE, "    if (p.kind !== 'facture') return { geste: 'refus', dit: 'Un devis ne s’encaisse pas : il devient une facture d’abord.', pieceId: p.id };\n", ''],
  ['l adresse de Comptes perd &moyen=avoir', VERS, "encaisserLaPiece: (pieceId: string, moyen?: 'avoir') => `/caisse${q({ facture: pieceId, moyen })}`,", "encaisserLaPiece: (pieceId: string, moyen?: 'avoir') => `/caisse${q({ facture: pieceId })}`,"],
  /* II. L'écriture */
  ['la reprise repart d inv.payments : le versement materialise s efface', ENC, '  const journal = [...invoiceReglements(piece), ...r.versements];', '  const journal = [...(piece.payments ?? []), ...r.versements];'],
  ['avoirXof ne s additionne plus', ENC, '    avoirXof: ((piece.avoirXof ?? 0) + f(r.avoirXof ?? 0)) || undefined,', '    avoirXof: f(r.avoirXof ?? 0) || undefined,'],
  ['le statut ecrit decide a la place de l argent', ENC, "  return { ...neuve, status: invoiceSoldee(neuve) ? 'payée' : 'envoyée' };", "  return { ...neuve, status: neuve.status === 'payée' || invoiceSoldee(neuve) ? 'payée' : 'envoyée' };"],
  ['l Avoir perd sa note', ENC, "      note: 'Réglé par avoir, crédit du compte',", "      note: 'Avoir',"],
  ['le reflet suit le dernier versement', ENC, "  const premier = journal.find((v) => v.method !== 'Acompte' && v.method !== 'Avoir')\n    ?? journal.find((v) => v.method === 'Avoir') ?? journal[0];", '  const premier = journal[journal.length - 1];'],
  ['la reprise ajoute une piece jumelle', ENC, '  return prev.some((x) => x.id === piece.id) ? prev.map((x) => (x.id === piece.id ? piece : x)) : [piece, ...prev];', '  return [piece, ...prev];'],
  ['le carnet ecarte l Avoir', VERSEMENT, "const horsDuRituel = (p: InvoicePayment): boolean => p.method === 'Acompte' || ", "const horsDuRituel = (p: InvoicePayment): boolean => p.method === 'Acompte' || p.method === 'Avoir' || "],
  ['le lien a la piece ne se lit que dans un sens', VERSEMENT, '  a.id === inv.apptId || a.invoiceId === inv.id || (a.payments ?? []).some((p) => p.invoiceId === inv.id);', '  a.id === inv.apptId;'],
  ['Inscrire au carnet oublie paidXof', VERSEMENT, '      paidXof: (appt.paidXof ?? 0) + somme,', '      paidXof: appt.paidXof ?? 0,'],
  ['la garde ne voit plus un versement arrive', GARDE, "  if (arrives.length > 0) return { k: 'versement', heure, montantXof: arrives.reduce((n, a) => n + a.montantXof, 0) };\n", ''],
  /* III. Le câblage */
  ['la vente repart d inv.payments pour le reste', CAISSE, '      const inv = repriseDeLaPiece(pieceRelue ?? resteDePiece.piece, {', '      const inv = repriseDeLaPiece({ ...(pieceRelue ?? resteDePiece.piece), status: \'envoyée\', payments: (pieceRelue ?? resteDePiece.piece).payments ?? [] }, {'],
  ['le rendez-vous lie ne suit plus', CAISSE, '      const suit = rendezVousQuiSuitLaPiece(appointmentsStore.get(), inv, branch.id);', '      const suit = { rdv: undefined as Appointment | undefined, plusieurs: false };'],
  /* Contre-relecture du 14 décembre 2026. */
  ['(1) la facture B du meme rendez-vous part sur la reprise de A', ADRESSE, " && l.pieceDuRdv(r)?.id === p.id) {", ') {'],
  ['(2) le carnet apparie encore par montant et date sur ce chemin', CAISSE, 'inscritAuCarnet(a, duPassage, { parIdSeul: true })', 'inscritAuCarnet(a, duPassage)'],
  ['(2) parIdSeul ignore', VERSEMENT, '(v.id === p.id || (!o.parIdSeul && v.amountXof === p.amountXof && v.date === p.date))', '(v.id === p.id || (v.amountXof === p.amountXof && v.date === p.date))'],
  ['(4) un rendez-vous annule suit la piece', VERSEMENT, "a.branchId === branchId && a.status !== 'annulé' && estLieALaPiece(", 'a.branchId === branchId && estLieALaPiece('],
  ['(4) un rendez-vous d une autre maison suit la piece', VERSEMENT, "a.branchId === branchId && a.status !== 'annulé' && estLieALaPiece(", "a.status !== 'annulé' && estLieALaPiece("],
  ['(4) deux rendez-vous lies recoivent chacun tout', VERSEMENT, '  return { rdv: lies[0], plusieurs: lies.length > 1 };', '  return { rdv: lies[0], plusieurs: false };'],
  ['(5) le recu part a la soignee et non au payeur', CAISSE, '      const destinataireP = payeuseP ?? client;', '      const destinataireP = client;'],
  ['(6) une cliente archivee ouvre la vente', ADRESSE, "    if (c.archived) return { geste: 'refus', dit: 'Sa fiche est archivée : rouvrez-la d’abord.', pieceId: p.id };\n", ''],
  ['(6) une cliente absente du poste ouvre une vente de passage', ADRESSE, "    if (!c) return { geste: 'refus', dit: 'La cliente de cette facture n’est pas encore sur ce poste. Sa fiche arrive peut-être : la vente s’ouvrira seule dès qu’elle sera là.', pieceId: p.id, attendre: true };\n", "    if (!c) return { geste: 'reste-de-la-piece', pieceId: p.id, clientId: cliente };\n"],
  ['la garde L15 oublie la piece seule', CAISSE, '      || (!apptToSettle && !!resteDePiece && veilleDeLaPiece?.pieceId === resteDePiece.piece.id);', '      || false;'],
  ['la piece seule ne se relit plus au serveur', CAISSE, '      const relue = await relisLaPieceSeule<Invoice>(resteDePiece.piece.id);', "      const relue = { lu: false as const, pourquoi: 'hors-ligne' as const };"],
  ['l avoir d office depasse le reste', CAISSE, '    if (avoirMaxXof > 0) { setAvoirOuvert(true); setAvoirStr(String(avoirMaxXof)); }', '    if (avoirMaxXof > 0) { setAvoirOuvert(true); setAvoirStr(String(posAvoirBal)); }'],
  ['le paiement en partie refuse au reste d une facture', CAISSE, 'const partielPossible = partielOffert(genre) && (!!rituelFige || !!resteDePiece) &&', 'const partielPossible = partielOffert(genre) && !!rituelFige &&'],
  ['le reste de la facture ne fait pas le net', CAISSE, ': resteDePiece ? resteDePiece.resteXof : ticket.aPayerXof;', ': ticket.aPayerXof;'],
  ['le catalogue ajoute au reste d une facture', CAISSE, '    if (verrou || resteDePiece || genreV5) return;\n    /* SUR UN RITUEL FIGÉ', '    if (verrou || genreV5) return;\n    /* SUR UN RITUEL FIGÉ'],
  ['l acompte se reecrit sur le reste', CAISSE, '        fx: fxDuJour, avoirXof: posAvoir, acompteXof: 0, reprise: true,', '        fx: fxDuJour, avoirXof: posAvoir, acompteXof: 0, reprise: false,'],
  ['le recu du reste sous la cle de la piece', CAISSE, 'cleUnique: cleDuRecu({ pieceId: inv.id, reprise: true, versementId: argentEntreP[0]?.id }),', 'cleUnique: CLE_DE_LA_PIECE(inv.id),'],
  ['les restes dus rouvrent la facture', JOURNEE, 'onClick={() => onEncaisserLaPiece(r.piece.id)}>Encaisser le reste</Button>', 'onClick={() => navigate(`/factures?id=${r.piece.id}`)}>Encaisser le reste</Button>'],
  ['Comptes solde sans la tuile Avoir', COMPTES, "navigate(VERS.encaisserLaPiece(inv.id, 'avoir'), { state: { retour: '/comptes' } });", "navigate(VERS.encaisserLaPiece(inv.id), { state: { retour: '/comptes' } });"],
  ['Factures oublie le retour', FACTURES, 'navigate(VERS.encaisserLaPiece(d.id), { state: { retour: `/factures?id=${d.id}` } });', 'navigate(VERS.encaisserLaPiece(d.id));'],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
globalThis.document = globalThis.document ?? {
  body: { dataset: {}, appendChild() {} }, addEventListener() {}, removeEventListener() {}, visibilityState: 'visible',
  createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [],
};`;

/** Le banc, bâti avec ou sans une faute, joué dans un fils. */
async function banc(faute) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-reste-d-une-facture-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    try {
      await build({
        entryPoints: [path.join(racine, 'scripts/verifie-le-reste-d-une-facture.harnais.ts')],
        bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'silent',
        loader: { '.css': 'empty' },
        plugins: faute ? [{
          name: 'la-faute-remise',
          setup(b) {
            b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
              const rel = path.relative(racine, args.path).split(path.sep).join('/');
              if (rel !== faute.fichier) return undefined;
              const contents = readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n').split(faute.avant).join(faute.apres);
              return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
            });
          },
        }] : [],
        define: {
          'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }),
          __FAUTE__: JSON.stringify(faute ?? null),
        },
        banner: { js: BANNIERE },
      });
    } catch (e) {
      /* Une faute qui casse la compilation est une faute criée. */
      return { status: 2, sortie: `compilation : ${String(e?.message ?? e).slice(0, 300)}` };
    }
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { status: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

if (!prouve) {
  const r = await banc(null);
  process.stdout.write(r.sortie);
  process.exitCode = r.status ?? 1;
} else {
  const propre = await banc(null);
  if (propre.status !== 0) {
    console.log('Le banc ne passe pas sur le code propre :');
    console.log(propre.sortie);
    process.exit(1);
  }
  const fichiers = [...new Set(PANNES.map((x) => x[1]))];
  const avant = new Map(fichiers.map((f) => [f, md5(f)]));
  let criees = 0;
  for (const [nom, fichier, a, b] of PANNES) {
    const texte = readFileSync(path.join(racine, fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(a).length - 1;
    let verdict;
    if (fois !== 1) verdict = `ABSENTE  (${fois} occurrence(s) du texte dans ${fichier})`;
    else {
      const r = await banc({ fichier, avant: a, apres: b });
      verdict = r.status !== 0 ? 'CRIEE   ' : 'MUETTE  ';
    }
    if (verdict.startsWith('CRIEE')) criees++;
    console.log(`${verdict} ${nom}`);
  }
  const intacts = fichiers.every((f) => md5(f) === avant.get(f));
  console.log(`\n${criees}/${PANNES.length} fautes criees${intacts ? ', fichiers intacts' : ', FICHIERS ALTERES'}.`);
  process.exit(criees === PANNES.length && intacts ? 0 : 1);
}
