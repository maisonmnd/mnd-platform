/* ══ D'OÙ ELLES VIENNENT — 1er décembre 2026 ══════════════════════════════
   Audit du Trône, point B5 (« savoir d'où viennent les nouvelles clientes »,
   validé par Yéman). La question « Comment nous avez-vous connus ? » se pose
   au comptoir depuis le 2 novembre 2026, et rien ne comptait les réponses ;
   un code d'offre ne se comptait que s'il était parti dans un envoi ; les
   QR codes ne disaient pas d'où venait la personne qui les scannait.

   Ce module dit, sans rien lire ni écrire :
     · LA MARQUE DE SOURCE d'un QR code (`?campagne=qr-<code>-<lieu>`), le
       paramètre que le site lit déjà (`revelateur/mesure.ts`, `campagne()`)
       et que Ma Couronne garde désormais à l'inscription ;
     · LA PORTE par laquelle une fiche est née (le comptoir, le site, Ma
       Couronne, WhatsApp, une consultation en ligne) : là où la question
       n'a pas été posée ;
     · LA CARTE DES CANAUX d'un mois : par réponse, les fiches nées
       (`nouvellesParCanal`, enfin lu), les premières venues, leurs rituels et
       les francs encaissés dans les 90 jours qui suivent la première venue ;
       « non renseigné » à part, pour que le manque se voie ;
     · LES LIENS ET LES QR du mois : ce que les marques ont amené ;
     · POURQUOI UNE OFFRE À PLACES NE S'EST PAS POSÉE : PLACES15 court depuis
       le 5 novembre 2026 et aucun rendez-vous ne porte son code ; chaque
       rendez-vous qui aurait pu la prendre dit sa raison ;
     · LES REMISES SANS CODE : ce que la main a retiré, que nul code ne compte.

   Les francs ne se calculent pas ici : l'écran donne le registre des
   encaissements (`shared/receipts.ts`, la porte unique de ce qui est ENTRÉ),
   déjà filtré à l'activité de la Maison. PUR, sans magasin :
   `node scripts/verifie-d-ou-elles-viennent.mjs --prouve`. */

import { CANAUX_DE_CONNAISSANCE, CONNUE_PAR_DIT, canalDeLaFiche, ficheQuiCompte, nouvellesParCanal, type CompteDesCanaux, type ConnuePar } from './connue-par-pur';
import { codeNormalise, estAPlaces, joursEntre, laVenueTombeBien, lHeureTombeBien, porteSurLeJourDeLaVenue, type OffreCodee } from './offres-pur';

/* ── LA MARQUE DE SOURCE ─────────────────────────────────────────────── */

/** Le paramètre d'adresse que le site lit déjà (après `utm_campaign`). */
export const PARAMETRE_DE_LA_MARQUE = 'campagne';
/** La clé de session où le site la garde le temps de la visite ; Ma Couronne,
    sur la même origine, la lit à la même place. */
export const CLE_DE_LA_MARQUE = 'mnd_campagne';
/** Ce que `demande-submit` garde d'une campagne (`texte(d.campagne, 80)`). */
export const MARQUE_MAX = 80;

/** Les QR codes qui mènent au site ou à Ma Couronne, ceux qui peuvent faire
    naître une cliente. Les autres (payer, le wifi, l'avis, le plan) ne
    s'adressent qu'à qui est déjà là. */
export type QrMarque = 'site' | 'couronne' | 'prochain-couronne';
export type LieuDuQr = 'affiche' | 'comptoir';
export const QR_DIT: Record<QrMarque, string> = { site: 'du site', couronne: 'de Ma Couronne', 'prochain-couronne': 'du prochain rituel' };
export const LIEU_DIT: Record<LieuDuQr, string> = { affiche: 'affiche imprimée', comptoir: 'écran du comptoir' };

/** Une marque tient en minuscules, chiffres, tirets et soulignés. */
export const marquePropre = (v: unknown): string =>
  String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MARQUE_MAX);

/** « qr-site-affiche » : le QR, puis où il a été scanné. */
export const marqueDuQr = (code: QrMarque, lieu: LieuDuQr): string => `qr-${code}-${lieu}`;

