/* ══ LA GAMME AU BON MOMENT — 1er décembre 2026 (audit du Trône, B7) ══════
   « Proposer la Gamme au bon moment » (audit, validé par Yéman) : depuis mai,
   223 lavages « Le Souffle » pour 25 hydratations aux sept huiles ; au moment
   de partir, la cliente se voyait proposer les mêmes articles choisis à la
   main, quel que soit son soin du jour.

   CE QUI EST DÉCIDÉ : jusqu'à TROIS propositions, chacune avec sa raison en
   une phrase, dans cet ordre :
   · LA RECETTE (a) — le produit que la recette de son soin du jour emploie
     (« Les soins » de Stock & Achats : la prestation, la fiche du stock, son
     produit de la Gamme). Une fiche de soin sans produit à vendre passe par
     son modèle (`modeleId`) : la fiche du même modèle qui est à la caisse.
   · CE QUI DOIT ÊTRE FINI (b) — un produit qu'elle a acheté il y a assez
     longtemps pour qu'il soit terminé : sa durée d'usage (le réglage de la
     direction, sinon 60 jours), entre cette durée et un an. Sans réglage, un
     produit ne « se finit » que si la Maison l'a déjà vu racheté par une même
     cliente (`produitsRachetes`) : un bonnet ne se reprend pas tous les deux
     mois.
   · LE COMPAGNON (c) — ce qui va avec ce qu'elle prend souvent : au moins N
     fois tel soin (ou tel produit), jamais tel autre. Par défaut, le seul que
     l'audit nomme : Le Souffle deux fois, jamais l'hydratation aux sept
     huiles. Un compagnon peut être un produit (« Ajouter ») ou un soin (« pour
     sa prochaine venue »). La direction en pose d'autres.

   JAMAIS : un produit au seuil ou en dessous (la règle d'A11, `seVend`), une
   attention (son rayon se compte chez elles) ni des mèches (elles se posent
   au fauteuil, avec leur soin), un produit à 0 F, un produit écarté par la
   direction, un produit acheté dans sa durée d'usage (60 jours sans
   réglage). L'ENFANT : la proposition va au parent qui règle (ses achats et
   ceux de l'enfant comptent) ; aucun soin compagnon ne se propose sur la
   fiche d'un enfant.

   LE STOP NE S'APPLIQUE PAS ICI, et c'est voulu : une proposition au
   fauteuil n'est pas un message, et la page « Régler » est une page qu'elle
   a ouverte elle-même. Rien n'est envoyé.

   CE FICHIER NE FAIT QUE DES RÈGLES : ni magasin, ni Supabase, ni horloge
   (le jour du salon lui est donné). Le bloc ⟨la-gamme-au-bon-moment⟩ est
   recopié tel quel dans `regler-la-seance` (scripts/la-gamme-au-bon-moment-
   copie-serveur.mjs) ; `scripts/verifie-la-gamme-au-bon-moment.mjs` compare
   les deux copies, caractère pour caractère. La mesure (proposés, ajoutés)
   vit hors du bloc : seul le Trône la lit. */

/* ⟨la-gamme-au-bon-moment⟩ */
/** La clé du réglage dans `documents` : le Trône l'écrit, la fonction le lit. */
export const CLE_DU_BON_MOMENT = 'mnd_gamme_au_bon_moment';
/** Jamais plus de trois propositions : la carte reste lisible au comptoir. */
export const PROPOSITIONS_AU_PLUS = 3;
/** LA DURÉE D'USAGE PAR DÉFAUT d'un produit qui se rachète. Lue en base le
    1er décembre 2026 : les six rachats d'un même produit par une même
    cliente se sont faits à 47, 51, 70, 85, 166 et 280 jours (médiane 77) ;
    les dix rachats des brumes et de leur recharge, à 47 jours au plus tôt
    (médiane 74). Soixante jours : avant que la moitié rachète ailleurs,
    jamais un flacon encore plein. */
export const DUREE_D_USAGE_PAR_DEFAUT_JOURS = 60;
/** Au-delà d'un an, ce n'est plus « il y a quelques semaines ». */
export const FINI_DEPUIS_AU_PLUS_JOURS = 365;
/** Jamais proposées : les attentions (leur rayon se compte chez elles) et
    les mèches (elles se posent au fauteuil, avec leur soin). */
