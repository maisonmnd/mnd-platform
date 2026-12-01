// Supabase Edge Function — push-notify
// Deux modes :
//   • immédiat : POST { clientId, title, body, url }  → notif à la cliente (elle-même).
//   • rappels  : POST { mode: 'reminders' } + header x-cron-secret → balaye les RDV à venir.
// Déployez via le dashboard (Edge Functions → New function → coller ce code),
// puis définissez les secrets : VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT, CRON_SECRET.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC')!;
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE')!;
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@maison-mnd.bj';
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';
// Fuseau de la maison (Bénin = +01:00) pour caler les rappels sur l'heure locale.
const TZ_OFFSET = Deno.env.get('TZ_OFFSET') ?? '+01:00';
/* Le fuseau nommé, pour dire une date à la cliente comme le reste de la Maison. */
const TZ = 'Africa/Porto-Novo';

/** La version de ce fichier, rendue par les balayages : dire ce qui tourne
    vraiment évite de chercher une panne dans un fichier qui n'est pas celui
    qu'on croit déployé. 10 octobre 2026 (revue de nuit) : le rappel dit la
    date en clair avec l'année ; le rappel de 21 h ne compte plus les caisses
    hors bilan et voit les mouvements hors activité. 14 octobre 2026 : le
    passage de 8 h du secrétariat administratif (J-7 et la veille).
    31 octobre 2026 : le mode `to-staff` (un seul membre du personnel, le
    porteur d'un assistant) et le chien de garde des assistants reliés, au
    cron du personnel. 2 novembre 2026 : le chien de garde suit la veille
    des réglages (rythme du soir, grâce du matin). 17 novembre 2026 : le
    dépôt d'une consultation est gardé par le serveur (son identifiant, ce
    qu'elle a dit seulement, une insertion) ; la clé service comparée à
    temps constant (⟨cle-du-cron⟩), posée en 2026-11-18-a par la porte de
    la clé : les deux ensemble, en 2026-11-18-b. 1er décembre 2026 (la
    prochaine action) : le dépôt d'une consultation garde son offre, l'une
    des six (`offre`, sinon aucune), et sa page d'origine, un chemin du
    site seulement (`pageDOrigine`), en 2026-12-01-s. */
const VERSION = '2026-12-01-s';

/* LA DATE ET L'HEURE TELLES QU'ON LES DIT — 10 octobre 2026 (revue de nuit).
   Le rappel disait « Rendez-vous le 2026-10-11 à 09:00 », puis un tiret
   long et « la maison » : une date de machine, le tiret que la Maison
   n'écrit plus, et son nom en minuscule.
   Recopiées à l'identique de confirmation-rdv (une fonction Edge n'importe
   rien) ; le harnais `verifie-revue-serveur-site` tient les deux copies. */
const heureLisible = (hhmm: string | undefined): string => {
  if (!/^\d{1,2}:\d{2}$/.test(hhmm ?? '')) return hhmm ?? '';
  const [h, m] = (hhmm as string).split(':');
  const minutes = Number(m);
  return Number.isFinite(minutes) && minutes > 0
    ? `${Number(h)} h ${String(minutes).padStart(2, '0')}`
    : `${Number(h)} h`;
};

const jourEnClair = (iso: string): string => {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ,
    });
  } catch { return iso; }
};

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
const admin = createClient(SUPABASE_URL, SERVICE_KEY);

/* TOUTE LA TABLE, PAGE PAR PAGE — 1er octobre 2026. Supabase plafonne chaque
   réponse à mille lignes. Depuis le millième rendez-vous, un `select` nu ne
   lisait plus qu'une tranche de la table : les rappels des rendez-vous restés
   hors de la tranche ne partaient pas, sans un mot. On lit donc à la suite de
   la dernière ligne lue (`id` croissant), jusqu'à la première page incomplète.
   Une erreur en route arrête la lecture et rend ce qui a été lu : un rappel
   de moins vaut mieux qu'aucun rappel. */
// deno-lint-ignore no-explicit-any
async function toutes(table: string, colonnes: string): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const tout: any[] = [];
  let apres: string | null = null;
  for (let tour = 0; tour < 2000; tour += 1) {
    let q = admin.from(table).select(colonnes).order('id', { ascending: true }).limit(1000);
    if (apres !== null) q = q.gt('id', apres);
    const { data, error } = await q;
    if (error || !data) break;
    tout.push(...data);
    if (data.length < 1000) break;
    // deno-lint-ignore no-explicit-any
    apres = (data[data.length - 1] as any).id as string;
  }
  return tout;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/* ---- Limite de débit du tunnel public — UNE limite, partagée ----
   Couvre les deux portes ouvertes sans authentification : l'alerte du personnel
   (mode 'staff') et le dépôt d'une consultation (mode 'tunnel-submit').
   Compteur par IP sur fenêtre glissante, journalisé dans `edge_rate_limits`
   (migration 0007). Si la table n'existe pas encore, on laisse passer plutôt
   que de casser le tunnel — la limite s'active dès la migration jouée. */
/** Les six offres de la Maison (1er décembre 2026), les clés que le Trône range. */
export const OFFRES_DE_LA_MAISON: readonly string[] = ['creer', 'reparer', 'entretenir', 'soins', 'couleur', 'kids'];

const RATE_BUCKET = 'tunnel';
const RATE_MAX = 6;          // 6 appels…
const RATE_WINDOW_MIN = 10;  // …par 10 minutes et par IP

const ipOf = (req: Request): string =>
  (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';

async function allowRate(ip: string): Promise<boolean> {
  const since = new Date(Date.now() - RATE_WINDOW_MIN * 60_000).toISOString();
  const { count, error } = await admin
    .from('edge_rate_limits')
    .select('*', { count: 'exact', head: true })
    .eq('bucket', RATE_BUCKET).eq('ip', ip).gte('at', since);
  if (error) return true; // table absente (migration pas encore jouée) — ne pas bloquer
  if ((count ?? 0) >= RATE_MAX) return false;
  await admin.from('edge_rate_limits').insert({ bucket: RATE_BUCKET, ip });
  // Ménage : on ne garde qu'un jour d'historique.
  await admin.from('edge_rate_limits').delete().lt('at', new Date(Date.now() - 86_400_000).toISOString());
  return true;
}

type Payload = { title: string; body: string; url?: string; tag?: string };

async function sendToClient(clientId: string, payload: Payload): Promise<number> {
  const { data: subs } = await admin.from('push_subscriptions').select('endpoint,p256dh,auth').eq('client_id', clientId);
  if (!subs || subs.length === 0) return 0;
  let n = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ url: '/couronne/', ...payload }),
      );
      n++;
    } catch (e) {
      const code = (e as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }
  return n;
}

async function sendToStaff(payload: Payload): Promise<number> {
  // Abonnements du personnel : client_id figurant dans la table staff.
  const { data: staff } = await admin.from('staff').select('user_id');
  const ids = (staff ?? []).map((s: { user_id: string }) => s.user_id);
  if (ids.length === 0) return 0;
  const { data: subs } = await admin
    .from('push_subscriptions')
    .select('endpoint,p256dh,auth,client_id')
    .in('client_id', ids);
  if (!subs || subs.length === 0) return 0;
  let n = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ url: '/trone/', ...payload }),
      );
      n++;
    } catch (e) {
      const code = (e as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }
  return n;
}

/* LA DIRECTION SEULE — 3 octobre 2026. Le rappel des tiroirs restés ouverts
   ne regarde que ceux qui valident les caisses (souverain), pas toute
   l'équipe à 21 h. */
async function sendToDirection(payload: Payload): Promise<number> {
  const { data: staff } = await admin.from('staff').select('user_id,role').eq('role', 'souverain');
  const ids = (staff ?? []).map((s: { user_id: string }) => s.user_id);
  if (ids.length === 0) return 0;
  const { data: subs } = await admin.from('push_subscriptions').select('endpoint,p256dh,auth,client_id').in('client_id', ids);
  if (!subs || subs.length === 0) return 0;
  let n = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ url: '/trone/', ...payload }),
      );
      n++;
    } catch (e) {
      const code = (e as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }
  return n;
}

