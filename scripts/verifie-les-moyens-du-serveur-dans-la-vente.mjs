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
  /* L'argent jugé contre le moyen demandé (contre-relecture, constats 1 et 8) */
  ['un versement etranger passe pour regle', PUR, "  if (etrangers.length > 0) {\n    return { k: 'etranger'", "  if (false) {\n    return { k: 'etranger'"],
  ['un versement partiel passe pour regle', PUR, "  if (reste > 0 && piece.status !== 'payée') return { k: 'partiel', sommeXof: arrive.sommeXof, resteXof: reste };\n", ''],
  ['tout versement est du moyen demande', PUR, "  if (moyen === 'mtn') return id.startsWith('mtn-') || caisse === 'MTN Collection' || dit === 'MTN Collection';\n  return id.startsWith('kkia-') || caisse === 'KkiaPay' || dit === 'KkiaPay';", '  return true;'],
  ['la jumelle du serveur n est pas vue', PUR, "  return pieces.find((p) => p.apptId === rdvId && p.id !== ticketId && p.status !== 'annulée' && (p.kind ?? 'facture') === 'facture') ?? null;", '  return null;'],
  ['le numero du lien ignore le numero a prevenir', PUR, "  const aPrevenir = chiffres(o.rdv?.numeroAPrevenir);\n  if (aPrevenir) return { numero: aPrevenir };\n", ''],
  ['sans numero, aucune raison', PUR, "  return { numero: '', raison: 'aucun numéro sur sa fiche : le lien n’a personne à qui partir' };", "  return { numero: '' };"],
  ['le bouton MTN tait le pourboire', PUR, "  `Encaisser ${argent(boutonXof)}${f(pourboireXof) > 0 ? ` + ${argent(f(pourboireXof))} de pourboire` : ''}`;", '  `Encaisser ${argent(boutonXof)}`;'],
  ['le lien prepare se dit envoye', PUR, "  if (lien.creeLe) return `À régler · lien Régler préparé à", "  if (lien.creeLe) return `À régler · lien Régler envoyé à"],
  /* La vente */
  ['la piece s emet sans relire la piece du rendez-vous', CAISSE, '      if (lue.pieceRelue) {\n        setAvisDeLaReprise(ditLaPieceChangee(undefined, lue.pieceRelue));', '      if (false) {\n        setAvisDeLaReprise(ditLaPieceChangee(undefined, lue.pieceRelue));'],
  ['la garde L15 oubliee avant l emission', CAISSE, "      const relue = await relisLaVenteEtSesPieces();\n      const verdict = relue.verdict;", "      const relue = { verdict: null, pieces: [] as Invoice[], lu: false };\n      const verdict = relue.verdict;"],
  ['la jumelle au serveur n arrete pas l emission (constat 3)', CAISSE, '      if (jumelle) {\n        setAvisDeLaReprise(ditLaPieceChangee(undefined, jumelle));', '      if (false) {\n        setAvisDeLaReprise(ditLaPieceChangee(undefined, jumelle));'],
  ['la veille L15 desarmee a l emission (constat 6)', CAISSE, '      setAvisDuServeur(null);\n      return { ok: true };\n    } finally {', '      setAvisDuServeur(null);\n      setVeille(null);\n      return { ok: true };\n    } finally {'],
  ['la vente dit Encaisse sans juger l argent (constats 1 et 8)', CAISSE, "    const juge = jugeLArgentArrive(inv, em.connus, em.moyen);\n    if (juge.k !== 'regle') {", "    const juge = jugeLArgentArrive(inv, em.connus, em.moyen);\n    if (juge.k === 'rien') {"],
  ['le prix ne se fige pas a l argent (constat 6)', CAISSE, '        ...(typeof fige.priceXof === \'number\' ? { prixFigeParLArgent: fige.priceXof } : {}),\n        /* LA GAMME AU BON MOMENT', '        /* LA GAMME AU BON MOMENT'],
  ['la vente se ferme sur tout versement (constat 8)', CAISSE, "    if (argentJuge.k === 'regle') { fermeSurLArgent(); return; }", "    if (argentJuge.k !== 'rien') { fermeSurLArgent(); return; }"],
  ['la garde L15 ne dit rien sous le verrou', CAISSE, '    else if (venteFermee) setAvisDuServeur(', '    else if (false) setAvisDuServeur('],
  ['Fermer sans argent honore le rendez-vous (constat 1)', CAISSE, '  const quitteLeServeur = () => {\n    setDemandeEnVol(false);', '  const quitteLeServeur = () => {\n    setDemandeEnVol(false);\n    honoreALEncaissement(rituelChoisi?.id ?? \'\', svcById, { muet: true });'],
  ['le verdict n est pas fige apres l emission (constat 2)', CAISSE, 'const verdictServeur: VerdictDuServeur = verrou ? { ok: true } : verdictVif;', 'const verdictServeur: VerdictDuServeur = verdictVif;'],
  ['le hors-ligne n est pas fige apres l emission (constat 2)', CAISSE, 'const horsLigneIci = verrou ? false : !enLigne;', 'const horsLigneIci = !enLigne;'],
  ['le reseau n est pas ecoute (constat 13)', CAISSE, "    window.addEventListener('online', dit);\n    window.addEventListener('offline', dit);\n", ''],
  ['le verrou tient au CSS seul (constat 7)', CAISSE, '<fieldset className="trv-vente__corps" disabled={verrou || undefined}>{children}</fieldset>', '<div className="trv-vente__corps">{children}</div>'],
  ['la date bouge sous le verrou (constat 7)', CAISSE, "peutChanger: estDirection && !verrou && genre !== 'carte',", "peutChanger: estDirection && genre !== 'carte',"],
  ['le lien suit la fiche, pas le numero a prevenir (constat 10)', CAISSE, 'const numeroDuLien = numeroDuLienRegler({ rdv: rituelChoisi, tete: posClient, payeuse: posPayer });', "const numeroDuLien = { numero: (posPayer?.phone ?? posClient?.phone ?? '').replace(/\\D/g, ''), raison: undefined as string | undefined };"],
  ['le lien sans numero ne dit rien (constat 10)', CAISSE, '                      : numeroDuLien.raison\n                        /* Sans numéro, la raison est dite (constat 10). */\n                        ? `Le lien ne peut pas partir : ${numeroDuLien.raison}.`\n', ''],
  ['les panneaux ne recoivent pas onQuitte (constat 1)', CAISSE, 'onQuitte={quitteLeServeur} onOccupe={setDemandeEnVol}\n                      telephone', 'onOccupe={setDemandeEnVol}\n                      telephone'],
  ['la piece emise s ajoute en jumelle', CAISSE, '      setInvoices((prev) => verseSurLaPiece(prev, piece));', '      setInvoices((prev) => [piece, ...prev]);'],
  ['la vente neuve ajoute une jumelle', CAISSE, '    setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));', '    setInvoices((prev) => [inv, ...prev]);'],
  ['le ticket inegal s emet quand meme', CAISSE, '    if (!verdictServeur.ok) return { ok: false, erreur: verdictServeur.raison };\n', ''],
  ['le ticket ne se verrouille pas au bouton', CAISSE, '    if (verrou || (optionServeur && !mndPay)) return;', '    if (optionServeur && !mndPay) return;'],
  ['le catalogue ajoute sur un ticket verrouille', CAISSE, '    if (verrou || resteDePiece || genreV5) return;\n    /* SUR UN RITUEL FIGÉ', '    if (resteDePiece || genreV5) return;\n    /* SUR UN RITUEL FIGÉ'],
  ['les tuiles restent libres sur un ticket verrouille', CAISSE, 'occupe={occupe || verrou}', 'occupe={occupe}'],
  ['Rouvrir pendant une demande en vol', CAISSE, '    if (!pieceEmise || demandeEnVol) return;\n    const id = apptToSettle;', '    if (!pieceEmise) return;\n    const id = apptToSettle;'],
  ['la vente quittee garde l identifiant de la piece emise', CAISSE, '    if (pieceEmise) setTicketId(`inv-${uid()}`);\n', ''],
  ['les moyens du serveur sans rendez-vous dans la vente', CAISSE, 'const railsDuServeur = !!rituelChoisi && !rituelFige;', 'const railsDuServeur = true;'],
  ['[C] la sante des moyens redevient ecrite en dur', CAISSE, 'montantXof: resteApresParts, sante: santeDesMoyens,', 'montantXof: resteApresParts, sante: { mtn: { ouvert: true, repond: true }, fedapay: { ouvert: true, repond: true } },'],
  ['le ticket inegal ne dit rien dans la vente', CAISSE, 'const serveurGrise: string | undefined = railsDuServeur && !verdictServeur.ok ? verdictServeur.raison : undefined;', 'const serveurGrise: string | undefined = undefined;'],
  ['l honneur parle a l arrivee de l argent', CAISSE, 'honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });', 'honoreALEncaissement(rituelChoisi.id, svcById, { caisse: caisseDuServeur });'],
  ['la fermeture ecrit payee', CAISSE, '    honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });', "    honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });\n    setInvoices((prev) => prev.map((p) => (p.id === em.id ? { ...p, status: 'payée' as const } : p)));"],
  /* La vente note aussi la Gamme au bon moment à l'encaissement (V7, deux autres endroits) : la panne vise celui de la fermeture, par son commentaire. */
  ['la Gamme au bon moment oubliee', CAISSE, "pour la mesure. */\n        ...(auBonMoment.length > 0 ? { gammeAuBonMoment: noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente) }", "pour la mesure. */\n        ...(auBonMoment.length > 0 ? { gammeAuBonMoment: a.gammeAuBonMoment }"],
  ['le pourboire se partage sans garde a la fermeture', CAISSE, 'const tip = inv ? pourboireAPartager(inv, tipsStore.get(), em.pourboireXof) : 0;', 'const tip = em.pourboireXof;'],
  ['la vente ne se ferme plus seule', CAISSE, "    if (argentJuge.k === 'regle') { fermeSurLArgent(); return; }", "    if (false) { fermeSurLArgent(); return; }"],
  ['le lien Regler honore le rendez-vous (M08 suspendu)', CAISSE, "    if (!jeton) { toast('Le lien n’a pas pu se poser : le rendez-vous est introuvable sur ce poste.'); return; }\n    const tete", "    if (!jeton) { toast('Le lien n’a pas pu se poser : le rendez-vous est introuvable sur ce poste.'); return; }\n    honoreALEncaissement(rituelChoisi.id, svcById, { muet: true });\n    const tete"],
  ['le lien part sans la devise', CAISSE, 'const msg = signeLeMessage(`${maisonNom()}\\n${motDuLienRegler(', 'const msg = (`${maisonNom()}\\n${motDuLienRegler('],
  ['le lien part sans emettre la piece', CAISSE, "    const p = await emetLaPieceDuServeur('lien');\n    if (!p.ok) { toast(", '    const p = { ok: true as boolean, erreur: undefined as string | undefined };\n    if (!p.ok) { toast('],
  /* Constat 5 : « envoyé » ne s'écrit jamais depuis la vente (la main envoie depuis la conversation). */
  ['le lien se dit envoye avant de partir (constat 5)', CAISSE, "    if (!jeton) { toast('Le lien n’a pas pu se poser : le rendez-vous est introuvable sur ce poste.'); return; }\n    const tete", "    if (!jeton) { toast('Le lien n’a pas pu se poser : le rendez-vous est introuvable sur ce poste.'); return; }\n    noteLEnvoiDuLien(rituelChoisi.id);\n    const tete"],
  ['le lien s offre sur une piece reprise', CAISSE, 'const leLienSOffre = !!rituelChoisi && !rituelFige && !ticketVide', 'const leLienSOffre = !!rituelChoisi && !ticketVide'],
  ['le bouton MTN sans les frais ni le pourboire (constat 9)', CAISSE, 'libelleDuBouton={libelleDuBoutonMtn(boutonXof, pourboire, (n) => fmtMoney(n, currency))}', 'libelleDuBouton={`Encaisser ${fmtMoney(resteApresParts, currency)}`}'],
  /* Les panneaux */
  ['le panneau MTN n attend pas la piece', MTN, '    const p = await emetLaPiece();\n    if (!vivant.current) return;', '    const p = emetLaPiece() as { ok: boolean; erreur?: string };'],
  ['KkiaPay n attend pas la piece', KK, "  const p = await emetLaPiece();\n  if (!vivant()) return { erreur: 'La vente a été quittée.' };", '  const p = emetLaPiece() as { ok: boolean; erreur?: string };'],
  /* Contre-relecture, constats 1 et 2 : deux rappels, les états en vol, la main rendue au démontage. */
  ['Fermer sur « a rapprocher » dit l argent pose (constat 1)', MTN, '        <Button variant="copper" onClick={onQuitte ?? onRegle}>Fermer</Button>', '        <Button variant="copper" onClick={onRegle}>Fermer</Button>'],
  ['Fermer sur « pas encore pose » dit l argent pose (constat 1)', MTN, '            <Button variant="ghost-invert" onClick={onQuitte ?? onRegle}>Fermer</Button>', '            <Button variant="ghost-invert" onClick={onRegle}>Fermer</Button>'],
  ['le delai n a pas de sortie (constat 2)', MTN, '          <button type="button" className="tre-link-btn" style={{ color: \'var(--copper-200)\' }} data-mtn-au-trone="fermer-le-delai" onClick={onQuitte ?? onRegle}>Fermer</button>\n', ''],
  ['le delai compte en vol (constat 2)', MTN, "const occupeLa = etat.k === 'piece' || etat.k === 'envoi' || etat.k === 'attente' || etat.k === 'a-poser' || etat.k === 'recu' || etat.k === 'a-rapprocher';", "const occupeLa = etat.k === 'piece' || etat.k === 'envoi' || etat.k === 'attente' || etat.k === 'a-poser' || etat.k === 'delai' || etat.k === 'recu' || etat.k === 'a-rapprocher';"],
  ['MTN ne rend pas la main au demontage (constat 2)', MTN, '  useEffect(() => () => { onOccupe?.(false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);\n', ''],
  ['KkiaPay « a voir » dit l argent pose (constat 1)', KK, 'onClick={etat.aVoir ? (onQuitte ?? onRegle) : onRegle}', 'onClick={onRegle}'],
  ['le QR affiche n a pas de sortie (constat 2)', KK, '<button type="button" className="tre-link-btn" data-qr-du-reglement="fermer" onClick={() => { setEtat({ k: \'pret\' }); onQuitte?.(); }}>Fermer le QR</button>', '<span />'],
  ['la vente retient Rouvrir quand le panneau dit pose sans que la piece le montre (constat 2)', CAISSE, "    if (juge.k !== 'regle') {\n      /* Le panneau dit « reçu », la pièce ne le montre pas encore : la vente\n         attend la synchro, sans rien écrire ; la demande n'est plus en vol\n         (« Rouvrir » reprendra la pièce, l'argent la rejoindra). */\n      setDemandeEnVol(false);\n", "    if (juge.k !== 'regle') {\n"],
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
