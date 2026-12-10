import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA FACTURATION, ÉPROUVÉE — 3 décembre 2026.
   « Construis » (Yéman), treize oui sur la maquette K2Joa1e51Pjj1Mvdwt6niC.
   Ce banc vérifie :
   · L'ÉCHÉANCE (F03) : quatorze jours après l'émission, sauf posée ; échue
     au lendemain, pas le jour même ;
   · LES PAIEMENTS SIGNALÉS (F05) : hors du journal tant que non confirmés,
     écrits au jour de l'argent une fois confirmés, le motif gardé au refus ;
   · ENCAISSER UNE PARTIE (F11) : borné au reste, « payée » seulement soldée ;
   · LES TROIS CHIFFRES D'UNE PÉRIODE (F02) : à l'émission, au versement, à la
     fin de la période ; chaque mois dit le sien ;
   · « À TRAITER » (F01) : les clés stables, l'ordre des échéances, les verbes ;
   · LE RÉCAPITULATIF, LE PROJET, L'HISTORIQUE (F10, F07, F12) ;
   · AUJOURD'HUI lit les signalés et les échues (sorte « point », Paiements) ;
   · LES BRANCHEMENTS : les quatre onglets, les trois chiffres touchables, le
     panneau à côté de la liste, « Fermer », les signalés confirmés ou refusés
     d'ici, le montant reçu, le projet dans l'éditeur et sur le papier,
     « Créer la facture » et la facture de la Caisse, l'échéance sur le
     papier, la source d'Aujourd'hui branchée, « Facture hors caisse ».
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc.
   Lance : node scripts/verifie-la-facturation.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};

const PUR = 'src/shared/facturation-pur.ts';
const ETAT = 'src/shared/factures-de-la-maison-pur.ts';
const AUJ = 'src/shared/aujourdhui-pur.ts';
const ACTIONS = 'src/apps/trone/prochaine-action/useActions.ts';
const FACTURES = 'src/apps/trone/routes/vente/Factures.tsx';
const CSS = 'src/apps/trone/routes/vente/vente.css';
const ROUTES = 'src/apps/trone/routes/index.tsx';
const corps = (c, debut, fin) => { const i = c.indexOf(debut); const j = c.indexOf(fin, i + debut.length); return i >= 0 && j > i ? c.slice(i, j) : ''; };