export const CATEGORIES_JAMAIS_PROPOSEES: readonly string[] = ['attentions', 'meches'];
/** Le compagnon de l'audit : Le Souffle (« KLƆKLƆ™ Essentiel ») deux fois au
    moins, jamais l'hydratation aux sept huiles (« DÀNDÀN™ »). */
export const COMPAGNONS_PAR_DEFAUT: readonly CompagnonDuBonMoment[] = [
  { si: ['sv-plt-05-ess-c'], fois: 2, alors: 'sv-plt-10-m' },
];

export type GenreDuBonMoment = 'produit' | 'soin';
export type RegleDuBonMoment = 'recette' | 'fini' | 'compagnon';
export type PropositionDuBonMoment = {
  genre: GenreDuBonMoment;
  /** Le produit du catalogue, ou la prestation. */
  id: string;
  nom: string;
  /** Le prix du catalogue d'un produit ; 0 pour un soin (il se règle à sa venue). */
  xof: number;
  regle: RegleDuBonMoment;
  /** Pour l'équipe, au fauteuil. */
  raison: string;
  /** Pour elle, sur la page « Régler » : vouvoiement, rien d'inventé. */
  raisonCliente: string;
};
export type CompagnonDuBonMoment = { si: readonly string[]; fois: number; alors: string };
export type ReglageDuBonMoment = {
  actif: boolean;
  /** Produit → jours d'usage ; 0 = ne se finit pas. Absent : la règle par défaut. */
  durees: Record<string, number>;
  compagnons: CompagnonDuBonMoment[];
  /** Produits que la direction ne veut jamais voir proposés. */
  jamais: string[];
};
export type ProduitDuBonMoment = { id: string; nom: string; xof: number; categoryId?: string };
export type SoinDuBonMoment = { id: string; nom: string; archive?: boolean };
export type RecetteDuBonMoment = { serviceId: string; produitId: string };
export type FicheDuBonMoment = { id: string; catalogProductId?: string; modeleId?: string; actif?: boolean };
/** Un produit sur une pièce (ni devis, ni pièce refusée). */
export type AchatDuBonMoment = { clientId: string; produitId: string; jour: string; pieceId: string };
/** Une venue honorée et ses prestations. */
export type VenueDuBonMoment = { jour: string; serviceIds: readonly string[] };
/** CE QUI A ÉTÉ PROPOSÉ, noté sur le rendez-vous : au fauteuil (à
    l'encaissement) et sur la page « Régler » (à sa première lecture). La
    mesure en compte les ajouts. */
export type PlaceDuBonMoment = 'fauteuil' | 'page';
export type PropositionsNotees = Partial<Record<PlaceDuBonMoment, { le: string; ids: string[] }>>;

const entierDuBonMoment = (v: unknown): number | null => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : NaN;
  return Number.isFinite(x) ? Math.round(x) : null;
};
const idsDuBonMoment = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()))] : [];

/** LE RÉGLAGE LU, tel que la base le rend (ou rien) : actif par défaut, les
    durées entre 0 et deux ans, des compagnons complets. Un réglage sans
    `compagnons` garde celui de l'audit ; une liste vide (la direction l'a
    retiré) n'en garde aucun. */
export function reglageDuBonMoment(brut: unknown): ReglageDuBonMoment {
  const r = brut && typeof brut === 'object' && !Array.isArray(brut) ? (brut as Record<string, unknown>) : {};
  const durees: Record<string, number> = {};
  if (r.durees && typeof r.durees === 'object' && !Array.isArray(r.durees)) {
    for (const [id, v] of Object.entries(r.durees as Record<string, unknown>)) {
      const n = entierDuBonMoment(v);
      if (id.trim() && n !== null && n >= 0 && n <= 730) durees[id.trim()] = n;
    }
  }
  const compagnons: CompagnonDuBonMoment[] = Array.isArray(r.compagnons)
    ? (r.compagnons as unknown[]).flatMap((c) => {
      const x = c && typeof c === 'object' ? (c as Record<string, unknown>) : {};
      const si = idsDuBonMoment(x.si);
      const alors = typeof x.alors === 'string' ? x.alors.trim() : '';
      const fois = entierDuBonMoment(x.fois);
      return si.length && alors && !si.includes(alors) && fois !== null && fois >= 1 && fois <= 50 ? [{ si, fois, alors }] : [];
    })
    : COMPAGNONS_PAR_DEFAUT.map((c) => ({ si: [...c.si], fois: c.fois, alors: c.alors }));
  return { actif: r.actif !== false, durees, compagnons, jamais: idsDuBonMoment(r.jamais) };
}

