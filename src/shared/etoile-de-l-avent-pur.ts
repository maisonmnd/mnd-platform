/* ══ L'ÉTOILE DE L'AVENT — 9 décembre 2026 ═══════════════════════════════
   « La Couronne de l'Avent » (décembre 2026) : chaque cliente qui vient
   accroche sa couronne au sapin et choisit un paquet. Dans quelques paquets,
   l'Étoile : un cadeau à son nom. Yéman, le 9 décembre : « possible de
   rendre la carte étoile un message sur WhatsApp et sélectionner les clients
   qui recevront. Ils devront remplir une adresse de livraison et un créneau
   horaire. » Tranché au sélecteur : les deux (l'Étoile cachée dans les
   paquets ET l'Étoile par WhatsApp) ; les créneaux sont posés par la Maison
   à l'envoi, la cliente en choisit un ; livraison offerte dans Cotonou,
   retrait à la Maison au-delà ; la Maison choisit le cadeau en envoyant.

   CE QUE CE FICHIER TIENT, PUR (ni magasin, ni React, ni réseau) :
     · le bloc ⟨etoile-de-l-avent⟩, RECOPIÉ dans la fonction Edge
       `etoile-de-l-avent` : la forme du jeton, les créneaux, la lecture de
       la réponse d'une cliente (adresse ou retrait, créneau) ;
     · au Trône : les créneaux proposés, les candidates (venues ce mois,
       l'accord des nouvelles, un numéro, pas de STOP, pas déjà une Étoile),
       l'Étoile neuve, son colis WhatsApp et sa ligne au journal des envois,
       l'état d'une Étoile (envoyée, adresse reçue, à appeler, livrée) ;
     · la page du site : ce qu'elle lit, ce qu'elle renvoie.
   Éprouvé par `scripts/verifie-l-etoile-de-l-avent.mjs` (et `--prouve`). */

/* ⟨etoile-de-l-avent⟩ */
/** Un créneau de livraison : le jour (AAAA-MM-JJ), l'heure de début et de fin (HH:MM). */
export type CreneauDeLEtoile = { jour: string; de: string; a: string };
/** La réponse d'une cliente : où (une adresse ou un repère dans Cotonou, ou
    le retrait à la Maison), quand (un des créneaux proposés), et sa position
    si elle l'a partagée. */
export type ReponseDeLEtoile = {
  retrait: boolean;
  adresse: string;
  creneau: CreneauDeLEtoile;
  position?: { lat: number; lng: number };
  le: string;
};
/** Le jeton du lien : 22 à 40 signes sûrs pour une adresse. */
export const FORME_DU_JETON_DE_L_ETOILE = /^[A-Za-z0-9_-]{22,40}$/;
/** Une adresse ou un repère : jamais plus de 240 signes. */
export const ADRESSE_AU_PLUS = 240;
const JOUR_ISO = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_HHMM = /^\d{2}:\d{2}$/;

/** Un créneau tel qu'il est écrit, ou rien : jour réel, heures lisibles, le début avant la fin. */
export function creneauLu(brut: unknown): CreneauDeLEtoile | null {
  if (!brut || typeof brut !== 'object') return null;
  const c = brut as Record<string, unknown>;
  const jour = String(c.jour ?? '');
  const de = String(c.de ?? '');
  const a = String(c.a ?? '');
  if (!JOUR_ISO.test(jour) || !HEURE_HHMM.test(de) || !HEURE_HHMM.test(a) || de >= a) return null;
  const t = Date.parse(`${jour}T12:00:00Z`);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== jour) return null;
  return { jour, de, a };
}
/** Le même créneau, écrit pareil. */
export const memeCreneau = (x: CreneauDeLEtoile, y: CreneauDeLEtoile): boolean => x.jour === y.jour && x.de === y.de && x.a === y.a;

export type RaisonDuRefus = 'adresse' | 'creneau' | 'position';
/** LA RÉPONSE D'UNE CLIENTE, RELUE. Le retrait ou une adresse d'au moins
    trois signes ; un créneau parmi ceux proposés ; une position lisible si
    elle en donne une. Le serveur ne garde que ce qui passe ici. */
