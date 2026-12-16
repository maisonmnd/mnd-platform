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

const VERSION = '2026-12-16-a · les paiements en ligne se posent (le registre d’abord, à sa pièce seule, rien ne se perd, la relève)';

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

/** UN MODÈLE PROPOSÉ : son nom, son prix pour SA tête, sa durée, et le
    conseil de la Maison (un seul modèle conseillé). */
export type ModeleDuDevis = { id: string; nom: string; xof: number; dureeMin?: number; maison?: string; image?: string };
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

/** LA PIÈCE DE SON CHOIX : une ligne pour le modèle, une par option, et la
    consultation déduite à part — elle n'est PAS une ligne (une ligne à zéro
    ne dirait rien), c'est la remise de la pièce (`globalDiscountXof`), une
    seule fois. C'est ce que la fonction écrit au moment du « Valider » : la
    pièce devient vraie à cet instant. */
export function lignesDuChoix(o: OffreDuDevis | undefined, c: ChoixDeLaCliente | undefined, consultationRegleeXof = 0):
  { lignes: LigneDuDevisEcrit[]; deductionXof: number } {
  const v = choixValable(o, c);
  if (!v) return { lignes: [], deductionXof: 0 };
  const lignes: LigneDuDevisEcrit[] = [{ label: v.modele.maison ? `${v.modele.nom} · ${v.modele.maison}` : v.modele.nom, qty: 1, unitXof: Math.max(0, Math.round(v.modele.xof)), discountPct: 0 }];
  for (const x of v.options) {
    lignes.push({ label: x.nom, qty: 1, unitXof: Math.max(0, Math.round(x.xof)), discountPct: x.etat === 'incluse' ? 100 : 0 });
  }
  const brut = lignes.reduce((s, l) => s + l.unitXof * l.qty * (1 - (l.discountPct || 0) / 100), 0);
  const deduite = Math.min(Math.max(0, Math.round(brut)), Math.max(0, Math.round(Number(consultationRegleeXof) || 0)));
  return { lignes, deductionXof: deduite };
}

/** Le libellé de la consultation déduite : celui de `devis-remis-pur`, une
    seule source dans la Maison. */
export const LIBELLE_DE_LA_CONSULTATION = LIBELLE_DE_LA_CONSULTATION_DEDUITE;

/** Une ligne telle qu'elle s'écrit sur la pièce. */
export type LigneDuDevisEcrit = { label: string; qty: number; unitXof: number; discountPct: number; discountXof?: number };

/** LE TOTAL DE L'OFFRE, tel qu'elle le lit avant de valider : le modèle
    qu'elle a choisi (ou le conseillé), plus les options qu'elle a cochées,
    plus celles qu'on lui inclut (comptées, puis offertes), moins la
    consultation déjà réglée. Jamais sous zéro. */
