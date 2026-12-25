/* ══ AUJOURD'HUI · LES ACTIONS DU JOUR · 1er décembre 2026 ══════════════════
   « La prochaine action », lot 1 (choix C01 à C05). L'écran d'entrée de toute
   l'équipe dit, ligne par ligne : la cliente, ce qu'il faut faire, qui s'en
   occupe, pour quand, et un geste.

   CE FICHIER FABRIQUE LES ACTIONS À PARTIR DES JUGES QUI EXISTENT DÉJÀ. Il
   n'écrit aucune seconde règle : chaque source est jugée là où elle l'était.
   · messages à répondre : la boîte des Conversations (`boitesDeLaMaison`,
     `attendUneReponse`), la même que leur salle d'attente ; qui la tient par
     `quiTient` (qui-tient-pur) ; délai : une heure depuis son message (C05) ;
   · les envois retenus et ceux qui partent : `resumeDeLaSalle`
     (salle-des-envois), l'ancienne pastille de la barre du haut ;
   · à reprogrammer : `estAReprogrammer`, `etatDuReport` (a-reprogrammer-pur) ;
   · les rendez-vous du jour et leur état : `etatDeLAttente`
     (rendez-vous-en-attente-pur), `estSuggere`, et « à clore » comme au
     Carnet (`estAClore`, une date passée encore confirmée ou en attente) ;
   · les restes dus : `restesDus` (la règle des Impayés), et la liste « à
     appeler » des relances (`piecesAAppeler`, relances-pur) ;
   · la liste d'attente : `joursQuiAttendent` (liste-d-attente-pur) ;
   · avis à relire et bilans à remettre : les deux nombres que Conversations ›
     Aujourd'hui assemble (`reponsesARelire`, `seancesSansBilan`) ;
   · les devis hors demande : la relance de `relanceDuDevisDue`
     (devis-lisible-pur, lot 4a : envoyé ou à valider par elle, trois jours
     sans réponse, la dernière relance comprise), et un brouillon oublié ;
   · suggérer un rendez-vous (2 décembre 2026) : `lesClientesASuggerer`
     (suggerer-un-rendez-vous-pur), dix au plus, les plus en retard d'abord ;
   · les messages de l'équipe (15 décembre 2026, « Fais aussi lire les
     messages de l'équipe dans Aujourd'hui », Yéman) : `actionsDesMessagesDeLEquipe`,
     pour la direction seule (le crochet ne les passe qu'à elle, et la base ne
     les donne qu'à elle).

   CE QUI N'EN FABRIQUE PAS : les consultations, les visios, les demandes du
   site (elles viennent des dossiers, `actionsDesDossiers`, lot 3), et un devis
   dont un dossier porte l'identifiant (`liens.devisId`).

   Pur : `scripts/verifie-aujourdhui.mjs` le prouve (et `--prouve`). */
import {
  DELAIS, VERS, enRetard, finDeJournee, plus, retardDit, trieLesActions, mesActions, plusAnciennes,
  type Action, type Offre,
} from './prochaine-action-pur';
import { quiTient, type PrisesDesBoites } from './qui-tient-pur';
import { adresseDeLaBoite } from './recus-pur';
import type { Boite } from './boite-unique-pur';
import {
  EQUIPE_APRES_LA_DERNIERE_MS, EQUIPE_DU_REPORT_APRES_MS, estAReprogrammer, etatDuReport, type MarquesDuReport,
} from './a-reprogrammer-pur';
import { etatDeLAttente, heureDeCotonouDite, type MarquesDeLAttente } from './rendez-vous-en-attente-pur';
import { estSuggere, type MarquesDeLaSuggestion } from './rendez-vous-suggere-pur';
import { relanceDuDevisDue } from './devis-lisible-pur';
import { SUGGESTIONS_PAR_JOUR, derniereVenueDite, type ASuggerer } from './suggerer-un-rendez-vous-pur';

const HEURE_MS = 3_600_000;
const JOUR_MS = 86_400_000;

/* ── CE QUE LES SOURCES DONNENT ─────────────────────────────────────────── */

/** Une boîte des Conversations, les champs lus. */
export type BoiteDuJour = Pick<Boite, 'cle' | 'nom' | 'clientId' | 'numero' | 'discussionId' | 'attendUneReponse' | 'pourquoi' | 'derniereDElle' | 'derniere' | 'sante' | 'tri' | 'bulles' | 'fil'>;
/** Une boîte de l'équipe ou d'un prestataire : la même, et son tiroir. */
export type BoiteDeLEquipeDuJour = BoiteDuJour & Pick<Boite, 'tiroir'>;

/** Un rendez-vous, les champs lus. */
export type RdvDuJour = MarquesDuReport & MarquesDeLAttente & MarquesDeLaSuggestion & {
  id: string; clientId: string; clientName?: string; date: string; time: string; master: string;
  status: 'confirmé' | 'en attente' | 'honoré' | 'annulé'; source?: string; dossierId?: string;
  /** Le créneau d'avant, quand elle l'a déplacé elle-même (Ma Couronne, `deplacer_une_seance`). */
  deplaceeDe?: { date?: string; time?: string } | null;
  /** ISO : quand elle l'a déplacé. */
  deplaceeLe?: string;
  /** ISO : quand il a été posé (horloge de l'appareil). */
  creeLe?: string;
};

/** Un reste dû (`restesDus`), les champs lus. */
export type ResteLu = { cle: string; clientId: string; resteXof: number; date: string };
/** Une ligne « à appeler » (`piecesAAppeler`), les champs lus. */
export type AAppelerLu = { clientId: string; resteXof: number };
/** Un jour de la liste d'attente (`joursQuiAttendent`). */
export type JourDAttente = { jour: string; file: readonly { prenom: string; clientId?: string; creeLe: string }[] };
/** Un devis, les champs lus : ceux de la relance (`relanceDuDevisDue`), et de quoi le nommer. */
export type DevisLu = Parameters<typeof relanceDuDevisDue>[0] & {
  id: string; branchId: string; clientId: string; date: string;
  creeLe?: string; number?: string;
  /** Le devis d'une demande (lot 4a) : sa demande le porte, il ne fait pas d'action ici. */
  dossierId?: string;
};
/** La salle des envois (`resumeDeLaSalle`), et son mot tel que la pastille le disait. */
export type SalleLue = { attente: number; tenus: number; mot: string };

