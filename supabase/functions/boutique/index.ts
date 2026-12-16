// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/* boutique — la caisse en ligne de la Boutique de la Maison (22 octobre 2026).
 *
 * « Construis la boutique de la Maison avec ses produits » (Yéman). Le site
 * (sans compte) et Ma Couronne (avec son compte) passent tous deux par ici :
 *
 *   commander  — relit le CATALOGUE, la date d'ouverture et les frais de
 *                livraison, refait le compte, puis écrit la commande comme
 *                celles de Ma Couronne : un devis CMD-… dans Factures.
 *                Le prix ne vient JAMAIS du navigateur.
 *   regler     — après le widget KkiaPay : redemande la vérité à KkiaPay,
 *                contrôle le montant contre la pièce ET le catalogue, inscrit
 *                la transaction au registre `payments` (référence cmd-<id>)
 *                et pose le versement sur la pièce, caisse KkiaPay. Rejouable :
 *                le Trône s'en sert aussi pour rapprocher un paiement que la
 *                fonction de rappel a gardé seul (page fermée trop tôt).
 *   prevenir   — « Me prévenir » : le numéro va dans le document privé
 *                `mnd_boutique_prevenir`, que seul le Trône lit.
 *
 *   poser-le-registre — (16 décembre 2026, les Portes du paiement, A1) la
 *                relève : toutes les cinq minutes, la base (0294) pose les
 *                paiements `cmd-…` que la page n'a pas apportés. Clé de
 *                service seule.
 *
 * Verify JWT : ÉTEINT (le site n'a pas de compte). Un jeton de cliente, s'il
 * vient, rattache la commande à sa fiche.
 * Secrets : ceux de kkiapay-verify (KKIAPAY_PUBLIC_KEY, KKIAPAY_PRIVATE_KEY,
 * KKIAPAY_SECRET_KEY, KKIAPAY_API_BASE) et SERVICE_KEY. Déjà posés sur le
 * projet : rien à ajouter.
 */

const VERSION = '2026-12-16-a';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const KKIA_BASE = Deno.env.get('KKIAPAY_API_BASE') ?? 'https://api.kkiapay.me';
const KKIA_VERIFY_PATH = '/api/v1/transactions/status';

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify({ version: VERSION, ...(obj as object) }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ── DEBUT copie de shared/boutique-pur.ts (verifie-la-boutique la compare, mot pour mot)
export type RayonId = 'quotidien' | 'soin' | 'accessoires' | 'coffrets' | 'maison' | 'mnd229' | 'kids';

export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export type FicheBoutique = {
  rayon: RayonId;
  /** Le nom montré à la cliente quand il diffère du nom du catalogue
      (« Le Quotidien » pour « T-shirt Le Quotidien »). */
  titre?: string;
  /** La ligne sous le titre : ingrédients, couleurs. */
  sous?: string;
  /** Format ou tailles : « 250 ml », « Du XS au XXL ». */
  format: string;
  /** Ce qu'on en fait, ou ce que montre le devant. */
  usage: string;
  /** Le flacon, le dos, la matière. */
  detail?: string;
  /** Fichiers sous /assets/boutique/ (jamais une adresse entière). */
  image: string;
  dos?: string;
  /** Le short assorti : son image ici, son PRODUIT à part (`shortDe`). */
  short?: string;
  /** Sur un short : l'identifiant de son t-shirt. Un short n'a pas de carte,
      il se choisit dans la fiche de son t-shirt. */
  shortDe?: string;
  tailles?: string[];
  /** « Édition d'octobre » : le mois se lit dans le nom. */
  edition?: string;
  /** Le t-shirt Nom de couronne : la commande porte le nom tapé. */
  perso?: boolean;
  /** Retiré de la vente par la Maison : visible, « Bientôt ». Absent = en vente. */
  enVente?: boolean;
  ordre: number;
};

export type ArticleLu = { id: string; name: string; priceXof: number; stock: number; boutique?: FicheBoutique };

const DECALAGE_COTONOU_MS = 60 * 60 * 1000;

export const moisDeCotonou = (maintenant: Date): number => new Date(maintenant.getTime() + DECALAGE_COTONOU_MS).getUTCMonth() + 1;

export function boutiqueOuverte(ouverture: string | undefined, maintenant: Date): boolean {
  const t = Date.parse(ouverture ?? '');
  return Number.isFinite(t) && t <= maintenant.getTime();
}

export function moisDeLEdition(edition: string | undefined): number {
  if (!edition) return 0;
  const i = MOIS.findIndex((m) => edition.includes(m));
  return i + 1;
}

export const enSaison = (mois: number, moisVu: number): boolean => !mois || moisVu === mois || moisVu === ((mois + 10) % 12) + 1;

export type EtatArticle = 'vendable' | 'bientot' | 'cache';

export function etatDeLArticle(a: ArticleLu, maintenant: Date): EtatArticle {
  const f = a.boutique;
  if (!f || f.shortDe) return 'cache';
  if (!enSaison(moisDeLEdition(f.edition), moisDeCotonou(maintenant))) return 'cache';
  if (f.enVente === false || !(a.priceXof > 0) || !(a.stock > 0)) return 'bientot';
  return 'vendable';
}

export function shortVendable(short: ArticleLu | undefined, tshirt: ArticleLu, maintenant: Date): boolean {
  if (!short?.boutique) return false;
  if (etatDeLArticle(tshirt, maintenant) === 'cache') return false;
  return short.boutique.enVente !== false && short.priceXof > 0 && short.stock > 0;
}

export type LigneDemandee = { id: string; qte: number; taille?: string; perso?: string };

export type Remise = 'retrait' | 'livraison';

export type RefusDeCommande =
  | 'fermee' | 'vide' | 'trop' | 'inconnu' | 'pas-en-vente' | 'stock' | 'taille' | 'perso' | 'adresse';

export const MAX_LIGNES = 20;

export const MAX_QTE = 10;

export function chiffreLaCommande(o: {
  lignes: LigneDemandee[];
  catalogue: ArticleLu[];
  remise: Remise;
  adresse?: string;
  fraisLivraisonXof: number;
  ouverture: string | undefined;
  maintenant: Date;
}): { ok: true; lignes: { article: ArticleLu; qte: number; taille?: string; perso?: string; unitXof: number }[]; produitsXof: number; fraisXof: number; totalXof: number } | { ok: false; refus: RefusDeCommande; id?: string } {
  if (!boutiqueOuverte(o.ouverture, o.maintenant)) return { ok: false, refus: 'fermee' };
  if (!Array.isArray(o.lignes) || o.lignes.length === 0) return { ok: false, refus: 'vide' };
  if (o.lignes.length > MAX_LIGNES) return { ok: false, refus: 'trop' };
  const parId = new Map(o.catalogue.map((a) => [a.id, a]));
  const voulu = new Map<string, number>();
  const sortie: { article: ArticleLu; qte: number; taille?: string; perso?: string; unitXof: number }[] = [];
  for (const l of o.lignes) {
    const qte = Math.floor(Number(l?.qte));
    if (!(qte >= 1 && qte <= MAX_QTE)) return { ok: false, refus: 'trop', id: l?.id };
    const a = parId.get(String(l?.id ?? ''));
    if (!a?.boutique) return { ok: false, refus: 'inconnu', id: l?.id };
    const f = a.boutique;
    const tshirt = f.shortDe ? parId.get(f.shortDe) : undefined;
    if (f.shortDe ? !tshirt || !shortVendable(a, tshirt, o.maintenant) : etatDeLArticle(a, o.maintenant) !== 'vendable') {
      return { ok: false, refus: 'pas-en-vente', id: a.id };
    }
    const tailles = f.tailles ?? [];
    const taille = String(l.taille ?? '').trim();
    if (tailles.length ? !tailles.includes(taille) : taille !== '') return { ok: false, refus: 'taille', id: a.id };
    const perso = String(l.perso ?? '').trim().slice(0, 24);
    if (f.perso && !perso) return { ok: false, refus: 'perso', id: a.id };
    voulu.set(a.id, (voulu.get(a.id) ?? 0) + qte);
    if ((voulu.get(a.id) ?? 0) > a.stock) return { ok: false, refus: 'stock', id: a.id };
    sortie.push({ article: a, qte, ...(taille ? { taille } : {}), ...(f.perso ? { perso } : {}), unitXof: Math.round(a.priceXof) });
  }
  if (o.remise === 'livraison' && !String(o.adresse ?? '').trim()) return { ok: false, refus: 'adresse' };
  const produitsXof = sortie.reduce((n, l) => n + l.unitXof * l.qte, 0);
  const fraisXof = o.remise === 'livraison' ? Math.max(0, Math.round(o.fraisLivraisonXof)) : 0;
  return { ok: true, lignes: sortie, produitsXof, fraisXof, totalXof: produitsXof + fraisXof };
}

export const libelleDeLigne = (a: ArticleLu, taille?: string, perso?: string): string =>
  [a.name, taille, perso ? `« ${perso} »` : ''].filter(Boolean).join(' · ');

export const LIBELLE_LIVRAISON = 'Livraison dans Cotonou';

export function duDeLaPiece(lignes: { produitId?: string; label?: string; qty: number; unitXof: number }[], prixDuCatalogue: (id: string) => number): number {
  let du = 0;
  for (const l of lignes) {
    const q = Math.max(0, Math.round(Number(l.qty) || 0));
    const ecrit = Math.max(0, Math.round(Number(l.unitXof) || 0));
    const cat = l.produitId ? Math.max(0, Math.round(prixDuCatalogue(l.produitId) || 0)) : 0;
    du += q * Math.max(ecrit, cat);
  }
  return du;
}

export const numeroDeCommande = (annee: number, tirage: number): string => `CMD-${annee}-${String(Math.abs(Math.floor(tirage)) % 10000).padStart(4, '0')}`;

export const PREFIXE_PAIEMENT = 'cmd-';

export const referenceDePaiement = (commandeId: string): string => `${PREFIXE_PAIEMENT}${commandeId}`;

export const cleDuNumero = (numero: string | undefined): string => String(numero ?? '').replace(/\D/g, '').slice(-8);

export const numeroValable = (numero: string | undefined): boolean => cleDuNumero(numero).length === 8;
// ── FIN copie de shared/boutique-pur.ts

/* ── La limite de débit, la même table que les demandes du site (0007) ── */
const ipOf = (req: Request): string => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
async function permis(ip: string, seau: string, plafond: number): Promise<boolean> {
  const depuis = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count, error } = await admin.from('edge_rate_limits').select('*', { count: 'exact', head: true })
    .eq('bucket', seau).eq('ip', ip).gte('at', depuis);
  if (error) return true; // table absente : ne pas bloquer une vente
  if ((count ?? 0) >= plafond) return false;
  await admin.from('edge_rate_limits').insert({ bucket: seau, ip });
  return true;
}

const document = async (key: string): Promise<any> =>
  (await admin.from('documents').select('data').eq('key', key).maybeSingle())?.data?.data ?? null;

/** Le jour de Cotonou, AAAA-MM-JJ, et l'heure HH:mm. */
const jourDeCotonou = (d = new Date()): string => new Date(d.getTime() + DECALAGE_COTONOU_MS).toISOString().slice(0, 10);
const heureDeCotonou = (d = new Date()): string => new Date(d.getTime() + DECALAGE_COTONOU_MS).toISOString().slice(11, 16);

/** Le catalogue lu pour ces identifiants, et les t-shirts de leurs shorts. */
async function catalogue(ids: string[]): Promise<ArticleLu[]> {
  const voulus = [...new Set(ids.map(String).filter(Boolean))].slice(0, 60);
  if (!voulus.length) return [];
  const { data } = await admin.from('catalog_products').select('id,data').in('id', voulus);
  const lus: ArticleLu[] = (data ?? []).map((r: any) => ({ ...(r.data ?? {}), id: r.id }));
  const parents = lus.map((a) => a.boutique?.shortDe).filter((x): x is string => !!x && !voulus.includes(x));
  if (parents.length) {
    const { data: p } = await admin.from('catalog_products').select('id,data').in('id', parents);
    for (const r of p ?? []) lus.push({ ...(r.data ?? {}), id: r.id });
  }
  return lus.map((a) => ({ ...a, priceXof: Math.round(Number(a.priceXof) || 0), stock: Math.round(Number(a.stock) || 0) }));
}

/** La cliente d'un numéro : la seule fiche de la branche dont les huit
    derniers chiffres concordent. Deux fiches ou aucune : on n'en devine pas. */
async function clienteDuNumero(branchId: string, cle: string): Promise<{ id: string; name: string } | null> {
  if (cle.length !== 8) return null;
  const trouvees: { id: string; name: string }[] = [];
  for (let de = 0; de < 20000; de += 1000) {
    const { data, error } = await admin.from('clients').select('id,data').eq('branch_id', branchId).range(de, de + 999);
    if (error || !data) break;
    for (const r of data) {
      const d = r.data ?? {};
      if (cleDuNumero(d.phone) === cle || cleDuNumero(d.phone2) === cle) trouvees.push({ id: r.id, name: String(d.name ?? '') });
    }
    if (data.length < 1000) break;
  }
  return trouvees.length === 1 ? trouvees[0] : null;
}

/** Une cliente de Ma Couronne : son jeton dit qui elle est. */
async function clienteDuJeton(req: Request): Promise<string | null> {
  const h = req.headers.get('authorization') ?? '';
  const jeton = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!jeton || jeton.split('.').length !== 3) return null;
  try {
    const { data } = await admin.auth.getUser(jeton);
    return data?.user?.id ?? null;
  } catch { return null; }
}

