/* ═══════════════════════════════════════════════════════════════════
   ETOILE-DE-L-AVENT — la page de la cliente qui a trouvé l'Étoile.

   « La Couronne de l'Avent » (décembre 2026). Le Trône choisit les clientes,
   dépose le modèle `etoile_de_l_avent` en salle d'attente ; son bouton mène
   à maisonmnd.com/etoile/?e=<jeton>. La page appelle ici, avec la clé
   publique du site (Verify JWT : non) :
     · lire      { action: 'lire', jeton }      → son appel, son cadeau, les
                  créneaux proposés, sa réponse si elle a déjà répondu ;
     · repondre  { action: 'repondre', jeton, retrait, adresse, creneau, position }
                  → la réponse relue (bloc ⟨etoile-de-l-avent⟩, recopié de
                  src/shared/etoile-de-l-avent-pur.ts), écrite sur l'Étoile.
   Un jeton faux ou inconnu ne rend rien (404 « lien »). Trente appels par
   dix minutes et par adresse. Une Étoile livrée ou annulée ne se répond
   plus. Jamais le numéro, jamais la fiche : la page ne les voit pas.
   ═══════════════════════════════════════════════════════════════════ */
import { createClient } from 'npm:@supabase/supabase-js@2';

const VERSION = 'etoile-de-l-avent 2026-12-15-a'; // 15 déc. : la lecture rend la position déjà jointe (la page la garde quand la cliente valide de nouveau)
const TABLE = 'etoiles_de_l_avent';
const SEAU = 'etoile-avent';
const APPELS_PAR_DIX_MIN = 30;

const ENTETES: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'content-type': 'application/json',
};
const rend = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: ENTETES });

/* ⟨etoile-de-l-avent⟩ */
/** Un créneau de livraison : le jour (AAAA-MM-JJ), l'heure de début et de fin (HH:MM). */
export type CreneauDeLEtoile = { jour: string; de: string; a: string };
/** La réponse d'une cliente : où (une adresse ou un repère dans Cotonou, ou
    le retrait à la Maison), quand (un des créneaux proposés), et sa position
    si elle l'a partagée. */
export type ReponseDeLEtoile = {
  retrait: boolean;
  adresse: string;
  creneau: CreneauDeLEtoile;
  position?: { lat: number; lng: number };
  le: string;
};
/** Le jeton du lien : 22 à 40 signes sûrs pour une adresse. */
export const FORME_DU_JETON_DE_L_ETOILE = /^[A-Za-z0-9_-]{22,40}$/;
/** Une adresse ou un repère : jamais plus de 240 signes. */
export const ADRESSE_AU_PLUS = 240;
const JOUR_ISO = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_HHMM = /^\d{2}:\d{2}$/;

/** Un créneau tel qu'il est écrit, ou rien : jour réel, heures lisibles, le début avant la fin. */
export function creneauLu(brut: unknown): CreneauDeLEtoile | null {
  if (!brut || typeof brut !== 'object') return null;
  const c = brut as Record<string, unknown>;
  const jour = String(c.jour ?? '');
  const de = String(c.de ?? '');
  const a = String(c.a ?? '');
  if (!JOUR_ISO.test(jour) || !HEURE_HHMM.test(de) || !HEURE_HHMM.test(a) || de >= a) return null;
  const t = Date.parse(`${jour}T12:00:00Z`);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== jour) return null;
  return { jour, de, a };
}
/** Le même créneau, écrit pareil. */
export const memeCreneau = (x: CreneauDeLEtoile, y: CreneauDeLEtoile): boolean => x.jour === y.jour && x.de === y.de && x.a === y.a;

export type RaisonDuRefus = 'adresse' | 'creneau' | 'position';
/** LA RÉPONSE D'UNE CLIENTE, RELUE. Le retrait ou une adresse d'au moins
    trois signes ; un créneau parmi ceux proposés ; une position lisible si
    elle en donne une. Le serveur ne garde que ce qui passe ici. */