export type SourcesDuJour = {
  maintenant: number;
  /** AAAA-MM-JJ, le jour de Cotonou. */
  aujourdhui: string;
  branchId: string;
  nomDe: (clientId: string) => string;
  /** L'offre d'une cliente quand un dossier la dit (lot 3) ; sinon rien. */
  offreDe?: (clientId: string) => Offre | undefined;
  boites?: readonly BoiteDuJour[];
  /** Les clés des boîtes reçues que personne de la Maison n'a lues (`recusDesBoites`). */
  recus?: ReadonlySet<string>;
  /** L'ÉQUIPE À PART (15 décembre 2026) : les boîtes de l'équipe et des
      prestataires, que le crochet ne passe qu'à la direction. */
  boitesDeLEquipe?: readonly BoiteDeLEquipeDuJour[];
  /** Les clés de leurs reçus non lus (`recusDeLEquipe` : rien d'avant le 9 décembre 2026). */
  recusDeLEquipe?: ReadonlySet<string>;
  prisesDesBoites?: Readonly<PrisesDesBoites> | null;
  salle?: SalleLue | null;
  rdvs?: readonly RdvDuJour[];
  /** La durée d'un rendez-vous en minutes (`apptDurationMin`). */
  dureeDe?: (r: RdvDuJour) => number;
  /** Ce qu'il doit encore (`apptDueXof`). */
  resteDuRdv?: (r: RdvDuJour) => number;
  /** Le libellé du rendez-vous, en clair (`apptLabelDit`). */
  libelleDe?: (r: RdvDuJour) => string;
  restes?: readonly ResteLu[];
  aAppeler?: readonly AAppelerLu[];
  /** Le montant dit à la ligne (`fmtMoney` dans la devise de la branche). */
  francs?: (xof: number) => string;
  attentes?: readonly JourDAttente[];
  avisARelire?: number;
  bilansARemettre?: number;
  devis?: readonly DevisLu[];
  /** Les devis qu'un dossier porte (`liens.devisId`) : ils ne font pas d'action ici. */
  devisDesDossiers?: ReadonlySet<string>;
  /** Les clientes à qui suggérer un rendez-vous (`lesClientesASuggerer`). */
  aSuggerer?: readonly ASuggerer[];
  /** LA FACTURATION (3 décembre 2026, F05 et F03) : les paiements signalés à
      vérifier (`signalesEnAttente`) et les factures échues (`estEchue`). De
      l'argent : pour qui voit les prix seulement. */
  signales?: readonly SignaleLu[];
  echues?: readonly EchueLue[];
};

/** Un paiement signalé qui attend, les champs lus. */
export type SignaleLu = { pieceId: string; signaleId: string; numero: string; clientId: string; amountXof: number; method: string; reference?: string; signaleLe: string };
/** Une facture échue, les champs lus. */
export type EchueLue = { pieceId: string; numero: string; clientId: string; resteXof: number; echeance: string };

/* ── LES PETITS MOTS ────────────────────────────────────────────────────── */

const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOURS_COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
/** « 28 nov. » ; « 1er déc. ». */
export function jourCourt(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  const n = Number(m[3]);
  return `${n === 1 ? '1er' : n} ${MOIS_COURTS[Number(m[2]) - 1] ?? ''}`.trim();
}
/** « sam. 5 déc. ». */
export function jourDitCourt(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return `${JOURS_COURTS[d.getUTCDay()]} ${jourCourt(iso)}`;
}
const court = (t: string | undefined, n = 70): string => {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};
const ms = (iso: string | undefined): number => (iso ? Date.parse(iso) : NaN);
/** Midi à Cotonou d'un jour : l'instant d'une date sans heure. */
const midiDe = (jour: string): string => `${jour.slice(0, 10)}T11:00:00.000Z`;
/** Le jour de Cotonou d'un instant. */
export const jourDeCotonou = (t: number): string => new Date(t + HEURE_MS).toISOString().slice(0, 10);
const minuteDeCotonou = (t: number): number => { const d = new Date(t + HEURE_MS); return d.getUTCHours() * 60 + d.getUTCMinutes(); };

/** POUR QUAND, EN MOTS : « En retard · 1 h 20 », « Dans 40 min »,
    « Avant midi », « Aujourd'hui », « Demain », « Cette semaine »,
    « Plus tard », « Sans délai ». */
export function quandDit(a: Pick<Action, 'echeance'>, maintenant: number): string {
  if (!a.echeance) return 'Sans délai';
  const t = ms(a.echeance);
  if (!Number.isFinite(t)) return 'Sans délai';
  if (enRetard(a, maintenant)) return `En retard · ${retardDit(a, maintenant)}`;
  const reste = t - maintenant;
  if (reste < HEURE_MS) return `Dans ${Math.max(1, Math.round(reste / 60_000))} min`;
  if (reste < 2 * HEURE_MS) {
    const m = Math.round((reste - HEURE_MS) / 60_000);
    return m ? `Dans 1 h ${String(m).padStart(2, '0')}` : 'Dans 1 h';
  }
  const jour = jourDeCotonou(t);
  const auj = jourDeCotonou(maintenant);
  if (jour === auj) return minuteDeCotonou(t) <= 12 * 60 ? 'Avant midi' : 'Aujourd’hui';
  if (jour === jourDeCotonou(maintenant + JOUR_MS)) return 'Demain';
  if (t - maintenant <= 7 * JOUR_MS) return 'Cette semaine';
  return 'Plus tard';
}

/* ── 1. LES MESSAGES ────────────────────────────────────────────────────── */

/** UNE BOÎTE QUI ATTEND, une ligne. Les demandes du site seules n'en font pas
    (elles sont des dossiers) ; un numéro trié (démarcheur) non plus. Le délai :
    une heure depuis son dernier mot ; un souci santé seul, la journée. */
