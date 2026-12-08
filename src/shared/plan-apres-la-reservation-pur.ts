/* ══ LE PLAN APRÈS LA RÉSERVATION · 1er décembre 2026 ═══════════════════
   « À chaque fois qu'un nouveau client contacte la maison et a fini de
   prendre son RDV, il faut automatiquement lui envoyer l'itinéraire de la
   maison. Ne pas attendre que le client demande » (Yéman).

   Jusqu'ici, seul le parcours à boutons de WhatsApp joignait le plan à sa
   confirmation. Opale ne l'envoyait que si son mot donnait l'adresse, et
   tout ce qui se réserve ailleurs (le Trône, le site, Ma Couronne, les
   assistants reliés) recevait la confirmation seule : la cliente demandait
   le chemin la veille, ou le jour même.

   DEUX PORTES, UNE RÈGLE :
     · Opale, dans la conversation (whatsapp-automate) : une réservation
       qu'elle pose pour qui ne connaît pas encore la Maison emporte le plan,
       par le code ;
     · toutes les autres (confirmation-rdv) : la confirmation partie, le plan
       la suit. Jamais avant elle : il se juge sur la ligne « envoyé » de la
       confirmation, que la salle d'attente l'ait portée ou non.

   À QUI : une nouvelle cliente, c'est-à-dire aucune venue honorée pour les
   têtes que la confirmation nomme (« l'itinéraire ne s'envoie qu'une fois
   pour les nouvelles clientes, jamais pour une ancienne cliente, elle
   connaît le lieu », Yéman, 1er novembre 2026). UNE FOIS PAR NUMÉRO : le
   plan déjà reçu (par Opale, par l'équipe, par ce balayage) ne repart pas.

   PAR OÙ : la fenêtre de WhatsApp ouverte (elle a écrit au numéro de la
   Maison depuis moins de 24 heures), l'image du plan et la ligne Google Maps,
   comme Opale. Fenêtre fermée, seul un modèle approuvé peut lui écrire : le
   modèle `plan_pour_venir` (en-tête image), quand son secret est posé ; sans
   lui, rien ne part, et le journal ne s'écrit pas.

   Recopié tel quel dans `confirmation-rdv` entre ses repères ;
   `verifie-le-plan-apres-la-reservation` tient la copie et la règle. */

/* ⟨plan-apres-la-reservation⟩ */
/** Le plan dessiné par la Maison (depuis Super U Akpakpa), celui d'Opale. */
export const PLAN_DE_LA_MAISON = 'https://maisonmnd.com/assets/itineraire/plan-depuis-super-u.png';
/** La page qui ouvre aussitôt Google Maps sur la porte de la Maison. */
export const CHEMIN_DE_LA_MAISON = 'https://maisonmnd.com/venir/';
/** La ligne du lien, mot pour mot celle d'Opale. */
export const LIGNE_DU_CHEMIN = `Maison MND sur Google Maps : ${CHEMIN_DE_LA_MAISON}`;
/** L'image, telle que le fil du Trône la dit (celle d'Opale aussi). */
export const TEXTE_DU_PLAN_AU_FIL = 'Le plan pour venir à la Maison (image)';
/** Le nom du modèle chez Meta, quand le secret n'en nomme pas un autre. */
export const MODELE_DU_PLAN = 'plan_pour_venir';
/** La fenêtre de WhatsApp : 24 heures après son dernier message ; une demi-heure de marge. */
export const FIL_OUVERT_MS = 23.5 * 3_600_000;
/** Une confirmation partie depuis plus longtemps ne se suit plus d'un plan. */
export const PLAN_APRES_CONFIRMATION_MS = 2 * 3_600_000;
/** Aux heures calmes, le plan ne suit qu'une confirmation toute fraîche. */
export const PLAN_AUX_HEURES_CALMES_MS = 20 * 60_000;
/** Les plans d'un passage, au plus. */
export const PLANS_PAR_PASSAGE = 5;

