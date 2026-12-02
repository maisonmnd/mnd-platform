/* LE PRIX DE L'IA, ÉPROUVÉ : `node scripts/verifie-le-prix-de-l-ia.mjs` (et
   `--prouve`). 1er décembre 2026, audit du Trône A8 (« Corriger le prix de
   l'IA, et voir toute la dépense », validé par Yéman).

   Ce banc tient : ① la table unique (ia-budget-pur) aux prix de la
   référence de l'API, pour chaque modèle que la Maison appelle ; ② chaque
   part de l'usage à son prix (entrée, sortie, cache relu, cache écrit cinq
   minutes et une heure, la seconde grille de Haiku 5.5) ; ③ les copies dans
   les fonctions, mot pour mot ; ④ les fonctions regroupées qui l'importent ;
   ⑤ aucun autre tarif nulle part ; ⑥ le plafond, le frein et le compte
   d'Opale ; ⑦ Opale au livre des crédits ; ⑧ le câblage de
   whatsapp-automate (le retrait, la direction prévenue une fois, le cache,
   le SDK épinglé) ; ⑨ le Trône. Le comportement de la vraie fonction (le
   plafond, le frein, le cache, le compte) se prouve dans verifie-opale
   (section 12). Montants inventés. Sortie ASCII : la console de Windows. */
import {
  PRIX_PAR_MILLION, coutDeLAppel, coutDeLUsage, compteurApres, prixDuModele,
} from '../src/shared/ia-budget-pur';
import {
  CLE_DU_COMPTE_D_OPALE, MESSAGES_D_OPALE_PAR_HEURE_PAR_DEFAUT, PLAFOND_D_OPALE_PAR_DEFAUT_USD, compteDOpaleApres, freinDOpale,
  motDuPlafondDOpale, opaleAuPlafond, opaleFreinee, plafondDOpale,
} from '../src/shared/opale-plafond-pur';
import { MODELE_D_OPALE, contexteDOpale, maisonDOpale, type ContexteDOpale } from '../src/shared/opale-pur';
import {
  CHANTIER_VERS_PROFESSIONNEL, COMPTEURS_DU_LIVRE, PLAFONDS_PAR_DEFAUT, livreDuMois, plafondsComplets,
} from '../src/shared/maison-intelligente-pur';
import { copiesDuPrix, bloc, sansExport } from './copie-le-prix-de-l-ia.mjs';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';

declare const __PANNE__: { fichier: string; avant: string; apres: string } | null;

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};

/* Le runner se place à la racine du dépôt : les chemins se lisent de là. Une
   panne de --prouve se plante dans ce que le banc lit, jamais sur le disque. */
const racine = process.cwd();
const lis = (f: string): string => {
  const rel = f.split(path.sep).join('/');
  let s = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  if (__PANNE__ && __PANNE__.fichier === rel) s = s.split(__PANNE__.avant).join(__PANNE__.apres);
  return s;
};

/* ── ① LA TABLE, AUX PRIX DE LA RÉFÉRENCE ─────────────────────────────────
   Relevés le 1er décembre 2026 dans la référence de l'API de Claude livrée
   avec Claude Code (claude-api : shared/models.md, prompt-caching.md,
   model-migration.md), en dollars par million de jetons. Le cache relu vaut
   0,05 fois l'entrée sur Opus 5.5 et Sonnet 5.5, 0,1 fois ailleurs ; écrit,
   1,25 fois pour cinq minutes, 2 fois pour une heure. Haiku 5.5 a deux
   grilles, au-delà de 100 000 jetons de demande. Haiku 4.5 : 1 $ et 5 $
   (model-migration.md). */