/** Le nombre de jours de `a` à `b` (AAAA-MM-JJ), au calendrier ; null s'ils ne se lisent pas. */
export function joursDuBonMoment(a: string, b: string): number | null {
  const lu = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
  const x = lu(a);
  const y = lu(b);
  return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 86_400_000) : null;
}

const MOIS_DU_BON_MOMENT = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 12 septembre », l'année quand elle n'est pas celle du jour. */
export function dateDuBonMoment(iso: string, jour: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return String(iso ?? '');
  const dit = `${Number(m[3]) === 1 ? '1er' : Number(m[3])} ${MOIS_DU_BON_MOMENT[Number(m[2]) - 1] ?? ''}`;
  return m[1] === String(jour ?? '').slice(0, 4) ? dit : `${dit} ${m[1]}`;
}

/** Le nom court d'une prestation : ce qui suit son dernier « · »
    (« KLƆKLƆ™ Essentiel · Le Souffle » → « Le Souffle »). */
export const nomCourtDuBonMoment = (nom: string): string => {
  const n = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const i = n.lastIndexOf(' · ');
  return i >= 0 && n.slice(i + 3).trim() ? n.slice(i + 3).trim() : n;
};

/** Un nom au milieu d'une phrase : son article en minuscule
    (« jamais l’hydratation aux sept huiles »), le reste tel quel. */
