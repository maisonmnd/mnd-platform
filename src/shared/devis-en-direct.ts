/* ══ LE DEVIS EN DIRECT, CÔTÉ PIÈCE — 22 novembre 2026 ═══════════════════
   Le devis que le maître compose au fauteuil, et que la cliente reçoit sur
   son téléphone. Les règles de calcul sont dans `devis-en-direct-pur.ts` ;
   ici, ce qui vit SUR LA PIÈCE et ce que la page a le droit de lire.

   LA PIÈCE PORTE L'OFFRE, PAS ENCORE LES LIGNES. Trois modèles proposés ne
   sont pas trois lignes de facture : une pièce qui les porterait tous
   vaudrait trois fois le devis. L'offre se range donc dans `devisDuFauteuil`
   (les modèles chiffrés, les options et leur état), et `lines` reste VIDE
   jusqu'à ce qu'elle valide : c'est son choix, et lui seul, qui devient la
   pièce. Une pièce est ainsi toujours une facture vraie de ce qu'elle doit.

   LE TÉLÉPHONE NE COMPOSE RIEN. Il reçoit des modèles déjà chiffrés (le
   Trône les a calculés avec les calibres et le catalogue), choisit, et
   renvoie un identifiant de modèle et des identifiants d'options. La
   fonction vérifie que ces identifiants sont bien dans l'offre, et
   recalcule les lignes : un prix forgé ne sort jamais de la Maison.

   Ce fichier est PUR : le banc `verifie-le-devis-en-direct.mjs` l'éprouve
   sans écran, et la fonction `devis-en-direct` en porte la copie. */
/* LE FICHIER N'IMPORTE RIEN, EXPRÈS : la fonction `devis-en-direct` en porte
   la copie mot pour mot (scripts/devis-en-direct-copie-serveur.mjs), et une
   copie qui emporterait des imports emporterait la moitié du dépôt. Les deux
   constantes du jeton et le libellé de la consultation sont donc recopiés
   ici — et le banc `verifie-le-devis-en-direct` vérifie qu'ils sont
   IDENTIQUES à ceux de `regler-la-seance-pur` et de `devis-remis-pur`. */

/** Les quatorze signes sans ambiguïté de la Maison (ni 0/o, ni 1/l/i). */
const ALPHABET_DU_JETON = '23456789abcdefghjkmnpqrstuvwxyz';
const LONGUEUR_DU_JETON = 14;
const devoileUnJeton = (s: unknown): s is string =>
  typeof s === 'string' && s.length === LONGUEUR_DU_JETON && [...s].every((c) => ALPHABET_DU_JETON.includes(c));

/** Un jeton neuf, tiré de quatorze aléas (crypto.getRandomValues). */
function jetonDe(aleas: ArrayLike<number>): string {
  let t = '';
  for (let i = 0; i < LONGUEUR_DU_JETON; i++) t += ALPHABET_DU_JETON[Math.abs(Math.floor(Number(aleas[i] ?? 0))) % ALPHABET_DU_JETON.length];
  return t;
}

/** Une ligne lue sur une pièce (la même forme que `LigneLue` de
    `regler-la-seance-pur`). */
type LigneLue = { label?: string; qty?: number; unitXof?: number; discountPct?: number; discountXof?: number };

/** Le libellé de la consultation déduite : celui de `devis-remis-pur`. */
const LIBELLE_DE_LA_CONSULTATION_DEDUITE = 'Consultation privée, déduite';

/** Un jeton de devis : les mêmes quatorze signes sans ambiguïté que le lien
    de règlement — un seul alphabet dans la Maison. */
export const PREFIXE_DU_PARAMETRE_DU_DEVIS = 'd-';

export const parametreDuDevis = (jeton: string): string => `${PREFIXE_DU_PARAMETRE_DU_DEVIS}${jeton}`;

/** Le jeton d'un paramètre « d-… », ou null. */
export function jetonDuParametreDuDevis(tg: unknown): string | null {
  const s = String(tg ?? '');
  if (!s.startsWith(PREFIXE_DU_PARAMETRE_DU_DEVIS)) return null;
  const j = s.slice(PREFIXE_DU_PARAMETRE_DU_DEVIS.length);
  return devoileUnJeton(j) ? j : null;
}

export const jetonDuDevis = (aleas: ArrayLike<number>): string => jetonDe(aleas);