/** SA FICHE, pas son compte. Une fiche ADOPTÉE garde l'identifiant que le
    Trône lui a donné ; le compte n'y est noté que dans `authUserId`. Rattacher
    la commande au compte la poserait sur une fiche qui n'existe pas. */
async function ficheDuCompte(uid: string): Promise<{ id: string; name: string } | null> {
  const { data: meme } = await admin.from('clients').select('id,data').eq('id', uid).maybeSingle();
  if (meme) return { id: meme.id, name: String(meme.data?.name ?? '') };
  const { data: adoptees } = await admin.from('clients').select('id,data').eq('data->>authUserId', uid).limit(2);
  return adoptees?.length === 1 ? { id: adoptees[0].id, name: String(adoptees[0].data?.name ?? '') } : null;
}

/* ══ commander ═══════════════════════════════════════════════════════════ */
async function commander(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'boutique', 8))) return json({ error: 'trop_de_commandes' }, 429);
  const cfg = (await document('mnd_vitrine_config')) ?? {};
  const branchId = String(cfg.branchId ?? '');
  if (!branchId) return json({ error: 'maison_introuvable' }, 500);
  const reglages = (await document('mnd_settings')) ?? {};
  const lignes: LigneDemandee[] = Array.isArray(b.lignes) ? b.lignes.slice(0, MAX_LIGNES + 1) : [];
  const remise: Remise = b.remise === 'livraison' ? 'livraison' : 'retrait';
  const adresse = String(b.adresse ?? '').trim().slice(0, 300);
  const nom = String(b.nom ?? '').trim().slice(0, 80);
  const numero = String(b.numero ?? '').trim().slice(0, 30);
  const paiement = b.paiement === 'kkiapay' ? 'kkiapay' : 'maison';
  const origine = b.origine === 'couronne' ? 'couronne' : 'site';

  const clienteJeton = await clienteDuJeton(req);
  if (!clienteJeton && (!nom || !numeroValable(numero))) return json({ error: 'coordonnees' }, 400);

  const cat = await catalogue(lignes.map((l) => String(l?.id ?? '')));
  const c = chiffreLaCommande({
    lignes, catalogue: cat, remise, adresse,
    fraisLivraisonXof: Number.isFinite(Number(reglages.deliveryFeeXof)) ? Number(reglages.deliveryFeeXof) : 2000,
    ouverture: cfg.boutique?.ouverture, maintenant: new Date(),
  });
  if (!c.ok) return json({ error: c.refus, id: c.id }, c.refus === 'fermee' ? 403 : 409);

  /* La cliente : son compte, sinon son numéro, sinon personne (le Trône la
     rattachera). Le nom tapé reste sur la pièce dans tous les cas. */
  let clientId = clienteJeton ?? '';
  let clientName = nom;
  if (clienteJeton) {
    const fiche = await ficheDuCompte(clienteJeton);
    if (fiche) { clientId = fiche.id; clientName = fiche.name || nom; }
  } else {
    const trouvee = await clienteDuNumero(branchId, cleDuNumero(numero));
    if (trouvee) clientId = trouvee.id;
  }

  const id = crypto.randomUUID();
  const annee = Number(jourDeCotonou().slice(0, 4));
  let number = '';
  for (let essai = 0; essai < 5 && !number; essai++) {
    const n = numeroDeCommande(annee, crypto.getRandomValues(new Uint32Array(1))[0]);
    const { data: pris } = await admin.from('invoices').select('id').eq('data->>number', n).limit(1);
    if (!pris?.length) number = n;
  }
  if (!number) return json({ error: 'numero' }, 500);

  const pieceLignes = c.lignes.map((l) => ({
    id: crypto.randomUUID(), label: libelleDeLigne(l.article, l.taille, l.perso), qty: l.qte, unitXof: l.unitXof,
    discountPct: 0, produitId: l.article.id,
  }));
  if (c.fraisXof > 0) pieceLignes.push({ id: crypto.randomUUID(), label: LIBELLE_LIVRAISON, qty: 1, unitXof: c.fraisXof, discountPct: 0, produitId: undefined as any });
  /* La note ne dit pas « réglée » : la cliente peut fermer KkiaPay et choisir
     de régler au retrait. Ce qui est payé se lit sur les versements de la
     pièce, jamais ici. */
  const note = [
    remise === 'livraison' ? `Livraison dans Cotonou : ${adresse}` : 'Retrait à la Maison',
    numero ? `WhatsApp : ${numero}` : '',
  ].filter(Boolean).join('\n');
  const piece = {
    id, branchId, kind: 'devis', number, clientId, date: jourDeCotonou(), lines: pieceLignes,
    globalDiscountPct: 0, theme: 'Souffle', status: 'envoyée', clientName, note,
    boutique: { origine, remise, numero, ...(adresse ? { adresse } : {}), paiement, totalXof: c.totalXof, creeLe: new Date().toISOString(), etat: 'a-preparer' },
  };
  const { error } = await admin.from('invoices').insert({ id, branch_id: branchId, data: piece });
  if (error) return json({ error: 'ecriture', detail: error.message }, 500);
  return json({ ok: true, commandeId: id, numero: number, totalXof: c.totalXof, reference: referenceDePaiement(id), branchId });
}