/** Le numéro réduit à sa clé : 229 et huit chiffres (comme `cle_du_numero_wa`). */
export function cleDuNumeroDuPlan(brut: unknown): string {
  let d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) d = d.slice(2);
  else if (!d.startsWith('229') && d.length === 10 && d.startsWith('01')) d = `229${d}`;
  else if (!d.startsWith('229') && d.length === 8) d = `22901${d}`;
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
}

/** Les formes sous lesquelles un numéro vit dans `messages_wa`. */
export function variantesDuNumeroDuPlan(brut: unknown): string[] {
  const k = cleDuNumeroDuPlan(brut);
  if (!k) return [];
  const formes = /^229\d{8}$/.test(k) ? [k, `22901${k.slice(3)}`] : [k];
  return formes.flatMap((f) => [f, `+${f}`]);
}

/** La ligne du journal : une par numéro, pour toujours. Vide sans numéro. */
export function idDuPlan(brut: unknown): string {
  const k = cleDuNumeroDuPlan(brut);
  return k ? `plan-${k}` : '';
}

/** UN MESSAGE DU FIL QUI PORTE DÉJÀ LE PLAN : l'image de la Maison (Opale,
    le parcours à boutons, ce balayage), le plan joint par l'équipe
    (Conversations, un envoi programmé), ou le modèle. Un message que
    WhatsApp n'a pas remis ne compte pas ; une phrase qui parle du plan sans
    le joindre non plus. */
export function porteDejaLePlan(m: {
  sens?: unknown; etat?: unknown; type?: unknown; lienImage?: unknown; texte?: unknown; modele?: unknown; piece?: { nom?: unknown } | null;
} | null | undefined): boolean {
  if (!m || m.sens !== 'sortant' || m.etat === 'non-remis') return false;
  if (String(m.modele ?? '') === MODELE_DU_PLAN) return true;
  if (/itineraire\/plan/i.test(String(m.lienImage ?? ''))) return true;
  if (m.type !== 'image' && m.type !== 'document') return false;
  return /plan[\s_-]+pour[\s_-]+venir|plan-depuis-super-u/i.test(`${String(m.texte ?? '')} ${String(m.piece?.nom ?? '')}`);
}

/** La minute de Cotonou (UTC+1, sans heure d'été), « AAAA-MM-JJ HH:MM ». */
const minuteDuSalonDuPlan = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

export type ConfirmationDuPlan = { type?: unknown; canal?: unknown; statut?: unknown; quand?: unknown };
export type RendezVousDuPlan = { status?: unknown; source?: unknown; date?: unknown; time?: unknown };
export type VerdictDuPlan =
  | { part: true; voie: 'fil-ouvert' | 'modele' }
  | { part: false; pourquoi: string };

/** LE PLAN SUIT-IL CETTE CONFIRMATION ? Dans l'ordre : la confirmation est
    partie, il y a moins de deux heures ; le rendez-vous tient, n'a pas été
    pris dans une conversation (Opale y donne son plan elle-même), et n'est
    pas passé ; elle n'est jamais venue ; son numéro n'a pas déjà le plan ;
    aux heures calmes, seulement juste après sa confirmation. Puis la voie :
    la fenêtre ouverte, sinon le modèle, sinon rien.
    CHEZ ELLE (8 décembre 2026, « Maison MND at your home ») : la Maison vient
    chez elle, le plan pour venir n'a pas de sens ; `aDomicile`, jugé par
    l'appelant (⟨at-your-home⟩ : le drapeau ou la prestation de déplacement),
    écarte le plan, la raison dite. Le journal `plan-<numéro>` ne s'écrit
    pas : une ligne « écarté » y verrouillerait le plan pour toujours, et
    elle peut venir à la Maison une autre fois. */
