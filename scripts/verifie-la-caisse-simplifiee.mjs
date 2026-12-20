import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA CAISSE SIMPLIFIÉE, ÉPROUVÉE — 1er décembre 2026.
   « Fais la maquette de la Caisse sur le même plan », puis « construis »
   (Yéman ; maquette USxu8CioroPpJoacuzdVRu, ses douze « oui »).
   Ce banc vérifie :
   · LA JOURNÉE : une ligne par rendez-vous du jour, son état (à encaisser, au
     fauteuil, reste de sa pièce, pas encore arrivée, réglée), à son heure ;
     au comptoir = la règle du 24 octobre, plus le rituel honoré avant son heure ;
   · LES TROIS CHIFFRES : à encaisser, encaissé aujourd'hui (ni l'acompte, ni
     l'avoir, ni un autre jour, ni une autre maison), dont espèces ;
   · LES RESTES DUS : la règle des « Impayés » du tableau de bord, sans compter
     deux fois le rituel que sa pièce porte déjà, le plus ancien d'abord ;
   · LES BRANCHEMENTS : la Caisse ouvre sur la journée ; une ligne ouvre sa
     vente ; quitter une vente vide le ticket ; après « Encaissé », retour à la
     journée ; le catalogue fermé à l'ouverture ; « Caisse active » dans le
     bloc du paiement ; les trois anciens temps sont des blocs ouverts ; les
     règles d'argent de la Caisse sont là, à leur place.
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc.
   Lance : node scripts/verifie-la-caisse-simplifiee.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** Le fichier, fins de ligne unies, avec la panne du moment quand elle le vise. */
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};

const PUR = 'src/apps/trone/routes/vente/journee-de-caisse-pur.ts';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const JOURNEE = 'src/apps/trone/routes/vente/caisse/LaJournee.tsx';
const TABLEAU = 'src/apps/trone/routes/pilotage/Dashboard.tsx';
const CSS = 'src/apps/trone/routes/vente/vente.css';

