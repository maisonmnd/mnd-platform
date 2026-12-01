// @ts-nocheck : fichier REGROUPÉ, ne pas modifier à la main.
/* ═══════════════════════════════════════════════════════════════════
   RECEPTION-WA : l'assistant de la Maison qui répond sur WhatsApp.

   Fichier fabriqué par `node scripts/reception-wa-serveur.mjs` depuis
   `scripts/serveur/reception-wa.ts` et les modules purs du dépôt (la voix
   et les règles de « Proposer une réponse », la grille tarifaire du site) :
   on ne le corrige jamais ici, on corrige le dépôt et on refait le fichier.

   Appelée par whatsapp-automate seul, quand son juge se tait : Claude écrit
   la réponse de la Maison et dit la suite ; l'automate l'envoie.

   AUCUN SECRET ICI : CLE_SERVICE, SUPABASE_URL, ANTHROPIC_API_KEY viennent
   de l'environnement (déjà posés pour les autres fonctions).

   Déploiement : Supabase → Edge Functions → New function « reception-wa »
   → coller CE FICHIER ENTIER → Deploy → « Verify JWT » DÉCOCHÉ (la porte
   est CLE_SERVICE, jugée ici). Vérifier : son adresse répond sa version.
   ═══════════════════════════════════════════════════════════════════ */
// scripts/serveur/reception-wa.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// src/shared/ia-anonymise-pur.ts
var TELEPHONE = /(?:\+|00)?\d(?:[\s.\-]?\d){7,}/g;
var DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
var COURRIEL = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;
function sansCoordonnees(texte) {
  return String(texte ?? "").replace(COURRIEL, "[adresse]").replace(TELEPHONE, (m) => DATE_ISO.test(m.trim()) ? m : "[numéro]");
}
var echappe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function prenomEtInitiale(p) {
  const prenom = (p.prenom ?? "").trim();
  const nom = (p.nom ?? "").trim();
  const initiale = nom ? `${nom.charAt(0).toLocaleUpperCase("fr")}.` : "";
  if (prenom) return initiale ? `${prenom} ${initiale}` : prenom;
  return initiale;
}
function nomsEnInitiales(texte, personnes) {
  let t = String(texte ?? "");
  const formes = personnes.filter((p) => (p.nom ?? "").trim().length > 1).flatMap((p) => {
    const prenom = (p.prenom ?? "").trim();
    const nom = (p.nom ?? "").trim();
    const court = prenomEtInitiale(p);
    return prenom ? [{ motif: `${prenom} ${nom}`, court }, { motif: `${nom} ${prenom}`, court }] : [{ motif: nom, court }];
  }).sort((a, b) => b.motif.length - a.motif.length);
  for (const f of formes) {
    t = t.replace(new RegExp(`(^|[^\\p{L}])${echappe(f.motif)}(?=$|[^\\p{L}])`, "giu"), (_m, avant) => `${avant}${f.court}`);
  }
  return t;
}
var pourClaude = (texte, personnes = []) => sansCoordonnees(nomsEnInitiales(texte, personnes));