async function broadcastToClients(payload: Payload): Promise<number> {
  // Toute personne ayant une FICHE CLIENTE (inclut un souverain qui utilise aussi
  // Ma Couronne). On ne diffuse pas aux abonnements purement personnel (sans fiche).
  const clientRows = await toutes('clients', 'id');
  const clientIds = new Set((clientRows ?? []).map((c: { id: string }) => c.id));
  const { data: subs } = await admin.from('push_subscriptions').select('endpoint,p256dh,auth,client_id');
  if (!subs || subs.length === 0) return 0;
  let n = 0;
  for (const s of subs) {
    if (!clientIds.has(s.client_id)) continue;
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ url: '/couronne/', ...payload }),
      );
      n++;
    } catch (e) {
      const code = (e as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }
  return n;
}

/* ⟨rappel-se-tait⟩ */
/** LE RAPPEL DE LA VEILLE SE TAIT QUAND ELLE A DÉJÀ CONFIRMÉ — 2 novembre
    2026, Yéman : « la cliente a confirmé Garder ton RDV à J-2, le rappel de
    la veille ne part plus ». La marque est posée par le bouton « Oui, je
    viens » du message de Perle ou par un « oui » écrit (reception-wa). Le
    WhatsApp de la veille (rappels-j1) et la notification « Rappel · demain »
    de Ma Couronne (push-notify) se taisent ; celle de deux heures avant reste. */
export function rappelDeLaVeilleSeTait(a: { date?: unknown; confirmeeParLaClienteLe?: unknown; suggereLe?: unknown }): boolean {
  const oui = typeof a.confirmeeParLaClienteLe === 'string' && a.confirmeeParLaClienteLe.trim().length > 0;
  const suggere = typeof a.suggereLe === 'string' && a.suggereLe.trim().length > 0;
  if (!suggere) return oui;
  /* LE RENDEZ-VOUS SUGGÉRÉ — 15 novembre 2026 : sans son oui, aucun « votre
     rendez-vous est demain », elle n'a rien réservé (la veille à 10 h, le
     comptoir est prévenu). Son oui donné à la proposition, des semaines
     avant, ne fait pas taire la veille : seul un oui des trois derniers
     jours (la relance) le fait, comme le « Oui, je viens » de J-2. */
  if (!oui) return true;
  const t = Date.parse(`${String(a.date ?? '')}T12:00:00Z`);
  if (!Number.isFinite(t)) return true;
  return String(a.confirmeeParLaClienteLe).slice(0, 10) >= new Date(t - 3 * 86_400_000).toISOString().slice(0, 10);
}
/** Une suggestion sans son oui ne reçoit aucun rappel, ni la veille, ni deux heures avant. */
export function suggestionSansOui(a: { status?: unknown; confirmeeParLaClienteLe?: unknown; suggereLe?: unknown }): boolean {
  return typeof a.suggereLe === 'string' && a.suggereLe.trim().length > 0
    && !(typeof a.confirmeeParLaClienteLe === 'string' && a.confirmeeParLaClienteLe.trim().length > 0);
}
/* ⟨/rappel-se-tait⟩ */

async function runReminders(): Promise<number> {
  const appts = await toutes('appointments', 'id,data');
  if (appts.length === 0) return 0;
  const now = Date.now();
  let sent = 0;
  for (const row of appts as { id: string; data: Record<string, unknown> }[]) {
    const a = row.data;
    if (!a) continue;
    const status = a.status as string;
    if (status === 'annulé' || status === 'honoré') continue;
    const date = a.date as string;
    const time = (a.time as string) || '09:00';
    const clientId = a.clientId as string;
    if (!date || !clientId) continue;
    const when = new Date(`${date}T${time}:00${TZ_OFFSET}`).getTime();
    const diffH = (when - now) / 3_600_000;
    let kind: 'j-1' | 'h-2' | null = null;
    if (diffH <= 24 && diffH > 22) kind = 'j-1';
    else if (diffH <= 2 && diffH > 0.4) kind = 'h-2';
    if (!kind) continue;
    if (kind === 'j-1' && rappelDeLaVeilleSeTait(a)) continue;
    /* LE RENDEZ-VOUS SUGGÉRÉ (15 novembre 2026) : sans son oui, pas de « votre rituel approche ». */
    if (kind === 'h-2' && suggestionSansOui(a)) continue;
    const { data: seen } = await admin.from('push_reminders').select('appointment_id').eq('appointment_id', a.id ?? row.id).eq('kind', kind).maybeSingle();
    if (seen) continue;
    const title = kind === 'j-1' ? 'Rappel · demain' : 'Votre rituel approche';
    const body = `Rendez-vous le ${jourEnClair(date)} à ${heureLisible(time)}, la Maison vous attend.`;
    const n = await sendToClient(clientId, { title, body, url: '/couronne/#/suivi', tag: `rdv-${row.id}` });
    // On journalise même sans abonnement, pour ne pas re-tenter en boucle.
    await admin.from('push_reminders').insert({ appointment_id: (a.id as string) ?? row.id, kind });
    sent += n;
  }
  return sent;
}

async function runStaffCron(): Promise<number> {
  // Balaye les RDV : ceux qui commencent dans ≤ 1h alertent le personnel (une fois).
  const appts = await toutes('appointments', 'id,data');
  if (appts.length === 0) return 0;
  const clientRows = await toutes('clients', 'id,data');
  const nameOf = new Map<string, string>(
    (clientRows ?? []).map((r: { id: string; data: { name?: string } }) => [r.id, r.data?.name ?? '']),
  );
  const now = Date.now();
  let sent = 0;
  for (const row of appts as { id: string; data: Record<string, unknown> }[]) {
    const a = row.data;
    if (!a) continue;
    const status = a.status as string;
    if (status === 'annulé' || status === 'honoré') continue;
    const date = a.date as string;
    const time = (a.time as string) || '09:00';
    if (!date) continue;
    const when = new Date(`${date}T${time}:00${TZ_OFFSET}`).getTime();
    const diffMin = (when - now) / 60_000;
    if (!(diffMin > 0 && diffMin <= 60)) continue;
    const ref = (a.id as string) ?? row.id;
    const { data: seen } = await admin.from('push_reminders').select('appointment_id').eq('appointment_id', ref).eq('kind', 'staff-h1').maybeSingle();
    if (seen) continue;
    const who = nameOf.get(a.clientId as string) || (a.clientName as string) || 'une tête couronnée';
    const n = await sendToStaff({
      title: 'Rendez-vous dans moins d’1h',
      body: `${who} · ${date} à ${time}`,
      url: '/trone/#/calendrier',
      tag: `staff-h1-${ref}`,
    });
    await admin.from('push_reminders').insert({ appointment_id: ref, kind: 'staff-h1' });
    sent += n;
  }
  return sent;
}

/* ══ LES TIROIRS RESTÉS OUVERTS, À 21 H — 3 octobre 2026 ══════════════
   Maquette « Le pointage du jour » : chaque tiroir se compte le soir. À
   21 h (heure de la Maison), si un tiroir a BOUGÉ aujourd'hui — un
   versement encaissé dedans, une dépense payée dedans — et n'a pas été
   clôturé, la direction reçoit une notification. Une seule par jour : le
   journal push_reminders retient « cloture-<jour> ». Le cron passe toutes
   les quinze minutes ; seul le passage de 21 h agit.
   Même règle que l'écran (`tiroirsSansCloture`) : ni le bocal des
   pourboires, ni KkiaPay, et l'avoir ou l'acompte ne font pas bouger un
   tiroir. */
