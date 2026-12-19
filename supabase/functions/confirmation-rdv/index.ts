/* ═══════════════════════════════════════════════════════════════════
   CONFIRMATION-RDV — le mot qui part dès qu'un rendez-vous est pris.

   « Je peux avoir une confirmation WhatsApp automatique pour tous les
   nouveaux RDV ? » (Yéman, 28 août 2026). Oui — et voici comment, avec ce
   qu'il faut savoir.

   ELLE BALAIE, ELLE N'ÉCOUTE PAS. Un rendez-vous peut naître de quatre
   endroits : le Calendrier du Trône, le bouton « + RDV », la modale d'appel
   reçu, et Ma Couronne. Brancher l'envoi sur CHAQUE écran, c'est quatre
   occasions de l'oublier, et zéro confirmation le jour où une cliente ferme
   son téléphone avant que la page ait fini. Le cron passe donc toutes les dix
   minutes et confirme ce qui est neuf, d'où qu'il vienne.

   L'IDEMPOTENCE EST DANS L'IDENTIFIANT. Chaque envoi s'inscrit dans `envois`
   sous `conf-<rdv>-<canal>` : le cron peut se réveiller cent fois, une
   cliente ne reçoit qu'une confirmation. C'est la même règle que `rappels-j1`,
   et c'est elle qui rend le balayage sûr.

   ON NE CONFIRME PAS LE PASSÉ. Un rendez-vous déjà tenu, ou annulé, ne reçoit
   rien : « votre rendez-vous est confirmé » sur un rituel d'hier ferait douter
   de tout le reste.

   LE WHATSAPP N'EST ENVOYÉ QUE SI LES CLÉS META SONT POSÉES (WA_TOKEN,
   WA_PHONE_ID, WA_TEMPLATE_CONF). Sans elles, la fonction envoie le push et
   passe, SANS BRUIT — exactement comme `rappels-j1`. Le jour où la
   vérification Meta aboutit, le WhatsApp part sans qu'on retouche une ligne.

   AUCUN SECRET ICI. Tout vient de l'environnement (supabase secrets set …) —
   ce fichier vit dans un dépôt public.

   Déploiement : Supabase → Edge Functions → New function « confirmation-rdv »
   → coller CE FICHIER ENTIER → Deploy. Puis le cron, toutes les 10 minutes
   (voir docs/BRANCHER-ENVOIS.md).
   ═══════════════════════════════════════════════════════════════════ */

import { createClient } from 'npm:@supabase/supabase-js@2';

/* ⟨en-clair⟩ */
/* LA PRESTATION EN CLAIR (25 novembre 2026, shared/en-clair-pur) : quelques
   mots simples à côté du nom, « Rituel Sówà™ (traitement anti-poux) ». */
const sansAccentsEnClair = (t: string): string =>
  String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Les mots en clair d'une prestation, propres : un espace entre chaque mot,
    rien autour. Vide quand la prestation n'en porte pas. */
const enClairDe = (s: { enClair?: unknown } | null | undefined): string =>
  typeof s?.enClair === 'string' ? s.enClair.replace(/\s+/g, ' ').trim() : '';

/** Le nom, puis ses mots en clair entre parenthèses. Le nom seul quand il n'y
    en a pas, ou quand le nom les dit déjà (« … · lavage et retouche »). */
const nomEtEnClair = (nom: string, enClair?: string | null): string => {
  const n = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const e = String(enClair ?? '').replace(/\s+/g, ' ').trim();
  if (!e || !n) return n;
  return sansAccentsEnClair(n).includes(sansAccentsEnClair(e)) ? n : `${n} (${e})`;
};

/** Les mots en clair de la prestation qui porte CE nom au catalogue : une
    ligne de facture ne garde que le nom écrit le jour de la pièce. Vide quand
    aucune prestation de ce nom n'en porte. */
const enClairDuLibelle = (libelle: string, services: readonly { name?: unknown; enClair?: unknown }[]): string => {
  const l = String(libelle ?? '').replace(/\s+/g, ' ').trim();
  if (!l) return '';
  const s = services.find((x) => typeof x?.name === 'string' && x.name.replace(/\s+/g, ' ').trim() === l && enClairDe(x) !== '');
  return s ? enClairDe(s) : '';
};
/* ⟨/en-clair⟩ */

const TZ = 'Africa/Porto-Novo'; // le fuseau du salon — pas celui du serveur

/** La fenêtre de rattrapage : on regarde les rendez-vous touchés dans les
    deux dernières heures. Large devant un cron de dix minutes, pour qu'une
    panne d'une heure ne fasse perdre aucune confirmation — l'identifiant
    déterministe empêche de toute façon le doublon. */
const FENETRE_MS = 2 * 60 * 60 * 1000;

type Rdv = {
  id: string;
  branchId?: string;
  clientId: string;
  clientName?: string;
  /** Le numéro du parent qui a pris le rendez-vous (fiche à deux numéros). */
  numeroAPrevenir?: string;
  date: string;
  time: string;
  status: string;
  creeLe?: string;
  source?: string;
  /** La confirmation décochée au « + RDV » du Trône (28 octobre 2026). */
  sansConfirmation?: boolean;
  /** Le foyer qui vient ensemble (2 septembre 2026) : un message pour tous (4 novembre 2026). */
  foyerId?: string;
  /** LE RENDEZ-VOUS SUGGÉRÉ (15 novembre 2026) : posé par la Maison, en attente de son oui. */
  suggereLe?: string;
  confirmeeParLaClienteLe?: string;
  /** SUGGÉRÉ À FROID (2 décembre 2026) : posé depuis la fiche ou Aujourd'hui, sans séance ; le modèle `proposition_retour`. */
  suggereAFroid?: boolean;
  /** DÉPLACÉ PAR L'ÉQUIPE (3 décembre 2026, les demandes de l'équipe à Opale) : sa confirmation repart à la nouvelle place. */
  deplacePar?: string;
  deplaceLe?: string;
  serviceIds?: string[];
  /** CHEZ ELLE (8 décembre 2026, « Maison MND at your home ») : l'adresse où la Maison vient ; lu par ⟨at-your-home⟩. */
  domicile?: unknown;
  /** LE RENDEZ-VOUS EN ATTENTE (17 novembre 2026) : né d'une porte en ligne, son échéance, son acompte. */
  attenduJusquAu?: string;
  depositXof?: number;
  depositConfirmed?: boolean;
};

/* LE RENDEZ-VOUS EN ATTENTE — 17 novembre 2026. Bloc RECOPIÉ tel quel de
   `src/shared/rendez-vous-en-attente-pur.ts` (ses choix y sont écrits) ;
   `verifie-les-douze-lunes` confronte les copies. NE RIEN RETOUCHER ENTRE
   LES REPÈRES. Ce balayage n'en lit que le juge (`estEnAttente`) : une place
   tenue depuis le site a déjà reçu sa demande de confirmation de
   demande-submit ; tant qu'elle attend son oui (ou son acompte), elle ne
   reçoit d'ici ni la proposition d'une suggestion, ni « c'est confirmé ». */
/* ⟨rendez-vous-en-attente⟩ */
/** Deux heures : la place d'un rendez-vous pris en ligne se tient ce temps-là sans son oui. */
export const DELAI_DE_L_ATTENTE_MS = 2 * 3_600_000;
/** Son oui donné, il reste l'acompte : la place se tient encore trente minutes au moins. */
export const SURSIS_DE_L_ACOMPTE_MS = 30 * 60_000;
/** Un même numéro ne tient pas plus de trois places sans les avoir confirmées
    (une mère et deux enfants ; au-delà, c'est un Carnet qu'on remplit). */
export const EN_ATTENTE_PAR_NUMERO = 3;
/** Un même numéro ne pose pas plus de cinq places en vingt-quatre heures, confirmées ou non. */
export const POSES_PAR_NUMERO_ET_PAR_JOUR = 5;
/** Une même adresse ne pose pas plus de douze places en vingt-quatre heures
    (un opérateur mobile partage une adresse entre plusieurs téléphones). */
export const POSES_PAR_ADRESSE_ET_PAR_JOUR = 12;
/** Un même numéro ne reçoit pas plus de cinq modèles du site en vingt-quatre
    heures (autant que de places : chaque place tenue envoie le sien). */
export const MODELES_PAR_NUMERO_ET_PAR_JOUR = 5;
/** Un rendez-vous se déplace deux fois depuis le site, pas davantage. */
export const DEPLACEMENTS_AU_PLUS = 2;

/** Les marques que lit le juge. */
export type MarquesDeLAttente = {
  status?: unknown; attenduJusquAu?: unknown; confirmeeParLaClienteLe?: unknown;
  depositXof?: unknown; depositConfirmed?: unknown; placeLibereeLe?: unknown; autreMomentDemandeLe?: unknown;
  /** « Elle a dit oui », noté au comptoir (`noteSonOui`). */
  ouiNoteParLeComptoir?: unknown;
  /** Le jour et l'heure du rendez-vous, à Porto-Novo. */
  date?: unknown; time?: unknown;
};
const marqueDite = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;

/** « AAAA-MM-JJ HH:MM » à Porto-Novo (UTC+1, sans heure d'été) : comme un
    rendez-vous écrit son jour et son heure, et comme la base les compare. */
export const minuteDePortoNovo = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

/** Le début du rendez-vous, « AAAA-MM-JJ HH:MM » ; `null` quand il ne se lit pas. */
export function debutDuRendezVous(a: { date?: unknown; time?: unknown } | null | undefined): string | null {
  const jour = typeof a?.date === 'string' ? a.date : '';
  const heure = typeof a?.time === 'string' ? a.time : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(jour) && /^\d{2}:\d{2}$/.test(heure) ? `${jour} ${heure}` : null;
}

/** SON OUI NOTÉ AU COMPTOIR (« Elle a dit oui », 18 novembre 2026) : la
    Maison tient la place. L'acompte reste attendu, la place ne se libère pas. */
export const ouiDuComptoir = (a: MarquesDeLAttente | null | undefined): boolean =>
  !!a && marqueDite(a.confirmeeParLaClienteLe) && a.ouiNoteParLeComptoir === true;

/** L'acompte que porte le rendez-vous, en francs ; zéro quand il n'en porte pas. */
export const acompteAttendu = (a: MarquesDeLAttente | null | undefined): number => {
  const n = Math.round(Number(a?.depositXof));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** FERME : son oui, et l'acompte reçu quand la prestation en porte un. */
export function estFerme(a: MarquesDeLAttente | null | undefined): boolean {
  if (!a || !marqueDite(a.confirmeeParLaClienteLe)) return false;
  return acompteAttendu(a) <= 0 || a.depositConfirmed === true;
}

/** EN ATTENTE : née d'une porte en ligne (`attenduJusquAu`), tenue, pas encore ferme. */
export function estEnAttente(a: MarquesDeLAttente | null | undefined): boolean {
  return !!a && a.status === 'confirmé' && marqueDite(a.attenduJusquAu) && !estFerme(a);
}

/** L'échéance est passée sans que le rendez-vous soit ferme : la place se
    libère. JAMAIS une place dont l'heure est venue (18 novembre 2026) : prise à
    13 h 30 pour 14 h, elle est au fauteuil quand ses deux heures passent. Seule
    se libère une place dont le jour et l'heure, à Porto-Novo, sont encore à
    venir ; un jour ou une heure qui ne se lisent pas la gardent. Ni une place
    dont le comptoir a noté le oui (`ouiDuComptoir`). */
export function placeALiberer(a: MarquesDeLAttente | null | undefined, maintenantMs: number): boolean {
  if (!estEnAttente(a) || ouiDuComptoir(a) || !Number.isFinite(maintenantMs)) return false;
  const debut = debutDuRendezVous(a);
  if (debut === null || debut <= minuteDePortoNovo(maintenantMs)) return false;
  const t = Date.parse(String(a?.attenduJusquAu));
  return Number.isFinite(t) && Number.isFinite(maintenantMs) && t <= maintenantMs;
}

export type EtatDeLAttente = 'sans-reponse' | 'acompte' | 'ferme' | 'liberee';
/** Où en est un rendez-vous né en attente. `null` : il n'est pas né en attente. */
export function etatDeLAttente(a: MarquesDeLAttente | null | undefined): EtatDeLAttente | null {
  if (!a || !marqueDite(a.attenduJusquAu)) return null;
  if (a.status === 'annulé') return marqueDite(a.placeLibereeLe) ? 'liberee' : null;
  if (estFerme(a)) return 'ferme';
  if (a.status !== 'confirmé') return null;
  return marqueDite(a.confirmeeParLaClienteLe) ? 'acompte' : 'sans-reponse';
}

/** « 14 h 32 » : l'heure de Cotonou d'un instant (UTC+1, sans heure d'été). */
export function heureDeCotonouDite(iso: unknown): string {
  const t = Date.parse(String(iso ?? ''));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t + 3_600_000);
  const m = d.getUTCMinutes();
  return m > 0 ? `${d.getUTCHours()} h ${String(m).padStart(2, '0')}` : `${d.getUTCHours()} h`;
}

/** Ce que la pose écrit : la marque d'une place sans son oui, et son échéance. */
export function marquesDeLaNaissance(maintenantMs: number): { suggereLe: string; attenduJusquAu: string } {
  return { suggereLe: new Date(maintenantMs).toISOString(), attenduJusquAu: new Date(maintenantMs + DELAI_DE_L_ATTENTE_MS).toISOString() };
}

/** Ce que son oui écrit. Avec un acompte encore dû, l'échéance recule à trente
    minutes au moins : elle ne perd pas sa place pendant qu'elle paie. */
export function marquesDuOui(a: MarquesDeLAttente, maintenantMs: number): { confirmeeParLaClienteLe: string; relanceFaite: true; attenduJusquAu?: string } {
  const le = new Date(maintenantMs).toISOString();
  if (acompteAttendu(a) <= 0 || a.depositConfirmed === true) return { confirmeeParLaClienteLe: le, relanceFaite: true };
  const echeance = Date.parse(String(a.attenduJusquAu));
  const sursis = maintenantMs + SURSIS_DE_L_ACOMPTE_MS;
  return {
    confirmeeParLaClienteLe: le, relanceFaite: true,
    attenduJusquAu: new Date(Number.isFinite(echeance) && echeance > sursis ? echeance : sursis).toISOString(),
  };
}

/** Ce que la libération écrit : ni elle ni la Maison n'ont annulé, la place s'est rendue. */
export function marquesDeLaLiberation(maintenantMs: number): { status: 'annulé'; annuleeLe: string; placeLibereeLe: string } {
  const le = new Date(maintenantMs).toISOString();
  return { status: 'annulé', annuleeLe: le, placeLibereeLe: le };
}

/** LA CLÉ D'UN NUMÉRO, pour COMPARER seulement : 229 97 00 00 99 (l'ancien
    plan, celui que Meta livre) et 229 01 97 00 00 99 (le plan de 2024) sont la
    même personne. La règle de `cleWa` (webhook, automate) et de
    `cle_du_numero_wa` (0128). */
export function cleDuNumero(brut: unknown): string {
  let d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) d = d.slice(2);
  else if (!d.startsWith('229') && d.length === 10 && d.startsWith('01')) d = `229${d}`;
  else if (!d.startsWith('229') && d.length === 8) d = `22901${d}`;
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
}

/** Les graphies E.164 qui partagent la clé d'un numéro : au Bénin, avec et
    sans le 01 de 2024 ; ailleurs, lui seul. Pour relire ce qui a été écrit
    avant que la clé existe. */
export function formesDuNumero(telephone: unknown): string[] {
  const cle = cleDuNumero(telephone);
  if (!cle) return [];
  if (cle.length === 11 && cle.startsWith('229')) return [`+22901${cle.slice(3)}`, `+${cle}`];
  return [`+${cle}`];
}

export type RefusDuPlafond = 'trop_de_demandes' | 'trop_en_attente';
/** LE PLAFOND D'UN NUMÉRO : ses places posées depuis vingt-quatre heures, et
    celles qu'il tient encore sans les avoir confirmées. `attente` : la place
    qu'on pose naîtrait en attente. */
export function plafondDuNumero(o: { posesDuJour: number; enAttente: number; attente: boolean }): RefusDuPlafond | null {
  if (o.posesDuJour >= POSES_PAR_NUMERO_ET_PAR_JOUR) return 'trop_de_demandes';
  if (o.attente && o.enAttente >= EN_ATTENTE_PAR_NUMERO) return 'trop_en_attente';
  return null;
}

/** Combien de fois elle l'a déjà déplacé depuis le site. Un rendez-vous
    déplacé avant que le compte existe (`deplaceLe` seul) en compte un. */
export const deplacementsFaits = (a: { deplacements?: unknown; deplaceLe?: unknown; deplacePar?: unknown } | null | undefined): number => {
  const n = Math.round(Number(a?.deplacements));
  const comptes = Number.isFinite(n) && n > 0 ? n : 0;
  return Math.max(comptes, marqueDite(a?.deplaceLe) && a?.deplacePar === 'site' ? 1 : 0);
};
export const peutEncoreSeDeplacer = (a: { deplacements?: unknown; deplaceLe?: unknown; deplacePar?: unknown } | null | undefined): boolean =>
  deplacementsFaits(a) < DEPLACEMENTS_AU_PLUS;

/** LA REMISE SUIT-ELLE LE RENDEZ-VOUS À SON NOUVEAU JOUR ? Une autre heure le
    même jour ne change rien, et la remise de bienvenue d'une amie n'est
    liée à aucun jour. Un autre jour : la place limitée était celle de ce
    jour-là, elle ne suit pas ; l'offre d'un jour de la semaine (le mercredi
    de la Maison) suit quand le nouveau jour en est un ; l'offre d'une saison
    suit. Une offre qu'on ne retrouve plus : dans le doute, pas de remise.

    ET À SA NOUVELLE HEURE (18 décembre 2026, « le mercredi et le samedi de
    16h à 18h », Yéman) : la remise d'une offre bornée en heures
    (`lieeALHeure`) ne suit qu'une heure de sa plage (`heureTombeBien`),
    MÊME LE MÊME JOUR. Une place tenue ne survit pas à une heure sortie de
    sa plage, quelle que soit l'heure où elle a été prise. Sans plage (les
    deux absents), l'heure ne compte pas, comme avant ; la remise de
    bienvenue non plus. */
export function remiseGardeeAuDeplacement(o: {
  aUneRemise: boolean; memeJour: boolean; bienvenue: boolean; offreConnue: boolean; aPlaces: boolean; lieeAuJour: boolean; tombeBien: boolean;
  lieeALHeure?: boolean; heureTombeBien?: boolean;
}): boolean {
  if (o.aUneRemise && !o.bienvenue && o.lieeALHeure && !o.heureTombeBien) return false;
  if (!o.aUneRemise || o.memeJour || o.bienvenue) return true;
  if (!o.offreConnue || o.aPlaces) return false;
  return !o.lieeAuJour || o.tombeBien;
}

/** L'ACOMPTE D'UN PANIER : chaque geste à son taux (Paramètres ›
    Réservation et acompte, `depositPctByService`), sur le prix que le
    serveur connaît. La règle de `depositForServices` (settings.ts). */
export function acompteDesGestes(lignes: readonly { id: string; prixXof: number }[], tauxParGeste: unknown): number {
  const taux = tauxParGeste && typeof tauxParGeste === 'object' && !Array.isArray(tauxParGeste) ? tauxParGeste as Record<string, unknown> : {};
  const pct = (id: string): number => {
    const p = Number(taux[id]);
    return Number.isFinite(p) && p > 0 && p <= 100 ? p : 0;
  };
  return Math.round(lignes.reduce((n, l) => n + Math.max(0, Number(l.prixXof) || 0) * (pct(l.id) / 100), 0));
}

/** L'HEURE EST-ELLE UNE HEURE DE LA GRILLE DU JOUR ? La grille de
    `creneauxLibres` (agenda-pur) : de l'ouverture à la fermeture, au pas de la
    Maison, un point d'avant le premier rendez-vous posé au premier rendez-vous
    (08:30). L'écran ne propose que ces heures-là ; le serveur n'en accepte pas
    d'autre, quoi que dise un appel direct. */
export function heureSurLaGrille(o: { openMin: number; closeMin: number; debutMin: number; premierMin: number; pasMin?: number }): boolean {
  const pas = o.pasMin && o.pasMin > 0 ? o.pasMin : 60;
  if (!Number.isFinite(o.debutMin) || !(o.closeMin > o.openMin)) return false;
  for (let g = o.openMin; g < o.closeMin; g += pas) {
    if (Math.max(g, o.premierMin) === o.debutMin) return true;
  }
  return false;
}

/* LA DURÉE AU CALIBRE ANNONCÉ. Le barème de la Maison porte, par tranche de
   locks, un coefficient de prix ET un coefficient de durée (`durCoef`) : une
   tête Micro demande plus de temps qu'une Medium. La durée posée depuis le
   site l'ignorait : la place tenue était trop courte, et le rituel suivant
   posé dessus. La règle est celle de `personalDurationMin` (pricing.ts) pour
   une visiteuse sans fiche : la tranche de son compte de locks, dans le
   barème de l'atelier du geste s'il en a un, sinon celui de la Maison ; les
   seuls gestes qui suivent le modèle ; jamais les quatre prix fixes ; rien
   quand le barème est suspendu ; au quart d'heure, quinze minutes au moins. */
const GESTES_HORS_BAREME: readonly string[] = ['sv-gbigbi-essentiel', 'sv-rituel-mq6wbusw', 'sv-rituel-mq6zu12s', 'sv-rituel-mp2qnjwa'];
type TrancheDeDuree = { maxLocks: number | null; durCoef: number };
const tranchesLues = (v: unknown): TrancheDeDuree[] => (Array.isArray(v) ? v as { maxLocks?: unknown; durCoef?: unknown }[] : [])
  .map((b) => ({ maxLocks: b?.maxLocks === null || b?.maxLocks === undefined ? null : Number(b.maxLocks), durCoef: Number(b?.durCoef) }))
  .filter((b) => (b.maxLocks === null || Number.isFinite(b.maxLocks)) && Number.isFinite(b.durCoef) && b.durCoef > 0)
  .sort((a, b) => (a.maxLocks ?? Infinity) - (b.maxLocks ?? Infinity));

export type ContexteDeDuree = {
  /** Le compte de locks annoncé (le représentant de sa tranche). 0 : rien d'annoncé. */
  lockCount: number;
  /** `mnd_model_bands` : le barème de la Maison. */
  bandes: unknown;
  /** `mnd_model_band_sets` : les barèmes par atelier. */
  sets?: unknown;
  categories?: readonly { id: string; parentId?: string }[];
  /** `mnd_settings.baremeSuspendu`. */
  suspendu?: boolean;
};
type GesteADuree = { id: string; categoryId?: string; durationMin?: number; scalesWithModel?: boolean };

/** La durée d'un geste pour ce calibre ; celle du catalogue quand rien ne la change. */
export function dureeAuCalibre(s: GesteADuree, o: ContexteDeDuree): number | undefined {
  const base = s.durationMin;
  if (base === undefined || !Number.isFinite(base) || !(o.lockCount > 0) || o.suspendu === true) return base;
  if (s.scalesWithModel !== true || GESTES_HORS_BAREME.includes(s.id)) return base;
  const sets = o.sets && typeof o.sets === 'object' && !Array.isArray(o.sets) ? o.sets as Record<string, unknown> : {};
  let tranches = tranchesLues(o.bandes);
  let id: string | undefined = s.categoryId;
  for (let i = 0; id && i < 8; i += 1) {
    const propres = tranchesLues(sets[id]);
    if (propres.length) { tranches = propres; break; }
    const parent: string | undefined = o.categories?.find((c) => c.id === id)?.parentId;
    id = parent;
  }
  if (tranches.length === 0) return base;
  const tranche = tranches.find((b) => o.lockCount <= (b.maxLocks ?? Infinity)) ?? tranches[tranches.length - 1];
  return Math.max(15, Math.round((base * tranche.durCoef) / 15) * 15);
}

/** Le catalogue, chaque geste à sa durée pour ce calibre : ce que le juge des
    places et l'écran lisent à la place du catalogue nu. */
export function gestesAuCalibre<S extends GesteADuree>(gestes: readonly S[], o: ContexteDeDuree): S[] {
  return gestes.map((s) => {
    const d = dureeAuCalibre(s, o);
    return d === s.durationMin ? s : { ...s, durationMin: d };
  });
}

/* LE DÉFAISAGE SE RÉSERVE EN LIGNE — 17 novembre 2026. Yéman : sur le site,
   une cliente qui veut défaire ses locks et garder ses cheveux libres réserve
   tout de suite le rituel GBÀTÀ™, sans visio ni consultation privée. Le juge
   des places ne connaît que ses ateliers qui se réservent (l'Entretien, la
   Coloration, la décoloration). POUR LA PORTE DU SITE SEULEMENT, l'atelier du défaisage,
   quand il est un atelier à lui (sans parent : rangé sous FÍNFÍN™, il reste
   une restauration et passe par la consultation), se lit comme rangé sous un
   atelier qui se réserve. Rien d'autre ne s'ouvre, et rien du geste ne
   change : sa case « consultation avant », un prix sur devis, un geste éteint
   ou décoché pour le site le ferment toujours ; le juge les lit lui-même. */
export const ATELIERS_DU_DEFAISAGE: readonly string[] = ['cat-defaisage', 'plt-45'];
/** Les familles, telles que le juge des places du site les lit. */
export function famillesAvecLeDefaisage(
  familles: readonly { id: string; parentId?: string }[], ateliersQuiSeReservent: readonly string[],
): { id: string; parentId?: string }[] {
  const sous = ateliersQuiSeReservent.find((id) => familles.some((c) => c.id === id));
  if (!sous) return [...familles];
  const lues = familles.map((c) => (ATELIERS_DU_DEFAISAGE.includes(c.id) && !c.parentId ? { ...c, parentId: sous } : c));
  /* Un catalogue qui range ses gestes dans l'atelier sans en porter la ligne. */
  for (const id of ATELIERS_DU_DEFAISAGE) if (!familles.some((c) => c.id === id)) lues.push({ id, parentId: sous });
  return lues;
}

/** Le nom du modèle Meta de l'attente, tant que le secret n'en dit pas un autre. */
export const MODELE_DE_L_ATTENTE = 'rdv_a_confirmer';

/** Le message de la place tenue (le modèle `rdv_a_confirmer`, {{1}} l'appel,
    {{2}} le moment, {{3}} les gestes). Meta refuse un corps qui finit par une
    variable : il finit par la règle. */
