/* ══ LA PROCHAINE ACTION · LE SOCLE · 1er décembre 2026 ═══════════════════
   « Repenser le CRM de Maison MND. Simplifier la navigation. Concevoir la
   fiche cliente autour de la prochaine action » (Yéman). Maquette
   1WmmpHvEWDaaiXe9G1e5mm, ses treize choix « oui » (collection `decisions`).

   CE FICHIER EST LE CONTRAT COMMUN DES QUATRE LOTS. Il ne lit aucun magasin :
   il dit ce qu'est une offre, une étape, une ACTION (une chose à faire pour une
   cliente, avec qui s'en occupe et pour quand), et les adresses qui relient les
   écrans. Aujourd'hui, la liste des clientes (« Ce qui l'attend »), la fiche
   (« demandes ouvertes ») et la rubrique Demandes lisent tous les mêmes
   actions : une seule règle, jamais deux.

   Qui écrit quoi :
   · les actions du jour (messages, rendez-vous, relances…) : `aujourdhui-pur.ts` ;
   · les actions des demandes (une par dossier ouvert) : `dossiers-pur.ts` ;
   · ici, seulement le tri, le retard, « mes actions » et la plus urgente. */

/* ── LES SIX OFFRES (choix C06) ─────────────────────────────────────────── */

export type Offre = 'creer' | 'reparer' | 'entretenir' | 'soins' | 'couleur' | 'kids';
export const OFFRES: readonly Offre[] = ['creer', 'reparer', 'entretenir', 'soins', 'couleur', 'kids'];
export const NOM_DE_L_OFFRE: Record<Offre, string> = {
  creer: 'Créer', reparer: 'Réparer', entretenir: 'Entretenir',
  soins: 'Soins', couleur: 'Couleur végétale', kids: 'MND Kids',
};
/* Les mêmes six clés que le site (`apps/revelateur/offres-de-la-maison.ts`,
   `CleDOffre`), et le même nom « Couleur végétale ». */

/** Les envies du site, rangées dans les six offres (C06) : Volume, Structure
    et « à défaire » vont dans Réparer ; Finition et Grands jours dans
    Entretenir ; Lavage et Hydratation dans Soins. Une envie créée plus tard
    par la direction, inconnue ici, ne range rien : l'équipe choisit. */
const OFFRE_DE_L_ENVIE: Record<string, Offre> = {
  creer: 'creer',
  reparer: 'reparer', volume: 'reparer', structure: 'reparer', defaire: 'reparer',
  finition: 'entretenir', entretien: 'entretenir', 'grands-jours': 'entretenir',
  lavage: 'soins', hydratation: 'soins',
  couleur: 'couleur',
  enfants: 'kids',
};
export const offreDeLEnvie = (envieId: string | undefined): Offre | undefined =>
  (envieId ? OFFRE_DE_L_ENVIE[envieId] : undefined);

/** La page d'où vient une demande du site dit son offre mieux que son besoin :
    /soins-locks/ et /couleur-locks/ arrivent toutes deux en « entretien ». */
const OFFRE_DE_LA_PAGE: Record<string, Offre> = {
  '/premiere-couronne/': 'creer',
  '/reparation-locks/': 'reparer',
  '/entretien-locks/': 'entretenir',
  '/soins-locks/': 'soins',
  '/couleur-locks/': 'couleur',
  '/mnd-kids/': 'kids',
};
export function offreDeLaDemande(d: { besoin?: string; page?: string; offre?: string; famille?: string }): Offre | undefined {
  if (d.offre && (OFFRES as readonly string[]).includes(d.offre)) return d.offre as Offre;
  /* La réservation du site ouvre les soins et la couleur par leur famille
     (`/reserver/?besoin=entretien&famille=soins`). */
  if (d.besoin === 'entretien' && (d.famille === 'soins' || d.famille === 'couleur')) return d.famille;
  const page = (d.page ?? '').split('?')[0];
  if (OFFRE_DE_LA_PAGE[page]) return OFFRE_DE_LA_PAGE[page];
  switch (d.besoin) {
    case 'creation': return 'creer';
    case 'reparation': return 'reparer';
    case 'entretien': return 'entretenir';
    case 'enfant': return 'kids';
    default: return undefined;
  }
}

