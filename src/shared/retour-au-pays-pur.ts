/* ══ LE RETOUR AU PAYS — 26 novembre 2026 ═══════════════════════════════
   « La diaspora, avant les fêtes » (audit du Trône, validé par Yéman) :
   décembre 2025 fut le mois le plus chargé de l'année (79 rendez-vous), et
   aucune offre ne parlait au « retour au pays » ; Perle tient la diaspora à
   l'écart de toute sollicitation. Une SAISON, donc : réservable de
   l'étranger, aux heures de Cotonou, la place tenue par un acompte réglé par
   carte, du 10 décembre au 15 janvier, puis en juillet et août.

   CE QUE CE FICHIER TIENT, PUR (ni magasin, ni React, ni réseau) :
     · la saison : ses fenêtres (Paramètres, `mnd_settings.saisonDuRetour`,
       défauts 10 décembre au 15 janvier et 1er juillet au 31 août), la
       saison du jour, la prochaine ;
     · le séjour : ses dates lues dans l'adresse (`?sejour=`), ce qui s'en
       réserve déjà (l'horizon du site : ce mois et les trois suivants), le
       jour où le reste s'ouvre ;
     · l'acompte de la saison (bloc ⟨retour-au-pays⟩, RECOPIÉ dans
       demande-submit) : sans taux posé par la direction, la règle de la
       Maison (Paramètres › Réservation et acompte) reste seule ;
     · au Trône : qui vient pendant la saison, qui n'a pas encore réservé, la
       porte du message « retour au pays » (envoyé à la main, jamais par Meta)
       et sa ligne au journal des envois ;
     · à Ma Couronne : la carte de la saison, aux seules clientes de la diaspora.
   AUCUNE REMISE, AUCUN CADEAU, AUCUN PRIX NEUF : une attention ne se dit que
   si la direction l'écrit (`attention`, vide par défaut).
   Éprouvé par `scripts/verifie-le-retour-au-pays.mjs` (et `--prouve`). */
import { CRITERES_PROPOSES, classeLaCliente, ficheDuClassement, type ChoixDuParcours } from './classement-pur';
import { ECART_MIN, promesseDe, tracesDesEnvois } from './gerard-pur';
import { PLAFOND_DES_NOUVELLES_PAR_MOIS, nouvellesDuMois } from './accord-whatsapp-pur';

/* ⟨retour-au-pays⟩ */
/** Une fenêtre de la saison, en « MM-JJ » ; `au` avant `du` passe le 31 décembre. */
export type FenetreDuRetour = { du: string; au: string };
/** Le réglage de la saison, tel que la direction l'écrit (`mnd_settings.saisonDuRetour`). */
export type ReglageDuRetour = {
  fenetres?: FenetreDuRetour[];
  /** La saison éteinte : ni page, ni carte, ni liste. */
  eteinte?: boolean;
  /** L'acompte de la saison, en % de chaque geste réservé par ce parcours ; absent, 0 : la règle de la Maison. */
  acomptePct?: number;
  /** Une attention de la saison, en une phrase ; vide : rien n'est promis. */
  attention?: string;
};
/** Une saison datée : du premier au dernier jour, « AAAA-MM-JJ ». */
export type SaisonDuRetour = { du: string; au: string };
/** Les fenêtres par défaut : les fêtes (10 décembre au 15 janvier) et l'été (juillet et août). */
export const FENETRES_DU_RETOUR: readonly FenetreDuRetour[] = [{ du: '12-10', au: '01-15' }, { du: '07-01', au: '08-31' }];
/** Le nom du parcours, tel que le site l'envoie et que le serveur le lit. */
export const PARCOURS_DU_RETOUR = 'retour-au-pays';

const MOIS_JOUR = /^(\d{2})-(\d{2})$/;
const jourDuMoisValide = (mj: unknown): boolean => {
  const r = MOIS_JOUR.exec(String(mj ?? ''));
  if (!r) return false;
  const m = Number(r[1]);
  const j = Number(r[2]);
  const fin = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
  return j >= 1 && j <= fin;
};

/** Les fenêtres en vigueur : celles de la direction quand elles se lisent,
    sinon les défauts. Une saison éteinte n'a aucune fenêtre. */