async function rappelDesTiroirs(): Promise<number> {
  const decalageMin = (() => {
    const m = /^([+-])(\d{2}):(\d{2})$/.exec(TZ_OFFSET);
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 60;
  })();
  const ici = new Date(Date.now() + decalageMin * 60_000);
  if (ici.getUTCHours() !== 21) return 0;
  const jour = ici.toISOString().slice(0, 10);
  const cle = `cloture-${jour}`;
  const { data: dejaDit } = await admin.from('push_reminders').select('appointment_id').eq('appointment_id', cle).eq('kind', 'cloture').maybeSingle();
  if (dejaDit) return 0;

  /* LES CAISSES HORS BILAN NE SE COMPTENT PAS LE SOIR — 10 octobre 2026
     (revue de nuit). Même règle que l'écran (`tiroirsQuiSeComptent`) : la
     notification nommait encore « Caisse du foyer » ou un compte du foyer à
     l'étranger, un tiroir qu'aucune fenêtre ne laisse clôturer. */
  const horsBilan = new Set<string>();
  for (const row of await toutes('cashboxes', 'id,branch_id,data')) {
    const c = row.data ?? {};
    if (c.horsBilan === true && typeof c.name === 'string') horsBilan.add(`${row.branch_id ?? c.branchId ?? ''}|${c.name}`);
  }
  const bouge = new Map<string, Set<string>>(); // branche -> tiroirs
  const note = (branche: string | null | undefined, tiroir: unknown) => {
    if (typeof tiroir !== 'string' || !tiroir || tiroir === 'Pourboires' || tiroir === 'KkiaPay') return;
    const b = branche ?? '';
    if (horsBilan.has(`${b}|${tiroir}`)) return;
    if (!bouge.has(b)) bouge.set(b, new Set());
    bouge.get(b)!.add(tiroir);
  };
  for (const row of await toutes('invoices', 'id,branch_id,data')) {
    const i = row.data ?? {};
    const versements = Array.isArray(i.payments) && i.payments.length > 0
      ? i.payments
      : (i.status === 'payée' ? [{ date: i.date, cashbox: i.cashbox, method: i.payment }] : []);
    for (const p of versements) {
      if (p?.date === jour && p.method !== 'Avoir' && p.method !== 'Acompte') note(row.branch_id ?? i.branchId, p.cashbox);
    }
  }
  for (const row of await toutes('expenses', 'id,branch_id,data')) {
    const e = row.data ?? {};
    if (e.date === jour && !e.avancee && !e.stopped) note(row.branch_id ?? e.branchId, e.cashbox);
  }
  /* LES MOUVEMENTS HORS ACTIVITÉ FONT BOUGER UN TIROIR — 10 octobre 2026.
     Une sortie (prélèvement de l'associé, échéance rendue) ou une entrée hors
     activité change ce que le tiroir doit compter le soir : même garde que
     l'écran (`tiroirsSansCloture`), un montant, le jour. */
  for (const row of await toutes('entrees_hors_activite', 'id,branch_id,data')) {
    const m = row.data ?? {};
    if (typeof m.date === 'string' && m.date.slice(0, 10) === jour && Number(m.amountXof) > 0) note(row.branch_id ?? m.branchId, m.cashbox);
  }
  for (const row of await toutes('clotures_caisse', 'id,branch_id,data')) {
    const c = row.data ?? {};
    if (c.date === jour) bouge.get(row.branch_id ?? c.branchId ?? '')?.delete(c.cashbox);
  }
  const ouverts = [...bouge.values()].flatMap((s) => [...s]).sort();
  /* Journalisé même sans tiroir ouvert : on ne recompte pas à 21 h 15. */
  await admin.from('push_reminders').insert({ appointment_id: cle, kind: 'cloture' });
  if (ouverts.length === 0) return 0;
  return await sendToDirection({
    title: ouverts.length > 1 ? `${ouverts.length} tiroirs pas clôturés` : 'Un tiroir pas clôturé',
    body: `${ouverts.join(', ')} : ${ouverts.length > 1 ? 'ils ont' : 'il a'} bougé aujourd’hui et n’${ouverts.length > 1 ? 'ont' : 'a'} pas été compté${ouverts.length > 1 ? 's' : ''}.`,
    url: '/trone/#/caisse',
    tag: cle,
  });
}

/* LA CLÉ COMPARÉE SANS RIEN LAISSER FUIR (17 novembre 2026, revue de code) :
   copie du bloc de src/shared/cle-du-cron-pur.ts, réécrite par
   scripts/terminer-copie-serveur.mjs ; scripts/verifie-la-cle-du-cron.mjs la
   compare. */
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

/* ══ LE FACTEUR ET LES FONCTIONS PLANIFIÉES PARLENT AVEC LA CLÉ SERVICE — 2 oct. 2026 ══
   « Notifier une cliente » exigeait le jeton d'un membre du personnel. Les
   fonctions planifiées n'en ont pas : elles portent la clé service. Leur push
   de confirmation répondait donc « forbidden », se lisait « sans abonnement »
   au journal, et n'était jamais parti. Qui porte la clé service est le
   serveur lui-même : il passe, et n'est pas soumis à la limite de débit du
   tunnel public. Jamais une valeur ne s'écrit. 17 novembre 2026 : la clé se
   compare à temps constant (memeCle, bloc ⟨cle-du-cron⟩ juste au-dessus).
   Ce n'est pas un refus, et rien ne s'écrit au journal : sans la clé,
   to-client, direction et to-staff essaient la session du personnel ;
   staff passe par la limite de débit de l'adresse (allowRate), comme le
   tunnel public (18 novembre 2026, revue). */
const parLeService = (req: Request): boolean => {
  const recu = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!recu) return false;
  return [Deno.env.get('CLE_SERVICE'), Deno.env.get('SERVICE_KEY'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')]
    .some((cle) => !!cle && memeCle(recu, cle.trim()));
};

/* ⟨ce-qui-tombe⟩ */
/** Une date ISO décalée de n jours, à midi UTC : aucun fuseau ne fait sauter le jour. */
export const ajouteJours = (iso: string, n: number): string => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Le nombre de jours de `de` à `a` (négatif si `a` est passé). */
export const ecartEnJours = (de: string, a: string): number =>
  Math.round((Date.parse(`${a.slice(0, 10)}T12:00:00Z`) - Date.parse(`${de.slice(0, 10)}T12:00:00Z`)) / 86_400_000);
export type Tombe = { cle: string; genre: string; id: string; titre: string; date: string; prive: boolean; traitePar?: string };
type Brut = { [k: string]: unknown };
const texteDe = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const dateDe = (v: unknown): string => (typeof v === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(v) ? v.slice(0, 10) : '');
/** Tout ce qui a une date à tenir : les échéances, les réponses attendues,
    la prochaine action d'une démarche, le préavis et la fin d'un contrat. */
export function ceQuiTombe(lignes: readonly Brut[]): Tombe[] {
  const out: Tombe[] = [];
  for (const l of lignes) {
    const id = texteDe(l.id);
    const genre = texteDe(l.genre);
    const prive = l.prive === true;
    const traitePar = texteDe(l.traitePar) || undefined;
    const pousse = (suffixe: string, titre: string, date: string): void => {
      if (date) out.push({ cle: `${id}:${suffixe}:${date}`, genre, id, titre, date, prive, traitePar });
    };
    if (genre === 'echeance' && l.terminee !== true) {
      pousse('date', texteDe(l.titre) || 'Une échéance', dateDe(l.date));
    } else if (genre === 'courrier' && l.sens === 'arrive' && l.etat === 'a-traiter') {
      pousse('reponse', `Répondre à ${texteDe(l.correspondant) || 'un courrier'} (${texteDe(l.numero)})`, dateDe(l.reponseAvant));
    } else if (genre === 'demarche' && (l.etat === 'en-cours' || l.etat === 'en-attente')) {
      pousse('prochaine', `${texteDe(l.titre) || 'Une démarche'} : ${texteDe(l.prochaine) || 'la prochaine étape'}`, dateDe(l.prochaineLe));
    } else if (genre === 'contrat' && l.etat === 'en-cours') {
      const fin = dateDe(l.fin);
      const preavis = typeof l.preavisJours === 'number' && l.preavisJours > 0 ? Math.round(l.preavisJours) : 0;
      const titre = texteDe(l.titre) || 'un contrat';
      if (fin && preavis) pousse('preavis', `Dernier jour du préavis : ${titre}`, ajouteJours(fin, -preavis));
      if (fin) pousse('fin', `${l.renouvellement === 'tacite' ? 'Renouvellement' : 'Fin'} : ${titre}`, fin);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.titre.localeCompare(b.titre));
}
/** Les deux rappels envoyés par notification (choix du 14 octobre) : J-7 et J-1. */
export const JOURS_DE_NOTIFICATION = [7, 1];
/* ⟨/ce-qui-tombe⟩ */

/* ══ LE SECRÉTARIAT, À 8 H — 14 octobre 2026 ══════════════════════════
   Maquette TChByryY… (choix « À faire et notification ») : sept jours avant
   une date à tenir, et la veille, une notification part. Une échéance, la
   réponse attendue d'un courrier, la prochaine action d'une démarche, le
   préavis et la fin d'un contrat : le bloc ⟨ce-qui-tombe⟩ ci-dessus, recopié
   à l'identique de l'écran (shared/secretariat-admin-pur.ts, le banc y veille).
   À qui : la personne à qui c'est confié ; sinon qui tient le secrétariat
   (titulaires et direction). Le privé : la direction seule, et le texte ne
   dit rien de lui (une notification se lit sur un écran verrouillé). Une
   fois par date et par rappel (journal push_reminders) ; vingt au plus par
   passage ; seul le passage de 8 h agit. On juge la DATE de la ligne,
   jamais sa dernière écriture. */
const SECRETARIAT_MAX_PAR_PASSAGE = 20;

async function sendToUsers(ids: string[], payload: Payload): Promise<number> {
  if (ids.length === 0) return 0;
  const { data: subs } = await admin.from('push_subscriptions').select('endpoint,p256dh,auth,client_id').in('client_id', ids);
  if (!subs || subs.length === 0) return 0;
  let n = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ url: '/trone/', ...payload }),
      );
      n++;
    } catch (e) {
      const code = (e as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }
  return n;
}

