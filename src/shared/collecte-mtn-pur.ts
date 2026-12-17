/* ══ RÉGLER PAR MTN, LE COMPTE DE COLLECTE · 11 novembre 2026 ═══════════
   Maquette « Régler par MTN, QR » (AdAaYXGStQetsXHFkZzUW5), « construis »
   de Yéman le 11 novembre 2026 au soir, sur les quatre propositions :
   · un QR fixe au comptoir, qui ouvre la page où la cliente tape son numéro
     MTN et retrouve SON rendez-vous du jour ; et « Payer par MTN » sur le
     lien personnel de chaque rendez-vous (regler.html) ;
   · la Maison garde les 1,2 % de MTN : la cliente paie le juste reste,
     aucun frais ajouté ; les frais vont en frais de la Maison (CHANGÉ le
     20 novembre 2026 : la cliente paie 1,6 % de plus, comme Tap & Go,
     voir `fraisAjoutesMtn`) ;
   · MTN d'abord pour un numéro MTN ; KkiaPay pour Moov, Celtiis et la carte ;
   · un merci libre pour l'équipe sur la même demande, partagé selon les parts.

   Le serveur, c'est la fonction `collecte-mtn` : elle seule parle à MTN
   (Collection), PAR LE RELAIS de la Maison, comme `paie-mtn`. Le compte de
   collecte n'est PAS le compte de paie : ses clés sont les siennes
   (MOMO_PROD_COLLECTION_*), et son numéro ne s'écrit jamais dans ce dépôt,
   qui est public : il se lit au serveur (MOMO_PROD_COLLECTION_NUMERO).

   Ce fichier est PUR. La fonction en porte une copie, caractère pour
   caractère, entre ses repères (scripts/collecte-copie-serveur.mjs la
   réécrit, le banc verifie-collecte-mtn la compare), avec les règles qu'il
   emprunte, recopiées elles aussi : la pièce et le versement de
   regler-la-seance-pur.ts, l'honneur au règlement de terminer-et-regler-pur.ts,
   le prénom d'usage de civilite.ts. */
import {
  fraisOffertsDuRdv, heureDeCotonou, jourDeCotonou, rdvRegle, resteDeLaPiece,
  type PieceLue, type RdvLu, type ReglementEnLigne, type VersementLu,
} from './regler-la-seance-pur';
import { honneurAuReglement } from './terminer-et-regler-pur';
import { prenomDUsage } from './civilite';

/* ⟨collecte-mtn⟩ */
/** Un numéro mobile du Bénin, tel que MTN l'attend : 229, puis 01, puis huit chiffres. */
const RE_MSISDN_DU_BENIN = /^22901\d{8}$/;

/** LES PRÉFIXES DE MTN BÉNIN (les deux chiffres après « 01 », numérotation à
    dix chiffres du 30 novembre 2024 ; liste de l'ARCEP Bénin, à revoir si
    MTN reçoit de nouvelles tranches). Ils ne servent qu'à proposer MTN
    d'abord : MTN refuse lui-même un numéro qui n'est pas chez lui, et la
    page offre alors KkiaPay. */
const PREFIXES_MTN_DU_BENIN: readonly string[] = ['42', '46', '50', '51', '52', '53', '54', '56', '57', '59', '61', '62', '66', '67', '69', '90', '91', '96', '97'];

/** Le numéro tapé, en 22901XXXXXXXX, ou null. Un numéro à huit chiffres
    (l'ancien format) ne se complète pas : une demande au mauvais numéro
    sonnerait chez quelqu'un d'autre. */
function msisdnDe(saisi: unknown): string | null {
  let c = String(saisi ?? '').replace(/\D/g, '');
  if (c.startsWith('00229')) c = c.slice(2);
  if (c.length === 10 && c.startsWith('01')) c = `229${c}`;
  return RE_MSISDN_DU_BENIN.test(c) ? c : null;
}

/** Un numéro de chez MTN Bénin (d'après ses préfixes). */
const estUnNumeroMtn = (msisdn: unknown): boolean => {
  const m = msisdnDe(msisdn);
  return !!m && PREFIXES_MTN_DU_BENIN.includes(m.slice(5, 7));
};

/** Le numéro dit par paires : « 01 », puis quatre paires. */
const numeroDitMtn = (msisdn: unknown): string => {
  const m = msisdnDe(msisdn);
  return m ? m.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ') : '';
};

/** « 01 97 •• •• 56 » : ce que le Trône montre d'un numéro de cliente. */
const numeroMasque = (msisdn: unknown): string => {
  const d = numeroDitMtn(msisdn);
  return d ? `${d.slice(0, 5)} •• •• ${d.slice(-2)}` : '';
};

/** Ce que MTN rend d'un titulaire (basicuserinfo) ou d'un compte (balance). */
type FicheDeMtn = { given_name?: unknown; family_name?: unknown; name?: unknown; availableBalance?: unknown } | null | undefined;

/** Le nom que MTN rend pour un numéro (basicuserinfo). */
const nomDeMtnCollecte = (c: FicheDeMtn): string | null => {
  const n = [c?.given_name, c?.family_name].filter((x): x is string => typeof x === 'string' && !!x.trim()).join(' ').trim();
  return n || (typeof c?.name === 'string' && c.name.trim() ? c.name.trim() : null);
};

/** Le solde que MTN rend (account/balance), en francs entiers, ou null. */
const soldeDeMtnCollecte = (c: FicheDeMtn): number | null => {
  if (c?.availableBalance === undefined || c?.availableBalance === null || c?.availableBalance === '') return null;
  const n = Number(c.availableBalance);
  return Number.isFinite(n) ? Math.floor(n) : null;
};

/** CE QUE LE SERVEUR DIT DU COMPTE, en clair, pour le bandeau de la
    direction : rien quand tout va, sinon une phrase. Jamais un code nu. */
function souciDuCompte(o: { pret: boolean; jetonHttp?: number; soldeHttp?: number }): string | null {
  if (!o.pret) return 'Les clés de collecte MTN ou le relais ne sont pas encore posés dans Supabase.';
  const j = Number(o.jetonHttp ?? 0);
  if (j === 0) return 'Le relais MTN ne répond pas : le serveur de la Maison est-il allumé ?';
  if (j === 403) return 'Le relais refuse l’appel : la clé du relais posée dans Supabase n’est pas la bonne.';
  if (j === 401) return 'MTN refuse les clés de collecte (utilisateur, clé ou abonnement) : à revoir dans Supabase.';
  if (j !== 200) return `MTN n’a pas donné de jeton (réponse ${j}).`;
  const s = Number(o.soldeHttp ?? 0);
  if (s === 200) return null;
  if (s === 0) return 'Le solde n’a pas pu être lu : le relais n’a pas répondu.';
  if (s === 401 || s === 403) return 'MTN refuse la lecture du solde : l’adresse du relais est-elle autorisée pour la collecte ?';
  return `MTN n’a pas rendu le solde (réponse ${s}).`;
}

