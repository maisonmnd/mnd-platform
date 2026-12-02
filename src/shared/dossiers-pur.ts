/* ══ LES DEMANDES DE LA MAISON (DOSSIERS) · 1er décembre 2026 ═════════════
   Lot 3 de « La prochaine action » (maquette validée, choix C04 à C09).

   Un dossier, c'est un projet d'une cliente, de sa première question au suivi :
   une cliente peut en avoir plusieurs en même temps (un entretien confirmé et
   une réparation qui attend son devis). Chacun garde sa propre étape, ses
   réponses, son responsable, ses rendez-vous, son devis et sa prochaine action.
   Il est porté par une ligne de la table `demandes` (choix C07 : tout ce qui
   arrive du site ou de WhatsApp en ouvre un).

   CE QUI N'A PAS ENCORE SA LIGNE. Une consultation du site (`consultations_
   queue`) et une visio réservée sans consultation n'écrivent rien dans
   `demandes` : elles font un dossier VIRTUEL, d'identifiant stable
   (`dem-cons-<id>`, `dem-visio-<id>`). Le premier geste de l'équipe (la prise,
   l'étape choisie, une note, la clôture) lui écrit sa ligne
   (`ligneDuDossierVirtuel`), sous le même identifiant : l'adresse ne change pas.

   L'ÉTAPE SE DÉDUIT DES OBJETS LIÉS, jamais d'un statut tapé : la visio (et
   son résumé), le devis, les rendez-vous. L'équipe ne choisit l'étape que
   quand rien ne la déduit : c'est « À vérifier », où elle choisit la suite
   (Retouche, Visio, Consultation privée, C09).

   LE RATTACHEMENT. Une demande va à la fiche qui porte le même numéro. Deux
   fiches possibles, ou un homonyme : le dossier passe « À vérifier » et montre
   les fiches candidates ; l'équipe dit « C'est elle » ou « Nouvelle fiche ».
   Jamais de fusion. MND Kids : le dossier d'un enfant va au parent qui règle
   (`clientId`), l'enfant est dit dans `pour`.

   MODULE PUR : ni magasin, ni réseau, ni horloge (l'instant entre par
   `maintenant`). `apps/trone/prochaine-action/useDossiers.ts` le nourrit ;
   `scripts/verifie-les-dossiers.mjs` l'éprouve (et `--prouve`). */
import type { Action, Etape, Offre, QuiAgit } from './prochaine-action-pur';
import {
  DELAIS, NOM_DE_L_ETAPE, NOM_DE_L_OFFRE, OFFRES, QUI_AGIT, VERS, estAMoi, finDeJournee,
  offreDeLaDemande, offreDeLEnvie, plus,
} from './prochaine-action-pur';
import type { Prise } from './qui-tient-pur';
import type { Demande } from './demandes';
import { numeroWa } from './numero-wa-pur';
import { estAReprogrammer } from './a-reprogrammer-pur';
import { lignesDeSaFiche } from './lecture-de-la-maison-pur';
import { lectureDite, priveeObligatoire, type ResumeDeLaVisio } from './visio-pur';
import { idDuRdvDeLaPrivee } from './consultation-privee-pur';
import { estMineur } from './clients-pur';
import { refusDit, relanceDuDevisDue } from './devis-lisible-pur';

/* ── LE CONTRAT (socle, lu par les lots 1 et 2) ─────────────────────────── */

export type Dossier = {
  /** L'identifiant de la ligne `demandes` qui le porte (ou qui la portera, s'il est virtuel). */
  id: string;
  clientId?: string;
  /** La cliente, telle que l'écran l'affiche (le parent pour MND Kids, avec `pour`). */
  nom: string;
  /** MND Kids : l'enfant pour qui c'est. */
  pour?: string;
  offre?: Offre;
  /** Ce qu'elle veut, en une ligne : « Retrouver du volume au sommet ». */
  titre: string;
  etape: Etape;
  /** Ce qu'elle attend, en mots : « Son devis, promis sous 48 h ». */
  attend: string;
  /** Ce que la Maison doit faire maintenant ; absent quand c'est à elle ou que tout est posé. */
  aFaire?: string;
  /** Le nom tel que l'équipe le lit ; absent : « À attribuer ». */
  responsable?: string;
  echeance?: string;
  /** ISO : l'arrivée de la demande. */
  depuis: string;
  /** Ce qui lui a été dit ou promis (le résumé de la visio, le devis envoyé). */
  promis?: string;
  liens: { consultationId?: string; visioId?: string; devisId?: string; rdvIds: string[] };

  /* ── Ajouts du lot 3, tous facultatifs : rien de ce qui précède ne change. ── */
  /** Qui doit agir maintenant, quand l'étape seule ne le dit pas (une place
      tenue : c'est à elle ; une réservation de Réparer à relire : à la Maison).
      Absent : `QUI_AGIT[etape]`. Lire par `quiAgitDans`. */
  qui?: QuiAgit;
  /** Le mot de la pastille quand il n'est pas le nom de l'étape (« Place tenue », « À reprogrammer »). */
  pastille?: string;
  /** Pas encore de ligne `demandes` : une consultation ou une visio du site. */
  virtuel?: boolean;
  /** D'où elle vient. */
  source?: 'site' | 'whatsapp' | 'consultation' | 'visio' | 'trone';
  /** Son numéro, tel que la demande le porte. */
  telephone?: string;
  /** Les fiches possibles, quand le rattachement hésite (« À vérifier »). */
  candidats?: { id: string; nom: string; pourquoi: string }[];
  /** Ce qui manque pour décider, précisément (« son nombre de locks »). */
  manque?: string[];
  /** Ses réponses sur le site, en mots : [la question, sa réponse]. */
  reponses?: [string, string][];
  /** Ce qui s'est passé, le plus récent d'abord : ce que les objets disent, et les gestes de l'équipe. */
  journal?: EntreeDuJournal[];
  /** Les prestations à planifier (le rituel proposé, la place demandée). */
  serviceIds?: string[];
  /** Close : pourquoi, et si elle s'est close seule (après la séance). */
  cloture?: { le?: string; dit: string; seule: boolean };
  /** La ligne d'action : le verbe, le contexte, le bouton et son adresse. Présente quand la Maison doit agir. */
  geste?: { quoi: string; detail?: string; libelle: string; vers: string };
  /** Le devis lié, pour l'écran (son numéro, son état). */
  devis?: { id: string; numero?: string; statut: string };
  /** La visio liée, pour l'écran. */
  visio?: { id: string; debut: string; statut: string; aNoter: boolean };
};

/* ── CE QUE L'ÉQUIPE ÉCRIT DANS `demandes.data` ────────────────────────── */

export type GesteDuJournal =
  | 'ouverte' | 'prise' | 'confiee' | 'rendue' | 'suite' | 'note' | 'relue'
  | 'relance' | 'visio-proposee' | 'close' | 'rouverte' | 'rattachee' | 'fiche' | 'supprimee';
/** Une ligne du journal : quand, qui, quoi. `geste` : ce que l'équipe a fait (absent : ce que disent les objets). */
export type EntreeDuJournal = { le: string; par?: string; quoi: string; geste?: GesteDuJournal };

/** La suite choisie quand rien ne la déduit (C09) : la Retouche, la visio, la consultation privée, ou le devis. */
export type SuiteChoisie = 'retouche' | 'visio' | 'privee' | 'devis';
export type EtapeChoisie = { etape: Etape; suite?: SuiteChoisie; serviceIds?: string[]; le: string; par?: string };
export const SUITES_CHOISIES: readonly { id: SuiteChoisie; dit: string; etape: Etape }[] = [
  { id: 'retouche', dit: 'Retouche', etape: 'seance-a-planifier' },
  { id: 'visio', dit: 'Visio', etape: 'visio-a-planifier' },
  { id: 'privee', dit: 'Consultation privée', etape: 'seance-a-planifier' },
];

export type RaisonDeCloture = 'fait' | 'sans-suite' | 'injoignable' | 'doublon' | 'essai' | 'autre';
export const RAISONS_DE_CLOTURE: readonly { id: RaisonDeCloture; dit: string }[] = [
  { id: 'fait', dit: 'Tout est fait' },
  { id: 'sans-suite', dit: 'Elle ne donne pas suite' },
  { id: 'injoignable', dit: 'Injoignable' },
  { id: 'doublon', dit: 'Doublon' },
  { id: 'essai', dit: 'Essai' },
  { id: 'autre', dit: 'Autre raison' },
];
/** La clôture écrite par l'équipe. `statutAvant` : le statut d'avant, rendu à la réouverture. */
export type Cloture = { le: string; raison: RaisonDeCloture; par?: string; mot?: string; statutAvant?: Demande['statut'] };

/** Une ligne née au Trône (d'une consultation, d'une visio, ou à la main) :
    elle n'est pas une demande du site, et les lecteurs d'avant (Conversations,
    tableau de bord, sources) ne la comptent pas comme telle. */
export type NeeAuTrone = { de: 'consultation' | 'visio' | 'main'; le: string; par?: string };

/* ── LES IDENTIFIANTS ─────────────────────────────────────────────────── */

export const idDuDossierDeLaConsultation = (consultationId: string): string => `dem-cons-${consultationId}`;
export const idDuDossierDeLaVisio = (visioId: string): string => `dem-visio-${visioId}`;

/* ── CE QUE LE MODÈLE LIT (des formes, pas les magasins) ───────────────── */