async function rappelDuSecretariat(): Promise<number> {
  const decalageMin = (() => {
    const m = /^([+-])([0-9]{2}):([0-9]{2})$/.exec(TZ_OFFSET);
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 60;
  })();
  const ici = new Date(Date.now() + decalageMin * 60_000);
  if (ici.getUTCHours() !== 8) return 0;
  const jour = ici.toISOString().slice(0, 10);
  /* Sans la table des titulaires (0129 pas encore passée), rien ne part. */
  const { data: tit, error: sansTable } = await admin.from('secretariat_titulaires').select('user_id');
  if (sansTable) return 0;
  const { data: dir } = await admin.from('staff').select('user_id,role').in('role', ['souverain', 'gerant']);
  const direction = (dir ?? []).map((r: { user_id: string }) => r.user_id);
  const tiennent = [...new Set([...direction, ...(tit ?? []).map((r: { user_id: string }) => r.user_id)])];
  // deno-lint-ignore no-explicit-any
  const lignes = (await toutes('secretariat', 'id,data')).map((r: any) => ({ ...(r.data ?? {}), id: r.id }));
  let envoyes = 0;
  let faits = 0;
  for (const t of ceQuiTombe(lignes)) {
    if (faits >= SECRETARIAT_MAX_PAR_PASSAGE) break;
    const n = ecartEnJours(jour, t.date);
    if (!JOURS_DE_NOTIFICATION.includes(n)) continue;
    const cle = `sec:${t.cle}`;
    const kind = `secretariat-j${n}`;
    const { data: deja } = await admin.from('push_reminders').select('appointment_id').eq('appointment_id', cle).eq('kind', kind).maybeSingle();
    if (deja) continue;
    const pour = t.prive ? direction
      : t.traitePar && (t.genre === 'courrier' || tiennent.includes(t.traitePar)) ? [t.traitePar]
        : tiennent;
    const quand = n === 1 ? 'demain' : `dans ${n} jours`;
    envoyes += await sendToUsers(pour, {
      title: `Secrétariat · ${quand}`,
      body: t.prive ? `Une date privée tombe ${quand} : ouvrez le secrétariat.` : `${t.titre} · ${jourEnClair(t.date)}`,
      url: '/trone/#/secretariat',
      tag: `sec-${t.cle}`,
    });
    await admin.from('push_reminders').insert({ appointment_id: cle, kind });
    faits += 1;
  }
  return envoyes;
}

/* ══ LES ASSISTANTS RELIÉS, 31 octobre 2026 ═══════════════════════════
   Chaque personne de la direction a son assistant : une session de Claude
   Code sur son ordinateur, qui passe au rythme des réglages (depuis le
   2 novembre 2026 : toutes les 10 minutes de 6 h à 18 h, toutes les 30 de
   18 h à minuit, rien de minuit à 6 h) par la fonction `assistants-maison`
   et laisse son état dans la table `assistants`. Deux maillons vivent ici :
     - le mode `to-staff` (plus bas, dans la porte) : la fonction
       `assistants-maison` (clé service) ou l'écran « Les assistants » (JWT
       d'un souverain) prévient UN membre du personnel, le porteur, sur son
       téléphone : une place tenue à confirmer, une décision qui attend, un
       assistant empêché ;
     - le chien de garde : à chaque passage du cron du personnel (quart
       d'heure), un assistant relié (empreinte posée) silencieux depuis plus
       de `silenceMin` (jamais moins que le plus long rythme en vigueur et
       sa marge), dans la veille, fait prévenir son porteur, une seule fois
       par sommeil (`etat.dortPrevenuLe`). Le silence du matin se compte
       depuis l'ouverture de la veille : une nuit sans tour n'est pas un
       sommeil, et 6 h ne crie plus « Opale dort ».
   Les petites fonctions pures qui suivent sont RECOPIÉES de
   src/shared/assistants-pur.ts (une fonction Edge n'importe rien du dépôt) :
   l'original fait foi ; le bloc ⟨veille-des-assistants⟩ est comparé mot pour
   mot par le banc des assistants. Aucun nom de cliente, aucun extrait de
   message ne passe par ici : des faits de la Maison, et le prénom de
   l'assistant. */

/* RECOPIÉ À L'IDENTIQUE de assistants-pur.ts, entre les bornes : les réglages,
   les heures de la veille et la règle du chien de garde (2 novembre 2026). */
/* ⟨veille-des-assistants⟩ */
/* LES HEURES DE LA VEILLE, depuis le 2 novembre 2026 (décision de Yéman, pour
   Opale et Onyx) : de `veilleDe` à `soirDe`, un tour toutes les `rythmeMin`
   minutes ; de `soirDe` à `veilleA`, un tour toutes les `rythmeSoirMin` ;
   hors de la veille, aucun tour. La veille ne passe pas minuit (`veilleA` 24
   est minuit). Tout ce qui juge une heure ou un silence (l'état d'un
   assistant, la série de ses passages, le chien de garde) part de ces
   réglages, jamais d'une constante : un rythme du soir plus lent ne doit
   faire ni un faux réveil, ni un faux sommeil.
   Ce bloc, entre ses deux bornes, vit à l'identique dans
   src/shared/assistants-pur.ts (l'original, qui fait foi) et dans
   supabase/functions/push-notify/index.ts (le chien de garde, une fonction
   Edge n'importe rien du dépôt) : le banc des assistants compare les deux
   textes. */

export type ReglagesAssistants = {
  /** Minutes entre deux tours, de `veilleDe` à `soirDe`. */
  rythmeMin?: number;
  /** Heures de Cotonou entre lesquelles un assistant veille (`veilleA` 24 : minuit). */
  veilleDe?: number;
  veilleA?: number;
  /** L'heure de Cotonou où le rythme du soir prend le relais. */
  soirDe?: number;
  /** Minutes entre deux tours, de `soirDe` à `veilleA`. */
  rythmeSoirMin?: number;
  /** Minutes de silence après lesquelles le Trône prévient le porteur. */
  silenceMin?: number;
  /** Heures ouvrées pendant lesquelles une place tenue attend son toucher. */
  tenueHeures?: number;
};