export function texteDeLAttente(o: { appel: string; quand: string; gestes: string }): string {
  return `Bonjour ${o.appel}, la Maison MND tient votre place le ${o.quand} : ${o.gestes}. Répondez « Je confirme » dans les deux heures pour la garder ; sans réponse, la place se libère.`;
}

/** Les deux réponses, dans cet ordre : les boutons du rendez-vous suggéré
    (REPRISE_OK, REPRISE_AUTRE), que le webhook lit depuis le 29 septembre 2026. */
export function composantsDeLAttente(o: { appel: string; quand: string; gestes: string; apptId: string }): unknown[] {
  return [
    { type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.quand }, { type: 'text', text: o.gestes }] },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `REPRISE_OK:${o.apptId}` }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `REPRISE_AUTRE:${o.apptId}` }] },
  ];
}

/** Son oui, sans acompte : c'est confirmé, avec sa référence et le lien de son rendez-vous. */
export function texteDuOui(o: { appel: string; quand: string; reference: string; lien: string }): string {
  return `C’est confirmé, ${o.appel} : ${o.quand}. Référence ${o.reference}.${o.lien ? ` Pour déplacer ou annuler : ${o.lien}` : ''}\nLa Maison vous attend.`;
}

/** « JE CONFIRME », ÉCRIT, POUR TOUTES SES PLACES (18 novembre 2026) : une
    mère tient trois places (elle et ses deux enfants) et écrit « Je
    confirme » ; toutes celles qui attendaient son oui se confirment, et la
    phrase dit combien, et lesquelles, une ligne chacune. Une place dont
    l'acompte reste dû le dit sur sa ligne. */
export function texteDesOuis(o: {
  appel: string;
  places: readonly { quand: string; reference: string; lien: string; acompte?: string; jusqua?: string }[];
}): string {
  const NOMBRES = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six'];
  const combien = NOMBRES[o.places.length] ?? String(o.places.length);
  const toutes = o.places.every((p) => !p.acompte);
  const lignes = o.places.map((p) => (p.acompte
    ? `· ${p.quand} : il reste l’acompte de ${p.acompte}${p.lien ? ` (${p.lien})` : ''}${p.jusqua ? `, place tenue jusqu’à ${p.jusqua}` : ''}.`
    : `· ${p.quand} : confirmé, référence ${p.reference}.${p.lien ? ` Pour déplacer ou annuler : ${p.lien}` : ''}`));
  return `${toutes ? `C’est confirmé, ${o.appel} : vos ${combien} rendez-vous.` : `Merci ${o.appel}, votre oui est noté pour vos ${combien} rendez-vous.`}\n${lignes.join('\n')}\nLa Maison vous attend.`;
}

/** Son oui, avec un acompte : il reste à le régler, et jusqu'à quand. */
export function texteDeLAcompte(o: { appel: string; quand: string; acompte: string; jusqua: string; lien: string }): string {
  return `Merci ${o.appel}. Il reste l’acompte de ${o.acompte} pour confirmer votre rendez-vous du ${o.quand}${o.lien ? ` : ${o.lien}` : '.'}\nVotre place est tenue jusqu’à ${o.jusqua}.`;
}

/** Elle répond après l'échéance : la place s'est libérée, voici où en reprendre une. */
export function texteDeLaPlaceLiberee(o: { appel: string; quand: string; lien: string }): string {
  return `${o.appel}, votre place du ${o.quand} n’a pas été confirmée dans les deux heures : elle s’est libérée.${o.lien ? `\nChoisissez un nouveau moment ici : ${o.lien}` : ''}`;
}

/** « Un autre moment » : la place est rendue tout de suite, elle en choisit une autre. */
export function texteDeLAutreMoment(o: { appel: string; lien: string }): string {
  return `Bien sûr, ${o.appel}. La place est rendue.${o.lien ? `\nChoisissez votre nouveau moment ici : ${o.lien}` : ''}`;
}
/* ⟨/rendez-vous-en-attente⟩ */

/* LE RENDEZ-VOUS SUGGÉRÉ — 15 novembre 2026. Bloc RECOPIÉ tel quel de
   `src/shared/rendez-vous-suggere-pur.ts` (ses choix y sont écrits) ;
   `verifie-les-douze-lunes` confronte les copies. NE RIEN RETOUCHER ENTRE
   LES REPÈRES. */
/* ⟨rendez-vous-suggere⟩ */
/** Les marques que lit le juge : le statut, la pose par la Maison, son oui. */
export type MarquesDeLaSuggestion = {
  status?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown; autreMomentDemandeLe?: unknown;
};
const marquePosee = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;

/** SUGGÉRÉ : posé par la Maison (`suggereLe`), tenu, et pas encore de oui. */
export function estSuggere(a: MarquesDeLaSuggestion | null | undefined): boolean {
  return !!a && a.status === 'confirmé' && marquePosee(a.suggereLe) && !marquePosee(a.confirmeeParLaClienteLe);
}

/** Trois jours avant : la relance d'une suggestion sans réponse. */
export const JOURS_AVANT_LA_RELANCE = 3;

/** « Bonjour Mme F., merci pour votre visite… » : le message de la
    proposition, en fermant la fenêtre (le modèle `proposition_rituel`,
    {{1}} l'appel, {{2}} le moment, {{3}} les gestes). Mot pour mot le corps
    approuvé chez Meta le 15 novembre 2026 : Meta refuse un corps qui finit
    par une variable, la question finale y a été ajoutée. */
export function texteDeLaProposition(o: { appel: string; quand: string; gestes: string }): string {
  return `Bonjour ${o.appel}, merci pour votre visite. Pour garder le rythme de vos locks, nous vous proposons votre prochain rituel le ${o.quand} : ${o.gestes}. Cette date vous convient-elle ?`;
}

/** La relance, trois jours avant, quand elle n'a pas répondu (le modèle
    `reprise_proposee`, mêmes variables). Elle ne dit jamais « votre
    rendez-vous » : elle n'a rien réservé. */
export function texteDeLaRelance(o: { appel: string; quand: string; gestes: string }): string {
  return `Bonjour ${o.appel}, notre proposition du ${o.quand} pour votre prochain rituel (${o.gestes}) vous convient-elle ?`;
}

/** Les deux réponses, dans cet ordre : ce que chaque bouton rapporte au
    webhook (REPRISE_OK / REPRISE_AUTRE, lus depuis le 29 septembre 2026). */
export function composantsDeLaProposition(o: { appel: string; quand: string; gestes: string; apptId: string }): unknown[] {
  return [
    { type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.quand }, { type: 'text', text: o.gestes }] },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `REPRISE_OK:${o.apptId}` }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `REPRISE_AUTRE:${o.apptId}` }] },
  ];
}
/* ⟨/rendez-vous-suggere⟩ */

/* SUGGÉRER UN RENDEZ-VOUS — 2 décembre 2026. Bloc RECOPIÉ tel quel de
   `src/shared/suggerer-un-rendez-vous-pur.ts` (ses choix y sont écrits) par
   `node scripts/terminer-copie-serveur.mjs` ; `verifie-les-douze-lunes`
   confronte la copie. NE RIEN RETOUCHER ENTRE LES REPÈRES. */
/* ⟨suggestion-a-froid⟩ */
/** Le modèle Meta de la suggestion à froid, et le secret qui le nomme. */
export const MODELE_DU_RETOUR = 'proposition_retour';
export const SECRET_DU_RETOUR = 'WA_TEMPLATE_RETOUR';

