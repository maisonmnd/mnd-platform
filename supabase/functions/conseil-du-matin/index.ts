// @ts-nocheck : fichier REGROUPÉ, ne pas modifier à la main.
/* ═══════════════════════════════════════════════════════════════════
   CONSEIL-DU-MATIN : Saphir, version simple. Chaque matin à 7 h (Cotonou),
   la page de la direction : ce qui presse, hier, aujourd'hui, les dix
   professionnels, les crédits, et le lundi le chiffre du lundi.

   Fichier fabriqué par `node scripts/conseil-du-matin-serveur.mjs` depuis
   `scripts/serveur/conseil-du-matin.ts` et les modules purs du dépôt
   (conseil-du-matin-pur, maison-intelligente-pur, assistants-pur) : on ne
   le corrige jamais ici, on corrige le dépôt et on refait le fichier.

   Appelée par le cron `conseil-du-matin` (0151) avec la clé service, et
   par l'écran « Les assistants » du Trône avec la session d'un souverain.
   Aucun appel à Claude.

   AUCUN SECRET ICI : SUPABASE_URL, CLE_SERVICE (ou SUPABASE_SERVICE_ROLE_KEY)
   viennent de l'environnement (déjà posés).

   Déploiement : `node scripts/mise-en-ligne.mjs fonction conseil-du-matin
   --commit <sha> --jwt non` (la porte est jugée ici : la clé service, ou le
   JWT d'un souverain). Vérifier : son adresse répond sa version.
   ═══════════════════════════════════════════════════════════════════ */
// scripts/serveur/conseil-du-matin.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// src/shared/assistants-pur.ts
var REGLAGES_PAR_DEFAUT = {
  rythmeMin: 10,
  veilleDe: 6,
  veilleA: 24,
  soirDe: 18,
  rythmeSoirMin: 30,
  silenceMin: 45,
  tenueHeures: 2
};
var reglagesComplets = (r) => {
  const n = (v, d, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : d;
  return {
    rythmeMin: n(r?.rythmeMin, REGLAGES_PAR_DEFAUT.rythmeMin, 5, 60),
    veilleDe: n(r?.veilleDe, REGLAGES_PAR_DEFAUT.veilleDe, 0, 23),
    veilleA: n(r?.veilleA, REGLAGES_PAR_DEFAUT.veilleA, 1, 24),
    soirDe: n(r?.soirDe, REGLAGES_PAR_DEFAUT.soirDe, 0, 24),
    rythmeSoirMin: n(r?.rythmeSoirMin, REGLAGES_PAR_DEFAUT.rythmeSoirMin, 5, 60),
    silenceMin: n(r?.silenceMin, REGLAGES_PAR_DEFAUT.silenceMin, 15, 240),
    tenueHeures: n(r?.tenueHeures, REGLAGES_PAR_DEFAUT.tenueHeures, 1, 12)
  };
};
function dansLaVeille(heure, r) {
  const h = Math.floor(heure);
  return h >= r.veilleDe && h < r.veilleA;
}
function rythmeA(heure, r) {
  if (!dansLaVeille(heure, r)) return null;
  return Math.floor(heure) >= r.soirDe ? r.rythmeSoirMin : r.rythmeMin;
}
var MARGE_DE_SOMMEIL_MIN = 15;
function seuilDeSommeilMin(depuisMs, jusquaMs, r) {
  const debut = Math.min(depuisMs, jusquaMs);
  const fin = Math.max(depuisMs, jusquaMs);
  let plusLong = 0;
  if (!Number.isFinite(debut) || !Number.isFinite(fin)) return Math.max(r.rythmeMin, r.rythmeSoirMin) + MARGE_DE_SOMMEIL_MIN;
  for (let t = debut, k = 0; k <= 25; t += 36e5, k++) {
    const rythme = rythmeA(aCotonou(Math.min(t, fin)).heure, r);
    if (rythme !== null && rythme > plusLong) plusLong = rythme;
    if (t >= fin) break;
  }
  return (plusLong || Math.max(r.rythmeMin, r.rythmeSoirMin)) + MARGE_DE_SOMMEIL_MIN;
}
var heureRondeDite = (h) => h % 24 === 0 ? "minuit" : `${h} h`;
var DECALAGE_COTONOU_MIN = 60;
function aCotonou(ms) {
  const d = new Date(ms + DECALAGE_COTONOU_MIN * 6e4);
  return {
    heure: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    jour: d.getUTCDay(),
    dateISO: d.toISOString().slice(0, 10)
  };
}
function empecheDit(c) {
  if (!c) return null;
  if (c.chrome === false) return "Chrome ne répond pas";
  if (c.lie === false) return "WhatsApp Web délié : le code QR est à l'écran";
  if (c.nonLus === false) return "la liste des non-lus ne se charge pas";
  return null;
}
function etatDe(a, maintenantMs, r = REGLAGES_PAR_DEFAUT) {
  if (!a.aUnJeton) return { etat: "sans-jeton", detail: "aucun jeton : l'assistant n'a jamais été relié" };
  const vu = Date.parse(a.vuLe ?? "");
  if (!Number.isFinite(vu)) return { etat: "endormi", detail: "jamais passé" };
  const ecartMin = Math.floor((maintenantMs - vu) / 6e4);
  if (ecartMin > seuilDeSommeilMin(vu, maintenantMs, r)) {
    return dansLaVeille(aCotonou(maintenantMs).heure, r) ? { etat: "endormi", detail: `endormi depuis ${dureeDite(ecartMin)}` } : { etat: "endormi", detail: `au repos jusqu'à ${heureRondeDite(r.veilleDe)}, comme chaque nuit` };
  }
  const empeche = a.etat?.empeche ?? empecheDit(a.etat?.controles);
  if (empeche) return { etat: "empeche", detail: `empêché : ${empeche}` };
  return { etat: "eveille", detail: `dernier passage il y a ${dureeDite(ecartMin)}` };
}
var dureeDite = (min) => {
  if (min < 1) return "moins d'une minute";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 48) return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
  return `${Math.floor(h / 24)} jours`;
};
var CERCLES = ["cliente", "proche", "famille", "fournisseur", "inconnu"];
var CHOIX_PAR_GENRE = {
  reponse: ["envoyer", "modifier", "non"],
  "place-tenue": ["confirmer", "autre-heure", "non"],
  note: ["envoyer", "modifier", "non"],
  argent: ["envoyer", "modifier", "non"],
  cercle: [...CERCLES],
  /* « Poser et répondre » : la pose et la réponse partent au tour suivant. */
  rdv: ["poser", "autre-heure", "modifier", "non"],
  /* « Valider » : la dépense entre DÉJÀ VALIDÉE au nom du porteur, d'un
     toucher (choix 4 de « Je suis loin ») ; « Corriger » la valide avec les
     faits corrigés sur la carte ; « Non » : ce n'est pas une dépense. */
  depense: ["valider", "corriger", "non"],
  publication: ["publier", "modifier", "non"],
  planning: ["accepter", "modifier", "non"],
  acces: ["accorder", "refuser"]
};
var decisionEnAttente = (d, maintenantMs) => {
  if (d.tranchee) return false;
  const e = Date.parse(d.echeance ?? "");
  return !(Number.isFinite(e) && e <= maintenantMs);
};