export const REGLAGES_PAR_DEFAUT: Required<ReglagesAssistants> = {
  rythmeMin: 10, veilleDe: 6, veilleA: 24, soirDe: 18, rythmeSoirMin: 30, silenceMin: 45, tenueHeures: 2,
};

export const reglagesComplets = (r?: ReglagesAssistants | null): Required<ReglagesAssistants> => {
  const n = (v: unknown, d: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : d;
  return {
    rythmeMin: n(r?.rythmeMin, REGLAGES_PAR_DEFAUT.rythmeMin, 5, 60),
    veilleDe: n(r?.veilleDe, REGLAGES_PAR_DEFAUT.veilleDe, 0, 23),
    veilleA: n(r?.veilleA, REGLAGES_PAR_DEFAUT.veilleA, 1, 24),
    soirDe: n(r?.soirDe, REGLAGES_PAR_DEFAUT.soirDe, 0, 24),
    rythmeSoirMin: n(r?.rythmeSoirMin, REGLAGES_PAR_DEFAUT.rythmeSoirMin, 5, 60),
    silenceMin: n(r?.silenceMin, REGLAGES_PAR_DEFAUT.silenceMin, 15, 240),
    tenueHeures: n(r?.tenueHeures, REGLAGES_PAR_DEFAUT.tenueHeures, 1, 12),
  };
};

/** Cette heure de Cotonou (0 à 23 ; les minutes ne comptent pas : 5 h 59 est
    5) est-elle dans la veille ? */
export function dansLaVeille(heure: number, r: Required<ReglagesAssistants>): boolean {
  const h = Math.floor(heure);
  return h >= r.veilleDe && h < r.veilleA;
}

/** Le rythme en vigueur à cette heure de Cotonou, en minutes ; `null` hors de
    la veille, où aucun tour ne part. */
export function rythmeA(heure: number, r: Required<ReglagesAssistants>): number | null {
  if (!dansLaVeille(heure, r)) return null;
  return Math.floor(heure) >= r.soirDe ? r.rythmeSoirMin : r.rythmeMin;
}

/** Un tour en retard n'est pas un sommeil : la marge ajoutée au plus long
    rythme en vigueur. */
export const MARGE_DE_SOMMEIL_MIN = 15;

/** Au-delà de ce silence (en minutes), l'assistant dort : le plus long rythme
    en vigueur entre `depuisMs` et `jusquaMs`, plus la marge. Par défaut 25
    le jour (10 + 15), 45 le soir (30 + 15), et 45 pour un écart qui passe
    18 h. Un écart sans aucune heure de veille prend le plus long des deux
    rythmes. */
export function seuilDeSommeilMin(depuisMs: number, jusquaMs: number, r: Required<ReglagesAssistants>): number {
  const debut = Math.min(depuisMs, jusquaMs);
  const fin = Math.max(depuisMs, jusquaMs);
  let plusLong = 0;
  if (!Number.isFinite(debut) || !Number.isFinite(fin)) return Math.max(r.rythmeMin, r.rythmeSoirMin) + MARGE_DE_SOMMEIL_MIN;
  /* Une lecture par heure traversée, puis la dernière : vingt-six suffisent à
     voir toutes les heures d'une journée. */
  for (let t = debut, k = 0; k <= 25; t += 3_600_000, k++) {
    const rythme = rythmeA(aCotonou(Math.min(t, fin)).heure, r);
    if (rythme !== null && rythme > plusLong) plusLong = rythme;
    if (t >= fin) break;
  }
  return (plusLong || Math.max(r.rythmeMin, r.rythmeSoirMin)) + MARGE_DE_SOMMEIL_MIN;
}

/** L'ouverture de la veille (ms UTC) le jour de Cotonou où tombe `maintenantMs`. */
export function debutDeLaVeilleMs(maintenantMs: number, r: Required<ReglagesAssistants>): number {
  return Date.parse(`${aCotonou(maintenantMs).dateISO}T00:00:00Z`) + r.veilleDe * 3_600_000 - DECALAGE_COTONOU_MIN * 60_000;
}

/** Le chien de garde du Trône prévient le porteur : dans la veille, après le
    silence réglé (jamais moins que le seuil de sommeil du rythme en vigueur :
    un tour du soir n'est pas un sommeil), une seule fois par sommeil. Le
    silence se compte depuis le dernier passage, ou depuis l'ouverture de la
    veille du jour quand la nuit est passée entre-temps : à 6 h, une nuit sans
    tour n'est pas un sommeil ; à 6 h 45, s'il n'est toujours pas passé, si. */
export function doitPrevenirDuSommeil(
  a: Pick<Assistant, 'aUnJeton' | 'vuLe' | 'etat'>,
  maintenantMs: number,
  r: Required<ReglagesAssistants>,
): boolean {
  if (!a.aUnJeton) return false;
  const vu = Date.parse(a.vuLe ?? '');
  if (!Number.isFinite(vu)) return false;
  if (!dansLaVeille(aCotonou(maintenantMs).heure, r)) return false;
  const depuis = Math.max(vu, debutDeLaVeilleMs(maintenantMs, r));
  const silenceMin = Math.max(r.silenceMin, seuilDeSommeilMin(depuis, maintenantMs, r));
  if (maintenantMs - depuis < silenceMin * 60_000) return false;
  const prevenu = Date.parse(a.etat?.dortPrevenuLe ?? '');
  return !(Number.isFinite(prevenu) && prevenu >= depuis);
}
/* ⟨/veille-des-assistants⟩ */

/* RECOPIÉ de assistants-pur.ts : l'heure de Cotonou (UTC+1, sans heure d'été). */
export const DECALAGE_COTONOU_MIN = 60;

/** L'heure (0-23) et le jour de la semaine (0 = dimanche) à Cotonou. */
export function aCotonou(ms: number): { heure: number; minute: number; jour: number; dateISO: string } {
  const d = new Date(ms + DECALAGE_COTONOU_MIN * 60_000);
  return {
    heure: d.getUTCHours(), minute: d.getUTCMinutes(), jour: d.getUTCDay(),
    dateISO: d.toISOString().slice(0, 10),
  };
}

/* RECOPIÉ de assistants-pur.ts : l'état d'un assistant, tel que la table le porte. */
export type Controles = { chrome: boolean; lie: boolean; nonLus: boolean };

export type Assistant = {
  id: string;
  nom: string;
  porteurTeamId?: string | null;
  porteurUserId?: string | null;
  appareil?: string | null;
  aUnJeton: boolean;
  /** Dernier passage noté par la fonction (ISO UTC). */
  vuLe?: string | null;
  /** Depuis quand la série de passages tient sans trou (ISO UTC). */
  eveilleDepuis?: string | null;
  etat: {
    controles?: Controles;
    empeche?: string | null;
    version?: string;
    /** Messages traités aujourd'hui (un compteur, jamais un nom). */
    traites?: number;
    /** Quand le porteur a été prévenu du sommeil en cours (ISO UTC). */
    dortPrevenuLe?: string | null;
  };
};

/* RECOPIÉ de assistants-pur.ts : une durée dite. */
export const dureeDite = (min: number): string => {
  if (min < 1) return 'moins d\'une minute';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60); const m = min % 60;
  if (h < 48) return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
  return `${Math.floor(h / 24)} jours`;
};

/* RECOPIÉ de assistants-pur.ts : les genres de relais, pour le corps d'une notification. */
export const GENRES_DE_RELAIS = [
  'rdv-pose-pour-toi', 'rdv-deplace', 'rdv-annule',
  'place-tenue', 'place-confirmee', 'place-refusee',
  'fil-ouvert', 'hermine-a-prevenir', 'envie-lue', 'argent-a-trancher', 'assistant-endormi',
] as const;
export type GenreDeRelais = typeof GENRES_DE_RELAIS[number];