/** LE LIEN DU DEVIS, posé sur la pièce par le maître quand il envoie. */
export type LienDuDevis = {
  jeton: string;
  creeLe: string;
  envoyeLe?: string;
  ouvertLe?: string;
  valideLe?: string;
  accepteLe?: string;
  placeLe?: string;
  place?: { jour: string; heure: string };
  /** L'ACOMPTE — 23 novembre 2026 (PaiementDuDevis). C'est lui qui
      CONFIRME la place ; sans lui, elle se libère au bout de vingt-quatre
      heures (placeEncoreTenue). */
  paiement?: PaiementDuDevis;
};

/** UNE LIGNE D'UNE PROPOSITION — 18 décembre 2026 (Rubis, lot 2). La
    consultation réinventée ne propose pas un modèle mais deux à quatre
    PROPOSITIONS, chacune faite de plusieurs lignes du Catalogue (la séance,
    les venues d'après, la Gamme). La proposition qu'elle choisit doit devenir
    la pièce LIGNE À LIGNE, avec ses prestations : c'est d'elles que le Carnet
    pose la séance. Le Trône les écrit dans l'offre ; le téléphone n'en renvoie
    toujours qu'un identifiant. */
export type LigneDuModele = {
  label: string; qty: number; unitXof: number; discountPct?: number; discountXof?: number;
  serviceId?: string; produitId?: string; enClair?: string; semaine?: number; detail?: string[];
  evaluation?: { sorte: 'visio' | 'privee'; jour?: string; deduiteXof?: number };
};

/** UN MODÈLE PROPOSÉ : son nom, son prix pour SA tête, sa durée, et le
    conseil de la Maison (un seul modèle conseillé).
    UNE PROPOSITION ENTIÈRE (Rubis) porte en plus ses lignes (`lignes`), sa
    remise en francs (`remiseXof`, `remiseNom`), ce qu'elle contient, dit pour
    elle (`contenu`), et les prestations de sa séance (`prestations`, pour lire
    ses places libres). `xof` reste CE QU'ELLE PAIE pour ce choix, remise
    comptée : les lignes moins la remise y retombent au franc près, sinon la
    pièce s'écrit en une ligne, à ce prix-là (`lignesDuModele`). */
export type ModeleDuDevis = {
  id: string; nom: string; xof: number; dureeMin?: number; maison?: string; image?: string;
  lignes?: LigneDuModele[]; remiseXof?: number; remiseNom?: string; contenu?: string[]; prestations?: string[];
  /** LA CONSULTATION RÉGLÉE QUE CE MODÈLE DÉDUIT (Rubis, 23 décembre 2026) : posée,
      elle remplace celle de l'offre pour ce modèle (0 : rien à déduire). Dans
      une échelle de voies, seul le Nouveau départ la porte. */
  deductionXof?: number;
};
/** UNE OPTION DU CATALOGUE : son prix pour SA longueur, et son état. */
export type OptionDuDevis = { id: string; nom: string; xof: number; etat: 'proposee' | 'incluse'; dureeMin?: number };

export type OffreDuDevis = {
  modeleConseille?: string;
  modeles: ModeleDuDevis[];
  options: OptionDuDevis[];
  /** La longueur et les locks qui ont servi à chiffrer (dits à la cliente). */
  locks?: number;
  calibre?: string;
  longueur?: string;
  /** Le mot du maître, sous le devis. */
  mot?: string;
  /** DES PROPOSITIONS, PAS DES MODÈLES (Rubis, 18 décembre 2026) : sa page
      dit « Vos propositions » et montre ce que chacune contient. */
  propositions?: boolean;
  /** LA VERSION DE L'OFFRE (18 décembre 2026). La consultation continue
      pendant qu'elle lit : une réponse changée refait les prix. Le Trône
      marque chaque offre ; sa page renvoie la marque qu'elle a lue, et un
      « Valider » sur une offre d'avant est refusé : elle relit, puis valide.
      Le prix écrit est toujours celui qu'elle a vu. */
  version?: string;
  /** LES PLACES QUE LA MAISON PROPOSE (22 novembre 2026). Le Trône les lit
      dans son agenda au moment d'envoyer le devis — jours ouverts, heures
      libres, la durée du rituel — et les pose ici. Le téléphone ne choisit
      que parmi elles : il n'invente ni un jour ni une heure. À la
      confirmation, la fonction vérifie que le choix y est encore. */
  places?: { jour: string; heure: string }[];
  /** La consultation déjà réglée, déduite de la pièce (un montant, une fois). */
  deductionXof?: number;
  /** L'ACOMPTE DE LA RÉSERVATION — 23 novembre 2026. Le taux réglé au Trône
      (`depositPctFor`, 30 % par défaut) est posé ici quand le devis part :
      la fonction le relit pour dire ce qu'elle doit, sans lire les réglages.
      0 : aucun acompte, la place se confirme à l'accueil. */
  acomptePct?: number;
};

