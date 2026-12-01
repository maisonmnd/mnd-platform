// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/* ══ kkiapay-tpe — LA RÉFÉRENCE DU TPE, VÉRIFIÉE — 22 novembre 2026 ══════
   « Il faut un meilleur moyen pour valider un paiement sur la TPE de KkiaPay.
   On ne peut pas saisir un numéro de ticket et 4 derniers chiffres » puis
   « les deux voies » (Yéman).

   Au comptoir, la cliente pose sa carte sur le TPE KkiaPay. L'encaissement
   du Trône tape la référence de la transaction ; cette fonction la DEMANDE À
   KKIAPAY (statut, montant pour la Maison, frais) et l'inscrit au registre
   `payments`, sans cible, comme `kkiapay-webhook` le fait quand KkiaPay
   l'appelle. Rien d'autre n'est écrit : la pièce et son versement restent
   au Trône, qui garde la référence dans la trace du versement.

   LA PORTE : la session du personnel (`is_staff`, la session de la personne
   connectée), jamais la cliente. Le corps ne fait foi de rien : le montant
   vient de KkiaPay.

   UNE RÉFÉRENCE DÉJÀ INSCRITE AVEC UNE CIBLE (un acompte en ligne, une carte
   cadeau…) ne se rend pas comme un paiement du TPE : elle est déjà comptée
   ailleurs (`deja-en-ligne`).

   Secrets (déjà posés pour kkiapay-verify) : KKIAPAY_PUBLIC_KEY,
   KKIAPAY_PRIVATE_KEY, KKIAPAY_SECRET_KEY, KKIAPAY_API_BASE (bac à sable),
   SUPABASE_URL, SUPABASE_ANON_KEY, CLE_SERVICE (ou SERVICE_KEY).

   Déploiement : `node scripts/mise-en-ligne.mjs fonction kkiapay-tpe
   --commit <sha> --jwt oui`. Vérifier : GET rend sa version. */

/* LA VERSION DIT LE CODE SERVI — 24 novembre 2026. Figée à 2026-11-22-a, elle
   n'aurait pas prouvé que le correctif de la référence était en ligne : c'est
   le piège payé sur egler-la-seance. Elle suit chaque changement. */
const VERSION = '2026-12-01-b · un paiement en ligne (plus court que son dû, cibleVisee, à rapprocher), cherché sous toutes les formes de sa référence, ne se range pas comme un paiement du TPE';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'content-type': 'application/json' } });

const KKIA_BASE = Deno.env.get('KKIAPAY_API_BASE') ?? 'https://api.kkiapay.me';
const KKIA_VERIFY_PATH = '/api/v1/transactions/status';

type KkiaTransaction = { status?: string; amount?: number; fees?: number; source?: string; failureMessage?: string };

/** KkiaPay, par la même route que kkiapay-verify et kkiapay-webhook. Rend
    null quand KkiaPay ne connaît pas la référence (4xx), lance quand il ne
    répond pas (réseau, 5xx). */
async function demandeAKkiapay(transactionId: string): Promise<KkiaTransaction | null> {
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
  if (res.status >= 400 && res.status < 500) return null;
  if (!res.ok) throw new Error(`upstream_${res.status}`);
  return (await res.json()) as KkiaTransaction;
}

const refPropre = (s: unknown): string => String(s ?? '').replace(/\s+/g, '').trim();
const refPlausible = (s: string): boolean => /^[A-Za-z0-9_-]{6,64}$/.test(s);

/** LES IDENTIFIANTS QU'ON ESSAIE POUR UNE MÊME TRANSACTION — 24 novembre 2026.
    Le reçu du TPE porte DEUX numéros : « Référence 7757889838121264 » et
    « N° Reçu rcp_7757889838121264 ». La cliente tape celui qu'elle lit ; la
    route de statut de KkiaPay peut ne connaître que l'autre. On essaie donc
    les deux, dans l'ordre, et on dit lequel a répondu (le montant, lui, vient
    toujours de KkiaPay). */