/* RECOPIÉ de assistants-pur.ts : le corps d'une notification au porteur ; ici, le cas 'sommeil'. */
/** Le corps d'une notification au porteur : jamais un nom, jamais un extrait. */
export function corpsDeNotification(genre: GenreDeRelais | 'decision' | 'sommeil' | 'empeche', detail?: { heure?: string; nom?: string; depuis?: string; empeche?: string }): { titre: string; corps: string } {
  const qui = detail?.nom ?? 'Votre assistant';
  switch (genre) {
    case 'place-tenue': return { titre: 'Une place tenue pour vous', corps: `${detail?.heure ?? 'Une place'} : confirmez d'un toucher dans Les assistants.` };
    case 'place-confirmee': return { titre: 'Place confirmée', corps: `${detail?.heure ?? 'La place'} est confirmée par l'autre fauteuil.` };
    case 'place-refusee': return { titre: 'Place refusée', corps: `${detail?.heure ?? 'La place'} n'est pas tenue : une autre heure est à proposer.` };
    case 'rdv-pose-pour-toi': return { titre: 'Rendez-vous posé pour vous', corps: detail?.heure ?? 'Un rendez-vous vous attend au Trône.' };
    case 'rdv-deplace': return { titre: 'Rendez-vous déplacé', corps: detail?.heure ?? 'Un de vos rendez-vous a bougé.' };
    case 'rdv-annule': return { titre: 'Rendez-vous annulé', corps: detail?.heure ?? 'Un de vos rendez-vous est annulé.' };
    case 'hermine-a-prevenir': return { titre: 'Tresses posées', corps: 'Hermine est à prévenir depuis votre fil.' };
    case 'argent-a-trancher': return { titre: 'Une question d\'argent', corps: 'Un relais vous attend au Trône.' };
    case 'fil-ouvert': return { titre: 'La même personne vous écrit à tous les deux', corps: 'L\'autre assistant répond ; un relais le dit.' };
    case 'envie-lue': return { titre: 'Une envie notée', corps: 'Une Note du carnet a été posée sur un rendez-vous.' };
    case 'assistant-endormi': return { titre: 'L\'autre assistant dort', corps: 'Des fils attendent de son côté.' };
    case 'decision': return { titre: 'Une décision vous attend', corps: `${qui} a laissé une proposition dans Les assistants.` };
    case 'sommeil': return { titre: `${qui} dort`, corps: `Aucun passage depuis ${detail?.depuis ?? 'un moment'}. Relancez-le d'un clic.` };
    case 'empeche': return { titre: `${qui} est empêché`, corps: detail?.empeche ?? 'Un contrôle a échoué au dernier passage.' };
  }
}

/** Où mène la notification d'un assistant, et sa clé de regroupement. */
const ASSISTANTS_URL = '/trone/#/assistants';
const ASSISTANTS_TAG = 'mnd-assistants';

/** Le chien de garde : rend le nombre de porteurs prévenus à ce passage.
    Sans la table (0148 pas encore passée) ou sans assistant relié, rien ne
    part. Les réglages viennent de `documents.mnd_settings → data.assistants`,
    complétés par les valeurs par défaut du module pur. */
async function chienDeGardeDesAssistants(): Promise<number> {
  const { data: lignes, error: sansTable } = await admin.from('assistants').select('id,nom,porteur_user_id,empreinte,vu_le,etat');
  if (sansTable || !lignes || lignes.length === 0) return 0;
  const { data: doc } = await admin.from('documents').select('data').eq('key', 'mnd_settings').maybeSingle();
  const reglages = reglagesComplets((doc?.data as { assistants?: ReglagesAssistants | null } | null)?.assistants);
  const maintenant = Date.now();
  type Ligne = { id: string; nom: string; porteur_user_id: string | null; empreinte: string | null; vu_le: string | null; etat: Assistant['etat'] | null };
  let prevenus = 0;
  for (const l of lignes as Ligne[]) {
    if (!l.empreinte) continue;
    const etat = l.etat ?? {};
    if (!doitPrevenirDuSommeil({ aUnJeton: true, vuLe: l.vu_le, etat }, maintenant, reglages)) continue;
    if (!l.porteur_user_id) continue;
    const depuis = dureeDite(Math.floor((maintenant - Date.parse(l.vu_le ?? '')) / 60_000));
    const { titre, corps } = corpsDeNotification('sommeil', { nom: l.nom, depuis });
    await sendToUsers([l.porteur_user_id], { title: titre, body: corps, url: ASSISTANTS_URL, tag: ASSISTANTS_TAG });
    /* Une seule notification par sommeil : `dortPrevenuLe` posé après le
       début du silence (le dernier passage, ou l'ouverture de la veille du
       jour) fait taire les passages suivants, jusqu'au prochain réveil.
       L'écriture ne porte que si le passage n'a pas repris entre-temps (même
       `vu_le`) : on n'écrase pas l'état frais d'un assistant qui vient de se
       réveiller. */
    await admin.from('assistants')
      .update({ etat: { ...etat, dortPrevenuLe: new Date(maintenant).toISOString() } })
      .eq('id', l.id).eq('vu_le', l.vu_le);
    prevenus += 1;
  }
  return prevenus;
}

/* LE DÉPÔT D'UNE CONSULTATION, GARDÉ PAR LE SERVEUR — 17 novembre 2026. Bloc
   RECOPIÉ tel quel de `src/shared/depot-de-la-consultation-pur.ts` (ses choix
   y sont écrits) ; `verifie-les-douze-lunes` (R8) compare les deux copies. */
/* ⟨depot-de-la-consultation⟩ */
/** Ce que le serveur seul écrit sur une consultation : jamais lu dans un dépôt. */
export const CLES_DU_SERVEUR: readonly string[] = [
  'id', 'createdAt', 'status', 'paidXof', 'transactionId', 'payeLe', 'reglement',
  'visio', 'rdvId', 'rdv', 'momentFixe', 'momentVoulu', 'momentRefuse', 'temoins', 'devisId',
];
/** Ce que la Maison calcule : retiré d'un dépôt public à toute profondeur. */
export const CLES_DE_LA_MAISON: readonly string[] = [
  'estimation', 'fourchette', 'fourchettes', 'lecture', 'diagnostic', 'bilan', 'resume', 'devis', 'suite',
  'points', 'palier', 'paliers', 'score', 'scores', 'prix', 'prixXof', 'priceXof', 'priceToXof', 'estimationXof',
  'valeurPrestationXof', 'prescription', 'aChiffrer', 'aConfirmer',
];
/** La taille d'un dépôt, en caractères de JSON. */
export const DEPOT_AU_PLUS = 20_000;
export const FORME_DE_L_ID_DE_CONSULTATION = /^[A-Za-z0-9_-]{1,80}$/;

/** Un identifiant de consultation, fait par le serveur : `cg-` et vingt signes tirés au sort. */
export function idDeConsultation(hasard: (n: number) => Uint8Array): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return `cg-${[...hasard(20)].map((b) => alphabet[b % alphabet.length]).join('')}`;
}

/** Une valeur du dépôt, sans ce que la Maison calcule, à toute profondeur. */
function sansLesCalculs(v: unknown, profondeur = 0): unknown {
  if (profondeur > 8) return undefined;
  if (Array.isArray(v)) return v.slice(0, 200).map((x) => sansLesCalculs(x, profondeur + 1)).filter((x) => x !== undefined);
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (CLES_DE_LA_MAISON.includes(k)) continue;
      const propre = sansLesCalculs(x, profondeur + 1);
      if (propre !== undefined) o[k] = propre;
    }
    return o;
  }
  if (typeof v === 'string') return v.slice(0, 2000);
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean' || v === null) return v;
  return undefined;
}

export type DepotPropre =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; erreur: 'bad request' | 'too large' | 'incomplet' };