export function reponseLue(brut: unknown, proposes: readonly CreneauDeLEtoile[], maintenantIso: string):
  { ok: true; reponse: ReponseDeLEtoile } | { ok: false; raison: RaisonDuRefus } {
  const b = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const retrait = b.retrait === true;
  const adresse = String(b.adresse ?? '').replace(/\s+/g, ' ').trim().slice(0, ADRESSE_AU_PLUS);
  if (!retrait && adresse.length < 3) return { ok: false, raison: 'adresse' };
  const c = creneauLu(b.creneau);
  if (!c || !proposes.some((p) => memeCreneau(p, c))) return { ok: false, raison: 'creneau' };
  let position: { lat: number; lng: number } | undefined;
  if (b.position !== undefined && b.position !== null) {
    const p = b.position as Record<string, unknown>;
    const lat = Number(p?.lat);
    const lng = Number(p?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, raison: 'position' };
    position = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  }
  return { ok: true, reponse: { retrait, adresse: retrait ? '' : adresse, creneau: c, ...(position && !retrait ? { position } : {}), le: maintenantIso } };
}
/* ⟨/etoile-de-l-avent⟩ */

/* ── Les noms ─────────────────────────────────────────────────────────── */
/** Le `type` de la ligne au journal des envois. */
export const TYPE_DE_L_ETOILE = 'etoile-de-l-avent';
/** Le modèle chez Meta : image de l'Étoile en tête, {{1}} l'appel, {{2}} le
    cadeau, un bouton « Choisir ma livraison » vers /etoile/?e=<jeton>. */
export const MODELE_DE_L_ETOILE = 'etoile_de_l_avent';
export const TABLE_DES_ETOILES = 'etoiles_de_l_avent';
/** La fonction Edge que la page du site appelle. */
export const FONCTION_DE_L_ETOILE = 'etoile-de-l-avent';
/** Le chemin de la page sur le site, et le nom de son paramètre. */
export const CHEMIN_DE_LA_PAGE = '/etoile/';
export const PARAMETRE_DU_LIEN = 'e';
/** L'image en tête du message, servie par le site public. */
export const CHEMIN_DE_L_IMAGE = '/assets/avent/etoile-de-l-avent.png';
/** Qui dépose : ni une campagne ni un automate pour la porte d'Opale (la
    nature « nouvelle » suffit : STOP, accord des nouvelles, plafond). */
export const PAR_QUI_DE_L_ETOILE = 'Le Trône · Couronne de l’Avent';
/** Les cadeaux proposés au Trône ; la direction en écrit un autre si elle veut. */
export const CADEAUX_DE_L_ETOILE: readonly string[] = [
  'un bonnet en satin brodé à votre initiale',
  'un porte-clé Maison MND gravé à votre prénom',
  'un flacon d’huile de la Maison à votre nom',
];
/** Sans réponse au bout de 48 heures, l'équipe l'appelle. */
export const APPEL_APRES_H = 48;

/** L'Étoile, telle que la table la garde. */
export type EtoileDeLAvent = {
  id: string;
  branchId: string;
  clientId: string;
  /** Son appel (« Mme Awa »), et son prénom d'usage, figés à l'envoi. */
  appel: string;
  prenom: string;
  /** Le numéro WhatsApp (chiffres seuls), figé à l'envoi. */
  numero: string;
  cadeau: string;
  creneaux: CreneauDeLEtoile[];
  jeton: string;
  creeLe: string;
  creePar?: string;
  /** La ligne d'envoi qui la porte. */
  envoiId: string;
  reponse?: ReponseDeLEtoile;
  livreeLe?: string;
  livreePar?: string;
  annuleeLe?: string;
  annuleePar?: string;
  note?: string;
};

