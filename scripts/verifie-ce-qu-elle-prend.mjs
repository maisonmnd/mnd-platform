import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* CE QU'ELLE PREND, ÉPROUVÉ · 14 décembre 2026 (les Portes du paiement, V5,
   P7, les crédits ; écran E). Une échéance de formule, une carte cadeau, un
   avoir à verser passent par la vente de la Caisse (`/caisse?formule=`,
   `?carte=`, `?avoir=`) ; chaque genre garde son écrivain d'aujourd'hui, et
   seul le panier crée une pièce. La règle vit dans
   vente/caisse/ce-qu-elle-prend-pur.ts, l'adresse dans
   vente/caisse/adresse-de-la-caisse-pur.ts, le dépôt dans
   shared/avoir-a-verser-pur.ts ; les écrivains sont joués sur des données
   (cartes-actions, cagnotte, la file hors ligne de gestes-de-l-abonnement) ;
   le câblage est lu dans la vente et les quatre entrées.

   `node scripts/verifie-ce-qu-elle-prend.mjs [--prouve]`

   Le banc tourne dans un PROCESSUS FILS ; son dossier temporaire s'efface
   dans un `finally`. `--prouve` remet chaque faute UNE À UNE et exige que le
   banc crie. LA FAUTE NE S'ÉCRIT JAMAIS DANS LE DÉPÔT : elle est servie à
   esbuild au chargement du fichier, et au harnais quand il lit une source
   (`__FAUTE__`). Les empreintes des fichiers sont comparées avant et après.
   Une faute dont le texte ne se trouve plus (exactement une fois) fait
   échouer la preuve : elle ne prouverait rien. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const REGLE = 'src/apps/trone/routes/vente/caisse/ce-qu-elle-prend-pur.ts';
