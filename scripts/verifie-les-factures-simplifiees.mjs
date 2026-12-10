import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* FACTURES ET DEVIS SIMPLIFIÉS, ÉPROUVÉS — 2 décembre 2026.
   « Construis » (Yéman), sur la maquette du 1er décembre (FtT3eSDPXyrktVotoKf4ck).
   Ce banc vérifie :
   · LES MOTS : l'état accordé à la pièce (« Envoyée », « Envoyé »), jamais
     « Walk-in », ce qu'elle a pris en une ligne ;
   · L'ÉTAT D'UNE FACTURE : brouillon, soldée à zéro, réglée (un ou plusieurs
     versements), rien reçu, reste ; son bouton et son ton ;
   · LES TROIS CHIFFRES : pas soldées (ni brouillon, ni pièce à zéro, ni
     devis), l'encaissé des trente derniers jours versement par versement,
     dont espèces ; les groupes de l'accueil et les mois d'avant ;
   · LES DEVIS : leur groupe, leur mot, leurs trois chiffres ;
   · LE COFFRE : jamais deux fois la même somme ;
   · LES BRANCHEMENTS : les trois chiffres et les quatre blocs à l'écran, un
     seul chemin pour « payée », un seul lien pour régler, l'envoi commun par
     WhatsApp, les trois défauts, les outils à la direction seule, les
     remises en francs dans l'éditeur, les adresses gardées.
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc.
   Lance : node scripts/verifie-les-factures-simplifiees.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** Le fichier, fins de ligne unies, avec la panne du moment quand elle le vise. */
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};

const PUR = 'src/shared/factures-de-la-maison-pur.ts';
const FACTURES = 'src/apps/trone/routes/vente/Factures.tsx';
const CSS = 'src/apps/trone/routes/vente/vente.css';
/** Le corps d'une fonction de l'écran, de sa déclaration à la suivante. */
const corps = (c, debut, fin) => { const i = c.indexOf(debut); const j = c.indexOf(fin, i + debut.length); return i >= 0 && j > i ? c.slice(i, j) : ''; };

