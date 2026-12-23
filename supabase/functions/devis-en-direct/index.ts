import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/* devis-en-direct — le devis de la consultation, sur son téléphone
 * (22 novembre 2026).
 *
 * « Le même système de connexion automatique entre le Trône et les portables
 * de nos clients pour faire les devis […] des devis instantanés, avec
 * Valider, Oui j'accepte le devis, Oui je confirme ma place, prendre son
 * rendez-vous » (Yéman). Maquette FCTFNSr748gq1ecEHxhDMj, lot 1. La passation
 * est mnd-passation-sceau-et-devis.
 *
 * LA PIÈCE EST LA SEULE VÉRITÉ, ET ELLE RESTE AU SERVEUR. Le maître compose
 * l'offre dans la fenêtre de son rendez-vous : les modèles déjà chiffrés (ses
 * calibres, sa longueur), les options du catalogue à leur prix, la
 * consultation déjà réglée s'il y en a une, et les places que son agenda
 * propose. La page cliente ne reçoit que cela, et ne renvoie JAMAIS un
 * montant : elle renvoie un identifiant de modèle, des identifiants
 * d'options, puis un jour et une heure qui sont dans la liste. La fonction
 * recalcule les lignes à partir de l'offre (`lignesDuChoix`) : un prix forgé
 * ne sort pas de la Maison.
 *
 * TROIS GESTES, DANS L'ORDRE, ET RIEN NE RECULE :
 *   valider   — elle arrête ses choix ; la pièce reçoit ses lignes ;
 *   accepter  — « Oui, j'accepte le devis » ; le devis est accepté ;
 *   confirmer — « Oui, je confirme ma place » ; la place choisie est écrite
 *               sur la pièce, prise parmi celles que la Maison a proposées.
 * Chacun est idempotent : une page rouverte ne rejoue rien, et un geste
 * arrivé deux fois ne réécrit pas la pièce.
 *
 * L'ACOMPTE (lot 2, 23 novembre 2026) : la page paie par KkiaPay et la
 * fonction relit la transaction chez KkiaPay avant de rien poser (`payer`) ;
 * « Je règle à l'accueil » reste l'autre voie (`accueil`).
 *
 * CE QU'IL FAUT POUR LA DÉPLOYER : SUPABASE_URL et SERVICE_KEY (déjà posés
 * sur le projet), les clés KkiaPay (KKIAPAY_PUBLIC_KEY, KKIAPAY_PRIVATE_KEY,
 * KKIAPAY_SECRET_KEY), rien de plus. Elle vit sans `verify_jwt` (le journal
 * de mise en ligne) : la cliente n'a pas de compte, le jeton du lien protège
 * ses gestes, et la relève (`poser-le-registre`) ne s'ouvre qu'à la clé de
 * service.
 *
 * LES PAIEMENTS EN LIGNE SE POSENT (16 décembre 2026, les Portes du paiement,
 * A1) : l'acompte est inscrit au registre `payments` AVANT tout refus, à SA
 * pièce et à aucune autre ; un refus après un paiement réussi range l'argent
 * « à rapprocher » ; la base (0294) appelle `poser-le-registre` toutes les
 * cinq minutes pour l'argent que sa page n'a pas apporté. Voir plus bas.
 */

const VERSION = '2026-12-23-a · la consultation réglée ne se déduit que du modèle qui la porte : le Nouveau départ seul, dans une échelle de voies (Rubis)';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify({ version: VERSION, ...(obj as object) }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const ipOf = (req: Request): string => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';

/** LE FREIN PAR ADRESSE, celui des autres pages de la Maison. Une table
    absente ne bloque personne : on ne prend pas une page cliente en otage
    pour un compteur. */
async function permis(ip: string, seau: string, plafond: number): Promise<boolean> {
  const depuis = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count, error } = await admin.from('edge_rate_limits').select('*', { count: 'exact', head: true })
    .eq('bucket', seau).eq('ip', ip).gte('at', depuis);
  if (error) return true;
  if ((count ?? 0) >= plafond) return false;
  await admin.from('edge_rate_limits').insert({ bucket: seau, ip });
  return true;
}

// ── DEBUT copie de shared/devis-en-direct.ts (verifie-le-devis-en-direct la compare, mot pour mot)
/* ══ LE DEVIS EN DIRECT — 22 novembre 2026 ═══════════════════════════════
   « Le même système de connexion automatique entre le Trône et les portables
   de nos clients pour faire les devis ou les demandes de modèles de
   coiffures […] des devis instantanés, avec « Valider », « Oui, j'accepte le
   devis », « Oui, je confirme ma place », prendre son rendez-vous et faire
   le paiement en ligne si possible » (Yéman). Maquette jouable
   `FCTFNSr748gq1ecEHxhDMj` (version 2), lot 1 : le devis de la consultation
   en direct, les trois oui, la place. La passation est
   `mnd-passation-sceau-et-devis`.

   CE QUI EST TRANCHÉ PAR ELLE, ET NE SE ROUVRE PAS :
   · en consultation, elle reçoit son devis sur son téléphone : nombre de
     locks, longueur, modèle à choisir, options, suppléments ;
   · les options et les suppléments viennent du CATALOGUE du Trône, jamais
     inventés ;
   · les trois confirmations, à ces mots exacts : « Valider », « Oui,
     j'accepte le devis », « Oui, je confirme ma place » ;
   · elle prend elle-même son rendez-vous, et règle en ligne « si possible » ;
   · une demande par page, jamais deux mêlées.

   CE FICHIER EST PUR (aucun magasin, aucun React) : le banc
   `scripts/verifie-le-devis-en-direct.mjs --prouve` l'éprouve sans écran.
   Les calibres lui sont DONNÉS (ceux de `pricing.ts` à l'écran), jamais
   recalculés ici : une seule table les porte, et elle se règle aux
   Paramètres.

   LE TÉLÉPHONE NE DÉCIDE D'AUCUN MONTANT. Ce module calcule ce que la
   MAISON propose ; la page cliente reçoit des lignes déjà chiffrées, et la
   fonction du devis les recalcule au serveur avant de les lui montrer. Un
   prix qu'elle aurait pu forger ne sort jamais de la Maison. */

/** Le type d'une longueur, celui du catalogue (`LongueurId`), sans importer
    `catalog.ts` — qui porte des magasins. */
export type LongueurDuDevis = 'court' | 'mi-long' | 'long';
export const LONGUEURS_DU_DEVIS: readonly { id: LongueurDuDevis; nom: string; dit: string }[] = [
  { id: 'court', nom: 'Courtes', dit: 'jusqu’aux épaules' },
  { id: 'mi-long', nom: 'Mi-longues', dit: 'des épaules aux omoplates' },
  { id: 'long', nom: 'Longues', dit: 'au-delà des omoplates' },
];
export const rangDeLaLongueur = (id: unknown): number => (id === 'long' ? 2 : id === 'mi-long' ? 1 : 0);

/* ── LE CALIBRE, LU SUR LE NOMBRE DE LOCKS ──────────────────────────────
   La Maison parle en calibres (Jumbo, Medium, Mini…), pas en tranches : le
   maître tape le nombre de locks, le Trône lit le calibre, et le prix du
   modèle suit son coefficient. Les bornes et les coefficients viennent des
   Paramètres (`MODEL_BANDS_SEED` de `pricing.ts`). */
export type BandeLue = { id?: string; name?: string; maxLocks: number | null; coef: number; durCoef: number };
export type CalibreLu = { nom: string; min: number; max: number | null; coef: number; durCoef: number };

export function calibreDuNombreDeLocks(nLocks: unknown, bands: readonly BandeLue[]): CalibreLu | null {
  const locks = Math.floor(Number(nLocks));
  if (!(locks >= 1) || !bands.length) return null;
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (b.maxLocks === null || locks <= b.maxLocks) {
      const min = i === 0 ? 1 : Number(bands[i - 1].maxLocks ?? 0) + 1;
      return { nom: String(b.name ?? '').trim() || `Calibre ${i + 1}`, min, max: b.maxLocks, coef: Number(b.coef) || 1, durCoef: Number(b.durCoef) || 1 };
    }
  }
  return null;
}

/** « Medium · 81 à 150 locks », « Galaxy · 551 locks et plus ». */
export const calibreDit = (c: CalibreLu | null): string =>
  !c ? '' : c.max === null ? `${c.nom} · ${c.min} locks et plus` : `${c.nom} · ${c.min} à ${c.max} locks`;

/* ── LES PRIX ───────────────────────────────────────────────────────────── */
/** Le prix d'un modèle se dit au demi-millier, jamais au franc près : la
    Maison ne vend pas 26 437 F. */
export const ARRONDI_DU_DEVIS_XOF = 500;
export const arrondiDuDevis = (x: number): number => Math.round((Number(x) || 0) / ARRONDI_DU_DEVIS_XOF) * ARRONDI_DU_DEVIS_XOF;

/** Le prix d'un modèle de consultation : sa base × le coefficient du calibre. */
export const prixDuModele = (baseXof: number, coef: number): number => arrondiDuDevis((Number(baseXof) || 0) * (Number(coef) || 1));

/** Sa durée : celle du catalogue, allongée par le calibre (au quart d'heure). */
export const dureeDuModele = (minutes: number, durCoef: number): number =>
  Math.max(0, Math.round(((Number(minutes) || 0) * (Number(durCoef) || 1)) / 15) * 15);