/* ══ regler ══════════════════════════════════════════════════════════════ */
type KkiaTransaction = { status?: string; amount?: number; fees?: number; source?: string; failureMessage?: string };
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

/* ══ LES PAIEMENTS EN LIGNE SE POSENT — 16 décembre 2026 ═════════════════
   Les Portes du paiement, vague A1 (L08). Avant, un paiement plus court que
   le dû était refusé AVANT d'entrer au registre : l'argent restait chez
   KkiaPay, nulle part à la Maison ; et la pièce s'écrivait sans condition.
   Désormais, DANS CET ORDRE : KkiaPay relu ; la transaction inscrite au
   registre `payments` sous `cmd-<commande>` (refusée si elle y est sous une
   autre référence, ou déjà portée par une autre pièce) ; SEULEMENT ENSUITE
   le dû. Un paiement court, une commande déjà réglée, une commande
   disparue : tout l'argent est rangé « à rapprocher » sur sa ligne du
   registre (`range_au_registre`, 0266), rien ne se perd, la direction le
   voit aux encaissements. La pièce s'écrit sous condition (`updated_at`),
   trois essais, et son état (« payée ») se calcule sur ses versements
   RELUS. La base (0294) appelle `poser-le-registre` toutes les cinq minutes
   pour l'argent que la page n'a pas apporté. */