/** L'ACOMPTE RÉGLÉ (ou déclaré à l'accueil). `accueil` : elle a dit qu'elle
    paierait au comptoir ; la place est confirmée sans argent. */
export type PaiementDuDevis = { le: string; montantXof: number; moyen: 'en-ligne' | 'accueil'; transactionId?: string };

export type ChoixDeLaCliente = { modele?: string; options?: string[]; valideLe?: string };

export type DevisLuEnDirect = {
  id: string; kind?: string; status?: string; date?: string;
  /** La maison de la pièce : KkiaPay la reçoit avec le paiement. */
  branchId?: string;
  clientId?: string; forClientId?: string; clientName?: string; apptId?: string;
  master?: string;
  lines?: LigneLue[]; globalDiscountPct?: number; globalDiscountXof?: number;
  remisLe?: string;
  auFauteuil?: { le: string; par?: string };
  lienDuDevis?: LienDuDevis;
  devisDuFauteuil?: OffreDuDevis;
  choixDeLaCliente?: ChoixDeLaCliente;
};

/* ── CE QUE LA PAGE PEUT LIRE ───────────────────────────────────────────── */

export type EtatDuDevisEnDirect = 'introuvable' | 'brouillon' | 'devis' | 'valide' | 'accepte' | 'a-payer' | 'place';

/** L'état de la page, lu sur la marque du lien puis sur la pièce. */
export function etatDuDevisEnDirect(d: DevisLuEnDirect | null, maintenant = Date.now()): EtatDuDevisEnDirect {
  if (!d) return 'introuvable';
  const l = d.lienDuDevis;
  if (!l) return 'brouillon';
  /* LA PLACE CHOISIE — 23 novembre 2026. Tenue, elle attend l'acompte
     (« a-payer ») ; l'acompte réglé (en ligne ou à l'accueil) la confirme
     (« place ») ; passées vingt-quatre heures sans l'un ni l'autre, elle
     s'est libérée et elle choisit à nouveau (« accepte »). */
  if (l.place?.jour) {
    if (l.paiement?.le) return 'place';
    return placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant }) ? 'a-payer' : 'accepte';
  }
  if (d.status === 'payée') return 'place';
  if (l.accepteLe || d.status === 'acceptée') return 'accepte';
  /* LES CHOIX ARRÊTÉS NE SE REMODÈLENT PAS (maquette, « valide ») : après son
     « Valider », elle relit et accepte — elle ne choisit plus. */
  if (l.valideLe) return 'valide';
  if (d.status === 'envoyée') return 'devis';
  return 'brouillon';
}

/** Son choix, tel qu'il est valable : un modèle qui est dans l'offre, des
    options qui y sont, et les options « incluses » d'office. Rend `null` si
    le choix ne tient pas (un modèle retiré depuis, par exemple). */
export function choixValable(o: OffreDuDevis | undefined, c: ChoixDeLaCliente | undefined):
  { modele: ModeleDuDevis; options: OptionDuDevis[] } | null {
  if (!o || !o.modeles?.length) return null;
  const m = o.modeles.find((x) => x.id === c?.modele) ?? o.modeles.find((x) => x.id === o.modeleConseille) ?? o.modeles[0];
  if (!m) return null;
  const voulues = new Set(c?.options ?? []);
  const options = (o.options ?? []).filter((x) => x.etat === 'incluse' || voulues.has(x.id));
  return { modele: m, options };
}

/** Le net d'une ligne, la même lecture que le total d'une pièce. */
const netDeLaLigne = (l: { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number }): number =>
  Math.max(0, Math.round(Number(l.qty) || 0) * Math.round(Number(l.unitXof) || 0) * (1 - (Number(l.discountPct) || 0) / 100) - Math.max(0, Math.round(Number(l.discountXof) || 0)));

const texteCourt = (x: unknown, n: number): string => String(x ?? '').trim().replace(/\s+/g, ' ').slice(0, n);

