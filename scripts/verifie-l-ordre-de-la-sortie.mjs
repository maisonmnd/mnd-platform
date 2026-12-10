#!/usr/bin/env node
/* ══ L'ORDRE DE LA SORTIE — 3 décembre 2026 ══════════════════════════════
   « Je veux à présent revoir l'ordre du RDV quand on finit d'enregistrer :
   je veux voir la Gamme, ensuite le pourboire et ensuite le paiement.
   Remets la Gamme dans un espace visible, et que le checkout soit smooth »
   (Yéman).

   Trois écrans tiennent cet ordre :
   · la fenêtre « Encaisser le rituel » (clients/actions.tsx), ouverte par
     « Encaisser » depuis le rendez-vous : ① La Gamme, ② Le pourboire,
     ③ Comment elle paie, ④ Et ensuite — et elle s'ouvre sur la Gamme ;
   · la vente de la Caisse (vente/Caisse.tsx) : Elle, Ce qu'elle prend,
     Les remises, La Gamme, Le pourboire, Le paiement, tous visibles ;
   · la page « Régler » de la cliente (regler/App.tsx) : trois écrans,
     la Gamme, le merci, Régler.

   Le banc lit le code (aucun fichier n'est écrit). `--prouve` casse l'ordre
   EN MÉMOIRE, une panne à la fois, et vérifie que le banc la voit. */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const lis = (p) => readFileSync(resolve(ici, '..', p), 'utf8');
const SOURCES = {
  fenetre: 'src/apps/trone/routes/clients/actions.tsx',
  caisse: 'src/apps/trone/routes/vente/Caisse.tsx',
  page: 'src/apps/regler/App.tsx',
};

/** Les positions, dans l'ordre attendu ; -1 si absente. */
const enOrdre = (texte, ...reperes) => {
  const pos = reperes.map((r) => texte.indexOf(r));
  return pos.every((p) => p >= 0) && pos.every((p, i) => i === 0 || p > pos[i - 1]);
};
/** Le morceau entre deux repères (le premier après `depuis`). */
const entre = (texte, debut, fin) => {
  const a = texte.indexOf(debut);
  if (a < 0) return '';
  const b = texte.indexOf(fin, a + debut.length);
  return b < 0 ? '' : texte.slice(a, b);
};

