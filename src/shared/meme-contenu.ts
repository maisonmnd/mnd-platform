/* DEUX VALEURS DISENT-ELLES LA MÊME CHOSE ? — 2 octobre 2026.

   LA PANNE. Le panneau « Cet appareil » a montré 289 fiches réécrites par
   minute sur un seul poste, pastille « Synchronisation… · clients » sans fin,
   barre de navigation qui rame depuis trois jours. Personne ne se battait :
   le poste se répondait à lui-même.

   La base range les champs d'un objet à SA façon (du nom le plus court au
   plus long, puis par ordre des lettres). Le Trône écrit `{ filleules, echos,
   venues, rang }` ; la base rend `{ rang, echos, venues, filleules }`. Mêmes
   valeurs, autre ordre. Or les automatismes comparaient par
   `JSON.stringify`, qui suit l'ordre des champs : le résumé recalculé ne
   ressemblait jamais à celui revenu du serveur, donc ils réécrivaient la
   fiche, qui revenait rangée autrement, donc ils la réécrivaient.

   LA RÈGLE : un contenu se compare dans UN ordre, toujours le même, qui ne
   doit rien à celui dans lequel il a été écrit ni à celui dans lequel il
   revient. Les listes gardent leur ordre, lui porte un sens. Un champ absent
   et un champ `undefined` se valent, comme pour JSON. Pur, éprouvé par
   `verifie-le-meme-contenu`. */

/** Le texte d'un contenu, champs rangés. Deux contenus égaux rendent le même. */
export function contenuCanonique(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : contenuCanonique(x))).join(',')}]`;
  const o = v as Record<string, unknown>;
  const cles = Object.keys(o).filter((k) => o[k] !== undefined && typeof o[k] !== 'function').sort();
  return `{${cles.map((k) => `${JSON.stringify(k)}:${contenuCanonique(o[k])}`).join(',')}}`;
}

/** Vrai quand les deux valeurs portent le même contenu, quel que soit l'ordre de leurs champs. */
export function memeContenu(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  return contenuCanonique(a) === contenuCanonique(b);
}

/* ══ DEUX TEXTES, LE MÊME CONTENU — 26 novembre 2026 (audit du Trône, A3,
   « arrêter les écritures qui ne changent rien ») ═══════════════════════
   La synchronisation garde chaque ligne en TEXTE (`JSON.stringify`) et
   jugeait « changée » toute ligne dont le texte différait. Une ligne
   reconstruite avec ses champs dans un autre ordre partait donc au serveur,
   entrait dans la file comme un geste daté de maintenant, et s'inscrivait
   au journal en « modifié » sans aucun champ : 164 890 lignes du 28
   septembre au 1er octobre.

   Deux textes égaux : le même contenu, sans rien relire (le cas courant).
   Deux textes différents : on ne les relit que pour les comparer rangés.
   Un texte absent n'égale qu'un texte absent ; un texte illisible n'égale
   rien (dans le doute, la ligne part). */
export function memeTexte(a: string | undefined, b: string | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  try {
    return contenuCanonique(JSON.parse(a)) === contenuCanonique(JSON.parse(b));
  } catch {
    return false;
  }
}
