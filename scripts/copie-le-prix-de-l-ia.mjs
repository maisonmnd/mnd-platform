/* LES COPIES DU PRIX DE L'IA — 1er décembre 2026 (audit du Trône, A8).

   Une seule table des prix de Claude pour toute la Maison :
   src/shared/ia-budget-pur.ts. Une fonction Edge n'importe rien du dépôt :
   le module se recopie ENTIER entre ses repères (« DÉBUT DE LA COPIE » /
   « FIN DE LA COPIE », le mécanisme de copie-dans-le-centre.mjs) dans
   centre-de-commande, ia-maison et whatsapp-automate, et sans ses `export`
   dans diagnostic-locks (sa forme depuis le 19 octobre 2026). Le plafond et
   le frein d'Opale (src/shared/opale-plafond-pur.ts) se recopient entre
   leurs repères ⟨opale-plafond⟩ dans whatsapp-automate. Les fonctions
   regroupées par esbuild (reception-wa, tri-des-messages, variantes-wa,
   dictee-au-propre) importent la table : leurs scripts *-serveur.mjs les
   refont.

   node scripts/copie-le-prix-de-l-ia.mjs            refait les copies
   node scripts/copie-le-prix-de-l-ia.mjs --verifie  dit seulement si tout est à jour (code 1 sinon)

   `verifie-le-prix-de-l-ia` appelle `copiesDuPrix` et crie si une copie a
   pris du retard. */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copiesAJour, corpsCopiable } from './copie-dans-le-centre.mjs';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TABLE = 'src/shared/ia-budget-pur.ts';
export const PLAFOND_D_OPALE = 'src/shared/opale-plafond-pur.ts';
/** Les fonctions qui portent la table entière, avec ses `export`. */
export const COPIES_ENTIERES = [
  'supabase/functions/centre-de-commande/index.ts',
  'supabase/functions/ia-maison/index.ts',
  'supabase/functions/whatsapp-automate/index.ts',
];
/** Celle qui la porte sans ses `export`. */
export const COPIE_SANS_EXPORT = 'supabase/functions/diagnostic-locks/index.ts';
export const AUTOMATE = 'supabase/functions/whatsapp-automate/index.ts';

const DEBUT = (f) => `// ── DÉBUT DE LA COPIE : ${f} ──`;
const FIN = '// ── FIN DE LA COPIE ──';
const net = (t) => t.replace(/\r\n/g, '\n');

/** Le bloc ⟨nom⟩ d'un texte, repères exclus, ou null. */
export function bloc(texte, nom) {
  const t = net(texte);
  const ouvre = `/* ⟨${nom}⟩ */\n`;
  const i = t.indexOf(ouvre);
  const k = t.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
  return i < 0 || k < 0 ? null : t.slice(i + ouvre.length, k);
}

/** La copie sans `export` d'un module : ce que diagnostic-locks porte. */
export const sansExport = (source) => net(source).replace(/^export /gm, '').trim();

/** Chaque fonction, telle qu'elle doit être, et ce qui avait pris du retard. */
export function copiesDuPrix(lis = (p) => readFileSync(path.join(racine, p), 'utf8')) {
  const fichiers = {};
  const ecarts = [];
  for (const f of COPIES_ENTIERES) {
    const avant = net(lis(f));
    if (!avant.includes(DEBUT(TABLE))) { ecarts.push(`${f} : la table n y est pas recopiee`); fichiers[f] = avant; continue; }
    const { texte, ecarts: e } = copiesAJour(avant, lis);
    for (const x of e) ecarts.push(`${f} : ${x}`);
    fichiers[f] = texte.endsWith('\n') ? texte : `${texte}\n`;
  }
  {
    const f = COPIE_SANS_EXPORT;
    const avant = net(lis(f));
    const i = avant.indexOf(DEBUT(TABLE));
    const k = avant.indexOf(FIN, i);
    if (i < 0 || k < 0) { ecarts.push(`${f} : la table n y est pas recopiee`); fichiers[f] = avant; }
    else {
      const voulu = sansExport(lis(TABLE));
      const present = avant.slice(i + DEBUT(TABLE).length, k).trim();
      if (present !== voulu) ecarts.push(`${f} : ${TABLE}`);
      fichiers[f] = `${avant.slice(0, i)}${DEBUT(TABLE)}\n${voulu}\n${avant.slice(k)}`;
    }
  }
  {
    const f = AUTOMATE;
    const avant = fichiers[f] ?? net(lis(f));
    const voulu = bloc(lis(PLAFOND_D_OPALE), 'opale-plafond');
    const present = bloc(avant, 'opale-plafond');
    if (voulu === null) ecarts.push(`${PLAFOND_D_OPALE} : ses reperes manquent`);
    else if (present === null) ecarts.push(`${f} : le bloc opale-plafond n y est pas`);
    else if (present !== voulu) {
      ecarts.push(`${f} : opale-plafond`);
      const ouvre = '/* ⟨opale-plafond⟩ */';
      const i = avant.indexOf(`${ouvre}\n`);
      const k = avant.indexOf('\n/* ⟨/opale-plafond⟩ */', i);
      fichiers[f] = `${avant.slice(0, i)}${ouvre}\n${voulu}${avant.slice(k)}`;
    }
  }
  return { fichiers, ecarts };
}

export { corpsCopiable };

/* Lancé lui-même seulement : un banc qui l'empaquette (esbuild) ne le fait
   pas tourner. */
if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/copie-le-prix-de-l-ia.mjs')) {
  const { fichiers, ecarts } = copiesDuPrix();
  if (process.argv.includes('--verifie')) {
    console.log(ecarts.length ? `A REFAIRE : ${ecarts.join(' ; ')}` : 'Les copies du prix de l IA sont a jour.');
    process.exit(ecarts.length ? 1 : 0);
  }
  for (const [f, texte] of Object.entries(fichiers)) {
    const avant = net(readFileSync(path.join(racine, f), 'utf8'));
    if (avant !== texte) writeFileSync(path.join(racine, f), texte);
  }
  console.log(ecarts.length ? `Copies refaites : ${ecarts.join(' ; ')}` : 'Les copies etaient deja a jour.');
}