/** La durée dite : « 3 h 30 », « 45 min ». */
export function dureeDite(minutes: number): string {
  const t = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(t / 60); const m = t % 60;
  if (!h) return m ? `${m} min` : '—';
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Le prix d'une option du catalogue, pour SA longueur. Une option qu'il ne
    vend pas à cette longueur ne se propose pas. */
export function prixDeLOption(prix: number | readonly number[] | undefined, longueur: LongueurDuDevis): number | null {
  if (prix === undefined || prix === null) return null;
  if (Array.isArray(prix)) {
    const v = prix[rangDeLaLongueur(longueur)];
    return v === undefined ? null : Math.round(Number(v) || 0);
  }
  return Math.round(Number(prix) || 0);
}

/* ── LES LIGNES ET LE TOTAL ─────────────────────────────────────────────── */
export type LigneDuDevisEnDirect = {
  /** Le libellé que la cliente lit, tel qu'il partira sur la pièce. */
  label: string;
  xof: number;
  /** Une ligne de la Maison (le modèle), une option qu'elle a cochée, un
      supplément qu'on lui inclut, la consultation déduite. */
  genre: 'modele' | 'option' | 'supplement' | 'consultation';
};

/** La consultation déjà réglée se déduit UNE fois, et seulement si elle a
    été payée. C'est une ligne négative, dite « déduite ». */
export function ligneDeLaConsultationDejaReglee(paidXof: number, label: string): LigneDuDevisEnDirect | null {
  const x = Math.round(Number(paidXof) || 0);
  return x > 0 ? { label, xof: -x, genre: 'consultation' } : null;
}

/** Le total : jamais sous zéro. */
export const totalDuDevis = (lignes: readonly LigneDuDevisEnDirect[]): number =>
  Math.max(0, lignes.reduce((s, l) => s + (Math.round(Number(l.xof) || 0)), 0));

/** L'acompte : le taux réglé au Trône (`depositPctFor`, 30 % par défaut). */
export const acompteDuDevisEnDirect = (totalXof: number, pct: number): number =>
  Math.max(0, Math.round((Math.max(0, Math.round(Number(totalXof) || 0)) * Math.max(0, Math.min(100, Number(pct) || 0))) / 100));

/* ── LES TROIS OUI ────────────────────────────────────────────────────────
   « Trois confirmations, à ces mots exacts » (Yéman). Un seul geste par
   page : le devis, puis « Valider » ; la relecture, puis « Oui, j'accepte le
   devis » ; le calendrier, puis « Oui, je confirme ma place ». */
export type EtapeDuDevisEnDirect = 'devis' | 'valide' | 'accepte' | 'place' | 'scelle';
export const ETAPES_DU_DEVIS_EN_DIRECT: readonly EtapeDuDevisEnDirect[] = ['devis', 'valide', 'accepte', 'place', 'scelle'];

export type GesteDuDevisEnDirect = 'valider' | 'accepter' | 'confirmer';

export const LES_TROIS_OUI: Record<GesteDuDevisEnDirect, string> = {
  valider: 'Valider',
  accepter: 'Oui, j’accepte le devis',
  confirmer: 'Oui, je confirme ma place',
};

/** Ce que le geste fait à l'état, et ce qu'il exige. Le geste d'une étape
    passée ne se rejoue pas : une page rouverte ne reclique pas deux fois. */
export function apresLeGeste(etape: EtapeDuDevisEnDirect, geste: GesteDuDevisEnDirect): EtapeDuDevisEnDirect | null {
  if (etape === 'devis' && geste === 'valider') return 'valide';
  if (etape === 'valide' && geste === 'accepter') return 'accepte';
  if (etape === 'accepte' && geste === 'confirmer') return 'place';
  return null;
}

/** Le geste que la page attend, à cette étape — et rien après « place ». */
export const gesteAttendu = (etape: EtapeDuDevisEnDirect): GesteDuDevisEnDirect | null =>
  etape === 'devis' ? 'valider' : etape === 'valide' ? 'accepter' : etape === 'accepte' ? 'confirmer' : null;

/** L'étape où il en est, à partir de l'état de la pièce au Trône. La pièce
    (`Invoice`) garde ses états ; ce module ne les réécrit pas. */
export function etapeDeLaPiece(status: string | undefined, aSaPlace: boolean, payee: boolean): EtapeDuDevisEnDirect {
  if (payee) return 'scelle';
  if (aSaPlace || status === 'confirmé') return 'place';
  if (status === 'acceptée') return 'accepte';
  if (status === 'envoyée') return 'valide';
  return 'devis';
}

/* ── LA PLACE ───────────────────────────────────────────────────────────── */
/** Une place est TENUE dès qu'elle est choisie, et CONFIRMÉE quand l'argent
    est arrivé (ou qu'elle a dit qu'elle réglerait à l'accueil : le Trône le
    pose). Sans acompte, elle se libère — au bout de combien de temps, c'est
    une question posée à Yéman, pas une règle de ce fichier. */
export type EtatDeLaPlace = 'tenue' | 'confirmee' | 'liberee';
export const placeDite = (e: EtatDeLaPlace): string =>
  e === 'confirmee' ? 'confirmée' : e === 'liberee' ? 'libérée' : 'tenue';

/** Ce que la Maison dit d'un devis qui part : ses trois mots, et la phrase
    qui les annonce. */
export function motDUneEtape(etape: EtapeDuDevisEnDirect): string {
  if (etape === 'devis') return 'Voici votre devis. Lisez-le, et validez ce qui vous plaît.';
  if (etape === 'valide') return 'Vos choix sont arrêtés. Il reste à accepter le devis.';
  if (etape === 'accepte') return 'Choisissez votre place : la Maison vous y attend.';
  if (etape === 'place') return 'Votre place est tenue. L’acompte la confirme.';
  return 'Merci.';
}

/** LES SALUTATIONS DU DERNIER ÉCRAN — « Merci. », signé « Maison MND ». */
export const MERCI_DU_DEVIS = 'Merci.';
export const SIGNATURE_DU_DEVIS = 'Maison MND';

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
// ── FIN copie de shared/devis-en-direct.ts

const FORME_DU_JETON = /^[23456789abcdefghjkmnpqrstuvwxyz]{14}$/;

type Ligne = { id: string; branch_id: string; data: Record<string, unknown>; updated_at?: string };

/** La pièce du jeton : une seule, sinon personne. */
async function laPieceDuJeton(jeton: string): Promise<Ligne | null> {
  const { data, error } = await admin.from('invoices').select('id,branch_id,data,updated_at')
    .eq('data->lienDuDevis->>jeton', jeton).limit(2);
  if (error) throw new Error(error.message);
  const lues = (data ?? []) as Ligne[];
  return lues.length === 1 ? lues[0] : null;
}

const devisDe = (p: Ligne): DevisLuEnDirect => ({ ...(p.data ?? {}), id: p.id, branchId: p.branch_id } as unknown as DevisLuEnDirect);

/** L'ÉCRITURE SOUS CONDITION (16 décembre 2026, les Portes du paiement, A1) :
    la pièce telle qu'on l'a lue (`updated_at`), sinon rien. Un geste passé
    entre-temps (son paiement, l'équipe au Trône) n'est jamais écrasé : le
    geste se rejoue sur la pièce relue (`surLaPieceRelue`). Rend vrai quand
    la pièce est écrite. */
async function ecris(p: Ligne, data: Record<string, unknown>): Promise<boolean> {
  let q = admin.from('invoices').update({ data }).eq('id', p.id);
  if (p.updated_at) q = q.eq('updated_at', p.updated_at);
  const { data: ecrites, error } = await q.select('id');
  if (error) throw new Error(error.message);
  return (ecrites ?? []).length > 0;
}

/** Trois essais, puis la main rendue : une pièce qui bouge sans cesse ne retient pas la page. */
const ESSAIS_D_ECRITURE = 3;

/** UN GESTE SUR LA PIÈCE RELUE : le geste rend sa réponse, ou `null` quand
    la pièce a bougé sous lui ; il se rejoue alors sur la pièce relue. */
async function surLaPieceRelue(jeton: string, geste: (piece: Ligne) => Promise<Response | null>): Promise<Response> {
  for (let essai = 0; essai < ESSAIS_D_ECRITURE; essai++) {
    const piece = await laPieceDuJeton(jeton);
    if (!piece) return json({ error: 'lien_introuvable' }, 404);
    const r = await geste(piece);
    if (r) return r;
  }
  return json({ error: 'ecriture' }, 409);
}

const page = (d: DevisLuEnDirect) => pageDuDevisEnDirect({ devis: d, maintenant: new Date() });
/** La page d'une pièce qu'on vient d'écrire : sa maison comprise (KkiaPay la reçoit avec le paiement). */
const pageDe = (piece: Ligne, data: Record<string, unknown>) => page(devisDe({ ...piece, data }));
/** La page telle que `devisVu` la voit : l'argent qui attend sa pose compris,
    et celui reçu mais mis de côté dit à part (`recuXof`, contre-relecture
    A1, m5) : jamais montré comme payé. */
const pageVue = (v: { d: DevisLuEnDirect; recuXof: number }) => ({ ...page(v.d), ...(v.recuXof > 0 ? { recuXof: v.recuXof } : {}) });

/** LIRE — la page, et la marque d'ouverture (une fois). */
async function lire(req: Request, b: Record<string, unknown>, noterLOuverture: boolean) {
  if (!(await permis(ipOf(req), 'devis-lire', 60))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!FORME_DU_JETON.test(jeton)) return json({ error: 'lien' }, 400);
  const piece = await laPieceDuJeton(jeton);
  if (!piece) return json({ ok: true, page: { etat: 'introuvable' } });
  /* LA LECTURE N'ÉCRIT PLUS (16 décembre 2026, les Portes du paiement, A1).
     La place tombée (vingt-quatre heures sans acompte) se LIT sur la pièce
     (`etatDuDevisEnDirect`) : elle ne s'efface plus à la lecture, elle se
     remplace au « Oui, je confirme ma place » suivant — et jamais tant qu'un
     paiement de son devis attend au registre (`devisVu`). La seule marque
     qui reste est celle de l'ouverture, que le Trône lit (« Devis ouvert ») :
     posée UNE fois, sous condition, sur la pièce telle qu'elle a été lue ;
     une pièce qui a bougé entre-temps ne la reçoit pas (la lecture suivante
     la posera), et rien d'autre n'est réécrit. */
  const vu = await devisVu(piece);
  const lienLu = piece.data?.lienDuDevis as Record<string, unknown> | undefined;
  if (noterLOuverture && lienLu && !lienLu.ouvertLe) {
    await ecris(piece, { ...(piece.data ?? {}), lienDuDevis: { ...lienLu, ouvertLe: new Date().toISOString() } });
  }
  return json({ ok: true, page: pageVue(vu) });
}

/** VALIDER — ses choix sont arrêtés, et la pièce reçoit ses lignes. */
async function valider(req: Request, b: Record<string, unknown>) {
  if (!(await permis(ipOf(req), 'devis-valider', 30))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!FORME_DU_JETON.test(jeton)) return json({ error: 'lien' }, 400);
  return await surLaPieceRelue(jeton, async (piece) => {
    const d = devisDe(piece);
    if (!d.lienDuDevis) return json({ error: 'lien_introuvable' }, 404);
    if (d.lienDuDevis.valideLe) return json({ ok: true, deja: true, page: page(d) });
    /* UN DEVIS DÉJÀ ACCEPTÉ NE SE REMODÈLE PAS : ses choix sont arrêtés. */
    if (d.lienDuDevis.accepteLe) return json({ error: 'deja_accepte' }, 409);
    const choix = {
      modele: String(b.modele ?? '').trim(),
      options: Array.isArray(b.options) ? (b.options as unknown[]).map((x) => String(x)).slice(0, 20) : [],
    };
    if (!choixValable(d.devisDuFauteuil, choix)) return json({ error: 'choix' }, 400);
    /* UN DEVIS AJUSTÉ SE RELIT AVANT DE SE VALIDER (18 décembre 2026, Rubis).
       La consultation continue pendant qu'elle lit : une réponse changée
       refait les prix, et le Trône marque chaque offre (`version`). Sa page
       renvoie la marque qu'elle a lue ; si l'offre a changé depuis, rien ne
       s'écrit : la page relue lui revient, elle relit, puis valide. Une page
       d'avant, qui ne dit pas de marque, passe comme toujours. */
    const versionDeLOffre = String(d.devisDuFauteuil?.version ?? '');
    if (versionDeLOffre && b.version != null && String(b.version) !== versionDeLOffre) {
      return json({ error: 'devis_change', page: page(d) }, 409);
    }
    const { lignes, deductionXof, remiseXof, libelle } = lignesDuChoix(d.devisDuFauteuil, choix, Number(d.devisDuFauteuil?.deductionXof) || 0);
    if (!lignes.length) return json({ error: 'choix' }, 400);
    const quand = new Date().toISOString();
    const neuve: Record<string, unknown> = {
      ...(piece.data ?? {}),
      status: 'envoyée',
      /* Une proposition entière (Rubis) garde ses prestations, ses produits
         et ses semaines : c'est d'elles que le Carnet pose la séance. */
      lines: lignes.map((l, i) => ({
        ...l,
        id: `dv-${jeton.slice(0, 8)}-${i + 1}`, label: l.label, qty: l.qty, unitXof: l.unitXof,
        discountPct: l.discountPct ?? 0, discountXof: l.discountXof ?? 0,
      })),
      globalDiscountPct: 0,
      /* La consultation déduite, et la remise en francs de la proposition. */
      globalDiscountXof: deductionXof + remiseXof,
      ...(libelle ? { discountLabel: libelle } : {}),
      choixDeLaCliente: { modele: choix.modele, options: choix.options, valideLe: quand },
      lienDuDevis: { ...d.lienDuDevis, valideLe: quand },
    };
    if (!(await ecris(piece, neuve))) return null;
    return json({ ok: true, page: pageDe(piece, neuve) });
  });
}

/** ACCEPTER — « Oui, j'accepte le devis ». */
async function accepter(req: Request, b: Record<string, unknown>) {
  if (!(await permis(ipOf(req), 'devis-accepter', 30))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!FORME_DU_JETON.test(jeton)) return json({ error: 'lien' }, 400);
  return await surLaPieceRelue(jeton, async (piece) => {
    const d = devisDe(piece);
    if (!d.lienDuDevis) return json({ error: 'lien_introuvable' }, 404);
    if (d.lienDuDevis.accepteLe) return json({ ok: true, deja: true, page: page(d) });
    if (!d.lienDuDevis.valideLe) return json({ error: 'pas_valide' }, 409);
    const neuve: Record<string, unknown> = {
      ...(piece.data ?? {}),
      status: 'acceptée',
      lienDuDevis: { ...d.lienDuDevis, accepteLe: new Date().toISOString() },
    };
    if (!(await ecris(piece, neuve))) return null;
    return json({ ok: true, page: pageDe(piece, neuve) });
  });
}

/* ══ SA PROPRE DATE, JUGÉE AU SERVEUR — 3 décembre 2026 ══════════════════
   Les mêmes règles que la porte du site pour un jour et une heure (la
   fenêtre d'ouverture de `ouvertureDuJour`, exceptions comprises ; jamais
   avant 08:30 ; la borne de la réservation), lues dans `mnd_settings.hours`
   et `mnd_horaires_exceptions`. */
const PREMIER_RENDEZ_VOUS_MIN_DU_DEVIS = 8 * 60 + 30;
/** La réservation ne s'ouvre pas au-delà de quatre mois (la borne du site). */
const HORIZON_DU_DEVIS_JOURS = 130;
const JOURS_DE_LA_SEMAINE = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const minutesDe = (h: unknown): number => {
  const m = /^(\d{1,2})[:h](\d{2})?/.exec(String(h ?? '').trim());
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : Number.NaN;
};
export type RefusDeSaDate = 'place' | 'place_passee' | 'place_trop_loin' | 'jour_ferme' | 'heure_hors_ouverture';

/** La fenêtre du jour, exceptions de la Maison comprises (pas celles d'un membre). */
export function fenetreDuJourDuDevis(
  iso: string,
  semaine: readonly { key?: unknown; open?: unknown; close?: unknown; closed?: unknown }[],
  exceptions: readonly { date?: unknown; staffId?: unknown; open?: unknown; close?: unknown; closed?: unknown }[],
): { ouvert: false } | { ouvert: true; de: number; a: number } {
  const jour = semaine.find((h) => String(h.key ?? '') === JOURS_DE_LA_SEMAINE[new Date(`${iso}T12:00:00Z`).getUTCDay()]);
  const ex = exceptions.find((e) => String(e.date ?? '') === iso && !e.staffId);
  if (!jour) return { ouvert: false };
  if (ex && ex.closed) return { ouvert: false };
  if (jour.closed && !(ex && ex.closed === false)) return { ouvert: false };
  const de = minutesDe(ex?.open && String(ex.open).trim() ? ex.open : jour.open);
  const a = minutesDe(ex?.close && String(ex.close).trim() ? ex.close : jour.close);
  return Number.isFinite(de) && Number.isFinite(a) && a > de ? { ouvert: true, de, a } : { ouvert: false };
}

/** Sa date tient-elle ? `null` si oui ; sinon le refus, que sa page dit. */
export function jugeSaPropreDate(o: {
  jour: string; heure: string; dureeMin: number; maintenant: number;
  semaine: Parameters<typeof fenetreDuJourDuDevis>[1]; exceptions: Parameters<typeof fenetreDuJourDuDevis>[2];
}): RefusDeSaDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.jour) || !/^\d{2}:\d{2}$/.test(o.heure)) return 'place';
  const aujourdhui = jourDeCotonou(new Date(o.maintenant));
  if (o.jour < aujourdhui) return 'place_passee';
  const borne = new Date(`${aujourdhui}T12:00:00Z`);
  borne.setUTCDate(borne.getUTCDate() + HORIZON_DU_DEVIS_JOURS);
  if (o.jour > borne.toISOString().slice(0, 10)) return 'place_trop_loin';
  const debut = minutesDe(o.heure);
  if (o.jour === aujourdhui && debut <= minutesDe(heureDeCotonou(new Date(o.maintenant)))) return 'place_passee';
  const f = fenetreDuJourDuDevis(o.jour, o.semaine, o.exceptions);
  if (!f.ouvert) return 'jour_ferme';
  const duree = Math.max(1, Math.round(Number(o.dureeMin) || 60));
  if (debut < Math.max(f.de, PREMIER_RENDEZ_VOUS_MIN_DU_DEVIS) || debut + duree > f.a) return 'heure_hors_ouverture';
  return null;
}