export function actionsDesMessages(s: Pick<SourcesDuJour, 'boites' | 'prisesDesBoites' | 'maintenant' | 'offreDe' | 'recus'>): Action[] {
  const out: Action[] = [];
  for (const b of s.boites ?? []) {
    if (b.tri) continue;
    /* REÇUE, PAS ENCORE LUE, ET PERLE A RÉPONDU (l'ancienne pastille « 1 reçu ·
       12 h 37 ») : personne de la Maison ne l'a encore lue ; la lire suffit. */
    if (!b.attendUneReponse) {
      if (!s.recus?.has(b.cle)) continue;
      const adresse = adresseDeLaBoite(b);
      const offre = b.clientId ? s.offreDe?.(b.clientId) : undefined;
      out.push({
        cle: `message:${b.cle}`, sorte: 'message',
        ...(b.clientId ? { clientId: b.clientId } : {}),
        nom: b.nom || 'Sans nom', ...(offre ? { offre } : {}),
        quoi: 'Lire son message', detail: `Perle a répondu${b.derniereDElle?.texte ? ` · ${court(b.derniereDElle.texte, 50)}` : ''}`,
        ...(b.derniereDElle?.quand ? { depuis: b.derniereDElle.quand } : {}),
        geste: { libelle: 'Lire', vers: `/perle?vue=conversations${adresse ? `&${adresse}` : ''}&ouvre=1` },
      });
      continue;
    }
    const pourquoi = b.pourquoi.filter((p) => p !== 'demande');
    if (pourquoi.length === 0) continue;
    const ecrit = pourquoi.includes('whatsapp') || pourquoi.includes('chat');
    const appel = pourquoi.includes('appel') || pourquoi.includes('appel-wa');
    const base = b.derniereDElle?.quand ?? b.derniere?.quand;
    const t = quiTient(b, s.prisesDesBoites ?? null, s.maintenant);
    const quoi = ecrit ? 'Répondre à son message' : appel ? 'La rappeler' : b.sante ? 'La rappeler · santé' : 'Lui répondre';
    const detail = ecrit ? court(b.derniereDElle?.texte) : appel ? 'Un appel à rendre' : 'Un souci entre deux séances';
    const delai = ecrit || appel ? DELAIS.messageMs : JOUR_MS;
    const adresse = adresseDeLaBoite(b);
    const offre = b.clientId ? s.offreDe?.(b.clientId) : undefined;
    out.push({
      cle: `message:${b.cle}`,
      sorte: 'message',
      ...(b.clientId ? { clientId: b.clientId } : {}),
      nom: b.nom || 'Sans nom',
      ...(offre ? { offre } : {}),
      quoi,
      ...(detail ? { detail } : {}),
      ...(b.sante ? { etat: 'Santé' } : {}),
      ...(base ? { echeance: plus(base, delai), depuis: base } : {}),
      ...(t.qui === 'equipe' ? { responsable: t.nom } : {}),
      geste: { libelle: appel && !ecrit ? 'Rappeler' : 'Répondre', vers: `/perle?vue=conversations${adresse ? `&${adresse}` : ''}&ouvre=1` },
    });
  }
  return out;
}

/** LES MESSAGES DE L'ÉQUIPE, À LIRE (15 décembre 2026). Une ligne par boîte
    de l'équipe ou d'un prestataire REÇUE ET PAS ENCORE LUE, et elle seule :
    une conversation lue ne demande rien (pas de « Répondre » qui court sur
    chaque échange de l'équipe). Le mot « Équipe · » ou « Prestataire · » ouvre
    le détail, comme l'alerte du téléphone ; le délai est celui de tout message
    écrit, une heure ; « Lire » ouvre la conversation dans la puce « Équipe »
    des Conversations. La ligne s'en va quand la conversation est lue. */
export function actionsDesMessagesDeLEquipe(s: Pick<SourcesDuJour, 'boitesDeLEquipe' | 'recusDeLEquipe'>): Action[] {
  const out: Action[] = [];
  for (const b of s.boitesDeLEquipe ?? []) {
    if (b.tri || b.tiroir === 'clientes') continue;
    if (!s.recusDeLEquipe?.has(b.cle)) continue;
    const mot = b.tiroir === 'equipe' ? 'Équipe' : 'Prestataire';
    const texte = court(b.derniereDElle?.texte, 50);
    const base = b.derniereDElle?.quand ?? b.derniere?.quand;
    const adresse = adresseDeLaBoite(b);
    out.push({
      cle: `message:${b.cle}`,
      sorte: 'message',
      nom: b.nom || 'Sans nom',
      quoi: 'Lire son message',
      detail: texte ? `${mot} · ${texte}` : mot,
      ...(base ? { echeance: plus(base, DELAIS.messageMs), depuis: base } : {}),
      geste: { libelle: 'Lire', vers: `/perle?vue=conversations${adresse ? `&${adresse}` : ''}&ouvre=1` },
    });
  }
  return out;
}

/* ── 2. LA SALLE DES ENVOIS ─────────────────────────────────────────────── */

/** LE MOT DE L'ANCIENNE PASTILLE (PastilleDeLaSalle, 2 octobre 2026), tel quel :
    « 2 envois retenus », « 1 envoi part · dans 8 min », « 3 envois partent · au matin ». */
export function motDeLaSalle(r: { attente: number; tenus: number; prochainDansMin: number | null }): string {
  return r.attente === 0
    ? `${r.tenus} envoi${r.tenus > 1 ? 's' : ''} retenu${r.tenus > 1 ? 's' : ''}`
    : `${r.attente} envoi${r.attente > 1 ? 's partent' : ' part'}${
      r.prochainDansMin === null ? '' : r.prochainDansMin <= 0 ? ' · à l’instant' : r.prochainDansMin <= 60 ? ` · dans ${r.prochainDansMin} min` : ' · au matin'}`;
}

/** L'ANCIENNE PASTILLE « N envois retenus » DEVIENT UNE LIGNE (C03). Retenus :
    à décider aujourd'hui. Seulement en partance : à regarder, sans délai. */
export function actionDeLaSalle(s: Pick<SourcesDuJour, 'salle' | 'maintenant'>): Action[] {
  const r = s.salle;
  if (!r || r.attente + r.tenus === 0) return [];
  return [{
    cle: 'envoi:salle',
    sorte: 'envoi',
    nom: 'La salle des envois',
    quoi: r.tenus > 0 ? 'Décider des envois retenus' : 'Regarder ce qui part',
    detail: r.mot,
    ...(r.tenus > 0 ? { echeance: finDeJournee(new Date(s.maintenant).toISOString()) } : {}),
    geste: { libelle: 'Ouvrir la salle', vers: '/conversations?envois=1' },
  }];
}

/* ── 3. À REPROGRAMMER ──────────────────────────────────────────────────── */

/** Sa place est rendue, elle n'a pas encore choisi. Opale la relance seule ;
    au 9e jour, ou 48 h après la dernière relance, c'est à l'équipe : la
    ligne passe en retard. « Plus tard » : la Maison attend son message, pas
    de délai. */