/** L'ADRESSE MARQUÉE : `?campagne=<marque>` posé (remplacé s'il y était), le
    reste intact, le fragment (`#/reserver`) en dernier. Une adresse
    illisible revient telle quelle : un carré sans marque vaut mieux qu'aucun
    carré. Les QR déjà imprimés, sans marque, mènent toujours au même endroit. */
export function avecLaMarque(adresse: string, marque: string): string {
  const m = marquePropre(marque);
  if (!adresse || !m) return adresse;
  try {
    const u = new URL(adresse);
    u.searchParams.set(PARAMETRE_DE_LA_MARQUE, m);
    return u.href;
  } catch {
    return adresse;
  }
}

/** La marque lue dans une adresse : `utm_campaign` d'abord, puis
    `campagne`, l'ordre du site. Rien : chaîne vide. */
export function marqueDeLAdresse(search: string): string {
  try {
    const q = new URLSearchParams(search);
    return marquePropre(q.get('utm_campaign') || q.get(PARAMETRE_DE_LA_MARQUE) || '');
  } catch {
    return '';
  }
}

/** LA MARQUE, DITE : « QR du site · affiche imprimée », ou la campagne telle
    quelle (« instagram-bio »). */
export function marqueDite(campagne: unknown): { genre: 'qr' | 'campagne'; dit: string } {
  const m = marquePropre(campagne);
  const r = /^qr-(site|couronne|prochain-couronne)-(affiche|comptoir)$/.exec(m);
  if (r) return { genre: 'qr', dit: `QR ${QR_DIT[r[1] as QrMarque]} · ${LIEU_DIT[r[2] as LieuDuQr]}` };
  if (m.startsWith('qr-')) return { genre: 'qr', dit: `QR ${m.slice(3)}` };
  return { genre: 'campagne', dit: m || 'sans marque' };
}

/* ── LA PORTE DE NAISSANCE ───────────────────────────────────────────── */

export type PorteDeNaissance = 'comptoir' | 'site' | 'couronne' | 'whatsapp' | 'consultation';
export const PORTES_DE_NAISSANCE: readonly PorteDeNaissance[] = ['comptoir', 'site', 'couronne', 'whatsapp', 'consultation'];
export const PORTE_DITE: Record<PorteDeNaissance, string> = {
  comptoir: 'au comptoir', site: 'sur le site', couronne: 'sur Ma Couronne', whatsapp: 'sur WhatsApp', consultation: 'par une consultation en ligne',
};

/** PAR OÙ LA FICHE EST NÉE. `source` quand elle le dit (le site, WhatsApp,
    une consultation) ; le segment « Ma Couronne » pour une fiche née d'une
    inscription ; `prospect-…` sans source pour la file des consultations en
    ligne (`useReconcileClients`) ; sinon, le comptoir (« maison », le
    formulaire de la fiche, la cliente de passage). */
export function porteDeNaissance(f: { id: string; source?: string | null; segments?: readonly string[] | null }): PorteDeNaissance {
  if (f.source === 'site') return 'site';
  if (f.source === 'whatsapp') return 'whatsapp';
  if (f.source === 'consultation') return 'consultation';
  if ((f.segments ?? []).includes('Ma Couronne')) return 'couronne';
  if (String(f.id ?? '').startsWith('prospect-')) return 'consultation';
  return 'comptoir';
}

/* ── LA CARTE DES CANAUX ─────────────────────────────────────────────── */

/** Les francs se comptent sur les 90 jours qui suivent la première venue. */
export const JOURS_APRES_LA_PREMIERE_VENUE = 90;
/** L'acompte de la première venue se verse avant elle : la fenêtre s'ouvre
    jusqu'à 60 jours plus tôt, jamais avant la naissance de sa fiche. */
export const JOURS_AVANT_LA_PREMIERE_VENUE = 60;

export type FicheDeLaCarte = {
  id: string; since?: string | null; connuePar?: string | null; archived?: boolean | null; essai?: boolean | null;
  segments?: readonly string[] | null; parraineePar?: string | null; source?: string | null; campagne?: string | null;
};
export type RdvDeLaCarte = { clientId?: string | null; date?: string | null; status?: string | null };
/** Une ligne du registre des encaissements, déjà réduite à l'activité. */
export type EncaissementDeLaCarte = { clientId?: string | null; date?: string | null; amountXof?: number | null };