async function saPropreDateSeTient(jour: string, heure: string, dureeMin: number): Promise<RefusDeSaDate | null> {
  const { data, error } = await admin.from('documents').select('key,data').in('key', ['mnd_settings', 'mnd_horaires_exceptions']);
  if (error) throw new Error(error.message);
  const doc = (k: string): unknown => (data ?? []).find((x: { key: string }) => x.key === k)?.data;
  const reglages = (doc('mnd_settings') ?? {}) as { hours?: unknown };
  const brut = doc('mnd_horaires_exceptions') as unknown;
  const exceptions = Array.isArray(brut) ? brut : Array.isArray((brut as { items?: unknown })?.items) ? (brut as { items: unknown[] }).items : [];
  return jugeSaPropreDate({
    jour, heure, dureeMin, maintenant: Date.now(),
    semaine: Array.isArray(reglages.hours) ? reglages.hours as never : [],
    exceptions: exceptions as never,
  });
}

/** CONFIRMER — « Oui, je confirme ma place », parmi celles proposées, ou à sa propre date. */
async function confirmer(req: Request, b: Record<string, unknown>) {
  if (!(await permis(ipOf(req), 'devis-confirmer', 30))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!FORME_DU_JETON.test(jeton)) return json({ error: 'lien' }, 400);
  return await surLaPieceRelue(jeton, (piece) => confirmerSurLaPiece(piece, b));
}

async function confirmerSurLaPiece(piece: Ligne, b: Record<string, unknown>): Promise<Response | null> {
  const { d, attente, recuXof } = await devisVu(piece);
  if (!d.lienDuDevis) return json({ error: 'lien_introuvable' }, 404);
  const jour = String(b.jour ?? '').trim();
  const heure = String(b.heure ?? '').trim();
  /* LA PLACE : CELLES QUE LA MAISON PROPOSE, OU SA PROPRE DATE (3 décembre
     2026, « donner la possibilité au client de choisir sa propre date »,
     Yéman). Sa page lit les heures libres comme le site (le même calendrier,
     par la clé publique) ; ici, une date hors de l'offre se juge à son tour :
     sa forme, l'horizon de la réservation, et l'ouverture de la Maison ce
     jour-là, 08:30 au plus tôt, la séance finie avant la fermeture. L'agenda
     lui-même (fauteuils, maîtres) se rejuge quand l'équipe pose la séance au
     Trône (« Planifier la séance »). */
  const proposees = d.devisDuFauteuil?.places ?? [];
  if (!proposees.some((x) => x.jour === jour && x.heure === heure)) {
    const refus = await saPropreDateSeTient(jour, heure, dureeDeLOffre(d.devisDuFauteuil, d.choixDeLaCliente));
    if (refus) return json({ error: refus }, 400);
  }
  /* LA PREMIÈRE PLACE TIENT : réglée (en ligne ou à l'accueil), tenue
     (vingt-quatre heures), ou tant qu'un paiement de son devis attend au
     registre. Tombée, elle se remplace ICI, au geste suivant : la lecture
     ne l'efface plus (16 décembre 2026, les Portes du paiement, A1). */
  const l = d.lienDuDevis;
  if (l.place && (l.paiement?.le || attente.length > 0 || placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant: Date.now() }))) {
    return json({ ok: true, deja: true, page: pageVue({ d, recuXof }) });
  }
  if (!l.accepteLe) return json({ error: 'pas_accepte' }, 409);
  /* Un paiement attend au registre sans place à confirmer (une place pas
     encore choisie quand l'argent est arrivé) : la relève le juge ; rien ne
     se choisit par-dessus en attendant. */
  if (attente.length > 0) return json({ error: 'paiement_en_cours' }, 409);
  const quand = new Date().toISOString();
  const { place: _ancienne, placeLe: _ancienneLe, ...lienLu } = (piece.data?.lienDuDevis ?? {}) as Record<string, unknown>;
  const neuve: Record<string, unknown> = {
    ...(piece.data ?? {}),
    status: 'confirmé',
    lienDuDevis: { ...lienLu, ...(l.place ? { libereLe: quand } : {}), place: { jour, heure }, placeLe: quand },
  };
  if (!(await ecris(piece, neuve))) return null;
  return json({ ok: true, page: pageVue({ d: devisDe({ ...piece, data: neuve }), recuXof }) });
}

/* ══ LA PLACE LIBÉRÉE, L'ACOMPTE — 23 novembre 2026 ════════════════════
   La réponse de Yéman : une place choisie mais pas payée SE LIBÈRE AU BOUT
   DE VINGT-QUATRE HEURES, et « Je règle à l'accueil » reste une autre voie.
   La fonction juge à chaque lecture ; une page laissée ouverte dans un
   téléphone ne décide rien. */
const KKIA_BASE = Deno.env.get('KKIAPAY_API_BASE') ?? 'https://api.kkiapay.me';
const KKIA_VERIFY_PATH = '/api/v1/transactions/status';

/** Ce que KkiaPay rend d'une transaction. `state` : la chaîne (ou l'objet)
    que la page a confiée au widget (`data`, avec notre référence) ;
    `partnerId` : son doublon ; `performed_at` : l'heure du paiement. */
type KkiaTransaction = {
  status?: string; amount?: number; fees?: number; source?: string; failureMessage?: string;
  state?: unknown; partnerId?: unknown; performed_at?: string;
};

/** LES NOMS DES CHAMPS DE KKIAPAY, UNE FOIS (16 décembre 2026, contre-relecture
    A1, M1) : la première transaction relue dit au journal les NOMS de ce que
    KkiaPay rend, et ceux de son `state`, JAMAIS une valeur. Le premier vrai
    paiement de devis dira ainsi si la référence revient (docs/REPRENDRE.md). */
let lesChampsSontDits = false;
function ditLesChampsDeKkiaPay(tx: unknown): void {
  if (lesChampsSontDits || !tx || typeof tx !== 'object') return;
  lesChampsSontDits = true;
  let etat: unknown = (tx as { state?: unknown }).state;
  if (typeof etat === 'string') { try { etat = JSON.parse(etat); } catch { etat = null; } }
  console.info('devis-en-direct : les champs de KkiaPay', JSON.stringify({
    champs: Object.keys(tx as object).sort(),
    etat: etat && typeof etat === 'object' ? Object.keys(etat as object).sort() : [],
  }));
}

/** La transaction, relue chez KkiaPay : le retour du widget ne prouve rien.
    Huit secondes au plus : KkiaPay qui se tait ne retient ni la page ni la relève. */
