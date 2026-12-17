// deno-lint-ignore-file no-explicit-any

/* ══ a-ranger — À RANGER CE SOIR ═══════════════════════════════════════════
   Portes du paiement, vague D, 17 décembre 2026. Tout argent arrivé sans
   place évidente se range en un seul endroit, le soir : la carte « À ranger
   ce soir » de La journée. Cette fonction est son serveur.

   APPELÉE PAR LE TRÔNE, AVEC UNE SESSION (verify_jwt). Le rôle se lit EN
   BASE (`staff`, par l'identifiant de la session), jamais sur le poste :
     liste    — tout le personnel : les parts du registre KkiaPay
                (`aRapprocherDe`, la ligne mise à part par la relève, la
                transaction sur aucune pièce) et les règlements MTN à ranger
                (lus en service_role : seule la direction lit `collectes_mtn`,
                RLS ; JAMAIS le numéro). Rend aussi le rôle.
     poser    — tout le personnel, en équipe : `ranger` une part sur une
                pièce (`range_sur_sa_piece`, 0300, qui refuse tout ce qui
                n'est pas la pièce de SA cliente, au plus son reste) ; « pas à
                elle » avec un mot (`marque_pas_a_elle`).
     trancher — la direction seule : `ranger` sans la règle de l'équipe ;
                lever ou poser « pas à elle » ; `rendu` et `avoir` d'une part
                (`tranche_la_part`) ; `excedent` : ce que devient l'excédent
                d'une collecte MTN rapprochée (`tranche_l_excedent_mtn` :
                rendu, en avoir, ou un mot seul).

   Rien ici n'écrit l'argent : la base le fait (0300), dans une transaction,
   et consomme la part au registre en même temps. Un refus métier répond 200
   avec `ok: false` et sa raison ; le Trône la dit en mots.

   LA MAISON est celle du personnel (`staff_branches`), jamais celle que le
   corps nomme seul : la liste d'une autre maison répond 403 (m4). La
   direction sans maison nommée les voit toutes.

   ORDRE DE MISE EN LIGNE : 0300 passée AVANT (ses quatre fonctions, le
   registre gardé, la colonne `collectes_mtn.rapprochee`). Nouvelle :
   `--jwt oui`.

   Journal :
   2026-12-17-a · la première (corrigée après la contre-relecture avant toute
   mise en ligne : M1, M5, m4). */
const VERSION = '2026-12-17-a';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const PROJET = () => env('SUPABASE_URL').replace(/\/$/, '');
const SERVICE = () => env('CLE_SERVICE') || env('SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
const CLES_DE_SERVICE = () => [env('SERVICE_KEY'), env('CLE_SERVICE'), env('SUPABASE_SERVICE_ROLE_KEY')].filter(Boolean);
const DIRECTION = new Set(['souverain', 'gerant']);

/** Deux clés comparées à temps constant. */
const memeCle = (a: string, b: string): boolean => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};

/* ⟨a-ranger⟩ */
/** Une part du registre KkiaPay, telle que la carte la montre. */
type EntreeDuRegistre = {
  genre: 'part' | 'mise-a-part' | 'entiere';
  /** La transaction (payments.id). */
  registre: string;
  /** La clé de la part dans `aRapprocherDe` ; vide pour une ligne entière. */
  cle: string;
  xof: number;
  /** La raison écrite par le serveur (trop_percu, sous_paye, piece_introuvable…). */
  raison: string;
  /** Quand la part a été mise de côté, et quand l'argent est arrivé. */
  le: string;
  at: string;
  /** La transaction entière, en francs. */
  montantXof: number;
  pieceId?: string;
  numero?: string;
  clientId?: string;
  cibleVisee?: string;
  methode?: string;
  origine?: string;
  sansMaison?: boolean;
  /** « Pas à elle » : l'équipe l'a dit, la direction tranche. */
  pasAElle?: { par: string; le: string; mot: string };
};

/** Un règlement MTN à ranger. JAMAIS son numéro. */
type CollecteARanger = {
  genre: 'mtn-a-poser' | 'mtn-a-rapprocher' | 'mtn-excedent';
  reference: string;
  xof: number;
  jour: string;
  le: string;
  rdvId?: string;
  pieceId?: string;
  raison?: string;
};