/** Les jours entre deux dates (AAAA-MM-JJ), à midi : jamais coupés par l'heure. */
const joursEntreLesDates = (depuis: string, jusqua: string): number => {
  const a = Date.parse(`${String(depuis).slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${String(jusqua).slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86_400_000) : NaN;
};

/** {{2}} : DEPUIS QUAND, AVEC SON UNITÉ. « 3 jours », « 1 semaine »,
    « 8 semaines » (semaines pleines, jusqu'à douze), « 3 mois » au-delà de
    douze semaines (au mois le plus proche, jamais moins de trois), « 1 an ».
    `null` : pas de dernière venue lisible, ou venue aujourd'hui (rien de
    « froid » à dire). */
export function derniereVenueDite(derniereIso: string | null | undefined, aujourdhui: string): string | null {
  if (!derniereIso || !/^\d{4}-\d{2}-\d{2}/.test(derniereIso)) return null;
  const j = joursEntreLesDates(derniereIso, aujourdhui);
  if (!Number.isFinite(j) || j < 1) return null;
  if (j < 7) return j === 1 ? '1 jour' : `${j} jours`;
  if (j <= 84) {
    const s = Math.floor(j / 7);
    return s === 1 ? '1 semaine' : `${s} semaines`;
  }
  if (j < 365) return `${Math.max(3, Math.round(j / 30.4375))} mois`;
  const ans = Math.floor(j / 365);
  return ans === 1 ? '1 an' : `${ans} ans`;
}

/** La proposition à froid, mot pour mot le corps déposé chez Meta. */
export function texteDuRetour(o: { appel: string; depuis: string; quand: string; gestes: string }): string {
  return `Bonjour ${o.appel}, votre dernier rituel à la Maison MND date de ${o.depuis}. Pour garder le rythme de vos locks, nous vous proposons le ${o.quand} : ${o.gestes}. Cette date vous convient-elle ?`;
}

/** Les quatre variables et les deux boutons, dans cet ordre : « Je confirme »
    et « Un autre moment » rapportent au webhook les MÊMES charges que la
    proposition d'après la séance (REPRISE_OK / REPRISE_AUTRE) : il les lit
    déjà, rien n'y change. */
export function composantsDuRetour(o: { appel: string; depuis: string; quand: string; gestes: string; apptId: string }): unknown[] {
  return [
    { type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.depuis }, { type: 'text', text: o.quand }, { type: 'text', text: o.gestes }] },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `REPRISE_OK:${o.apptId}` }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `REPRISE_AUTRE:${o.apptId}` }] },
  ];
}

/** Une suggestion à froid : posée depuis la fiche ou Aujourd'hui, sans séance. */
export const estUneSuggestionAFroid = (a: { suggereAFroid?: unknown } | null | undefined): boolean => !!a && a.suggereAFroid === true;

/** SA DERNIÈRE VENUE HONORÉE, aujourd'hui compris, par fiche (AAAA-MM-JJ). */
export function dernieresVenuesDe(rdvs: readonly ({ clientId?: unknown; date?: unknown; status?: unknown } | null | undefined)[], aujourdhui: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of rdvs) {
    if (!a || a.status !== 'honoré' || typeof a.clientId !== 'string' || !a.clientId) continue;
    const d = typeof a.date === 'string' ? a.date.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > aujourdhui) continue;
    const avant = out.get(a.clientId);
    if (!avant || d > avant) out.set(a.clientId, d);
  }
  return out;
}

/** QUEL MODÈLE POUR LA PROPOSITION D'UNE SUGGESTION. À froid : le retour
    seul, son secret posé et sa dernière venue lisible, JAMAIS le modèle
    d'après la séance. Sinon : celui d'après la séance, comme le 15 novembre. */
export type ModeleDeLaProposition =
  | { part: true; modele: string; aFroid: boolean; depuis?: string }
  | { part: false; aFroid: boolean; pourquoi: 'sans-modele' | 'sans-derniere-venue' };
export function leModeleDeLaProposition(
  a: { suggereAFroid?: unknown } | null | undefined,
  o: { rituel: string; retour: string; derniereVenue?: string | null; aujourdhui: string },
): ModeleDeLaProposition {
  if (!estUneSuggestionAFroid(a)) return o.rituel ? { part: true, modele: o.rituel, aFroid: false } : { part: false, aFroid: false, pourquoi: 'sans-modele' };
  const depuis = derniereVenueDite(o.derniereVenue, o.aujourdhui);
  if (!depuis) return { part: false, aFroid: true, pourquoi: 'sans-derniere-venue' };
  if (!o.retour) return { part: false, aFroid: true, pourquoi: 'sans-modele' };
  return { part: true, modele: o.retour, aFroid: true, depuis };
}

/** Le détail de la ligne « écarté » d'une suggestion à froid restée sans
    WhatsApp : la Maison voit pourquoi, la ligne ne se retente pas. */
export function detailDuRetourTu(pourquoi: 'sans-modele' | 'sans-derniere-venue'): string {
  return pourquoi === 'sans-modele'
    ? 'suggestion à froid : le modèle proposition_retour n’est pas encore approuvé chez Meta (secret WA_TEMPLATE_RETOUR absent), rien ne part sur WhatsApp'
    : 'suggestion à froid : sa dernière venue ne se dit pas (aucune venue honorée, ou venue aujourd’hui), rien ne part sur WhatsApp';
}
/* ⟨/suggestion-a-froid⟩ */

/* LE RENDEZ-VOUS DÉPLACÉ PAR L'ÉQUIPE (3 décembre 2026) : un déplacement
   signé « equipe » (whatsapp-automate, les demandes de l'équipe à Opale) se
   confirme de nouveau, à la nouvelle place, sous une clé neuve. Recopié de
   src/shared/demandes-de-l-equipe-pur.ts par terminer-copie-serveur.mjs. */
/* ⟨confirmation-du-deplacement⟩ */
/** UN DÉPLACEMENT DE L'ÉQUIPE, RÉCENT : signé « equipe », il y a moins de
    `fenetreMs` (une horloge en avance de cinq minutes au plus). */
export function deplaceParLEquipeRecemment(
  a: { deplacePar?: unknown; deplaceLe?: unknown } | null | undefined, maintenantMs: number, fenetreMs: number,
): boolean {
  if (a?.deplacePar !== 'equipe' || typeof a.deplaceLe !== 'string') return false;
  const t = Date.parse(a.deplaceLe);
  return Number.isFinite(t) && maintenantMs - t <= fenetreMs && t - maintenantMs <= 5 * 60_000;
}

/** DÉPLACÉ PAR ELLE (10 décembre 2026) : Ma Couronne (`deplacer_une_seance`,
    ou l'écriture de repli) garde l'ancien créneau dans `deplaceeDe` et
    repasse le rendez-vous « en attente ». */
export function deplaceParElle(a: { deplaceeDe?: unknown } | null | undefined): boolean {
  const d = a?.deplaceeDe as { date?: unknown } | null | undefined;
  return !!d && typeof d === 'object' && typeof d.date === 'string' && d.date !== '';
}

/** RECONFIRMÉ PAR LA MAISON, RÉCEMMENT : la base a tracé son passage à
    « confirmé » (`traces`, l'heure du serveur) il y a moins de `fenetreMs`.
    Un rendez-vous qu'elle a déplacé se confirme alors de nouveau, à la
    nouvelle place. Avant, la confirmation de sa première place verrouillait
    la clé : la cliente ne recevait rien pour la date qu'elle avait choisie. */
export function reconfirmeApresSonDeplacement(
  a: { deplaceeDe?: unknown } | null | undefined, confirmeLe: string | undefined, maintenantMs: number, fenetreMs: number,
): boolean {
  if (!deplaceParElle(a) || !confirmeLe) return false;
  const t = Date.parse(confirmeLe);
  return Number.isFinite(t) && maintenantMs - t <= fenetreMs && t - maintenantMs <= 5 * 60_000;
}

/** LA CLÉ DE SA CONFIRMATION : le rendez-vous ; un rendez-vous que l'équipe,
    ou elle-même, a déplacé : le rendez-vous, son jour et son heure
    (« <rdv>-202612111500 »). */
export function cleDeLaConfirmation(a: { id: string; date?: unknown; time?: unknown; deplacePar?: unknown; deplaceeDe?: unknown }): string {
  if (a.deplacePar !== 'equipe' && !deplaceParElle(a)) return a.id;
  const jour = String(a.date ?? '').replace(/-/g, '');
  const heure = String(a.time ?? '').replace(':', '');
  return /^\d{8}$/.test(jour) && /^\d{4}$/.test(heure) ? `${a.id}-${jour}${heure}` : a.id;
}
/* ⟨/confirmation-du-deplacement⟩ */

/* ══ UN RENDEZ-VOUS POSÉ APRÈS SON HEURE NE SE DIT À PERSONNE — 13 sept. 2026 ══
   « Chaque fois que je pose un rendez-vous dans le passé, n'envoie aucun
   WhatsApp, aucun rappel, rien à la cliente par l'API » (Yéman).

   Un rituel saisi après coup (une venue sans rendez-vous, un carnet mis à
   jour le soir) n'est pas une réservation : le confirmer écrirait à une
   cliente déjà repartie. LE JUGE : l'instant du rendez-vous, à l'heure du
   salon, comparé à l'instant où il a été POSÉ. Cet instant vient d'abord de
   la trace signée par la base (0092, heure du serveur), à défaut de
   `creeLe` (horloge de l'appareil). Un rendez-vous déplacé ensuite vers
   l'avenir redevient une vraie réservation, et reçoit ses messages.

   Recopié à l'identique dans avis-google et dans `shared/agenda.ts` (une
   fonction Edge n'importe rien du dépôt) ; éprouvé par `verifie-envois`. */
const momentDuRdv = (a: { date: string; time?: string }): number => {
  const h = /^\d{1,2}:\d{2}$/.test(a.time ?? '') ? (a.time as string).padStart(5, '0') : '23:59';
  return new Date(`${a.date}T${h}:00+01:00`).getTime();
};

const poseApresSonHeure = (a: { date: string; time?: string; creeLe?: string }, poseLe?: string): boolean => {
  const quand = Date.parse(poseLe ?? a.creeLe ?? '');
  return Number.isFinite(quand) && momentDuRdv(a) <= quand;
};

/* ══ « C'EST CONFIRMÉ » NE SE DIT QUE D'UN RENDEZ-VOUS CONFIRMÉ — 18 sept. 2026 ══
   Arbitrage de Yéman (maquette `maquette-le-journal-des-envois.html`). Avant,
   tout rendez-vous non annulé était confirmé : la cliente du site lisait
   « c'est confirmé » sur une place encore en attente. Désormais le message
   part quand le rendez-vous PASSE à « confirmé », d'où qu'il vienne ; son
   `updated_at` bouge à ce moment-là, le balayage le voit dans les dix minutes.
   Recopié à l'identique de `shared/agenda.ts` ; éprouvé par `verifie-envois`. */
const estAConfirmer = (
  a: { status: string; clientId?: string; date: string; time?: string },
  maintenantMs: number,
): boolean => a.status === 'confirmé' && !!a.clientId && momentDuRdv(a) > maintenantMs;

/* ══ UNE CONFIRMATION NE RATTRAPE JAMAIS LE PASSÉ — 21 septembre 2026 ══
   « Pourquoi tous ces messages sont partis aujourd'hui à 18 h ? Je veux
   juste les rappels du lendemain, pas tous les rendez-vous d'ici 2027 »
   (Yéman). Ce soir-là, une écriture en bloc a touché des rendez-vous
   d'octobre ; le balayage les a crus neufs et chaque cliente a reçu « c'est
   confirmé » des semaines après avoir pris sa place.

   LA FAUTE ÉTAIT DE REGARDER LA DERNIÈRE ÉCRITURE : elle bouge à chaque
   geste, à chaque synchronisation, à chaque réparation. ON REGARDE DONC
   L'HEURE DE POSE, qui ne bouge jamais. Sans aucune heure de pose, on ne
   confirme pas. La réservation du site fait exception : elle naît « en
   attente » et la Maison la confirme plus tard, c'est tout l'objet de son
   message. Recopié à l'identique de `shared/agenda.ts`.

   WHATSAPP AUSSI — 9 octobre 2026. Une inconnue qui réserve sur WhatsApp
   (`whatsapp-automate`) n'a pas encore de fiche : comme celle du site, son
   rendez-vous attend que le Trône la rattache, parfois des heures plus tard.
   Sa confirmation est déjà dite dans la conversation, et la ligne
   `conf-<rdv>-whatsapp` posée avec le rendez-vous verrouille le modèle
   payant ; si cette parole a échoué, le modèle prend le relais au
   rattachement. */
const confirmationEstNeuve = (
  a: { source?: string; creeLe?: string },
  poseLe: string | undefined,
  maintenantMs: number,
  fenetreMs: number,
): boolean => {
  if (a.source === 'site' || a.source === 'whatsapp') return true;
  const pose = Date.parse(poseLe ?? a.creeLe ?? '');
  return Number.isFinite(pose) && maintenantMs - pose <= fenetreMs;
};

/** La version de ce fichier, rendue dans chaque réponse : dire ce qui tourne
    vraiment évite de chercher une panne dans un fichier qui n'est pas celui
    qu'on croit déployé. */
const VERSION = '2026-12-18-d · la copie de la règle de l’attente (remiseGardeeAuDeplacement) connaît l’heure de la venue : la remise d’une offre bornée en heures ne suit pas une heure sortie de sa plage, même le même jour ; cette fonction ne l’appelle pas, rien ne change à ce qui part ; 2026-12-18-c · le push du foyer va au parent payeur : une tête sans compte Ma Couronne dont la famille a une payeuse (families.payerClientId, une autre fiche) reçoit sa notification sur l’appli de la payeuse ; les têtes d’un même foyer, le même jour, vers la même payeuse, n’en font qu’une, portée par la plus tôt, qui les nomme (« Le rendez-vous de Jade et Faith est retenu … ») ; la ligne du journal porte la payeuse (clientId) et les têtes (clientIds, apptIds) ; une tête qui a son compte garde son push ; le WhatsApp du foyer ne change pas ; 2026-12-18-b · l’arrêt d’avance d’une confirmation déplacée ne vaut que pour sa place : la confirmation d’un rendez-vous déplacé (cleDeLaConfirmation avec sa place) a sa propre clé (confirmation:<rdv>:AAAAMMJJHHMM) ; « Ne pas envoyer » posé sur l’ancienne heure ne la tait plus ; 2026-12-18-a · la copie de la porte (peutOnLuiEcrire) connaît le genre relance-devis (Rubis, lot 2b), un service comme la relance d’une facture : rien ne change à ce qui part ; 2026-12-10-a · déplacé par elle puis reconfirmé : un rendez-vous que la cliente a déplacé (deplaceeDe) se confirme de nouveau à sa nouvelle place, sous une clé neuve (jour et heure), quand la base trace son passage à « confirmé » dans la fenêtre ; ni l’heure de pose ni le raccourci du site ne le réveillent ; 2026-12-09-a ·l’Étoile de l’Avent : la copie de la porte (peutOnLuiEcrire) connaît le genre etoile-de-l-avent, une nouvelle (STOP, accord des nouvelles, plafond) ; 2026-12-08-a · Maison MND at your home : un rendez-vous chez elle (drapeau domicile ou prestation de déplacement, bloc ⟨at-your-home⟩) ne reçoit pas le plan pour venir (écarté : à domicile, la raison dans plansRetenus, jamais une ligne plan-<numéro> qui le verrouillerait) ; son push dit « la Maison vient chez vous » et l’adresse ; le modèle WhatsApp de confirmation, au texte fixe, part tel quel ; 2026-12-03-b · un plafond de messages par cliente (audit B11) : la copie de la porte (peutOnLuiEcrire) porte le plafond du jour et de la semaine ; la proposition en salle est jugée par le facteur ; rien d’autre ne change ici ; 2026-12-02-a · suggérer un rendez-vous : une suggestion à froid (suggereAFroid, posée depuis la fiche ou Aujourd’hui) reçoit le modèle proposition_retour (secret WA_TEMPLATE_RETOUR ; l’appel, depuis sa dernière venue honorée, le moment, les gestes ; les mêmes boutons REPRISE_OK et REPRISE_AUTRE), jamais proposition_rituel ; sans le secret, rien sur WhatsApp et la ligne conf-<rdv>-whatsapp le dit (« écarté ») ; 2026-12-01-b · un STOP qui tient sa promesse (audit A9) : la proposition du prochain rituel (WhatsApp et notification) ne part plus à qui a dit STOP (sa fiche ou son numéro), ni à une fiche archivée : écrite telle qu’elle partirait, mais « écarté », la raison dite (peutOnLuiEcrire), en salle comme quand le facteur se tait ; la confirmation, un service, part comme avant ; 2026-12-01-a · le plan après la confirmation : une nouvelle cliente (aucune venue) reçoit le plan pour venir juste après sa confirmation, une fois par numéro (plan-<numéro>), fenêtre ouverte par l’image et le lien, sinon par le modèle plan_pour_venir (WA_TEMPLATE_PLAN) ; 2026-11-25-a · les prestations en clair dans proposition_rituel ;2026-11-18-b · la règle de l’attente recopiée du dépôt (une place dont l’heure est venue, ou dont le comptoir a noté le oui, ne se libère pas ; « Je confirme » écrit pour toutes ses places) ; le balayage ne change pas · 2026-11-18-a · le rendez-vous en attente : une place tenue depuis le site, tant qu’elle attend son oui ou son acompte, ne reçoit ni proposition ni confirmation ; elle les reçoit ferme · 2026-11-15-b · la proposition finit par « Cette date vous convient-elle ? », comme le modèle approuvé chez Meta · 2026-11-15-a · le rendez-vous suggéré : un rendez-vous posé « Suggéré par la Maison » reçoit la proposition (modèle proposition_rituel, WA_TEMPLATE_PROPOSITION, « Je confirme » et « Un autre moment ») à la place de la confirmation, une seule fois ; sans le modèle, rien ne part sur WhatsApp · 2026-11-11-a · ce qui va partir : une confirmation arrêtée d’avance, ou d’un modèle en pause, ne part pas ; le modèle à liens en pause, l’ancien part à sa place ; un message par foyer, qui nomme chaque tête ; un périmé retenu par Opale ne se redépose pas';

/* LE LIEN DU RENDEZ-VOUS — 3 novembre 2026. Bloc RECOPIÉ tel quel de
   `src/shared/lien-du-rdv-pur.ts` (ses choix y sont écrits) ;
   `verifie-les-douze-lunes` confronte les copies. NE RIEN RETOUCHER ENTRE
   LES REPÈRES. */
/* ⟨lien-du-rdv⟩ */
/** Les adresses fixes des deux boutons du modèle `confirmation_rdv_liens`. */
export const URL_DU_RDV = 'https://maisonmnd.com/rdv/?v=';
export const URL_DE_L_AGENDA = 'https://maisonmnd.com/rdv/agenda/?v=';

/** La référence dite à la cliente : « MND-7K3Q ». Quatre signes tirés d'un
    alphabet sans 0, O, 1 ni I ; la même pour un même rendez-vous, partout
    (l'écran du site, le modèle, la page du rendez-vous, le Trône). */
export const ALPHABET_DE_LA_REFERENCE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PREFIXE_DE_LA_REFERENCE = 'MND-';
export const FORME_DE_LA_REFERENCE = /^MND-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;
export function referenceDuRendezVous(apptId: string): string {
  /* FNV-1a sur 32 bits : stable, sans dépendance, suffisant pour une
     référence lue par une personne (le jour et l'heure l'accompagnent). */
  let h = 0x811c9dc5;
  for (const c of String(apptId ?? '')) {
    h ^= c.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let s = '';
  for (let i = 0; i < 4; i++) { s += ALPHABET_DE_LA_REFERENCE[h % 32]; h = Math.floor(h / 32); }
  return `${PREFIXE_DE_LA_REFERENCE}${s}`;
}

/** Le jeton : `<id du rendez-vous>.<22 signes de signature>`. L'identifiant
    ne porte jamais de point ; la signature est HMAC-SHA-256 de « rdv: » +
    identifiant, en base64url, coupée à 22 signes (132 bits). Un seul mot
    de [A-Za-z0-9._-] : c'est ce qu'un bouton de modèle Meta accepte. */
export const FORME_DU_JETON_DU_RDV = /^[A-Za-z0-9_-]{1,120}\.[A-Za-z0-9_-]{22}$/;
const base64url = (octets: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function signe(secret: string, texte: string): Promise<string> {
  const enc = new TextEncoder();
  const cle = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return base64url(await crypto.subtle.sign('HMAC', cle, enc.encode(texte))).slice(0, 22);
}
export async function jetonDuRendezVous(secret: string, apptId: string): Promise<string> {
  if (!secret || !/^[A-Za-z0-9_-]{1,120}$/.test(apptId)) throw new Error('jeton du rendez-vous : identifiant ou secret impossible');
  return `${apptId}.${await signe(secret, `rdv:${apptId}`)}`;
}
/** L'identifiant du rendez-vous que le jeton désigne, ou null s'il est
    faux, forgé ou mal formé. La comparaison ne s'arrête pas à la première
    différence. */
export async function apptIdDuJeton(secret: string, jeton: unknown): Promise<string | null> {
  const j = String(jeton ?? '');
  if (!secret || !FORME_DU_JETON_DU_RDV.test(j)) return null;
  const i = j.lastIndexOf('.');
  const apptId = j.slice(0, i);
  const attendu = await signe(secret, `rdv:${apptId}`);
  const donne = j.slice(i + 1);
  let diff = attendu.length ^ donne.length;
  for (let k = 0; k < attendu.length; k++) diff |= attendu.charCodeAt(k) ^ donne.charCodeAt(k);
  return diff === 0 ? apptId : null;
}

/* LE MODÈLE DE LA CONFIRMATION, AVEC OU SANS LIENS. `confirmation_rdv`
   (approuvé) : « Bonjour {{1}}, c'est confirmé : votre rendez-vous est
   retenu {{2}}. Nous vous attendons. Merci de nous prévenir en cas
   d'empêchement. » `confirmation_rdv_liens` (à faire approuver, secret
   WA_TEMPLATE_CONF_LIENS) : « Bonjour {{1}}, c'est confirmé : votre
   rendez-vous est retenu {{2}}. Votre référence : {{3}}. Nous vous
   attendons. Pour déplacer ou annuler, touchez le bouton ci-dessous. »,
   puis deux boutons à URL dynamique, « Déplacer ou annuler » et « Ajouter à
   mon agenda », chacun avec le jeton. Tant que le secret n'est pas posé,
   ou si Meta refuse le modèle neuf (#132xxx), l'ancien part. */
export type ConfirmationAEnvoyer = { avecLiens: boolean; prenom: string; quand: string; reference: string; jeton: string };
export function composantsDeLaConfirmation(o: ConfirmationAEnvoyer): unknown[] {
  const corps = [{ type: 'text', text: o.prenom }, { type: 'text', text: o.quand }];
  if (!o.avecLiens) return [{ type: 'body', parameters: corps }];
  return [
    { type: 'body', parameters: [...corps, { type: 'text', text: o.reference }] },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: o.jeton }] },
    { type: 'button', sub_type: 'url', index: '1', parameters: [{ type: 'text', text: o.jeton }] },
  ];
}
/** Ce que le fil de la Maison montre de la confirmation partie. */
export function texteDeLaConfirmation(o: Pick<ConfirmationAEnvoyer, 'avecLiens' | 'prenom' | 'quand' | 'reference'>): string {
  return o.avecLiens
    ? `Bonjour ${o.prenom}, c'est confirmé : votre rendez-vous est retenu ${o.quand}. Votre référence : ${o.reference}. Nous vous attendons. Pour déplacer ou annuler, touchez le bouton ci-dessous.`
    : `Bonjour ${o.prenom}, c'est confirmé : votre rendez-vous est retenu ${o.quand}. Nous vous attendons. Merci de nous prévenir en cas d'empêchement.`;
}

/** Les mots que la cliente envoie au WhatsApp de la Maison depuis la page
    du rendez-vous : la réception les comprend (déplacer, annuler). */
export const motPourDeplacer = (quand: string, reference: string): string =>
  `Bonjour, je souhaite déplacer mon rendez-vous du ${quand} (réf. ${reference}). Quelles places avez-vous ?`;
export const motPourAnnuler = (quand: string, reference: string): string =>
  `Bonjour, je dois annuler mon rendez-vous du ${quand} (réf. ${reference}). Merci de votre compréhension.`;

/** LE FICHIER .ICS, à l'heure de Cotonou (UTC+1 toute l'année), sans rien
    de plus que ce que l'écran dit. Le site le construit (l'écran Réservé, la
    page /rdv/agenda/) ; le banc le tient. */
export function ficheAgendaICS(o: { apptId: string; date: string; heure: string; dureeMin: number; titre: string; note: string; lieu?: string }): string {
  const [h, m] = o.heure.split(':').map(Number);
  const debut = new Date(Date.UTC(Number(o.date.slice(0, 4)), Number(o.date.slice(5, 7)) - 1, Number(o.date.slice(8, 10)), h, m));
  const fin = new Date(debut.getTime() + Math.max(60, o.dureeMin || 60) * 60_000);
  const t = (d: Date) => `${d.toISOString().slice(0, 10).replace(/-/g, '')}T${d.toISOString().slice(11, 16).replace(':', '')}00`;
  const texte = (s: string) => String(s ?? '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Maison MND//site//FR', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${o.apptId}@maisonmnd.com`,
    `DTSTAMP:${t(new Date(Date.UTC(Number(o.date.slice(0, 4)), Number(o.date.slice(5, 7)) - 1, Number(o.date.slice(8, 10)))))}Z`,
    `DTSTART;TZID=Africa/Porto-Novo:${t(debut)}`, `DTEND;TZID=Africa/Porto-Novo:${t(fin)}`,
    `SUMMARY:${texte(o.titre)}`, `LOCATION:${texte(o.lieu ?? 'Maison MND · Cotonou')}`, `DESCRIPTION:${texte(o.note)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
/* LE RETOUR D'UNE CLIENTE, EN UN TOUCHER — 3 novembre 2026 (le septième
   changement). Sur le site, « Déjà cliente ? » demande son numéro ; le
   serveur ne dit JAMAIS si le numéro est connu (rien ne se lit en tapant le
   numéro d'une autre) : si la Maison la connaît, le modèle approuvé
   `reservation_preparee` part sur CE WhatsApp, avec ses derniers gestes
   cochés et ce jeton d'identité en quatrième segment du lien `?r=`. La page
   le rend au serveur, qui remplit prénom, nom, civilité et numéro. Sept
   jours, puis le jeton ne vaut plus. */
export const FORME_DU_JETON_D_IDENTITE = /^[A-Za-z0-9_-]{1,80}~\d{8}~[A-Za-z0-9_-]{22}$/;
export const JOURS_DU_JETON_D_IDENTITE = 7;
export const jourCompact = (iso: string): string => String(iso ?? '').slice(0, 10).replace(/-/g, '');
export async function jetonDIdentite(secret: string, clientId: string, valableJusquAuISO: string): Promise<string> {
  const jour = jourCompact(valableJusquAuISO);
  if (!secret || !/^[A-Za-z0-9_-]{1,80}$/.test(clientId) || !/^\d{8}$/.test(jour)) throw new Error('jeton d identité : impossible');
  return `${clientId}~${jour}~${await signe(secret, `identite:${clientId}:${jour}`)}`;
}
/** La fiche que le jeton désigne, ou null : faux, forgé, mal formé, ou passé. */
export async function clientIdDuJetonDIdentite(secret: string, jeton: unknown, aujourdhuiISO: string): Promise<string | null> {
  const j = String(jeton ?? '');
  if (!secret || !FORME_DU_JETON_D_IDENTITE.test(j)) return null;
  const [clientId, jour, donne] = j.split('~');
  if (jour < jourCompact(aujourdhuiISO)) return null;
  const attendu = await signe(secret, `identite:${clientId}:${jour}`);
  let diff = attendu.length ^ donne.length;
  for (let k = 0; k < attendu.length; k++) diff |= attendu.charCodeAt(k) ^ donne.charCodeAt(k);
  return diff === 0 ? clientId : null;
}
/* LE SECRET QUI SIGNE LES DEUX JETONS : celui que la plateforme pose dans
   CHAQUE fonction, le même partout. Les clés de la Maison (CLE_SERVICE,
   SERVICE_KEY) ne se lisent pas dans le même ordre d'une fonction à l'autre ;
   un jeton signé par l'une ne se relirait pas dans l'autre. Le site n'en
   connaît que le nom. */
export const NOM_DU_SECRET_DES_LIENS = 'SUPABASE_SERVICE_ROLE_KEY';

/** Meta refuse le MODÈLE, pas la cliente : pas encore approuvé, en pause,
    désactivé, ou des variables qui ne tombent pas juste (#132000 à #132999).
    Alors l'ancienne confirmation part, le jour même. */
export const refusDuModele = (code: unknown): boolean => {
  const n = Number(code);
  return Number.isInteger(n) && n >= 132000 && n < 133000;
};
/** Ce qu'une confirmation à liens déposée en salle emporte pour le cas où
    Meta refuserait le modèle neuf : l'ancien, ses variables, ses mots. */
export type RepliDuModele = { modele: string; composants: unknown[]; texteAuFil: string };

/** Ce que la page du rendez-vous dit de lui : à venir, passé, annulé. Un
    rendez-vous honoré est passé, même le jour même. */
export type EtatDuRdv = 'a-venir' | 'passe' | 'annule';
export function etatDuRendezVous(r: { date?: string; status?: string }, aujourdhuiISO: string): EtatDuRdv {
  if (r.status === 'annulé') return 'annule';
  if (r.status === 'honoré') return 'passe';
  return String(r.date ?? '') < String(aujourdhuiISO ?? '').slice(0, 10) ? 'passe' : 'a-venir';
}

/** LES COORDONNÉES D'UNE FICHE, POUR LE FORMULAIRE DU SITE : le prénom (le
    premier mot du nom), le reste du nom, la civilité si la fiche la dit
    (jamais supposée), et le numéro coupé en indicatif et chiffres. Un
    numéro d'un pays que la liste ne connaît pas garde tout son « + » et un
    indicatif vide : le formulaire le prend tel quel. */
export const INDICATIFS_DU_RETOUR = ['+229', '+225', '+228', '+226', '+227', '+221', '+237', '+234', '+233', '+241', '+242', '+243', '+33', '+32', '+41', '+44', '+49', '+39', '+34', '+1'];
export function coordonneesDeLaFiche(f: { name?: unknown; civilite?: unknown; auMasculin?: unknown; phone?: unknown }): { prenom: string; nom: string; civilite: string; numero: string; dial: string } {
  const mots = String(f.name ?? '').trim().split(/\s+/).filter(Boolean);
  /* « Au masculin » est l'ancienne marque d'un Monsieur (avant le 2 octobre
     2026) : elle dit la civilité, elle ne la suppose pas. */
  const civilite = f.civilite === 'madame' || f.civilite === 'mademoiselle' || f.civilite === 'monsieur' ? String(f.civilite)
    : f.auMasculin === true ? 'monsieur' : '';
  const brut = String(f.phone ?? '').replace(/[^\d+]/g, '');
  const e164 = brut.startsWith('+') ? brut : brut.startsWith('00') ? `+${brut.slice(2)}` : '';
  const dial = e164 ? (INDICATIFS_DU_RETOUR.find((d) => e164.startsWith(d) && e164.length > d.length + 6) ?? '') : '';
  return {
    prenom: mots[0] ?? '', nom: mots.slice(1).join(' '), civilite,
    numero: dial ? e164.slice(dial.length) : e164 || brut.replace(/\D/g, ''), dial: dial || (e164 ? '' : '+229'),
  };
}

/** LES GESTES DU DERNIER RITUEL, cochés d'avance dans la réservation
    préparée : ceux du rendez-vous honoré ou confirmé le plus récent déjà
    passé (aujourd'hui compris), sinon du prochain. Jamais un annulé ; six au
    plus, comme le formulaire. */
export function gestesDuDernierRituel(rdvs: { date?: string; status?: string; serviceIds?: unknown }[], aujourdhuiISO: string): string[] {
  const jour = String(aujourdhuiISO ?? '').slice(0, 10);
  const vivants = rdvs.filter((r) => r.status !== 'annulé' && Array.isArray(r.serviceIds) && (r.serviceIds as unknown[]).length > 0 && !!r.date);
  const passes = vivants.filter((r) => String(r.date) <= jour).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const avenir = vivants.filter((r) => String(r.date) > jour).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const choisi = passes[0] ?? avenir[0];
  if (!choisi) return [];
  return [...new Set((choisi.serviceIds as unknown[]).map(String).filter((g) => /^[A-Za-z0-9_-]{1,80}$/.test(g)))].slice(0, 6);
}
/** Le mot du bouton de `reservation_preparee` pour une cliente qui revient :
    le même format que `jetonDuLien` (src/shared/lien-reservation.ts), le
    parcours de l'entretien, le calibre vide, le jeton d'identité en quatrième
    segment. Le banc le relit avec `lienLu`. */
export const jetonDuLienDuRetour = (gestes: string[], identite: string): string =>
  ['entretien', gestes.filter((g) => /^[A-Za-z0-9_-]{1,80}$/.test(g)).join('~'), '', identite].join('.');
/** Le {{2}} du modèle : les gestes dits, ou la venue quand il n'y en a pas. */
export const gestesDitsDuRetour = (noms: string[]): string => noms.filter(Boolean).join(' et ') || 'votre prochaine venue';
/* ⟨/lien-du-rdv⟩ */
/** Le secret des jetons, le même dans chaque fonction (voir le bloc). */
const SECRET_DES_LIENS = (Deno.env.get(NOM_DU_SECRET_DES_LIENS) ?? '').trim();

/* LE MESSAGE DU FOYER, 4 novembre 2026. « Un seul message par foyer, au
   numéro du foyer, qui nomme toutes les têtes » (maquette du parcours du
   foyer, arbitrage 3, validée par Yéman). Deux sœurs posées ensemble (même
   `foyerId`, même jour, même numéro) reçoivent UNE confirmation : « Bonjour
   Jade et Faith, c'est confirmé : votre rendez-vous est retenu mardi 22
   décembre 2026 à 10 h. » Bloc RECOPIÉ tel quel de
   `src/shared/message-du-foyer-pur.ts` ; `verifie-les-douze-lunes` confronte
   les copies. NE RIEN RETOUCHER ENTRE LES REPÈRES. */
/* ⟨message-du-foyer⟩ */
/** Une tête à prévenir : son rendez-vous, et le numéro où on la prévient. */
export type TeteAPrevenir = { id: string; clientId?: string; foyerId?: string; date: string; time?: string; status?: string; numero?: string | null };
/** Un foyer à prévenir : la tête qui porte le message (la plus tôt), puis toutes, dans l'ordre. */
export type FoyerAPrevenir<T extends TeteAPrevenir> = { cle: string; porteur: T; tetes: T[] };

/** Le prénom d'une fiche, jamais le nom de famille. TOUT LE PRÉNOM COMPOSÉ
    (7 novembre 2026) : son prénom d'usage (`usage`), sinon celui que le Trône
    devine du nom (`prenomDUsage`, la copie ⟨prenom-d-usage⟩ des fonctions). */
export const prenomDeLaTete = (nom: unknown, usage?: unknown): string => prenomDUsage({ name: nom, prenomUsage: usage });

/** Les prénoms dits en français : « Jade », « Jade et Faith », « Jade, Faith et Maëlle ». */
export function prenomsDits(prenoms: readonly string[]): string {
  const p = prenoms.map((x) => String(x ?? '').trim()).filter(Boolean);
  if (p.length <= 1) return p[0] ?? '';
  return `${p.slice(0, -1).join(', ')} et ${p[p.length - 1]}`;
}

/** La clé du numéro : 229 et huit chiffres, que Meta et la fiche l'écrivent avec ou sans le 01. */
export const cleDuNumeroDuFoyer = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  const n = !d ? '' : d.startsWith('00229') ? d.slice(2) : d.startsWith('229') ? d : d.length === 10 && d.startsWith('01') ? `229${d}` : d.length === 8 ? `22901${d}` : d;
  return n.length === 13 && n.startsWith('22901') ? `229${n.slice(5)}` : n;
};

const heureDuFoyer = (t?: string): string => (/^\d{1,2}:\d{2}$/.test(t ?? '') ? (t as string).padStart(5, '0') : '23:59');
const plusTot = (a: TeteAPrevenir, b: TeteAPrevenir): number =>
  `${a.date} ${heureDuFoyer(a.time)} ${a.id}`.localeCompare(`${b.date} ${heureDuFoyer(b.time)} ${b.id}`);

/** Le foyer d'une tête : son `foyerId`, son jour, la clé de son numéro. Sans foyer ou sans numéro, elle est seule. */
export const cleDuFoyer = (t: TeteAPrevenir): string => {
  const numero = cleDuNumeroDuFoyer(t.numero);
  return t.foyerId && t.date && numero ? `foyer|${t.foyerId}|${t.date.slice(0, 10)}|${numero}` : `seule|${t.id}`;
};

/** LES FOYERS À PRÉVENIR : un groupe par foyer, par jour et par numéro, jamais un rendez-vous annulé ; la tête la plus tôt porte le message. */
export function foyersAPrevenir<T extends TeteAPrevenir>(tetes: readonly T[]): FoyerAPrevenir<T>[] {
  const groupes = new Map<string, T[]>();
  const vus = new Set<string>();
  for (const t of tetes) {
    if (!t || !t.id || t.status === 'annulé' || vus.has(t.id)) continue;
    vus.add(t.id);
    const cle = cleDuFoyer(t);
    groupes.set(cle, [...(groupes.get(cle) ?? []), t]);
  }
  return [...groupes.entries()]
    .map(([cle, g]) => { const tries = [...g].sort(plusTot); return { cle, porteur: tries[0], tetes: tries }; })
    .sort((a, b) => plusTot(a.porteur, b.porteur));
}

/** Les têtes du foyer, une fois par fiche. */
const unesParFiche = <T extends TeteAPrevenir>(f: FoyerAPrevenir<T>): T[] => {
  const vues = new Set<string>();
  return f.tetes.filter((t) => { const k = t.clientId || t.id; if (vues.has(k)) return false; vues.add(k); return true; });
};

/** L'APPEL DU MESSAGE : une fiche seule garde son appel (sa civilité) ; dès deux fiches, leurs prénoms. */
export function appelDuFoyer<T extends TeteAPrevenir>(f: FoyerAPrevenir<T>, appelSeule: (t: T) => string, prenomDe: (t: T) => string): string {
  const fiches = unesParFiche(f);
  return fiches.length <= 1 ? appelSeule(f.porteur) : prenomsDits(fiches.map(prenomDe));
}

/** Ce que la ligne d'envoi porte en plus pour un foyer de deux rendez-vous ou plus ; rien pour une tête seule. */
export function champsDuFoyer<T extends TeteAPrevenir>(f: FoyerAPrevenir<T>): { foyerId?: string; apptIds?: string[]; clientIds?: string[] } {
  if (f.tetes.length < 2) return {};
  return {
    ...(f.porteur.foyerId ? { foyerId: f.porteur.foyerId } : {}),
    apptIds: f.tetes.map((t) => t.id),
    clientIds: [...new Set(f.tetes.map((t) => t.clientId).filter((c): c is string => !!c))],
  };
}

const listeDuFoyer = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x ?? '')).filter(Boolean) : []);
/** Les rendez-vous qu'une ligne nomme : le sien, et ceux de son foyer. */
export const tetesNommees = (l: { apptId?: unknown; apptIds?: unknown } | null | undefined): string[] =>
  [...new Set([String(l?.apptId ?? ''), ...listeDuFoyer(l?.apptIds)].filter(Boolean))];
/** Les fiches qu'une ligne ou un message du fil nomme : la sienne, et celles de son foyer. */
export const fichesNommees = (l: { clientId?: unknown; clientIds?: unknown } | null | undefined): string[] =>
  [...new Set([String(l?.clientId ?? ''), ...listeDuFoyer(l?.clientIds)].filter(Boolean))];
/** Une ligne nomme-t-elle ce rendez-vous ? Le Trône lit ainsi la tournée de chaque tête. */
export const nommeLeRendezVous = (l: { apptId?: unknown; apptIds?: unknown } | null | undefined, apptId: string): boolean =>
  !!apptId && tetesNommees(l).includes(apptId);

/** LES TÊTES COUVERTES : les rendez-vous que nomme une ligne de ce type et de ce canal qui verrouille. */
export function tetesCouvertes<L extends { type?: unknown; canal?: unknown; apptId?: unknown; apptIds?: unknown }>(
  lignes: readonly (L | null | undefined)[], o: { type: string; canal: string; verrouille: (l: L) => boolean },
): Set<string> {
  const couvertes = new Set<string>();
  for (const l of lignes) {
    if (!l || String(l.type ?? '') !== o.type || String(l.canal ?? '') !== o.canal || !o.verrouille(l)) continue;
    for (const id of tetesNommees(l)) couvertes.add(id);
  }
  return couvertes;
}

/** UN FOYER QUI NE TIENT PLUS, relu avant l'envoi : une autre tête nommée a
    disparu, est annulée ou a changé de jour. Le message ne part pas
    (« périmé », sans la marque d'Opale) : la fonction qui l'a déposé le
    refait avec les têtes qui restent. `rdvs` : les rendez-vous relus. */
export function foyerQuiNeTientPlus(
  l: { apptId?: unknown; apptIds?: unknown; dateRdv?: unknown },
  rdvs: ReadonlyMap<string, { date?: string; status?: string } | null | undefined>,
): string | null {
  const jour = String(l.dateRdv ?? '').slice(0, 10);
  for (const id of tetesNommees(l)) {
    if (id === String(l.apptId ?? '')) continue;
    const r = rdvs.get(id);
    if (!r) return 'un rendez-vous du foyer n’existe plus : le message se refait sans lui';
    if (r.status === 'annulé') return 'un rendez-vous du foyer a été annulé : le message se refait sans lui';
    if (String(r.date ?? '').slice(0, 10) !== jour) return 'un rendez-vous du foyer a changé de jour : le message se refait sans lui';
  }
  return null;
}
/* ⟨/message-du-foyer⟩ */
/* ══ ARRÊTÉ D'AVANCE, MODÈLE EN PAUSE — 5 novembre 2026 (ce qui va partir) ══
   « Ne pas envoyer » (la direction, depuis l'onglet « À venir ») et
   l'interrupteur « En service / En pause » d'un modèle. Recopié À
   L'IDENTIQUE de `src/shared/arret-d-avance-pur.ts` ; le banc des douze
   lunes (R8) compare la copie. NE RIEN RETOUCHER ENTRE LES REPÈRES. ══ */
/* ⟨arret-d-avance⟩ */
/** Un message arrêté d'avance : sa clé, qui l'a arrêté et quand ; « Remettre » pose `remisLe`. */
type ArretDAvance = { id?: string; cle?: string; arreteLe?: string; arretePar?: string; remisLe?: string; remisPar?: string; [k: string]: unknown };
/** Un modèle Meta en pause chez nous : `enPause` vrai, qui, quand, pourquoi ; « Reprendre » le remet à faux. */
type PauseDuModele = { id?: string; modele?: string; enPause?: boolean; par?: string; le?: string; motif?: string; parOpale?: boolean; [k: string]: unknown };
/** Ce que la porte d'avance décide d'une ligne. `repli` : le modèle est en pause, son repli part à sa place. */
type VerdictDAvance =
  | { verdict: 'arrete'; cle: string; par: string; le: string; motif: string }
  | { verdict: 'en-pause'; modele: string; motif: string }
  | { verdict: 'repli'; modele: string; motif: string };
/** Ce qu'une ligne d'envoi porte et que la clé lit. */
type LigneDAvance = {
  id?: unknown; type?: unknown; genre?: unknown; apptId?: unknown; seanceId?: unknown; invoiceId?: unknown; rang?: unknown;
  clientId?: unknown; teteId?: unknown; subId?: unknown; campagneId?: unknown; dateRdv?: unknown; heure?: unknown; anniversaire?: unknown;
  colis?: { genre?: unknown; modele?: unknown; repli?: { modele?: unknown } | null } | null;
  [k: string]: unknown;
};

/** Le mot qui ouvre le détail d'une ligne arrêtée d'avance : le Trône le lit. */
const MARQUE_DE_L_ARRET = 'arrêté d’avance';
/** Opale signale un modèle au deuxième « non remis » de suite, le met en pause au cinquième. */
const NON_REMIS_SIGNALE_AU = 2;
const NON_REMIS_EN_PAUSE_AU = 5;

const motDAvance = (v: unknown): string => String(v ?? '').trim();

/** LA CLÉ D'UN MESSAGE : la même pour la prévision, la ligne en salle et la
    ligne prise par le facteur. Une ligne que rien ne décrit n'est qu'elle-même. */
