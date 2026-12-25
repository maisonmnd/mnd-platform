import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { aUnControleDeSante, laSanteDite, laVersion, lAideDitLaVersion, leGetRendToutDeSuite } from './sante-des-fonctions.mjs';

/* LE DÉTECTEUR DU CONTRÔLE DE SANTÉ, ÉPROUVÉ — 25 décembre 2026.

   `mise-en-ligne.mjs` disait « pas de contrôle de santé » pour regler-la-seance
   alors que son GET répond `{ version: '2026-12-25-a', … }` : la version est
   posée par l'aide json(), pas dans la branche GET. Ce banc passe le détecteur
   sur des sources de synthèse (ce qu'il doit voir, ce qu'il doit refuser) puis
   sur toutes les fonctions du dépôt : celles qui répondent leur version au GET
   doivent être reconnues, celles sans branche GET jamais.

   Lancer : node scripts/verifie-la-sante-des-fonctions.mjs */

let total = 0, echecs = 0;
const ok = (nom, cond, detail = '') => {
  total++;
  if (!cond) echecs++;
  console.log(`${cond ? 'ok  ' : 'ÉCHEC'} ${nom}${detail ? `  ${detail}` : ''}`);
};

const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const dossier = path.join(racine, 'supabase', 'functions');

/* ── 1. Les sources de synthèse ─────────────────────────────────────────── */
const aide = `const json = (obj, status = 200) =>\n  new Response(JSON.stringify({ version: VERSION, ...obj }), { status });\n`;
const sansAide = `const json = (obj, status = 200) =>\n  new Response(JSON.stringify(obj), { status });\n`;

const S = {
  versionDansLaBranche: `const VERSION = '2026-01-01-a';\n${sansAide}Deno.serve(async (req) => {\n  if (req.method === 'GET') return json({ fonction: 'x', version: VERSION });\n  return json({ ok: true });\n});`,
  aideEtRenduImmediat: `const VERSION = '2026-01-01-a';\n${aide}Deno.serve(async (req) => {\n  if (req.method === 'GET') {\n    return json({ fonction: 'x', ok: true, secrets: { service: !!Deno.env.get('S') } });\n  }\n  return json({ ok: true });\n});`,
  aideEtRenduSurUneLigne: `const VERSION = '2026-01-01-a';\n${aide}Deno.serve(async (req) => {\n  if (req.method === "GET") return json({ ok: true, fonction: "x" });\n  return json({ ok: true });\n});`,
  aideMaisTravailAvant: `const VERSION = '2026-01-01-a';\n${aide}Deno.serve(async (req) => {\n  if (req.method === 'GET') {\n    await envoieLaTournee();\n    return json({ ok: true });\n  }\n  return json({ ok: true });\n});`,
  sansAideNiVersion: `const VERSION = '2026-01-01-a';\n${sansAide}Deno.serve(async (req) => {\n  if (req.method === 'GET') return json({ ok: true });\n  return json({ ok: true });\n});`,
  sansBrancheGet: `const VERSION = '2026-01-01-a';\n${aide}Deno.serve(async (req) => {\n  const corps = await req.json();\n  return json({ ok: true, corps });\n});`,
  aideDiteAilleurs: `const VERSION = '2026-01-01-a';\nconst json = (obj) => new Response(JSON.stringify(obj));\nconst autre = () => JSON.stringify({ version: VERSION });\nDeno.serve(async (req) => {\n  if (req.method === 'GET') { await travaille(); return json({ ok: true }); }\n  return json({ ok: true });\n});`,
};