/* ── Le jeton et le lien ───────────────────────────────────────────────── */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** Un jeton de 26 signes, tiré d'aléas (crypto.getRandomValues au Trône). */
export function jetonDeLEtoile(aleas: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < 26; i++) s += ALPHABET[(aleas[i] ?? 0) % ALPHABET.length];
  return s;
}
/** `https://maisonmnd.com/etoile/?e=<jeton>` : le bouton du modèle porte le
    jeton seul (le reste est écrit chez Meta). */
export const lienDeLEtoile = (origine: string, jeton: string): string => `${origine.replace(/\/$/, '')}${CHEMIN_DE_LA_PAGE}?${PARAMETRE_DU_LIEN}=${jeton}`;
/** Le jeton lu dans l'adresse de la page ; rien s'il n'a pas la forme. */
export function jetonDeLAdresse(search: string): string | null {
  try {
    const e = new URLSearchParams(search).get(PARAMETRE_DU_LIEN) ?? '';
    return FORME_DU_JETON_DE_L_ETOILE.test(e) ? e : null;
  } catch { return null; }
}

/* ── Les créneaux ─────────────────────────────────────────────────────── */
export const HEURES_DES_CRENEAUX: readonly { de: string; a: string }[] = [{ de: '09:00', a: '12:00' }, { de: '15:00', a: '18:00' }];
const plusJours = (iso: string, n: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const jourDeLaSemaine = (iso: string): number => new Date(`${iso}T12:00:00Z`).getUTCDay();
/** LES CRÉNEAUX PROPOSÉS PAR DÉFAUT : deux par jour (9 h à 12 h, 15 h à
    18 h), du surlendemain à sept jours, jamais le dimanche. La Maison
    décoche ce qu'elle ne peut pas tenir. */
export function creneauxProposes(aujourdhui: string): CreneauDeLEtoile[] {
  const r: CreneauDeLEtoile[] = [];
  for (let n = 2; n <= 7; n++) {
    const jour = plusJours(aujourdhui, n);
    if (jourDeLaSemaine(jour) === 0) continue;
    for (const h of HEURES_DES_CRENEAUX) r.push({ jour, de: h.de, a: h.a });
  }
  return r;
}
const JOURS_DITS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS_DITS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const heureDite = (hhmm: string): string => {
  const [h, m] = hhmm.split(':');
  return `${Number(h)} h${m && m !== '00' ? ` ${m}` : ''}`;
};
/* LES CRÉNEAUX DE LA PAGE, PAR JOUR — 15 décembre 2026. Yéman, devant la
   première page : « je n'aime pas la sélection des créneaux horaires ».
   Une ligne par jour (« Jeudi 17 décembre »), ses heures en cases à côté
   (« 9 h à 12 h », « 15 h à 18 h ») : on lit le jour une fois, on touche
   une case. Les jours dans l'ordre, les heures dans l'ordre. */
const JOURS_LONGS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « Jeudi 17 décembre », « Mardi 1er décembre ». */
export function jourLong(iso: string): string {
  const [, m, j] = iso.split('-').map(Number);
  return `${JOURS_LONGS[jourDeLaSemaine(iso)]} ${j === 1 ? '1er' : j} ${MOIS_LONGS[m - 1] ?? ''}`;
}
/** « 9 h à 12 h ». */
export const heuresDites = (c: CreneauDeLEtoile): string => `${heureDite(c.de)} à ${heureDite(c.a)}`;
export type JourDeCreneaux = { jour: string; dit: string; creneaux: CreneauDeLEtoile[] };
/** Les créneaux rangés par jour, jours et heures dans l'ordre. */
export function creneauxParJour(creneaux: readonly CreneauDeLEtoile[]): JourDeCreneaux[] {
  const parJour = new Map<string, CreneauDeLEtoile[]>();
  for (const c of [...creneaux].sort((x, y) => x.jour.localeCompare(y.jour) || x.de.localeCompare(y.de))) {
    const l = parJour.get(c.jour) ?? [];
    l.push(c);
    parJour.set(c.jour, l);
  }
  return [...parJour].map(([jour, l]) => ({ jour, dit: jourLong(jour), creneaux: l }));
}
/** Le récapitulatif sous le bouton : « Livraison jeudi 17 décembre, entre 15 h et 18 h. » */
export function choixDit(retrait: boolean, c: CreneauDeLEtoile): string {
  const quand = `${jourLong(c.jour).toLowerCase()}, entre ${heureDite(c.de)} et ${heureDite(c.a)}`;
  return retrait ? `Retrait à la Maison ${quand}.` : `Livraison ${quand}.`;
}
/** Le lien pour revoir une position sur la carte. */
export const lienDeLaCarte = (p: { lat: number; lng: number }): string => `https://www.google.com/maps?q=${p.lat},${p.lng}`;
/** CE QUE LA PAGE DIT QUAND LA POSITION NE VIENT PAS, selon le refus du
    navigateur (code 1 : refusée ; 2 : introuvable ; 3 : trop lente ; sans
    géolocalisation : absente). Jamais « le téléphone » : la page s'ouvre
    aussi sur un ordinateur. */
export type PositionManquee = 'refusee' | 'introuvable' | 'lente' | 'absente';
export const positionManquee = (code: number | null): PositionManquee =>
  code === 1 ? 'refusee' : code === 2 ? 'introuvable' : code === 3 ? 'lente' : 'absente';

/** « jeu. 11 déc. · 9 h à 12 h ». */
export function creneauDit(c: CreneauDeLEtoile): string {
  const [, m, j] = c.jour.split('-').map(Number);
  return `${JOURS_DITS[jourDeLaSemaine(c.jour)]} ${j === 1 ? '1er' : j} ${MOIS_DITS[m - 1] ?? ''} · ${heureDite(c.de)} à ${heureDite(c.a)}`;
}

/* ── Les candidates, au Trône ──────────────────────────────────────────── */
export type FicheDeLAvent = {
  id: string; branchId: string; name: string; phone?: string; archived?: boolean;
  nouvelles?: { oui?: boolean; par?: string } | null;
};
export type RdvDeLAvent = { clientId: string; date: string; status: string; essai?: boolean };
export type RaisonSansEtoile = 'stop' | 'sans-accord' | 'sans-numero' | 'deja';
export type PorteDeLEtoile = { ouverte: true } | { ouverte: false; raison: RaisonSansEtoile };
export type CandidateDeLAvent = { clientId: string; nom: string; derniereVenue: string; porte: PorteDeLEtoile };

export const RAISON_SANS_ETOILE_DITE: Readonly<Record<RaisonSansEtoile, string>> = {
  stop: 'elle a dit STOP',
  'sans-accord': 'pas d’accord pour les nouvelles : son Étoile à sa prochaine visite',
  'sans-numero': 'pas de numéro sur sa fiche',
  deja: 'a déjà son Étoile',
};

/** LA PORTE DE L'ÉTOILE PAR WHATSAPP : jamais après un STOP, jamais sans
    l'accord des nouvelles (la règle de la Maison et celle de Meta), jamais
    sans numéro, jamais deux Étoiles à la même cliente. */
export function porteDeLEtoile(o: { fiche: FicheDeLAvent; dejaUneEtoile: boolean }): PorteDeLEtoile {
  const n = o.fiche.nouvelles;
  if (n?.par === 'stop' && n.oui !== true) return { ouverte: false, raison: 'stop' };
  if (o.dejaUneEtoile) return { ouverte: false, raison: 'deja' };
  if (n?.oui !== true) return { ouverte: false, raison: 'sans-accord' };
  if (!(o.fiche.phone ?? '').replace(/\D/g, '')) return { ouverte: false, raison: 'sans-numero' };
  return { ouverte: true };
}

/** LES CANDIDATES : les clientes de la branche venues (rendez-vous honoré
    ou confirmé) entre `du` et `au`, hors fiches archivées et essais, chacune
    avec sa dernière venue et la porte de son Étoile. Les portes ouvertes
    d'abord, puis par dernière venue, la plus récente en tête. */
export function candidatesDeLAvent(o: {
  fiches: readonly FicheDeLAvent[]; rdvs: readonly RdvDeLAvent[]; etoiles: readonly Pick<EtoileDeLAvent, 'clientId' | 'annuleeLe'>[];
  branchId: string; du: string; au: string;
}): CandidateDeLAvent[] {
  const derniere = new Map<string, string>();
  for (const r of o.rdvs) {
    if (r.essai) continue;
    if (!(r.status === 'honoré' || r.status === 'confirmé')) continue;
    const d = String(r.date ?? '').slice(0, 10);
    if (d < o.du || d > o.au) continue;
    if ((derniere.get(r.clientId) ?? '') < d) derniere.set(r.clientId, d);
  }
  const avecEtoile = new Set(o.etoiles.filter((e) => !e.annuleeLe).map((e) => e.clientId));
  const r: CandidateDeLAvent[] = [];
  for (const f of o.fiches) {
    if (f.branchId !== o.branchId || f.archived) continue;
    const d = derniere.get(f.id);
    if (!d) continue;
    r.push({ clientId: f.id, nom: f.name, derniereVenue: d, porte: porteDeLEtoile({ fiche: f, dejaUneEtoile: avecEtoile.has(f.id) }) });
  }
  return r.sort((a, b) => Number(!!b.porte.ouverte) - Number(!!a.porte.ouverte) || b.derniereVenue.localeCompare(a.derniereVenue) || a.nom.localeCompare(b.nom, 'fr'));
}

/* ── L'Étoile neuve, son colis, sa ligne ───────────────────────────────── */
/** Le cadeau tel qu'il s'écrit dans le message : une ligne, 120 signes au plus. */
export const cadeauPropre = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, 120);

