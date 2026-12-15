#!/usr/bin/env node
/* LE GUETTEUR DES ASSISTANTS, 15 décembre 2026 (« Le pont des assistants »).

   Il remplace le guetteur des consignes (5 novembre 2026) sans rien lui
   retirer : sur l'ordinateur de l'assistant, toutes les 60 secondes, avec les
   réglages de la ligne de commande (reglages.json : l'assistant, l'adresse du
   Trône, le jeton d'appareil), il regarde DEUX choses sans rien marquer, et
   écrit UNE ligne courte par nouveauté, puis continue :

     consigne <id> pour <assistant> : <début du texte>        (la direction m'écrit)
     pont <id> de <assistant> : <genre> · <début de l'objet>  (l'autre assistant m'écrit)
     retour <id> de <assistant> : <statut> · <début de l'objet> (il a répondu à mon message)

   C'est tout ce qu'il écrit sur la sortie standard : l'outil Monitor de la
   session de l'assistant (Opale, Onyx) s'en sert comme d'un réveil. Il ne
   marque rien (`marquer: false` aux deux lectures) : c'est la session,
   réveillée, qui lit (`consigne lire`, `pont lire`), marque, fait et répond.
   Chaque nouveauté n'est dite qu'une fois par guetteur lancé.

   LE JETON N'APPARAÎT JAMAIS. Les pannes (réseau, refus) s'écrivent sur la
   sortie d'erreur, une seule fois tant qu'elles durent, sans rien du jeton.

   Usage :
     node scripts/guetteur-des-assistants.mjs [--reglages <chemin>] [--intervalle <secondes>] [--tours <n>] [--sans-consignes] [--sans-pont]
   Réglages : --reglages <chemin>, sinon ./reglages.json, sinon <dossier personnel>/Opale/reglages.json
   (comme scripts/assistants-maison.mjs). --intervalle : 60 par défaut.
   --tours <n> : s'arrête après n regards (le banc s'en sert). --aide : cette aide.

   Node 18 ou plus récent, aucune dépendance. */

import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EN_TETE_DU_JETON_ASSISTANT = 'x-jeton-assistant'; // RECOPIÉ de assistants-pur.ts
const NOM_DE_LA_FONCTION = 'assistants-maison';
const JETON_MASQUE = '<jeton masqué>';
const DELAI_MS = 30_000;

let jetonLu = '';
const masque = (t) => { const s = String(t ?? ''); return jetonLu && s.includes(jetonLu) ? s.split(jetonLu).join(JETON_MASQUE) : s; };
const sortie = (ligne) => process.stdout.write(`${masque(ligne)}\n`);
const souci = (ligne) => process.stderr.write(`${masque(ligne)}\n`);

/* RECOPIÉ de consignes-pur.ts (debutDuTexte, ligneDuGuetteur) et de pont-pur.ts
   (debutDeLObjet, ligneDuGuetteurDuPont, ligneDuRetourDuPont) : le banc compare les lignes. */
const debutDuTexte = (t, auPlus = 60) => {
  const x = String(t ?? '').replace(/\s+/g, ' ').trim();
  return x.length > auPlus ? `${x.slice(0, auPlus - 1).trimEnd()}…` : x;
};
const ligneDuGuetteur = (c) => `consigne ${c.id} pour ${c.pour} : ${debutDuTexte(c.texte)}`;
const ligneDuGuetteurDuPont = (m) => `pont ${m.id} de ${m.de} : ${m.genre} · ${debutDuTexte(m.objet)}`;
const ligneDuRetourDuPont = (m) => `retour ${m.id} de ${m.pour} : ${m.statut} · ${debutDuTexte(m.objet)}`;

const AIDE = `guetteur-des-assistants.mjs : une ligne par consigne nouvelle de la direction, par message nouveau sur le pont, par retour sur un message déposé.

Usage : node scripts/guetteur-des-assistants.mjs [--reglages <chemin>] [--intervalle <secondes>] [--tours <n>] [--sans-consignes] [--sans-pont]
Réglages : --reglages <chemin>, sinon ./reglages.json, sinon <dossier personnel>/Opale/reglages.json
Sortie : « consigne <id> pour <assistant> : … », « pont <id> de <assistant> : <genre> · … », « retour <id> de <assistant> : <statut> · … », une fois chacune, rien d'autre.
Les pannes vont sur la sortie d'erreur. Le jeton ne s'affiche jamais.
`;

function litLesArguments(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const nom = a.slice(2);
    if (nom === 'aide' || nom === 'sans-consignes' || nom === 'sans-pont') { o[nom] = true; continue; }
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) { o[nom] = true; continue; }
    o[nom] = v; i += 1;
  }
  return o;
}