async function transaction(transactionId: string): Promise<KkiaTransaction> {
  const res = await fetch(`${KKIA_BASE}${KKIA_VERIFY_PATH}`, {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': Deno.env.get('KKIAPAY_PUBLIC_KEY') ?? '',
      'x-private-key': Deno.env.get('KKIAPAY_PRIVATE_KEY') ?? '',
      'x-secret-key': Deno.env.get('KKIAPAY_SECRET_KEY') ?? '',
    },
    body: JSON.stringify({ transactionId }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(res.status === 404 ? 'transaction_introuvable' : `kkiapay_${res.status} ${detail.slice(0, 160)}`);
  }
  const tx = (await res.json()) as KkiaTransaction;
  ditLesChampsDeKkiaPay(tx);
  return tx;
}

const jourDeCotonou = (d: Date): string => new Date(d.getTime() + 3_600_000).toISOString().slice(0, 10);
const heureDeCotonou = (d: Date): string => new Date(d.getTime() + 3_600_000).toISOString().slice(11, 16);

/* ══ LES PAIEMENTS EN LIGNE SE POSENT — 16 décembre 2026 ═════════════════
   Les Portes du paiement, vague A1 (L09). Avant, l'acompte entrait sur la
   seule foi de la page : n'importe quelle transaction KkiaPay réussie et
   assez grosse, sans regarder à qui elle appartenait ni si elle avait déjà
   servi ; la place se libérait AVANT la relecture de KkiaPay (un paiement
   réussi pouvait être refusé sans laisser de trace) ; le surplus se perdait ;
   chaque écriture écrasait la pièce ; et le filet de KkiaPay
   (`kkiapay-webhook`) inscrivait `dev-<pièce>` au registre sans que personne
   ne le pose jamais.
   Désormais, DANS CET ORDRE : KkiaPay relu ; la transaction inscrite au
   registre `payments` sous la référence de SON devis (refusée si elle y est
   déjà sous une autre référence, ou portée par une autre pièce) ; SEULEMENT
   ENSUITE l'accord, la place et le montant. Un refus après un paiement
   réussi range l'argent « à rapprocher » sur sa ligne du registre
   (`range_au_registre`, 0266) : il ne se perd jamais, la direction le voit
   aux encaissements. L'acompte prend ce qui est attendu ; le surplus reste
   au registre, en trop-perçu. La place tient tant qu'un paiement réussi de
   son devis attend sa pose. L'équipe est prévenue (push-notify), et la
   trace du règlement (`reglementsEnLigne`) donne au Trône son annonce et son
   reçu. Le devis reste HORS de la porte de la base (`verse_sur_la_piece` ne
   connaît que les factures) : il s'écrit ici, sous condition. */
const PREFIXE_DU_REGISTRE_DU_DEVIS = 'dev-';
const referenceDuDevis = (pieceId: string): string => `${PREFIXE_DU_REGISTRE_DU_DEVIS}${pieceId}`;
/** Le versement d'une transaction, sur la pièce : `kkia-<transaction>`. */
const versementDe = (transactionId: string): string => `kkia-${transactionId}`;
/** Sa page a sa chance (90 s) ; la relève attend deux minutes ; passé un jour, la ligne n'est plus à elle. */
const LA_CHANCE_DE_SA_PAGE_MS = 90_000;
const LA_RELEVE_ATTEND_MS = Math.max(2 * 60_000, LA_CHANCE_DE_SA_PAGE_MS);
const PAIEMENT_EN_VERIFICATION_MS = 24 * 60 * 60_000;
const PLAFOND_DE_LA_RELEVE = 20;

const enFrancs = (x: unknown): number => { const v = Number(x); return Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0; };

/** EN TÂCHE DE FOND (`EdgeRuntime.waitUntil`, la garde de demande-submit) :
    une notification part après la réponse, et la relève rend la main dans
    le délai de la base (contre-relecture A1, m10). Sans lui, la promesse
    court seule. */
function enTacheDeFond(p: Promise<unknown>): void {
  const er = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  try { er?.waitUntil?.(p); } catch { /* sans tâche de fond, la promesse court seule */ }
  p.catch(() => { /* déjà dit au journal */ });
}

/** LA RÉFÉRENCE QUE KKIAPAY PORTE (contre-relecture A1, M1) : `state.partnerId`
    (l'objet, ou la chaîne JSON que la page a confiée au widget), sinon
    `partnerId` : l'ordre de kkiapay-webhook. Vide quand KkiaPay n'en dit rien. */
function laReferenceDeKkiaPay(tx: KkiaTransaction): string {
  let etat: unknown = tx.state;
  if (typeof etat === 'string') { try { etat = JSON.parse(etat); } catch { etat = null; } }
  const deLEtat = etat && typeof etat === 'object' ? String((etat as { partnerId?: unknown }).partnerId ?? '').trim() : '';
  return deLEtat || String(tx.partnerId ?? '').trim();
}

/** Les horloges de KkiaPay et de la Maison peuvent différer de quelques minutes. */
const MARGE_DES_HORLOGES_MS = 5 * 60_000;

type LienDeLaTransaction =
  | { ok: true; preuve: 'reference' | 'sans_reference'; payeLe?: string }
  | { ok: false; refus: 'pas_pour_cette_piece' | 'avant_la_piece' };

/** LA TRANSACTION EST-ELLE CELLE DE CETTE PIÈCE ? (contre-relecture A1, M1)
    Quand KkiaPay porte une référence, elle doit être la nôtre (`dev-…`,
    `cmd-…`) : sinon l'argent appartient à une autre pièce de la Maison, et
    rien n'est inscrit. Sans référence, le paiement doit dater d'APRÈS la
    naissance de la pièce quand KkiaPay donne son heure (`performed_at`) :
    une vieille transaction ne règle pas une pièce neuve. `payeLe` : l'heure
    de KkiaPay, celle qui juge l'arrivée de l'argent (m9). */
function lienDeLaTransaction(tx: KkiaTransaction, reference: string, neeLe: unknown): LienDeLaTransaction {
  const saReference = laReferenceDeKkiaPay(tx);
  const paye = Date.parse(String(tx.performed_at ?? ''));
  const payeLe = Number.isFinite(paye) ? new Date(paye).toISOString() : undefined;
  if (saReference) return saReference === reference ? { ok: true, preuve: 'reference', payeLe } : { ok: false, refus: 'pas_pour_cette_piece' };
  const nee = Date.parse(String(neeLe ?? ''));
  if (Number.isFinite(paye) && Number.isFinite(nee) && paye + MARGE_DES_HORLOGES_MS < nee) return { ok: false, refus: 'avant_la_piece' };
  return { ok: true, preuve: 'sans_reference', payeLe };
}

/** LA LIMITE D'ESSAIS (contre-relecture A1, M1) : cinq refus par pièce et
    par heure, comptés dans la table de débit de la Maison
    (`edge_rate_limits`, 0007, celle de `permis` ; la clé est la pièce, comme
    la clé d'un numéro chez 0222). Au-delà, 429 : un numéro de transaction
    tiré au hasard n'apprend plus rien de la Maison. Une table illisible ne
    bloque personne. */
const REFUS_PAR_PIECE_ET_PAR_HEURE = 5;
async function tropDeRefus(seau: string, pieceId: string): Promise<boolean> {
  const depuis = new Date(Date.now() - 60 * 60_000).toISOString();
  const { count, error } = await admin.from('edge_rate_limits').select('*', { count: 'exact', head: true })
    .eq('bucket', seau).eq('ip', pieceId).gte('at', depuis);
  if (error) return false;
  return (count ?? 0) >= REFUS_PAR_PIECE_ET_PAR_HEURE;
}
async function noteUnRefus(seau: string, pieceId: string): Promise<void> {
  const { error } = await admin.from('edge_rate_limits').insert({ bucket: seau, ip: pieceId, at: new Date().toISOString() });
  if (error) console.error('le refus n a pas ete compte', String(error.message ?? '').slice(0, 120));
}
const SEAU_DES_REFUS = 'devis-payer-refus';

/** L'acompte attendu, calculé sur la pièce (le taux posé à l'envoi du devis). */
const acompteDe = (d: DevisLuEnDirect): number => acompteAttendu({
  lignes: d.lines ?? [], remisePct: d.globalDiscountPct, remiseXof: d.globalDiscountXof,
  pct: d.devisDuFauteuil?.acomptePct ?? 0,
});

/** CE QUE LE DEVIS ATTEND (contre-relecture A1, m3) : l'acompte, jamais plus
    que ce qui reste à payer sur la pièce (son total moins ses versements) ;
    sans acompte, ce qui reste. Zéro : le devis est déjà réglé. */
function ceQueLeDevisAttend(d: DevisLuEnDirect): number {
  const acompte = acompteDe(d);
  const total = totalDeLaPieceDuDevis(d.lines ?? [], d.globalDiscountPct, d.globalDiscountXof);
  const verse = ((d as unknown as { payments?: { amountXof?: unknown }[] }).payments ?? []).reduce((s, v) => s + enFrancs(v?.amountXof), 0);
  const reste = Math.max(0, total - verse);
  return acompte > 0 ? Math.min(acompte, reste) : reste;
}

type JugementDeLaPose = { pose: true; montantXof: number; surplusXof: number } | { pose: false; raison: string; attenduXof: number };

/** LA RÈGLE DE LA POSE, UNE SEULE (contre-relecture A1, m5) : la pose
    (`poseLAcompte`) et la page (`devisVu`) la lisent toutes deux. Sans
    accord ni place, la place tombée avant l'arrivée de l'argent, le devis
    déjà réglé, le paiement plus court que l'attendu : rien ne se pose.
    Sinon l'attendu, jamais plus ; ce qui dépasse reste au registre. La
    place se juge à l'ARRIVÉE de l'argent (`arrivee`) : posé par la relève
    deux minutes plus tard, il tenait. Une place réglée à l'accueil tient
    toujours, et l'argent en ligne prend sa suite. */
function jugeLaPose(d: DevisLuEnDirect, montantXof: number, arrivee: number): JugementDeLaPose {
  const l = d.lienDuDevis;
  if (!l) return { pose: false, raison: 'piece_introuvable', attenduXof: 0 };
  if (l.paiement?.moyen === 'en-ligne') return { pose: false, raison: RAISON_DEJA_REGLE, attenduXof: 0 };
  if (!l.accepteLe || !l.place || !placeEncoreTenue({ placeLe: l.placeLe, payee: !!l.paiement?.le, maintenant: arrivee })) {
    return { pose: false, raison: RAISON_SANS_PLACE, attenduXof: 0 };
  }
  const attendu = ceQueLeDevisAttend(d);
  if (attendu <= 0) return { pose: false, raison: RAISON_DEJA_REGLE, attenduXof: 0 };
  if (montantXof + 1 < attendu) return { pose: false, raison: 'sous_paye', attenduXof: attendu };
  const pose = Math.min(montantXof, attendu);
  return { pose: true, montantXof: pose, surplusXof: Math.max(0, montantXof - pose) };
}

/** CE QUE LA PIÈCE PORTE DÉJÀ DE CETTE TRANSACTION, en francs : son versement
    `kkia-<transaction>`, ou un versement qui la nomme comme référence d'un
    TPE KkiaPay, sous ses deux formes (« 7757… », « rcp_7757… »). */
function porteParLaPiece(data: Record<string, unknown> | null | undefined, transactionId: string): number {
  const tx = transactionId.replace(/\s+/g, '');
  const formes = [tx, /^rcp_/i.test(tx) ? tx.replace(/^rcp_/i, '') : `rcp_${tx}`];
  return ((data?.payments as { id?: unknown; amountXof?: unknown; trace?: { kkiapay?: { ref?: unknown } | null } | null }[] | undefined) ?? [])
    .filter((v) => String(v?.id ?? '') === versementDe(transactionId) || formes.includes(String(v?.trace?.kkiapay?.ref ?? '')))
    .reduce((s, v) => s + enFrancs(v?.amountXof), 0);
}

// deno-lint-ignore no-explicit-any
type LigneDuRegistre = { id: string; data?: Record<string, any> | null };

/** L'ARGENT QUI ATTEND SA POSE : une ligne réussie du registre, de KkiaPay
    (pas du TPE), ni marquée par la relève, ni mise à part par elle, ni
    rangée tout entière « à rapprocher », arrivée il y a moins d'un jour. */
function attendSaPose(l: LigneDuRegistre, maintenant: number): boolean {
  const d = l?.data ?? {};
  if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') return false;
  if (String(d.origine ?? '') === 'tpe' || String(d.poseLe ?? '').trim()) return false;
  if (String(d.releve ?? '').trim()) return false;
  const montant = enFrancs(d.amountXof);
  if (!(montant > 0) || enFrancs(d.aRapprocherXof) >= montant) return false;
  const recu = Date.parse(String(d.at ?? ''));
  return Number.isFinite(recu) && maintenant - recu >= 0 && maintenant - recu < PAIEMENT_EN_VERIFICATION_MS;
}

type ArgentDuDevis = { transactionId: string; montantXof: number; arriveeMs: number; attend: boolean };

/** L'ARGENT DE CE DEVIS AU REGISTRE QUE SA PIÈCE NE PORTE PAS : réussi, de
    KkiaPay (pas du TPE), ni mis à part par la relève, ni compté ailleurs
    (contre-relecture A1, m6 : une ligne portée par une autre pièce n'est ni
    montrée comme la sienne ni bloquante). `attend` : il attend encore sa
    pose ; sinon il est rangé « à rapprocher », ou trop ancien pour la
    relève. `arriveeMs` : l'heure de KkiaPay quand elle est connue, sinon
    celle de l'inscription (m9). */
async function lArgentDuDevis(piece: Ligne): Promise<ArgentDuDevis[]> {
  const { data, error } = await admin.from('payments').select('id,data').eq('data->>partnerId', referenceDuDevis(piece.id)).limit(20);
  if (error) throw new Error(error.message);
  const maintenant = Date.now();
  const argent: ArgentDuDevis[] = [];
  for (const l of (data ?? []) as LigneDuRegistre[]) {
    const d = l?.data ?? {};
    const montantXof = enFrancs(d.amountXof);
    if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay' || String(d.origine ?? '') === 'tpe') continue;
    if (String(d.releve ?? '').trim() || !(montantXof > 0) || porteParLaPiece(piece.data, String(l.id)) > 0) continue;
    if (await porteeAilleurs(String(l.id), piece.id)) continue;
    const paye = Date.parse(String(d.payeLe ?? ''));
    argent.push({ transactionId: String(l.id), montantXof, arriveeMs: Number.isFinite(paye) ? paye : Date.parse(String(d.at ?? '')), attend: attendSaPose(l, maintenant) });
  }
  return argent;
}

/** LA PIÈCE TELLE QUE LA PAGE LA VOIT (contre-relecture A1, m5). Un paiement
    qui attend sa pose (sa page fermée trop tôt, la relève pas encore
    passée) la montre réglée, SANS RIEN ÉCRIRE, seulement quand la pose le
    prendra : la même règle (`jugeLaPose`), à l'heure où l'argent est
    arrivé. Le reste de l'argent reçu pour ce devis (rangé « à rapprocher »,
    ou qui le sera) se dit à part, jamais comme payé : `recuXof`, « reçu, la
    Maison vous écrit ». `attente` : tout ce qui attend sa pose. */
async function devisVu(piece: Ligne): Promise<{ d: DevisLuEnDirect; attente: ArgentDuDevis[]; recuXof: number }> {
  const d = devisDe(piece);
  const l = d.lienDuDevis;
  if (!l) return { d, attente: [], recuXof: 0 };
  const argent = await lArgentDuDevis(piece);
  const attente = argent.filter((x) => x.attend);
  const posable = l.paiement?.moyen === 'en-ligne' ? undefined : attente.find((x) => jugeLaPose(d, x.montantXof, x.arriveeMs).pose);
  const recuXof = argent.filter((x) => x !== posable).reduce((s, x) => s + x.montantXof, 0);
  if (!posable) return { d, attente, recuXof };
  const j = jugeLaPose(d, posable.montantXof, posable.arriveeMs);
  const montantXof = j.pose ? j.montantXof : posable.montantXof;
  return { d: { ...d, lienDuDevis: { ...l, paiement: { le: new Date(posable.arriveeMs).toISOString(), montantXof, moyen: 'en-ligne', transactionId: posable.transactionId } } }, attente, recuXof };
}

/** DÉJÀ PORTÉE AILLEURS : par une autre pièce (son versement
    `kkia-<transaction>`), par un rendez-vous qui n'est pas le miroir de
    CETTE pièce (contre-relecture A1, m4 : le versement d'un rendez-vous
    dont `invoiceId` est la pièce est le sien), tapée au comptoir comme la
    référence d'un TPE KkiaPay, ou déjà au registre sous son autre forme
    (m1 : le TPE inscrit « rcp_7757… », KkiaPay connaît « 7757… » : le même
    argent). Une transaction déjà comptée ne se compte pas une seconde
    fois. Le même texte vit dans `boutique` (le banc
    verifie-les-paiements-en-ligne-se-posent les compare). */
async function porteeAilleurs(transactionId: string, pieceId: string): Promise<boolean> {
  const tx = transactionId.replace(/\s+/g, '');
  const autre = /^rcp_/i.test(tx) ? tx.replace(/^rcp_/i, '') : `rcp_${tx}`;
  const formes = [tx, autre];
  const motifs: [string, Record<string, unknown>][] = [
    ['invoices', { payments: [{ id: `kkia-${tx}` }] }],
    ...formes.map((f): [string, Record<string, unknown>] => ['invoices', { payments: [{ trace: { kkiapay: { ref: f } } }] }]),
  ];
  for (const [table, motif] of motifs) {
    const { data, error } = await admin.from(table).select('id').contains('data', motif).limit(3);
    if (error) throw new Error(error.message);
    if (((data ?? []) as { id: string }[]).some((r) => r.id !== pieceId)) return true;
  }
  const { data: rdvs, error: errRdv } = await admin.from('appointments').select('id,data').contains('data', { payments: [{ id: `kkia-${tx}` }] }).limit(5);
  if (errRdv) throw new Error(errRdv.message);
  const versementsDuRdv = (r: { data?: { payments?: { id?: unknown; invoiceId?: unknown }[] } | null }) => r.data?.payments ?? [];
  if (((rdvs ?? []) as { data?: { payments?: { id?: unknown; invoiceId?: unknown }[] } | null }[])
    .some((r) => versementsDuRdv(r).some((v) => String(v?.id ?? '') === `kkia-${tx}` && String(v?.invoiceId ?? '') !== pieceId))) return true;
  const { data: sousLAutreForme, error: errAutre } = await admin.from('payments').select('id').eq('id', autre).limit(1);
  if (errAutre) throw new Error(errAutre.message);
  return (sousLAutreForme ?? []).length > 0;
}

/** Un paiement, tel qu'il se pose. `payeLe` : l'heure de KkiaPay (m9).
    `dejaRangee` : son argent est déjà rangé « à rapprocher », ou mis à part
    par la relève (m2) : il ne se pose plus que par un geste de l'équipe. */
type Encaissement = { transactionId: string; montantXof: number; fraisXof: number; recuLe: string; payeLe?: string; dejaRangee?: boolean };

/** LA TRANSACTION AU REGISTRE, À SA RÉFÉRENCE ET À AUCUNE AUTRE. La clé de
    la ligne est la transaction : elle ne s'inscrit qu'une fois. Déjà
    inscrite (le filet de KkiaPay l'a devancée), elle n'est à nous que sous
    NOTRE référence ; sinon `null`, et rien ne se pose. Sans référence chez
    KkiaPay, la ligne le dit (`preuve: 'sans_reference'`, M1). Le même texte
    vit dans `boutique`. */
async function inscrisAuRegistre(o: { transactionId: string; reference: string; tx: KkiaTransaction; branchId: string; clientId?: string; preuve: string; payeLe?: string }): Promise<Encaissement | null> {
  const at = new Date().toISOString();
  const montantXof = enFrancs(o.tx.amount);
  const fraisXof = enFrancs(o.tx.fees);
  const { error } = await admin.from('payments').insert({
    id: o.transactionId, branch_id: o.branchId,
    data: {
      id: o.transactionId, branchId: o.branchId, provider: 'kkiapay', amountXof: montantXof, feesXof: fraisXof,
      method: o.tx.source ?? undefined, partnerId: o.reference, clientId: o.clientId || undefined, status: 'success', at,
      ...(o.preuve === 'sans_reference' ? { preuve: 'sans_reference' } : {}), ...(o.payeLe ? { payeLe: o.payeLe } : {}),
    },
  });
  if (!error) return { transactionId: o.transactionId, montantXof, fraisXof, recuLe: at, ...(o.payeLe ? { payeLe: o.payeLe } : {}) };
  if (error.code !== '23505') throw new Error(error.message);
  const { data: ligne, error: lecture } = await admin.from('payments').select('id,data').eq('id', o.transactionId).maybeSingle();
  if (lecture) throw new Error(lecture.message);
  const d = (ligne?.data ?? {}) as Record<string, unknown>;
  if (String(d.partnerId ?? '') !== o.reference) return null;
  const montant = enFrancs(d.amountXof);
  const payeLe = String(d.payeLe ?? '').trim() || o.payeLe;
  const rangee = d.rangee === true || !!String(d.releve ?? '').trim() || (montant > 0 && enFrancs(d.aRapprocherXof) >= montant);
  return { transactionId: o.transactionId, montantXof: montant, fraisXof: enFrancs(d.feesXof), recuLe: String(d.at ?? at), ...(payeLe ? { payeLe } : {}), ...(rangee ? { dejaRangee: true } : {}) };
}

/** « À rapprocher » sur la ligne de la transaction au registre (une clé, une
    fois ; zéro retire l'entrée). Un refus de la base fait tomber le geste :
    rien n'est marqué, la relève repassera. Rend vrai quand la ligne a
    bougé (une raison neuve : l'équipe l'apprend une fois, m7). */
async function rangeAuRegistre(transactionId: string, cle: string, xof: number, raison: string, detail: Record<string, unknown> = {}): Promise<boolean> {
  const { data, error } = await admin.rpc('range_au_registre', { p_id: transactionId, p_cle: cle, p_xof: enFrancs(xof), p_raison: raison, p_detail: detail });
  if (error) throw new Error(`range_au_registre : ${error.message}`);
  if ((data as { ok?: boolean } | null)?.ok !== true) throw new Error(`range_au_registre : ${(data as { raison?: string } | null)?.raison ?? '?'}`);
  return (data as { deja?: boolean } | null)?.deja !== true;
}

/** Les raisons d'un devis au registre des encaissements (une-seule-porte-pur, RAISON_A_RAPPROCHER_DITE). */
const RAISON_SANS_PLACE = 'devis_sans_place';
const RAISON_DEJA_REGLE = 'devis_deja_regle';

/** CE QUE DEVIENT UN PAIEMENT DU DEVIS. `neuf` : l'argent vient d'être
    rangé (l'équipe l'apprend une fois, m7). */
type IssueDeLaPose =
  | { issue: 'posee'; piece: Ligne; montantXof: number; surplusXof: number }
  | { issue: 'deja'; piece: Ligne }
  | { issue: 'rangee'; raison: string; attenduXof: number; piece: Ligne | null; neuf: boolean }
  | { issue: 'disputee' };

/** L'ACOMPTE POSÉ SUR SA PIÈCE — par sa page (`payer`) ou par la relève, le
    même chemin. La transaction est déjà au registre, sous la référence de
    CE devis. La pièce se relit à chaque essai et s'écrit sous condition :
      · déjà posée (son versement `kkia-<transaction>` est là) : rien ne se
        pose deux fois ; le surplus, s'il en reste, se range encore ;
      · déjà rangée « à rapprocher », ou mise à part par la relève (m2) :
        rien ne se pose, ni au rejeu de sa page ; l'équipe la rapproche ;
      · pièce disparue, ou la règle de la pose qui dit non (`jugeLaPose` :
        devis sans accord ni place, place tombée avant l'arrivée de
        l'argent, devis déjà réglé, paiement plus court que l'attendu) :
        TOUT l'argent est rangé « à rapprocher », rien n'est écrit sur la
        pièce, rien ne se perd ;
      · sinon : l'attendu (jamais plus que l'acompte, ni que le reste dû),
        le versement, la trace du règlement, la place confirmée ; ce qui
        dépasse reste au registre, en trop-perçu. Un devis « payée » le
        reste (m3).
    L'arrivée de l'argent : l'heure de KkiaPay quand elle est connue, sinon
    celle de l'inscription au registre (m9). */
async function poseLAcompte(pieceId: string, e: Encaissement): Promise<IssueDeLaPose> {
  const cle = versementDe(e.transactionId);
  for (let essai = 0; essai < ESSAIS_D_ECRITURE; essai++) {
    const { data: lue, error } = await admin.from('invoices').select('id,branch_id,data,updated_at').eq('id', pieceId).maybeSingle();
    if (error) throw new Error(error.message);
    const piece = (lue ?? null) as Ligne | null;
    const range = async (raison: string, attenduXof = 0): Promise<IssueDeLaPose> => {
      const neuf = await rangeAuRegistre(e.transactionId, cle, e.montantXof, raison, {
        pieceId, ...(piece?.data?.number ? { numero: String(piece.data.number) } : {}), ...(attenduXof > 0 ? { attenduXof } : {}),
      });
      return { issue: 'rangee', raison, attenduXof, piece, neuf };
    };
    const d = piece ? devisDe(piece) : null;
    if (!piece || !d || !d.lienDuDevis) return await range('piece_introuvable');
    const dejaPorte = porteParLaPiece(piece.data, e.transactionId);
    if (dejaPorte > 0) {
      await rangeAuRegistre(e.transactionId, cle, Math.max(0, e.montantXof - dejaPorte), 'trop_percu', { pieceId });
      await porteALaSeance(piece);
      return { issue: 'deja', piece };
    }
    if (e.dejaRangee) return { issue: 'rangee', raison: 'deja_rangee', attenduXof: 0, piece, neuf: false };
    const arrivee = Date.parse(String(e.payeLe || e.recuLe));
    const quand = Number.isFinite(arrivee) ? new Date(arrivee) : new Date();
    const j = jugeLaPose(d, e.montantXof, quand.getTime());
    if (!j.pose) return await range(j.raison, j.attenduXof);
    const versement = {
      id: cle, date: jourDeCotonou(quand), time: heureDeCotonou(quand),
      amountXof: j.montantXof, method: 'KkiaPay', cashbox: 'KkiaPay', note: `Acompte du devis · transaction ${e.transactionId}`,
    };
    const trace = { id: cle, transactionId: e.transactionId, payeLe: quand.toISOString(), montantXof: j.montantXof, pourboireXof: 0, fraisXof: e.fraisXof, moyen: 'KkiaPay' };
    const traces = ((piece.data?.reglementsEnLigne as { id?: unknown }[] | undefined) ?? []).filter((t) => String(t?.id ?? '') !== cle);
    const neuve: Record<string, unknown> = {
      ...(piece.data ?? {}),
      status: String(piece.data?.status ?? '') === 'payée' ? 'payée' : 'confirmé',
      payments: [...((piece.data?.payments as unknown[]) ?? []), versement],
      reglementsEnLigne: [...traces, trace],
      lienDuDevis: { ...(piece.data?.lienDuDevis as Record<string, unknown>), paiement: { le: quand.toISOString(), montantXof: j.montantXof, moyen: 'en-ligne', transactionId: e.transactionId } },
    };
    if (!(await ecris(piece, neuve))) continue;
    /* Le surplus au registre, en trop-perçu ; zéro retire l'entrée d'un refus d'avant (une seule clé par transaction). */
    await rangeAuRegistre(e.transactionId, cle, j.surplusXof, 'trop_percu', { pieceId });
    await porteALaSeance({ ...piece, data: neuve });
    return { issue: 'posee', piece: { ...piece, data: neuve }, montantXof: j.montantXof, surplusXof: j.surplusXof };
  }
  return { issue: 'disputee' };
}

/** L'ACOMPTE PORTÉ À SA SÉANCE (Rubis, lot 3a, 18 décembre 2026). L'argent
    réglé sur sa page reste sur le devis ; sa séance, si elle est déjà au
    Carnet (le rendez-vous qui porte ce devis, hors celui du fauteuil), le
    reconnaît reçu : `depositConfirmed`, au jour du premier versement, et
    `depositSurLeDevis` pour que le registre ne le compte pas deux fois. Sans
    cela, « Terminer la séance » faisait la facture sans lui et redemandait
    tout. La même règle que `acompteDuDevisALaSeance`
    (shared/programme-du-devis-pur) : rien sur une séance annulée ou faite, ni
    sur un acompte reconnu au comptoir. Quand la séance se pose APRÈS l'argent,
    c'est le Trône qui le porte, à la pose. Jamais bloquant : le paiement est
    déjà posé, une erreur se dit au journal. */
async function porteALaSeance(piece: Ligne): Promise<void> {
  try {
    const d = piece.data ?? {};
    const vers = ((d.payments as { amountXof?: unknown; method?: unknown; date?: unknown }[] | undefined) ?? [])
      .filter((p) => Math.round(Number(p?.amountXof) || 0) > 0 && String(p?.method ?? '') !== 'Avoir');
    const recuXof = vers.reduce((s, p) => s + Math.max(0, Math.round(Number(p.amountXof) || 0)), 0);
    if (recuXof <= 0) return;
    /* L37 (lot 3b) : la séance prend sa part ; ce qui dépasse attend la venue suivante. */
    const montantXof = partDeLAcompteALaSeance(
      (d.lines as Parameters<typeof partDeLAcompteALaSeance>[0] | undefined) ?? [],
      Number(d.globalDiscountPct) || 0, Number(d.globalDiscountXof) || 0, recuXof,
    );
    if (montantXof <= 0) return;
    const le = vers.map((p) => String(p.date ?? '').slice(0, 10)).filter((j) => /^\d{4}-\d{2}-\d{2}$/.test(j)).sort()[0];
    const duFauteuil = d.lienDuDevis ? String(d.apptId ?? '') : '';
    for (let essai = 0; essai < ESSAIS_D_ECRITURE; essai++) {
      const { data: rdvs, error } = await admin.from('appointments').select('id,branch_id,data,updated_at').contains('data', { devisId: piece.id }).limit(10);
      if (error) throw new Error(error.message);
      /* La séance : ni le rendez-vous du fauteuil, ni une venue d'après (`semaineDuDevis`). */
      const r = ((rdvs ?? []) as Ligne[]).find((x) => x.id !== duFauteuil && String(x.data?.status ?? '') !== 'annulé' && !((Number(x.data?.semaineDuDevis) || 0) > 0));
      if (!r || String(r.data?.status ?? '') === 'honoré') return;
      const a = r.data ?? {};
      const deja = String(a.depositSurLeDevis ?? '');
      if (a.depositConfirmed === true && deja !== piece.id) return;
      if (a.depositConfirmed === true && deja === piece.id && Math.round(Number(a.depositXof) || 0) === montantXof) return;
      const neuf = { ...a, depositXof: montantXof, depositConfirmed: true, ...(le ? { depositConfirmedAt: le } : {}), depositSurLeDevis: piece.id };
      let q = admin.from('appointments').update({ data: neuf }).eq('id', r.id);
      if (r.updated_at) q = q.eq('updated_at', r.updated_at);
      const { data: ecrites, error: errE } = await q.select('id');
      if (errE) throw new Error(errE.message);
      if ((ecrites ?? []).length > 0) return;
    }
  } catch (err) {
    console.error('devis-en-direct · acompte à la séance :', String((err as Error)?.message ?? err).slice(0, 200));
  }
}

/** Le personnel est prévenu, une fois par acompte posé : la notification existante (push-notify, mode `staff`). */
async function previensLePersonnel(n: { titre: string; corps: string; url: string }): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/push-notify`, {
      method: 'POST', signal: AbortSignal.timeout(6000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${SERVICE_KEY}` },
      body: JSON.stringify({ mode: 'staff', title: n.titre, body: n.corps, url: n.url }),
    });
  } catch (e) {
    console.error('devis-en-direct : notification', String((e as Error)?.message ?? e).slice(0, 120));
  }
}