// src/shared/maison-intelligente-pur.ts
var PORTEURS = {
  yeman: { prenom: "Yéman", teamId: "st-5qduae5jef" },
  brice: { prenom: "Brice", teamId: "st-d4t24p6inh" }
};
var PROFESSIONNELS = [
  {
    id: "opale",
    nom: "Opale",
    tient: "l'assistante de Yéman",
    departements: ["dept-direction"],
    departementDit: "Direction",
    porteurs: ["yeman"],
    tourne: "session",
    ouDit: "l'ordinateur de Yéman, Chrome",
    statut: "en-ligne",
    chaqueJour: "Lit le WhatsApp de Yéman, propose ses réponses, pose ses rendez-vous et ses dépenses depuis son fil.",
    seul: "Lire, classer, un pouce sur un « Ok ».",
    enCarte: "Chaque réponse, rendez-vous, dépense.",
    quinzaine: "en ligne"
  },
  {
    id: "onyx",
    nom: "Onyx",
    tient: "l'assistant de Brice",
    departements: ["dept-direction"],
    departementDit: "Direction",
    porteurs: ["brice"],
    tourne: "session",
    ouDit: "le Mac de Brice, VS Code",
    statut: "en-installation",
    chaqueJour: "La même chose pour Brice, dans sa voix.",
    seul: "Lire, classer, un pouce sur un « Ok ».",
    enCarte: "Chaque réponse, rendez-vous, dépense.",
    quinzaine: "en installation"
  },
  {
    id: "saphir",
    nom: "Saphir",
    tient: "le conseil",
    departements: ["dept-direction"],
    departementDit: "Direction",
    porteurs: ["yeman", "brice"],
    tourne: "fonction",
    ouDit: "une fonction du Trône, à 7 h",
    statut: "en-ligne",
    chaqueJour: "À 7 h, lit les bilans de tous et écrit le Conseil du matin : une page sur le téléphone.",
    seul: "Lire, résumer, classer, rappeler.",
    enCarte: "Une priorité qui change, un budget qui déborde.",
    quinzaine: "semaines 1 et 2, puis à chaque quinzaine"
  },
  {
    id: "perle",
    nom: "Perle",
    tient: "les clientes",
    departements: ["dept-clientele"],
    departementDit: "Clientèle",
    porteurs: ["yeman"],
    tourne: "fonction",
    ouDit: "les fonctions du WhatsApp de la Maison",
    statut: "en-ligne",
    chaqueJour: "Le WhatsApp de la Maison : réserve, répond, garde les rendez-vous, envies, anniversaires, relances, avis Google, briefing avant le fauteuil.",
    seul: "Modèles approuvés, réponses de la réception, réservation sous verrou.",
    enCarte: "Tout texte libre hors réception, toute remise, toute cliente endormie.",
    quinzaine: "semaines 3 et 4 (lot 3)"
  },
  {
    id: "ambre",
    nom: "Ambre",
    tient: "les réseaux",
    departements: ["dept-marketing"],
    departementDit: "Marketing et Fidélité",
    porteurs: ["yeman"],
    tourne: "machine",
    ouDit: "la machine de la Maison, Chrome",
    statut: "maquette",
    chaqueJour: "Instagram, Facebook, TikTok, LinkedIn, le Journal du site, le référencement du site dans Google et les IA : plan du mardi, publications, réponses aux commentaires, bilan du lundi.",
    seul: "Publier dans le plan validé, répondre aux commentaires.",
    enCarte: "Le plan de la semaine, toute cliente ou enfant, tout argent.",
    quinzaine: "semaines 3 et 4"
  },
  {
    id: "grenat",
    nom: "Grenat",
    tient: "l'argent",
    departements: ["dept-vente-caisse", "dept-finances"],
    departementDit: "Vente et Caisse, Finances",
    /* AVANCÉ LE 4 NOVEMBRE 2026 (maquette 9KCMgAb1…) : il naît avec la
       clôture de la journée, à 15 h et à 19 h (fonction `cloture-du-jour`). */
    porteurs: ["yeman"],
    tourne: "fonction",
    ouDit: "une fonction du Trône, à 15 h et à 19 h",
    statut: "en-installation",
    chaqueJour: "La clôture de la journée à 15 h et à 19 h : chaque rendez-vous à son état final, une facture au même prix et au même argent, le papier parti, les pièces payées effacées signalées, la caisse du jour par moyen et par tiroir.",
    seul: "Envoyer le papier pas encore parti (par la salle), passer honoré un rendez-vous réglé en entier, relier une facture à son seul rendez-vous.",
    enCarte: "Tout argent qui sort, tout écart, une absence, un prix, un effacement.",
    quinzaine: "avancé au 4 novembre 2026"
  },
  {
    id: "jade",
    nom: "Jade",
    tient: "le stock",
    departements: ["dept-atelier"],
    departementDit: "Atelier",
    porteurs: ["brice"],
    tourne: "fonction",
    ouDit: "une fonction du Trône",
    statut: "a-construire",
    chaqueJour: "Le stock et le Laboratoire : réassort, bons prêts, achats par photos, fournisseurs à rappeler, inventaire du mois.",
    seul: "Compter, préparer un bon, lire un achat.",
    enCarte: "Envoyer un bon, créer un fournisseur, un écart d'inventaire.",
    quinzaine: "semaines 5 et 6"
  },
  {
    id: "topaze",
    nom: "Topaze",
    tient: "l'équipe",
    departements: ["dept-equipe", "dept-academie"],
    departementDit: "Équipe et Académie",
    porteurs: ["brice"],
    tourne: "fonction",
    ouDit: "une fonction du Trône",
    statut: "a-construire",
    chaqueJour: "Les fauteuils : jours creux et pleins, planning, pointage, congés, préparation de la paie, missions, Académie.",
    seul: "Lire, préparer, rappeler.",
    enCarte: "Un planning changé, une paie, une mission payée, une sanction.",
    quinzaine: "semaines 7 et 8"
  },
  {
    id: "jaspe",
    nom: "Jaspe",
    tient: "le gardien",
    departements: ["dept-systeme"],
    departementDit: "Système",
    porteurs: ["yeman"],
    tourne: "machine",
    ouDit: "la machine de la Maison",
    statut: "a-construire",
    chaqueJour: "Bancs, sauvegardes de nuit, versions des fonctions, conflits de synchro, jetons et accès, publication, crédits.",
    seul: "Vérifier, sauvegarder, publier ce qui est commité et vert.",
    enCarte: "Un accès, un jeton, une clé, une panne.",
    quinzaine: "semaines 7 et 8"
  },
  {
    id: "cristal",
    nom: "Cristal",
    tient: "le secrétariat",
    departements: [],
    departementDit: "à part",
    porteurs: ["yeman"],
    tourne: "session",
    ouDit: "l'ordinateur de Yéman",
    statut: "a-part",
    chaqueJour: "Les papiers de famille, les factures d'eau et d'électricité, les démarches, les mails de services, les lettres de la Maison.",
    seul: "Lire, ranger, préparer.",
    enCarte: "Tout envoi, tout paiement.",
    quinzaine: "en ligne, à part",
    horsDuTrone: true
  }
];
var ID_DES_PROFESSIONNELS = PROFESSIONNELS.map((p) => p.id);
var professionnel = (id) => PROFESSIONNELS.find((p) => p.id === id) ?? null;
var STATUT_DIT = {
  "en-ligne": "en ligne",
  "en-installation": "en installation",
  maquette: "maquette validée",
  "a-construire": "à construire",
  "a-part": "à part, hors du Trône"
};
var passeAuTrone = (p) => p.tourne === "session" && !p.horsDuTrone;
var ENVELOPPE_USD = 200;
var PLAFONDS_PAR_DEFAUT = {
  opale: 25,
  onyx: 0,
  cristal: 5,
  saphir: 15,
  perle: 60,
  ambre: 25,
  grenat: 15,
  jade: 10,
  topaze: 10,
  jaspe: 5
};
var RESERVE = "reserve";
var ALERTE_PAR_DEFAUT = 0.8;
var plafondsComplets = (r) => {
  const plafonds = {};
  for (const p of PROFESSIONNELS) {
    const v = r?.plafonds?.[p.id];
    plafonds[p.id] = typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= ENVELOPPE_USD ? Math.round(v * 100) / 100 : PLAFONDS_PAR_DEFAUT[p.id] ?? 0;
  }
  const somme = Math.round(Object.values(plafonds).reduce((a2, b) => a2 + b, 0) * 100) / 100;
  plafonds[RESERVE] = Math.max(0, Math.round((ENVELOPPE_USD - somme) * 100) / 100);
  const a = r?.alerteA;
  return {
    plafonds,
    alerteA: typeof a === "number" && a >= 0.5 && a <= 1 ? a : ALERTE_PAR_DEFAUT,
    somme,
    depasse: Math.max(0, Math.round((somme - ENVELOPPE_USD) * 100) / 100)
  };
};
var CHANTIER_VERS_PROFESSIONNEL = {
  capture: "grenat",
  recu: "grenat",
  cahier: "perle",
  "reponse-wa": "perle",
  avis: "perle",
  diagnostic: "perle",
  "fiche-du-jour": "perle",
  lettre: "cristal",
  prevision: "saphir",
  question: "saphir",
  processus: "saphir",
  achat: "jade",
  /* Le devis par description (13 novembre 2026) : un devis est d'abord de l'argent. */
  devis: "grenat",
  /* L'agent des rendez-vous au comptoir (18 novembre 2026) : Perle. Sans
     cette ligne, sa dépense tombait dans la réserve (1er décembre 2026). */
  "rendez-vous": "perle"
};
var COMPTEURS_DU_LIVRE = [
  { cle: "mnd_ia_compteur_huit", parChantier: true, professionnel: RESERVE, dit: "ia-maison" },
  { cle: "mnd_assistant_wa_compte", parChantier: false, professionnel: "perle", dit: "réception WhatsApp" },
  { cle: "mnd_variantes_wa_compte", parChantier: false, professionnel: "perle", dit: "variantes WhatsApp" },
  { cle: "mnd_tri_compte", parChantier: false, professionnel: "perle", dit: "tri des messages" },
  { cle: "mnd_ia_compteur_diagnostic", parChantier: false, professionnel: "perle", dit: "diagnostic photo" },
  { cle: "mnd_ia_compteur", parChantier: false, professionnel: "saphir", dit: "Centre de commande" },
  { cle: "mnd_dictee_compte", parChantier: false, professionnel: RESERVE, dit: "la dictée" },
  { cle: "mnd_opale_compte", parChantier: false, professionnel: "opale", dit: "Opale sur le WhatsApp de la Maison" }
];
var CLES_DES_COMPTEURS = COMPTEURS_DU_LIVRE.map((c) => c.cle);
var usdDe = (l) => {
  const v = l?.usd;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
};
var appelsDe = (l) => {
  const v = l?.appels;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
};
var arrondi = (v) => Math.round(v * 1e4) / 1e4;
function alerteDe(usd, plafond, alerteA) {
  if (plafond <= 0) return usd > 0 ? "depasse" : "ok";
  if (usd >= plafond) return "depasse";
  if (usd >= plafond * alerteA) return "proche";
  return "ok";
}
function livreDuMois(documents, mois, reglages) {
  const { plafonds, alerteA } = plafondsComplets(reglages);
  const usd = {};
  const appels = {};
  const ajoute = (id, u, a) => {
    usd[id] = (usd[id] ?? 0) + u;
    appels[id] = (appels[id] ?? 0) + a;
  };
  const sans = /* @__PURE__ */ new Set();
  for (const c of COMPTEURS_DU_LIVRE) {
    const doc = documents[c.cle] ?? null;
    if (!doc || typeof doc !== "object") continue;
    const ligne = doc[mois];
    if (!c.parChantier) {
      ajoute(c.professionnel, usdDe(ligne), appelsDe(ligne));
      continue;
    }
    const detail = doc.parChantier?.[mois] ?? {};
    let usdDetaille = 0;
    let appelsDetailles = 0;
    for (const [chantier, l] of Object.entries(detail)) {
      const id = CHANTIER_VERS_PROFESSIONNEL[chantier];
      if (!id) sans.add(chantier);
      ajoute(id ?? RESERVE, usdDe(l), appelsDe(l));
      usdDetaille += usdDe(l);
      appelsDetailles += appelsDe(l);
    }
    ajoute(RESERVE, Math.max(0, usdDe(ligne) - usdDetaille), Math.max(0, appelsDe(ligne) - appelsDetailles));
  }
  const lignes = [...PROFESSIONNELS.map((p) => ({ id: p.id, nom: p.nom })), { id: RESERVE, nom: "La réserve" }].map(({ id, nom }) => {
    const u = arrondi(usd[id] ?? 0);
    const plafond = plafonds[id] ?? 0;
    return { id, nom, usd: u, appels: appels[id] ?? 0, plafond, part: plafond > 0 ? Math.round(u / plafond * 1e3) / 1e3 : null, alerte: alerteDe(u, plafond, alerteA) };
  });
  const totalUsd = arrondi(lignes.reduce((a, l) => a + l.usd, 0));
  const partDeLEnveloppe = Math.round(totalUsd / ENVELOPPE_USD * 1e3) / 1e3;
  return {
    mois,
    lignes,
    totalUsd,
    enveloppeUsd: ENVELOPPE_USD,
    partDeLEnveloppe,
    alerte: alerteDe(totalUsd, ENVELOPPE_USD, alerteA),
    chantiersSansProfessionnel: [...sans].sort()
  };
}
var moisDeCotonou = (ms) => new Date(ms + 60 * 6e4).toISOString().slice(0, 7);
var dollarsDits = (usd) => `${usd < 10 ? usd.toFixed(2).replace(".", ",") : String(Math.round(usd))} $`;