const ADRESSE = 'src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur.ts';
const AVOIR = 'src/shared/avoir-a-verser-pur.ts';
const VERS = 'src/shared/prochaine-action-pur.ts';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const ABO = 'src/apps/trone/routes/equipe/Abonnements.tsx';
const CARTE_ABO = 'src/apps/trone/routes/clients/CarteAbonnement.tsx';
const CC = 'src/apps/trone/routes/vente/CartesCadeaux.tsx';
const COMPTES = 'src/apps/trone/routes/finances/Comptes.tsx';
const PANNES = [
  /* I. La règle des genres */
  ['la tuile Avoir reste pour une echeance, une carte, un avoir', REGLE, '  return tuilesOffertes({ avoirXof: estUnGenreDeV5(g) ? 0 : o.avoirXof, enDevise: o.enDevise });', '  return tuilesOffertes({ avoirXof: o.avoirXof, enDevise: o.enDevise });'],
  ['le terminal de la banque n est plus masque (ses frais n ont pas de piece)', REGLE, "  m.set('terminal', RAISON_SANS_TERMINAL(g));\n", ''],
  ['les moyens du serveur ne sont plus masques', REGLE, "  for (const r of ['mtn', 'kkiapay', 'qrKkiapay', 'fedapay', 'tapgo', 'lien-regler'] as const) m.set(r, RAISON_SANS_SERVEUR(g));\n", ''],
  ['la ligne du choix garde les options masquees', REGLE, '  const options = ligne.options.filter((o) => !masquees.has(o.id as OptionMasquee));', '  const options = ligne.options;'],
  ['le plafond ignore la direction', REGLE, '  if (o.estDirection) return { maxXof: PLAFOND_DE_LA_RPC_XOF, auDela };\n', ''],
  ['toute l equipe verse plus que l echeance (la lune avance)', REGLE, '  return { maxXof: propose, auDela: `${auDela} Seule la direction verse plus que l’échéance.` };', '  return { maxXof: PLAFOND_DE_LA_RPC_XOF, auDela: `${auDela} Seule la direction verse plus que l’échéance.` };'],
  ['le montant tape depasse le plafond', REGLE, '  return n > max ? { xof: max, ramene: true, invalide: false } : { xof: n, ramene: false, invalide: false };', '  return { xof: n, ramene: false, invalide: false };'],
  ['les parts restent offertes pour ces genres', REGLE, 'export const partsOffertes = (g: GenreDeLaVente): boolean => !estUnGenreDeV5(g);', 'export const partsOffertes = (g: GenreDeLaVente): boolean => !!g;'],
  ['le pourboire reste offert pour ces genres', REGLE, 'export const pourboireOffert = (g: GenreDeLaVente): boolean => !estUnGenreDeV5(g);', 'export const pourboireOffert = (g: GenreDeLaVente): boolean => !!g;'],
  ['la devise s offre a l echeance', REGLE, "export const deviseOfferte = (g: GenreDeLaVente): boolean => g !== 'echeance' && g !== 'carte';", "export const deviseOfferte = (g: GenreDeLaVente): boolean => g !== 'carte';"],
  ['le montant propose oublie l echu au jour', REGLE, '  const v = argent.aRegleAujourdhuiXof || argent.prochaine?.montantXof', '  const v = argent.prochaine?.montantXof'],
  /* II. L'adresse */
  ['la piece d une formule reste refusee (le double registre, ou le refus de V4)', ADRESSE, '    if (p.subId) return lEcheance(l, p.subId, { pieceId: p.id });', "    if (p.subId) return { geste: 'refus', dit: 'formule', pieceId: p.id };"],
  ['une carte deja reglee s encaisse encore', ADRESSE, "    if (k.statut !== 'a-regler') return { geste: 'refus', dit: 'Cette carte est déjà réglée : son code existe.' };\n", ''],
  ['la Cagnotte d un autre foyer se verse', ADRESSE, "    if (!c.familyId || g.familyId !== c.familyId) return { geste: 'refus', dit: 'Cette Cagnotte n’est pas celle de son compte famille : versez depuis Comptes, sur le bon foyer.' };\n", ''],
  ['une cliente archivee verse un avoir, paie une echeance', ADRESSE, "  if (c.archived) return { geste: 'refus', dit: 'Sa fiche est archivée : rouvrez-la d’abord.', ...piece };\n", ''],
  ['« Retour aux abonnements » et « aux cartes cadeaux » muets', ADRESSE, "    '/abonnements': 'aux abonnements', '/cartes-cadeaux': 'aux cartes cadeaux',\n", ''],
  ['la carte neuve lue dans l etat garde une remise bancale', ADRESSE, "remise: o.remise === 'imprimee' ? 'imprimee' : 'numerique'", 'remise: o.remise as never'],
  ['l adresse VERS de l echeance se trompe de parametre', VERS, 'encaisserLEcheance: (subId: string) => `/caisse${q({ formule: subId })}`,', 'encaisserLEcheance: (subId: string) => `/caisse${q({ facture: subId })}`,'],
  /* III. L'avoir */
  ['le depot se reecrit sous le meme identifiant (un double clic, deux depots)', AVOIR, '  if (prev.some((m) => m.id === d.id)) return { registre: [...prev], pose: false };\n', ''],
  ['la Cagnotte n est plus nommee par le depot', AVOIR, '    ...(d.cagnotteId ? { cagnotteId: d.cagnotteId } : {}),\n', ''],
  ['le depot oublie qui a encaisse', AVOIR, "d.encaissePar ? `encaissé par ${d.encaissePar}` : ''", "''"],
  /* IV. Le câblage de la vente */
  ['l identifiant de l echeance se tire au clic, pas a l ouverture', CAISSE, '    setIdDuGeste(`pay-${uid()}`);', "    setIdDuGeste('');"],
  ['l echeance ne se date plus de la vente (D8)', CAISSE, '          id: idDuGeste, date: dateVente, montantXof: montantV5, moyen: pay,', "          id: idDuGeste, date: '2026-01-01', montantXof: montantV5, moyen: pay,"],
  ['la caisse de l echeance n est plus celle du moyen', CAISSE, '          cashbox: caisseV5,\n          note: `Abonnement', "          cashbox: 'Caisse principale',\n          note: `Abonnement"],
  ['la garde L15 oublie le contrat de la formule', CAISSE, '          const contratLu = await relisLeContrat(genreV5.subId);', "          const contratLu = { lu: false as const, pourquoi: 'hors-ligne' as const };"],
  ['le recu part sans le pieceId de la RPC', CAISSE, 'if (r.pieceId && !r.enAttente && !r.deja && envoyerRecu', 'if (envoyerRecu'],
  ['une carte deja reglee se reencaisse (un second code)', CAISSE, "        if (dejaLa && dejaLa.statut !== 'a-regler') { setAvisV5(", '        if (false) { setAvisV5('],
  ['une carte ou un avoir ecrit une piece', CAISSE, '        naitLaCaisse();\n        let code: string;', '        naitLaCaisse(); setInvoices((prev) => prev);\n        let code: string;'],
  ['la Cagnotte ne s abonde plus dans le meme geste', CAISSE, '      const ajoutPose = genreV5.cagnotteId ? poseLAjoutSiVerse(genreV5.cagnotteId, dateVente) : false;', '      const ajoutPose = false;'],
  ['un depot deja inscrit se reecrit en silence', CAISSE, "      if (!pose) { setAvisV5('Ce versement était déjà inscrit sur son avoir : rien n’a été écrit deux fois.'); return; }\n", ''],
  ['l avoir du compte paie une echeance', CAISSE, '  const posAvoir = estUnGenreDeV5(genre) ? 0 : avoirDeLaVente.prisXof;', '  const posAvoir = avoirDeLaVente.prisXof;'],
  ['le pourboire reste pour une echeance', CAISSE, '  const pourboire = !pourboireOffert(genre) ? 0 :', '  const pourboire = false ? 0 :'],
  ['la capture s offre pour une echeance (elle ouvrirait MTN note)', CAISSE, '{!verrou && !genreV5 && <DeposerUneCapture', '{!verrou && <DeposerUneCapture'],
  ['un moyen refuse par le genre s encaisse quand meme (le bouton du pied)', CAISSE, '|| horsCarnet > 0 || !!moyenRefuseV5 || !!avisV5 || (fxOnEff && resteApresParts > 0', '|| horsCarnet > 0 || !!avisV5 || (fxOnEff && resteApresParts > 0'],
  ['un moyen refuse par le genre s encaisse quand meme (la barre du pouce)', CAISSE, '|| devisMissing.length > 0 || !!moyenRefuseV5 || !!avisV5 || (pay !== MND && !optionServeur && fxOnEff', '|| devisMissing.length > 0 || !!avisV5 || (pay !== MND && !optionServeur && fxOnEff'],
  ['un moyen refuse par le genre s encaisse quand meme (checkout)', CAISSE, '    if (genreV5 && (mndPay || partiel || parts.length > 0 || moyenRefuseV5 || avisV5 || montantV5 <= 0)) return;', '    if (genreV5 && (mndPay || partiel || parts.length > 0 || avisV5 || montantV5 <= 0)) return;'],
  ['le catalogue ajoute a une echeance', CAISSE, '    if (verrou || resteDePiece || genreV5) return;\n    /* SUR UN RITUEL FIGÉ', '    if (verrou || resteDePiece) return;\n    /* SUR UN RITUEL FIGÉ'],
  /* IV. Les entrées */
  ['Abonnements : « Regler » oublie le retour', ABO, "    navigate(VERS.encaisserLEcheance(m.id), { state: { retour: '/abonnements' } });", '    navigate(VERS.encaisserLEcheance(m.id));'],
  ['CarteAbonnement : « Encaisser » oublie le retour a sa fiche', CARTE_ABO, 'navigate(VERS.encaisserLEcheance(subId), { state: { retour: `/customers?id=${client.id}` } })', 'navigate(VERS.encaisserLEcheance(subId))'],
  ['CartesCadeaux : « Encaisser » oublie le retour', CC, "navigate(VERS.encaisserLaCarte(c.id), { state: { retour: '/cartes-cadeaux' } })", 'navigate(VERS.encaisserLaCarte(c.id))'],
  ['CartesCadeaux : la carte neuve perd ses mots', CC, "navigate(VERS.encaisserLaCarte('neuve'), { state: { retour: '/cartes-cadeaux', carte: aVendre } })", "navigate(VERS.encaisserLaCarte('neuve'), { state: { retour: '/cartes-cadeaux' } })"],
  ['Comptes : la Cagnotte oubliee a l adresse', COMPTES, "navigate(VERS.verserUnAvoir(cliente, cagnotteId, holder.type", "navigate(VERS.verserUnAvoir(cliente, undefined, holder.type"],
  ['Comptes : la fenetre de depot ecrit encore un depot neuf', COMPTES, "  if (kind === 'depot' && !edite) {", '  if (false) {'],
  ['Comptes : le registre du compte verse encore dans la fenetre', COMPTES, "if (kind === 'depot') verseALaCaisse(ledgerHolder); else setDeposit({ holder: ledgerHolder, kind });", 'setDeposit({ holder: ledgerHolder, kind });'],
  /* V. La contre-relecture du 15 décembre 2026 : chaque constat d'argent a sa faute. */
  /* Vague C (17 décembre 2026) : MTN noté et KkiaPay rouverts, la référence gardée au serveur avant chaque écrivain. */
  ['[C] « Elle l a deja envoye » redevient masque', REGLE, "  for (const r of ['mtn', 'kkiapay', 'qrKkiapay'", "  m.set('momopay', RAISON_SANS_TERMINAL(g));\n  for (const r of ['mtn', 'kkiapay', 'qrKkiapay'"],
  ['[C] les tuiles Mobile money et Carte redisparaissent', REGLE, '  return tuilesOffertes({ avoirXof: estUnGenreDeV5(g) ? 0 : o.avoirXof, enDevise: o.enDevise });',
    "  return tuilesOffertes({ avoirXof: estUnGenreDeV5(g) ? 0 : o.avoirXof, enDevise: o.enDevise }).filter((t) => !estUnGenreDeV5(g) || (t.id !== 'mobile' && t.id !== 'carte'));"],
  ['[C] la ligne Mobile money ne dit plus la reference gardee', REGLE, "ligne.options.some((o) => o.id === 'momopay') ? REFERENCE_GARDEE(g) : ligne.pourquoi;", 'ligne.pourquoi;'],
  ['[C] checkout refuse encore MTN note', CAISSE, '      if (!pay || !idDuGeste) return;\n      const clientV5', "      if (!pay || famPay === 'momo' || !idDuGeste) return;\n      const clientV5"],
  ['[C] l echeance s ecrit sans garder sa reference', CAISSE, '        if (!(await gardeLaReference())) return;\n        const versement: VersementDuComptoir = {', '        const versement: VersementDuComptoir = {'],
  ['[C] la carte s ecrit sans garder sa reference', CAISSE, '        if (!(await gardeLaReference())) return;\n        /* La preuve du paiement au bout', '        /* La preuve du paiement au bout'],
  ['[C] l avoir s ecrit sans garder sa reference', CAISSE, '      if (!(await gardeLaReference())) return;\n      /* La preuve du paiement dans la note du dépôt', '      /* La preuve du paiement dans la note du dépôt'],
  ['[C] une reference refusee laisse ecrire', CAISSE, '        if (!t || generation.current !== gen) return false;', '        if (generation.current !== gen) return false;'],
  ['[C] la reference gardee ne se dit plus dans la vente', CAISSE, 'data-caisse="reference-gardee"', 'data-caisse="sans-mobile-ni-carte"'],
  ['[C] la tuile Carte d un credit prend le terminal d office', CAISSE, 'if (ch.rail && !(genreV5 && moyenRefuseParLeGenre(genre, ch.rail))) { prendsLeMoyen(', 'if (ch.rail) { prendsLeMoyen('],
  ['[2] apres un refus du serveur, le geste redevient « Rouvrir » (un identifiant neuf)', REGLE, "  return o.refusDuServeur ? 'reessayer' : 'rouvrir';", "  return 'rouvrir';"],
  ['[2] le second essai change de montant', REGLE, '  if (Math.round(premier.montantXof) !== Math.round(o.montantXof)) return', '  if (false) return'],
  ['[2] la vente oublie le refus du serveur', CAISSE, '          setRefusDuServeur(true);\n', ''],
  ['[2] le second essai change de moyen sans que la vente le voie', CAISSE, '      ?? essaiQuiDiffere(premierEssaiV5, { montantXof: montantV5, moyen: pay })\n', '\n'],
  ['[3] le recu compte ce versement deux fois (la piece deja synchronisee)', REGLE, 'o.payments.filter((p) => p.id !== o.idDuGeste)', 'o.payments.filter((p) => !!p)'],
  ['[3] le recu lit le regle de la piece locale moins ce versement', CAISSE, 'deposit: recu.dejaAvantXof > 0 ?', 'deposit: invoiceRegleXof(piece) - montantV5 > 0 ?'],
  ['[4] un paquet propose plus que ce qu il doit (le prix entier d un paquet solde)', REGLE, "  return mode === 'pack' ? Math.min(n, resteDuPaquetXof(argent)) : n;", '  return n;'],
  ['[4] la direction verse au-dela du reste du paquet', REGLE, 'reste ?? PLAFOND_DE_LA_RPC_XOF);', 'PLAFOND_DE_LA_RPC_XOF);'],
  ['[4] un paquet solde ne se dit plus', REGLE, '    if (reste === 0) return { maxXof: 0, auDela: PAQUET_SOLDE };\n', ''],
  ['[4] la vente propose sans le mode', CAISSE, 'proposeXof: montantProposeDeLEcheance(releve?.argent, prix, mode)', 'proposeXof: montantProposeDeLEcheance(releve?.argent, prix)'],
  ['[4] Abonnements offre « Regler » sur un paquet solde', ABO, '    return resteDuPaquetXof(r.argent) > 0;', '    return true;'],
  ['[5] le recu se propose pour une carte ou un avoir', REGLE, 'export const recuOffert = (g: GenreDeLaVente): boolean => !estUnCredit(g);', 'export const recuOffert = (g: GenreDeLaVente): boolean => !!g;'],
  ['[6] la garde oublie les versements du contrat (une piece neuve passe)', REGLE, '  for (const v of [...o.contrat, ...o.piece]) {', '  for (const v of [...o.piece]) {'],
  ['[6] la garde compte le versement de cette vente (un second essai se bloque)', REGLE, 'if (!v.id || v.id === o.idDuGeste || o.connus.has(v.id)) continue;', 'if (!v.id || o.connus.has(v.id)) continue;'],
  ['[6] la veille oublie les versements du contrat a l ouverture', CAISSE, '      connus: new Set([...(sub.payments ?? []).map((v) => v.id), ...(piece', '      connus: new Set([...(piece'],
  ['[7] « 1e5 » redevient un montant', REGLE, '  if (!/^\\d+$/.test(s)) return { xof: 0, ramene: false, invalide: true };\n', ''],
  ['[7] le montant ramene se tait', REGLE, '{ xof: max, ramene: true, invalide: false }', '{ xof: max, ramene: false, invalide: false }'],
  ['[7] le champ garde n importe quel texte', CAISSE, 'setMontantV5Str(chiffresSeuls(e.target.value))', 'setMontantV5Str(e.target.value)'],
  ['[9] la cliente d un autre foyer verse sur un autre compte', ADRESSE, '    if (foyerId && c.familyId !== foyerId) return', '    if (false) return'],
  ['[9] le porteur n est plus compare au foyer vise', REGLE, "  if (porteur?.type === 'family' && porteur.id === foyerId) return undefined;", '  return undefined;'],
  ['[9] Comptes oublie le foyer', COMPTES, "holder.type === 'family' ? holder.id : undefined", 'undefined'],
  ['[9] la vente oublie le foyer de l adresse', CAISSE, 'ouvreLAvoir(d.clientId, d.cagnotteId, d.foyerId)', 'ouvreLAvoir(d.clientId, d.cagnotteId)'],
  ['[9] la vente ecrit l avoir sans verifier le foyer', CAISSE, '      if (refusDuFoyer) { setAvisV5(refusDuFoyer); return; }\n', ''],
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-ce-qu-elle-prend-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    try {
      await build({
        entryPoints: [path.join(racine, 'scripts/verifie-ce-qu-elle-prend.harnais.ts')],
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