export function actionsAReprogrammer(s: Pick<SourcesDuJour, 'rdvs' | 'maintenant' | 'nomDe' | 'offreDe'>): Action[] {
  const out: Action[] = [];
  for (const a of s.rdvs ?? []) {
    if (!estAReprogrammer(a)) continue;
    const etat = etatDuReport(a, s.maintenant);
    const depuis = ms(String(a.aReprogrammerDepuis ?? ''));
    const derniere = ms(String(a.derniereRelanceDuReportLe ?? ''));
    const bornes = [
      Number.isFinite(depuis) ? depuis + EQUIPE_DU_REPORT_APRES_MS : NaN,
      Number.isFinite(derniere) ? derniere + EQUIPE_APRES_LA_DERNIERE_MS : NaN,
    ].filter(Number.isFinite);
    const aLEquipe = bornes.length ? Math.min(...bornes) : NaN;
    const offre = a.clientId ? s.offreDe?.(a.clientId) : undefined;
    out.push({
      cle: `reprogrammer:${a.id}`,
      sorte: 'reprogrammer',
      ...(a.clientId ? { clientId: a.clientId } : {}),
      nom: (a.clientId ? s.nomDe(a.clientId) : '') || a.clientName || 'Cliente',
      ...(offre ? { offre } : {}),
      quoi: 'Reprogrammer',
      detail: etat === 'plus-tard'
        ? 'Elle a dit « Plus tard »'
        : `Sa place du ${jourCourt(a.date)} a été libérée${etat === 'equipe' ? ' · à rappeler' : ''}`,
      ...(etat !== 'plus-tard' && Number.isFinite(aLEquipe) ? { echeance: new Date(aLEquipe).toISOString() } : {}),
      ...(Number.isFinite(depuis) ? { depuis: new Date(depuis).toISOString() } : {}),
      maitre: a.master,
      geste: { libelle: 'Reposer une date', vers: VERS.rendezVous(a.id) },
    });
  }
  return out;
}

/* ── 4. LES RENDEZ-VOUS ─────────────────────────────────────────────────── */

const estAClore = (a: Pick<RdvDuJour, 'date' | 'status'>, aujourdhui: string): boolean =>
  a.date <= aujourdhui && (a.status === 'confirmé' || a.status === 'en attente');

/** Les rendez-vous des jours passés encore « confirmé » ou « en attente » :
    le Carnet les dit « à clore » (`estAClore`). Une ligne chacun, en retard
    depuis la fin de leur jour ; ils gardent leur maître. */
export function actionsAClore(s: Pick<SourcesDuJour, 'rdvs' | 'aujourdhui' | 'nomDe' | 'libelleDe'>): Action[] {
  const out: Action[] = [];
  for (const a of s.rdvs ?? []) {
    if (a.date >= s.aujourdhui || !estAClore(a, s.aujourdhui) || estAReprogrammer(a)) continue;
    const libelle = s.libelleDe?.(a) ?? '';
    out.push({
      cle: `clore:${a.id}`,
      sorte: 'autre',
      ...(a.clientId ? { clientId: a.clientId } : {}),
      nom: (a.clientId ? s.nomDe(a.clientId) : '') || a.clientName || 'Cliente',
      quoi: 'Clore le rendez-vous',
      detail: `${jourDitCourt(a.date)} · ${a.time}${libelle ? ` · ${libelle}` : ''}`,
      echeance: finDeJournee(midiDe(a.date)),
      depuis: midiDe(a.date),
      maitre: a.master,
      geste: { libelle: 'Voir le rendez-vous', vers: VERS.rendezVous(a.id) },
    });
  }
  return out;
}

/* ══ UN RENDEZ-VOUS À CONFIRMER — 10 décembre 2026 ═════════════════════════
   Une cliente avait déplacé sa reprise depuis Ma Couronne le 2 décembre ; le
   rendez-vous était repassé « en attente », et rien ne le disait ici. Huit
   jours plus tard, le matin même, elle demandait si sa place tenait : aucune
   confirmation n'était partie, puisque la confirmation n'attend que
   « confirmé ».

   UNE LIGNE PAR RENDEZ-VOUS À VENIR, « en attente », QU'ELLE A PRIS OU DÉPLACÉ
   ELLE-MÊME (Ma Couronne, ou `deplaceeDe`). Ni la place tenue d'une
   conversation (`etatDeLAttente`), ni l'acompte attendu, ni un rendez-vous
   suggéré, ni une place à reprogrammer : chacun a déjà son mot. Une
   réservation du site vient de sa demande (les dossiers). Le jour même, la
   journée le dit (« Déplacé par elle, à confirmer »), sans seconde ligne.
   Délai : vingt-quatre heures après son geste, et au plus tard la veille au
   soir. Le geste « Confirmer » confirme d'un toucher (Aujourd'hui) ; le
   WhatsApp part alors avec la nouvelle date (confirmation-rdv). */
export const estDeplaceeParElle = (a: Pick<RdvDuJour, 'deplaceeDe'>): boolean => !!a.deplaceeDe?.date;

export function estAConfirmerParLaMaison(a: RdvDuJour, aujourdhui: string): boolean {
  if (a.status !== 'en attente' || !(a.date > aujourdhui)) return false;
  if (!estDeplaceeParElle(a) && a.source !== 'couronne') return false;
  if (estAReprogrammer(a) || estSuggere(a)) return false;
  const attente = etatDeLAttente(a);
  return attente !== 'sans-reponse' && attente !== 'acompte';
}

export function actionsAConfirmer(s: Pick<SourcesDuJour, 'rdvs' | 'aujourdhui' | 'nomDe' | 'offreDe' | 'libelleDe'>): Action[] {
  const out: Action[] = [];
  for (const a of s.rdvs ?? []) {
    if (!estAConfirmerParLaMaison(a, s.aujourdhui)) continue;
    const deplacee = estDeplaceeParElle(a);
    const geste = deplacee ? a.deplaceeLe : a.creeLe;
    const depuisMs = ms(String(geste ?? ''));
    const veille = ms(`${a.date}T00:00:00+01:00`) - 3 * HEURE_MS; // la veille, 21 h à Cotonou
    const bornes = [Number.isFinite(depuisMs) ? depuisMs + 24 * HEURE_MS : NaN, veille].filter(Number.isFinite);
    const libelle = s.libelleDe?.(a) ?? '';
    const offre = a.clientId ? s.offreDe?.(a.clientId) : undefined;
    const avant = a.deplaceeDe;
    out.push({
      cle: `confirmer:${a.id}`,
      sorte: 'autre',
      ...(a.clientId ? { clientId: a.clientId } : {}),
      nom: (a.clientId ? s.nomDe(a.clientId) : '') || a.clientName || 'Cliente',
      ...(offre ? { offre } : {}),
      quoi: 'Confirmer le rendez-vous',
      etat: deplacee ? 'Déplacé par elle' : 'Pris sur Ma Couronne',
      detail: [
        deplacee
          ? `Du ${jourDitCourt(String(avant?.date))}${avant?.time ? ` · ${avant.time}` : ''} au ${jourDitCourt(a.date)} · ${a.time}`
          : `${jourDitCourt(a.date)} · ${a.time}`,
        libelle,
      ].filter(Boolean).join(' · '),
      ...(bornes.length ? { echeance: new Date(Math.min(...bornes)).toISOString() } : {}),
      ...(Number.isFinite(depuisMs) ? { depuis: new Date(depuisMs).toISOString() } : {}),
      maitre: a.master,
      geste: { libelle: 'Confirmer', vers: VERS.confirmerLeRendezVous(a.id) },
    });
  }
  return out;
}