/* ── LES ÉTAPES D'UNE DEMANDE (choix C08) ───────────────────────────────── */

export type Etape =
  | 'recue' | 'a-verifier' | 'visio-a-planifier' | 'visio-planifiee'
  | 'devis-a-preparer' | 'devis-envoye' | 'seance-a-planifier'
  | 'rdv-confirme' | 'suivi' | 'close';
export const ETAPES: readonly Etape[] = [
  'recue', 'a-verifier', 'visio-a-planifier', 'visio-planifiee',
  'devis-a-preparer', 'devis-envoye', 'seance-a-planifier', 'rdv-confirme', 'suivi', 'close',
];
export const NOM_DE_L_ETAPE: Record<Etape, string> = {
  recue: 'Demande reçue',
  'a-verifier': 'À vérifier',
  'visio-a-planifier': 'Visio à planifier',
  'visio-planifiee': 'Visio planifiée',
  'devis-a-preparer': 'Devis à préparer',
  'devis-envoye': 'Devis envoyé',
  'seance-a-planifier': 'Séance à planifier',
  'rdv-confirme': 'Rendez-vous confirmé',
  suivi: 'Suivi',
  close: 'Close',
};
/** Qui doit agir à cette étape : la Maison (elle remonte dans Aujourd'hui),
    la cliente (on attend sa réponse), ou personne (tout est posé). */
export type QuiAgit = 'maison' | 'cliente' | 'personne';
export const QUI_AGIT: Record<Etape, QuiAgit> = {
  recue: 'maison', 'a-verifier': 'maison', 'visio-a-planifier': 'maison',
  'visio-planifiee': 'personne', 'devis-a-preparer': 'maison', 'devis-envoye': 'cliente',
  'seance-a-planifier': 'maison', 'rdv-confirme': 'personne', suivi: 'maison', close: 'personne',
};

/* ── LES DÉLAIS (choix C05) ─────────────────────────────────────────────── */

const HEURE_MS = 3_600_000;
const JOUR_MS = 86_400_000;
export const DELAIS = {
  /** Un message de cliente : une heure. */
  messageMs: HEURE_MS,
  /** Un devis promis après la visio : 48 heures. */
  devisApresVisioMs: 48 * HEURE_MS,
  /** Un devis envoyé sans réponse : relance à 3 jours. */
  relanceDevisMs: 3 * JOUR_MS,
  /** Au-delà, une action se range sous « Plus ancien » (le ménage : voir
      `plusAnciennes`). Choix de la session, dit à Yéman. */
  ancienneMs: 45 * JOUR_MS,
} as const;

/** Une nouvelle demande : la journée. L'échéance est la fin du jour de son
    arrivée, à 20 h 30 heure de Cotonou (la fermeture la plus tardive). */
export function finDeJournee(depuisIso: string): string {
  const d = new Date(depuisIso);
  if (Number.isNaN(d.getTime())) return depuisIso;
  /* Cotonou est à UTC+1 toute l'année : 20 h 30 là-bas = 19 h 30 UTC. */
  const fin = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 19, 30);
  /* Arrivée après la fermeture : elle se traite le lendemain. */
  return new Date(d.getTime() > fin ? fin + JOUR_MS : fin).toISOString();
}
export const plus = (iso: string, ms: number): string => new Date(new Date(iso).getTime() + ms).toISOString();

/* ── UNE ACTION ─────────────────────────────────────────────────────────── */

export type SorteDAction =
  | 'message'       // une cliente attend une réponse
  | 'demande'       // un dossier ouvert (dossiers-pur)
  | 'rendez-vous'   // un rendez-vous du jour, à préparer ou à encaisser
  | 'reprogrammer'  // une place libérée
  | 'point'         // un reste dû
  | 'relance'       // une relance arrivée à échéance
  | 'envoi'         // un envoi retenu qui attend un oui
  | 'attente'       // la liste d'attente
  | 'encaissement'  // une boîte du bureau d'Opale (25 décembre 2026) : de l'argent, ne se range pas à la main
  | 'autre';