const REFERENCE: Record<string, unknown> = {
  'claude-opus-5-5': { entree: 4, sortie: 20, cacheLu: 0.2, cacheEcrit: 5, cacheEcritUneHeure: 8 },
  'claude-sonnet-5-5': { entree: 2, sortie: 10, cacheLu: 0.1, cacheEcrit: 2.5, cacheEcritUneHeure: 4 },
  'claude-haiku-5-5': {
    entree: 0.1, sortie: 0.5, cacheLu: 0.01, cacheEcrit: 0.125, cacheEcritUneHeure: 0.2,
    auDela: { jetons: 100_000, entree: 0.5, sortie: 2.5, cacheLu: 0.05, cacheEcrit: 0.625, cacheEcritUneHeure: 1 },
  },
  'claude-opus-4-8': { entree: 5, sortie: 25, cacheLu: 0.5, cacheEcrit: 6.25, cacheEcritUneHeure: 10 },
  'claude-haiku-4-5-20251001': { entree: 1, sortie: 5, cacheLu: 0.1, cacheEcrit: 1.25, cacheEcritUneHeure: 2 },
};
dit('la table connait exactement les modeles de la reference', Object.keys(REFERENCE).sort(), Object.keys(PRIX_PAR_MILLION).sort());
for (const [m, p] of Object.entries(REFERENCE)) dit(`${m} : ses prix sont ceux de la reference`, p, PRIX_PAR_MILLION[m]);
dit('les ecarts de l audit sont corriges : Haiku 5.5 dix fois, Opus 5.5 3,75 fois, Sonnet 5.5 1,5 fois moins cher qu avant', [10, 3.75, 1.5],
  [1 / PRIX_PAR_MILLION['claude-haiku-5-5'].entree, 15 / PRIX_PAR_MILLION['claude-opus-5-5'].entree, 3 / PRIX_PAR_MILLION['claude-sonnet-5-5'].entree]);

/* Chaque identifiant de modèle que la Maison nomme (le Trône, les fonctions,
   leurs sources regroupées) a son prix : un modèle nouveau sans prix crie. */