export const auMilieuDuBonMoment = (nom: string): string =>
  /^(L[’']|La |Le |Les )/.test(nom) ? `${nom.charAt(0).toLowerCase()}${nom.slice(1)}` : nom;

/** LES ACHATS D'UNE LISTE DE PIÈCES : chaque ligne qui porte un produit, sur
    une facture (jamais un devis), ni brouillon ni refusée. */
export function achatsDesPieces(pieces: readonly { id?: unknown; clientId?: unknown; date?: unknown; kind?: unknown; status?: unknown; lines?: unknown }[]): AchatDuBonMoment[] {
  const rendu: AchatDuBonMoment[] = [];
  for (const p of pieces ?? []) {
    if (!p || typeof p !== 'object') continue;
    if (p.kind === 'devis' || p.status === 'brouillon' || p.status === 'refusée') continue;
    const jour = typeof p.date === 'string' ? p.date.slice(0, 10) : '';
    const clientId = typeof p.clientId === 'string' ? p.clientId : '';
    if (!jour || !clientId || !Array.isArray(p.lines)) continue;
    for (const l of p.lines as { produitId?: unknown }[]) {
      const produitId = l && typeof l.produitId === 'string' ? l.produitId.trim() : '';
      if (produitId) rendu.push({ clientId, produitId, jour, pieceId: String(p.id ?? '') });
    }
  }
  return rendu;
}

/** CE QUI SE RACHÈTE : les produits qu'une même cliente a achetés deux jours
    différents au moins. Sans réglage, seuls eux « se finissent ». */
export function produitsRachetes(achats: readonly AchatDuBonMoment[]): Set<string> {
  const jours = new Map<string, Set<string>>();
  for (const a of achats ?? []) {
    const cle = `${a.produitId}\u0000${a.clientId}`;
    jours.set(cle, (jours.get(cle) ?? new Set<string>()).add(a.jour));
  }
  const rendu = new Set<string>();
  for (const [cle, j] of jours) if (j.size >= 2) rendu.add(cle.split('\u0000')[0]);
  return rendu;
}

/** SES VENUES HONORÉES, avant ce jour : ses prestations, une venue par rendez-vous. */
export function venuesDuBonMoment(rdvs: readonly { clientId?: unknown; date?: unknown; status?: unknown; serviceIds?: unknown }[], clientId: string, avant: string): VenueDuBonMoment[] {
  return (rdvs ?? []).flatMap((r) => (
    r && r.clientId === clientId && r.status === 'honoré' && typeof r.date === 'string' && r.date.slice(0, 10) < avant
      ? [{ jour: r.date.slice(0, 10), serviceIds: idsDuBonMoment(r.serviceIds) }]
      : []
  ));
}

/** LA DURÉE D'USAGE d'un produit : celle de la direction, sinon soixante
    jours pour ce qui se rachète ; 0 = ne se finit pas. */
export function dureeDUsage(produitId: string, reglage: ReglageDuBonMoment, rachetes: ReadonlySet<string>): number {
  const posee = reglage.durees[produitId];
  if (typeof posee === 'number') return posee;
  return rachetes.has(produitId) ? DUREE_D_USAGE_PAR_DEFAUT_JOURS : 0;
}

/** LES PROPOSITIONS DU JOUR, trois au plus, dans l'ordre de la règle. */
export function laGammeAuBonMoment(o: {
  /** Le jour du salon (AAAA-MM-JJ). */
  jour: string;
  /** Le soin du jour : les prestations du rendez-vous. */
  serviceIds: readonly string[];
  /** Celles dont les achats comptent : la payeuse, et l'enfant s'il y en a un. */
  pourIds: readonly string[];
  /** La fiche du rendez-vous est celle d'un enfant : la proposition va au parent, sans soin compagnon. */
  enfant: boolean;
  produits: readonly ProduitDuBonMoment[];
  soins: readonly SoinDuBonMoment[];
  /** Ce qui se propose : en rayon, au-dessus de son seuil (la règle d'A11). */
  seVend: (produitId: string) => boolean;
  recettes: readonly RecetteDuBonMoment[];
  fiches: readonly FicheDuBonMoment[];
  /** Les achats de toute la maison : les siens, et ce qui se rachète. */
  achats: readonly AchatDuBonMoment[];
  /** Les pièces du rendez-vous du jour : leurs lignes ne sont pas « déjà achetées ». */
  piecesDuJour: readonly string[];
  /** Ses venues honorées d'avant ce jour. */
  venues: readonly VenueDuBonMoment[];
  reglage: ReglageDuBonMoment;
}): PropositionDuBonMoment[] {
  const reglage = o.reglage;
  if (!reglage.actif) return [];
  const produitDe = new Map((o.produits ?? []).map((p) => [p.id, p]));
  const soinDe = new Map((o.soins ?? []).map((s) => [s.id, s]));
  const rachetes = produitsRachetes(o.achats ?? []);
  const pour = new Set((o.pourIds ?? []).filter(Boolean));
  const horsDuJour = new Set(o.piecesDuJour ?? []);
  const siens = (o.achats ?? []).filter((a) => pour.has(a.clientId) && !horsDuJour.has(a.pieceId) && a.jour <= o.jour);
  const dernierAchat = new Map<string, string>();
  for (const a of siens) if (!dernierAchat.has(a.produitId) || a.jour > dernierAchat.get(a.produitId)!) dernierAchat.set(a.produitId, a.jour);
  const duree = (id: string) => dureeDUsage(id, reglage, rachetes);
  /** Acheté dans sa durée d'usage (soixante jours pour ce qui ne se finit pas). */
  const recent = (id: string): boolean => {
    const d = dernierAchat.get(id);
    if (!d) return false;
    const age = joursDuBonMoment(d, o.jour);
    const n = duree(id) > 0 ? duree(id) : DUREE_D_USAGE_PAR_DEFAUT_JOURS;
    return age !== null && age < n;
  };
  const proposable = (id: string): ProduitDuBonMoment | null => {
    const p = produitDe.get(id);
    if (!p || !(Math.round(Number(p.xof) || 0) > 0) || !String(p.nom ?? '').trim()) return null;
    if (CATEGORIES_JAMAIS_PROPOSEES.includes(String(p.categoryId ?? '')) || reglage.jamais.includes(id)) return null;
    if (!o.seVend(id) || recent(id)) return null;
    return p;
  };
  const rendu: PropositionDuBonMoment[] = [];
  const pris = new Set<string>();
  const pose = (x: PropositionDuBonMoment) => {
    if (rendu.length >= PROPOSITIONS_AU_PLUS || pris.has(x.id)) return;
    pris.add(x.id);
    rendu.push(x);
  };
  const produitDit = (p: ProduitDuBonMoment) => String(p.nom).replace(/\s+/g, ' ').trim();

  /* (a) LA RECETTE DU SOIN DU JOUR. */
  const ficheDe = new Map((o.fiches ?? []).map((f) => [f.id, f]));
  const produitDeLaFiche = (ficheId: string): string => {
    const f = ficheDe.get(ficheId);
    if (!f) return '';
    if (f.catalogProductId) return String(f.catalogProductId);
    if (!f.modeleId) return '';
    const soeur = (o.fiches ?? []).filter((x) => x.id !== f.id && x.modeleId === f.modeleId && x.actif !== false && !!x.catalogProductId)
      .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))[0];
    return soeur ? String(soeur.catalogProductId) : '';
  };
  for (const sid of o.serviceIds ?? []) {
    const nomDuSoin = nomCourtDuBonMoment(soinDe.get(sid)?.nom ?? '');
    const ids = [...new Set((o.recettes ?? []).filter((r) => r.serviceId === sid).map((r) => produitDeLaFiche(r.produitId)).filter(Boolean))]
      .map((id) => proposable(id)).filter((p): p is ProduitDuBonMoment => !!p)
      .sort((x, y) => produitDit(x).localeCompare(produitDit(y)));
    for (const p of ids) {
      pose({
        genre: 'produit', id: p.id, nom: produitDit(p), xof: Math.round(Number(p.xof)), regle: 'recette',
        raison: nomDuSoin ? `Employé pendant son soin du jour (${nomDuSoin}).` : 'Employé pendant son soin du jour.',
        raisonCliente: o.enfant ? 'Le produit du soin d’aujourd’hui.' : 'Le produit de votre soin d’aujourd’hui.',
      });
    }
  }

  /* (b) CE QUI DOIT ÊTRE FINI : le plus récemment terminé d'abord. */
  const finis = [...dernierAchat.entries()]
    .map(([id, d]) => ({ id, d, age: joursDuBonMoment(d, o.jour), n: duree(id) }))
    .filter((x) => x.n > 0 && x.age !== null && x.age >= x.n && x.age <= FINI_DEPUIS_AU_PLUS_JOURS)
    .sort((x, y) => (x.age! - x.n) - (y.age! - y.n) || (x.id < y.id ? -1 : 1));
  for (const x of finis) {
    const p = proposable(x.id);
    if (!p) continue;
    const le = dateDuBonMoment(x.d, o.jour);
    pose({
      genre: 'produit', id: p.id, nom: produitDit(p), xof: Math.round(Number(p.xof)), regle: 'fini',
      raison: `Acheté le ${le} : il dure environ ${x.n} jours.`,
      raisonCliente: `Votre ${produitDit(p)} date du ${le} : il doit toucher à sa fin.`,
    });
  }

  /* (c) LE COMPAGNON : jamais sur la fiche d'un enfant. */
  if (!o.enfant) {
    for (const c of reglage.compagnons) {
      if (rendu.length >= PROPOSITIONS_AU_PLUS) break;
      const joursSi = new Set<string>();
      let dejaEu = (o.serviceIds ?? []).includes(c.alors);
      for (const v of o.venues ?? []) {
        if (v.serviceIds.some((s) => c.si.includes(s))) joursSi.add(v.jour);
        if (v.serviceIds.includes(c.alors)) dejaEu = true;
      }
      if ((o.serviceIds ?? []).some((s) => c.si.includes(s))) joursSi.add(o.jour);
      for (const a of (o.achats ?? []).filter((x) => pour.has(x.clientId))) {
        if (c.si.includes(a.produitId)) joursSi.add(a.jour);
        if (a.produitId === c.alors) dejaEu = true;
      }
      if (dejaEu || joursSi.size < c.fois) continue;
      const si = c.si.map((id) => nomCourtDuBonMoment(soinDe.get(id)?.nom ?? produitDe.get(id)?.nom ?? '')).find(Boolean) ?? '';
      const fois = `${joursSi.size} fois`;
      const soin = soinDe.get(c.alors);
      if (soin) {
        if (soin.archive) continue;
        const nom = auMilieuDuBonMoment(nomCourtDuBonMoment(soin.nom));
        pose({
          genre: 'soin', id: soin.id, nom: soin.nom, xof: 0, regle: 'compagnon',
          raison: si ? `${si} ${fois}, jamais ${nom} : pour sa prochaine venue.` : `Jamais ${nom} : pour sa prochaine venue.`,
          raisonCliente: si ? `Vous avez pris ${si} ${fois}, jamais ${nom}. À votre prochaine venue, demandez-le à l’accueil.` : `À votre prochaine venue, demandez ${nom} à l’accueil.`,
        });
        continue;
      }
      const p = proposable(c.alors);
      if (!p) continue;
      const nomP = auMilieuDuBonMoment(produitDit(p));
      pose({
        genre: 'produit', id: p.id, nom: produitDit(p), xof: Math.round(Number(p.xof)), regle: 'compagnon',
        raison: si ? `${si} ${fois}, jamais ${nomP}.` : `Jamais ${nomP}.`,
        raisonCliente: si ? `Vous avez pris ${si} ${fois}, jamais ${nomP}.` : `Vous n’avez jamais pris ${nomP}.`,
      });
    }
  }
  return rendu;
}