/** L'ÉTAT D'UN RENDEZ-VOUS DU JOUR, EN MOTS, et son geste (un seul).
    `voitLesPrix` : « Encaisser » n'est tendu qu'à qui voit les montants. */
export function etatDuRendezVous(
  a: RdvDuJour,
  o: { maintenant: number; aujourdhui: string; duree: number; reste: number },
): { etat: string; detail?: string; encaisser: boolean } {
  if (a.status === 'honoré') return o.reste > 0 ? { etat: 'À encaisser', detail: 'Séance finie', encaisser: true } : { etat: 'Réglé', encaisser: false };
  const attente = etatDeLAttente(a);
  if (attente === 'sans-reponse') {
    const jusqua = heureDeCotonouDite(a.attenduJusquAu);
    return { etat: 'Place tenue', detail: `Attend son « Je confirme »${jusqua ? ` jusqu’à ${jusqua}` : ''}`, encaisser: false };
  }
  if (attente === 'acompte') return { etat: 'Acompte attendu', detail: 'Elle a dit oui', encaisser: false };
  if (estSuggere(a)) return { etat: 'Suggéré', detail: 'Attend son oui', encaisser: false };
  const debut = ms(`${a.date}T${a.time || '00:00'}:00+01:00`);
  const fini = Number.isFinite(debut) && debut + Math.max(0, o.duree) * 60_000 <= o.maintenant;
  if (fini && o.reste > 0) return { etat: 'À encaisser', detail: 'Séance finie', encaisser: true };
  if (fini) return { etat: 'À clore', detail: 'Séance finie', encaisser: false };
  if (a.status === 'en attente') return { etat: 'À recevoir', detail: estDeplaceeParElle(a) ? 'Déplacé par elle, à confirmer' : 'Réservation à confirmer', encaisser: false };
  return { etat: 'Rendez-vous confirmé', encaisser: false };
}

/** LES RENDEZ-VOUS DU JOUR (la seconde liste d'Aujourd'hui) : l'heure, la
    cliente, l'état en mots, le maître posé, un geste. Ils gardent leur maître
    (C04) et ne comptent pas dans « À traiter ». */
export function rendezVousDuJour(s: Pick<SourcesDuJour, 'rdvs' | 'aujourdhui' | 'maintenant' | 'nomDe' | 'offreDe' | 'dureeDe' | 'resteDuRdv' | 'libelleDe'>): Action[] {
  const out: Action[] = [];
  for (const a of s.rdvs ?? []) {
    if (a.date !== s.aujourdhui || a.status === 'annulé' || estAReprogrammer(a)) continue;
    const e = etatDuRendezVous(a, { maintenant: s.maintenant, aujourdhui: s.aujourdhui, duree: s.dureeDe?.(a) ?? 60, reste: s.resteDuRdv?.(a) ?? 0 });
    const libelle = s.libelleDe?.(a) ?? '';
    const detail = [e.detail, libelle, a.source === 'site' ? 'Réservé sur le site' : ''].filter(Boolean).join(' · ');
    const offre = a.clientId ? s.offreDe?.(a.clientId) : undefined;
    out.push({
      cle: `rdv:${a.id}`,
      sorte: 'rendez-vous',
      ...(a.clientId ? { clientId: a.clientId } : {}),
      nom: (a.clientId ? s.nomDe(a.clientId) : '') || a.clientName || 'Cliente de passage',
      ...(offre ? { offre } : {}),
      quoi: e.etat,
      etat: e.etat,
      ...(detail ? { detail } : {}),
      heure: a.time,
      maitre: a.master,
      ...(a.dossierId ? { dossierId: a.dossierId } : {}),
      geste: e.encaisser
        ? { libelle: 'Encaisser', vers: VERS.encaisser(a.id) }
        : { libelle: 'Voir le rendez-vous', vers: VERS.rendezVous(a.id) },
    });
  }
  return out.sort((x, y) => String(x.heure).localeCompare(String(y.heure)) || x.cle.localeCompare(y.cle));
}

/* ── 5. LES RESTES DUS ──────────────────────────────────────────────────── */

/** UNE LIGNE PAR CLIENTE QUI DOIT (la règle des Impayés, `restesDus`) : la
    somme, depuis son plus ancien reste. Délai : la semaine. Les relances
    automatiques finies (`piecesAAppeler`) : « L'appeler », et la ligne est
    en retard. C'est une ligne d'ARGENT : elle ne paraît qu'à qui voit les
    prix (`selonLesAcces`). */
export function actionsDesRestes(s: Pick<SourcesDuJour, 'restes' | 'aAppeler' | 'maintenant' | 'nomDe' | 'francs' | 'offreDe'>): Action[] {
  const parCliente = new Map<string, { xof: number; plusAncien: string }>();
  for (const r of s.restes ?? []) {
    if (!r.clientId || !(r.resteXof > 0)) continue;
    const v = parCliente.get(r.clientId);
    if (v) { v.xof += r.resteXof; if (r.date < v.plusAncien) v.plusAncien = r.date; } else parCliente.set(r.clientId, { xof: r.resteXof, plusAncien: r.date });
  }
  const aAppeler = new Set((s.aAppeler ?? []).map((x) => x.clientId).filter(Boolean));
  const francs = s.francs ?? ((x: number) => `${Math.round(x).toLocaleString('fr-FR')} F`);
  const hier = new Date(s.maintenant - JOUR_MS).toISOString();
  const out: Action[] = [];
  for (const [clientId, v] of parCliente) {
    const appel = aAppeler.has(clientId);
    const offre = s.offreDe?.(clientId);
    out.push({
      cle: `point:${clientId}`,
      sorte: 'point',
      clientId,
      nom: s.nomDe(clientId) || 'Cliente',
      ...(offre ? { offre } : {}),
      quoi: appel ? 'L’appeler pour son reste' : 'Faire le point',
      etat: 'Reste dû',
      detail: `${francs(v.xof)} depuis le ${jourCourt(v.plusAncien)}${appel ? ' · relances finies' : ''}`,
      echeance: appel ? finDeJournee(hier) : finDeJournee(plus(midiDe(v.plusAncien), 7 * JOUR_MS)),
      depuis: midiDe(v.plusAncien),
      geste: { libelle: 'Faire le point', vers: `/point?id=${encodeURIComponent(clientId)}` },
    });
  }
  return out;
}