/** Le versement d'une transaction, sur la pièce : `kkia-<transaction>`. */
const versementDe = (transactionId: string): string => `kkia-${transactionId}`;
/** Sa page a sa chance (90 s) ; la relève attend deux minutes ; passé un jour, la ligne n'est plus à elle. */
const LA_CHANCE_DE_SA_PAGE_MS = 90_000;
const LA_RELEVE_ATTEND_MS = Math.max(2 * 60_000, LA_CHANCE_DE_SA_PAGE_MS);
const PAIEMENT_EN_VERIFICATION_MS = 24 * 60 * 60_000;
const PLAFOND_DE_LA_RELEVE = 20;
/** Trois essais, puis la main rendue : une pièce qui bouge sans cesse ne retient pas la page. */
const ESSAIS_D_ECRITURE = 3;
/** La raison d'une commande déjà réglée, au registre des encaissements (une-seule-porte-pur, RAISON_A_RAPPROCHER_DITE). */
const RAISON_COMMANDE_REGLEE = 'commande_deja_reglee';

const enFrancs = (x: unknown): number => { const v = Number(x); return Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0; };

type Ligne = { id: string; branch_id: string; data: any; updated_at?: string };
type LigneDuRegistre = { id: string; data?: Record<string, any> | null };

/** Ce que la pièce porte déjà de cette transaction, en francs. */
const porteParLaPiece = (data: Record<string, unknown> | null | undefined, transactionId: string): number =>
  ((data?.payments as { id?: unknown; amountXof?: unknown }[] | undefined) ?? [])
    .filter((v) => String(v?.id ?? '') === versementDe(transactionId)).reduce((s, v) => s + enFrancs(v.amountXof), 0);

