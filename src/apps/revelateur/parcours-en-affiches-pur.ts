import { heureDite as heureDeLInstant, parJour, type Creneau } from '../../shared/visio-pur';
import {
  ENVIE_A_REPARER, etatDit, insecable, parcoursDe, reponseDite,
  type Affiches, type Envie, type Ensuite, type EtatDesLocks, type Parcours, type RendezVous, type ReponseDuDebut,
} from '../../shared/envies-pur';
import { offreDeLEnvie, type Offre } from '../../shared/prochaine-action-pur';
import type { OnlineConsultation } from '../../shared/bridges';

/** Ce que le site dépose : la consultation sans rien de ce que le serveur seul
    écrit (ce qui a été réglé) ni de ce que la Maison calcule (points,
    estimation). Le serveur fait l'identifiant, la date et l'état ; une
    fonction d'avant garde ceux qu'on propose. */
export type ConsultationDuSite = Omit<OnlineConsultation, 'paidXof' | 'besoins'> & {
  besoins: { id: string; mots: string }[];
  /** Le moment voulu de la consultation privée (`momentVoulu` au serveur). */
  moment?: { jour: string; heure: string };
  /** CE QUE LE TRÔNE LIT (1er décembre 2026, section 9). */
  offre?: Offre;
  pageDOrigine?: string;
  sesReponses?: SesReponses;
  rendezVousRecommande?: RendezVousRecommande;
  /** Le rendez-vous qu'elle prend en déposant. Jamais `reservation` : la clé
      d'avant (mode, date, heure) que le Trône lit encore. */
  rendezVousPris?: { genre: RendezVous; jour?: string; heure?: string };
};
import { prixSelonLeCalibre, representantDeLaBande, type Bande, type PrestationTarifee } from './prix-calibre';

/* ══ LE PARCOURS EN AFFICHES, LA RÈGLE PURE — 17 novembre 2026 ═════════════
   Maquette « La consultation en affiches », validée par Yéman : « construis ».
   « Trop d'écriture. Des affiches dans le style de Canal Box. Enlever
   "Merci, la Maison confirme" : passer à la réservation. Pas de bilan sans
   rendez-vous. »

   UNE QUESTION PAR ÉCRAN, cinq questions, puis le rendez-vous : « 1 sur 5 ·
   Pour qui ? », « 2 sur 5 · Vos locks ? », trois questions selon la réponse,
   l'écran du rendez-vous (sans numéro), « Votre moment », le billet.

   CE MODULE NE CALCULE NI LECTURE, NI ESTIMATION, NI FOURCHETTE : le bilan
   est remis par la Maison, au rendez-vous. Il tient ce qui se juge sans
   écran : l'ordre des écrans, les mots des réponses, les tranches de locks
   (le nombre se lit AVANT le nom de la Maison), les fiches, les jours et les
   heures de « Votre moment », et ce que le site dépose.

   PUR : ni React, ni réseau, ni horloge. Le banc `verifie-les-envies`
   l'éprouve dans les deux sens. */

/* ── 1. LES ÉCRANS ────────────────────────────────────────────────────── */

export type Ecran =
  | 'pour' | 'locks'
  | 'etat' | 'envies' | 'besoins' | 'couronne'
  | 'epaisseur' | 'longueur' | 'duree'
  | 'depuis' | 'ses-locks' | 'comment'
  | 'rdv';

/** LE CHEMIN (18 novembre 2026, « Vos locks, deux chemins ») : le parcours,
    et pour des locks faites à la Maison ou ailleurs, leur état. `envies` :
    l'état n'est pas encore dit ; `en-forme` et `souci` : il l'est. */
export type Chemin = Parcours | 'en-forme' | 'souci';
export const cheminDe = (p: Parcours | null, etat: EtatDesLocks | null): Chemin | null =>
  (p === 'envies' && etat ? (etat === 'bien' ? 'en-forme' : 'souci') : p);

/** Les questions de chaque chemin, après « Pour qui ? » et « Vos locks ? ».
    Faites à la Maison ou ailleurs : « Comment vont vos locks ? », puis Vos
    envies (en forme) ou Ce qui ne va pas (un souci), puis Votre couronne.
    « Ce qui vous parle » ne se pose plus : en forme, ses envies de routine
    mènent à leur rituel ; un souci, ce qui ne va pas EST le besoin. */
export const QUESTIONS: Readonly<Record<Chemin, readonly Ecran[]>> = {
  envies: ['etat'],
  'en-forme': ['etat', 'envies', 'couronne'],
  souci: ['etat', 'besoins', 'couronne'],
  modele: ['epaisseur', 'longueur', 'duree'],
  defaire: ['depuis', 'ses-locks', 'comment'],
};
export const NOMBRE_DE_QUESTIONS = 5;

/** Les écrans dans l'ordre : avant la deuxième réponse, on ne connaît que les
    deux premiers ; avant l'état, que le troisième. */
export const ecransDe = (c: Chemin | null): Ecran[] => ['pour', 'locks', ...(c ? [...QUESTIONS[c], ...(c === 'envies' ? [] : ['rdv' as const])] : [])];

/** « 3 sur 5 » : le numéro d'une question. L'écran du rendez-vous n'en porte pas. */
export function numeroDe(ecran: Ecran, c: Chemin | null): number | null {
  const i = ecransDe(c).indexOf(ecran);
  return i >= 0 && i < NOMBRE_DE_QUESTIONS ? i + 1 : null;
}

/** Les traits du haut : un par question répondue ou en cours ; tous au rendez-vous. */
export const pasFaits = (ecran: Ecran, c: Chemin | null): number => numeroDe(ecran, c) ?? NOMBRE_DE_QUESTIONS;

