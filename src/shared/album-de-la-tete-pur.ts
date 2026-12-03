/* ══ L'ALBUM DE LA TÊTE, AVANT ET APRÈS — 3 décembre 2026 (audit du Trône B13) ══

   Le constat de l'audit : le Trône ne gardait qu'UNE photo par fiche, rangée
   dans la fiche elle-même (shared/photo) ; l'avant / après du site était vide
   (revelateur/communaute) ; les photos du diagnostic s'effacent à 90 jours.
   La proposition validée par Yéman (« construis ») : deux photos prises en
   terminant la séance, rangées dans un espace de fichiers, qui ne sortent
   que si le droit à l'image est signé, et qui nourrissent la fiche, les
   consultations, le site et l'Atelier des contenus.

   CE FICHIER EST LE JUGE, ET IL EST PUR. Il dit, pour une paire de photos et
   la fiche de sa tête, au jour du salon :
     · où elle peut paraître : le Trône toujours (la fiche, la consultation,
       l'équipe) ; le site seulement avec un droit « vitrine » valable ET le
       choix de la direction fait sous cette signature ; l'Atelier des
       contenus seulement avec un droit « réseaux » valable ;
     · combien de temps elle se garde : tant que son droit vaut, si elle a
       signé ; douze mois après la séance sinon ; et jamais moins de trente
       jours après la fin d'un droit (retrait, terme) ;
     · comment la file d'un poste hors ligne réessaie.

   LA BASE A SON JUMEAU (0275, `album_droit`, `album_sur_le_site`) : le site
   lit en direct, et c'est la base qui juge, pas le navigateur du visiteur.
   Le banc `verifie-l-album-de-la-tete` rejoue les mêmes cas des deux côtés.

   PLUS STRICT QUE LE JUGE DE LA FICHE, JAMAIS MOINS. `accordePour`
   (shared/droit-image) ne regarde pas le terme, et `aAccorde` lit encore les
   deux dates posées à la main avant le 6 septembre : ici, seul un document
   signé, entier, non retiré et dans son terme fait sortir une photo. */

import type { AccordImage, CleUsage } from './droit-image';

export const COMPARTIMENT_DE_L_ALBUM = 'album';
export const TABLE_DE_L_ALBUM = 'album_de_la_tete';
/** La photo se réduit sur le poste avant de partir : 1 600 px de grand côté,
    en JPEG, comme la photo « entre deux séances ». Assez pour un avant /
    après plein écran, dix fois moins lourd qu'une photo de téléphone. */
export const COTE_MAX_DE_L_ALBUM = 1600;
export const QUALITE_DE_L_ALBUM = 0.82;
/** Le compartiment refuse au-delà (0275) ; le poste réduit encore avant. */
export const OCTETS_MAX_DE_L_ALBUM = 4_000_000;
/** Une adresse de lecture vit dix minutes, au Trône comme sur le site. */
export const DUREE_DE_L_ADRESSE_S = 600;
/** SANS DROIT À L'IMAGE, la photo reste au Trône douze mois après la séance,
    puis s'efface (choix par défaut, à valider par Yéman). Assez pour suivre
    une année de soins et répondre à une contestation ; pas une archive de
    visages sans signature. */
export const MOIS_DE_GARDE_SANS_ACCORD = 12;
/** Après un retrait ou un terme échu, jamais moins de trente jours : un
    retrait cliqué par erreur ne doit pas effacer des années de photos à la
    nuit suivante. La photo ne sort déjà plus du Trône pendant ce temps. */
export const JOURS_APRES_LA_FIN_DU_DROIT = 30;
/** Le terme des accords signés avant que le champ `mois` existe (droit-image). */
export const MOIS_D_UN_ACCORD_SANS_TERME = 24;
export const USAGE_DU_SITE: CleUsage = 'vitrine';
export const USAGE_DE_L_ATELIER: CleUsage = 'reseaux';
/** Les usages qui font d'une photo une photo consentie, gardée tant que le
    droit vaut. La simulation (envoi à un prestataire) n'en fait pas partie :
    elle ne dit rien de l'album. */