/** DÉJÀ PORTÉE AILLEURS : par une autre pièce ou un rendez-vous (son
    versement `kkia-<transaction>`), ou tapée au comptoir comme la référence
    d'un TPE KkiaPay, sous ses deux formes (« 7757… », « rcp_7757… »). Une
    transaction déjà comptée ne se compte pas une seconde fois. Le même
    texte vit dans `devis-en-direct` (le banc verifie-les-paiements-en-ligne-se-posent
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
    dans `devis-en-direct`. */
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

/** CE QUE DEVIENT UN PAIEMENT DE LA BOUTIQUE. */
type IssueDuReglement =
  | { issue: 'posee'; numero: string; montantXof: number }
  | { issue: 'deja'; numero: string }
  | { issue: 'rangee'; raison: string; numero: string; attenduXof: number }
  | { issue: 'disputee' };

/** LE PAIEMENT POSÉ SUR SA COMMANDE — par sa page (`regler`), par le Trône
    qui rapproche, ou par la relève : le même chemin. La transaction est
    déjà au registre, sous la référence de CETTE commande. La pièce se relit
    à chaque essai et s'écrit sous condition :
      · déjà posée (son versement `kkia-<transaction>` est là) : rien ne se
        pose deux fois ;
      · commande disparue, commande déjà réglée, paiement plus court que ce
        qui reste dû : TOUT l'argent est rangé « à rapprocher », rien n'est
        écrit sur la pièce, rien ne se perd ;
      · sinon : le versement, caisse KkiaPay, à son montant ; la commande
        « payée » quand ses versements relus couvrent le dû.
    Ce qui est dû se relit sur la pièce ET le catalogue (au plus haut des
    deux), jamais dans le corps : une ligne baissée ne fait pas payer moins. */