/** L'écran d'après, en sautant ceux qui n'ont rien à montrer. */
export function ecranSuivant(ecran: Ecran, c: Chemin | null, sautes: readonly Ecran[] = []): Ecran {
  const tous = ecransDe(c).filter((e) => e === ecran || !sautes.includes(e));
  return tous[Math.min(tous.length - 1, tous.indexOf(ecran) + 1)] ?? ecran;
}

/** L'écran d'avant, par le même chemin. */
export function ecranPrecedent(ecran: Ecran, c: Chemin | null, sautes: readonly Ecran[] = []): Ecran {
  const tous = ecransDe(c).filter((e) => e === ecran || !sautes.includes(e));
  return tous[Math.max(0, tous.indexOf(ecran) - 1)] ?? ecran;
}

/** AUCUNE IMPASSE. Plus loin que « Vos envies » sans plus aucune envie
    choisie, alors qu'il en reste à choisir (un réglage du Trône a retiré la
    sienne) : elle revient à « Vos envies ». Un écran qui n'est pas de son
    chemin ramène à la question des locks (l'état pas encore dit : à
    « Comment vont vos locks ? »). */
export function ecranTenu(ecran: Ecran, c: Chemin | null, o: { choisies: number; montrees: number }): Ecran {
  const tous = ecransDe(c);
  if (!tous.includes(ecran)) return c === 'envies' && ecran !== 'pour' ? 'etat' : c ? 'locks' : 'pour';
  if (c === 'en-forme' && tous.indexOf(ecran) > tous.indexOf('envies') && o.choisies === 0 && o.montrees > 0) return 'envies';
  return ecran;
}

/* ── 2. LES MOTS DES RÉPONSES (ceux de la maquette) ───────────────────── */

export type LongueurId = 'court' | 'mi-long' | 'long' | 'inconnue';
/** Les trois longueurs de la Maison et leurs repères, ceux du Trône
    (`LONGUEURS`, shared/catalog.ts : le banc tient la copie) : le repère
    guide, le mot ne suffit pas. */
export const LONGUEURS_DITES: readonly { id: LongueurId; nom: string; repere: string }[] = [
  { id: 'court', nom: 'Courtes', repere: 'jusqu’aux épaules' },
  { id: 'mi-long', nom: 'Mi-longues', repere: 'des épaules aux omoplates' },
  { id: 'long', nom: 'Longues', repere: 'au-delà des omoplates' },
  { id: 'inconnue', nom: 'Je ne sais pas', repere: 'la Maison regardera avec vous' },
];

/** « Sans faux cheveux, avec des cheveux naturels en option » (Yéman) : jamais « extensions ». */
export type Avec = 'cheveux' | 'naturels';
export const AVEC: readonly { id: Avec; nom: string; dit: string; fiche: string }[] = [
  { id: 'cheveux', nom: 'Mes cheveux', dit: 'sans faux cheveux', fiche: 'Mes cheveux, sans faux cheveux' },
  { id: 'naturels', nom: 'Cheveux naturels', dit: 'en option', fiche: 'Cheveux naturels en option' },
];

/** « Court terme 6 mois, moyen terme 1 an, long terme + de 2 ans » (Yéman). */
export const DUREES: readonly { id: string; nom: string; dit: string }[] = [
  { id: 'court', nom: 'Court terme', dit: '6 mois' },
  { id: 'moyen', nom: 'Moyen terme', dit: '1 an' },
  { id: 'long', nom: 'Long terme', dit: 'plus de 2 ans' },
];

export const AGES: readonly { id: string; nom: string }[] = [
  { id: 'moins-1', nom: 'Moins d’1 an' }, { id: '1-3', nom: '1 à 3 ans' }, { id: '3-5', nom: '3 à 5 ans' }, { id: 'plus-5', nom: 'Plus de 5 ans' },
];

export const FACONS: readonly { id: string; nom: string; dit: string; fiche: string }[] = [
  { id: 'demeler', nom: 'Démêler', dit: 'je garde ma longueur', fiche: 'Vous gardez votre longueur' },
  { id: 'couper', nom: 'Couper', dit: 'je repars court', fiche: 'Vous repartez court' },
  { id: 'les-deux', nom: 'Couper puis démêler', dit: 'je garde une partie', fiche: 'Vous gardez une partie de votre longueur' },
  { id: 'inconnue', nom: 'Je ne sais pas', dit: 'la Maison vous conseille', fiche: 'La Maison vous conseille la façon' },
];

export const ENSUITES: readonly { id: Ensuite; nom: string; dit: string }[] = [
  { id: 'libres', nom: 'Cheveux libres', dit: 'sans locks' },
  { id: 'nouvelles', nom: 'Nouvelles locks', dit: 'un autre modèle' },
  { id: 'inconnu', nom: 'Je ne sais pas', dit: 'on en parle au rendez-vous' },
];

/** RÉPARER, DEUX CHEMINS (1er décembre 2026) : un souci réglé « zone » au
    Trône (Vos envies) demande où, et ce qu'elle souhaite. La maquette dit
    « Elles s'affinent au sommet · elle veut retrouver du volume ». */
export const ZONES: readonly { id: string; nom: string }[] = [
  { id: 'sommet', nom: 'Le sommet' }, { id: 'nuque', nom: 'La nuque' }, { id: 'tempes', nom: 'Les tempes' },
  { id: 'cotes', nom: 'Les côtés' }, { id: 'plusieurs', nom: 'Plusieurs zones' },
];
export const SOUHAITS: readonly { id: string; nom: string; dit?: string }[] = [
  { id: 'volume', nom: 'Retrouver du volume' }, { id: 'solides', nom: 'Des locks plus solides' },
  { id: 'inconnu', nom: 'Je ne sais pas', dit: 'la Maison vous conseille' },
];

/** Ce que disent les affiches du rendez-vous. « Le but de la visio c'est de
    répondre à vos inquiétudes en quelques minutes » (Yéman). */