/** « il y a 12 s », « il y a 3 min », « à l’instant ». */
function ilYaDit(depuisMs: number): string {
  const s = Math.max(0, Math.round(depuisMs / 1000));
  if (s < 2) return 'à l’instant';
  if (s < 60) return `il y a ${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `il y a ${m} min` : `il y a ${Math.floor(m / 60)} h`;
}

/* ══ LOT B : LA DEMANDE DE PAIEMENT (Request to Pay) ════════════════════
   ÉTEINTE tant que la direction ne l'ouvre pas (réglage en base, 0200),
   et la direction ne peut l'ouvrir qu'après un essai de 100 F REÇU. */

/** Les frais que MTN retient : 1,2 % de l'encaissé (contrat du 28 octobre 2026). */
const TAUX_DES_FRAIS_MTN = 0.012;
/** LES FRAIS AJOUTÉS POUR LA CLIENTE — 20 novembre 2026. « Ajoute le
    pourcentage de 1.6% sur les paiements de MTN API » (Yéman) : comme Tap &
    Go, la cliente paie 1,6 % de plus, sur tout ce qui passe chez MTN (son
    merci compris, il traverse le même tuyau), au franc supérieur (la Maison
    reçoit au moins ce qu'elle demande). Le 11 novembre, la Maison gardait les
    frais ; plus maintenant. L'essai de 100 F n'en porte aucun. */
const TAUX_AJOUTE_MTN_PCT = 1.6;
/** Les frais ajoutés pour ce que la cliente règle (reste et merci), au taux
    de la direction (22 novembre 2026), 1,6 % tant qu'elle n'en a posé aucun. */
const fraisAjoutesMtn = (baseXof: number, pct: number = TAUX_AJOUTE_MTN_PCT): number => {
  const b = Math.max(0, Math.round(Number(baseXof) || 0));
  const p = Number.isFinite(Number(pct)) && Number(pct) >= 0 ? Number(pct) : TAUX_AJOUTE_MTN_PCT;
  return b > 0 && p > 0 ? Math.ceil((b * p) / 100 - 1e-9) : 0;
};
/** LES TAUX DE LA DIRECTION — 22 novembre 2026 (« Je veux un espace dans mes
    paramètres où je corrige les frais », Yéman) : Paramètres › Paiements ›
    Les frais des moyens de paiement, lus au serveur dans `mnd_settings` (sa
    clé `frais`). De 0 à 10 %, au centième ; vide, illisible ou absent : ceux
    d'avant. `tauxLu` (frais-des-moyens-pur.ts) dit la même chose au Trône. */
const TAUX_MAX_DES_FRAIS_PCT = 10;
function tauxDesReglages(v: unknown, defaut: number): number {
  if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return defaut;
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= TAUX_MAX_DES_FRAIS_PCT ? Math.round(n * 100) / 100 : defaut;
}
/** Les deux taux de MTN : ajoutés pour la cliente, retenus par MTN (en pour cent). */
function tauxMtnDesReglages(doc: unknown): { ajoutePct: number; retenuPct: number } {
  const f = doc && typeof doc === 'object' ? (doc as { frais?: unknown }).frais : undefined;
  const r = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
  return {
    ajoutePct: tauxDesReglages(r.mtnAjoutePct, TAUX_AJOUTE_MTN_PCT),
    retenuPct: tauxDesReglages(r.mtnRetenuPct, Math.round(TAUX_DES_FRAIS_MTN * 10_000) / 100),
  };
}
/** Ce que la Maison paie encore des frais de MTN : ce que les frais ajoutés
    ne couvrent pas (rien, à 1,6 % contre 1,2 %). */
const fraisALaChargeDeLaMaison = (fraisMtnXof: number, fraisAjoutesXof: unknown): number =>
  Math.max(0, Math.round(Number(fraisMtnXof) || 0) - Math.max(0, Math.round(Number(fraisAjoutesXof) || 0)));
/** La caisse des règlements par MTN, et le moyen inscrit sur le versement. */
const CAISSE_MTN_COLLECTION = 'MTN Collection';
/** Ce que l'annonce du comptoir et la pièce disent du moyen. */
const MOYEN_MTN_DIT = 'MTN';
/** Le versement posé sur la pièce et le rendez-vous : mtn-<référence>. */
const PREFIXE_DU_VERSEMENT_MTN = 'mtn-';
const MONTANT_ESSAI_MTN = 100;
const MONTANT_ESSAI_MTN_MAX = 500;
const POURBOIRE_MTN_MAX = 100_000;
const MONTANT_MTN_MAX = 2_000_000;
/** Une demande « en vol » depuis moins que cela retient le rendez-vous : pas deux demandes à la fois. */
const DEMANDE_EN_COURS_MS = 3 * 60_000;
/** Une demande écrite mais pas encore confirmée par MTN se relit après ce délai (l'appel peut encore voler). */
const DEMANDE_EN_VOL_MS = 30_000;
/** Deux lectures chez MTN pour la même demande : pas plus d'une toutes les quatre secondes. */
const RELECTURE_MIN_MS = 4_000;
/** Une demande que MTN ne connaît pas se renvoie, sous la même référence, trois fois au plus. */
const MAX_TENTATIVES_MTN = 3;
/** La référence que MTN attend (X-Reference-Id) : un UUID version 4. */
const RE_REFERENCE_MTN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type EtatDeLaCollecte = 'demande' | 'attente' | 'sans-reponse' | 'recu' | 'refuse';
type GenreDeCollecte = 'reglement' | 'essai';
type OrigineDeCollecte = 'lien' | 'comptoir' | 'essai';
/** Une ligne du registre `collectes_mtn` (0200), telle que la base la rend. */
type CollecteMtn = {
  reference: string;
  genre: GenreDeCollecte;
  origine: OrigineDeCollecte;
  rdv_id: string | null;
  piece_id: string | null;
  branch_id: string | null;
  msisdn: string;
  montant_xof: number;
  reste_xof: number;
  pourboire_xof: number;
  /** Les frais ajoutés pour la cliente (1,6 %, 0241) : `montant_xof` = reste + merci + eux. */
  frais_ajoutes_xof?: number | null;
  frais_xof?: number | null;
  etat: EtatDeLaCollecte;
  demande_par: string;
  demande_le?: string;
  relu_le?: string | null;
  repondu_le?: string | null;
  transaction_mtn?: string | null;
  raison?: string | null;
  tentatives?: number | null;
  pose_le?: string | null;
  a_rapprocher?: string | null;
  /** La direction l'a rapprochée dans la vente (0300, Portes du paiement, vague D). */
  rapprochee?: RapprocheeMtn | null;
};
/** LA COLLECTE RAPPROCHÉE (Portes du paiement, vague D, 17 décembre 2026) :
    ce que le serveur écrit quand la direction a posé, dans la vente, une
    collecte « à rapprocher » sur une pièce (`mtn-<référence>`). Il ne
    repose rien : qui, quand, la pièce, ce qui s'y est posé, le merci que la
    demande portait, et l'écart (ce que la pièce n'a pas pris : il reste sur
    le compte MTN, la direction le verse en avoir ou le rend, puis le dit :
    `excedent`). */
type RapprocheeMtn = {
  par: string; le: string; pieceId: string; numero?: string;
  poseXof: number; merciXof: number; ecartXof: number;
  /** Ce que la direction a fait de l'écart (0300, `tranche_l_excedent_mtn`) :
      rendu (l'entrée et la sortie hors activité), en avoir (un dépôt au
      compte de la cliente), ou un mot seul (rien n'est sorti de la caisse).
      Sans `geste` : un mot d'avant la correction. */
  excedent?: { par: string; le: string; mot: string; geste?: 'rendu' | 'avoir' | 'mot'; xof?: number; jour?: string; depuis?: string };
};
const ETATS_VIVANTS: readonly EtatDeLaCollecte[] = ['demande', 'attente', 'sans-reponse'];
const estVivante = (e: unknown): boolean => ETATS_VIVANTS.includes(e as EtatDeLaCollecte);

/** Les frais que MTN retient sur un encaissement : 1,2 % (ou le taux posé par
    la direction, en pour cent), au franc près. */
const fraisDeMtn = (montantXof: number, retenuPct?: number): number => {
  const t = retenuPct === undefined || !Number.isFinite(Number(retenuPct)) || Number(retenuPct) < 0 ? TAUX_DES_FRAIS_MTN : Number(retenuPct) / 100;
  return Math.max(0, Math.round((Number(montantXof) || 0) * t));
};

/** Le merci tapé : un entier de 0 à 100 000 F ; rien quand il n'est pas permis. */
function pourboireLu(x: unknown, permis: boolean): number {
  const v = Math.floor(Number(x));
  if (!permis || !Number.isFinite(v) || v <= 0) return 0;
  return Math.min(POURBOIRE_MTN_MAX, v);
}

/* ══ LES FRAIS OFFERTS PAR LA MAISON — 16 décembre 2026 ══════════════════
   Portes du paiement, lot VS (décisions D7 et M10) : la direction SEULE
   offre les 1,6 % de MTN. Deux chemins :
   · D'AVANCE, sur le rendez-vous : la marque `fraisOfferts` que la
     direction coche dans sa fiche (`fraisOffertsDuRdv`, relue en base au
     moment de la demande) ; toute demande pour lui part sans eux, d'où
     qu'elle vienne (la vente, la page Régler, le lien, le comptoir). La
     marque ne vaut que SCELLÉE par le serveur : la fonction recalcule le
     sceau pour ce rendez-vous (bloc ⟨sceau-des-frais⟩) et la règle reçoit
     son verdict (`scellee`) ; sans lui, la marque est absente ;
   · AU COMPTOIR, dans la vente : « Offrir les frais » sous « Payer par MTN »,
     que le serveur ne croit que si la session qui l'envoie est celle d'un
     membre de la direction (son rôle relu en base) ; sinon la demande part
     avec ses frais, et la réponse dit que l'offre est refusée.
   La demande offerte porte `frais_ajoutes_xof` = 0 : la pièce reçoit tout
   (`montantPourLaPiece`), la Maison paie les 1,2 % de MTN en dépense, et
   rien n'entre en « frais gardés ». La trace le dit : `demande_par` finit
   par « · frais offerts par … », le versement par « frais offerts par la
   Maison », la trace de la pièce porte `fraisOfferts`. KkiaPay n'est jamais
   touché : il ajoute ses frais lui-même. */
type FraisOffertsDeLaDemande =
  | { offerts: true; source: 'rdv' | 'comptoir'; par: string }
  | { offerts: false; refuses?: true };
/** Ce que la demande décide : la marque du rendez-vous d'abord, si son
    sceau est celui du serveur (`scellee`) ; sinon l'offre du comptoir, si
    la direction est vérifiée ; sinon rien (et une offre demandée par
    quelqu'un d'autre est refusée, à voix haute). */
function lesFraisOfferts(o: { rdv: unknown; scellee: boolean; demandee?: boolean; direction?: { par: string } | null }): FraisOffertsDeLaDemande {
  const marque = fraisOffertsDuRdv(o.rdv, o.scellee === true);
  if (marque) return { offerts: true, source: 'rdv', par: marque.par };
  if (o.demandee === true && o.direction) return { offerts: true, source: 'comptoir', par: String(o.direction.par || '').trim() || 'la direction' };
  return o.demandee === true ? { offerts: false, refuses: true } : { offerts: false };
}
/** La marque des frais offerts au registre, au bout de `demande_par`. */
const MARQUE_DES_FRAIS_OFFERTS = ' · frais offerts';
/** Qui a demandé, et, s'ils sont offerts, qui les offre : 80 signes au plus
    (0200), la marque toujours entière. */
function demandeParDit(base: string, offerts?: { par: string } | null): string {
  const b = String(base ?? '').replace(/\s+/g, ' ').trim();
  if (!offerts) return b.slice(0, 80);
  const queue = `${MARQUE_DES_FRAIS_OFFERTS} par ${String(offerts.par ?? '').replace(/\s+/g, ' ').trim() || 'la direction'}`.slice(0, 50);
  return `${b.slice(0, 80 - queue.length)}${queue}`;
}
/** Un règlement dont la Maison a offert les frais : rien d'ajouté, et la marque. */
const fraisOffertsDeLaCollecte = (c: Pick<CollecteMtn, 'genre' | 'frais_ajoutes_xof' | 'demande_par'>): boolean =>
  c.genre === 'reglement' && !(Number(c.frais_ajoutes_xof) > 0) && String(c.demande_par ?? '').includes(MARQUE_DES_FRAIS_OFFERTS);

/** LA DEMANDE D'UN RÈGLEMENT, vérifiée champ par champ : ce que le serveur
    écrit au registre AVANT d'appeler MTN. Le reste vient du serveur (la
    pièce relue à l'instant) ; seul le merci vient de la cliente. */
function demandeDeReglement(o: {
  reference: string; origine: 'lien' | 'comptoir'; rdvId: string; pieceId: string; branchId: string | null;
  msisdn: unknown; resteXof: number; pourboireXof: number;
  /** Le taux ajouté pour la cliente, lu au serveur (22 novembre 2026). */
  tauxAjoutePct?: number;
  /** Qui l'envoie du Trône (sa session) ; sans lui, la cliente. */
  par?: string;
  /** Les frais offerts par la Maison, décidés au serveur (`lesFraisOfferts`). */
  fraisOfferts?: { par: string } | null;
}): CollecteMtn | string {
  if (!RE_REFERENCE_MTN.test(o.reference)) return 'référence illisible';
  const msisdn = msisdnDe(o.msisdn);
  if (!msisdn) return 'numero';
  const reste = Math.round(Number(o.resteXof));
  if (!Number.isInteger(reste) || reste < 1) return 'deja_reglee';
  const pourboire = pourboireLu(o.pourboireXof, true);
  const fraisAjoutes = o.fraisOfferts ? 0 : fraisAjoutesMtn(reste + pourboire, o.tauxAjoutePct);
  if (reste + pourboire + fraisAjoutes > MONTANT_MTN_MAX) return 'montant';
  if (!o.rdvId || !o.pieceId) return 'sans_piece';
  const qui = o.par ? `${o.par}, au Trône` : o.origine === 'comptoir' ? 'la cliente, au comptoir' : 'la cliente, par son lien';
  return {
    reference: o.reference.toLowerCase(), genre: 'reglement', origine: o.origine,
    rdv_id: o.rdvId, piece_id: o.pieceId, branch_id: o.branchId ?? null,
    msisdn, montant_xof: reste + pourboire + fraisAjoutes, reste_xof: reste, pourboire_xof: pourboire, frais_ajoutes_xof: fraisAjoutes,
    etat: 'demande', demande_par: demandeParDit(qui, o.fraisOfferts ?? null),
  };
}

/** L'ESSAI DE 100 F de la direction, depuis son propre numéro (500 F au plus). */
function demandeDEssai(o: { reference: string; msisdn: unknown; montantXof?: unknown; par: string }): CollecteMtn | string {
  if (!RE_REFERENCE_MTN.test(o.reference)) return 'référence illisible';
  const msisdn = msisdnDe(o.msisdn);
  if (!msisdn) return 'numero';
  const m = o.montantXof === undefined || o.montantXof === null || o.montantXof === '' ? MONTANT_ESSAI_MTN : Math.floor(Number(o.montantXof));
  if (!Number.isInteger(m) || m < 1 || m > MONTANT_ESSAI_MTN_MAX) return 'montant';
  return {
    reference: o.reference.toLowerCase(), genre: 'essai', origine: 'essai', rdv_id: null, piece_id: null, branch_id: null,
    msisdn, montant_xof: m, reste_xof: 0, pourboire_xof: 0, etat: 'demande', demande_par: String(o.par || 'La direction').slice(0, 80),
  };
}

/** Ce que MTN répond à la demande (POST requesttopay), en un état du registre. */
function issueDeLaDemande(http: number, corps: { code?: unknown; reason?: unknown } | null | undefined): { etat: EtatDeLaCollecte; raison?: string } {
  if (http === 202 || http === 200 || http === 201) return { etat: 'attente' };
  /* 409 : MTN a déjà cette référence. La demande est partie une fois ; on la relira. */
  if (http === 409) return { etat: 'attente' };
  if (http === 0 || http >= 500) return { etat: 'sans-reponse' };
  if (http === 401 || http === 403) return { etat: 'refuse', raison: 'ACCES_REFUSE' };
  return { etat: 'refuse', raison: String(corps?.code ?? corps?.reason ?? `HTTP_${http}`) };
}

/** CE QUE MTN DIT D'UNE DEMANDE RELUE (GET requesttopay/{référence}). Seul
    « SUCCESSFUL » vaut reçu ; `renvoie` : MTN ne la connaît pas, elle se
    renvoie sous la même référence (MTN refuse un doublon, 409). */
function issueDuStatut(http: number, corps: { status?: unknown; reason?: unknown; financialTransactionId?: unknown } | null | undefined, etatAvant: EtatDeLaCollecte, tentatives: number):
  { etat: EtatDeLaCollecte; raison?: string; transaction?: string; renvoie?: boolean } {
  if (http === 200) {
    const s = String(corps?.status ?? '').toUpperCase();
    if (s === 'SUCCESSFUL') return { etat: 'recu', ...(corps?.financialTransactionId ? { transaction: String(corps.financialTransactionId) } : {}) };
    if (['FAILED', 'REJECTED', 'TIMEOUT', 'EXPIRED', 'CANCELLED', 'CANCELED'].includes(s)) {
      const r = corps?.reason as { code?: unknown } | string | undefined;
      return { etat: 'refuse', raison: String((r && typeof r === 'object' ? r.code : r) ?? s) };
    }
    return { etat: 'attente' };
  }
  if (http === 404) {
    /* Acceptée par MTN (202) puis inconnue : on la relit, on ne renvoie pas. */
    if (etatAvant === 'attente') return { etat: 'attente' };
    if (tentatives < MAX_TENTATIVES_MTN) return { etat: etatAvant, renvoie: true };
    return { etat: 'refuse', raison: 'INCONNU_CHEZ_MTN' };
  }
  return { etat: etatAvant === 'demande' ? 'sans-reponse' : etatAvant };
}

/** Une demande à relire chez MTN maintenant : vivante, pas en vol, et pas relue il y a moins de quatre secondes. */
function aRelire(c: Pick<CollecteMtn, 'etat' | 'demande_le' | 'relu_le'>, maintenantMs: number): boolean {
  if (!estVivante(c.etat)) return false;
  const nee = Date.parse(String(c.demande_le ?? ''));
  if (c.etat === 'demande' && Number.isFinite(nee) && maintenantMs - nee < DEMANDE_EN_VOL_MS) return false;
  const lue = Date.parse(String(c.relu_le ?? ''));
  return !Number.isFinite(lue) || maintenantMs - lue >= RELECTURE_MIN_MS;
}

/** Une demande encore vivante et récente retient le rendez-vous : la page le dit. */
const demandeEnCours = (collectes: readonly Pick<CollecteMtn, 'etat' | 'demande_le' | 'rdv_id'>[], rdvId: string, maintenantMs: number): boolean =>
  collectes.some((c) => c.rdv_id === rdvId && estVivante(c.etat) && maintenantMs - (Date.parse(String(c.demande_le ?? '')) || 0) < DEMANDE_EN_COURS_MS);

/** UN RÈGLEMENT REÇU PAR MTN QUE RIEN NE PORTE ENCORE (Portes du paiement,
    L07, 3 décembre 2026) : ni `pose_le`, ni `a_rapprocher`. La porte n'a pas
    répondu (le verrou de 5 s, le réseau, la migration 0266 absente) ou n'a
    rien jugé (la clé) ; le passage de la base retente toutes les deux
    minutes. Son argent est chez MTN, mais rien n'est posé sur la pièce :
    jamais « reçu, soldée ». */
const recuAPoser = (c: Pick<CollecteMtn, 'genre' | 'etat' | 'pose_le' | 'a_rapprocher'>): boolean =>
  c.genre === 'reglement' && c.etat === 'recu' && !c.pose_le && !c.a_rapprocher;
/** Au-delà, un reçu que rien ne porte n'est plus une pose en route : la
    direction le lit « pas encore posé » (deux passages de la base manqués). */
const RETARD_DE_POSE_MS = 5 * 60_000;
const poseEnRetard = (c: Pick<CollecteMtn, 'genre' | 'etat' | 'pose_le' | 'a_rapprocher' | 'repondu_le' | 'demande_le'>, maintenantMs: number): boolean =>
  recuAPoser(c) && maintenantMs - (Date.parse(String(c.repondu_le ?? c.demande_le ?? '')) || 0) >= RETARD_DE_POSE_MS;

/** CE QUI RETIENT UN RENDEZ-VOUS D'UNE NOUVELLE DEMANDE MTN (L07, 3 décembre
    2026). Une seconde demande débiterait la cliente deux fois :
    · `en_cours` : une demande vivante de moins de trois minutes, ou un
      règlement reçu que rien ne porte encore (`recuAPoser`), quel que soit
      son âge ;
    · `a_rapprocher` : un règlement reçu CE JOUR (de Cotonou) que la porte n'a
      pas posé (« à rapprocher ») : son argent est chez MTN, la direction le
      range d'abord (lot L13). Un écran d'avant L07, resté ouvert, ne connaît
      pas cet état et proposerait « Renvoyer la demande » : le serveur refuse.
      Une collecte que la direction a RAPPROCHÉE (`rapprochee`, vague D) ne
      retient plus rien : son argent est sur une pièce.
    · null : rien ne la retient. */
function retenueDuRdv(
  collectes: readonly Pick<CollecteMtn, 'etat' | 'demande_le' | 'rdv_id' | 'genre' | 'pose_le' | 'a_rapprocher' | 'repondu_le' | 'rapprochee'>[],
  rdvId: string, maintenantMs: number,
): 'en_cours' | 'a_rapprocher' | null {
  const siennes = collectes.filter((c) => c.rdv_id === rdvId);
  if (demandeEnCours(siennes, rdvId, maintenantMs) || siennes.some(recuAPoser)) return 'en_cours';
  const jour = jourDeCotonou(new Date(maintenantMs));
  const aRapprocher = siennes.some((c) => c.genre === 'reglement' && c.etat === 'recu' && !c.pose_le && !!c.a_rapprocher && !c.rapprochee && jourDeLaCollecte(c) === jour);
  return aRapprocher ? 'a_rapprocher' : null;
}

/** CE QUE LE SERVEUR ÉCRIT D'UNE COLLECTE RAPPROCHÉE (vague D) : la part que
    la pièce porte sous `mtn-<référence>` (`poseXof`, relue sur la pièce), le
    merci de la demande, et l'écart que la pièce n'a pas pris. */
function leRapprochement(
  c: Pick<CollecteMtn, 'montant_xof' | 'frais_ajoutes_xof' | 'pourboire_xof'>,
  poseXof: number,
  o: { par: string; le: string; pieceId: string; numero?: string },
): RapprocheeMtn {
  const pourLaPiece = montantPourLaPiece(c);
  const merci = Math.min(Math.max(0, Math.round(Number(c.pourboire_xof) || 0)), pourLaPiece);
  const pose = Math.max(0, Math.round(Number(poseXof) || 0));
  return {
    par: o.par, le: o.le, pieceId: o.pieceId, ...(o.numero ? { numero: o.numero } : {}),
    poseXof: pose, merciXof: merci, ecartXof: Math.max(0, pourLaPiece - merci - pose),
  };
}

/** CE QUE LA PIÈCE REÇOIT D'UN RÈGLEMENT MTN (Portes du paiement, lot L07,
    2 décembre 2026) : ce que MTN a encaissé MOINS les frais ajoutés pour
    elle (1,6 %), soit son reste et son merci. JAMAIS LE BRUT : la porte
    (`verse_sur_la_piece`, 0266) ferait de ces frais un trop-perçu, et chaque
    règlement MTN partirait « à rapprocher ». Une demande d'avant le
    20 novembre (sans frais ajoutés) passe entière. */
const montantPourLaPiece = (c: Pick<CollecteMtn, 'montant_xof' | 'frais_ajoutes_xof'>): number =>
  Math.max(0, Math.round(Number(c.montant_xof) || 0) - Math.max(0, Math.round(Number(c.frais_ajoutes_xof) || 0)));

const idDuVersementMtn = (reference: string): string => `${PREFIXE_DU_VERSEMENT_MTN}${String(reference).toLowerCase()}`;

/** LE VERSEMENT POSÉ SUR LA PIÈCE ET LE RENDEZ-VOUS (même identifiant), caisse « MTN Collection ». */
function versementMtn(o: { reference: string; montantXof: number; quand: Date; msisdn: string; transaction?: string | null; fraisOfferts?: boolean }): VersementLu {
  return {
    id: idDuVersementMtn(o.reference),
    date: jourDeCotonou(o.quand),
    time: heureDeCotonou(o.quand),
    amountXof: Math.round(Number(o.montantXof) || 0),
    method: CAISSE_MTN_COLLECTION,
    cashbox: CAISSE_MTN_COLLECTION,
    note: `Réglé par MTN depuis le ${numeroMasque(o.msisdn)}${o.transaction ? ` · transaction ${o.transaction}` : ''} · référence ${String(o.reference).toLowerCase()}${o.fraisOfferts ? ' · frais offerts par la Maison' : ''}`,
  };
}

/** LA TRACE DU RÈGLEMENT sur la pièce : la forme de `ReglementEnLigne`
    (le Trône en tire l'annonce, le partage du merci et le reçu WhatsApp),
    et ce que la direction lit en plus : la référence MTN, le numéro masqué. */
type TraceMtn = ReglementEnLigne & { referenceMtn: string; numeroMasque: string; caisse: string; fraisAjoutesXof?: number; fraisOfferts?: true };
/** `fraisXof` : les frais que MTN a retenus ; `fraisAjoutesXof` : les 1,6 % qu'elle a payés en plus (20 novembre 2026) ;
    `fraisOfferts` : la Maison les lui a offerts (16 décembre 2026). */
function traceMtn(o: { v: VersementLu; reference: string; transaction?: string | null; quand: Date; pourboireXof: number; fraisXof: number; msisdn: string; fraisAjoutesXof?: number; fraisOfferts?: boolean }): TraceMtn {
  const ajoutes = Math.max(0, Math.round(Number(o.fraisAjoutesXof) || 0));
  return {
    id: o.v.id, transactionId: o.transaction ? String(o.transaction) : String(o.reference).toLowerCase(), payeLe: o.quand.toISOString(),
    montantXof: o.v.amountXof, pourboireXof: Math.round(o.pourboireXof), fraisXof: Math.round(o.fraisXof), moyen: MOYEN_MTN_DIT,
    referenceMtn: String(o.reference).toLowerCase(), numeroMasque: numeroMasque(o.msisdn), caisse: CAISSE_MTN_COLLECTION,
    ...(ajoutes > 0 ? { fraisAjoutesXof: ajoutes } : {}),
    ...(o.fraisOfferts && !(ajoutes > 0) ? { fraisOfferts: true as const } : {}),
  };
}

/* ══ MTN PASSE PAR LA PORTE — Portes du paiement, lot L07, 2 décembre 2026 ══
   La fonction ne réécrit plus la pièce entière (elle la relisait, calculait
   la pièce réglée, puis la renvoyait toute) : elle pose le versement par
   `verse_sur_la_piece` (0266), la porte de la base, sous verrou, comme
   KkiaPay. La porte partage l'argent par SA règle : le reste d'abord, le
   merci qu'elle avait choisi ensuite, ce qui dépasse « à rapprocher ». Quand
   le reste a monté entre la demande et la réponse de MTN, le merci se fond
   donc dans le reste, comme pour KkiaPay (choix de la session des Portes du
   paiement : la règle de la porte, pas le merci annoncé garanti). */

/** CE QUE LA PORTE REÇOIT pour un règlement MTN reçu (`p_versement`) : la
    clé `mtn-<référence>`, ce que la pièce reçoit (SANS les 1,6 %), le merci
    qu'elle avait choisi, le reste que sa demande disait, l'instant de la
    réponse de MTN, la ligne du versement sans identifiant ni montant (la
    porte les pose), la trace, la caisse « MTN Collection » quand la pièce
    n'en dit pas. SANS REGISTRE (voie C) : ce qui dépasse le reste et le
    merci ne se pose pas (`registre_requis`), le registre MTN le garde « à
    rapprocher ». Une ligne MTN au registre `payments` viendra au lot L11. */
function versementPourLaPorte(
  c: Pick<CollecteMtn, 'reference' | 'montant_xof' | 'frais_ajoutes_xof' | 'pourboire_xof' | 'reste_xof'>,
  o: { ligne: { [k: string]: unknown }; trace: TraceMtn; quand: Date },
) {
  return {
    id: idDuVersementMtn(c.reference),
    montantXof: montantPourLaPiece(c),
    pourboireChoisiXof: Math.max(0, Math.round(Number(c.pourboire_xof) || 0)),
    resteVuXof: Math.max(0, Math.round(Number(c.reste_xof) || 0)),
    quand: o.quand.toISOString(),
    ligne: Object.fromEntries(Object.entries(o.ligne).filter(([k]) => k !== 'id' && k !== 'amountXof')),
    trace: o.trace,
    defauts: { payment: CAISSE_MTN_COLLECTION, cashbox: CAISSE_MTN_COLLECTION },
  };
}

/** CE QUE LA FONCTION FAIT DE LA RÉPONSE DE LA PORTE :
    · `pose` : le versement est sur la pièce ; les suites (le rendez-vous au
      montant posé, la caisse, les frais, `pose_le`) ;
    · `rejeu` : il y était déjà (`dejaVerse`) ; le chemin du rejeu ;
    · `a-rapprocher` : rien n'est posé (`registre_requis`, `piece_introuvable`,
      `piece_annulee`, ou tout autre refus dit par la porte) ; la raison va
      à `collectes_mtn.a_rapprocher` ;
    · `retente` : la porte n'a pas répondu (une exception : le verrou de 5 s,
      le réseau, la migration absente), ou elle n'a rien jugé (la clé de
      l'appel n'est pas celle du service : `reserve_au_serveur`) ; rien n'est
      marqué, le passage de la base retente.
    AUCUNE AUTRE ISSUE : un reçu sans `pose_le` ni `a_rapprocher` ferait
    appeler la fonction par la base toutes les deux minutes (0200). */
type IssueDeLaPorte =
  | { k: 'pose'; versementXof: number; pourboireXof: number; resteXof: number }
  | { k: 'rejeu'; versementXof: number; resteXof: number }
  | { k: 'a-rapprocher'; raison: string }
  | { k: 'retente' };
/** Les refus où la porte n'a rien jugé : ils se retentent, jamais « à rapprocher ». */
const REFUS_SANS_JUGEMENT: readonly string[] = ['reserve_au_serveur'];
function issueDeLaPorte(reponse: unknown): IssueDeLaPorte {
  if (!reponse || typeof reponse !== 'object' || Array.isArray(reponse)) return { k: 'retente' };
  const r = reponse as { ok?: unknown; dejaVerse?: unknown; versementXof?: unknown; pourboireXof?: unknown; resteXof?: unknown; raison?: unknown };
  const xof = (x: unknown): number => Math.max(0, Math.round(Number(x) || 0));
  if (r.ok !== true && r.ok !== false) return { k: 'retente' };
  if (r.ok === true && r.dejaVerse === true) return { k: 'rejeu', versementXof: xof(r.versementXof), resteXof: xof(r.resteXof) };
  if (r.ok === true && xof(r.versementXof) > 0) return { k: 'pose', versementXof: xof(r.versementXof), pourboireXof: xof(r.pourboireXof), resteXof: xof(r.resteXof) };
  const raison = String(r.raison ?? '').trim().slice(0, 60);
  if (REFUS_SANS_JUGEMENT.includes(raison)) return { k: 'retente' };
  return { k: 'a-rapprocher', raison: raison || 'rien_pose' };
}

/** LE RENDEZ-VOUS SUIT SA PIÈCE : le même versement (`rdvRegle`), puis
    l'honneur si elle avait déclaré avoir terminé et que tout est réglé
    (`honneurAuReglement`, la règle de regler-la-seance). */
function rdvApresMtn(avant: RdvLu, v: VersementLu, pieceId: string, resteApresXof: number, maintenantMs: number): RdvLu {
  const regle = rdvRegle(avant, v, pieceId);
  const honneur = honneurAuReglement({ rdv: regle as unknown as Parameters<typeof honneurAuReglement>[0]['rdv'], resteXof: resteApresXof, maintenantMs });
  return honneur ? ({ ...regle, status: 'honoré', honoreAuReglement: honneur } as RdvLu) : regle;
}

/** LES FRAIS DE MTN, EN FRAIS DE LA MAISON : une dépense par règlement,
    payée par la caisse « MTN Collection » (son solde suit celui de MTN).
    Depuis le 20 novembre 2026, `fraisXof` est la part que les frais ajoutés
    ne couvrent pas (`fraisALaChargeDeLaMaison`) : rien, le plus souvent, et
    alors aucune dépense ne s'écrit. */
function depenseDesFraisMtn(o: { reference: string; branchId: string; fraisXof: number; jour: string; qui?: string }) {
  return {
    id: `exp-mtn-${String(o.reference).toLowerCase()}`,
    branchId: o.branchId,
    label: `Frais MTN (1,2 %)${o.qui ? ` · ${o.qui}` : ''}`,
    amountXof: Math.round(o.fraisXof),
    date: o.jour,
    cashbox: CAISSE_MTN_COLLECTION,
    category: 'Frais bancaires',
    subcategory: 'Commissions Mobile Money',
    laMaisonAPaye: true,
  };
}

/** LES FRAIS MTN GARDÉS — 21 novembre 2026. « Le reste environ 0,4 % chez
    MTN doivent s'inscrire quelque part dans le Trône. Crée une rubrique »
    (Yéman ; au sélecteur : une rubrique à part, dans la caisse MTN
    Collection). Ce que les 1,6 % de la cliente laissent après les frais que
    MTN retient entre au tiroir « MTN Collection » : une entrée hors activité
    par règlement, motif « Frais MTN gardés ». Le solde du tiroir suit ainsi
    le compte MTN ; la Synthèse la lit sous le trait, à part du chiffre
    d'affaires des prestations ; le registre des encaissements la montre. */
const MOTIF_FRAIS_MTN_GARDES = 'Frais MTN gardés';
/** Ce que la Maison garde des frais ajoutés : eux moins ceux de MTN, jamais négatif. */
const fraisMtnGardes = (fraisMtnXof: number, fraisAjoutesXof: unknown): number =>
  Math.max(0, Math.max(0, Math.round(Number(fraisAjoutesXof) || 0)) - Math.max(0, Math.round(Number(fraisMtnXof) || 0)));
/** L'ENTRÉE DES FRAIS GARDÉS, une par règlement (son identifiant tient à la
    référence : un rejeu écrit la même ligne), au tiroir « MTN Collection ». */
function entreeDesFraisGardes(o: { reference: string; branchId: string; gardesXof: number; jour: string; qui?: string; ajoutePct?: number; retenuPct?: number }) {
  const dit = (x: number): string => String(x).replace('.', ',');
  return {
    id: `hors-mtn-${String(o.reference).toLowerCase()}`,
    branchId: o.branchId,
    date: o.jour,
    sens: 'entree' as const,
    motif: MOTIF_FRAIS_MTN_GARDES,
    label: `${MOTIF_FRAIS_MTN_GARDES}${o.qui ? ` · ${o.qui}` : ''}`,
    amountXof: Math.max(0, Math.round(o.gardesXof)),
    cashbox: CAISSE_MTN_COLLECTION,
    note: `Les ${dit(o.ajoutePct ?? TAUX_AJOUTE_MTN_PCT)} % payés par la cliente, moins les ${dit(o.retenuPct ?? Math.round(TAUX_DES_FRAIS_MTN * 10_000) / 100)} % retenus par MTN · référence ${String(o.reference).toLowerCase()}`,
  };
}

/** LA CAISSE « MTN Collection » de la branche, née au premier règlement. */
const caisseMtnNeuve = (branchId: string) => ({
  id: `cb-mtn-collection-${branchId}`, branchId, name: CAISSE_MTN_COLLECTION, sub: 'Règlements par MTN, compte de collecte', glyph: '◈', openingXof: 0,
});

/** CE QUE LA PAGE VOIT D'UNE DEMANDE : son état et son montant, rien d'autre.
    UN RÈGLEMENT n'est « reçu » que POSÉ sur sa pièce (`pose_le`) ; reçu par
    MTN mais rien de posé (`a_rapprocher`) : « à rapprocher » ; reçu par MTN,
    ni posé ni marqué (la porte n'a pas encore répondu, la base retente) :
    « à poser », que la page et le Trône relisent sans jamais dire « réglé »
    ni « soldée », ni proposer de renvoyer la demande (L07, 2 et 3 décembre
    2026). L'essai de 100 F ne se pose sur rien : « reçu » dès que MTN le dit.
    Une collecte « à rapprocher » que la direction a rapprochée dans la vente
    (`rapprochee`, vague D) est « reçue » : son argent est sur la pièce. */
type EtatPourLaPage = 'attente' | 'recu' | 'refuse' | 'a-rapprocher' | 'a-poser';
function statutPourLaPage(c: Pick<CollecteMtn, 'genre' | 'etat' | 'montant_xof' | 'raison' | 'pose_le' | 'a_rapprocher' | 'rapprochee'>): { etat: EtatPourLaPage; montantXof: number; raison?: string } {
  const recu: EtatPourLaPage = c.genre === 'essai' ? 'recu' : c.a_rapprocher ? (c.rapprochee ? 'recu' : 'a-rapprocher') : c.pose_le ? 'recu' : 'a-poser';
  const etat: EtatPourLaPage = c.etat === 'recu' ? recu : c.etat === 'refuse' ? 'refuse' : 'attente';
  return { etat, montantXof: Math.round(Number(c.montant_xof) || 0), ...(etat === 'refuse' ? { raison: raisonDiteALaCliente(c.raison) } : {}) };
}

const RAISONS_MTN: Record<string, string> = {
  APPROVAL_REJECTED: 'la demande a été refusée sur le téléphone',
  EXPIRED: 'la demande a expiré avant d’être validée',
  TIMEOUT: 'la demande a expiré avant d’être validée',
  NOT_ENOUGH_FUNDS: 'le solde MTN ne suffit pas',
  PAYER_LIMIT_REACHED: 'le plafond du compte MTN est atteint',
  PAYER_NOT_FOUND: 'ce numéro n’a pas de compte MTN Mobile Money',
  PAYEE_NOT_ALLOWED_TO_RECEIVE: 'MTN refuse pour l’instant les paiements vers la Maison',
  NOT_ALLOWED: 'MTN a refusé la demande',
  INVALID_CALLBACK_URL_HOST: 'MTN a refusé l’adresse de rappel de la Maison',
  INTERNAL_PROCESSING_ERROR: 'MTN a eu une erreur interne',
  SERVICE_UNAVAILABLE: 'le service MTN était indisponible',
  COULD_NOT_PERFORM_TRANSACTION: 'MTN n’a pas pu faire le paiement',
  TRANSACTION_CANCELED: 'la demande a été annulée chez MTN',
  ACCES_REFUSE: 'MTN a refusé l’accès de la Maison',
  INCONNU_CHEZ_MTN: 'MTN n’a pas reçu la demande',
};
/** La raison d'un refus, en clair ; un code inconnu se dit tel quel. */
function raisonDiteALaCliente(code?: string | null): string {
  const c = String(code ?? '').trim();
  if (!c) return 'MTN n’a pas dit pourquoi';
  return RAISONS_MTN[c.toUpperCase()] ?? `MTN dit ${c}`;
}

const ETAT_DE_LA_COLLECTE_DIT: Record<EtatDeLaCollecte, string> = {
  demande: 'Demande MTN envoyée',
  attente: 'En attente de sa validation',
  'sans-reponse': 'MTN n’a pas encore répondu',
  recu: 'Confirmé par MTN',
  refuse: 'Refusé par MTN',
};

/* ── LE COMPTOIR : un numéro, le rendez-vous du jour ─────────────────── */

/** La clé d'un numéro : ses huit derniers chiffres (le format d'avant, et
    celui d'après sans « 01 », se rejoignent). */
const cleDuNumeroMtn = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  return d.length >= 8 ? d.slice(-8) : '';
};

/** « Paulette K. » : le prénom d'usage, et l'initiale du nom. Rien de plus pour un anonyme. */
function prenomEtInitiale(fiche: { name?: unknown; prenomUsage?: unknown } | null, repli?: unknown): string {
  const prenom = prenomDUsage(fiche, repli);
  const nom = String(fiche?.name ?? repli ?? '').trim().replace(/\s+/g, ' ').replace(/ ?- ?/g, '-');
  /* L'initiale est celle du NOM : après le prénom que le nom porte (deviné),
     même quand la fiche note un autre prénom d'usage. */
  const devine = prenomDUsage({ name: nom });
  const reste = devine && nom.toLowerCase().startsWith(devine.toLowerCase()) ? nom.slice(devine.length).trim() : nom.split(' ').slice(1).join(' ');
  const initiale = (reste.match(/\p{L}/u) ?? [''])[0].toUpperCase();
  return [prenom, initiale ? `${initiale}.` : ''].filter(Boolean).join(' ');
}

/** `fraisScelles` : le verdict du sceau des frais offerts, calculé par la fonction (sans lui, pas de « frais offerts »). */
type RdvDuComptoir = { rdv: RdvLu & { numeroAPrevenir?: string }; fiche: { name?: unknown; prenomUsage?: unknown; phone?: unknown; phone2?: unknown } | null; piece: PieceLue | null; fraisScelles?: boolean };
type TrouveAuComptoir = { rdvId: string; pieceId: string | null; prenom: string; etat: 'a-regler' | 'reglee' | 'sans-piece'; resteXof: number; pourboire: boolean; fraisOfferts?: true };

/** LES RENDEZ-VOUS DU JOUR DE CE NUMÉRO : celui à prévenir, ou ceux de la
    fiche ; jamais un annulé ; dans l'ordre de l'heure ; trois au plus. */
function rdvsDuNumero(o: { msisdn: unknown; jour: string; rdvs: readonly RdvDuComptoir[] }): TrouveAuComptoir[] {
  const cle = cleDuNumeroMtn(msisdnDe(o.msisdn));
  if (!cle) return [];
  return o.rdvs
    .filter((x) => String(x.rdv.date ?? '').slice(0, 10) === o.jour && x.rdv.status !== 'annulé')
    .filter((x) => [x.rdv.numeroAPrevenir, x.fiche?.phone, x.fiche?.phone2].some((n) => cleDuNumeroMtn(n) === cle))
    .sort((a, b) => `${a.rdv.time ?? ''} ${a.rdv.id}`.localeCompare(`${b.rdv.time ?? ''} ${b.rdv.id}`))
    .slice(0, 3)
    .map((x) => {
      const reste = x.piece ? resteDeLaPiece(x.piece) : 0;
      return {
        rdvId: x.rdv.id, pieceId: x.piece?.id ?? null, prenom: prenomEtInitiale(x.fiche, x.rdv.clientName),
        etat: !x.piece ? 'sans-piece' : reste > 0 ? 'a-regler' : 'reglee',
        resteXof: Math.round(reste), pourboire: !!x.piece && !((Number(x.piece.tipXof) || 0) > 0),
        ...(fraisOffertsDuRdv(x.rdv, x.fraisScelles === true) ? { fraisOfferts: true as const } : {}),
      };
    });
}

/** CE QUE LA PAGE DU COMPTOIR REÇOIT : un rang, un prénom et une initiale,
    un état, un reste ; et, quand la Maison les offre, « frais offerts ». Ni
    identifiant, ni lignes, ni numéro. */
const pageDuComptoir = (trouves: readonly TrouveAuComptoir[]) =>
  trouves.map((t, n) => ({ n, prenom: t.prenom, etat: t.etat, resteXof: t.resteXof, pourboire: t.pourboire, ...(t.fraisOfferts && t.etat === 'a-regler' ? { fraisOfferts: true as const } : {}) }));

/* ── LE TRÔNE ────────────────────────────────────────────────────────── */

/** L'interrupteur ne s'ouvre qu'après un essai REÇU par MTN. */
const peutOuvrirLaCollecte = (collectes: readonly Pick<CollecteMtn, 'genre' | 'etat'>[]): boolean =>
  collectes.some((c) => c.genre === 'essai' && c.etat === 'recu');

/** Le jour de Cotonou d'une ligne du registre (sa réponse, sinon sa demande). */
const jourDeLaCollecte = (c: Pick<CollecteMtn, 'repondu_le' | 'demande_le'>): string => {
  const ms = Date.parse(String(c.repondu_le ?? c.demande_le ?? ''));
  return Number.isFinite(ms) ? jourDeCotonou(new Date(ms)) : '';
};

/** LES RÈGLEMENTS MTN D'UN JOUR, les plus récents d'abord, et leurs totaux
    (seul ce que MTN a confirmé compte). */
function reglementsMtnDuJour<C extends CollecteMtn>(collectes: readonly C[], jour: string): { lignes: C[]; recuXof: number; fraisXof: number; recus: number } {
  const lignes = collectes.filter((c) => c.genre === 'reglement' && jourDeLaCollecte(c) === jour)
    .sort((a, b) => String(b.repondu_le ?? b.demande_le ?? '').localeCompare(String(a.repondu_le ?? a.demande_le ?? '')));
  const recues = lignes.filter((c) => c.etat === 'recu');
  return {
    lignes,
    recuXof: recues.reduce((s, c) => s + c.montant_xof, 0),
    fraisXof: recues.reduce((s, c) => s + (Number(c.frais_xof) || fraisDeMtn(c.montant_xof)), 0),
    recus: recues.length,
  };
}

/** Une trace de pièce posée par MTN (la direction y lit la référence). */
const estUneTraceMtn = (r: unknown): r is TraceMtn =>
  !!r && typeof r === 'object' && typeof (r as { referenceMtn?: unknown }).referenceMtn === 'string';
/* ⟨/collecte-mtn⟩ */

export type {
  FicheDeMtn, EtatDeLaCollecte, GenreDeCollecte, OrigineDeCollecte, CollecteMtn, TraceMtn, RdvDuComptoir, TrouveAuComptoir,
  IssueDeLaPorte, EtatPourLaPage, FraisOffertsDeLaDemande, RapprocheeMtn,
};
export {
  RE_MSISDN_DU_BENIN, PREFIXES_MTN_DU_BENIN, msisdnDe, estUnNumeroMtn, numeroDitMtn, numeroMasque,
  nomDeMtnCollecte, soldeDeMtnCollecte, souciDuCompte, ilYaDit,
  TAUX_DES_FRAIS_MTN, TAUX_AJOUTE_MTN_PCT, fraisAjoutesMtn, TAUX_MAX_DES_FRAIS_PCT, tauxDesReglages, tauxMtnDesReglages, fraisALaChargeDeLaMaison, CAISSE_MTN_COLLECTION, MOYEN_MTN_DIT, PREFIXE_DU_VERSEMENT_MTN, MONTANT_ESSAI_MTN, MONTANT_ESSAI_MTN_MAX,
  POURBOIRE_MTN_MAX, MONTANT_MTN_MAX, DEMANDE_EN_COURS_MS, DEMANDE_EN_VOL_MS, RELECTURE_MIN_MS, MAX_TENTATIVES_MTN, RE_REFERENCE_MTN,
  ETATS_VIVANTS, estVivante, fraisDeMtn, pourboireLu, demandeDeReglement, demandeDEssai, issueDeLaDemande, issueDuStatut,
  lesFraisOfferts, MARQUE_DES_FRAIS_OFFERTS, demandeParDit, fraisOffertsDeLaCollecte, fraisOffertsDuRdv,
  aRelire, demandeEnCours, recuAPoser, RETARD_DE_POSE_MS, poseEnRetard, retenueDuRdv, leRapprochement, montantPourLaPiece, idDuVersementMtn, versementMtn, traceMtn, versementPourLaPorte, REFUS_SANS_JUGEMENT, issueDeLaPorte, rdvApresMtn,
  depenseDesFraisMtn, MOTIF_FRAIS_MTN_GARDES, fraisMtnGardes, entreeDesFraisGardes, caisseMtnNeuve, statutPourLaPage, raisonDiteALaCliente, ETAT_DE_LA_COLLECTE_DIT,
  cleDuNumeroMtn, prenomEtInitiale, rdvsDuNumero, pageDuComptoir, peutOuvrirLaCollecte, jourDeLaCollecte,
  reglementsMtnDuJour, estUneTraceMtn,
};
