/* ══ LES REPAS ET BOISSONS DU RENDEZ-VOUS — 21 décembre 2026 ═══════════════
   Vendre un repas ou une boisson juste après le rituel, sans cuisine sur
   place : des traiteurs partenaires livrent les plats, les boissons et en-cas
   viennent de la réserve de la Maison.

   PLUSIEURS TRAITEURS, PLUSIEURS MENUS (« Plusieurs menu, plusieurs
   traiteurs », Yéman) : chacun a son WhatsApp, ses plats et ses heures. Une
   commande se lit donc EN PARTS : une par traiteur, une pour la réserve.
   Chaque part a sa suite ; l'un peut refuser quand l'autre livre.

   TROIS CHEMINS, JUGÉS À L'HEURE QU'IL EST :
   · PRÉCOMMANDE, jusqu'à la veille au soir : elle paie, la liste part au
     traiteur, il livre, on sert ;
   · DERNIÈRE MINUTE, le jour même avant l'heure limite et avec le délai de
     préparation (ou la veille après l'heure du soir) : LE TRAITEUR CONFIRME
     D'ABORD, puis elle paie ;
   · SUR PLACE, à toute heure : la réserve de la Maison, elle paie, on sert.
     Passé l'heure limite, il ne reste que ce chemin pour le jour même.

   LES LIGNES VIVENT DANS `Appointment.gamme` : la Caisse, la pièce et le
   carnet savent déjà les lire. Ici, seulement ce qui les suit jusqu'à la
   table : l'accord du traiteur, l'envoi, la réception, le service.

   TOUT CE QUI EST ICI EST PUR : l'heure est donnée, jamais lue. Le banc
   `verifie-les-repas` le rejoue. */
import type { LigneGamme } from './gamme';

export type SourceDuRepas = 'traiteur' | 'place';

/** Un article du menu. `id` est celui de son produit au catalogue : c'est lui
    qui porte le nom, le prix de vente et la réserve. `traiteurId` dit qui le
    prépare ; un article de la réserve n'en a pas. */
export type ArticleDuMenu = { id: string; source: SourceDuRepas; traiteurId?: string; coutXof: number; actif: boolean };

export type HeuresDuTraiteur = {
  /** Le jour même, plus aucun plat après cette heure. */
  limiteJour: string;
  /** La veille, dernière heure d'une précommande. */
  limiteVeille: string;
  /** Le temps qu'il lui faut, en minutes. */
  delaiMin: number;
};
export type Traiteur = HeuresDuTraiteur & { id: string; nom: string; tel: string; actif: boolean };

export type ReglagesDesRepas = { traiteurs: Traiteur[]; menu: ArticleDuMenu[] };

export const HEURES_PAR_DEFAUT: HeuresDuTraiteur = { limiteJour: '11:00', limiteVeille: '18:00', delaiMin: 90 };

/** Un geste daté, et la commande exacte pour laquelle il a été fait. */
export type GesteSurLaCommande = { le: string; pour: string };

/** Ce qui est arrivé à UNE part : les plats d'un traiteur, ou la réserve. */
export type SuiviDUnePart = {
  accord?: GesteSurLaCommande;
  refus?: GesteSurLaCommande;
  envoi?: GesteSurLaCommande;
  recuLe?: string;
  /** Le traiteur n'a pas livré : ses plats payés sont à rembourser. */
  defautLe?: string;
  serviLe?: string;
  rembourseLe?: string;
};

export type SuiviDuRepas = {
  /** L'heure du repas ; absente, c'est la fin du rituel. */
  heure?: string;
  /** Allergies, sans piment… : ce que la cuisine doit savoir. */
  note?: string;
  /** Par part : l'identifiant du traiteur, ou `PLACE`. */
  parts?: Record<string, SuiviDUnePart>;
};

/** La part servie depuis la réserve de la Maison. */
export const PLACE = 'place';

export type Maintenant = { jour: string; heure: string };

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const estUneHeure = (h: unknown): h is string => typeof h === 'string' && HEURE.test(h);
export const minutesDe = (h: string): number => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
export const heureDe = (min: number): string => {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** « 11 h », « 13 h 30 ». */
export const heureDite = (h: string): string => { const [a, b] = h.split(':'); return `${Number(a)} h${b === '00' ? '' : ` ${b}`}`; };

export function veilleDe(jour: string): string {
  const [a, m, j] = jour.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j - 1)).toISOString().slice(0, 10);
}