export const LIGNE_DE_LA_VISIO = 'Un maître de la Maison répond à vos inquiétudes, en quelques minutes';
export const A_PARTIR_DE = ['à partir de', 'confirmé au fauteuil'] as const;

/** LES MOTS DES AFFICHES DU RENDEZ-VOUS SUIVENT LE PARCOURS, et une seule
    fonction les écrit : « vos cheveux » et « votre création » pour qui n'a
    pas encore de locks, « vos locks » et « votre rituel » sinon. */
export function motsDuRendezVous(p: Parcours): { visio: { nom: string; ligne: string }; privee: { nom: string; ligne: string; deduits: string } } {
  const sansLocks = p === 'modele';
  return {
    visio: { nom: 'Visio', ligne: LIGNE_DE_LA_VISIO },
    privee: {
      nom: 'Consultation privée',
      ligne: `À la Maison, devant ${sansLocks ? 'vos cheveux' : 'vos locks'}`,
      deduits: `de ${sansLocks ? 'votre création' : 'votre rituel'}`,
    },
  };
}

/* Un prix ne se coupe jamais sur deux lignes : `insecable` (envies-pur), la même règle qu'au Trône. */
export { insecable };

/* ── 3. LES TRANCHES DE LOCKS ─────────────────────────────────────────── */

/** Une tranche du barème de la Maison : la dernière n'a pas de plafond (aucune tête ne sort du barème). */
export type Tranche = { id: string; nom: string; de: number; a: number | null; coef: number };

export function tranchesDe(bandes: readonly Bande[]): Tranche[] {
  const tri = bandes.filter((b) => !!b && !!b.id && !!b.name).sort((x, y) => (x.maxLocks ?? Infinity) - (y.maxLocks ?? Infinity));
  let bas = 1;
  return tri.map((b, i) => {
    const haut = i === tri.length - 1 ? null : (b.maxLocks ?? null);
    const t: Tranche = { id: b.id, nom: b.name, de: bas, a: haut, coef: Number(b.coef) > 0 ? Number(b.coef) : 1 };
    bas = (b.maxLocks ?? bas) + 1;
    return t;
  });
}

/** « Jusqu’à 80 », « 81 à 150 », « Plus de 550 » : le nombre se lit avant le nom de la Maison. */
export const plageDite = (t: Pick<Tranche, 'de' | 'a'>): string =>
  (t.a === null ? (t.de <= 1 ? 'Tous les nombres' : `Plus de ${t.de - 1}`) : t.de <= 1 ? `Jusqu’à ${t.a}` : `${t.de} à ${t.a}`);

/** Le nombre tapé se traduit seul dans le nom de la Maison : 120 → Medium. */
export const trancheDuNombre = (n: number, tranches: readonly Tranche[]): Tranche | null =>
  (n >= 1 ? tranches.find((t) => n >= t.de && (t.a === null || n <= t.a)) ?? null : null);

/** Les comptes de locks que ces tranches tiennent : le représentant de
    chacune (son plafond ; cent de plus que la précédente pour la dernière),
    comme `/reserver/` l'annonce au serveur (`representantDeLaBande`). */
export function comptesDesTranches(tranches: readonly Pick<Tranche, 'id'>[], bandes: readonly Bande[]): number[] {
  return tranches
    .map((t) => bandes.find((b) => b.id === t.id))
    .filter((b): b is Bande => !!b)
    .map((b) => representantDeLaBande(b, bandes));
}

/** LE PRIX « À PARTIR DE » D'UNE PRESTATION POUR CES TRANCHES — 18 novembre
    2026. « Le Gbata se paie selon le nombre de locks » (Yéman) : par la règle
    du Catalogue, celle de `/reserver/` et du serveur (`prixSelonLeCalibre`),
    où le barème ne joue que sur une prestation qui « suit le modèle »
    (`scalesWithModel`) ; jamais une multiplication faite d'office par le
    site. Plusieurs tranches (une épaisseur large, ou rien de dit) : le plus
    petit prix. Sans prix au catalogue : 0, et rien ne s'affiche. */
export function prixAPartirDe(
  s: PrestationTarifee,
  tranches: readonly Pick<Tranche, 'id'>[],
  o: { bandes: readonly Bande[]; sets?: Record<string, Bande[]>; cats?: { id: string; parentId?: string }[]; baremeSuspendu?: boolean },
): number {
  const prix = tranches
    .map((t) => o.bandes.find((b) => b.id === t.id))
    .filter((b): b is Bande => !!b)
    .map((bande) => prixSelonLeCalibre(s, { bande, lockCount: representantDeLaBande(bande, o.bandes), sets: o.sets, cats: o.cats, baremeSuspendu: o.baremeSuspendu }))
    .filter((p): p is number => typeof p === 'number' && p > 0);
  if (prix.length) return Math.min(...prix);
  return prixSelonLeCalibre(s, { sets: o.sets, cats: o.cats, baremeSuspendu: o.baremeSuspendu }) ?? 0;
}

/** Le nombre tapé, propre : des chiffres, quatre au plus. */
export const nombreTape = (brut: string): string => brut.replace(/\D/g, '').slice(0, 4);

/* L'ÉPAISSEUR : un mot, un point dessiné, et le nombre de locks dessous. Une
   cliente ne connaît pas les noms de la Maison ; elle sait si elle veut des
   locks grosses ou fines. Chaque épaisseur tient la tranche de son rang dans
   le barème ; la dernière tient toutes celles qui restent. */
const NOMS_DES_EPAISSEURS: readonly { id: string; nom: string; r: number }[] = [
  { id: 'gros', nom: 'Gros', r: 11 }, { id: 'moyens', nom: 'Moyens', r: 8 }, { id: 'fins', nom: 'Fins', r: 5.5 },
  { id: 'tres-fins', nom: 'Très fins', r: 3.5 }, { id: 'extra-fins', nom: 'Extra fins', r: 2 },
];
export const EPAISSEUR_INCONNUE = 'inconnue';
export type Epaisseur = { id: string; nom: string; r: number; tranches: Tranche[] };