/** LES LIGNES D'UNE PROPOSITION ENTIÈRE, telles qu'elles s'écriront — ou
    `null` : le modèle n'en porte pas, une ligne est illisible, ou leur somme
    moins la remise ne retombe pas sur SON prix (`xof`). Dans ce cas la pièce
    s'écrit en une ligne, au prix qu'elle a vu : jamais un autre total. */
export function lignesDuModele(m: ModeleDuDevis | undefined): { lignes: LigneDuDevisEcrit[]; remiseXof: number; remiseNom: string } | null {
  const lues = m?.lignes;
  if (!m || !Array.isArray(lues) || !lues.length || lues.length > 40) return null;
  const lignes: LigneDuDevisEcrit[] = [];
  for (const l of lues) {
    const label = texteCourt(l?.label, 200);
    const qty = Math.round(Number(l?.qty));
    const unitXof = Math.round(Number(l?.unitXof));
    const discountPct = Number(l?.discountPct ?? 0);
    const discountXof = Math.round(Number(l?.discountXof ?? 0));
    if (!label || !(qty >= 1) || !(unitXof >= 0) || !(discountPct >= 0 && discountPct <= 100) || !(discountXof >= 0)) return null;
    const semaine = Math.round(Number(l.semaine));
    const e = l.evaluation;
    lignes.push({
      label, qty, unitXof, discountPct,
      ...(discountXof > 0 ? { discountXof } : {}),
      ...(texteCourt(l.serviceId, 80) ? { serviceId: texteCourt(l.serviceId, 80) } : {}),
      ...(texteCourt(l.produitId, 80) ? { produitId: texteCourt(l.produitId, 80) } : {}),
      ...(texteCourt(l.enClair, 300) ? { enClair: texteCourt(l.enClair, 300) } : {}),
      ...(semaine > 0 ? { semaine } : {}),
      ...(Array.isArray(l.detail) && l.detail.length ? { detail: l.detail.slice(0, 20).map((x) => texteCourt(x, 160)).filter(Boolean) } : {}),
      ...(e && (e.sorte === 'visio' || e.sorte === 'privee') ? {
        evaluation: {
          sorte: e.sorte,
          ...(/^\d{4}-\d{2}-\d{2}$/.test(String(e.jour ?? '')) ? { jour: String(e.jour) } : {}),
          ...(Math.round(Number(e.deduiteXof)) > 0 ? { deduiteXof: Math.round(Number(e.deduiteXof)) } : {}),
        },
      } : {}),
    });
  }
  const remiseXof = Math.max(0, Math.round(Number(m.remiseXof) || 0));
  const somme = lignes.reduce((s, l) => s + netDeLaLigne(l), 0);
  if (Math.round(somme) - remiseXof !== Math.max(0, Math.round(Number(m.xof) || 0))) return null;
  return { lignes, remiseXof, remiseNom: texteCourt(m.remiseNom, 80) };
}

/** LA PIÈCE DE SON CHOIX : une ligne pour le modèle, une par option, et la
    consultation déduite à part — elle n'est PAS une ligne (une ligne à zéro
    ne dirait rien), c'est la remise de la pièce (`globalDiscountXof`), une
    seule fois. C'est ce que la fonction écrit au moment du « Valider » : la
    pièce devient vraie à cet instant.
    UNE PROPOSITION ENTIÈRE (Rubis, 18 décembre 2026) s'écrit ligne à ligne
    (`lignesDuModele`) ; sa remise en francs (`remiseXof`) rejoint la remise
    de la pièce, et `libelle` la nomme comme le Trône la nomme. */