ok('S1 la version dite dans la branche GET est vue', aUnControleDeSante(S.versionDansLaBranche));
ok('S2 l’aide json() qui pose la version + GET qui rend tout de suite (bloc) est vue', aUnControleDeSante(S.aideEtRenduImmediat), laSanteDite(S.aideEtRenduImmediat));
ok('S3 … et sur une ligne, guillemets doubles', aUnControleDeSante(S.aideEtRenduSurUneLigne));
ok('S4 l’aide qui pose la version mais un GET qui travaille avant de rendre est REFUSÉ', !aUnControleDeSante(S.aideMaisTravailAvant), laSanteDite(S.aideMaisTravailAvant));
ok('S5 sans aide ni version dans la branche : refusé', !aUnControleDeSante(S.sansAideNiVersion), laSanteDite(S.sansAideNiVersion));
ok('S6 sans branche GET : refusé', !aUnControleDeSante(S.sansBrancheGet), laSanteDite(S.sansBrancheGet));
ok('S7 une version posée par une autre aide que json() n’ouvre pas la porte', !aUnControleDeSante(S.aideDiteAilleurs));
ok('S8 laVersion lit la constante', laVersion(S.versionDansLaBranche) === '2026-01-01-a');
ok('S9 lAideDitLaVersion distingue les deux aides', lAideDitLaVersion(aide) && !lAideDitLaVersion(sansAide));
ok('S10 leGetRendToutDeSuite accepte json, sante, rend, new Response', ['json', 'sante', 'rend', 'new Response'].every((r) => leGetRendToutDeSuite(`if (req.method === 'GET') return ${r}({});`)));
ok('S11 … et refuse un appel avant le return', !leGetRendToutDeSuite(`if (req.method === 'GET') { await x(); return json({}); }`));

/* ── 2. Les fonctions du dépôt ──────────────────────────────────────────── */
const RECONNUES_DEPUIS_LE_25_DEC = ['regler-la-seance', 'terminer-et-regler', 'tpe-de-poche', 'devis-en-direct', 'boutique', 'visio-salle'];
const sources = new Map();
if (existsSync(dossier)) {
  for (const nom of readdirSync(dossier)) {
    const f = path.join(dossier, nom, 'index.ts');
    if (existsSync(f)) sources.set(nom, readFileSync(f, 'utf8'));
  }
}
ok('D1 le dépôt a des fonctions', sources.size > 20, `${sources.size} fonctions`);

for (const nom of RECONNUES_DEPUIS_LE_25_DEC) {
  const src = sources.get(nom);
  ok(`D2 ${nom} a un contrôle de santé reconnu`, !!src && aUnControleDeSante(src), src ? laSanteDite(src) : 'absente du dépôt');
}

/* Toute fonction dont l'aide json() pose la version et dont le GET rend tout
   de suite doit être reconnue ; toute fonction sans branche GET, jamais. */
let coherentes = 0, incoherentes = [];
for (const [nom, src] of sources) {
  const attendu = /method\s*===\s*['"]GET['"]/.test(src)
    ? (/version/.test(src.slice(src.search(/method\s*===\s*['"]GET['"]/), src.search(/method\s*===\s*['"]GET['"]/) + 1500)) || (lAideDitLaVersion(src) && leGetRendToutDeSuite(src)))
    : false;
  if (aUnControleDeSante(src) === attendu) coherentes++; else incoherentes.push(nom);
}
ok('D3 le détecteur est cohérent avec sa règle sur toutes les fonctions', incoherentes.length === 0, incoherentes.join(', ') || `${coherentes} fonctions`);

const sansGet = [...sources].filter(([, s]) => !/method\s*===\s*['"]GET['"]/.test(s)).map(([n]) => n);
ok('D4 aucune fonction sans branche GET n’est dite « avec contrôle de santé »', sansGet.every((n) => !aUnControleDeSante(sources.get(n))), `${sansGet.length} sans GET`);

/* Le script de mise en ligne importe bien le module, et ne garde plus sa copie. */
const mel = readFileSync(path.join(racine, 'scripts', 'mise-en-ligne.mjs'), 'utf8');
ok('M1 mise-en-ligne.mjs importe le détecteur', /from '\.\/sante-des-fonctions\.mjs'/.test(mel));
ok('M2 mise-en-ligne.mjs n’a plus sa propre copie du détecteur', !/function aUnControleDeSante/.test(mel) && !/const laVersion = /.test(mel));

console.log(`\n${echecs ? `${echecs} ÉCHEC(S)` : 'Tout tient'} (${total} contrôles)`);
process.exit(echecs ? 1 : 0);