export function epaisseursDe(tranches: readonly Tranche[]): Epaisseur[] {
  const dernier = NOMS_DES_EPAISSEURS.length - 1;
  return NOMS_DES_EPAISSEURS
    .map((e, i) => ({ ...e, tranches: i < dernier ? tranches.slice(i, i + 1) : tranches.slice(i) }))
    /* Un barème plus court donne moins d'épaisseurs ; sans barème lisible, les cinq mots, sans nombre. */
    .filter((e) => tranches.length === 0 || e.tranches.length > 0);
}

/** « 351 à 450 », d'une épaisseur qui tient plusieurs tranches : de la première à la dernière. */
export const plageDeLEpaisseur = (e: Epaisseur): string =>
  (e.tranches.length ? plageDite({ de: e.tranches[0].de, a: e.tranches[e.tranches.length - 1].a }) : '');

/** Le nom de la Maison ne paraît qu'à la fin, sur la fiche : « Medium », « Nano, Pico ou Galaxy ». */
export function nomDuModele(e: Epaisseur | null): string {
  const noms = e?.tranches.map((t) => t.nom) ?? [];
  if (!noms.length) return 'À choisir ensemble';
  return noms.length === 1 ? noms[0] : `${noms.slice(0, -1).join(', ')} ou ${noms[noms.length - 1]}`;
}

/* ── 4. LES FICHES ────────────────────────────────────────────────────── */

export type Fiche = { nom: string; ligne: string; traits: [string, string][]; pied?: string };
const A_VOIR = 'À voir avec la Maison';
const nomDe = <T extends { id: string; nom: string }>(liste: readonly T[], id: string | null): T | undefined => liste.find((x) => x.id === id);

/** « Votre modèle » : le nom de la Maison, puis ses quatre réponses. Son prix reste sous clé. */
export function ficheDuModele(o: {
  epaisseur: Epaisseur | null; longueur: LongueurId | null; avec: Avec | null; duree: string | null;
  /** « 25 000 F les 75 locks », déjà dit dans la devise de la branche. */
  tarifDesNaturels: string;
}): Fiche {
  const l = nomDe(LONGUEURS_DITES, o.longueur);
  const d = nomDe(DUREES, o.duree);
  const plage = o.epaisseur ? plageDeLEpaisseur(o.epaisseur) : '';
  return {
    nom: nomDuModele(o.epaisseur),
    ligne: plage ? `${plage} locks` : 'La Maison vous conseille l’épaisseur',
    traits: [
      ['Épaisseur', o.epaisseur ? o.epaisseur.nom : A_VOIR],
      ['Longueur', !l || l.id === 'inconnue' ? A_VOIR : l.nom],
      ['Avec', (AVEC.find((a) => a.id === o.avec) ?? AVEC[0]).fiche],
      ['Durée', d ? `${d.nom} · ${d.dit}` : ''],
    ],
    ...(o.avec === 'naturels' ? { pied: `Cheveux naturels : ${o.tarifDesNaturels}` } : {}),
  };
}

/** « Défaire vos locks » : la façon en grand, puis ses réponses. */
export function ficheADefaire(o: {
  depuis: string | null; epaisseur: Epaisseur | null; longueur: LongueurId | null; facon: string | null; ensuite: Ensuite | null;
}): Fiche {
  const f = nomDe(FACONS, o.facon) ?? FACONS[FACONS.length - 1];
  const l = nomDe(LONGUEURS_DITES, o.longueur);
  const x = ENSUITES.find((e) => e.id === o.ensuite);
  const plage = o.epaisseur ? plageDeLEpaisseur(o.epaisseur) : '';
  return {
    nom: f.id === 'inconnue' ? 'À choisir ensemble' : f.nom,
    ligne: f.fiche,
    traits: [
      ['Depuis', nomDe(AGES, o.depuis)?.nom ?? ''],
      ['Épaisseur', !o.epaisseur ? A_VOIR : plage ? `${o.epaisseur.nom} · ${plage.toLowerCase()} locks` : o.epaisseur.nom],
      ['Longueur', !l || l.id === 'inconnue' ? A_VOIR : l.nom],
      ['Ensuite', !x || x.id === 'inconnu' ? A_VOIR : x.nom],
    ],
  };
}

/* ── 5. LES BESOINS, LUS POUR LE SITE ─────────────────────────────────── */

/** Ce que le site garde d'un besoin de `mnd_besoins` : ses mots, sa famille
    (l'envie), sa garde. Ses prestations, ses points, les seuils et les paliers
    ne servent plus ici : le navigateur ne calcule plus rien, et la lecture se
    fait au Trône. */
export type BesoinDuSite = { id: string; famille: string; mots: string; garde: boolean };

const objet = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {});

/** Les besoins que le site montre : écrits, et reliés à une prestation au
    moins (un besoin sans prestation ne paraît pas, le Trône le dit ainsi). */
export function besoinsDuSite(doc: unknown): BesoinDuSite[] {
  const liste = objet(doc).besoins;
  if (!Array.isArray(liste)) return [];
  const vus = new Set<string>();
  const out: BesoinDuSite[] = [];
  for (const brut of liste) {
    const b = objet(brut);
    const id = typeof b.id === 'string' ? b.id : '';
    const mots = typeof b.mots === 'string' ? b.mots.trim() : '';
    if (!id || !mots || vus.has(id) || !Array.isArray(b.prestations) || b.prestations.length === 0) continue;
    vus.add(id);
    out.push({ id, famille: String(b.famille ?? ''), mots, garde: b.garde === 'peau' });
  }
  return out;
}