export function etoileNeuve(o: {
  jeton: string; branchId: string; clientId: string; appel: string; prenom: string; numero: string; cadeau: string;
  creneaux: readonly CreneauDeLEtoile[]; maintenantIso: string; par?: string;
}): EtoileDeLAvent {
  const id = `etoile-${o.jeton}`;
  return {
    id, branchId: o.branchId, clientId: o.clientId, appel: o.appel, prenom: o.prenom, numero: o.numero,
    cadeau: cadeauPropre(o.cadeau), creneaux: o.creneaux.map((c) => ({ ...c })), jeton: o.jeton,
    creeLe: o.maintenantIso, ...(o.par ? { creePar: o.par } : {}), envoiId: `env-${id}`,
  };
}

/** Les mots du modèle approuvé chez Meta le 9 décembre 2026, variables posées :
    ce que le fil de la cliente montre. « Bonjour » devant : Meta refuse un
    corps qui commence par une variable. */
export const texteDeLEtoile = (appel: string, cadeau: string): string =>
  `Bonjour ${appel}, vous avez trouvé l’Étoile de la Maison MND.\n\nPour Noël, un cadeau à votre nom vous attend : ${cadeau}.\n\nC’est nous qui vous l’apportons, dans Cotonou, sans frais. Dites-nous où et quand.`;