/* ── 6. LA LISTE D'ATTENTE ──────────────────────────────────────────────── */

/** Un jour qui attend, une ligne : à regarder avant son ouverture. */
export function actionsDeLAttente(s: Pick<SourcesDuJour, 'attentes'>): Action[] {
  return (s.attentes ?? []).filter((j) => j.file.length > 0).map((j) => {
    const seule = j.file.length === 1 ? j.file[0] : null;
    const depuis = [...j.file].map((x) => x.creeLe).sort()[0];
    return {
      cle: `attente:${j.jour}`,
      sorte: 'attente' as const,
      ...(seule?.clientId ? { clientId: seule.clientId } : {}),
      nom: seule ? seule.prenom || 'Une cliente' : `${j.file.length} clientes`,
      quoi: seule ? 'Lui trouver une place' : 'Leur trouver une place',
      detail: `Liste d’attente · ${jourDitCourt(j.jour)}`,
      /* Avant l'ouverture du jour attendu : 8 h à Cotonou. */
      echeance: `${j.jour}T07:00:00.000Z`,
      ...(depuis ? { depuis } : {}),
      geste: { libelle: 'Voir la liste', vers: `/calendrier?jour=${j.jour}` },
    };
  });
}

/* ── 7. AVIS ET BILANS (Conversations › Aujourd'hui, « Ensuite ») ───────── */

export function actionsDEnsuite(s: Pick<SourcesDuJour, 'avisARelire' | 'bilansARemettre'>): Action[] {
  const out: Action[] = [];
  const avis = Math.max(0, s.avisARelire ?? 0);
  const bilans = Math.max(0, s.bilansARemettre ?? 0);
  if (avis > 0) out.push({
    cle: 'avis:a-relire', sorte: 'autre', nom: 'Avis Google',
    quoi: 'Relire les réponses aux avis', detail: avis > 1 ? `${avis} réponses prêtes` : 'Une réponse prête',
    geste: { libelle: 'Relire', vers: '/perle?vue=avis' },
  });
  if (bilans > 0) out.push({
    cle: 'bilans:a-remettre', sorte: 'autre', nom: 'Bilans',
    quoi: 'Remettre les bilans', detail: bilans > 1 ? `${bilans} séances sans bilan` : 'Une séance sans bilan',
    geste: { libelle: 'Voir', vers: '/customers?focus=bilans' },
  });
  return out;
}

/* ── 8. LES DEVIS HORS DEMANDE ──────────────────────────────────────────── */

/** LES DEVIS HORS DEMANDE. « Relancer le devis » : la règle du lot 4a
    (`relanceDuDevisDue`, devis-lisible-pur), telle quelle : trois jours sans
    réponse depuis l'envoi ou la dernière relance ; passé quinze jours, il se
    renouvelle d'abord. « Finir le devis » : un brouillon de plus de 48 heures
    (le délai d'un devis promis, C05), règle de ce lot. Un devis qu'une demande
    porte (`dossierId`, ou `liens.devisId` d'un dossier) n'en fait pas : sa
    demande le dit (lot 3). */
export function devisHorsDemande(s: Pick<SourcesDuJour, 'devis' | 'devisDesDossiers' | 'branchId' | 'maintenant' | 'nomDe' | 'offreDe'>): Action[] {
  const out: Action[] = [];
  for (const d of s.devis ?? []) {
    if (d.kind !== 'devis' || d.branchId !== s.branchId || d.dossierId || s.devisDesDossiers?.has(d.id)) continue;
    const offre = d.clientId ? s.offreDe?.(d.clientId) : undefined;
    const base = {
      ...(d.clientId ? { clientId: d.clientId } : {}),
      nom: (d.clientId ? s.nomDe(d.clientId) : '') || 'Cliente',
      ...(offre ? { offre } : {}),
    };
    if (d.status === 'brouillon') {
      const cree = d.creeLe ?? midiDe(d.date);
      if (!(s.maintenant - ms(cree) >= DELAIS.devisApresVisioMs)) continue;
      out.push({
        ...base, cle: `devis:${d.id}`, sorte: 'autre', quoi: 'Finir le devis', etat: 'Brouillon',
        detail: `Commencé le ${jourCourt(cree)}${d.number ? ` · ${d.number}` : ''}`,
        echeance: plus(cree, DELAIS.devisApresVisioMs), depuis: cree,
        geste: { libelle: 'Finir le devis', vers: VERS.devis(d.id) },
      });
      continue;
    }
    const due = relanceDuDevisDue(d, s.maintenant);
    if (!due) continue;
    const jours = Math.floor((s.maintenant - ms(due.depuis)) / JOUR_MS);
    out.push({
      ...base, cle: `devis:${d.id}`, sorte: 'relance', quoi: 'Relancer le devis', etat: 'Devis envoyé',
      detail: `Envoyé il y a ${jours} jour${jours > 1 ? 's' : ''}, sans réponse${due.perime ? ' · à renouveler d’abord' : ''}`,
      echeance: due.echeance, depuis: due.depuis,
      geste: { libelle: 'Relancer', vers: VERS.devis(d.id) },
    });
  }
  return out;
}

/* ── 9. SUGGÉRER UN RENDEZ-VOUS (2 décembre 2026) ──────────────────────── */

/** LES CLIENTES QUI ONT DÉPASSÉ LEUR RYTHME, une ligne chacune : « Dernière
    venue il y a 9 semaines », à attribuer, sans échéance ; le geste ouvre sa
    fiche, la carte de la suggestion ouverte. Dix au plus, une par cliente,
    dans l'ordre reçu (les plus en retard d'abord). */
export function actionsASuggerer(s: Pick<SourcesDuJour, 'aSuggerer' | 'aujourdhui' | 'nomDe' | 'offreDe'>): Action[] {
  const out: Action[] = [];
  const vues = new Set<string>();
  for (const x of s.aSuggerer ?? []) {
    if (!x.clientId || vues.has(x.clientId) || out.length >= SUGGESTIONS_PAR_JOUR) continue;
    vues.add(x.clientId);
    const depuis = derniereVenueDite(x.derniere, s.aujourdhui);
    const offre = s.offreDe?.(x.clientId);
    out.push({
      cle: `suggerer:${x.clientId}`,
      sorte: 'autre',
      clientId: x.clientId,
      nom: s.nomDe(x.clientId) || 'Cliente',
      ...(offre ? { offre } : {}),
      quoi: 'Suggérer un rendez-vous',
      ...(depuis ? { detail: `Dernière venue il y a ${depuis}` } : {}),
      geste: { libelle: 'Suggérer un rendez-vous', vers: VERS.suggerer(x.clientId) },
    });
  }
  return out;
}

