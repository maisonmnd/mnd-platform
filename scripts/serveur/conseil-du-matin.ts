/* ══ LA SOURCE DE LA FONCTION « conseil-du-matin », 2 novembre 2026 ═══════
   Saphir, version simple : le Conseil du matin de la Maison intelligente
   (maquette CrtJrZzF8E6K39dbPeHwwt, le socle). Ce fichier n'est PAS déployé
   tel quel : `node scripts/conseil-du-matin-serveur.mjs` le regroupe avec les
   modules purs (`shared/conseil-du-matin-pur`, `shared/maison-intelligente-pur`,
   `shared/assistants-pur`, et depuis le 17 novembre 2026 `shared/cle-du-cron-pur`
   pour la porte) dans `supabase/functions/conseil-du-matin/index.ts`.

   QUI L'APPELLE :
     - le cron `conseil-du-matin` (0151), à 6 h UTC, 7 h à Cotonou, par
       `appelle_fonction_edge` armé de la clé service : la page s'écrit, puis
       UNE notification part à chaque souverain (le nombre de points qui
       pressent, jamais un nom) ;
     - l'écran « Les assistants », avec la session d'un souverain
       (« Écrire maintenant ») : la page se réécrit, rien ne part.
   Relancée le même jour, elle réécrit la page sans renotifier : l'heure de la
   notification (`notifieLe`) passe d'une écriture à l'autre.

   CE QU'ELLE LIT, avec la clé service : le registre (`assistants`), les cartes
   en attente, les relais d'hier, les bilans, le journal d'hier (par porte),
   les rendez-vous du jour, l'équipe, les dépenses à valider, les tâches de la
   nuit en échec (`conseil_taches_en_echec`), les compteurs de crédits et
   `mnd_settings` (assistants, livreDesCredits, conseil), la place de la base
   (`place_de_la_base`, 0263, depuis le 1er décembre 2026), la Gamme, ses
   fiches et leur journal (audit A11, le même jour) ; le lundi, les
   clientes actives à 90 jours. Toujours par pages de mille lignes. Ce qu'elle
   n'a pas pu lire, la page le dit.

   CE QU'ELLE ÉCRIT : une ligne de `conseil_du_matin` par jour de Cotonou.
   Aucun appel à Claude, aucun secret ici : SUPABASE_URL et CLE_SERVICE (ou
   SUPABASE_SERVICE_ROLE_KEY) viennent de l'environnement. */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { aCotonou } from '../../src/shared/assistants-pur';
import { CLES_DES_COMPTEURS } from '../../src/shared/maison-intelligente-pur';
import { ecrisLeConseil, type EnvoisMetaDuMatin, type FaitsDuConseil, type PageDuConseil } from '../../src/shared/conseil-du-matin-pur';
import { heuresDesRappels, rappelDeLaVeilleSeTait } from '../../src/shared/heures-des-rappels-pur';
import { clientesActives, TETES_ACTIVES_JOURS } from '../../src/shared/chiffres-du-mois-pur';
import { memeCle, noteLeRefus } from '../../src/shared/cle-du-cron-pur';
import type { PlaceDeLaBase } from '../../src/shared/place-de-la-base-pur';
import { laGammeEnRayon, type FicheEnRayon, type GammeDuMatin, type MouvementEnRayon } from '../../src/shared/la-gamme-sort-du-stock-pur';
import { ligneDuConseil, moisPrecedent, verseePourLeMois, type DimeGardee } from '../../src/shared/la-dime-pur';

declare const Deno: {
  env: { get(nom: string): string | undefined };
  serve(f: (req: Request) => Promise<Response>): void;
};

/* 2026-11-17-a : la clé du cron se compare à temps constant (memeCle, src/shared/cle-du-cron-pur) ; un refus se note au journal en longueurs seules (noteLeRefus), la réponse 403 ne change pas.
   2026-12-01-a : la place de la base (audit A2, 0263) : `place_de_la_base()` lue chaque matin ; à 400 Mo sur les 500 du plan gratuit, un point qui presse.
   2026-12-01-b : le livre des crédits (audit A8) rend à Opale son compte (`mnd_opale_compte`, plafond 25 $ par défaut) et à Perle le chantier « rendez-vous ».
   2026-12-01-c : le chiffre du lundi est celui du tableau de bord (audit A10, `clientesActives`, shared/chiffres-du-mois-pur) : ni cliente de passage, ni tête sans locks.
   2026-12-01-d : la Gamme en rayon (audit A11) : la Gamme, ses fiches et leur journal lus chaque matin ; les produits en rupture ou sous leur seuil, en une ligne qui presse.
   2026-12-15-a : un engagement du 1er à honorer (L'équilibre du dirigeant, lot 2) : la dîme du mois clos, arrêtée et pas versée, se dit sans le mot ni le chiffre (shared/la-dime-pur). */