/** LE COLIS : l'image de l'Étoile en tête (un lien, servi par le site), les
    deux variables du corps, le jeton du bouton. */
export const colisDeLEtoile = (o: { numero: string; appel: string; cadeau: string; jeton: string; lienImage: string }) => ({
  genre: 'whatsapp' as const, numero: o.numero, modele: MODELE_DE_L_ETOILE,
  composants: [
    { type: 'header' as const, parameters: [{ type: 'image' as const, image: { link: o.lienImage } }] },
    { type: 'body' as const, parameters: [{ type: 'text' as const, text: o.appel }, { type: 'text' as const, text: o.cadeau }] },
    { type: 'button' as const, sub_type: 'url' as const, index: '0', parameters: [{ type: 'text' as const, text: o.jeton }] },
  ],
  texteAuFil: texteDeLEtoile(o.appel, o.cadeau),
  parQui: PAR_QUI_DE_L_ETOILE,
});

/** LA LIGNE AU JOURNAL DES ENVOIS, déposée en salle d'attente : le facteur la
    porte, Opale la juge comme une nouvelle (STOP, accord, plafond). */
export function ligneDEnvoiDeLEtoile(o: { etoile: EtoileDeLAvent; partA: string; calme: boolean; maintenantIso: string; lienImage: string }) {
  const e = o.etoile;
  return {
    id: e.envoiId, branchId: e.branchId, type: TYPE_DE_L_ETOILE, canal: 'whatsapp' as const, statut: 'en-attente' as const,
    apptId: '', dateRdv: '', clientId: e.clientId, prenom: e.prenom, quand: o.maintenantIso, deposeLe: o.maintenantIso,
    partA: o.partA, calme: o.calme, genre: 'nouvelles', etoileId: e.id,
    colis: colisDeLEtoile({ numero: e.numero, appel: e.appel, cadeau: e.cadeau, jeton: e.jeton, lienImage: o.lienImage }),
  };
}