async function regleLaCommande(commandeId: string, e: Encaissement): Promise<IssueDuReglement> {
  const cle = versementDe(e.transactionId);
  const n = (x: unknown): number => Math.round(Number(x) || 0);
  for (let essai = 0; essai < ESSAIS_D_ECRITURE; essai++) {
    const { data: lue, error } = await admin.from('invoices').select('id,branch_id,data,updated_at').eq('id', commandeId).maybeSingle();
    if (error) throw new Error(error.message);
    const row = (lue ?? null) as Ligne | null;
    const d = row?.data as any;
    const numero = String(d?.number ?? '');
    const range = async (raison: string, attenduXof = 0): Promise<IssueDuReglement> => {
      await rangeAuRegistre(e.transactionId, cle, e.montantXof, raison, { pieceId: commandeId, ...(numero ? { numero } : {}), ...(attenduXof > 0 ? { attenduXof } : {}) });
      return { issue: 'rangee', raison, numero, attenduXof };
    };
    if (!row || !d?.boutique) return await range('piece_introuvable');
    const dejaPorte = porteParLaPiece(d, e.transactionId);
    if (dejaPorte > 0) {
      await rangeAuRegistre(e.transactionId, cle, Math.max(0, e.montantXof - dejaPorte), 'trop_percu', { pieceId: commandeId });
      return { issue: 'deja', numero };
    }
    const cat = await catalogue((d.lines ?? []).map((l: any) => String(l.produitId ?? '')));
    const prix = new Map(cat.map((a) => [a.id, a.priceXof]));
    const du = duDeLaPiece(d.lines ?? [], (pid) => prix.get(pid) ?? 0);
    const verse = (d.payments ?? []).reduce((s: number, p: any) => s + n(p.amountXof), 0);
    const attendu = Math.max(0, du - verse);
    if (attendu <= 0) return await range(RAISON_COMMANDE_REGLEE);
    if (e.montantXof + 1 < attendu) return await range('sous_paye', attendu);
    const arrivee = Date.parse(e.recuLe);
    const quand = Number.isFinite(arrivee) ? new Date(arrivee) : new Date();
    const versement = { id: cle, date: jourDeCotonou(quand), amountXof: e.montantXof, method: 'KkiaPay', cashbox: 'KkiaPay', time: heureDeCotonou(quand), note: `Boutique · transaction ${e.transactionId}` };
    const payments = [...(d.payments ?? []), versement];
    /* L'état se lit sur les versements RELUS, le sien compris. */
    const solde = payments.reduce((s: number, p: any) => s + n(p.amountXof), 0) + 1 >= du;
    const neuf = {
      ...d, payments, payment: d.payment ?? 'KkiaPay', cashbox: d.cashbox ?? 'KkiaPay', time: d.time ?? versement.time,
      status: solde ? 'payée' : d.status,
      boutique: { ...d.boutique, paiement: 'kkiapay', payeLe: quand.toISOString() },
    };
    let q = admin.from('invoices').update({ data: neuf }).eq('id', commandeId);
    if (row.updated_at) q = q.eq('updated_at', row.updated_at);
    const { data: ecrites, error: majErr } = await q.select('id');
    if (majErr) throw new Error(majErr.message);
    if (!(ecrites ?? []).length) continue;
    /* Posée : l'entrée d'un refus d'avant (une seule clé par transaction) se retire. */
    await rangeAuRegistre(e.transactionId, cle, 0, 'trop_percu', { pieceId: commandeId });
    return { issue: 'posee', numero, montantXof: e.montantXof };
  }
  return { issue: 'disputee' };
}

