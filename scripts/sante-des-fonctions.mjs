/* LE CONTRÔLE DE SANTÉ D'UNE FONCTION EDGE, LU DANS SA SOURCE — 25 décembre 2026.

   `mise-en-ligne.mjs` ne fait un GET sur une fonction qu'après s'être assuré,
   dans sa source, que ce GET est un contrôle de santé qui dit sa version :
   ailleurs, une fonction sans garde de méthode pourrait faire son travail (une
   sauvegarde, une tournée d'envois) sur un simple GET.

   Jusqu'au 25 décembre, le détecteur cherchait le mot « version » dans les
   1 500 signes qui suivent `method === 'GET'`. Il ne voyait donc pas les
   fonctions dont l'aide `json()` pose la version sur CHAQUE réponse
   (`JSON.stringify({ version: VERSION, ...obj })`) : regler-la-seance,
   terminer-et-regler, tpe-de-poche, devis-en-direct, boutique, visio-salle
   étaient dites « pas de contrôle de santé » alors que leur GET répond bien
   `{ version: … }`. La preuve se faisait à la main, et un retard de version
   passait inaperçu. Désormais ces fonctions sont reconnues aussi, à une
   condition qui garde le garde-fou : leur branche GET doit RENDRE TOUT DE
   SUITE (`return json(…)`, `return sante(…)`, `return rend(…)`,
   `return new Response(…)`), sans rien faire avant.

   Ce module ne lit que du texte : le banc `verifie-la-sante-des-fonctions`
   le passe sur toutes les fonctions du dépôt et sur des sources de synthèse. */

export const laVersion = (source) => source.match(/(?:const|var|let)\s+VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];

const BRANCHE_GET = /method\s*===\s*['"]GET['"]/;

/* L'aide de réponse pose-t-elle la version sur toute réponse ? */
export const lAideDitLaVersion = (source) => /JSON\.stringify\(\{\s*version:\s*VERSION\b/.test(source);

/* La branche GET rend-elle tout de suite, sans travailler avant ? */
export const leGetRendToutDeSuite = (source) =>
  /method\s*===\s*['"]GET['"]\)\s*(?:\{\s*)?return\s+(?:json|sante|rend|new\s+Response)\b/.test(source);

export function aUnControleDeSante(source) {
  const i = source.search(BRANCHE_GET);
  if (i < 0) return false;
  if (/version/.test(source.slice(i, i + 1500))) return true;
  return lAideDitLaVersion(source) && leGetRendToutDeSuite(source);
}

/* Pourquoi le détecteur a dit oui ou non, pour le banc et pour `etat`. */
export function laSanteDite(source) {
  const i = source.search(BRANCHE_GET);
  if (i < 0) return 'pas de branche GET';
  if (/version/.test(source.slice(i, i + 1500))) return 'la version est dite dans la branche GET';
  if (lAideDitLaVersion(source) && leGetRendToutDeSuite(source)) return 'l’aide json() pose la version, le GET rend tout de suite';
  if (lAideDitLaVersion(source)) return 'l’aide json() pose la version, mais le GET travaille avant de rendre';
  return 'la branche GET ne dit pas de version';
}
