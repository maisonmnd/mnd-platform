#!/usr/bin/env node
/* ══ LE DEVIS EN DIRECT, SON MODULE — 3 décembre 2026 ═════════════════════
   « Le devis en direct, composer son devis peut avoir son propre module ? »,
   puis « construis » sur la maquette 943RhFtE… (ses cinq choix, D1 à D5).

   `node scripts/verifie-le-devis-en-direct-module.mjs` :
   1. la règle pure de la file (le harnais, `le-devis-en-direct-pur`) ;
   2. les branchements, lus dans le code : l'entrée du haut (D1), la
      consultation posée à l'instant (D2), le maître sans les prix et
      l'accueil (D3), l'assistant (D4), rien ne relance tout seul (D5),
      l'envoi par Conversations et le QR.
   `--prouve` casse chaque branchement EN MÉMOIRE (aucun fichier écrit) et
   vérifie que le banc le voit. */
import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const racine = path.resolve(import.meta.dirname, '..');
/* Les fins de ligne se lisent en LF : git les met en CRLF dans la copie de travail de ce poste. */
const lis = (p) => readFileSync(path.join(racine, p), 'utf8').replace(/\r\n/g, '\n');
const prouve = process.argv.includes('--prouve');

async function lanceLeHarnais() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-le-devis-en-direct-module');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({ entryPoints: [path.join(racine, 'scripts/verifie-le-devis-en-direct-module.harnais.ts')], bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error' });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const SOURCES = {
  index: 'src/apps/trone/routes/index.tsx',
  bas: 'src/apps/trone/shell/BarreDuBas.tsx',
  module: 'src/apps/trone/routes/clients/LeDevisEnDirect.tsx',
  devis: 'src/apps/trone/routes/clients/DevisEnDirect.tsx',
  fenetre: 'src/apps/trone/routes/clients/EnDirect.tsx',
  agenda: 'src/shared/agenda.ts',
};
const entre = (t, a, b) => { const i = t.indexOf(a); if (i < 0) return ''; const j = t.indexOf(b, i + a.length); return j < 0 ? '' : t.slice(i, j); };

const CONTROLES = [
  ['D1 · la route du module, sous la Clientèle', (s) => s.index.includes("{ path: '/devis-en-direct', label: 'Devis en direct', icon: FileSignature, Component: lazy(() => import('./clients/LeDevisEnDirect')) },")],
  ['D1 · l entree du haut, a cote des Rendez-vous, hors de la barre du bas', (s) => {
    const h = entre(s.index, 'export const ENTREES_DU_HAUT', '];');
    return h.indexOf("'/calendrier'") >= 0 && h.indexOf("'/calendrier'") < h.indexOf("{ path: '/devis-en-direct', label: 'Devis en direct', pasAuTelephone: true }")
      && h.indexOf("'/devis-en-direct'") < h.indexOf("'/gerard'");
  }],
  ['D1 · la barre du bas au telephone garde ses cinq cases', (s) => s.bas.includes('const haut = tout.filter((e) => !e.pasAuTelephone);')],
  ['D3 · le maitre l ouvre d office (fermable a la main)', (s) => /export const ROUTES_MAITRE_FERMABLES = \[[^\]]*'\/devis-en-direct'[^\]]*\];/.test(s.index)],
  ['D2 · sans rendez-vous, sa consultation se pose a l instant, sans confirmation', (s) => {
    const n = entre(s.module, 'const poseLaConsultation = (sv: Service) => {', 'onRendezVous(pose.id);');
    return n.includes('time: heureDeMaintenant(),') && n.includes('sansConfirmation: true,') && n.includes('const pose = poseUnRendezVous(rdv);')
      && s.module.includes('const consultations = services.filter((s) => !s.archived && estUneConsultation(s, categories));');
  }],
  ['D2 · le devis se compose toujours sur un rendez-vous (le composeur exige appt)', (s) => s.module.includes('{appt ? (') && s.module.includes('<Composeur key={appt.id} appt={appt} sansPrix={sansPrix} />')],
  ['D3 · qui ne voit pas les prix : la regle du Trone (voitLesPrix)', (s) => s.module.includes('const sansPrix = !voitLesPrix(moi?.role, mesDomaines);')],
  ['D3 · sans les prix, « Pret pour l accueil » pose le devis sur le rendez-vous, sans piece ni lien', (s) => {
    const e = entre(s.devis, 'if (sansPrix) {', 'return;');
    return e.includes('devisARelire: { offre,') && !e.includes('setPieces') && !e.includes('lienDuDevis')
      && s.devis.includes("{sansPrix ? 'Prêt pour l’accueil' : 'Envoyer le devis'}");
  }],
  ['D3 · sans les prix, aucun montant a l ecran du composeur', (s) => s.devis.includes("const prixDit = (x: number): string => (sansPrix ? '' : francs(x));")
    && s.devis.includes('{prixDit(sv.xof)}') && s.devis.includes("{m.nom}{sansPrix ? '' : ` · ${francs(m.xof)}`}") && s.devis.includes("{o.nom}{sansPrix ? '' : ` · ${francs(o.xof)}`}")],
  ['D3 · l accueil relit (le devis a relire s ouvre avec sa composition) et son envoi efface la marque', (s) =>
    s.devis.includes('const [modeles, setModeles] = useState<ModeleDuDevis[]>(() => aRelire?.offre.modeles ?? []);')
    && s.devis.includes('const { devisARelire: _relu, ...reste } = a;')],
  ['D3 · la marque vit sur le rendez-vous', (s) => s.agenda.includes('devisARelire?: { offre: OffreDuDevis; par?: string; le: string };')],
  ['D4 · l assistant, sur le chantier des devis, a qui peut le demander ; la ligne la plus chere devient le modele', (s) => {
    const a = entre(s.module, 'function AssistantDuModule(', '\n}\n');
    return a.includes('chantier: CHANTIER_DU_DEVIS') && a.includes('peutDemander(moi?.role, CHANTIER_DU_DEVIS, mesDomaines)')
      && a.includes('.sort((a, b) => prix(b) - prix(a));') && a.includes('onPropose({ cle: Date.now(), modeles: ids.slice(0, 1), options: ids.slice(1) });');
  }],
  ['D4 · le composeur pose la proposition a SES prix, jamais ceux de l assistant', (s) => {
    const e = entre(s.devis, 'if (!suggestion || suggestion.cle === derniereSuggestion.current) return;', '}, [suggestion, prixs, services]);');
    /* Les modeles ET les options lisent leur prix au Trone : deux lectures. */
    return e.split('const p = prixs.get(id);').length - 1 === 2 && e.includes('xof: p.xof');
  }],
  ['D5 · rien ne relance tout seul : le module n envoie aucun message', (s) => !/demandeAClaude[^]*whatsapp|envoieUnMessage|fetch\(/i.test(s.module) && !s.module.includes('functions/v1')],
  ['l envoi par Conversations (numero de la Maison), et son QR au fauteuil', (s) => s.devis.includes('const versSonFil = cheminDeLaConversation(cliente?.phone,')
    && s.devis.includes('onClick={() => navigate(versSonFil)}>Envoyer sur son WhatsApp</Button>') && s.devis.includes('<QrSvg valeur={adresse}')],
  ['un seul composeur : le module monte DevisEnDirect, aux prix de la fenetre En direct', (s) => s.module.includes('<DevisEnDirect appt={appt} services={services} prixDuService={prixDuService} ouvertDAbord sansPrix={sansPrix} suggestion={suggestion} onOffre={setOffre} />')
    && s.module.includes('const { services, prixDuService } = usePrixPourSaTete(appt);') && s.fenetre.includes('const { services, prixDuService } = usePrixPourSaTete(appt);')],
];

