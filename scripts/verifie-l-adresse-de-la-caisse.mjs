import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA CAISSE S'OUVRE SUR UNE VENTE, ÉPROUVÉE — les Portes du paiement, P2.
   2 décembre 2026. « Il y a combien d'endroits où on peut effectuer un
   paiement ? Comment simplifier le tout » (Yéman), puis « construis » sur la
   page https://claude.ai/artifact/5Pxy947fL9UqqgmFdM8pDn.
   Ce banc vérifie :
   · LA RÈGLE (`caisse/adresse-de-la-caisse-pur`, par son harnais) : ce que
     demandent `?rdv=`, `?client=`, `?facture=` ; les refus et leurs phrases ;
     ce qui attend la synchronisation ; le retour, jamais vers la Caisse ni
     ailleurs ; ce que dit « Retour » ;
   · LES BRANCHEMENTS : la Caisse lit l'adresse et applique la règle ; une
     ligne de la journée passe par elle ; « Retour » après « Encaissé » et en
     quittant la vente ; la fenêtre du reste d'un rituel qui a sa pièce ;
     « Qui encaisse ? » avant d'écrire, et son nom sur la pièce ; Créer ›
     Encaisser suit l'accès de la Caisse et ouvre la vente de la fiche ; Perle
     ouvre la vente du seul rituel à encaisser ; le TPE de poche arrive en
     espèces, au montant, avec le téléphone ; « Encaisser {montant} ».
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc.
   Lance : node scripts/verifie-l-adresse-de-la-caisse.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};

const PUR = 'src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur.ts';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const JOURNEE = 'src/apps/trone/routes/vente/caisse/LaJournee.tsx';
const MENU = 'src/apps/trone/shell/MenuCreer.tsx';
const PERLE = 'src/shared/perle-pur.ts';
const PERLE_DONNEES = 'src/apps/trone/routes/pilotage/perle-donnees.ts';
const TPE = 'src/apps/trone/routes/vente/TpeDePoche.tsx';
const FENETRE = 'src/apps/trone/routes/clients/actions.tsx';
const VERS = 'src/shared/prochaine-action-pur.ts';