function litLesReglages(o) {
  const chemin = typeof o.reglages === 'string' ? path.resolve(o.reglages)
    : existsSync(path.resolve('reglages.json')) ? path.resolve('reglages.json') : path.join(os.homedir(), 'Opale', 'reglages.json');
  if (!existsSync(chemin)) throw new Error(`aucun reglages.json : ${chemin}`);
  let lu;
  try { lu = JSON.parse(readFileSync(chemin, 'utf8')); } catch { throw new Error(`reglages.json illisible : ${chemin}`); }
  const manque = ['assistant', 'url', 'jeton'].filter((k) => typeof lu?.[k] !== 'string' || !lu[k].trim());
  if (manque.length) throw new Error(`il manque ${manque.join(', ')} dans ${chemin}`);
  jetonLu = lu.jeton.trim();
  return { assistant: lu.assistant.trim(), url: lu.url.trim(), jeton: jetonLu };
}

function adresseDeLaFonction(url) {
  const u = String(url).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//.test(u)) throw new Error('url des réglages : il faut une adresse https');
  if (u.endsWith(`/functions/v1/${NOM_DE_LA_FONCTION}`)) return u;
  if (u.endsWith('/functions/v1')) return `${u}/${NOM_DE_LA_FONCTION}`;
  return `${u}/functions/v1/${NOM_DE_LA_FONCTION}`;
}

/* Un regard : une action de lecture, sans rien marquer. */
async function regarde(adresse, jeton, action) {
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), DELAI_MS);
  try {
    const r = await fetch(adresse, {
      method: 'POST', signal: arret.signal,
      headers: { 'content-type': 'application/json', [EN_TETE_DU_JETON_ASSISTANT]: jeton },
      body: JSON.stringify({ action, marquer: false }),
    });
    const corps = await r.json().catch(() => null);
    if (!corps || corps.ok !== true) return { ok: false, motif: corps?.motif ?? `statut ${r.status}` };
    return { ok: true, corps };
  } catch (e) {
    return { ok: false, motif: e?.name === 'AbortError' ? 'delai-depasse' : 'reseau' };
  } finally {
    clearTimeout(minuterie);
  }
}

async function principal() {
  const o = litLesArguments(process.argv.slice(2));
  if (o.aide) { process.stdout.write(AIDE); return 0; }
  let reglages;
  try { reglages = litLesReglages(o); } catch (e) { souci(`guetteur : ${e.message}`); return 1; }
  let adresse;
  try { adresse = adresseDeLaFonction(reglages.url); } catch (e) { souci(`guetteur : ${e.message}`); return 1; }
  const intervalle = Math.max(1, Number(o.intervalle) || 60) * 1000;
  const tours = Number.isFinite(Number(o.tours)) && Number(o.tours) > 0 ? Math.floor(Number(o.tours)) : Infinity;
  const regards = [];
  if (!o['sans-consignes']) regards.push('consigne.lire');
  if (!o['sans-pont']) regards.push('pont.lire');
  if (!regards.length) { souci('guetteur : rien à regarder (--sans-consignes et --sans-pont)'); return 1; }
  const vues = new Set();
  const enPanne = {};
  for (let n = 0; n < tours; n++) {
    for (const action of regards) {
      const r = await regarde(adresse, reglages.jeton, action);
      if (!r.ok) {
        if (enPanne[action] !== r.motif) souci(`guetteur : la fonction ne répond pas à ${action} (${r.motif}), je réessaie toutes les ${Math.round(intervalle / 1000)} s`);
        enPanne[action] = r.motif;
        continue;
      }
      if (enPanne[action]) souci(`guetteur : ${action} de nouveau en ligne`);
      enPanne[action] = '';
      const pour = r.corps.assistant?.id ?? reglages.assistant;
      if (action === 'consigne.lire') {
        for (const c of Array.isArray(r.corps.consignes) ? r.corps.consignes : []) {
          if (!c || c.nouvelle !== true || typeof c.id !== 'string') continue;
          /* Une consigne repassée à cet assistant se redit : la clé porte l'heure du passage. */
          const cle = `consigne|${c.id}|${c.passeeLe ?? c.ecriteLe ?? ''}`;
          if (vues.has(cle)) continue;
          vues.add(cle);
          sortie(ligneDuGuetteur({ id: c.id, pour, texte: c.texte }));
        }
      } else {
        for (const m of Array.isArray(r.corps.messages) ? r.corps.messages : []) {
          if (!m || m.nouveau !== true || typeof m.id !== 'string') continue;
          const cle = `pont|${m.id}`;
          if (vues.has(cle)) continue;
          vues.add(cle);
          sortie(ligneDuGuetteurDuPont({ id: m.id, de: m.de, genre: m.genre, objet: m.objet }));
        }
        for (const m of Array.isArray(r.corps.retours) ? r.corps.retours : []) {
          if (!m || typeof m.id !== 'string') continue;
          /* Un même message peut revenir plusieurs fois (en cours, puis fait) : la clé porte l'heure du retour. */
          const cle = `retour|${m.id}|${m.retourLe ?? m.statut}`;
          if (vues.has(cle)) continue;
          vues.add(cle);
          sortie(ligneDuRetourDuPont({ id: m.id, pour: m.pour, statut: m.statut, objet: m.objet }));
        }
      }
    }
    if (n + 1 < tours) await new Promise((fin) => setTimeout(fin, intervalle));
  }
  return 0;
}

/* Sortie naturelle (voir assistants-maison.mjs) : process.exit() fait tomber Node sous Windows. */
process.exitCode = await principal();