const fichiersDe = (dossier: string, ext: RegExp): string[] => {
  const r: string[] = [];
  const pile = [dossier];
  while (pile.length) {
    const d = pile.pop()!;
    if (!existsSync(path.join(racine, d))) continue;
    for (const e of readdirSync(path.join(racine, d))) {
      const rel = `${d}/${e}`;
      if (statSync(path.join(racine, rel)).isDirectory()) { if (e !== 'node_modules') pile.push(rel); } else if (ext.test(e)) r.push(rel);
    }
  }
  return r.sort();
};
const SOURCES = [...fichiersDe('src', /\.(ts|tsx)$/), ...fichiersDe('supabase/functions', /^index\.ts$/), ...fichiersDe('scripts/serveur', /\.ts$/)];
const nommes = new Set<string>();
for (const f of SOURCES) for (const m of lis(f).matchAll(/["'](claude-[a-z0-9-]+)["']/g)) if (m[1] !== 'claude-absente') nommes.add(m[1]);
dit('chaque modele que la Maison appelle a son prix dans la table', [], [...nommes].filter((m) => !(m in PRIX_PAR_MILLION)).sort());

/* ── ② CHAQUE PART DE L'USAGE À SON PRIX ─────────────────────────────── */
const M = 1_000_000;
dit('Opus 5.5 : un million en entree, en sortie, relu, ecrit 5 min, ecrit 1 h', [4, 20, 0.2, 5, 8], [
  coutDeLUsage('claude-opus-5-5', { input_tokens: M }), coutDeLUsage('claude-opus-5-5', { output_tokens: M }),
  coutDeLUsage('claude-opus-5-5', { cache_read_input_tokens: M }), coutDeLUsage('claude-opus-5-5', { cache_creation_input_tokens: M }),
  coutDeLUsage('claude-opus-5-5', { cache_creation_input_tokens: M, cache_creation: { ephemeral_1h_input_tokens: M } }),
]);
dit('Sonnet 5.5 : 2, 10, 0,10, 2,50, 4', [2, 10, 0.1, 2.5, 4], [
  coutDeLUsage('claude-sonnet-5-5', { input_tokens: M }), coutDeLUsage('claude-sonnet-5-5', { output_tokens: M }),
  coutDeLUsage('claude-sonnet-5-5', { cache_read_input_tokens: M }), coutDeLUsage('claude-sonnet-5-5', { cache_creation_input_tokens: M }),
  coutDeLUsage('claude-sonnet-5-5', { cache_creation_input_tokens: M, cache_creation: { ephemeral_1h_input_tokens: M } }),
]);
dit('un tour d Opale ordinaire : 1 000 en entree, 6 000 relus, 6 000 ecrits, 60 en sortie', Math.ceil(((1000 * 4 + 60 * 20 + 6000 * 0.2 + 6000 * 5) / M) * 10_000) / 10_000,
  coutDeLUsage('claude-opus-5-5', { input_tokens: 1000, output_tokens: 60, cache_read_input_tokens: 6000, cache_creation_input_tokens: 6000 }));
dit('le cache ecrit pour une heure et pour cinq minutes, chacun a son prix', Math.ceil(((3000 * 5 + 1000 * 8) / M) * 10_000) / 10_000,
  coutDeLUsage('claude-opus-5-5', { cache_creation_input_tokens: 4000, cache_creation: { ephemeral_5m_input_tokens: 3000, ephemeral_1h_input_tokens: 1000 } }));
dit('Haiku 5.5 : 100 000 jetons de demande, la premiere grille ; 100 001, la seconde', [0.01, 0.0501],
  [coutDeLUsage('claude-haiku-5-5', { input_tokens: 100_000 }), coutDeLUsage('claude-haiku-5-5', { input_tokens: 100_001 })]);
dit('Haiku 5.5 : le cache compte dans la longueur de la demande', [0.5, 2.5, 0.05],
  [prixDuModele('claude-haiku-5-5', 1000 + 100_000).entree, prixDuModele('claude-haiku-5-5', 101_000).sortie, prixDuModele('claude-haiku-5-5', 101_000).cacheLu]);
dit('un modele absent de la table : le plus cher de chaque colonne (Opus 4.8)', [5, 25, 0.5, 6.25, 10], (() => {
  const p = prixDuModele('claude-modele-inconnu');
  return [p.entree, p.sortie, p.cacheLu, p.cacheEcrit, p.cacheEcritUneHeure];
})());
dit('coutDeLAppel : entree et sortie seules, comme avant', [0.0006, 0.006], [coutDeLAppel('claude-haiku-5-5', 1000, 1000), coutDeLAppel('claude-haiku-4-5-20251001', 1000, 1000)]);
dit('arrondi au centieme de cent superieur, jamais moins', [0.0001, 0.0001, 0], [coutDeLUsage('claude-haiku-5-5', { input_tokens: 1 }), coutDeLUsage('claude-opus-5-5', { input_tokens: 25 }), coutDeLUsage('claude-opus-5-5', { input_tokens: 0 })]);
dit('un usage absent, negatif ou illisible ne coute rien', [0, 0, 0], [coutDeLUsage('claude-opus-5-5', null), coutDeLUsage('claude-opus-5-5', { input_tokens: -5, output_tokens: Number.NaN }), coutDeLUsage('claude-opus-5-5', undefined)]);
dit('compteurApres prend le cout de l usage entier quand on le lui donne', [0.5, 1, 100, 10],
  (() => { const c = compteurApres({}, '2026-12', 'claude-opus-5-5', 100, 10, 0.5)['2026-12']; return [c.usd, c.appels, c.entree, c.sortie]; })());
dit('... et celui de l entree et de la sortie sinon', coutDeLAppel('claude-sonnet-5-5', 1000, 100), compteurApres({}, '2026-12', 'claude-sonnet-5-5', 1000, 100)['2026-12'].usd);

/* ── ③ LES COPIES, MOT POUR MOT ───────────────────────────────────────── */
const { ecarts } = copiesDuPrix(lis);
dit('la table et le plafond d Opale, recopies a jour dans les quatre fonctions', [], ecarts);
for (const f of ['supabase/functions/centre-de-commande/index.ts', 'supabase/functions/ia-maison/index.ts', 'supabase/functions/whatsapp-automate/index.ts']) {
  dit(`${f} porte la table entiere`, true, lis(f).includes('// ── DÉBUT DE LA COPIE : src/shared/ia-budget-pur.ts ──'));
}
dit('diagnostic-locks la porte sans ses export', true, lis('supabase/functions/diagnostic-locks/index.ts').includes(sansExport(lis('src/shared/ia-budget-pur.ts'))));
dit('whatsapp-automate porte le bloc d Opale tel quel', bloc(lis('src/shared/opale-pur.ts'), 'opale'), bloc(lis('supabase/functions/whatsapp-automate/index.ts'), 'opale'));

/* ── ④ LES FONCTIONS REGROUPÉES L'IMPORTENT ───────────────────────────── */
for (const s of ['reception-wa', 'tri-des-messages', 'variantes-wa', 'dictee-au-propre']) {
  const src = lis(`scripts/serveur/${s}.ts`);
  const f = lis(`supabase/functions/${s}/index.ts`);
  dit(`${s} : la source importe la table et compte chaque usage a son prix, sans tarif a elle`, [true, true, false],
    [src.includes("import { coutDeLUsage } from '../../src/shared/ia-budget-pur';"), /coutDeLUsage\(modele, (usage|rendu\.corps\.usage)\)/.test(src), /TARIFS/.test(src)]);
  dit(`${s} : le fichier regroupe porte la table`, [true, false], [f.includes('// src/shared/ia-budget-pur.ts') && f.includes('"claude-opus-5-5": { entree: 4, sortie: 20'), /TARIFS/.test(f)]);
}

/* ── ⑤ AUCUN AUTRE TARIF ──────────────────────────────────────────────── */
/* Un prix au million écrit en dur (« entree: 3, sortie: 15 ») hors de la
   table, partout où la Maison compte : la table seule les porte. */
const sansLaTable = (t: string): string => {
  let s = t;
  for (const debut of ['PRIX_PAR_MILLION: Record<string, PrixDUnModele> = {', 'var PRIX_PAR_MILLION = {']) {
    for (let i = s.indexOf(debut); i >= 0; i = s.indexOf(debut)) {
      const k = s.indexOf('\n};', i);
      s = s.slice(0, i) + s.slice(k < 0 ? s.length : k + 3);
    }
  }
  return s;
};
const autres: string[] = [];
for (const f of SOURCES) {
  const t = sansLaTable(lis(f));
  for (const m of t.matchAll(/\bentree:\s*([0-9][0-9._]*)\s*,\s*sortie:\s*([0-9][0-9._]*)/g)) {
    if (Number(m[1].replace(/_/g, '')) !== 0 || Number(m[2].replace(/_/g, '')) !== 0) autres.push(`${f} : ${m[0]}`);
  }
  if (/\bTARIF_D_OPALE\b|\bcoutDOpale\b|\bconst TARIFS\b|\bvar TARIFS\b/.test(t)) autres.push(`${f} : un tarif nomme`);
}
dit('aucun prix au million hors de la table unique (le Trone, les fonctions, leurs sources)', [], autres);
const compteurs: string[] = [];
for (const f of fichiersDe('supabase/functions', /^index\.ts$/)) {
  const t = lis(f);
  if (!/(input_tokens|output_tokens)/.test(t) || !/mnd_[a-z_]*compte/.test(t)) continue;
  if (!/coutDeLUsage\(|compteurApres\(|compteDOpaleApres\(/.test(t)) compteurs.push(f);
}
dit('chaque fonction qui compte des jetons passe par la table', [], compteurs);

/* ── ⑥ OPALE : SON COMPTE, SON PLAFOND, SON FREIN ─────────────────────── */
const MOIS = '2026-12';
const usage = { input_tokens: 1000, output_tokens: 60, cache_read_input_tokens: 6000, cache_creation_input_tokens: 6000 };
const apres = compteDOpaleApres({ '2026-11': { usd: 7.9201, appels: 252 }, [MOIS]: { appels: 2, entree: 10, sortie: 1, cacheLu: 5, usd: 0.5, note: 'gardee' } }, MOIS, MODELE_D_OPALE, [usage, undefined, usage]);
dit('le compte d Opale : chaque appel compte, chaque jeton a sa colonne, au prix de la table, le reste garde', {
  '2026-11': { usd: 7.9201, appels: 252 },
  [MOIS]: { appels: 5, entree: 2010, sortie: 121, cacheLu: 12005, usd: Math.round((0.5 + 2 * coutDeLUsage(MODELE_D_OPALE, usage)) * 10_000) / 10_000, note: 'gardee', cacheEcrit: 12000 },
}, apres);
dit('le compte d Opale part d un document absent ou abime', [1, coutDeLUsage(MODELE_D_OPALE, usage)],
  (() => { const l = (compteDOpaleApres('pas un objet', MOIS, MODELE_D_OPALE, [usage]) as Record<string, { appels: number; usd: number }>)[MOIS]; return [l.appels, l.usd]; })());
dit('le plafond par defaut est celui du livre (25 $)', [25, 25], [PLAFOND_D_OPALE_PAR_DEFAUT_USD, PLAFONDS_PAR_DEFAUT.opale]);
const essais: unknown[] = [undefined, null, {}, { plafonds: {} }, { plafonds: { opale: 40 } }, { plafonds: { opale: 0 } }, { plafonds: { opale: 12.345 } },
  { plafonds: { opale: -1 } }, { plafonds: { opale: 500 } }, { plafonds: { opale: Number.NaN } }, { plafonds: { opale: '30' } }, { plafonds: { opale: 200 } }];
dit('le plafond d Opale se lit exactement comme le livre le lit', essais.map((e) => plafondsComplets(e as never).plafonds.opale), essais.map((e) => plafondDOpale(e)));
dit('au plafond pile elle se tait ; un centime dessous, elle parle ; plafond a zero, jamais', [true, false, true, false], [
  opaleAuPlafond({ compte: { [MOIS]: { usd: 25 } }, livre: undefined, mois: MOIS }).auPlafond,
  opaleAuPlafond({ compte: { [MOIS]: { usd: 24.99 } }, livre: undefined, mois: MOIS }).auPlafond,
  opaleAuPlafond({ compte: {}, livre: { plafonds: { opale: 0 } }, mois: MOIS }).auPlafond,
  opaleAuPlafond({ compte: { '2026-11': { usd: 99 } }, livre: undefined, mois: MOIS }).auPlafond,
]);
dit('le plafond regle au livre s applique', { auPlafond: false, depenseUsd: 30, plafondUsd: 40 }, opaleAuPlafond({ compte: { [MOIS]: { usd: 30 } }, livre: { plafonds: { opale: 40 } }, mois: MOIS }));
dit('un compte abime vaut zero', [0, 0], [opaleAuPlafond({ compte: { [MOIS]: { usd: 'x' } }, livre: undefined, mois: MOIS }).depenseUsd, opaleAuPlafond({ compte: null, livre: undefined, mois: MOIS }).depenseUsd]);
dit('le frein : 12 par defaut, ramene de 2 a 40, entier', [12, 12, 2, 40, 7, 12], [
  freinDOpale(undefined), freinDOpale({ qui: 'opale' }), freinDOpale({ parHeure: 0 }), freinDOpale({ parHeure: 99 }), freinDOpale({ parHeure: 6.6 }), freinDOpale({ parHeure: '5' }),
]);
dit('le frein tient a son nombre pile', [false, true, true], [opaleFreinee(11, MESSAGES_D_OPALE_PAR_HEURE_PAR_DEFAUT), opaleFreinee(12, 12), opaleFreinee(13, 12)]);
const mot = motDuPlafondDOpale({ plafondUsd: 25, depenseUsd: 25.0312, mois: MOIS, automate: 'ouvert' });
const motEssai = motDuPlafondDOpale({ plafondUsd: 0, depenseUsd: 0, mois: '2027-01', automate: 'essai' });
dit('le mot a la direction : le titre, la depense, le plafond, le mois, qui repond', [
  'Opale a atteint son plafond du mois',
  '25 $ sur 25 $ en décembre 2026 : jusqu’au 1er, l’automate en réserve répond à sa place. Le plafond se relève dans Les assistants.',
  '0,00 $ sur 0,00 $ en janvier 2027 : jusqu’au 1er, elle se tait, et l’automate en réserve est en essai : l’équipe répond à la main. Le plafond se relève dans Les assistants.',
], [mot.titre, mot.corps, motEssai.corps]);
dit('... sans point d exclamation ni emoji', false, /[!\p{Extended_Pictographic}]/u.test(`${mot.titre}${mot.corps}${motEssai.corps}`));

/* ── ⑦ OPALE AU LIVRE DES CRÉDITS ─────────────────────────────────────── */
dit('le compte d Opale est au livre, rendu a Opale', [CLE_DU_COMPTE_D_OPALE, 'opale'],
  (() => { const c = COMPTEURS_DU_LIVRE.find((x) => x.cle === CLE_DU_COMPTE_D_OPALE); return [c?.cle, c?.professionnel]; })());
const livre = livreDuMois({ mnd_opale_compte: { [MOIS]: { usd: 20, appels: 300 }, '2026-11': { usd: 7.92, appels: 252 } } }, MOIS);
dit('le livre du mois : sa ligne, en dollars et en appels, comme Perle ; proche a 80 %', [20, 300, 25, 'proche'],
  (() => { const l = livre.lignes.find((x) => x.id === 'opale'); return [l?.usd, l?.appels, l?.plafond, l?.alerte]; })());
dit('l agent des rendez-vous (chantier rendez-vous) est rendu a Perle', 'perle', CHANTIER_VERS_PROFESSIONNEL['rendez-vous']);
const ecran = lis('src/apps/trone/routes/pilotage/Assistants.tsx');
dit('l ecran du livre ne dit plus qu Opale tourne dans l abonnement, et dit sa coupure', [false, true],
  [ecran.includes('Opale et Onyx tournent dans l’abonnement'), ecran.includes('son plafond est une vraie coupure')]);

/* ── ⑧ WHATSAPP-AUTOMATE : LE CÂBLAGE ─────────────────────────────────── */
const au = lis('supabase/functions/whatsapp-automate/index.ts');
const fonction = (src: string, debut: string): string => { const i = src.indexOf(debut); if (i < 0) return ''; const k = src.indexOf('\n}\n', i); return src.slice(i, k < 0 ? undefined : k + 2); };
dit('le SDK est epingle a la version qu il resolvait (1.14.0), une seule fois', [1, 0],
  [au.split("import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0';").length - 1, au.split("from 'npm:@anthropic-ai/sdk';").length - 1]);
dit('le tour lit le compte d Opale avec ses reglages', true, /const DOCUMENTS_DU_TOUR = \[[^\]]*'mnd_opale_compte'\]/.test(au));
const servir = fonction(au, 'async function servirLeNumero(');
dit('le retrait se juge avant le tour d Opale, apres qui elle sert', [true, true, true], [
  servir.includes('const retrait = await opaleSeRetire(sb, o.numero, docs);'),
  servir.indexOf('const retrait = await opaleSeRetire') > servir.indexOf('if (!opaleSert(') && servir.indexOf('const retrait = await opaleSeRetire') < servir.indexOf('await unTourDOpale('),
  servir.includes('for (let essai = 0; !retrait && essai < 2; essai += 1) {'),
]);
dit('retiree, Opale laisse le tour a l automate en reserve (plus bas, son interrupteur)', true,
  /if \(!retrait\) \{\n\s+dis\('opale · le fil a bouge deux fois[^\n]*\n\s+return \{ pris: false \};\n\s+\}\n\s+dis\('opale · l automate en reserve prend le tour'/.test(servir) && servir.indexOf("dis('opale · l automate en reserve prend le tour'") < servir.indexOf('if (!numeroServi(reglage, o.numero, o.tiroir)) {'));
const retire = fonction(au, 'async function opaleSeRetire(');
dit('le retrait : le plafond du mois (le livre), puis le frein du numero dans l heure', [true, true, true, true], [
  retire.includes("opaleAuPlafond({ compte: docs.get(CLE_DU_COMPTE_D_OPALE), livre: docs.get('mnd_settings')?.livreDesCredits, mois })"),
  retire.includes("if (p.auPlafond) {") && retire.includes('await laDirectionLeSaitUneFois(sb, docs, mois, p);') && retire.includes("return 'plafond';"),
  retire.includes("const frein = freinDOpale(docs.get(CLE_D_OPALE));") && retire.includes(".eq('data->>numero', numero).eq('data->>parQui', OPALE).gte('data->>quand', new Date(ms - HEURE_DU_FREIN_MS).toISOString());"),
  retire.includes("if (opaleFreinee(count ?? 0, frein)) {") && retire.includes("return 'frein';"),
]);
const direction = fonction(au, 'async function laDirectionLeSaitUneFois(');
dit('la direction le sait une fois : une ecriture a condition, puis push-notify en mode direction', [true, true, true, true], [
  direction.includes(".upsert({ key: CLE_DU_PLAFOND_D_OPALE, data: { mois: '' }, updated_at: le }, { onConflict: 'key', ignoreDuplicates: true });"),
  direction.includes(".eq('key', CLE_DU_PLAFOND_D_OPALE).neq('data->>mois', mois).select('key');") && direction.includes('if (error || !Array.isArray(data) || data.length === 0) return;'),
  direction.includes('/functions/v1/push-notify') && direction.includes("body: JSON.stringify({ mode: 'direction', title: mot.titre, body: mot.corps, url: ADRESSE_DU_PLAFOND_D_OPALE }),"),
  direction.indexOf('.neq(') < direction.indexOf('/functions/v1/push-notify'),
]);
dit('au plafond, Claude ne relance ni ne reprend', [true, true], [
  /const auPlafond = opaleAuPlafond\([^\n]*\)\.auPlafond;\n\s+for \(const l of \(data \?\? \[\]\) as Ligne\[\]\) \{\n\s+if \(auPlafond \|\| relancees >= RELANCES_PAR_PASSAGE\) break;/.test(fonction(au, 'async function lesRelancesDOpale(')),
  /if \(opaleAuPlafond\([^\n]*\)\.auPlafond\) \{\n\s+return \{ repris: false, raison: 'plafond' \};/.test(fonction(au, 'async function reprendAvecOpale(')),
]);
dit('son compte passe par la table unique', [true, false], [
  fonction(au, 'async function compteDOpale(').includes('compteDOpaleApres(tout, mois, MODELE_D_OPALE, usages)'), /\bcoutDOpale\b|\bTARIF_D_OPALE\b/.test(au),
]);
const tour = fonction(au, 'async function unTourDOpale(');
dit('le cache : la consigne, puis le catalogue de la Maison, chacun derriere son repere ; le tour en cache automatique', [true, true, true], [
  tour.includes('const maisonDuTour = maisonDOpale({ catalogue });'),
  tour.includes("{ type: 'text', text: consigneDOpale(), cache_control: { type: 'ephemeral' } },\n            { type: 'text', text: maisonDuTour, cache_control: { type: 'ephemeral' } },"),
  tour.includes("tools: OUTILS_D_OPALE, messages,\n          cache_control: { type: 'ephemeral' },"),
]);
const ctxBase: ContexteDOpale = {
  maintenantMs: Date.parse('2026-12-01T10:00:00Z'), aujourdhui: '2026-12-01', heureDuJour: '11 h', reouverture: null, heures: [], fiches: [], rdvs: [],
  connaitLeLieu: true, adresse: 'x', liens: { catalogue: 'https://exemple.invalid/reserver/', creation: 'c', reparation: 'r' }, paiements: [], offres: [],
  catalogue: ['sv-a · Lavage · 30 min · 8 000 F', 'sv-b · Racines · 1 h 30 · 20 000 F'], fil: [], nouveaux: [], nomDe: (id) => id,
};
const maison1 = maisonDOpale(ctxBase);
const maison2 = maisonDOpale({ ...ctxBase, maintenantMs: ctxBase.maintenantMs + 86_400_000, aujourdhui: '2026-12-02', fiches: [{ id: 'cl-x', appel: 'Mme X', prenom: 'X', civiliteConnue: true, parPhone: true }] } as ContexteDOpale);
dit('le catalogue de la Maison : le meme octet pour octet d une cliente et d un jour a l autre, sans heure ni fiche', [true, true, false, false],
  [maison1 === maison2, maison1.includes('sv-b · Racines · 1 h 30 · 20 000 F'), /cl-x|2026|Aujourd/.test(maison1), maison1.includes(ctxBase.heureDuJour)]);
dit('le contexte d une cliente ne repete plus le catalogue', [false, false], [contexteDOpale(ctxBase).includes('LE CATALOGUE'), contexteDOpale(ctxBase).includes('sv-a · Lavage')]);
/* La version du lot A8 est 2026-12-01-b ; un lot suivant (« Le chemin du règlement », 2026-12-02-a) la remplace
   sans rien retirer d'A8 : la version doit seulement ne pas être antérieure. */
const versionAu = /const VERSION = '(\d{4}-\d{2}-\d{2}-[a-z]) /.exec(au)?.[1] ?? '';
dit('la version dit le prix de l IA, ou un lot plus récent', true, versionAu >= '2026-12-01-b');

/* ── ⑨ IA-MAISON ET LE TRÔNE ──────────────────────────────────────────── */
const ia = lis('supabase/functions/ia-maison/index.ts');
dit('ia-maison : chaque reponse a son prix, cache compris, et le compteur prend ce cout', [true, true, false], [
  ia.includes('const coutDesJetons = Math.round(comptes.reduce((s, u) => s + coutDeLUsage(modele, u), 0) * 10_000) / 10_000;'),
  ia.includes('documentApres(await o.base.compteur(), mois, d.chantier, modele, entree, sortie, coutDesJetons)'),
  ia.includes('coutDeLAppel(modele, entree, sortie) + recherches'),
]);
const param = lis('src/apps/trone/routes/systeme/Parametres.tsx');
dit('Parametres : le plafond et la depense au prix reel, le frein reglable par la direction, le reglage garde le frein', [true, true, true, true], [
  param.includes('const auPlafond = opaleAuPlafond({ compte, livre: reglages.livreDesCredits, mois });'),
  param.includes('const frein = freinDOpale(brut);') && param.includes("disabled={!estDirection}\n          aria-label=\"Messages d’Opale par numéro et par heure\""),
  param.includes('opaleStore.set({ ...(brut ?? {}), qui });') && !param.includes('opaleStore.set({ qui });'),
  param.includes('opaleStore.set({ ...(brut ?? {}), qui: r.qui, parHeure: freinDOpale({ parHeure: n }) });'),
]);
dit('Conversations : rendue a Opale au plafond, le Trone dit que l automate repondra', true,
  lis('src/apps/trone/routes/clients/ComposeurWhatsApp.tsx').includes("else if (r.raison === 'plafond') toast('Opale a atteint son plafond du mois"));

console.log(ko === 0 ? `\n${n} epreuves : le prix de l IA tient.` : `\n${ko} ECHEC sur ${n}.`);
process.exit(ko ? 1 : 0);