const VERSION = '2026-12-15-a';
const ADRESSE = '/trone/#/assistants';
const ETIQUETTE = 'mnd-conseil';
/** Un appel à push-notify ne pend jamais au-delà. */
const ENVOI_MAX_MS = 8_000;
/** Mille lignes par page : le plafond de Supabase. Au-delà de vingt pages, on s'arrête. */
const PAGE = 1000;
const PAGES_AU_PLUS = 20;

// deno-lint-ignore no-explicit-any
type Base = any;
type Ligne = { id?: string; key?: string; data?: Record<string, unknown> | null; [k: string]: unknown };

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const dis = (quoi: string, plus: Record<string, unknown> = {}) => console.log(JSON.stringify({ fonction: 'conseil-du-matin', quoi, ...plus }));

/** Minuit d'un jour de Cotonou (UTC+1), en ISO UTC. */
const minuitDe = (jourISO: string): string => new Date(Date.parse(`${jourISO}T00:00:00Z`) - 60 * 60_000).toISOString();
const moinsDesJours = (jourISO: string, n: number): string => new Date(Date.parse(`${jourISO}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/** Toutes les lignes d'une requête, par pages de mille (le plafond de Supabase). */
async function parPages(requete: (de: number, a: number) => PromiseLike<{ data: Ligne[] | null; error: unknown }>): Promise<Ligne[]> {
  const tout: Ligne[] = [];
  for (let i = 0; i < PAGES_AU_PLUS; i += 1) {
    const { data, error } = await requete(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(String((error as { message?: string })?.message ?? error));
    const lot = data ?? [];
    tout.push(...lot);
    if (lot.length < PAGE) break;
  }
  return tout;
}

/* LES FICHES D'ESSAI (7 novembre 2026, src/shared/essai-pur.ts) : la page du matin
   compte les rendez-vous de la Maison, pas ceux d'une fiche d'essai ni du service
   des essais. */
const SERVICE_D_ESSAI = 'doiqyq0g0m';
const rdvDEssai = (d: Record<string, unknown> | null | undefined, essais: ReadonlySet<string>): boolean =>
  (Array.isArray(d?.serviceIds) && (d?.serviceIds as unknown[]).includes(SERVICE_D_ESSAI)) || essais.has(String(d?.clientId ?? ''));

/** Ce que Saphir lit, chaque lecture à part : une lecture manquée ne tue pas la page, elle se dit. */
async function litLesFaits(sb: Base, maintenantMs: number): Promise<FaitsDuConseil> {
  const lacunes: string[] = [];
  const essaie = async <T>(cle: string, defaut: T, f: () => Promise<T>): Promise<T> => {
    try { return await f(); } catch (e) { lacunes.push(cle); dis('lecture manquée', { cle, motif: String((e as Error)?.message ?? e).slice(0, 80) }); return defaut; }
  };
  const c = aCotonou(maintenantMs);
  const jour = c.dateISO;
  const hier = aCotonou(maintenantMs - 86_400_000).dateISO;
  const debutHier = minuitDe(hier);
  const debutJour = minuitDe(jour);
  const maintenant = new Date(maintenantMs).toISOString();

  const essais = await essaie('essais', new Set<string>(), async () => new Set((await parPages((de, a) =>
    sb.from('clients').select('id').eq('data->>essai', 'true').order('id').range(de, a))).map((l) => String(l.id))));
  const documents = await essaie('compteurs', {} as Record<string, unknown>, async () => {
    const { data, error } = await sb.from('documents').select('key, data').in('key', ['mnd_settings', ...CLES_DES_COMPTEURS]);
    if (error) throw new Error(error.message);
    return Object.fromEntries(((data ?? []) as Ligne[]).map((d) => [String(d.key), d.data ?? null]));
  });
  const reglages = (documents.mnd_settings ?? {}) as Record<string, unknown>;
  const compteurs = Object.fromEntries(CLES_DES_COMPTEURS.map((k) => [k, documents[k] ?? null]));

  const [assistants, cartes, relaisHier, relaisATraiter, bilans, gestes, rdvs, equipe, depenses, taches] = await Promise.all([
    essaie('assistants', [] as FaitsDuConseil['assistants'], async () => {
      const { data, error } = await sb.from('assistants').select('*').order('id');
      if (error) throw new Error(error.message);
      return ((data ?? []) as Ligne[]).map((a) => ({
        id: String(a.id), nom: typeof a.nom === 'string' ? a.nom : null, aUnJeton: !!a.empreinte,
        vuLe: (a.vu_le as string | null) ?? null, etat: (a.etat as FaitsDuConseil['assistants'][number]['etat']) ?? {},
        loinDepuis: (a.loin_depuis as string | null) ?? null,
      }));
    }),
    essaie('cartes', [] as FaitsDuConseil['cartes'], async () => (await parPages((de, a) =>
      sb.from('assistants_decisions').select('id, assistant, genre, cree_le, echeance, tranchee').is('tranchee', null).order('id').range(de, a)))
      .map((d) => ({ assistant: String(d.assistant), genre: String(d.genre), creeLe: String(d.cree_le), echeance: (d.echeance as string | null) ?? null, tranchee: null }))),
    essaie('relais', 0, async () => (await parPages((de, a) =>
      sb.from('assistants_relais').select('id').gte('quand', debutHier).lt('quand', debutJour).order('id').range(de, a))).length),
    essaie('relais', 0, async () => (await parPages((de, a) =>
      sb.from('assistants_relais').select('id, perime_le').is('traite_le', null).order('id').range(de, a)))
      .filter((r) => !r.perime_le || String(r.perime_le) > maintenant).length),
    essaie('bilans', [] as FaitsDuConseil['bilans'], async () => {
      const { data, error } = await sb.from('assistants_bilans').select('assistant, jour, comptes').in('jour', [hier, jour]);
      if (error) throw new Error(error.message);
      return ((data ?? []) as Ligne[]).map((b) => ({ assistant: String(b.assistant), jour: String(b.jour).slice(0, 10), comptes: (b.comptes as Record<string, unknown>) ?? {} }));
    }),
    essaie('journal', {} as Record<string, number>, async () => {
      const lignes = await parPages((de, a) =>
        sb.from('journal_gestes').select('id, data').gte('data->>quand', debutHier).lt('data->>quand', debutJour).order('id').range(de, a));
      const parPorte: Record<string, number> = {};
      for (const g of lignes) { const p = String(g.data?.porte ?? 'trone'); parPorte[p] = (parPorte[p] ?? 0) + 1; }
      return parPorte;
    }),
    essaie('rdv', [] as FaitsDuConseil['rdvDuJour'], async () => (await parPages((de, a) =>
      sb.from('appointments').select('id, data').eq('data->>date', jour).order('id').range(de, a)))
      /* Les fiches d'essai ne comptent pas (7 novembre 2026, essai-pur.ts). */
      .filter((r) => !rdvDEssai(r.data, essais))
      /* Seuls l'heure, le maître et le statut sortent d'ici : jamais le nom de la cliente. */
      .map((r) => ({ time: r.data?.time, master: r.data?.master, status: r.data?.status }))),
    essaie('equipe', {} as Record<string, string>, async () => Object.fromEntries((await parPages((de, a) =>
      sb.from('team').select('id, data').order('id').range(de, a))).map((t) => [String(t.id), String(t.data?.name ?? '')]))),
    essaie('depenses', 0, async () => (await parPages((de, a) =>
      sb.from('expenses').select('id').eq('data->validation->>etat', 'attente').order('id').range(de, a))).length),
    essaie('taches', [] as FaitsDuConseil['tachesEnEchec'], async () => {
      const { data, error } = await sb.rpc('conseil_taches_en_echec', { depuis: new Date(maintenantMs - 86_400_000).toISOString() });
      if (error) throw new Error(error.message);
      return ((data ?? []) as Ligne[]).map((t) => ({ tache: t.tache, echecs: t.echecs }));
    }),
  ]);

  /* CE QUI VA PARTIR (5 novembre 2026) : le mot d'Opale. Les rendez-vous de
     demain qui recevront le rappel de la veille ce soir (ni annulés, ni
     honorés, ni déjà confirmés par la cliente), ce qui attend en salle, ce
     qu'elle a retenu ou que la direction a arrêté depuis hier, et les modèles
     en pause. Des nombres et des noms de modèles seulement. */
  const envoisMeta = await essaie('envois', null as EnvoisMetaDuMatin | null, async () => {
    const demain = aCotonou(maintenantMs + 86_400_000).dateISO;
    const { data: cfg, error: errCfg } = await sb.from('documents').select('data').eq('key', 'mnd_auto_config').maybeSingle();
    if (errCfg) throw new Error(errCfg.message);
    const heures = heuresDesRappels((cfg?.data ?? null) as { rappelPremier?: unknown; rappelSecond?: unknown } | null);
    const deDemain = await parPages((de, a) => sb.from('appointments').select('id, data').eq('data->>date', demain).order('id').range(de, a));
    const rappelsDuSoir = deDemain.filter((r) => {
      const s = String(r.data?.status ?? '');
      return s !== 'annulé' && s !== 'honoré' && !rappelDeLaVeilleSeTait((r.data ?? {}) as { confirmeeParLaClienteLe?: unknown });
    }).length;
    const lignes = await parPages((de, a) => sb.from('envois').select('id, data').gte('data->>quand', debutHier).order('id').range(de, a));
    const enAttente = await parPages((de, a) => sb.from('envois').select('id').eq('data->>statut', 'en-attente').order('id').range(de, a));
    const retenus = lignes
      .filter((l) => String(l.data?.statut ?? '') === 'périmé' && String(l.data?.detail ?? '').startsWith('retenu par Opale'))
      .map((l) => String(l.data?.detail ?? ''));
    const arretes = lignes.filter((l) => String(l.data?.statut ?? '') === 'écarté' && !!l.data?.arretDAvance).length;
    const { data: pauses, error: errP } = await sb.from('modeles_en_pause').select('id, data').range(0, 499);
    const enPause = errP ? [] : ((pauses ?? []) as Ligne[])
      .filter((p) => p.data?.enPause === true)
      .map((p) => ({ modele: String(p.data?.modele ?? p.id ?? ''), parOpale: p.data?.parOpale === true }));
    return { rappelsDuSoir, heureDuRappel: heures.premier, enSalle: enAttente.length, retenus, arretes, enPause };
  });

  /* LA PLACE DE LA BASE (1er décembre 2026, audit A2, 0263) : un poids et
     des noms de tables, jamais une donnée ; la clé service y a droit. */
  const placeDeLaBase = await essaie('place', null as PlaceDeLaBase | null, async () => {
    const { data, error } = await sb.rpc('place_de_la_base');
    if (error) throw new Error(error.message);
    return (data ?? null) as PlaceDeLaBase | null;
  });

  /* LA GAMME EN RAYON (1er décembre 2026, audit A11) : la Gamme de chaque
     maison, ses fiches et leur journal ; la règle de la page « Régler ». Le
     nom du produit et son état, rien d'autre. */
  const gammeEnRayon = await essaie('gamme', null as GammeDuMatin[] | null, async () => {
    const produits = await parPages((de, a) => sb.from('catalog_products').select('id, branch_id, data').order('id').range(de, a));
    const fiches = await parPages((de, a) => sb.from('stock_produits').select('id, data').order('id').range(de, a));
    const mouvements = await parPages((de, a) => sb.from('stock_mouvements').select('id, data').order('id').range(de, a));
    const lues = fiches.map((l) => ({ ...(l.data ?? {}), id: String(l.id) }) as FicheEnRayon);
    const journal = mouvements.map((l) => (l.data ?? {}) as MouvementEnRayon);
    const rendu: GammeDuMatin[] = [];
    for (const maison of [...new Set(produits.map((p) => String(p.branch_id ?? '')))]) {
      const siens = produits.filter((p) => String(p.branch_id ?? '') === maison);
      const enRayon = laGammeEnRayon({
        produits: siens.map((p) => ({ id: String(p.id), stock: p.data?.stock, categoryId: p.data?.categoryId })), fiches: lues, mouvements: journal, branchId: maison,
      });
      for (const p of siens) {
        const e = enRayon.get(String(p.id));
        if (e) rendu.push({ nom: String(p.data?.name ?? ''), etat: e.etat, ...(e.horsDuStock ? { horsDuStock: true } : {}) });
      }
    }
    return rendu;
  });

  /* UN ENGAGEMENT DU 1er (15 décembre 2026, L'équilibre du dirigeant, lot 2) :
     la dîme du mois clos, arrêtée et pas encore versée. Le document est au
     souverain (0291), la page aussi (0151) ; la ligne ne dit ni le mot ni le
     chiffre (`ligneDuConseil`). */
  const engagementDuPremier = await essaie('engagement', null as string | null, async () => {
    const { data: eq, error: errEq } = await sb.from('documents').select('data').eq('key', 'mnd_equilibre_du_dirigeant').maybeSingle();
    if (errEq) throw new Error(errEq.message);
    const dimes = ((eq?.data as { dimes?: unknown } | null)?.dimes ?? []) as DimeGardee[];
    const moisCourant = jour.slice(0, 7);
    const dime = Array.isArray(dimes) ? dimes.find((d) => d && d.mois === moisPrecedent(moisCourant)) : undefined;
    if (!dime || dime.etat !== 'arretee') return null;
    const { data: plv, error: errPlv } = await sb.from('prelevements').select('id, data').gte('data->>date', `${dime.mois}-01`).limit(1000);
    if (errPlv) throw new Error(errPlv.message);
    const lignes = ((plv ?? []) as Ligne[]).map((l) => ({ ...(l.data ?? {}), id: String(l.id) }) as { id: string; branchId?: unknown });
    const branchId = String(dime.branchId ?? '');
    const verse = verseePourLeMois(branchId ? lignes : lignes.map((l) => ({ ...l, branchId: undefined })), branchId, dime.mois);
    return ligneDuConseil({ moisCourant, dime, verseXof: verse });
  });

  /* Le lundi : les clientes actives, la définition du tableau de bord (`clientesActives`,
     shared/chiffres-du-mois-pur) : les têtes venues dans les 90 derniers jours, ni de
     passage, ni sans locks. Les fiches ne se lisent que pour ces deux marques. */
  let actives90: number | null = null;
  if (c.jour === 1) {
    actives90 = await essaie('actives', null as number | null, async () => {
      const lignes = await parPages((de, a) =>
        sb.from('appointments').select('id, data').eq('data->>status', 'honoré').gt('data->>date', moinsDesJours(jour, TETES_ACTIVES_JOURS)).lte('data->>date', jour).order('id').range(de, a));
      const fiches = (await parPages((de, a) =>
        sb.from('clients').select('id, dePassage:data->dePassage, locksDefaits:data->locksDefaits, resteDeLaMaison:data->resteDeLaMaison').order('id').range(de, a)))
        .map((f) => ({ id: String(f.id), dePassage: f.dePassage === true, locksDefaits: f.locksDefaits === true, resteDeLaMaison: f.resteDeLaMaison === true }));
      const rdvs = lignes.filter((r) => !rdvDEssai(r.data, essais))
        .map((r) => ({ clientId: String(r.data?.clientId ?? ''), date: String(r.data?.date ?? ''), status: String(r.data?.status ?? '') }));
      return clientesActives(rdvs, jour, TETES_ACTIVES_JOURS, fiches);
    });
  }

  return {
    assistants, cartes, relais: { hier: relaisHier, aTraiter: relaisATraiter }, bilans, gestesHier: gestes, rdvDuJour: rdvs, equipe,
    depensesAValider: depenses, tachesEnEchec: taches, compteurs,
    reglagesAssistants: (reglages.assistants ?? null) as FaitsDuConseil['reglagesAssistants'],
    livre: (reglages.livreDesCredits ?? null) as FaitsDuConseil['livre'],
    conseil: (reglages.conseil ?? null) as FaitsDuConseil['conseil'],
    actives90,
    envoisMeta,
    placeDeLaBase,
    engagementDuPremier,
    gammeEnRayon,
    lacunes: [...new Set(lacunes)],
  };
}

/** Une notification à chaque souverain, sans nom : le nombre de points qui pressent. */
async function notifieLesSouverains(sb: Base, url: string, service: string, page: PageDuConseil): Promise<number> {
  const { data } = await sb.from('staff').select('user_id').eq('role', 'souverain');
  const ids = [...new Set(((data ?? []) as Ligne[]).map((s) => String(s.user_id ?? '')).filter(Boolean))];
  let envoyes = 0;
  for (const userId of ids) {
    try {
      const r = await fetch(`${url}/functions/v1/push-notify`, {
        method: 'POST', signal: AbortSignal.timeout(ENVOI_MAX_MS),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${service}` },
        body: JSON.stringify({ mode: 'to-staff', userId, title: page.notification.titre, body: page.notification.corps, url: ADRESSE, tag: ETIQUETTE }),
      });
      const lu = (await r.json().catch(() => ({}))) as { sent?: number };
      envoyes += Number(lu.sent ?? 0) || 0;
    } catch (e) {
      dis('notification en échec', { motif: String((e as Error)?.message ?? e).slice(0, 80) });
    }
  }
  return envoyes;
}