async function regler(b: any) {
  const commandeId = String(b.commandeId ?? '').trim();
  const transactionId = String(b.transactionId ?? '').trim();
  if (!commandeId || !transactionId || transactionId.length > 100) return json({ error: 'bad_request' }, 400);
  const { data: row, error } = await admin.from('invoices').select('id,branch_id,data').eq('id', commandeId).maybeSingle();
  if (error) throw new Error(error.message);
  const d = row?.data as any;
  if (!d?.boutique) return json({ error: 'commande_introuvable' }, 404);
  if (porteParLaPiece(d, transactionId) > 0) return json({ ok: true, deja: true, numero: d.number });

  /* ① KkiaPay relu : le retour du widget ne prouve rien. */
  const tx = await transaction(transactionId);
  if ((tx.status ?? '').toUpperCase() !== 'SUCCESS') return json({ error: 'echec', detail: tx.failureMessage ?? tx.status ?? '' }, 402);

  /* ② Le registre d'abord : la transaction à SA commande, jamais déjà comptée ailleurs. */
  if (await porteeAilleurs(transactionId, commandeId)) return json({ error: 'transaction_deja_utilisee' }, 409);
  const e = await inscrisAuRegistre({ transactionId, reference: referenceDePaiement(commandeId), tx, branchId: String(row!.branch_id ?? ''), clientId: d.clientId || undefined });
  if (!e) return json({ error: 'transaction_deja_utilisee' }, 409);

  /* ③ Seulement ensuite : le dû, et la pose. L'argent est posé, ou rangé ; jamais perdu. */
  const r = await regleLaCommande(commandeId, e);
  if (r.issue === 'posee') return json({ ok: true, numero: r.numero, payeXof: r.montantXof });
  if (r.issue === 'deja') return json({ ok: true, deja: true, numero: r.numero });
  /* La pièce a bougé trois fois sous elle : l'argent est au registre, la relève le posera. */
  if (r.issue === 'disputee') return json({ error: 'ecriture' }, 409);
  if (r.raison === 'sous_paye') return json({ error: 'montant', payeXof: e.montantXof, attenduXof: r.attenduXof }, 402);
  if (r.raison === RAISON_COMMANDE_REGLEE) return json({ error: 'deja_reglee', numero: r.numero }, 409);
  return json({ error: 'commande_introuvable' }, 404);
}

/* ══ prevenir ════════════════════════════════════════════════════════════ */
async function prevenir(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'boutique-prevenir', 12))) return json({ error: 'trop' }, 429);
  const produitId = String(b.produitId ?? '').trim();
  const numero = String(b.numero ?? '').trim().slice(0, 30);
  const compte = await clienteDuJeton(req);
  const clienteJeton = compte ? ((await ficheDuCompte(compte))?.id ?? compte) : null;
  if (!produitId || (!clienteJeton && !numeroValable(numero))) return json({ error: 'coordonnees' }, 400);
  const [a] = await catalogue([produitId]);
  if (!a?.boutique) return json({ error: 'inconnu' }, 404);
  const cle = cleDuNumero(numero);
  const doc = (await document('mnd_boutique_prevenir')) ?? { liste: [] };
  const liste: any[] = Array.isArray(doc.liste) ? doc.liste : [];
  const deja = liste.some((x) => x.produitId === produitId && !x.prevenuLe && ((cle && x.cle === cle) || (clienteJeton && x.clientId === clienteJeton)));
  if (!deja) {
    liste.push({
      id: crypto.randomUUID(), produitId, numero, cle, nom: String(b.nom ?? '').trim().slice(0, 80),
      ...(clienteJeton ? { clientId: clienteJeton } : {}), le: new Date().toISOString(),
    });
    const garde = liste.slice(-3000);
    const { error } = await admin.from('documents').upsert({ key: 'mnd_boutique_prevenir', data: { ...doc, liste: garde } });
    if (error) return json({ error: 'ecriture' }, 500);
  }
  return json({ ok: true });
}