/** LES RÉGLAGES LUS, tels que la base les rend (ou rien). */
export function reglagesLus(brut: unknown): ReglagesDesRepas {
  const r = brut && typeof brut === 'object' && !Array.isArray(brut) ? (brut as Partial<ReglagesDesRepas>) : {};
  return {
    traiteurs: (Array.isArray(r.traiteurs) ? r.traiteurs : []).flatMap((t) => {
      if (!t || typeof t.id !== 'string' || !t.id || t.id === PLACE) return [];
      const delai = Math.round(Number(t.delaiMin));
      return [{
        id: t.id,
        nom: typeof t.nom === 'string' ? t.nom : '',
        tel: typeof t.tel === 'string' ? t.tel : '',
        limiteJour: estUneHeure(t.limiteJour) ? t.limiteJour : HEURES_PAR_DEFAUT.limiteJour,
        limiteVeille: estUneHeure(t.limiteVeille) ? t.limiteVeille : HEURES_PAR_DEFAUT.limiteVeille,
        delaiMin: t.delaiMin !== undefined && Number.isFinite(delai) && delai >= 0 && delai <= 600 ? delai : HEURES_PAR_DEFAUT.delaiMin,
        actif: t.actif !== false,
      }];
    }),
    menu: (Array.isArray(r.menu) ? r.menu : []).flatMap((a) => (a && typeof a.id === 'string' && a.id
      ? [{
        id: a.id, coutXof: Math.max(0, Math.round(Number(a.coutXof) || 0)), actif: a.actif !== false,
        ...(a.source === 'place' ? { source: 'place' as const } : { source: 'traiteur' as const, traiteurId: typeof a.traiteurId === 'string' ? a.traiteurId : '' }),
      }]
      : [])),
  };
}

export const leTraiteur = (r: ReglagesDesRepas, id: string): Traiteur | undefined => r.traiteurs.find((t) => t.id === id);
export const nomDuTraiteur = (r: ReglagesDesRepas, id: string): string => leTraiteur(r, id)?.nom.trim() || 'Le traiteur';

/** Les lignes de repas d'un rendez-vous, plats et réserve séparés. Un article
    retiré du menu reste reconnu : une commande prise ne se perd pas. */
export function lignesDeRepas(gamme: readonly LigneGamme[] | undefined, menu: readonly ArticleDuMenu[]): { plats: LigneGamme[]; place: LigneGamme[]; toutes: LigneGamme[] } {
  const source = new Map(menu.map((a) => [a.id, a.source]));
  const toutes = (gamme ?? []).filter((l) => source.has(l.id) && l.qty > 0);
  return { toutes, plats: toutes.filter((l) => source.get(l.id) === 'traiteur'), place: toutes.filter((l) => source.get(l.id) === 'place') };
}

/** LES PARTS D'UNE COMMANDE : les plats de chaque traiteur, dans l'ordre du
    menu, puis la réserve. */
export function partsDuRepas(gamme: readonly LigneGamme[] | undefined, menu: readonly ArticleDuMenu[]): { cle: string; lignes: LigneGamme[] }[] {
  const cles = new Map(menu.map((a) => [a.id, a.source === 'place' ? PLACE : a.traiteurId ?? '']));
  const parts = new Map<string, LigneGamme[]>();
  for (const l of lignesDeRepas(gamme, menu).toutes) { const c = cles.get(l.id)!; parts.set(c, [...(parts.get(c) ?? []), l]); }
  const rang = new Map([...cles.values()].map((c, i) => [c, i] as const));
  return [...parts.entries()].map(([cle, lignes]) => ({ cle, lignes }))
    .sort((a, b) => Number(a.cle === PLACE) - Number(b.cle === PLACE) || rang.get(a.cle)! - rang.get(b.cle)!);
}

/* ── LE CHEMIN DES PLATS ─────────────────────────────────────────────── */

export type VoieDesPlats = { voie: 'precommande' | 'minute' } | { voie: 'ferme'; dit: string };