/** La clé présentée : l'en-tête authorization, sans son « Bearer ». */
const laCleRecue = (req: Request): string => (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();

/** La porte : la clé service (le cron), ou la session d'un souverain.
    17 novembre 2026 : la clé service se compare À TEMPS CONSTANT (memeCle),
    plus avec `===`. Ici on ne fait que reconnaître le cron : rien ne se note,
    une clé qui n'est pas la sienne passe au chemin du souverain. Le refus, s'il
    vient, se note une seule fois, au 403 (dessin de whatsapp-automate). */
async function laPorte(sb: Base, req: Request, service: string): Promise<'cron' | 'souverain' | null> {
  const cle = laCleRecue(req);
  if (!cle) return null;
  if (service && memeCle(cle, service)) return 'cron';
  const { data: lu } = await sb.auth.getUser(cle);
  const uid = lu?.user?.id;
  if (!uid) return null;
  const { data: staff } = await sb.from('staff').select('user_id, role').eq('user_id', uid).eq('role', 'souverain').maybeSingle();
  return staff ? 'souverain' : null;
}

/** Un ESSAI (2 novembre 2026) : la clé service avec le corps {"source":"essai"}
    écrit la page sans notifier, pour voir le premier Conseil sans réveiller
    la direction. Le cron envoie {"source":"cron"} : il notifie comme avant. */
async function laSourceDuCorps(req: Request): Promise<string> {
  try {
    const d = (await req.clone().json()) as { source?: unknown };
    return typeof d?.source === 'string' ? d.source : '';
  } catch {
    return '';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') return json({ ok: true, fonction: 'conseil-du-matin', version: VERSION });
  if (req.method !== 'POST') return json({ ok: false, motif: 'POST seulement', version: VERSION }, 405);
  const url = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  if (!url || !service) return json({ ok: false, motif: 'environnement', version: VERSION }, 500);
  const sb: Base = createClient(url, service);
  try {
    const porte = await laPorte(sb, req, service);
    /* Ni le cron, ni un souverain : les longueurs des deux clés vont AU JOURNAL,
       jamais dans la réponse, qui reste la même (17 novembre 2026). */
    if (!porte) noteLeRefus('conseil-du-matin', service, laCleRecue(req));
    if (!porte) return json({ ok: false, motif: 'reserve-au-cron-et-aux-souverains', version: VERSION }, 403);
    const source: 'cron' | 'souverain' | 'essai' = porte === 'cron' && (await laSourceDuCorps(req)) === 'essai' ? 'essai' : porte;

    const maintenantMs = Date.now();
    const faits = await litLesFaits(sb, maintenantMs);
    const page = ecrisLeConseil(faits, maintenantMs);

    /* Une notification par matin : relancée, la fonction garde l'heure de la première. */
    const { data: avant } = await sb.from('conseil_du_matin').select('page').eq('jour', page.jour).maybeSingle();
    let notifieLe: string | null = ((avant?.page ?? null) as PageDuConseil | null)?.notifieLe ?? null;
    let notifies = 0;
    if (source === 'cron' && !notifieLe) {
      notifies = await notifieLesSouverains(sb, url, service, page);
      notifieLe = new Date(maintenantMs).toISOString();
    }
    const ecrite: PageDuConseil = { ...page, notifieLe };
    const { error } = await sb.from('conseil_du_matin').upsert(
      { jour: page.jour, page: ecrite, version: VERSION, ecrit_le: page.ecritLe }, { onConflict: 'jour' });
    if (error) { dis('page non écrite', { motif: String(error.message ?? '').slice(0, 80) }); return json({ ok: false, motif: 'ecriture', version: VERSION }, 500); }
    dis('page écrite', { jour: page.jour, source, pressent: page.pressentEnTout, notifies, lacunes: faits.lacunes ?? [] });
    return json({ ok: true, version: VERSION, jour: page.jour, source, pressent: page.pressentEnTout, notifies, lacunes: faits.lacunes ?? [] });
  } catch (e) {
    dis('erreur', { motif: String((e as Error)?.message ?? e).slice(0, 120) });
    return json({ ok: false, motif: 'erreur', version: VERSION }, 500);
  }
});