export function lignesDuChoix(o: OffreDuDevis | undefined, c: ChoixDeLaCliente | undefined, consultationRegleeXof = 0):
  { lignes: LigneDuDevisEcrit[]; deductionXof: number; remiseXof: number; libelle: string } {
  const v = choixValable(o, c);
  if (!v) return { lignes: [], deductionXof: 0, remiseXof: 0, libelle: '' };
  const entiere = lignesDuModele(v.modele);
  const lignes: LigneDuDevisEcrit[] = entiere
    ? [...entiere.lignes]
    : [{ label: v.modele.maison ? `${v.modele.nom} · ${v.modele.maison}` : v.modele.nom, qty: 1, unitXof: Math.max(0, Math.round(v.modele.xof)), discountPct: 0 }];
  for (const x of v.options) {
    lignes.push({ label: x.nom, qty: 1, unitXof: Math.max(0, Math.round(x.xof)), discountPct: x.etat === 'incluse' ? 100 : 0 });
  }
  const remiseXof = entiere ? entiere.remiseXof : 0;
  const brut = lignes.reduce((s, l) => s + netDeLaLigne(l), 0);
  const reglee = v.modele.deductionXof != null ? deductionDuModele(o, v.modele) : Math.max(0, Math.round(Number(consultationRegleeXof) || 0));
  const deduite = Math.min(Math.max(0, Math.round(brut) - remiseXof), reglee);
  const libelle = entiere
    ? [deduite > 0 ? LIBELLE_DE_LA_CONSULTATION_DEDUITE : '', remiseXof > 0 ? entiere.remiseNom || 'Remise' : ''].filter(Boolean).join(' · ')
    : '';
  return { lignes, deductionXof: deduite, remiseXof, libelle };
}

/** Le libellé de la consultation déduite : celui de `devis-remis-pur`, une
    seule source dans la Maison. */
export const LIBELLE_DE_LA_CONSULTATION = LIBELLE_DE_LA_CONSULTATION_DEDUITE;

/** Une ligne telle qu'elle s'écrit sur la pièce. Celles d'une proposition
    entière gardent leur prestation, leur produit, leur semaine (Rubis). */
export type LigneDuDevisEcrit = {
  label: string; qty: number; unitXof: number; discountPct: number; discountXof?: number;
  serviceId?: string; produitId?: string; enClair?: string; semaine?: number; detail?: string[];
  evaluation?: { sorte: 'visio' | 'privee'; jour?: string; deduiteXof?: number };
};

/** LE TOTAL DE L'OFFRE, tel qu'elle le lit avant de valider : le modèle
    qu'elle a choisi (ou le conseillé), plus les options qu'elle a cochées,
    plus celles qu'on lui inclut (comptées, puis offertes), moins la
    consultation déjà réglée. Jamais sous zéro. */
export function totalDeLOffre(o: OffreDuDevis | undefined, c: ChoixDeLaCliente | undefined): number {
  const v = choixValable(o, c);
  if (!v) return 0;
  const brut = Math.round(v.modele.xof) + v.options.reduce((s, x) => s + Math.round(x.xof), 0);
  return Math.max(0, brut - deductionDuModele(o, v.modele));
}

/** LA CONSULTATION QUE CE MODÈLE DÉDUIT (23 décembre 2026) : la sienne s'il en
    porte une (0 compris), sinon celle de l'offre, la même pour tous. Sans
    modèle, celle de l'offre. */
export function deductionDuModele(o: OffreDuDevis | undefined, m: ModeleDuDevis | undefined): number {
  const d = m && m.deductionXof != null ? m.deductionXof : o?.deductionXof;
  return Math.max(0, Math.round(Number(d) || 0));
}

/** La durée : le modèle, plus les options qu'elle paie ou qu'on lui inclut. */
export function dureeDeLOffre(o: OffreDuDevis | undefined, c: ChoixDeLaCliente | undefined): number {
  const v = choixValable(o, c);
  if (!v) return 0;
  return Math.max(0, Math.round(Number(v.modele.dureeMin) || 0) + v.options.reduce((s, x) => s + (Number(x.dureeMin) || 0), 0));
}

/* ── LA PLACE TENUE, ET L'ACOMPTE — 23 novembre 2026 ──────────────────────
   LA RÉPONSE DE YÉMAN, ce matin, à la question de la passation : « Une place
   choisie mais pas payée se libère au bout de VINGT-QUATRE HEURES. » Et « Je
   règle à l'accueil » reste une autre voie que l'acompte en ligne, tant que
   le comptoir existe.

   La place se choisit sur le téléphone, elle est TENUE à cet instant, et
   elle se CONFIRME par l'argent — en ligne, ou déclaré à l'accueil. Passé
   vingt-quatre heures sans l'un ni l'autre, la place se libère : la cliente
   retrouve le calendrier, et quelqu'un d'autre peut la prendre. La fonction
   le vérifie à chaque lecture, jamais une page ouverte dans un téléphone. */
export const DELAI_DE_LA_PLACE_MS = 24 * 3_600_000;