/** NOTER CE QUI A ÉTÉ PROPOSÉ, à une place : les identifiants s'ajoutent, le
    premier jour reste. Rend la même valeur quand rien n'est neuf (rien à
    écrire). */
export function noteLaProposition(avant: unknown, ou: PlaceDuBonMoment, ids: readonly string[], le: string): PropositionsNotees {
  const a: PropositionsNotees = avant && typeof avant === 'object' && !Array.isArray(avant) ? (avant as PropositionsNotees) : {};
  const deja = a[ou] && typeof a[ou] === 'object' ? a[ou]! : undefined;
  const avantIds = idsDuBonMoment(deja?.ids);
  const neufs = idsDuBonMoment(ids).filter((id) => !avantIds.includes(id));
  if (!neufs.length) return a;
  return { ...a, [ou]: { le: typeof deja?.le === 'string' && deja.le ? deja.le : le, ids: [...avantIds, ...neufs] } };
}
/* ⟨/la-gamme-au-bon-moment⟩ */

/* ── La mesure (le Trône seul) ──────────────────────────────────────────── */

export type MesureDuBonMoment = {
  mois: string;
  fauteuil: { proposes: number; ajoutes: number };
  page: { proposes: number; ajoutes: number };
  soins: { proposes: number; pris: number };
};

