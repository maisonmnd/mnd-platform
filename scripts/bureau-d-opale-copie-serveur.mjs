/* LA COPIE DU BUREAU D'OPALE DANS LA FONCTION cloture-du-jour — 25 décembre 2026.
   Une fonction Edge se colle seule et n'importe rien de `src/` : elle porte
   une COPIE de la règle du bureau (src/shared/bureau-d-opale-pur.ts), entre
   ses repères « ⟨bureau-d-opale⟩ », à la suite du bloc ⟨cloture-du-jour⟩
   dont elle dépend. Ce script réécrit la copie depuis l'original ; le banc
   verifie-le-bureau-d-opale la compare, caractère pour caractère. Le petit
   bloc ⟨bouton-du-bureau⟩ du webhook (la lecture du bouton de l'équipe) se
   réécrit aussi, depuis le même original.

     node scripts/bureau-d-opale-copie-serveur.mjs            réécrit les copies
     node scripts/bureau-d-opale-copie-serveur.mjs --verifie  dit seulement si elles sont à jour */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'src/shared/bureau-d-opale-pur.ts';
const FONCTION = 'supabase/functions/cloture-du-jour/index.ts';
const WEBHOOK = 'supabase/functions/whatsapp-webhook/index.ts';

const lf = (s) => s.replace(/\r\n/g, '\n');
const lis = (rel) => readFileSync(path.join(racine, rel), 'utf8');
const entre = (src, nom) => {
  const ouvre = `/* ⟨${nom}⟩ */\n`;
  const i = src.indexOf(ouvre);
  const k = src.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
  return i < 0 || k < 0 ? null : src.slice(i + ouvre.length, k);
};

/** Le bloc ⟨bouton-du-bureau⟩ du webhook : les lignes du bouton, extraites de l'original (du préfixe à `lisLeBoutonDuBureau`). */
export function blocDuBouton(original) {
  const debut = original.indexOf('export const PREFIXE_DU_BOUTON_DU_BUREAU');
  const finMarque = '\n}\n';
  const fin = original.indexOf(finMarque, original.indexOf('export function lisLeBoutonDuBureau', debut));
  if (debut < 0 || fin < 0) throw new Error('le bouton du bureau est introuvable dans l’original');
  return original.slice(debut, fin + finMarque.length - 1);
}

export const COPIES = [
  { bloc: 'bureau-d-opale', cible: FONCTION, texte: (original) => original },
  { bloc: 'bouton-du-bureau', cible: WEBHOOK, texte: (original) => blocDuBouton(original) },
];

export function copiesAJour({ ecris }) {
  const original = entre(lf(lis(SOURCE)), 'bureau-d-opale');
  if (!original) throw new Error(`${SOURCE} : bloc ⟨bureau-d-opale⟩ introuvable`);
  const verdicts = [];
  for (const c of COPIES) {
    const brut = lis(c.cible);
    const crlf = brut.includes('\r\n');
    const texte = lf(brut);
    const copie = entre(texte, c.bloc);
    if (copie === null) { verdicts.push({ ...c, etat: 'absent' }); continue; }
    const attendu = c.texte(original);
    if (copie === attendu) { verdicts.push({ ...c, etat: 'à jour' }); continue; }
    if (ecris) {
      const neuf = texte.replace(`/* ⟨${c.bloc}⟩ */\n${copie}\n/* ⟨/${c.bloc}⟩ */`, `/* ⟨${c.bloc}⟩ */\n${attendu}\n/* ⟨/${c.bloc}⟩ */`);
      writeFileSync(path.join(racine, c.cible), crlf ? neuf.replace(/\n/g, '\r\n') : neuf);
      verdicts.push({ ...c, etat: 'réécrit' });
    } else verdicts.push({ ...c, etat: 'en retard' });
  }
  return verdicts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const verifie = process.argv.includes('--verifie');
  const verdicts = copiesAJour({ ecris: !verifie });
  for (const v of verdicts) console.log(`${v.etat.padEnd(10)} ⟨${v.bloc}⟩ dans ${v.cible}`);
  if (verdicts.some((v) => v.etat === 'absent' || v.etat === 'en retard')) process.exit(1);
}