export type Action = {
  /** Stable d'un rendu à l'autre : `${sorte}:${identifiant}`. Sert de clé
      aux prises (« Je m'en occupe ») et au repli. */
  cle: string;
  sorte: SorteDAction;
  clientId?: string;
  /** La cliente, telle que l'écran l'affiche. */
  nom: string;
  offre?: Offre;
  /** Ce qu'il faut faire, en verbe : « Préparer le devis ». */
  quoi: string;
  /** Une ligne de contexte : « Visio tenue samedi, solution notée ». */
  detail?: string;
  /** La pastille, quand l'état compte plus que le verbe : « Devis à préparer ». */
  etat?: string;
  /** ISO. Absent : pas de délai. */
  echeance?: string;
  /** Le nom tel que l'équipe le lit. Absent : « À attribuer ». */
  responsable?: string;
  /** Pour un rendez-vous : le maître posé (Team, Expert). Choix C04. */
  maitre?: string;
  /** Le geste de la ligne : un libellé et une adresse du Trône (voir `VERS`). */
  geste: { libelle: string; vers: string };
  /** Le dossier qui la porte, quand il y en a un. */
  dossierId?: string;
  /** ISO : ce qui l'a fait naître. Sert au rangement « Plus ancien ». */
  depuis?: string;
  /** Un rendez-vous du jour (la seconde liste d'Aujourd'hui). */
  heure?: string;
};

export const enRetard = (a: Pick<Action, 'echeance'>, maintenant: number): boolean =>
  !!a.echeance && new Date(a.echeance).getTime() < maintenant;

/** De combien, en mots courts : « 1 h 20 », « 2 jours ». */
export function retardDit(a: Pick<Action, 'echeance'>, maintenant: number): string {
  if (!a.echeance) return '';
  const ms = maintenant - new Date(a.echeance).getTime();
  if (!(ms > 0)) return '';
  if (ms < HEURE_MS) return `${Math.max(1, Math.round(ms / 60_000))} min`;
  if (ms < JOUR_MS) {
    const h = Math.floor(ms / HEURE_MS);
    const m = Math.round((ms - h * HEURE_MS) / 60_000);
    return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
  }
  const j = Math.floor(ms / JOUR_MS);
  return j === 1 ? '1 jour' : `${j} jours`;
}

/** L'ordre d'Aujourd'hui : en retard d'abord (le plus ancien retard en tête),
    puis par échéance, puis celles sans échéance par ancienneté. */
export function trieLesActions(liste: readonly Action[], maintenant: number): Action[] {
  const t = (iso?: string) => (iso ? new Date(iso).getTime() : Number.POSITIVE_INFINITY);
  return [...liste].sort((a, b) => {
    const ra = enRetard(a, maintenant), rb = enRetard(b, maintenant);
    if (ra !== rb) return ra ? -1 : 1;
    const ea = t(a.echeance), eb = t(b.echeance);
    if (ea !== eb) return ea - eb;
    return t(a.depuis) - t(b.depuis) || a.cle.localeCompare(b.cle);
  });
}

const plat = (s: string | undefined) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** « Mes actions » (C04) : les miennes, et ce que personne n'a encore pris.
    Le nom se compare sans accents ni majuscules, et le prénom seul suffit
    (« Yéman » tient « Yéman Boya »). */
export function estAMoi(responsable: string | undefined, moi: string | undefined): boolean {
  const r = plat(responsable), m = plat(moi);
  if (!r || !m) return false;
  return r === m || r.split(/\s+/)[0] === m.split(/\s+/)[0];
}
export const mesActions = (liste: readonly Action[], moi: string | undefined): Action[] =>
  liste.filter((a) => a.sorte !== 'rendez-vous' && (!a.responsable || estAMoi(a.responsable, moi)));

/** « Ce qui l'attend » : l'action la plus pressante d'une cliente, ou rien. */
export function ceQuiAttend(liste: readonly Action[], clientId: string, maintenant: number): Action | undefined {
  return trieLesActions(liste.filter((a) => a.clientId === clientId), maintenant)[0];
}

/** Le ménage sans corvée : ce qui traîne depuis plus de 45 jours sans échéance
    proche quitte la liste principale et se range, replié, sous « Plus ancien ». */