const BRANCHEMENTS = [
  ['quatre onglets, A traiter d abord ; un filtre du Tableau de bord ouvre Factures', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes("type Onglet = 'a-traiter' | 'factures' | 'devis' | 'paiements';")
      && c.includes("const ongletParDefaut = (p: URLSearchParams): Onglet => (p.has('filtre') ? 'factures' : 'a-traiter');")
      && c.includes("[['a-traiter', 'À traiter', lignesATraiter.length], ['devis', 'Devis', 0], ['factures', 'Factures', 0], ['paiements', 'Paiements', nbAVerifier]]");
  }],
  ['les trois chiffres de la periode se touchent et ouvrent leur liste', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes('const periode = periodeDeLaCle(periodeCle, aujourdhui);')
      && c.includes("setOnglet(i === 'encaisse' ? 'paiements' : 'factures');")
      && (c.match(/data-action|onClick=\{\(\) => toucheLeChiffre\('(facture|encaisse|reste)'\)\}/g) ?? []).length === 3;
  }],
  ['A traiter : le juge pur, les trois groupes, un verbe par ligne', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const a = corps(c, 'const accueilATraiter = ', 'const accueilDesPaiements = ');
    return c.includes('aTraiter(branchDocs, aujourdhui, jugesDesDevis, argent, frJourAn)') && a.includes('groupesATraiter(lignes, aujourdhui)')
      && ["groupe('En retard'", "groupe('Aujourd’hui'", "groupe('Ensuite'"].every((t) => a.includes(t))
      && corps(c, 'const ligneATraiter = ', 'const accueilATraiter = ').includes("onClick={() => ouvreLaPiece(d, l.sorte === 'echue')}>{l.verbe}</Button>");
  }],
  ['Paiements : chaque versement, un par ligne, par le juge pur', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const p = corps(c, 'const accueilDesPaiements = ', 'const accueilDesFactures = ');
    return p.includes('versementsDeLaPeriode(facturesDeLaBranche.filter(trouve), periode)') && p.includes(">{v.etat === 'a-verifier' ? 'Vérifier le versement' : 'Voir la pièce'}</Button>");
  }],
  ['la piece s ouvre dans un panneau a cote de la liste ; « Fermer » la rend telle quelle', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const css = l(CSS);
    return c.includes("<div className={`trv-facn${selected ? ' trv-facn--ouvert' : ''}`}>") && c.includes('<aside className="trv-facn__panneau"')
      && (c.match(/onClick=\{revenir\}>Fermer<\/button>/g) ?? []).length === 2
      && !c.includes('Revenir aux factures') && !c.includes('Revenir aux devis')
      && css.includes('.trv-facn--ouvert .trv-facn__liste { display: none; }') && css.includes('.trv-facn__panneau { min-width: 0; position: sticky;');
  }],
  ['depuis A traiter ou Paiements, ouvrir une piece ne change pas d onglet', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes("if (selected.kind === 'devis') return o === 'factures' || o === 'paiements' ? 'devis' : o;") && c.includes("return o === 'devis' ? 'factures' : o;");
  }],
  ['un signale se confirme ou se refuse d ici, par les juges purs', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const f = corps(c, 'const ficheDeLaFacture = ', 'const ficheDuDevis = ');
    return c.includes('const patch = confirmeLeSignale(d, signaleId, {') && c.includes('const patch = refuseLeSignale(d, signaleId, {')
      && f.includes('onClick={() => confirmeUnSignale(d, s.id)}>Confirmer le versement</Button>') && f.includes('onClick={() => void refuseUnSignale(d, s.id)}>Rien reçu</Button>')
      && f.includes('>Elle dit avoir payé</button>') && c.includes('signaleUnPaiement(d, {');
  }],
  /* Du 2 au 10 décembre, « Encaisser le reste » ouvrait ici un encart (une
     partie ou tout, `encaisseUnePartie` / `soldeDeLaPiece`). Depuis les
     Portes du paiement, V4 (10 décembre 2026), il ouvre LA vente de la
     Caisse sur la pièce (`/caisse?facture=`), qui accepte de même une
     partie ou tout, et écrit par `verseSurLaPiece` ; « Retour à la facture »
     ramène ici. L'encart et son écrivain n'existent plus dans cet écran. */
  ['Encaisser le reste ouvre la vente de la Caisse sur la piece, le retour vers la facture', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes('const ouvreLEncaissement = (d: Invoice) => navigate(VERS.encaisserLaPiece(d.id), { state: { retour: `/factures?id=${d.id}` } });')
      && c.includes('onClick={() => ouvreLEncaissement(d)}>Encaisser le reste</Button>')
      && !c.includes('encartDEncaissement') && !c.includes('encaisseUnePartie(') && !c.includes('aria-label="Montant reçu"');
  }],
  ['la fiche porte le recapitulatif et l echeance, qui se corrige', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const f = corps(c, 'const ficheDeLaFacture = ', 'const ficheDuDevis = ');
    return f.includes('recapDeLaFacture(d, frJourAn).map(') && f.includes('const ech = echeanceDeLaFacture(d);')
      && f.includes('onChange={(iso) => { if (iso) patchSelected({ echeance: iso }); }}') && f.includes("<span className=\"trv-stk-bloc__t\">Historique</span>");
  }],
  ['le projet du devis : trois phrases dans l editeur, sur la fiche, sur le papier', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes("['zone', 'La zone concernée',") && c.includes("['travail', 'Le travail prévu',") && c.includes("['resultat', 'Le résultat recherché',")
      && c.includes('onChange={(e) => patchDraft({ projet: { ...(draft.projet ?? {}), [cle]: e.target.value } })}')
      && c.includes("{active.kind === 'devis' && projetDit(active).length > 0 && (") && c.includes('{projetDit(d).length > 0 && (');
  }],
  ['« Creer la facture » ; la facture de la Caisse tient lieu de facture du devis', (l) => {
    const c = sansCommentaires(l(FACTURES));
    const f = corps(c, 'const ficheDuDevis = ', '  return (\n    <div className="mnd-rise trv-factures">');
    return !c.includes('Convertir en facture') && f.includes('>\n                  Créer la facture\n                </Button>')
      && f.includes('const factureDeLaSeance = seance ? facturesDeLaBranche.find((x) => x.apptId === seance.id || seance.invoiceId === x.id) : undefined;')
      && f.includes("{selected.kind === 'devis' ? (seFacture(selected) && !factureDeLaSeance &&");
  }],
  ['le papier dit l echeance d une facture qui doit', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes("{active.kind === 'facture' && active.status !== 'brouillon' && ` · à régler avant le ${fmtDateFr(echeanceDeLaFacture(active))}`}");
  }],
  ['Aujourd hui lit les signales et les echues, pour qui voit les prix', (l) => {
    const a = sansCommentaires(l(AUJ)); const u = sansCommentaires(l(ACTIONS));
    return a.includes('...actionsDeLaFacturation(s),') && u.includes("if (!prix) return { restes: [], aAppeler: [], signales: [], echues: [] };")
      && u.includes('signales: argent.signales,') && u.includes('echues: argent.echues,') && u.includes('if (estEchue(f, aujourdhui)) echues.push(');
  }],
  ['« Facturation » dans la barre ; « Creer » : nouveau devis, facture hors caisse', (l) => {
    const c = sansCommentaires(l(FACTURES)); const r = l(ROUTES);
    return r.includes("{ path: '/factures', label: 'Facturation', icon: FileText,") && c.includes('title="Facturation."')
      && c.includes(">Nouveau devis</button>") && (c.match(/>Facture hors caisse</g) ?? []).length === 2 && !c.includes('Une facture à la main');
  }],
  ['les adresses tiennent : ?id=, ?onglet=, ?nouveau=devis&client=&dossier=, ?filtre=', (l) => {
    const c = sansCommentaires(l(FACTURES));
    return c.includes("const idDeLAdresse = params.get('id');") && c.includes("const k = params.get('nouveau');")
      && c.includes("const dossierId = k === 'devis' ? params.get('dossier') ?? '' : '';") && c.includes("const filtre = params.get('filtre');")
      && c.includes("return o === 'devis' || o === 'factures' || o === 'paiements' || o === 'a-traiter' ? o : ongletParDefaut(p);");
  }],
];