export function voieDesPlats(o: { jour: string; heure: string; maintenant: Maintenant; heures: HeuresDuTraiteur }): VoieDesPlats {
  const { jour, heure, maintenant: m, heures: r } = o;
  if (jour < m.jour) return { voie: 'ferme', dit: 'Ce jour est passé.' };
  const veille = veilleDe(jour);
  if (m.jour < veille || (m.jour === veille && m.heure <= r.limiteVeille)) return { voie: 'precommande' };
  if (m.jour === veille) return { voie: 'minute' };
  if (m.heure > r.limiteJour) return { voie: 'ferme', dit: `Après ${heureDite(r.limiteJour)}, plus de plat de ce traiteur pour aujourd’hui.` };
  if (minutesDe(heure) - minutesDe(m.heure) < r.delaiMin) {
    return { voie: 'ferme', dit: `Ce traiteur a besoin de ${heureDite(heureDe(r.delaiMin))} : un plat commandé maintenant arrive au plus tôt à ${heureDite(heureDe(minutesDe(m.heure) + r.delaiMin))}.` };
  }
  return { voie: 'minute' };
}

/* ── LA COMMANDE EXACTE ──────────────────────────────────────────────── */

/** Ce que le traiteur doit livrer, en une ligne comparable. L'accord et
    l'envoi la retiennent : un plat, un jour, une heure ou une note changés
    ensuite, et le geste ne vaut plus. */
export const empreinteDesPlats = (o: { jour: string; heure: string; plats: readonly LigneGamme[]; note?: string }): string =>
  [o.jour, o.heure, o.plats.map((l) => `${l.id}*${l.qty}`).sort().join('+'), (o.note ?? '').trim()].join('|');

export type EtapeDuRepas =
  | 'rien'
  /** Dernière minute : le traiteur confirme avant qu'elle ne paie. */
  | 'a-demander'
  | 'refuse'
  /** Non payé, et plus le temps de le faire venir. */
  | 'trop-tard'
  | 'a-encaisser'
  /** Payé : la liste part au traiteur. */
  | 'a-envoyer'
  /** Envoyé, puis changé : le traiteur prépare autre chose. */
  | 'change'
  | 'attendu'
  | 'a-servir'
  | 'servi'
  | 'a-rembourser'
  | 'rembourse'
  /** Annulé après l'envoi : le plat est dû, rien n'est rendu. */
  | 'garde';

export type LectureDUnePart = {
  /** L'identifiant du traiteur, ou `PLACE`. */
  cle: string;
  lignes: LigneGamme[];
  etape: EtapeDuRepas;
  empreinte: string;
  /** Une phrase quand la voie est fermée, ou l'envoi en retard. */
  dit?: string;
  /** Il reste à payer dans cette part. */
  resteAPayer: boolean;
};

/** LA COMMANDE LUE, part par part. Aucune part : rien à suivre. */
export function lisLeRepas(o: {
  jour: string; statut: string; heure: string;
  gamme: readonly LigneGamme[] | undefined;
  suivi: SuiviDuRepas | undefined;
  maintenant: Maintenant; reglages: ReglagesDesRepas;
}): LectureDUnePart[] {
  return partsDuRepas(o.gamme, o.reglages.menu).map(({ cle, lignes }) => {
    const empreinte = empreinteDesPlats({ jour: o.jour, heure: o.heure, plats: lignes, note: o.suivi?.note });
    const lu = etapeDeLaPart({
      jour: o.jour, statut: o.statut, heure: o.heure, maintenant: o.maintenant, cle, lignes, empreinte,
      s: o.suivi?.parts?.[cle] ?? {}, heures: leTraiteur(o.reglages, cle) ?? HEURES_PAR_DEFAUT,
    });
    return { cle, lignes, empreinte, resteAPayer: lignes.some((l) => !l.regleeAt), ...lu };
  }).filter((p) => p.etape !== 'rien');
}

