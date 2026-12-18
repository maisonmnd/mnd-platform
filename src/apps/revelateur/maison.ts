import type { ExceptionDHoraire, HeureDeLaSemaine } from '../../shared/agenda-pur';
import type { Besoin } from '../../shared/qualification';
import { offresDuTrottoir, type HeuresDeLaVenue } from '../../shared/offres-pur';
import { COMMUN } from './contenu';

/* CE QUE LE SITE SAIT DE LA MAISON, SANS COMPTE — 17 septembre 2026.

   Les pages sont statiques ; ce qui vit (le numéro WhatsApp, la fiche
   Google, les avis) se lit ici par la clé publique, dans les seules tables
   ouvertes à l'anonyme : `branches` (0006) et le document `mnd_avis_google`
   (0108). Rien d'autre. Ce module n'importe pas la synchronisation : une
   page publique se charge en un instant, même sur réseau faible. */

export type Maison = {
  branchId: string;
  nom: string;
  ville: string;
  /** Le numéro WhatsApp de la Maison, chiffres seuls, tel que wa.me l'attend. */
  whatsapp: string;
  /** Le même numéro, tel que la Maison l'écrit : c'est celui qu'on affiche. */
  telephone: string;
  /** La devise de la branche : elle habille les prix du calendrier. */
  devise: string;
  fiche?: string;
};

export type AvisGoogle = {
  note: number;
  nombre: number;
  avis: { auteur: string; note: number; texte: string; quand: string; photo?: string }[];
  fiche: string;
  ecrire: string;
};

const CLE = 'mnd_site_maison';

/* Le client Supabase ne se charge qu'à la première lecture : une page qui
   ne fait que se lire n'en a pas besoin, et ne le télécharge pas. */
export const client = () => import('../../shared/supabase').then((m) => m.supabase);

let promesse: Promise<Maison | null> | null = null;

export function maison(): Promise<Maison | null> {
  if (promesse) return promesse;
  promesse = (async () => {
    try {
      const gardee = sessionStorage.getItem(CLE);
      if (gardee) return JSON.parse(gardee) as Maison;
    } catch { /* pas de session : on lit la base */ }
    const supabase = await client();
    if (!supabase) return null;
    const { data } = await supabase.from('branches').select('id,data');
    type Ligne = { id: string; data?: { name?: string; city?: string; phone?: string; whatsapp?: string; mapsUrl?: string; currency?: string; flagship?: boolean; status?: string } };
    const lignes = (data ?? []) as Ligne[];
    const b = lignes.find((l) => l.data?.flagship && l.data?.status !== 'paused') ?? lignes[0];
    if (!b) return null;
    const m: Maison = {
      branchId: b.id,
      nom: b.data?.name ?? 'Maison MND',
      ville: b.data?.city ?? '',
      /* LE WHATSAPP DE LA MAISON EST LE NUMÉRO DU REGISTRE — 28 septembre 2026.
         « Quand on coche ce bouton, le message doit venir sur le 01 51 99 77 99
         et ouvrir une nouvelle conversation » (Yéman). Jusqu'ici le site
         réécrivait ses liens vers le téléphone de la branche (01 96 75 60 62) ;
         c'est le registre, relié aux Conversations du Trône, qui reçoit. Une
         branche peut porter son propre `whatsapp` ; sans lui, le registre. */
      whatsapp: (b.data?.whatsapp ?? COMMUN.editeur.telephone).replace(/\D/g, ''),
      telephone: (b.data?.phone ?? '').trim(),
      devise: b.data?.currency || 'XOF',
      fiche: b.data?.mapsUrl || undefined,
    };
    try { sessionStorage.setItem(CLE, JSON.stringify(m)); } catch { /* tant pis */ }
    return m;
  })();
  return promesse;
}

/* LES HEURES, LUES SEULES — 21 septembre 2026. La page contact les affiche
   sans tirer tout l'agenda de réservation (cinq tables) : une seule requête,
   sur les deux documents qui portent la semaine et ses exceptions. Les mêmes
   clefs que `agendaDeLaMaison`, donc la même vérité. */
export type HeuresDeLaMaison = { semaine: HeureDeLaSemaine[]; exceptions: ExceptionDHoraire[] };

let heures: Promise<HeuresDeLaMaison> | null = null;

export function heuresDeLaMaison(): Promise<HeuresDeLaMaison> {
  if (heures) return heures;
  heures = (async () => {
    const vide: HeuresDeLaMaison = { semaine: [], exceptions: [] };
    const supabase = await client();
    if (!supabase) return vide;
    const { data } = await supabase.from('documents').select('key,data')
      .in('key', ['mnd_settings', 'mnd_horaires_exceptions']);
    const docs = (data ?? []) as { key: string; data?: unknown }[];
    const reglages = docs.find((d) => d.key === 'mnd_settings')?.data as { hours?: HeureDeLaSemaine[] } | undefined;
    const exceptions = docs.find((d) => d.key === 'mnd_horaires_exceptions')?.data;
    return {
      semaine: Array.isArray(reglages?.hours) ? reglages.hours : [],
      exceptions: Array.isArray(exceptions) ? exceptions as ExceptionDHoraire[] : [],
    };
  })();
  return heures;
}