export const USAGES_DE_L_ALBUM: readonly CleUsage[] = ['vitrine', 'reseaux', 'couronne'];
/** Le site montre au plus six paires, les plus récemment choisies. */
export const PAIRES_AU_SITE_AU_PLUS = 6;

export type MomentDeLaPhoto = 'avant' | 'apres';
export const MOMENTS: readonly MomentDeLaPhoto[] = ['avant', 'apres'];
export const MOMENT_DIT: Record<MomentDeLaPhoto, string> = { avant: 'Avant', apres: 'Après' };

export type PhotoDeLAlbum = {
  /** `seances/<32 signes tirés au hasard>.jpg` : aucun identifiant, aucun nom. */
  chemin: string;
  /** L'instant de la prise, sur le poste (ISO). */
  prisLe: string;
  /** Le prénom du membre de l'équipe qui l'a prise. */
  par?: string;
  octets?: number;
  largeur?: number;
  hauteur?: number;
};

/** LE CHOIX DE LA DIRECTION pour le site. La légende se calcule depuis le
    catalogue (le geste et la durée), jamais tapée : aucun prénom ne peut y
    entrer. Le choix nomme les DEUX PHOTOS qu'elle a regardées : une photo
    reprise ensuite par l'équipe n'est pas celle qu'elle a choisie, et la
    paire quitte le site jusqu'à un nouveau choix. */
export type ChoixDuSite = { le: string; par?: string; geste: string; detail: string; avant: string; apres: string };

/** UNE PAIRE PAR SÉANCE, une ligne de `album_de_la_tete`. La fiche n'en
    porte rien : la paire la retrouve par `clientId`. */
export type PaireDeLAlbum = {
  id: string;
  branchId: string;
  clientId: string;
  rdvId: string;
  /** Le jour de la séance (le jour du rendez-vous, au salon). */
  jour: string;
  avant?: PhotoDeLAlbum;
  apres?: PhotoDeLAlbum;
  site?: ChoixDuSite;
};

/** Ce que le juge lit d'une fiche : sa naissance et son document signé. */
export type FicheDuDroit = { birthday?: unknown; accordImage?: Partial<AccordImage> | null | unknown };

export const idDeLaPaire = (rdvId: string): string => `alb-${rdvId}`;

/* ── LE CHEMIN D'UNE PHOTO ─────────────────────────────────────────────
   Tiré au hasard, sans identifiant ni date : une adresse signée qui sort sur
   le site ne dit rien de la cliente, de son rendez-vous ni de sa fiche. */