/** La place est-elle encore tenue ? `payee` couvre l'acompte en ligne ET le
    « je règle à l'accueil » : une fois l'un ou l'autre, elle ne s'ouvre
    plus. Sans heure connue, on ne libère pas (on ne prend pas une place à
    une cliente pour une marque manquante). */
export function placeEncoreTenue(o: { placeLe?: string; payee: boolean; maintenant: number }): boolean {
  if (o.payee) return true;
  const ms = Date.parse(String(o.placeLe ?? ''));
  if (!Number.isFinite(ms)) return true;
  return o.maintenant - ms < DELAI_DE_LA_PLACE_MS;
}

/** Le moment où elle se libérerait, en clair : « aujourd'hui à 16 h 40 »,
    « demain à 9 h 05 ». Ce que la page dit quand il reste peu de temps. */
export function quandLaPlaceSeLibere(placeLe: string | undefined): string {
  const ms = Date.parse(String(placeLe ?? ''));
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms + DELAI_DE_LA_PLACE_MS + 3_600_000);
  const h = `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${h}`;
}

/** LE TOTAL DE LA PIÈCE, la même lecture qu'`invoiceTotal` : les lignes
    nettes, la remise de ligne, la remise de la pièce. C'est LUI qui fait foi
    au moment de l'acompte — l'offre a servi à la composer, la pièce décide. */
export function totalDeLaPieceDuDevis(lignes: readonly { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number }[], remisePct = 0, remiseXof = 0): number {
  const sous = (lignes ?? []).reduce((s, l) => s + Math.max(0, Math.round(Number(l.qty) || 0) * Math.round(Number(l.unitXof) || 0) * (1 - (Number(l.discountPct) || 0) / 100) - Math.max(0, Math.round(Number(l.discountXof) || 0))), 0);
  return Math.max(0, Math.round(sous * (1 - (Number(remisePct) || 0) / 100)) - Math.max(0, Math.round(Number(remiseXof) || 0)));
}

/** CE QUE LA SÉANCE PREND DE L'ACOMPTE REÇU (L37, Rubis, lot 3b) : la même
    règle que `partageL37` (shared/programme-du-devis-pur). La remise de la
    pièce se déduit d'abord de la séance (les lignes sans `semaine`), puis
    l'acompte de ce qui y reste à payer ; ce qui dépasse attend la venue
    suivante, que le Trône pose et à qui il le porte. */
export function partDeLAcompteALaSeance(
  lignes: readonly { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number; semaine?: number; evaluation?: unknown }[],
  remisePct = 0, remiseXof = 0, recuXof = 0,
): number {
  const net = (l: { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number }) =>
    Math.max(0, (Number(l.qty) || 0) * (Number(l.unitXof) || 0) * (1 - (Number(l.discountPct) || 0) / 100) - (Number(l.discountXof) || 0));
  const parSemaine = new Map<number, number>([[0, 0]]);
  for (const l of lignes ?? []) {
    if (l?.evaluation) continue;
    const w = Math.max(0, Math.round(Number(l?.semaine) || 0));
    parSemaine.set(w, (parSemaine.get(w) ?? 0) + net(l));
  }
  let sous = 0;
  for (const p of parSemaine.values()) sous += Math.round(p);
  const prixSeance = Math.round(parSemaine.get(0) ?? 0);
  const remise = Math.max(0, sous - totalDeLaPieceDuDevis(lignes, remisePct, remiseXof));
  const aPayer = prixSeance - Math.min(remise, prixSeance);
  return Math.max(0, Math.min(Math.round(Number(recuXof) || 0), aPayer));
}

/** L'ACOMPTE ATTENDU, calculé au serveur : le taux posé à l'envoi du devis,
    borné, sur le total de la pièce. Zéro taux : aucun acompte, la place
    s'achète à l'accueil. */
export function acompteAttendu(o: { lignes: readonly { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number }[]; remisePct?: number; remiseXof?: number; pct?: number }): number {
  const total = totalDeLaPieceDuDevis(o.lignes, o.remisePct, o.remiseXof);
  const pct = Math.max(0, Math.min(100, Number(o.pct) || 0));
  return Math.max(0, Math.round((total * pct) / 100));
}

/** CE QUE LE TÉLÉPHONE REÇOIT, et rien de plus qu'elle : ni nom de famille,
    ni numéro, ni le prix des modèles qu'elle n'a pas choisis. */