const CONTROLES = [
  /* ── La fenêtre « Encaisser le rituel » ─────────────────────────────── */
  ['fenetre', 'les quatre temps dans son ordre : la Gamme, le pourboire, comment elle paie, et ensuite', (s) => enOrdre(s,
    'titre="La Gamme" resume={resumeGamme}', 'titre="Le pourboire" resume={resumeMerci}', 'titre="Comment elle paie"', 'titre="Et ensuite"')],
  ['fenetre', 'elle s ouvre sur la Gamme (sauf l argent deja dit : capture lue, especes d un TPE)', (s) =>
    s.includes("const etapeParDefaut: EtapeEncId = initial || especesRemises ? 'paie' : gammeIci ? 'gamme' : pourboireDeja ? 'paie' : 'merci';")
    && s.includes("const etape = etapeChoisie === 'defaut' ? etapeParDefaut : etapeChoisie;")],
  ['fenetre', 'la Gamme n est plus dans le ticket : « Pour elle, aujourd hui », « Avant de partir » et l etagere sont dans son temps', (s) => {
    const ticket = entre(s, '<section className="trc-enc2__du"', '</section>');
    const temps = entre(s, 'titre="La Gamme" resume={resumeGamme}', '</EtapeEnc>');
    return ticket.length > 0 && !ticket.includes('<AuBonMoment') && !ticket.includes('<AvantDePartir') && !ticket.includes('La Gamme · ce qu’elle emporte')
      && temps.includes('<AuBonMoment') && temps.includes('<AvantDePartir') && temps.includes('La Gamme · ce qu’elle emporte');
  }],
  /* « La Gamme doit être à déplier, pas tous les produits visibles » (Yéman, 3 décembre 2026, l'après-midi). */
  ['fenetre', 'l etagere se deplie d un toucher (d emblee seulement si le rendez-vous porte de la Gamme a regler)', (s) => {
    const temps = entre(s, 'titre="La Gamme" resume={resumeGamme}', '</EtapeEnc>');
    return s.includes('const [etagereOuverte, setEtagereOuverte] = useState(gammeEncore.length > 0);')
      && temps.includes('data-enc="deplier-la-gamme"') && temps.includes('{etagereOuverte && (');
  }],
  ['fenetre', 'le pourboire est dans son temps, avant les moyens, et plus dans « Comment elle paie »', (s) => {
    const merci = entre(s, 'titre="Le pourboire" resume={resumeMerci}', '</EtapeEnc>');
    const paie = entre(s, 'titre="Comment elle paie"', '</EtapeEnc>');
    return merci.includes('Pourboire reçu avec, partagé entre l’équipe') && merci.includes('Pourboire déjà reçu sur ce rituel')
      && !paie.includes('Pourboire reçu avec') && !paie.includes('setTipStr(e.target.value)');
  }],
  ['fenetre', 'le pourboire d un toucher : 500 a 10 000 F, un second toucher le retire', (s) =>
    s.includes('const POURBOIRES_DU_COMPTOIR = [500, 1000, 2000, 5000, 10000] as const;')
    && s.includes("onClick={() => setTipStr(tip === v ? '0' : String(v))}")],
  ['fenetre', '« Suivant » mene de la Gamme au pourboire, puis au paiement', (s) =>
    enOrdre(s, "onClick={() => setEtape('merci')}>Suivant : le pourboire", "onClick={() => setEtape('paie')}>Suivant : le paiement")],

  /* ── La vente de la Caisse ──────────────────────────────────────────── */
  ['caisse', 'six blocs dans l ordre : Elle, Ce qu elle prend, Les remises, La Gamme, Le pourboire, Le paiement', (s) => enOrdre(s,
    '<span className="trv-stk-bloc__t">Elle</span>', '<TempsDeLaCaisse titre="Ce qu’elle prend"', '<TempsDeLaCaisse titre="Les remises"',
    '<TempsDeLaCaisse titre="La Gamme"', '<TempsDeLaCaisse titre="Le pourboire"', '<TempsDeLaCaisse titre="Le paiement"')],
  ['caisse', 'la Gamme porte « Pour elle, aujourd hui », « Avant de partir » et l etagere', (s) => {
    const g = entre(s, '<TempsDeLaCaisse titre="La Gamme"', '</TempsDeLaCaisse>');
    return g.includes('<AuBonMoment') && g.includes('<AvantDePartir') && g.includes('data-caisse="etagere"') && g.includes('onClick={() => add(it.key)}');
  }],
  ['caisse', 'l etagere de la Caisse se deplie d un toucher, repliee d abord', (s) => {
    const g = entre(s, '<TempsDeLaCaisse titre="La Gamme"', '</TempsDeLaCaisse>');
    return s.includes('const [etagereCaisse, setEtagereCaisse] = useState(false);') && g.includes('data-caisse="deplier-la-gamme"') && g.includes('{etagereCaisse && (');
  }],
  ['caisse', 'le pourboire a son bloc, et plus dans « Le paiement »', (s) => {
    const m = entre(s, '<TempsDeLaCaisse titre="Le pourboire"', '</TempsDeLaCaisse>');
    const p = entre(s, '<TempsDeLaCaisse titre="Le paiement"', '</TempsDeLaCaisse>');
    return m.includes('id="caisse-pourboire"') && !p.includes('id="caisse-pourboire"') && !p.includes('setPourboireStr(');
  }],
  /* `verrou` (Portes, V2, 9 décembre 2026) éteint le bloc sous une pièce émise pour le serveur ; `ouvert` reste ignoré. */
  /* `verrouDit` (Portes, V4, 10 décembre 2026) : ce que dit le verrou du reste d'une facture. */
  ['caisse', 'rien ne se replie : le bloc ignore toujours `ouvert`', (s) => /function TempsDeLaCaisse\(\{ titre, etat, fait, ancre, verrou, verrouDit, children \}/.test(s)],
  ['caisse', 'une vente ouverte depuis son rendez-vous montre la Gamme', (s) =>
    s.includes("const t = window.setTimeout(() => vaAuBloc('caisse-la-gamme'), 160);") && s.includes('ancre="caisse-la-gamme"')],

  /* ── La page « Régler » de la cliente ───────────────────────────────── */
  ['page', 'trois ecrans dans l ordre : la Gamme, le merci, Regler', (s) =>
    s.includes("const ORDRE_DES_PAS: readonly Pas[] = ['gamme', 'merci', 'regler'];")
    && enOrdre(s, "{pasVu === 'gamme' && (", "{pasVu === 'merci' && (", "{pasVu === 'regler' && (<>")],
  ['page', 'le merci est sur son ecran, les moyens et le sceau sur « Regler »', (s) => {
    const merci = entre(s, "{pasVu === 'merci' && (", "{pasVu === 'regler' && (<>");
    return merci.includes('Un merci pour l’équipe ?') && !merci.includes('Comment régler') && !merci.includes('<Sceau');
  }],
  ['page', 'la Gamme a son ecran : « Pour vous, aujourd hui » et l etagere avant le merci', (s) => {
    const g = entre(s, "{pasVu === 'gamme' && (", "{pasVu === 'merci' && (");
    return g.includes('Pour vous, aujourd’hui') && g.includes("onClick={() => vaAuPas(apres('gamme'))}");
  }],
  ['page', 'le reste de la Gamme se deplie d un toucher : ce que la Maison propose reste en vue', (s) => {
    const g = entre(s, "{pasVu === 'gamme' && (", "{pasVu === 'merci' && (");
    return s.includes('const [gammeDepliee, setGammeDepliee] = useState(false);') && g.includes('{gammeDepliee && autresProduits.map((x) => {')
      && g.indexOf('{surSaNote && proposes.length > 0 && (') >= 0 && g.indexOf('{surSaNote && proposes.length > 0 && (') < g.indexOf('{gammeDepliee && autresProduits.map');
  }],
  ['page', 'un paiement en route la garde sur « Regler »', (s) =>
    s.includes("const surLeReglement = ecran.k === 'paiement' || mtnOccupe || railsFermes || retourFp !== null;")
    && s.includes("const pasVu: Pas = surLeReglement ? 'regler'")],
  ['page', 'MTN reste monte sur les trois ecrans, cache hors de « Regler »', (s) => s.includes("masque={moyen !== 'mtn' || pasVu !== 'regler'}")],
];

/* Les pannes que le banc doit voir. */
const PANNES = [
  ['le pourboire repasse avant la Gamme (fenetre)', 'fenetre', (s) => s.replace('titre="La Gamme" resume={resumeGamme}', 'titre="La Gamme" resume={resumeX}').replace('titre="Le pourboire" resume={resumeMerci}', 'titre="La Gamme" resume={resumeGamme}').replace('titre="La Gamme" resume={resumeX}', 'titre="Le pourboire" resume={resumeMerci}')],
  ['la fenetre s ouvre de nouveau sur le paiement', 'fenetre', (s) => s.replace("gammeIci ? 'gamme' : pourboireDeja", "gammeIci ? 'paie' : pourboireDeja")],
  ['la Gamme retourne au ticket', 'fenetre', (s) => s.replace('<section className="trc-enc2__du" aria-label="Ce qu’elle doit">', '<section className="trc-enc2__du" aria-label="Ce qu’elle doit"><AuBonMoment />')],
  ['l etagere de la fenetre se montre de nouveau en entier', 'fenetre', (s) => s.replace('{etagereOuverte && (', '{true && (')],
  ['l etagere de la Caisse se montre de nouveau en entier', 'caisse', (s) => s.replace('{etagereCaisse && (\n', '{true && (\n').replace('{etagereCaisse && (\r\n', '{true && (\r\n')],
  ['la page montre de nouveau toute la Gamme', 'page', (s) => s.replace('{gammeDepliee && autresProduits.map((x) => {', '{autresProduits.map((x) => {')],
  ['le pourboire retourne dans « Comment elle paie »', 'fenetre', (s) => s.replace('titre="Comment elle paie" resume={resumePaie} ouvert={etape === \'paie\'} onBascule={() => bascule(\'paie\')}>', 'titre="Comment elle paie" resume={resumePaie} ouvert={etape === \'paie\'} onBascule={() => bascule(\'paie\')}><Field label="Pourboire reçu avec, partagé entre l’équipe" />')],
  ['la Caisse remet la Gamme apres le paiement', 'caisse', (s) => {
    const g = entre(s, '            {/* ══ LA GAMME (3 décembre 2026)', '            {/* ══ LE POURBOIRE, EN MONTANT LIBRE');
    return g ? s.replace(g, '').replace('          </div>\n              {pay === MND && (', `${g}          </div>\n              {pay === MND && (`) : s + '\n<TempsDeLaCaisse titre="La Gamme"';
  }],
  /* Le bloc « Le paiement » (P6, 3 décembre 2026) s'ouvre sur la capture déposée. */
  ['la Caisse remet le pourboire dans « Le paiement »', 'caisse', (s) => s.replace('<DeposerUneCapture clientId={posClient?.id} onLecture={lisLaCapture} />', '<DeposerUneCapture clientId={posClient?.id} onLecture={lisLaCapture} /><input id="caisse-pourboire" onChange={(e) => setPourboireStr(e.target.value)} />')],
  ['la Caisse replie de nouveau', 'caisse', (s) => s.replace('function TempsDeLaCaisse({ titre, etat, fait, ancre, verrou, verrouDit, children }', 'function TempsDeLaCaisse({ titre, etat, fait, ancre, verrou, verrouDit, ouvert, children }')],
  ['la page remet le merci avant la Gamme', 'page', (s) => s.replace("['gamme', 'merci', 'regler']", "['merci', 'gamme', 'regler']")],
  ['la page met les moyens sur l ecran du merci', 'page', (s) => s.replace('<span className="rg-doux">Un merci pour l’équipe ?</span>', '<span className="rg-doux">Un merci pour l’équipe ?</span><span>Comment régler</span>')],
  ['un paiement MTN en vol laisse partir vers la Gamme', 'page', (s) => s.replace("ecran.k === 'paiement' || mtnOccupe || railsFermes", "ecran.k === 'paiement' || railsFermes")],
  ['MTN se demonte hors de « Regler »', 'page', (s) => s.replace("masque={moyen !== 'mtn' || pasVu !== 'regler'}", "masque={moyen !== 'mtn'}")],
];

const textes = Object.fromEntries(Object.entries(SOURCES).map(([k, p]) => [k, lis(p)]));
const juge = (t) => CONTROLES.map(([f, nom, ok]) => ({ nom: `${f} · ${nom}`, ok: !!ok(t[f]) }));

const prouve = process.argv.includes('--prouve');
const r = juge(textes);
let ko = 0;
for (const x of r) {
  console.log(`${x.ok ? 'ok ' : 'KO '} ${x.nom}`);
  if (!x.ok) ko++;
}
if (prouve) {
  let vues = 0;
  console.log('\n--prouve : chaque panne, en memoire seulement');
  for (const [nom, f, casse] of PANNES) {
    const t = { ...textes, [f]: casse(textes[f]) };
    const change = t[f] !== textes[f];
    const vue = change && juge(t).some((x) => !x.ok);
    if (vue) vues++;
    console.log(`${vue ? 'vue  ' : 'RATEE'} ${nom}${change ? '' : ' (la panne ne s est pas posee)'}`);
  }
  console.log(`\n${vues}/${PANNES.length} pannes vues.`);
  if (vues !== PANNES.length) ko++;
}
console.log(ko === 0 ? `\nL ordre de la sortie tient : ${r.length} controles.` : `\n${ko} controle(s) en echec.`);
process.exit(ko === 0 ? 0 : 1);