/* ══ LA RELÈVE DE LA BOUTIQUE — 16 décembre 2026 (les Portes du paiement, A1) ══
   La forme de la relève de `regler-la-seance` (0280), et celle des devis.
   Toutes les cinq minutes, la base (0294) appelle `poser-le-registre` avec
   la clé de service. La relève lit les lignes `cmd-…` du registre :
   réussies, de KkiaPay (pas du TPE), pas encore marquées, arrivées depuis
   deux minutes au moins (sa page a sa chance) et depuis moins d'un jour.
   Elle lit d'abord ce que leurs commandes portent déjà, pour TOUTES les
   lignes en lice, AVANT le plafond (vingt, les plus récentes d'abord). Elle
   pose par le même chemin que la page (`regleLaCommande`), puis marque la
   ligne (`poseLe`, `posePar: 'releve'`, et `rangee` quand l'argent est
   rangé « à rapprocher »), sous condition. Une ligne déjà couverte est
   marquée sans rien poser. Une ligne portée par une AUTRE pièce, une pièce
   qui bouge sans cesse, une porte en panne : rien n'est marqué, la ligne
   repasse. `aBlanc: true` dit ce qu'elle poserait, sans rien poser. */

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
  if (!id || !reference.startsWith(PREFIXE_PAIEMENT)) return null;
  const pieceId = reference.slice(PREFIXE_PAIEMENT.length);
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
    console.error('boutique : la marque de la releve n a pas pris', transactionId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    return false;
  }
}

async function poserLeRegistre(req: Request, b: any) {
  if (!parLeService(req)) {
    noteLeRefus('boutique', clesDuService()[0] ?? '', jetonDeLaRequete(req));
    return json({ ok: false, error: 'reserve' }, 401);
  }
  const maintenant = Date.now();
  /* Le registre d'un jour (et une heure de marge : `updated_at` suit la dernière écriture, jamais avant l'arrivée). */
  const depuis = new Date(maintenant - PAIEMENT_EN_VERIFICATION_MS - 60 * 60_000).toISOString();
  const { data: lues, error } = await admin.from('payments').select('id,data')
    .like('data->>partnerId', `${PREFIXE_PAIEMENT}%`).gte('updated_at', depuis).order('updated_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  const enLice = ((lues ?? []) as LigneDuRegistre[]).map((l) => laLigneDeLaReleve(l, maintenant)).filter((l): l is LigneDeLaReleve => l !== null);
  /* Ce que les commandes portent déjà, lu pour TOUTES les lignes en lice, AVANT le plafond. */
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
        console.error('boutique : la releve laisse une transaction portee ailleurs', l.transactionId.slice(0, 8));
        ignorees += 1;
        continue;
      }
      const r = await regleLaCommande(l.pieceId, l);
      if (r.issue === 'disputee') { erreurs += 1; continue; }
      const rangee = r.issue === 'rangee';
      if (!(await marqueSansTomber(l.transactionId, le, rangee))) { erreurs += 1; continue; }
      if (rangee) rangees += 1;
      else posees += 1;
    } catch (e) {
      erreurs += 1;
      console.error('boutique : la releve n a pas pose', l.transactionId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    }
  }

  /* LES LIGNES DÉJÀ COUVERTES, marquées sans rien poser : posées par leur page ou le Trône, ou rangées « à rapprocher ». */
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
      ok: true,
      secrets: {
        public: !!Deno.env.get('KKIAPAY_PUBLIC_KEY'), private: !!Deno.env.get('KKIAPAY_PRIVATE_KEY'),
        secret: !!Deno.env.get('KKIAPAY_SECRET_KEY'), service: !!SERVICE_KEY,
      },
    });
  }
  try {
    const b = await req.json().catch(() => ({}));
    if (b.action === 'commander') return await commander(req, b);
    if (b.action === 'regler') return await regler(b);
    if (b.action === 'prevenir') return await prevenir(req, b);
    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);
    return json({ error: 'action' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
