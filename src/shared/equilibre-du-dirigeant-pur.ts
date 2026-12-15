/* ══ L'ÉQUILIBRE DU DIRIGEANT · 15 décembre 2026 ══════════════════════════
   Cahier des charges de Yéman du 10 décembre 2026 (« Équilibre financier du
   dirigeant », puis « la dîme »), maquette `public/maquette-l-equilibre-du-
   dirigeant.html` (artefact 5k1xMmrvYjEdomUQVdwiDB, v3), six arbitrages
   tranchés au sélecteur le 10 décembre, « construis » le 15.

   LE PARTI PRIS. Un logiciel de comptabilité demande de séparer avant de
   gérer ; le Trône part des finances mêlées et construit la séparation. Chaque
   dépense porte DEUX AXES, qu'on ne confond plus :
     · D'OÙ VIENT L'ARGENT (la provenance) : une caisse de la Maison, l'argent
       personnel (avancé de sa poche, le MoMo perso), ou la Caisse du foyer ;
     · OÙ IL VA VRAIMENT (la destination) : la Maison, le foyer, ou les deux
       (mixte, par parts).
   Une dépense payée par la caisse n'est pas forcément une charge ; une
   dépense payée de sa poche peut en être une. Le croisement dit le geste :

                      │ Maison MND                  │ Le foyer
     ─────────────────┼─────────────────────────────┼──────────────────────────
     caisse Maison    │ charge                      │ prélèvement, pas une charge
     argent personnel │ charge avancée, à rembourser│ hors de la Maison
     mixte            │ parts, chacune sa destination (le paiement partagé)

   QUI PORTE (arbitrage 1) : Opale reçoit, Grenat calcule et classe, Saphir
   rend compte. CE QUI ENTRE AU TRÔNE POUR LE FOYER (arbitrage 2) : des
   montants et des motifs, dans les registres réservés au souverain ; jamais un
   nom, un papier, une conversation. LA DÎME (complément) : 10 % du résultat
   réel de la Maison, réservée AVANT La Cour, Le Grenier et la rémunération ;
   un mois nul ou négatif n'en porte pas ; jamais une charge, jamais comptée
   deux fois.

   CE FICHIER EST PUR : ni magasin, ni base, ni horloge. L'écran lit, Grenat
   relit à 19 h, ce module tranche. Le bloc ⟨equilibre⟩ est recopié dans la
   fonction cloture-du-jour ; le banc compare les deux. */

/* ⟨equilibre⟩ */

export const VERSION_DE_L_EQUILIBRE = '2026-12-15-d';

/** La clé du document (table `documents`), réservée au souverain (0291). */
export const CLE_DE_L_EQUILIBRE = 'mnd_equilibre_du_dirigeant';

/** Le taux de la dîme quand rien n'est réglé : 10 %. */
export const TAUX_DE_LA_DIME_PAR_DEFAUT = 10;

/** Au-dessous de cette confiance, une dépense attend un mot de la direction. */
export const CONFIANCE_SUFFISANTE = 80;

export type Provenance = 'maison' | 'perso' | 'foyer';
export type Destination = 'maison' | 'foyer' | 'mixte';
export type ParQui = 'Grenat' | 'Opale' | 'direction' | 'regle';

/** Une part d'une dépense mixte : sa destination et sa part en pour cent. Les parts font 100. */
export type PartDuClassement = { destination: 'maison' | 'foyer'; pct: number; motif?: string };

/** LE CLASSEMENT D'UNE DÉPENSE, écrit dans `data.classement` (aucune migration).
    Il se relit toujours : qui l'a posé, quand, avec quelle confiance, et ce
    qu'il remplace (`avant`), pour qu'aucune recatégorisation ne soit muette. */
export type Classement = {
  provenance: Provenance;
  destination: Destination;
  /** Le motif du foyer (École, Santé, Nourriture…), quand la destination est le foyer ou mixte. */
  motif?: string;
  sousMotif?: string;
  parts?: PartDuClassement[];
  parQui: ParQui;
  /** L'instant du classement, ISO. */
  le: string;
  /** 0 à 100. La direction vaut 100. */
  confiance: number;
  /** La règle apprise qui a parlé, s'il y en a une. */
  regleId?: string;
  /** Le classement qu'il remplace, en clair. */
  avant?: { provenance: Provenance; destination: Destination; motif?: string; parQui: ParQui; le: string };
};

/** UNE RÈGLE APPRISE : la direction a tranché une fois, Grenat réemploie. */
export type RegleApprise = {
  id: string;
  /** Les mots-clés, à plat (sans accents, minuscules). Tous doivent être dans le libellé. */
  mots: string[];
  destination: Destination;
  motif?: string;
  parts?: PartDuClassement[];
  apprisLe: string;
  /** Combien de fois elle a servi. */
  fois: number;
};

/** L'estimation de la dîme d'un mois, telle que tenue au fil des jours. */
export type DimeDuMois = {
  /** aaaa-mm */
  mois: string;
  resultatReelXof: number;
  dimeXof: number;
  taux: number;
  /** « estimee » tant que le mois court ; « arretee » à la clôture du mois (lot 2). */
  etat: 'estimee' | 'arretee';
  calculeeLe: string;
  calculeePar: ParQui | string;
  /* Lot 2 (shared/la-dime-pur.ts) : la maison du calcul, l'arrêt (qui, quand,
     l'arrêt d'avant quand la direction arrête de nouveau), le rappel du 1er. */
  branchId?: string;
  arreteeLe?: string;
  arreteePar?: string;
  avant?: { dimeXof: number; resultatReelXof: number; arreteeLe?: string; arreteePar?: string };
  rappelLe?: string;
};