/** LE DÉPÔT, RENDU PROPRE. `parLEquipe` : une session du personnel (le tunnel
    de la Maison) garde ses champs de diagnostic ; ce que le serveur écrit
    lui-même est retiré pour tous. Ce qui en sort n'a ni identifiant, ni date,
    ni état, ni règlement : l'appelant les pose. */
export function depotPropre(brut: unknown, o: { parLEquipe: boolean }): DepotPropre {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return { ok: false, erreur: 'bad request' };
  let taille = 0;
  try { taille = JSON.stringify(brut).length; } catch { return { ok: false, erreur: 'bad request' }; }
  if (taille > DEPOT_AU_PLUS) return { ok: false, erreur: 'too large' };
  const source = brut as Record<string, unknown>;
  const sansServeur: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(source)) if (!CLES_DU_SERVEUR.includes(k)) sansServeur[k] = v;
  const data = (o.parLEquipe ? sansServeur : sansLesCalculs(sansServeur)) as Record<string, unknown>;

  /* Qui elle est : un numéro au moins, sinon la Maison ne peut rien lui remettre. */
  const c = (data.client && typeof data.client === 'object' ? data.client : {}) as Record<string, unknown>;
  const texte = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const phone = texte(c.phone, 30);
  if (phone.replace(/\D/g, '').length < 8) return { ok: false, erreur: 'incomplet' };
  data.client = { name: texte(c.name, 80), phone, city: texte(c.city, 80), currency: texte(c.currency, 8) || 'XOF' };

  if (!o.parLEquipe) {
    data.parcours = data.parcours === 'creation' ? 'creation' : 'sos';
    data.modalite = 'auto';
  }
  if (typeof data.branchId !== 'string' || !FORME_DE_L_ID_DE_CONSULTATION.test(data.branchId)) delete data.branchId;

  /* Le moment voulu pour la consultation privée (`moment: { jour, heure }`) : gardé comme un vœu, posé au Carnet au paiement. */
  const m = (source.moment && typeof source.moment === 'object' ? source.moment : {}) as Record<string, unknown>;
  delete data.moment;
  if (typeof m.jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.jour) && typeof m.heure === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.heure)) {
    data.momentVoulu = { jour: m.jour, heure: m.heure };
  }
  return { ok: true, data };
}

/** Ce que l'équipe lit sur son téléphone à un dépôt public : écrit par le serveur, jamais par le navigateur. */
export function annonceDuDepot(data: Record<string, unknown>): { title: string; body: string } {
  const client = (data.client ?? {}) as { name?: string };
  const prenom = String(client.name ?? '').trim().split(/\s+/)[0] ?? '';
  const n = Array.isArray(data.besoins) ? data.besoins.length : 0;
  return {
    title: `Consultation en ligne${prenom ? ` · ${prenom}` : ''}`,
    body: n > 0 ? `${n} besoin${n > 1 ? 's' : ''} · à relire au Trône` : 'À relire au Trône',
  };
}
/* ⟨/depot-de-la-consultation⟩ */