export type CanalDeLaCarte = ConnuePar | 'non-dit';
export type CompteDUneLigne = {
  /** Fiches nées ce mois (`nouvellesParCanal`). */
  fichesNees: number;
  /** Venues pour la première fois ce mois (premier rituel honoré). */
  premieres: number;
  /** Dont rangées par le code d'une marraine, sans réponse. */
  parCode: number;
  /** Rituels honorés dans les 90 jours qui suivent la première venue. */
  venues: number;
  /** Encaissé dans la même fenêtre (l'acompte d'avant compris). */
  encaisseXof: number;
  /** Fenêtres de 90 jours encore ouvertes : le compte peut encore monter. */
  ouvertes: number;
};
export type LigneDeLaCarte = CompteDUneLigne & { canal: CanalDeLaCarte; dit: string };
export type ARenseigner = { id: string; porte: PorteDeNaissance; premiereVenue?: string; marque?: string };
export type CarteDesCanaux = {
  mois: string;
  /** Les canaux dans l'ordre de la question, « non renseigné » en dernier. */
  lignes: LigneDeLaCarte[];
  total: CompteDUneLigne;
  /** Le compte du comptoir, tel quel. */
  comptoir: CompteDesCanaux;
  /** Les fiches nées ce mois sans réponse : par où elles sont nées. */
  nonDit: { parPorte: Record<PorteDeNaissance, number>; avecMarque: number };
  /** Les fiches du mois (nées ou venues) sans réponse, à demander d'un toucher. */
  aRenseigner: ARenseigner[];
};