/* ── 10. LA FACTURATION (3 décembre 2026) ───────────────────────────────── */

/** UN PAIEMENT SIGNALÉ À VÉRIFIER (F05), une ligne, à faire ce soir ; UNE
    FACTURE ÉCHUE (F03), une ligne, en retard depuis son échéance. Les deux
    sont de l'argent (sorte « point », la chip Paiements) : elles ne
    paraissent qu'à qui voit les prix. Les clés sont celles d'« À traiter »
    de la Facturation (`verifier:<pièce>:<signalé>`, `echue:<pièce>`) : une
    même chose, une même clé, partout. Le geste ouvre la pièce. */
export function actionsDeLaFacturation(s: Pick<SourcesDuJour, 'signales' | 'echues' | 'maintenant' | 'nomDe' | 'francs' | 'offreDe'>): Action[] {
  const francs = s.francs ?? ((x: number) => `${Math.round(x).toLocaleString('fr-FR')} F`);
  const out: Action[] = [];
  for (const x of s.signales ?? []) {
    const offre = x.clientId ? s.offreDe?.(x.clientId) : undefined;
    out.push({
      cle: `verifier:${x.pieceId}:${x.signaleId}`, sorte: 'point',
      ...(x.clientId ? { clientId: x.clientId } : {}),
      nom: (x.clientId ? s.nomDe(x.clientId) : '') || 'Cliente',
      ...(offre ? { offre } : {}),
      quoi: 'Vérifier le versement', etat: 'À vérifier',
      detail: `${francs(x.amountXof)} par ${x.method}${x.reference ? ` · réf. ${x.reference}` : ' · sans référence'} · facture ${x.numero}`,
      echeance: finDeJournee(new Date(s.maintenant).toISOString()), depuis: x.signaleLe,
      geste: { libelle: 'Vérifier', vers: VERS.devis(x.pieceId) },
    });
  }
  for (const x of s.echues ?? []) {
    const offre = x.clientId ? s.offreDe?.(x.clientId) : undefined;
    out.push({
      cle: `echue:${x.pieceId}`, sorte: 'point',
      ...(x.clientId ? { clientId: x.clientId } : {}),
      nom: (x.clientId ? s.nomDe(x.clientId) : '') || 'Cliente',
      ...(offre ? { offre } : {}),
      quoi: 'Facture échue', etat: 'Échue',
      detail: `${francs(x.resteXof)} à régler avant le ${jourCourt(x.echeance)} · facture ${x.numero}`,
      echeance: finDeJournee(midiDe(x.echeance)), depuis: midiDe(x.echeance),
      geste: { libelle: 'Ouvrir la facture', vers: VERS.devis(x.pieceId) },
    });
  }
  return out;
}

/* ── L'ASSEMBLAGE ───────────────────────────────────────────────────────── */

/** TOUTES LES ACTIONS DU JOUR (hors dossiers), rendez-vous du jour compris. */
export function actionsDuJour(s: SourcesDuJour): Action[] {
  return [
    ...actionsDesMessages(s),
    ...actionsDesMessagesDeLEquipe(s),
    ...actionDeLaSalle(s),
    ...actionsAReprogrammer(s),
    ...actionsAClore(s),
    ...actionsAConfirmer(s),
    ...actionsDesRestes(s),
    ...actionsDeLAttente(s),
    ...actionsDEnsuite(s),
    ...devisHorsDemande(s),
    ...actionsASuggerer(s),
    ...actionsDeLaFacturation(s),
    ...rendezVousDuJour(s),
  ];
}

/* ── QUI VOIT QUOI ──────────────────────────────────────────────────────── */

/** Le chemin d'une adresse du Trône, sans ses paramètres. */
export const cheminDe = (vers: string): string => {
  const p = vers.split('?')[0].split('#')[0];
  return p || '/';
};
/** Une ligne d'ARGENT : un reste dû, ou une boîte du bureau d'Opale (25 décembre 2026). Les autres lignes ne disent aucun montant. */
export const estDArgent = (a: Pick<Action, 'sorte'>): boolean => a.sorte === 'point' || a.sorte === 'encaissement';

/** CE QU'UNE PERSONNE VOIT (C01) : une ligne d'argent ne paraît qu'à qui voit
    les prix (`voitLesPrix`) ; une ligne dont le geste mène à un écran fermé
    ne paraît pas (`peutVoir`). Un rendez-vous à encaisser, pour qui ne voit pas
    les prix, garde sa ligne et tend « Voir le rendez-vous ». */
export function selonLesAcces(liste: readonly Action[], o: { voitLesPrix: boolean; peut: (chemin: string) => boolean }): Action[] {
  const out: Action[] = [];
  for (const a of liste) {
    if (estDArgent(a) && !o.voitLesPrix) continue;
    let x = a;
    if (a.sorte === 'rendez-vous' && a.geste.libelle === 'Encaisser' && !(o.voitLesPrix && o.peut('/caisse'))) {
      const id = a.cle.slice('rdv:'.length);
      x = { ...a, geste: { libelle: 'Voir le rendez-vous', vers: VERS.rendezVous(id) } };
    }
    if (!o.peut(cheminDe(x.geste.vers))) continue;
    /* Suggérer pose un rendez-vous : le geste suit aussi l'accès au Calendrier. */
    if (x.cle.startsWith('suggerer:') && !o.peut('/calendrier')) continue;
    out.push(x);
  }
  return out;
}

/* ── LES TROIS CHIFFRES ET LES DEUX LISTES ──────────────────────────────── */

export type VueDuJour = {
  /** « À traiter », triées, sans ce qui traîne depuis plus de 45 jours. */
  aTraiter: Action[];
  /** « Plus ancien · N », replié. */
  anciennes: Action[];
  /** « Les rendez-vous du jour », à l'heure. */
  rendezVous: Action[];
  chiffres: { rendezVous: number; aTraiter: number; enRetard: number };
};

/** LA VUE D'AUJOURD'HUI. `moi` : le nom de la personne connectée ; `equipe` :
    la bascule « Équipe » (tout), sinon « Mes actions » (les miennes et ce que
    personne n'a pris, `mesActions`). */