export type DemandeLue = Pick<Demande, 'id' | 'createdAt'> & Partial<Omit<Demande, 'id' | 'createdAt'>>;
export type ConsultationLue = {
  id: string; createdAt: string; branchId?: string; status?: string; modalite?: string; parcours?: string;
  client?: { name?: string; phone?: string; city?: string };
  answers?: Record<string, unknown> | null;
  besoins?: { id: string; mots: string }[];
  couronne?: { locks?: number; calibreId?: string; calibreDit?: string; longueur?: string; nees?: string; pour?: string; sensibilites?: string };
  paidXof?: number;
  visio?: { id: string; debut: string; statut?: string; tenueLe?: string };
  rdvId?: string;
  /** Le site le transmettra (lot 4b) ; sinon, il se déduit. */
  offre?: string;
};
export type VisioLue = {
  id: string; consultationId?: string | null; debut: string; fin?: string; nom?: string; telephone?: string;
  statut: string; resume?: ResumeDeLaVisio | null; rdvId?: string | null;
};
export type DevisLu = {
  id: string; kind: string; clientId?: string; number?: string; date: string; status: string;
  consultationId?: string; remisLe?: string; aValiderPar?: string;
  /** Posé par le lot 4 quand le devis naît d'une demande (`/factures?nouveau=devis&dossier=`). */
  dossierId?: string;
  /** Lot 4a : la version partie (son instant), la dernière relance, le refus. */
  envoye?: { le?: string };
  relanceDuDevis?: { le: string; par?: string };
  refus?: { le: string; par?: string; raison?: string };
};
export type RdvLu = {
  id: string; clientId?: string; clientName?: string; date: string; time?: string; status: string;
  serviceIds?: string[]; devisId?: string; master?: string; source?: string;
  aReprogrammerDepuis?: string; creeLe?: string;
  /** Posé par le lot 1 quand le rendez-vous naît d'une demande. */
  dossierId?: string;
};
export type FicheLue = { id: string; name: string; phone?: string; archived?: boolean; familyId?: string; birthday?: string; lockCount?: number };
export type FamilleLue = { id: string; payerClientId?: string };

export type SourcesDesDossiers = {
  demandes: readonly DemandeLue[];
  consultations: readonly ConsultationLue[];
  visios: readonly VisioLue[];
  devis: readonly DevisLu[];
  rdvs: readonly RdvLu[];
  clients: readonly FicheLue[];
  familles?: readonly FamilleLue[];
  /** Le nom d'une prestation, en clair (`nomDuSoinDit`). */
  nomDuSoin?: (serviceId: string) => string | undefined;
  maintenant: number;
};

/* ── LES PETITS MOTS ──────────────────────────────────────────────────── */

const HEURE_MS = 3_600_000;
const JOUR_MS = 86_400_000;
const COTONOU_MS = HEURE_MS;
const DUREE_VISIO_MS = 15 * 60_000;