function cleDuMessage(l: LigneDAvance | null | undefined): string {
  const type = motDAvance(l?.type);
  const id = motDAvance(l?.id);
  const rdv = motDAvance(l?.apptId);
  /* DÉPLACÉ, UN AUTRE MESSAGE (18 décembre 2026, après l'essai réel du
     15 décembre). Un rendez-vous déplacé (par l'équipe, Opale au Trône ou
     elle-même) reçoit sa confirmation sous une ligne neuve qui porte sa
     place : `conf-<rdv>-AAAAMMJJHHMM-<canal>` (cleDeLaConfirmation,
     confirmation-rdv). Sa clé la porte aussi : « Ne pas envoyer » posé sur
     la confirmation de 9 h ne tait plus celle de 11 h, et l'arrêt d'une
     confirmation déplacée ne vaut que pour sa place. Une confirmation jamais
     déplacée garde sa clé d'avant. La place dite par la ligne (`dateRdv`,
     `heure`) l'emporte sur celle de son identifiant : le facteur recolle à
     la nouvelle heure une ligne qui attend encore (deux déplacements en
     dix minutes), et la clé suit ce que le message dira. */
  if (type === 'confirmation' && rdv) {
    const prefixe = `conf-${rdv}-`;
    const place = id.startsWith(prefixe) ? /^(\d{12})-[a-z]+$/.exec(id.slice(prefixe.length))?.[1] : undefined;
    if (!place) return `confirmation:${rdv}`;
    const jour = motDAvance(l?.dateRdv);
    const heure = motDAvance(l?.heure);
    const dite = /^\d{4}-\d{2}-\d{2}$/.test(jour) && /^\d{2}:\d{2}$/.test(heure) ? `${jour.replace(/-/g, '')}${heure.replace(':', '')}` : place;
    return `confirmation:${rdv}:${dite}`;
  }
  if ((type === 'rappel-j1' || type === 'reprise-j3') && rdv) return `${type}:${rdv}`;
  if (type === 'point-apres' || type === 'point-avant') {
    const seance = motDAvance(l?.seanceId) || rdv;
    if (seance) return `${type}:${seance}`;
  }
  if (type === 'relance-facture') {
    const m = /^rl-(.+)-(\d+)-whatsapp$/.exec(id);
    if (m) return `relance:${m[1]}:${m[2]}`;
    if (motDAvance(l?.invoiceId) && motDAvance(l?.rang)) return `relance:${motDAvance(l?.invoiceId)}:${motDAvance(l?.rang)}`;
  }
  if (type === 'rappel-echeance' || type === 'prix-revu') {
    const m = /^(?:rv|pr)-(.+)-whatsapp$/.exec(id);
    if (m) return `${type === 'prix-revu' ? 'prix-revu' : 'echeance'}:${m[1]}`;
  }
  if (type === 'fete-de-couronne') {
    const m = /^fc-(.+)-(\d{4})-whatsapp$/.exec(id);
    if (m) return `fete:${m[1]}:${m[2]}`;
  }
  if (type === 'avis-google' && motDAvance(l?.invoiceId)) return `avis:${motDAvance(l?.invoiceId)}`;
  if (type === 'papier-de-la-piece' && motDAvance(l?.invoiceId)) return `papier:${motDAvance(l?.invoiceId)}`;
  if (type === 'campagne' && motDAvance(l?.campagneId)) return `campagne:${motDAvance(l?.campagneId)}:${motDAvance(l?.clientId)}`;
  if (type === 'gerard') {
    const genre = motDAvance(l?.genre);
    const jour = /^gerard-(\d{4}-\d{2}-\d{2})-/.exec(id)?.[1] ?? '';
    if (genre === 'garder' && rdv) return `garder:${rdv}`;
    if (genre === 'anniversaire' && motDAvance(l?.clientId) && jour) return `anniv:${motDAvance(l?.clientId)}:${jour.slice(0, 4)}`;
    if (genre && motDAvance(l?.clientId) && jour) return `perle:${genre}:${motDAvance(l?.clientId)}:${jour}`;
  }
  return `ligne:${id}`;
}

/** L'ARRÊT EN VIGUEUR pour cette clé, ou null. Remis après le dernier arrêt : plus d'arrêt. */
function arretEnVigueur(cle: string, arrets: readonly (ArretDAvance | null | undefined)[] | null | undefined): ArretDAvance | null {
  if (!cle) return null;
  for (const a of arrets ?? []) {
    if (!a || motDAvance(a.cle ?? a.id) !== cle || !motDAvance(a.arreteLe)) continue;
    if (motDAvance(a.remisLe) && motDAvance(a.remisLe) >= motDAvance(a.arreteLe)) continue;
    return a;
  }
  return null;
}

/** LE MODÈLE EST-IL EN PAUSE ? La pause en vigueur, ou null. */
function modeleEnPause(modele: unknown, pauses: readonly (PauseDuModele | null | undefined)[] | null | undefined): PauseDuModele | null {
  const m = motDAvance(modele);
  if (!m) return null;
  for (const p of pauses ?? []) if (p && motDAvance(p.modele ?? p.id) === m && p.enPause === true) return p;
  return null;
}

/** « mercredi 4 novembre 2026 à 21 h 40 », à l'heure de Cotonou (UTC + 1, sans heure d'été). */
function momentDAvance(iso: unknown): string {
  const t = Date.parse(motDAvance(iso));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t + 3_600_000);
  const JOURS_DITS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const j = d.getUTCDate();
  const mi = d.getUTCMinutes();
  return `${JOURS_DITS[d.getUTCDay()]} ${j === 1 ? '1er' : j} ${MOIS_DITS[d.getUTCMonth()]} ${d.getUTCFullYear()} à ${d.getUTCHours()} h${mi ? ` ${String(mi).padStart(2, '0')}` : ''}`;
}

/** LA PORTE D'AVANCE : l'arrêt de la direction d'abord, quel que soit le
    canal (le SMS d'un rappel arrêté ne part pas non plus) ; puis, pour un
    modèle WhatsApp, la pause : son repli part s'il en a un qui n'est pas en
    pause, sinon rien. `null` : rien ne l'arrête ici. */
function laPorteDAvance(
  l: LigneDAvance | null | undefined,
  o: { arrets?: readonly (ArretDAvance | null | undefined)[] | null; pauses?: readonly (PauseDuModele | null | undefined)[] | null },
): VerdictDAvance | null {
  const cle = cleDuMessage(l);
  const arret = arretEnVigueur(cle, o.arrets);
  if (arret) {
    const par = motDAvance(arret.arretePar) || 'la direction';
    const le = motDAvance(arret.arreteLe);
    const quand = momentDAvance(le);
    return { verdict: 'arrete', cle, par, le, motif: `${MARQUE_DE_L_ARRET} par ${par}${quand ? `, ${quand}` : ''}` };
  }
  if (motDAvance(l?.colis?.genre) !== 'whatsapp') return null;
  const modele = motDAvance(l?.colis?.modele);
  const pause = modeleEnPause(modele, o.pauses);
  if (!pause) return null;
  const repli = motDAvance(l?.colis?.repli?.modele);
  if (repli && repli !== modele && !modeleEnPause(repli, o.pauses)) {
    return { verdict: 'repli', modele: repli, motif: `le modèle ${modele} est en pause : ${repli} part à sa place` };
  }
  const par = motDAvance(pause.par);
  return { verdict: 'en-pause', modele, motif: `le modèle ${modele} est en pause${par ? ` (${par === 'Opale' ? 'mis en pause par Opale' : `par ${par}`})` : ''}` };
}

/** CE QUE LA LIGNE DEVIENT quand elle ne part pas. Arrêtée : « écarté », par
    qui l'a arrêtée ; le colis reste, « Remettre » peut la rendre tant que
    son heure n'est pas passée. En pause : « périmé », marqué par Opale (les
    fonctions ne la redéposent pas). Un repli n'écrit rien : la ligne part. */
function ligneRetenueDAvance(v: VerdictDAvance, maintenantIso: string): Record<string, unknown> | null {
  if (v.verdict === 'arrete') {
    return { statut: 'écarté', ecartePar: v.par, ecarteLe: maintenantIso, detail: v.motif, arretDAvance: { cle: v.cle, par: v.par, le: v.le } };
  }
  if (v.verdict === 'en-pause') return { statut: 'périmé', detail: `retenu par Opale : ${v.motif}`, modeleEnPause: v.modele };
  return null;
}

/** LA SÉRIE DES « NON REMIS » d'un modèle : du plus récent au plus ancien, les
    messages sortants que WhatsApp a jugés, comptés tant qu'ils sont « non
    remis ». Un message encore en route ne compte ni pour ni contre. */
function serieDeNonRemis(messages: readonly ({ sens?: unknown; etat?: unknown; quand?: unknown } | null | undefined)[]): number {
  const juges = messages
    .filter((m): m is { sens?: unknown; etat?: unknown; quand?: unknown } => !!m && motDAvance(m.sens) === 'sortant'
      && ['non-remis', 'remis', 'lu'].includes(motDAvance(m.etat)) && Number.isFinite(Date.parse(motDAvance(m.quand))))
    .sort((a, b) => Date.parse(motDAvance(b.quand)) - Date.parse(motDAvance(a.quand)));
  let n = 0;
  for (const m of juges) {
    if (motDAvance(m.etat) !== 'non-remis') break;
    n += 1;
  }
  return n;
}

/** CE QU'OPALE FAIT D'UNE SÉRIE : rien, le signaler, ou mettre le modèle en pause. */
function veilleDuModele(serie: number): 'rien' | 'signale' | 'pause' {
  if (serie >= NON_REMIS_EN_PAUSE_AU) return 'pause';
  if (serie >= NON_REMIS_SIGNALE_AU) return 'signale';
  return 'rien';
}

/** Ce qu'une fonction donne pour lire : la base, telle que le client Supabase la présente. */
type BaseDAvance = { from(t: string): { select(c: string): { range(de: number, a: number): PromiseLike<{ data: unknown[] | null; error: unknown }> } } };
/** LA LECTURE AU DÉPÔT : une fonction qui dépose lit les arrêts et les pauses
    une fois par passage. Une lecture qui échoue n'arrête rien ici : le
    facteur, lui, ne laisse rien partir sans les avoir lus. */
async function litLesArretsEtLesPauses(sb: BaseDAvance): Promise<{ arrets: ArretDAvance[]; pauses: PauseDuModele[] }> {
  const lis = async (t: string): Promise<Record<string, unknown>[]> => {
    try {
      const { data, error } = await sb.from(t).select('id, data').range(0, 4999);
      if (error) return [];
      return ((data ?? []) as { id?: unknown; data?: Record<string, unknown> | null }[]).map((r) => ({ ...(r?.data ?? {}), id: String(r?.id ?? '') }));
    } catch {
      return [];
    }
  };
  const [arrets, pauses] = await Promise.all([lis('envois_arretes'), lis('modeles_en_pause')]);
  return { arrets: arrets as ArretDAvance[], pauses: pauses as PauseDuModele[] };
}
/* ⟨/arret-d-avance⟩ */
/* ══ PEUT-ON LUI ÉCRIRE ? — 1er décembre 2026 (audit du Trône, A9) ══
   « Un STOP qui tient sa promesse » : une seule question avant chaque envoi,
   service ou sollicitation, STOP, fiche archivée, accord des nouvelles ; et
   la clé du rappel de la veille, une fois par rendez-vous. Recopié À
   L'IDENTIQUE de `src/shared/peut-on-lui-ecrire-pur.ts`
   (`node scripts/terminer-copie-serveur.mjs`) ; verifie-le-stop-qui-tient
   et le banc des douze lunes (R8) comparent la copie. NE RIEN RETOUCHER
   ENTRE LES REPÈRES. ══ */
/* ⟨peut-on-lui-ecrire⟩ */
/** Ce qu'est un message pour celle qui le reçoit. */
type NatureDuMessage = 'service' | 'sollicitation' | 'nouvelle' | 'equipe';
/** Pourquoi la Maison ne lui écrit pas. */
type RaisonDeSeTaire = 'stop' | 'archivee' | 'sans-fiche' | 'sans-accord' | 'plafond' | 'plafond-du-jour' | 'plafond-de-la-semaine';

/** LA NATURE DE CHAQUE GENRE D'ENVOI (le `type` d'une ligne d'envoi). Les
    services sont les sortes « rdv » et « argent » de ce-qui-va-partir ; les
    sollicitations, ses sortes « avis » et « fidelite ». Trois décisions, à
    valider par Yéman : la proposition du prochain rituel (« rdv » à l'écran)
    et sa relance trois jours avant sont des sollicitations, comme l'audit l'a
    dit ; la fin de paquet suit sa sorte « fidelite ». */
const NATURE_DES_ENVOIS: Readonly<Record<string, NatureDuMessage>> = {
  'rappel-j1': 'service',
  'veille-attention': 'service',
  confirmation: 'service',
  'point-avant': 'service',
  'relance-facture': 'service',
  /* La relance du devis (18 décembre 2026, Rubis, lot 2b) : le devis qu'elle a
     demandé en consultation, comme la relance d'une facture. */
  'relance-devis': 'service',
  'rappel-echeance': 'service',
  'prix-revu': 'service',
  'papier-de-la-piece': 'service',
  accuse: 'service',
  visio: 'service',
  plan: 'service',
  proposition: 'sollicitation',
  'reprise-j3': 'sollicitation',
  'point-apres': 'sollicitation',
  'avis-google': 'sollicitation',
  'fete-de-couronne': 'sollicitation',
  'merci-marraine': 'sollicitation',
  parrainage: 'sollicitation',
  'fin-de-paquet': 'sollicitation',
  'apres-seance': 'sollicitation',
  gerard: 'sollicitation',
  campagne: 'nouvelle',
  'retour-au-pays': 'nouvelle',
  /* L'Étoile de l'Avent (9 décembre 2026) : un cadeau, mais un message de la
     Maison hors service : l'accord des nouvelles, comme une campagne. */
  'etoile-de-l-avent': 'nouvelle',
  programme: 'equipe',
  'equipe-du-matin': 'equipe',
  'paie-recue': 'equipe',
};

/** Ce que la cliente lit au Trône, après la marque. */
const MOTIF_DU_SILENCE: Readonly<Record<RaisonDeSeTaire, string>> = {
  stop: 'elle a dit STOP, seuls ses rendez-vous et son argent lui sont écrits',
  archivee: 'sa fiche est archivée',
  'sans-fiche': 'sa fiche n’existe plus',
  'sans-accord': 'pas d’accord pour les nouvelles de la Maison',
  plafond: 'deux nouvelles lui sont déjà parties ces trente jours',
  'plafond-du-jour': 'plafond du jour, un message de la Maison lui est déjà parti aujourd’hui',
  'plafond-de-la-semaine': 'plafond de la semaine, trois messages de la Maison lui sont déjà partis ces sept jours',
};
/** Le mot qui ouvre le détail d'une ligne tue : le Trône le lit. */
const MARQUE_DU_SILENCE = 'la Maison ne lui écrit pas';
/** La promesse de l'accord (PLAFOND_DES_NOUVELLES_PAR_MOIS, accord-whatsapp-pur). */
const NOUVELLES_AU_PLUS_PAR_MOIS = 2;

/** LA NATURE D'UN MESSAGE : son genre, et pour Perle son genre à elle
    (« garder » est son seul service). Un genre inconnu est un service. */
function natureDuMessage(type: unknown, genre?: unknown): NatureDuMessage {
  const t = String(type ?? '').trim();
  if (t === 'gerard') return String(genre ?? '').trim() === 'garder' ? 'service' : 'sollicitation';
  return NATURE_DES_ENVOIS[t] ?? 'service';
}

/** Ce qu'on lit d'une fiche pour savoir si l'on peut lui écrire. */
type FicheAEcrire = { archived?: unknown; nouvelles?: { oui?: unknown; par?: unknown } | null; phone?: unknown; phone2?: unknown; [k: string]: unknown };

/** Elle a dit STOP : l'accord porte `par: 'stop'` et n'a pas été rendu (un
    STOP levé au comptoir devient `{ oui: true, par: 'comptoir' }`). */
function aDitStop(f: FicheAEcrire | null | undefined): boolean {
  const n = f?.nouvelles;
  return !!n && typeof n === 'object' && n.par === 'stop' && n.oui !== true;
}

/** La clé d'un numéro : 229 et ses huit chiffres, comme `cle_du_numero_wa`
    en base et `cleDuNumeroWa` de la porte des modèles (« +229 01 97 … » et
    « 22997… » sont le même numéro). */
function cleDuNumeroAEcrire(brut: unknown): string {
  let d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) d = d.slice(2);
  else if (d.startsWith('229')) d = `${d}`;
  else if (d.length === 10 && d.startsWith('01')) d = `229${d}`;
  else if (d.length === 8) d = `22901${d}`;
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
}

/** LES NUMÉROS QUI ONT DIT STOP : le webhook écrit le STOP sur chaque fiche du
    numéro qui l'a écrit ; une fiche née après (un enfant au numéro du parent),
    ou le rendez-vous d'un enfant qui part au parent, se taisent aussi. */
function numerosEnStopDe(fiches: readonly (FicheAEcrire | null | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const f of fiches) {
    if (!aDitStop(f)) continue;
    for (const n of [f?.phone, f?.phone2]) {
      const cle = cleDuNumeroAEcrire(n);
      if (cle) out.add(cle);
    }
  }
  return out;
}

/* ── LE PLAFOND DE MESSAGES PAR CLIENTE (3 décembre 2026, audit B11) ── */
/** Au plus une sollicitation par jour du salon, à un même numéro. */
const SOLLICITATIONS_PAR_JOUR = 1;
/** Au plus trois en sept jours du salon, aujourd'hui compris. */
const SOLLICITATIONS_PAR_SEMAINE = 3;
const JOURS_D_UNE_SEMAINE = 7;
/** Ce qui compte comme reçu : parti chez Meta (ou en notification, en SMS),
    parti à la main, ou en route à cet instant (pris par un autre réveil). */
const STATUTS_QUI_COMPTENT: readonly string[] = ['envoyé', 'à-la-main', 'en-envoi'];
/** COMBIEN DE JOURS UNE SOLLICITATION REPOUSSÉE GARDE SON SENS, comptés
    depuis son premier départ prévu. Zéro : elle ne se repousse pas, elle
    s'écarte (la fête du jour, une campagne datée, une place qui se libère).
    Choix par défaut, à valider par Yéman ; le banc exige que chaque
    sollicitation et chaque nouvelle ait le sien. */
const JOURS_DE_REPORT: Readonly<Record<string, number>> = {
  'avis-google': 2,
  proposition: 2,
  'reprise-j3': 1,
  'point-apres': 3,
  'fete-de-couronne': 0,
  'merci-marraine': 3,
  parrainage: 3,
  'fin-de-paquet': 3,
  'apres-seance': 2,
  gerard: 2,
  campagne: 0,
  'retour-au-pays': 0,
  'etoile-de-l-avent': 0,
};
/** Perle, genre par genre : l'anniversaire est du jour, une place qui se
    libère ne se garde pas, les fêtes passent vite ; une endormie attend. */