const BRANCHEMENTS = [
  /* LA FACTURATION (3 décembre 2026) : les trois chiffres sont ceux de la
     période (facturation-pur), au-dessus des quatre onglets. */
  ['l accueil porte les trois chiffres de la periode, lus par le juge pur', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes('chiffresDeLaPeriode(facturesDeLaBranche, periode, aujourdhui)')
      && ['>Facturé sur la période<', '>Encaissé sur la période<', '>Reste dû en fin de période<'].every((t) => c.includes(t));
  }],
  ['une ligne par piece, un seul bouton, qui ouvre la piece', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const f = corps(c, 'const ligneDeFacture = ', 'const ligneDeDevis = ');
    const d = corps(c, 'const ligneDeDevis = ', 'const groupe = ');
    return (f.match(/<Button /g) ?? []).length === 1 && (d.match(/<Button /g) ?? []).length === 1
      && f.includes("onClick={() => ouvreLaPiece(d, e.rang === 'a-regler')}>{e.bouton}</Button>") && !c.includes('>Modifier</button>');
  }],
  ['l accueil range a regler, a finir, reglees ; la recherche ouvre tout', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes("const tout = !!q.trim() || tri !== 'tous' || moyenFiltre !== 'tous';") && c.includes('groupesDesFactures(base, aujourdhui, { tout })')
      && c.includes("groupe('À régler, la plus ancienne d’abord', aRegler,") && c.includes("groupe('À finir', groupes.aFinir,");
  }],
  ['une facture s ouvre en quatre blocs, dans l ordre', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const f = corps(c, 'const ficheDeLaFacture = ', 'const ficheDuDevis = ');
    const i = ['>Ce qu’elle a pris<', '>Le règlement<', '>Elle la reçoit<', '>Son compte<'].map((t) => f.indexOf(t));
    return i.every((x, k) => x > 0 && (k === 0 || x > i[k - 1])) && f.includes('{voirLePapier && lePapier()}') && f.includes('<summary>Plus</summary>');
  }],
  ['un seul chemin pour « payee » : Encaisser le reste ecrit le versement ; l editeur ne marque plus payee', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return !c.includes('Marquer payée') && c.includes("const ETATS_DE_LA_FACTURE_A_LA_MAIN: Invoice['status'][] = ['brouillon', 'envoyée'];")
      && c.includes("const l = kind === 'devis' ? ETATS_DU_DEVIS : ETATS_DE_LA_FACTURE_A_LA_MAIN;")
      /* Depuis les Portes du paiement, V4 (10 décembre 2026) : la vente de la
         Caisse écrit le versement (soldeDeLaPiece / verseSurLaPiece), ouverte
         d'ici sur la pièce ; l'encart de Factures n'existe plus. */
      && c.includes('const ouvreLEncaissement = (d: Invoice) => navigate(VERS.encaisserLaPiece(d.id), { state: { retour: `/factures?id=${d.id}` } });')
      && c.includes('onClick={() => ouvreLEncaissement(d)}>Encaisser le reste</Button>') && !c.includes('encartDEncaissement');
  }],
  ['un seul lien pour regler ; plus de lien a montant libre ; FedaPay sous « Plus »', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const f = corps(c, 'const ficheDeLaFacture = ', 'const ficheDuDevis = ');
    return (c.match(/Envoyer un lien pour régler/g) ?? []).length === 1 && !c.includes('{lienLibre && (')
      && f.indexOf('<LienMndPay') > f.indexOf('<summary>Plus</summary>');
  }],
  ['« Envoyer par WhatsApp » passe par l envoi commun : le PDF joint, la piece marquee', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const e = corps(c, 'const envoieLaFacture = ', 'const imprimeLaPiece = ');
    return e.includes('await envoiDeLaPiece.aRegler(d.id, jourDuPassage(d), { memePasse: true, renvoi: pieceDejaPartie(d) });')
      && e.includes('await envoieLeRecuDeLaFacture(d);')
      && /noteLaPiecePartie\(d\.id, \{ partieLe: r\.quand \?\? new Date\(\)\.toISOString\(\), modele: MODELE_RECU,/.test(c)
      && c.includes('onClick={() => void envoieLaFacture(d)}');
  }],
  /* Le troisième défaut (« le moyen est le sien ») vit depuis le 10 décembre
     2026 (Portes, V4) dans la vente de la Caisse (`moyenHabituel`), où
     « Encaisser le reste » mène : Factures n'a plus de moyen à proposer. */
  ['les deux defauts qui restent ici : le message ne suit plus, le coffre ne prend pas deux fois ; le moyen a quitte Factures', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const ouvre = corps(c, 'const ouvreLaPiece = ', 'const revenir = ');
    const verse = corps(c, 'const verserAuCoffre = ', 'coffreStore.set(');
    return ouvre.includes('setWaHint(null);')
      && verse.includes('if (!auCoffre || depotEnCours.current) return;') && verse.includes('dejaAuCoffre(coffreStore.get(), branch.id, auCoffre.number)')
      && !c.includes('payChoice') && !c.includes('moyenHabituel(');
  }],
  ['Conformite et Rassembler : la direction seule', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const plus = corps(c, 'const laPagePlus = ', 'const ficheDeLaFacture = ');
    return /const ouvrirLaConformite = \(\) => \{\n\s*if \(!estDirection\) return;/.test(c)
      && /const chercherLesFusions = \(\): FusionProposee\[\] => \{\n\s*if \(!estDirection\) return \[\];/.test(c)
      && plus.indexOf('{estDirection && (') >= 0 && plus.indexOf('Conformité au rituel') > plus.indexOf('{estDirection && (')
      && (c.match(/onClick=\{ouvrirLaConformite\}/g) ?? []).length === 1;
  }],
  ['l editeur montre la remise en francs de chaque ligne', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes('aria-label="Remise en francs sur cette ligne"') && c.includes('fmtMoney(Math.round(ligneNetXof(l)), currency)');
  }],
  ['les mots : ni « Walk-in » ecrit, ni phrase au developpeur', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return !c.includes("'Walk-in'") && !/signale-le-moi|N'applique pas/.test(c) && c.includes('clientName: editing.draft.clientName ?? CLIENTE_DE_PASSAGE');
  }],
  ['les adresses de La prochaine action tiennent : ?id=, ?nouveau=devis&client=&dossier=, ?filtre=', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes("const idDeLAdresse = params.get('id');") && c.includes("const k = params.get('nouveau');")
      && c.includes("const dossierId = k === 'devis' ? params.get('dossier') ?? '' : '';") && c.includes("const filtre = params.get('filtre');");
  }],
  ['au telephone, le reglement passe en premier quand elle doit encore ; aucun texte en cuivre', (l) => {
    const css = l(CSS);
    const bloc = css.slice(css.indexOf('FACTURES ET DEVIS SIMPLIFIÉS'));
    return bloc.includes('.trv-fac-blocs .trv-fac-reglement.is-du { order: -1; }') && !/[^-]color: var\(--color-copper\)/.test(bloc);
  }],
];

