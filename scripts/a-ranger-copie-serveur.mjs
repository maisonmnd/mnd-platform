/* LA COPIE DE « À RANGER CE SOIR » DANS LA FONCTION a-ranger — 17 décembre
   2026 (Portes du paiement, vague D). Une fonction Edge se colle seule et
   n'importe rien de `src/` : elle porte une COPIE de la règle, entre ses
   repères « ⟨a-ranger⟩ ». Ce script la réécrit depuis son original ; le banc
   verifie-a-ranger la compare, caractère pour caractère. Même montage que
   collecte-copie-serveur.mjs.

     node scripts/a-ranger-copie-serveur.mjs            réécrit la copie
     node scripts/a-ranger-copie-serveur.mjs --verifie  dit seulement si elle est à jour */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const COPIES = [
  { bloc: 'a-ranger', source: 'src/shared/a-ranger-pur.ts', cibles: ['supabase/functions/a-ranger/index.ts'] },
];

const lf = (s) => s.replace(/\r\n/g, '\n');
const ouvre = (nom) => `/* ⟨${nom}⟩ */\n`;
const ferme = (nom) => `\n/* ⟨/${nom}⟩ */`;

/** Le texte d'un bloc entre ses repères, ou null. */
export function entre(src, nom) {
  const i = src.indexOf(ouvre(nom));
  const k = src.indexOf(ferme(nom), i);
  return i < 0 || k < 0 ? null : src.slice(i + ouvre(nom).length, k);
}

/** Les écarts entre les copies et leurs originaux (une ligne par écart). */
export function ecartsDesCopies(r = racine) {
  const ecarts = [];
  for (const c of COPIES) {
    const original = entre(lf(readFileSync(path.join(r, c.source), 'utf8')), c.bloc);
    if (original === null) { ecarts.push(`${c.source} : l original de ⟨${c.bloc}⟩ est introuvable`); continue; }
    for (const cible of c.cibles) {
      let texte = '';
      try { texte = lf(readFileSync(path.join(r, cible), 'utf8')); } catch { ecarts.push(`${cible} : fichier absent`); continue; }
      const copie = entre(texte, c.bloc);
      if (copie === null) ecarts.push(`${cible} : les reperes de ⟨${c.bloc}⟩ manquent`);
      else if (copie !== original) ecarts.push(`${cible} : ⟨${c.bloc}⟩ differe de ${c.source}`);
    }
  }
  return ecarts;
}

if (process.argv[1] && path.basename(process.argv[1]) === 'a-ranger-copie-serveur.mjs') {
  if (process.argv.includes('--verifie')) {
    const ecarts = ecartsDesCopies();
    console.log(ecarts.length ? ecarts.join('\n') : 'Les copies sont a jour.');
    process.exit(ecarts.length ? 1 : 0);
  }
  for (const c of COPIES) {
    const original = entre(lf(readFileSync(path.join(racine, c.source), 'utf8')), c.bloc);
    if (original === null) throw new Error(`${c.source} : l'original de ⟨${c.bloc}⟩ est introuvable`);
    for (const cible of c.cibles) {
      const chemin = path.join(racine, cible);
      const brut = readFileSync(chemin, 'utf8');
      const texte = lf(brut);
      const i = texte.indexOf(ouvre(c.bloc));
      const k = texte.indexOf(ferme(c.bloc), i);
      if (i < 0 || k < 0) throw new Error(`${cible} : les repères de ⟨${c.bloc}⟩ manquent`);
      const neuf = `${texte.slice(0, i + ouvre(c.bloc).length)}${original}${texte.slice(k)}`;
      if (neuf === texte) { console.log(`${cible} : ⟨${c.bloc}⟩ deja a jour`); continue; }
      writeFileSync(chemin, brut.includes('\r\n') ? neuf.replace(/\n/g, '\r\n') : neuf);
      console.log(`${cible} : ⟨${c.bloc}⟩ reecrit`);
    }
  }
}