/** LOT 2 · UNE ENVELOPPE DU FOYER : un nom, un rythme, un montant (par mois,
    ou par an pour l'annuel et le saisonnier, mensualisés en provision). */
export type RythmeDEnveloppe = 'mensuel-fixe' | 'mensuel-variable' | 'annuel' | 'saisonnier';
export type EnveloppeDuFoyer = {
  id: string;
  nom: string;
  /** Le motif du foyer qu'elle couvre (pour relire l'observé). */
  motif?: string;
  /** L'argent de poche nommé : le bénéficiaire des prélèvements. */
  pour?: string;
  rythme: RythmeDEnveloppe;
  montantXof: number;
  /** Les mois (1 à 12) où l'annuel ou le saisonnier tombe. */
  moisDuGros?: number[];
  niveau: 'essentielle' | 'equilibre' | 'confort';
};

/** LE DOCUMENT `mnd_equilibre_du_dirigeant` : le taux, les règles apprises, la
    dîme par mois ; au lot 2, les enveloppes du foyer et ce que le versement
    reprend par défaut (la paroisse, le moyen). */
export type EquilibreDuDirigeant = {
  version: 1;
  tauxDime: number;
  regles: RegleApprise[];
  dimes: DimeDuMois[];
  enveloppes?: EnveloppeDuFoyer[];
  paroisse?: string;
  moyen?: string;
};

export const EQUILIBRE_PAR_DEFAUT: EquilibreDuDirigeant = { version: 1, tauxDime: TAUX_DE_LA_DIME_PAR_DEFAUT, regles: [], dimes: [] };

/** Le taux réglé, borné de 0 à 100 ; sinon le défaut. */
export const tauxDeLaDime = (doc: Partial<EquilibreDuDirigeant> | null | undefined): number => {
  const t = Number(doc?.tauxDime);
  return Number.isFinite(t) && t >= 0 && t <= 100 ? t : TAUX_DE_LA_DIME_PAR_DEFAUT;
};

/* ── LES MOTS ─────────────────────────────────────────────────────────────── */