/* Les pannes : chacune doit faire crier le banc. */
const PANNES = [
  ['un brouillon compte dans les pas soldees', PUR, "    if (f.status !== 'brouillon' && invoiceTotal(f) > 0) {", '    if (invoiceTotal(f) > 0) {'],
  ['une piece a zero se dit reglee, comme si de l argent etait passe', PUR, '  if (invoiceTotal(f) <= 0) {', '  if (false) {'],
  ['un devis compte dans les chiffres des factures', PUR, "    if (f.kind !== 'facture') continue;\n    if (f.status", "    if (f.status"],
  ['un versement hors de la fenetre compte', PUR, ' || p.date < debut || p.date > aujourdhui) continue;', ') continue;'],
  ['les especes comptent tout', PUR, "      if (p.method === 'Espèces') especesXof += p.amountXof;", '      especesXof += p.amountXof;'],
  ['une cliente qui doit deux factures compte deux fois', PUR, 'const quiDoit = (f: Invoice): string => f.clientId || f.clientName || f.id;', 'const quiDoit = (f: Invoice): string => f.id;'],
  ['rien recu se dit reste', PUR, '  if (invoiceRegleXof(f) <= 0) {', '  if (false) {'],
  ['une facture reglee se dit a regler', PUR, '  if (reste <= 0) {', '  if (reste < 0) {'],
  ['a regler n est plus du plus ancien au plus recent', PUR, '  aRegler.sort(parDate);', '  aRegler.sort((a, b) => parDate(b, a));'],
  ['les reglees ne sont plus bornees aux derniers jours', PUR, '      if (o.tout || jour >= recent) reglees.push(f);', '      if (o.tout || jour >= mois) reglees.push(f);'],
  ['l encaisse d un mois se range au mois de la facture', PUR, "      const c = (p.date ?? '').slice(0, 7);", "      const c = (f.date ?? '').slice(0, 7);"],
  ['un devis envoye se dit a faire par la Maison', PUR, "      return { rang: 'elle', mot: o.relanceDepuis", "      return { rang: 'maison', mot: o.relanceDepuis"],
  ['une commande de la Boutique se lit comme un devis a finir', PUR, '  if (estUneCommande(d)) {', '  if (false && estUneCommande(d)) {'],
  ['le coffre compte un retrait comme un depot', PUR, " && m.kind === 'depot' && !m.flechage", ' && !m.flechage'],
  ['le coffre compte une autre facture', PUR, " && (m.note ?? '').trim() === note)", " && (m.note ?? '').includes(note))"],
  ['« Payee » revient dans le menu de l editeur', FACTURES, "const l = kind === 'devis' ? ETATS_DU_DEVIS : ETATS_DE_LA_FACTURE_A_LA_MAIN;", "const l = kind === 'devis' ? ETATS_DU_DEVIS : ETATS_DE_LA_FACTURE;"],
  ['Encaisser le reste marque payee sans passer par la vente', FACTURES, 'onClick={() => ouvreLEncaissement(d)}>Encaisser le reste</Button>', "onClick={() => patchSelected({ status: 'payée' })}>Encaisser le reste</Button>"],
  ['le message de la piece d avant la suit', FACTURES, '  const ouvreLaPiece = (d: Invoice, encaisser = false) => {\n    setWaHint(null);\n', '  const ouvreLaPiece = (d: Invoice, encaisser = false) => {\n'],
  ['le coffre reprend deux fois', FACTURES, '    if (!auCoffre || depotEnCours.current) return;', '    if (!auCoffre) return;'],
  ['Encaisser le reste oublie le retour vers la facture', FACTURES, 'navigate(VERS.encaisserLaPiece(d.id), { state: { retour: `/factures?id=${d.id}` } });', 'navigate(VERS.encaisserLaPiece(d.id));'],
  ['la Conformite s ouvre a toute l equipe', FACTURES, '  const ouvrirLaConformite = () => {\n    if (!estDirection) return;\n', '  const ouvrirLaConformite = () => {\n'],
  ['WhatsApp retelecharge le PDF a joindre a la main', FACTURES, 'onClick={() => void envoieLaFacture(d)}', "onClick={() => void sendWhatsApp('trone')}"],
  ['un second bouton par ligne revient', FACTURES, "<Button size=\"sm\" variant={e.plein ? 'copper' : 'ghost'} onClick={() => ouvreLaPiece(d, e.rang === 'a-regler')}>{e.bouton}</Button>", "<Button size=\"sm\" variant={e.plein ? 'copper' : 'ghost'} onClick={() => ouvreLaPiece(d, e.rang === 'a-regler')}>{e.bouton}</Button><Button size=\"sm\" onClick={() => openEdit(d)}>Modifier</Button>"],
  ['la remise en francs disparait de l editeur', FACTURES, 'aria-label="Remise en francs sur cette ligne"', 'aria-label="Remise"'],
  ['« Walk-in » s ecrit de nouveau', FACTURES, 'clientName: editing.draft.clientName ?? CLIENTE_DE_PASSAGE', "clientName: editing.draft.clientName ?? 'Walk-in'"],
  ['le reglement ne passe plus en premier au telephone', CSS, '.trv-fac-blocs .trv-fac-reglement.is-du { order: -1; }', '.trv-fac-blocs .trv-fac-reglement.is-du { order: 0; }'],
].map(([nom, fichier, cherche, remplace]) => ({ nom, fichier, cherche, remplace }));

const dossier = mkdtempSync(path.join(tmpdir(), 'factures-simplifiees-'));

/** Une passe : la part qui tourne (le harnais, construit avec la panne du
    moment), puis les branchements. Rend vrai quand tout tient. */
async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  /* Une panne qui casse la construction fait crier le banc, comme une autre. */
  try { await build({
    entryPoints: [path.join(racine, 'scripts/verifie-les-factures-simplifiees.harnais.ts')],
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
  }); } catch (e) { if (!muet) console.log(`ECHEC la construction du harnais : ${String(e?.message ?? e).split('\n')[0]}`); return false; }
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