const BRANCHEMENTS = [
  ['la Caisse lit ?rdv=, ?client=, ?facture= et applique la règle', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /const \[adresse, setAdresse\] = useSearchParams\(\);/.test(c)
      /* V5 (14 décembre 2026) : la formule, la carte, l'avoir et la Cagnotte s'ajoutent à l'adresse. */
      /* Le foyer visé par Comptes (V5, contre-relecture du 15 décembre 2026, constat 9). */
      /* La capture lue et les espèces d'un TPE de poche (V6, 15 décembre 2026). */
      /* La collecte MTN à rapprocher (V7, 15 décembre 2026). */
      /* Le repas d'un rendez-vous, payé seul (21 décembre 2026). */
      && /const d = lisLAdresse\(\{ rdv: rdvDemande, client: clienteDemandee, facture: pieceDemandee, moyen: moyenDemande, formule: formuleDemandee, carte: carteDemandee, avoir: avoirDemande, cagnotte: cagnotteDemandee, foyer: foyerDemande, repas: repasDemande, capture: captureDemandee, especes: especesDemandees, collecte: collecteDemandee \}, \{/.test(c)
      && /if \(d\.geste === 'vente-du-rdv'\) ouvreLeRendezVous\(d\.rdvId, d\.clientId\);/.test(c)
      && /else if \(d\.geste === 'vente-pour'\) \{ quitteLaVente\(\); changeDeCliente\(d\.clientId\); setVue\('vente'\); \}/.test(c)
      /* Le reste d'une facture sans rendez-vous (V4, 10 décembre 2026) : la vente verrouillée sur sa pièce. */
      && /else if \(d\.geste === 'reste-de-la-piece'\) ouvreLeReste\(d\.pieceId, d\.clientId, d\.tuile === 'avoir'\);/.test(c)
      && /rdvDeLaPiece: \(p\) => allAppts\.find\(\(a\) => estLieALaPiece\(a, p as Invoice\)\),/.test(c)
      /* Le rituel qui a sa pièce : la vente la reprend (V3, 3 décembre 2026) ;
         depuis V7, plus rien ne quitte la vente pour la fenêtre (retirée). */
      && /if \(d\.geste === 'vente-du-rdv'\) ouvreLeRendezVous\(d\.rdvId, d\.clientId\);\n\s*else if \(d\.geste === 'vente-pour'\)/.test(c)
      && !/laFenetrePour|setFenetreEncore/.test(c)
      && !/setResteAOuvrir|resteAOuvrir/.test(c);
  }],
  ['un refus se dit, et l adresse ne reste que pour ce qui peut encore arriver', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /if \(d\.geste === 'refus'\) \{\n\s*setRefusDeLAdresse\(d\);\n\s*setVue\('jour'\);\n\s*if \(!d\.attendre\) oublieLAdresse\(\);\n\s*return;\n\s*\}/.test(c)
      && /\{refusDeLAdresse && \(\n\s*<div className="trv-adresse-refus" role="status"/.test(c)
      && /pieceDuRdv: \(a\) => pieceDuRendezVous\(a as Appointment, invoices\)/.test(c);
  }],
  ['une ligne de la journee et des restes passe par la meme regle', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return (c.match(/onEncaisser=\{\(rdvId\) => encaisseLeRdv\(rdvId\)\}/g) ?? []).length === 2
      && /const encaisseLeRdv = \(rdvId: string\) => setAdresse\(new URLSearchParams\(\{ rdv: rdvId \}\), \{ replace: true \}\);/.test(c);
  }],
  ['« Retour » ramene a l ecran de depart, apres « Encaisse » comme en quittant', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /const \[retour, setRetour\] = useState<string \| null>\(\(\) => retourDe\(lieu\.state\)\);/.test(c)
      && /onClick=\{\(\) => \{ quitteLaVente\(\); rentre\(\); \}\}>\{retourDit\(retour\)\}<\/button>/.test(c)
      && /onFerme=\{retour \? \(\) => \{ ticketSuivant\(\); rentre\(\); \} : ticketSuivant\}/.test(c)
      && /const rentre = \(\) => \{\n\s*const r = retour;\n\s*setRetour\(null\);\n\s*if \(r\) navigate\(r\);\n\s*\};/.test(c)
      /* Rester à la Caisse renonce au retour, et l'adresse effacée ne le fait pas renaître. */
      && /onClick=\{\(\) => \{ quitteLaVente\(\); setRetour\(null\); \}\}>Revenir à la caisse<\/button>/.test(c)
      && /const oublieLAdresse = \(\) => setAdresse\(new URLSearchParams\(\), \{ replace: true \}\);/.test(c);
  }],
  /* LA FENÊTRE EST RETIRÉE (Portes, V7, 15 décembre 2026) : la vente sait le
     rituel offert, le forfait qui a bougé, la Gamme réglée par un autre
     moyen ; elle ne s'ouvre plus d'ici, ni d'ailleurs. */
  ['la fenetre ne s ouvre plus du tout ici (V7)', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return !/PayAppointmentModal|fenetreEncore|laFenetreEncore/.test(c) && !/function PayAppointmentModal/.test(sansCommentaires(l(FENETRE)))
      && /const posPayerId = rituelChoisi\?\.offertPar \? payeuseDuRituel\(/.test(c) && /const forfaitBouge = rituelChoisi && !pieceSoldee \? leForfaitABouge\(/.test(c);
  }],
  ['« Qui encaisse ? » avant d ecrire, et son nom sur la piece', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /const quiDuPoste = quiEncaisse\(\);/.test(c)
      && /const quiManque = !quiDuPoste && !quiChoisi && equipeDeLaMaison\.length > 0;/.test(c)
      && /if \(!venteNonPayee && !mndPay && quiManque\) return;/.test(c)
      /* La pièce neuve, puis la pièce d'un Moment née dans la reprise (V3). */
      && /id: ticketId,\n\s*\.\.\.\(!venteNonPayee && quiEcrit \? \{ encaissePar: quiEcrit \} : \{\}\),\n\s*\.\.\.\(avecPourboire/.test(c)
      && /\}\), id: ticketId, \.\.\.\(quiEcrit \? \{ encaissePar: quiEcrit \} : \{\}\) \};/.test(c)
      && /\{!quiDuPoste && \(\n\s*<div className="trv-qui-encaisse"/.test(c)
      /* La garde de la vente (P5, L15) ferme aussi ce bouton, après « Qui encaisse ? » ;
         puis le verrou d'une pièce émise pour le serveur (Portes, V2, 9 décembre 2026). */
      && /\|\| \(resteApresParts > 0 && !traceDuMoyenOk\) \|\| quiManque \|\| venteFermee \|\| verrou( \|\| pourboireSansMoyen)?\}/.test(c);
  }],
  ['la journee dit « Encaisser {montant} », et le reste d un rituel s y encaisse', (l) => {
    const j = sansCommentaires(l(JOURNEE));
    return /\{l\.etat === 'attendue' \? 'Ouvrir' : `Encaisser \$\{f\(l\.duXof\)\}`\}/.test(j)
      && /\{l\.piece && l\.etat === 'reste' && \(\n\s*<Button size="sm" variant="copper" onClick=\{\(\) => onEncaisser\(a\.id, a\.clientId!\)\}>Encaisser \{f\(l\.duXof\)\}<\/Button>/.test(j)
      && /onClick=\{\(\) => onEncaisser\(r\.rdv\.id, r\.clientId\)\}>Encaisser \{f\(r\.resteXof\)\}<\/Button>/.test(j);
  }],
  ['les restes dus disent « Encaisser le reste » d une facture, vers la vente (V4, M09)', (l) => {
    const j = sansCommentaires(l(JOURNEE));
    const c = sansCommentaires(l(CAISSE));
    return /onClick=\{\(\) => onEncaisserLaPiece\(r\.piece\.id\)\}>Encaisser le reste<\/Button>/.test(j) && !j.includes('Ouvrir la facture')
      && /onEncaisserLaPiece=\{\(pieceId\) => encaisseLaPiece\(pieceId\)\}/.test(c)
      && /const encaisseLaPiece = \(pieceId: string\) => setAdresse\(new URLSearchParams\(\{ facture: pieceId \}\), \{ replace: true \}\);/.test(c);
  }],
  ['Creer › Encaisser suit l acces de la Caisse et ouvre la vente de la fiche', (l) => {
    const m = sansCommentaires(l(MENU));
    return /\{ id: 'encaisser', label: 'Encaisser', sub: 'une vente, à la Caisse', Icon: Wallet, act: \(\) => navigate\('\/caisse', \{ state: \{ retour: ici \} \}\), ou: '\/caisse' \}/.test(m)
      && /\{ id: 'encaisser-fiche', label: `Encaisser pour \$\{prenom\}`[^\n]*act: \(\) => navigate\(VERS\.encaisserPour\(ctx\.clientId as string\), \{ state: \{ retour: ici \} \}\), ou: '\/caisse' \}/.test(m)
      && /encaisserPour: \(clientId: string\) => `\/caisse\$\{q\(\{ client: clientId \}\)\}`/.test(l(VERS));
  }],
  ['Perle ouvre la vente du seul rituel a encaisser', (l) => {
    return /ecran: f\.aEncaisser\.n === 1 && f\.aEncaisser\.seul \? `\/caisse\?rdv=\$\{encodeURIComponent\(f\.aEncaisser\.seul\)\}` : '\/caisse'/.test(l(PERLE))
      && /\.\.\.\(aEnc\.length === 1 \? \{ seul: aEnc\[0\]\.id \} : \{\}\)/.test(l(PERLE_DONNEES));
  }],
  ['le TPE de poche arrive en especes, au montant, avec le telephone', (l) => {
    const t = sansCommentaires(l(TPE));
    const f = sansCommentaires(l(FENETRE));
    const c = sansCommentaires(l(CAISSE));
    /* Depuis le lot 3a des demandes de l'équipe (3 décembre 2026), la note a
       deux branches : déclarée sur WhatsApp, ou reçue sur le TPE ; celle du TPE reste.
       LES PORTES DU PAIEMENT, V6 (15 décembre 2026) : « Encaisser » ouvre la
       VENTE (`&especes=`), qui pose la part au montant déclaré avec la note
       (`noteDesEspecesRemises`). V7 : la fenêtre est retirée, la vente seule
       pose les espèces d'un TPE. */
    return /navigate\(adresseDeLaVente\(\{ rdv: rdv\.id, especes: l\.id \}\), \{ state: \{ retour: '\/tpe-de-poche' \} \}\)/.test(t)
      && />Encaisser \{fmtMoney\(Number\(e\.montant_xof\) \|\| 0, currency\)\}<\/Button>/.test(t)
      && /`Espèces remises par \$\{e\.nom\}, reçues sur son TPE\$\{o\.appareil \? ` \(\$\{o\.appareil\}\)` : ''\}`/.test(l('src/shared/tpe-de-poche-pur.ts'))
      && /note: noteDesEspecesRemises\(e, \{ appareil, argent: \(n\) => fmtMoney\(n, currency\) \}\)/.test(c)
      /* Une part par déclaration (`esp-<ligne>`, contre-relecture du 15 décembre 2026, constat 3). */
      && /setParts\(\(prev\) => \(prev\.some\(\(x\) => x\.id === id\) \? prev : \[\.\.\.prev, \{ id, methode, montantXof: montant, \.\.\.\(p\.caisse \? \{ caisse: p\.caisse \} : \{\}\), note: e\.note \}\]\)\);/.test(c)
      && !/especesRemises/.test(f) && !/especesRemises/.test(c);
  }],
];

const PANNES = [
  ['un rendez-vous d une autre maison s ouvre ici', PUR, "if (r.branchId && r.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, r.branchId, 'Ce rendez-vous') };", ''],
  ['un rendez-vous annule s encaisse', PUR, "    if (r.status === 'annulé') return { geste: 'refus', dit: 'Ce rendez-vous est annulé : il n’y a rien à encaisser.' };\n", ''],
  /* V6 (15 décembre 2026) : la capture et les espèces voyagent avec la vente ; le refus d'un rituel réglé passe devant. */
  /* V7 : un rituel réglé s'ouvre pour sa Gamme ou son pourboire, sur sa pièce ; une capture, des espèces ne s'y posent jamais. */
  ['un rituel deja regle reprend une capture', PUR, "        if (voyage) return { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: p.id };\n", ''],
  ['un rituel deja regle s ouvre sans sa piece', PUR, "        return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id, regle: true };", "        return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, regle: true };"],
  ['le reste d une piece ouvre une vente neuve', PUR, "return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id, ...v };", "return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, ...v };"],
  ['un rituel qui ne doit rien s ouvre', PUR, "      return { geste: 'refus', dit: 'Ce rituel ne doit rien : il est offert, couvert, ou déjà réglé d’avance.' };", "      return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId };"],
  ['un rendez-vous pas encore arrive est perdu', PUR, "Il arrive peut-être : la vente s’ouvrira seule dès qu’il sera là.', attendre: true };", "Il arrive peut-être : la vente s’ouvrira seule dès qu’il sera là.' };"],
  ['un devis s encaisse', PUR, "    if (p.kind !== 'facture') return { geste: 'refus', dit: 'Un devis ne s’encaisse pas : il devient une facture d’abord.', pieceId: p.id };\n", ''],
  ['une fiche d une autre maison s ouvre ici', PUR, "if (c.branchId && c.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, c.branchId, 'Sa fiche') };", ''],
  ['la cliente passe avant le rendez-vous', PUR, '  if (rdvId) {', '  if (rdvId && !clientId) {'],
  ['le retour mene a la Caisse elle-meme', PUR, '  if (/^\\/caisse(?:[/?#]|$)/.test(t)) return null;\n', ''],
  ['le retour mene ailleurs que le Trone', PUR, "if (!t.startsWith('/') || t.startsWith('//') || t.includes('\\\\')) return null;", "if (!t) return null;"],
  ['la Caisse n applique plus la vente du rendez-vous', CAISSE, "if (d.geste === 'vente-du-rdv') ouvreLeRendezVous(d.rdvId, d.clientId);", "if (d.geste === 'vente-du-rdv') setVue('jour');"],
  ['la fenetre revient pour le reste d une piece', CAISSE, "    if (d.geste === 'vente-du-rdv') ouvreLeRendezVous(d.rdvId, d.clientId);", "    if (d.geste === 'vente-du-rdv' && d.pieceId) setFenetreEncore(null);\n    else if (d.geste === 'vente-du-rdv') ouvreLeRendezVous(d.rdvId, d.clientId);"],
  ['un rituel offert se facture au compte famille', CAISSE, 'const posPayerId = rituelChoisi?.offertPar ? payeuseDuRituel(', 'const posPayerId = false ? payeuseDuRituel('],
  ['un refus efface l adresse de ce qui va arriver', CAISSE, '      if (!d.attendre) oublieLAdresse();\n', '      oublieLAdresse();\n'],
  ['rester a la Caisse garde le retour', CAISSE, 'onClick={() => { quitteLaVente(); setRetour(null); }}>Revenir à la caisse', 'onClick={quitteLaVente}>Revenir à la caisse'],
  ['« Encaisse » ne ramene plus au depart', CAISSE, 'onFerme={retour ? () => { ticketSuivant(); rentre(); } : ticketSuivant}', 'onFerme={ticketSuivant}'],
  ['une ligne de la journee contourne la regle', CAISSE, 'onEncaisser={(rdvId) => encaisseLeRdv(rdvId)}', 'onEncaisser={ouvreLeRendezVous}'],
  ['on encaisse sans savoir qui', CAISSE, '    if (!venteNonPayee && !mndPay && quiManque) return;\n', ''],
  ['le nom touche ne va pas sur la piece', CAISSE, '    ...(quiEcrit ? { encaissePar: quiEcrit } : {}),\n', ''],
  ['le nom touche ne va pas sur la piece neuve d un Moment', CAISSE, '}), id: ticketId, ...(quiEcrit ? { encaissePar: quiEcrit } : {}) };', '}), id: ticketId };'],
  ['Creer › Encaisser s offre a qui ne voit pas la Caisse', MENU, "act: () => navigate('/caisse', { state: { retour: ici } }), ou: '/caisse' },", "act: () => navigate('/caisse', { state: { retour: ici } }) },"],
  ['Perle renvoie a la journee pour un seul rituel', PERLE, "ecran: f.aEncaisser.n === 1 && f.aEncaisser.seul ? `/caisse?rdv=${encodeURIComponent(f.aEncaisser.seul)}` : '/caisse'", "ecran: '/caisse'"],
  ['la fenetre reprend les especes du TPE', FENETRE, 'export function emettreLaPieceDuRituelRegle(', 'const especesRemises = null;\nvoid especesRemises;\nexport function emettreLaPieceDuRituelRegle('],
  ['la journee perd son montant', JOURNEE, "{l.etat === 'attendue' ? 'Ouvrir' : `Encaisser ${f(l.duXof)}`}", "{l.etat === 'attendue' ? 'Ouvrir' : 'Encaisser'}"],
  /* V4 : le reste d'une facture. */
  /* V5 : la pièce d'une formule mène à l'échéance (la RPC écrit), jamais à un reste posé à la main. */
  ['la piece d une formule se paie comme un reste a la main (le double registre)', PUR, '    if (p.subId) return lEcheance(l, p.subId, { pieceId: p.id });\n', ''],
  ['la piece d un rituel oublie son rendez-vous', PUR, "      return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id };", "      return { geste: 'reste-de-la-piece', pieceId: p.id, clientId: r.clientId };"],
  ['la vente s ouvre au nom du parent payeur, pas de la cliente soignee', PUR, "    const cliente = (p.forClientId ?? p.clientId ?? '').trim();", "    const cliente = (p.clientId ?? '').trim();"],
  ['Solder par l avoir n ouvre plus la tuile Avoir', PUR, "...(moyen === 'avoir' ? { tuile: 'avoir' as const } : {}) };", '};'],
  ['le reste d une facture ne s ouvre plus dans la vente', CAISSE, "    else if (d.geste === 'reste-de-la-piece') ouvreLeReste(d.pieceId, d.clientId, d.tuile === 'avoir');\n", ''],
  ['les restes dus rouvrent la facture', JOURNEE, "onClick={() => onEncaisserLaPiece(r.piece.id)}>Encaisser le reste</Button>", "onClick={() => navigate(`/factures?id=${r.piece.id}`)}>Encaisser le reste</Button>"],
].map(([nom, fichier, cherche, remplace]) => ({ nom, fichier, cherche, remplace }));

const dossier = mkdtempSync(path.join(tmpdir(), 'adresse-de-la-caisse-'));

async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-l-adresse-de-la-caisse.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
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
  } else if (!await passe(null, true)) {
    console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1;
  } else {
    let vues = 0;
    for (const p of PANNES) {
      if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
      const tient = await passe(p, true);
      console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
      if (tient) code = 1; else vues += 1;
    }
    console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