/** Ce que la garde « peau » écarte (détox, décapant), tel que le Trône l'a réglé. La décoloration
    n'en est plus (17 novembre 2026) : elle se réserve directement, comme le reste de la couleur. */
export function ecarteesParLaPeau(doc: unknown): string[] {
  const liste = objet(doc).ecartesParLaPeau;
  return Array.isArray(liste) ? liste.filter((s): s is string => typeof s === 'string') : [];
}

/** CE QUI NE VA PAS (18 novembre 2026) : les besoins de Réparer, tous, dans
    l'ordre où la direction les a rangés (Système › Besoins et règles). */
export const besoinsDuSouci = (besoins: readonly BesoinDuSite[]): BesoinDuSite[] => besoins.filter((b) => b.famille === ENVIE_A_REPARER);

/** Quatre besoins par envie choisie ; les autres sous « Tout voir ». */
export const BESOINS_D_ABORD = 4;
export function besoinsAMontrer(besoins: readonly BesoinDuSite[], envie: string, tout: boolean): { montres: BesoinDuSite[]; reste: number } {
  const siens = besoins.filter((b) => b.famille === envie);
  const montres = tout ? siens : siens.slice(0, BESOINS_D_ABORD);
  return { montres, reste: siens.length - montres.length };
}

/* ── 6. VOTRE MOMENT : LES JOURS ET LES HEURES ────────────────────────── */

/** Une heure à toucher : `cle` part au serveur (l'instant d'une visio, « HH:MM » au Carnet). */
export type Heure = { cle: string; dit: string; maitre?: string };
export type JourOuvert = { jour: string; heures: Heure[] };

/** « 8 h 30 », « 10 h 00 ». Illisible : rendu tel quel. */
export function heureEnMots(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim());
  return m ? `${Number(m[1])} h ${m[2]}` : String(hhmm ?? '');
}

/** Les quarts d'heure libres de la visio (fonction `visio-salle`), rangés par jour de Cotonou. */
export const joursDeLaVisio = (creneaux: readonly Creneau[]): JourOuvert[] =>
  parJour(creneaux).map((j) => ({ jour: j.jour, heures: j.creneaux.map((c) => ({ cle: c.debut, dit: heureEnMots(heureDeLInstant(c.debut)) })) }));

/** Les jours du Carnet qui gardent au moins une heure libre, dans l'ordre de l'horizon. */
export function joursDuCarnet(jours: readonly string[], heuresDe: (iso: string) => readonly { heure: string; maitre: string }[]): JourOuvert[] {
  const out: JourOuvert[] = [];
  for (const jour of jours) {
    const heures = heuresDe(jour).map((h) => ({ cle: h.heure, dit: heureEnMots(h.heure), maitre: h.maitre }));
    if (heures.length) out.push({ jour, heures });
  }
  return out;
}

/** LES MOMENTS DE LA CONSULTATION PRIVÉE que le serveur posera (`moments-privee`
    de visio-salle : jamais le jour même, la grille, 08:30, une place en ligne
    à la fois), rangés par jour, sans double. `null` : une réponse illisible
    (une fonction d'avant ne connaît pas ce geste), le Carnet prend le relais. */
export function joursDesMoments(moments: unknown): JourOuvert[] | null {
  if (!Array.isArray(moments)) return null;
  const parJourDit = new Map<string, Heure[]>();
  for (const brut of moments) {
    const o = objet(brut);
    const jour = typeof o.jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.jour) ? o.jour : '';
    const heure = typeof o.heure === 'string' && /^\d{2}:\d{2}$/.test(o.heure) ? o.heure : '';
    if (!jour || !heure) continue;
    const liste = parJourDit.get(jour) ?? [];
    if (!liste.some((h) => h.cle === heure)) liste.push({ cle: heure, dit: heureEnMots(heure) });
    parJourDit.set(jour, liste);
  }
  return [...parJourDit.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([jour, heures]) => ({ jour, heures: heures.sort((a, b) => a.cle.localeCompare(b.cle)) }));
}

/** Les quatre prochains jours ouverts, en puces. */
export const JOURS_EN_PUCES = 4;

/** Les puces : les quatre prochains jours ouverts, et le jour choisi au calendrier quand il est plus loin. */
export function pucesDesJours(ouverts: readonly JourOuvert[], choisi: string | null): string[] {
  const quatre = ouverts.slice(0, JOURS_EN_PUCES).map((j) => j.jour);
  return choisi && !quatre.includes(choisi) && ouverts.some((j) => j.jour === choisi) ? [...quatre, choisi] : quatre;
}

/** « Plus de dates » ne se montre que s'il y en a. */
export const ilYAPlusDeDates = (ouverts: readonly JourOuvert[]): boolean => ouverts.length > JOURS_EN_PUCES;

/** Le premier et le dernier mois du calendrier : ceux des jours ouverts. */
export function moisDesJours(ouverts: readonly JourOuvert[]): { premier: string; dernier: string } | null {
  if (!ouverts.length) return null;
  return { premier: ouverts[0].jour.slice(0, 7), dernier: ouverts[ouverts.length - 1].jour.slice(0, 7) };
}

const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const SEMAINE_COURTE = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const leJour = (iso: string): Date => new Date(`${iso}T12:00:00Z`);

/** « mer. 18 » ce mois-ci ; « ven. 4 déc. » dès que le mois change. */
export function jourEnPuce(iso: string, aujourdhui: string): string {
  const d = leJour(iso);
  if (Number.isNaN(d.getTime())) return iso;
  /* L'année se dit dès qu'elle n'est plus celle d'aujourd'hui (« ven. 8 janv. 2027 ») : une date montrée à une cliente ne prête jamais à confusion. */
  return `${SEMAINE_COURTE[d.getUTCDay()]} ${d.getUTCDate()}${iso.slice(0, 7) === aujourdhui.slice(0, 7) ? '' : ` ${MOIS_COURTS[d.getUTCMonth()]}${String(d.getUTCFullYear()) === aujourdhui.slice(0, 4) ? '' : ` ${d.getUTCFullYear()}`}`}`;
}