const BRANCHEMENTS = [
  ['la Caisse ouvre sur la journee', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return c.includes("useState<'jour' | 'vente' | 'restes' | 'plus'>('jour')") && /\{vue === 'jour' && \(\n\s*<LaJournee\n/.test(c);
  }],
  ['une ligne de la journee ou des restes ouvre SA vente, deja remplie', (l) => {
    const c = sansCommentaires(l(CAISSE));
    /* Depuis le 2 décembre 2026 (Portes du paiement, P2), une ligne passe par
       la règle de l'adresse (`encaisseLeRdv` pose `?rdv=`), qui ouvre la
       même vente par `ouvreLeRendezVous`, ou la fenêtre de sa pièce. */
    return (c.match(/onEncaisser=\{\(rdvId\) => encaisseLeRdv\(rdvId\)\}/g) ?? []).length === 2
      && /const encaisseLeRdv = \(rdvId: string\) => setAdresse\(new URLSearchParams\(\{ rdv: rdvId \}\)/.test(c)
      && /if \(d\.geste === 'vente-du-rdv'\) ouvreLeRendezVous\(d\.rdvId, d\.clientId\);/.test(c)
      && /const ouvreLeRendezVous = \(rdvId: string, cliente: string\) => \{\n\s*quitteLaVente\(\);\n\s*prendsLeRendezVous\(rdvId, cliente\);\n\s*setVue\('vente'\);\n\s*\};/.test(c);
  }],
  ['quitter une vente vide le ticket : ni ligne, ni remise, ni pourboire ne passent a la suivante', (l) => {
    const c = sansCommentaires(l(CAISSE));
    const corps = /const quitteLaVente = \(\) => \{([\s\S]*?)\n  \};/.exec(c)?.[1] ?? '';
    return ['ticketSuivant();', 'setCart({});', 'setGlobalDisc(0);', 'setGlobalDiscXof(0);', 'setRemiseGamme(0);', "setCodeTape('');", "setAvoirStr('0');", "setPourboireStr('0');", 'setParts([]);', 'setDateVente(todayIso());', "setApptToSettle('');"]
      /* « Revenir à la caisse » renonce aussi au retour vers l'écran de départ (P2). */
      .every((x) => corps.includes(x)) && c.includes('onClick={() => { quitteLaVente(); setRetour(null); }}>Revenir à la caisse</button>');
  }],
  ['apres « Encaisse », retour a la journee', (l) => {
    const c = sansCommentaires(l(CAISSE));
    const corps = /const ticketSuivant = \(\) => \{([\s\S]*?)\n  \};/.exec(c)?.[1] ?? '';
    return corps.includes("setVue('jour');") && corps.includes('setReussite(null);')
      /* Venue d'un autre écran, la vente y ramène (« Retour », P2) ; sinon, la journée. */
      && (c.match(/>\{retour \? retourDit\(retour\) : 'Revenir à la caisse'\}<\/Button>/g) ?? []).length === 2 && !c.includes('>Ticket suivant<');
  }],
  ['une vente en quatre blocs toujours ouverts, la barre du bas garde son seul bouton', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return c.includes('<span className="trv-stk-bloc__t">Elle</span>') && c.includes('<TempsDeLaCaisse titre="Ce qu’elle prend"')
      && c.includes('<TempsDeLaCaisse titre="Les remises"') && c.includes('<TempsDeLaCaisse titre="Le paiement"')
      /* Le corps est un fieldset depuis les Portes V2 (le verrou d'une pièce émise pour le serveur l'éteint, clavier compris) : toujours ouvert, jamais replié par `ouvert`. */
      && c.includes('<fieldset className="trv-vente__corps" disabled={verrou || undefined}>{children}</fieldset>') && !c.includes('{ouvert && <div') && !c.includes('{ouvert && <fieldset')
      && (c.match(/<div className="trv-ticket__pied">/g) ?? []).length === 1 && c.includes('onClick={() => void checkout()}');
  }],
  ['le catalogue complet est ferme a l ouverture, a un toucher', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return c.includes('const [catalogueOuvert, setCatalogueOuvert] = useState(false);') && c.includes('{catalogueOuvert && groups.map((g, gi) => {')
      && c.includes('onClick={() => setCatalogueOuvert((v) => !v)} aria-expanded={catalogueOuvert}');
  }],
  ['« Caisse active » a quitte la tete de page pour le bloc du paiement', (l) => {
    const c = sansCommentaires(l(CAISSE));
    const tete = /<PageHead\n([\s\S]*?)\/>/.exec(c)?.[1] ?? 'actions=';
    /* Depuis P6 (3 décembre 2026), la caisse se dit en clair dans le bloc
       « Le paiement », et seule la direction la change (D8). */
    return !tete.includes('actions=') && /\.\.\.\(hasCashbox && peutChangerPos \? \{\s*choix: \(/.test(c)
      && c.includes('caissesAuChoix(eligibleBoxes, { staffId: maFiche?.id, estDirection, anneePassee: false, garder: activeCashbox })');
  }],
  ['« Plus » range les factures, la journee, les pourboires et la depense en une phrase', (l) => {
    const c = sansCommentaires(l(CAISSE));
    const plus = /\{vue === 'plus' && \(([\s\S]*?)\n      \)\}/.exec(c)?.[1] ?? '';
    return plus.includes("navigate('/factures')") && plus.includes("navigate('/la-journee')") && plus.includes("navigate('/pourboires')") && plus.includes('<DepenseEnUnePhrase ou="caisse" />');
  }],
  ['les regles d argent de la Caisse sont a leur place', (l) => {
    const c = sansCommentaires(l(CAISSE));
    /* La pièce reprise (Portes, V3, 3 décembre 2026) : checkout peut écrire
       les seules parts (`partiel`, le reste attend sur la pièce), et la Gamme
       d'une pièce reprise sort du stock sur la ligne suivante (`enPlus`). */
    return c.includes('const checkout = async (mndPay?: DemandeMndPay, partiel = false, nonPaye = false) => {') && c.includes('if (!mndPay && resteDuGeste > 0 && (!pay || especesCourtes)) return;')
      && c.includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })')
      && c.includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id, enPlus: !!pieceRelue })')
      && c.includes('const monnaie = renduDeMonnaie(duEnEspeces, donne);')
      && c.includes("const habituel = moyenHabituel(invoices, clientId, moyensDeLaCaisse);") && c.includes('const offreProposee = offreAProposer(offresDeLaBranche, lignesRemisables, { codeTape });');
  }],
  ['la journee lit le juge pur ; « Encaisser » ouvre la vente, le reste d une piece ouvre sa facture', (l) => {
    const j = sansCommentaires(l(JOURNEE));
    return j.includes('lignesDeLaJournee(carnet, { aujourdhui, maintenantMin, pieces: invoices, duXof: (a) => apptDueXof(a, svcById) })')
      && j.includes('versementsDuJour(invoices, branch.id, aujourdhui)') && j.includes('chiffresDeLaJournee(lignes, versements)')
      && j.includes('onClick={() => onEncaisser(a.id, a.clientId!)}') && j.includes('navigate(`/factures?id=${id}`)');
  }],
  ['les restes dus lisent la meme regle, et menent a la vente, a la facture ou au point', (l) => {
    const j = sansCommentaires(l(JOURNEE));
    return j.includes('restesDus(invoices, carnet, { branchId: branch.id, aujourdhui, duXof: (a) => apptDueXof(a, svcById) })')
      && j.includes('onClick={() => onEncaisser(r.rdv.id, r.clientId)}') && j.includes('navigate(`/factures?id=${r.piece.id}`)') && j.includes('navigate(`/point?id=${r.clientId}`)');
  }],
  ['les restes dus suivent la regle des Impayes du tableau de bord', (l) => {
    const t = sansCommentaires(l(TABLEAU));
    /* Depuis le 1er decembre 2026 (audit A10), le tableau de bord lit `impayes`
       (shared/chiffres-du-mois-pur) : un rituel qui a sa piece ne compte que
       par elle, la regle de `restesDus` (pieceDuRendezVous). */
    return t.includes('const i = impayes(donneesDesChiffres({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }), today);');
  }],
  ['aucun texte en cuivre dans les styles de la Caisse simplifiee', (l) => {
    const css = l(CSS);
    const bloc = css.slice(css.indexOf('LA CAISSE SIMPLIFIÉE'));
    return bloc.includes('.trv-jour-ligne') && bloc.includes('.trv-vente__blocs') && !/(^|[;{\s])color:\s*var\(--color-copper\)/.test(bloc);
  }],
];