export function plusAnciennes(liste: readonly Action[], maintenant: number): { recentes: Action[]; anciennes: Action[] } {
  const recentes: Action[] = [], anciennes: Action[] = [];
  for (const a of liste) {
    const age = a.depuis ? maintenant - new Date(a.depuis).getTime() : 0;
    (age > DELAIS.ancienneMs && a.sorte !== 'rendez-vous' ? anciennes : recentes).push(a);
  }
  return { recentes, anciennes };
}

/* ── LES ADRESSES QUI RELIENT LES ÉCRANS ─────────────────────────────────
   Chaque lot honore les siennes. Une adresse dont l'écran ne sait pas encore
   lire un paramètre ouvre au moins l'écran : rien ne casse. */
const q = (o: Record<string, string | undefined>) => {
  const p = Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`);
  return p.length ? `?${p.join('&')}` : '';
};
export const VERS = {
  aujourdhui: () => '/aujourdhui',
  /** Lot 2 : la fiche en page. `?id=` existe déjà. */
  fiche: (clientId: string) => `/customers${q({ id: clientId })}`,
  /** Lot 3 : une demande, et une demande à créer (cliente remplie). */
  demande: (id: string) => `/demandes${q({ d: id })}`,
  nouvelleDemande: (clientId?: string) => `/demandes${q({ nouvelle: '1', client: clientId })}`,
  /** Lot 1 : un rendez-vous à ouvrir, un rendez-vous à créer (cliente remplie). */
  rendezVous: (rdvId: string) => `/calendrier${q({ rdv: rdvId })}`,
  /** Un rendez-vous à confirmer (10 décembre 2026) : Aujourd'hui le confirme
      d'un toucher ; ailleurs, l'adresse ouvre le rendez-vous. */
  confirmerLeRendezVous: (rdvId: string) => `/calendrier${q({ rdv: rdvId, confirmer: '1' })}`,
  nouveauRendezVous: (clientId?: string, serviceIds?: string[], dossierId?: string) =>
    `/calendrier${q({ nouveau: '1', client: clientId, services: serviceIds?.join(','), dossier: dossierId })}`,
  /** Suggérer un rendez-vous (2 décembre 2026) : sa fiche, la carte ouverte. */
  suggerer: (clientId: string) => `/customers${q({ id: clientId, suggerer: '1' })}`,
  /** Lot 4 : un devis à préparer pour une demande, un devis à ouvrir. */
  nouveauDevis: (clientId?: string, dossierId?: string) => `/factures${q({ nouveau: 'devis', client: clientId, dossier: dossierId })}`,
  devis: (devisId: string) => `/factures${q({ id: devisId })}`,
  /** Existant : la conversation d'un numéro. */
  conversation: (numero: string) => `/conversations${q({ n: numero })}`,
  /** La Caisse s'ouvre sur une vente (les Portes du paiement, P2) : le
      rendez-vous, la cliente, ou le reste d'une pièce (P7). Le retour vers
      l'écran de départ passe par l'état de la navigation : `{ retour }`. */
  encaisser: (rdvId?: string) => `/caisse${q({ rdv: rdvId })}`,
  encaisserPour: (clientId: string) => `/caisse${q({ client: clientId })}`,
  /** Le reste d'une pièce (V4, 10 décembre 2026) ; `moyen: 'avoir'` : la
      tuile Avoir choisie d'office (« Solder par l'avoir », depuis Comptes). */
  encaisserLaPiece: (pieceId: string, moyen?: 'avoir') => `/caisse${q({ facture: pieceId, moyen })}`,
  /** Une échéance de formule, une carte cadeau (une carte « à régler », ou
      « neuve » qui naît à l'encaissement), un avoir à verser (sur son compte,
      ou sur la Cagnotte du Foyer) : les Portes du paiement, V5, 14 décembre 2026. */
  encaisserLEcheance: (subId: string) => `/caisse${q({ formule: subId })}`,
  /** Le repas d'un rendez-vous, payé seul, d'avance (21 décembre 2026). */
  encaisserLeRepas: (rdvId: string) => `/caisse${q({ repas: rdvId })}`,
  encaisserLaCarte: (carteId: string | 'neuve', clientId?: string) => `/caisse${q({ carte: carteId, client: clientId })}`,
  verserUnAvoir: (clientId: string, cagnotteId?: string, foyerId?: string) => `/caisse${q({ avoir: clientId, cagnotte: cagnotteId, foyer: foyerId })}`,
} as const;