/* ── L'état d'une Étoile ───────────────────────────────────────────────── */
export type EtatDeLEtoile = 'en-salle' | 'envoyee' | 'pas-partie' | 'adresse-recue' | 'a-appeler' | 'livree' | 'annulee';
export const ETAT_DIT: Readonly<Record<EtatDeLEtoile, string>> = {
  'en-salle': 'en salle d’attente', envoyee: 'envoyée, sans réponse', 'pas-partie': 'pas partie',
  'adresse-recue': 'adresse reçue', 'a-appeler': 'à appeler', livree: 'livrée', annulee: 'annulée',
};
const PAS_PARTI = /écart|ecart|périm|perim|échec|echec|sans-numero|sans-abonnement/i;
/** Ce que l'Étoile est devenue, d'après elle et sa ligne d'envoi. */
export function etatDeLEtoile(e: EtoileDeLAvent, envoi: { statut?: string; quand?: string } | null | undefined, maintenantMs: number): EtatDeLEtoile {
  if (e.annuleeLe) return 'annulee';
  if (e.livreeLe) return 'livree';
  if (e.reponse) return 'adresse-recue';
  const s = envoi?.statut ?? '';
  if (s === 'en-attente' || s === 'retenu' || s === 'en-envoi' || s === '') return 'en-salle';
  if (PAS_PARTI.test(s)) return 'pas-partie';
  const partiLe = Date.parse(envoi?.quand ?? e.creeLe);
  if (Number.isFinite(partiLe) && maintenantMs - partiLe >= APPEL_APRES_H * 3_600_000) return 'a-appeler';
  return 'envoyee';
}
/** « Livraison jeu. 11 déc. · 9 h à 12 h, Fidjrossè… » ou « Retrait à la Maison, … ». */
export function reponseDite(r: ReponseDeLEtoile): string {
  return r.retrait ? `Retrait à la Maison, ${creneauDit(r.creneau)}` : `Livraison ${creneauDit(r.creneau)}, ${r.adresse}`;
}

/* ── La page du site : ce qu'elle lit ─────────────────────────────────── */
/** Ce que la fonction rend à la page : jamais le numéro, jamais la fiche. */
export type LectureDeLEtoile = {
  ok: true; appel: string; prenom: string; cadeau: string; creneaux: CreneauDeLEtoile[];
  reponse?: Pick<ReponseDeLEtoile, 'retrait' | 'adresse' | 'creneau' | 'position'>; livree: boolean;
} | { ok: false; raison: 'lien' | 'indisponible' | 'trop' };
/** Une position lisible, ou rien. Depuis le 15 décembre 2026, la fonction
    rend la position déjà jointe : sans elle, une cliente qui rouvrait son
    lien et validait de nouveau effaçait sa position sans le savoir. */