/* Les pannes : chacune doit faire crier le banc. */
const PANNES = [
  ['un rendez-vous annule entre dans la journee', PUR, ".filter((a) => a.date === e.aujourdhui && !!a.clientId && a.status !== 'annulé')", '.filter((a) => a.date === e.aujourdhui && !!a.clientId)'],
  ['les rendez-vous d un autre jour entrent dans la journee', PUR, ".filter((a) => a.date === e.aujourdhui && !!a.clientId && a.status !== 'annulé')", ".filter((a) => !!a.clientId && a.status !== 'annulé')"],
  ['un rituel honore n est plus a encaisser', PUR, "      if (a.status === 'honoré') return { rdv: a, etat: 'a_encaisser', duXof: du };\n", ''],
  ['une cliente attendue est dite au fauteuil', PUR, "minutesDe(a.time) <= e.maintenantMin ? 'au_fauteuil' : 'attendue'", "'au_fauteuil'"],
  ['le reste d une piece se dit regle', PUR, "etat: r > 0 ? 'reste' : 'reglee'", "etat: 'reglee'"],
  ['un rendez-vous sans rien de du reste a encaisser', PUR, "      if (du <= 0) return { rdv: a, etat: 'reglee', duXof: 0 };\n", ''],
  ['le reste d une piece quitte le comptoir', PUR, "reste: 'comptoir'", "reste: 'regles'"],
  ['un devis passe pour la piece du rendez-vous', PUR, "return pieces.find((i) => i.kind === 'facture'", 'return pieces.find((i) => !!i.kind'],
  ['l acompte compte comme de l argent du jour', PUR, "if (p.method === 'Avoir' || p.method === 'Acompte' || !(p.amountXof > 0)) continue;", 'if (!(p.amountXof > 0)) continue;'],
  ['un versement d un autre jour compte aujourd hui', PUR, '      if (jourDe(p.date || i.date) !== jour) continue;\n', ''],
  ['l argent d une autre maison compte ici', PUR, "if (i.branchId !== branchId || i.kind !== 'facture') continue;", "if (i.kind !== 'facture') continue;"],
  ['une vente du jour liee a un rendez-vous se dit sans rendez-vous', PUR, "jourDe(i.date) === jour && !i.apptId\n", 'jourDe(i.date) === jour\n'],
  ['le rituel du jour entre dans les restes', PUR, ' || !(a.date < e.aujourdhui) || pieceDuRendezVous(a, pieces)) continue;', ' || pieceDuRendezVous(a, pieces)) continue;'],
  ['un rituel que sa piece porte est compte deux fois', PUR, ' || !(a.date < e.aujourdhui) || pieceDuRendezVous(a, pieces)) continue;', ' || !(a.date < e.aujourdhui)) continue;'],
  ['les restes ne sont plus du plus ancien au plus recent', PUR, 'return out.sort((x, y) => x.date.localeCompare(y.date));', 'return out;'],
  ['la piece d une autre maison entre dans les restes', PUR, "if (i.branchId !== e.branchId || i.kind !== 'facture') continue;", "if (i.kind !== 'facture') continue;"],
  ['la Caisse ouvre encore sur un ticket vide', CAISSE, "useState<'jour' | 'vente' | 'restes' | 'plus'>('jour')", "useState<'jour' | 'vente' | 'restes' | 'plus'>('vente')"],
  ['apres « Encaisse », on reste sur le ticket', CAISSE, "    setTempsOuvert('ticket');\n    /* Après « Encaissé », on revient à la journée : la ligne passe à\n       « Réglé », les trois chiffres bougent (1er décembre 2026). */\n    setVue('jour');\n", "    setTempsOuvert('ticket');\n"],
  ['quitter une vente garde ses lignes pour la suivante', CAISSE, '    ticketSuivant();\n    setCart({});\n', '    ticketSuivant();\n'],
  ['quitter une vente garde sa remise pour la suivante', CAISSE, "    setRemiseGamme(0);\n    setCodeTape('');\n", '    setRemiseGamme(0);\n'],
  ['une ligne de la journee n ouvre plus sa vente', CAISSE, 'onEncaisser={(rdvId) => encaisseLeRdv(rdvId)}', 'onEncaisser={() => undefined}'],
  ['une ligne ouvre une vente qui garde le ticket d avant', CAISSE, '    quitteLaVente();\n    prendsLeRendezVous(rdvId, cliente);', '    prendsLeRendezVous(rdvId, cliente);'],
  ['le catalogue entier revient a l ouverture', CAISSE, 'const [catalogueOuvert, setCatalogueOuvert] = useState(false);', 'const [catalogueOuvert, setCatalogueOuvert] = useState(true);'],
  ['un bloc se replie de nouveau', CAISSE, '<fieldset className="trv-vente__corps" disabled={verrou || undefined}>{children}</fieldset>', '{ouvert && <fieldset className="trv-vente__corps" disabled={verrou || undefined}>{children}</fieldset>}'],
  ['« Ticket suivant » revient', CAISSE, "<Button variant=\"copper\" onClick={retour ? () => { ticketSuivant(); rentre(); } : ticketSuivant}>{retour ? retourDit(retour) : 'Revenir à la caisse'}</Button>", '<Button variant="copper" onClick={ticketSuivant}>Ticket suivant</Button>'],
  /* Depuis P6 (3 décembre 2026), la liste des caisses est le `choix` du bloc « Le paiement ». */
  ['« Caisse active » s offre a qui ne peut pas la changer', CAISSE, '...(hasCashbox && peutChangerPos ? {', '...(hasCashbox ? {'],
  ['on encaisse sans moyen', CAISSE, '    if (!mndPay && resteDuGeste > 0 && (!pay || especesCourtes)) return;\n', ''],
  ['« Encaisser » de la journee ne mene nulle part', JOURNEE, 'onClick={() => onEncaisser(a.id, a.clientId!)}', 'onClick={() => undefined}'],
  ['les restes dus ne lisent plus la regle', JOURNEE, 'restesDus(invoices, carnet, { branchId: branch.id, aujourdhui, duXof: (a) => apptDueXof(a, svcById) })', '[] as ReturnType<typeof restesDus>'],
  ['le tableau de bord change sa regle des Impayes sans la Caisse', TABLEAU, 'const i = impayes(donneesDesChiffres({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }), today);', "const i = impayes(donneesDesChiffres({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }), '9999-12-31');"],
  ['un texte passe en cuivre', CSS, '.trv-jour-heure { font-family: var(--font-serif); font-size: 21px; color: var(--color-indigo);', '.trv-jour-heure { font-family: var(--font-serif); font-size: 21px; color: var(--color-copper);'],
].map(([nom, fichier, cherche, remplace]) => ({ nom, fichier, cherche, remplace }));