/** Le jour de Cotonou d'un instant (UTC+1, sans heure d'été). */
export const jourACotonou = (ms: number): string => new Date(ms + COTONOU_MS).toISOString().slice(0, 10);
/** L'instant d'un rendez-vous (son jour et son heure, à Cotonou). */
export const instantDuRdv = (r: Pick<RdvLu, 'date' | 'time'>): number =>
  Date.parse(`${r.date}T${/^\d{2}:\d{2}$/.test(r.time ?? '') ? r.time : '12:00'}:00+01:00`);

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « jeu. 3 déc. » : un jour AAAA-MM-JJ. */
export function jourCourt(jour: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(jour ?? '');
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${JOURS[d.getUTCDay()]} ${+m[3]} ${MOIS[+m[2] - 1]}`;
}
/** « jeu. 3 déc. à 10:00 » : un instant, lu à Cotonou. */
export function momentDit(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const l = new Date(t + COTONOU_MS).toISOString();
  return `${jourCourt(l.slice(0, 10))} à ${l.slice(11, 16)}`;
}
/** Un point final, jamais deux (« … le 30 nov. »). */
const finDePhrase = (s: string): string => (s.endsWith('.') ? s : `${s}.`);
const rdvDit = (r: Pick<RdvLu, 'date' | 'time'>): string => `${jourCourt(r.date)}${r.time ? ` à ${r.time}` : ''}`;

const plat = (s: unknown): string =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const premierMot = (s: unknown): string => plat(s).split(' ')[0] ?? '';

/** Le nom entier d'une demande : le prénom, puis le nom (les mêmes mots que `nomDeLaDemande`). */
const nomDeLaLigne = (d: Pick<DemandeLue, 'prenom' | 'nom'>): string =>
  [d.prenom, d.nom].map((s) => String(s ?? '').trim()).filter(Boolean).join(' ');

/** Le besoin, dit (les mêmes mots que `ditLeBesoin` de shared/demandes, que le banc compare). */
export const BESOIN_EN_MOTS: Record<string, string> = {
  creation: 'Créer ma couronne',
  reparation: 'Réparer ma couronne',
  entretien: 'Entretenir ma couronne',
  enfant: 'Pour son enfant',
  formation: 'Apprendre le métier',
  inconnu: 'Ne sait pas encore',
};

/** Le besoin de la table, tiré d'une offre (une ligne née au Trône doit en porter un). */
export const besoinDeLOffre = (o: Offre | undefined): NonNullable<Demande['besoin']> =>
  o === 'creer' ? 'creation' : o === 'reparer' ? 'reparation' : o === 'kids' ? 'enfant' : o ? 'entretien' : 'inconnu';

/* ── L'OFFRE ──────────────────────────────────────────────────────────── */

const listeDIds = (x: unknown): string[] => (Array.isArray(x)
  ? x.map((e) => (typeof e === 'string' ? e : e && typeof e === 'object' ? String((e as { id?: unknown }).id ?? '') : '')).filter(Boolean)
  : []);

/** L'offre d'une consultation : celle que le site transmet, sinon l'enfant,
    ses envies (puis ses familles d'avant), puis son parcours. */
export function offreDeLaConsultation(c: ConsultationLue | undefined): Offre | undefined {
  if (!c) return undefined;
  if (c.offre && (OFFRES as readonly string[]).includes(c.offre)) return c.offre as Offre;
  const a = c.answers ?? {};
  if (c.couronne?.pour === 'enfant' || a.pour === 'enfant') return 'kids';
  for (const id of [...listeDIds(a.envies), ...listeDIds(a.familles)]) {
    const o = offreDeLEnvie(id);
    if (o) return o;
  }
  if (c.parcours === 'creation') return 'creer';
  if (c.parcours === 'sos') return 'reparer';
  return undefined;
}

/* ── LE RATTACHEMENT ──────────────────────────────────────────────────── */

export type Rattachement = {
  clientId?: string;
  /** Le nom de la fiche retenue (le parent pour un enfant). */
  nom?: string;
  pour?: string;
  candidats?: { id: string; nom: string; pourquoi: string }[];
  /** Comment la fiche a été reconnue. */
  par?: 'fiche' | 'rendez-vous' | 'numero' | 'prospect';
};

/** Un enfant d'un foyer qui a un payeur : mineur, ou dit pour MND Kids. Sa famille, sinon rien. */
function estEnfantDUnFoyer(f: FicheLue, familles: ReadonlyMap<string, FamilleLue>, aujourdhui: string, kids: boolean): FamilleLue | undefined {
  if (!f.familyId) return undefined;
  const fam = familles.get(f.familyId);
  if (!fam?.payerClientId || fam.payerClientId === f.id) return undefined;
  return estMineur(f, aujourdhui) || kids ? fam : undefined;
}

/** Une fiche, ramenée au parent qui règle quand c'est un enfant (MND Kids). */
function versLeParent(
  f: FicheLue, clients: ReadonlyMap<string, FicheLue>, familles: ReadonlyMap<string, FamilleLue>, aujourdhui: string, kids: boolean,
): Pick<Rattachement, 'clientId' | 'nom' | 'pour'> {
  const fam = estEnfantDUnFoyer(f, familles, aujourdhui, kids);
  const parent = fam?.payerClientId ? clients.get(fam.payerClientId) : undefined;
  if (parent && !parent.archived) return { clientId: parent.id, nom: parent.name, pour: f.name };
  return { clientId: f.id, nom: f.name };
}

export function rattache(o: {
  clientId?: string;
  /** L'identifiant d'une fiche née pour cette consultation (`prospect-<id>`). */
  ficheDeLaConsultation?: string;
  rdvClientIds?: readonly string[];
  telephone?: string;
  nom?: string;
  prenom?: string;
  whatsapp?: boolean;
  kids?: boolean;
  clients: readonly FicheLue[];
  familles?: readonly FamilleLue[];
  maintenant: number;
}): Rattachement {
  const parId = new Map(o.clients.map((c) => [c.id, c]));
  const familles = new Map((o.familles ?? []).map((f) => [f.id, f]));
  const aujourdhui = jourACotonou(o.maintenant);
  const kids = !!o.kids;
  const fiche = (id: string | undefined) => (id ? parId.get(id) : undefined);

  /* ① Une fiche déjà dite : par la ligne, par la fiche née pour la consultation, par un rendez-vous. */
  const dite = fiche(o.clientId);
  if (dite) return { ...versLeParent(dite, parId, familles, aujourdhui, kids), par: 'fiche' };
  const prospect = fiche(o.ficheDeLaConsultation);
  if (prospect && !prospect.archived) return { ...versLeParent(prospect, parId, familles, aujourdhui, kids), par: 'prospect' };
  for (const id of o.rdvClientIds ?? []) {
    const f = fiche(id);
    if (f && !f.archived) return { ...versLeParent(f, parId, familles, aujourdhui, kids), par: 'rendez-vous' };
  }

  const vivantes = o.clients.filter((c) => !c.archived);
  /* ② Le même numéro (le premier seul : le second est un recours). */
  const numero = numeroWa(o.telephone);
  if (numero.length >= 8) {
    let memes = vivantes.filter((c) => numeroWa(c.phone) === numero);
    /* Sur WhatsApp, le prénom aussi : la maman qui réserve depuis un numéro qui porte la fiche de sa fille. */
    if (o.whatsapp && memes.length > 1 && o.prenom) {
      const prenom = premierMot(o.prenom);
      const siennes = memes.filter((c) => premierMot(c.name) === prenom);
      if (siennes.length === 1) memes = siennes;
    }
    if (memes.length === 1) return { ...versLeParent(memes[0], parId, familles, aujourdhui, kids), par: 'numero' };
    if (memes.length > 1) {
      /* Le parent et ses enfants sur un même numéro : une seule tête, le
         parent qui règle. Une sœur adulte du foyer reste une tête à part. */
      const tetes = new Set(memes.map((c) => estEnfantDUnFoyer(c, familles, aujourdhui, kids)?.payerClientId ?? c.id));
      const payeur = tetes.size === 1 ? fiche([...tetes][0]) : undefined;
      if (payeur && !payeur.archived) {
        const enfants = memes.filter((c) => c.id !== payeur.id);
        return { clientId: payeur.id, nom: payeur.name, ...(kids && enfants.length === 1 ? { pour: enfants[0].name } : {}), par: 'numero' };
      }
      /* Les têtes possibles : un enfant se montre sous son parent. */
      const possibles = [...tetes].map((id) => fiche(id)).filter((c): c is FicheLue => !!c && !c.archived);
      return { candidats: possibles.map((c) => ({ id: c.id, nom: c.name, pourquoi: 'même numéro' })) };
    }
  }
  /* ③ Aucun numéro qui réponde : un homonyme se montre, il ne se devine pas. */
  const nom = plat(o.nom);
  if (nom.length >= 2) {
    const homonymes = vivantes.filter((c) => plat(c.name) === nom);
    if (homonymes.length > 0) {
      return {
        candidats: homonymes.map((c) => ({
          id: c.id, nom: c.name,
          pourquoi: numeroWa(c.phone).length >= 8 ? 'même nom, un autre numéro' : 'même nom, sans numéro',
        })),
      };
    }
  }
  return {};
}

/* ── LES RÉPONSES, EN MOTS ────────────────────────────────────────────── */

const NEES: Record<string, string> = { maison: 'Faites à la Maison', ailleurs: 'Faites ailleurs', aucune: 'Pas encore de locks' };
const RENDEZ_VOUS_CHOISI: Record<string, string> = { visio: 'La visio', salon: 'À la Maison', privee: 'La consultation privée' };

export function reponsesDuDossier(
  d: DemandeLue | undefined, c: ConsultationLue | undefined, nomDuSoin?: (id: string) => string | undefined,
): [string, string][] {
  const out: [string, string][] = [];
  const pose = (k: string, v: unknown) => {
    const t = String(v ?? '').trim();
    if (t && !out.some(([x]) => x === k)) out.push([k, t.slice(0, 200)]);
  };
  for (const [k, v] of d?.reponses ?? []) pose(k, v);
  if (c) {
    const a = c.answers ?? {};
    const pour = c.couronne?.pour ?? (typeof a.pour === 'string' ? a.pour : '');
    if (pour) pose('Pour qui', pour === 'enfant' ? 'Son enfant' : 'Elle-même');
    const nees = c.couronne?.nees ?? (typeof a.locks === 'string' ? a.locks : '');
    if (nees) pose('Ses locks', NEES[nees] ?? nees);
    const envies = Array.isArray(a.envies) ? (a.envies as unknown[]).map((e) => (e && typeof e === 'object' ? String((e as { nom?: unknown }).nom ?? '') : '')).filter(Boolean) : [];
    if (envies.length) pose('Ses envies', envies.join(' · '));
    for (const [k, v] of lignesDeSaFiche(a)) pose(k, v);
    if (c.besoins?.length) pose('Ce qu’elle a coché', c.besoins.map((b) => b.mots).filter(Boolean).join(' · '));
    const k = c.couronne;
    const couronne = [k?.locks ? `${k.locks} locks` : k?.calibreDit ?? '', k?.longueur ?? ''].filter(Boolean).join(' · ');
    if (couronne) pose('Sa couronne', couronne);
    if (k?.sensibilites) pose('À savoir', k.sensibilites);
    const rv = typeof a.rendezVous === 'string' ? a.rendezVous : c.visio ? 'visio' : '';
    if (rv) pose('Rendez-vous choisi', RENDEZ_VOUS_CHOISI[rv] ?? rv);
  }
  if (d) {
    if (d.besoin && d.besoin !== 'inconnu' && !c) pose('Son besoin', BESOIN_EN_MOTS[d.besoin] ?? d.besoin);
    if (d.profil) pose('Ses locks', d.profil);
    if (d.mot) pose('Son mot', d.mot);
    const couronne = [d.lockCount ? `${d.lockCount} locks` : '', d.calibre ?? ''].filter(Boolean).join(' · ');
    if (couronne) pose('Sa couronne', couronne);
    if (d.date && d.time) {
      const noms = (d.serviceIds ?? []).map((id) => nomDuSoin?.(id)).filter(Boolean).join(' + ');
      pose('Rendez-vous choisi', `${noms ? `${noms}, ` : ''}${jourCourt(d.date)} à ${d.time}`);
    }
    if (d.page && d.page !== '/consultation/') pose('Venue de', d.page);
  }
  return out;
}

/** Ce qu'elle veut, en une ligne. */
function titreDe(d: DemandeLue | undefined, c: ConsultationLue | undefined, offre: Offre | undefined, nomDuSoin?: (id: string) => string | undefined): string {
  if (d?.titre?.trim()) return d.titre.trim();
  if (c) {
    const a = c.answers ?? {};
    const envies = Array.isArray(a.envies) ? (a.envies as unknown[]).map((e) => (e && typeof e === 'object' ? String((e as { nom?: unknown }).nom ?? '') : '')).filter(Boolean) : [];
    if (envies.length) return envies.join(' · ');
    const fiche = lignesDeSaFiche(a);
    const souci = fiche.find(([k]) => /ne va pas|demande|envie/i.test(k));
    if (souci) return souci[1];
    if (c.besoins?.length) return c.besoins[0].mots;
    if (c.parcours === 'creation') return 'Créer sa couronne';
    if (c.parcours === 'sos') return 'Un souci avec ses locks';
  }
  if (d) {
    const noms = (d.serviceIds ?? []).map((id) => nomDuSoin?.(id)).filter(Boolean);
    if (noms.length) return noms.join(' + ');
    if (d.mot?.trim()) { const m = d.mot.trim(); return m.length > 70 ? `${m.slice(0, 67)}…` : m; }
    if (d.besoin && d.besoin !== 'inconnu') return BESOIN_EN_MOTS[d.besoin] ?? d.besoin;
  }
  return offre ? NOM_DE_L_OFFRE[offre] : 'Sa demande';
}

/** CE QUI MANQUE POUR DÉCIDER, précisément : la Maison le demande avant de choisir la suite. */
export function ceQuiManque(o: {
  offre?: Offre; telephone?: string; reponses: readonly [string, string][]; candidats?: unknown[];
  consultation?: ConsultationLue; demande?: DemandeLue; locksSurLaFiche?: number; pour?: string;
}): string[] {
  const m: string[] = [];
  const r = o.reponses;
  const a = (re: RegExp) => r.some(([k, v]) => re.test(k) || re.test(v));
  if (o.candidats?.length) m.push('à quelle fiche elle correspond');
  if (numeroWa(o.telephone).length < 8) m.push('son numéro');
  if (!o.offre) m.push('ce qu’elle veut : créer, réparer, entretenir, des soins, la couleur');
  const locks = !!(o.consultation?.couronne?.locks || o.consultation?.couronne?.calibreDit || o.consultation?.couronne?.calibreId
    || o.demande?.lockCount || o.demande?.calibre || o.locksSurLaFiche || a(/\d+\s*locks/i));
  if (o.offre && o.offre !== 'creer' && o.offre !== 'kids' && !locks) m.push('son nombre de locks');
  if (o.offre === 'reparer') {
    if (!r.some(([k]) => /ne va pas|souci|coché|envies|zone|mot/i.test(k))) m.push('ce qui ne va pas, et où');
    else if (a(/volume|affin|défaire|defaire/i) && !r.some(([k]) => /depuis/i.test(k))) m.push('depuis quand la zone s’affine');
  }
  if (o.offre === 'creer' && !a(/longueur|courte|longue|cheveux/i)) m.push('la longueur de ses cheveux');
  if (o.offre === 'kids' && !o.pour) m.push('le prénom et l’âge de l’enfant');
  return m;
}

/* ── L'ÉTAPE, DÉDUITE ─────────────────────────────────────────────────── */

const ACTIFS = new Set(['confirmé', 'en attente']);
const DEVIS_A_PREPARER = new Set(['brouillon', 'estimé']);
const DEVIS_ACCEPTE = new Set(['acceptée', 'confirmé', 'payée']);

/** LA RELANCE D'UN DEVIS ENVOYÉ : la règle du lot 4a (`relanceDuDevisDue`,
    `devisARelancer`, shared/devis-lisible-pur), une seule pour Aujourd'hui et
    pour Demandes. Trois jours après l'envoi, puis après chaque relance posée
    sur le devis (`marqueLaRelance`). Rend l'échéance de la prochaine relance,
    et si elle est due. */
const PLUS_TARD = Date.parse('2999-01-01T00:00:00Z');
export function relanceDuDossier(devis: DevisLu, maintenant: number): { echeance?: string; due: boolean } {
  const lu = devis as unknown as Parameters<typeof relanceDuDevisDue>[0];
  const due = relanceDuDevisDue(lu, maintenant);
  if (due) return { echeance: due.echeance, due: true };
  return { echeance: relanceDuDevisDue(lu, PLUS_TARD)?.echeance, due: false };
}

type Lecture = {
  etape: Etape;
  qui?: QuiAgit;
  pastille?: string;
  attend: string;
  aFaire?: string;
  echeance?: string;
  promis?: string;
  serviceIds?: string[];
  cloture?: Dossier['cloture'];
  geste?: { quoi: string; detail?: string; libelle: string; cible: 'demande' | 'devis' | 'nouveau-devis' | 'nouveau-rdv' | 'conversation' };
};

/** Le jour où les dossiers naissent (« construis », 1er décembre 2026). Une
    réservation de Réparer arrivée AVANT n'est pas remise à relire : l'équipe
    l'a déjà traitée sous l'ancien écran. */
export const DEBUT_DES_DOSSIERS = '2026-12-01T00:00:00+01:00';

const touchee = (d: DemandeLue | undefined): boolean =>
  !!d && !!(d.journal?.length || d.responsable || d.etapeChoisie || d.neeAuTrone || d.close || d.relueLe);

export function dossierDe(p: {
  id: string;
  ligne?: DemandeLue;
  consultation?: ConsultationLue;
  visio?: VisioLue;
  devis: readonly DevisLu[];
  rdvs: readonly RdvLu[];
  visioRdvId?: string;
  s: Pick<SourcesDesDossiers, 'clients' | 'familles' | 'nomDuSoin' | 'maintenant'>;
}): Dossier {
  const { ligne: d, consultation: c, visio: v, s } = p;
  const now = s.maintenant;
  const aujourdhui = jourACotonou(now);
  const depuis = d?.createdAt || c?.createdAt || v?.debut || new Date(now).toISOString();
  const offre = offreDeLaDemande({ besoin: d?.besoin, page: d?.page, offre: d?.offre ?? c?.offre, famille: d?.famille })
    ?? offreDeLaConsultation(c);
  const telephone = d?.telephone || c?.client?.phone || v?.telephone || undefined;
  const nomDit = (d ? nomDeLaLigne(d) : '') || c?.client?.name?.trim() || v?.nom?.trim() || '';
  const kids = offre === 'kids' || d?.besoin === 'enfant';

  const rdvs = [...p.rdvs].sort((a, b) => instantDuRdv(a) - instantDuRdv(b));
  const lien = rattache({
    clientId: d?.clientId,
    ficheDeLaConsultation: c ? `prospect-${c.id}` : undefined,
    rdvClientIds: rdvs.map((r) => r.clientId).filter((x): x is string => !!x && x !== 'walkin'),
    telephone, nom: nomDit, prenom: d?.prenom, whatsapp: d?.source === 'whatsapp', kids,
    clients: s.clients, familles: s.familles, maintenant: now,
  });
  const pour = d?.pour || lien.pour;
  const reponses = reponsesDuDossier(d, c, s.nomDuSoin);
  const titre = titreDe(d, c, offre, s.nomDuSoin);
  const journalEcrit = d?.journal ?? [];

  const devisTries = [...p.devis].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.number ?? '').localeCompare(b.number ?? ''));
  const devis = devisTries[devisTries.length - 1];
  const visioFin = v ? (Date.parse(v.fin ?? '') || Date.parse(v.debut) + DUREE_VISIO_MS) : NaN;
  const visioPassee = !!v && now > visioFin;
  const resume = v?.resume ?? null;
  /* Tenue : dite tenue, ou réservée, passée, et son résumé écrit. */
  const visioTenue = !!v && (v.statut === 'tenue' || (v.statut === 'réservée' && visioPassee && !!resume));
  const visioANoter = !!v && !resume && (v.statut === 'tenue' || (v.statut === 'réservée' && visioPassee));
  const priveeRdvId = c ? idDuRdvDeLaPrivee(c.id) : undefined;
  const seances = rdvs.filter((r) => r.id !== p.visioRdvId && r.id !== priveeRdvId);
  const privee = priveeRdvId ? rdvs.find((r) => r.id === priveeRdvId) : undefined;
  const projet = !!(c || v || devis || privee || d?.etapeChoisie || d?.neeAuTrone);
  const dansLeDossier = (r: RdvLu) => r.status !== 'annulé' && instantDuRdv(r) >= Date.parse(`${aujourdhui}T00:00:00+01:00`);

  const prestationsDe = (r: RdvLu) => (r.serviceIds ?? []).map((id) => s.nomDuSoin?.(id)).filter(Boolean).join(' + ');
  const nouvelleDit = d?.neeAuTrone?.de === 'main' ? 'Demande ouverte au Trône'
    : c || d?.neeAuTrone?.de === 'consultation' ? 'Nouvelle consultation du site'
      : d?.source === 'whatsapp' ? 'Nouvelle demande WhatsApp' : 'Nouvelle demande du site';
  /* LA VISIO À PLANIFIER : proposée par WhatsApp, c'est à elle de choisir son
     heure ; sans réservation trois jours plus tard, la Maison relance (le
     délai de la relance du devis, C05). */
  const visioAPlanifier = (detail: string, debutDeLEtape: string, attend = 'Une date de visio'): Lecture => {
    const proposee = journalEcrit
      .filter((e) => e.geste === 'visio-proposee' && Date.parse(e.le) >= Date.parse(debutDeLEtape))
      .map((e) => e.le).sort().pop();
    if (!proposee) {
      return {
        etape: 'visio-a-planifier', attend, aFaire: 'Proposer une visio', echeance: finDeJournee(debutDeLEtape),
        geste: { quoi: 'Planifier la visio', detail, libelle: 'Proposer une visio', cible: 'demande' },
      };
    }
    const relance = plus(proposee, DELAIS.relanceDevisMs);
    if (now >= Date.parse(relance)) {
      return {
        etape: 'visio-a-planifier', qui: 'maison', attend: 'Rien : elle choisit l’heure de sa visio', aFaire: 'Relancer', echeance: relance,
        geste: { quoi: 'Relancer pour la visio', detail: `Proposée le ${jourCourt(jourACotonou(Date.parse(proposee)))}, pas encore réservée`, libelle: 'Proposer une visio', cible: 'demande' },
      };
    }
    return { etape: 'visio-a-planifier', qui: 'cliente', attend: 'Rien : elle choisit l’heure de sa visio', echeance: relance };
  };
  const lireLaDemande = (detail?: string): Lecture => ({
    etape: 'recue', attend: 'Une réponse de la Maison', aFaire: 'Lire sa demande', echeance: finDeJournee(depuis),
    geste: { quoi: nouvelleDit, detail: detail ?? titre, libelle: 'Ouvrir la demande', cible: 'demande' },
  });

  const lis = (): Lecture => {
    /* ① Close, par l'équipe. */
    if (d?.close) {
      const r = RAISONS_DE_CLOTURE.find((x) => x.id === d.close!.raison);
      return { etape: 'close', attend: 'Rien', cloture: { le: d.close.le, dit: r?.dit ?? String(d.close.raison), seule: false } };
    }
    /* ② Les demandes d'avant, que l'équipe a déjà rangées. */
    if (d && !touchee(d)) {
      if (d.archiveeLe) return { etape: 'close', attend: 'Rien', cloture: { le: d.archiveeLe, dit: 'Rangée', seule: false } };
      if (d.statut === 'ecartee') return { etape: 'close', attend: 'Rien', cloture: { dit: 'Écartée', seule: false } };
      if (d.statut === 'traitee') return { etape: 'close', attend: 'Rien', cloture: { dit: 'Traitée', seule: false } };
    }
    /* ③ Les séances : une place à venir, à reprogrammer, ou faite. */
    const aVenir = seances.filter(dansLeDossier);
    const confirme = aVenir.find((r) => r.status === 'confirmé');
    const tenue = aVenir.find((r) => r.status === 'en attente');
    const relire = offre === 'reparer' && !!d && !c && !d.relueLe && !d.neeAuTrone && d.source !== 'trone'
      && Date.parse(d.createdAt) >= Date.parse(DEBUT_DES_DOSSIERS);
    const prochaine = confirme ?? tenue;
    if (prochaine && ACTIFS.has(prochaine.status)) {
      const quand = rdvDit(prochaine);
      const presta = prestationsDe(prochaine);
      const base: Lecture = prochaine.status === 'confirmé'
        ? { etape: 'rdv-confirme', attend: `Sa séance, ${quand}`, promis: finDePhrase(`Sa séance : ${quand}${presta ? `, ${presta}` : ''}`) }
        : { etape: 'rdv-confirme', qui: 'cliente', pastille: 'Place tenue', attend: 'Rien : elle doit répondre « Je confirme »', promis: finDePhrase(`Sa place : ${quand}${presta ? `, ${presta}` : ''}`) };
      /* C09 : une Retouche réservée sur le site se relit (la retouche suffit-elle ?). */
      if (relire) {
        return {
          ...base, qui: 'maison', aFaire: 'Relire ses réponses', echeance: finDeJournee(depuis),
          geste: { quoi: nouvelleDit, detail: `${presta || 'Réservée'} ${presta ? 'réservée ' : ''}${quand}`.trim(), libelle: 'Ouvrir la demande', cible: 'demande' },
        };
      }
      return base;
    }
    const aReprogrammer = [...seances].reverse().find((r) => estAReprogrammer(r));
    if (aReprogrammer) {
      /* La relance du report et ses trois dates sont l'affaire du rendez-vous (lot 1, `reprogrammer`). */
      return { etape: 'seance-a-planifier', qui: 'maison', pastille: 'À reprogrammer', attend: 'Trois dates au choix', serviceIds: aReprogrammer.serviceIds };
    }
    const faites = seances.filter((r) => r.status === 'honoré');
    if (faites.length > 0) {
      const derniere = faites[faites.length - 1];
      const fin = finDeJournee(new Date(instantDuRdv(derniere) + 7 * JOUR_MS).toISOString());
      if (!projet) return { etape: 'close', attend: 'Rien', cloture: { le: new Date(instantDuRdv(derniere)).toISOString(), dit: 'Séance faite', seule: true } };
      if (now <= Date.parse(fin)) {
        return {
          etape: 'suivi', attend: 'Rien : la séance est faite', aFaire: 'Prendre de ses nouvelles', echeance: fin,
          geste: { quoi: 'Faire le suivi', detail: `Séance du ${jourCourt(derniere.date)}`, libelle: 'Ouvrir la demande', cible: 'demande' },
        };
      }
      return { etape: 'close', attend: 'Rien', cloture: { le: fin, dit: 'Suivi passé', seule: true } };
    }
    if (!projet && seances.length > 0) {
      /* Une réservation annulée pour de bon : rien à suivre. */
      return { etape: 'close', attend: 'Rien', cloture: { dit: 'Rendez-vous annulé', seule: true } };
    }

    /* ④ Le devis. */
    if (devis) {
      const st = devis.status;
      const num = devis.number ? `Devis ${devis.number}` : 'Le devis';
      if (st === 'refusée') {
        /* « Refusé le 3 décembre par Brice · trop cher pour l'instant » (lot 4a, `refusDit`). */
        const refus = refusDit({ refus: devis.refus });
        return {
          etape: 'a-verifier', attend: 'Rien : elle a refusé le devis', aFaire: 'Choisir la suite', promis: finDePhrase(`${num} : ${refus ? refus.charAt(0).toLowerCase() + refus.slice(1) : 'refusé'}`),
          geste: { quoi: 'Devis refusé', detail: devis.refus?.raison ?? titre, libelle: 'Ouvrir la demande', cible: 'demande' },
        };
      }
      if (DEVIS_ACCEPTE.has(st)) {
        return {
          etape: 'seance-a-planifier', attend: 'Une date pour sa séance', aFaire: 'Planifier la séance', promis: `${num} accepté.`,
          geste: { quoi: 'Planifier la séance', detail: 'Devis accepté', libelle: 'Planifier la séance', cible: 'nouveau-rdv' },
        };
      }
      const envoye = st === 'envoyée' || (st === 'à valider' && devis.aValiderPar === 'cliente');
      if (envoye) {
        const le = devis.envoye?.le || devis.remisLe || `${devis.date}T12:00:00+01:00`;
        const relance = relanceDuDossier(devis, now);
        const jours = Math.max(0, Math.floor((now - Date.parse(le)) / JOUR_MS));
        const promis = finDePhrase(`${num} envoyé le ${jourCourt(jourACotonou(Date.parse(le)))}`);
        if (relance.due) {
          return {
            etape: 'devis-envoye', qui: 'maison', attend: 'Rien : c’est à elle de répondre', aFaire: 'Relancer', echeance: relance.echeance, promis,
            geste: { quoi: 'Relancer le devis', detail: `Envoyé il y a ${jours} jour${jours > 1 ? 's' : ''}, sans réponse`, libelle: 'Relancer', cible: 'conversation' },
          };
        }
        return { etape: 'devis-envoye', attend: 'Rien : c’est à elle de répondre', ...(relance.echeance ? { echeance: relance.echeance } : {}), promis };
      }
      if (DEVIS_A_PREPARER.has(st) || st === 'à valider') {
        const base = visioTenue && v ? v.debut : privee?.status === 'honoré' ? new Date(instantDuRdv(privee)).toISOString() : devis.date ? `${devis.date}T12:00:00+01:00` : depuis;
        return {
          etape: 'devis-a-preparer', attend: visioTenue ? 'Son devis, promis sous 48 h' : 'Son devis', aFaire: 'Préparer le devis',
          echeance: plus(base, DELAIS.devisApresVisioMs),
          promis: visioTenue ? 'Promis : un devis sous 48 heures.' : undefined,
          geste: { quoi: 'Préparer le devis', detail: `${num} en brouillon`, libelle: 'Préparer le devis', cible: 'devis' },
        };
      }
    }
    /* ⑤ La consultation privée faite : le devis ferme. */
    if (privee?.status === 'honoré') {
      return {
        etape: 'devis-a-preparer', attend: 'Son devis, après sa consultation privée', aFaire: 'Préparer le devis',
        echeance: plus(new Date(instantDuRdv(privee)).toISOString(), DELAIS.devisApresVisioMs),
        geste: { quoi: 'Préparer le devis', detail: `Consultation privée du ${jourCourt(privee.date)}`, libelle: 'Préparer le devis', cible: 'nouveau-devis' },
      };
    }
    if (privee && ACTIFS.has(privee.status) && dansLeDossier(privee)) {
      return { etape: 'rdv-confirme', attend: `Sa consultation privée, ${rdvDit(privee)}`, promis: finDePhrase(`Sa consultation privée : ${rdvDit(privee)}`) };
    }

    /* ⑥ La visio. */
    if (v) {
      const quand = momentDit(v.debut);
      if (v.statut === 'réservée' && !visioPassee) {
        return { etape: 'visio-planifiee', attend: `Sa visio, ${quand}`, promis: `Sa visio : ${quand}.` };
      }
      if (visioANoter) {
        return {
          etape: 'a-verifier', attend: 'La suite de sa visio', aFaire: 'Noter la visio', echeance: finDeJournee(v.debut),
          geste: { quoi: 'Noter la visio', detail: `Visio du ${quand}, sans résumé`, libelle: 'Noter la visio', cible: 'demande' },
        };
      }
      if (v.statut === 'manquée' || v.statut === 'annulée') {
        return visioAPlanifier(v.statut === 'manquée' ? `Visio du ${quand} manquée` : `Visio du ${quand} annulée`, v.debut, 'Une nouvelle date de visio');
      }
      if (visioTenue && resume) {
        const lu = lectureDite(resume);
        const par = resume.par ? `, ${resume.par.split(/\s+/)[0]}` : '';
        const dit = `À la visio${par} : ${lu || 'la lecture est notée'}${resume.mot ? ` · « ${resume.mot} »` : ''}`;
        const avecPrivee = resume.privee === true || resume.suite === 'privee' || priveeObligatoire(resume.niveau);
        if (avecPrivee) {
          return {
            etape: 'seance-a-planifier', attend: 'Sa consultation privée', aFaire: 'Planifier la séance', promis: `${dit}. Proposée : la consultation privée.`,
            geste: { quoi: 'Planifier la séance', detail: 'Consultation privée proposée à la visio', libelle: 'Planifier la séance', cible: 'nouveau-rdv' },
          };
        }
        if (resume.rituel?.serviceIds.length && resume.suite !== 'devis') {
          const noms = resume.rituel.noms.filter(Boolean).join(' + ');
          return {
            etape: 'seance-a-planifier', attend: 'Une date pour son rituel', aFaire: 'Planifier la séance', serviceIds: resume.rituel.serviceIds,
            promis: `${dit}. Proposé : ${noms || 'un rituel'}.`,
            geste: { quoi: 'Planifier la séance', detail: `Rituel proposé à la visio${noms ? ` : ${noms}` : ''}`, libelle: 'Planifier la séance', cible: 'nouveau-rdv' },
          };
        }
        return {
          etape: 'devis-a-preparer', attend: 'Son devis, promis sous 48 h', aFaire: 'Préparer le devis', echeance: plus(v.debut, DELAIS.devisApresVisioMs),
          promis: `${dit}. Promis : un devis sous 48 heures.`,
          geste: { quoi: 'Préparer le devis', detail: `Visio tenue ${jourCourt(jourACotonou(Date.parse(v.debut)))}, solution notée`, libelle: 'Préparer le devis', cible: 'nouveau-devis' },
        };
      }
    }

    /* ⑦ L'étape que l'équipe a choisie, quand rien ne la déduit. */
    const choisie = d?.etapeChoisie;
    if (choisie && choisie.etape !== 'close') {
      const nom = SUITES_CHOISIES.find((x) => x.id === choisie.suite)?.dit;
      if (choisie.etape === 'visio-a-planifier') return visioAPlanifier(titre, choisie.le);
      if (choisie.etape === 'seance-a-planifier') {
        return {
          etape: 'seance-a-planifier', attend: choisie.suite === 'privee' ? 'Sa consultation privée' : 'Une date pour sa séance', aFaire: 'Planifier la séance',
          serviceIds: choisie.serviceIds,
          geste: { quoi: 'Planifier la séance', detail: nom ? `${nom} choisie` : titre, libelle: 'Planifier la séance', cible: 'nouveau-rdv' },
        };
      }
      if (choisie.etape === 'devis-a-preparer') {
        return {
          etape: 'devis-a-preparer', attend: 'Son devis', aFaire: 'Préparer le devis', echeance: plus(choisie.le, DELAIS.devisApresVisioMs),
          geste: { quoi: 'Préparer le devis', detail: titre, libelle: 'Préparer le devis', cible: 'nouveau-devis' },
        };
      }
      if (choisie.etape === 'a-verifier') {
        return {
          etape: 'a-verifier', attend: 'Une réponse de la Maison', aFaire: 'Choisir la suite', echeance: d?.echeance ?? finDeJournee(choisie.le),
          geste: { quoi: 'Vérifier la demande', detail: titre, libelle: 'Ouvrir la demande', cible: 'demande' },
        };
      }
    }

    /* ⑧ Ce qui vient d'arriver. */
    if (c) {
      if (c.status === 'fermée') return { etape: 'close', attend: 'Rien', cloture: { dit: 'Consultation fermée', seule: false } };
      if (c.answers?.rendezVous === 'visio' && !c.visio) return visioAPlanifier('Elle voulait une visio, elle n’a pas pu la réserver', depuis);
      if (c.status === 'traitée') {
        return {
          etape: 'a-verifier', attend: 'Une réponse de la Maison', aFaire: 'Choisir la suite',
          geste: { quoi: 'Vérifier la demande', detail: 'Consultation relue, suite à choisir', libelle: 'Ouvrir la demande', cible: 'demande' },
        };
      }
      return lireLaDemande();
    }
    if (d) {
      /* « En faire une cliente », sous l'ancien écran, valait « traitée ». Depuis les
         dossiers, une fiche ouverte ne dit pas que la Maison a répondu. */
      if (!touchee(d) && d.statut === 'convertie' && Date.parse(d.createdAt) < Date.parse(DEBUT_DES_DOSSIERS)) {
        return { etape: 'close', attend: 'Rien', cloture: { dit: 'Devenue cliente', seule: false } };
      }
      if (!touchee(d) && d.statut === 'rappelee') {
        return {
          etape: 'a-verifier', attend: 'Une réponse de la Maison', aFaire: 'Choisir la suite',
          geste: { quoi: 'Vérifier la demande', detail: 'Rappelée, suite à choisir', libelle: 'Ouvrir la demande', cible: 'demande' },
        };
      }
      return lireLaDemande(d.date && d.time ? `Place demandée ${jourCourt(d.date)} à ${d.time}` : undefined);
    }
    return lireLaDemande();
  };

  let l = lis();
  /* Deux fiches possibles, ou un homonyme : à vérifier, sauf ce qui est déjà posé ou clos. */
  if (!lien.clientId && lien.candidats?.length && l.etape !== 'close' && l.etape !== 'rdv-confirme') {
    l = {
      ...l, etape: 'a-verifier', qui: 'maison', aFaire: 'Vérifier sa fiche', echeance: l.echeance ?? finDeJournee(depuis),
      geste: { quoi: 'Vérifier sa fiche', detail: `${lien.candidats.length} fiche${lien.candidats.length > 1 ? 's' : ''} possible${lien.candidats.length > 1 ? 's' : ''}`, libelle: 'Ouvrir la demande', cible: 'demande' },
    };
  }
  const qui = l.qui ?? QUI_AGIT[l.etape];
  const clientId = lien.clientId;
  const serviceIds = l.serviceIds ?? (d?.serviceIds?.length ? d.serviceIds : undefined);
  const numero = numeroWa(telephone);
  const vers = (cible: NonNullable<Lecture['geste']>['cible']): string => {
    if (cible === 'devis' && devis) return VERS.devis(devis.id);
    if ((cible === 'devis' || cible === 'nouveau-devis') && clientId) return VERS.nouveauDevis(clientId, p.id);
    if (cible === 'nouveau-rdv' && clientId) return VERS.nouveauRendezVous(clientId, serviceIds, p.id);
    if (cible === 'conversation' && numero) return VERS.conversation(numero);
    return VERS.demande(p.id);
  };
  const manque = l.etape === 'a-verifier' || l.etape === 'recue'
    ? ceQuiManque({
      offre, telephone, reponses, candidats: lien.clientId ? undefined : lien.candidats, consultation: c, demande: d, pour,
      locksSurLaFiche: clientId ? s.clients.find((x) => x.id === clientId)?.lockCount : undefined,
    })
    : undefined;

  /* Le journal : ce que disent les objets, puis les gestes écrits ; le plus récent d'abord. */
  const journal: EntreeDuJournal[] = [...journalEcrit];
  const source: Dossier['source'] = d?.neeAuTrone?.de === 'main' || d?.source === 'trone' ? 'trone'
    : c || d?.neeAuTrone?.de === 'consultation' ? 'consultation'
      : d?.neeAuTrone?.de === 'visio' || (!d && v) ? 'visio' : d?.source === 'whatsapp' ? 'whatsapp' : 'site';
  if (!d?.neeAuTrone || d.neeAuTrone.de !== 'main') {
    journal.push({ le: depuis, quoi: source === 'whatsapp' ? 'Demande reçue sur WhatsApp' : source === 'consultation' ? 'Consultation déposée sur le site' : source === 'visio' ? 'Visio réservée sur le site' : 'Demande reçue sur le site' });
  }
  if (lien.par === 'numero') journal.push({ le: depuis, quoi: 'Fiche reconnue par son numéro' });
  if (v) {
    if (c) journal.push({ le: depuis, quoi: `Elle réserve sa visio pour ${momentDit(v.debut)}` });
    if (visioTenue) journal.push({ le: resume?.le ?? new Date(visioFin).toISOString(), ...(resume?.par ? { par: resume.par } : {}), quoi: resume ? 'Résumé de la visio écrit' : 'Visio tenue' });
    if (v.statut === 'manquée') journal.push({ le: new Date(visioFin).toISOString(), quoi: 'Elle n’est pas venue à sa visio' });
    if (v.statut === 'annulée') journal.push({ le: v.debut, quoi: 'Visio annulée' });
  }
  for (const x of devisTries) {
    journal.push({ le: `${x.date}T12:00:00+01:00`, quoi: `${x.number ? `Devis ${x.number}` : 'Devis'} préparé` });
    const parti = x.envoye?.le || x.remisLe;
    if (parti) journal.push({ le: parti, quoi: `${x.number ? `Devis ${x.number}` : 'Devis'} envoyé` });
    if (x.relanceDuDevis?.le) journal.push({ le: x.relanceDuDevis.le, ...(x.relanceDuDevis.par ? { par: x.relanceDuDevis.par } : {}), quoi: 'Devis relancé' });
    if (x.status === 'refusée' && x.refus?.le) journal.push({ le: x.refus.le, ...(x.refus.par ? { par: x.refus.par } : {}), quoi: `Devis refusé${x.refus.raison ? ` · ${x.refus.raison}` : ''}` });
  }
  for (const r of rdvs) {
    const quand = rdvDit(r);
    if (r.id === p.visioRdvId) continue;
    if (r.status === 'honoré') journal.push({ le: new Date(instantDuRdv(r)).toISOString(), quoi: `Séance faite, ${quand}` });
    else journal.push({ le: r.creeLe ?? depuis, quoi: `${r.id === priveeRdvId ? 'Consultation privée posée' : 'Rendez-vous posé'} pour ${quand}${r.status === 'annulé' ? ' (annulé)' : ''}` });
  }
  if (l.cloture?.seule) journal.push({ le: l.cloture.le ?? new Date(now).toISOString(), quoi: `Close d’elle-même : ${l.cloture.dit.toLowerCase()}` });
  journal.sort((a, b) => Date.parse(b.le) - Date.parse(a.le));

  const lienRdvs = rdvs.map((r) => r.id);
  const geste = l.geste && qui === 'maison' && l.etape !== 'close'
    ? { quoi: l.geste.quoi, ...(l.geste.detail ? { detail: l.geste.detail } : {}), libelle: l.geste.libelle, vers: vers(l.geste.cible) }
    : undefined;

  return {
    id: p.id,
    ...(clientId ? { clientId } : {}),
    nom: lien.nom || nomDit || 'Sans nom',
    ...(pour ? { pour } : {}),
    ...(offre ? { offre } : {}),
    titre,
    etape: l.etape,
    attend: l.attend,
    ...(l.aFaire && qui === 'maison' ? { aFaire: l.aFaire } : {}),
    ...(d?.responsable?.nom?.trim() ? { responsable: d.responsable.nom.trim() } : {}),
    ...(l.echeance && l.etape !== 'close' ? { echeance: l.echeance } : {}),
    depuis,
    ...(l.promis ? { promis: l.promis } : {}),
    liens: {
      ...(c ? { consultationId: c.id } : d?.consultationId ? { consultationId: d.consultationId } : {}),
      ...(v ? { visioId: v.id } : {}),
      ...(devis ? { devisId: devis.id } : {}),
      rdvIds: lienRdvs,
    },
    ...(l.qui ? { qui: l.qui } : {}),
    ...(l.pastille ? { pastille: l.pastille } : {}),
    ...(!d ? { virtuel: true } : {}),
    source,
    ...(telephone ? { telephone } : {}),
    ...(!clientId && lien.candidats?.length ? { candidats: lien.candidats } : {}),
    ...(manque?.length ? { manque } : {}),
    ...(reponses.length ? { reponses } : {}),
    journal,
    ...(serviceIds?.length ? { serviceIds } : {}),
    ...(l.cloture ? { cloture: l.cloture } : {}),
    ...(geste ? { geste } : {}),
    ...(devis ? { devis: { id: devis.id, ...(devis.number ? { numero: devis.number } : {}), statut: devis.status } } : {}),
    ...(v ? { visio: { id: v.id, debut: v.debut, statut: v.statut, aNoter: visioANoter } } : {}),
  };
}

/* ── TOUS LES DOSSIERS ────────────────────────────────────────────────── */

/** Les dossiers de la Maison : un par ligne `demandes`, un virtuel par
    consultation sans ligne, un virtuel par visio sans consultation ni ligne. */
export function dossiersDe(s: SourcesDesDossiers): Dossier[] {
  const consultations = new Map(s.consultations.map((c) => [c.id, c]));
  const visios = new Map(s.visios.map((v) => [v.id, v]));
  const visiosDeLaConsultation = new Map<string, VisioLue>();
  for (const v of [...s.visios].sort((a, b) => a.debut.localeCompare(b.debut))) {
    if (v.consultationId) visiosDeLaConsultation.set(v.consultationId, v);
  }
  const rdvs = new Map(s.rdvs.map((r) => [r.id, r]));
  const rdvsDuDevis = new Map<string, RdvLu[]>();
  const rdvsDuDossier = new Map<string, RdvLu[]>();
  for (const r of s.rdvs) {
    if (r.devisId) rdvsDuDevis.set(r.devisId, [...(rdvsDuDevis.get(r.devisId) ?? []), r]);
    if (r.dossierId) rdvsDuDossier.set(r.dossierId, [...(rdvsDuDossier.get(r.dossierId) ?? []), r]);
  }
  const devisSeuls = s.devis.filter((x) => x.kind === 'devis');
  const devisParId = new Map(devisSeuls.map((x) => [x.id, x]));

  /* La visio d'une consultation : la table d'abord, sinon ce que la consultation en garde. */
  const visioDe = (c: ConsultationLue | undefined, visioId?: string): VisioLue | undefined => {
    if (visioId && visios.get(visioId)) return visios.get(visioId);
    if (!c) return undefined;
    const t = visiosDeLaConsultation.get(c.id) ?? (c.visio?.id ? visios.get(c.visio.id) : undefined);
    if (t) return t;
    if (!c.visio?.id) return undefined;
    return {
      id: c.visio.id, consultationId: c.id, debut: c.visio.debut,
      statut: c.visio.statut ?? (c.visio.tenueLe ? 'tenue' : 'réservée'), nom: c.client?.name, telephone: c.client?.phone,
    };
  };

  const lignesParConsultation = new Set<string>();
  const lignesParVisio = new Set<string>();
  for (const d of s.demandes) {
    if (d.consultationId) lignesParConsultation.add(d.consultationId);
    if (d.visioId) lignesParVisio.add(d.visioId);
  }
  const ids = new Set(s.demandes.map((d) => d.id));
  const out: Dossier[] = [];

  const construis = (id: string, ligne: DemandeLue | undefined, c: ConsultationLue | undefined, v: VisioLue | undefined) => {
    const devis = new Map<string, DevisLu>();
    if (ligne?.devisId && devisParId.get(ligne.devisId)) devis.set(ligne.devisId, devisParId.get(ligne.devisId)!);
    for (const x of devisSeuls) {
      if (x.dossierId === id || (c && x.consultationId === c.id)) devis.set(x.id, x);
    }
    const lies = new Map<string, RdvLu>();
    const ajoute = (rid: string | undefined) => { const r = rid ? rdvs.get(rid) : undefined; if (r) lies.set(r.id, r); };
    ajoute(ligne?.apptId);
    for (const rid of ligne?.apptIds ?? []) ajoute(rid);
    ajoute(c?.rdvId);
    if (c) ajoute(idDuRdvDeLaPrivee(c.id));
    for (const x of devis.keys()) for (const r of rdvsDuDevis.get(x) ?? []) lies.set(r.id, r);
    for (const r of rdvsDuDossier.get(id) ?? []) lies.set(r.id, r);
    out.push(dossierDe({ id, ligne, consultation: c, visio: v, devis: [...devis.values()], rdvs: [...lies.values()], visioRdvId: v?.rdvId ?? undefined, s }));
  };

  for (const d of s.demandes) {
    /* Supprimée (2 décembre 2026) : aucun dossier, et sa consultation ni sa
       visio n'en refont un (sa ligne compte plus haut, dans les trois listes). */
    if (d.supprimeeLe) continue;
    const c = d.consultationId ? consultations.get(d.consultationId) : undefined;
    construis(d.id, d, c, visioDe(c, d.visioId));
  }
  for (const c of s.consultations) {
    const id = idDuDossierDeLaConsultation(c.id);
    if (lignesParConsultation.has(c.id) || ids.has(id)) continue;
    construis(id, undefined, c, visioDe(c));
  }
  for (const v of s.visios) {
    const id = idDuDossierDeLaVisio(v.id);
    if (v.consultationId || lignesParVisio.has(v.id) || ids.has(id)) continue;
    construis(id, undefined, undefined, v);
  }
  return out;
}

/** Retrouver un dossier par son adresse. `dem-cons-<id>` mène aussi à la ligne
    qui porte cette consultation (une privée réglée, `dem-privee-<id>`). */
export function trouveLeDossier(dossiers: readonly Dossier[], id: string): Dossier | undefined {
  const exact = dossiers.find((d) => d.id === id);
  if (exact) return exact;
  const cons = /^dem-cons-(.+)$/.exec(id)?.[1];
  if (cons) return dossiers.find((d) => d.liens.consultationId === cons);
  const vis = /^dem-visio-(.+)$/.exec(id)?.[1];
  if (vis) return dossiers.find((d) => d.liens.visioId === vis);
  return undefined;
}

/* ── LES LECTURES COMMUNES ────────────────────────────────────────────── */

export const quiAgitDans = (d: Pick<Dossier, 'etape' | 'qui'>): QuiAgit => d.qui ?? QUI_AGIT[d.etape];

/** La Maison doit agir : une étape ouverte, à elle, et un geste à faire. */
export const laMaisonDoitAgir = (d: Dossier): boolean => d.etape !== 'close' && quiAgitDans(d) === 'maison' && !!d.geste;

/** Le mot de la pastille d'un dossier. */
export const pastilleDuDossier = (d: Pick<Dossier, 'etape' | 'pastille'>): string => d.pastille ?? NOM_DE_L_ETAPE[d.etape];

/** Les dossiers encore ouverts d'une cliente, les plus pressants d'abord. */
export function dossiersOuvertsDe(dossiers: readonly Dossier[], clientId: string, maintenant = Date.now()): Dossier[] {
  return trieLesDossiers(dossiers.filter((d) => d.clientId === clientId && d.etape !== 'close'), maintenant);
}

/** Une action par dossier où la Maison doit agir (lot 3). */
export function actionsDesDossiers(dossiers: readonly Dossier[], _maintenant: number): Action[] {
  const out: Action[] = [];
  for (const d of dossiers) {
    if (!laMaisonDoitAgir(d)) continue;
    out.push({
      cle: `demande:${d.id}`,
      sorte: 'demande',
      ...(d.clientId ? { clientId: d.clientId } : {}),
      nom: d.pour ?? d.nom,
      ...(d.offre ? { offre: d.offre } : {}),
      quoi: d.geste!.quoi,
      ...(d.geste!.detail ? { detail: d.geste!.detail } : {}),
      etat: pastilleDuDossier(d),
      ...(d.echeance ? { echeance: d.echeance } : {}),
      ...(d.responsable ? { responsable: d.responsable } : {}),
      geste: { libelle: d.geste!.libelle, vers: d.geste!.vers },
      dossierId: d.id,
      depuis: d.depuis,
    });
  }
  return out;
}

/** LA PASTILLE « DEMANDES » DE LA BARRE : combien de dossiers attendent un geste de la Maison. */
export const pastilleDesDemandes = (dossiers: readonly Dossier[]): number => dossiers.filter(laMaisonDoitAgir).length;

/* ── LES FILTRES DE L'ÉCRAN ───────────────────────────────────────────── */

/** Les quatre groupes du filtre « Étape ». */
export type GroupeDEtape = 'maison' | 'cliente' | 'confirme' | 'close';
export const GROUPES_D_ETAPE: readonly { id: GroupeDEtape; dit: string }[] = [
  { id: 'maison', dit: 'À traiter par la Maison' },
  { id: 'cliente', dit: 'On attend sa réponse' },
  { id: 'confirme', dit: 'Rendez-vous confirmé' },
  { id: 'close', dit: 'Close' },
];
export function groupeDuDossier(d: Pick<Dossier, 'etape' | 'qui'>): GroupeDEtape {
  if (d.etape === 'close') return 'close';
  const q = quiAgitDans(d);
  return q === 'maison' ? 'maison' : q === 'cliente' ? 'cliente' : 'confirme';
}

export type FiltresDesDossiers = { offre?: Offre | 'toutes'; groupe?: GroupeDEtape | 'ouvertes'; responsable?: 'tous' | 'vous' | 'a-attribuer' | string };
export function filtreLesDossiers(dossiers: readonly Dossier[], f: FiltresDesDossiers, moi: string | undefined): Dossier[] {
  return dossiers.filter((d) => {
    if (f.offre && f.offre !== 'toutes' && d.offre !== f.offre) return false;
    const g = groupeDuDossier(d);
    if (!f.groupe || f.groupe === 'ouvertes') { if (g === 'close') return false; } else if (g !== f.groupe) return false;
    const r = f.responsable ?? 'tous';
    if (r === 'vous') return !!d.responsable && estAMoi(d.responsable, moi);
    if (r === 'a-attribuer') return !d.responsable && quiAgitDans(d) === 'maison';
    if (r !== 'tous') return !!d.responsable && estAMoi(d.responsable, r);
    return true;
  });
}

/** L'ordre de la liste : la Maison d'abord (le retard en tête, puis l'échéance), puis elle, puis le posé, puis le clos. */
export function trieLesDossiers(dossiers: readonly Dossier[], maintenant: number): Dossier[] {
  const rang: Record<GroupeDEtape, number> = { maison: 0, cliente: 1, confirme: 2, close: 3 };
  const t = (iso?: string) => (iso ? Date.parse(iso) : Number.POSITIVE_INFINITY);
  return [...dossiers].sort((a, b) => {
    const ga = groupeDuDossier(a), gb = groupeDuDossier(b);
    if (ga !== gb) return rang[ga] - rang[gb];
    if (ga === 'close') return Date.parse(b.cloture?.le ?? b.depuis) - Date.parse(a.cloture?.le ?? a.depuis);
    const ra = t(a.echeance) < maintenant, rb = t(b.echeance) < maintenant;
    if (ra !== rb) return ra ? -1 : 1;
    return (t(a.echeance) - t(b.echeance)) || (Date.parse(a.depuis) - Date.parse(b.depuis)) || a.id.localeCompare(b.id);
  });
}

/** LA BARRE DES ÉTAPES d'un dossier : faites, en cours, à venir. Le chemin suit
    son parcours (une réservation n'a ni visio ni devis). */
export type PasDuChemin = { cle: string; nom: string; sous?: string; etat: 'fait' | 'en-cours' | 'a-venir' };
export function cheminDuDossier(d: Dossier): PasDuChemin[] {
  const e = d.etape;
  /* Close après la séance : tout est fait. Close avant (écartée, essai) : la suite reste à venir. */
  const clos = e === 'close' && (d.cloture?.seule === true || d.liens.rdvIds.length > 0);
  /* UN PROJET (une consultation, Créer ou Réparer sans place prise) passe par
     la visio et le devis : la barre les montre à venir dès la demande reçue. */
  const projet = !!d.visio || !!d.devis || d.source === 'consultation'
    || ((d.offre === 'reparer' || d.offre === 'creer') && d.liens.rdvIds.length === 0);
  const auDebut = e === 'recue' || e === 'a-verifier';
  const avecVisio = !!d.visio || e === 'visio-a-planifier' || e === 'visio-planifiee' || (projet && auDebut && !d.devis);
  const avecDevis = !!d.devis || e === 'devis-a-preparer' || e === 'devis-envoye' || (projet && (auDebut || e === 'visio-a-planifier' || e === 'visio-planifiee'));
  const ordre: Etape[] = ['recue', 'a-verifier', 'visio-a-planifier', 'visio-planifiee', 'devis-a-preparer', 'devis-envoye', 'seance-a-planifier', 'rdv-confirme', 'suivi', 'close'];
  const ici = ordre.indexOf(e);
  const etat = (de: Etape[], fini: Etape): PasDuChemin['etat'] =>
    (de.includes(e) ? 'en-cours' : e === 'close' ? (clos ? 'fait' : 'a-venir') : ici > ordre.indexOf(fini) ? 'fait' : 'a-venir');
  const sourceDite = d.source === 'whatsapp' ? 'WhatsApp' : d.source === 'trone' ? 'au Trône' : 'site';
  const pas: PasDuChemin[] = [
    { cle: 'recue', nom: 'Demande reçue', sous: `${jourCourt(jourACotonou(Date.parse(d.depuis)))} · ${sourceDite}`, etat: e === 'recue' || e === 'a-verifier' ? 'en-cours' : 'fait' },
  ];
  if (avecVisio) {
    pas.push({
      cle: 'visio', nom: 'Visio',
      sous: d.visio ? `${momentDit(d.visio.debut)} · ${d.visio.statut}` : e === 'visio-a-planifier' ? 'à planifier' : undefined,
      etat: d.visio?.aNoter ? 'en-cours' : etat(['visio-a-planifier', 'visio-planifiee'], 'visio-planifiee'),
    });
  }
  if (avecDevis) {
    pas.push({ cle: 'devis', nom: 'Devis', sous: d.devis?.numero, etat: etat(['devis-a-preparer', 'devis-envoye'], 'devis-envoye') });
  }
  pas.push({
    cle: 'seance', nom: e === 'rdv-confirme' ? 'Rendez-vous' : 'Séance',
    sous: e === 'rdv-confirme' ? d.attend.replace(/^Sa séance, /, '') : e === 'seance-a-planifier' ? 'à planifier'
      : avecDevis && ordre.indexOf(e) < ordre.indexOf('seance-a-planifier') ? 'après son oui' : undefined,
    etat: etat(['seance-a-planifier', 'rdv-confirme'], 'rdv-confirme'),
  });
  pas.push({ cle: 'suivi', nom: 'Suivi', sous: d.cloture ? d.cloture.dit.toLowerCase() : 'si besoin', etat: e === 'suivi' ? 'en-cours' : clos ? 'fait' : 'a-venir' });
  return pas;
}

/* ── LES GESTES, EN DONNÉES (l'écran les écrit au magasin) ──────────────── */

/** LA LIGNE QU'UN DOSSIER VIRTUEL REÇOIT au premier geste de l'équipe. Elle
    garde l'identifiant du dossier (l'adresse ne change pas), sa consultation
    ou sa visio, et se dit « née au Trône » : statut `traitee`, que les
    lecteurs d'avant (Conversations, tableau de bord) ne prennent pas pour une
    demande du site à traiter. Le genre suit `genreEnBase` : `prospect`. */
export function ligneDuDossierVirtuel(
  d: Dossier,
  o: { consultation?: ConsultationLue; visio?: VisioLue; branchId: string; maintenantIso: string; par?: string },
): Demande {
  const nom = (o.consultation?.client?.name ?? o.visio?.nom ?? d.nom ?? '').trim();
  const [prenom, ...reste] = nom.split(/\s+/);
  const tel = d.telephone ?? o.consultation?.client?.phone ?? o.visio?.telephone ?? '';
  const n = numeroWa(tel);
  return {
    id: d.id,
    genre: 'prospect',
    createdAt: d.depuis,
    branchId: o.consultation?.branchId || o.branchId,
    prenom: prenom ?? '',
    ...(reste.length ? { nom: reste.join(' ') } : {}),
    telephone: n ? `+${n}` : '',
    besoin: besoinDeLOffre(d.offre),
    source: 'site',
    page: o.consultation ? '/consultation/' : '/visio/',
    consentementLe: d.depuis,
    statut: 'traitee',
    ...(d.clientId ? { clientId: d.clientId } : {}),
    ...(d.offre ? { offre: d.offre } : {}),
    ...(d.pour ? { pour: d.pour } : {}),
    ...(o.consultation ? { consultationId: o.consultation.id } : {}),
    ...(o.visio ? { visioId: o.visio.id } : d.liens.visioId ? { visioId: d.liens.visioId } : {}),
    neeAuTrone: { de: o.consultation ? 'consultation' : 'visio', le: o.maintenantIso, ...(o.par ? { par: o.par } : {}) },
  };
}

/** LA DEMANDE OUVERTE À LA MAIN pour une cliente (`?nouvelle=1&client=`). */
export function ligneOuverteALaMain(o: {
  id: string; fiche: Pick<FicheLue, 'id' | 'name' | 'phone'>; branchId: string; offre?: Offre; titre?: string;
  maintenantIso: string; par?: string; note?: string;
}): Demande {
  const [prenom, ...reste] = o.fiche.name.trim().split(/\s+/);
  const n = numeroWa(o.fiche.phone);
  const journal: EntreeDuJournal[] = [{ le: o.maintenantIso, ...(o.par ? { par: o.par } : {}), quoi: 'Demande ouverte au Trône', geste: 'ouverte' }];
  if (o.note?.trim()) journal.push({ le: o.maintenantIso, ...(o.par ? { par: o.par } : {}), quoi: `Note : ${o.note.trim()}`, geste: 'note' });
  return {
    id: o.id,
    genre: 'prospect',
    createdAt: o.maintenantIso,
    branchId: o.branchId,
    prenom: prenom ?? '',
    ...(reste.length ? { nom: reste.join(' ') } : {}),
    telephone: n ? `+${n}` : '',
    besoin: besoinDeLOffre(o.offre),
    source: 'trone',
    consentementLe: '',
    statut: 'traitee',
    clientId: o.fiche.id,
    ...(o.offre ? { offre: o.offre } : {}),
    ...(o.titre?.trim() ? { titre: o.titre.trim() } : {}),
    ...(o.par ? { responsable: { nom: o.par, le: o.maintenantIso } } : {}),
    journal,
    neeAuTrone: { de: 'main', le: o.maintenantIso, ...(o.par ? { par: o.par } : {}) },
  };
}

/** Une ligne de journal de plus, sans rien perdre de celles d'avant. */
export const avecLeJournal = (d: Pick<DemandeLue, 'journal'>, e: EntreeDuJournal): EntreeDuJournal[] => [...(d.journal ?? []), e];

/** LA CLÔTURE ÉCRITE. Le statut d'avant suit, pour les lecteurs qui ne
    connaissent que lui : une demande du site encore « nouvelle » devient
    « traitée » (ou « écartée » pour un essai, un doublon, une demande sans
    suite) ; une ligne née au Trône garde le sien. */
export function patchDeCloture(d: Pick<DemandeLue, 'statut' | 'journal' | 'neeAuTrone'>, raison: RaisonDeCloture, le: string, par?: string, mot?: string): Partial<Demande> {
  const ecarte = raison === 'essai' || raison === 'doublon' || raison === 'sans-suite' || raison === 'injoignable';
  const statut = d.neeAuTrone || (d.statut !== 'nouvelle' && d.statut !== 'rappelee') ? d.statut : ecarte ? 'ecartee' : 'traitee';
  const dit = RAISONS_DE_CLOTURE.find((r) => r.id === raison)?.dit ?? raison;
  return {
    close: { le, raison, ...(par ? { par } : {}), ...(mot?.trim() ? { mot: mot.trim() } : {}), ...(d.statut ? { statutAvant: d.statut } : {}) },
    ...(statut ? { statut } : {}),
    journal: avecLeJournal(d, { le, ...(par ? { par } : {}), quoi: `Close : ${dit}${mot?.trim() ? ` · ${mot.trim()}` : ''}`, geste: 'close' }),
  };
}

/** SUPPRIMER UNE DEMANDE (2 décembre 2026) : sa ligne s'efface, sauf quand une
    consultation ou une visio la ferait renaître (un dossier virtuel, une ligne
    qui en porte une) : alors elle se marque (`patchDeSuppression`). */
export const seSupprimeEnMarquant = (id: string, ligne: Pick<DemandeLue, 'consultationId' | 'visioId'> | undefined): boolean =>
  !ligne || !!ligne.consultationId || !!ligne.visioId || /^dem-(cons|visio)-/.test(id);

/** La marque : supprimée, rangée pour les lecteurs d'avant, et dite au journal. */
export function patchDeSuppression(d: Pick<DemandeLue, 'journal' | 'archiveeLe'>, le: string, par?: string): Partial<Demande> {
  return {
    supprimeeLe: le,
    ...(d.archiveeLe ? {} : { archiveeLe: le }),
    journal: avecLeJournal(d, { le, ...(par ? { par } : {}), quoi: 'Supprimée', geste: 'supprimee' }),
  };
}

/** Rouvrir : la clôture s'efface, le statut d'avant revient. */
export function patchDeReouverture(d: Pick<DemandeLue, 'statut' | 'journal' | 'close'>, le: string, par?: string): Partial<Demande> {
  return {
    close: undefined,
    ...(d.close?.statutAvant ? { statut: d.close.statutAvant } : {}),
    journal: avecLeJournal(d, { le, ...(par ? { par } : {}), quoi: 'Rouverte', geste: 'rouverte' }),
  };
}

/** « Je m'en occupe » et « Confier à » (C04). `par` : qui fait le geste. */
export function patchDePrise(d: Pick<DemandeLue, 'journal'>, nom: string, le: string, par?: string): Partial<Demande> {
  const confiee = !!par && plat(par) !== plat(nom);
  const prise: Prise = confiee ? { nom: nom.trim(), le, par } : { nom: nom.trim(), le };
  return {
    responsable: prise,
    journal: avecLeJournal(d, { le, ...(par ? { par } : { par: nom }), quoi: confiee ? `Confiée à ${nom.trim()}` : `Prise par ${nom.trim()}`, geste: confiee ? 'confiee' : 'prise' }),
  };
}

/** La suite choisie quand rien ne la déduit (C09). */
export function patchDeSuite(d: Pick<DemandeLue, 'journal'>, suite: SuiteChoisie, le: string, par?: string, serviceIds?: string[]): Partial<Demande> {
  const s = SUITES_CHOISIES.find((x) => x.id === suite);
  const etape: Etape = s?.etape ?? (suite === 'devis' ? 'devis-a-preparer' : 'a-verifier');
  return {
    etapeChoisie: { etape, suite, ...(serviceIds?.length ? { serviceIds } : {}), le, ...(par ? { par } : {}) },
    journal: avecLeJournal(d, { le, ...(par ? { par } : {}), quoi: `Suite choisie : ${s?.dit ?? (suite === 'devis' ? 'Devis' : suite)}`, geste: 'suite' }),
  };
}

/** Le rattachement dit par l'équipe : « C'est elle ». Une demande du site encore à traiter devient « convertie », comme « En faire une cliente ». */
export function patchDeRattachement(d: Pick<DemandeLue, 'statut' | 'journal' | 'neeAuTrone'>, fiche: Pick<FicheLue, 'id' | 'name'>, le: string, par?: string, nouvelle = false): Partial<Demande> {
  return {
    clientId: fiche.id,
    ...(!d.neeAuTrone && (d.statut === 'nouvelle' || d.statut === 'rappelee') ? { statut: 'convertie' as const } : {}),
    journal: avecLeJournal(d, { le, ...(par ? { par } : {}), quoi: nouvelle ? `Nouvelle fiche ouverte : ${fiche.name}` : `Rattachée à la fiche de ${fiche.name}`, geste: nouvelle ? 'fiche' : 'rattachee' }),
  };
}
