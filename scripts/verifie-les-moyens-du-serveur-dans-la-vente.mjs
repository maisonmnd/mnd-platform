import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LES MOYENS DU SERVEUR DANS LA VENTE, ÉPROUVÉS · 9 décembre 2026 (les Portes
   du paiement, V2, écrans C et G). Payer par MTN, KkiaPay (au Trône et le QR)
   et « Envoyer le lien Régler » entrent dans la vente d'un rituel qui n'a pas
   encore sa pièce. La règle vit dans vente/caisse/la-piece-a-regler-pur.ts
   (`pieceARegler`, `peutDemanderAuServeur`, `lArgentArrive`,
   `pourboireAPartager`) et shared/choix-du-moyen-pur.ts (`serveurGrise`,
   `horsLigne`). Le harnais la JOUE sur des données, puis lit le câblage (la
   vente, les panneaux, la règle du choix).

   `node scripts/verifie-les-moyens-du-serveur-dans-la-vente.mjs [--prouve]`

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

const PUR = 'src/apps/trone/routes/vente/caisse/la-piece-a-regler-pur.ts';
const CHOIX = 'src/shared/choix-du-moyen-pur.ts';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const MTN = 'src/apps/trone/routes/clients/PayerParMtnAuTrone.tsx';
const KK = 'src/apps/trone/routes/clients/KkiapayAuTrone.tsx';
const PANNES = [
  /* I. Le ticket égale le rituel (2.2) */
  ['la Gamme passe au serveur', PUR, "  if (t.lignes.some((l) => l.kind === 'product')) return refus('gamme');\n", ''],
  ['une formation passe au serveur', PUR, "  if (t.lignes.some((l) => l.kind === 'formation')) return refus('formation');\n", ''],
  ['la remise passe au serveur', PUR, "  if (f(t.remisePct) > 0 || f(t.remiseXof) > 0 || t.lignes.some((l) => f(l.discEff ?? 0) > 0)) return refus('remise');\n", ''],
  ['le code passe au serveur', PUR, "  if (f(t.promoXof) > 0) return refus('code');\n", ''],
  ['une part passe au serveur', PUR, "  if (t.nbParts > 0) return refus('part');\n", ''],
  ['l avoir passe au serveur', PUR, "  if (f(t.avoirXof) > 0) return refus('avoir');\n", ''],
  ['sans rendez-vous, le serveur se propose', PUR, "  if (!t.rendezVous) return refus('sans-rendez-vous');\n", ''],
  ['d autres prestations passent au serveur', PUR, "  if (!memesPrestations(t.lignes, t.serviceIdsDuRituel)) return refus('prestations');\n", ''],
  ['un autre montant passe au serveur', PUR, "  if (f(t.aPayerXof) !== f(t.duDuRituelXof)) return refus('montant');\n", ''],
  ['hors ligne, le serveur se propose', PUR, "  if (t.horsLigne) return refus('hors-ligne');\n", ''],
  /* La pièce émise (2.1) */
  ['la piece emise nait payee', PUR, "    status: 'envoyée',", "    status: 'payée',"],
  ['la piece emise oublie l argent deja recu', PUR, '    ...(dejaRecu.length > 0 ? { payments: dejaRecu } : { payments: [] }),', '    payments: [],'],
  ['la piece emise ne nomme pas le rendez-vous', PUR, '    apptId: o.apptId,\n', ''],
  ['la piece emise perd le produitId de ses lignes', PUR, '    lines: [...o.lignes],', "    lines: o.lignes.map(({ produitId: _p, ...l }) => l),"],
  /* L'argent arrivé, le pourboire (2.4) */
  ['l argent arrive compte l acompte', PUR, "v.method !== 'Acompte' && v.method !== 'Avoir' && f(v.amountXof) > 0", 'f(v.amountXof) > 0'],
  ['l argent connu compte comme arrive', PUR, '.filter((v) => !deja.has(v.id) &&', '.filter((v) =>'],
  ['le pourboire se partage deux fois', PUR, '  if (parts.some((t) => t.invoiceId === piece.id)) return 0;\n', ''],
  ['Rouvrir ne dit pas la demande en vol', PUR, '    rouvrir: o.enVol ? ', '    rouvrir: false ? '],
  /* Le choix du moyen */
  ['les moyens du serveur paraissent sans rendez-vous', CHOIX, '    .filter((rail) => !(sansServeur && RAILS_DU_SERVEUR.includes(rail)))', '    .filter(() => true)'],
  ['le ticket inegal ne grise pas', CHOIX, '    if (c.serveurGrise) return c.serveurGrise;\n', ''],
  ['hors ligne ne grise pas', CHOIX, '    if (c.horsLigne) return HORS_LIGNE;\n', ''],
  ['grise compte pour une panne', CHOIX, 'const griseServeur = RAILS_DU_SERVEUR.includes(rail) && !!hors &&', 'const griseServeur = false &&'],
  ['la raison du ticket inegal ne se dit pas', CHOIX, '          : serveurGrise\n', '          : false\n'],
  /* La vente */
  ['la piece s emet sans relire la piece du rendez-vous', CAISSE, '      if (lue.pieceRelue) {\n        setAvisDeLaReprise(ditLaPieceChangee(undefined, lue.pieceRelue));', '      if (false) {\n        setAvisDeLaReprise(ditLaPieceChangee(undefined, lue.pieceRelue));'],
  ['la garde L15 oubliee avant l emission', CAISSE, "      const verdict = await relisEtJugeLaVente();\n      if (generation.current !== gen) return { ok: false, erreur: 'la vente a été quittée' };", "      const verdict = null as Awaited<ReturnType<typeof relisEtJugeLaVente>>;\n      if (generation.current !== gen) return { ok: false, erreur: 'la vente a été quittée' };"],
  ['la piece emise s ajoute en jumelle', CAISSE, '      setInvoices((prev) => verseSurLaPiece(prev, piece));', '      setInvoices((prev) => [piece, ...prev]);'],
  ['la vente neuve ajoute une jumelle', CAISSE, '    setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));', '    setInvoices((prev) => [inv, ...prev]);'],
  ['le ticket inegal s emet quand meme', CAISSE, '    if (!verdictServeur.ok) return { ok: false, erreur: verdictServeur.raison };\n', ''],
  ['le ticket ne se verrouille pas au bouton', CAISSE, '    if (verrou || (optionServeur && !mndPay)) return;', '    if (optionServeur && !mndPay) return;'],
  ['le catalogue ajoute sur un ticket verrouille', CAISSE, '    if (verrou) return;\n    /* SUR UN RITUEL FIGÉ', '    /* SUR UN RITUEL FIGÉ'],
  ['les tuiles restent libres sur un ticket verrouille', CAISSE, 'occupe={occupe || verrou}', 'occupe={occupe}'],
  ['Rouvrir pendant une demande en vol', CAISSE, '    if (!pieceEmise || demandeEnVol) return;\n    const id = apptToSettle;', '    if (!pieceEmise) return;\n    const id = apptToSettle;'],
  ['la vente quittee garde l identifiant de la piece emise', CAISSE, '    if (pieceEmise) setTicketId(`inv-${uid()}`);\n', ''],
  ['les moyens du serveur sans rendez-vous dans la vente', CAISSE, 'const railsDuServeur = !!rituelChoisi && !rituelFige;', 'const railsDuServeur = true;'],
  ['le ticket inegal ne dit rien dans la vente', CAISSE, 'const serveurGrise: string | undefined = railsDuServeur && !verdictServeur.ok ? verdictServeur.raison : undefined;', 'const serveurGrise: string | undefined = undefined;'],
  ['l honneur parle a l arrivee de l argent', CAISSE, 'honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });', 'honoreALEncaissement(rituelChoisi.id, svcById, { caisse: caisseDuServeur });'],
  ['la fermeture ecrit payee', CAISSE, '    honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });', "    honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });\n    setInvoices((prev) => prev.map((p) => (p.id === em.id ? { ...p, status: 'payée' as const } : p)));"],
  ['la Gamme au bon moment oubliee', CAISSE, "gammeAuBonMoment: noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente)", 'gammeAuBonMoment: a.gammeAuBonMoment'],
  ['le pourboire se partage sans garde a la fermeture', CAISSE, 'const tip = inv ? pourboireAPartager(inv, tipsStore.get(), em.pourboireXof) : 0;', 'const tip = em.pourboireXof;'],
  ['la vente ne se ferme plus seule', CAISSE, '    if (argentArriveXof > 0 || venteFermee) fermeSurLArgent();', '    if (false) fermeSurLArgent();'],
  ['le lien Regler honore le rendez-vous (M08 suspendu)', CAISSE, '    noteLEnvoiDuLien(rituelChoisi.id);\n', '    noteLEnvoiDuLien(rituelChoisi.id);\n    honoreALEncaissement(rituelChoisi.id, svcById, { muet: true });\n'],
  ['le lien part sans la devise', CAISSE, 'const msg = signeLeMessage(`${maisonNom()}\\n${motDuLienRegler(', 'const msg = (`${maisonNom()}\\n${motDuLienRegler('],
  ['le lien part sans emettre la piece', CAISSE, "    const p = await emetLaPieceDuServeur('lien');\n    if (!p.ok) { toast(", '    const p = { ok: true as boolean, erreur: undefined as string | undefined };\n    if (!p.ok) { toast('],
  ['le lien part sans noter l envoi', CAISSE, '    noteLEnvoiDuLien(rituelChoisi.id);\n', ''],
  ['le lien s offre sur une piece reprise', CAISSE, 'const peutEnvoyerLeLien = !!rituelChoisi && !rituelFige && !ticketVide', 'const peutEnvoyerLeLien = !!rituelChoisi && !ticketVide'],
  ['le bouton MTN sans les frais', CAISSE, 'libelleDuBouton={`Encaisser ${fmtMoney(boutonXof, currency)}`}', 'libelleDuBouton={`Encaisser ${fmtMoney(resteApresParts, currency)}`}'],
  /* Les panneaux */
  ['le panneau MTN n attend pas la piece', MTN, '    const p = await emetLaPiece();\n    if (!vivant.current) return;', '    const p = emetLaPiece() as { ok: boolean; erreur?: string };'],
  ['KkiaPay n attend pas la piece', KK, "  const p = await emetLaPiece();\n  if (!vivant()) return { erreur: 'La vente a été quittée.' };", '  const p = emetLaPiece() as { ok: boolean; erreur?: string };'],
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-les-moyens-du-serveur-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    try {
      await build({
        entryPoints: [path.join(racine, 'scripts/verifie-les-moyens-du-serveur-dans-la-vente.harnais.ts')],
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
        /* L'identité (la devise) tire le magasin : un localStorage de banc, sans réseau. */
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