const PANNES = [
  ['l echeance tombe a sept jours', PUR, 'export const JOURS_AVANT_L_ECHEANCE = 14;', 'export const JOURS_AVANT_L_ECHEANCE = 7;'],
  ['le jour meme se dit echu', PUR, '&& echeanceDeLaFacture(f) < aujourdhui;', '&& echeanceDeLaFacture(f) <= aujourdhui;'],
  ['un signale confirme s ecrit au jour de la confirmation', PUR, '    id: o.versementId, date: s.date, amountXof: montant, method: s.method,', '    id: o.versementId, date: o.le.slice(0, 10), amountXof: montant, method: s.method,'],
  ['un signale compte dans le reste', ETAT, "  const signale = (f.signales ?? []).filter((s) => !s.confirme && !s.refuse && s.amountXof > 0).reduce((s, x) => s + x.amountXof, 0);\n  if (signale > 0) {", '  const signale = 0;\n  if (signale > 0) {'],
  ['une partie passe la piece payee', PUR, '  const soldee = montant >= reste;\n  return { status: soldee', '  const soldee = true;\n  return { status: soldee'],
  ['une partie n est plus bornee au reste', PUR, '  const montant = Math.min(Math.round(Number(v.amountXof) || 0), reste);\n  if (!(montant > 0)) return null;\n  const payments', '  const montant = Math.round(Number(v.amountXof) || 0);\n  if (!(montant > 0)) return null;\n  const payments'],
  ['le facture compte les brouillons', PUR, "    const emise = f.status !== 'brouillon' && invoiceTotal(f) > 0;", '    const emise = invoiceTotal(f) > 0;'],
  ['l encaisse se range au mois de la facture', PUR, '      if (!(v.amountXof > 0) || !dansLaPeriode(v.date, p)) continue;\n      encaisseXof', '      if (!(v.amountXof > 0) || !dansLaPeriode(f.date, p)) continue;\n      encaisseXof'],
  ['le reste de fin de periode compte les versements d apres', PUR, '      const reste = resteAuJour(f, p.a);\n      if (reste > 0) {\n        resteXof', '      const reste = invoiceResteXof(f);\n      if (reste > 0) {\n        resteXof'],
  ['A traiter n est plus classe par echeance', PUR, '  return out.sort((x, y) => x.echeance.localeCompare(y.echeance) || RANG[x.sorte] - RANG[y.sorte] || x.cle.localeCompare(y.cle));', '  return out;'],
  ['la cle d un signale change', PUR, '        cle: `verifier:${f.id}:${s.id}`, sorte: \'verifier\',', '        cle: `verifier:${f.id}`, sorte: \'verifier\','],
  ['Aujourd hui montre les signales a qui ne voit pas les prix', AUJ, "      cle: `verifier:${x.pieceId}:${x.signaleId}`, sorte: 'point',", "      cle: `verifier:${x.pieceId}:${x.signaleId}`, sorte: 'autre',"],
  ['Encaisser le reste oublie le retour vers la facture', FACTURES, 'navigate(VERS.encaisserLaPiece(d.id), { state: { retour: `/factures?id=${d.id}` } });', 'navigate(VERS.encaisserLaPiece(d.id));'],
  ['« Convertir en facture » revient', FACTURES, '>\n                  Créer la facture\n                </Button>', '>\n                  Convertir en facture\n                </Button>'],
  ['la piece ouverte change d onglet', FACTURES, "      if (selected.kind === 'devis') return o === 'factures' || o === 'paiements' ? 'devis' : o;", "      if (selected.kind === 'devis') return 'devis';"],
  ['le panneau ne cache plus la liste au telephone', CSS, '.trv-facn--ouvert .trv-facn__liste { display: none; }', '.trv-facn--ouvert .trv-facn__liste { display: grid; }'],
].map(([nom, fichier, cherche, remplace]) => ({ nom, fichier, cherche, remplace }));

const dossier = mkdtempSync(path.join(tmpdir(), 'facturation-'));

async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  try { await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-facturation.harnais.ts')],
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