export function pageDuDevisEnDirect(o: {
  devis: DevisLuEnDirect | null;
  prenom?: string;
  maintenant: Date;
}) {
  const d = o.devis;
  const etat = etatDuDevisEnDirect(d);
  if (!d || etat === 'introuvable') return { etat: 'introuvable' as const };
  const offre = d.devisDuFauteuil;
  const choix = d.choixDeLaCliente;
  const v = choixValable(offre, choix);
  return {
    etat,
    prenom: String(o.prenom ?? '').trim().replace(/\s+/g, ' ') || String(d.clientName ?? '').trim().split(/\s+/)[0] || '',
    maitre: String(d.master ?? '').trim(),
    /* L'offre telle qu'elle se touche : ses modèles et leurs prix, ses
       options et leur état. Rien d'autre. */
    modeles: (offre?.modeles ?? []).map((m) => ({
      id: m.id, nom: m.nom, xof: Math.round(m.xof), dureeMin: Math.round(Number(m.dureeMin) || 0),
      ...(m.maison ? { maison: m.maison } : {}), ...(offre?.modeleConseille === m.id ? { conseille: true } : {}),
      /* Une proposition entière (Rubis) : ce qu'elle contient, dit pour elle,
         et les prestations de sa séance (pour lire ses places libres). */
      ...(Array.isArray(m.contenu) && m.contenu.length ? { contenu: m.contenu.slice(0, 12).map((x) => texteCourt(x, 120)).filter(Boolean) } : {}),
      ...(Array.isArray(m.prestations) && m.prestations.length ? { prestations: m.prestations.slice(0, 12).map((x) => texteCourt(x, 80)).filter(Boolean) } : {}),
      /* La consultation que ce modèle déduit, s'il la porte lui-même (Rubis, 23 décembre 2026). */
      ...(m.deductionXof != null ? { deductionXof: Math.max(0, Math.round(Number(m.deductionXof) || 0)) } : {}),
    })),
    options: (offre?.options ?? []).map((x) => ({ id: x.id, nom: x.nom, xof: Math.round(x.xof), etat: x.etat, dureeMin: Math.round(Number(x.dureeMin) || 0) })),
    ...(offre?.locks ? { locks: Math.round(offre.locks) } : {}),
    ...(offre?.calibre ? { calibre: offre.calibre } : {}),
    ...(offre?.longueur ? { longueur: offre.longueur } : {}),
    ...(offre?.mot ? { mot: offre.mot } : {}),
    ...(offre?.propositions ? { propositions: true } : {}),
    ...(offre?.version ? { version: String(offre.version) } : {}),
    ...(choix?.modele ? { choisi: choix.modele } : {}),
    ...(choix?.options ? { prises: choix.options } : {}),
    /* CE QU'ELLE PEUT AJOUTER ELLE-MÊME POUR VOIR SON TOTAL BOUGER : les prix
       reçus, et la déduction. Ce n'est pas un montant qu'elle décide — la
       fonction recalcule tout au « Valider ». */
    deductionXof: deductionDuModele(offre, v?.modele),
    totalXof: totalDeLOffre(offre, choix),
    dureeMin: dureeDeLOffre(offre, choix),
    ...(v ? { modele: v.modele.id } : {}),
    places: (offre?.places ?? []).map((p) => ({ jour: p.jour, heure: p.heure })),
    /* L'ACOMPTE ET LA PLACE (23 novembre 2026) : ce qu'elle doit pour
       confirmer sa place, et si elle l'a déjà fait. */
    reference: `dev-${d.id}`,
    /* La maison part avec le paiement : sans elle, un paiement dont le devis
       n'existe pas encore au registre ignore sa maison. */
    branchId: String(d.branchId ?? ''),
    acompteXof: acompteAttendu({ lignes: d.lines ?? [], remisePct: d.globalDiscountPct, remiseXof: d.globalDiscountXof, pct: offre?.acomptePct ?? 0 }),
    acomptePct: Math.max(0, Math.min(100, Number(offre?.acomptePct) || 0)),
    ...(d.lienDuDevis?.paiement ? { paiement: d.lienDuDevis.paiement } : {}),
    ...(d.lienDuDevis?.placeLe && !d.lienDuDevis.paiement ? { placeTientJusqua: quandLaPlaceSeLibere(d.lienDuDevis.placeLe) } : {}),
    ...(d.lienDuDevis?.place ? { place: d.lienDuDevis.place } : {}),
  };
}