/** Une part se range-t-elle de l'équipe ? Ce que l'entrée seule permet de
    dire (la pièce, le serveur la relit au geste). */
type DroitDeLEquipe = { ok: true } | { ok: false; pourquoi: 'trop_percu' | 'pas_a_elle' | 'cliente_inconnue' | 'ligne_entiere' };

/* Un paiement d'une pièce déjà réglée (séance, devis, commande) est, pour
   l'argent, un trop-perçu : rendre, laisser en avoir ou avancer sur une
   autre séance revient à la direction (contre-relecture, M1). */
const RAISONS_DE_LA_DIRECTION = new Set(['trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee']);
/** Une ligne entière se regarde dans cette fenêtre ; au-delà, la Trésorerie la garde. */
const JOURS_DE_LA_LIGNE_ENTIERE = 45;
/** Un règlement MTN reçu se pose dans la vente : la carte l'attend un quart d'heure. */
const MINUTES_AVANT_A_POSER = 15;

const texteAR = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');
const francsAR = (x: unknown): number => {
  const v = Math.round(Number(x));
  return Number.isFinite(v) && v > 0 ? v : 0;
};
const msAR = (x: unknown): number => {
  const v = Date.parse(texteAR(x));
  return Number.isFinite(v) ? v : NaN;
};
const objetAR = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null;

/** LES PARTS D'UNE LIGNE DU REGISTRE (la ligne telle que la table la garde :
    `id`, `branch_id`, `data`). Rien pour une ligne qui n'est pas un paiement
    KkiaPay réussi, ni pour une autre maison. */
function entreesDuRegistre(
  row: { id?: unknown; branch_id?: unknown; data?: unknown },
  o: { branchId: string; recoitLesSansMaison: boolean; maintenantMs: number },
): EntreeDuRegistre[] {
  const d = objetAR(row.data) ?? {};
  const registre = texteAR(row.id) || texteAR(d.id);
  if (!registre) return [];
  if ((texteAR(d.provider) || 'kkiapay') !== 'kkiapay' || (texteAR(d.status) || 'success') !== 'success') return [];
  const maison = texteAR(row.branch_id) || texteAR(d.branchId);
  const sansMaison = !maison;
  if (sansMaison ? !o.recoitLesSansMaison : maison !== o.branchId) return [];
  const pas = objetAR(d.pasAElle) ?? {};
  const commun = {
    registre,
    at: texteAR(d.at),
    montantXof: francsAR(d.amountXof),
    ...(texteAR(d.clientId) ? { clientId: texteAR(d.clientId) } : {}),
    ...(texteAR(d.cibleVisee) || texteAR(d.partnerId) ? { cibleVisee: texteAR(d.cibleVisee) || texteAR(d.partnerId) } : {}),
    ...(texteAR(d.method) ? { methode: texteAR(d.method) } : {}),
    ...(texteAR(d.origine) ? { origine: texteAR(d.origine) } : {}),
    ...(sansMaison ? { sansMaison: true } : {}),
  };
  const marque = (cle: string) => {
    const m = objetAR(pas[cle]);
    return m && texteAR(m.mot) ? { pasAElle: { par: texteAR(m.par), le: texteAR(m.le), mot: texteAR(m.mot) } } : {};
  };
  const parts = objetAR(d.aRapprocherDe);
  const out: EntreeDuRegistre[] = [];
  if (parts) {
    for (const cle of Object.keys(parts).sort()) {
      const p = objetAR(parts[cle]);
      const xof = francsAR(p?.xof);
      if (!p || xof <= 0) continue;
      out.push({
        genre: 'part', cle, xof,
        raison: texteAR(p.raison) || texteAR(d.aRapprocher) || 'trop_percu',
        le: texteAR(p.le) || texteAR(d.at),
        ...commun,
        ...(texteAR(p.pieceId) ? { pieceId: texteAR(p.pieceId) } : {}),
        ...(texteAR(p.numero) ? { numero: texteAR(p.numero) } : {}),
        ...marque(cle),
      });
    }
  }
  if (out.length) return out;
  /* Une ligne marquée « à rapprocher » sans détail (une écriture d'avant 0266). */
  const xofSansDetail = francsAR(d.aRapprocherXof);
  if (xofSansDetail > 0) {
    return [{ genre: 'entiere', cle: '', xof: xofSansDetail, raison: texteAR(d.aRapprocher) || 'trop_percu', le: texteAR(d.at), ...commun }];
  }
  /* Mise à part par la relève : entière, l'équipe ne la pose pas seule. */
  if (d.releve === 'refusee' || d.releve === 'ignoree') {
    return [{ genre: 'mise-a-part', cle: '', xof: francsAR(d.amountXof), raison: texteAR(d.releveRaison) || String(d.releve), le: texteAR(d.releveLe) || texteAR(d.at), ...commun }];
  }
  /* Sur aucune pièce : ni cible, ni pose, ni rangement, récente. */
  if (texteAR(d.partnerId) || texteAR(d.cibleVisee) || d.rangee === true || texteAR(d.poseLe)) return [];
  const ms = msAR(d.at);
  if (!Number.isFinite(ms) || o.maintenantMs - ms > JOURS_DE_LA_LIGNE_ENTIERE * 86_400_000) return [];
  return [{ genre: 'entiere', cle: '', xof: francsAR(d.amountXof), raison: 'sur_aucune_piece', le: texteAR(d.at), ...commun }];
}