/** LE CHOIX DE LA MAISON — 10 octobre 2026 : les clés des avis cochés au
    Trône, lues dans `mnd_vitrine_config` (lisible sans compte). Une lecture
    ratée rend un choix vide : le site montre alors les avis de Google. */
export async function avisChoisis(): Promise<string[]> {
  const supabase = await client();
  if (!supabase) return [];
  const { data } = await supabase.from('documents').select('data').eq('key', 'mnd_vitrine_config').maybeSingle();
  const liste = (data as { data?: { avisChoisis?: unknown } } | null)?.data?.avisChoisis;
  return Array.isArray(liste) ? liste.filter((c): c is string => typeof c === 'string') : [];
}

/** LES AVIS COPIÉS PAR LA MAISON — 26 octobre 2026 : ceux que la rubrique
    « Les avis Google » du Trône coche parmi tous ceux de la fiche, dans le
    même document que le choix par clés. Une lecture ratée rend une liste
    vide : le site revient au choix par clés, puis à ceux de Google. */
export async function avisDuSite(): Promise<unknown[]> {
  const supabase = await client();
  if (!supabase) return [];
  const { data } = await supabase.from('documents').select('data').eq('key', 'mnd_vitrine_config').maybeSingle();
  const liste = (data as { data?: { avisDuSite?: unknown } } | null)?.data?.avisDuSite;
  return Array.isArray(liste) ? liste : [];
}

export async function avisGoogle(): Promise<AvisGoogle | null> {
  const supabase = await client();
  if (!supabase) return null;
  const { data } = await supabase.from('documents').select('data').eq('key', 'mnd_avis_google').maybeSingle();
  const d = (data as { data?: AvisGoogle } | null)?.data;
  return d && Number(d.note) > 0 ? d : null;
}

/** UNE OFFRE, VUE DU TROTTOIR — 18 septembre 2026. La Maison compose ses
    offres au Trône ; le site n'en lit qu'une part, et seulement celles
    qu'elle a ACTIVÉES. Une offre qui dort ne sort jamais de la Maison.

    `mnd_offers` est dans la liste blanche de lecture publique depuis 0006 :
    aucune migration n'est nécessaire. La forme est déclarée ici plutôt
    qu'importée, pour la même raison que le reste de ce module, ne pas tirer
    la synchronisation de l'ERP dans une page qui doit s'ouvrir vite. */
export type OffreDuSite = {
  id: string;
  branchId: string;
  title: string;
  tag: string;
  deal: string;
  sub: string;
  active: boolean;
  du?: string;
  au?: string;
  vitrine?: boolean;
  parcours?: string;
  bouton?: string;
  conditions?: string;
  /* LE CODE DE L'OFFRE — 24 septembre 2026. La carte l'écrit, le bouton
     l'emporte dans l'adresse, la réservation le trouve rempli. */
  code?: string;
  discountPct?: number;
  serviceIds?: string[];
  /* LES JOURS DE LA VENUE — 2 novembre 2026 : l'offre ne vaut que pour une
     venue ces jours-là (« Le mercredi de la Maison »), voir offres-pur. */
  joursDeLaVenue?: string[];
  /* LES PLACES LIMITÉES — 4 novembre 2026 : des places par jour de la venue,
     un jour vide seulement, un horizon. Réglages de la Maison (Système ›
     Paramètres) ; le site ne les compte pas lui-même, il lit les places
     déjà comptées par la base (`placesDeLaRemise`, agenda.ts). Une offre à
     places n'a pas de code à taper : la remise se pose avec la place. */
  placesParJour?: number;
  jourVideSeulement?: boolean;
  horizonJours?: number;
  /* LES HEURES DE LA VENUE — 18 décembre 2026 (« le mercredi et le samedi de
     16h à 18h », Yéman) : l'heure où le rendez-vous COMMENCE, `de` comprise,
     `a` exclue (`lHeureTombeBien`, offres-pur). Absentes, l'offre vaut toute
     la journée, comme avant. Un réglage de la Maison, jamais une constante. */
  heuresDeLaVenue?: HeuresDeLaVenue | null;
};

export async function offresDuSite(): Promise<OffreDuSite[]> {
  const supabase = await client();
  if (!supabase) return [];
  const { data } = await supabase.from('documents').select('data').eq('key', 'mnd_offers').maybeSingle();
  /* LA VITRINE PASSE SANS DATES (22 septembre 2026) : une offre permanente
     dit comment la Maison accueille, elle n'a pas de saison. Le drapeau se
     coche au Trône ; sans lui, une offre sans dates reste ce qu'elle était,
     une heure creuse de Ma Couronne, invisible ici. La règle est dans
     `offres-pur.ts` depuis le 24 septembre : la construction la lit aussi. */
  return offresDuTrottoir<OffreDuSite>((data as { data?: unknown } | null)?.data);
}

/** Le lien WhatsApp d'un parcours : le numéro de la Maison quand on le
    connaît, sinon WhatsApp s'ouvre avec le message et laisse choisir. */
export function lienWhatsApp(numero: string, message: string): string {
  const texte = encodeURIComponent(message);
  return numero ? `https://wa.me/${numero}?text=${texte}` : `https://wa.me/?text=${texte}`;
}

export type { Besoin };