function lesIdentifiantsPossibles(ref: string): string[] {
  const vus = [ref];
  if (/^rcp_/i.test(ref)) vus.push(ref.replace(/^rcp_/i, ''));
  else vus.push(`rcp_${ref}`);
  return [...new Set(vus.filter((x) => x.length >= 6))];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const ANON = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
  const SERVICE = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();

  /* Le contrôle de santé : la version et ce qui est posé, en longueurs seules. */
  if (req.method === 'GET') {
    return json({
      fonction: 'kkiapay-tpe', version: VERSION,
      /* LA BASE INTERROGÉE, dite sans secret — 24 novembre 2026 : c'est la
         première chose à regarder si une référence reste inconnue (une base
         de bac à sable ne connaît aucun paiement réel). */
      base: KKIA_BASE,
      secrets: {
        KKIAPAY_PUBLIC_KEY: (Deno.env.get('KKIAPAY_PUBLIC_KEY') ?? '').length,
        KKIAPAY_PRIVATE_KEY: (Deno.env.get('KKIAPAY_PRIVATE_KEY') ?? '').length,
        KKIAPAY_SECRET_KEY: (Deno.env.get('KKIAPAY_SECRET_KEY') ?? '').length,
        CLE_SERVICE: SERVICE.length,
      },
    });
  }
  if (req.method !== 'POST') return json({ ok: false, raison: 'mal-formee', version: VERSION }, 405);

  /* LA PORTE : le personnel connecté. */
  const jeton = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!jeton || !SUPABASE_URL || !ANON) return json({ ok: false, raison: 'refusee', version: VERSION }, 403);
  const commeAppelant = createClient(SUPABASE_URL, ANON, { global: { headers: { authorization: `Bearer ${jeton}` } }, auth: { persistSession: false } });
  const { data: estPersonnel, error: errStaff } = await commeAppelant.rpc('is_staff');
  if (errStaff || estPersonnel !== true) return json({ ok: false, raison: 'refusee', version: VERSION }, 403);

  let corps: any = {};
  try { corps = await req.json(); } catch { /* corps illisible */ }
  const ref = refPropre(corps?.reference);
  const branchId = String(corps?.branchId ?? '').trim();
  if (!refPlausible(ref)) return json({ ok: false, raison: 'mal-formee', version: VERSION }, 400);

  let tx: KkiaTransaction | null = null;
  let idQuiRepond = ref;
  try {
    /* LA RÉFÉRENCE, PUIS LE N° DE REÇU (24 novembre 2026) : le reçu du TPE
       porte les deux, et la route de statut peut ne connaître que l'autre.
       Le premier qui répond gagne ; le montant vient toujours de KkiaPay. */
    for (const essai of lesIdentifiantsPossibles(ref)) {
      tx = await demandeAKkiapay(essai);
      if (tx) { idQuiRepond = essai; break; }
    }
  } catch (e) {
    console.error('kkiapay-tpe : KkiaPay ne répond pas', e instanceof Error ? e.message : String(e));
    return json({ ok: false, raison: 'injoignable', version: VERSION });
  }
  if (!tx) return json({ ok: false, raison: 'introuvable', version: VERSION });
  const statut = String(tx.status ?? '').toUpperCase();
  if (statut !== 'SUCCESS') return json({ ok: false, raison: 'pas-reussie', statut, version: VERSION });

  const montantXof = Math.round(Number(tx.amount ?? 0));
  const fraisXof = Math.max(0, Math.round(Number(tx.fees ?? 0)));
  const source = tx.source ? String(tx.source) : undefined;

  /* LE REGISTRE : la transaction entre une fois (sa clé est sa référence). Déjà
     là avec une cible : un paiement en ligne, compté ailleurs. */
  if (SERVICE) {
    const admin = createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false } });
    /* LA TRANSACTION SOUS TOUTES SES FORMES (seconde relecture A6) : la
       référence tapée, l'autre forme (« rcp_… » ou sans), et l'identifiant
       sous lequel KkiaPay l'a reconnue. Le filet de KkiaPay l'inscrit sous
       SON identifiant : chercher la seule forme tapée la manquait. */
    const formes = [...new Set([...lesIdentifiantsPossibles(ref), idQuiRepond])];
    const { data: dejaLues } = await admin.from('payments').select('id,data').in('id', formes).limit(4);
    const lues = (dejaLues ?? []) as { id: string; data: any }[];
    /* UN PAIEMENT EN LIGNE PLUS COURT QUE SON DÛ (1er décembre 2026, A6) :
       `kkiapay-webhook` l'inscrit sans `partnerId`, sa cible gardée à part
       (`cibleVisee`), « à rapprocher ». Ce n'est pas un paiement du TPE : le
       ranger sur une pièce le compterait deux fois. Comme `recuDuRegistre`. */
    if (lues.some((deja) => String(deja.data?.partnerId ?? '').trim() || String(deja.data?.cibleVisee ?? '').trim() || String(deja.data?.aRapprocher ?? '').trim())) {
      return json({ ok: false, raison: 'deja-en-ligne', version: VERSION });
    }
    /* Déjà au registre sous une autre forme : elle n'y entre pas une seconde fois. */
    if (lues.length === 0) {
      const { error } = await admin.from('payments').insert({
        id: ref,
        branch_id: branchId || null,
        data: {
          id: ref, branchId: branchId || undefined, provider: 'kkiapay', origine: 'tpe', amountXof: montantXof, feesXof: fraisXof,
          method: source, partnerId: '', status: 'success', at: new Date().toISOString(), inscritPar: 'kkiapay-tpe',
        },
      });
      if (error && error.code !== '23505') console.error('kkiapay-tpe : registre', error.message);
    }
  }

  /* ef reste CE QUE LA MAISON GARDE : la référence du reçu, telle que la
     caissière l'a tapée (c'est elle qui se pointe le soir). epondSous dit
     sous quel identifiant KkiaPay a reconnu la transaction, quand ce n'est
     pas celui-là. */
  return json({ ok: true, ref, ...(idQuiRepond !== ref ? { repondSous: idQuiRepond } : {}), montantXof, fraisXof, ...(source ? { source } : {}), version: VERSION });
});