/** UN RÈGLEMENT MTN À RANGER, ou rien. Reçu par MTN et rien de posé depuis
    un quart d'heure ; « à rapprocher » et pas encore rapproché ; rapproché
    avec un écart que la direction n'a pas tranché. */
function collecteARanger(
  c: {
    reference?: unknown; genre?: unknown; etat?: unknown; rdv_id?: unknown; piece_id?: unknown;
    montant_xof?: unknown; repondu_le?: unknown; demande_le?: unknown; pose_le?: unknown;
    a_rapprocher?: unknown; rapprochee?: unknown;
  },
  o: { maintenantMs: number },
): CollecteARanger | null {
  const reference = texteAR(c.reference);
  if (!reference || c.genre !== 'reglement' || c.etat !== 'recu') return null;
  const le = texteAR(c.repondu_le) || texteAR(c.demande_le);
  const ms = msAR(le);
  const jour = Number.isFinite(ms) ? new Date(ms + 3_600_000).toISOString().slice(0, 10) : '';
  const base = {
    reference, le, jour,
    ...(texteAR(c.rdv_id) ? { rdvId: texteAR(c.rdv_id) } : {}),
    ...(texteAR(c.piece_id) ? { pieceId: texteAR(c.piece_id) } : {}),
  };
  const r = objetAR(c.rapprochee);
  if (texteAR(c.a_rapprocher)) {
    if (!r) return { genre: 'mtn-a-rapprocher', xof: francsAR(c.montant_xof), raison: texteAR(c.a_rapprocher), ...base };
    const ecart = francsAR(r.ecartXof);
    if (ecart > 0 && !objetAR(r.excedent)) return { genre: 'mtn-excedent', xof: ecart, ...base, ...(texteAR(r.pieceId) ? { pieceId: texteAR(r.pieceId) } : {}) };
    return null;
  }
  if (texteAR(c.pose_le)) return null;
  if (Number.isFinite(ms) && o.maintenantMs - ms < MINUTES_AVANT_A_POSER * 60_000) return null;
  return { genre: 'mtn-a-poser', xof: francsAR(c.montant_xof), ...base };
}

/** Ce que l'entrée seule permet à l'équipe (le serveur refait tout au geste). */
function droitDeLEquipe(e: Pick<EntreeDuRegistre, 'genre' | 'raison' | 'pasAElle' | 'clientId'>): DroitDeLEquipe {
  if (e.genre !== 'part') return { ok: false, pourquoi: 'ligne_entiere' };
  if (RAISONS_DE_LA_DIRECTION.has(e.raison)) return { ok: false, pourquoi: 'trop_percu' };
  if (e.pasAElle) return { ok: false, pourquoi: 'pas_a_elle' };
  if (!e.clientId) return { ok: false, pourquoi: 'cliente_inconnue' };
  return { ok: true };
}
/* ⟨/a-ranger⟩ */

