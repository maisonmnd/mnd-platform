import type { CSSProperties } from 'react';

/* LES STYLES DE RUBIS, DE LA CHAÎNE À L'OBJET.

   Le moteur (shared/rubis-vue-pur.ts) rend ses styles comme la maquette les a
   écrits : en chaînes, « display:flex;gap:8px ». React les veut en objet.
   `st` fait le passage, sans rien interpréter : mêmes propriétés, mêmes
   valeurs, même ordre. L'ordre compte : « font:inherit;font-size:15px » ne
   dit pas la même chose à l'envers. */

const CACHE = new Map<string, CSSProperties>();
const VIDE: CSSProperties = Object.freeze({});
/* Les chaînes du moteur sont en nombre fini, à quelques hauteurs de barre près :
   le cache se vide de lui-même s'il enfle. */
const PLAFOND = 5000;

/* LES LETTRES FON. La maquette nommait « EB Garamond » dans ses piles de
   polices, pour ɔ, ɖ et ɛ que ni Cormorant ni Jost ne portent. Le Trône sert
   ces lettres sous le nom « MND Fon » (ds/tokens/fonts.css). Le moteur garde
   les chaînes de la maquette, à la lettre : le nom se change ici, au passage. */
const POLICE_FON_DE_LA_MAQUETTE = /(['"]?)EB Garamond\1/g;
const POLICE_FON = "'MND Fon'";

/** « font-size » devient « fontSize », « -webkit-x » « WebkitX », « -ms-x » « msX ».
    Une propriété personnalisée (« --x ») reste telle quelle. */
function nomReact(nom: string): string {
  if (nom.startsWith('--')) return nom;
  return nom.toLowerCase().replace(/^-ms-/, 'ms-').replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

/** Les déclarations d'une chaîne, dans l'ordre. Un « ; » ou un « : » pris dans
    des parenthèses ou des guillemets (url(data:…), une pile de polices) ne coupe pas. */
function declarations(chaine: string): [string, string][] {
  const liste: [string, string][] = [];
  let nom = '';
  let valeur = '';
  let dansLeNom = true;
  let parentheses = 0;
  let guillemet = '';
  const range = () => {
    const n = nom.trim();
    const v = valeur.trim();
    if (n && v && !dansLeNom) liste.push([n, v]);
    nom = '';
    valeur = '';
    dansLeNom = true;
  };
  for (let i = 0; i < chaine.length; i++) {
    const c = chaine[i];
    let garde = c;
    if (guillemet) {
      if (c === '\\' && i + 1 < chaine.length) { garde = c + chaine[i + 1]; i++; }
      else if (c === guillemet) guillemet = '';
    } else if (c === '"' || c === "'") guillemet = c;
    else if (c === '(') parentheses++;
    else if (c === ')') { if (parentheses > 0) parentheses--; }
    else if (parentheses === 0 && c === ';') { range(); continue; }
    else if (parentheses === 0 && c === ':' && dansLeNom) { dansLeNom = false; continue; }
    if (dansLeNom) nom += garde; else valeur += garde;
  }
  range();
  return liste;
}

/** Une chaîne de style (« a-b:c;d:e ») en objet React ({ aB: 'c', d: 'e' }).
    Une chaîne vide ou absente rend un objet vide. Le résultat est gardé :
    la même chaîne rend le même objet, d'un rendu à l'autre. */
export function st(chaine?: string | null): CSSProperties {
  if (typeof chaine !== 'string' || chaine === '') return VIDE;
  const connu = CACHE.get(chaine);
  if (connu) return connu;
  const objet: Record<string, string> = {};
  for (const [nom, valeur] of declarations(chaine)) {
    const cle = nomReact(nom);
    /* Écrite deux fois, une propriété prend la place de la dernière : c'est
       elle qui l'emporte, là où elle est écrite. */
    delete objet[cle];
    objet[cle] = cle === 'fontFamily' || cle === 'font' ? valeur.replace(POLICE_FON_DE_LA_MAQUETTE, POLICE_FON) : valeur;
  }
  const style = Object.freeze(objet) as CSSProperties;
  if (CACHE.size >= PLAFOND) CACHE.clear();
  CACHE.set(chaine, style);
  return style;
}