/** « Acompte du devis réglé » : son prénom, le montant, sa place. */
async function annonceLAcompte(piece: Ligne, montantXof: number): Promise<void> {
  const d = devisDe(piece);
  const prenom = String(d.clientName ?? '').trim().split(/\s+/)[0] || 'Une cliente';
  const place = d.lienDuDevis?.place;
  await previensLePersonnel({
    titre: 'Acompte du devis réglé',
    corps: `${prenom} · ${new Intl.NumberFormat('fr-FR').format(montantXof)} F en ligne${place ? ` · sa place : ${place.jour} à ${place.heure}` : ''}.`,
    url: '/trone/#/devis-en-direct',
  });
}

/** Les raisons dites à l'équipe (les mots de RAISON_A_RAPPROCHER_DITE, une-seule-porte-pur). */
const RAISON_DITE_A_L_EQUIPE: Record<string, string> = {
  devis_sans_place: 'devis sans place tenue', devis_deja_regle: 'devis déjà réglé',
  sous_paye: 'paiement plus court que l’acompte', piece_introuvable: 'pièce introuvable',
};

/** « Paiement du devis mis de côté » (contre-relecture A1, m7) : sa page lui
    promet que la Maison lui écrit ; l'équipe l'apprend par le même canal
    que l'acompte posé, une fois par argent rangé. */