// src/shared/civilite.ts
var DIT = { madame: "Madame", mademoiselle: "Mademoiselle", monsieur: "Monsieur" };
var ABREGE = { madame: "Mme", mademoiselle: "Mlle", monsieur: "M." };
var civiliteDe = (c) => c?.civilite && DIT[c.civilite] ? c.civilite : c?.auMasculin ? "monsieur" : "madame";
var PRENOMS_QUI_SE_COMPOSENT = ["Marie", "Anne", "Jean", "Paul", "Pierre", "Louis"];
var PARTICULE_DU_NOM = /^(?:de|da|do|dos|das|du|des|di|del|della|van|von|le|la|d['’]\S*)$/i;
var motEnCapitales = (m) => /^[\p{Lu}'’-]+$/u.test(m) && (m.match(/\p{Lu}/gu) ?? []).length >= 2;
var capitaleDuSecond = (m) => /^\p{Ll}/u.test(m) ? `${m.charAt(0).toUpperCase()}${m.slice(1)}` : m;
var prenomDevine = (nom) => {
  const mots = String(nom ?? "").trim().replace(/\s+/g, " ").replace(/(\S+) ?- ?(?=(\S+))/g, (tout, g, d) => motEnCapitales(g) || motEnCapitales(d) ? tout : `${g}-`).split(" ").filter(Boolean);
  if (mots.length === 0) return "";
  const nomDeFamille = mots.findIndex((m, i) => i > 0 && motEnCapitales(m));
  if (nomDeFamille > 0) {
    const fin = mots.findIndex((m, i) => i > 0 && (i >= nomDeFamille || !/^\p{L}/u.test(m)));
    const prenoms = mots.slice(0, fin);
    while (prenoms.length > 1 && PARTICULE_DU_NOM.test(prenoms[prenoms.length - 1])) prenoms.pop();
    return prenoms.map((m, i) => i > 0 && !PARTICULE_DU_NOM.test(m) ? capitaleDuSecond(m) : m).join(" ");
  }
  const premier = mots[0].toLowerCase();
  const second = mots[1] ?? "";
  if (mots.length >= 3 && PRENOMS_QUI_SE_COMPOSENT.some((p) => p.toLowerCase() === premier) && /^\p{L}/u.test(second) && !PARTICULE_DU_NOM.test(second)) {
    return `${mots[0]} ${capitaleDuSecond(second)}`;
  }
  return mots[0];
};
var prenomDUsage = (c, repli) => {
  const note = String(c?.prenomUsage ?? "").trim().replace(/\s+/g, " ");
  return note || prenomDevine(c?.name ?? repli);
};
var appelDe = (c, repli) => {
  const prenom = prenomDUsage(c, repli);
  const connue = !!c?.civilite && !!DIT[c.civilite] || !!c?.auMasculin;
  if (!connue) return prenom || "Madame, Monsieur";
  const civ = civiliteDe(c);
  return prenom ? `${ABREGE[civ]} ${prenom}` : DIT[civ];
};

// src/shared/agenda-pur.ts
var hourToMin = (h) => {
  const m = /^(\d{1,2})h(\d{2})?$/.exec(h.trim());
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 9 * 60;
};
var JOURS = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
function ouvertureDuJour(dateIso, semaine, exceptions = []) {
  const FERME = { closed: true, openMin: 0, closeMin: 0 };
  const dow = (/* @__PURE__ */ new Date(`${dateIso}T00:00:00`)).getDay();
  const jour = semaine.find((h) => h.key === JOURS[dow]);
  const ex = exceptions.find((e) => e.date === dateIso && !e.staffId);
  if (!jour) return FERME;
  if (jour.closed) {
    if (!ex || ex.closed !== false) return FERME;
    const openMin = hourToMin(ex.open?.trim() ? ex.open : jour.open);
    const closeMin = hourToMin(ex.close?.trim() ? ex.close : jour.close);
    return Number.isFinite(openMin) && Number.isFinite(closeMin) && closeMin > openMin ? { closed: false, openMin, closeMin } : FERME;
  }
  const base = { closed: false, openMin: hourToMin(jour.open), closeMin: hourToMin(jour.close) };
  if (!ex) return base;
  if (ex.closed) return FERME;
  return {
    closed: false,
    openMin: ex.open?.trim() ? hourToMin(ex.open) : base.openMin,
    closeMin: ex.close?.trim() ? hourToMin(ex.close) : base.closeMin
  };
}
var PREMIER_RENDEZ_VOUS_MIN = 8 * 60 + 30;

// src/shared/catalogue-pur.ts
var CATEGORIE_VEKPE = "atl-i-vekpe";
var CATEGORIE_FINFIN = "atl-iv-finfin";
var fondeLaCouronne = (s) => s.categoryId === CATEGORIE_VEKPE;
var priceModeOf = (s) => s.priceMode ?? (s.hidePrice ? "devis" : "fixe");
var racineOf = (cats, id) => {
  let cur = cats.find((c) => c.id === id);
  for (let i = 0; cur?.parentId && i < 8; i += 1) {
    const parent = cats.find((c) => c.id === cur.parentId);
    if (!parent) break;
    cur = parent;
  }
  return cur;
};

// src/shared/qualification.ts
function exigeConsultation(s, cats) {
  if (s.consultationAvant === true) return true;
  if (fondeLaCouronne(s)) return true;
  if (priceModeOf(s) === "devis") return true;
  return racineOf(cats, s.categoryId)?.id === CATEGORIE_FINFIN;
}
var porteDe = (s, cats) => exigeConsultation(s, cats) ? "consultation" : "directe";

// src/shared/reservation-express.ts
var PLACES_PAR_JOUR = 2;
function prochainesPlaces(jours, combien = 6) {
  const tries = [...jours].sort((x, y) => x.iso < y.iso ? -1 : 1).map((j) => ({ iso: j.iso, heures: [...j.heures].sort((x, y) => x.heure < y.heure ? -1 : 1) }));
  const cle = (iso, h) => `${iso} ${h.heure}`;
  const prises = /* @__PURE__ */ new Set();
  const out = [];
  for (const j of tries) {
    if (out.length >= combien) break;
    const matin = j.heures[0];
    const apres = j.heures.find((h) => h.heure >= "13:00" && h !== matin) ?? j.heures[1];
    for (const h of [matin, apres].filter(Boolean).slice(0, PLACES_PAR_JOUR)) {
      if (out.length >= combien) break;
      out.push({ iso: j.iso, place: h });
      prises.add(cle(j.iso, h));
    }
  }
  for (const j of tries) {
    for (const h of j.heures) {
      if (out.length >= combien) break;
      if (!prises.has(cle(j.iso, h))) {
        out.push({ iso: j.iso, place: h });
        prises.add(cle(j.iso, h));
      }
    }
  }
  return out.sort((x, y) => x.iso < y.iso ? -1 : x.iso > y.iso ? 1 : x.place.heure < y.place.heure ? -1 : 1);
}

// src/shared/automate-wa.ts
var MINUTE_WA = 60 * 1e3;
var HEURE_WA = 60 * MINUTE_WA;
var JOUR_WA = 24 * HEURE_WA;
var TOUR_PERIME_MS = 15 * MINUTE_WA;
var LA_MAISON_A_PARLE_MS = 7 * JOUR_WA;
var JOURS_LONGS_WA = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
var MOIS_LONGS_WA = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function instantACotonou(ms) {
  const d = new Date(ms + HEURE_WA);
  return { iso: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay() };
}
var isoPlusJoursWa = (iso, n) => {
  const d = /* @__PURE__ */ new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
function heureDite(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  if (!m) return hhmm ?? "";
  const minutes = Number(m[2]);
  return minutes > 0 ? `${Number(m[1])} h ${m[2]}` : `${Number(m[1])} h`;
}
function jourDitAvecAnnee(iso) {
  const d = /* @__PURE__ */ new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  const n = d.getUTCDate();
  return `${JOURS_LONGS_WA[d.getUTCDay()]} ${n === 1 ? "1er" : n} ${MOIS_LONGS_WA[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function prochaineOuvertureDite(maintenantMs, semaine, exceptions) {
  if (semaine.length === 0) return null;
  const ici = instantACotonou(maintenantMs);
  const ce = ouvertureDuJour(ici.iso, semaine, exceptions);
  if (!ce.closed && ici.min >= ce.openMin && ici.min < ce.closeMin) return null;
  for (let i = 0; i <= 14; i += 1) {
    const iso = isoPlusJoursWa(ici.iso, i);
    const f = ouvertureDuJour(iso, semaine, exceptions);
    if (f.closed) continue;
    if (i === 0 && ici.min >= f.openMin) continue;
    const h = heureDite(`${String(Math.floor(f.openMin / 60)).padStart(2, "0")}:${String(f.openMin % 60).padStart(2, "0")}`);
    const quand = i === 0 ? "aujourd'hui" : i === 1 ? "demain" : jourDitAvecAnnee(iso);
    return `${quand} dès ${h}`;
  }
  return "dès sa réouverture";
}
function prixDuCatalogue(lignes) {
  const out = {};
  for (const l of lignes) {
    const d = l?.data ?? {};
    const p = Math.round(Number(d.priceXof));
    if (!Number.isFinite(p) || p <= 0 || d.hidePrice === true || d.priceMode === "devis" || d.archived === true) continue;
    out[l.id] = p;
    if (typeof d.code === "string" && d.code.trim()) out[d.code.trim()] = p;
  }
  return out;
}
var prixDitWa = (n) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} F`;

// src/shared/ia-reponse-wa-pur.ts
var FIL_MAX = 12;
var SIGNES_MAX_PAR_MESSAGE = 600;
var MOTS_MAX = 70;
var SIGNES_MAX = 600;
var LIENS_DE_LA_MAISON = {
  catalogue: "https://maisonmnd.com/reserver/?besoin=entretien",
  creation: "https://maisonmnd.com/reserver/?besoin=creation",
  reparation: "https://maisonmnd.com/reserver/?besoin=reparation"
};
var LIGNES_DE_CATALOGUE_MAX = 40;
var PLACES_DITES = 6;
function paliersDeLocks(bandes) {
  const tri = [...bandes].sort((a, b) => (a.maxLocks ?? Infinity) - (b.maxLocks ?? Infinity));
  return tri.map((b, i) => {
    const avant = i > 0 ? tri[i - 1].maxLocks ?? 0 : 0;
    const max = b.maxLocks ?? null;
    const palier = max == null ? `plus de ${avant} locks` : avant === 0 ? `jusqu’à ${max} locks` : `${avant + 1} à ${max} locks`;
    return { id: b.id, palier, locks: max ?? avant + 100 };
  });
}
var AGENDA_NON_CONSULTE = "Agenda : non consulté. Ne promets aucune place : invite à réserver sur maisonmnd.com/reserver/ ou dis que la Maison confirme l’heure.";
var FORMAT_DU_JOUR = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
function dateDitePourClaude(iso, heure) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const jour = FORMAT_DU_JOUR.format(/* @__PURE__ */ new Date(`${iso}T12:00:00Z`));
  const h = String(heure ?? "").trim();
  return h ? `${jour} à ${h}` : jour;
}
function lignesDuCataloguePourClaude(services, categories) {
  const prix = prixDuCatalogue(services.map((s) => ({ id: s.id, data: s })));
  const cats = [...categories];
  const out = [];
  for (const s of services) {
    if (s.archived === true || s.hidePrice === true || !s.name?.trim()) continue;
    const nom = s.name.trim();
    if (porteDe(s, cats) === "consultation") {
      out.push(`${nom} : consultation d’abord, devis remis par écrit après la consultation (aucun prix avant)`);
    } else {
      const p = prix[s.id];
      const paliers = (s.prixParPalier ?? []).filter((x) => x.prixXof > 0 && x.palier.trim());
      const distincts = new Set(paliers.map((x) => x.prixXof));
      if ((s.prixPourElle ?? 0) > 0) out.push(`${nom} : ${prixDitWa(s.prixPourElle)} pour elle, d’après son nombre de locks`);
      else if (distincts.size > 1) out.push(`${nom}, selon le nombre de locks : ${paliers.map((x) => `${x.palier}, ${prixDitWa(x.prixXof)}`).join(" ; ")}`);
      else if (paliers.length > 0) out.push(`${nom} : ${s.priceMode === "variable" ? "à partir de " : ""}${prixDitWa(paliers[0].prixXof)}`);
      else if (p > 0) out.push(`${nom} : ${s.priceMode === "variable" ? "à partir de " : ""}${prixDitWa(p)}`);
      else continue;
    }
    if (out.length >= LIGNES_DE_CATALOGUE_MAX) break;
  }
  return out;
}
var enCapitales = (m) => /^\p{Lu}[\p{Lu}'’-]+$/u.test(m);
var personneDuNom = (nom) => {
  const mots = String(nom ?? "").trim().split(/\s+/).filter(Boolean);
  if (mots.length >= 2 && enCapitales(mots[0]) && !enCapitales(mots[1])) {
    return { prenom: mots.slice(1).join(" "), nom: mots[0] };
  }
  return { prenom: mots[0] ?? "", nom: mots.slice(1).join(" ") };
};
var formesAMasquer = (p) => {
  const nom = (p.nom ?? "").trim();
  return nom.replace(/[^\p{L}]/gu, "").length >= 3 ? [p, { nom }] : [p];
};
var coupe = (t, n) => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
};
var NATURE_DU_MESSAGE = {
  image: "une photo",
  video: "une vidéo",
  audio: "un message vocal",
  document: "un document",
  sticker: "un autocollant",
  location: "sa position",
  contacts: "une fiche de contact"
};
var TYPES_DE_MOTS = /* @__PURE__ */ new Set(["text", "button", "interactive", "template"]);
function filPourClaude(fil, personnes, qui = "Elle") {
  const masques = personnes.flatMap(formesAMasquer);
  const lignes = [];
  for (const m of fil) {
    if (m.sens === "sortant" && m.etat === "non-remis") continue;
    const texte = String(m.texte ?? "").trim();
    const nature = m.type ? NATURE_DU_MESSAGE[m.type] : void 0;
    let dit = "";
    if (!m.type || TYPES_DE_MOTS.has(m.type)) dit = texte;
    else if (nature) dit = texte && texte !== nature ? `[${nature}] ${texte}` : `[${nature}]`;
    if (!dit) continue;
    lignes.push(`${m.sens === "entrant" ? qui : "La Maison"} : ${pourClaude(coupe(dit, SIGNES_MAX_PAR_MESSAGE), masques)}`);
  }
  return lignes.slice(-FIL_MAX);
}
function contextePourClaude(o) {
  const nomDeLaFiche = o.fiche?.name?.trim() ?? "";
  const profil = o.nomProfil && !/\d/.test(o.nomProfil) ? o.nomProfil.trim() : "";
  const personnes = [nomDeLaFiche, profil].filter(Boolean).map(personneDuNom);
  const masques = personnes.flatMap(formesAMasquer);
  const sienne = personneDuNom(nomDeLaFiche || profil);
  const elle = nomDeLaFiche || profil ? prenomEtInitiale(sienne) : "";
  const nomRemis = [sienne.prenom, sienne.nom].filter(Boolean).join(" ");
  const appel = o.fiche ? appelDe({ ...o.fiche, name: nomDeLaFiche ? nomRemis : o.fiche.name }, profil ? nomRemis : null) : appelDe(null, profil ? nomRemis : null);
  const lignes = [];
  lignes.push("CONTEXTE, pour écrire la réponse de la Maison.");
  lignes.push(`La cliente : ${elle || "sans fiche"}. On l’appelle : ${appel}.`);
  if (o.fiche && !o.fiche.civilite) lignes.push("Sa civilité n’est pas notée sur sa fiche.");
  lignes.push(`Aujourd’hui : ${dateDitePourClaude(o.aujourdhui)}.`);
  if (o.fiche) {
    const rdv = o.prochainRdv;
    lignes.push(rdv ? rdv.suggere ? `Son prochain rendez-vous est une PROPOSITION de la Maison, faite après sa dernière venue : ${dateDitePourClaude(rdv.date, rdv.time)}${rdv.gestes?.length ? ` (${rdv.gestes.join(", ")})` : ""}. Elle ne l’a pas réservé et ne l’a pas encore confirmé. Si elle en parle, dis que c’est une proposition de la Maison, qu’elle n’a rien réservé, et demande-lui si elle veut la garder ; ne dis jamais qu’elle a un rendez-vous confirmé.` : `Son prochain rendez-vous : ${dateDitePourClaude(rdv.date, rdv.time)}${rdv.gestes?.length ? ` (${rdv.gestes.join(", ")})` : ""}.` : "Aucun rendez-vous à venir.");
    const venue = o.derniereVenue;
    if (venue) lignes.push(`Sa dernière venue : ${dateDitePourClaude(venue.date)}${venue.gestes?.length ? ` (${venue.gestes.join(", ")})` : ""}.`);
    if (typeof o.resteDu === "number" && Number.isFinite(o.resteDu) && o.resteDu >= 0) {
      lignes.push(o.resteDu > 0 ? `Reste dû sur son compte : ${prixDitWa(o.resteDu)}. N’en parle QUE si son message porte sur ce qu’elle doit ou sur un règlement ; ne cite aucun numéro de pièce.` : "Rien à régler : son compte est soldé.");
    }
  } else {
    lignes.push("Elle n’a pas de fiche à la Maison : ni rendez-vous connu, ni compte.");
  }
  if (o.places) {
    const dites = prochainesPlaces(o.places.filter((j) => /^\d{4}-\d{2}-\d{2}$/.test(j.iso) && j.iso > o.aujourdhui), PLACES_DITES);
    lignes.push(dites.length ? `Prochaines places libres (les seules que tu peux proposer) : ${dites.map((p) => dateDitePourClaude(p.iso, p.place.heure)).join(" ; ")}.` : "Agenda consulté : aucune place libre prochainement. Ne promets rien ; dis que la Maison la rappelle pour une date.");
  } else {
    lignes.push(AGENDA_NON_CONSULTE);
  }
  const compte = o.locks?.compte && o.locks.compte > 0 ? Math.round(o.locks.compte) : 0;
  const declare = o.locks?.declare && o.locks.declare > 0 ? Math.round(o.locks.declare) : 0;
  lignes.push(compte ? `Son nombre de locks, compté à la Maison : environ ${compte}.` : declare ? `Son nombre de locks, annoncé par elle : environ ${declare} (pas encore compté à la Maison).` : "Son nombre de locks : inconnu. Avant tout prix qui en dépend, demande-le-lui, approximativement.");
  lignes.push(o.catalogue.length ? `Catalogue (les seuls prix que tu peux donner, tels quels) :
${o.catalogue.slice(0, LIGNES_DE_CATALOGUE_MAX).map((l) => `- ${l}`).join("\n")}` : "Catalogue : aucun prix disponible. Ne donne aucun montant ; dis que l’équipe précise.");
  lignes.push(`Liens de la Maison, à donner tels quels, un seul par message : le catalogue en ligne, où elle voit les prix et réserve un soin, un entretien, une reprise ou une coiffure : ${LIENS_DE_LA_MAISON.catalogue} ; la consultation de création : ${LIENS_DE_LA_MAISON.creation} ; la consultation de réparation : ${LIENS_DE_LA_MAISON.reparation}.`);
  const lui = o.fiche?.civilite === "monsieur" || o.fiche?.auMasculin === true;
  const tours = filPourClaude(o.fil, personnes, lui ? "Lui" : "Elle");
  lignes.push(tours.length ? `Le fil (les ${Math.min(FIL_MAX, tours.length)} derniers messages, le plus récent en bas) :
${tours.join("\n")}` : "Le fil : aucun message écrit encore.");
  lignes.push("Écris maintenant la réponse de la Maison à son dernier message.");
  if (o.dejaProposee?.trim()) lignes.push(`Une proposition a déjà été écartée, écris-en une autre, différente : « ${coupe(o.dejaProposee, SIGNES_MAX)} ».`);
  return pourClaude(lignes.join("\n"), masques);
}
function consigneDeLaReponse() {
  return [
    "Tu écris, au nom de la Maison MND, maison de soin et de création de locks à Cotonou, la réponse WhatsApp à une cliente.",
    "Une personne de l’équipe la relira, la corrigera et décidera seule de l’envoyer : tu PROPOSES, tu n’envoies rien.",
    "",
    "La voix de la Maison MND est celle d’une maison d’exception : élégante, posée, attentionnée. Jamais familière, jamais commerciale, jamais pressante.",
    "Des phrases complètes et soignées, un français choisi : la Maison accueille, prend soin, parle de « votre couronne » et de « vos locks », d’un « rituel » plutôt que d’une prestation.",
    "Le vouvoiement, toujours. On dit « la Maison », JAMAIS « salon ». Ni « coucou », ni « ok », ni abréviation, ni point d’exclamation répété.",
    `Pas d’émoji, pas de tiret long, pas de liste, pas de titre. ${MOTS_MAX} mots au plus, en français (ou dans la langue de la cliente).`,
    "Le ton, par exemple : « Avec plaisir, Mme Clarisse. Pour vous indiquer le juste prix de votre entretien, pourriez-vous nous dire combien de locks vous portez, approximativement ? »",
    "",
    "Ce que tu sais d’elle est dans le contexte : comment on l’appelle (reprends cet appel tel quel, n’invente ni nom ni civilité),",
    "son prochain rendez-vous, ce qui lui reste à régler, son nombre de locks s’il est connu, les places libres si l’agenda a été consulté, les prix du catalogue et les liens de la Maison.",
    "",
    "Les prix, comme sur maisonmnd.com :",
    "- Une création de locks ou une réparation commence TOUJOURS par une consultation. N’en donne AUCUN prix, ni « à partir de », ni estimation : la Maison remet son devis par écrit après la consultation. Propose de réserver la consultation, avec son lien.",
    "- Les soins, les entretiens, les reprises, les coiffures et le reste se réservent au prix de la carte : ceux du catalogue du contexte, écrits tels quels. Tu peux donner le lien du catalogue en ligne, où elle retrouve les prix et réserve.",
    "- Avant tout prix qui dépend du nombre de locks, il te faut son nombre de locks. S’il n’est ni dans le contexte ni dans le fil, demande-lui d’abord, avec délicatesse, combien de locks elle porte approximativement, sans citer de montant. Une fois le nombre connu, donne le prix du palier qui lui correspond.",
    "- Aucun autre montant, aucune estimation, aucune remise que le contexte ne donne pas.",
    "",
    "Pour inscrire un rendez-vous, si elle n’a pas de fiche ou si sa civilité n’est pas notée : demande d’abord « Pour inscrire votre rendez-vous, comment devons-nous vous appeler ? », puis « Madame ou Monsieur ? ». Jamais une civilité supposée, jamais un simple prénom à sa place.",
    "",
    "Règles absolues :",
    "- Les places : ne promets JAMAIS une place, une heure ni un jour qui ne figure pas dans l’agenda du contexte. Sans agenda, invite à réserver sur maisonmnd.com/reserver/ ou dis que la Maison lui confirme l’heure.",
    "- Le cuir chevelu et les cheveux : aucun diagnostic ni avis à distance (démangeaison, plaque, chute, douleur). Invite à passer à la Maison ou à prendre une consultation.",
    "- Ne cite JAMAIS un numéro de facture, de reçu ou de devis, ni aucun numéro de téléphone.",
    "- Ce qu’elle doit : n’en parle jamais de toi-même. Seulement si son dernier message porte sur un règlement ou sur ce qu’elle doit ; aucune relance.",
    "- Une photo, un vocal se disent dans le fil entre crochets (« [une photo] ») : tu ne les vois pas et ne les entends pas. Ne décris rien, ne juge rien ; propose de regarder ensemble à la Maison.",
    "- N’invente rien : ce que le contexte ne dit pas, tu ne le sais pas ; propose alors que l’équipe précise.",
    "- Ne signe pas, n’ajoute ni devise ni longue formule finale : la personne qui envoie s’en charge.",
    "- Réponds à son dernier message, dans la suite du fil : si la Maison a déjà salué dans les derniers échanges, ne salue pas une seconde fois.",
    "",
    'Réponds uniquement par l’objet demandé : { "reponse": "le texte du message" }.'
  ].join("\n");
}
var SCHEMA_DE_LA_REPONSE = {
  type: "object",
  properties: { reponse: { type: "string", description: `Le message WhatsApp proposé, ${MOTS_MAX} mots au plus, sans émoji.` } },
  required: ["reponse"],
  additionalProperties: false
};
var NUMERO = /\d(?:[\s.\-]?\d){7,}/g;
var DATE_ISO2 = /^\d{4}-\d{2}-\d{2}$/;
var PIECE = /(^|[^\p{L}])(?:MND(?:-[A-Z])?|CMD|F)-\d|\bn[°º]\s*\d/iu;
var porteUnNumero = (t) => PIECE.test(t) || [...t.matchAll(NUMERO)].some((m) => !DATE_ISO2.test(m[0].trim()));
var EMOJI = /(?![\u00A9\u00AE\u2122])[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;
var motsDe = (t) => String(t ?? "").trim().split(/\s+/).filter(Boolean).length;
function coupeAuxPhrases(t) {
  if (motsDe(t) <= MOTS_MAX && t.length <= SIGNES_MAX) return t;
  const phrases = (t.match(/[^.!?…]+[.!?…]*/g) ?? [t]).map((p) => p.trim()).filter(Boolean);
  let garde = "";
  for (const p of phrases) {
    const essai = garde ? `${garde} ${p}` : p;
    if (motsDe(essai) > MOTS_MAX || essai.length > SIGNES_MAX) break;
    garde = essai;
  }
  if (garde) return garde;
  const mots = t.split(/\s+/);
  let court = "";
  for (const m of mots) {
    const essai = court ? `${court} ${m}` : m;
    if (motsDe(essai) > MOTS_MAX || essai.length > SIGNES_MAX - 1) break;
    court = essai;
  }
  return `${court.replace(/[\s,;:]+$/, "")}…`;
}
function lectureDeLaReponse(brut) {
  const champ = brut && typeof brut === "object" ? brut.reponse : brut;
  if (typeof champ !== "string") return null;
  let t = champ.replace(/\r\n?/g, "\n").replace(/\s*[—–]\s*/g, ", ").replace(/\*\*/g, "").replace(EMOJI, "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{2,}/g, "\n").trim();
  if (!t) return null;
  if (porteUnNumero(t)) return null;
  if (/(^|[^\p{L}])salons?(?=$|[^\p{L}])/iu.test(t)) return null;
  t = coupeAuxPhrases(t.replace(/\n/g, " "));
  return t || null;
}

// src/shared/chat-du-site-pur.ts
var NOMS_DES_JOURS = {
  lun: "lundi",
  mar: "mardi",
  mer: "mercredi",
  jeu: "jeudi",
  ven: "vendredi",
  sam: "samedi",
  dim: "dimanche"
};
var ORDRE_DES_JOURS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
var heureDite2 = (h) => {
  const m = /^(\d{1,2})\s*[h:]\s*(\d{2})?$/i.exec(String(h ?? "").trim());
  return m ? `${m[1].padStart(2, "0")}h${m[2] ?? "00"}` : "";
};
function heuresPourClaude(semaine) {
  if (!Array.isArray(semaine) || !semaine.length) return [];
  const fenetre = (clef) => {
    const j = semaine.find((h) => h?.key === clef);
    const o = heureDite2(j?.open ?? "");
    const f = heureDite2(j?.close ?? "");
    return !j || j.closed || !o || !f ? "fermé" : `${o} à ${f}`;
  };
  const groupes = [];
  for (const clef of ORDRE_DES_JOURS) {
    const texte = fenetre(clef);
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier.texte === texte) dernier.a = clef;
    else groupes.push({ de: clef, a: clef, texte });
  }
  return groupes.map((g) => `${g.de === g.a ? NOMS_DES_JOURS[g.de] : `du ${NOMS_DES_JOURS[g.de]} au ${NOMS_DES_JOURS[g.a]}`} : ${g.texte}`);
}

// src/shared/accord-whatsapp-pur.ts
var QUESTION_DE_L_ACCORD = "Souhaitez-vous aussi recevoir les nouvelles de la Maison : les envies de saison, les offres et les places qui se libèrent ? Deux messages par mois au plus, et STOP à tout moment.";
var BOUTON_ACCORD_OUI = "NOUVELLES:oui";
var BOUTON_ACCORD_NON = "NOUVELLES:non";
var BOUTONS_DE_L_ACCORD = [
  { id: BOUTON_ACCORD_OUI, titre: "Oui, volontiers" },
  { id: BOUTON_ACCORD_NON, titre: "Non merci" }
];
var MOMENTS_DE_L_ACCORD = ["oui-je-viens", "recu"];
function doitDemanderLAccord(f, o) {
  if (!MOMENTS_DE_L_ACCORD.includes(o.moment)) return { oui: false, pourquoi: "moment" };
  if (f.nouvelles) return { oui: false, pourquoi: f.nouvelles.par === "stop" ? "stop" : "deja-repondu" };
  if (f.nouvellesDemandeesLe) return { oui: false, pourquoi: "deja-demande" };
  if (f.archived) return { oui: false, pourquoi: "archivee" };
  if (o.estEnfant || (f.segments ?? []).includes("Enfant")) return { oui: false, pourquoi: "enfant" };
  if (!o.fenetreOuverte) return { oui: false, pourquoi: "fenetre" };
  return { oui: true };
}

// src/shared/clients-pur.ts
function ageDe(birthday, aujourdhui) {
  if (!birthday) return void 0;
  const n = /* @__PURE__ */ new Date(`${birthday}T00:00:00`);
  const j = /* @__PURE__ */ new Date(`${aujourdhui}T00:00:00`);
  if (Number.isNaN(n.getTime()) || Number.isNaN(j.getTime())) return void 0;
  let a = j.getFullYear() - n.getFullYear();
  const m = j.getMonth() - n.getMonth();
  if (m < 0 || m === 0 && j.getDate() < n.getDate()) a -= 1;
  return a;
}
var estMineur = (client, aujourdhui) => {
  const a = ageDe(client.birthday, aujourdhui);
  return a !== void 0 && a < 18;
};

// src/shared/reception-wa-pur.ts
var SUITES = ["rien", "reserver", "creation", "reparation", "calibre", "equipe", "venir"];
var REPERES_DE_LA_CONSIGNE = [
  [
    "Tu écris, au nom de la Maison MND, maison de soin et de création de locks à Cotonou, la réponse WhatsApp à une cliente.",
    "Tu es l’assistant de la Maison MND, maison de soin et de création de locks à Cotonou : tu réponds toi-même, sur WhatsApp, au nom de la Maison, à toute heure."
  ],
  [
    "Une personne de l’équipe la relira, la corrigera et décidera seule de l’envoyer : tu PROPOSES, tu n’envoies rien.",
    "Ton message part tel quel, sans relecture : chaque mot compte. Ce dont tu n’es pas sûr, tu le dis, et tu confies la suite à l’équipe."
  ],
  [
    "- Ne signe pas, n’ajoute ni devise ni longue formule finale : la personne qui envoie s’en charge.",
    "- Ne signe pas, n’ajoute ni devise ni longue formule finale."
  ],
  ['Réponds uniquement par l’objet demandé : { "reponse": "le texte du message" }.', ""]
];
function consigneDeLaReception() {
  let c = consigneDeLaReponse();
  for (const [avant, apres] of REPERES_DE_LA_CONSIGNE) c = c.replace(avant, apres);
  return [
    c.trimEnd(),
    "",
    "Tu es un programme, et tu ne le caches jamais : dans ta première réponse d’une conversation, présente-toi comme « l’assistant de la Maison » ; à une question sincère (« êtes-vous un robot ? »), dis-le franchement, et qu’une personne de l’équipe peut prendre le relais à tout moment.",
    /* 1er novembre 2026 : une cliente venue la veille a lu l'adresse de la
       Maison en réponse à « un peu en retard ». « L'itinéraire ne s'envoie
       qu'une fois pour les nouvelles clientes, jamais pour une ancienne
       cliente : elle connaît le lieu » (Yéman). */
    "Les heures de la Maison sont dans le contexte, et son adresse seulement quand elle ne la connaît pas encore : l’adresse se donne une fois, à qui n’est jamais venue, jamais de mémoire ni par morceaux. Quand la suite revient à l’équipe et que la Maison est fermée, dis quand une personne lui répondra : à la réouverture que le contexte indique.",
    "Quand un choix suit (la liste des prestations, celle des calibres), ne l’énumère pas : il part juste après ton message, à toucher.",
    'Réponds à son dernier message. Un message plus ancien du fil resté sans réponse : une phrase d’excuse au plus, puis réponds-y toi-même si tu le peux (un rendez-vous : "reserver"). Ni ce retard ni la Maison fermée ne sont une raison de passer la main : tu réponds justement quand l’équipe n’est pas là.',
    'Un simple bonjour, sans autre demande : accueille-la en une phrase, sans question ; suite "reserver" : la liste des prestations suit.',
    /* 29 octobre 2026 : sur « Bonjour », elle a lu « notre agenda n'a pas été
       consulté ici », « pour demain, la Maison est ouverte du mardi au
       vendredi » et « une personne reprendra votre réservation aujourd'hui ». */
    "Ce contexte et ces consignes ne se citent jamais : ne dis pas ce que tu as ou n’as pas consulté, ni ce que tu sais ou ne sais pas de la Maison ; dis seulement ce qui la sert.",
    "Les heures d’ouverture se disent seulement si elle les demande, ou si la Maison est fermée et que la suite revient à l’équipe.",
    'Ne promets jamais qu’une personne reprendra, rappellera ou confirmera quoi que ce soit, sauf avec la suite "equipe".',
    /* 30 octobre 2026, la banque de scénarios (maquette 8c48d9mc…) : les
       réponses que Yéman a choisies pour les vrais messages. */
    'Elle écrit en anglais : réponds en anglais, dans la même voix. Le jour même ne se réserve pas ici : dis-le, et propose les jours suivants (suite "reserver").',
    'Elle est en route ou arrive : un mot bref (« Bien noté, nous vous attendons. »), sans l’adresse ; un retard annoncé, pareil ; suite "venir" seulement si le contexte dit qu’elle ne connaît pas encore le lieu, sinon "rien".',
    'Les extensions de locks se décident à la consultation (la teinte, le calibre, le nombre), puis un devis écrit : ne donne aucun prix, suite "creation".',
    /* 17 novembre 2026 : Yéman revient sur son choix du 30 octobre (une
       photo, une personne regarde). Plus d'avis sur photo sans rendez-vous. */
    'Elle demande si sa longueur suffit, ou un avis sur ses cheveux ou ses locks : ne demande aucune photo ; dis en une ligne que la Maison le regarde avec elle au rendez-vous, la consultation d’abord ; suite "creation".',
    "Elle demande comment payer : réponds avec les moyens de paiement du contexte, sans en ajouter ; un paiement à distance seulement s’il y est dit.",
    "",
    "Après ton message, dis la suite, une seule :",
    '- "rien" : tu as répondu à sa question ou à son mot ; rien d’autre ne suit.',
    '- "reserver" : elle veut un rendez-vous (un entretien, une reprise, un soin, une coiffure) ; ton message est court, la liste des prestations suit.',
    '- "creation" : elle veut créer ses locks ; tu dis la consultation d’abord et le devis écrit après ; la liste suit pour réserver la consultation.',
    '- "reparation" : ses locks ont besoin d’être réparées ; même chose, la consultation d’abord.',
    '- "calibre" : elle demande un prix qui dépend de ses locks et son nombre de locks n’est pas connu ; ton message le lui demande avec délicatesse, sans aucun montant ; la liste des calibres de la Maison suit.',
    '- "equipe" : sa santé ou une gêne, une plainte, un remboursement, un règlement, une photo ou un vocal, une demande qui ne concerne pas la Maison (une adresse pour sortir, un restaurant), ou ce que tu ne sais pas faire : ton message dit, avec égards, qu’une personne de la Maison prend le relais. Jamais pour un bonjour, un rendez-vous, un prix, les heures ou l’adresse : à ceux-là, tu réponds toi-même.',
    /* 30 octobre 2026 : à « Envoie-moi la localisation », elle a lu « je ne
       peux pas vous transmettre de localisation ». */
    '- "venir" : elle demande l’adresse, le chemin, la localisation ou un itinéraire ; ton message donne l’adresse en une phrase et dit que le plan pour venir suit ; le plan de la Maison et la Maison sur Google Maps partent juste après ton message. Ne dis jamais que tu ne peux pas envoyer la localisation, et ne promets aucune personne pour guider.',
    "",
    'Réponds uniquement par l’objet demandé : { "texte": "ton message", "suite": "rien" }.'
  ].join("\n");
}
var SCHEMA_DE_LA_RECEPTION = {
  type: "object",
  properties: {
    texte: { type: "string", description: "Le message WhatsApp, au nom de la Maison, sans émoji." },
    suite: { type: "string", enum: [...SUITES], description: "Ce qui suit le message." }
  },
  required: ["texte", "suite"],
  additionalProperties: false
};
var ADRESSE_DE_LA_MAISON = "Ilot 130-F, Maison 88, Portail Marron, quartier Suru-Léré, Cotonou";
var AGENDA_DE_LA_RECEPTION = 'Les places libres : pour un rendez-vous, ta suite est "reserver", et la liste qui suit lui propose les vraies places. Ne promets aucune heure ni aucun jour, et ne parle pas de l’agenda.';
function contexteDeLaReception(o) {
  const base = contextePourClaude(o).replace(AGENDA_NON_CONSULTE, AGENDA_DE_LA_RECEPTION);
  const heures = heuresPourClaude(o.semaine);
  const reouverture = prochaineOuvertureDite(o.maintenantMs, o.semaine, o.exceptions);
  const lignes = [
    base,
    "",
    "LA MAISON :",
    o.connaitLeLieu ? '- Elle connaît déjà le lieu (elle est déjà venue, ou l’adresse lui a déjà été donnée) : ne redonne ni l’adresse ni le chemin, même en partie, et ne dis pas qu’un plan suit. Si elle redemande expressément le chemin, un mot bref sans l’adresse, suite "venir".' : `- Adresse : ${ADRESSE_DE_LA_MAISON}.`,
    heures.length ? `- Heures d’ouverture : ${heures.join(" ; ")}.` : "- Heures d’ouverture : non communiquées ; ne donne aucune heure.",
    reouverture === null ? "- En ce moment, la Maison est ouverte : une personne de l’équipe peut répondre dans la journée." : `- En ce moment, la Maison est fermée, et tu réponds pour elle ; si la suite revient à l’équipe, une personne lui répondra ${reouverture}.`,
    ...(o.paiements ?? []).length > 0 ? [`- Moyens de paiement à la Maison : ${(o.paiements ?? []).join(", ")}.`] : [],
    ...o.paiementEnLigne ? ["- Paiement à distance : la Maison envoie un lien de paiement en ligne (FedaPay), sur demande."] : [],
    o.premiereReponse ? "- C’est ta première réponse dans cette conversation : présente-toi comme l’assistant de la Maison." : "- La Maison a déjà répondu dans cette conversation : ne te présente pas de nouveau, ne salue pas une seconde fois."
  ];
  return lignes.join("\n");
}
function montantsDe(t) {
  return [...String(t ?? "").matchAll(/(\d{1,3}(?:[   .]\d{3})+|\d+)\s*(?:F\b|FCFA\b|francs?\b)/giu)].map((m) => Number(m[1].replace(/[^\d]/g, ""))).filter((n) => Number.isFinite(n) && n > 0);
}
function lectureDeLaReception(brut, montantsPermis) {
  if (!brut || typeof brut !== "object") return null;
  const b = brut;
  const texte = lectureDeLaReponse({ reponse: b.texte });
  if (!texte) return null;
  const suite = SUITES.includes(b.suite) ? b.suite : "rien";
  const montants = montantsDe(texte);
  if ((suite === "creation" || suite === "reparation" || suite === "calibre") && montants.length > 0) return null;
  if (montants.some((n) => !montantsPermis.has(n))) return null;
  return { texte, suite };
}
var MOTS_DE_L_ADRESSE = /ilot\s*130|maison\s*88|portail\s*marron|suru[\s-]*l[ée]r[ée]|maisonmnd\.com\/venir/iu;
var parleDeLAdresse = (texte) => MOTS_DE_L_ADRESSE.test(String(texte ?? ""));
function connaitLeLieuDe(o) {
  if (o.derniereVenue) return true;
  return o.fil.some((m) => m.sens === "sortant" && parleDeLAdresse(m.texte));
}
var MOT_SANS_ADRESSE = "Bien noté, nous vous attendons.";
function sansLAdresse(texte) {
  const phrases = String(texte ?? "").match(/[^.!?\n]+[.!?]*[ \t]*|\n+/g) ?? [];
  return phrases.filter((p) => !parleDeLAdresse(p)).join("").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
}
function reponseSelonLeLieu(r, connaitLeLieu) {
  if (!connaitLeLieu || !parleDeLAdresse(r.texte)) return r;
  return { texte: sansLAdresse(r.texte) || MOT_SANS_ADRESSE, suite: r.suite };
}
var CHOIX_DU_CALIBRE = "calibre:";
var CALIBRE_INCONNU = `${CHOIX_DU_CALIBRE}inconnu`;
var LIGNES_MAX = 10;
function listeDesCalibres(bandes) {
  const paliers = paliersDeLocks(bandes);
  const nomDe = new Map(bandes.map((b) => [b.id, String(b.name ?? "").trim()]));
  const lignes = paliers.slice(0, LIGNES_MAX - 1).map((p) => {
    const nom = nomDe.get(p.id) || p.palier;
    return { id: `${CHOIX_DU_CALIBRE}${p.id}`, titre: nom.slice(0, 24), ...nom !== p.palier ? { description: p.palier.slice(0, 72) } : {} };
  });
  return [...lignes, { id: CALIBRE_INCONNU, titre: "Je ne sais pas", description: "La Maison les comptera avec vous" }];
}
function calibreDuChoix(id, bandes) {
  const m = /^(?:MND:\d+:)?calibre:(.+)$/.exec(String(id ?? ""));
  if (!m) return null;
  if (m[1] === "inconnu") return "inconnu";
  const p = paliersDeLocks(bandes).find((x) => x.id === m[1]);
  return p ? { locks: p.locks, palier: p.palier } : null;
}
var RECEPTIONS_PAR_JOUR = 20;
var FENETRE_DU_FIL_MS = 48 * 36e5;
function filDeLaFenetre(fil, maintenantMs) {
  const depuis = maintenantMs - FENETRE_DU_FIL_MS;
  return fil.filter((m) => {
    const q = Date.parse(String(m.quand ?? ""));
    return Number.isFinite(q) && q >= depuis;
  });
}
var GESTES_DE_LA_PAROLE = ["garder-oui", "deplacer", "garder-non", "locks-defaits", "envie"];
var SUITE_DU_GESTE = {
  "garder-oui": "rien",
  deplacer: "deplacer",
  "garder-non": "equipe",
  "locks-defaits": "rien",
  envie: "rien"
};
var GENRES_DE_PERLE = ["garder", "avant", "envie", "place", "anniversaire", "fetes", "endormie"];
function genreDuModele(modele) {
  const m = /^(?:assistant_maison|gerard)_(.+)$/.exec(String(modele ?? ""));
  if (!m) return null;
  const g = m[1] === "carte_anniversaire" ? "anniversaire" : m[1];
  return GENRES_DE_PERLE.includes(g) ? g : null;
}
function dernierMotDePerle(fil, maintenantMs) {
  const dates = (m) => Date.parse(String(m.quand ?? ""));
  const siens = fil.filter((m) => m.sens === "sortant" && genreDuModele(m.modele) && Number.isFinite(dates(m))).sort((a, b) => dates(b) - dates(a));
  const dernier = siens[0];
  if (!dernier) return null;
  const q = dates(dernier);
  if (maintenantMs - q > FENETRE_DU_FIL_MS || q > maintenantMs) return null;
  if (!fil.some((m) => m.sens === "entrant" && dates(m) > q)) return null;
  const waId = typeof dernier.waId === "string" && dernier.waId ? dernier.waId : void 0;
  return { genre: genreDuModele(dernier.modele), quand: new Date(q).toISOString(), ...waId ? { waId } : {} };
}
var rdvVivant = (r, aujourdhui) => !!r && !!r.date && r.date >= aujourdhui && r.status !== "annulé" && r.status !== "honoré";
function gestesPermis(c, aujourdhui) {
  if (!c) return [];
  const g = [];
  const vise = c.mot && rdvVivant(c.rdvVise, aujourdhui) ? c.rdvVise : null;
  const prochain = rdvVivant(c.prochainRdv, aujourdhui) ? c.prochainRdv : null;
  if (c.mot?.genre === "garder" && vise) g.push("garder-oui", "garder-non");
  if (vise || prochain) g.push("deplacer");
  if (c.mot && (vise || prochain)) g.push("envie");
  if (c.mot && c.clientId) g.push("locks-defaits");
  return g;
}
var rdvDuGeste = (c, aujourdhui) => c.mot && rdvVivant(c.rdvVise, aujourdhui) ? c.rdvVise : rdvVivant(c.prochainRdv, aujourdhui) ? c.prochainRdv : null;
var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
var JOURS2 = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
function rdvDit(r) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(r.date);
  if (!m) return "son rendez-vous";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const jour = `${JOURS2[d.getUTCDay()]} ${Number(m[3]) === 1 ? "1er" : Number(m[3])} ${MOIS[+m[2] - 1]} ${m[1]}`;
  const h = /^(\d{1,2}):(\d{2})/.exec(String(r.time ?? ""));
  return h ? `${jour} à ${Number(h[1])} h${h[2] === "00" ? "" : ` ${h[2]}`}` : jour;
}
var CE_QUE_PERLE_A_DIT = {
  garder: "pour lui rappeler son rendez-vous et lui demander si elle le garde",
  avant: "parce que sa prochaine venue approche et qu’elle n’a pas encore de rendez-vous",
  envie: "pour lui proposer une envie entre deux séances",
  place: "pour lui proposer une place qui s’est libérée",
  anniversaire: "pour son anniversaire",
  fetes: "pour les fêtes",
  endormie: "parce qu’elle n’est pas venue depuis longtemps"
};
var CE_QUE_DIT_LE_GESTE = {
  "garder-oui": '- "garder-oui" : elle répond qu’elle vient à ce rendez-vous ; ton message le note en une phrase brève, sans redire l’adresse.',
  deplacer: '- "deplacer" : elle voudrait une autre heure ou un autre jour pour ce rendez-vous ; ton message, bref, dit que la Maison lui propose d’autres places, sans promettre aucune heure ; les places partent juste après ton message.',
  "garder-non": '- "garder-non" : elle ne pourra pas venir à ce rendez-vous ; ton message le note avec égards, sans rien annuler, et dit qu’une personne de la Maison reviendra vers elle.',
  "locks-defaits": '- "locks-defaits" : elle dit avoir défait ou coupé ses locks ; ton message le note avec délicatesse, sans insister ni rien proposer.',
  envie: '- "envie" : elle dit ce qu’elle souhaite pour sa prochaine séance (un soin, une coloration, une coiffure, autre chose) ; ton message le note, et tu donnes aussi "envie" (soin, coloration, coiffure ou autre) et "precision" (quelques mots, sans citation).'
};
function contexteDeLaParole(c, permis, maintenantMs, aujourdhui) {
  if (permis.length === 0) return "";
  const rdv = rdvDuGeste(c, aujourdhui);
  const lignes = [""];
  if (c.mot) {
    const heures = Math.max(1, Math.round((maintenantMs - Date.parse(c.mot.quand)) / 36e5));
    lignes.push(
      "LE DERNIER MESSAGE DE L’ASSISTANT DE LA MAISON :",
      `- Il y a ${heures === 1 ? "une heure" : `${heures} heures`}, l’assistant de la Maison lui a écrit ${CE_QUE_PERLE_A_DIT[c.mot.genre]}.`
    );
  } else {
    lignes.push("SON RENDEZ-VOUS :");
  }
  if (rdv) lignes.push(`- Le rendez-vous concerné : ${rdvDit(rdv)}.`);
  lignes.push(
    c.mot ? "- Si son message répond à celui-là, ta suite peut aussi être l’une de celles-ci (sinon, les suites habituelles) :" : "- Si elle parle de ce rendez-vous, ta suite peut aussi être celle-ci (sinon, les suites habituelles) :",
    ...permis.map((g) => CE_QUE_DIT_LE_GESTE[g])
  );
  return lignes.join("\n");
}
function schemaDeLaParole(permis) {
  if (permis.length === 0) return SCHEMA_DE_LA_RECEPTION;
  return {
    type: "object",
    properties: {
      texte: { type: "string", description: "Le message WhatsApp, au nom de la Maison, sans émoji." },
      suite: { type: "string", enum: [...SUITES, ...permis], description: "Ce qui suit le message." },
      ...permis.includes("envie") ? {
        envie: { type: "string", enum: ["soin", "coloration", "coiffure", "autre"], description: 'Avec la suite "envie" : ce qu’elle souhaite.' },
        precision: { type: "string", description: 'Avec la suite "envie" : quelques mots, sans citation (une couleur cuivrée).' }
      } : {}
    },
    required: ["texte", "suite"],
    additionalProperties: false
  };
}
var PRECISION_AU_PLUS = 60;
function precisionPropre(p) {
  const t = String(p ?? "").replace(/\s+/g, " ").trim();
  if (!t || t.length > PRECISION_AU_PLUS || /[«»"“”„]/.test(t) || /\d{6,}/.test(t.replace(/[\s.-]/g, ""))) return void 0;
  return t;
}
function lectureDeLaParole(brut, montantsPermis, permis) {
  if (!brut || typeof brut !== "object") return null;
  const b = brut;
  const geste = GESTES_DE_LA_PAROLE.includes(String(b.suite)) ? b.suite : null;
  if (!geste) return lectureDeLaReception(brut, montantsPermis);
  if (!permis.includes(geste)) return null;
  const lue = lectureDeLaReception({ texte: b.texte, suite: "rien" }, montantsPermis);
  if (!lue) return null;
  const suite = SUITE_DU_GESTE[geste];
  if (geste !== "envie") return { texte: lue.texte, suite, geste };
  const cle = ["soin", "coloration", "coiffure", "autre"].includes(String(b.envie)) ? b.envie : "autre";
  const precision = precisionPropre(b.precision);
  return { texte: lue.texte, suite, geste, envie: { envie: cle, ...precision ? { precision } : {} } };
}
var PAR_LA_PAROLE = "Perle";
function ecrituresDuGeste(geste, quand, envie) {
  const envoi = (reponse) => ({ ...reponse ? { reponse } : {}, reponduLe: quand, parole: geste });
  switch (geste) {
    case "garder-oui":
      return { rdv: { confirmeeParLaClienteLe: quand, autreMomentDemandeLe: void 0, empecheeDitLe: void 0 }, envoi: envoi("oui") };
    case "deplacer":
      return { rdv: { autreMomentDemandeLe: quand, confirmeeParLaClienteLe: void 0, empecheeDitLe: void 0 }, envoi: envoi("oui") };
    case "garder-non":
      return { rdv: { empecheeDitLe: quand, confirmeeParLaClienteLe: void 0 }, envoi: envoi("non") };
    case "locks-defaits":
      return { fiche: { locksDefaits: true, locksDefaitsLe: quand, locksDefaitsPar: PAR_LA_PAROLE }, envoi: envoi() };
    case "envie":
      return {
        rdv: { envieAvantSeance: { envie: envie?.envie ?? "autre", quand, ...envie?.precision ? { precision: envie.precision } : {}, par: PAR_LA_PAROLE } },
        envoi: envoi()
      };
  }
}
function pieceDuGeste(geste, rdv) {
  const quand = rdv ? `, rendez-vous du ${rdvDit(rdv)}` : "";
  switch (geste) {
    case "garder-oui":
      return `Rendez-vous gardé par la cliente, sur WhatsApp${quand}`;
    case "deplacer":
      return `Une autre heure demandée par la cliente, sur WhatsApp${quand}`;
    case "garder-non":
      return `La cliente ne pourra pas venir, dit sur WhatsApp${quand} ; rien n’est annulé`;
    case "locks-defaits":
      return "Locks défaits, dit par la cliente sur WhatsApp";
    case "envie":
      return `Une envie pour la séance, dite sur WhatsApp${quand}`;
  }
}
function accordApresLeOui(o) {
  if (o.geste !== "garder-oui" || !o.sait.includes("accord") || !o.fiche) return null;
  const estEnfant = estMineur({ birthday: o.fiche.birthday ?? void 0 }, o.aujourdhui);
  const juge = doitDemanderLAccord(o.fiche, { moment: "oui-je-viens", fenetreOuverte: true, estEnfant });
  if (!juge.oui) return null;
  return { texte: QUESTION_DE_L_ACCORD, boutons: BOUTONS_DE_L_ACCORD.map((b) => ({ id: b.id, titre: b.titre })) };
}

// src/apps/revelateur/prix-calibre.ts
var PRIX_FIXES = /* @__PURE__ */ new Set(["sv-gbigbi-essentiel", "sv-rituel-mq6wbusw", "sv-rituel-mq6zu12s", "sv-rituel-mp2qnjwa"]);
var bandesTriees = (bandes) => [...bandes].sort((a, b) => (a.maxLocks ?? Infinity) - (b.maxLocks ?? Infinity));
var bandeDuCompte = (lockCount, bandes) => {
  if (!lockCount || lockCount <= 0 || bandes.length === 0) return void 0;
  const tri = bandesTriees(bandes);
  return tri.find((b) => lockCount <= (b.maxLocks ?? Infinity)) ?? tri[tri.length - 1];
};
var bandeDeLaPrestation = (s, ctx) => {
  let id = s.categoryId;
  for (let i = 0; id && i < 8; i += 1) {
    const propre = ctx.sets?.[id];
    if (propre?.length) return bandeDuCompte(ctx.lockCount, propre);
    id = ctx.cats?.find((c) => c.id === id)?.parentId;
  }
  return ctx.bande;
};
var sertLaBande = (s, bande) => {
  if (s.bandIds?.length) return !!bande && s.bandIds.includes(bande.id);
  if (!bande) return true;
  if (s.bandId) return s.bandId === bande.id;
  const cles = Object.keys(s.priceFloors ?? {});
  return cles.length === 0 || cles.includes(bande.id);
};
var modeDuTarif = (s) => s.tarifMode ?? (s.ratePerLock ? "lock" : "calibre");
var arrondi = (x) => {
  const r = Math.round(x / 500) * 500;
  return r === 0 && x > 0 ? Math.round(x) : r;
};
var prixSelonLesLocks = (s, lockCount) => {
  if (!s.paliersDeLocks?.length || !lockCount || lockCount <= 0) return void 0;
  let gagnant;
  for (const pal of s.paliersDeLocks) {
    if (lockCount > pal.auDela && (!gagnant || pal.auDela > gagnant.auDela)) gagnant = pal;
  }
  return gagnant?.prixXof;
};
var suitLeModele = (s, ctx) => !PRIX_FIXES.has(s.id) && !ctx.baremeSuspendu && s.scalesWithModel === true;
function prixSelonLeCalibre(s, ctx) {
  const base = Number(s.priceXof ?? 0);
  if (PRIX_FIXES.has(s.id)) return base || void 0;
  const bande = bandeDeLaPrestation(s, ctx);
  const deBase = prixSelonLesLocks(s, ctx.lockCount) ?? base;
  if (!sertLaBande(s, bande)) return deBase || void 0;
  if (modeDuTarif(s) === "calibre" && bande && s.priceFloors?.[bande.id] !== void 0) return s.priceFloors[bande.id];
  const auLock = modeDuTarif(s) === "lock" ? ctx.lockCount && ctx.lockCount > 0 && s.ratePerLock ? ctx.lockCount * s.ratePerLock : void 0 : s.ratePerLock && ctx.lockCount && ctx.lockCount > 0 ? Math.max(ctx.lockCount * s.ratePerLock, bande ? s.priceFloors?.[bande.id] ?? 0 : 0) : void 0;
  if (auLock !== void 0) return auLock;
  const grilleLongueur = !!s.prixParLongueur && Object.keys(s.prixParLongueur).length > 0;
  const coef = !grilleLongueur && suitLeModele(s, ctx) && bande ? bande.coef : 1;
  const prix = arrondi(deBase * coef);
  return prix || void 0;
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

// src/shared/ia-budget-pur.ts
var PRIX_PAR_MILLION = {
  "claude-opus-5-5": { entree: 4, sortie: 20, cacheLu: 0.2, cacheEcrit: 5, cacheEcritUneHeure: 8 },
  "claude-sonnet-5-5": { entree: 2, sortie: 10, cacheLu: 0.1, cacheEcrit: 2.5, cacheEcritUneHeure: 4 },
  /* Le rapide des chantiers de Perle, de la dictée, du tri, de la réception :
     deux grilles, selon la longueur de la demande. */
  "claude-haiku-5-5": {
    entree: 0.1,
    sortie: 0.5,
    cacheLu: 0.01,
    cacheEcrit: 0.125,
    cacheEcritUneHeure: 0.2,
    auDela: { jetons: 1e5, entree: 0.5, sortie: 2.5, cacheLu: 0.05, cacheEcrit: 0.625, cacheEcritUneHeure: 1 }
  },
  /* Les remplaçants encore nommés : le bilan rédigé, la suggestion de fiche, le Centre de commande. */
  "claude-opus-4-8": { entree: 5, sortie: 25, cacheLu: 0.5, cacheEcrit: 6.25, cacheEcritUneHeure: 10 },
  "claude-haiku-4-5-20251001": { entree: 1, sortie: 5, cacheLu: 0.1, cacheEcrit: 1.25, cacheEcritUneHeure: 2 }
};
var LE_PLUS_CHER = Object.values(PRIX_PAR_MILLION).reduce((m, p) => {
  const g = p.auDela ?? p;
  return {
    entree: Math.max(m.entree, p.entree, g.entree),
    sortie: Math.max(m.sortie, p.sortie, g.sortie),
    cacheLu: Math.max(m.cacheLu, p.cacheLu, g.cacheLu),
    cacheEcrit: Math.max(m.cacheEcrit, p.cacheEcrit, g.cacheEcrit),
    cacheEcritUneHeure: Math.max(m.cacheEcritUneHeure, p.cacheEcritUneHeure, g.cacheEcritUneHeure)
  };
}, { entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, cacheEcritUneHeure: 0 });
var nombreDeJetons = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
function prixDuModele(modele, jetonsDeLaDemande = 0) {
  const p = PRIX_PAR_MILLION[modele];
  if (!p) return LE_PLUS_CHER;
  return p.auDela && jetonsDeLaDemande > p.auDela.jetons ? p.auDela : p;
}
function coutDeLUsage(modele, u) {
  if (!u) return 0;
  const entree = nombreDeJetons(u.input_tokens);
  const sortie = nombreDeJetons(u.output_tokens);
  const lu = nombreDeJetons(u.cache_read_input_tokens);
  const ecrit = nombreDeJetons(u.cache_creation_input_tokens);
  const uneHeure = Math.min(ecrit, nombreDeJetons(u.cache_creation?.ephemeral_1h_input_tokens));
  const p = prixDuModele(modele, entree + lu + ecrit);
  const brut = (entree * p.entree + sortie * p.sortie + lu * p.cacheLu + (ecrit - uneHeure) * p.cacheEcrit + uneHeure * p.cacheEcritUneHeure) / 1e6;
  return Math.ceil(Math.round(brut * 1e10) / 1e6) / 1e4;
}

// scripts/serveur/reception-wa.ts
var VERSION = "2026-12-01-a";
var MODELES = ["claude-haiku-5-5", "claude-sonnet-5-5"];
var CLE_DU_COMPTE = "mnd_assistant_wa_compte";
var DELAI_CLAUDE_MS = 2e4;
var json = (corps, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });
var dis = (quoi, o = {}) => console.log(`reception-wa · ${quoi} · ${JSON.stringify(o)}`);
var jourDeLaMaison = (ms) => new Date(ms + 36e5).toISOString().slice(0, 10);
async function toutes(sb, table) {
  const out = [];
  for (let de = 0; ; de += 1e3) {
    const { data, error } = await sb.from(table).select("id, data").order("id", { ascending: true }).range(de, de + 999);
    if (error) throw new Error(`${table} : ${error.message}`);
    out.push(...data ?? []);
    if ((data ?? []).length < 1e3) break;
  }
  return out;
}
async function appelleClaude(cle, corps) {
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), DELAI_CLAUDE_MS);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: arret.signal,
      headers: { "content-type": "application/json", "x-api-key": cle, "anthropic-version": "2023-06-01" },
      body: JSON.stringify(corps)
    });
    const texte = await r.text();
    let lu;
    try {
      lu = JSON.parse(texte);
    } catch {
      lu = { error: { message: texte.slice(0, 200) } };
    }
    return { status: r.status, corps: lu };
  } finally {
    clearTimeout(minuterie);
  }
}
var modeleInconnu = (status, c) => (status === 404 || status === 400) && /model/i.test(String(c.error?.message ?? ""));
function prestationsAvecLeursPaliers(services, cats, bandes, sets, baremeSuspendu, sesLocks) {
  const paliers = paliersDeLocks(bandes);
  const tri = [...bandes].sort((a, b) => (a.maxLocks ?? Infinity) - (b.maxLocks ?? Infinity));
  const bandeDuCompte2 = (n) => tri.find((b) => n <= (b.maxLocks ?? Infinity)) ?? tri[tri.length - 1];
  return services.map((l) => {
    const s = { ...l.data, id: l.id };
    const prixParPalier = [];
    for (const p of paliers) {
      const bande = bandes.find((b) => b.id === p.id);
      const prix = prixSelonLeCalibre(s, { bande, lockCount: p.locks, sets, cats, baremeSuspendu });
      if (prix && prix > 0) prixParPalier.push({ palier: p.palier, prixXof: prix });
    }
    const pourElle = sesLocks > 0 ? prixSelonLeCalibre(s, { bande: bandeDuCompte2(sesLocks), lockCount: sesLocks, sets, cats, baremeSuspendu }) : void 0;
    return { ...s, ...prixParPalier.length ? { prixParPalier } : {}, ...pourElle && pourElle > 0 ? { prixPourElle: pourElle } : {} };
  });
}
async function compteLAppel(sb, modele, usage, maintenantMs) {
  try {
    const mois = jourDeLaMaison(maintenantMs).slice(0, 7);
    const { data } = await sb.from("documents").select("data").eq("key", CLE_DU_COMPTE).maybeSingle();
    const avant = data?.data ?? {};
    const e = Number(usage?.input_tokens ?? 0);
    const so = Number(usage?.output_tokens ?? 0);
    const m = avant[mois] ?? {};
    const neuf = {
      appels: (m.appels ?? 0) + 1,
      entree: (m.entree ?? 0) + e,
      sortie: (m.sortie ?? 0) + so,
      usd: Math.round(((m.usd ?? 0) + coutDeLUsage(modele, usage)) * 1e4) / 1e4
    };
    await sb.from("documents").upsert({ key: CLE_DU_COMPTE, data: { ...avant, [mois]: neuf } });
  } catch (e) {
    dis("compte non ecrit", { motif: String(e?.message ?? e).slice(0, 120) });
  }
}
var rdvDeLaLigne = (l) => {
  if (!l) return null;
  const d = l.data;
  return { id: l.id, date: String(d.date ?? ""), ...typeof d.time === "string" ? { time: d.time } : {}, ...typeof d.status === "string" ? { status: d.status } : {} };
};
async function ecrisSousVerrou(sb, table, l, patch) {
  const { data, error } = await sb.from(table).update({ data: { ...l.data, ...patch } }).eq("id", l.id).eq("updated_at", l.updated_at).select("id");
  if (error) {
    dis("ecriture refusee", { table, motif: String(error.message ?? "").slice(0, 100) });
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}
async function journalise(sb, g) {
  const id = `geste-${globalThis.crypto.randomUUID()}`;
  const geste = {
    id,
    ...g.branchId ? { branchId: g.branchId } : {},
    quand: (/* @__PURE__ */ new Date()).toISOString(),
    parNom: PAR_LA_PAROLE,
    porte: "assistant",
    verbe: "modifie",
    table: g.table,
    ecran: "WhatsApp de la Maison",
    pieceId: g.pieceId,
    piece: g.piece,
    champs: g.champs
  };
  try {
    await sb.from("journal_gestes").insert({ id, branch_id: g.branchId ?? null, data: geste });
  } catch {
  }
}
Deno.serve(async (req) => {
  const cleClaude = (Deno.env.get("ANTHROPIC_API_KEY") ?? "").trim();
  if (req.method === "GET") return json({ fonction: "reception-wa", version: VERSION, claude: cleClaude ? "oui" : "non" });
  const service = (Deno.env.get("CLE_SERVICE") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
  const cleRecue = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!service || !memeCle(cleRecue, service)) {
    noteLeRefus("reception-wa", service, cleRecue);
    return json({ ok: false, motif: "porte", version: VERSION }, 401);
  }
  if (!cleClaude) return json({ ok: false, motif: "cle-claude-absente", version: VERSION });
  let d;
  try {
    d = await req.json();
  } catch {
    return json({ ok: false, motif: "demande-illisible", version: VERSION }, 400);
  }
  if (!d || typeof d.numero !== "string" || !/^\d{8,15}$/.test(d.numero)) return json({ ok: false, motif: "numero", version: VERSION }, 400);
  const sb = createClient(Deno.env.get("SUPABASE_URL") ?? "", service);
  const maintenantMs = Date.now();
  try {
    const depuis = new Date(maintenantMs - 864e5).toISOString();
    const { count } = await sb.from("messages_wa").select("id", { count: "exact", head: true }).eq("data->>numero", d.numero).eq("data->>reception", "true").gte("data->>quand", depuis);
    if ((count ?? 0) >= RECEPTIONS_PAR_JOUR) {
      dis("plafond du numero");
      return json({ ok: false, motif: "plafond", version: VERSION });
    }
    const [msgs, docs, services, categories, fiche] = await Promise.all([
      sb.from("messages_wa").select("data").eq("data->>numero", d.numero).order("data->>quand", { ascending: false }).limit(12),
      sb.from("documents").select("key, data").in("key", ["mnd_settings", "mnd_horaires_exceptions", "mnd_model_bands", "mnd_model_band_sets", "mnd_payment_methods"]),
      toutes(sb, "catalog_services"),
      toutes(sb, "catalog_categories"),
      d.clientId ? sb.from("clients").select("data").eq("id", d.clientId).maybeSingle() : Promise.resolve({ data: null })
    ]);
    const doc = (k) => (docs.data ?? []).find((x) => x.key === k)?.data;
    const reglages = doc("mnd_settings") ?? {};
    const modes = Array.isArray(doc("mnd_payment_methods")) ? doc("mnd_payment_methods") : [];
    const paiements = modes.filter((x) => typeof x === "string" && x.trim().length > 0 && x.length < 40).map((x) => x.trim()).slice(0, 12);
    const exceptions = doc("mnd_horaires_exceptions") ?? [];
    const bandes = Array.isArray(doc("mnd_model_bands")) ? doc("mnd_model_bands") : [];
    const sets = doc("mnd_model_band_sets") ?? {};
    const cats = categories.map((c) => ({ ...c.data, id: c.id }));
    const bruts = (msgs.data ?? []).map((m) => m.data).filter(Boolean);
    const tout = [...bruts].reverse().filter((m) => m && (m.sens === "entrant" || m.sens === "sortant")).map((m) => ({
      sens: m.sens,
      texte: String(m.texte ?? ""),
      ...typeof m.type === "string" ? { type: m.type } : {},
      ...typeof m.etat === "string" ? { etat: m.etat } : {},
      ...typeof m.quand === "string" ? { quand: m.quand } : {}
    }));
    const fil = filDeLaFenetre(tout, maintenantMs).map(({ quand: _q, ...m }) => m);
    const connaitLeLieu = connaitLeLieuDe({ derniereVenue: d.derniereVenue, fil: tout });
    const aujourdhui = jourDeLaMaison(maintenantMs);
    const mot = dernierMotDePerle(bruts, maintenantMs);
    let envoiDePerle = null;
    if (mot?.waId) {
      const { data: e } = await sb.from("envois").select("id, branch_id, data, updated_at").eq("data->>waMessageId", mot.waId).limit(1);
      const l = (e ?? [])[0];
      if (l && l.data.type === "gerard") envoiDePerle = l;
    }
    const clientDuGeste = String(envoiDePerle?.data?.clientId ?? "") || d.clientId || "";
    const apptVise = String(envoiDePerle?.data?.apptId ?? "");
    let rdvViseLigne = null;
    if (mot && apptVise) {
      const { data: a } = await sb.from("appointments").select("id, branch_id, data, updated_at").eq("id", apptVise).limit(1);
      rdvViseLigne = (a ?? [])[0] ?? null;
    }
    let prochainLigne = null;
    if (clientDuGeste) {
      const { data: a } = await sb.from("appointments").select("id, branch_id, data, updated_at").eq("data->>clientId", clientDuGeste).gte("data->>date", aujourdhui).order("data->>date", { ascending: true }).limit(20);
      const vivants = (a ?? []).filter((l) => rdvVivant(rdvDeLaLigne(l), aujourdhui)).sort((x, y) => `${String(x.data.date)} ${String(x.data.time ?? "")}`.localeCompare(`${String(y.data.date)} ${String(y.data.time ?? "")}`));
      prochainLigne = vivants[0] ?? null;
    }
    const parole = {
      mot,
      rdvVise: rdvDeLaLigne(rdvViseLigne),
      prochainRdv: rdvDeLaLigne(prochainLigne),
      clientId: mot && clientDuGeste ? clientDuGeste : null
    };
    const permis = gestesPermis(parole, aujourdhui);
    const f = fiche.data?.data ?? {};
    const touche = calibreDuChoix(d.choixId, bandes);
    const declare = touche && touche !== "inconnu" ? touche.locks : Number(f.lockCountDeclare ?? 0) || 0;
    const compte = Number(f.lockCount ?? 0) || 0;
    const prestations = prestationsAvecLeursPaliers(services, cats, bandes, sets, reglages.baremeSuspendu === true, compte || declare);
    const catalogue = lignesDuCataloguePourClaude(prestations, cats);
    const permisMontants = /* @__PURE__ */ new Set();
    for (const p of prestations) {
      for (const x of p.prixParPalier ?? []) permisMontants.add(x.prixXof);
      if (p.prixPourElle) permisMontants.add(p.prixPourElle);
    }
    for (const v of Object.values(prixDuCatalogue(services.map((s) => ({ id: s.id, data: s.data }))))) if (v > 0) permisMontants.add(v);
    const contexteDeBase = contexteDeLaReception({
      fil,
      fiche: d.fiche ?? null,
      ...d.nomProfil ? { nomProfil: d.nomProfil } : {},
      prochainRdv: d.prochainRdv ?? null,
      derniereVenue: d.derniereVenue ?? null,
      catalogue,
      locks: { compte, declare },
      aujourdhui: jourDeLaMaison(maintenantMs),
      semaine: Array.isArray(reglages.hours) ? reglages.hours : [],
      exceptions: Array.isArray(exceptions) ? exceptions : [],
      maintenantMs,
      premiereReponse: !tout.some((m) => m.sens === "sortant"),
      paiements,
      paiementEnLigne: reglages.mndPay?.actif === true,
      connaitLeLieu
    });
    const contexte = `${contexteDeBase}${contexteDeLaParole(parole, permis, maintenantMs, aujourdhui)}`;
    const corps = {
      max_tokens: 700,
      system: consigneDeLaReception(),
      messages: [{ role: "user", content: contexte }],
      tools: [{ name: "reponds", description: "Le message de la Maison, et la suite.", input_schema: schemaDeLaParole(permis) }],
      tool_choice: { type: "tool", name: "reponds" }
    };
    let lu = null;
    for (const modele of MODELES) {
      const r = await appelleClaude(cleClaude, { model: modele, ...corps });
      if (modeleInconnu(r.status, r.corps)) continue;
      if (r.status < 200 || r.status >= 300) {
        dis("claude refuse", { status: r.status, genre: r.corps.error?.type ?? "" });
        return json({ ok: false, motif: "claude", version: VERSION });
      }
      lu = { modele, corps: r.corps };
      break;
    }
    if (!lu) return json({ ok: false, motif: "modele", version: VERSION });
    await compteLAppel(sb, lu.modele, lu.corps.usage, maintenantMs);
    const entree = lu.corps.content?.find((c) => c.type === "tool_use" && c.name === "reponds")?.input;
    const lue = lectureDeLaParole(entree, permisMontants, permis);
    if (!lue) {
      dis("reponse ecartee par les juges");
      return json({ ok: false, motif: "juges", version: VERSION });
    }
    const texte = reponseSelonLeLieu({ texte: lue.texte, suite: "rien" }, connaitLeLieu).texte;
    let rdvId = null;
    if (lue.geste) {
      const quand = new Date(maintenantMs).toISOString();
      const e = ecrituresDuGeste(lue.geste, quand, lue.envie);
      const rdv = rdvDuGeste(parole, aujourdhui);
      const ligneRdv = rdv ? rdvViseLigne?.id === rdv.id ? rdvViseLigne : prochainLigne?.id === rdv.id ? prochainLigne : null : null;
      if (e.rdv) {
        if (!ligneRdv || !await ecrisSousVerrou(sb, "appointments", ligneRdv, e.rdv)) {
          dis("geste refuse", { geste: lue.geste, pourquoi: ligneRdv ? "modifie-entre-temps" : "rdv-introuvable" });
          return json({ ok: false, motif: "geste", version: VERSION });
        }
        rdvId = ligneRdv.id;
        await journalise(sb, {
          table: "appointments",
          pieceId: ligneRdv.id,
          branchId: ligneRdv.branch_id ?? null,
          piece: pieceDuGeste(lue.geste, rdv),
          champs: Object.keys(e.rdv).filter((k) => e.rdv[k] !== void 0).map((k) => ({ champ: k, apres: quand.slice(0, 16) }))
        });
      }
      if (e.fiche) {
        const { data: f2 } = clientDuGeste ? await sb.from("clients").select("id, branch_id, data, updated_at").eq("id", clientDuGeste).limit(1) : { data: [] };
        const ligneFiche = (f2 ?? [])[0] ?? null;
        if (!ligneFiche || !await ecrisSousVerrou(sb, "clients", ligneFiche, e.fiche)) {
          dis("geste refuse", { geste: lue.geste, pourquoi: ligneFiche ? "modifie-entre-temps" : "fiche-introuvable" });
          return json({ ok: false, motif: "geste", version: VERSION });
        }
        await journalise(sb, {
          table: "clients",
          pieceId: ligneFiche.id,
          branchId: ligneFiche.branch_id ?? null,
          piece: pieceDuGeste(lue.geste),
          champs: [{ champ: "locksDefaits", apres: "oui" }]
        });
      }
      if (e.envoi && envoiDePerle) {
        const { error } = await sb.from("envois").update({ data: { ...envoiDePerle.data, ...e.envoi } }).eq("id", envoiDePerle.id);
        if (error) dis("ligne d envoi non ecrite", { motif: String(error.message ?? "").slice(0, 100) });
      }
    }
    let ensuite = null;
    if (lue.geste === "garder-oui" && clientDuGeste) {
      const { data: f3 } = await sb.from("clients").select("id, branch_id, data, updated_at").eq("id", clientDuGeste).limit(1);
      const ligneFiche = (f3 ?? [])[0] ?? null;
      const question = accordApresLeOui({
        geste: lue.geste,
        sait: Array.isArray(d.sait) ? d.sait.map(String) : [],
        aujourdhui,
        fiche: ligneFiche ? ligneFiche.data : null
      });
      if (question && ligneFiche && await ecrisSousVerrou(sb, "clients", ligneFiche, { nouvellesDemandeesLe: new Date(maintenantMs).toISOString() })) {
        ensuite = question;
        await journalise(sb, {
          table: "clients",
          pieceId: ligneFiche.id,
          branchId: ligneFiche.branch_id ?? null,
          piece: "Accord des nouvelles demandé sur WhatsApp, après un oui je viens",
          champs: [{ champ: "nouvellesDemandeesLe", apres: aujourdhui }]
        });
      }
    }
    const lignes = lue.suite === "calibre" ? listeDesCalibres(bandes) : [];
    const suite = lue.suite === "calibre" && lignes.length <= 1 ? "rien" : lue.suite;
    dis("reponse", { suite, modele: lu.modele, lignes: lignes.length, connaitLeLieu, adresseOtee: texte !== lue.texte, geste: lue.geste ?? null, permis });
    return json({
      ok: true,
      texte,
      suite,
      ...suite === "calibre" ? { lignes } : {},
      ...lue.geste ? { geste: lue.geste } : {},
      ...rdvId ? { rdvId } : {},
      ...ensuite ? { ensuite } : {},
      version: VERSION
    });
  } catch (e) {
    dis("erreur", { motif: String(e?.message ?? e).slice(0, 160) });
    return json({ ok: false, motif: "erreur", version: VERSION });
  }
});