const positionLue = (brut: unknown): { lat: number; lng: number } | null => {
  if (!brut || typeof brut !== 'object') return null;
  const p = brut as Record<string, unknown>;
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};
/** La lecture d'une réponse de la fonction, quelle que soit sa forme. */
export function lectureLue(data: unknown, statut?: number): LectureDeLEtoile {
  if (statut === 429) return { ok: false, raison: 'trop' };
  if (!data || typeof data !== 'object') return { ok: false, raison: statut === 404 || statut === 400 ? 'lien' : 'indisponible' };
  const d = data as Record<string, unknown>;
  if (d.ok !== true) return { ok: false, raison: d.erreur === 'lien' ? 'lien' : d.erreur === 'trop' ? 'trop' : 'indisponible' };
  const creneaux = (Array.isArray(d.creneaux) ? d.creneaux : []).map(creneauLu).filter((c): c is CreneauDeLEtoile => !!c);
  const rep = d.reponse && typeof d.reponse === 'object' ? d.reponse as Record<string, unknown> : null;
  const creneauRep = rep ? creneauLu(rep.creneau) : null;
  const positionRep = rep && rep.retrait !== true ? positionLue(rep.position) : null;
  return {
    ok: true, appel: String(d.appel ?? ''), prenom: String(d.prenom ?? ''), cadeau: String(d.cadeau ?? ''), creneaux,
    ...(rep && creneauRep ? { reponse: { retrait: rep.retrait === true, adresse: String(rep.adresse ?? ''), creneau: creneauRep, ...(positionRep ? { position: positionRep } : {}) } } : {}),
    livree: d.livree === true,
  };
}
export const MOTS_DE_LA_PAGE = {
  sur: 'La Couronne de l’Avent',
  titre: (prenom: string) => `Vous avez trouvé l’Étoile${prenom ? `, ${prenom}` : ''}.`,
  cadeau: 'Votre cadeau :',
  comment: 'Comment le recevoir',
  livre: 'Livré chez vous',
  livreAide: 'Dans Cotonou, sans frais',
  retrait: 'À la Maison',
  retraitAide: 'Vous passez le chercher',
  ou: 'Où vous le livrer',
  aide: 'Le quartier, la rue, un repère. Le livreur vous appelle avant d’arriver.',
  position: 'Joindre ma position',
  positionCherche: 'Je cherche votre position…',
  positionAutoriser: 'Si votre navigateur vous le demande, autorisez la position.',
  positionJointe: 'Position jointe',
  positionVoir: 'la voir sur la carte',
  positionRetirer: 'Retirer',
  positionManquee: {
    refusee: 'Votre navigateur ne donne pas la position. Autorisez-la dans ses réglages, ou écrivez simplement un repère.',
    introuvable: 'Cet appareil ne trouve pas sa position. Le repère suffit.',
    lente: 'La position tarde à venir. Réessayez, ou écrivez simplement un repère.',
    absente: 'Ce navigateur ne sait pas donner la position. Le repère suffit.',
  } satisfies Record<PositionManquee, string>,
  positionFacultative: 'Facultatif : le repère suffit.',
  quand: 'Quand',
  quandAide: 'Touchez le moment qui vous convient.',
  quandAideRetrait: 'Touchez le moment où vous passez à la Maison.',
  valider: 'Valider ma livraison',
  validerRetrait: 'Valider mon retrait',
  enCours: 'Un instant…',
  adresseManque: 'Écrivez votre quartier et un repère, ou choisissez « À la Maison ».',
  creneauManque: 'Choisissez un moment.',
  note: 'C’est noté.',
  changer: 'Pour changer, rouvrez simplement le lien de votre message.',
  dejaLivree: 'Votre cadeau vous a été remis. Joyeux Noël.',
  lien: 'Ce lien ne mène à aucune Étoile. Si vous avez reçu le message de la Maison, écrivez-nous sur WhatsApp.',
  indisponible: 'La Maison ne répond pas pour l’instant. Réessayez dans un moment, ou écrivez-nous sur WhatsApp.',
  trop: 'Trop d’essais d’un coup. Réessayez dans quelques minutes.',
  panne: 'La réponse n’est pas partie. Réessayez, ou écrivez-nous sur WhatsApp.',
};