export function lePlanSuitLaConfirmation(o: {
  confirmation: ConfirmationDuPlan | null | undefined;
  rdv: RendezVousDuPlan | null | undefined;
  venues: number;
  dejaRecu: boolean;
  dernierEntrantMs: number | null | undefined;
  maintenantMs: number;
  calme: boolean;
  modele: string;
  /** Le rendez-vous est chez elle : pas de plan pour venir. Absent : à la Maison. */
  aDomicile?: boolean;
}): VerdictDuPlan {
  const c = o.confirmation;
  if (!c || c.type !== 'confirmation' || c.canal !== 'whatsapp' || c.statut !== 'envoyé') return { part: false, pourquoi: 'la confirmation n’est pas partie' };
  const partie = Date.parse(String(c.quand ?? ''));
  if (!Number.isFinite(partie) || !Number.isFinite(o.maintenantMs)) return { part: false, pourquoi: 'l’heure de la confirmation est illisible' };
  const depuis = o.maintenantMs - partie;
  if (depuis > PLAN_APRES_CONFIRMATION_MS || depuis < -5 * 60_000) return { part: false, pourquoi: 'la confirmation n’est pas récente' };
  const r = o.rdv;
  if (!r || r.status !== 'confirmé') return { part: false, pourquoi: 'le rendez-vous ne tient plus' };
  if (o.aDomicile === true) return { part: false, pourquoi: 'écarté : à domicile, la Maison vient chez elle' };
  if (r.source === 'whatsapp') return { part: false, pourquoi: 'pris dans la conversation : Opale y donne le plan' };
  const jour = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '';
  const heure = typeof r.time === 'string' && /^\d{2}:\d{2}$/.test(r.time) ? r.time : '';
  if (!jour || !heure || `${jour} ${heure}` <= minuteDuSalonDuPlan(o.maintenantMs)) return { part: false, pourquoi: 'le rendez-vous est passé' };
  if (!(o.venues === 0)) return { part: false, pourquoi: 'elle connaît déjà la Maison' };
  if (o.dejaRecu) return { part: false, pourquoi: 'le plan est déjà à ce numéro' };
  if (o.calme && depuis > PLAN_AUX_HEURES_CALMES_MS) return { part: false, pourquoi: 'heures calmes' };
  const entrant = Number(o.dernierEntrantMs);
  if (o.dernierEntrantMs != null && Number.isFinite(entrant) && o.maintenantMs - entrant < FIL_OUVERT_MS && entrant - o.maintenantMs < 5 * 60_000) {
    return { part: true, voie: 'fil-ouvert' };
  }
  if (String(o.modele ?? '').trim()) return { part: true, voie: 'modele' };
  return { part: false, pourquoi: 'fenêtre fermée, et le modèle du plan n’est pas encore posé' };
}

/** FENÊTRE OUVERTE : l'image, puis la ligne du lien, comme Opale. */
export function messagesDuPlan(numero: string): Record<string, unknown>[] {
  return [
    { messaging_product: 'whatsapp', recipient_type: 'individual', to: numero, type: 'image', image: { link: PLAN_DE_LA_MAISON } },
    { messaging_product: 'whatsapp', recipient_type: 'individual', to: numero, type: 'text', text: { body: LIGNE_DU_CHEMIN, preview_url: true } },
  ];
}

/** FENÊTRE FERMÉE : le modèle `plan_pour_venir`. L'en-tête porte le plan ;
    {{1}} l'appel (« Mme Awa »), {{2}} le moment, comme la confirmation ; le
    bouton « Ouvrir Google Maps » est fixe chez Meta. */
export function composantsDuPlan(o: { appel: string; quand: string }): unknown[] {
  return [
    { type: 'header', parameters: [{ type: 'image', image: { link: PLAN_DE_LA_MAISON } }] },
    { type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.quand }] },
  ];
}

/** Le modèle tel qu'elle le lit, pour le fil du Trône : le corps déposé chez Meta. */
export function texteDuModeleDuPlan(o: { appel: string; quand: string }): string {
  return `Bonjour ${o.appel}, voici le plan pour venir à la Maison MND. Votre rendez-vous : ${o.quand}. Le bouton ci-dessous ouvre la Maison sur Google Maps.`;
}
/* ⟨/plan-apres-la-reservation⟩ */