export function vueDuJour(toutes: readonly Action[], o: { maintenant: number; moi?: string; equipe: boolean }): VueDuJour {
  const rendezVous = toutes.filter((a) => a.sorte === 'rendez-vous')
    .sort((x, y) => String(x.heure).localeCompare(String(y.heure)));
  const autres = toutes.filter((a) => a.sorte !== 'rendez-vous');
  const vues = o.equipe ? autres : mesActions(autres, o.moi);
  const { recentes, anciennes } = plusAnciennes(vues, o.maintenant);
  const aTraiter = trieLesActions(recentes, o.maintenant);
  return {
    aTraiter,
    anciennes: trieLesActions(anciennes, o.maintenant),
    rendezVous,
    chiffres: {
      rendezVous: rendezVous.length,
      aTraiter: aTraiter.length,
      enRetard: aTraiter.filter((a) => enRetard(a, o.maintenant)).length,
    },
  };
}

/** LA PASTILLE D'AUJOURD'HUI DANS LA BARRE, telle que C04 la voulait : ce qui
    est à traiter pour moi (les miennes et ce que personne n'a pris), sans le
    ménage. Depuis le 3 décembre (A06), la barre compte pour tout le monde
    (`aTraiterPourTous`) ; cette règle reste pour qui en aurait besoin. */
export const aTraiterPourMoi = (toutes: readonly Action[], moi: string | undefined, maintenant: number): number =>
  vueDuJour(toutes, { maintenant, moi, equipe: false }).chiffres.aTraiter;

/* ── EN DEUX COLONNES — 3 décembre 2026 ─────────────────────────────────────
   « Refaire la maquette de Aujourd'hui. C'est assez précaire. Je ne me
   retrouve pas facilement » (Yéman). Maquette 1qepoLwBW4RuxayfYp3Je4, ses
   choix A01 à A09 : à gauche UNE liste « À traiter » dans l'ordre où il faut
   traiter, la priorité en tête avec sa raison, des chips pour filtrer ; à
   droite la journée, puis la Maison. Plus de bascule « Mes actions / Équipe »
   (A06, « Changer ») : tout le monde voit tout, avec les prénoms. */

export type FiltreDuJour = 'toutes' | 'messages' | 'demandes' | 'paiements' | 'relances';
export const FILTRES_DU_JOUR: readonly { k: FiltreDuJour; nom: string }[] = [
  { k: 'toutes', nom: 'Toutes' },
  { k: 'messages', nom: 'Messages' },
  { k: 'demandes', nom: 'Demandes et devis' },
  { k: 'paiements', nom: 'Paiements' },
  { k: 'relances', nom: 'Relances' },
];

/** LA CHIP D'UNE LIGNE, par sa sorte : un message ou un appel → Messages ; un
    dossier, « Relancer le devis », « Finir le devis » → Demandes et devis ; un
    reste dû et une séance à encaisser → Paiements ; le reste (reprogrammer, la
    salle, la liste d'attente, clore, suggérer, avis, bilans) → Relances. */
export function filtreDe(a: Pick<Action, 'sorte' | 'cle'>): Exclude<FiltreDuJour, 'toutes'> {
  switch (a.sorte) {
    case 'message': return 'messages';
    case 'demande': case 'relance': return 'demandes';
    case 'point': case 'rendez-vous': case 'encaissement': return 'paiements';
    default: return a.cle.startsWith('devis:') || a.cle.startsWith('confirmer:') ? 'demandes' : 'relances';
  }
}
export const sousLeFiltre = <A extends Action>(liste: readonly A[], f: FiltreDuJour): A[] =>
  f === 'toutes' ? [...liste] : liste.filter((a) => filtreDe(a) === f);

/** LA LISTE À TRAITER, dans l'ordre où il faut traiter : les actions déjà
    triées (le plus ancien retard en tête, puis l'échéance), et parmi elles les
    séances du jour finies et à encaisser, posées juste après les retards : la
    cliente est encore là. Une séance à encaisser vit donc à droite (la journée)
    et à gauche (Paiements) ; encaissée, elle quitte les deux. */
export function listeATraiter(vue: Pick<VueDuJour, 'aTraiter' | 'rendezVous'>, maintenant: number): Action[] {
  const aEncaisser = vue.rendezVous.filter((a) => a.geste.libelle === 'Encaisser').map((a) => ({ ...a, quoi: 'Encaisser la séance' }));
  const retards = vue.aTraiter.filter((a) => enRetard(a, maintenant));
  const reste = vue.aTraiter.filter((a) => !enRetard(a, maintenant));
  return [...retards, ...aEncaisser, ...reste];
}

/** Le compte de chaque chip, et ce qu'elle a en retard. */
export function comptesDesFiltres(liste: readonly Action[], maintenant: number): Record<FiltreDuJour, { n: number; tard: number }> {
  const out = Object.fromEntries(FILTRES_DU_JOUR.map((f) => [f.k, { n: 0, tard: 0 }])) as Record<FiltreDuJour, { n: number; tard: number }>;
  for (const a of liste) {
    const tard = enRetard(a, maintenant) ? 1 : 0;
    out.toutes.n++; out.toutes.tard += tard;
    const f = filtreDe(a);
    out[f].n++; out[f].tard += tard;
  }
  return out;
}

/** Pour quand, sur la ligne : « Maintenant » pour une séance finie à
    encaisser (elle n'a pas d'échéance), sinon `quandDit`. */
export const quandDeLaLigne = (a: Pick<Action, 'sorte' | 'echeance'>, maintenant: number): string =>
  a.sorte === 'rendez-vous' ? 'Maintenant' : quandDit(a, maintenant);

/** LA RAISON DU CLASSEMENT, en une phrase, pour la ligne de priorité (A02) :
    pourquoi cette ligne est en tête. */
export function raisonDuClassement(a: Pick<Action, 'sorte' | 'echeance'>, maintenant: number): string {
  if (a.sorte === 'rendez-vous') return 'Sa séance est finie, elle est encore là';
  if (enRetard(a, maintenant)) return `En retard de ${retardDit(a, maintenant)} : le plus ancien retard`;
  if (a.echeance) return `${quandDit(a, maintenant)} : la première échéance`;
  return 'Sans délai : rien de plus pressant';
}

/** LA PASTILLE DE LA BARRE depuis le 3 décembre (A06) : tout ce qui est à
    traiter, pour tout le monde, sans le ménage. */
export const aTraiterPourTous = (toutes: readonly Action[], maintenant: number): number =>
  vueDuJour(toutes, { maintenant, equipe: true }).chiffres.aTraiter;