export function fenetresDuRetour(reglage: unknown): FenetreDuRetour[] {
  const r = (reglage && typeof reglage === 'object' ? reglage : {}) as ReglageDuRetour;
  if (r.eteinte === true) return [];
  const lues = Array.isArray(r.fenetres)
    ? r.fenetres.filter((f) => f && jourDuMoisValide(f.du) && jourDuMoisValide(f.au)).map((f) => ({ du: f.du, au: f.au }))
    : [];
  return lues.length > 0 ? lues : FENETRES_DU_RETOUR.map((f) => ({ ...f }));
}

/** La fenêtre posée sur une année : celle qui passe le 31 décembre finit l'année suivante. */
const datee = (f: FenetreDuRetour, annee: number): SaisonDuRetour => ({
  du: `${annee}-${f.du}`,
  au: `${f.au >= f.du ? annee : annee + 1}-${f.au}`,
});

/** LA SAISON DU JOUR (« AAAA-MM-JJ », le jour de Cotonou) ; `null` hors saison. */
export function saisonDuJour(jour: string, reglage: unknown): SaisonDuRetour | null {
  const a = Number(String(jour).slice(0, 4));
  if (!Number.isFinite(a)) return null;
  for (const f of fenetresDuRetour(reglage)) {
    for (const annee of [a - 1, a]) {
      const s = datee(f, annee);
      if (jour >= s.du && jour <= s.au) return s;
    }
  }
  return null;
}

/** L'ACOMPTE DE LA SAISON. Les taux de la Maison (`depositPctByService`) tels
    quels, sauf pour une place prise PAR CE PARCOURS, un jour DE la saison,
    quand la direction a posé un taux : chaque geste porte alors au moins ce
    taux. Sans taux posé, rien ne change. */
export function tauxDeLaSaison(o: { reglage: unknown; parcours: unknown; jour: string; serviceIds: readonly string[]; tauxDeLaMaison: unknown }): unknown {
  if (o.parcours !== PARCOURS_DU_RETOUR || !saisonDuJour(o.jour, o.reglage)) return o.tauxDeLaMaison;
  const r = (o.reglage && typeof o.reglage === 'object' ? o.reglage : {}) as ReglageDuRetour;
  const pct = Number(r.acomptePct);
  if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return o.tauxDeLaMaison;
  const maison = o.tauxDeLaMaison && typeof o.tauxDeLaMaison === 'object' && !Array.isArray(o.tauxDeLaMaison)
    ? o.tauxDeLaMaison as Record<string, unknown> : {};
  const taux: Record<string, number> = {};
  for (const [id, v] of Object.entries(maison)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0 && n <= 100) taux[id] = n;
  }
  for (const id of o.serviceIds) taux[id] = Math.max(taux[id] ?? 0, pct);
  return taux;
}
/* ⟨/retour-au-pays⟩ */

/** LA PROCHAINE SAISON après ce jour (la plus proche qui commence après lui). */
export function prochaineSaison(jour: string, reglage: unknown): SaisonDuRetour | null {
  const a = Number(String(jour).slice(0, 4));
  if (!Number.isFinite(a)) return null;
  let mieux: SaisonDuRetour | null = null;
  for (const f of fenetresDuRetour(reglage)) {
    for (const annee of [a, a + 1]) {
      const s = datee(f, annee);
      if (s.du > jour && (!mieux || s.du < mieux.du)) mieux = s;
    }
  }
  return mieux;
}

/** La saison en cours, sinon la prochaine. */
export const saisonEnVue = (jour: string, reglage: unknown): SaisonDuRetour | null =>
  saisonDuJour(jour, reglage) ?? prochaineSaison(jour, reglage);

/** L'attention de la saison, quand la direction en a écrit une. */
export const attentionDuRetour = (reglage: unknown): string => {
  const r = (reglage && typeof reglage === 'object' ? reglage : {}) as ReglageDuRetour;
  return typeof r.attention === 'string' ? r.attention.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
};