async function annonceLArgentMisDeCote(piece: Ligne | null, montantXof: number, raison: string): Promise<void> {
  const prenom = piece ? String(devisDe(piece).clientName ?? '').trim().split(/\s+/)[0] : '';
  await previensLePersonnel({
    titre: 'Paiement du devis mis de côté',
    corps: `${prenom || 'Une cliente'} · ${new Intl.NumberFormat('fr-FR').format(montantXof)} F en ligne · ${RAISON_DITE_A_L_EQUIPE[raison] ?? 'à rapprocher'}. À rapprocher aux Encaissements, puis lui écrire.`,
    url: '/trone/#/encaissements',
  });
}

/** LA PAGE RELUE, POUR UN REFUS (contre-relecture A1, M5) : la pièce telle
    qu'elle est maintenant, l'argent qui attend et celui mis de côté. La
    page du téléphone la prend à la place de l'ancienne : plus de bouton
    « payer » sous un paiement déjà reçu. Illisible : rien, et la page se
    relira d'elle-même. */
async function laPageRelue(jeton: string): Promise<unknown> {
  try {
    const piece = await laPieceDuJeton(jeton);
    return piece ? pageVue(await devisVu(piece)) : { etat: 'introuvable' };
  } catch {
    return undefined;
  }
}

/** PAYER — l'acompte, en ligne. Le montant ne vient pas du téléphone : il se
    calcule sur la pièce (le taux posé à l'envoi), et la transaction se relit
    chez KkiaPay. L'ORDRE EST LA RÈGLE : KkiaPay, puis le lien prouvé avec
    CE devis, puis le registre, puis seulement l'accord, la place et le
    montant. Chaque refus rend la page relue (M5) ; ceux d'avant le registre
    comptent dans la limite d'essais (M1). Après un paiement réussi, une
    panne ne dit jamais « réessayez » : l'argent est au registre, ou le filet
    de KkiaPay l'y mettra, et la relève le posera. */