function etapeDeLaPart(o: {
  jour: string; statut: string; heure: string; maintenant: Maintenant;
  cle: string; lignes: readonly LigneGamme[]; empreinte: string; s: SuiviDUnePart; heures: HeuresDuTraiteur;
}): { etape: EtapeDuRepas; dit?: string } {
  const { s, empreinte } = o;
  const surPlace = o.cle === PLACE;
  const quelqueChosePaye = o.lignes.some((l) => !!l.regleeAt);
  const toutPaye = o.lignes.every((l) => !!l.regleeAt);

  if (o.statut === 'annulé') {
    if (!quelqueChosePaye) return { etape: 'rien' };
    if (s.rembourseLe) return { etape: 'rembourse' };
    if (s.serviLe) return { etape: 'servi' };
    return { etape: !surPlace && s.envoi && !s.defautLe ? 'garde' : 'a-rembourser' };
  }
  if (s.serviLe) return { etape: 'servi' };
  if (surPlace) return { etape: toutPaye ? 'a-servir' : 'a-encaisser' };

  if (s.defautLe) return { etape: s.rembourseLe ? 'rembourse' : 'a-rembourser' };
  if (s.refus?.pour === empreinte) return { etape: !quelqueChosePaye ? 'refuse' : s.rembourseLe ? 'rembourse' : 'a-rembourser' };
  /* Reçu : le traiteur a livré, payé ou non, il reste à servir. */
  if (s.recuLe) return { etape: toutPaye ? 'a-servir' : 'a-encaisser' };

  const voie = voieDesPlats({ jour: o.jour, heure: o.heure, maintenant: o.maintenant, heures: o.heures });
  const accorde = s.accord?.pour === empreinte;
  if (!toutPaye) {
    if (accorde || voie.voie === 'precommande') return { etape: 'a-encaisser' };
    return voie.voie === 'ferme' ? { etape: 'trop-tard', dit: voie.dit } : { etape: 'a-demander' };
  }
  if (!s.envoi) {
    return voie.voie === 'precommande' || accorde ? { etape: 'a-envoyer' }
      : { etape: 'a-envoyer', dit: 'L’heure de la liste est passée : appelez le traiteur avant de promettre.' };
  }
  return { etape: s.envoi.pour !== empreinte ? 'change' : 'attendu' };
}

/** UN SEUL PAIEMENT POUR TOUTE LA COMMANDE : il attend que chaque traiteur ait
    répondu, sinon elle paierait un plat que personne n'a promis. */
export const laPartQuiRetient = (parts: readonly LectureDUnePart[]): LectureDUnePart | undefined =>
  parts.find((p) => p.resteAPayer && (p.etape === 'a-demander' || p.etape === 'refuse' || p.etape === 'trop-tard'));

export const ETAPES_DITES: Record<EtapeDuRepas, string> = {
  rien: '',
  'a-demander': 'Demander au traiteur',
  refuse: 'Refusé par le traiteur',
  'trop-tard': 'Trop tard pour un plat',
  'a-encaisser': 'À encaisser',
  'a-envoyer': 'Payé, à envoyer au traiteur',
  change: 'Changé depuis l’envoi',
  attendu: 'Attendu du traiteur',
  'a-servir': 'À servir',
  servi: 'Servi',
  'a-rembourser': 'À rembourser',
  rembourse: 'Remboursé',
  garde: 'Annulé après l’envoi, non remboursé',
};

/* ── CE QUI S'ÉCRIT ──────────────────────────────────────────────────── */

/** LE SUIVI À L'ENREGISTREMENT : l'heure et la note de la fenêtre, les gestes
    déjà faits tels que la base les porte. Une part servie puis complétée
    redevient à servir. Une part sans plus aucune ligne perd son suivi, sauf
    si elle porte un remboursement. */
export function suiviAEcrire(o: {
  avant: SuiviDuRepas | undefined;
  heure: string; note: string; menu: readonly ArticleDuMenu[];
  gammeAvant: readonly LigneGamme[] | undefined; gamme: readonly LigneGamme[] | undefined;
}): SuiviDuRepas | undefined {
  const maintenant = partsDuRepas(o.gamme, o.menu);
  const parts: Record<string, SuiviDUnePart> = {};
  for (const [cle, gestes] of Object.entries(o.avant?.parts ?? {})) {
    const part = maintenant.find((p) => p.cle === cle);
    if (!part) { if (gestes.rembourseLe) parts[cle] = gestes; continue; }
    const ajoute = part.lignes.some((l) => l.qty > ((o.gammeAvant ?? []).find((x) => x.id === l.id)?.qty ?? 0));
    const { serviLe, ...reste } = gestes;
    parts[cle] = serviLe && !ajoute ? gestes : reste;
  }
  const garde = Object.keys(parts).length ? { parts } : {};
  if (maintenant.length === 0) return garde.parts ? { ...o.avant, ...garde } : undefined;
  return {
    ...garde,
    ...(estUneHeure(o.heure) ? { heure: o.heure } : {}),
    ...(o.note.trim() ? { note: o.note.trim() } : {}),
  };
}