/** Une ligne de la page « Régler » porte cet identifiant (regler-la-seance). */
export const estUneLigneDeLaPage = (ligneId: unknown, produitId: string): boolean => ligneId === `gam-${produitId}`;

/** LE MOIS DE LA GAMME AU BON MOMENT : par rendez-vous de ce mois (AAAA-MM),
    ce qui a été proposé au fauteuil et sur la page, et ce qui est entré sur
    sa pièce (une ligne de la page porte `gam-<produit>`, celles du comptoir
    non) ; un soin proposé est « pris » quand un rendez-vous suivant, non
    annulé, le porte. */
export function mesureDuMois(o: {
  mois: string;
  rdvs: readonly { id: string; clientId: string; date: string; status?: string; serviceIds?: readonly string[]; invoiceId?: string; gammeAuBonMoment?: PropositionsNotees }[];
  pieces: readonly { id: string; apptId?: string; kind?: string; status?: string; lines?: readonly { id?: string; produitId?: string }[] }[];
  /** Les prestations du catalogue : un identifiant proposé qui en est une est un soin. */
  soinIds: ReadonlySet<string>;
}): MesureDuBonMoment {
  const m: MesureDuBonMoment = { mois: o.mois, fauteuil: { proposes: 0, ajoutes: 0 }, page: { proposes: 0, ajoutes: 0 }, soins: { proposes: 0, pris: 0 } };
  for (const r of o.rdvs ?? []) {
    const n = r.gammeAuBonMoment;
    if (!n || !String(r.date ?? '').startsWith(o.mois)) continue;
    const lignes = (o.pieces ?? [])
      .filter((p) => (p.apptId === r.id || p.id === r.invoiceId) && p.kind !== 'devis' && p.status !== 'refusée' && p.status !== 'brouillon')
      .flatMap((p) => p.lines ?? []);
    const soins = new Set<string>();
    for (const ou of ['fauteuil', 'page'] as const) {
      for (const id of n[ou]?.ids ?? []) {
        if (o.soinIds.has(id)) { soins.add(id); continue; }
        m[ou].proposes += 1;
        const entre = lignes.some((l) => l.produitId === id && (ou === 'page' ? estUneLigneDeLaPage(l.id, id) : !estUneLigneDeLaPage(l.id, id)));
        if (entre) m[ou].ajoutes += 1;
      }
    }
    for (const id of soins) {
      m.soins.proposes += 1;
      const ensuite = (o.rdvs ?? []).some((x) => x.id !== r.id && x.clientId === r.clientId && x.date > r.date && x.status !== 'annulé' && (x.serviceIds ?? []).includes(id));
      if (ensuite) m.soins.pris += 1;
    }
  }
  return m;
}