// src/shared/place-de-la-base-pur.ts
var OCTETS_PAR_MO = 1024 * 1024;
var PLAFOND_DE_LA_BASE_MO = 500;
var ALERTE_DE_LA_BASE_MO = 400;
function moDeLaBase(p) {
  const o = typeof p?.octets === "number" ? p.octets : typeof p?.octets === "string" && /^\d{1,15}$/.test(p.octets) ? Number(p.octets) : NaN;
  if (!Number.isFinite(o) || o <= 0) return null;
  return Math.round(o / OCTETS_PAR_MO);
}
var NOMS_DES_TABLES = {
  "public.journal_gestes": "le journal des gestes",
  "public.sauvegardes_nuit": "les clichés de nuit",
  "public.traces": "les traces",
  "cron.job_run_details": "le registre des tâches du serveur",
  "public.messages_wa": "les messages WhatsApp"
};
function laPlusLourde(p) {
  const l = Array.isArray(p?.lourdes) ? p.lourdes[0] : null;
  if (!l || typeof l !== "object") return null;
  const nom = String(l.nom ?? "");
  const octets = Number(l.octets);
  if (!/^[a-z_][a-z0-9_]{0,62}\.[a-z_][a-z0-9_]{0,62}$/.test(nom) || !Number.isFinite(octets) || octets <= 0) return null;
  const dit = NOMS_DES_TABLES[nom] ?? `la table ${nom.replace(/^public\./, "")}`;
  return `${dit}, ${Math.round(octets / OCTETS_PAR_MO)} Mo`;
}
function ligneDeLaPlace(p) {
  const mo = moDeLaBase(p);
  if (mo === null) return null;
  const part = Math.round(mo / PLAFOND_DE_LA_BASE_MO * 100);
  const tete = `Place de la base : ${mo} Mo sur les ${PLAFOND_DE_LA_BASE_MO} du plan gratuit (${part} %).`;
  const lourde = laPlusLourde(p);
  if (mo >= PLAFOND_DE_LA_BASE_MO) {
    return {
      texte: `${tete} Elle est pleine : Supabase la passe en lecture seule, plus aucun rendez-vous ni paiement ne s’enregistre. Il faut libérer de la place tout de suite.${lourde ? ` Le plus lourd : ${lourde}.` : ""}`,
      alerte: true,
      pleine: true,
      mo
    };
  }
  if (mo >= ALERTE_DE_LA_BASE_MO) {
    return {
      texte: `${tete} Au-delà de ${PLAFOND_DE_LA_BASE_MO} Mo, elle passe en lecture seule : plus aucun rendez-vous ni paiement ne s’enregistre.${lourde ? ` Le plus lourd : ${lourde}.` : ""}`,
      alerte: true,
      pleine: false,
      mo
    };
  }
  return { texte: tete, alerte: false, pleine: false, mo };
}
function alerteDuMatin(p) {
  const l = ligneDeLaPlace(p);
  if (!l || !l.alerte) return null;
  return l.pleine ? `La base est pleine (${l.mo} Mo sur ${PLAFOND_DE_LA_BASE_MO}) : plus aucun rendez-vous ni paiement ne s’enregistre. Système › Paramètres en dit le détail.` : `La base pèse ${l.mo} Mo sur ${PLAFOND_DE_LA_BASE_MO} : au-delà, plus aucun rendez-vous ni paiement ne s’enregistre. Système › Paramètres en dit le détail.`;
}

