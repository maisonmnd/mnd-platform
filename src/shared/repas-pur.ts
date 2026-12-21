/* ══ LES REPAS ET BOISSONS DU RENDEZ-VOUS — 21 décembre 2026 ═══════════════
   Vendre un repas ou une boisson juste après le rituel, sans cuisine sur
   place : un traiteur partenaire livre les plats, les boissons et en-cas
   viennent de la réserve de la Maison.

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
    qui porte le nom, le prix de vente et la réserve. */
export type ArticleDuMenu = { id: string; source: SourceDuRepas; coutXof: number; actif: boolean };

export type ReglagesDesRepas = {
  traiteurNom: string;
  traiteurTel: string;
  /** Le jour même, plus aucun plat après cette heure. */
  limiteJour: string;
  /** La veille, dernière heure d'une précommande. */
  limiteVeille: string;
  /** Le temps qu'il faut au traiteur, en minutes. */
  delaiMin: number;
  menu: ArticleDuMenu[];
};

export const REGLAGES_PAR_DEFAUT: ReglagesDesRepas = {
  traiteurNom: '', traiteurTel: '', limiteJour: '11:00', limiteVeille: '18:00', delaiMin: 90, menu: [],
};

/** Un geste daté, et la commande exacte pour laquelle il a été fait. */
export type GesteSurLaCommande = { le: string; pour: string };

export type SuiviDuRepas = {
  /** L'heure du repas ; absente, c'est la fin du rituel. */
  heure?: string;
  /** Allergies, sans piment… : ce que la cuisine doit savoir. */
  note?: string;
  accord?: GesteSurLaCommande;
  refus?: GesteSurLaCommande;
  envoi?: GesteSurLaCommande;
  recuLe?: string;
  /** Le traiteur n'a pas livré : le plat payé est à rembourser. */
  defautLe?: string;
  serviLe?: string;
  rembourseLe?: string;
};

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
  const delai = Math.round(Number(r.delaiMin));
  return {
    traiteurNom: typeof r.traiteurNom === 'string' ? r.traiteurNom : '',
    traiteurTel: typeof r.traiteurTel === 'string' ? r.traiteurTel : '',
    limiteJour: estUneHeure(r.limiteJour) ? r.limiteJour : REGLAGES_PAR_DEFAUT.limiteJour,
    limiteVeille: estUneHeure(r.limiteVeille) ? r.limiteVeille : REGLAGES_PAR_DEFAUT.limiteVeille,
    delaiMin: r.delaiMin !== undefined && Number.isFinite(delai) && delai >= 0 && delai <= 600 ? delai : REGLAGES_PAR_DEFAUT.delaiMin,
    menu: (Array.isArray(r.menu) ? r.menu : []).flatMap((a) => (a && typeof a.id === 'string' && a.id
      ? [{ id: a.id, source: a.source === 'place' ? 'place' as const : 'traiteur' as const, coutXof: Math.max(0, Math.round(Number(a.coutXof) || 0)), actif: a.actif !== false }]
      : [])),
  };
}

/** Les lignes de repas d'un rendez-vous, plats et réserve séparés. Un article
    retiré du menu reste reconnu : une commande prise ne se perd pas. */
export function lignesDeRepas(gamme: readonly LigneGamme[] | undefined, menu: readonly ArticleDuMenu[]): { plats: LigneGamme[]; place: LigneGamme[]; toutes: LigneGamme[] } {
  const source = new Map(menu.map((a) => [a.id, a.source]));
  const toutes = (gamme ?? []).filter((l) => source.has(l.id) && l.qty > 0);
  return { toutes, plats: toutes.filter((l) => source.get(l.id) === 'traiteur'), place: toutes.filter((l) => source.get(l.id) === 'place') };
}

/* ── LE CHEMIN DES PLATS ─────────────────────────────────────────────── */

export type VoieDesPlats = { voie: 'precommande' | 'minute' } | { voie: 'ferme'; dit: string };