const PANNES = [
  ['l entree du haut disparait', 'index', (t) => t.replace("  { path: '/devis-en-direct', label: 'Devis en direct', pasAuTelephone: true },\n", '').replace("  { path: '/devis-en-direct', label: 'Devis en direct', pasAuTelephone: true },\r\n", '')],
  ['la barre du bas prend six cases', 'bas', (t) => t.replace('const haut = tout.filter((e) => !e.pasAuTelephone);', 'const haut = tout;')],
  ['le maitre ne l ouvre plus', 'index', (t) => t.replace(", '/dictee', '/devis-en-direct'];", ", '/dictee'];")],
  ['la consultation posee envoie sa confirmation', 'module', (t) => t.replace('      sansConfirmation: true,\n', '').replace('      sansConfirmation: true,\r\n', '')],
  ['le maitre sans les prix envoie directement', 'devis', (t) => t.replace('if (sansPrix) {', 'if (false) {')],
  ['les prix se montrent au maitre', 'devis', (t) => t.replace("const prixDit = (x: number): string => (sansPrix ? '' : francs(x));", 'const prixDit = (x: number): string => francs(x);')],
  ['l envoi de l accueil laisse la marque', 'devis', (t) => t.replace('const { devisARelire: _relu, ...reste } = a;', 'const reste = a; const _relu = 0;')],
  ['l assistant pose ses propres prix', 'devis', (t) => t.replace('const p = prixs.get(id);\n      if (p && !mods', 'const p = { xof: 0, dureeMin: 0 };\n      if (p && !mods').replace('const p = prixs.get(id);\r\n      if (p && !mods', 'const p = { xof: 0, dureeMin: 0 };\r\n      if (p && !mods')],
  ['le module recopie son propre composeur', 'module', (t) => t.replace('<DevisEnDirect appt={appt}', '<AutreComposeur appt={appt}')],
  ['plus de WhatsApp par Conversations', 'devis', (t) => t.replace('onClick={() => navigate(versSonFil)}', 'onClick={() => undefined}')],
];

const textes = Object.fromEntries(Object.entries(SOURCES).map(([k, p]) => [k, lis(p)]));
const juge = (t) => CONTROLES.map(([nom, ok]) => ({ nom, ok: !!ok(t) }));

let ko = 0;
const h = await lanceLeHarnais();
process.stdout.write(h.stdout || '');
if (h.stderr) process.stderr.write(h.stderr);
if (h.status !== 0) ko++;

console.log('\nLes branchements :');
const r = juge(textes);
for (const x of r) { console.log(`${x.ok ? 'OK   ' : 'ECHEC'} ${x.nom}`); if (!x.ok) ko++; }

if (prouve) {
  let vues = 0;
  console.log('\n--prouve : chaque panne, en memoire seulement');
  for (const [nom, f, casse] of PANNES) {
    const t = { ...textes, [f]: casse(textes[f]) };
    const pose = t[f] !== textes[f];
    const vue = pose && juge(t).some((x) => !x.ok);
    if (vue) vues++;
    console.log(`${vue ? 'vue  ' : 'RATEE'} ${nom}${pose ? '' : ' (la panne ne s est pas posee)'}`);
  }
  console.log(`\n${vues}/${PANNES.length} pannes vues.`);
  if (vues !== PANNES.length) ko++;
}
console.log(ko === 0 ? `\nLe Devis en direct, son module, tient : la file et ${r.length} branchements.` : `\n${ko} echec(s).`);
process.exit(ko === 0 ? 0 : 1);