/* ── LE SÉJOUR ─────────────────────────────────────────────────────── */
/** Un séjour à Cotonou : son arrivée et son départ, « AAAA-MM-JJ ». */
export type SejourACotonou = { du: string; au: string };
/** Un séjour ne dure pas plus de 120 jours : au-delà, ce n'est plus un séjour. */
export const SEJOUR_AU_PLUS_JOURS = 120;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const jourValide = (s: string): boolean => {
  if (!ISO.test(s)) return false;
  const t = Date.parse(`${s}T12:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
};
const ecart = (a: string, b: string): number => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const plus = (iso: string, n: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** LE SÉJOUR ÉCRIT DANS L'ADRESSE (« 2026-12-18.2027-01-05 ») : deux jours
    valides, l'arrivée avant le départ, 120 jours au plus. Sinon `null`. */
export function sejourLu(texte: unknown): SejourACotonou | null {
  const r = /^(\d{4}-\d{2}-\d{2})\.(\d{4}-\d{2}-\d{2})$/.exec(String(texte ?? '').trim());
  if (!r || !jourValide(r[1]) || !jourValide(r[2]) || r[1] > r[2] || ecart(r[1], r[2]) > SEJOUR_AU_PLUS_JOURS) return null;
  return { du: r[1], au: r[2] };
}
/** Le séjour, écrit pour l'adresse. */
export const sejourEcrit = (s: SejourACotonou): string => `${s.du}.${s.au}`;
/** Le séjour lu dans `?sejour=` d'une adresse. */
export const sejourDeLAdresse = (search: string): SejourACotonou | null => {
  try { return sejourLu(new URLSearchParams(search).get('sejour')); } catch { return null; }
};
/** Le jour est-il dans le séjour ? Sans séjour, tous les jours le sont. */
export const dansLeSejour = (s: SejourACotonou | null | undefined, iso: string): boolean =>
  !s || (iso >= s.du && iso <= s.au);
/** Le nombre de jours du séjour, arrivée et départ compris. */
export const joursDuSejour = (s: SejourACotonou): number => ecart(s.du, s.au) + 1;

/** LE JOUR OÙ UN JOUR S'OUVRE EN LIGNE. Le site réserve jusqu'au dernier jour
    du troisième mois qui suit (ce mois et les trois suivants, `pose_si_libre`) :
    un jour s'ouvre donc le 1er du mois, trois mois avant le sien. */
export function ouvertureEnLigne(jour: string): string {
  const a = Number(jour.slice(0, 4));
  const m = Number(jour.slice(5, 7)) - 1 - 3;
  const an = a + Math.floor(m / 12);
  const mo = ((m % 12) + 12) % 12 + 1;
  return `${an}-${String(mo).padStart(2, '0')}-01`;
}

/** CE QUI SE RÉSERVE DÉJÀ DE SON SÉJOUR, et ce qui s'ouvre plus tard.
    `horizon` : du jour de Cotonou au dernier jour réservable (`horizonDuSite`). */
export function partDuSejour(s: SejourACotonou, horizon: { du: string; au: string }): {
  reservable: SejourACotonou | null;
  plusTard: (SejourACotonou & { ouvreLe: string }) | null;
  passe: boolean;
} {
  const passe = s.au < horizon.du;
  const debut = s.du > horizon.du ? s.du : horizon.du;
  const fin = s.au < horizon.au ? s.au : horizon.au;
  const reservable = !passe && debut <= fin ? { du: debut, au: fin } : null;
  let plusTard: (SejourACotonou & { ouvreLe: string }) | null = null;
  if (s.au > horizon.au) {
    const du = s.du > horizon.au ? s.du : plus(horizon.au, 1);
    plusTard = { du, au: s.au, ouvreLe: ouvertureEnLigne(du) };
  }
  return { reservable, plusTard, passe };
}

/* ── LA DIASPORA ────────────────────────────────────────────────────── */
/** Ce qui dit où elle vit, sur sa fiche. */
export type FicheDuLieu = { id: string; name?: string; phone?: string; city?: string; diaspora?: boolean; parcours?: ChoixDuParcours };
/** ELLE VIT À L'ÉTRANGER : le lieu du classement (le choix de son dossier, la
    ville de sa fiche, la marque diaspora, l'indicatif), avec les critères
    proposés. C'est ce que lit Ma Couronne, qui ne voit pas les critères de la
    Maison ; le Trône lit, lui, le classement en vigueur. */
export function vitALEtranger(c: FicheDuLieu, aujourdhui: string): boolean {
  const f = ficheDuClassement({ id: c.id, name: c.name ?? '', phone: c.phone, city: c.city, diaspora: c.diaspora, parcours: c.parcours }, [], [], () => '', aujourdhui);
  return classeLaCliente(f, CRITERES_PROPOSES, [], aujourdhui).groupe === 'diaspora';
}

/** LA CARTE DE MA COURONNE : pendant la saison, à une cliente de la diaspora. */
export function carteDuRetour(c: FicheDuLieu | null | undefined, aujourdhui: string, reglage: unknown): SaisonDuRetour | null {
  if (!c) return null;
  const s = saisonDuJour(aujourdhui, reglage);
  return s && vitALEtranger(c, aujourdhui) ? s : null;
}

/* ── AU TRÔNE : QUI VIENT, QUI N'A PAS ENCORE RÉSERVÉ ───────────────── */
export type EnvoiLuDuRetour = {
  type?: string; clientId?: string; statut?: string; quand?: string; deposeLe?: string; genre?: string; envie?: string; reponse?: string; modele?: string; saison?: string;
};
export type ClienteDuRetour = {
  id: string; nom: string; stop: boolean; telephone: boolean;
  /** Le dernier message hors service parti vers elle, toutes voix (AAAA-MM-JJ). */
  dernierHorsService?: string;
};
export type RdvDuRetour = { clientId: string; date: string; time?: string; status: string };
export type RaisonDuSilence = 'stop' | 'sans-numero' | 'deja-ecrite' | 'plafond' | 'trop-tot';
export type PorteDuRetour = { ouverte: true } | { ouverte: false; raison: RaisonDuSilence };
export type LigneDuRetour = { clientId: string; nom: string; rdvs: { date: string; time: string }[]; porte?: PorteDuRetour };

export const RAISON_DU_SILENCE_DITE: Readonly<Record<RaisonDuSilence, string>> = {
  stop: 'elle a dit STOP',
  'sans-numero': 'pas de numéro sur sa fiche',
  'deja-ecrite': 'déjà écrite cette saison',
  plafond: 'deux nouvelles ces trente jours',
  'trop-tot': 'un message hors service il y a moins de quatorze jours',
};

/** Le type de la ligne au journal des envois. */
export const TYPE_DU_RETOUR = 'retour-au-pays';
const PAS_PARTI = /annul|ecart|écart|refus|echec|échec|perim|périm/i;

/** LA PORTE DU MESSAGE « RETOUR AU PAYS ». Il part À LA MAIN (le bouton
    WhatsApp du Trône), comme les relances de Perle : jamais seul par Meta,
    jamais après un STOP, une fois par saison, pas au-delà de deux nouvelles
    en trente jours (la promesse de l'accord), pas à moins de quatorze jours
    d'un autre message hors service. */
export function porteDuRetour(o: {
  cliente: ClienteDuRetour; saison: SaisonDuRetour; aujourdhui: string; envois: readonly EnvoiLuDuRetour[];
}): PorteDuRetour {
  const c = o.cliente;
  if (c.stop) return { ouverte: false, raison: 'stop' };
  if (!c.telephone) return { ouverte: false, raison: 'sans-numero' };
  const siens = o.envois.filter((e) => e.clientId === c.id);
  if (siens.some((e) => e.type === TYPE_DU_RETOUR && e.saison === o.saison.du && !PAS_PARTI.test(e.statut ?? ''))) {
    return { ouverte: false, raison: 'deja-ecrite' };
  }
  const finDuJour = Date.parse(`${o.aujourdhui}T23:59:59+01:00`);
  const dePerle = promesseDe({ traces: tracesDesEnvois(siens).get(c.id) ?? [] }, o.aujourdhui).deja;
  const autres = nouvellesDuMois(
    siens.filter((e) => e.type === TYPE_DU_RETOUR || e.type === 'campagne').map((e) => ({ genre: 'nouvelles', quand: e.deposeLe ?? e.quand ?? '', statut: e.statut ?? '' })),
    finDuJour,
  );
  if (dePerle + autres >= PLAFOND_DES_NOUVELLES_PAR_MOIS) return { ouverte: false, raison: 'plafond' };
  if (c.dernierHorsService && ecart(c.dernierHorsService, o.aujourdhui) < ECART_MIN) return { ouverte: false, raison: 'trop-tot' };
  return { ouverte: true };
}

/** LA LISTE DE LA SAISON : celles qui viennent (un rendez-vous confirmé ou en
    attente dans la saison), puis celles qui n'ont pas encore réservé, chacune
    avec la porte de son message. Les rendez-vous passés ne comptent pas comme
    « vient » : on regarde devant. */
export function listeDuRetour(o: {
  clientes: readonly ClienteDuRetour[]; rdvs: readonly RdvDuRetour[]; envois: readonly EnvoiLuDuRetour[];
  saison: SaisonDuRetour; aujourdhui: string;
}): { viennent: LigneDuRetour[]; attendues: LigneDuRetour[] } {
  const debut = o.aujourdhui > o.saison.du ? o.aujourdhui : o.saison.du;
  const parCliente = new Map<string, { date: string; time: string }[]>();
  for (const r of o.rdvs) {
    if (!(r.status === 'confirmé' || r.status === 'en attente')) continue;
    const d = String(r.date ?? '').slice(0, 10);
    if (d < debut || d > o.saison.au) continue;
    const l = parCliente.get(r.clientId) ?? [];
    l.push({ date: d, time: String(r.time ?? '') });
    parCliente.set(r.clientId, l);
  }
  const viennent: LigneDuRetour[] = [];
  const attendues: LigneDuRetour[] = [];
  for (const c of o.clientes) {
    const rdvs = (parCliente.get(c.id) ?? []).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    if (rdvs.length) viennent.push({ clientId: c.id, nom: c.nom, rdvs });
    else attendues.push({ clientId: c.id, nom: c.nom, rdvs: [], porte: porteDuRetour({ cliente: c, saison: o.saison, aujourdhui: o.aujourdhui, envois: o.envois }) });
  }
  viennent.sort((a, b) => (a.rdvs[0].date + a.rdvs[0].time).localeCompare(b.rdvs[0].date + b.rdvs[0].time) || a.nom.localeCompare(b.nom, 'fr'));
  attendues.sort((a, b) => Number(!!b.porte?.ouverte) - Number(!!a.porte?.ouverte) || a.nom.localeCompare(b.nom, 'fr'));
  return { viennent, attendues };
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 10 décembre » (l'année quand elle change ou qu'on la demande). */
export const jourDuRetourDit = (iso: string, annee = false): string => {
  const [a, m, j] = iso.split('-').map(Number);
  return `${j === 1 ? '1er' : j} ${MOIS[m - 1] ?? ''}${annee ? ` ${a}` : ''}`;
};
/** « du 10 décembre au 15 janvier ». */
export const saisonDite = (s: SaisonDuRetour): string => `du ${jourDuRetourDit(s.du)} au ${jourDuRetourDit(s.au)}`;

/** LE MESSAGE « RETOUR AU PAYS », écrit par la Maison (pas par l'IA) : son
    appel, la saison, le lien de la page, la fin. Sans signature : le Trône la
    pose une fois, par `signeLeMessage`. Aucune remise, aucun prix. */
export function messageDuRetour(o: { appel: string; saison: SaisonDuRetour; lien: string; attention?: string }): string {
  const a = o.appel.replace(/\s+/g, ' ').trim();
  const attention = (o.attention ?? '').replace(/\s+/g, ' ').trim();
  return [
    `Bonjour${a ? ` ${a}` : ''}, vous rentrez à Cotonou ${saisonDite(o.saison)} ?`,
    'La Maison vous garde votre place pendant votre séjour : vos dates, votre rituel, et vous réservez d’où vous êtes, aux heures de Cotonou.',
    ...(attention ? [attention] : []),
    o.lien,
  ].join('\n');
}

/** LA LIGNE AU JOURNAL DES ENVOIS : le message parti à la main, une fois par
    saison. Elle compte dans les quatorze jours de toutes les voix
    (`dernier-message-pur`) et dans la promesse des deux nouvelles. */
export function ligneDuRetour(o: { clientId: string; branchId: string; saison: SaisonDuRetour; maintenantIso: string; texte: string; par?: string }) {
  return {
    id: `retour-${o.saison.du}-${o.clientId}`,
    branchId: o.branchId, type: TYPE_DU_RETOUR, canal: 'wa-main' as const, statut: 'à-la-main', apptId: '',
    clientId: o.clientId, quand: o.maintenantIso, deposeLe: o.maintenantIso, genre: 'nouvelles', saison: o.saison.du, texte: o.texte,
    ...(o.par ? { par: o.par } : {}),
  };
}