export function voieDesPlats(o: { jour: string; heure: string; maintenant: Maintenant; reglages: ReglagesDesRepas }): VoieDesPlats {
  const { jour, heure, maintenant: m, reglages: r } = o;
  if (jour < m.jour) return { voie: 'ferme', dit: 'Ce jour est passé.' };
  const veille = veilleDe(jour);
  if (m.jour < veille || (m.jour === veille && m.heure <= r.limiteVeille)) return { voie: 'precommande' };
  if (m.jour === veille) return { voie: 'minute' };
  if (m.heure > r.limiteJour) return { voie: 'ferme', dit: `Après ${heureDite(r.limiteJour)}, plus de plat pour aujourd’hui : les boissons et en-cas sur place seulement.` };
  if (minutesDe(heure) - minutesDe(m.heure) < r.delaiMin) {
    return { voie: 'ferme', dit: `Le traiteur a besoin de ${heureDite(heureDe(r.delaiMin))} : un plat commandé maintenant arrive au plus tôt à ${heureDite(heureDe(minutesDe(m.heure) + r.delaiMin))}.` };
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

export type LectureDuRepas = {
  etape: EtapeDuRepas;
  empreinte: string;
  /** Une phrase quand la voie est fermée, ou l'envoi en retard. */
  dit?: string;
  /** Il reste à payer (une boisson ajoutée après coup, par exemple). */
  resteAPayer: boolean;
};

export function lisLeRepas(o: {
  jour: string; statut: string; heure: string;
  gamme: readonly LigneGamme[] | undefined;
  suivi: SuiviDuRepas | undefined;
  maintenant: Maintenant; reglages: ReglagesDesRepas;
}): LectureDuRepas {
  const { plats, place, toutes } = lignesDeRepas(o.gamme, o.reglages.menu);
  const s = o.suivi ?? {};
  const empreinte = empreinteDesPlats({ jour: o.jour, heure: o.heure, plats, note: s.note });
  const resteAPayer = toutes.some((l) => !l.regleeAt);
  const rend = (etape: EtapeDuRepas, dit?: string): LectureDuRepas => ({ etape, empreinte, resteAPayer, ...(dit ? { dit } : {}) });
  if (toutes.length === 0) return rend('rien');
  const quelqueChosePaye = toutes.some((l) => !!l.regleeAt);

  if (o.statut === 'annulé') {
    if (!quelqueChosePaye) return rend('rien');
    if (s.rembourseLe) return rend('rembourse');
    if (s.serviLe) return rend('servi');
    return plats.some((l) => l.regleeAt) && s.envoi && !s.defautLe ? rend('garde') : rend('a-rembourser');
  }
  if (s.serviLe) return rend('servi');
  if (plats.length === 0) return rend(resteAPayer ? 'a-encaisser' : 'a-servir');

  const platsPayes = plats.every((l) => !!l.regleeAt);
  if (s.defautLe) return rend(s.rembourseLe ? 'rembourse' : 'a-rembourser');
  const refuse = s.refus?.pour === empreinte;
  if (refuse) return !quelqueChosePaye ? rend('refuse') : rend(s.rembourseLe ? 'rembourse' : 'a-rembourser');
  /* Reçu : le traiteur a livré, payé ou non, il reste à servir. */
  if (s.recuLe) return rend(platsPayes ? 'a-servir' : 'a-encaisser');

  const voie = voieDesPlats({ jour: o.jour, heure: o.heure, maintenant: o.maintenant, reglages: o.reglages });
  const accorde = s.accord?.pour === empreinte;
  if (!platsPayes) {
    if (accorde || voie.voie === 'precommande') return rend('a-encaisser');
    return voie.voie === 'ferme' ? rend('trop-tard', voie.dit) : rend('a-demander');
  }
  if (!s.envoi) {
    return rend('a-envoyer', voie.voie === 'precommande' || accorde ? undefined : 'L’heure de la liste est passée : appelez le traiteur avant de promettre.');
  }
  if (s.envoi.pour !== empreinte) return rend('change');
  return rend('attendu');
}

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
    déjà faits tels que la base les porte. Un repas servi puis complété
    redevient à servir. Sans aucune ligne de repas, plus de suivi, sauf s'il
    porte un remboursement. */
export function suiviAEcrire(o: {
  avant: SuiviDuRepas | undefined;
  heure: string; note: string;
  lignesAvant: readonly LigneGamme[]; lignes: readonly LigneGamme[];
}): SuiviDuRepas | undefined {
  if (o.lignes.length === 0) return o.avant?.rembourseLe ? o.avant : undefined;
  const { heure: _h, note: _n, ...gestes } = o.avant ?? {};
  void _h; void _n;
  const qte = (ls: readonly LigneGamme[], id: string) => ls.find((l) => l.id === id)?.qty ?? 0;
  const ajoute = o.lignes.some((l) => l.qty > qte(o.lignesAvant, l.id));
  if (ajoute) delete gestes.serviLe;
  return {
    ...gestes,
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

/** Ce que la Maison doit au traiteur : les plats REÇUS, à leur coût. */
export function duAuTraiteurXof(commandes: readonly { plats: readonly LigneGamme[]; suivi: SuiviDuRepas | undefined }[], menu: readonly ArticleDuMenu[]): number {
  const cout = new Map(menu.map((a) => [a.id, a.coutXof]));
  return commandes.filter((c) => c.suivi?.recuLe && !c.suivi.defautLe)
    .reduce((n, c) => n + c.plats.reduce((m, l) => m + (cout.get(l.id) ?? 0) * l.qty, 0), 0);
}