// src/shared/la-gamme-sort-du-stock-pur.ts
var SEUIL_DE_LA_GAMME_SANS_FICHE = 3;
var CATEGORIES_HORS_DU_STOCK = ["attentions"];
var nombreEnRayon = (v) => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.trim()) : NaN;
  return Number.isFinite(x) ? x : 0;
};
function laGammeEnRayon(o) {
  const parFiche = /* @__PURE__ */ new Map();
  for (const m of o.mouvements ?? []) {
    const id = String(m?.produitId ?? "");
    if (id) parFiche.set(id, (parFiche.get(id) ?? 0) + nombreEnRayon(m.quantite));
  }
  const rendu = /* @__PURE__ */ new Map();
  for (const p of o.produits ?? []) {
    if (!p || !p.id) continue;
    const compteur = Math.round(nombreEnRayon(p.stock) * 1e3) / 1e3;
    if (CATEGORIES_HORS_DU_STOCK.includes(String(p.categoryId ?? ""))) {
      rendu.set(p.id, { id: p.id, stock: compteur, seuil: 0, etat: compteur > 0 ? "en_rayon" : "rupture", horsDuStock: true });
      continue;
    }
    const siennes = (o.fiches ?? []).filter((f) => !!f && String(f.catalogProductId ?? "") === p.id && !!f.actif && String(f.branchId ?? "") === o.branchId);
    const stock = siennes.length ? Math.round(siennes.reduce((t, f) => t + (parFiche.get(f.id) ?? 0), 0) * 1e3) / 1e3 : compteur;
    const seuil = siennes.length ? siennes.reduce((t, f) => t + nombreEnRayon(f.seuilAlerte), 0) : SEUIL_DE_LA_GAMME_SANS_FICHE;
    const cible = siennes.reduce((t, f) => t + nombreEnRayon(f.stockCible), 0);
    const etat = siennes.length && stock === 0 && seuil === 0 && cible === 0 ? "non_suivi" : stock <= 0 ? "rupture" : stock <= seuil ? "sous_le_seuil" : "en_rayon";
    rendu.set(p.id, { id: p.id, stock, seuil, etat });
  }
  return rendu;
}
var NOMS_DU_MATIN_AU_PLUS = 3;
function nomDuProduitDit(nom) {
  const n = String(nom ?? "").replace(/\s+/g, " ").trim();
  return n.length > 40 ? `${n.slice(0, 39).trim()}…` : n;
}
var listeDite = (noms) => {
  const vus = noms.slice(0, NOMS_DU_MATIN_AU_PLUS);
  const reste = noms.length - vus.length;
  if (reste > 0) return `${vus.join(", ")} et ${reste === 1 ? "un autre" : `${reste} autres`}`;
  return vus.length > 1 ? `${vus.slice(0, -1).join(", ")} et ${vus[vus.length - 1]}` : vus.join("");
};
function pointDuStockDuMatin(lignes) {
  const tri = (etat) => [...new Set((lignes ?? []).filter((l) => !!l && l.etat === etat && !l.horsDuStock).map((l) => nomDuProduitDit(l.nom)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const rupture = tri("rupture");
  const seuil = tri("sous_le_seuil");
  if (!rupture.length && !seuil.length) return null;
  const produits = (n) => n === 1 ? "un produit" : `${n} produits`;
  const sousLeSeuil = (n, apres) => n === 1 ? `${apres ? "un" : "un produit"} sous son seuil` : `${apres ? n : `${n} produits`} sous leur seuil`;
  const parts = [
    rupture.length ? `${produits(rupture.length)} en rupture (${listeDite(rupture)})` : "",
    seuil.length ? `${sousLeSeuil(seuil.length, rupture.length > 0)} (${listeDite(seuil)})` : ""
  ].filter(Boolean);
  return {
    texte: `La Gamme : ${parts.join(" et ")}, à racheter dans Stock & Achats.`,
    ton: rupture.length ? "alerte" : "attention"
  };
}

// src/shared/conseil-du-matin-pur.ts
var VERSION_DU_CONSEIL = "2026-11-02-a";
var PRESSE_AU_PLUS = 5;
var CARTE_ANCIENNE_H = 24;
var LACUNES_DITES = {
  assistants: "le registre des professionnels",
  cartes: "les cartes",
  relais: "les relais",
  bilans: "les bilans",
  journal: "le journal",
  rdv: "les rendez-vous du jour",
  equipe: "l'équipe",
  depenses: "les dépenses",
  taches: "les tâches de la nuit",
  compteurs: "les compteurs de crédits",
  actives: "les clientes actives",
  reglages: "les réglages",
  envois: "les messages Meta",
  place: "la place de la base",
  gamme: "le stock de la Gamme",
  engagement: "les engagements du mois"
};
var MOTIFS_COURTS = {
  "deja-parti": ["déjà parti", "déjà partis"],
  confirme: ["confirmation déjà reçue", "confirmations déjà reçues"],
  ecrit: ["conversation ouverte", "conversations ouvertes"],
  rdv: ["rendez-vous qui ne tient plus", "rendez-vous qui ne tiennent plus"],
  pause: ["message d’un modèle en pause", "messages d’un modèle en pause"],
  autre: ["autre motif", "autres motifs"]
};
function motifCourt(detail) {
  const d = String(detail ?? "").replace(/^retenu par Opale : /, "");
  if (/^déjà parti/.test(d)) return "deja-parti";
  if (/^elle a déjà confirmé|^sa confirmation est partie/.test(d)) return "confirme";
  if (/^elle a écrit/.test(d)) return "ecrit";
  if (/^le rendez-vous|^l’heure du rendez-vous/.test(d)) return "rdv";
  if (/^le modèle .* est en pause/.test(d)) return "pause";
  return "autre";
}
var modeleSage = (m) => /^[a-z0-9_]{2,60}$/.test(String(m ?? "")) ? String(m) : null;
var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function jourDit(jourISO) {
  const d = /* @__PURE__ */ new Date(`${jourISO}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return jourISO;
  const j = d.getUTCDate();
  return `${JOURS[d.getUTCDay()]} ${j === 1 ? "1er" : j} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function dateDite(jourISO) {
  const d = /* @__PURE__ */ new Date(`${jourISO}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return jourISO;
  const j = d.getUTCDate();
  return `${j === 1 ? "1er" : j} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
var moisDit = (mois) => {
  const [a, m] = mois.split("-").map(Number);
  return Number.isFinite(a) && m >= 1 && m <= 12 ? `${MOIS[m - 1]} ${a}` : mois;
};
var pluriel = (n, un, plusieurs) => n > 1 ? plusieurs : un;
var nombreDit = (n, un, plusieurs) => `${n} ${pluriel(n, un, plusieurs)}`;
var capitale = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
var de = (nom) => /^[aeiouyhàâéèêîôûAEIOUYHÀÂÉÈÊÎÔÛ]/.test(nom) ? `d'${nom}` : `de ${nom}`;
function heureDite(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ""));
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return mi ? `${h} h ${String(mi).padStart(2, "0")}` : `${h} h`;
}
function prenomPropre(nom) {
  const p = String(nom ?? "").trim().split(/\s+/)[0] ?? "";
  return /^[\p{L}][\p{L}'-]{0,19}$/u.test(p) ? p : null;
}
function tacheDite(t) {
  const s = String(t ?? "").trim();
  if (!s || s.length > 60 || /\d{5,}/.test(s.replace(/[\s_-]/g, "")) || !/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(s)) return "une tâche du serveur";
  return `la tâche « ${s} »`;
}
var entier = (v) => typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
var nomDe = (id) => professionnel(id)?.nom ?? null;
function pointsQuiPressent(f, maintenantMs, livre) {
  const points = [];
  const r = reglagesComplets(f.reglagesAssistants ?? null);
  const heure = aCotonou(maintenantMs).heure;
  const manquees = [...new Set((f.lacunes ?? []).map((l) => LACUNES_DITES[l]).filter(Boolean))];
  if (manquees.length) points.push({ rang: 0, ton: "alerte", texte: `Saphir n'a pas pu lire ${manquees.join(", ")} ce matin : la page est incomplète.` });
  for (const t of f.tachesEnEchec ?? []) {
    const n = entier(t.echecs);
    if (n === 0) continue;
    points.push({ rang: 1, ton: "alerte", texte: `${capitale(tacheDite(t.tache))} a échoué ${n === 1 ? "une fois" : `${n} fois`} depuis hier matin.` });
  }
  const place = alerteDuMatin(f.placeDeLaBase);
  if (place) points.push({ rang: 1, ton: "alerte", texte: place });
  for (const p of PROFESSIONNELS) {
    if (!passeAuTrone(p)) continue;
    const a = (f.assistants ?? []).find((x) => x.id === p.id);
    if (!a || !a.aUnJeton) continue;
    const e = etatDe({ aUnJeton: a.aUnJeton, vuLe: a.vuLe ?? null, etat: a.etat ?? {} }, maintenantMs, r);
    if (e.etat === "empeche") points.push({ rang: 2, ton: "alerte", texte: `${p.nom} est ${e.detail}.` });
    else if (e.etat === "endormi" && dansLaVeille(heure, r)) {
      points.push({ rang: 2, ton: "alerte", texte: e.detail.startsWith("endormi depuis ") ? `${p.nom} dort ${e.detail.slice("endormi ".length)}.` : `${p.nom} dort : ${e.detail}.` });
    }
  }
  const vieilles = /* @__PURE__ */ new Map();
  for (const c of f.cartes ?? []) {
    if (!decisionEnAttente({ tranchee: c.tranchee ?? null, echeance: c.echeance ?? null }, maintenantMs)) continue;
    const ne = Date.parse(c.creeLe);
    if (!Number.isFinite(ne) || maintenantMs - ne < CARTE_ANCIENNE_H * 36e5) continue;
    const qui = nomDe(c.assistant) ?? "un professionnel";
    vieilles.set(qui, (vieilles.get(qui) ?? 0) + 1);
  }
  for (const [qui, n] of vieilles) {
    points.push({ rang: 3, ton: "attention", texte: `${n === 1 ? "Une carte attend" : `${n} cartes attendent`} depuis plus d'un jour chez ${qui}.` });
  }
  if (livre.alerte !== "ok") {
    points.push({
      rang: 4,
      ton: livre.alerte === "depasse" ? "alerte" : "attention",
      texte: `Les crédits de la Maison : ${dollarsDits(livre.totalUsd)} sur ${livre.enveloppeUsd} $ en ${moisDit(livre.mois)}.`
    });
  }
  for (const l of livre.lignes) {
    if (l.alerte === "ok") continue;
    points.push({
      rang: 4,
      ton: l.alerte === "depasse" ? "alerte" : "attention",
      texte: l.alerte === "depasse" ? `${l.nom} a dépassé son plafond : ${dollarsDits(l.usd)} sur ${dollarsDits(l.plafond)}.` : `${l.nom} approche de son plafond : ${dollarsDits(l.usd)} sur ${dollarsDits(l.plafond)}.`
    });
  }
  const hierDeCotonou = aCotonou(maintenantMs - 864e5).dateISO;
  const grenat = (f.bilans ?? []).find((b) => b.assistant === "grenat" && b.jour === hierDeCotonou);
  if (grenat) {
    const c = grenat.comptes ?? {};
    const ouverts = [
      entier(c.aClore) ? nombreDit(entier(c.aClore), "rendez-vous resté ouvert", "rendez-vous restés ouverts") : "",
      entier(c.aRevoir) ? nombreDit(entier(c.aRevoir), "facture à revoir", "factures à revoir") : "",
      entier(c.alarmes) ? nombreDit(entier(c.alarmes), "pièce payée effacée", "pièces payées effacées") : ""
    ].filter(Boolean);
    if (ouverts.length) points.push({ rang: entier(c.alarmes) ? 1 : 3, ton: entier(c.alarmes) ? "alerte" : "attention", texte: `La journée d'hier n'est pas close : ${ouverts.join(", ")}.` });
  }
  for (const p of f.envoisMeta?.enPause ?? []) {
    const m = modeleSage(p.modele);
    if (m && p.parOpale) points.push({ rang: 2, ton: "alerte", texte: `Opale a mis en pause le modèle ${m} : ses messages revenaient non remis.` });
  }
  const dep = entier(f.depensesAValider);
  if (dep > 0) points.push({ rang: 5, ton: "attention", texte: dep === 1 ? "Une dépense attend sa validation." : `${dep} dépenses attendent leur validation.` });
  const gamme = pointDuStockDuMatin(f.gammeEnRayon);
  if (gamme) points.push({ rang: 5, ton: gamme.ton, texte: gamme.texte });
  const places = (f.cartes ?? []).filter((c) => c.genre === "place-tenue" && decisionEnAttente({ tranchee: c.tranchee ?? null, echeance: c.echeance ?? null }, maintenantMs)).length;
  if (places > 0) points.push({ rang: 6, ton: "attention", texte: `${places === 1 ? "Une place tenue attend" : `${places} places tenues attendent`} une réponse.` });
  return points.sort((a, b) => a.rang - b.rang);
}
var PORTES_DITES = {
  trone: "au Trône",
  assistant: "par les assistants",
  couronne: "depuis Ma Couronne",
  automate: "par l'automate WhatsApp",
  serveur: "par le serveur",
  site: "depuis le site",
  comptoir: "au comptoir"
};
function hier(f, jour, jourDHier) {
  const lignes = [];
  const parPorte = /* @__PURE__ */ new Map();
  for (const [porte, n] of Object.entries(f.gestesHier ?? {})) {
    const c = entier(n);
    if (!c) continue;
    const dite = PORTES_DITES[porte] ?? "ailleurs";
    parPorte.set(dite, (parPorte.get(dite) ?? 0) + c);
  }
  const total = [...parPorte.values()].reduce((a, b) => a + b, 0);
  if (total === 0) lignes.push("Hier, aucun geste au journal.");
  else {
    const detail = [...parPorte.entries()].sort((a, b) => b[1] - a[1]).map(([dite, n]) => `${n} ${dite}`).join(", ");
    lignes.push(`Hier, ${nombreDit(total, "geste", "gestes")} au journal : ${detail}.`);
  }
  const COMPTES_DITS = [
    ["lus", "lu", "lus"],
    ["repondus", "réponse", "réponses"],
    ["pouces", "pouce", "pouces"],
    ["rdvPoses", "rendez-vous posé", "rendez-vous posés"],
    ["depenses", "dépense", "dépenses"],
    ["cartes", "carte", "cartes"],
    ["relais", "relais", "relais"],
    ["publications", "publication", "publications"],
    /* La clôture de Grenat (4 novembre 2026) : ce qu'il a fait seul, ce qui est resté ouvert. */
    ["papiers", "papier envoyé", "papiers envoyés"],
    ["honores", "rendez-vous passé honoré", "rendez-vous passés honorés"],
    ["relies", "facture reliée", "factures reliées"],
    ["aClore", "rendez-vous resté ouvert", "rendez-vous restés ouverts"],
    ["aRevoir", "facture à revoir", "factures à revoir"],
    ["alarmes", "pièce payée effacée", "pièces payées effacées"]
  ];
  const parQui = /* @__PURE__ */ new Map();
  for (const b of f.bilans ?? []) {
    if (b.jour !== jour && b.jour !== jourDHier) continue;
    if (!nomDe(b.assistant)) continue;
    const deja = parQui.get(b.assistant);
    if (!deja || String(b.jour) > String(deja.jour)) parQui.set(b.assistant, b);
  }
  for (const [id, b] of parQui) {
    const comptes = b.comptes ?? {};
    const parts = COMPTES_DITS.map(([k, un, plusieurs]) => [entier(comptes[k]), un, plusieurs]).filter(([n]) => n > 0).map(([n, un, plusieurs]) => nombreDit(n, un, plusieurs));
    lignes.push(`Le bilan ${de(nomDe(id))} : ${parts.length ? parts.join(", ") : "rien à compter"}.`);
  }
  const relies = PROFESSIONNELS.filter((p) => passeAuTrone(p) && (f.assistants ?? []).some((a) => a.id === p.id && a.aUnJeton));
  if (relies.length && parQui.size === 0) lignes.push("Aucun bilan déposé ce matin.");
  const rh = entier(f.relais?.hier);
  const rt = entier(f.relais?.aTraiter);
  if (rh === 0 && rt === 0) lignes.push("Aucun relais hier.");
  else lignes.push(`${capitale(nombreDit(rh, "relais", "relais"))} entre professionnels hier${rt ? `, ${rt} encore à traiter` : ""}.`);
  return lignes;
}
function messagesMetaDuJour(e) {
  if (!e) return [];
  const lignes = [];
  const soir = entier(e.rappelsDuSoir);
  const salle = entier(e.enSalle);
  const h = typeof e.heureDuRappel === "number" && e.heureDuRappel >= 9 && e.heureDuRappel <= 19 ? `${Math.round(e.heureDuRappel)} h` : null;
  const part = [];
  if (soir) part.push(`${nombreDit(soir, "rappel de la veille partira", "rappels de la veille partiront")} ce soir${h ? ` dès ${h}` : ""}`);
  if (salle) part.push(`${nombreDit(salle, "message attend", "messages attendent")} déjà en salle`);
  lignes.push(part.length ? `Messages Meta : ${part.join(", ")}.` : "Messages Meta : rien de prévu ce soir pour le moment.");
  const parMotif = /* @__PURE__ */ new Map();
  for (const r of e.retenus ?? []) {
    const m = motifCourt(r);
    parMotif.set(m, (parMotif.get(m) ?? 0) + 1);
  }
  const retenus = [...parMotif.values()].reduce((a, b) => a + b, 0);
  if (retenus) {
    const detail = [...parMotif.entries()].sort((a, b) => b[1] - a[1]).map(([m, n]) => nombreDit(n, MOTIFS_COURTS[m][0], MOTIFS_COURTS[m][1])).join(", ");
    lignes.push(`Opale a retenu ${nombreDit(retenus, "message", "messages")} depuis hier : ${detail}.`);
  }
  const arretes = entier(e.arretes);
  if (arretes) lignes.push(`${capitale(nombreDit(arretes, "message arrêté", "messages arrêtés"))} d'avance par la direction depuis hier.`);
  const pauses = (e.enPause ?? []).map((p) => modeleSage(p.modele)).filter((m) => !!m);
  if (pauses.length) lignes.push(`En pause : ${pauses.join(", ")}.`);
  return lignes;
}
function aujourdhui(f) {
  const meta = messagesMetaDuJour(f.envoisMeta);
  const rdvs = (f.rdvDuJour ?? []).filter((r) => String(r.status ?? "") !== "annulé");
  if (rdvs.length === 0) return ["Aucun rendez-vous aujourd'hui.", ...meta];
  const heures = rdvs.map((r) => String(r.time ?? "")).filter((t) => heureDite(t)).sort();
  const premiere = heures.length ? heureDite(heures[0]) : null;
  const lignes = [`${capitale(nombreDit(rdvs.length, "rendez-vous", "rendez-vous"))} aujourd'hui${premiere ? `, le premier à ${premiere}` : ""}.`];
  const parFauteuil = /* @__PURE__ */ new Map();
  for (const r of rdvs) {
    const p = prenomPropre(f.equipe?.[String(r.master ?? "")]) ?? "sans maître nommé";
    parFauteuil.set(p, (parFauteuil.get(p) ?? 0) + 1);
  }
  lignes.push(`Par fauteuil : ${[...parFauteuil.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([p, n]) => `${p} ${n}`).join(", ")}.`);
  return [...lignes, ...meta];
}
function lesDix(f, maintenantMs) {
  const r = reglagesComplets(f.reglagesAssistants ?? null);
  return PROFESSIONNELS.map((p) => {
    const porteurs = p.porteurs.map((k) => PORTEURS[k].prenom).join(" et ");
    const base = { id: p.id, nom: p.nom, tient: p.tient, porteurs };
    if (passeAuTrone(p)) {
      const a = (f.assistants ?? []).find((x) => x.id === p.id);
      if (!a || !a.aUnJeton) return { ...base, dit: "Pas encore relié au Trône.", ton: "calme" };
      const e = etatDe({ aUnJeton: true, vuLe: a.vuLe ?? null, etat: a.etat ?? {} }, maintenantMs, r);
      const loin = a.loinDepuis && Number.isFinite(Date.parse(a.loinDepuis)) ? " Mode « Je suis loin »." : "";
      if (e.etat === "eveille") return { ...base, dit: `En veille, ${e.detail}.${loin}`, ton: "ok" };
      const alerte = e.etat === "empeche" || dansLaVeille(aCotonou(maintenantMs).heure, r);
      return { ...base, dit: `${capitale(e.detail)}.${loin}`, ton: alerte ? "alerte" : "calme" };
    }
    return { ...base, dit: `${capitale(STATUT_DIT[p.statut])}, ${p.ouDit}.`, ton: p.statut === "en-ligne" ? "ok" : "calme" };
  });
}
function lundi(f, jour) {
  if (typeof f.actives90 !== "number" || !Number.isFinite(f.actives90) || f.actives90 < 0) return null;
  const n = Math.round(f.actives90);
  const c = f.conseil?.actives90;
  const depart = typeof c?.depart === "number" && Number.isFinite(c.depart) && c.depart >= 0 ? Math.round(c.depart) : null;
  const cibles = (Array.isArray(c?.cibles) ? c.cibles : []).filter((x) => !!x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.le)) && typeof x.valeur === "number" && Number.isFinite(x.valeur) && x.valeur > 0).sort((a, b) => a.le.localeCompare(b.le));
  const cible = cibles.find((x) => x.le >= jour) ?? null;
  let dit = `Le chiffre du lundi : ${nombreDit(n, "cliente active", "clientes actives")} à 90 jours.`;
  if (depart !== null) dit += ` Au départ : ${depart}.`;
  if (cible) dit += ` Cible au ${dateDite(cible.le)} : ${Math.round(cible.valeur)}.`;
  return { actives90: n, dit };
}
function ecrisLeConseil(f, maintenantMs) {
  const c = aCotonou(maintenantMs);
  const jour = c.dateISO;
  const jourDHier = aCotonou(maintenantMs - 864e5).dateISO;
  const livre = livreDuMois(f.compteurs ?? {}, moisDeCotonou(maintenantMs), f.livre ?? null);
  const points = pointsQuiPressent(f, maintenantMs, livre);
  const presse = points.slice(0, PRESSE_AU_PLUS).map(({ texte, ton }) => ({ texte, ton }));
  if (points.length > PRESSE_AU_PLUS) {
    const reste = points.length - (PRESSE_AU_PLUS - 1);
    presse[PRESSE_AU_PLUS - 1] = { texte: `Et ${reste} autres points, dans Les assistants.`, ton: "attention" };
  }
  const alertes = livre.lignes.filter((l) => l.alerte !== "ok").map((l) => `${l.nom} : ${dollarsDits(l.usd)} sur ${dollarsDits(l.plafond)}.`);
  const part = Math.round(livre.partDeLEnveloppe * 100);
  const n = points.length;
  return {
    jour,
    titre: "Le Conseil du matin",
    jourDit: jourDit(jour),
    ecritLe: new Date(maintenantMs).toISOString(),
    version: VERSION_DU_CONSEIL,
    presse,
    pressentEnTout: n,
    hier: hier(f, jour, jourDHier),
    aujourdhui: aujourdhui(f),
    dix: lesDix(f, maintenantMs),
    credits: {
      mois: livre.mois,
      totalUsd: livre.totalUsd,
      enveloppeUsd: livre.enveloppeUsd,
      dit: `${capitale(moisDit(livre.mois))} : ${dollarsDits(livre.totalUsd)} sur ${livre.enveloppeUsd} $ (${part} %).`,
      alertes
    },
    lundi: c.jour === 1 ? lundi(f, jour) : null,
    revue: jour.endsWith("-01") ? "La revue du mois, aujourd'hui, à deux : trente minutes avec Saphir." : null,
    engagement: f.engagementDuPremier || null,
    notification: {
      titre: "Le Conseil du matin",
      corps: n === 0 ? "Rien ne presse ce matin. La page vous attend dans Les assistants." : n === 1 ? "Un point presse ce matin." : `${n} points pressent ce matin.`
    }
  };
}

// src/shared/heures-des-rappels-pur.ts
var HEURES_DES_RAPPELS_PAR_DEFAUT = { premier: 18, second: 19 };
var PREMIERE_HEURE_DES_RAPPELS = 9;
var DERNIERE_HEURE_DES_RAPPELS = 19;
function heuresDesRappels(cfg) {
  const heure = (v) => {
    if (typeof v !== "number" && typeof v !== "string") return null;
    const x = Number(v);
    return v !== "" && Number.isInteger(x) && x >= PREMIERE_HEURE_DES_RAPPELS && x <= DERNIERE_HEURE_DES_RAPPELS ? x : null;
  };
  const premier = heure(cfg?.rappelPremier) ?? HEURES_DES_RAPPELS_PAR_DEFAUT.premier;
  const brut = cfg?.rappelSecond;
  const second = brut === void 0 || brut === null ? HEURES_DES_RAPPELS_PAR_DEFAUT.second : heure(brut);
  return { premier, second: second !== null && second > premier ? second : null };
}
function rappelDeLaVeilleSeTait(a) {
  const oui = typeof a.confirmeeParLaClienteLe === "string" && a.confirmeeParLaClienteLe.trim().length > 0;
  const suggere = typeof a.suggereLe === "string" && a.suggereLe.trim().length > 0;
  if (!suggere) return oui;
  if (!oui) return true;
  const t = Date.parse(`${String(a.date ?? "")}T12:00:00Z`);
  if (!Number.isFinite(t)) return true;
  return String(a.confirmeeParLaClienteLe).slice(0, 10) >= new Date(t - 3 * 864e5).toISOString().slice(0, 10);
}

// src/shared/clients-pur.ts
var estDePassage = (c) => c.dePassage === true;
var horsDesTetes = (c) => estDePassage(c) || c.payeuseSeulement === true;
var aDefaitSesLocks = (c) => c.locksDefaits === true;

// src/shared/agenda-pur.ts
var PREMIER_RENDEZ_VOUS_MIN = 8 * 60 + 30;

// src/shared/occupation-pur.ts
var midi = (j) => Date.UTC(Number(j.slice(0, 4)), Number(j.slice(5, 7)) - 1, Number(j.slice(8, 10)), 12);
var enIso = (t) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
};
var plusJours = (j, n) => enIso(midi(j) + n * 864e5);

// src/shared/chiffres-du-mois-pur.ts
var jourDe = (d) => String(d ?? "").slice(0, 10);
var TETES_ACTIVES_JOURS = 90;
var teteEcartee = (c) => !!c && (horsDesTetes(c) || aDefaitSesLocks(c) && !c.resteDeLaMaison);
function clientesActives(rdvs, aujourdhui2, jours, fiches) {
  const depuis = plusJours(jourDe(aujourdhui2), -(Math.max(1, Math.floor(jours)) - 1));
  const parId = new Map(fiches.map((c) => [c.id, c]));
  const tetes = /* @__PURE__ */ new Set();
  for (const a of rdvs) {
    const j = jourDe(a.date);
    if (a.status !== "honoré" || !a.clientId || j < depuis || j > aujourdhui2) continue;
    if (teteEcartee(parId.get(a.clientId))) continue;
    tetes.add(a.clientId);
  }
  return tetes.size;
}

// src/shared/cle-du-cron-pur.ts
var memeCle = (a, b) => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};
var noteLeRefus = (porte, attendue, recue) => {
  console.error(`${porte} : clé refusée`, { attendueLg: attendue.length, recueLg: recue.length });
};

// src/shared/la-dime-pur.ts
var PREFIXE_DU_VERSEMENT_DE_DIME = "plv-dime-";
var aPlatDime = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
var estUneDime = (p) => String(p.id ?? "").startsWith(PREFIXE_DU_VERSEMENT_DE_DIME) || aPlatDime(p.motif) === "dime";
function moisPrecedent(mk) {
  const [y, m] = String(mk).split("-").map(Number);
  if (!y || !m) return "";
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
var moisAcquitte = (p) => String(p.dime?.mois ?? "").match(/^\d{4}-\d{2}$/) ? String(p.dime?.mois) : moisPrecedent(String(p.date ?? "").slice(0, 7));
var LIGNE_DU_CONSEIL = "Un engagement du 1er à honorer.";
function ligneDuConseil(o) {
  const d = o.dime;
  if (!d || d.mois !== moisPrecedent(o.moisCourant) || d.etat !== "arretee" || !(d.dimeXof > 0)) return null;
  return Math.round(o.verseXof) < d.dimeXof ? LIGNE_DU_CONSEIL : null;
}
var verseePourLeMois = (prelevements, branchId, mois) => Math.round(prelevements.filter((p) => (p.branchId === void 0 || p.branchId === branchId) && estUneDime(p) && moisAcquitte(p) === mois).reduce((s, p) => s + (Number(p.amountXof) || 0), 0));

// scripts/serveur/conseil-du-matin.ts
var VERSION = "2026-12-15-a";
var ADRESSE = "/trone/#/assistants";
var ETIQUETTE = "mnd-conseil";
var ENVOI_MAX_MS = 8e3;
var PAGE = 1e3;
var PAGES_AU_PLUS = 20;
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS"
};
var json = (corps, status = 200) => new Response(JSON.stringify(corps), { status, headers: { ...CORS, "content-type": "application/json" } });
var dis = (quoi, plus = {}) => console.log(JSON.stringify({ fonction: "conseil-du-matin", quoi, ...plus }));
var minuitDe = (jourISO) => new Date(Date.parse(`${jourISO}T00:00:00Z`) - 60 * 6e4).toISOString();
var moinsDesJours = (jourISO, n) => new Date(Date.parse(`${jourISO}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
async function parPages(requete) {
  const tout = [];
  for (let i = 0; i < PAGES_AU_PLUS; i += 1) {
    const { data, error } = await requete(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(String(error?.message ?? error));
    const lot = data ?? [];
    tout.push(...lot);
    if (lot.length < PAGE) break;
  }
  return tout;
}
var SERVICE_D_ESSAI = "doiqyq0g0m";
var rdvDEssai = (d, essais) => Array.isArray(d?.serviceIds) && (d?.serviceIds).includes(SERVICE_D_ESSAI) || essais.has(String(d?.clientId ?? ""));
async function litLesFaits(sb, maintenantMs) {
  const lacunes = [];
  const essaie = async (cle, defaut, f) => {
    try {
      return await f();
    } catch (e) {
      lacunes.push(cle);
      dis("lecture manquée", { cle, motif: String(e?.message ?? e).slice(0, 80) });
      return defaut;
    }
  };
  const c = aCotonou(maintenantMs);
  const jour = c.dateISO;
  const hier2 = aCotonou(maintenantMs - 864e5).dateISO;
  const debutHier = minuitDe(hier2);
  const debutJour = minuitDe(jour);
  const maintenant = new Date(maintenantMs).toISOString();
  const essais = await essaie("essais", /* @__PURE__ */ new Set(), async () => new Set((await parPages((de2, a) => sb.from("clients").select("id").eq("data->>essai", "true").order("id").range(de2, a))).map((l) => String(l.id))));
  const documents = await essaie("compteurs", {}, async () => {
    const { data, error } = await sb.from("documents").select("key, data").in("key", ["mnd_settings", ...CLES_DES_COMPTEURS]);
    if (error) throw new Error(error.message);
    return Object.fromEntries((data ?? []).map((d) => [String(d.key), d.data ?? null]));
  });
  const reglages = documents.mnd_settings ?? {};
  const compteurs = Object.fromEntries(CLES_DES_COMPTEURS.map((k) => [k, documents[k] ?? null]));
  const [assistants, cartes, relaisHier, relaisATraiter, bilans, gestes, rdvs, equipe, depenses, taches] = await Promise.all([
    essaie("assistants", [], async () => {
      const { data, error } = await sb.from("assistants").select("*").order("id");
      if (error) throw new Error(error.message);
      return (data ?? []).map((a) => ({
        id: String(a.id),
        nom: typeof a.nom === "string" ? a.nom : null,
        aUnJeton: !!a.empreinte,
        vuLe: a.vu_le ?? null,
        etat: a.etat ?? {},
        loinDepuis: a.loin_depuis ?? null
      }));
    }),
    essaie("cartes", [], async () => (await parPages((de2, a) => sb.from("assistants_decisions").select("id, assistant, genre, cree_le, echeance, tranchee").is("tranchee", null).order("id").range(de2, a))).map((d) => ({ assistant: String(d.assistant), genre: String(d.genre), creeLe: String(d.cree_le), echeance: d.echeance ?? null, tranchee: null }))),
    essaie("relais", 0, async () => (await parPages((de2, a) => sb.from("assistants_relais").select("id").gte("quand", debutHier).lt("quand", debutJour).order("id").range(de2, a))).length),
    essaie("relais", 0, async () => (await parPages((de2, a) => sb.from("assistants_relais").select("id, perime_le").is("traite_le", null).order("id").range(de2, a))).filter((r) => !r.perime_le || String(r.perime_le) > maintenant).length),
    essaie("bilans", [], async () => {
      const { data, error } = await sb.from("assistants_bilans").select("assistant, jour, comptes").in("jour", [hier2, jour]);
      if (error) throw new Error(error.message);
      return (data ?? []).map((b) => ({ assistant: String(b.assistant), jour: String(b.jour).slice(0, 10), comptes: b.comptes ?? {} }));
    }),
    essaie("journal", {}, async () => {
      const lignes = await parPages((de2, a) => sb.from("journal_gestes").select("id, data").gte("data->>quand", debutHier).lt("data->>quand", debutJour).order("id").range(de2, a));
      const parPorte = {};
      for (const g of lignes) {
        const p = String(g.data?.porte ?? "trone");
        parPorte[p] = (parPorte[p] ?? 0) + 1;
      }
      return parPorte;
    }),
    essaie("rdv", [], async () => (await parPages((de2, a) => sb.from("appointments").select("id, data").eq("data->>date", jour).order("id").range(de2, a))).filter((r) => !rdvDEssai(r.data, essais)).map((r) => ({ time: r.data?.time, master: r.data?.master, status: r.data?.status }))),
    essaie("equipe", {}, async () => Object.fromEntries((await parPages((de2, a) => sb.from("team").select("id, data").order("id").range(de2, a))).map((t) => [String(t.id), String(t.data?.name ?? "")]))),
    essaie("depenses", 0, async () => (await parPages((de2, a) => sb.from("expenses").select("id").eq("data->validation->>etat", "attente").order("id").range(de2, a))).length),
    essaie("taches", [], async () => {
      const { data, error } = await sb.rpc("conseil_taches_en_echec", { depuis: new Date(maintenantMs - 864e5).toISOString() });
      if (error) throw new Error(error.message);
      return (data ?? []).map((t) => ({ tache: t.tache, echecs: t.echecs }));
    })
  ]);
  const envoisMeta = await essaie("envois", null, async () => {
    const demain = aCotonou(maintenantMs + 864e5).dateISO;
    const { data: cfg, error: errCfg } = await sb.from("documents").select("data").eq("key", "mnd_auto_config").maybeSingle();
    if (errCfg) throw new Error(errCfg.message);
    const heures = heuresDesRappels(cfg?.data ?? null);
    const deDemain = await parPages((de2, a) => sb.from("appointments").select("id, data").eq("data->>date", demain).order("id").range(de2, a));
    const rappelsDuSoir = deDemain.filter((r) => {
      const s = String(r.data?.status ?? "");
      return s !== "annulé" && s !== "honoré" && !rappelDeLaVeilleSeTait(r.data ?? {});
    }).length;
    const lignes = await parPages((de2, a) => sb.from("envois").select("id, data").gte("data->>quand", debutHier).order("id").range(de2, a));
    const enAttente = await parPages((de2, a) => sb.from("envois").select("id").eq("data->>statut", "en-attente").order("id").range(de2, a));
    const retenus = lignes.filter((l) => String(l.data?.statut ?? "") === "périmé" && String(l.data?.detail ?? "").startsWith("retenu par Opale")).map((l) => String(l.data?.detail ?? ""));
    const arretes = lignes.filter((l) => String(l.data?.statut ?? "") === "écarté" && !!l.data?.arretDAvance).length;
    const { data: pauses, error: errP } = await sb.from("modeles_en_pause").select("id, data").range(0, 499);
    const enPause = errP ? [] : (pauses ?? []).filter((p) => p.data?.enPause === true).map((p) => ({ modele: String(p.data?.modele ?? p.id ?? ""), parOpale: p.data?.parOpale === true }));
    return { rappelsDuSoir, heureDuRappel: heures.premier, enSalle: enAttente.length, retenus, arretes, enPause };
  });
  const placeDeLaBase = await essaie("place", null, async () => {
    const { data, error } = await sb.rpc("place_de_la_base");
    if (error) throw new Error(error.message);
    return data ?? null;
  });
  const gammeEnRayon = await essaie("gamme", null, async () => {
    const produits = await parPages((de2, a) => sb.from("catalog_products").select("id, branch_id, data").order("id").range(de2, a));
    const fiches = await parPages((de2, a) => sb.from("stock_produits").select("id, data").order("id").range(de2, a));
    const mouvements = await parPages((de2, a) => sb.from("stock_mouvements").select("id, data").order("id").range(de2, a));
    const lues = fiches.map((l) => ({ ...l.data ?? {}, id: String(l.id) }));
    const journal = mouvements.map((l) => l.data ?? {});
    const rendu = [];
    for (const maison of [...new Set(produits.map((p) => String(p.branch_id ?? "")))]) {
      const siens = produits.filter((p) => String(p.branch_id ?? "") === maison);
      const enRayon = laGammeEnRayon({
        produits: siens.map((p) => ({ id: String(p.id), stock: p.data?.stock, categoryId: p.data?.categoryId })),
        fiches: lues,
        mouvements: journal,
        branchId: maison
      });
      for (const p of siens) {
        const e = enRayon.get(String(p.id));
        if (e) rendu.push({ nom: String(p.data?.name ?? ""), etat: e.etat, ...e.horsDuStock ? { horsDuStock: true } : {} });
      }
    }
    return rendu;
  });
  const engagementDuPremier = await essaie("engagement", null, async () => {
    const { data: eq, error: errEq } = await sb.from("documents").select("data").eq("key", "mnd_equilibre_du_dirigeant").maybeSingle();
    if (errEq) throw new Error(errEq.message);
    const dimes = eq?.data?.dimes ?? [];
    const moisCourant = jour.slice(0, 7);
    const dime = Array.isArray(dimes) ? dimes.find((d) => d && d.mois === moisPrecedent(moisCourant)) : void 0;
    if (!dime || dime.etat !== "arretee") return null;
    const { data: plv, error: errPlv } = await sb.from("prelevements").select("id, data").gte("data->>date", `${dime.mois}-01`).limit(1e3);
    if (errPlv) throw new Error(errPlv.message);
    const lignes = (plv ?? []).map((l) => ({ ...l.data ?? {}, id: String(l.id) }));
    const branchId = String(dime.branchId ?? "");
    const verse = verseePourLeMois(branchId ? lignes : lignes.map((l) => ({ ...l, branchId: void 0 })), branchId, dime.mois);
    return ligneDuConseil({ moisCourant, dime, verseXof: verse });
  });
  let actives90 = null;
  if (c.jour === 1) {
    actives90 = await essaie("actives", null, async () => {
      const lignes = await parPages((de2, a) => sb.from("appointments").select("id, data").eq("data->>status", "honoré").gt("data->>date", moinsDesJours(jour, TETES_ACTIVES_JOURS)).lte("data->>date", jour).order("id").range(de2, a));
      const fiches = (await parPages((de2, a) => sb.from("clients").select("id, dePassage:data->dePassage, locksDefaits:data->locksDefaits, resteDeLaMaison:data->resteDeLaMaison").order("id").range(de2, a))).map((f) => ({ id: String(f.id), dePassage: f.dePassage === true, locksDefaits: f.locksDefaits === true, resteDeLaMaison: f.resteDeLaMaison === true }));
      const rdvs2 = lignes.filter((r) => !rdvDEssai(r.data, essais)).map((r) => ({ clientId: String(r.data?.clientId ?? ""), date: String(r.data?.date ?? ""), status: String(r.data?.status ?? "") }));
      return clientesActives(rdvs2, jour, TETES_ACTIVES_JOURS, fiches);
    });
  }
  return {
    assistants,
    cartes,
    relais: { hier: relaisHier, aTraiter: relaisATraiter },
    bilans,
    gestesHier: gestes,
    rdvDuJour: rdvs,
    equipe,
    depensesAValider: depenses,
    tachesEnEchec: taches,
    compteurs,
    reglagesAssistants: reglages.assistants ?? null,
    livre: reglages.livreDesCredits ?? null,
    conseil: reglages.conseil ?? null,
    actives90,
    envoisMeta,
    placeDeLaBase,
    engagementDuPremier,
    gammeEnRayon,
    lacunes: [...new Set(lacunes)]
  };
}
async function notifieLesSouverains(sb, url, service, page) {
  const { data } = await sb.from("staff").select("user_id").eq("role", "souverain");
  const ids = [...new Set((data ?? []).map((s) => String(s.user_id ?? "")).filter(Boolean))];
  let envoyes = 0;
  for (const userId of ids) {
    try {
      const r = await fetch(`${url}/functions/v1/push-notify`, {
        method: "POST",
        signal: AbortSignal.timeout(ENVOI_MAX_MS),
        headers: { "content-type": "application/json", authorization: `Bearer ${service}` },
        body: JSON.stringify({ mode: "to-staff", userId, title: page.notification.titre, body: page.notification.corps, url: ADRESSE, tag: ETIQUETTE })
      });
      const lu = await r.json().catch(() => ({}));
      envoyes += Number(lu.sent ?? 0) || 0;
    } catch (e) {
      dis("notification en échec", { motif: String(e?.message ?? e).slice(0, 80) });
    }
  }
  return envoyes;
}
var laCleRecue = (req) => (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
async function laPorte(sb, req, service) {
  const cle = laCleRecue(req);
  if (!cle) return null;
  if (service && memeCle(cle, service)) return "cron";
  const { data: lu } = await sb.auth.getUser(cle);
  const uid = lu?.user?.id;
  if (!uid) return null;
  const { data: staff } = await sb.from("staff").select("user_id, role").eq("user_id", uid).eq("role", "souverain").maybeSingle();
  return staff ? "souverain" : null;
}
async function laSourceDuCorps(req) {
  try {
    const d = await req.clone().json();
    return typeof d?.source === "string" ? d.source : "";
  } catch {
    return "";
  }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method === "GET") return json({ ok: true, fonction: "conseil-du-matin", version: VERSION });
  if (req.method !== "POST") return json({ ok: false, motif: "POST seulement", version: VERSION }, 405);
  const url = (Deno.env.get("SUPABASE_URL") ?? "").trim();
  const service = (Deno.env.get("CLE_SERVICE") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
  if (!url || !service) return json({ ok: false, motif: "environnement", version: VERSION }, 500);
  const sb = createClient(url, service);
  try {
    const porte = await laPorte(sb, req, service);
    if (!porte) noteLeRefus("conseil-du-matin", service, laCleRecue(req));
    if (!porte) return json({ ok: false, motif: "reserve-au-cron-et-aux-souverains", version: VERSION }, 403);
    const source = porte === "cron" && await laSourceDuCorps(req) === "essai" ? "essai" : porte;
    const maintenantMs = Date.now();
    const faits = await litLesFaits(sb, maintenantMs);
    const page = ecrisLeConseil(faits, maintenantMs);
    const { data: avant } = await sb.from("conseil_du_matin").select("page").eq("jour", page.jour).maybeSingle();
    let notifieLe = (avant?.page ?? null)?.notifieLe ?? null;
    let notifies = 0;
    if (source === "cron" && !notifieLe) {
      notifies = await notifieLesSouverains(sb, url, service, page);
      notifieLe = new Date(maintenantMs).toISOString();
    }
    const ecrite = { ...page, notifieLe };
    const { error } = await sb.from("conseil_du_matin").upsert(
      { jour: page.jour, page: ecrite, version: VERSION, ecrit_le: page.ecritLe },
      { onConflict: "jour" }
    );
    if (error) {
      dis("page non écrite", { motif: String(error.message ?? "").slice(0, 80) });
      return json({ ok: false, motif: "ecriture", version: VERSION }, 500);
    }
    dis("page écrite", { jour: page.jour, source, pressent: page.pressentEnTout, notifies, lacunes: faits.lacunes ?? [] });
    return json({ ok: true, version: VERSION, jour: page.jour, source, pressent: page.pressentEnTout, notifies, lacunes: faits.lacunes ?? [] });
  } catch (e) {
    dis("erreur", { motif: String(e?.message ?? e).slice(0, 120) });
    return json({ ok: false, motif: "erreur", version: VERSION }, 500);
  }
});