/** Une session du personnel porte-t-elle cet appel ? (le tunnel de la Maison) */
async function parLEquipe(req: Request): Promise<boolean> {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return false;
  const { data: userData } = await admin.auth.getUser(jwt);
  const uid = userData?.user?.id;
  if (!uid) return false;
  const { data: staffRow } = await admin.from('staff').select('user_id').eq('user_id', uid).maybeSingle();
  return !!staffRow;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const body = await req.json().catch(() => ({} as Record<string, unknown>));

  // Modes cron (rappels clientes + RDV personnel dans 1h). Pas de secret requis :
  // la passerelle exige déjà la clé publishable, et ces balayages sont idempotents
  // (journal push_reminders + fenêtre horaire) — les rejouer est sans effet.
  if (body.mode === 'reminders') return json({ version: VERSION, sent: await runReminders() });
  if (body.mode === 'staff-cron') return json({ version: VERSION, sent: await runStaffCron(), tiroirs: await rappelDesTiroirs(), secretariat: await rappelDuSecretariat(), assistants: await chienDeGardeDesAssistants() });

  // Mode diffusion — annonce (offre/promo) à TOUTES les clientes. Réservé au personnel.
  if (body.mode === 'broadcast') {
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: userData } = await admin.auth.getUser(jwt);
    const uid = userData?.user?.id;
    if (!uid) return json({ error: 'forbidden' }, 403);
    const { data: staffRow } = await admin.from('staff').select('user_id').eq('user_id', uid).maybeSingle();
    if (!staffRow) return json({ error: 'forbidden' }, 403);
    return json({ sent: await broadcastToClients({
      title: (body.title as string) || 'Maison MND',
      body: (body.body as string) ?? '',
      url: (body.url as string) ?? '/couronne/',
      tag: 'mnd-offre',
    }) });
  }

  // Mode ciblé — le personnel notifie UNE cliente précise (ex. cadeau anniversaire).
  // Robuste : on cible l'id fourni ET toute fiche ayant le même e-mail (fiches en double).
  if (body.mode === 'to-client') {
    if (!parLeService(req)) {
      const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
      const { data: userData } = await admin.auth.getUser(jwt);
      const uid = userData?.user?.id;
      if (!uid) return json({ error: 'forbidden' }, 403);
      const { data: staffRow } = await admin.from('staff').select('user_id').eq('user_id', uid).maybeSingle();
      if (!staffRow) return json({ error: 'forbidden' }, 403);
    }
    const target = body.clientId as string;
    const email = ((body.email as string) || '').trim().toLowerCase();
    const ids = new Set<string>();
    if (target) ids.add(target);
    if (email) {
      const rows = await toutes('clients', 'id,data');
      for (const r of (rows ?? []) as { id: string; data: { email?: string } }[]) {
        if ((r.data?.email || '').trim().toLowerCase() === email) ids.add(r.id);
      }
    }
    if (ids.size === 0) return json({ error: 'bad request' }, 400);
    const payload = {
      title: (body.title as string) || 'Maison MND',
      body: (body.body as string) ?? '',
      url: (body.url as string) ?? '/couronne/',
      tag: 'mnd-cadeau',
    };
    let sent = 0;
    for (const id of ids) sent += await sendToClient(id, payload);
    return json({ sent });
  }

  // Mode tunnel — dépôt d'une consultation du tunnel PUBLIC + alerte du personnel,
  // en UN appel, sous la limite de débit par IP. L'INSERT anonyme direct sur
  // consultations_queue est fermé (migration 0007) : ce chemin devient le seul.
  if (body.mode === 'tunnel-submit') {
    if (!(await allowRate(ipOf(req)))) return json({ error: 'rate_limited' }, 429);
    const c = body.consultation as { id?: unknown; data?: Record<string, unknown> } | undefined;
    if (!c?.data || typeof c.data !== 'object') return json({ error: 'bad request' }, 400);
    /* LE SERVEUR GARDE LA LECTURE — 17 novembre 2026 (« La consultation en
       affiches »). Le dépôt public ne garde que ce qu'elle a dit : ce que la
       Maison calcule (prestations, fourchettes, estimation, points) se fait
       au Trône (`depotPropre`). Seule une session de l'équipe (le tunnel de
       la Maison) garde ses champs et l'identifiant qu'elle présente : elle
       règle avant de déposer, sous cet identifiant. */
    const equipe = await parLEquipe(req);
    const propre = depotPropre(c.data, { parLEquipe: equipe });
    if (!propre.ok) return json({ error: propre.erreur, version: VERSION }, 400);
    /* L'OFFRE ET SA PAGE — 1er décembre 2026 (« La prochaine action », choix
       C06 et C07) : la consultation porte l'une des six offres de la Maison
       (les clés du Trône, shared/prochaine-action-pur), sinon aucune ; sa page
       d'origine n'est qu'un chemin du site. Ce qu'elle a dit (`sesReponses`,
       `rendezVousRecommande`, `rendezVousPris`) passe par `depotPropre`, comme
       ses réponses. */
    if (!OFFRES_DE_LA_MAISON.includes(String(propre.data.offre ?? ''))) delete propre.data.offre;
    if (!(typeof propre.data.pageDOrigine === 'string' && /^\/[A-Za-z0-9/_.~%-]{0,119}$/.test(propre.data.pageDOrigine))) delete propre.data.pageDOrigine;
    /* L'IDENTIFIANT EST FAIT ICI, par le serveur. */
    const idPresente = typeof c.id === 'string' && FORME_DE_L_ID_DE_CONSULTATION.test(c.id) ? c.id : '';
    const id = equipe && idPresente ? idPresente : idDeConsultation((n) => crypto.getRandomValues(new Uint8Array(n)));
    /* CE QUI A ÉTÉ RÉGLÉ VIENT DU REGISTRE, JAMAIS DU CORPS — 17 septembre 2026.
       Le navigateur annonçait `paidXof: 15000` après un paiement SIMULÉ, et le
       Trône affichait « crédités ». On relit `payments` par `partnerId` :
       l'identifiant de la consultation, posé sur la transaction KkiaPay et
       vérifié par `kkiapay-verify`. Un identifiant neuf n'a encore rien réglé. */
    const { data: regles } = await admin.from('payments').select('id, data').eq('data->>partnerId', id);
    type Regle = { id: string; data?: { status?: string; amountXof?: number; at?: string } };
    const reussis = ((regles ?? []) as Regle[]).filter((r) => (r.data?.status ?? '') === 'success');
    const paidXof = reussis.reduce((somme, r) => somme + Math.round(Number(r.data?.amountXof ?? 0)), 0);
    const declare = equipe && (c.data as Record<string, unknown>).reglement === 'declare';
    const data = {
      ...propre.data,
      id,
      createdAt: equipe && typeof (c.data as Record<string, unknown>).createdAt === 'string' ? (c.data as Record<string, unknown>).createdAt : new Date().toISOString(),
      status: 'nouvelle',
      paidXof,
      ...(reussis.length > 0
        ? { transactionId: reussis[0].id, payeLe: reussis[0].data?.at ?? null, reglement: 'kkiapay' }
        : { reglement: declare ? 'declare' : 'aucun' }),
    };
    /* UN DÉPÔT S'INSÈRE, IL N'ÉCRASE RIEN. Une ligne déjà là sous cet
       identifiant (le poste de l'équipe l'a synchronisée avant cet appel)
       reste telle qu'elle est. */
    const { error } = await admin.from('consultations_queue').insert({
      id,
      branch_id: (propre.data.branchId as string | undefined) ?? null,
      data,
    });
    const dejaLa = !!error && (error.code === '23505' || /duplicate|unique/i.test(String(error.message)));
    if (error && !dejaLa) return json({ error: 'insert failed', version: VERSION }, 500);
    if (dejaLa) {
      /* Ce qui a été réglé reste dit par le registre, même sur la ligne déjà là. */
      const { data: ligne } = await admin.from('consultations_queue').select('id, data').eq('id', id).maybeSingle();
      if (ligne) {
        const { transactionId: _t, payeLe: _l, ...garde } = (ligne.data ?? {}) as Record<string, unknown>;
        await admin.from('consultations_queue').update({
          data: {
            ...garde, paidXof,
            ...(reussis.length > 0
              ? { transactionId: reussis[0].id, payeLe: reussis[0].data?.at ?? null, reglement: 'kkiapay' }
              : { reglement: garde.reglement === 'declare' ? 'declare' : 'aucun' }),
          },
        }).eq('id', id);
      }
    }
    /* L'annonce à l'équipe est écrite ici pour un dépôt public. */
    const annonce = equipe
      ? { title: String(body.title ?? '').slice(0, 120) || 'Nouvelle consultation en ligne', body: String(body.body ?? '').slice(0, 240) }
      : annonceDuDepot(data);
    const sent = await sendToStaff({ ...annonce, url: '/trone/#/consultations', tag: 'mnd-staff' });
    return json({ ok: true, id, sent, version: VERSION, ...(dejaLa ? { deja: true } : {}) });
  }

  // Mode personnel — notifie tout le personnel (consultation reçue, réservation, inscription…).
  // Appelable par le tunnel public de consultation et par les clientes ; charge utile figée.
  // MÊME limite de débit par IP que le tunnel : sans elle, la clé publishable
  // (publique par nature) suffisait à faire vibrer tous les téléphones en boucle.
  if (body.mode === 'staff') {
    if (!parLeService(req) && !(await allowRate(ipOf(req)))) return json({ error: 'rate_limited' }, 429);
    const title = (body.title as string) || 'Maison MND';
    return json({ sent: await sendToStaff({
      title,
      body: (body.body as string) ?? '',
      url: (body.url as string) ?? '/trone/',
      tag: 'mnd-staff',
    }) });
  }

  /* LA DIRECTION SEULE — 14 octobre 2026 (direction des RH, fuite 2). « La paie
     attend votre oui » partait à tout le personnel avec le total net : elle
     ne va plus qu'au souverain, qui valide. L'appel doit venir d'un compte du
     personnel (JWT), jamais d'une page publique. */
  if (body.mode === 'direction') {
    if (!parLeService(req)) {
      const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
      const { data: userData } = await admin.auth.getUser(jwt);
      const uid = userData?.user?.id;
      if (!uid) return json({ error: 'forbidden' }, 403);
      const { data: staffRow } = await admin.from('staff').select('user_id').eq('user_id', uid).maybeSingle();
      if (!staffRow) return json({ error: 'forbidden' }, 403);
    }
    return json({ version: VERSION, sent: await sendToDirection({
      title: (body.title as string) || 'Maison MND',
      body: (body.body as string) ?? '',
      url: (body.url as string) ?? '/trone/',
      tag: 'mnd-direction',
    }) });
  }

  /* UN SEUL MEMBRE DU PERSONNEL, LE PORTEUR (31 octobre 2026, les assistants
     reliés). La fonction `assistants-maison` parle avec la clé service ;
     l'écran « Les assistants » avec le JWT d'un souverain (même garde que
     `direction`, le rôle en plus). `userId` doit être un compte du
     personnel : on ne pousse jamais vers une cliente par cette porte. Le
     corps passe tel quel : il n'est ni réécrit ni journalisé. */
  if (body.mode === 'to-staff') {
    if (!parLeService(req)) {
      const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
      const { data: userData } = await admin.auth.getUser(jwt);
      const uid = userData?.user?.id;
      if (!uid) return json({ error: 'forbidden', version: VERSION }, 403);
      const { data: souverain } = await admin.from('staff').select('user_id,role').eq('user_id', uid).eq('role', 'souverain').maybeSingle();
      if (!souverain) return json({ error: 'forbidden', version: VERSION }, 403);
    }
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const title = typeof body.title === 'string' ? body.title : '';
    if (!userId || !title) return json({ error: 'bad request', version: VERSION }, 400);
    const { data: porteur } = await admin.from('staff').select('user_id').eq('user_id', userId).maybeSingle();
    if (!porteur) return json({ error: 'not staff', version: VERSION }, 404);
    return json({ version: VERSION, sent: await sendToUsers([userId], {
      title,
      body: typeof body.body === 'string' ? body.body : '',
      url: typeof body.url === 'string' && body.url ? body.url : '/trone/',
      tag: typeof body.tag === 'string' && body.tag ? body.tag : 'mnd-staff',
    }) });
  }

  // Mode immédiat — la cliente se notifie elle-même (vérif du JWT).
  const clientId = body.clientId as string;
  const title = body.title as string;
  if (!clientId || !title) return json({ error: 'bad request' }, 400);
  const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data: userData } = await admin.auth.getUser(jwt);
  if (!userData?.user || userData.user.id !== clientId) return json({ error: 'forbidden' }, 403);

  const n = await sendToClient(clientId, {
    title,
    body: (body.body as string) ?? '',
    url: (body.url as string) ?? '/couronne/#/suivi',
    tag: 'mnd-rdv',
  });
  return json({ sent: n });
});