/** « Mercredi 18 novembre 2026 », « Mardi 1er décembre 2026 » : l'année toujours, sur une date montrée à une cliente. */
export function jourEnToutesLettres(iso: string): string {
  const d = leJour(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const j = d.getUTCDate();
  const t = `${SEMAINE[d.getUTCDay()]} ${j === 1 ? '1er' : j} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}`;
}

/* ── 7. LE NUMÉRO ─────────────────────────────────────────────────────── */

/** Le numéro tel qu'il part : avec son indicatif, sauf s'il le porte déjà. */
export function numeroEntier(indicatif: string, saisi: string): string {
  const n = String(saisi ?? '').trim();
  return /^(\+|00)/.test(n) ? n : `${indicatif} ${n}`.trim();
}

/** Huit chiffres au moins : un numéro qu'on peut joindre. */
export const numeroLisible = (saisi: string): boolean => String(saisi ?? '').replace(/\D/g, '').length >= 8;

/* ── 8. CE QUE LE SITE DÉPOSE ─────────────────────────────────────────── */

export type Reponses = {
  pour: 'moi' | 'enfant' | null;
  locks: ReponseDuDebut | null;
  /** Faites à la Maison ou ailleurs : en forme, ou un souci (18 novembre 2026). */
  etat: EtatDesLocks | null;
  /** Les envies choisies (identifiants), dans l'ordre où elle les a touchées. */
  envies: string[];
  besoins: string[];
  /** Le nombre de locks tapé, ou rien. */
  nombre: string;
  /** La tranche choisie ou traduite du nombre (identifiant du barème). */
  calibre: string | null;
  longueur: LongueurId | null;
  /** L'épaisseur (parcours du modèle, parcours à défaire) : son identifiant, ou « inconnue ». */
  epaisseur: string | null;
  avec: Avec | null;
  duree: string | null;
  depuis: string | null;
  facon: string | null;
  ensuite: Ensuite | null;
  /** Un souci réglé « zone » (1er décembre 2026) : où (`ZONES`), et ce qu'elle souhaite (`SOUHAITS`). */
  zone: string | null;
  souhait: string | null;
};

export const REPONSES_VIDES: Reponses = {
  pour: null, locks: null, etat: null, envies: [], besoins: [], nombre: '', calibre: null, longueur: null,
  epaisseur: null, avec: null, duree: null, depuis: null, facon: null, ensuite: null, zone: null, souhait: null,
};

/** Changer la première réponse. SANS CHANGER DE PARCOURS (« faites
    ailleurs » vers « faites à la Maison MND »), ses réponses restent ; l'îlot
    retire seulement les envies que la nouvelle réponse écarte
    (`rangeLesChoisies`). Elles ne repartent de zéro que si le PARCOURS
    change : l'épaisseur voulue d'un modèle n'est pas celle de locks à défaire. */
export function apresLaReponseDuDebut(r: Reponses, locks: ReponseDuDebut): Reponses {
  if (r.locks === locks) return r;
  return r.locks && parcoursDe(r.locks) === parcoursDe(locks) ? { ...r, locks } : { ...REPONSES_VIDES, pour: r.pour, locks };
}

export type Moment = { jour: string; heure: string };

/** Ce qu'elle a dit, pour la consultation comme pour le rituel réservé. */
type CeQuElleADit = {
  parcours: Parcours; reponses: Reponses;
  envies: readonly Envie[]; besoins: readonly BesoinDuSite[];
  tranche: Tranche | null; epaisseur: Epaisseur | null; fiche: Fiche | null;
};

/** SES RÉPONSES EN LIGNES LISIBLES, quel que soit le parcours : celles de
    `answers.fiche` (sans le rendez-vous demandé) et de `sesReponses.fiche`. */
export function lignesDesReponses(o: CeQuElleADit): [string, string][] {
  const r = o.reponses;
  const locks = Number(r.nombre) > 0 ? Number(r.nombre) : undefined;
  const souci = o.parcours === 'envies' && r.etat === 'souci';
  const souhait = nomDe(SOUHAITS, r.souhait);
  const lignes: [string, string][] = [
    ['Pour', r.pour === 'enfant' ? 'Son enfant' : 'Elle'],
    ['Ses locks', r.locks ? reponseDite(r.locks) : ''],
    ...(o.parcours === 'envies'
      ? [
        ['État', r.etat ? etatDit(r.etat) : ''] as [string, string],
        /* Un souci : ce qui ne va pas dit tout ; « Réparer » ne se recopie pas. */
        ['Envies', r.etat === 'souci' ? '' : o.envies.map((e) => e.nom).join(', ')] as [string, string],
        ['Ce qui ne va pas', r.etat === 'souci' ? o.besoins.map((b) => b.mots).join(', ') : ''] as [string, string],
        /* La zone et le souhait d'un souci réglé « zone » (1er décembre 2026). */
        ['Où', souci ? nomDe(ZONES, r.zone)?.nom ?? '' : ''] as [string, string],
        ['Son souhait', souci && souhait ? (souhait.id === 'inconnu' ? A_VOIR : souhait.nom) : ''] as [string, string],
        ['Locks', locks ? `${locks}${o.tranche ? ` · ${o.tranche.nom}` : ''}` : o.tranche ? `${plageDite(o.tranche)} · ${o.tranche.nom}` : ''] as [string, string],
        /* « Je ne sais pas » ne se recopie jamais tel quel : à voir avec la Maison. */
        ['Longueur', r.longueur === 'inconnue' ? A_VOIR : LONGUEURS_DITES.find((l) => l.id === r.longueur)?.nom ?? ''] as [string, string],
      ]
      : o.fiche ? [['Demande', o.fiche.nom] as [string, string], ...o.fiche.traits] : []),
  ];
  return lignes.filter(([, v]) => v !== '');
}

/* ── 9. CE QUE LE TRÔNE LIT — 1er décembre 2026 (« La prochaine action ») ──
   « Tout ce qui arrive du site en ouvre une demande au Trône » (choix C07).
   Une consultation et un rituel réservé portent, sous des clés que le Trône
   lit telles quelles : leur OFFRE (l'une des six, choix C06), la page d'où
   elle arrive, SES RÉPONSES (ce qu'elle observe, où, depuis quand, ce
   qu'elle souhaite, sa couronne, et ses lignes lisibles), et le RENDEZ-VOUS
   RECOMMANDÉ par la règle de Vos envies. Jamais un montant. */

/** Ses réponses, pour le Trône. Les mots sont ceux qu'elle a lus, « Je ne
    sais pas » devenu « À voir avec la Maison ». */
export type SesReponses = {
  pour: 'moi' | 'enfant';
  /** Ses locks : `maison`, `ailleurs`, `aucune`, `defaire` (la deuxième question). */
  locks?: ReponseDuDebut;
  /** Leur état : `bien`, `souci`. */
  etat?: EtatDesLocks;
  /** Ce qu'elle observe : les mots des soucis touchés. */
  observe: string[];
  /** Où : la zone, quand un souci la demande (« Le sommet »). */
  zone?: string;
  /** Depuis quand : l'âge de ses locks, quand elle l'a dit (« 1 à 3 ans »). */
  depuis?: string;
  /** Ce qu'elle souhaite : ses envies, son souhait, la façon et la suite, son modèle. */
  souhaite: string[];
  /** Sa couronne, dite : « 120 locks · Medium · Mi-longues ». */
  couronne?: string;
  /** Ses réponses en lignes lisibles (`lignesDesReponses`). */
  fiche: [string, string][];
};

export function sesReponsesDe(o: CeQuElleADit): SesReponses {
  const r = o.reponses;
  const souci = o.parcours === 'envies' && r.etat === 'souci';
  const longueur = r.longueur === 'inconnue' ? '' : LONGUEURS_DITES.find((l) => l.id === r.longueur)?.nom ?? '';
  const locks = Number(r.nombre) > 0 ? Number(r.nombre) : 0;
  const souhait = souci ? nomDe(SOUHAITS, r.souhait) : undefined;
  const zone = souci ? nomDe(ZONES, r.zone)?.nom : undefined;
  const depuis = o.parcours === 'defaire' ? nomDe(AGES, r.depuis)?.nom : undefined;
  const facon = nomDe(FACONS, r.facon);
  const ensuite = ENSUITES.find((x) => x.id === r.ensuite);
  const plage = o.epaisseur ? plageDeLEpaisseur(o.epaisseur) : '';
  const souhaite = o.parcours === 'envies'
    ? (souci ? (souhait ? [souhait.id === 'inconnu' ? A_VOIR : souhait.nom] : []) : o.envies.map((e) => e.nom))
    : o.parcours === 'defaire'
      ? [facon ? facon.fiche : '', ensuite && ensuite.id !== 'inconnu' ? ensuite.nom : ''].filter(Boolean)
      : o.fiche ? [o.fiche.nom, (AVEC.find((a) => a.id === r.avec) ?? AVEC[0]).fiche] : [];
  const couronne = o.parcours === 'envies'
    ? [locks ? `${locks} locks` : o.tranche ? `${plageDite(o.tranche)} locks` : '', o.tranche?.nom ?? '', longueur]
    : o.parcours === 'defaire' ? [o.epaisseur ? `${o.epaisseur.nom}${plage ? ` · ${plage.toLowerCase()} locks` : ''}` : '', longueur] : [];
  const ditCouronne = couronne.filter(Boolean).join(' · ');
  return {
    pour: r.pour === 'enfant' ? 'enfant' : 'moi',
    ...(r.locks ? { locks: r.locks } : {}),
    ...(o.parcours === 'envies' && r.etat ? { etat: r.etat } : {}),
    observe: souci ? o.besoins.map((b) => b.mots) : [],
    ...(zone ? { zone } : {}),
    ...(depuis ? { depuis } : {}),
    souhaite,
    ...(ditCouronne ? { couronne: ditCouronne } : {}),
    fiche: lignesDesReponses(o),
  };
}

/** Le rendez-vous que la règle de Vos envies recommande : le rituel (ses
    prestations), la visio, la consultation privée. */
export type RendezVousRecommande = { rituel?: string[]; visio?: true; privee?: true };
export const rendezVousRecommandeDe = (a: Pick<Affiches, 'rituel' | 'regard'>): RendezVousRecommande => ({
  ...(a.rituel ? { rituel: [...a.rituel.prestations] } : {}),
  ...(a.regard?.visio ? { visio: true as const } : {}),
  ...(a.regard?.privee ? { privee: true as const } : {}),
});

/** L'OFFRE D'UNE DEMANDE VENUE DE LA CONSULTATION (choix C06) : un enfant,
    MND Kids ; sans locks encore, Créer ; des locks à défaire et un souci,
    Réparer ; sinon la première des envies qui mènent à CE rendez-vous (celles
    du rituel pour le rituel, celles du regard pour la visio), rangée par
    `offreDeLEnvie` ; à défaut, la première de ses envies. */
export function offreDeLaConsultation(parcours: Parcours, r: Pick<Reponses, 'pour' | 'etat' | 'envies'>, envies: readonly string[] = []): Offre | undefined {
  if (r.pour === 'enfant') return 'kids';
  if (parcours === 'modele') return offreDeLEnvie('creer');
  if (parcours === 'defaire') return offreDeLEnvie('defaire');
  if (r.etat === 'souci') return offreDeLEnvie(ENVIE_A_REPARER);
  for (const id of [...envies, ...r.envies]) {
    const o = offreDeLEnvie(id);
    if (o) return o;
  }
  return undefined;
}

/** LA CONSULTATION DÉPOSÉE : ses réponses, sa couronne, le rendez-vous
    demandé. AUCUNE LECTURE, AUCUNE ESTIMATION, AUCUN MONTANT : le bilan est
    remis par la Maison, au rendez-vous. `answers.fiche` porte ses réponses en
    lignes lisibles, quel que soit le parcours. Le 1er décembre 2026, ce que
    le Trône lit : `offre`, `pageDOrigine`, `sesReponses`,
    `rendezVousRecommande`, `rendezVousPris` (le rendez-vous qu'elle prend en
    déposant ; le serveur pose ensuite `visio`, `momentVoulu`, `rdvId`). */
export function consultationADeposer(o: CeQuElleADit & {
  id: string; maintenant: string; prenom: string; telephone: string; devise: string; branchId: string;
  rendezVous: RendezVous; moment?: Moment;
  offre?: Offre; pageDOrigine?: string; recommande?: RendezVousRecommande;
}): ConsultationDuSite {
  const r = o.reponses;
  const longueur = r.longueur && r.longueur !== 'inconnue' ? r.longueur : undefined;
  const locks = Number(r.nombre) > 0 ? Number(r.nombre) : undefined;
  const calibre = o.parcours === 'envies' ? o.tranche : o.epaisseur?.tranches[0] ?? null;
  const souci = o.parcours === 'envies' && r.etat === 'souci';
  const lignes: [string, string][] = [
    ...lignesDesReponses(o),
    ['Rendez-vous demandé', o.rendezVous === 'visio' ? 'Visio' : 'Consultation privée'],
  ];
  return {
    id: o.id,
    createdAt: o.maintenant,
    parcours: o.parcours === 'modele' ? 'creation' : 'sos',
    client: { name: o.prenom, phone: o.telephone, city: '', currency: o.devise },
    answers: {
      parcours: o.parcours,
      pour: r.pour ?? 'moi',
      locks: r.locks ?? '',
      ...(o.parcours === 'envies' && r.etat ? { etat: r.etat } : {}),
      envies: o.envies.map((e) => ({ id: e.id, nom: e.nom })),
      besoins: o.besoins.map((b) => b.mots),
      ...(o.parcours === 'modele' ? { modele: { epaisseur: r.epaisseur, longueur: r.longueur, avec: r.avec, duree: r.duree } } : {}),
      ...(o.parcours === 'defaire' ? { defaire: { depuis: r.depuis, epaisseur: r.epaisseur, longueur: r.longueur, facon: r.facon, ensuite: r.ensuite } } : {}),
      /* La zone et le souhait d'un souci (1er décembre 2026), leurs identifiants. */
      ...(souci && r.zone ? { zone: r.zone } : {}),
      ...(souci && r.souhait ? { souhait: r.souhait } : {}),
      rendezVous: o.rendezVous,
      fiche: lignes.filter(([, v]) => v !== ''),
    },
    ...(o.offre ? { offre: o.offre } : {}),
    ...(o.pageDOrigine ? { pageDOrigine: o.pageDOrigine } : {}),
    sesReponses: sesReponsesDe(o),
    ...(o.recommande ? { rendezVousRecommande: o.recommande } : {}),
    rendezVousPris: { genre: o.rendezVous, ...(o.moment ? { jour: o.moment.jour, heure: o.moment.heure } : {}) },
    branchId: o.branchId,
    status: 'nouvelle',
    modalite: 'auto',
    besoins: o.besoins.map((b) => ({ id: b.id, mots: b.mots })),
    couronne: {
      ...(o.parcours === 'envies' && locks ? { locks } : {}),
      ...(calibre ? { calibreId: calibre.id } : {}),
      ...(o.parcours === 'envies' ? (o.tranche ? { calibreDit: o.tranche.nom } : {}) : o.epaisseur?.tranches.length ? { calibreDit: nomDuModele(o.epaisseur) } : {}),
      ...(longueur ? { longueur } : {}),
      ...(r.locks && r.locks !== 'defaire' ? { nees: r.locks } : {}),
      pour: r.pour ?? 'moi',
    },
    ...(o.besoins.some((b) => b.garde) ? { garde: 'peau' as const } : {}),
    ...(o.moment ? { moment: o.moment } : {}),
  };
}

/** Le mot qui accompagne un rituel réservé (`demande-submit`, champ `mot`) :
    ce qu'elle a dit, pour la personne qui la reçoit. Jamais un montant. */
export function motDuRituel(o: { envies: readonly Envie[]; besoins: readonly BesoinDuSite[]; fiche: Fiche | null; longueur: LongueurId | null; etat?: EtatDesLocks | null }): string {
  const l = LONGUEURS_DITES.find((x) => x.id === o.longueur);
  return [
    'Consultation du site',
    o.etat ? `État : ${etatDit(o.etat).toLowerCase()}` : '',
    o.envies.length ? `Envies : ${o.envies.map((e) => e.nom).join(', ')}` : '',
    o.besoins.length ? `Besoins : ${o.besoins.map((b) => b.mots).join(' ; ')}` : '',
    o.fiche ? `${o.fiche.nom} · ${o.fiche.traits.filter(([, v]) => v).map(([k, v]) => `${k} : ${v}`).join(' · ')}` : '',
    !o.fiche && l && l.id !== 'inconnue' ? `Longueur : ${l.nom.toLowerCase()}` : '',
  ].filter(Boolean).join(' · ').slice(0, 900);
}
