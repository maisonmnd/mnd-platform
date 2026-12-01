/* LA COPIE SERVEUR DE LA GAMME AU BON MOMENT — 1er décembre 2026 (audit B7).

   Une fonction Edge ne lit rien du dépôt : `regler-la-seance` porte donc,
   entre ses repères, le bloc ⟨la-gamme-au-bon-moment⟩ de
   src/shared/la-gamme-au-bon-moment-pur.ts, recopié tel quel.

   `node scripts/la-gamme-au-bon-moment-copie-serveur.mjs` le (re)pose, à la
   place du repère `@@BLOC:…@@` ou du bloc déjà là.
   `scripts/verifie-la-gamme-au-bon-moment.mjs` vérifie qu'il est identique,
   caractère pour caractère. */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { blocDe } from './la-gamme-copie-serveur.mjs';

const racine = path.resolve(import.meta.dirname, '..');
export const CIBLES_DU_BON_MOMENT = ['supabase/functions/regler-la-seance/index.ts'];
export const SOURCE_DU_BON_MOMENT = 'src/shared/la-gamme-au-bon-moment-pur.ts';
export const NOM_DU_BLOC_DU_BON_MOMENT = 'la-gamme-au-bon-moment';

const lis = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const original = blocDe(lis(SOURCE_DU_BON_MOMENT), NOM_DU_BLOC_DU_BON_MOMENT);
  if (!original) throw new Error(`${SOURCE_DU_BON_MOMENT} ne porte pas le bloc ⟨${NOM_DU_BLOC_DU_BON_MOMENT}⟩`);
  for (const cible of CIBLES_DU_BON_MOMENT) {
    const brut = readFileSync(path.join(racine, cible), 'utf8');
    const enCrlf = brut.includes('\r\n');
    let texte = brut.replace(/\r\n/g, '\n');
    const repere = `/* @@BLOC:${NOM_DU_BLOC_DU_BON_MOMENT}:${SOURCE_DU_BON_MOMENT}@@ */`;
    if (texte.includes(repere)) texte = texte.replace(repere, () => original);
    else {
      const deja = blocDe(texte, NOM_DU_BLOC_DU_BON_MOMENT);
      if (!deja) throw new Error(`${cible} n'a ni le repère ni le bloc ⟨${NOM_DU_BLOC_DU_BON_MOMENT}⟩`);
      texte = texte.replace(deja, () => original);
    }
    writeFileSync(path.join(racine, cible), enCrlf ? texte.replace(/\n/g, '\r\n') : texte);
    console.log(`posé : ⟨${NOM_DU_BLOC_DU_BON_MOMENT}⟩ dans ${cible}`);
  }
}