/** CE QUE LA MAISON A VU RACHETER, produit par produit : les écarts (en
    jours) entre deux achats d'une même cliente, et leur médiane. Le réglage
    l'affiche à côté de la durée d'usage, pour la poser en connaissance. */
export function rachatsObserves(achats: readonly AchatDuBonMoment[]): Map<string, { ecarts: number[]; mediane: number }> {
  const jours = new Map<string, Set<string>>();
  for (const a of achats ?? []) {
    const cle = `${a.produitId}\u0000${a.clientId}`;
    jours.set(cle, (jours.get(cle) ?? new Set<string>()).add(a.jour));
  }
  const ecarts = new Map<string, number[]>();
  for (const [cle, j] of jours) {
    const tries = [...j].sort();
    for (let i = 1; i < tries.length; i += 1) {
      const e = joursDuBonMoment(tries[i - 1], tries[i]);
      if (e !== null && e > 0) ecarts.set(cle.split('\u0000')[0], [...(ecarts.get(cle.split('\u0000')[0]) ?? []), e]);
    }
  }
  const rendu = new Map<string, { ecarts: number[]; mediane: number }>();
  for (const [id, e] of ecarts) {
    const s = [...e].sort((x, y) => x - y);
    const k = Math.floor(s.length / 2);
    rendu.set(id, { ecarts: s, mediane: s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2) });
  }
  return rendu;
}

const combien = (n: number, un: string, plusieurs: string): string => (n === 0 ? `aucun ${un}` : `${n} ${n > 1 ? plusieurs : un}`);

/** LA LIGNE DE STOCK & ACHATS : ce que le mois a proposé, et ce qui est entré. */
export function phraseDeLaMesure(m: MesureDuBonMoment, moisDit: string): string {
  const rien = m.fauteuil.proposes + m.page.proposes + m.soins.proposes === 0;
  if (rien) return `${moisDit} : rien n’a encore été proposé.`;
  const morceaux = [
    `au fauteuil, ${combien(m.fauteuil.proposes, 'produit proposé', 'produits proposés')}, ${combien(m.fauteuil.ajoutes, 'ajouté', 'ajoutés')}`,
    `sur la page « Régler », ${combien(m.page.proposes, 'proposé', 'proposés')}, ${combien(m.page.ajoutes, 'ajouté', 'ajoutés')}`,
  ];
  if (m.soins.proposes > 0) morceaux.push(`${combien(m.soins.proposes, 'soin proposé', 'soins proposés')}, ${m.soins.pris === 0 ? 'aucun pris' : `${m.soins.pris} pris`} depuis`);
  return `${moisDit} : ${morceaux.join(' ; ')}.`;
}