export function reponseLue(brut: unknown, proposes: readonly CreneauDeLEtoile[], maintenantIso: string):
  { ok: true; reponse: ReponseDeLEtoile } | { ok: false; raison: RaisonDuRefus } {
  const b = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const retrait = b.retrait === true;
  const adresse = String(b.adresse ?? '').replace(/\s+/g, ' ').trim().slice(0, ADRESSE_AU_PLUS);
  if (!retrait && adresse.length < 3) return { ok: false, raison: 'adresse' };
  const c = creneauLu(b.creneau);
  if (!c || !proposes.some((p) => memeCreneau(p, c))) return { ok: false, raison: 'creneau' };
  let position: { lat: number; lng: number } | undefined;
  if (b.position !== undefined && b.position !== null) {
    const p = b.position as Record<string, unknown>;
    const lat = Number(p?.lat);
    const lng = Number(p?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, raison: 'position' };
    position = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  }
  return { ok: true, reponse: { retrait, adresse: retrait ? '' : adresse, creneau: c, ...(position && !retrait ? { position } : {}), le: maintenantIso } };
}
/* ⟨/etoile-de-l-avent⟩ */

type Etoile = {
  id: string; clientId?: string; appel?: string; prenom?: string; cadeau?: string; creneaux?: unknown[]; jeton?: string;
  reponse?: ReponseDeLEtoile; livreeLe?: string; annuleeLe?: string;
};

/** Ce que la page lit : jamais le numéro, jamais la fiche. */
const lecture = (e: Etoile) => ({
  ok: true, appel: String(e.appel ?? ''), prenom: String(e.prenom ?? ''), cadeau: String(e.cadeau ?? ''),
  creneaux: (Array.isArray(e.creneaux) ? e.creneaux : []).map(creneauLu).filter((c): c is CreneauDeLEtoile => !!c),
  ...(e.reponse ? { reponse: { retrait: e.reponse.retrait === true, adresse: String(e.reponse.adresse ?? ''), creneau: e.reponse.creneau, ...(e.reponse.position && e.reponse.retrait !== true ? { position: e.reponse.position } : {}) } } : {}),
  livree: !!e.livreeLe,
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES });
  if (req.method === 'GET') return rend({ fonction: 'etoile-de-l-avent', version: VERSION });
  if (req.method !== 'POST') return rend({ erreur: 'methode' }, 405);

  const corps = await req.json().catch(() => ({})) as Record<string, unknown>;
  const action = String(corps.action ?? 'lire');
  const jeton = String(corps.jeton ?? '');
  if (!FORME_DU_JETON_DE_L_ETOILE.test(jeton)) return rend({ erreur: 'lien' }, 400);

  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const urlBase = Deno.env.get('SUPABASE_URL') ?? '';
  if (!service || !urlBase) return rend({ erreur: 'indisponible' }, 503);
  const sb = createClient(urlBase, service);

  /* Le frein : trente appels par dix minutes et par adresse. */
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const depuis = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count, error: errFrein } = await sb.from('edge_rate_limits').select('*', { count: 'exact', head: true })
    .eq('bucket', SEAU).eq('ip', ip).gte('at', depuis);
  if (!errFrein && (count ?? 0) >= APPELS_PAR_DIX_MIN) return rend({ erreur: 'trop' }, 429);
  if (!errFrein) await sb.from('edge_rate_limits').insert({ bucket: SEAU, ip });

  const { data: lignes, error } = await sb.from(TABLE).select('id, data').eq('data->>jeton', jeton).limit(2);
  if (error) return rend({ erreur: 'indisponible' }, 503);
  if (!lignes || lignes.length !== 1) return rend({ erreur: 'lien' }, 404);
  const ligne = lignes[0] as { id: string; data: Etoile };
  const e = ligne.data ?? { id: ligne.id };
  if (e.annuleeLe) return rend({ erreur: 'lien' }, 404);

  if (action === 'lire') return rend(lecture(e));

  if (action === 'repondre') {
    if (e.livreeLe) return rend({ erreur: 'livree', ...lecture(e) }, 409);
    const proposes = (Array.isArray(e.creneaux) ? e.creneaux : []).map(creneauLu).filter((c): c is CreneauDeLEtoile => !!c);
    const lue = reponseLue(corps, proposes, new Date().toISOString());
    if (!lue.ok) return rend({ erreur: lue.raison }, 400);
    /* Écrit sous condition : une réponse écrite entre-temps par un autre
       onglet ne se perd pas, la dernière main l'emporte sans rien casser. */
    const suite = { ...e, reponse: lue.reponse };
    const { error: errEcrit } = await sb.from(TABLE).update({ data: suite }).eq('id', ligne.id);
    if (errEcrit) return rend({ erreur: 'indisponible' }, 503);
    console.log('[etoile-de-l-avent] réponse reçue', { id: ligne.id, retrait: lue.reponse.retrait });
    return rend(lecture(suite));
  }

  return rend({ erreur: 'action' }, 400);
});