export const NON_DIT_DIT = 'Non renseigné';
const jourIso = (v: unknown): string => {
  const s = String(v ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
};
/** Un jour ISO décalé de n jours, lu à midi UTC : aucun fuseau ne le fait glisser. */
export const plusJours = (iso: string, n: number): string =>
  new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** LA PREMIÈRE VENUE DE CHAQUE CLIENTE : son premier rituel honoré. */
export function premieresVenues(rdvs: readonly RdvDeLaCarte[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rdvs) {
    if (r.status !== 'honoré' || !r.clientId) continue;
    const d = jourIso(r.date);
    if (!d) continue;
    const p = m.get(r.clientId);
    if (!p || d < p) m.set(r.clientId, d);
  }
  return m;
}

const compteVide = (): CompteDUneLigne => ({ fichesNees: 0, premieres: 0, parCode: 0, venues: 0, encaisseXof: 0, ouvertes: 0 });

export function carteDesCanaux(o: {
  fiches: readonly FicheDeLaCarte[];
  rdvs: readonly RdvDeLaCarte[];
  encaissements: readonly EncaissementDeLaCarte[];
  /** « 2026-11 ». */
  mois: string;
  /** Le jour du salon (`momentDuSalon().jour`), jamais celui du poste. */
  aujourdhui: string;
}): CarteDesCanaux {
  const comptoir = nouvellesParCanal(o.fiches, o.mois);
  const premieres = premieresVenues(o.rdvs);
  const honores = new Map<string, string[]>();
  for (const r of o.rdvs) {
    if (r.status !== 'honoré' || !r.clientId) continue;
    const d = jourIso(r.date);
    if (!d) continue;
    const l = honores.get(r.clientId);
    if (l) l.push(d); else honores.set(r.clientId, [d]);
  }
  const verses = new Map<string, { jour: string; xof: number }[]>();
  for (const e of o.encaissements) {
    const d = jourIso(e.date);
    const xof = Math.round(Number(e.amountXof) || 0);
    if (!e.clientId || !d || xof <= 0) continue;
    const l = verses.get(e.clientId);
    if (l) l.push({ jour: d, xof }); else verses.set(e.clientId, [{ jour: d, xof }]);
  }

  const canaux: CanalDeLaCarte[] = [...CANAUX_DE_CONNAISSANCE, 'non-dit'];
  const lignes = new Map<CanalDeLaCarte, LigneDeLaCarte>(canaux.map((k) => [k, {
    ...compteVide(), canal: k, dit: k === 'non-dit' ? NON_DIT_DIT : CONNUE_PAR_DIT[k], fichesNees: comptoir[k],
  }]));
  const parPorte = Object.fromEntries(PORTES_DE_NAISSANCE.map((p) => [p, 0])) as Record<PorteDeNaissance, number>;
  let avecMarque = 0;
  const aRenseigner = new Map<string, ARenseigner>();

  for (const f of o.fiches) {
    if (!ficheQuiCompte(f)) continue;
    const { canal, par } = canalDeLaFiche(f);
    const neeCeMois = String(f.since ?? '').startsWith(o.mois);
    const premiere = premieres.get(f.id);
    const marque = marquePropre(f.campagne) || undefined;
    if (neeCeMois && canal === 'non-dit') {
      parPorte[porteDeNaissance(f)] += 1;
      if (marque) avecMarque += 1;
      aRenseigner.set(f.id, { id: f.id, porte: porteDeNaissance(f), ...(premiere ? { premiereVenue: premiere } : {}), ...(marque ? { marque } : {}) });
    }
    if (!premiere || !premiere.startsWith(o.mois)) continue;
    const l = lignes.get(canal)!;
    l.premieres += 1;
    if (par === 'code') l.parCode += 1;
    const fin = plusJours(premiere, JOURS_APRES_LA_PREMIERE_VENUE);
    const nee = jourIso(f.since);
    const debut = [plusJours(premiere, -JOURS_AVANT_LA_PREMIERE_VENUE), nee && nee < premiere ? nee : premiere].sort().pop() as string;
    l.venues += (honores.get(f.id) ?? []).filter((d) => d >= premiere && d < fin).length;
    l.encaisseXof += (verses.get(f.id) ?? []).filter((v) => v.jour >= debut && v.jour < fin).reduce((s, v) => s + v.xof, 0);
    if (o.aujourdhui < fin) l.ouvertes += 1;
    if (canal === 'non-dit') aRenseigner.set(f.id, { id: f.id, porte: porteDeNaissance(f), premiereVenue: premiere, ...(marque ? { marque } : {}) });
  }

  const liste = canaux.map((k) => lignes.get(k)!);
  const total = liste.reduce((t, l) => ({
    fichesNees: t.fichesNees + l.fichesNees, premieres: t.premieres + l.premieres, parCode: t.parCode + l.parCode,
    venues: t.venues + l.venues, encaisseXof: t.encaisseXof + l.encaisseXof, ouvertes: t.ouvertes + l.ouvertes,
  }), compteVide());
  return {
    mois: o.mois, lignes: liste, total, comptoir,
    nonDit: { parPorte, avecMarque },
    aRenseigner: [...aRenseigner.values()].sort((a, b) => String(b.premiereVenue ?? '').localeCompare(String(a.premiereVenue ?? '')) || a.id.localeCompare(b.id)),
  };
}

/** La part renseignée : parmi les premières venues du mois, combien ont dit. */
export const partRenseignee = (c: CarteDesCanaux): number | null => {
  const nonDit = c.lignes.find((l) => l.canal === 'non-dit')?.premieres ?? 0;
  return c.total.premieres > 0 ? (c.total.premieres - nonDit) / c.total.premieres : null;
};

/** Les mois de la carte, du plus ancien au mois du salon : « 2026-07 » … « 2026-12 ». */
export function moisDeLaCarte(aujourdhui: string, n = 6): string[] {
  const [a, m] = [Number(aujourdhui.slice(0, 4)), Number(aujourdhui.slice(5, 7))];
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const t = a * 12 + (m - 1) - i;
    out.push(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`);
  }
  return out;
}

/* ── LES LIENS ET LES QR DU MOIS ─────────────────────────────────────── */

export type LigneDesLiens = { marque: string; genre: 'qr' | 'campagne'; dit: string; fiches: number; premieres: number; demandes: number };

/** CE QUE LES MARQUES ONT AMENÉ CE MOIS : les fiches nées qui la portent,
    celles dont la première venue tombe ce mois, et les demandes du site
    reçues ce mois avec elle (une demande pas encore devenue fiche compte). */
export function liensDuMois(o: {
  fiches: readonly FicheDeLaCarte[];
  rdvs: readonly RdvDeLaCarte[];
  demandes: readonly { createdAt?: string | null; campagne?: string | null }[];
  mois: string;
}): LigneDesLiens[] {
  const premieres = premieresVenues(o.rdvs);
  const lignes = new Map<string, LigneDesLiens>();
  const ligne = (marque: string): LigneDesLiens => {
    const l = lignes.get(marque);
    if (l) return l;
    const n = { marque, ...marqueDite(marque), fiches: 0, premieres: 0, demandes: 0 };
    lignes.set(marque, n);
    return n;
  };
  for (const f of o.fiches) {
    const m = marquePropre(f.campagne);
    if (!m || !ficheQuiCompte(f)) continue;
    if (String(f.since ?? '').startsWith(o.mois)) ligne(m).fiches += 1;
    if ((premieres.get(f.id) ?? '').startsWith(o.mois)) ligne(m).premieres += 1;
  }
  for (const d of o.demandes) {
    const m = marquePropre(d.campagne);
    if (m && String(d.createdAt ?? '').startsWith(o.mois)) ligne(m).demandes += 1;
  }
  return [...lignes.values()].sort((a, b) => (b.fiches + b.premieres + b.demandes) - (a.fiches + a.premieres + a.demandes) || a.marque.localeCompare(b.marque));
}

/* ── LE RENDEMENT D'UNE LIGNE DU COMPTEUR ────────────────────────────── */

/** Les portes par lesquelles un code a servi (`compteur-des-remises-pur`). */
export const PORTES_DES_USAGES = ['caisse', 'site', 'couronne', 'whatsapp'] as const;
export type PorteDUnUsage = typeof PORTES_DES_USAGES[number];
export const PORTE_DE_L_USAGE_DITE: Record<PorteDUnUsage, string> = { caisse: 'Trône', site: 'site', couronne: 'Ma Couronne', whatsapp: 'WhatsApp' };

/** LE RENDEMENT D'UN CODE OU D'UNE OFFRE : ses usages par porte, l'encaissé,
    la remise accordée, le net (encaissé moins remise) et le rendement
    (encaissé ÷ remise), sans rien inventer quand rien n'a été remisé. */
export function rendementDeLaLigne(l: { usages: readonly { source: string }[]; caEncaisseXof: number; remiseReelleXof: number }): {
  usages: number; parPorte: Record<PorteDUnUsage, number>; encaisseXof: number; remiseXof: number; netXof: number; rendement: number | null;
} {
  const parPorte = Object.fromEntries(PORTES_DES_USAGES.map((p) => [p, 0])) as Record<PorteDUnUsage, number>;
  for (const u of l.usages) if ((PORTES_DES_USAGES as readonly string[]).includes(u.source)) parPorte[u.source as PorteDUnUsage] += 1;
  const encaisseXof = Math.max(0, Math.round(l.caEncaisseXof));
  const remiseXof = Math.max(0, Math.round(l.remiseReelleXof));
  return { usages: l.usages.length, parPorte, encaisseXof, remiseXof, netXof: encaisseXof - remiseXof, rendement: remiseXof > 0 ? encaisseXof / remiseXof : null };
}

/* ── POURQUOI UNE OFFRE À PLACES NE S'EST PAS POSÉE ──────────────────── */

export type RdvDuDiagnostic = {
  id: string; clientId?: string; branchId?: string; date?: string; status?: string; creeLe?: string; source?: string;
  serviceIds?: readonly string[]; codeOffre?: string; offreId?: string; horsOffreDuJour?: boolean;
  coveredBySub?: boolean; forfait?: unknown; seriesIndex?: number;
  remisesLignes?: readonly ({ pct?: number; xof?: number } | null | undefined)[];
  discountXof?: number; discountPct?: number; remiseFamille?: boolean;
  /** L'heure où il commence, `HH:MM` (18 décembre 2026) : une offre bornée en
      heures ne vaut que dans sa plage. */
  time?: string;
};

export type RaisonSansPlace =
  | 'posee' | 'couverte' | 'autre-code' | 'sans-date-de-pose' | 'hors-horizon' | 'jour-pris' | 'places-prises'
  | 'ecartee' | 'autre-remise' | 'porte' | 'hors-plage' | 'inexpliquee';
export const RAISONS_SANS_PLACE: readonly RaisonSansPlace[] = [
  'posee', 'couverte', 'autre-code', 'sans-date-de-pose', 'hors-horizon', 'jour-pris', 'places-prises', 'ecartee', 'autre-remise', 'porte', 'hors-plage', 'inexpliquee',
];
export const RAISON_DITE: Record<RaisonSansPlace, string> = {
  posee: 'la place posée, avec son code',
  couverte: 'couvert par un abonnement, un forfait ou une série',
  'autre-code': 'un autre code déjà posé',
  'sans-date-de-pose': 'sans date de pose : la raison ne se lit pas',
  'hors-horizon': 'pris plus tôt que l’horizon des places',
  'jour-pris': 'le jour avait déjà un rendez-vous (« seulement un jour vide »)',
  'places-prises': 'les places du jour étaient déjà prises',
  ecartee: '« Ne pas l’appliquer » touché au Trône',
  'autre-remise': 'une autre remise déjà posée (famille, la main)',
  porte: 'pris par WhatsApp, Opale ou Onyx, qui ne posent pas l’offre',
  'hors-plage': 'pris à une heure hors de la plage de l’offre',
  inexpliquee: 'rien dans le rendez-vous n’explique l’absence du code',
};

const porteLOffre = (offre: OffreCodee & { id?: string }, r: Pick<RdvDuDiagnostic, 'offreId' | 'codeOffre'>): boolean =>
  (!!offre.id && r.offreId === offre.id) || (!!codeNormalise(offre.code) && codeNormalise(r.codeOffre) === codeNormalise(offre.code));
const remiseDeLaMain = (r: RdvDuDiagnostic): boolean =>
  !!r.remiseFamille || (Number(r.discountXof) || 0) > 0 || (Number(r.discountPct) || 0) > 0
  || (r.remisesLignes ?? []).some((x) => !!x && ((Number(x.pct) || 0) > 0 || (Number(x.xof) || 0) > 0));
/** Posé avant l'autre ? Sans date de pose, l'autre est tenu pour premier : on ne devine pas. */
const poseAvant = (autre: RdvDuDiagnostic, r: RdvDuDiagnostic): boolean => !autre.creeLe || String(autre.creeLe) < String(r.creeLe);

/** LES RENDEZ-VOUS QUI AURAIENT PU PRENDRE L'OFFRE, et pourquoi chacun ne l'a
    pas prise. Ceux qui comptent : non annulés, de sa maison, un de ses jours
    de venue dans sa saison, au moins un geste couvert. La première raison qui
    tient l'emporte, de la plus structurelle (le jour était déjà pris) à la
    plus humaine (la porte, « Ne pas l'appliquer »). Ce qui reste,
    « inexpliquée », est ce qu'il faut regarder de près. Une offre sans jours
    de la venue n'a rien à expliquer ici : elle se pose par son code tapé.

    HORS DE LA PLAGE (18 décembre 2026, « le mercredi et le samedi de 16h à
    18h », Yéman) : un rendez-vous d'un de ses jours qui commence hors de la
    plage d'heures de l'offre (`lHeureTombeBien`, offres-pur) ne pouvait pas
    la prendre ; il le dit APRÈS toutes les autres raisons, juste avant
    « inexpliquée » (relecture du 18 décembre 2026) : un jour pris, une
    place prise, un écart ou une porte se lisent d'abord, l'heure n'explique
    que ce qui restait sans raison. Une offre sans plage ne lit pas l'heure. */
export function pourquoiPasDePlace(
  offre: OffreCodee & { id?: string; branchId?: string },
  rdvs: readonly RdvDuDiagnostic[],
): { rdvs: number; parRaison: Record<RaisonSansPlace, number> } {
  const parRaison = Object.fromEntries(RAISONS_SANS_PLACE.map((k) => [k, 0])) as Record<RaisonSansPlace, number>;
  if (!porteSurLeJourDeLaVenue(offre)) return { rdvs: 0, parRaison };
  const couverts = new Set(offre.serviceIds ?? []);
  const vivants = rdvs.filter((r) => !!r && r.status !== 'annulé' && (!offre.branchId || !r.branchId || r.branchId === offre.branchId));
  const parJour = new Map<string, RdvDuDiagnostic[]>();
  for (const r of vivants) {
    const d = jourIso(r.date);
    if (!d) continue;
    const l = parJour.get(d);
    if (l) l.push(r); else parJour.set(d, [r]);
  }
  let n = 0;
  for (const r of vivants) {
    const d = jourIso(r.date);
    if (!d || !laVenueTombeBien(offre, d)) continue;
    if (!(r.serviceIds ?? []).some((id) => couverts.has(id))) continue;
    n += 1;
    const raison = ((): RaisonSansPlace => {
      if (porteLOffre(offre, r)) return 'posee';
      if (r.coveredBySub || !!r.forfait || (r.seriesIndex ?? 1) > 1) return 'couverte';
      if (codeNormalise(r.codeOffre)) return 'autre-code';
      const pose = jourIso(r.creeLe);
      if (!pose) return 'sans-date-de-pose';
      const horizon = Math.floor(offre.horizonJours ?? 0);
      if (horizon > 0 && joursEntre(pose, d) > horizon) return 'hors-horizon';
      if (estAPlaces(offre)) {
        const autres = (parJour.get(d) ?? []).filter((x) => x.id !== r.id && poseAvant(x, r));
        if (offre.jourVideSeulement && autres.some((x) => !porteLOffre(offre, x))) return 'jour-pris';
        if (autres.filter((x) => porteLOffre(offre, x)).length >= Math.floor(offre.placesParJour as number)) return 'places-prises';
      }
      if (r.horsOffreDuJour) return 'ecartee';
      if (remiseDeLaMain(r)) return 'autre-remise';
      if (r.source === 'assistant' || r.source === 'whatsapp') return 'porte';
      if (!lHeureTombeBien(offre, r.time)) return 'hors-plage';
      return 'inexpliquee';
    })();
    parRaison[raison] += 1;
  }
  return { rdvs: n, parRaison };
}

/* ── LES REMISES SANS CODE ───────────────────────────────────────────── */

export type RdvRemise = {
  id: string; date?: string; status?: string; codeOffre?: string; offreId?: string;
  remiseFamille?: boolean; forfait?: unknown;
  /** Ce que le rendez-vous a retiré, en francs, calculé par l'écran (le
      catalogue de sa tête moins son net) : ce module ne connaît pas les prix. */
  remiseXof: number;
};
export type SorteSansCode = 'main' | 'famille' | 'forfait';
export const SORTE_SANS_CODE_DITE: Record<SorteSansCode, string> = { main: 'Remise de la main', famille: 'Remise famille', forfait: 'Forfait négocié' };
export type RemisesSansCode = Record<SorteSansCode | 'total', { rdvs: number; xof: number }>;

/** CE QUE LA MAIN A RETIRÉ CE MOIS, SANS CODE : les rendez-vous non annulés du
    mois qui ne portent ni code ni offre et dont le net est sous le catalogue.
    Un code se compte dans le rendement des offres ; ceci ne se comptait
    nulle part. */
export function remisesSansCode(rdvs: readonly RdvRemise[], mois: string): RemisesSansCode {
  const out: RemisesSansCode = { main: { rdvs: 0, xof: 0 }, famille: { rdvs: 0, xof: 0 }, forfait: { rdvs: 0, xof: 0 }, total: { rdvs: 0, xof: 0 } };
  for (const r of rdvs) {
    if (r.status === 'annulé' || !String(r.date ?? '').startsWith(mois)) continue;
    if (codeNormalise(r.codeOffre) || r.offreId) continue;
    const xof = Math.round(Number(r.remiseXof) || 0);
    if (xof <= 0) continue;
    const sorte: SorteSansCode = r.forfait ? 'forfait' : r.remiseFamille ? 'famille' : 'main';
    out[sorte].rdvs += 1; out[sorte].xof += xof;
    out.total.rdvs += 1; out.total.xof += xof;
  }
  return out;
}