/** Sans accents, en minuscules, l'apostrophe droite. (La même règle que la phrase.) */
export const aPlat = (s: unknown): string => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[’`´]/g, "'").replace(/[  \t]/g, ' ');

export const motsDe = (s: unknown): string[] => aPlat(s).split(/[^a-z0-9]+/).filter(Boolean);

/** LES MOTS DU FOYER et le motif qu'ils disent (les motifs de Maison & Foyer :
    `MOTIFS_FOYER_SEED`). Ce qui n'y est pas ne se devine pas, Grenat demande.

    DEUX SORTES DE MOTS. Les SÛRS ne parlent que de la famille (l'école, la
    crèche, la nounou, le pédiatre, « le foyer ») : ce sont ceux que la phrase
    refusait déjà à l'équipe, et Opale avec elle. Les PROBABLES parlent souvent
    du foyer mais aussi du salon (le marché, les courses, la pharmacie, une
    consultation) : ils ne se lisent foyer que sous la main du souverain, et
    sur une dépense déjà au registre ils ne font qu'une proposition à trancher,
    jamais une charge retirée en silence. */
export const MOTS_DU_FOYER: ReadonlyArray<{ mots: readonly string[]; motif: string; sousMotif?: string; sur: boolean }> = [
  { mots: ['ecole', 'ecoles', 'scolarite', 'scolaire', 'scolaires'], motif: 'École', sousMotif: 'Scolarité', sur: true },
  { mots: ['cantine'], motif: 'École', sousMotif: 'Cantine', sur: true },
  { mots: ['creche', 'garderie', 'nounou'], motif: 'Maison', sousMotif: 'Entretien', sur: true },
  { mots: ['pediatre'], motif: 'Santé', sousMotif: 'Consultation', sur: true },
  { mots: ['pharmacie', 'medicament', 'medicaments'], motif: 'Santé', sousMotif: 'Pharmacie', sur: false },
  { mots: ['medecin', 'docteur', 'hopital', 'clinique', 'consultation'], motif: 'Santé', sousMotif: 'Consultation', sur: false },
  { mots: ['analyses', 'laboratoire'], motif: 'Santé', sousMotif: 'Analyses', sur: false },
  { mots: ['cahiers'], motif: 'École', sousMotif: 'Fournitures', sur: false },
  { mots: ['marche', 'legumes', 'poisson', 'viande', 'riz', 'tomates', 'provisions'], motif: 'Nourriture', sousMotif: 'Marché', sur: false },
  { mots: ['supermarche', 'erevan', 'courses'], motif: 'Nourriture', sousMotif: 'Supermarché', sur: false },
  { mots: ['restaurant', 'resto'], motif: 'Nourriture', sousMotif: 'Restaurant', sur: false },
  { mots: ['enfants', 'maman', 'papa'], motif: 'Divers', sur: false },
  /* En dernier : un motif nommé ailleurs dans la phrase passe devant (« marché,
     caisse du foyer » est de la Nourriture). */
  { mots: ['foyer', 'famille'], motif: 'Divers', sur: true },
];

/** Les mots qui disent « pour la Maison » quand ils accompagnent un mot du foyer
    (« marché pour le salon ») : la Maison l'emporte. */
const MOTS_DE_LA_MAISON = new Set(['salon', 'maison', 'mnd', 'atelier', 'clientes', 'cliente', 'rituel', 'fauteuil']);

/** Les mots souvent MIXTES : Grenat propose moitié-moitié et demande. */
export const MOTS_MIXTES: ReadonlyArray<{ mots: readonly string[]; motif: string }> = [
  { mots: ['carburant', 'essence', 'gasoil'], motif: 'Transport' },
  { mots: ['telephone', 'credit', 'forfait', 'data', 'internet', 'wifi'], motif: 'Maison' },
  { mots: ['electricite', 'sbee', 'eau', 'soneb'], motif: 'Maison' },
];

/** Le motif du foyer que disent les mots, s'ils en disent un, et s'il est sûr.
    Un mot de la Maison à côté (« pour le salon ») : rien. `seulementSur` : les
    mots probables se taisent (l'équipe, Opale). */
export function motifDuFoyerDesMots(
  mots: readonly string[], o: { seulementSur?: boolean } = {},
): { motif: string; sousMotif?: string; sur: boolean } | null {
  if (mots.some((m) => MOTS_DE_LA_MAISON.has(m) && m !== 'maison')) return null;
  for (const l of MOTS_DU_FOYER) {
    if (o.seulementSur && !l.sur) continue;
    if (mots.some((m) => l.mots.includes(m))) return { motif: l.motif, ...(l.sousMotif ? { sousMotif: l.sousMotif } : {}), sur: l.sur };
  }
  return null;
}

/** Un mot mixte dans le libellé : le motif du foyer de la part foyer. */
export function motifMixteDesMots(mots: readonly string[]): string | null {
  for (const l of MOTS_MIXTES) if (mots.some((m) => l.mots.includes(m))) return l.motif;
  return null;
}

/** La règle apprise qui parle : tous ses mots dans le libellé ; la plus précise (le plus de mots) d'abord. */
export function regleQuiParle(libelle: unknown, regles: readonly RegleApprise[]): RegleApprise | null {
  const mots = new Set(motsDe(libelle));
  const candidates = regles
    .filter((r) => Array.isArray(r.mots) && r.mots.length > 0 && r.mots.every((m) => mots.has(aPlat(m))))
    .sort((a, b) => b.mots.length - a.mots.length || String(b.apprisLe).localeCompare(String(a.apprisLe)));
  return candidates[0] ?? null;
}

/* ── LA PROVENANCE ──────────────────────────────────────────────────────── */

export type CaisseLue = { name: string; role?: string; horsBilan?: boolean };

/** La dépense telle que la règle la lit : rien de plus que ce qu'il faut. */
export type DepenseAClasser = {
  id: string;
  label?: string;
  category?: string;
  subcategory?: string;
  cashbox?: string;
  avancee?: boolean;
  horsMaison?: boolean;
  classement?: Classement | null;
};

const MOTS_DU_PRIVE = /\b(prive|privee|perso|personnel)\b/;

/** D'OÙ VIENT L'ARGENT. Avancé de sa poche : personnel. Une caisse du foyer
    (rôle `foyer` ou hors bilan) : le foyer. Une caisse dont le nom dit
    « perso » ou « privé » : personnel. Sinon : la Maison. */
export function provenanceDe(e: Pick<DepenseAClasser, 'cashbox' | 'avancee'>, caisses: readonly CaisseLue[]): Provenance {
  if (e.avancee) return 'perso';
  const nom = String(e.cashbox ?? '').trim();
  const c = caisses.find((x) => x.name === nom);
  if (c && (c.role === 'foyer' || c.horsBilan)) return 'foyer';
  if (MOTS_DU_PRIVE.test(aPlat(nom))) return 'perso';
  return 'maison';
}

/* ── LE CLASSEMENT PROPOSÉ ──────────────────────────────────────────────── */

export type ContexteDuClassement = {
  caisses: readonly CaisseLue[];
  regles: readonly RegleApprise[];
  /** L'instant, ISO. */
  maintenant: string;
  parQui?: 'Grenat' | 'Opale';
};

/** CE QUE GRENAT PROPOSE pour une dépense. Déterministe : la même dépense, le
    même classement. La direction tranche ce qui est en dessous de la
    confiance suffisante.
      · déjà « hors Maison » : le foyer, sûr (la direction l'a cochée) ;
      · une règle apprise qui parle : ce qu'elle dit, sûr ;
      · un mot du foyer dans le libellé : le foyer et son motif, assez sûr ;
      · un mot mixte : moitié-moitié, à répartir ;
      · sinon : la Maison, dans sa catégorie, sûr si la catégorie est connue. */
export function classementPropose(e: DepenseAClasser, ctx: ContexteDuClassement): Classement {
  const parQui: ParQui = ctx.parQui ?? 'Grenat';
  const provenance = provenanceDe(e, ctx.caisses);
  const mots = motsDe(`${e.label ?? ''} ${e.subcategory ?? ''}`);
  const base = { provenance, parQui, le: ctx.maintenant };
  if (e.horsMaison) {
    const m = motifDuFoyerDesMots(mots);
    return { ...base, destination: 'foyer', motif: m?.motif ?? 'Divers', ...(m?.sousMotif ? { sousMotif: m.sousMotif } : {}), confiance: m ? 95 : 85 };
  }
  const regle = regleQuiParle(e.label, ctx.regles);
  if (regle) {
    return {
      ...base, destination: regle.destination, ...(regle.motif ? { motif: regle.motif } : {}),
      ...(regle.parts ? { parts: regle.parts.map((p) => ({ ...p })) } : {}),
      parQui: 'regle', confiance: 92, regleId: regle.id,
    };
  }
  /* Un mot sûr, ou un mot probable payé par la Caisse du foyer : le foyer,
     assez sûr pour compter. Un mot probable payé par la Maison ou de sa poche :
     une proposition à trancher. */
  const foyer = motifDuFoyerDesMots(mots);
  if (foyer) return { ...base, destination: 'foyer', motif: foyer.motif, ...(foyer.sousMotif ? { sousMotif: foyer.sousMotif } : {}), confiance: foyer.sur || provenance === 'foyer' ? 82 : 60 };
  const mixte = motifMixteDesMots(mots);
  if (mixte) {
    return { ...base, destination: 'mixte', motif: mixte, parts: [{ destination: 'maison', pct: 50 }, { destination: 'foyer', pct: 50, motif: mixte }], confiance: 50 };
  }
  const categorieConnue = Boolean(String(e.category ?? '').trim()) && aPlat(e.category) !== 'divers';
  return { ...base, destination: 'maison', confiance: categorieConnue ? 90 : 70 };
}

/** Le classement qui vaut pour une dépense : celui qu'elle porte, sinon la proposition. */
export const classementDe = (e: DepenseAClasser, ctx: ContexteDuClassement): Classement =>
  e.classement && e.classement.destination ? e.classement : classementPropose(e, ctx);

/** Les parts font-elles 100, chacune entre 0 et 100 ? */
export const partsValides = (parts: readonly PartDuClassement[] | undefined): boolean =>
  Array.isArray(parts) && parts.length >= 2
  && parts.every((p) => Number.isFinite(p.pct) && p.pct >= 0 && p.pct <= 100 && (p.destination === 'maison' || p.destination === 'foyer'))
  && parts.reduce((s, p) => s + p.pct, 0) === 100;

/** LA PART DE LA MAISON, de 0 à 1 : ce qui est une charge. */
export function partMaison(c: Pick<Classement, 'destination' | 'parts'>): number {
  if (c.destination === 'maison') return 1;
  if (c.destination === 'foyer') return 0;
  if (!partsValides(c.parts)) return 0.5;
  return (c.parts ?? []).filter((p) => p.destination === 'maison').reduce((s, p) => s + p.pct, 0) / 100;
}

/** LA PART DE LA MAISON QUE LES CHIFFRES RETIENNENT. Une proposition en
    dessous de la confiance suffisante, que la direction n'a pas tranchée,
    reste une charge entière : rien ne sort des charges tant que personne n'a
    rien dit. Tranchée, ou assez sûre, elle compte selon sa part. */
export const partMaisonRetenue = (c: Pick<Classement, 'destination' | 'parts' | 'confiance' | 'parQui'>): number =>
  c.parQui !== 'direction' && !(c.confiance >= CONFIANCE_SUFFISANTE) ? 1 : partMaison(c);

/* ── LE PRÉLÈVEMENT MIROIR ─────────────────────────────────────────────── */

/** Une dépense tranchée « foyer » ou « mixte » à l'écran laisse un prélèvement
    au journal du foyer, pour que Maison & Foyer le voie contre son enveloppe.
    Ce prélèvement est le MIROIR de la dépense : les chiffres de l'équilibre le
    sautent, la dépense le compte déjà. Son identifiant le dit. */
export const PREFIXE_DU_MIROIR = 'plv-eq-';
export const idDuMiroir = (depenseId: string): string => `${PREFIXE_DU_MIROIR}${depenseId}`;
export const estUnMiroir = (id: unknown): boolean => String(id ?? '').startsWith(PREFIXE_DU_MIROIR);

/** UN PRÉLÈVEMENT QUI VERSE LA DÎME (lot 2 ; la règle d'`estUneDime`,
    shared/la-dime-pur.ts) : réservée avant la rémunération, la dîme n'est ni
    ce que le foyer a pris, ni son besoin. Jamais comptée deux fois. */
export const estUnVersementDeDime = (p: { id?: unknown; motif?: unknown }): boolean =>
  String(p.id ?? '').startsWith('plv-dime-') || aPlat(p.motif).trim() === 'dime';

/** LE CLASSEMENT TRANCHÉ PAR LA DIRECTION : confiance 100, l'ancien gardé en clair. */
export function classementTranche(
  avant: Classement | null | undefined,
  choix: { provenance?: Provenance; destination: Destination; motif?: string; sousMotif?: string; parts?: PartDuClassement[] },
  maintenant: string,
): Classement {
  const parts = choix.destination === 'mixte' ? (partsValides(choix.parts) ? choix.parts : [{ destination: 'maison' as const, pct: 50 }, { destination: 'foyer' as const, pct: 50 }]) : undefined;
  return {
    provenance: choix.provenance ?? avant?.provenance ?? 'maison',
    destination: choix.destination,
    ...(choix.motif ? { motif: choix.motif } : {}),
    ...(choix.sousMotif ? { sousMotif: choix.sousMotif } : {}),
    ...(parts ? { parts } : {}),
    parQui: 'direction',
    le: maintenant,
    confiance: 100,
    ...(avant ? { avant: { provenance: avant.provenance, destination: avant.destination, ...(avant.motif ? { motif: avant.motif } : {}), parQui: avant.parQui, le: avant.le } } : {}),
  };
}

/** LA RÈGLE QU'ON APPREND d'un classement tranché : les mots du libellé (sans
    les petits mots), la destination, le motif, les parts. Rien à apprendre d'un
    libellé sans mot ; rien non plus si la direction a dit « la Maison » sur une
    catégorie connue (c'est déjà la règle de fond). */
const PETITS_MOTS = new Set(['le', 'la', 'les', 'de', 'du', 'des', 'un', 'une', 'et', 'a', 'au', 'aux', 'pour', 'par', 'en', 'sur', 'avec', 'chez', 'ce', 'cet', 'cette', 'paye', 'payee', 'f', 'fcfa', 'cfa']);
export function regleApprise(libelle: unknown, c: Classement, id: string): RegleApprise | null {
  const mots = [...new Set(motsDe(libelle).filter((m) => !PETITS_MOTS.has(m) && !/^\d+$/.test(m)))].slice(0, 4);
  if (!mots.length) return null;
  if (c.destination === 'maison') return null;
  return {
    id, mots, destination: c.destination, ...(c.motif ? { motif: c.motif } : {}),
    ...(c.parts ? { parts: c.parts.map((p) => ({ ...p })) } : {}),
    apprisLe: c.le, fois: 0,
  };
}

/** Les règles après qu'on en a appris une : la même liste de mots remplace l'ancienne. */
export function avecLaRegle(regles: readonly RegleApprise[], r: RegleApprise | null): RegleApprise[] {
  if (!r) return [...regles];
  const cle = r.mots.join(' ');
  return [...regles.filter((x) => x.mots.join(' ') !== cle), r];
}

/* ── À CLASSER ──────────────────────────────────────────────────────────── */

export type GesteAClasser = 'Classer' | 'Répartir' | 'Nommer';

export type LigneAClasser = {
  id: string;
  geste: GesteAClasser;
  classement: Classement;
  montantXof: number;
};

/** Une dépense du mois attend un mot quand son classement n'est pas de la
    direction et que sa confiance ne suffit pas : mixte à répartir, le reste à
    classer ; le foyer sans motif, à nommer. */
export function ligneAClasser(e: DepenseAClasser & { montantXof: number }, ctx: ContexteDuClassement): LigneAClasser | null {
  const c = classementDe(e, ctx);
  if (c.parQui === 'direction') return null;
  if (c.destination === 'mixte' && !(c.confiance >= CONFIANCE_SUFFISANTE)) return { id: e.id, geste: 'Répartir', classement: c, montantXof: e.montantXof };
  if (c.destination === 'foyer' && !c.motif) return { id: e.id, geste: 'Nommer', classement: c, montantXof: e.montantXof };
  if (c.confiance >= CONFIANCE_SUFFISANTE) return null;
  return { id: e.id, geste: 'Classer', classement: c, montantXof: e.montantXof };
}

/* ── LES CHIFFRES DU MOIS ───────────────────────────────────────────────── */

/** Une dépense du mois avec ce qu'elle pèse ce mois (occurrences comprises, comme `depensesDuMois`). */
export type DepenseDuMois = DepenseAClasser & { montantDuMoisXof: number };

/** Un prélèvement du foyer tel que la règle le lit. */
export type PrelevementLu = { id?: string; amountXof: number; provenance?: Provenance | null; motif?: string };

/** LES CHARGES RÉELLES : la part Maison de chaque dépense, selon son classement.
    Une dépense sans classement et sans « hors Maison » compte entière (la règle
    d'hier) ; une proposition incertaine aussi (`partMaisonRetenue`) : rien ne
    disparaît des charges tant que la direction n'a rien dit, sauf ce que les
    mots sûrs du foyer disent clairement. */
export function chargesReelles(depenses: readonly DepenseDuMois[], ctx: ContexteDuClassement): number {
  return Math.round(depenses.reduce((s, e) => s + e.montantDuMoisXof * partMaisonRetenue(classementDe(e, ctx)), 0));
}

/** CE QUE LE FOYER A PRIS À LA MAISON ce mois : les prélèvements (hors ceux
    payés d'argent personnel ou du foyer, hors les miroirs), et la part foyer
    des dépenses payées par une caisse de la Maison. */
export function prisParLeFoyer(depenses: readonly DepenseDuMois[], prelevements: readonly PrelevementLu[], ctx: ContexteDuClassement): number {
  const desDepenses = depenses.reduce((s, e) => {
    const c = classementDe(e, ctx);
    if (c.provenance !== 'maison') return s;
    return s + e.montantDuMoisXof * (1 - partMaisonRetenue(c));
  }, 0);
  const desPrelevements = prelevements
    .filter((p) => !estUnMiroir(p.id) && p.provenance !== 'perso' && p.provenance !== 'foyer' && !estUnVersementDeDime(p))
    .reduce((s, p) => s + (Number(p.amountXof) || 0), 0);
  return Math.round(desDepenses + desPrelevements);
}

/** LES AVANCES PERSONNELLES pour la Maison : payé de sa poche, destiné à la Maison (sa part). */
export const avancesPersonnelles = (depenses: readonly DepenseDuMois[], ctx: ContexteDuClassement): number =>
  Math.round(depenses.reduce((s, e) => {
    const c = classementDe(e, ctx);
    return c.provenance === 'perso' ? s + e.montantDuMoisXof * partMaisonRetenue(c) : s;
  }, 0));

/** LE NIVEAU DE SÉPARATION, en pour cent : la part de ce qui va au foyer qui
    est passée par l'argent du foyer ou l'argent personnel, et non par une
    caisse de la Maison. 100 : la Maison ne paie plus rien du foyer. `null`
    quand rien n'est allé au foyer. */
export function niveauDeSeparation(depenses: readonly DepenseDuMois[], prelevements: readonly PrelevementLu[], ctx: ContexteDuClassement): number | null {
  let auFoyer = 0;
  let parLaMaison = 0;
  for (const e of depenses) {
    const c = classementDe(e, ctx);
    const part = e.montantDuMoisXof * (1 - partMaisonRetenue(c));
    if (part <= 0) continue;
    auFoyer += part;
    if (c.provenance === 'maison') parLaMaison += part;
  }
  for (const p of prelevements) {
    if (estUnMiroir(p.id) || estUnVersementDeDime(p)) continue;
    const x = Number(p.amountXof) || 0;
    if (x <= 0) continue;
    auFoyer += x;
    if (p.provenance !== 'perso' && p.provenance !== 'foyer') parLaMaison += x;
  }
  if (auFoyer <= 0) return null;
  return Math.round((1 - parLaMaison / auFoyer) * 100);
}

/* ── L'ORDRE DE RÉPARTITION ─────────────────────────────────────────────── */

export type OrdreDeRepartition = {
  encaisseXof: number;
  chargesReellesXof: number;
  resultatReelXof: number;
  tauxDime: number;
  dimeXof: number;
  soldeARepartirXof: number;
  courXof: number;
  grenierXof: number;
  tenueDeTresorerieXof: number;
  soutenableXof: number;
};

/** LA DÎME : le taux du résultat réel, quand il est positif ; sinon zéro. Jamais reportée. */
export const dimeDe = (resultatReelXof: number, taux: number): number =>
  resultatReelXof > 0 && taux > 0 ? Math.round((resultatReelXof * taux) / 100) : 0;

/** L'ORDRE, celui du cahier des charges : encaissé − charges réelles = résultat
    réel ; − la dîme = le solde à répartir ; − La Cour et Le Grenier (les parts
    de la règle du Partage, sur le solde) − la tenue de trésorerie = la
    rémunération soutenable. Un résultat nul ou négatif ne laisse rien :
    ni dîme, ni réserves, ni rémunération. */
export function ordreDeRepartition(o: {
  encaisseXof: number; chargesReellesXof: number; tauxDime: number;
  pctReinvest: number; pctReserve: number; tenueDeTresorerieXof?: number;
}): OrdreDeRepartition {
  const encaisse = Math.round(o.encaisseXof);
  const charges = Math.round(o.chargesReellesXof);
  const resultat = encaisse - charges;
  const dime = dimeDe(resultat, o.tauxDime);
  const solde = Math.max(0, resultat - dime);
  const cour = Math.round((solde * Math.max(0, o.pctReinvest)) / 100);
  const grenier = Math.round((solde * Math.max(0, o.pctReserve)) / 100);
  const tenue = Math.max(0, Math.round(o.tenueDeTresorerieXof ?? 0));
  const soutenable = Math.max(0, solde - cour - grenier - tenue);
  return {
    encaisseXof: encaisse, chargesReellesXof: charges, resultatReelXof: resultat, tauxDime: o.tauxDime, dimeXof: dime,
    soldeARepartirXof: solde, courXof: cour, grenierXof: grenier, tenueDeTresorerieXof: tenue, soutenableXof: soutenable,
  };
}

/** LA DÎME ESTIMÉE D'UN MOIS QUI COURT, à inscrire au document. */
export function dimeEstimee(mois: string, resultatReelXof: number, taux: number, maintenant: string, parQui: ParQui): DimeDuMois {
  return { mois, resultatReelXof: Math.round(resultatReelXof), dimeXof: dimeDe(resultatReelXof, taux), taux, etat: 'estimee', calculeeLe: maintenant, calculeePar: parQui };
}

/** Les dîmes après celle-ci : une arrêtée ne se remplace jamais par une estimée. */
export function avecLaDime(dimes: readonly DimeDuMois[], d: DimeDuMois): DimeDuMois[] {
  const ancienne = dimes.find((x) => x.mois === d.mois);
  if (ancienne && ancienne.etat === 'arretee' && d.etat === 'estimee') return [...dimes];
  return [...dimes.filter((x) => x.mois !== d.mois), d].sort((a, b) => a.mois.localeCompare(b.mois));
}

/* ── LE BESOIN DU FOYER, OBSERVÉ ─────────────────────────────────────────── */

export type Niveau = 'essentielle' | 'equilibre' | 'confort';

/** Le niveau que couvre un motif du foyer. Ce qui n'est pas nommé est de l'équilibre. */
export function niveauDuMotif(motif: unknown): Niveau {
  const m = aPlat(motif);
  if (['maison', 'nourriture', 'ecole', 'sante', 'transport'].includes(m)) return 'essentielle';
  if (['epargne', 'loisirs', 'projets', 'voyage', 'vacances'].includes(m)) return 'confort';
  return 'equilibre';
}

export type BesoinObserve = {
  /** Les mois lus (aaaa-mm), clos. */
  mois: string[];
  parMotif: { motif: string; parMoisXof: number; niveau: Niveau }[];
  essentielleXof: number;
  equilibreXof: number;
  confortXof: number;
};

/** CE QUE LE FOYER COÛTE PAR MOIS, lu sur les mois clos donnés : la moyenne par
    motif, puis les trois niveaux cumulés (l'équilibre comprend l'essentielle,
    le confort comprend l'équilibre). Sans mois : trois zéros, rien d'inventé. */
export function besoinObserve(
  mois: readonly string[],
  lignes: readonly { mois: string; motif?: string; amountXof: number }[],
): BesoinObserve {
  const n = mois.length;
  const parMotif = new Map<string, number>();
  if (n > 0) {
    const gardes = new Set(mois);
    for (const l of lignes) {
      if (!gardes.has(l.mois)) continue;
      const motif = String(l.motif ?? '').trim() || 'Divers';
      parMotif.set(motif, (parMotif.get(motif) ?? 0) + (Number(l.amountXof) || 0));
    }
  }
  const liste = [...parMotif.entries()]
    .map(([motif, total]) => ({ motif, parMoisXof: Math.round(total / Math.max(1, n)), niveau: niveauDuMotif(motif) }))
    .sort((a, b) => b.parMoisXof - a.parMoisXof);
  const somme = (f: (x: Niveau) => boolean) => liste.filter((x) => f(x.niveau)).reduce((s, x) => s + x.parMoisXof, 0);
  const essentielle = somme((x) => x === 'essentielle');
  const equilibre = essentielle + somme((x) => x === 'equilibre');
  const confort = equilibre + somme((x) => x === 'confort');
  return { mois: [...mois], parMotif: liste, essentielleXof: essentielle, equilibreXof: equilibre, confortXof: confort };
}

/** Les `n` mois clos avant `mk` (aaaa-mm), du plus ancien au plus récent. */
export function moisClosAvant(mk: string, n: number): string[] {
  const [y, m] = mk.split('-').map(Number);
  if (!y || !m) return [];
  const out: string[] = [];
  for (let i = n; i >= 1; i -= 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

/* ── LA PHRASE QUI VA AU FOYER ──────────────────────────────────────────── */

/** CE QUE DIT UNE PHRASE DU FOYER : son motif, et d'où vient l'argent selon les
    mots (« de ma poche », « MoMo perso » : personnel ; « caisse du foyer » : le
    foyer ; sinon la caisse de la Maison qu'elle nomme ou la caisse par défaut). */
export function lectureDuFoyer(
  phrase: unknown, regles: readonly RegleApprise[] = [], o: { seulementSur?: boolean } = {},
): { motif: string; sousMotif?: string; provenance: Provenance } | null {
  const mots = motsDe(phrase);
  /* L'équipe (et Opale) : les seuls mots sûrs, jamais une règle apprise de la
     direction (« marché → foyer » est vrai pour elle, pas pour le comptoir). */
  const regle = o.seulementSur ? null : regleQuiParle(phrase, regles);
  const lu = regle && regle.destination === 'foyer' ? { motif: regle.motif ?? 'Divers' } : motifDuFoyerDesMots(mots, o);
  if (!lu) return null;
  const dit = { motif: lu.motif, ...('sousMotif' in lu && lu.sousMotif ? { sousMotif: lu.sousMotif } : {}) };
  const p = aPlat(phrase);
  const provenance: Provenance = /\b(ma poche|de ma poche|mon argent|momo perso|momo prive|perso|prive|privee)\b/.test(p) ? 'perso'
    : /caisse du foyer|argent du foyer/.test(p) ? 'foyer' : 'maison';
  return { ...dit, provenance };
}

/** « Grenat lit : Scolarité · 150 000 F · le foyer, École · pris sur Caisse du mois · aujourd'hui. » : le morceau du foyer. */
export const ditLeFoyer = (f: { motif: string; sousMotif?: string; provenance: Provenance }, caisse?: string): string => {
  const ou = f.provenance === 'perso' ? 'payé de votre poche, hors de la Maison' : f.provenance === 'foyer' ? 'pris sur la Caisse du foyer' : `pris sur ${caisse ?? 'la caisse'}, un prélèvement, pas une charge`;
  return `le foyer, ${f.motif}${f.sousMotif ? ` (${f.sousMotif})` : ''} · ${ou}`;
};

/* ⟨/equilibre⟩ */

/* ══ LOT 2 · LES ENVELOPPES DU FOYER ET LA PRÉVISION (15 décembre 2026) ═════
   Maquette v3, section 3 (« Les enveloppes du foyer, mensualisées »,
   « Prévision du besoin du foyer ») et arbitrage 3 (un versement commun du
   foyer, plus un argent de poche nommé pour chacun). Hors du bloc ⟨equilibre⟩ :
   seul l'écran s'en sert, Grenat n'en a pas besoin à 19 h.

   UNE ENVELOPPE DU FOYER : un nom, un rythme, un montant. Le mensuel compte tel
   quel ; l'annuel et le saisonnier se MENSUALISENT en provision (la scolarité de
   600 000 F par an pèse 50 000 F chaque mois, et se nomme le mois où elle
   tombe). L'argent de poche est une enveloppe NOMMÉE (`pour`), libre d'emploi,
   sans justification : les prélèvements nommés (Brice, Yéman) le nourrissent. */

export const RYTHME_DIT: Record<RythmeDEnveloppe, string> = {
  'mensuel-fixe': 'Mensuel, fixe',
  'mensuel-variable': 'Mensuel, variable',
  annuel: 'Provision annuelle',
  saisonnier: 'Provision, saisonnier',
};


/** Ce qu'une enveloppe pèse chaque mois. */
export const parMoisDe = (e: Pick<EnveloppeDuFoyer, 'rythme' | 'montantXof'>): number => {
  const m = Math.max(0, Math.round(Number(e.montantXof) || 0));
  return e.rythme === 'annuel' || e.rythme === 'saisonnier' ? Math.round(m / 12) : m;
};

/** Le motif sous lequel un prélèvement nourrit l'observé : nommé, il est
    l'argent de poche de son bénéficiaire ; sinon son motif. */
export const ARGENT_DE_POCHE = 'Argent de poche';
export const motifObserveDuPrelevement = (p: { beneficiaire?: unknown; motif?: unknown }): string => {
  const b = String(p.beneficiaire ?? '').trim();
  return b && aPlat(b) !== 'foyer' ? `${ARGENT_DE_POCHE} · ${b}` : String(p.motif ?? '').trim() || 'Divers';
};

/** LES ENVELOPPES QUE GRENAT PROPOSE, tirées de l'observé : une par motif, au
    millier près, mensuelle et variable ; l'argent de poche nommé à part. La
    direction règle ensuite le rythme, le montant, le niveau. */
export function enveloppesProposees(besoin: Pick<BesoinObserve, 'parMotif'>, id: (i: number) => string): EnveloppeDuFoyer[] {
  return besoin.parMotif
    .filter((m) => m.parMoisXof > 0)
    .map((m, i) => {
      const poche = m.motif.startsWith(`${ARGENT_DE_POCHE} · `);
      return {
        id: id(i),
        nom: m.motif,
        ...(poche ? { pour: m.motif.slice(ARGENT_DE_POCHE.length + 3) } : { motif: m.motif }),
        rythme: 'mensuel-variable' as const,
        montantXof: Math.round(m.parMoisXof / 1000) * 1000,
        niveau: m.niveau,
      };
    });
}

/** LES TROIS NIVEAUX, cumulés, depuis les enveloppes réglées. */
export function niveauxDesEnveloppes(enveloppes: readonly EnveloppeDuFoyer[]): { essentielleXof: number; equilibreXof: number; confortXof: number } {
  const somme = (n: Niveau) => enveloppes.filter((e) => e.niveau === n).reduce((s, e) => s + parMoisDe(e), 0);
  const essentielle = somme('essentielle');
  const equilibre = essentielle + somme('equilibre');
  return { essentielleXof: essentielle, equilibreXof: equilibre, confortXof: equilibre + somme('confort') };
}

/* ── LA PRÉVISION ──────────────────────────────────────────────────────── */

export const HORIZONS = [
  { cle: '30j', mois: 1, dit: '30 jours', tenue: 0.95 },
  { cle: '3m', mois: 3, dit: '3 mois', tenue: 0.85 },
  { cle: '6m', mois: 6, dit: '6 mois', tenue: 0.72 },
  { cle: '12m', mois: 12, dit: '12 mois', tenue: 0.6 },
] as const;

/** LA FIABILITÉ, en pour cent : la qualité des données (les mois clos lus, sur
    trois ; la part des dépenses dont la destination est sûre) multipliée par
    la tenue de l'horizon (95 % à 30 jours, 60 % à 12 mois). Elle tombe avec
    l'horizon, elle monte à mesure que les mois se closent et se classent. */
export function fiabilite(o: { moisLus: number; partSure: number; tenue: number }): number {
  const mois = Math.min(1, Math.max(0, o.moisLus) / 3);
  const sure = Math.min(1, Math.max(0, o.partSure));
  return Math.round(100 * mois * sure * Math.max(0, Math.min(1, o.tenue)));
}

/** Les mois (aaaa-mm) d'un horizon, à partir du mois donné compris. */
export function moisDeLHorizon(depart: string, n: number): string[] {
  const [y, m] = depart.split('-').map(Number);
  if (!y || !m) return [];
  const out: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export type LigneDePrevision = {
  cle: string; dit: string; mois: number;
  besoinXof: number; soutenableXof: number; ecartXof: number; dimeXof: number;
  fiabilite: number;
  /** Ce qui pèse : les gros de l'annuel qui tombent dans l'horizon, le mois dit. */
  gros: { nom: string; montantXof: number; mois: string }[];
};

/** LA PRÉVISION DU BESOIN DU FOYER, 30 jours, 3, 6 et 12 mois. Le besoin est
    mensualisé (les provisions comprises) ; le soutenable et la dîme sont la
    moyenne des mois clos lus. La dîme est déjà dans le soutenable : elle se
    nomme, elle ne s'ajoute pas. */
export function prevision(o: {
  depart: string;
  besoinParMoisXof: number;
  enveloppes: readonly EnveloppeDuFoyer[];
  soutenableParMoisXof: number;
  dimeParMoisXof: number;
  moisLus: number;
  partSure: number;
}): LigneDePrevision[] {
  return HORIZONS.map((h) => {
    const mois = moisDeLHorizon(o.depart, h.mois);
    const gros: LigneDePrevision['gros'] = [];
    for (const e of o.enveloppes) {
      if (e.rythme !== 'annuel' && e.rythme !== 'saisonnier') continue;
      const tombes = (e.moisDuGros ?? []).filter((x) => Number.isInteger(x) && x >= 1 && x <= 12);
      if (!tombes.length) continue;
      const part = Math.round(Math.max(0, Number(e.montantXof) || 0) / tombes.length);
      for (const mk of mois) if (tombes.includes(Number(mk.slice(5, 7)))) gros.push({ nom: e.nom, montantXof: part, mois: mk });
    }
    const besoin = Math.round(o.besoinParMoisXof * h.mois);
    const soutenable = Math.round(o.soutenableParMoisXof * h.mois);
    return {
      cle: h.cle, dit: h.dit, mois: h.mois,
      besoinXof: besoin, soutenableXof: soutenable, ecartXof: soutenable - besoin,
      dimeXof: Math.round(o.dimeParMoisXof * h.mois),
      fiabilite: fiabilite({ moisLus: o.moisLus, partSure: o.partSure, tenue: h.tenue }),
      gros: gros.sort((a, b) => a.mois.localeCompare(b.mois) || b.montantXof - a.montantXof),
    };
  });
}

/** LA PART SÛRE des dépenses lues : en montant, celles que la direction a
    tranchées ou dont la confiance suffit. 1 quand il n'y a rien à lire. */
export function partSure(depenses: readonly DepenseDuMois[], ctx: ContexteDuClassement): number {
  let tout = 0;
  let sur = 0;
  for (const e of depenses) {
    const c = classementDe(e, ctx);
    tout += e.montantDuMoisXof;
    if (c.parQui === 'direction' || c.confiance >= CONFIANCE_SUFFISANTE) sur += e.montantDuMoisXof;
  }
  return tout > 0 ? sur / tout : 1;
}

/** LE CHEMIN DU CONFORT : ce qui manque, et ce que rendraient des charges ramenées
    à leur repère (la part du revenu que la Maison vise, Maison & Foyer). */
export function cheminDuConfort(o: { manqueXof: number; encaisseXof: number; chargesXof: number; repereCharges: number }): {
  manqueXof: number; chargesPct: number | null; repere: number; rendXof: number;
} {
  const chargesPct = o.encaisseXof > 0 ? Math.round((o.chargesXof / o.encaisseXof) * 100) : null;
  const rend = chargesPct !== null && chargesPct > o.repereCharges ? Math.round(o.chargesXof - (o.encaisseXof * o.repereCharges) / 100) : 0;
  return { manqueXof: Math.max(0, Math.round(o.manqueXof)), chargesPct, repere: o.repereCharges, rendXof: Math.max(0, rend) };
}