const JOURS_DE_REPORT_DE_PERLE: Readonly<Record<string, number>> = {
  anniversaire: 0, retard: 0, 'une-venue': 0, noel: 1, endormie: 3,
};
/** Le mot qui ouvre le détail d'une ligne repoussée : le Trône le lit. */
const MARQUE_DU_REPORT = 'repoussé par la Maison';
const DECALAGE_DU_SALON_MS = 3_600_000;
const JOURS_DITS_DU_PLAFOND = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS_DITS_DU_PLAFOND = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Le jour du salon (Cotonou, UTC+1) d'un instant : « 2026-12-03 ». */
function jourDuSalonDe(ms: number): string {
  return new Date(ms + DECALAGE_DU_SALON_MS).toISOString().slice(0, 10);
}
/** Le jour `n` jours après (ou avant) `jour`. */
function jourPlusN(jour: string, n: number): string {
  return new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
/** « jeudi 4 décembre à 19 h », « vendredi 5 décembre à 12 h 30 ». */
function momentDitDuPlafond(ms: number): string {
  const d = new Date(ms + DECALAGE_DU_SALON_MS);
  const m = d.getUTCMinutes();
  return `${JOURS_DITS_DU_PLAFOND[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_DITS_DU_PLAFOND[d.getUTCMonth()]} à ${d.getUTCHours()} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
}

/** Combien de jours ce genre d'envoi peut attendre (0 : il s'écarte). */
function joursDeReport(type: unknown, genre?: unknown): number {
  const t = String(type ?? '').trim();
  if (t === 'gerard') {
    const g = String(genre ?? '').trim();
    return JOURS_DE_REPORT_DE_PERLE[g] ?? JOURS_DE_REPORT.gerard;
  }
  return JOURS_DE_REPORT[t] ?? 0;
}

/** Une ligne du journal des envois, telle qu'on la relit pour le plafond. */
type EnvoiDejaParti = {
  id?: unknown; type?: unknown; genre?: unknown; canal?: unknown; statut?: unknown; quand?: unknown; prisLe?: unknown;
  numeroCle?: unknown; numero?: unknown; clientId?: unknown; pourId?: unknown; teteId?: unknown;
  apptId?: unknown; invoiceId?: unknown; seanceId?: unknown; campagneId?: unknown; subId?: unknown;
  [k: string]: unknown;
};
/** Une sollicitation reçue : son jour au salon, son événement, son canal. */
type SollicitationRecue = { jour: string; cle: string; canal: string };

/** L'ÉVÉNEMENT d'un envoi : son genre et ce dont il parle (le rendez-vous, la
    pièce, la séance, la campagne, l'enfant, la formule), sinon la ligne
    elle-même sans son canal. La proposition partie sur WhatsApp et en
    notification est un seul événement. */
function cleDeLaSollicitation(e: EnvoiDejaParti): string {
  const sujet = [e.apptId, e.invoiceId, e.seanceId, e.campagneId, e.teteId, e.subId]
    .map((x) => String(x ?? '').trim()).find((x) => x !== '')
    ?? String(e.id ?? '').trim().replace(/-(?:whatsapp|push|wa-main|sms)$/, '');
  return `${String(e.type ?? '').trim()}|${String(e.genre ?? '').trim()}|${sujet}`;
}

/** L'envoi est-il parti à ce numéro ? Sa clé de numéro quand la ligne la
    porte (le facteur l'écrit depuis le 3 décembre 2026), sinon la fiche qui
    l'a reçu (celle de `pourId`, sinon `clientId`) parmi les fiches dont parle
    la demande. */
function recuParCeNumero(e: EnvoiDejaParti, numero: string, fiches: ReadonlySet<string>): boolean {
  const k = cleDuNumeroAEcrire(e.numeroCle) || cleDuNumeroAEcrire(e.numero);
  if (k && numero) return k === numero;
  const qui = String(e.pourId ?? '').trim() || String(e.clientId ?? '').trim();
  return qui !== '' && fiches.has(qui);
}

/** LES SOLLICITATIONS DÉJÀ REÇUES À CE NUMÉRO, relues au journal : ni un
    service, ni un message de l'équipe, ni ce qui n'est pas parti (écarté,
    périmé, raté, sans abonnement, en salle). `sauf` : la ligne qu'on juge. */
function sollicitationsRecues(envois: readonly (EnvoiDejaParti | null | undefined)[], o: {
  numero?: unknown; fiches?: readonly unknown[]; sauf?: unknown;
}): SollicitationRecue[] {
  const numero = cleDuNumeroAEcrire(o.numero);
  const fiches = new Set((o.fiches ?? []).map((x) => String(x ?? '').trim()).filter((x) => x !== ''));
  const sauf = String(o.sauf ?? '').trim();
  const out: SollicitationRecue[] = [];
  for (const e of envois) {
    if (!e || (sauf !== '' && String(e.id ?? '').trim() === sauf)) continue;
    const nature = natureDuMessage(e.type, e.genre);
    if (nature !== 'sollicitation' && nature !== 'nouvelle') continue;
    if (!STATUTS_QUI_COMPTENT.includes(String(e.statut ?? ''))) continue;
    if (!recuParCeNumero(e, numero, fiches)) continue;
    const t = Date.parse(String((e.statut === 'en-envoi' && e.prisLe ? e.prisLe : e.quand) ?? ''));
    if (!Number.isFinite(t)) continue;
    out.push({ jour: jourDuSalonDe(t), cle: cleDeLaSollicitation(e), canal: String(e.canal ?? '') });
  }
  return out;
}

/** Les événements reçus, jour par jour (un événement compte une fois par jour). */
function evenementsParJour(recues: readonly SollicitationRecue[], jusquA: string): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const r of recues) {
    if (!r || r.jour > jusquA) continue;
    const s = m.get(r.jour);
    if (s) s.add(r.cle); else m.set(r.jour, new Set([r.cle]));
  }
  return m;
}
/** Combien d'événements dans les sept jours qui finissent à `jour`. */
function dansLaSemaineQuiFinit(parJour: ReadonlyMap<string, ReadonlySet<string>>, jour: string): number {
  let n = 0;
  for (let i = 0; i < JOURS_D_UNE_SEMAINE; i++) n += parJour.get(jourPlusN(jour, -i))?.size ?? 0;
  return n;
}

/** LE PLAFOND EST-IL ATTEINT ? Un même événement déjà reçu aujourd'hui (un
    autre canal) passe sans compter ; sinon une sollicitation déjà reçue
    aujourd'hui, ou trois ces sept jours, et celle-ci attend. */
function plafondAtteint(recues: readonly SollicitationRecue[], cle: string, maintenantMs: number): 'plafond-du-jour' | 'plafond-de-la-semaine' | null {
  const aujourdhui = jourDuSalonDe(maintenantMs);
  const parJour = evenementsParJour(recues, aujourdhui);
  const ceJour = parJour.get(aujourdhui);
  if (cle !== '' && ceJour?.has(cle)) return null;
  if ((ceJour?.size ?? 0) >= SOLLICITATIONS_PAR_JOUR) return 'plafond-du-jour';
  if (dansLaSemaineQuiFinit(parJour, aujourdhui) >= SOLLICITATIONS_PAR_SEMAINE) return 'plafond-de-la-semaine';
  return null;
}

/** LE PREMIER JOUR LIBRE après aujourd'hui, au plus tard `auPlusTard` : un
    jour où rien n'est encore parti, et dont la semaine a de la place. */
function prochainJourLibre(recues: readonly SollicitationRecue[], maintenantMs: number, auPlusTard: string): string | null {
  const aujourdhui = jourDuSalonDe(maintenantMs);
  const parJour = evenementsParJour(recues, aujourdhui);
  for (let d = 1; d <= JOURS_D_UNE_SEMAINE + 1; d++) {
    const jour = jourPlusN(aujourdhui, d);
    if (jour > auPlusTard) return null;
    if ((parJour.get(jour)?.size ?? 0) < SOLLICITATIONS_PAR_JOUR && dansLaSemaineQuiFinit(parJour, jour) < SOLLICITATIONS_PAR_SEMAINE) return jour;
  }
  return null;
}

/** Ce qu'on sait de la ligne au plafond pour la repousser. */
type LigneAuPlafond = { type?: unknown; genre?: unknown; partA?: unknown; partAOrigine?: unknown; dateRdv?: unknown };

/** CE QUE LA LIGNE DEVIENT AU PLAFOND : repoussée au premier jour libre, à
    la même heure du salon que son premier départ prévu, tant qu'elle garde
    son sens (`joursDeReport`, et jamais au jour de son rendez-vous ni après) ;
    sinon écartée, la raison dite. Une autre raison de se taire : écartée,
    comme avant. Le colis reste à qui écrit la ligne. */
function ligneAuPlafond(v: VerdictDEcrire, l: LigneAuPlafond, recues: readonly SollicitationRecue[], maintenantMs: number): Record<string, unknown> {
  if (v.oui) return {};
  const maintenantIso = new Date(maintenantMs).toISOString();
  if (v.raison !== 'plafond-du-jour' && v.raison !== 'plafond-de-la-semaine') return ligneEcarteeParLeSilence(v, maintenantIso);
  const lu = Date.parse(String(l.partAOrigine ?? l.partA ?? ''));
  const origineMs = Number.isFinite(lu) ? lu : maintenantMs;
  let auPlusTard = jourPlusN(jourDuSalonDe(origineMs), joursDeReport(l.type, l.genre));
  const rdv = String(l.dateRdv ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(rdv) && rdv > jourDuSalonDe(maintenantMs)) {
    const veille = jourPlusN(rdv, -1);
    if (veille < auPlusTard) auPlusTard = veille;
  }
  const jour = prochainJourLibre(recues, maintenantMs, auPlusTard);
  if (!jour) return ligneEcarteeParLeSilence(v, maintenantIso);
  const heureMs = ((origineMs + DECALAGE_DU_SALON_MS) % 86_400_000 + 86_400_000) % 86_400_000;
  const partA = Date.parse(`${jour}T00:00:00Z`) - DECALAGE_DU_SALON_MS + heureMs;
  return {
    statut: 'en-attente', partA: new Date(partA).toISOString(), partAOrigine: new Date(origineMs).toISOString(),
    annonceLe: undefined, repousseLe: maintenantIso, repoussePar: 'la Maison',
    detail: `${MARQUE_DU_REPORT} au ${momentDitDuPlafond(partA)} : ${v.motif}`,
    plafond: { raison: v.raison, nature: v.nature, jour },
  };
}
/** Le verdict dit-il le plafond du jour ou de la semaine ? */
function estAuPlafond(v: VerdictDEcrire): boolean {
  return !v.oui && (v.raison === 'plafond-du-jour' || v.raison === 'plafond-de-la-semaine');
}

/** Ce qu'on demande avant d'écrire. */
type DemandeDEcrire = {
  /** Le genre de l'envoi : le `type` de sa ligne (« avis-google », « fete-de-couronne »…). */
  type: unknown;
  /** Pour Perle, son genre (« garder » est un service). */
  genre?: unknown;
  /** Par où : « whatsapp », « sms », « push »… L'accord des nouvelles ne se lit que pour WhatsApp et le SMS. */
  canal?: unknown;
  /** La fiche dont parle le message (la cliente, l'enfant fêté). `null` : cherchée et introuvable. */
  fiche?: FicheAEcrire | null;
  /** La fiche qui le reçoit quand ce n'est pas elle (le parent qui paie). `null` : cherchée et introuvable. */
  destinataire?: FicheAEcrire | null;
  /** Le numéro où il part. */
  numero?: unknown;
  /** Les numéros qui ont dit STOP (`litLesNumerosEnStop`). */
  numerosEnStop?: ReadonlySet<string> | null;
  /** Ses nouvelles parties ces trente jours, quand on les a comptées. */
  nouvellesCeMois?: number;
  /** Les sollicitations déjà reçues à ce numéro ces sept jours (`sollicitationsRecues`) :
      le plafond du jour et de la semaine ne se juge qu'avec elles. */
  recues?: readonly SollicitationRecue[];
  /** L'événement de cet envoi (`cleDeLaSollicitation`) : reçu aujourd'hui par un autre canal, il ne compte pas deux fois. */
  cle?: string;
  /** L'instant du jugement : le jour du salon en dépend. */
  maintenantMs?: number;
};
type VerdictDEcrire =
  | { oui: true; nature: NatureDuMessage }
  | { oui: false; nature: NatureDuMessage; raison: RaisonDeSeTaire; motif: string };

/** PEUT-ON LUI ÉCRIRE ? Un service et un message de l'équipe : toujours.
    Une sollicitation : ni après un STOP (le sien, celui de qui reçoit, celui
    du numéro), ni à une fiche archivée ou disparue. Une nouvelle : en plus,
    son accord sur WhatsApp, et pas au-delà de deux en trente jours. L'une
    et l'autre, quand on a relu ce qu'elle a reçu (`recues`) : pas au-delà
    d'une par jour et de trois par semaine (audit B11). */
function peutOnLuiEcrire(d: DemandeDEcrire): VerdictDEcrire {
  const nature = natureDuMessage(d.type, d.genre);
  if (nature === 'service' || nature === 'equipe') return { oui: true, nature };
  const non = (raison: RaisonDeSeTaire): VerdictDEcrire => ({ oui: false, nature, raison, motif: MOTIF_DU_SILENCE[raison] });
  const numero = cleDuNumeroAEcrire(d.numero);
  if (aDitStop(d.fiche) || aDitStop(d.destinataire) || (!!numero && !!d.numerosEnStop && d.numerosEnStop.has(numero))) return non('stop');
  if (d.fiche === null || d.destinataire === null) return non('sans-fiche');
  if (d.fiche?.archived === true || d.destinataire?.archived === true) return non('archivee');
  if (nature === 'nouvelle') {
    const canal = String(d.canal ?? 'whatsapp');
    const qui = d.destinataire ?? d.fiche;
    if ((canal === 'whatsapp' || canal === 'sms' || canal === 'wa-main') && qui?.nouvelles?.oui !== true) return non('sans-accord');
    if (typeof d.nouvellesCeMois === 'number' && d.nouvellesCeMois >= NOUVELLES_AU_PLUS_PAR_MOIS) return non('plafond');
  }
  if (d.recues) {
    const plafond = plafondAtteint(d.recues, String(d.cle ?? ''), typeof d.maintenantMs === 'number' ? d.maintenantMs : Date.now());
    if (plafond) return non(plafond);
  }
  return { oui: true, nature };
}

/** CE QUE LA LIGNE DEVIENT quand la Maison se tait : « écarté », jamais
    retentée, la raison dite. Elle garde le reste de la ligne (le colis
    compris) : le Trône montre ce qui serait parti. */
function ligneEcarteeParLeSilence(v: VerdictDEcrire, maintenantIso: string): Record<string, unknown> {
  if (v.oui) return {};
  return {
    statut: 'écarté', ecartePar: 'la Maison', ecarteLe: maintenantIso,
    detail: `${MARQUE_DU_SILENCE} : ${v.motif}`, silence: { raison: v.raison, nature: v.nature },
  };
}

/** La base, telle que le client Supabase la présente (une fonction Edge la donne). */
// deno-lint-ignore no-explicit-any
type BaseDuSilence = { from(t: string): any };

/** LES NUMÉROS EN STOP, lus une fois par passage. `null` : la lecture a
    échoué, et rien de ce qui n'est pas un service ne part sans elle. */
async function litLesNumerosEnStop(sb: BaseDuSilence): Promise<Set<string> | null> {
  try {
    const { data, error } = await sb.from('clients').select('id, data').eq('data->nouvelles->>par', 'stop').range(0, 4999);
    if (error) return null;
    return numerosEnStopDe(((data ?? []) as { data?: FicheAEcrire | null }[]).map((r) => r?.data ?? null));
  } catch {
    return null;
  }
}

/** CE QUI EST PARTI CES SEPT JOURS DU SALON (le plafond, audit B11), lu une
    fois par passage : les lignes du journal parties, à la main ou en route.
    `null` : la lecture a échoué, et rien de ce qui n'est pas un service ne
    part sans elle. */
async function litLesEnvoisDeLaSemaine(sb: BaseDuSilence, maintenantMs: number): Promise<EnvoiDejaParti[] | null> {
  const premierJour = jourPlusN(jourDuSalonDe(maintenantMs), -(JOURS_D_UNE_SEMAINE - 1));
  const depuis = new Date(Date.parse(`${premierJour}T00:00:00Z`) - DECALAGE_DU_SALON_MS).toISOString();
  try {
    const { data, error } = await sb.from('envois').select('id, data')
      .in('data->>statut', [...STATUTS_QUI_COMPTENT]).gte('data->>quand', depuis).range(0, 4999);
    if (error) return null;
    return ((data ?? []) as { id?: unknown; data?: Record<string, unknown> | null }[]).map((r) => ({ ...(r?.data ?? {}), id: r?.id }));
  } catch {
    return null;
  }
}

/** LA CLÉ DU RAPPEL DE LA VEILLE : un rendez-vous, son jour. Déplacé à un
    autre jour, il a droit à son rappel ; le même jour, jamais deux. */
function cleDuRappelDeLaVeille(apptId: unknown, dateRdv: unknown): string {
  return `rappel-j1:${String(apptId ?? '').trim()}:${String(dateRdv ?? '').trim()}`;
}
/** L'identifiant de la clé au fil : celui que `whatsapp-envoi` et la clé
    d'une pièce dérivent (SHA-256, seize octets). */
async function idDuRappelAuFil(cle: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cle)));
  return `wa-cle-${[...h.slice(0, 16)].map((o) => o.toString(16).padStart(2, '0')).join('')}`;
}
/** Le mot qui ouvre le détail d'un rappel dont Meta n'a pas répondu, sa clé
    prise : le Trône ne dit pas « retenté au prochain passage ». */
const MARQUE_DE_L_INCERTAIN = 'incertain, Meta n’a pas répondu ; la clé du rappel reste prise, il ne repart pas seul';
/** Une clé prise ne se reprend que si Meta a dit « non remis ». Partie, en
    route, ou prise sans réponse de Meta : elle reste à qui l'a prise. */
function cleDuRappelReprenable(avant: { etat?: unknown } | null | undefined): boolean {
  return String(avant?.etat ?? '') === 'non-remis';
}

type CleDuRappel = { id: string; data: Record<string, unknown> } | { refus: string } | { panne: string };

/** PRENDRE LA CLÉ DU RAPPEL AU FIL, AVANT DE PARLER. La ligne du fil naît
    « en route », au texte du rappel : rappels-j1 et la porte la lisent comme
    un rappel parti. Prise par un autre : `refus` (ne pas parler). La base ne
    répond pas : `panne` (ne pas parler, retenter plus tard). */
async function reserveLeRappelDeLaVeille(sb: BaseDuSilence, o: {
  apptId: unknown; dateRdv: unknown; branchId?: unknown; numero: string; clientId?: unknown; clientIds?: unknown;
  texte?: unknown; modele: string; parQui: string; maintenantIso: string;
}): Promise<CleDuRappel> {
  const cleUnique = cleDuRappelDeLaVeille(o.apptId, o.dateRdv);
  const id = await idDuRappelAuFil(cleUnique);
  const fiches = Array.isArray(o.clientIds) ? o.clientIds.map(String).filter(Boolean) : [];
  const data: Record<string, unknown> = {
    id, branchId: o.branchId ?? null, sens: 'sortant', numero: o.numero, clientId: String(o.clientId ?? ''),
    ...(fiches.length > 1 ? { clientIds: fiches } : {}),
    texte: String(o.texte ?? '') || `Modèle « ${o.modele} »`, type: 'text', quand: o.maintenantIso, etat: 'en-route',
    modele: o.modele, parQui: o.parQui, cleUnique,
  };
  try {
    const { data: prise, error } = await sb.from('messages_wa')
      .upsert({ id, branch_id: o.branchId ?? null, data }, { onConflict: 'id', ignoreDuplicates: true }).select('id');
    if (error) return { panne: `la clé du rappel n’a pas pu être prise : ${String(error.message ?? '').slice(0, 80)}` };
    if ((prise ?? []).length) return { id, data };
    const { data: lu, error: errLu } = await sb.from('messages_wa').select('id, data').eq('id', id).limit(1);
    if (errLu) return { panne: 'la clé du rappel n’a pas pu être relue' };
    const avant = (((lu ?? [])[0] as { data?: Record<string, unknown> } | undefined)?.data ?? null) as { etat?: unknown; quand?: unknown } | null;
    if (!avant || !cleDuRappelReprenable(avant)) return { refus: 'déjà parti : la clé de ce rappel de la veille est prise au fil' };
    const { data: reprise } = await sb.from('messages_wa').update({ data })
      .eq('id', id).eq('data->>etat', 'non-remis').eq('data->>quand', String(avant.quand ?? '')).select('id');
    return (reprise ?? []).length ? { id, data } : { refus: 'déjà parti : la clé de ce rappel de la veille est prise au fil' };
  } catch (e) {
    return { panne: `la clé du rappel n’a pas pu être prise : ${String(e).slice(0, 80)}` };
  }
}
/* ⟨/peut-on-lui-ecrire⟩ */

/* ══ LE PLAN APRÈS LA RÉSERVATION — 1er décembre 2026 ══════════════════
   « Ne pas attendre que le client demande » (Yéman). Bloc RECOPIÉ tel quel
   de `src/shared/plan-apres-la-reservation-pur.ts` (ses choix y sont
   écrits) ; `verifie-le-plan-apres-la-reservation` et le banc des douze
   lunes confrontent la copie. NE RIEN RETOUCHER ENTRE LES REPÈRES. */
/* ⟨plan-apres-la-reservation⟩ */
/** Le plan dessiné par la Maison (depuis Super U Akpakpa), celui d'Opale. */
export const PLAN_DE_LA_MAISON = 'https://maisonmnd.com/assets/itineraire/plan-depuis-super-u.png';
/** La page qui ouvre aussitôt Google Maps sur la porte de la Maison. */
export const CHEMIN_DE_LA_MAISON = 'https://maisonmnd.com/venir/';
/** La ligne du lien, mot pour mot celle d'Opale. */
export const LIGNE_DU_CHEMIN = `Maison MND sur Google Maps : ${CHEMIN_DE_LA_MAISON}`;
/** L'image, telle que le fil du Trône la dit (celle d'Opale aussi). */
export const TEXTE_DU_PLAN_AU_FIL = 'Le plan pour venir à la Maison (image)';
/** Le nom du modèle chez Meta, quand le secret n'en nomme pas un autre. */
export const MODELE_DU_PLAN = 'plan_pour_venir';
/** La fenêtre de WhatsApp : 24 heures après son dernier message ; une demi-heure de marge. */
export const FIL_OUVERT_MS = 23.5 * 3_600_000;
/** Une confirmation partie depuis plus longtemps ne se suit plus d'un plan. */
export const PLAN_APRES_CONFIRMATION_MS = 2 * 3_600_000;
/** Aux heures calmes, le plan ne suit qu'une confirmation toute fraîche. */
export const PLAN_AUX_HEURES_CALMES_MS = 20 * 60_000;
/** Les plans d'un passage, au plus. */
export const PLANS_PAR_PASSAGE = 5;

/** Le numéro réduit à sa clé : 229 et huit chiffres (comme `cle_du_numero_wa`). */
export function cleDuNumeroDuPlan(brut: unknown): string {
  let d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) d = d.slice(2);
  else if (!d.startsWith('229') && d.length === 10 && d.startsWith('01')) d = `229${d}`;
  else if (!d.startsWith('229') && d.length === 8) d = `22901${d}`;
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
}

/** Les formes sous lesquelles un numéro vit dans `messages_wa`. */
export function variantesDuNumeroDuPlan(brut: unknown): string[] {
  const k = cleDuNumeroDuPlan(brut);
  if (!k) return [];
  const formes = /^229\d{8}$/.test(k) ? [k, `22901${k.slice(3)}`] : [k];
  return formes.flatMap((f) => [f, `+${f}`]);
}

/** La ligne du journal : une par numéro, pour toujours. Vide sans numéro. */
export function idDuPlan(brut: unknown): string {
  const k = cleDuNumeroDuPlan(brut);
  return k ? `plan-${k}` : '';
}

/** UN MESSAGE DU FIL QUI PORTE DÉJÀ LE PLAN : l'image de la Maison (Opale,
    le parcours à boutons, ce balayage), le plan joint par l'équipe
    (Conversations, un envoi programmé), ou le modèle. Un message que
    WhatsApp n'a pas remis ne compte pas ; une phrase qui parle du plan sans
    le joindre non plus. */
export function porteDejaLePlan(m: {
  sens?: unknown; etat?: unknown; type?: unknown; lienImage?: unknown; texte?: unknown; modele?: unknown; piece?: { nom?: unknown } | null;
} | null | undefined): boolean {
  if (!m || m.sens !== 'sortant' || m.etat === 'non-remis') return false;
  if (String(m.modele ?? '') === MODELE_DU_PLAN) return true;
  if (/itineraire\/plan/i.test(String(m.lienImage ?? ''))) return true;
  if (m.type !== 'image' && m.type !== 'document') return false;
  return /plan[\s_-]+pour[\s_-]+venir|plan-depuis-super-u/i.test(`${String(m.texte ?? '')} ${String(m.piece?.nom ?? '')}`);
}

/** La minute de Cotonou (UTC+1, sans heure d'été), « AAAA-MM-JJ HH:MM ». */
const minuteDuSalonDuPlan = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

export type ConfirmationDuPlan = { type?: unknown; canal?: unknown; statut?: unknown; quand?: unknown };
export type RendezVousDuPlan = { status?: unknown; source?: unknown; date?: unknown; time?: unknown };
export type VerdictDuPlan =
  | { part: true; voie: 'fil-ouvert' | 'modele' }
  | { part: false; pourquoi: string };

/** LE PLAN SUIT-IL CETTE CONFIRMATION ? Dans l'ordre : la confirmation est
    partie, il y a moins de deux heures ; le rendez-vous tient, n'a pas été
    pris dans une conversation (Opale y donne son plan elle-même), et n'est
    pas passé ; elle n'est jamais venue ; son numéro n'a pas déjà le plan ;
    aux heures calmes, seulement juste après sa confirmation. Puis la voie :
    la fenêtre ouverte, sinon le modèle, sinon rien.
    CHEZ ELLE (8 décembre 2026, « Maison MND at your home ») : la Maison vient
    chez elle, le plan pour venir n'a pas de sens ; `aDomicile`, jugé par
    l'appelant (⟨at-your-home⟩ : le drapeau ou la prestation de déplacement),
    écarte le plan, la raison dite. Le journal `plan-<numéro>` ne s'écrit
    pas : une ligne « écarté » y verrouillerait le plan pour toujours, et
    elle peut venir à la Maison une autre fois. */
export function lePlanSuitLaConfirmation(o: {
  confirmation: ConfirmationDuPlan | null | undefined;
  rdv: RendezVousDuPlan | null | undefined;
  venues: number;
  dejaRecu: boolean;
  dernierEntrantMs: number | null | undefined;
  maintenantMs: number;
  calme: boolean;
  modele: string;
  /** Le rendez-vous est chez elle : pas de plan pour venir. Absent : à la Maison. */
  aDomicile?: boolean;
}): VerdictDuPlan {
  const c = o.confirmation;
  if (!c || c.type !== 'confirmation' || c.canal !== 'whatsapp' || c.statut !== 'envoyé') return { part: false, pourquoi: 'la confirmation n’est pas partie' };
  const partie = Date.parse(String(c.quand ?? ''));
  if (!Number.isFinite(partie) || !Number.isFinite(o.maintenantMs)) return { part: false, pourquoi: 'l’heure de la confirmation est illisible' };
  const depuis = o.maintenantMs - partie;
  if (depuis > PLAN_APRES_CONFIRMATION_MS || depuis < -5 * 60_000) return { part: false, pourquoi: 'la confirmation n’est pas récente' };
  const r = o.rdv;
  if (!r || r.status !== 'confirmé') return { part: false, pourquoi: 'le rendez-vous ne tient plus' };
  if (o.aDomicile === true) return { part: false, pourquoi: 'écarté : à domicile, la Maison vient chez elle' };
  if (r.source === 'whatsapp') return { part: false, pourquoi: 'pris dans la conversation : Opale y donne le plan' };
  const jour = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '';
  const heure = typeof r.time === 'string' && /^\d{2}:\d{2}$/.test(r.time) ? r.time : '';
  if (!jour || !heure || `${jour} ${heure}` <= minuteDuSalonDuPlan(o.maintenantMs)) return { part: false, pourquoi: 'le rendez-vous est passé' };
  if (!(o.venues === 0)) return { part: false, pourquoi: 'elle connaît déjà la Maison' };
  if (o.dejaRecu) return { part: false, pourquoi: 'le plan est déjà à ce numéro' };
  if (o.calme && depuis > PLAN_AUX_HEURES_CALMES_MS) return { part: false, pourquoi: 'heures calmes' };
  const entrant = Number(o.dernierEntrantMs);
  if (o.dernierEntrantMs != null && Number.isFinite(entrant) && o.maintenantMs - entrant < FIL_OUVERT_MS && entrant - o.maintenantMs < 5 * 60_000) {
    return { part: true, voie: 'fil-ouvert' };
  }
  if (String(o.modele ?? '').trim()) return { part: true, voie: 'modele' };
  return { part: false, pourquoi: 'fenêtre fermée, et le modèle du plan n’est pas encore posé' };
}

/** FENÊTRE OUVERTE : l'image, puis la ligne du lien, comme Opale. */
export function messagesDuPlan(numero: string): Record<string, unknown>[] {
  return [
    { messaging_product: 'whatsapp', recipient_type: 'individual', to: numero, type: 'image', image: { link: PLAN_DE_LA_MAISON } },
    { messaging_product: 'whatsapp', recipient_type: 'individual', to: numero, type: 'text', text: { body: LIGNE_DU_CHEMIN, preview_url: true } },
  ];
}

/** FENÊTRE FERMÉE : le modèle `plan_pour_venir`. L'en-tête porte le plan ;
    {{1}} l'appel (« Mme Awa »), {{2}} le moment, comme la confirmation ; le
    bouton « Ouvrir Google Maps » est fixe chez Meta. */
export function composantsDuPlan(o: { appel: string; quand: string }): unknown[] {
  return [
    { type: 'header', parameters: [{ type: 'image', image: { link: PLAN_DE_LA_MAISON } }] },
    { type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.quand }] },
  ];
}

/** Le modèle tel qu'elle le lit, pour le fil du Trône : le corps déposé chez Meta. */
export function texteDuModeleDuPlan(o: { appel: string; quand: string }): string {
  return `Bonjour ${o.appel}, voici le plan pour venir à la Maison MND. Votre rendez-vous : ${o.quand}. Le bouton ci-dessous ouvre la Maison sur Google Maps.`;
}
/* ⟨/plan-apres-la-reservation⟩ */

/* MAISON MND AT YOUR HOME — 8 décembre 2026 : chez elle ou à la Maison, par le
   drapeau `domicile` ou la prestation de déplacement. Bloc RECOPIÉ tel quel
   de `src/shared/at-your-home-pur.ts` (`node scripts/terminer-copie-serveur.mjs`
   le réécrit ; verifie-les-douze-lunes R8 et verifie-at-your-home le
   comparent). NE RIEN RETOUCHER ENTRE LES REPÈRES. */
/* ⟨at-your-home⟩ */
/** La prestation de déplacement, telle que le catalogue la porte (HOME·DEP). */
export const SERVICE_DEPLACEMENT_ID = 'sv-at-your-home-deplacement';
/** La catégorie de l'offre, une racine du plateau, masquée du site et de Ma Couronne. */
export const CATEGORIE_AT_YOUR_HOME_ID = 'cat-at-your-home';
/** Le nom que la directrice donne à l'offre : celui du Trône et des messages. */
export const NOM_DE_L_OFFRE = 'Maison MND at your home';
/** Le repli quand le catalogue n'est pas là. Le prix VIENT du catalogue. */
export const FRAIS_DE_DEPLACEMENT_XOF = 15000;

/** Ce que le rendez-vous porte quand la Maison vient chez elle. */
export type DomicileDuRdv = { adresse?: string; note?: string };
/** Un rendez-vous tel qu'une fonction le lit : des champs encore incertains. */
export type RdvADomicile = { domicile?: unknown; serviceIds?: unknown } | null | undefined;

const idsDuRdv = (ids: unknown): string[] =>
  Array.isArray(ids) ? ids.map((x) => String(x ?? '')).filter(Boolean) : [];
const texteDuLieu = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** CHEZ ELLE ? Le drapeau `domicile` posé (un objet, même vide), ou la
    prestation de déplacement parmi ses prestations. */
export function estADomicile(rdv: RdvADomicile): boolean {
  if (!rdv) return false;
  if (rdv.domicile && typeof rdv.domicile === 'object') return true;
  return idsDuRdv(rdv.serviceIds).includes(SERVICE_DEPLACEMENT_ID);
}

/** Les prestations avec le déplacement, une seule fois, à la fin. Idempotent. */
export const avecLeDeplacement = (serviceIds: readonly string[]): string[] =>
  serviceIds.includes(SERVICE_DEPLACEMENT_ID) ? [...serviceIds] : [...serviceIds, SERVICE_DEPLACEMENT_ID];

/** Les prestations sans le déplacement. Idempotent. */
export const sansLeDeplacement = (serviceIds: readonly string[]): string[] =>
  serviceIds.filter((id) => id !== SERVICE_DEPLACEMENT_ID);

/** Une fiche cliente telle qu'on la reçoit : la fiche du Trône ne porte pas
    (encore) d'adresse, une ligne de base peut en porter une (`address`, ou
    `adresse`). On lit sans exiger. */
export type FicheADomicile = Readonly<Record<string, unknown>> | null | undefined;

/** L'ADRESSE OÙ LA MAISON VIENT : celle du rendez-vous, sinon celle de la
    fiche (`address`, ou `adresse`) quand elle en porte une. Vide sinon. */
export function adresseDuDomicile(rdv: RdvADomicile, client?: FicheADomicile): string {
  const d = rdv?.domicile as { adresse?: unknown } | null | undefined;
  const duRdv = d && typeof d === 'object' ? texteDuLieu(d.adresse) : '';
  if (duRdv) return duRdv;
  return texteDuLieu(client?.address) || texteDuLieu(client?.adresse);
}

/** « chez elle · <adresse> », ou « chez elle » sans adresse ; vide pour un
    rendez-vous à la Maison. C'est le mot des lignes du Trône et du matin. */
export function ditLeLieu(rdv: RdvADomicile, client?: FicheADomicile): string {
  if (!estADomicile(rdv)) return '';
  const adresse = adresseDuDomicile(rdv, client);
  return adresse ? `chez elle · ${adresse}` : 'chez elle';
}
/* ⟨/at-your-home⟩ */

/* ══ LE PLAN APRÈS LA CONFIRMATION — 1er décembre 2026 ═════════════════
   À chaque passage, après les confirmations : celles parties depuis moins
   de deux heures (par ce balayage, par la salle d'attente, par le site ou un
   assistant relié) qui nomment une nouvelle cliente reçoivent le plan, une
   fois par numéro (`plan-<numéro>`, type « plan »). La règle est le bloc
   ci-dessus ; ici, les lectures, l'envoi et le journal. Il ne passe pas par
   la salle : il suit une confirmation déjà partie, et la salle ne sait
   porter ni une image hors modèle ni un message que rien n'a déposé.
   Une lecture qui échoue tait les plans de ce passage : le suivant les
   reprend (la fenêtre est de deux heures). */
type LigneDeConfirmation = {
  id: string;
  branch_id: string | null;
  data: { type?: string; canal?: string; statut?: string; quand?: string; apptId?: string; apptIds?: unknown; colis?: { numero?: string } | null };
};
type MessageLuDuPlan = { numero?: unknown; sens?: unknown; etat?: unknown; type?: unknown; lienImage?: unknown; texte?: unknown; modele?: unknown; quand?: unknown; piece?: { nom?: unknown } | null };

async function lesPlansApresLesConfirmations(
  // deno-lint-ignore no-explicit-any
  sb: any,
  o: { maintenantMs: number; calme: boolean; avance: { arrets: ArretDAvance[]; pauses: PauseDuModele[] } },
): Promise<{ plans: number; plansRetenus?: Record<string, number> }> {
  const token = Deno.env.get('WA_TOKEN') ?? '';
  const phoneId = Deno.env.get('WA_PHONE_ID') ?? '';
  /* Le modèle n'existe chez Meta qu'une fois approuvé : sans son secret, seule la fenêtre ouverte sert. */
  const modele = (Deno.env.get('WA_TEMPLATE_PLAN') ?? '').trim();
  const retenus: Record<string, number> = {};
  const retiens = (pourquoi: string) => { retenus[pourquoi] = (retenus[pourquoi] ?? 0) + 1; };
  const rends = (plans: number) => ({ plans, ...(Object.keys(retenus).length ? { plansRetenus: retenus } : {}) });
  if (!token || !phoneId) return rends(0);

  /* ① Les confirmations parties depuis moins de deux heures. */
  const depuisIso = new Date(o.maintenantMs - PLAN_APRES_CONFIRMATION_MS).toISOString();
  const { data: lues, error } = await sb.from('envois').select('id, branch_id, data')
    .eq('data->>type', 'confirmation').eq('data->>canal', 'whatsapp').eq('data->>statut', 'envoyé')
    .gte('data->>quand', depuisIso).limit(100);
  if (error || !lues?.length) return rends(0);
  const lignes = lues as LigneDeConfirmation[];
  const idsDe = (l: LigneDeConfirmation): string[] => {
    const foyer = Array.isArray(l.data?.apptIds) ? (l.data.apptIds as unknown[]).filter((x): x is string => typeof x === 'string' && x !== '') : [];
    return foyer.length > 0 ? foyer : (l.data?.apptId ? [l.data.apptId] : []);
  };

  /* ② Leurs rendez-vous, relus, et les fiches (le prénom, le numéro). */
  const ids = [...new Set(lignes.flatMap(idsDe))];
  if (ids.length === 0) return rends(0);
  const { data: rdvRows, error: errR } = await sb.from('appointments').select('id, branch_id, data').in('id', ids);
  if (errR) return rends(0);
  const rdvs = new Map<string, Rdv>(((rdvRows ?? []) as { id: string; branch_id: string | null; data: Rdv }[])
    .map((r) => [r.id, { ...(r.data ?? {}), id: r.id, branchId: r.branch_id ?? undefined } as Rdv]));
  const idsFiches = [...new Set([...rdvs.values()].map((a) => a.clientId).filter((c): c is string => typeof c === 'string' && c !== ''))];
  const { data: ficheRows, error: errF } = idsFiches.length > 0
    ? await sb.from('clients').select('id, data').in('id', idsFiches)
    : { data: [], error: null };
  if (errF) return rends(0);
  const fiches = new Map<string, Fiche>(((ficheRows ?? []) as { id: string; data: Fiche }[]).map((r) => [r.id, { ...(r.data ?? {}), id: r.id }]));

  /* ③ Un candidat par numéro : la confirmation, sa première tête, les autres. */
  type Candidat = { ligne: LigneDeConfirmation; porteur: Rdv; tetes: Rdv[]; numero: string; id: string };
  const parNumero = new Map<string, Candidat>();
  for (const l of lignes) {
    const tetes = idsDe(l).map((id) => rdvs.get(id)).filter((a): a is Rdv => !!a);
    const porteur = rdvs.get(l.data?.apptId ?? '') ?? tetes[0];
    if (!porteur) continue;
    const numero = numeroIntl(String(l.data?.colis?.numero ?? '') || telDuRdv(porteur, fiches.get(porteur.clientId)));
    const id = idDuPlan(numero);
    if (!numero || !id || parNumero.has(id)) continue;
    parNumero.set(id, { ligne: l, porteur, tetes: tetes.length > 0 ? tetes : [porteur], numero, id });
  }
  const candidats = [...parNumero.values()];
  if (candidats.length === 0) return rends(0);

  /* ④ Ce qui dit qu'elle a déjà le plan, ou qu'elle connaît la Maison, et
     son dernier message (la fenêtre de WhatsApp). */
  const { data: planRows, error: errP } = await sb.from('envois').select('id, data').in('id', candidats.map((c) => c.id));
  if (errP) return rends(0);
  const plansLus = new Map<string, { statut?: string; quand?: string }>(((planRows ?? []) as { id: string; data: { statut?: string; quand?: string } }[]).map((r) => [r.id, r.data ?? {}]));
  const idsTetes = [...new Set(candidats.flatMap((c) => c.tetes.map((t) => t.clientId)).filter((x): x is string => typeof x === 'string' && x !== ''))];
  const { data: honores, error: errH } = idsTetes.length > 0
    ? await sb.from('appointments').select('cid:data->>clientId').in('data->>clientId', idsTetes).eq('data->>status', 'honoré').limit(5000)
    : { data: [], error: null };
  if (errH) return rends(0);
  const venues = new Map<string, number>();
  for (const h of (honores ?? []) as { cid?: string }[]) if (h?.cid) venues.set(h.cid, (venues.get(h.cid) ?? 0) + 1);
  const variantes = [...new Set(candidats.flatMap((c) => variantesDuNumeroDuPlan(c.numero)))];
  const [{ data: pieces, error: errI }, { data: entrants, error: errE }] = await Promise.all([
    sb.from('messages_wa').select('data').in('data->>numero', variantes).eq('data->>sens', 'sortant').in('data->>type', ['image', 'document']).limit(2000),
    sb.from('messages_wa').select('data').in('data->>numero', variantes).eq('data->>sens', 'entrant')
      .gte('data->>quand', new Date(o.maintenantMs - 24 * 3_600_000).toISOString()).limit(2000),
  ]);
  if (errI || errE) return rends(0);
  const piecesLues = ((pieces ?? []) as { data: MessageLuDuPlan }[]).map((r) => r.data ?? {});
  const entrantsLus = ((entrants ?? []) as { data: MessageLuDuPlan }[]).map((r) => r.data ?? {});

  /* ⑤ Le verdict, puis l'envoi, numéro par numéro. */
  let plans = 0;
  for (const c of candidats) {
    if (plans >= PLANS_PAR_PASSAGE) break;
    const formes = new Set(variantesDuNumeroDuPlan(c.numero));
    const auNumero = (m: MessageLuDuPlan): boolean => formes.has(String(m?.numero ?? ''));
    const ligneDuPlan = plansLus.get(c.id);
    /* Un plan au journal verrouille, sauf un raté, ou une prise « en cours » oubliée. */
    const reprise = !!ligneDuPlan && (ligneDuPlan.statut === 'échec' || enCoursPerime(ligneDuPlan, o.maintenantMs));
    const dejaRecu = (!!ligneDuPlan && !reprise) || piecesLues.some((m) => auNumero(m) && porteDejaLePlan(m));
    const derniers = entrantsLus.filter(auNumero).map((m) => Date.parse(String(m.quand ?? ''))).filter((t) => Number.isFinite(t));
    const verdict = lePlanSuitLaConfirmation({
      confirmation: c.ligne.data,
      rdv: c.porteur,
      venues: c.tetes.reduce((n, t) => n + (venues.get(t.clientId) ?? 0), 0),
      dejaRecu,
      dernierEntrantMs: derniers.length > 0 ? Math.max(...derniers) : null,
      maintenantMs: o.maintenantMs,
      calme: o.calme,
      modele,
      /* CHEZ ELLE (8 décembre 2026) : la Maison vient chez elle, le plan n'a pas de sens ; une tête du foyer suffit. */
      aDomicile: estADomicile(c.porteur) || c.tetes.some((t) => estADomicile(t)),
    });
    if (!verdict.part) { retiens(verdict.pourquoi); continue; }
    /* Un modèle en pause, ou ce plan arrêté d'avance : rien ne part, rien ne s'écrit. */
    if (verdict.voie === 'modele') {
      const v = laPorteDAvance({ id: c.id, type: 'plan', apptId: c.porteur.id, clientId: c.porteur.clientId, colis: { genre: 'whatsapp', modele, repli: null } }, o.avance);
      if (v && v.verdict !== 'repli') { retiens(v.motif); continue; }
    }

    /* La ligne se prend d'abord : deux passages ne l'envoient pas deux fois. */
    const base = {
      id: c.id, branchId: c.porteur.branchId, type: 'plan', canal: 'whatsapp', apptId: c.porteur.id,
      ...(c.tetes.length > 1 ? { apptIds: c.tetes.map((t) => t.id) } : {}),
      clientId: c.porteur.clientId, numero: c.numero, dateRdv: c.porteur.date, heure: c.porteur.time,
      apresLaConfirmation: c.ligne.id,
    };
    const prise = { ...base, statut: 'en cours', voie: verdict.voie, quand: new Date().toISOString() };
    const { data: tenue, error: errT } = ligneDuPlan
      ? await sb.from('envois').update({ data: prise }).eq('id', c.id)
        .eq('data->>statut', String(ligneDuPlan.statut ?? '')).eq('data->>quand', String(ligneDuPlan.quand ?? '')).select('id')
      : await sb.from('envois').upsert({ id: c.id, branch_id: c.porteur.branchId ?? null, data: prise }, { onConflict: 'id', ignoreDuplicates: true }).select('id');
    if (errT || !tenue?.length) { retiens('pris par un autre passage'); continue; }

    const appel = appelDe(fiches.get(c.porteur.clientId), c.porteur.clientName);
    const quand = `${jourEnClair(c.porteur.date)} à ${heureLisible(c.porteur.time)}`;
    const poste = async (corps: Record<string, unknown>): Promise<{ ok: boolean; waId: string; code?: number; motif: string }> => {
      try {
        const r = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
          method: 'POST',
          signal: AbortSignal.timeout(ENVOI_MAX_MS),
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify(corps),
        });
        const rep = await r.json().catch(() => ({})) as { messages?: { id?: string }[]; error?: { code?: number; message?: string } };
        return { ok: r.ok, waId: String(rep?.messages?.[0]?.id ?? ''), code: Number(rep?.error?.code) || undefined, motif: String(rep?.error?.message ?? (r.ok ? '' : `HTTP ${r.status}`)) };
      } catch (e) {
        return { ok: false, waId: '', motif: String(e) };
      }
    };
    const auFil: { id: string; branch_id: string | null; data: Record<string, unknown> }[] = [];
    const auFilDe = (waId: string, plus: Record<string, unknown>) => {
      if (!waId) return;
      auFil.push({
        id: `wa-${waId}`, branch_id: c.porteur.branchId ?? null,
        data: { id: `wa-${waId}`, waId, branchId: c.porteur.branchId, sens: 'sortant', numero: c.numero, clientId: c.porteur.clientId, quand: new Date().toISOString(), etat: 'en-route', parQui: 'Le Trône', ...plus },
      });
    };
    const parLeModele = async (): Promise<Record<string, unknown>> => {
      const t = await poste({
        messaging_product: 'whatsapp', to: c.numero, type: 'template',
        template: { name: modele, language: { code: 'fr' }, components: composantsDuPlan({ appel, quand }) },
      });
      if (!t.ok) return { statut: 'échec', voie: 'modele', modele, detail: t.motif.slice(0, 300), ...(t.code ? { codeMeta: t.code } : {}) };
      auFilDe(t.waId, { type: 'text', texte: texteDuModeleDuPlan({ appel, quand }), modele, lienImage: PLAN_DE_LA_MAISON });
      return { statut: 'envoyé', voie: 'modele', modele, ...(t.waId ? { waMessageId: t.waId } : { detail: 'accepté sans identifiant Meta' }) };
    };
    let fin: Record<string, unknown>;
    if (verdict.voie === 'fil-ouvert') {
      const [image, lien] = messagesDuPlan(c.numero);
      const a = await poste(image);
      if (a.ok) {
        auFilDe(a.waId, { type: 'image', texte: TEXTE_DU_PLAN_AU_FIL, lienImage: PLAN_DE_LA_MAISON });
        const b = await poste(lien);
        if (b.ok) auFilDe(b.waId, { type: 'text', texte: LIGNE_DU_CHEMIN });
        fin = {
          statut: 'envoyé', voie: 'fil-ouvert',
          ...(a.waId ? { waMessageId: a.waId } : {}),
          ...(!b.ok ? { detail: `le plan est parti, le lien n’a pas suivi : ${b.motif}`.slice(0, 300) } : !a.waId ? { detail: 'accepté sans identifiant Meta' } : {}),
        };
      } else if (a.code === 131047 && modele) {
        /* La fenêtre s'est fermée entre-temps (Meta le dit) : le modèle prend le relais. */
        fin = await parLeModele();
      } else {
        fin = { statut: 'échec', voie: 'fil-ouvert', detail: a.motif.slice(0, 300), ...(a.code ? { codeMeta: a.code } : {}) };
      }
    } else {
      fin = await parLeModele();
    }

    /* Le journal, puis le fil. Le journal qui refuse laisse la ligne « en
       cours » : elle verrouille dix minutes, puis le passage suivant juge
       à nouveau, le fil disant ce qui est déjà parti. */
    const { error: errJ } = await sb.from('envois').update({ data: { ...prise, ...fin, quand: new Date().toISOString() } }).eq('id', c.id);
    if (errJ) console.error('confirmation-rdv: plan, journal refusé', errJ.message);
    if (auFil.length > 0) {
      const { error: errFil } = await sb.from('messages_wa').upsert(auFil, { onConflict: 'id' });
      if (errFil) console.error('confirmation-rdv: plan, fil', errFil.message);
    }
    if (fin.statut === 'envoyé') plans += 1;
    else retiens(`échec : ${String(fin.detail ?? '').slice(0, 80)}`);
  }
  return rends(plans);
}


/* CE QU'OPALE A RETENU NE SE REDÉPOSE PAS, 4 novembre 2026. La porte
   d'Opale (envois-partent) rend « périmé » la confirmation qu'elle retient,
   avec le détail « retenu par Opale : <motif> ». La redéposer au passage
   suivant la ferait juger encore, ou partir : elle verrouille comme un
   envoi. La marque est celle de la porte, mot pour mot (comme rappels-j1). */
const retenuParOpale = (d: { detail?: unknown } | null | undefined): boolean => String(d?.detail ?? '').startsWith('retenu par Opale');

/* UNE RAFALE NE PART JAMAIS TOUTE SEULE — 21 septembre 2026. Le soir du
   21, une écriture en bloc a fait partir des dizaines de confirmations d'un
   coup. Une prise de rendez-vous, c'est une ou deux confirmations par
   passage ; au-delà, c'est un accident, et on n'envoie RIEN. Mieux vaut un
   silence que la Maison peut voir dans le journal des fonctions qu'un
   message inutile chez quarante clientes.

   ON NE COMPTE QUE CE QUI RESTE À DIRE — 10 octobre 2026 (revue de nuit). La
   fenêtre de deux heures garde les rendez-vous déjà confirmés : six poses de
   l'accueil en deux heures faisaient six candidats au passage suivant, la
   rafale jouait, et la septième cliente n'était jamais confirmée. La rafale
   se compte désormais APRÈS le journal, sur les seuls rendez-vous qui ont
   encore un message à recevoir. */
const RAFALE_MAX = 5;

/* UN ENVOI A UNE DURÉE BORNÉE, ET SE CONSIGNE AUSSITÔT — 10 octobre 2026
   (revue de nuit). Un appel à Meta ou à push-notify qui pendait jusqu'à la
   limite de la fonction la tuait au milieu de la boucle : les messages
   déjà partis n'étaient pas au journal (écrit d'un seul geste, à la fin), et
   le passage suivant les renvoyait. Chaque appel est borné à huit secondes,
   et le journal d'un rendez-vous s'écrit dès ses envois faits. */
const ENVOI_MAX_MS = 8_000;

/** L'heure de pose signée par la base, rendez-vous par rendez-vous. Une trace
    absente (rendez-vous d'avant 0092) laisse la place à `creeLe`. */
// deno-lint-ignore no-explicit-any
const posesSignees = async (sb: any, ids: string[]): Promise<Map<string, string>> => {
  const m = new Map<string, string>();
  if (ids.length === 0) return m;
  const { data, error } = await sb.from('traces').select('piece_id, fait_le')
    .eq('table_name', 'appointments').eq('operation', 'pose').in('piece_id', ids);
  if (error) return m;
  for (const r of (data ?? []) as { piece_id: string; fait_le: string }[]) {
    if (!m.has(r.piece_id)) m.set(r.piece_id, r.fait_le);
  }
  return m;
};

/** LE PASSAGE À « CONFIRMÉ », SIGNÉ PAR LA BASE (10 décembre 2026) : pour
    chaque rendez-vous qu'elle a déplacé, la trace la plus récente où il est
    passé d'un autre état à « confirmé », depuis `depuis`. C'est l'heure du
    serveur : aucun écran ne doit penser à la poser. Une lecture qui échoue
    ne confirme rien de plus (le passage suivant reprend, fenêtre de deux heures). */
const confirmesDepuis = async (sb: any, ids: string[], depuis: string): Promise<Map<string, string>> => {
  const m = new Map<string, string>();
  if (ids.length === 0) return m;
  const { data, error } = await sb.from('traces').select('piece_id, fait_le, avant, apres')
    .eq('table_name', 'appointments').eq('operation', 'modifie').in('piece_id', ids)
    .gte('fait_le', depuis).order('fait_le', { ascending: false }).limit(200);
  if (error) return m;
  for (const r of (data ?? []) as { piece_id: string; fait_le: string; avant?: { status?: string } | null; apres?: { status?: string } | null }[]) {
    if (m.has(r.piece_id)) continue;
    if (r.apres?.status === 'confirmé' && r.avant?.status !== 'confirmé') m.set(r.piece_id, r.fait_le);
  }
  return m;
};

type Fiche = {
  id: string; name?: string; prenomUsage?: string; phone?: string; civilite?: string; auMasculin?: boolean;
  /** Son compte Ma Couronne, et sa famille : le push d'une tête sans compte va à la payeuse (18 décembre 2026). */
  authUserId?: string | null; familyId?: string;
};

/* ══ LA SALLE D'ATTENTE — 2 octobre 2026 ═══════════════════════════════
   « Est-ce possible d'intercepter un message qui part vers chez un client ?
   D'arrêter l'envoi à cause de l'heure tardive ou autre raison, erreur… »
   (Yéman). Cette fonction ne s'adresse plus à la cliente : elle DÉPOSE son
   message dans le journal des envois, statut « en-attente », avec son heure
   de départ (dix minutes de salle, jamais pendant les heures calmes) et son
   colis. Le facteur `envois-partent`, réveillé chaque minute, le porte, sauf
   si une main l'a retenu depuis le Trône.

   SI LE FACTEUR SE TAIT depuis plus de cinq minutes, on envoie comme avant :
   mieux vaut un message parti sans salle qu'un message déposé que personne ne
   porterait.

   LE CALCUL EST RECOPIÉ de `src/shared/salle-des-envois.ts` ; le harnais
   `verifie-la-salle-des-envois` tient les deux ensemble. */
const DECALAGE_DU_SALON_H = 1;
type ReglesDeLaSalle = { salleMin: number; calmeDe: number; calmeA: number };
const REGLES_PAR_DEFAUT: ReglesDeLaSalle = { salleMin: 10, calmeDe: 20, calmeA: 8 };
const FACTEUR_VIVANT_MS = 5 * 60_000;
function reglesDepuis(cfg: { salleMin?: unknown; calmeDe?: unknown; calmeA?: unknown } | null | undefined): ReglesDeLaSalle {
  const n = (v: unknown, min: number, max: number, defaut: number): number => {
    const x = Number(v);
    return Number.isFinite(x) && x >= min && x <= max ? Math.round(x) : defaut;
  };
  return {
    salleMin: n(cfg?.salleMin, 1, 120, REGLES_PAR_DEFAUT.salleMin),
    calmeDe: n(cfg?.calmeDe, 0, 23, REGLES_PAR_DEFAUT.calmeDe),
    calmeA: n(cfg?.calmeA, 0, 23, REGLES_PAR_DEFAUT.calmeA),
  };
}
const heureDuSalon = (ms: number): number => {
  const d = new Date(ms + DECALAGE_DU_SALON_H * 3_600_000);
  return d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
};
function dansLesHeuresCalmes(ms: number, r: ReglesDeLaSalle): boolean {
  if (r.calmeDe === r.calmeA) return false;
  const h = heureDuSalon(ms);
  return r.calmeDe < r.calmeA ? (h >= r.calmeDe && h < r.calmeA) : (h >= r.calmeDe || h < r.calmeA);
}
function finDesHeuresCalmes(ms: number, r: ReglesDeLaSalle): number {
  const local = new Date(ms + DECALAGE_DU_SALON_H * 3_600_000);
  const fin = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), r.calmeA, 0, 0) - DECALAGE_DU_SALON_H * 3_600_000;
  return fin > ms ? fin : fin + 86_400_000;
}
function heureDeDepart(maintenantMs: number, r: ReglesDeLaSalle): { partA: number; calme: boolean } {
  const apresLaSalle = maintenantMs + r.salleMin * 60_000;
  if (!dansLesHeuresCalmes(apresLaSalle, r)) return { partA: apresLaSalle, calme: false };
  return { partA: finDesHeuresCalmes(apresLaSalle, r), calme: true };
}
const facteurVivant = (vuLe: string | undefined | null, maintenantMs: number): boolean => {
  const t = Date.parse(vuLe ?? '');
  return Number.isFinite(t) && maintenantMs - t <= FACTEUR_VIVANT_MS && t - maintenantMs <= FACTEUR_VIVANT_MS;
};
/* ── fin du calcul recopié ── */

/** Ce qu'une ligne déposée porte en plus de son identité : quand elle part,
    à qui (le prénom, pour l'écran de la salle) et de quoi l'envoyer. */
const depot = (maintenantMs: number, r: ReglesDeLaSalle, colis: Record<string, unknown>, prenom?: string): Record<string, unknown> => {
  const { partA, calme } = heureDeDepart(maintenantMs, r);
  return {
    deposeLe: new Date(maintenantMs).toISOString(), partA: new Date(partA).toISOString(),
    ...(calme ? { calme: true } : {}), ...(prenom ? { prenom } : {}), colis,
  };
};
/** Les verdicts qui ne verrouillent pas : un raté se retente, un message
    périmé (rendez-vous déplacé pendant l'attente) peut se redéposer. */
const SE_RETENTE = new Set(['échec', 'périmé']);
/* ══ UNE PAROLE « EN COURS » NE VERROUILLE PAS POUR TOUJOURS · relecture du
   9 octobre 2026 ══ La ligne `conf-<rdv>-whatsapp` naît « en cours » avec le
   rendez-vous que WhatsApp pose (`pose_si_libre`, 0125) : la confirmation
   part dans la conversation, et la ligne passe à « envoyé » ou « échec ».
   Si le tour s'arrête entre les deux (Meta qui pend, une base qui hoquette),
   elle resterait « en cours », et la cliente sans rien. Passé dix minutes
   (un tour de l'automate en dure quelques secondes), elle se retente : le
   modèle prend le relais. Une heure illisible ne verrouille pas non plus. */
const EN_COURS_PERIME_MS = 10 * 60 * 1000;
const enCoursPerime = (d: { statut?: string; quand?: string } | null | undefined, maintenantMs: number): boolean => {
  if ((d?.statut ?? '') !== 'en cours') return false;
  const q = Date.parse(d?.quand ?? '');
  return !(Number.isFinite(q) && maintenantMs - q < EN_COURS_PERIME_MS);
};

/* ══ LE PRÉNOM COMPOSÉ — 7 novembre 2026 ══════════════════════════════════
   « Quand on leur écrit, on écrive toujours, dans leur rendez-vous et dans
   leur messagerie WhatsApp, tout le prénom composé » (Yéman) : le prénom
   d'usage de la fiche, sinon celui que le Trône devine du nom. Recopié de
   `src/shared/civilite.ts` entre ses repères ; verifie-le-prenom-d-usage
   et le banc des douze lunes tiennent la copie. */
/* ⟨prenom-d-usage⟩ */
/** LES PRÉNOMS QUI SE COMPOSENT (liste du 7 novembre 2026) : en tête d'un nom
    de trois mots ou plus sans NOM en capitales, ils prennent le mot suivant. */
const PRENOMS_QUI_SE_COMPOSENT: readonly string[] = ['Marie', 'Anne', 'Jean', 'Paul', 'Pierre', 'Louis'];
/** Les particules d'un nom de famille : « de », « da », « d'Agbo »… */
const PARTICULE_DU_NOM = /^(?:de|da|do|dos|das|du|des|di|del|della|van|von|le|la|d['’]\S*)$/i;
/** Un mot tout en capitales : au moins deux lettres, accents compris, l'apostrophe et le trait d'union admis. */
const motEnCapitales = (m: string): boolean => /^[\p{Lu}'’-]+$/u.test(m) && (m.match(/\p{Lu}/gu) ?? []).length >= 2;
/** La capitale d'un second prénom écrit en minuscules ; rien d'autre ne bouge. */
const capitaleDuSecond = (m: string): string => (/^\p{Ll}/u.test(m) ? `${m.charAt(0).toUpperCase()}${m.slice(1)}` : m);

/** LE PRÉNOM QUE LE TRÔNE DEVINE d'un nom complet (les règles 2 à 5). Le
    trait d'union se recolle dans le prénom, jamais vers un NOM en capitales
    (« Awa - KOSSI » reste deux mots). */
const prenomDevine = (nom: unknown): string => {
  const mots = String(nom ?? '').trim().replace(/\s+/g, ' ')
    .replace(/(\S+) ?- ?(?=(\S+))/g, (tout: string, g: string, d: string) => (motEnCapitales(g) || motEnCapitales(d) ? tout : `${g}-`))
    .split(' ').filter(Boolean);
  if (mots.length === 0) return '';
  const nomDeFamille = mots.findIndex((m, i) => i > 0 && motEnCapitales(m));
  if (nomDeFamille > 0) {
    const fin = mots.findIndex((m, i) => i > 0 && (i >= nomDeFamille || !/^\p{L}/u.test(m)));
    const prenoms = mots.slice(0, fin);
    while (prenoms.length > 1 && PARTICULE_DU_NOM.test(prenoms[prenoms.length - 1])) prenoms.pop();
    return prenoms.map((m, i) => (i > 0 && !PARTICULE_DU_NOM.test(m) ? capitaleDuSecond(m) : m)).join(' ');
  }
  const premier = mots[0].toLowerCase();
  const second = mots[1] ?? '';
  if (mots.length >= 3 && PRENOMS_QUI_SE_COMPOSENT.some((p) => p.toLowerCase() === premier) && /^\p{L}/u.test(second) && !PARTICULE_DU_NOM.test(second)) {
    return `${mots[0]} ${capitaleDuSecond(second)}`;
  }
  return mots[0];
};

/** LE PRÉNOM D'USAGE d'une cliente : celui de sa fiche, sinon celui que le
    Trône devine de son nom. `repli` sert quand la fiche manque mais qu'un nom
    est connu ailleurs (le rendez-vous, la demande du site). */
const prenomDUsage = (c: { name?: unknown; prenomUsage?: unknown } | null | undefined, repli?: unknown): string => {
  const note = String(c?.prenomUsage ?? '').trim().replace(/\s+/g, ' ');
  return note || prenomDevine(c?.name ?? repli);
};
/* ⟨/prenom-d-usage⟩ */
/* ══ MADAME NAFFI — 2 octobre 2026 ═════════════════════════════════════
   La Maison écrit « Madame Naffi » : la civilité de la fiche, puis le prénom.
   Une fiche qui ne dit rien est une dame ; une fiche au masculin d'avant ce
   jour est « Monsieur ». Recopié de `src/shared/civilite.ts` (une fonction
   Edge ne lit rien du dépôt) ; `verifie-civilite` tient la copie. */
const appelDe = (d: { name?: unknown; prenomUsage?: unknown; civilite?: unknown; auMasculin?: unknown } | null | undefined, repli?: unknown): string => {
  const civ = d?.civilite === 'monsieur' || d?.civilite === 'mademoiselle' || d?.civilite === 'madame'
    ? d.civilite : d?.auMasculin === true ? 'monsieur' : '';
  /* Tout le prénom composé (7 novembre 2026) : « Mme Anne Marie », jamais « Mme Anne ». */
  const prenom = prenomDUsage(d, repli);
  /* La civilité inconnue ne se suppose plus (13 octobre 2026) : le prénom seul. */
  if (!civ) return prenom || 'Madame, Monsieur';
  /* Abrégée devant le prénom (28 octobre 2026) : « M. Jean-Luc », « Mme Shadé » ; seule, en entier. */
  if (prenom) return `${civ === 'monsieur' ? 'M.' : civ === 'mademoiselle' ? 'Mlle' : 'Mme'} ${prenom}`;
  return civ === 'monsieur' ? 'Monsieur' : civ === 'mademoiselle' ? 'Mademoiselle' : 'Madame';
};

/** Numéro béninois → format international sans « + » (exigé par Meta).
    Même règle que `rappels-j1` : 229… reste tel quel · 01XXXXXXXX se préfixe
    229 · XXXXXXXX (ancien plan) se préfixe 22901. Autre forme : on la laisse,
    mieux vaut un échec consigné qu'une correction muette. */
/* LE PARENT QUI A PRIS LE RENDEZ-VOUS — 27 octobre 2026 (« la personne qui a
   pris le RDV reçoit la confirmation et le rappel », Yéman). Une fiche à deux
   numéros (papa, maman) : le rendez-vous retient celui à prévenir. Copie
   conforme de `telDuRdv` (src/shared/numero-a-prevenir-pur.ts). */
const telDuRdv = (a: { numeroAPrevenir?: string }, fiche?: { phone?: string }): string =>
  (a.numeroAPrevenir ?? '').trim() || (fiche?.phone ?? '').trim();

const numeroIntl = (brut: string | undefined): string | null => {
  const d = (brut ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
};

/** « 8 h 30 », « 14 h » — l'heure telle qu'on la DIT, pas telle qu'on la tape.
    « 09:00 » est un horaire de train : on l'écrit pour une machine. La cliente
    lit « neuf heures » de toute façon, autant l'écrire ainsi — et c'est déjà
    la règle des rappels du Trône (`heureLisible`, shared/rappel.ts). Recopiée
    ici parce qu'une fonction Edge ne peut rien importer du dépôt.

    UNE HEURE ABSENTE N'EST PAS MINUIT : `Number('')` vaut zéro, et « 0 h »
    annoncé à une cliente est pire qu'un blanc, elle y croit. */
const heureLisible = (hhmm: string | undefined): string => {
  if (!/^\d{1,2}:\d{2}$/.test(hhmm ?? '')) return hhmm ?? '';
  const [h, m] = (hhmm as string).split(':');
  const minutes = Number(m);
  return Number.isFinite(minutes) && minutes > 0
    ? `${Number(h)} h ${String(minutes).padStart(2, '0')}`
    : `${Number(h)} h`;
};

/** « vendredi 28 août 2026 » — la date telle qu'on la dit, pas telle qu'on
    la code. L'ANNÉE SE DIT (9 octobre 2026) : toute date dite à une cliente
    la porte, un rendez-vous peut se prendre trois mois à l'avance. */
const jourEnClair = (iso: string): string => {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ,
    });
  } catch { return iso; }
};

/* ⟨cle-du-cron⟩ */
/** Deux clés sont-elles la même ? À TEMPS CONSTANT : `===` s'arrête au
    premier caractère qui diffère, et ce temps-là se mesure de l'extérieur,
    caractère après caractère. Une clé vide ne vaut jamais : un secret qui
    n'est pas posé n'ouvre rien. */
const memeCle = (a: string, b: string): boolean => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};

/** Une clé refusée se dit AU JOURNAL de la fonction, en longueurs seules
    (sb_secret ≈ 40 à 50 signes · legacy eyJ… ≈ 200 et plus · 0 = rien de
    posé de ce côté-là) : elles suffisent à situer la panne. Jamais dans la
    réponse : celui qui frappe sans la clé n'a pas à les lire. */
const noteLeRefus = (porte: string, attendue: string, recue: string): void => {
  console.error(`${porte} : clé refusée`, { attendueLg: attendue.length, recueLg: recue.length });
};
/* ⟨/cle-du-cron⟩ */

Deno.serve(async (req) => {
  /* ══ LA CLÉ SERVICE, NOUVELLE FAMILLE — 7 septembre 2026 ═══════════
     Depuis la rotation des clés (fuite du 2 août), le projet vit sur les
     clés « sb_… » : la legacy service_role (eyJ…) injectée par la
     plateforme ne prouve plus rien, et cette garde répondait 401 chaque
     soir, en silence. La Maison pose le secret de fonction CLE_SERVICE
     (la clé secrète sb_secret_…) ; la même valeur vit au Vault
     (« service_role_key »), c'est elle que `appelle_fonction_edge`
     envoie. Sans CLE_SERVICE posée, l'ancien monde continue tel quel. */
  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const urlBase = Deno.env.get('SUPABASE_URL') ?? '';

  /* Seul le cron (armé de la clé service) a le droit de réveiller l'envoi :
     cette fonction lit des téléphones et écrit au journal. */
  const cleRecue = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!service || !memeCle(cleRecue, service)) {
    /* Les longueurs vont AU JOURNAL, plus dans la réponse (17 novembre 2026). */
    noteLeRefus('confirmation-rdv', service, cleRecue);
    return new Response(JSON.stringify({ erreur: 'réservé au cron' }), { status: 401 });
  }

  const sb = createClient(urlBase, service);

  const aujourdhui = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const depuis = new Date(Date.now() - FENETRE_MS).toISOString();

  /* ── La voix de la Maison ────────────────────────────────────────── */
  const { data: docs } = await sb.from('documents').select('key, data')
    .in('key', ['mnd_house_identity', 'mnd_auto_config', 'mnd_facteur']);
  const nomMaison: string =
    (docs?.find((d) => d.key === 'mnd_house_identity')?.data?.nom ?? '').trim() || 'Maison MND';
  const cfg = (docs?.find((d) => d.key === 'mnd_auto_config')?.data ?? {}) as { itineraire?: string; salleMin?: unknown; calmeDe?: unknown; calmeA?: unknown };
  /* LA SALLE EST OUVERTE si le facteur a donné signe de vie dans les cinq minutes. */
  const regles = reglesDepuis(cfg);
  const salleOuverte = facteurVivant((docs?.find((d) => d.key === 'mnd_facteur')?.data as { vuLe?: string } | undefined)?.vuLe, Date.now());
  /* Ce qui va partir (5 novembre 2026) : les confirmations arrêtées d'avance et les modèles en pause. */
  const avanceDuDepot = await litLesArretsEtLesPauses(sb);
  /* LE PLAN APRÈS LA CONFIRMATION (1er décembre 2026) : à chaque sortie du
     passage, même quand il n'a plus rien à confirmer (la salle d'attente a
     porté la confirmation entre deux passages, le plan la suit). */
  const lesPlans = () => lesPlansApresLesConfirmations(sb, {
    maintenantMs: Date.now(), calme: dansLesHeuresCalmes(Date.now(), regles), avance: avanceDuDepot,
  });

  /* ── Les rendez-vous NEUFS, à venir, non annulés ─────────────────── */
  const { data: apptRows, error: errA } = await sb.from('appointments')
    .select('id, branch_id, data, updated_at')
    .gte('updated_at', depuis)
    .limit(500);
  if (errA) {
    return new Response(JSON.stringify({ erreur: errA.message }), { status: 500 });
  }

  const maintenant = Date.now();
  const candidats: Rdv[] = (apptRows ?? [])
    .map((r) => ({ ...(r.data as Rdv), id: r.id as string, branchId: (r.branch_id as string) ?? undefined }))
    /* NI LE PASSÉ NI L'ANNULÉ NI L'HONORÉ : « votre rendez-vous est confirmé »
       sur un rituel d'hier, ou déjà tenu, ferait douter de tout le reste. Le
       passé se juge À L'HEURE, pas au jour : un rendez-vous de 10 h confirmé
       à 16 h est un rendez-vous d'hier. */
    .filter((a) => a.date >= aujourdhui && estAConfirmer(a, maintenant))
    /* EN ATTENTE DE SON OUI (17 novembre 2026) : rien d'ici. Ferme, son
       `updated_at` a bougé avec son oui : ce balayage la reprend. */
    .filter((a) => !estEnAttente(a));

  /* POSÉ APRÈS SON HEURE : aucun message, jamais (voir `poseApresSonHeure`).
     PAS POSÉ RÉCEMMENT NON PLUS : une écriture en bloc ne réveille pas des
     rendez-vous d'octobre (voir `confirmationEstNeuve`, 21 septembre). */
  const poses = await posesSignees(sb, candidats.map((a) => a.id));
  /* LA CONFIRMATION DÉCOCHÉE — 28 octobre 2026 : au « + RDV », l'accueil
     peut dire « la Maison la prévient elle-même ». Rien ne part ; le rappel
     de la veille suit comme pour toutes. */
  /* DÉPLACÉ PAR ELLE, PUIS RECONFIRMÉ (10 décembre 2026) : sa confirmation
     se juge au passage à « confirmé » tracé par la base, jamais à l'heure de
     pose ni au raccourci du site (qui redirait une place ancienne). */
  const confirmes = await confirmesDepuis(sb, candidats.filter((a) => deplaceParElle(a)).map((a) => a.id), depuis);
  const rdvs = candidats.filter((a) => !a.sansConfirmation && !poseApresSonHeure(a, poses.get(a.id))
    && ((deplaceParElle(a)
      ? reconfirmeApresSonDeplacement(a, confirmes.get(a.id), maintenant, FENETRE_MS)
      : confirmationEstNeuve(a, poses.get(a.id), maintenant, FENETRE_MS))
      || deplaceParLEquipeRecemment(a, maintenant, FENETRE_MS)));

  if (rdvs.length === 0) {
    return new Response(JSON.stringify({ version: VERSION, vus: 0, ecartes: candidats.length, push: 0, whatsapp: 0, ...(await lesPlans()) }), {
      headers: { 'content-type': 'application/json' },
    });
  }

  /* ── CE QUI EST DÉJÀ PARTI — l'idempotence ───────────────────────
     On demande les identifiants exacts qu'on s'apprête à écrire : le cron
     peut se réveiller cent fois, une cliente ne reçoit qu'une confirmation. */
  const attendus = rdvs.flatMap((a) => [`conf-${cleDeLaConfirmation(a)}-push`, `conf-${cleDeLaConfirmation(a)}-whatsapp`]);
  /* ══ UN RATÉ SE RETENTE, UN ENVOI RÉUSSI JAMAIS — 11 septembre 2026 ══
     Le journal servait de verrou SANS REGARDER LE VERDICT : une tentative
     échouée bloquait le rappel pour toujours, exactement comme un envoi
     réussi. Vu le soir où les modèles étaient encore en revue — les trois
     clientes du lendemain seraient restées sans WhatsApp alors que
     l'approbation allait tomber dans la nuit. Une coupure réseau d'un soir
     aurait fait le même dégât, en silence.

     Seuls les verdicts DÉFINITIFS verrouillent : « envoyé » (c'est parti,
     le refaire écrirait deux fois à la même tête) et « sans-abonnement »
     (elle n'a pas l'appli, réessayer chaque heure ne la lui installera
     pas). Un « échec » laisse la porte ouverte : la confirmation ne vise qu'une
     fenêtre de deux heures, le rattrapage s'y éteint de lui-même. */
  const { data: dejaRows } = await sb.from('envois').select('id, data').in('id', attendus);
  const deja = new Set(
    (dejaRows ?? [])
      .filter((r) => !SE_RETENTE.has((r.data as { statut?: string } | null)?.statut ?? '') || retenuParOpale(r.data as { detail?: unknown } | null))
      .filter((r) => !enCoursPerime(r.data as { statut?: string; quand?: string } | null, Date.now()))
      .map((r) => r.id as string),
  );

  /* ══ UNE TÊTE NOMMÉE PAR LE MESSAGE DE SON FOYER EST CONFIRMÉE · 4 novembre 2026 ══
     La confirmation d'un foyer vit sous la ligne de sa première tête
     (`conf-<la plus tôt>-whatsapp`) et nomme les autres (`apptIds`). Une
     tête nommée par une ligne qui verrouille (déposée, partie, retenue par
     une main ou par Opale) ne reçoit rien de plus : sa ligne compte comme
     posée. Une lecture qui échoue tait ce passage-ci pour les têtes d'un
     foyer, le suivant les reprend (la fenêtre est de deux heures). */
  const foyersVus = [...new Set(rdvs.map((a) => a.foyerId).filter((f): f is string => !!f))];
  if (foyersVus.length > 0) {
    const { data: duFoyer, error: errFoyer } = await sb.from('envois').select('id, data').in('data->>foyerId', foyersVus).limit(500);
    const verrouille = (d: { statut?: string; quand?: string; detail?: unknown }): boolean =>
      (!SE_RETENTE.has(d.statut ?? '') || retenuParOpale(d)) && !enCoursPerime(d, Date.now());
    const couvertes = errFoyer
      ? new Set(rdvs.filter((a) => !!a.foyerId).map((a) => a.id))
      : tetesCouvertes(((duFoyer ?? []) as { data: { type?: string; canal?: string; apptId?: string; apptIds?: unknown; statut?: string; quand?: string; detail?: unknown } }[]).map((r) => r.data),
        { type: 'confirmation', canal: 'whatsapp', verrouille });
    for (const id of couvertes) deja.add(`conf-${id}-whatsapp`);
    /* LE PUSH DU FOYER AUSSI (18 décembre 2026) : la notification partie à la
       payeuse nomme chaque tête (`apptIds`, `foyerId`) ; une tête nommée ne
       reçoit pas la sienne au passage suivant. */
    const couvertesParLePush = errFoyer
      ? new Set<string>()
      : tetesCouvertes(((duFoyer ?? []) as { data: { type?: string; canal?: string; apptId?: string; apptIds?: unknown; statut?: string; quand?: string; detail?: unknown } }[]).map((r) => r.data),
        { type: 'confirmation', canal: 'push', verrouille });
    for (const id of couvertesParLePush) deja.add(`conf-${id}-push`);
  }

  const WA_TOKEN = Deno.env.get('WA_TOKEN');
  const WA_PHONE_ID = Deno.env.get('WA_PHONE_ID');
  /* Un modèle À PART de celui du rappel : Meta approuve chaque modèle pour un
     usage, et confirmer n'est pas rappeler. */
  const WA_TEMPLATE = Deno.env.get('WA_TEMPLATE_CONF') ?? 'confirmation_rdv';
  /* LA CONFIRMATION À LIENS — 3 novembre 2026 : la référence et deux
     boutons (« Déplacer ou annuler », « Ajouter à mon agenda ») dès que le
     modèle `confirmation_rdv_liens` est approuvé et son nom posé ici ; si
     Meta le refuse (#132xxx), l'ancien part, en direct comme en salle. */
  const WA_TEMPLATE_LIENS = (Deno.env.get('WA_TEMPLATE_CONF_LIENS') ?? '').trim();

  /* CE QUI RESTE À DIRE : un push pas encore verrouillé, ou un WhatsApp pas
     encore verrouillé quand les clés Meta sont posées. Un rendez-vous déjà
     confirmé sur tous ses canaux ne compte plus dans la rafale. */
  /* Une suggestion n'attend son WhatsApp que son modèle posé (15 novembre
     2026) : sans lui, elle ne compte pas dans la rafale à chaque passage. */
  const propositionPossible = !!(Deno.env.get('WA_TEMPLATE_PROPOSITION') ?? '').trim();
  /* Une suggestion À FROID (2 décembre 2026) attend toujours sa ligne : le
     retour qui part, ou « écarté » qui dit pourquoi rien ne part. */
  const aEnvoyer = rdvs.filter((a) => !deja.has(`conf-${cleDeLaConfirmation(a)}-push`)
    || (!!WA_TOKEN && !!WA_PHONE_ID && (!estSuggere(a) || propositionPossible || estUneSuggestionAFroid(a)) && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)));
  if (aEnvoyer.length === 0) {
    return new Response(JSON.stringify({ version: VERSION, vus: rdvs.length, dejaDits: rdvs.length, push: 0, whatsapp: 0, ...(await lesPlans()) }), {
      headers: { 'content-type': 'application/json' },
    });
  }

  /* LA RAFALE S'ARRÊTE ICI. Une prise de rendez-vous, c'est un ou deux
     messages par passage. Au-delà, quelque chose a écrit en bloc, et l'on
     préfère un silence visible au journal des fonctions à quarante messages
     inutiles chez les clientes. */
  if (aEnvoyer.length > RAFALE_MAX) {
    console.error(`confirmation-rdv: rafale écartée, ${aEnvoyer.length} rendez-vous d'un coup, rien n'est parti`);
    return new Response(
      JSON.stringify({ version: VERSION, rafaleEcartee: aEnvoyer.length, push: 0, whatsapp: 0, ...(await lesPlans()) }),
      { headers: { 'content-type': 'application/json' } },
    );
  }

  /* ── Les fiches, pour le prénom et le téléphone ──────────────────── */
  const { data: ficheRows } = await sb.from('clients')
    .select('id, data')
    .in('id', [...new Set(aEnvoyer.map((a) => a.clientId))]);
  const fiches = new Map<string, Fiche>(
    (ficheRows ?? []).map((r) => [r.id as string, { id: r.id as string, ...(r.data as Fiche) }]),
  );

  /* ══ LE FOYER, UN SEUL WHATSAPP · 4 novembre 2026 ══════════════════════
     Les têtes qui attendent encore leur WhatsApp, rangées par foyer (même
     `foyerId`, même jour, même numéro à prévenir). La plus tôt porte le
     message, au nom de toutes ; les autres n'en reçoivent pas d'autre. Une
     tête seule, ou sans foyer, part comme avant, avec sa civilité. Le push,
     lui, reste à chaque tête : il va à l'appli de chacune, pas à un numéro. */
  const foyersWa = foyersAPrevenir(aEnvoyer
    /* Une suggestion n'entre dans aucun foyer : elle reçoit sa proposition à elle. */
    .filter((a) => !estSuggere(a))
    .filter((a) => !!WA_TOKEN && !!WA_PHONE_ID && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`))
    .map((a) => ({ ...a, numero: numeroIntl(telDuRdv(a, fiches.get(a.clientId))) }))
    .filter((a) => !!a.numero));
  const foyerDuPorteur = new Map(foyersWa.filter((f) => f.tetes.length > 1).map((f) => [f.porteur.id, f]));
  /* Les autres têtes d'un foyer sont dites par le WhatsApp de la première :
     le leur compte comme posé, aucun ne part. */
  for (const f of foyersWa) for (const t of f.tetes.slice(1)) deja.add(`conf-${cleDeLaConfirmation(t)}-whatsapp`);
  const prenomDuFoyer = (t: Rdv): string => prenomDeLaTete(fiches.get(t.clientId)?.name ?? t.clientName, fiches.get(t.clientId)?.prenomUsage);

  /* ══ LE PUSH DU FOYER VA AU PARENT PAYEUR — 18 décembre 2026 ═══════════
     « Pourquoi la mère et ses deux filles reçoivent chacune un message pour
     le même RDV ? Juste le parent payeur reçoit un message de tous ses
     enfants » (Yéman). Le WhatsApp du foyer partait déjà UNE fois, au
     numéro de la mère ; mais la notification Ma Couronne partait À CHAQUE
     TÊTE, vers l'appli de chacune : deux enfants sans appli, deux lignes
     « personne à joindre », chacune sous la conversation d'une enfant.

     Une tête SANS COMPTE Ma Couronne dont la famille a une payeuse (une
     AUTRE fiche, `families.payerClientId`) reçoit sa notification sur
     l'appli de la payeuse ; les têtes d'un même foyer, le même jour, vers
     la même payeuse, n'en font qu'UNE, portée par la plus tôt, qui nomme
     chacune (« Le rendez-vous de Jade et Faith est retenu … »). La ligne du
     journal porte la payeuse (`clientId`) et les têtes nommées
     (`clientIds`, `apptIds`) : la conversation de la mère la montre, celles
     des enfants non. Une tête qui a son propre compte garde sa notification
     à elle. La porte d'Opale ne lit que les lignes WhatsApp (`dejaParti`) :
     un push qui nomme des têtes ne couvre aucun de leurs WhatsApp. */
  const famIds = [...new Set([...fiches.values()].map((f) => f.familyId).filter((x): x is string => !!x))];
  const { data: famRows } = famIds.length
    ? await sb.from('families').select('id, data').in('id', famIds)
    : { data: [] as { id: string; data: { payerClientId?: string } }[] };
  const payeuseDeLaFamille = new Map<string, string>(
    ((famRows ?? []) as { id: string; data?: { payerClientId?: string } }[])
      .filter((r) => !!r.data?.payerClientId).map((r) => [r.id, String(r.data!.payerClientId)]),
  );
  /** L'appli qui reçoit le push de cette tête : la sienne, sinon celle de la payeuse de sa famille. */
  const cibleDuPush = (a: Rdv): string => {
    const f = fiches.get(a.clientId);
    if (!f || f.authUserId) return a.clientId;
    const p = f.familyId ? payeuseDeLaFamille.get(f.familyId) : undefined;
    return p && p !== a.clientId ? p : a.clientId;
  };
  const ordreDuFoyer = (t: Rdv): string => `${t.date} ${/^\d{1,2}:\d{2}$/.test(t.time ?? '') ? t.time.padStart(5, '0') : '23:59'} ${t.id}`;
  const groupesPush = new Map<string, Rdv[]>();
  for (const a of aEnvoyer) {
    if (estSuggere(a) || deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) continue;
    const cible = cibleDuPush(a);
    if (cible === a.clientId) continue;
    const k = a.foyerId ? `${a.foyerId}|${a.date.slice(0, 10)}|${cible}` : `seule|${a.id}`;
    groupesPush.set(k, [...(groupesPush.get(k) ?? []), a]);
  }
  /** Le push redirigé, par rendez-vous porteur : la payeuse, et les têtes qu'il nomme. */
  const pushVersLaPayeuse = new Map<string, { cible: string; tetes: Rdv[] }>();
  for (const tetes of groupesPush.values()) {
    const triees = [...tetes].sort((x, y) => ordreDuFoyer(x).localeCompare(ordreDuFoyer(y)));
    pushVersLaPayeuse.set(triees[0].id, { cible: cibleDuPush(triees[0]), tetes: triees });
    /* Les autres têtes sont dites par le push de la première : le leur compte comme posé. */
    for (const t of triees.slice(1)) deja.add(`conf-${cleDeLaConfirmation(t)}-push`);
  }
  const nomsDuPush = (tetes: readonly Rdv[]): string => {
    const vues = new Set<string>();
    return prenomsDits(tetes.filter((t) => { if (vues.has(t.clientId)) return false; vues.add(t.clientId); return true; }).map(prenomDuFoyer));
  };
  /** « d’Awa », « de Jade » : l'élision devant une voyelle. */
  const deQui = (noms: string): string => (/^[aeiouyàâäéèêëîïôöùûüh]/i.test(noms) ? `d’${noms}` : `de ${noms}`);

  const aInserer: { id: string; branch_id: string | null; data: Record<string, unknown> }[] = [];
  /* ══ L'IDENTIFIANT META ET LE CODE SE GARDENT — 18 septembre 2026 ══════
     « Comment retrouver toutes les confirmations ? » (Yéman). Le journal
     écrivait « envoyé » dès que Meta acceptait, sans l'identifiant du
     message : l'accusé que le webhook reçoit ensuite (remis, lu, non remis)
     ne se rapprochait de rien. C'est la leçon des rappels du 11 septembre,
     appliquée ici. Le code d'erreur de Meta se garde aussi : c'est lui que
     le Trône traduit en motif lisible (`motifEnClair`, shared/envois). */
  const consigne = (canal: string, a: Rdv, statut: string, detail?: string, waMessageId?: string, codeMeta?: number, plus?: Record<string, unknown>) => {
    aInserer.push({
      id: `conf-${cleDeLaConfirmation(a)}-${canal}`,
      branch_id: a.branchId ?? null,
      data: {
        id: `conf-${cleDeLaConfirmation(a)}-${canal}`, branchId: a.branchId, type: 'confirmation', canal,
        apptId: a.id, clientId: a.clientId, dateRdv: a.date, heure: a.time,
        statut, ...(detail ? { detail: detail.slice(0, 300) } : {}),
        ...(waMessageId ? { waMessageId } : {}),
        ...(codeMeta ? { codeMeta } : {}),
        quand: new Date().toISOString(),
        /* Le WhatsApp d'un foyer dit chaque rendez-vous et chaque fiche qu'il nomme. */
        ...(canal === 'whatsapp' && foyerDuPorteur.has(a.id) ? champsDuFoyer(foyerDuPorteur.get(a.id)!) : {}),
        ...(plus ?? {}),
      },
    });
  };

  /* ══ LA CONFIRMATION PARAÎT DANS LE FIL — 18 septembre 2026 ═══════════
     Comme les rappels depuis le 11 : ouvrir la conversation d'une cliente
     dit tout ce qu'elle a reçu, y compris ce que le Trône a envoyé seul.
     Identifiant déduit de celui de Meta, pour que l'accusé du webhook
     retrouve sa ligne. */
  const auFil: { id: string; branch_id: string | null; data: Record<string, unknown> }[] = [];
  const consigneAuFil = (a: Rdv, numero: string, waId: string, texte: string, modele: string = WA_TEMPLATE) => {
    const id = `wa-${waId}`;
    auFil.push({
      id,
      branch_id: a.branchId ?? null,
      data: {
        id, waId, branchId: a.branchId, sens: 'sortant', numero, clientId: a.clientId,
        ...(foyerDuPorteur.has(a.id) ? { clientIds: champsDuFoyer(foyerDuPorteur.get(a.id)!).clientIds } : {}),
        texte, type: 'text', quand: new Date().toISOString(), etat: 'en-route',
        modele, parQui: 'Le Trône',
      },
    });
  };

  let nPush = 0, nWa = 0, nDeposes = 0, nJournal = 0, nPropositions = 0;
  let journalRefuse = '';

  /* LE RENDEZ-VOUS SUGGÉRÉ (15 novembre 2026) : la confirmation ne part
     qu'à ce qu'elle a pris ou dit oui ; une suggestion reçoit, plus bas, sa
     proposition (« Je confirme », « Un autre moment »). */
  for (const a of aEnvoyer.filter((x) => !estSuggere(x))) {
    const fiche = fiches.get(a.clientId);
    /* L'appel de sa fiche, pour son push ; celui du foyer, pour le WhatsApp
       qu'elle porte (« Jade et Faith »). */
    const appelDeLaTete = appelDe(fiche, a.clientName);
    const sonFoyer = foyerDuPorteur.get(a.id);
    const prenom = sonFoyer ? appelDuFoyer(sonFoyer, () => appelDeLaTete, prenomDuFoyer) : appelDeLaTete;
    const quand = `${jourEnClair(a.date)} à ${heureLisible(a.time)}`;
    /* ELLE A RÉSERVÉ ELLE-MÊME (Ma Couronne, et depuis le 9 octobre 2026
       WhatsApp, au toucher « Je confirme ») : sa confirmation part tout de
       suite, elle l'attend. Tout ce que la Maison pose passe par la salle. */
    const enSalle = salleOuverte && a.source !== 'couronne' && a.source !== 'whatsapp';
    const texteDuFil = `Bonjour ${prenom}, c'est confirmé : votre rendez-vous est retenu ${quand}. Nous vous attendons. Merci de nous prévenir en cas d'empêchement.`;
    /* CHEZ ELLE (8 décembre 2026, « Maison MND at your home ») : le push, au
       texte libre, dit « la Maison vient chez vous » et l'adresse au lieu de
       l'itinéraire. Le WhatsApp, lui, est un modèle approuvé chez Meta au
       texte fixe (« Nous vous attendons ») : il part tel quel. */
    const chezElle = estADomicile(a);
    const adresseChezElle = adresseDuDomicile(a);
    /* VERS LA PAYEUSE (18 décembre 2026) : le push d'une tête sans compte va
       à l'appli de la payeuse de sa famille, et parle d'elle(s) à la
       troisième personne ; sinon, à la tête elle-même, comme avant. */
    const versLaPayeuse = pushVersLaPayeuse.get(a.id);
    const cibleDuPushIci = versLaPayeuse?.cible ?? a.clientId;
    const teteDuPush = versLaPayeuse
      ? `Le rendez-vous ${deQui(nomsDuPush(versLaPayeuse.tetes))} est retenu ${quand}.`
      : `${appelDeLaTete}, votre rendez-vous est retenu ${quand}.`;
    const corpsDuPush = chezElle
      ? `${teteDuPush} La Maison vient chez vous${adresseChezElle ? ` (${adresseChezElle})` : ''}.`
      : `${teteDuPush} ${cfg.itineraire?.trim() ?? ''}`.trim();
    /* La ligne du journal porte la payeuse et les têtes nommées : la conversation de la mère la montre. */
    const champsDuPush: Record<string, unknown> = versLaPayeuse
      ? { clientId: versLaPayeuse.cible, clientIds: [...new Set(versLaPayeuse.tetes.map((t) => t.clientId))], apptIds: versLaPayeuse.tetes.map((t) => t.id), ...(a.foyerId ? { foyerId: a.foyerId } : {}) }
      : {};
    const reference = referenceDuRendezVous(a.id);
    const jeton = WA_TEMPLATE_LIENS && SECRET_DES_LIENS ? await jetonDuRendezVous(SECRET_DES_LIENS, a.id).catch(() => '') : '';
    const sansLiens = composantsDeLaConfirmation({ avecLiens: false, prenom, quand, reference, jeton });

    /* ① PUSH — gratuit, et il part DÈS AUJOURD'HUI, sans aucune clé Meta. */
    if (enSalle && !deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) {
      consigne('push', a, 'en-attente', undefined, undefined, undefined, {
        ...depot(Date.now(), regles, {
          genre: 'push', clientId: cibleDuPushIci, titre: `${nomMaison} · c'est confirmé`,
          corps: corpsDuPush, url: '/couronne/',
        }, versLaPayeuse ? nomsDuPush(versLaPayeuse.tetes) : appelDeLaTete),
        ...champsDuPush,
      });
      nDeposes++;
    } else if (!deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) {
      try {
        const r = await fetch(`${urlBase}/functions/v1/push-notify`, {
          method: 'POST',
          signal: AbortSignal.timeout(ENVOI_MAX_MS),
          headers: { 'content-type': 'application/json', authorization: `Bearer ${service}` },
          body: JSON.stringify({
            mode: 'to-client',
            clientId: cibleDuPushIci,
            title: `${nomMaison} · c'est confirmé`,
            body: corpsDuPush,
            url: '/couronne/',
          }),
        });
        const sent = ((await r.json().catch(() => ({}))) as { sent?: number }).sent ?? 0;
        consigne('push', a, sent > 0 ? 'envoyé' : 'sans-abonnement', undefined, undefined, undefined, champsDuPush);
        if (sent > 0) nPush++;
      } catch (e) {
        consigne('push', a, 'échec', String(e), undefined, undefined, champsDuPush);
      }
    }

    /* ② WHATSAPP — seulement si la Maison a posé ses clés Meta. Le modèle
       approuvé attend deux variables : {{1}} le prénom, {{2}} le moment
       (« vendredi 28 août à 14:00 »). Sans les clés, on passe sans bruit. */
    const tel = numeroIntl(telDuRdv(a, fiche));
    /* SANS NUMÉRO, ON LE DIT AU JOURNAL (18 septembre) : la Maison voit qu'une
       confirmation n'a pas pu partir, et peut appeler. « sans-numero »
       verrouille comme « sans-abonnement » : réessayer ne l'inventera pas. */
    if (WA_TOKEN && WA_PHONE_ID && !tel && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)) {
      consigne('whatsapp', a, 'sans-numero');
    }
    /* ARRÊTÉE D'AVANCE, OU SON MODÈLE EN PAUSE (5 novembre 2026, ce qui va
       partir) : consignée « écarté » (par qui l'a arrêtée) ou « périmé »
       (retenue par Opale). Le modèle à liens en pause : l'ancien part à sa
       place, au direct comme en salle (le facteur y prend le repli). */
    const dAvanceConf = WA_TOKEN && WA_PHONE_ID && tel && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)
      ? laPorteDAvance({
        id: `conf-${cleDeLaConfirmation(a)}-whatsapp`, type: 'confirmation', apptId: a.id,
        colis: { genre: 'whatsapp', modele: jeton ? WA_TEMPLATE_LIENS : WA_TEMPLATE, repli: jeton ? { modele: WA_TEMPLATE } : null },
      }, avanceDuDepot) : null;
    const liensEnPause = dAvanceConf?.verdict === 'repli';
    if (dAvanceConf && dAvanceConf.verdict !== 'repli') {
      const retenue = ligneRetenueDAvance(dAvanceConf, new Date().toISOString()) ?? {};
      consigne('whatsapp', a, String(retenue.statut), String(retenue.detail ?? ''), undefined, undefined, retenue);
    } else if (enSalle && WA_TOKEN && WA_PHONE_ID && tel && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)) {
      /* En salle, le colis emporte son repli : le facteur l'envoie si Meta
         refuse le modèle neuf. */
      consigne('whatsapp', a, 'en-attente', undefined, undefined, undefined, depot(Date.now(), regles, jeton ? {
        genre: 'whatsapp', numero: tel, modele: WA_TEMPLATE_LIENS, parQui: 'Le Trône',
        texteAuFil: texteDeLaConfirmation({ avecLiens: true, prenom, quand, reference }),
        composants: composantsDeLaConfirmation({ avecLiens: true, prenom, quand, reference, jeton }),
        repli: { modele: WA_TEMPLATE, composants: sansLiens, texteAuFil: texteDuFil },
      } : {
        genre: 'whatsapp', numero: tel, modele: WA_TEMPLATE, parQui: 'Le Trône', texteAuFil: texteDuFil,
        composants: sansLiens,
      }, prenom));
      nDeposes++;
    } else if (WA_TOKEN && WA_PHONE_ID && tel && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)) {
      try {
        /* Le modèle à liens d'abord quand il est posé ; un refus DU MODÈLE
           (#132xxx) fait partir l'ancien aussitôt, tout autre refus non. */
        let repliDuModele: number | undefined;
        for (const liens of jeton && !liensEnPause ? [true, false] : [false]) {
          const modele = liens ? WA_TEMPLATE_LIENS : WA_TEMPLATE;
          const plus = { modele, reference, ...(repliDuModele ? { repliDuModele } : {}) };
          const r = await fetch(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
            method: 'POST',
            signal: AbortSignal.timeout(ENVOI_MAX_MS),
            headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: tel,
              type: 'template',
              template: {
                name: modele,
                language: { code: 'fr' },
                components: liens ? composantsDeLaConfirmation({ avecLiens: true, prenom, quand, reference, jeton }) : sansLiens,
              },
            }),
          });
          const rep = await r.json().catch(() => ({})) as { messages?: { id?: string }[]; error?: { code?: number; message?: string } };
          const waId = String(rep?.messages?.[0]?.id ?? '');
          if (r.ok && waId) {
            consigne('whatsapp', a, 'envoyé', undefined, waId, undefined, plus);
            consigneAuFil(a, tel, waId, liens ? texteDeLaConfirmation({ avecLiens: true, prenom, quand, reference }) : texteDuFil, modele);
            nWa++;
          } else if (r.ok) {
            /* Accepté sans identifiant : on ne saura pas ce qu'il devient, et le
               journal le dit plutôt que de promettre un suivi. */
            consigne('whatsapp', a, 'envoyé', 'accepté sans identifiant Meta', undefined, undefined, plus);
            nWa++;
          } else if (liens && refusDuModele(rep?.error?.code)) {
            repliDuModele = Number(rep?.error?.code);
            continue;
          } else {
            consigne('whatsapp', a, 'échec', String(rep?.error?.message ?? `HTTP ${r.status}`), undefined,
              Number(rep?.error?.code) || undefined, plus);
          }
          break;
        }
      } catch (e) {
        consigne('whatsapp', a, 'échec', String(e));
      }
    }

    /* ── LE JOURNAL DE CE RENDEZ-VOUS, AUSSITÔT (10 octobre 2026) ──────
       `upsert` plutôt qu'`insert` : deux réveils simultanés du cron ne
       doivent pas faire échouer la course, seulement écrire la même ligne.
       SI LE JOURNAL REFUSE, ON S'ARRÊTE : un message parti sans trace
       repartirait au passage suivant, et les rendez-vous d'après aussi. */
    const lignes = aInserer.splice(0);
    if (lignes.length > 0) {
      const { error: errJ } = await sb.from('envois').upsert(lignes, { onConflict: 'id' });
      if (errJ) {
        journalRefuse = errJ.message;
        console.error('confirmation-rdv: journal refusé, envoi arrêté', errJ.message);
        break;
      }
      nJournal += lignes.length;
    }
    /* Le fil, s'il y a quelque chose à y mettre. Une erreur d'écriture ne fait
       pas tomber l'envoi : la confirmation est partie, c'est l'essentiel. */
    const auFilDuRdv = auFil.splice(0);
    if (auFilDuRdv.length > 0) {
      const { error } = await sb.from('messages_wa').upsert(auFilDuRdv, { onConflict: 'id' });
      if (error) console.error('confirmation-rdv: fil', error.message);
    }
  }

  /* ══ LA PROPOSITION DU RENDEZ-VOUS SUGGÉRÉ — 15 novembre 2026 ══════════
     « The way you make automatic appointments is not good » (Yéman, après
     Mme F., qui n'avait rien réservé et que tout appelait « votre
     rendez-vous »). Un rendez-vous posé « Suggéré par la Maison » par la
     seconde étape de « C'est réglé » reçoit, en fermant la fenêtre et UNE
     fois (la même ligne `conf-<rdv>-<canal>` qu'une confirmation, type
     « proposition »), la proposition : {{1}} l'appel, {{2}} le moment, {{3}}
     les gestes, et deux boutons (REPRISE_OK / REPRISE_AUTRE, lus par le
     webhook). SANS LE MODÈLE APPROUVÉ (secret WA_TEMPLATE_PROPOSITION), rien
     ne part sur WhatsApp et rien ne s'écrit : la relance trois jours avant
     la remplacera. Le push, gratuit, part à celle qui a l'appli. */
  const MODELE_PROPOSITION = (Deno.env.get('WA_TEMPLATE_PROPOSITION') ?? '').trim();
  /* ELLE A DIT STOP (1er décembre 2026, audit A9) : une proposition n'est pas
     un service. Les numéros en STOP lus une fois ; illisibles, aucune
     proposition à ce passage (rien n'est écrit, le suivant la reprend). */
  const numerosEnStop = journalRefuse ? null : aEnvoyer.some((x) => estSuggere(x)) ? await litLesNumerosEnStop(sb) : new Set<string>();
  const aProposer = journalRefuse || !numerosEnStop ? [] : aEnvoyer.filter((x) => estSuggere(x));
  let nomsDesGestes = new Map<string, string>();
  if (aProposer.length > 0) {
    const ids = [...new Set(aProposer.flatMap((a) => a.serviceIds ?? []))];
    if (ids.length > 0) {
      const { data: svc } = await sb.from('catalog_services').select('id, data').in('id', ids);
      /* Le nom court, puis ses mots en clair (25 novembre 2026) : « KLƆKLƆ™
         Essentiel (lavage doux) ». Le même que l'aperçu du Trône (SonProchainRituel). */
      nomsDesGestes = new Map(((svc ?? []) as { id: string; data: { name?: string; enClair?: string } }[])
        .map((r) => [r.id, nomEtEnClair(String(r.data?.name ?? '').split(' · ')[0], r.data?.enClair)]));
    }
  }
  /* ══ SUGGÉRER UN RENDEZ-VOUS — 2 décembre 2026 ═══════════════════════════
     Une suggestion À FROID (`suggereAFroid`, posée depuis la fiche ou
     Aujourd'hui, sans séance) reçoit le modèle du retour (secret
     WA_TEMPLATE_RETOUR) : {{2}} dit depuis quand, compté sur sa DERNIÈRE VENUE
     HONORÉE, lue ici une fois pour toutes celles du passage. JAMAIS le modèle
     d'après la séance (« merci pour votre visite »). Sans le secret (ou sans
     dernière venue lisible), rien sur WhatsApp : la ligne le dit, « écarté ».
     La lecture des venues échoue : ces suggestions attendent le passage
     suivant, rien n'est écrit pour elles. */
  const MODELE_RETOUR = (Deno.env.get(SECRET_DU_RETOUR) ?? '').trim();
  const aFroidDuPassage = aProposer.filter((x) => estUneSuggestionAFroid(x));
  let dernieresVenues: Map<string, string> | null = new Map();
  if (aFroidDuPassage.length > 0) {
    const { data: venues, error: errVenues } = await sb.from('appointments').select('data')
      .in('data->>clientId', [...new Set(aFroidDuPassage.map((x) => x.clientId))]).eq('data->>status', 'honoré').limit(5000);
    dernieresVenues = errVenues ? null : dernieresVenuesDe(((venues ?? []) as { data: Record<string, unknown> | null }[]).map((r) => r.data), aujourdhui);
  }
  for (const a of aProposer) {
    if (estUneSuggestionAFroid(a) && !dernieresVenues) continue;
    const choix = leModeleDeLaProposition(a, { rituel: MODELE_PROPOSITION, retour: MODELE_RETOUR, derniereVenue: dernieresVenues?.get(a.clientId) ?? null, aujourdhui });
    /* Le modèle qui part, ou '' : rien sur WhatsApp. */
    const modele = choix.part ? choix.modele : '';
    const fiche = fiches.get(a.clientId);
    const appel = appelDe(fiche, a.clientName);
    const quand = `${jourEnClair(a.date)} à ${heureLisible(a.time)}`;
    const noms = (a.serviceIds ?? []).map((id) => nomsDesGestes.get(id) ?? '').filter(Boolean);
    const gestes = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}` : noms[0] || 'votre rituel';
    const depuis = choix.part && choix.aFroid ? choix.depuis ?? '' : '';
    const texte = choix.aFroid ? texteDuRetour({ appel, depuis, quand, gestes }) : texteDeLaProposition({ appel, quand, gestes });
    const composants = choix.aFroid ? composantsDuRetour({ appel, depuis, quand, gestes, apptId: a.id }) : composantsDeLaProposition({ appel, quand, gestes, apptId: a.id });
    const enSalle = salleOuverte;
    const plus = { type: 'proposition', modele: modele || (choix.aFroid ? MODELE_DU_RETOUR : 'proposition_rituel'), ...(choix.aFroid ? { aFroid: true } : {}) };

    /* ⓪ ELLE A DIT STOP (1er décembre 2026, audit A9) : ni notification ni
       WhatsApp ; chaque canal encore ouvert s'écrit « écarté », la raison dite. */
    const silence = peutOnLuiEcrire({ type: 'proposition', canal: 'whatsapp', fiche: fiche ?? null, numero: telDuRdv(a, fiche), numerosEnStop: numerosEnStop ?? undefined });
    if (!silence.oui) {
      const tue = ligneEcarteeParLeSilence(silence, new Date().toISOString());
      if (!deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) consigne('push', a, String(tue.statut), String(tue.detail ?? ''), undefined, undefined, { ...tue, type: 'proposition' });
      if ((modele || choix.aFroid) && WA_TOKEN && WA_PHONE_ID && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)) consigne('whatsapp', a, String(tue.statut), String(tue.detail ?? ''), undefined, undefined, { ...plus, ...tue });
    }
    /* ⓪ bis À FROID SANS SON MODÈLE (2 décembre 2026) : rien sur WhatsApp, la
       ligne le dit (« écarté », jamais retentée) ; la notification part. */
    if (silence.oui && choix.aFroid && !choix.part && WA_TOKEN && WA_PHONE_ID && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)) {
      consigne('whatsapp', a, 'écarté', detailDuRetourTu(choix.pourquoi), undefined, undefined, { ...plus, ecartePar: 'la Maison', ecarteLe: new Date().toISOString() });
    }

    /* ① PUSH — à celle qui a l'appli : la proposition, jamais « c'est confirmé ». */
    const titrePush = `${nomMaison} · votre prochain rituel`;
    const corpsPush = `${appel}, nous vous proposons votre prochain rituel le ${quand}. Confirmez-le dans Ma Couronne.`;
    if (silence.oui && enSalle && !deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) {
      consigne('push', a, 'en-attente', undefined, undefined, undefined, { ...depot(Date.now(), regles, { genre: 'push', clientId: a.clientId, titre: titrePush, corps: corpsPush, url: '/couronne/' }, appel), type: 'proposition' });
      nDeposes++;
    } else if (silence.oui && !deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) {
      try {
        const r = await fetch(`${urlBase}/functions/v1/push-notify`, {
          method: 'POST',
          signal: AbortSignal.timeout(ENVOI_MAX_MS),
          headers: { 'content-type': 'application/json', authorization: `Bearer ${service}` },
          body: JSON.stringify({ mode: 'to-client', clientId: a.clientId, title: titrePush, body: corpsPush, url: '/couronne/' }),
        });
        const sent = ((await r.json().catch(() => ({}))) as { sent?: number }).sent ?? 0;
        consigne('push', a, sent > 0 ? 'envoyé' : 'sans-abonnement', undefined, undefined, undefined, { type: 'proposition' });
        if (sent > 0) nPush++;
      } catch (e) {
        consigne('push', a, 'échec', String(e), undefined, undefined, { type: 'proposition' });
      }
    }

    /* ② WHATSAPP — seulement son modèle approuvé et les clés Meta posées. */
    const telDeLaProposition = numeroIntl(telDuRdv(a, fiche));
    const tel = telDeLaProposition;
    if (silence.oui && modele && WA_TOKEN && WA_PHONE_ID && !deja.has(`conf-${cleDeLaConfirmation(a)}-whatsapp`)) {
      if (!tel) {
        consigne('whatsapp', a, 'sans-numero', undefined, undefined, undefined, plus);
      } else {
        const dAvance = laPorteDAvance({
          id: `conf-${cleDeLaConfirmation(a)}-whatsapp`, type: 'proposition', apptId: a.id,
          colis: { genre: 'whatsapp', modele: modele, repli: null },
        }, avanceDuDepot);
        if (dAvance && dAvance.verdict !== 'repli') {
          const retenue = ligneRetenueDAvance(dAvance, new Date().toISOString()) ?? {};
          consigne('whatsapp', a, String(retenue.statut), String(retenue.detail ?? ''), undefined, undefined, { ...plus, ...retenue });
        } else if (enSalle) {
          consigne('whatsapp', a, 'en-attente', undefined, undefined, undefined, {
            ...depot(Date.now(), regles, { genre: 'whatsapp', numero: tel, modele: modele, parQui: 'Le Trône', texteAuFil: texte, composants }, appel),
            ...plus,
          });
          nDeposes++;
          nPropositions++;
        } else if (!enSalle) {
          try {
            const r = await fetch(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
              method: 'POST',
              signal: AbortSignal.timeout(ENVOI_MAX_MS),
              headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
              body: JSON.stringify({
                messaging_product: 'whatsapp', to: tel, type: 'template',
                template: { name: modele, language: { code: 'fr' }, components: composants },
              }),
            });
            const rep = await r.json().catch(() => ({})) as { messages?: { id?: string }[]; error?: { code?: number; message?: string } };
            const waId = String(rep?.messages?.[0]?.id ?? '');
            if (r.ok) {
              consigne('whatsapp', a, 'envoyé', waId ? undefined : 'accepté sans identifiant Meta', waId || undefined, undefined, plus);
              if (waId) consigneAuFil(a, tel, waId, texte, modele);
              nWa++;
              nPropositions++;
            } else {
              consigne('whatsapp', a, 'échec', String(rep?.error?.message ?? `HTTP ${r.status}`), undefined, Number(rep?.error?.code) || undefined, plus);
            }
          } catch (e) {
            consigne('whatsapp', a, 'échec', String(e), undefined, undefined, plus);
          }
        }
      }
    }

    const lignes = aInserer.splice(0);
    if (lignes.length > 0) {
      const { error: errJ } = await sb.from('envois').upsert(lignes, { onConflict: 'id' });
      if (errJ) {
        journalRefuse = errJ.message;
        console.error('confirmation-rdv: journal refusé, proposition arrêtée', errJ.message);
        break;
      }
      nJournal += lignes.length;
    }
    const auFilDuRdv = auFil.splice(0);
    if (auFilDuRdv.length > 0) {
      const { error } = await sb.from('messages_wa').upsert(auFilDuRdv, { onConflict: 'id' });
      if (error) console.error('confirmation-rdv: fil', error.message);
    }
  }

  /* Le plan suit les confirmations de ce passage (et des précédents) ; pas
     quand le journal vient de refuser une écriture. */
  const plansDuPassage = journalRefuse ? {} : await lesPlans();
  return new Response(
    JSON.stringify({ version: VERSION, ...plansDuPassage, vus: rdvs.length, ecartes: candidats.length - rdvs.length, salle: salleOuverte, deposes: nDeposes, push: nPush, whatsapp: nWa, journal: nJournal, propositions: nPropositions, ...(MODELE_PROPOSITION ? { modeleProposition: MODELE_PROPOSITION } : {}), ...(MODELE_RETOUR ? { modeleRetour: MODELE_RETOUR } : {}), ...(journalRefuse ? { journalRefuse } : {}), modele: WA_TEMPLATE, ...(WA_TEMPLATE_LIENS ? { modeleLiens: WA_TEMPLATE_LIENS } : {}) }),
    { status: journalRefuse ? 500 : 200, headers: { 'content-type': 'application/json' } },
  );
});