async function payer(req: Request, b: Record<string, unknown>) {
  if (!(await permis(ipOf(req), 'devis-payer', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  const transactionId = String(b.transactionId ?? '').trim();
  if (!FORME_DU_JETON.test(jeton) || !transactionId || transactionId.length > 100) return json({ error: 'lien' }, 400);
  const piece = await laPieceDuJeton(jeton);
  if (!piece) return json({ error: 'lien_introuvable' }, 404);
  const refuse = async (corps: Record<string, unknown>, status: number) => json({ ...corps, page: await laPageRelue(jeton) }, status);
  const refusCompte = async (corps: Record<string, unknown>, status: number) => { await noteUnRefus(SEAU_DES_REFUS, piece.id); return await refuse(corps, status); };
  /* ⓪ Cinq refus par heure sur ce devis, pas un de plus (M1). */
  if (await tropDeRefus(SEAU_DES_REFUS, piece.id)) return await refuse({ error: 'trop_d_essais' }, 429);
  /* ① KkiaPay relu : le retour du widget ne prouve rien. */
  let tx: KkiaTransaction;
  try {
    tx = await transaction(transactionId);
  } catch (e) {
    if ((e as Error)?.message === 'transaction_introuvable') return await refusCompte({ error: 'transaction_introuvable' }, 404);
    console.error('devis-en-direct : KkiaPay ne repond pas', String((e as Error)?.message ?? e).slice(0, 160));
    return await refuse({ error: 'kkiapay' }, 502);
  }
  if (String(tx.status ?? '').toUpperCase() !== 'SUCCESS') return await refusCompte({ error: 'echec', detail: tx.failureMessage ?? tx.status ?? '' }, 402);
  /* ② Faite pour CE devis : la référence que KkiaPay porte, sinon sa date (M1). */
  const reference = referenceDuDevis(piece.id);
  const lien = lienDeLaTransaction(tx, reference, devisDe(piece).lienDuDevis?.creeLe);
  if (!lien.ok) return await refusCompte({ error: lien.refus }, 409);
  try {
    /* ③ Jamais déjà comptée ailleurs ; inscrite sous sa référence. Un paiement trop court SANS référence prouvée n'y entre pas : il n'est peut-être pas le sien (M1). */
    if (await porteeAilleurs(transactionId, piece.id)) return await refusCompte({ error: 'transaction_deja_utilisee' }, 409);
    const attendu = ceQueLeDevisAttend(devisDe(piece));
    if (lien.preuve !== 'reference' && attendu > 0 && enFrancs(tx.amount) + 1 < attendu) return await refusCompte({ error: 'montant', attendu }, 402);
    const e = await inscrisAuRegistre({
      transactionId, reference, tx, branchId: piece.branch_id, clientId: String(piece.data?.clientId ?? ''), preuve: lien.preuve, payeLe: lien.payeLe,
    });
    if (!e) return await refusCompte({ error: 'transaction_deja_utilisee' }, 409);
    /* ④ Seulement ensuite : l'accord, la place, le montant. L'argent est posé, ou rangé ; jamais perdu. */
    const pose = await poseLAcompte(piece.id, e);
    if (pose.issue === 'posee') {
      enTacheDeFond(annonceLAcompte(pose.piece, pose.montantXof));
      return json({ ok: true, paiementXof: pose.montantXof, ...(pose.surplusXof > 0 ? { surplusXof: pose.surplusXof } : {}), page: pageVue(await devisVu(pose.piece)) });
    }
    if (pose.issue === 'deja') return json({ ok: true, deja: true, page: pageVue(await devisVu(pose.piece)) });
    /* La pièce a bougé trois fois sous elle : l'argent est au registre, la relève le posera. */
    if (pose.issue === 'disputee') return await refuse({ error: 'paiement_en_cours' }, 409);
    if (pose.neuf) enTacheDeFond(annonceLArgentMisDeCote(pose.piece, e.montantXof, pose.raison));
    if (pose.raison === 'sous_paye') return await refuse({ error: 'montant', attendu: pose.attenduXof }, 402);
    return await refuse({ error: 'paiement_a_ranger' }, 409);
  } catch (err) {
    console.error('devis-en-direct : le paiement attend la releve', transactionId.slice(0, 8), err instanceof Error ? err.message.slice(0, 160) : String(err));
    return await refuse({ error: 'paiement_en_cours' }, 409);
  }
}

/** JE RÈGLE À L'ACCUEIL — l'autre voie, tant que le comptoir existe. La place
    est confirmée sans argent ; le Trône voit l'acompte à encaisser. */
async function aLAccueil(req: Request, b: Record<string, unknown>) {
  if (!(await permis(ipOf(req), 'devis-accueil', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!FORME_DU_JETON.test(jeton)) return json({ error: 'lien' }, 400);
  return await surLaPieceRelue(jeton, async (piece) => {
    const { d, recuXof } = await devisVu(piece);
    const l = d.lienDuDevis;
    if (!l) return json({ error: 'lien_introuvable' }, 404);
    if (l.paiement?.le) return json({ ok: true, deja: true, page: pageVue({ d, recuXof }) });
    if (!l.accepteLe) return json({ error: 'pas_accepte' }, 409);
    /* Une place tombée (vingt-quatre heures sans acompte) ne se confirme plus
       à l'accueil : elle en choisit une autre. Rien ne s'écrit pour le dire. */
    if (!l.place || !placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant: Date.now() })) return json({ error: 'pas_place' }, 409);
    const attendu = acompteDe(d);
    const neuve: Record<string, unknown> = {
      ...(piece.data ?? {}),
      lienDuDevis: { ...(piece.data?.lienDuDevis as Record<string, unknown>), paiement: { le: new Date().toISOString(), montantXof: attendu, moyen: 'accueil' } },
    };
    if (!(await ecris(piece, neuve))) return null;
    return json({ ok: true, attendu, page: pageVue({ d: devisDe({ ...piece, data: neuve }), recuXof }) });
  });
}

/* ══ LA RELÈVE DES DEVIS — 16 décembre 2026 (les Portes du paiement, A1) ══
   La forme de la relève de `regler-la-seance` (0280). Toutes les cinq
   minutes, la base (0294) appelle `poser-le-registre` avec la clé de
   service. La relève lit les lignes `dev-…` du registre : réussies, de
   KkiaPay (pas du TPE), pas encore marquées, arrivées depuis deux minutes
   au moins (sa page a sa chance) et depuis moins d'un jour. Elle lit d'abord
   ce que leurs pièces portent déjà, pour TOUTES les lignes en lice, AVANT le
   plafond (vingt, les plus récentes d'abord) : une ligne posée par sa page
   ne prend jamais la place d'une neuve. AVANT DE POSER, ELLE RELIT KKIAPAY
   (contre-relecture A1, M2) : la transaction réussie, du montant de la
   ligne, et faite pour CE devis quand KkiaPay porte une référence ; sinon
   la ligne n'est jamais posée : elle est MISE À PART (`releve: 'refusee'`,
   sa raison), l'équipe la voit « à rapprocher ». Elle pose par le même
   chemin que la page (`poseLAcompte`, avec l'heure de KkiaPay), puis
   marque la ligne (`poseLe`, `posePar: 'releve'`, et `rangee` quand
   l'argent est rangé « à rapprocher », rien sur la pièce), sous condition.
   Une ligne déjà couverte (posée par sa page, ou rangée) est marquée sans
   rien poser. Une ligne portée par une AUTRE pièce est mise à part
   (`releve: 'ignoree'`) : elle ne repasse plus, et ne retient plus la
   place des neuves (m8). Une pièce qui bouge sans cesse, une porte en
   panne : rien n'est marqué, la ligne repasse au passage suivant. Le
   plafond ne compte que les lignes traitées ; passé dix secondes, la
   relève rend la main (le délai de la base est de quinze, m10) et le reste
   attend le passage suivant (`reportees`). `aBlanc: true` dit ce qu'elle
   poserait, sans rien poser ni relire. */

/* LA CLÉ COMPARÉE SANS RIEN LAISSER FUIR : copie du bloc de
   src/shared/cle-du-cron-pur.ts, réécrite par scripts/terminer-copie-serveur.mjs ;
   scripts/verifie-la-cle-du-cron.mjs la compare. */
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

const jetonDeLaRequete = (req: Request): string => (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
/** Les clés de service posées, dans l'ordre où la porte les essaie. */
const clesDuService = (): string[] => [Deno.env.get('CLE_SERVICE'), Deno.env.get('SERVICE_KEY'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')]
  .map((cle) => (cle ?? '').trim()).filter(Boolean);
/** La clé de service (la tâche de la base), comparée à temps constant ; jamais une valeur écrite. */
const parLeService = (req: Request): boolean => {
  const recu = jetonDeLaRequete(req);
  if (!recu) return false;
  return clesDuService().some((cle) => memeCle(recu, cle));
};

type LigneDeLaReleve = Encaissement & { pieceId: string; recuMs: number; aRapprocherXof: number; porteXof: number };

/** Une ligne du registre telle que la relève la retient, ou `null`. */
function laLigneDeLaReleve(l: LigneDuRegistre, maintenant: number): LigneDeLaReleve | null {
  const d = l?.data ?? {};
  const id = String(l?.id ?? '').trim();
  const reference = String(d.partnerId ?? '');
  if (!id || !reference.startsWith(PREFIXE_DU_REGISTRE_DU_DEVIS)) return null;
  const pieceId = reference.slice(PREFIXE_DU_REGISTRE_DU_DEVIS.length);
  if (!pieceId) return null;
  if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') return null;
  if (String(d.origine ?? '') === 'tpe' || String(d.poseLe ?? '').trim()) return null;
  /* Mise à part par une relève d'avant (refusée, portée ailleurs) : elle ne repasse plus (m2, m8). */
  if (String(d.releve ?? '').trim()) return null;
  const recuMs = Date.parse(String(d.at ?? ''));
  if (!Number.isFinite(recuMs) || maintenant - recuMs < LA_RELEVE_ATTEND_MS || maintenant - recuMs >= PAIEMENT_EN_VERIFICATION_MS) return null;
  const montantXof = enFrancs(d.amountXof);
  if (!(montantXof > 0)) return null;
  const payeLe = String(d.payeLe ?? '').trim();
  return {
    transactionId: id, pieceId, montantXof, fraisXof: enFrancs(d.feesXof), recuLe: String(d.at), ...(payeLe ? { payeLe } : {}),
    recuMs, aRapprocherXof: enFrancs(d.aRapprocherXof), porteXof: 0,
  };
}

/** Les plus récentes d'abord. Le plafond se compte sur les lignes traitées (m8). */
const lesPlusRecentes = (ls: LigneDeLaReleve[]): LigneDeLaReleve[] =>
  ls.sort((a, b) => b.recuMs - a.recuMs || (a.transactionId < b.transactionId ? -1 : a.transactionId > b.transactionId ? 1 : 0));

/** La relève rend la main avant le délai de la base (quinze secondes, 0069) : le reste attend le passage suivant (m10). */
const LA_RELEVE_REND_LA_MAIN_MS = 10_000;

/** CE QUE KKIAPAY DIT D'UNE LIGNE DU REGISTRE (contre-relecture A1, M2) :
    la ligne n'est posée que si KkiaPay la connaît, réussie, du même
    montant, et faite pour CETTE pièce quand il porte une référence. Sinon
    la raison de la mise à part. Une panne de KkiaPay (ni oui ni non) fait
    tomber la ligne : elle repassera. Le même texte vit dans `boutique`. */
async function ceQueKkiaPayDitDeLaLigne(l: { transactionId: string; montantXof: number }, reference: string): Promise<{ ok: true; payeLe?: string } | { ok: false; raison: string }> {
  let tx: KkiaTransaction;
  try {
    tx = await transaction(l.transactionId);
  } catch (e) {
    if ((e as Error)?.message === 'transaction_introuvable') return { ok: false, raison: 'inconnue_de_kkiapay' };
    throw e;
  }
  if (String(tx.status ?? '').toUpperCase() !== 'SUCCESS') return { ok: false, raison: 'pas_reussie_chez_kkiapay' };
  if (Math.abs(enFrancs(tx.amount) - l.montantXof) > 1) return { ok: false, raison: 'montant_different' };
  const saReference = laReferenceDeKkiaPay(tx);
  if (saReference && saReference !== reference) return { ok: false, raison: 'pas_pour_cette_piece' };
  const paye = Date.parse(String(tx.performed_at ?? ''));
  return Number.isFinite(paye) ? { ok: true, payeLe: new Date(paye).toISOString() } : { ok: true };
}

/** LA LIGNE MISE À PART (contre-relecture A1, M2 et m8) : `releve`
    (`refusee` : KkiaPay ne la confirme pas ; `ignoree` : portée par une
    autre pièce), sa raison et l'heure ; sous condition, rien d'autre de
    `data` ne bouge. Elle ne repasse plus, et le Trône la montre « à
    rapprocher ». Rend vrai quand la ligne porte une marque (celle-ci, ou
    une d'avant). Le même texte vit dans `boutique`. */
async function metsLaLigneAPart(transactionId: string, le: string, releve: 'refusee' | 'ignoree', raison: string): Promise<boolean> {
  for (let essai = 0; essai < 3; essai++) {
    const { data: ligne, error } = await admin.from('payments').select('id,data,updated_at').eq('id', transactionId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!ligne) return false;
    if (String(ligne.data?.poseLe ?? '').trim() || String(ligne.data?.releve ?? '').trim()) return true;
    let q = admin.from('payments').update({ data: { ...(ligne.data ?? {}), releve, releveRaison: raison, releveLe: le } }).eq('id', transactionId);
    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);
    const { data: ecrites, error: refus } = await q.select('id');
    if (refus) throw new Error(refus.message);
    if ((ecrites ?? []).length) return true;
  }
  return false;
}

/** La mise à part, sans faire tomber le passage : une marque qui ne prend pas se dit au journal, et la ligne repassera. */
async function metsAPartSansTomber(transactionId: string, le: string, releve: 'refusee' | 'ignoree', raison: string): Promise<boolean> {
  try {
    return await metsLaLigneAPart(transactionId, le, releve, raison);
  } catch (e) {
    console.error('devis-en-direct : la mise a part n a pas pris', transactionId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    return false;
  }
}

/** Les pièces de ces lignes, cinquante par lecture. */
async function lesPieces(ids: readonly string[]): Promise<Map<string, Ligne>> {
  const uniques = [...new Set(ids)].filter(Boolean);
  const lues = new Map<string, Ligne>();
  for (let i = 0; i < uniques.length; i += 50) {
    const { data, error } = await admin.from('invoices').select('id,branch_id,data').in('id', uniques.slice(i, i + 50));
    if (error) throw new Error(error.message);
    for (const p of (data ?? []) as Ligne[]) lues.set(p.id, p);
  }
  return lues;
}

/** LA MARQUE AU REGISTRE : `poseLe` et `posePar`, et `rangee` quand rien
    n'est sur la pièce ; sous condition (la ligne relue, rien d'autre de
    `data` ne bouge) ; une ligne qui bouge se relit. Une marque déjà là
    reste telle quelle. Rend vrai quand la ligne porte la marque. */
async function marqueLaLigne(transactionId: string, le: string, rangee: boolean): Promise<boolean> {
  for (let essai = 0; essai < 3; essai++) {
    const { data: ligne, error } = await admin.from('payments').select('id,data,updated_at').eq('id', transactionId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!ligne) return false;
    if (String(ligne.data?.poseLe ?? '').trim()) return true;
    let q = admin.from('payments').update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve', ...(rangee ? { rangee: true } : {}) } }).eq('id', transactionId);
    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);
    const { data: ecrites, error: refus } = await q.select('id');
    if (refus) throw new Error(refus.message);
    if ((ecrites ?? []).length) return true;
  }
  return false;
}

/** La marque, sans faire tomber le passage : une marque qui ne prend pas se dit au journal, et la ligne repassera. */
async function marqueSansTomber(transactionId: string, le: string, rangee: boolean): Promise<boolean> {
  try {
    return await marqueLaLigne(transactionId, le, rangee);
  } catch (e) {
    console.error('devis-en-direct : la marque de la releve n a pas pris', transactionId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    return false;
  }
}

async function poserLeRegistre(req: Request, b: Record<string, unknown>) {
  if (!parLeService(req)) {
    noteLeRefus('devis-en-direct', clesDuService()[0] ?? '', jetonDeLaRequete(req));
    return json({ ok: false, error: 'reserve' }, 401);
  }
  const maintenant = Date.now();
  /* Le registre d'un jour (et une heure de marge : `updated_at` suit la dernière écriture, jamais avant l'arrivée). */
  const depuis = new Date(maintenant - PAIEMENT_EN_VERIFICATION_MS - 60 * 60_000).toISOString();
  const { data: lues, error } = await admin.from('payments').select('id,data')
    .like('data->>partnerId', `${PREFIXE_DU_REGISTRE_DU_DEVIS}%`).gte('updated_at', depuis).order('updated_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  const enLice = ((lues ?? []) as LigneDuRegistre[]).map((l) => laLigneDeLaReleve(l, maintenant)).filter((l): l is LigneDeLaReleve => l !== null);
  /* Ce que les pièces portent déjà, lu pour TOUTES les lignes en lice, AVANT le plafond. */
  const pieces = enLice.length ? await lesPieces(enLice.map((l) => l.pieceId)) : new Map<string, Ligne>();
  for (const l of enLice) l.porteXof = porteParLaPiece(pieces.get(l.pieceId)?.data, l.transactionId);
  const aPoser = lesPlusRecentes(enLice.filter((l) => l.porteXof + l.aRapprocherXof < l.montantXof));
  const aMarquer = lesPlusRecentes(enLice.filter((l) => l.porteXof + l.aRapprocherXof >= l.montantXof)).slice(0, PLAFOND_DE_LA_RELEVE);
  if (b?.aBlanc === true) {
    const vues = Math.min(aPoser.length, PLAFOND_DE_LA_RELEVE);
    return json({
      ok: true, aBlanc: true, vues, posees: 0, rangees: 0, marquees: 0, ignorees: 0, refusees: 0, erreurs: 0, reportees: aPoser.length - vues, aMarquer: aMarquer.length,
      lignes: aPoser.slice(0, PLAFOND_DE_LA_RELEVE).map((l) => ({ transaction: l.transactionId.slice(0, 8), montantXof: l.montantXof, depuisMin: Math.round((maintenant - l.recuMs) / 60_000) })),
    });
  }

  let traitees = 0;
  let posees = 0;
  let rangees = 0;
  let ignorees = 0;
  let refusees = 0;
  let erreurs = 0;
  const le = new Date().toISOString();
  for (const l of aPoser) {
    if (traitees >= PLAFOND_DE_LA_RELEVE || Date.now() - maintenant > LA_RELEVE_REND_LA_MAIN_MS) break;
    traitees += 1;
    try {
      /* Comptée sur une autre pièce : jamais une seconde fois ; mise à part, elle ne repasse plus (m8), et le Trône la montre. */
      if (await porteeAilleurs(l.transactionId, l.pieceId)) {
        console.error('devis-en-direct : la releve met a part une transaction portee ailleurs', l.transactionId.slice(0, 8));
        if (await metsAPartSansTomber(l.transactionId, le, 'ignoree', 'portee_ailleurs')) ignorees += 1;
        else erreurs += 1;
        continue;
      }
      /* KkiaPay relu (M2) : une ligne qu'il ne confirme pas n'est jamais posée. */
      const kkia = await ceQueKkiaPayDitDeLaLigne(l, referenceDuDevis(l.pieceId));
      if (!kkia.ok) {
        console.error('devis-en-direct : la releve met a part une ligne que KkiaPay ne confirme pas', l.transactionId.slice(0, 8), kkia.raison);
        if (await metsAPartSansTomber(l.transactionId, le, 'refusee', kkia.raison)) refusees += 1;
        else erreurs += 1;
        continue;
      }
      const pose = await poseLAcompte(l.pieceId, { ...l, ...(kkia.payeLe ? { payeLe: kkia.payeLe } : {}) });
      if (pose.issue === 'disputee') { erreurs += 1; continue; }
      if (pose.issue === 'posee') enTacheDeFond(annonceLAcompte(pose.piece, pose.montantXof));
      if (pose.issue === 'rangee' && pose.neuf) enTacheDeFond(annonceLArgentMisDeCote(pose.piece, l.montantXof, pose.raison));
      const rangee = pose.issue === 'rangee';
      if (!(await marqueSansTomber(l.transactionId, le, rangee))) { erreurs += 1; continue; }
      if (rangee) rangees += 1;
      else posees += 1;
    } catch (e) {
      erreurs += 1;
      console.error('devis-en-direct : la releve n a pas pose', l.transactionId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    }
  }

  /* LES LIGNES DÉJÀ COUVERTES, marquées sans rien poser : posées par leur page, ou rangées « à rapprocher ». */
  let marquees = 0;
  for (const l of aMarquer) {
    if (Date.now() - maintenant > LA_RELEVE_REND_LA_MAIN_MS) break;
    if (await marqueSansTomber(l.transactionId, le, l.porteXof <= 0)) marquees += 1;
    else erreurs += 1;
  }
  return json({ ok: true, vues: traitees, posees, rangees, marquees, ignorees, refusees, erreurs, reportees: aPoser.length - traitees });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') {
    return json({
      fonction: 'devis-en-direct', ok: true,
      secrets: {
        public: !!Deno.env.get('KKIAPAY_PUBLIC_KEY'), private: !!Deno.env.get('KKIAPAY_PRIVATE_KEY'),
        secret: !!Deno.env.get('KKIAPAY_SECRET_KEY'), service: !!SERVICE_KEY,
      },
    });
  }
  try {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (b.action === 'lire') return await lire(req, b, true);
    if (b.action === 'valider') return await valider(req, b);
    if (b.action === 'accepter') return await accepter(req, b);
    if (b.action === 'confirmer') return await confirmer(req, b);
    if (b.action === 'payer') return await payer(req, b);
    if (b.action === 'accueil') return await aLAccueil(req, b);
    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);
    return json({ error: 'action' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