/* ── La base, par la clé de service ── */
const enTetesBase = () => ({ apikey: SERVICE(), Authorization: `Bearer ${SERVICE()}`, 'Content-Type': 'application/json' });
async function base(chemin: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; corps: any }> {
  try {
    const r = await fetch(`${PROJET()}/rest/v1/${chemin}`, { ...init, headers: { ...enTetesBase(), ...(init.headers ?? {}) } });
    const t = await r.text().catch(() => '');
    let corps: any = null;
    try { corps = t ? JSON.parse(t) : null; } catch { corps = t; }
    return { ok: r.ok, status: r.status, corps };
  } catch {
    return { ok: false, status: 0, corps: null };
  }
}
const rpc = (nom: string, args: Record<string, unknown>) => base(`rpc/${nom}`, { method: 'POST', body: JSON.stringify(args) });
const enc = encodeURIComponent;
const texte = (x: unknown, max = 200): string => (typeof x === 'string' ? x.trim().slice(0, max) : '');
const IDENTIFIANT = /^[A-Za-z0-9_.:-]{1,120}$/;
const REFERENCE_MTN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ── Qui appelle : le personnel, son rôle lu en base ── */
type Moi = { par: string; direction: boolean; maisons: string[] };
async function qui(req: Request): Promise<Moi | null> {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt || CLES_DE_SERVICE().some((cle) => memeCle(jwt, cle))) return null;
  const u = await fetch(`${PROJET()}/auth/v1/user`, { headers: { apikey: SERVICE(), Authorization: `Bearer ${jwt}` } }).catch(() => null);
  if (!u || !u.ok) return null;
  const uid = (await u.json().catch(() => null))?.id;
  if (typeof uid !== 'string' || !/^[0-9a-f-]{36}$/i.test(uid)) return null;
  const s = await base(`staff?user_id=eq.${uid}&select=role,name&limit=1`);
  const moi = Array.isArray(s.corps) ? s.corps[0] : null;
  if (!moi) return null;
  const direction = DIRECTION.has(String(moi.role));
  const b = await base(`staff_branches?user_id=eq.${uid}&select=branch_id&limit=50`);
  if (!b.ok) return null;
  const maisons = (Array.isArray(b.corps) ? b.corps : []).map((x: any) => String(x?.branch_id ?? '')).filter(Boolean);
  return { par: String(moi.name ?? '').trim().slice(0, 80) || (direction ? 'La direction' : 'L’équipe'), direction, maisons };
}
/** La maison où il travaille (m4) ; la direction sans maison nommée les a toutes. */
const yTravaille = (moi: Moi, branchId: string): boolean => moi.maisons.includes(branchId) || (moi.direction && moi.maisons.length === 0);