export function totalDeLOffre(o: OffreDuDevis | undefined, c: ChoixDeLaCliente | undefined): number {
  const v = choixValable(o, c);
  if (!v) return 0;
  const brut = Math.round(v.modele.xof) + v.options.reduce((s, x) => s + Math.round(x.xof), 0);
  return Math.max(0, brut - Math.max(0, Math.round(Number(o?.deductionXof) || 0)));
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
    modeles: (offre?.modeles ?? []).map((m) => ({ id: m.id, nom: m.nom, xof: Math.round(m.xof), dureeMin: Math.round(Number(m.dureeMin) || 0), ...(m.maison ? { maison: m.maison } : {}), ...(offre?.modeleConseille === m.id ? { conseille: true } : {}) })),
    options: (offre?.options ?? []).map((x) => ({ id: x.id, nom: x.nom, xof: Math.round(x.xof), etat: x.etat, dureeMin: Math.round(Number(x.dureeMin) || 0) })),
    ...(offre?.locks ? { locks: Math.round(offre.locks) } : {}),
    ...(offre?.calibre ? { calibre: offre.calibre } : {}),
    ...(offre?.longueur ? { longueur: offre.longueur } : {}),
    ...(offre?.mot ? { mot: offre.mot } : {}),
    ...(choix?.modele ? { choisi: choix.modele } : {}),
    ...(choix?.options ? { prises: choix.options } : {}),
    /* CE QU'ELLE PEUT AJOUTER ELLE-MÊME POUR VOIR SON TOTAL BOUGER : les prix
       reçus, et la déduction. Ce n'est pas un montant qu'elle décide — la
       fonction recalcule tout au « Valider ». */
    deductionXof: Math.max(0, Math.round(Number(offre?.deductionXof) || 0)),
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
  const { d } = await devisVu(piece);
  const lienLu = piece.data?.lienDuDevis as Record<string, unknown> | undefined;
  if (noterLOuverture && lienLu && !lienLu.ouvertLe) {
    await ecris(piece, { ...(piece.data ?? {}), lienDuDevis: { ...lienLu, ouvertLe: new Date().toISOString() } });
  }
  return json({ ok: true, page: page(d) });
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
    const { lignes, deductionXof } = lignesDuChoix(d.devisDuFauteuil, choix, Number(d.devisDuFauteuil?.deductionXof) || 0);
    if (!lignes.length) return json({ error: 'choix' }, 400);
    const quand = new Date().toISOString();
    const neuve: Record<string, unknown> = {
      ...(piece.data ?? {}),
      status: 'envoyée',
      lines: lignes.map((l, i) => ({
        id: `dv-${jeton.slice(0, 8)}-${i + 1}`, label: l.label, qty: l.qty, unitXof: l.unitXof,
        discountPct: l.discountPct ?? 0, discountXof: l.discountXof ?? 0,
      })),
      globalDiscountPct: 0,
      globalDiscountXof: deductionXof,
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
  const { d, attente } = await devisVu(piece);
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
    return json({ ok: true, deja: true, page: page(d) });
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
  return json({ ok: true, page: pageDe(piece, neuve) });
}

/* ══ LA PLACE LIBÉRÉE, L'ACOMPTE — 23 novembre 2026 ════════════════════
   La réponse de Yéman : une place choisie mais pas payée SE LIBÈRE AU BOUT
   DE VINGT-QUATRE HEURES, et « Je règle à l'accueil » reste une autre voie.
   La fonction juge à chaque lecture ; une page laissée ouverte dans un
   téléphone ne décide rien. */
const KKIA_BASE = Deno.env.get('KKIAPAY_API_BASE') ?? 'https://api.kkiapay.me';
const KKIA_VERIFY_PATH = '/api/v1/transactions/status';

type KkiaTransaction = { status?: string; amount?: number; fees?: number; source?: string; failureMessage?: string };

/** La transaction, relue chez KkiaPay : le retour du widget ne prouve rien. */
async function transaction(transactionId: string): Promise<KkiaTransaction> {
  const res = await fetch(`${KKIA_BASE}${KKIA_VERIFY_PATH}`, {
    method: 'POST',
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
  return (await res.json()) as KkiaTransaction;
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

/** L'acompte attendu, calculé sur la pièce (le taux posé à l'envoi du devis). */
const acompteDe = (d: DevisLuEnDirect): number => acompteAttendu({
  lignes: d.lines ?? [], remisePct: d.globalDiscountPct, remiseXof: d.globalDiscountXof,
  pct: d.devisDuFauteuil?.acomptePct ?? 0,
});

/** Ce que la pièce porte déjà de cette transaction, en francs. */
const porteParLaPiece = (data: Record<string, unknown> | null | undefined, transactionId: string): number =>
  ((data?.payments as { id?: unknown; amountXof?: unknown }[] | undefined) ?? [])
    .filter((v) => String(v?.id ?? '') === versementDe(transactionId)).reduce((s, v) => s + enFrancs(v.amountXof), 0);

// deno-lint-ignore no-explicit-any
type LigneDuRegistre = { id: string; data?: Record<string, any> | null };

/** L'ARGENT QUI ATTEND SA POSE : une ligne réussie du registre, de KkiaPay
    (pas du TPE), ni marquée par la relève, ni rangée tout entière « à
    rapprocher », arrivée il y a moins d'un jour. */
function attendSaPose(l: LigneDuRegistre, maintenant: number): boolean {
  const d = l?.data ?? {};
  if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') return false;
  if (String(d.origine ?? '') === 'tpe' || String(d.poseLe ?? '').trim()) return false;
  const montant = enFrancs(d.amountXof);
  if (!(montant > 0) || enFrancs(d.aRapprocherXof) >= montant) return false;
  const recu = Date.parse(String(d.at ?? ''));
  return Number.isFinite(recu) && maintenant - recu >= 0 && maintenant - recu < PAIEMENT_EN_VERIFICATION_MS;
}

type ArgentQuiAttend = { transactionId: string; montantXof: number; recuLe: string };

/** Les paiements de CE devis qui attendent au registre, et que sa pièce ne porte pas encore. */
async function lArgentQuiAttend(piece: Ligne): Promise<ArgentQuiAttend[]> {
  const { data, error } = await admin.from('payments').select('id,data').eq('data->>partnerId', referenceDuDevis(piece.id)).limit(20);
  if (error) throw new Error(error.message);
  const maintenant = Date.now();
  return ((data ?? []) as LigneDuRegistre[])
    .filter((l) => attendSaPose(l, maintenant) && porteParLaPiece(piece.data, String(l.id)) <= 0)
    .map((l) => ({ transactionId: String(l.id), montantXof: enFrancs(l.data?.amountXof), recuLe: String(l.data?.at ?? '') }));
}

/** LA PIÈCE TELLE QUE LA PAGE LA VOIT. Un paiement réussi qui attend au
    registre (sa page fermée trop tôt, la relève pas encore passée) et qui
    couvre l'acompte d'une place choisie la montre réglée, SANS RIEN
    ÉCRIRE : la page ne propose pas de payer deux fois, et la place tient.
    `attente` : tous les paiements qui attendent, couvrants ou non. */
async function devisVu(piece: Ligne): Promise<{ d: DevisLuEnDirect; attente: ArgentQuiAttend[] }> {
  const d = devisDe(piece);
  const l = d.lienDuDevis;
  if (!l || l.paiement?.moyen === 'en-ligne') return { d, attente: [] };
  const attente = await lArgentQuiAttend(piece);
  if (!l.place || !l.accepteLe) return { d, attente };
  const attendu = acompteDe(d);
  const couvre = attente.find((x) => x.montantXof + 1 >= attendu);
  if (!couvre) return { d, attente };
  const montantXof = attendu > 0 ? Math.min(couvre.montantXof, attendu) : couvre.montantXof;
  return { d: { ...d, lienDuDevis: { ...l, paiement: { le: couvre.recuLe, montantXof, moyen: 'en-ligne', transactionId: couvre.transactionId } } }, attente };
}

/** DÉJÀ PORTÉE AILLEURS : par une autre pièce ou un rendez-vous (son
    versement `kkia-<transaction>`), ou tapée au comptoir comme la référence
    d'un TPE KkiaPay, sous ses deux formes (« 7757… », « rcp_7757… »). Une
    transaction déjà comptée ne se compte pas une seconde fois. Le même
    texte vit dans `boutique` (le banc verifie-les-paiements-en-ligne-se-posent
    les compare). */
async function porteeAilleurs(transactionId: string, pieceId: string): Promise<boolean> {
  const tx = transactionId.replace(/\s+/g, '');
  const formes = [tx, /^rcp_/i.test(tx) ? tx.replace(/^rcp_/i, '') : `rcp_${tx}`];
  const motifs: [string, Record<string, unknown>][] = [
    ['invoices', { payments: [{ id: `kkia-${tx}` }] }],
    ['appointments', { payments: [{ id: `kkia-${tx}` }] }],
    ...formes.map((f): [string, Record<string, unknown>] => ['invoices', { payments: [{ trace: { kkiapay: { ref: f } } }] }]),
  ];
  for (const [table, motif] of motifs) {
    const { data, error } = await admin.from(table).select('id').contains('data', motif).limit(3);
    if (error) throw new Error(error.message);
    if (((data ?? []) as { id: string }[]).some((r) => table !== 'invoices' || r.id !== pieceId)) return true;
  }
  return false;
}

type Encaissement = { transactionId: string; montantXof: number; fraisXof: number; recuLe: string };

/** LA TRANSACTION AU REGISTRE, À SA RÉFÉRENCE ET À AUCUNE AUTRE. La clé de
    la ligne est la transaction : elle ne s'inscrit qu'une fois. Déjà
    inscrite (le filet de KkiaPay l'a devancée), elle n'est à nous que sous
    NOTRE référence ; sinon `null`, et rien ne se pose. Le même texte vit
    dans `boutique`. */
async function inscrisAuRegistre(o: { transactionId: string; reference: string; tx: KkiaTransaction; branchId: string; clientId?: string }): Promise<Encaissement | null> {
  const at = new Date().toISOString();
  const montantXof = enFrancs(o.tx.amount);
  const fraisXof = enFrancs(o.tx.fees);
  const { error } = await admin.from('payments').insert({
    id: o.transactionId, branch_id: o.branchId,
    data: {
      id: o.transactionId, branchId: o.branchId, provider: 'kkiapay', amountXof: montantXof, feesXof: fraisXof,
      method: o.tx.source ?? undefined, partnerId: o.reference, clientId: o.clientId || undefined, status: 'success', at,
    },
  });
  if (!error) return { transactionId: o.transactionId, montantXof, fraisXof, recuLe: at };
  if (error.code !== '23505') throw new Error(error.message);
  const { data: ligne, error: lecture } = await admin.from('payments').select('id,data').eq('id', o.transactionId).maybeSingle();
  if (lecture) throw new Error(lecture.message);
  const d = (ligne?.data ?? {}) as Record<string, unknown>;
  if (String(d.partnerId ?? '') !== o.reference) return null;
  return { transactionId: o.transactionId, montantXof: enFrancs(d.amountXof), fraisXof: enFrancs(d.feesXof), recuLe: String(d.at ?? at) };
}

/** « À rapprocher » sur la ligne de la transaction au registre (une clé, une
    fois ; zéro retire l'entrée). Un refus de la base fait tomber le geste :
    rien n'est marqué, la relève repassera. */
async function rangeAuRegistre(transactionId: string, cle: string, xof: number, raison: string, detail: Record<string, unknown> = {}): Promise<void> {
  const { data, error } = await admin.rpc('range_au_registre', { p_id: transactionId, p_cle: cle, p_xof: enFrancs(xof), p_raison: raison, p_detail: detail });
  if (error) throw new Error(`range_au_registre : ${error.message}`);
  if ((data as { ok?: boolean } | null)?.ok !== true) throw new Error(`range_au_registre : ${(data as { raison?: string } | null)?.raison ?? '?'}`);
}

/** Les raisons d'un devis au registre des encaissements (une-seule-porte-pur, RAISON_A_RAPPROCHER_DITE). */
const RAISON_SANS_PLACE = 'devis_sans_place';
const RAISON_DEJA_REGLE = 'devis_deja_regle';

/** CE QUE DEVIENT UN PAIEMENT DU DEVIS. */
type IssueDeLaPose =
  | { issue: 'posee'; piece: Ligne; montantXof: number; surplusXof: number }
  | { issue: 'deja'; piece: Ligne }
  | { issue: 'rangee'; raison: string; attenduXof: number }
  | { issue: 'disputee' };

/** L'ACOMPTE POSÉ SUR SA PIÈCE — par sa page (`payer`) ou par la relève, le
    même chemin. La transaction est déjà au registre, sous la référence de
    CE devis. La pièce se relit à chaque essai et s'écrit sous condition :
      · déjà posée (son versement `kkia-<transaction>` est là) : rien ne se
        pose deux fois ; le surplus, s'il en reste, se range encore ;
      · pièce disparue, devis déjà réglé par une autre transaction, devis
        sans accord ni place, place tombée avant l'arrivée de l'argent,
        paiement plus court que l'acompte : TOUT l'argent est rangé « à
        rapprocher », rien n'est écrit sur la pièce, rien ne se perd ;
      · sinon : l'acompte attendu (jamais plus), le versement, la trace du
        règlement, la place confirmée ; ce qui dépasse reste au registre,
        en trop-perçu.
    La place se juge à l'ARRIVÉE de l'argent (la ligne du registre), pas à
    l'heure de la pose : posée par la relève deux minutes plus tard, elle
    tenait. Une place réglée à l'accueil tient toujours, et l'argent en
    ligne prend sa suite. */
async function poseLAcompte(pieceId: string, e: Encaissement): Promise<IssueDeLaPose> {
  const cle = versementDe(e.transactionId);
  for (let essai = 0; essai < ESSAIS_D_ECRITURE; essai++) {
    const { data: lue, error } = await admin.from('invoices').select('id,branch_id,data,updated_at').eq('id', pieceId).maybeSingle();
    if (error) throw new Error(error.message);
    const piece = (lue ?? null) as Ligne | null;
    const range = async (raison: string, attenduXof = 0): Promise<IssueDeLaPose> => {
      await rangeAuRegistre(e.transactionId, cle, e.montantXof, raison, {
        pieceId, ...(piece?.data?.number ? { numero: String(piece.data.number) } : {}), ...(attenduXof > 0 ? { attenduXof } : {}),
      });
      return { issue: 'rangee', raison, attenduXof };
    };
    const d = piece ? devisDe(piece) : null;
    const l = d?.lienDuDevis;
    if (!piece || !d || !l) return await range('piece_introuvable');
    const dejaPorte = porteParLaPiece(piece.data, e.transactionId);
    if (dejaPorte > 0) {
      await rangeAuRegistre(e.transactionId, cle, Math.max(0, e.montantXof - dejaPorte), 'trop_percu', { pieceId });
      return { issue: 'deja', piece };
    }
    if (l.paiement?.moyen === 'en-ligne') return await range(RAISON_DEJA_REGLE);
    const arrivee = Date.parse(e.recuLe);
    const quand = Number.isFinite(arrivee) ? new Date(arrivee) : new Date();
    if (!l.accepteLe || !l.place || !placeEncoreTenue({ placeLe: l.placeLe, payee: !!l.paiement?.le, maintenant: quand.getTime() })) {
      return await range(RAISON_SANS_PLACE);
    }
    const attendu = acompteDe(d);
    if (attendu > 0 && e.montantXof + 1 < attendu) return await range('sous_paye', attendu);
    const montantXof = attendu > 0 ? Math.min(e.montantXof, attendu) : e.montantXof;
    const surplusXof = Math.max(0, e.montantXof - montantXof);
    const versement = {
      id: cle, date: jourDeCotonou(quand), time: heureDeCotonou(quand),
      amountXof: montantXof, method: 'KkiaPay', cashbox: 'KkiaPay', note: `Acompte du devis · transaction ${e.transactionId}`,
    };
    const trace = { id: cle, transactionId: e.transactionId, payeLe: quand.toISOString(), montantXof, pourboireXof: 0, fraisXof: e.fraisXof, moyen: 'KkiaPay' };
    const traces = ((piece.data?.reglementsEnLigne as { id?: unknown }[] | undefined) ?? []).filter((t) => String(t?.id ?? '') !== cle);
    const neuve: Record<string, unknown> = {
      ...(piece.data ?? {}),
      status: 'confirmé',
      payments: [...((piece.data?.payments as unknown[]) ?? []), versement],
      reglementsEnLigne: [...traces, trace],
      lienDuDevis: { ...(piece.data?.lienDuDevis as Record<string, unknown>), paiement: { le: quand.toISOString(), montantXof, moyen: 'en-ligne', transactionId: e.transactionId } },
    };
    if (!(await ecris(piece, neuve))) continue;
    /* Le surplus au registre, en trop-perçu ; zéro retire l'entrée d'un refus d'avant (une seule clé par transaction). */
    await rangeAuRegistre(e.transactionId, cle, surplusXof, 'trop_percu', { pieceId });
    return { issue: 'posee', piece: { ...piece, data: neuve }, montantXof, surplusXof };
  }
  return { issue: 'disputee' };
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

/** PAYER — l'acompte, en ligne. Le montant ne vient pas du téléphone : il se
    calcule sur la pièce (le taux posé à l'envoi), et la transaction se relit
    chez KkiaPay. L'ORDRE EST LA RÈGLE : KkiaPay, puis le registre, puis
    seulement l'accord, la place et le montant. */
async function payer(req: Request, b: Record<string, unknown>) {
  if (!(await permis(ipOf(req), 'devis-payer', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  const transactionId = String(b.transactionId ?? '').trim();
  if (!FORME_DU_JETON.test(jeton) || !transactionId || transactionId.length > 100) return json({ error: 'lien' }, 400);
  const piece = await laPieceDuJeton(jeton);
  if (!piece) return json({ error: 'lien_introuvable' }, 404);
  /* ① KkiaPay relu : le retour du widget ne prouve rien. */
  const tx = await transaction(transactionId);
  if (String(tx.status ?? '').toUpperCase() !== 'SUCCESS') return json({ error: 'echec', detail: tx.failureMessage ?? tx.status ?? '' }, 402);
  /* ② La transaction à SON devis : jamais déjà comptée ailleurs, inscrite sous sa référence. */
  if (await porteeAilleurs(transactionId, piece.id)) return json({ error: 'transaction_deja_utilisee' }, 409);
  const e = await inscrisAuRegistre({ transactionId, reference: referenceDuDevis(piece.id), tx, branchId: piece.branch_id, clientId: String(piece.data?.clientId ?? '') });
  if (!e) return json({ error: 'transaction_deja_utilisee' }, 409);
  /* ③ Seulement ensuite : l'accord, la place, le montant. L'argent est posé, ou rangé ; jamais perdu. */
  const pose = await poseLAcompte(piece.id, e);
  if (pose.issue === 'posee') {
    await annonceLAcompte(pose.piece, pose.montantXof);
    return json({ ok: true, paiementXof: pose.montantXof, ...(pose.surplusXof > 0 ? { surplusXof: pose.surplusXof } : {}), page: page(devisDe(pose.piece)) });
  }
  if (pose.issue === 'deja') return json({ ok: true, deja: true, page: page((await devisVu(pose.piece)).d) });
  /* La pièce a bougé trois fois sous elle : l'argent est au registre, la relève le posera. */
  if (pose.issue === 'disputee') return json({ error: 'paiement_en_cours' }, 409);
  if (pose.raison === 'sous_paye') return json({ error: 'montant', attendu: pose.attenduXof }, 402);
  return json({ error: 'paiement_a_ranger' }, 409);
}

/** JE RÈGLE À L'ACCUEIL — l'autre voie, tant que le comptoir existe. La place
    est confirmée sans argent ; le Trône voit l'acompte à encaisser. */
async function aLAccueil(req: Request, b: Record<string, unknown>) {
  if (!(await permis(ipOf(req), 'devis-accueil', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!FORME_DU_JETON.test(jeton)) return json({ error: 'lien' }, 400);
  return await surLaPieceRelue(jeton, async (piece) => {
    const { d } = await devisVu(piece);
    const l = d.lienDuDevis;
    if (!l) return json({ error: 'lien_introuvable' }, 404);
    if (l.paiement?.le) return json({ ok: true, deja: true, page: page(d) });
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
    return json({ ok: true, attendu, page: pageDe(piece, neuve) });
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
   ne prend jamais la place d'une neuve. Elle pose par le même chemin que la
   page (`poseLAcompte`), puis marque la ligne (`poseLe`, `posePar:
   'releve'`, et `rangee` quand l'argent est rangé « à rapprocher », rien
   sur la pièce), sous condition. Une ligne déjà couverte (posée par sa
   page, ou rangée) est marquée sans rien poser. Une ligne portée par une
   AUTRE pièce, une pièce qui bouge sans cesse, une porte en panne : rien
   n'est marqué, la ligne repasse au passage suivant. `aBlanc: true` dit ce
   qu'elle poserait, sans rien poser. */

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
  const recuMs = Date.parse(String(d.at ?? ''));
  if (!Number.isFinite(recuMs) || maintenant - recuMs < LA_RELEVE_ATTEND_MS || maintenant - recuMs >= PAIEMENT_EN_VERIFICATION_MS) return null;
  const montantXof = enFrancs(d.amountXof);
  if (!(montantXof > 0)) return null;
  return { transactionId: id, pieceId, montantXof, fraisXof: enFrancs(d.feesXof), recuLe: String(d.at), recuMs, aRapprocherXof: enFrancs(d.aRapprocherXof), porteXof: 0 };
}

/** Les plus récentes d'abord, vingt au plus. */
const lesPlusRecentes = (ls: LigneDeLaReleve[]): LigneDeLaReleve[] =>
  ls.sort((a, b) => b.recuMs - a.recuMs || (a.transactionId < b.transactionId ? -1 : a.transactionId > b.transactionId ? 1 : 0)).slice(0, PLAFOND_DE_LA_RELEVE);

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
  const aMarquer = lesPlusRecentes(enLice.filter((l) => l.porteXof + l.aRapprocherXof >= l.montantXof));
  if (b?.aBlanc === true) {
    return json({
      ok: true, aBlanc: true, vues: aPoser.length, posees: 0, rangees: 0, marquees: 0, ignorees: 0, erreurs: 0, aMarquer: aMarquer.length,
      lignes: aPoser.map((l) => ({ transaction: l.transactionId.slice(0, 8), montantXof: l.montantXof, depuisMin: Math.round((maintenant - l.recuMs) / 60_000) })),
    });
  }

  let posees = 0;
  let rangees = 0;
  let ignorees = 0;
  let erreurs = 0;
  const le = new Date().toISOString();
  for (const l of aPoser) {
    try {
      /* Comptée sur une autre pièce : jamais une seconde fois ; elle repasse, et la direction la voit au registre. */
      if (await porteeAilleurs(l.transactionId, l.pieceId)) {
        console.error('devis-en-direct : la releve laisse une transaction portee ailleurs', l.transactionId.slice(0, 8));
        ignorees += 1;
        continue;
      }
      const pose = await poseLAcompte(l.pieceId, l);
      if (pose.issue === 'disputee') { erreurs += 1; continue; }
      if (pose.issue === 'posee') await annonceLAcompte(pose.piece, pose.montantXof);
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
    if (await marqueSansTomber(l.transactionId, le, l.porteXof <= 0)) marquees += 1;
    else erreurs += 1;
  }
  return json({ ok: true, vues: aPoser.length, posees, rangees, marquees, ignorees, erreurs });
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