/** LE RÈGLEMENT D'UN REPAS PAYÉ À PART : la ligne garde sa pièce, pour ne pas
    rouvrir quand on annule l'encaissement du rituel. */
export const graveLeRepas = (
  gamme: readonly LigneGamme[] | undefined, ids: ReadonlySet<string>, panier: Readonly<Record<string, number>>, jour: string, pieceId: string,
): LigneGamme[] | undefined => gamme?.map((l) => (ids.has(l.id) && !l.regleeAt && (panier[l.id] ?? 0) >= Math.max(1, Math.round(l.qty || 1))
  ? { ...l, regleeAt: jour, pieceId } : l));

/** La pièce d'un repas supprimée : ses lignes redeviennent à régler. */
export const rouvreLeRepasDeLaPiece = (gamme: readonly LigneGamme[] | undefined, pieceId: string): LigneGamme[] | undefined =>
  gamme?.map((l) => { if (l.pieceId !== pieceId) return l; const { regleeAt: _r, pieceId: _p, ...reste } = l; void _r; void _p; return reste; });

/** L'encaissement du rituel annulé : ses lignes de Gamme rouvrent, sauf celles
    qu'une AUTRE pièce a réglées. */
export const rouvreLaGammeDuRituel = (gamme: readonly LigneGamme[] | undefined): LigneGamme[] | undefined =>
  gamme?.map((l) => { if (l.pieceId) return l; const { regleeAt: _r, ...reste } = l; void _r; return reste; });

/* ── CE QUI SE DIT AU TRAITEUR ───────────────────────────────────────── */

export type CommandeAuTraiteur = { heure: string; plats: readonly { nom: string; qty: number }[]; note?: string };

/** LE MESSAGE AU TRAITEUR. Jamais le nom d'une cliente : une heure, des
    plats, une note de cuisine. */
export function messageAuTraiteur(o: { maison: string; jourDit: string; commandes: readonly CommandeAuTraiteur[]; demande: 'confirmer' | 'preparer' | 'corriger' }): string {
  const tete = o.demande === 'confirmer' ? `${o.maison} : pouvez-vous préparer pour ${o.jourDit} ?`
    : o.demande === 'corriger' ? `${o.maison} : commande corrigée pour ${o.jourDit}, elle remplace la précédente.`
      : `${o.maison} : commande confirmée pour ${o.jourDit}.`;
  const lignes = [...o.commandes].sort((a, b) => a.heure.localeCompare(b.heure)).map((c, i) =>
    `${i + 1}. Pour ${heureDite(c.heure)} : ${c.plats.map((p) => `${p.qty} × ${p.nom}`).join(', ')}${c.note?.trim() ? ` (${c.note.trim()})` : ''}`);
  return [tete, ...lignes, o.demande === 'confirmer' ? 'Merci de répondre oui ou non.' : 'Merci de confirmer la réception.'].join('\n');
}

/** Ce que la Maison doit à CHAQUE traiteur : ses plats REÇUS, à leur coût. */
export function duAuxTraiteursXof(commandes: readonly { gamme: readonly LigneGamme[] | undefined; suivi: SuiviDuRepas | undefined }[], menu: readonly ArticleDuMenu[]): Record<string, number> {
  const cout = new Map(menu.map((a) => [a.id, a.coutXof]));
  const du: Record<string, number> = {};
  for (const c of commandes) {
    for (const { cle, lignes } of partsDuRepas(c.gamme, menu)) {
      const s = c.suivi?.parts?.[cle];
      if (cle === PLACE || !s?.recuLe || s.defautLe) continue;
      du[cle] = (du[cle] ?? 0) + lignes.reduce((n, l) => n + (cout.get(l.id) ?? 0) * l.qty, 0);
    }
  }
  return du;
}