/* ── liste ── */
async function liste(moi: Moi, corps: any) {
  const branchId = texte(corps?.branchId, 120);
  if (!IDENTIFIANT.test(branchId)) return json({ ok: false, raison: 'mal_forme' }, 400);
  if (!yTravaille(moi, branchId)) return json({ ok: false, raison: 'autre_maison_du_personnel' }, 403);
  const recoitLesSansMaison = corps?.recoitLesSansMaison === true;
  const maintenantMs = Date.now();
  const depuis = new Date(maintenantMs - JOURS_DE_LA_LIGNE_ENTIERE * 86_400_000).toISOString();
  /* Ce qui est à part, quel que soit son âge ; puis les lignes récentes (la
     transaction sur aucune pièce). Le registre est petit : la règle trie. */
  const [aPart, recentes, mtn] = await Promise.all([
    base('payments?select=id,branch_id,data&or=(data->aRapprocherDe.not.is.null,data->>aRapprocher.not.is.null,data->>releve.not.is.null)&order=id.asc&limit=1000'),
    base(`payments?select=id,branch_id,data&data->>at=gte.${enc(depuis)}&order=id.asc&limit=1000`),
    base(`collectes_mtn?select=reference,genre,etat,rdv_id,piece_id,montant_xof,repondu_le,demande_le,pose_le,a_rapprocher,rapprochee&genre=eq.reglement&etat=eq.recu&or=(pose_le.is.null,a_rapprocher.not.is.null)&branch_id=eq.${enc(branchId)}&order=reference.asc&limit=500`),
  ]);
  if (!aPart.ok || !recentes.ok) return json({ ok: false, raison: 'registre_illisible' }, 503);
  const vues = new Set<string>();
  const registre: EntreeDuRegistre[] = [];
  for (const row of [...(aPart.corps as any[]), ...(recentes.corps as any[])]) {
    const id = String(row?.id ?? '');
    if (!id || vues.has(id)) continue;
    vues.add(id);
    registre.push(...entreesDuRegistre(row, { branchId, recoitLesSansMaison, maintenantMs }));
  }
  registre.sort((a, b) => a.at.localeCompare(b.at) || a.registre.localeCompare(b.registre) || a.cle.localeCompare(b.cle));
  const collectes: CollecteARanger[] = [];
  for (const c of Array.isArray(mtn.corps) ? mtn.corps : []) {
    const r = collecteARanger(c, { maintenantMs });
    if (r) collectes.push(r);
  }
  collectes.sort((a, b) => a.le.localeCompare(b.le) || a.reference.localeCompare(b.reference));
  return json({
    ok: true, version: VERSION, role: moi.direction ? 'direction' : 'equipe', luLe: new Date(maintenantMs).toISOString(),
    registre, collectes, ...(mtn.ok ? {} : { mtnIllisible: true }),
  });
}

/* ── poser / trancher ── */
async function range(moi: { par: string; direction: boolean }, corps: any) {
  const registre = texte(corps?.registre, 120); const cle = texte(corps?.cle, 120); const pieceId = texte(corps?.pieceId, 120);
  if (!IDENTIFIANT.test(registre) || !IDENTIFIANT.test(cle) || !IDENTIFIANT.test(pieceId)) return json({ ok: false, raison: 'mal_forme' }, 400);
  const r = await rpc('range_sur_sa_piece', { p_registre: registre, p_cle: cle, p_piece_id: pieceId, p_par: { par: moi.par, direction: moi.direction } });
  if (!r.ok || !r.corps || typeof r.corps !== 'object') {
    console.error('[a-ranger] range_sur_sa_piece', r.status);
    return json({ ok: false, raison: 'base_injoignable' }, 503);
  }
  console.log('[a-ranger] ranger', { direction: moi.direction, ok: r.corps.ok === true, raison: r.corps.raison ?? null });
  return json(r.corps);
}

async function pasAElle(moi: { par: string; direction: boolean }, corps: any) {
  const registre = texte(corps?.registre, 120); const cle = texte(corps?.cle, 120);
  if (!IDENTIFIANT.test(registre) || !IDENTIFIANT.test(cle)) return json({ ok: false, raison: 'mal_forme' }, 400);
  const mot = texte(corps?.mot, 280);
  /* Lever la marque est un geste de la direction. */
  if (!moi.direction && mot.length < 3) return json({ ok: false, raison: 'mot_trop_court' });
  const r = await rpc('marque_pas_a_elle', { p_registre: registre, p_cle: cle, p_par: { par: moi.par, direction: moi.direction }, p_mot: mot });
  if (!r.ok || !r.corps || typeof r.corps !== 'object') return json({ ok: false, raison: 'base_injoignable' }, 503);
  console.log('[a-ranger] pas-a-elle', { direction: moi.direction, ok: r.corps.ok === true, leve: !mot });
  return json(r.corps);
}

/** RENDU À LA CLIENTE, OU EN AVOIR (M5) : une part du registre, la
    direction seule. La base écrit l'argent et consomme la part d'un tenant
    (`tranche_la_part`, 0300) : rendu, l'entrée hors activité dans la caisse
    KkiaPay et la sortie de la caisse qui rend ; en avoir, un dépôt au compte
    de la cliente. */