export const FORME_DU_CHEMIN = /^seances\/[a-z0-9]{24,64}\.jpg$/;
export const estUnCheminDeLAlbum = (c: unknown): c is string => typeof c === 'string' && FORME_DU_CHEMIN.test(c);
export function cheminDeLAlbum(alea: string): string {
  const a = String(alea ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (a.length < 24) throw new Error('Un chemin d’album veut au moins vingt-quatre signes tirés au hasard.');
  return `seances/${a.slice(0, 64)}.jpg`;
}

/* ── LES JOURS ─────────────────────────────────────────────────────────
   Le calcul des termes suit `expireLe` (shared/droit-image) : comme
   `new Date(an, mois - 1 + n, jour)`, un 31 qui tombe dans un mois court
   déborde sur le suivant. La base fait exactement la même chose (0275). */
const JOUR_ISO = /^(\d{4})-(\d{2})-(\d{2})/;
const lisLeJour = (v: unknown): { a: number; m: number; j: number } | null => {
  if (typeof v !== 'string') return null;
  const x = JOUR_ISO.exec(v);
  if (!x) return null;
  const a = Number(x[1]), m = Number(x[2]), j = Number(x[3]);
  /* Entre 1900 et 2999 : en deçà, `Date` lit « 26 » comme 1926 ; au-delà,
     l'écriture ISO change de forme. Un jour hors de ces bornes n'est pas lu. */
  if (a < 1900 || a > 2999 || m < 1 || m > 12 || j < 1 || j > 31) return null;
  return { a, m, j };
};
const iso = (d: Date): string => d.toISOString().slice(0, 10);
export const estUnJour = (v: unknown): boolean => lisLeJour(v) !== null;
/** Le jour plus `n` mois, à la manière de `Date` (débordement compris). */
export function jourPlusMois(jour: string, n: number): string | null {
  const d = lisLeJour(jour);
  if (!d) return null;
  return iso(new Date(Date.UTC(d.a, d.m - 1 + n, d.j)));
}
export function jourPlusJours(jour: string, n: number): string | null {
  const d = lisLeJour(jour);
  if (!d) return null;
  return iso(new Date(Date.UTC(d.a, d.m - 1, d.j + n)));
}

/** MINEURE AU JOUR DIT ? Lue comme `ageAu` (droit-image), sur les trois
    nombres du début ; une date sans année ne fait pas une mineure. */
const NAISSANCE = /^(\d{1,4})-(\d{1,2})-(\d{1,2})/;
export function estMineureAuJour(naissance: unknown, jour: string): boolean {
  if (typeof naissance !== 'string') return false;
  const n = NAISSANCE.exec(naissance);
  const d = lisLeJour(jour);
  if (!n || !d) return false;
  const a = Number(n[1]), m = Number(n[2]), j = Number(n[3]);
  if (!a) return false;
  let age = d.a - a;
  if (d.m < m || (d.m === m && d.j < j)) age -= 1;
  return age < 18;
}

/* ── LE DROIT À L'IMAGE, POUR L'ALBUM ──────────────────────────────── */
export type RaisonDuDroit =
  | 'aucun-document' | 'retire' | 'usage-absent' | 'sans-signature' | 'sans-nom'
  | 'mineure-sans-parent' | 'sans-date' | 'terme-illisible' | 'expire' | 'valable';

export const RAISON_DITE: Record<Exclude<RaisonDuDroit, 'valable'>, string> = {
  'aucun-document': 'aucun droit à l’image signé',
  retire: 'son droit à l’image est retiré',
  'usage-absent': 'cet usage n’est pas coché sur son droit à l’image',
  'sans-signature': 'le document n’est pas signé',
  'sans-nom': 'le document ne nomme personne',
  'mineure-sans-parent': 'elle est mineure : le parent doit être nommé',
  'sans-date': 'le document n’a pas de date',
  'terme-illisible': 'le terme du document est illisible',
  expire: 'son droit à l’image a expiré',
};

/** UNE VALEUR « VRAIE » au sens de JavaScript : c'est ainsi que la fiche lit
    un retrait (`!a.retireLe`). Le jumeau de la base dit la même chose. */
const vraie = (v: unknown): boolean => !!v;
/** UN NOM, C'EST AU MOINS UNE LETTRE OU UN CHIFFRE. Des espaces ne nomment
    personne, quelle que soit leur sorte. */
const nomme = (v: unknown): boolean => typeof v === 'string' && /[\p{L}\p{N}]/u.test(v);

/** LE TERME DU DOCUMENT : le jour où il cesse. `null` si le terme est
    illisible (un `mois` qui n'est pas un nombre entier de 1 à 1 200), et
    c'est un refus : on ne devine pas un consentement. */
export function finDuDroit(a: Partial<AccordImage> | null | undefined): string | null {
  if (!a || typeof a !== 'object') return null;
  const at = lisLeJour(a.at);
  if (!at) return null;
  const mois = (a as { mois?: unknown }).mois;
  let n: number;
  if (mois === undefined || mois === null) n = MOIS_D_UN_ACCORD_SANS_TERME;
  else if (typeof mois === 'number' && Number.isInteger(mois) && mois >= 1 && mois <= 1200) n = mois;
  else return null;
  return iso(new Date(Date.UTC(at.a, at.m - 1 + n, at.j)));
}

/** LE JUGE : ce document permet-il CET usage, ce jour-là ? L'ordre des
    raisons est celui de la base : la première qui manque est celle qu'on dit. */
export function droitDeLaFiche(fiche: FicheDuDroit | null | undefined, usage: CleUsage, jour: string): { valable: boolean; raison: RaisonDuDroit; jusquAu?: string } {
  const non = (raison: RaisonDuDroit) => ({ valable: false, raison });
  const a = fiche?.accordImage as Record<string, unknown> | null | undefined;
  if (!a || typeof a !== 'object' || Array.isArray(a)) return non('aucun-document');
  if (vraie(a.retireLe)) return non('retire');
  if (!Array.isArray(a.usages) || !a.usages.includes(usage)) return non('usage-absent');
  if (typeof a.signature !== 'string' || a.signature.length < 64) return non('sans-signature');
  if (!nomme(a.signePar)) return non('sans-nom');
  if (estMineureAuJour(fiche?.birthday, jour) && !nomme(a.pourEnfant)) return non('mineure-sans-parent');
  if (!lisLeJour(a.at)) return non('sans-date');
  const fin = finDuDroit(a as Partial<AccordImage>);
  if (!fin) return non('terme-illisible');
  if (fin < jour) return non('expire');
  return { valable: true, raison: 'valable', jusquAu: fin };
}

/** Un droit qui couvre l'album (vitrine, réseaux ou Ma Couronne). */
export function droitDeLAlbum(fiche: FicheDuDroit | null | undefined, jour: string): { consentie: boolean; jusquAu?: string } {
  let jusquAu: string | undefined;
  for (const u of USAGES_DE_L_ALBUM) {
    const d = droitDeLaFiche(fiche, u, jour);
    if (d.valable && (!jusquAu || (d.jusquAu ?? '') > jusquAu)) jusquAu = d.jusquAu;
  }
  return jusquAu ? { consentie: true, jusquAu } : { consentie: false };
}

/* ── OÙ UNE PAIRE PEUT PARAÎTRE ────────────────────────────────────── */
export type RaisonDuSite = 'oui' | 'paire-incomplete' | 'pas-choisie' | 'photo-changee' | 'choix-avant-la-signature' | Exclude<RaisonDuDroit, 'valable'>;

export const paireComplete = (p: Partial<PaireDeLAlbum> | null | undefined): boolean =>
  !!p && estUnCheminDeLAlbum(p.avant?.chemin) && estUnCheminDeLAlbum(p.apres?.chemin);

/** SUR LE SITE ? Les deux photos, un droit « vitrine » valable, et le choix
    de la direction fait SOUS CETTE SIGNATURE : une cliente qui retire puis
    signe à nouveau ne revoit pas ses anciennes paires paraître d'elles-mêmes,
    il faut qu'on les choisisse encore. */
export function surLeSite(p: Partial<PaireDeLAlbum> | null | undefined, fiche: FicheDuDroit | null | undefined, jour: string): { oui: boolean; raison: RaisonDuSite } {
  if (!paireComplete(p)) return { oui: false, raison: 'paire-incomplete' };
  const d = droitDeLaFiche(fiche, USAGE_DU_SITE, jour);
  if (!d.valable) return { oui: false, raison: d.raison as Exclude<RaisonDuDroit, 'valable'> };
  const site = p?.site as Partial<ChoixDuSite> | undefined;
  if (!site || typeof site !== 'object' || !lisLeJour(site.le)) return { oui: false, raison: 'pas-choisie' };
  if (site.avant !== p!.avant!.chemin || site.apres !== p!.apres!.chemin) return { oui: false, raison: 'photo-changee' };
  const at = String((fiche?.accordImage as { at?: unknown }).at).slice(0, 10);
  if (String(site.le).slice(0, 10) < at) return { oui: false, raison: 'choix-avant-la-signature' };
  return { oui: true, raison: 'oui' };
}

/** Le choix tel qu'il s'écrit : l'instant, la main, la légende, et les deux
    photos regardées. */
export function choixDuSite(p: PaireDeLAlbum, legende: { geste: string; detail: string }, le: string, par?: string): ChoixDuSite {
  return { le, ...(par ? { par } : {}), geste: legende.geste, detail: legende.detail, avant: p.avant?.chemin ?? '', apres: p.apres?.chemin ?? '' };
}

/** La direction peut-elle la choisir pour le site, ce jour-là ? */
export function peutEtreChoisiePourLeSite(p: Partial<PaireDeLAlbum> | null | undefined, fiche: FicheDuDroit | null | undefined, jour: string): boolean {
  return paireComplete(p) && droitDeLaFiche(fiche, USAGE_DU_SITE, jour).valable;
}

/** À L'ATELIER DES CONTENUS ? Ce qu'il fabrique part sur les réseaux : il ne
    voit que les paires dont le droit « réseaux » vaut, au moins une photo. */
export function aLAtelier(p: Partial<PaireDeLAlbum> | null | undefined, fiche: FicheDuDroit | null | undefined, jour: string): { oui: boolean; raison: RaisonDuSite } {
  if (!p || !(estUnCheminDeLAlbum(p.avant?.chemin) || estUnCheminDeLAlbum(p.apres?.chemin))) return { oui: false, raison: 'paire-incomplete' };
  const d = droitDeLaFiche(fiche, USAGE_DE_L_ATELIER, jour);
  return d.valable ? { oui: true, raison: 'oui' } : { oui: false, raison: d.raison as Exclude<RaisonDuDroit, 'valable'> };
}

/* ── COMBIEN DE TEMPS ELLE SE GARDE ────────────────────────────────── */
export type Garde = { jusquAu: string | null; raison: 'consentie' | 'sans-accord' | 'apres-le-droit' | 'jour-illisible' };

/** LA GARDE D'UNE PAIRE.
    · Consentie (un droit de l'album valable) : tant que le droit vaut.
    · Sans accord : douze mois après la séance.
    · Après un droit retiré ou échu : douze mois après la séance, et jamais
      moins de trente jours après la fin du droit.
    · Une séance sans date lisible ne s'efface jamais toute seule. */
export function gardeDeLaPaire(p: Pick<PaireDeLAlbum, 'jour'> | null | undefined, fiche: FicheDuDroit | null | undefined, jour: string): Garde {
  const base = p ? jourPlusMois(p.jour, MOIS_DE_GARDE_SANS_ACCORD) : null;
  if (!base) return { jusquAu: null, raison: 'jour-illisible' };
  if (droitDeLAlbum(fiche, jour).consentie) return { jusquAu: null, raison: 'consentie' };
  const a = fiche?.accordImage as Record<string, unknown> | null | undefined;
  let fin: string | null = null;
  if (a && typeof a === 'object' && !Array.isArray(a)) {
    if (vraie(a.retireLe)) fin = lisLeJour(a.retireLe) ? String(a.retireLe).slice(0, 10) : jour;
    else {
      const f = finDuDroit(a as Partial<AccordImage>);
      if (f && f < jour) fin = f;
    }
  }
  if (!fin) return { jusquAu: base, raison: 'sans-accord' };
  const apres = jourPlusJours(fin, JOURS_APRES_LA_FIN_DU_DROIT) ?? base;
  return { jusquAu: apres > base ? apres : base, raison: 'apres-le-droit' };
}

/** À EFFACER CE JOUR-LÀ ? Seulement passé sa garde, jamais sans date. */
export const aEffacer = (p: Pick<PaireDeLAlbum, 'jour'> | null | undefined, fiche: FicheDuDroit | null | undefined, jour: string): boolean => {
  const g = gardeDeLaPaire(p, fiche, jour);
  return g.jusquAu !== null && g.jusquAu < jour;
};

/* ── LES GESTES SUR UNE PAIRE ──────────────────────────────────────── */
/** Poser une photo : la paire naît si besoin ; l'ancienne photo du même
    moment est rendue, pour être retirée du compartiment. */
export function paireAvecLaPhoto(
  p: PaireDeLAlbum | undefined,
  base: Pick<PaireDeLAlbum, 'branchId' | 'clientId' | 'rdvId' | 'jour'>,
  moment: MomentDeLaPhoto,
  photo: PhotoDeLAlbum,
): { paire: PaireDeLAlbum; ancien?: string } {
  const depart: PaireDeLAlbum = p ?? { id: idDeLaPaire(base.rdvId), branchId: base.branchId, clientId: base.clientId, rdvId: base.rdvId, jour: base.jour };
  const ancien = depart[moment]?.chemin;
  return { paire: { ...depart, [moment]: photo }, ...(ancien && ancien !== photo.chemin ? { ancien } : {}) };
}

/** Retirer une photo : la paire n'est plus entière, elle quitte le site. */
export function paireSansLaPhoto(p: PaireDeLAlbum, moment: MomentDeLaPhoto): { paire: PaireDeLAlbum; ancien?: string } {
  const ancien = p[moment]?.chemin;
  const reste: PaireDeLAlbum = { ...p };
  delete reste[moment];
  delete reste.site;
  return { paire: reste, ...(ancien ? { ancien } : {}) };
}

/* ── LA LÉGENDE DU SITE : le geste et la durée, jamais le prénom ───── */
export function dureeDite(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}
export function legendeDuSite(soins: readonly { nom: string; minutes?: number }[]): { geste: string; detail: string } {
  const noms = [...new Set(soins.map((s) => String(s.nom ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean))];
  const geste = (noms.join(' · ') || 'Un soin de la Maison').slice(0, 120);
  const minutes = soins.reduce((t, s) => t + (Number.isFinite(s.minutes) && (s.minutes ?? 0) > 0 ? (s.minutes as number) : 0), 0);
  return { geste, detail: minutes > 0 ? `Une séance de ${dureeDite(minutes)}` : 'Une séance' };
}

/* ── LA FILE D'UN POSTE HORS LIGNE ─────────────────────────────────── */
export type EnvoiEnAttente = {
  id: string;
  chemin: string;
  moment: MomentDeLaPhoto;
  rdvId: string;
  clientId: string;
  branchId: string;
  jour: string;
  prisLe: string;
  par?: string;
  octets: number;
  largeur?: number;
  hauteur?: number;
  essais: number;
  /** Pas avant cet instant (ms). */
  prochainMs: number;
};

/** Trente secondes, puis le double à chaque échec, jamais plus d'une demi-heure. */
export const prochainEssaiMs = (essais: number, maintenantMs: number): number =>
  maintenantMs + Math.min(30_000 * 2 ** Math.max(0, essais), 30 * 60_000);

/** Ce qui part maintenant : rien sans réseau, puis le plus ancien d'abord. */
export function aEnvoyerMaintenant(file: readonly EnvoiEnAttente[], maintenantMs: number, enLigne: boolean): EnvoiEnAttente[] {
  if (!enLigne) return [];
  return file.filter((e) => e.prochainMs <= maintenantMs).slice().sort((a, b) => a.prisLe.localeCompare(b.prisLe));
}

/* ── CE QUE LA FICHE EN DIT ────────────────────────────────────────── */
const jourDit = (j: string): string => j.slice(0, 10).split('-').reverse().join('/');

export function ditLaPlace(p: PaireDeLAlbum, fiche: FicheDuDroit | null | undefined, jour: string): string {
  const s = surLeSite(p, fiche, jour);
  if (s.oui) return 'Sur le site de la Maison, avec son droit à l’image.';
  if (s.raison === 'photo-changee') return 'Une photo a été reprise depuis le choix : elle a quitté le site, à choisir de nouveau.';
  if (peutEtreChoisiePourLeSite(p, fiche, jour)) return 'Son droit à l’image permet le site : la direction choisit.';
  const d = droitDeLaFiche(fiche, USAGE_DU_SITE, jour);
  if (!d.valable) return `Reste au Trône, pour l’équipe : ${RAISON_DITE[d.raison as Exclude<RaisonDuDroit, 'valable'>]}.`;
  return 'Reste au Trône, pour l’équipe : il manque une des deux photos.';
}

export function ditLaGarde(g: Garde): string {
  if (g.raison === 'consentie') return 'Gardée tant que son droit à l’image vaut.';
  if (g.raison === 'jour-illisible' || !g.jusquAu) return 'Gardée : sa date est illisible, rien ne s’efface seul.';
  return `Gardée au Trône jusqu’au ${jourDit(g.jusquAu)}, puis effacée.`;
}