const dossier = mkdtempSync(path.join(tmpdir(), 'caisse-simplifiee-'));

/** Une passe : la part qui tourne (le harnais, construit avec la panne du
    moment), puis les branchements. Rend vrai quand tout tient. */
async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-caisse-simplifiee.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    plugins: panne ? [{
      name: 'la-panne',
      setup(b) {
        b.onLoad({ filter: /\.tsx?$/ }, (args) => {
          const rel = path.relative(racine, args.path).split(path.sep).join('/');
          if (rel !== panne.fichier) return null;
          return { contents: lis(rel, panne), loader: args.path.endsWith('x') ? 'tsx' : 'ts' };
        });
      },
    }] : [],
  });
  const r = spawnSync(process.execPath, [sortie], { encoding: 'utf8' });
  if (!muet) process.stdout.write(r.stdout ?? '');
  if (!muet && r.stderr) process.stderr.write(r.stderr);
  let ok = r.status === 0;
  for (const [nom, juge] of BRANCHEMENTS) {
    let tient = false;
    try { tient = !!juge((rel) => lis(rel, panne)); } catch { tient = false; }
    if (!muet) console.log(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ok = false;
  }
  return ok;
}

let code = 0;
try {
  if (!prouve) {
    const ok = await passe(null, false);
    console.log(ok ? '\nTOUT EST VERT.' : '\nDES ECHECS.');
    if (!ok) code = 1;
  } else {
    if (!await passe(null, true)) { console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1; }
    else {
      let vues = 0;
      for (const p of PANNES) {
        if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
        const tient = await passe(p, true);
        console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
        if (tient) code = 1; else vues += 1;
      }
      console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
    }
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