async function trancheLaPart(moi: Moi, geste: 'rendu' | 'avoir', corps: any) {
  const registre = texte(corps?.registre, 120); const cle = texte(corps?.cle, 120);
  const branchId = texte(corps?.branchId, 120);
  if (!IDENTIFIANT.test(registre) || !IDENTIFIANT.test(cle) || !IDENTIFIANT.test(branchId)) return json({ ok: false, raison: 'mal_forme' }, 400);
  if (!yTravaille(moi, branchId)) return json({ ok: false, raison: 'autre_maison_du_personnel' }, 403);
  const mot = texte(corps?.mot, 280).replace(/\s+/g, ' ');
  const depuis = texte(corps?.depuis, 80);
  const r = await rpc('tranche_la_part', {
    p_registre: registre, p_cle: cle, p_par: { par: moi.par, direction: moi.direction },
    p_geste: { geste, mot, branchId, ...(depuis ? { depuis } : {}) },
  });
  if (!r.ok || !r.corps || typeof r.corps !== 'object') return json({ ok: false, raison: 'base_injoignable' }, 503);
  console.log('[a-ranger] part tranchee', { geste, ok: r.corps.ok === true, raison: r.corps.raison ?? null });
  return json(r.corps);
}

/** L'EXCÉDENT D'UNE COLLECTE RAPPROCHÉE (M5) : rendu, en avoir, ou un mot
    seul (rien n'est sorti de la caisse : le Trône le dit). Une fois, sous
    verrou (`tranche_l_excedent_mtn`, 0300). Un appel d'avant (un mot sans
    geste) vaut « un mot seul ». */
async function excedent(moi: Moi, corps: any) {
  const reference = texte(corps?.reference, 60).toLowerCase();
  if (!REFERENCE_MTN.test(reference)) return json({ ok: false, raison: 'mal_forme' }, 400);
  const devient = texte(corps?.devient, 20) || 'mot';
  if (devient !== 'rendu' && devient !== 'avoir' && devient !== 'mot') return json({ ok: false, raison: 'mal_forme' }, 400);
  const mot = texte(corps?.mot, 280).replace(/\s+/g, ' ');
  const depuis = texte(corps?.depuis, 80);
  const r = await rpc('tranche_l_excedent_mtn', {
    p_reference: reference, p_par: { par: moi.par, direction: moi.direction },
    p_geste: { geste: devient, mot, ...(depuis ? { depuis } : {}) },
  });
  if (!r.ok || !r.corps || typeof r.corps !== 'object') return json({ ok: false, raison: 'base_injoignable' }, 503);
  console.log('[a-ranger] excedent', { devient, ok: r.corps.ok === true, raison: r.corps.raison ?? null });
  return json(r.corps);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') return json({ ok: true, fonction: 'a-ranger', version: VERSION });
  if (req.method !== 'POST') return json({ ok: false, raison: 'methode' }, 405);
  const corps = await req.json().catch(() => null);
  const action = texte(corps?.action, 20);
  const moi = await qui(req);
  if (!moi) return json({ ok: false, raison: 'personnel_seulement' }, 401);
  if (action === 'liste') return liste(moi, corps);
  const geste = texte(corps?.geste, 20);
  if (action === 'poser') {
    /* L'équipe pose EN ÉQUIPE, même la direction qui passe par ce geste. */
    const enEquipe = { ...moi, direction: false };
    if (geste === 'ranger') return range(enEquipe, corps);
    if (geste === 'pas-a-elle') return pasAElle(enEquipe, corps);
    return json({ ok: false, raison: 'mal_forme' }, 400);
  }
  if (action === 'trancher') {
    if (!moi.direction) return json({ ok: false, raison: 'reserve_a_la_direction' }, 403);
    if (geste === 'ranger') return range(moi, corps);
    if (geste === 'pas-a-elle') return pasAElle(moi, corps);
    if (geste === 'rendu' || geste === 'avoir') return trancheLaPart(moi, geste, corps);
    if (geste === 'excedent') return excedent(moi, corps);
    return json({ ok: false, raison: 'mal_forme' }, 400);
  }
  return json({ ok: false, raison: 'action_inconnue' }, 400);
});
