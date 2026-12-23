import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { COMMUN } from '../contenu';
import { client, lienWhatsApp, maison, offresDuSite, type OffreDuSite } from '../maison';
import { campagne, mesure } from '../mesure';
import {
  agendaEnCache, calendrierDuSite, creneauxOccupes, groupesDePrestations, heuresLibres, horizonDuSite,
  isoDuJour, jourCourt, jourDit, jourFermeALaMaison, placesDeLaRemise, placesEnLigne, prestationsReservables, PLAFOND_GESTES,
  type AgendaDeLaMaison, type PrestationPublique,
} from '../agenda';
import { minutesDeCotonou } from '../../../shared/place-du-serveur';
import { momentDuSalon } from '../../../shared/calendrier';
import SejourDuRetour, { estLaPageDuRetour, useSejourDuRetour } from './SejourDuRetour';
import { PARCOURS_DU_RETOUR, dansLeSejour } from '../../../shared/retour-au-pays-pur';
import {
  dateDite, etatDuJour, flechesDuMois, grilleDuMois, LETTRES_DE_LA_SEMAINE, libelleDuJour, moisAMontrer, moisApres,
  sensDuGlisse, titreDuMois,
} from '../calendrier-du-site-pur';
import { porteDuBesoin, type Besoin } from '../../../shared/qualification';
import { CIVILITES, prenomDevine, type Civilite } from '../../../shared/civilite';
import { gesteDitEnFrancaisWa, nomEnFrancaisWa } from '../../../shared/gestes-en-francais';
import { TELEPHONE_MONDE, TELEPHONE_PAYS } from '../../../shared/geo';
import { fmtMoney } from '../../../shared/currency';
import { teteLourde, type CarteDesPlaces, type CreneauOccupe } from '../../../shared/agenda-pur';
import {
  arrondiDuNet, ceQueLeCodeRetire, codeNormalise, ditLesPlaces, estAPlaces, gesteSansRemise, laPlageDite, lHeureTombeBien, lignesDuCode,
  offreDuCode, offreDuCodePassee, porteSurLeJourDeLaVenue, porteSurLHeureDeLaVenue, pourquoiLOffreNeCourtPas, type OffreCodee,
} from '../../../shared/offres-pur';
import {
  bandeauDesPlaces, BOUTON_DU_TARIF_DE_LA_MAISON, estUnCodeDesPlaces, leBandeauTient, offreDesPlacesOuverte, offreDuJourDuSite, offreDuJourSurSesHeures,
  PHRASE_DES_TARIFS_CONVENUS, phraseDeLaPlacePartie, phraseDeLaPlaceTenue, phraseDUneSeuleRemise, placesConnuesDe,
  prixConvenusDuRetour, remiseDeLaPlage, type CarteDesRemises,
} from '../places-du-site-pur';
import Demande from './Demande';
import PrevenezMoi from './PrevenezMoi';
import { raisonDuRefus } from '../refus-du-serveur';
import { diagnosticGarde, oublieLeDiagnostic } from '../diagnostic-garde';
import { lienLu } from '../../../shared/lien-reservation';
import { ficheAgendaICS, motPourAnnuler, motPourDeplacer } from '../../../shared/lien-du-rdv-pur';
import {
  appelDuRetour, barreDuTotal, coordonneesLues, DELAI_DU_CHARGEUR_MS, ditLeRetour, dureeDite, etatDuChargeur, gestesAPrecocher,
  gestesDeLAdresse, heureDite, NOM_DU_PARCOURS, nomDuFichierAgenda, PHRASE_DU_REPLI_DES_PLACES, PHRASE_DU_REPLI_DU_CALENDRIER,
  referenceDeLaReponse, texteDeLaBarre, type DitDuRetour,
} from '../reservation-du-site-pure';
import { Chargeur, RepliDuChargement } from './Chargeur';
import { ETAPES_DE_LA_RESERVATION, cleDeLOffre, familleLue, nomDeLOffre, OFFRES_DE_LA_MAISON, pageDOrigine, type FamilleDOffre, type OffreDeLaMaison } from '../offres-de-la-maison';
import { litLaPhrase, departage } from '../../../shared/phrase-de-rendez-vous-pur';
import { FORME_DU_CODE } from '../../../shared/parrainage-pur';
import {
  CLE_MEMOIRE_DU_SITE, memoireAEcrire, memoireLue, prochainesPlaces, type MemoireDuSite,
} from '../../../shared/reservation-express';
import { bandesTriees, etendueDeLaBande, representantDeLaBande, prixSelonLeCalibre, seCompteAuLock, type ContexteDuCalibre } from '../prix-calibre';
import {
  CHOIX_DE_LA_REPRISE, CHOIX_DES_RESIDUS, CHOIX_DU_LAVAGE, SEMAINES_AVANT_LA_MAJORATION, SEMAINES_AVANT_LE_DETOX, SUPPLEMENT_REPRISE_ID, SUPPLEMENT_REPRISE_XOF,
  depuisQuandRepondu, detoxAProposer, detoxConseille, estUneReprise, majorationDeLaReprise, questionsAPoser, type DepuisQuand,
} from '../../../shared/depuis-quand-pur';
import { dureeAuCalibre, gestesAuCalibre, heureDeCotonouDite, type ContexteDeDuree } from '../../../shared/rendez-vous-en-attente-pur';
import { ceQueLaCouleurOffre } from '../couleur-pure';

/* RÉSERVER DIRECTEMENT, SANS COMPTE ET SANS WHATSAPP — 17 septembre 2026.

   « Est-ce possible de tomber directement sur les consultations et réserver
   directement ? Même chose pour les entretiens et les soins » (Yéman). Oui :
   le catalogue, les horaires, les murs et les créneaux pris se lisent sans
   être connecté (voir `agenda.ts`), et la fonction Edge `demande-submit`
   pose le rendez-vous avec la clé de service, après avoir REVÉRIFIÉ l'heure.

   TROIS PAS, JAMAIS PLUS : les gestes, le jour et l'heure, le numéro. Aucun
   compte, aucun paiement. LE PRIX, LUI, SE DIT depuis le 17 septembre :
   « il faut mettre les prix pour que le client comprenne d'entrée de jeu »
   (Yéman). Il vient du catalogue, jamais du code, et chaque porte propose
   SA consultation plutôt que les trois.

   PLUSIEURS GESTES DANS UNE MÊME VENUE — 18 septembre 2026. « J'aimerais
   avoir la possibilité de réserver plusieurs services à la fois. Aussi quand
   je réserve un entretien je veux les lavage et la reprise de racines »
   (Yéman). On coche donc, on ne choisit plus. La Maison additionne les
   durées et les prix à mesure, le calendrier ne propose que les heures où
   TOUT tient, et le serveur revérifie ce total avant d'écrire. Le plafond de
   six vient de `demande-submit`, il n'est pas décoratif.

   CE QUE LA RÈGLE IMPOSE (`shared/qualification.ts`) : une création ou une
   réparation se réserve en CONSULTATION, jamais en acte direct. Un entretien
   et des soins se réservent tels quels. QUELLES prestations exactement, et
   comment on les reconnaît quand la Maison les renomme, c'est
   `prestationsReservables` qui le dit.

   IL NE FERME JAMAIS LA PORTE, et cette leçon a coûté une mise en ligne :
   sans prestation à proposer, il retombe sur la DEMANDE DE RAPPEL, jamais
   sur un cul-de-sac. Sans base du tout, sur WhatsApp. */

/* LA RÉSERVATION PAR ÉTAPES — 27 septembre 2026 au soir. « Au niveau de la
   réservation je veux aller par étape, du style : vous avez besoin d'un
   shampoing ? » (Yéman), et au sélecteur : une question par famille, dans
   l'ordre du soin. Les familles restent celles du catalogue, nommées par la
   Maison ; ici on ne fait que les RANGER (lavage, racines, soin, couleur,
   coiffure, puis le reste) et leur donner une question. On reconnaît par le
   nom, jamais par l'identifiant : une famille renommée perd sa question et
   retombe sur la forme générale, elle ne disparaît pas. La consultation et
   le cas d'une seule famille gardent l'écran d'avant : une question pour
   une seule réponse serait une cérémonie. */
const QUESTIONS_DES_FAMILLES: readonly (readonly [RegExp, string])[] = [
  [/lavage|shampoing/i, 'Vous avez besoin d’un shampoing ?'],
  [/racine|reprise/i, 'Vos racines ont besoin d’une reprise ?'],
  [/hydrat|purif|reconstru|\bsoins?\b/i, 'Vous voulez un soin ?'],
  [/color|couleur/i, 'Une couleur ?'],
  [/tress|coiff|grands jours/i, 'Une coiffure pour l’occasion ?'],
  [/d[ée]faisage/i, 'Un défaisage ?'],
  [/sortie/i, 'Une sortie signature ?'],
];
const rangDuSoin = (titre: string): number => {
  const i = QUESTIONS_DES_FAMILLES.findIndex(([r]) => r.test(titre));
  return i < 0 ? QUESTIONS_DES_FAMILLES.length : i;
};
export const questionPour = (titre: string): string =>
  QUESTIONS_DES_FAMILLES.find(([r]) => r.test(titre))?.[1] ?? `${titre} : vous en voulez ?`;
/* Un tri STABLE : deux familles hors liste gardent l'ordre du catalogue. */
export const ordonneParLeSoin = <T extends { titre: string }>(groupes: readonly T[]): T[] =>
  groupes.map((g, i) => ({ g, i })).sort((a, b) => (rangDuSoin(a.g.titre) - rangDuSoin(b.g.titre)) || (a.i - b.i)).map(({ g }) => g);

/** `initiales` : l'agenda écrit dans la page à la construction (11 octobre
    2026, vitesse) ; `surLaPorte` : revenir à la question « Vous avez déjà des
    locks ? » sans recharger. */
type Props = { besoin?: Besoin; initiales?: AgendaDeLaMaison; surLaPorte?: () => void };
/* La demande, écrite pour WhatsApp : ce que la cliente envoie elle-même à la
   Maison depuis l'écran « Demande reçue ». Le même contenu que ce que le
   serveur a posé dans son fil. */
const texteDeLaDemande = (r: { date: string; heure: string; gestes: string[] }, prenom: string, mot: string): string => [
  `Bonjour MND, je viens de réserver depuis le site${prenom.trim() ? ` (${prenom.trim()})` : ''} :`,
  `${r.gestes.map(gesteDitEnFrancaisWa).join(', ')}${r.gestes.length ? ', ' : ''}le ${jourDit(r.date)} à ${r.heure}.`,
  mot.trim() ? mot.trim() : '',
  'À bientôt.',
].filter(Boolean).join('\n');

/* ── LA MÉMOIRE DU TÉLÉPHONE — 29 septembre 2026 ─────────────────────────
   « La réservation en 30 secondes » : sur le même appareil, la cliente qui
   revient est reconnue, son numéro est rempli et sa dernière venue se
   refait d'une touche. Chaque accès est gardé : un navigateur privé ou
   bloqué rend simplement la réservation complète, jamais une erreur. */
const memoireDuSite = (): MemoireDuSite | null => {
  try { return memoireLue(localStorage.getItem(CLE_MEMOIRE_DU_SITE)); } catch { return null; }
};
const retiensLaCliente = (m: MemoireDuSite): void => {
  try { localStorage.setItem(CLE_MEMOIRE_DU_SITE, memoireAEcrire(m)); } catch { /* rien à retenir */ }
};
const oublieLaCliente = (): void => {
  try { localStorage.removeItem(CLE_MEMOIRE_DU_SITE); } catch { /* déjà oubliée */ }
};

/** « Aujourd'hui », « Demain », sinon « jeu. 2 » : la place se dit comme on
    la dit au téléphone. */
/* LE MOIS SUR CHAQUE PLACE — 11 octobre 2026 (maquette validée) : sur vingt
   et un jours à cheval sur deux mois, « mar 3 » et « mar 27 » se lisaient
   sans repère. Et le jour se compte à Cotonou, comme le calendrier
   (prochainsJours) : « Demain » à Paris entre minuit et une heure n'est pas
   demain pour la Maison. */
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const moisCourt = (iso: string): string => MOIS_COURTS[Number(iso.slice(5, 7)) - 1] ?? '';
const jourDeCotonou = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);
const jourProche = (iso: string): string => {
  if (iso === jourDeCotonou(Date.now())) return 'Aujourd’hui';
  if (iso === jourDeCotonou(Date.now() + 86_400_000)) return 'Demain';
  const c = jourCourt(iso);
  return `${c.lettre} ${c.chiffre} ${moisCourt(iso)}`;
};
/* L'HEURE DE COTONOU, dite à qui n'y est pas (UTC+1 toute l'année) : « jeu 15
   14:00 » se lisait comme 14 h locales à Paris. */
const aLEtranger = (): boolean => { try { return new Date().getTimezoneOffset() !== -60; } catch { return false; } };
/* LE NUMÉRO MASQUÉ — sur un téléphone prêté ou un poste partagé, le numéro de
   la précédente ne se lit plus en clair dans « Bon retour ». */
const numeroMasque = (n: string): string => { const c = n.replace(/\D/g, ''); return c.length >= 4 ? `… ${c.slice(-4, -2)} ${c.slice(-2)}` : '…'; };
/* L'AGENDA DU TÉLÉPHONE — 3 novembre 2026 : le fichier .ics est celui du
   contrat (lien-du-rdv-pur, `ficheAgendaICS`), le même que la page du
   rendez-vous ouverte depuis WhatsApp : l'identifiant du rendez-vous en
   UID (un second ajout remplace le premier au lieu de doubler), la
   référence dans la note, l'adresse de la Maison en lieu. */
const adresseDAgenda = (ics: string): string => `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
/* LE DÉFILEMENT SANS ÉLAN pour qui l'a demandé (prefers-reduced-motion). */
const defilementDoux = (): ScrollBehavior => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; } catch { return 'auto'; }
};

/* TOUS LES INDICATIFS DU MONDE — 13 octobre 2026 : « le numéro de tél. ne
   montre pas tous les indicatifs de tous les pays du monde » (Yéman). La
   même liste que le Trône (shared/geo) : les fréquents d'abord, le Bénin en
   tête, puis chaque pays par ordre alphabétique. Le choix se garde par le
   NOM du pays (+1 sert treize pays) ; le serveur lit `dial` tel quel. */
const FREQUENTS = TELEPHONE_MONDE.slice(0, TELEPHONE_PAYS.length);
const AUTRES_PAYS = TELEPHONE_MONDE.slice(TELEPHONE_PAYS.length);
const dialDuPays = (nom: string): string => TELEPHONE_MONDE.find((p) => p.name === nom)?.dial ?? '+229';

/** Ce que la porte ouvre d'emblée, dit à la visiteuse. Seul l'entretien a
    des familles prioritaires aujourd'hui (voir `FAMILLES_DABORD`). */
const POUR_LA_PORTE: Readonly<Partial<Record<Besoin, string>>> = {
  entretien: 'Pour votre entretien',
};

const besoinDeLAdresse = (): Besoin | '' => {
  try {
    const p = new URLSearchParams(location.search);
    const b = p.get('besoin') ?? (p.get('r') ?? '').split('.')[0];
    return (['creation', 'reparation', 'entretien', 'enfant', 'formation', 'inconnu'] as const)
      .includes(b as Besoin) ? (b as Besoin) : '';
  } catch { return ''; }
};

/** UNE DATE ISO, DITE COMME ON PARLE. Sert à écrire pourquoi un code ne
    prend plus : « ce code a couru du 1 septembre au 30 septembre » vaut
    mieux qu'un refus muet, qui passe pour une panne. */
const quandDit = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00`);
  /* L'année toujours, sur une date montrée à une cliente (10 octobre 2026). */
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

/* ══ L'INVITATION D'UNE MARRAINE, LUE UNE FOIS — 7 octobre 2026 ══════════
   Le serveur rend le prénom de la marraine, la phrase du cadeau, et
   désormais la REMISE DE BIENVENUE (pourcentage et prestations couvertes) :
   la page barre les prix des soins d'entretien dès le lien ouvert. Le
   serveur la revérifie à l'envoi (première visite, une seule fois). */
type Invitation = { prenom: string; cadeau: string; remise?: { pct: number; serviceIds: string[] } };
/* TROIS ÉTATS — 9 octobre 2026 (De main en main). Les anciens codes ont la
   MÊME forme que ceux des Graines : seul le serveur les distingue. La page
   ne promet donc plus rien sur la forme, elle attend sa réponse :
   · 'attente' : la réponse n'est pas encore là, ou le serveur n'a pas pu
     répondre (réseau, débit) ; le code se jugera à l'envoi ;
   · 'inconnu' : le serveur ne connaît pas ce code (un ancien code, une
     Graine archivée, une faute de frappe) ;
   · l'invitation, quand le code est celui d'une Graine.
   `null` : ce n'est pas un code de marraine, il n'y a rien à demander. La
   réponse se garde avec SON code : un code changé entre-temps repart en
   attente au lieu d'hériter de la réponse du précédent. */
type EtatDeLInvitation = 'attente' | 'inconnu' | Invitation | null;
function useInvitation(code: string): EtatDeLInvitation {
  const aDemander = !!code && FORME_DU_CODE.test(code);
  const [lu, setLu] = useState<{ code: string; etat: 'inconnu' | Invitation } | null>(null);
  useEffect(() => {
    if (!aDemander) return;
    let vivant = true;
    void (async () => {
      try {
        const supabase = await client();
        if (!supabase) return;
        const { data, error } = await supabase.functions.invoke('demande-submit', { body: { parrainage: 'qui', code } });
        /* Sans réponse sûre, on reste en attente : dire « inconnu » à une
           amie dont seul le réseau a flanché serait une fausse nouvelle. */
        if (!vivant || error) return;
        const r = (data ?? {}) as { ok?: boolean; prenom?: string; cadeau?: string; remise?: { pct?: unknown; serviceIds?: unknown } };
        if (!r.ok || !r.prenom) { setLu({ code, etat: 'inconnu' }); return; }
        const pct = Number(r.remise?.pct);
        const ids = Array.isArray(r.remise?.serviceIds) ? (r.remise!.serviceIds as unknown[]).filter((x): x is string => typeof x === 'string') : [];
        setLu({
          code,
          etat: {
            prenom: r.prenom, cadeau: r.cadeau ?? '',
            ...(pct > 0 && pct <= 90 && ids.length > 0 ? { remise: { pct: Math.round(pct), serviceIds: ids } } : {}),
          },
        });
      } catch { /* sans invitation, la réservation reste entière */ }
    })();
    return () => { vivant = false; };
  }, [code, aDemander]);
  if (!aDemander) return null;
  return lu && lu.code === code ? lu.etat : 'attente';
}
/** L'invitation seule, quand le serveur l'a rendue. */
const invitationDe = (e: EtatDeLInvitation): Invitation | null => (e && typeof e === 'object' ? e : null);

/** LE CODE POSÉ PAR LE BOUTON DE L'OFFRE — 24 septembre 2026.
    « Du coup le code se remplit automatiquement lors de la réservation avec
    son nom, plus facile à suivre » (Yéman). La carte de l'offre écrit le
    code en toutes lettres ET l'emporte ici dans l'adresse : la cliente n'a
    rien à retenir, et celle qui l'a lu sur une affiche le tape. */
const codeDeLAdresse = (): string => {
  try { return codeNormalise(new URLSearchParams(location.search).get('code') ?? ''); } catch { return ''; }
};
/** `?famille=couleur` (30 octobre 2026) : la page de la couleur ouvre la
    réservation sur ses gestes seuls. */
const laCouleurDeLAdresse = (): boolean => {
  try { return new URLSearchParams(location.search).get('famille') === 'couleur'; } catch { return false; }
};
/** `?famille=soins` (1er décembre 2026) : la page des soins, ou « Soins » à
    la porte, ouvrent la réservation sur les soins seuls. Une famille que le
    site ne connaît pas ne compte pas. */
const familleDeLAdresse = (): FamilleDOffre | '' => {
  try { return familleLue(new URLSearchParams(location.search).get('famille')); } catch { return ''; }
};
/** La page du site d'où elle arrive (1er décembre 2026), son seul chemin. */
const venueDe = (): string => {
  try { return pageDOrigine(document.referrer, location.origin, location.pathname); } catch { return ''; }
};

/** LE PRIX FERME D'UNE PRESTATION, ou zéro. Un devis, un prix absent : la
    Maison ne l'invente pas. C'est le même juge pour la ligne et pour le
    total, de sorte qu'un geste sans prix ferme ne peut pas se fondre
    silencieusement dans une somme. */
/* LE PRIX SUIT LE CALIBRE — 28 septembre 2026 : quand la cliente a dit sa
   tranche de locks, chaque geste prend son prix pour cette tranche (voir
   `prix-calibre.ts`) ; sans tranche, le prix de la carte, comme avant. */
const prixFerme = (s: PrestationPublique, ctx?: ContexteDuCalibre): number => {
  const p = ctx ? (prixSelonLeCalibre(s, ctx) ?? 0) : Number(s.priceXof ?? 0);
  return !p || s.priceMode === 'devis' ? 0 : p;
};

/** CE QUE ÇA COÛTE, DIT SIMPLEMENT. « Il faut mettre les prix pour que le
    client comprenne d'entrée de jeu » (Yéman, 17 septembre 2026). Le montant
    vient du catalogue ; un prix variable se dit « à partir de », et une
    prestation sans prix ferme ne dit rien plutôt que d'inventer. */
const prixDit = (s: PrestationPublique, devise: string, ctx?: ContexteDuCalibre, enPlus = 0): string => {
  const p = prixFerme(s, ctx);
  if (!p) return '';
  /* `enPlus` : la repousse de plus de huit semaines se fond DANS le prix de la
     reprise (Yéman, 23 décembre 2026 : « il faut juste changer le prix »). */
  return s.priceMode === 'variable' || (ctx && seCompteAuLock(s)) ? `à partir de ${fmtMoney(p + enPlus, devise)}` : fmtMoney(p + enPlus, devise);
};

/* La durée dite vit dans le module pur depuis le 3 novembre 2026 : la barre
   du total et le banc la lisent au même endroit. */
const dit = dureeDite;

/* ══ LA PHRASE ENTIÈRE — 24 octobre 2026 ══════════════════════════════
   « Taper une phrase entière dans la case (« Mireille retwist mercredi à
   10h ») sur le Trône, le site et Ma Couronne » (Yéman). La lecture est
   celle du Trône (shared/phrase-de-rendez-vous-pur.ts), sans cliente : ici,
   c'est elle qui réserve. Rien ne se réserve sans son numéro. */
function PhraseDuSite({ onLire }: { onLire: (phrase: string) => void }) {
  const [phrase, setPhrase] = useState('');
  return (
    <form className="phrase-du-site" onSubmit={(e) => { e.preventDefault(); if (phrase.trim()) onLire(phrase); }}>
      <label className="phrase-du-site__titre" htmlFor="phrase-du-site">Ou dites-le en une phrase</label>
      <div className="phrase-du-site__ligne">
        <input id="phrase-du-site" value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="Retwist mercredi à 10 h" autoComplete="off" enterKeyHint="go" />
        <button type="submit" className="btn">Lire</button>
      </div>
    </form>
  );
}

function Calendrier({ besoin: besoinInitial, initiales, surLaPorte }: Props) {
  const f = COMMUN.formulaire;
  /* `||` et non `??` : l'adresse rend une chaîne VIDE quand elle ne porte
     aucun parcours, et `??` la laisserait passer pour une réponse. */
  const besoin: Besoin = besoinInitial || besoinDeLAdresse() || 'inconnu';
  const consultation = porteDuBesoin(besoin) === 'consultation';

  /* L'AGENDA ÉCRIT DANS LA PAGE D'ABORD (11 octobre 2026), sinon celui de la
     dernière visite ; le frais remplace l'un comme l'autre (calendrierDuSite).
     Les gestes paraissent ainsi sans attendre la base. */
  const [agenda, setAgenda] = useState<AgendaDeLaMaison | null | undefined>(() => initiales ?? agendaEnCache() ?? undefined);
  const [occupes, setOccupes] = useState<CreneauOccupe[]>([]);
  /* LES PLACES EN LIGNE DE CHAQUE JOUR — 2 novembre 2026 (le second fauteuil,
     du mardi au vendredi) : elles arrivent avec les créneaux pris ; vides,
     chaque jour garde une place. */
  const [placesParJour, setPlacesParJour] = useState<CarteDesPlaces>({});
  /* LES PLACES LIMITÉES DE LA REMISE — 4 novembre 2026 : comptées par la base
     (`places_de_la_remise`), elles arrivent avec les créneaux pris. Vides, la
     remise ne se pose sur aucun jour. */
  const [remisesParJour, setRemisesParJour] = useState<CarteDesRemises>({});
  /* LA DERNIÈRE PLACE EST PARTIE à l'envoi (`places_limitees`) : l'offre
     qu'on montrait, pour dire son pourcentage ; puis, si elle le choisit, le
     tarif de la Maison, sans remise. Un jour changé ou d'autres gestes
     effacent l'un et l'autre. */
  const [placePartie, setPlacePartie] = useState<{ discountPct?: number } | null>(null);
  const [tarifDeLaMaison, setTarifDeLaMaison] = useState(false);
  /* LES PLACES ATTENDENT LES CRÉNEAUX PRIS — 11 octobre 2026. Avec un agenda
     déjà là et des gestes déjà cochés (bon retour, lien préparé, page
     pré-écrite), toutes les heures ouvertes paraissaient libres le temps que
     les occupés arrivent : un faux affichage, que le serveur refusait ensuite.
     'attente' : rien ne se propose encore ; 'frais' : les places sont vraies ;
     'panne' : on le dit, et WhatsApp reste. */
  const [occupesEtat, setOccupesEtat] = useState<'attente' | 'frais' | 'panne'>('attente');
  /* LE CHARGEUR — 3 novembre 2026 : après douze secondes d'attente, le repli
     (« Les places ne se chargent pas », Réessayer, WhatsApp). `essai`
     relance pour de bon la lecture de l'agenda et des créneaux pris. */
  const [lent, setLent] = useState(false);
  const [essai, setEssai] = useState(0);
  const [whatsapp, setWhatsapp] = useState('');
  const [devise, setDevise] = useState('XOF');
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  /* `null` tant que la visiteuse n'a rien plié ni déplié : l'ouverture par
     défaut se calcule alors depuis la porte, sans effet ni synchronisation. */
  const [plies, setPlies] = useState<Record<string, boolean> | null>(null);
  /* DEPUIS QUAND ? — 23 décembre 2026 : le dernier lavage, les résidus, la
     dernière reprise de racines. Rien de pré-marqué. */
  const [depuisQuand, setDepuisQuand] = useState<DepuisQuand>({});
  /* LE CALIBRE, PREMIER PAS — 28 septembre 2026. « Pour une nouvelle cliente
     qui vient sur le site, elle doit choisir son palier de nombre de locks
     pour que son prix soit ajusté » (Yéman). '' = pas encore dit,
     'inconnu' = elle ne sait pas (prix de la carte, compté au fauteuil). */
  /* LE LIEN PRÉPARÉ PAR LA MAISON — 28 septembre 2026 : `?gestes=…&calibre=…`
     arrive de Conversations ; les gestes se cochent, le calibre se dit, et
     la cliente va droit au jour et à l'heure. Lu une fois, à l'ouverture. */
  const [prepare] = useState(() => lienLu(typeof location === 'undefined' ? '' : location.search));
  /* LE GESTE VENU DE L'ADRESSE — 3 novembre 2026 (`?geste=sv-a,sv-b`) : il se
     précoche s'il se réserve par cette porte ; le lien préparé l'emporte. */
  const [voulusDeLAdresse] = useState(() => gestesDeLAdresse(typeof location === 'undefined' ? '' : location.search));
  const [preparee, setPreparee] = useState(false);
  const [calibreId, setCalibreId] = useState<string>(prepare.calibre);
  /* L'assistant : la famille en cours, et « toutes vues ». */
  const [rang, setRang] = useState(0);
  const [repondu, setRepondu] = useState(false);
  const [jour, setJour] = useState('');
  const [heure, setHeure] = useState<{ heure: string; maitre: string } | null>(null);
  const [prenom, setPrenom] = useState('');
  /* LE NOM, DANS SA CASE — 15 octobre 2026 (Yéman). */
  const [nom, setNom] = useState('');
  const [numero, setNumero] = useState('');
  /* L'INDICATIF, +229 par défaut et modifiable ; POUR QUI ; le numéro refusé
     se signale au champ (11 octobre 2026, maquette validée). */
  const [pays, setPays] = useState('Bénin');
  const indicatif = dialDuPays(pays);
  const [pourQui, setPourQui] = useState<'moi' | 'enfant' | 'autre'>('moi');
  /* LA CIVILITÉ — 13 octobre 2026 : rien de choisi d'avance, la Maison ne
     suppose plus Madame. */
  const [civilite, setCivilite] = useState<Civilite | ''>('');
  const [civiliteManque, setCiviliteManque] = useState(false);
  const [numeroInvalide, setNumeroInvalide] = useState(false);
  /* LE DIAGNOSTIC DE LA VISITEUSE, s'il vient de cette porte (11 octobre
     2026) : il se pose dans « Un mot », visible, et se retire d'un geste. */
  const [diag] = useState(() => diagnosticGarde(besoin));
  const [mot, setMot] = useState(() => diag?.resume ?? '');
  /* PLUS DE CASE À COCHER (maquette validée) : la phrase sous le bouton dit
     ce que « Réserver » autorise, et le bouton vaut accord. Le mot, lui, se
     replie : il sert une fois sur dix. */
  const [motOuvert, setMotOuvert] = useState(false);
  const [codeOuvert, setCodeOuvert] = useState(false);
  /* LE CHEMIN : les formules en grandes cartes, ou « composer moi-même »
     (l'assistant par famille, tel qu'avant). */
  const [composer, setComposer] = useState(() => familleDeLAdresse() !== '');
  /* LA COULEUR SEULE (30 octobre 2026) : « Une couleur ? » sous les tuiles,
     ou la page de la couleur, n'ouvrent que ses gestes. */
  const [laCouleur, setLaCouleur] = useState(laCouleurDeLAdresse);
  /* LES SOINS SEULS (1er décembre 2026) : comme la couleur, pour qui vient de la page des soins. */
  const [lesSoins, setLesSoins] = useState(() => familleDeLAdresse() === 'soins');
  /* L'HORIZON DU SITE, LU UNE FOIS — 6 novembre 2026 : de demain à Cotonou au
     dernier jour du troisième mois qui suit (`horizonDuSite`, la borne du
     serveur), la même fenêtre que main.ts précharge. */
  const [horizon] = useState(() => horizonDuSite());
  /* LE RETOUR AU PAYS (26 novembre 2026) : sur /retour-au-pays/, les jours de son séjour seuls. */
  const sejourDuRetour = useSejourDuRetour();
  /* L'HEURE QUI PASSE, PAGE OUVERTE — 12 novembre 2026. Le jour même s'ouvre
     (« les horaires d'aujourd'hui qui sont déjà passés, il ne faut plus les
     montrer », Yéman) : une page chargée à 11 h 59 montrait encore 12 h à
     12 h 01, et le serveur l'aurait refusée. La minute bat ici (toutes les
     vingt secondes, et au retour sur l'onglet) : les heures d'aujourd'hui se
     recalculent, celle qui commence tombe, et un jour passé après minuit
     quitte la liste. */
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const bat = () => setMinute(Math.floor(Date.now() / 60_000));
    const t = window.setInterval(bat, 20_000);
    const auRetour = () => { if (document.visibilityState === 'visible') bat(); };
    document.addEventListener('visibilitychange', auRetour);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', auRetour); };
  }, []);
  /* LE MOIS MONTRÉ : celui qu'elle a tourné (AAAA-MM) ; `null`, celui du
     jour choisi ou de la première place libre. `sensDuMois` dit d'où entre
     la grille (1 : le suivant, -1 : le précédent, 0 : sans glissé). */
  const [moisVu, setMoisVu] = useState<string | null>(null);
  const [sensDuMois, setSensDuMois] = useState<-1 | 0 | 1>(0);
  const glisse = useRef<{ x: number; y: number } | null>(null);
  const [moi, setMoi] = useState<MemoireDuSite | null>(memoireDuSite);
  /* « Bon retour » : sa dernière venue est cochée, elle n'a qu'à toucher une place. */
  const [retour, setRetour] = useState(false);
  /* LE RETOUR D'UNE CLIENTE SUR UN AUTRE TÉLÉPHONE — 3 novembre 2026. « Déjà
     venue à la Maison ? » : son numéro, et le serveur envoie sur CE WhatsApp
     sa réservation préparée. La page ne sait jamais si le numéro est connu.
     `identiteLue` : le lien de ce WhatsApp, relu (son appel), ou 'passee'. */
  const [retourOuvert, setRetourOuvert] = useState(false);
  const [retourEnvoi, setRetourEnvoi] = useState(false);
  const [retourDit, setRetourDit] = useState<DitDuRetour | null>(null);
  const [identiteLue, setIdentiteLue] = useState<{ appel: string; prixConvenus?: boolean } | 'passee' | null>(null);
  const [retourPose, setRetourPose] = useState(false);
  const [code, setCode] = useState(codeDeLAdresse);
  const [offres, setOffres] = useState<OffreDuSite[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [recu, setRecu] = useState<{
    date: string; heure: string; gestes: string[];
    /* CE QUE LE SERVEUR A FAIT DU CODE — 24 septembre 2026. « Le code est
       utilisable une fois par personne » (Yéman) : la page ne peut pas le
       savoir, il faut le numéro, et elle ne l'a qu'au clic. Le serveur rend
       donc sa raison, et on la dit ICI plutôt que de la laisser se
       découvrir au comptoir. */
    code?: string; codeApplique?: boolean; codeRaison?: string;
    /** Le parrainage : le prénom de la marraine, le cadeau de bienvenue dit au Trône. */
    marraine?: string; cadeau?: string;
    /** La place est-elle tenue (le serveur l'a posée confirmée) ? */
    confirme?: boolean;
    /** L'ACCUSÉ WHATSAPP, TEL QUE LE SERVEUR LE DIT (11 octobre 2026) :
        'envoyé', 'en-cours' (il part en tâche de fond), 'échec', 'sans-cles',
        'sans-numero', 'deja' (place déjà tenue, rien ne repart). La page ne
        promet « la confirmation est partie » que sur 'envoyé'. */
    accuse?: string;
    /** La durée et le prix, redits à l'écran de succès. */
    resume?: string;
    dureeMin?: number;
    /** LA RÉFÉRENCE DU RENDEZ-VOUS — 3 novembre 2026 : « MND-7K3Q », dite
        avant WhatsApp ; et l'identifiant, qui fait l'UID du fichier .ics. */
    reference?: string;
    apptId?: string;
    /** LES PLACES LIMITÉES — 4 novembre 2026 : la phrase de la place tenue, ou
        celle de la remise qu'elle a déjà (une seule remise), dites au clic. */
    placeLimitee?: string;
    uneSeuleRemise?: string;
    /** LE RENDEZ-VOUS EN ATTENTE — 17 novembre 2026 : la place est tenue deux
        heures, elle se confirme par « Je confirme » sur WhatsApp. `jusqua` :
        l'heure de Cotonou où elle se libère ; `acompteXof` : l'acompte que
        portent ses gestes, s'il y en a un. */
    etat?: 'en-attente' | 'confirme';
    jusqua?: string;
    acompteXof?: number;
    /** Cette demande était déjà enregistrée (un autre appareil, ou une autre visite). */
    deja?: boolean;
  } | null>(null);
  /* LA CLÉ DE CE DÉPÔT (17 novembre 2026) : un mot tiré au hasard, gardé le
     temps de la visite. Un second envoi de CETTE page retrouve sa référence ;
     personne d'autre ne l'obtient en retapant le numéro, le jour et l'heure. */
  const cleDuDepot = useRef('');
  if (!cleDuDepot.current) {
    try {
      const octets = crypto.getRandomValues(new Uint8Array(18));
      cleDuDepot.current = Array.from(octets, (o) => o.toString(16).padStart(2, '0')).join('');
    } catch { /* sans hasard sûr : pas de clé, la référence ne se rend qu'une fois */ }
  }
  /* LA BANDE DE FIN NE REDIT PAS « RÉSERVER » après une place tenue : le corps
     de la page porte la classe, la feuille cache l'appel. « Ce qui se passe
     ensuite » suit la réponse (18 novembre 2026) : `est-ferme` quand le
     serveur a rendu la place ferme, et la feuille montre la suite ferme au
     lieu de « Je confirme ». */
  useEffect(() => {
    try {
      document.body.classList.toggle('est-reserve', !!recu?.confirme || recu?.etat === 'en-attente');
      document.body.classList.toggle('est-ferme', recu?.etat === 'confirme');
    } catch { /* sans document */ }
  }, [recu]);

  useEffect(() => {
    let vivant = true;
    void maison().then((m) => {
      if (!vivant) return;
      setWhatsapp(m?.whatsapp ?? '');
      setDevise(m?.devise ?? 'XOF');
    }).catch(() => { /* le numéro garde celui du registre */ });
    void calendrierDuSite(horizon.du, horizon.au, initiales?.branchId).then(({ agenda: a, occupes: pris, places: lues, remises }) => {
      if (!vivant) return;
      /* Un agenda absent ne remplace pas celui de la dernière visite : il
         rendait « La réservation en ligne n'est pas disponible » par-dessus
         un calendrier qui s'affichait (10 octobre 2026). */
      setAgenda((prec) => a ?? prec ?? null);
      setOccupes(pris);
      setPlacesParJour(lues);
      setRemisesParJour(remises);
      setOccupesEtat('frais');
    }).catch(() => { if (vivant) { setAgenda((prec) => prec ?? null); setOccupesEtat('panne'); } });
    return () => { vivant = false; };
  }, [essai]);
  /* Douze secondes sans réponse : le repli paraît, et s'efface si les places
     arrivent quand même. */
  useEffect(() => {
    if (occupesEtat !== 'attente') return;
    setLent(false);
    const minuterie = setTimeout(() => setLent(true), DELAI_DU_CHARGEUR_MS);
    return () => clearTimeout(minuterie);
  }, [occupesEtat, essai]);
  const recharger = () => {
    setAgenda((a) => (a === null ? undefined : a));
    setOccupesEtat('attente');
    setLent(false);
    setEssai((n) => n + 1);
  };

  /* Les offres ne bloquent rien : si elles n'arrivent pas, la
     réservation se fait au prix de la carte, ce qui est l'état d'hier. */
  useEffect(() => {
    let vivant = true;
    void offresDuSite().then((o) => { if (vivant) setOffres(o); }).catch(() => { /* prix plein */ });
    return () => { vivant = false; };
  }, []);

  useEffect(() => { if (consultation) mesure('consultation_ouverte', { parcours: besoin }); }, [besoin, consultation]);

  const prestations = useMemo(
    () => (agenda ? prestationsReservables(agenda, besoin) : []),
    [agenda, besoin],
  );
  /* DES GESTES AVEC LA CONSULTATION — 1er novembre 2026. « Sur tous les
     boutons de réserver, le sélecteur multiservice doit marcher » (Yéman),
     et au sélecteur : « les trois portes ». La réparation, la création et
     MND Kids gardent LEUR consultation, cochée d'office ; on peut y ajouter
     les gestes d'entretien du site (lavage, racines, soin, couleur) dans la
     même venue. Le serveur les acceptait déjà (`lesGestesSeReservent` :
     une consultation et des gestes réservables) ; l'écran les cachait. */
  const ajouts = useMemo(
    () => (agenda && consultation ? prestationsReservables(agenda, 'entretien') : []),
    [agenda, consultation],
  );
  const offerts = useMemo(() => [...prestations, ...ajouts], [prestations, ajouts]);
  const [ajoutsOuverts, setAjoutsOuverts] = useState(false);
  const bandes = useMemo(() => bandesTriees(agenda?.bandes ?? []), [agenda]);
  /* Le lien préparé s'applique quand le catalogue est là : les gestes que la
     porte ne propose pas sont écartés, un calibre inconnu se redemande. */
  useEffect(() => {
    if (!agenda || preparee) return;
    setPreparee(true);
    if (prepare.calibre && prepare.calibre !== 'inconnu' && !bandes.some((b) => b.id === prepare.calibre)) setCalibreId('');
    const ok = prepare.gestes.filter((id) => offerts.some((p) => p.id === id)).slice(0, PLAFOND_GESTES);
    if (ok.length) { setServiceIds(ok); setRepondu(true); }
  }, [agenda, preparee, prepare, offerts, bandes]);

  /* BON RETOUR — la mémoire du téléphone se pose une fois, le catalogue
     arrivé, et seulement si la Maison n'a pas préparé la venue (son lien
     l'emporte). Son numéro se remplit toujours ; sa dernière venue ne se
     recoche que si tous ses gestes se réservent encore par cette porte. */
  useEffect(() => {
    if (!agenda || retourPose || !preparee) return;
    setRetourPose(true);
    if (!moi) return;
    setPrenom((p) => p || moi.prenom);
    setNom((n) => n || moi.nom || '');
    setCivilite((c) => c || moi.civilite || '');
    setNumero((n) => n || moi.numero);
    if (consultation || prepare.gestes.length > 0) return;
    /* L'adresse l'emporte sur la mémoire (3 novembre 2026) : la page d'où elle
       vient a dit son geste. */
    if (gestesAPrecocher(voulusDeLAdresse, offerts, PLAFOND_GESTES).length > 0) return;
    const ok = moi.serviceIds.every((id) => prestations.some((x) => x.id === id));
    if (!ok) return;
    setServiceIds(moi.serviceIds.slice(0, PLAFOND_GESTES));
    setRepondu(true);
    if (moi.calibreId && (moi.calibreId === 'inconnu' || bandes.some((b) => b.id === moi.calibreId))) setCalibreId(moi.calibreId);
    else setCalibreId('inconnu');
    setRetour(true);
  }, [agenda, retourPose, preparee, moi, consultation, prepare, prestations, bandes, voulusDeLAdresse, offerts]);
  /* LA CONSULTATION UNIQUE EST DÉJÀ CHOISIE — 11 octobre 2026 (maquette
     validée) : une case seule ne disait pas « touchez ici pour voir les
     heures », et un grand vide précédait la suite. Une fois : si elle la
     décoche, on ne la recoche pas. */
  const [consultationPosee, setConsultationPosee] = useState(false);
  useEffect(() => {
    if (!consultation || consultationPosee || !agenda || prestations.length !== 1) return;
    setConsultationPosee(true);
    if (serviceIds.length === 0) setServiceIds([prestations[0].id]);
  }, [consultation, consultationPosee, agenda, prestations, serviceIds.length]);
  const bandeChoisie = bandes.find((b) => b.id === calibreId);
  const ctx = useMemo<ContexteDuCalibre | undefined>(
    () => (agenda && bandeChoisie
      ? { bande: bandeChoisie, lockCount: representantDeLaBande(bandeChoisie, bandes), sets: agenda.bandSets, cats: agenda.categories, baremeSuspendu: agenda.baremeSuspendu }
      : undefined),
    [agenda, bandeChoisie, bandes],
  );
  const lockCountAnnonce = bandeChoisie ? representantDeLaBande(bandeChoisie, bandes) : 0;
  /* LA DURÉE AU CALIBRE ANNONCÉ — 17 novembre 2026. Le barème porte un
     coefficient de durée par tranche de locks (`durCoef`) : une tête Micro
     demande plus de temps qu'une Medium. Les heures proposées et la durée
     dite le suivent, comme le serveur qui pose la place (`gestesAuCalibre`,
     la même règle des deux côtés). Sans calibre annoncé, le catalogue nu. */
  const contexteDeDuree = useMemo<ContexteDeDuree>(() => ({
    lockCount: lockCountAnnonce, bandes: agenda?.bandes ?? [], sets: agenda?.bandSets ?? {},
    categories: agenda?.categories ?? [], suspendu: agenda?.baremeSuspendu === true,
  }), [agenda, lockCountAnnonce]);
  const agendaAuCalibre = useMemo(
    () => (agenda ? { ...agenda, services: gestesAuCalibre(agenda.services, contexteDeDuree) } : null),
    [agenda, contexteDeDuree],
  );
  const tousLesGroupes = useMemo(
    () => (agenda ? groupesDePrestations(agenda, prestations, besoin) : []),
    [agenda, prestations, besoin],
  );
  const groupeDeLaCouleur = tousLesGroupes.find((g) => g.couleur);
  /* La famille des soins se reconnaît à son NOM (« LES SOINS »), jamais à
     son identifiant : un nom qui change fait perdre le raccourci, pas les gestes. */
  const groupesDesSoins = useMemo(() => {
    const siennes = new Set((agenda?.categories ?? []).filter((c) => /\bsoins\b/i.test(`${c.label ?? ''} ${c.fon ?? ''}`)).map((c) => c.id));
    return tousLesGroupes.filter((g) => siennes.has(g.id) && !g.couleur);
  }, [agenda, tousLesGroupes]);
  const groupes = useMemo(
    () => (laCouleur && groupeDeLaCouleur ? [groupeDeLaCouleur] : lesSoins && groupesDesSoins.length > 0 ? groupesDesSoins : tousLesGroupes),
    [laCouleur, groupeDeLaCouleur, lesSoins, groupesDesSoins, tousLesGroupes],
  );
  /* LE NOM DE L'OFFRE RESTE VISIBLE (1er décembre 2026) : du premier écran à
     la confirmation, la cliente lit ce qu'elle réserve. Celui de sa famille
     quand elle en a ouvert une, sinon celui de son parcours. */
  const familleOuverte: FamilleDOffre | '' = laCouleur && groupeDeLaCouleur ? 'couleur' : lesSoins && groupesDesSoins.length > 0 ? 'soins' : '';
  const offreDite = nomDeLOffre(besoin, familleOuverte) || NOM_DU_PARCOURS[besoin];
  /* L'OFFRE TRANSMISE AU TRÔNE (1er décembre 2026, choix C06) : la clé de
     l'offre qu'elle lit ici, et sa famille ; un ancien lien sans famille
     garde son parcours. */
  const cleOffre = cleDeLOffre(besoin, familleOuverte);
  const familles = useMemo(() => ordonneParLeSoin(groupes), [groupes]);

  /* L'ÉTAT D'OUVERTURE, SANS EFFET. La porte ouvre ses familles ; si elle
     n'en désigne aucune, la première s'ouvre, pour qu'un écran ne soit
     jamais entièrement plié. */
  const ouvert = useMemo(() => {
    const aucunePorte = !groupes.some((g) => g.deLaPorte);
    const parDefaut: Record<string, boolean> = {};
    groupes.forEach((g, i) => { parDefaut[g.id] = g.deLaPorte || (aucunePorte && i === 0); });
    return plies ? { ...parDefaut, ...plies } : parDefaut;
  }, [groupes, plies]);

  const choisies = useMemo(
    () => serviceIds.map((id) => offerts.find((s) => s.id === id)).filter(Boolean) as PrestationPublique[],
    [serviceIds, offerts],
  );
  /* DEPUIS QUAND ? — 23 décembre 2026 (Yéman : « rajouter deux rubriques dans
     les questions »). Un lavage coché appelle « Votre dernier lavage » et
     « Des résidus ? » : plus de six semaines, ou des résidus, la page PROPOSE
     le détox WÈWÈ™ d'un toucher. Une reprise cochée appelle « Votre dernière
     reprise » : plus de huit semaines, la reprise coûte la ligne « Repousse de
     plus de 8 semaines » du catalogue (sv-reprise-apres-8-semaines, 10 000 F)
     de plus, quel que soit son modèle. La cliente ne lit JAMAIS « supplément »
     (Yéman, le même jour : « ce n'est pas vendeur ; il faut juste changer le
     prix et mettre quelque chose qui nous permette de reconnaître que c'est
     parce qu'il y a trop de repousses ») : le prix de la reprise monte, avec la
     mention « repousse de plus de 8 semaines » ; c'est le SERVEUR qui pose la
     ligne (demande-submit), jamais la page, et c'est elle que l'équipe
     reconnaît au Trône. Le jour ne se montre qu'une fois
     les questions posées répondues. Règles : shared/depuis-quand-pur. */
  const questionsDuTemps = useMemo(() => questionsAPoser(choisies), [choisies]);
  const leDetox = useMemo(() => detoxAProposer(offerts), [offerts]);
  const detoxPris = !!leDetox && serviceIds.includes(leDetox.id);
  const conseilleLeDetox = questionsDuTemps.lavage && detoxConseille(depuisQuand);
  const majore = majorationDeLaReprise(questionsDuTemps.reprise, depuisQuand);
  /* Le prix du supplément VIENT du catalogue (la fiche est active, le site la lit) ; le repli sans lui. */
  const ficheDuSupplement = agenda?.services.find((s) => s.id === SUPPLEMENT_REPRISE_ID);
  const supplementXof = (ficheDuSupplement ? prixFerme(ficheDuSupplement) : 0) || SUPPLEMENT_REPRISE_XOF;
  const nomDuSupplement = ficheDuSupplement?.name ?? 'Repousse de plus de 8 semaines';
  /** Ce que la repousse ajoute à CETTE ligne : la reprise seule, et seulement si elle est majorée. */
  const enPlus = (s: PrestationPublique): number => (majore && estUneReprise(s) ? supplementXof : 0);
  const laReprise = choisies.find((s) => estUneReprise(s));
  const prixDeLaRepriseMajoree = laReprise && prixFerme(laReprise, ctx) > 0 ? prixDit(laReprise, devise, ctx, supplementXof) : '';
  const leTempsRepondu = depuisQuandRepondu(questionsDuTemps, depuisQuand);
  /* LE GESTE DE L'ADRESSE SE PRÉCOCHE — 3 novembre 2026. Une fois, le
     catalogue arrivé ; sa famille s'ouvre ; un identifiant inconnu, ou hors
     de cette porte, ne fait rien. La consultation cochée d'office reste. */
  const [voulusPoses, setVoulusPoses] = useState(false);
  useEffect(() => {
    if (voulusPoses || !agenda || !preparee) return;
    setVoulusPoses(true);
    if (prepare.gestes.length > 0) return;
    const pris = gestesAPrecocher(voulusDeLAdresse, offerts, PLAFOND_GESTES);
    if (!pris.length) return;
    setServiceIds((prec) => [...new Set([...prec, ...pris])].slice(0, PLAFOND_GESTES));
    setRepondu(true);
    if (ajouts.some((s) => pris.includes(s.id))) setAjoutsOuverts(true);
    const aOuvrir = [...groupes, ...(consultation ? groupesDePrestations(agenda, ajouts, 'entretien') : [])]
      .filter((g) => g.items.some((x) => pris.includes(x.id)));
    if (aOuvrir.length) setPlies((p) => ({ ...(p ?? {}), ...Object.fromEntries(aOuvrir.map((g) => [g.id, true])) }));
  }, [voulusPoses, agenda, preparee, prepare, voulusDeLAdresse, offerts, ajouts, groupes, consultation]);
  /* LE LIEN DU RETOUR RELU — 3 novembre 2026. Le WhatsApp « réservation
     préparée » porte un jeton d'identité ; le serveur le juge et rend ses
     coordonnées, qui remplissent la fiche. Un jeton passé ne casse rien. */
  useEffect(() => {
    if (!prepare.identite) return;
    let vivant = true;
    void (async () => {
      try {
        const supabase = await client();
        if (!supabase) return;
        const { data, error } = await supabase.functions.invoke('demande-submit', { body: { cliente: 'lire', identite: prepare.identite } });
        if (!vivant) return;
        const c = error ? null : coordonneesLues(data);
        if (!c) { setIdentiteLue('passee'); return; }
        if (c.prenom) setPrenom(c.prenom);
        if (c.nom) setNom(c.nom);
        if (c.civilite) setCivilite(c.civilite);
        /* `dial` vide : le numéro vient entier, en +international ; le pays
           du formulaire ne bouge pas (le serveur lit un numéro en +). */
        const lePays = c.dial ? TELEPHONE_MONDE.find((x) => x.dial === c.dial)?.name : undefined;
        if (lePays) setPays(lePays);
        setNumero(c.numero);
        /* SES PRIX CONVENUS, CONNUS AVANT LA CONFIRMATION (4 novembre 2026) :
           la place limitée ne se pose pas, et la page le dit. */
        setIdentiteLue({ appel: appelDuRetour(c), ...(prixConvenusDuRetour(data) ? { prixConvenus: true } : {}) });
      } catch { /* sans réponse, elle tape ses coordonnées, comme avant */ }
    })();
    return () => { vivant = false; };
  }, [prepare.identite]);
  const demanderLeRetour = async () => {
    if (retourEnvoi) return;
    if (numero.replace(/\D/g, '').length < 8) { setRetourDit({ phrase: f.erreurNumero, faute: 'telephone' }); return; }
    setRetourEnvoi(true);
    try {
      const supabase = await client();
      if (!supabase) { setRetourDit(ditLeRetour(null)); return; }
      const { data, error } = await supabase.functions.invoke('demande-submit', { body: { cliente: 'retour', telephone: numero, dial: indicatif } });
      setRetourDit(error ? ditLeRetour({ error: await raisonDuRefus(data, error) }) : ditLeRetour(data as { ok?: unknown; error?: unknown } | null));
    } catch {
      setRetourDit(ditLeRetour(null));
    } finally {
      setRetourEnvoi(false);
    }
  };
  /* Les familles des gestes qu'une consultation peut accueillir, dans
     l'ordre du soin ; elles se plient comme les autres (`plies`). */
  const groupesDesAjouts = useMemo(
    () => (agenda && ajouts.length > 0 ? ordonneParLeSoin(groupesDePrestations(agenda, ajouts, 'entretien')) : []),
    [agenda, ajouts],
  );
  const ajoutsPris = ajouts.some((s) => serviceIds.includes(s.id));

  /* LES TOTAUX, CUMULÉS (Yéman, au sélecteur : « la durée et le prix
     cumulés »). La durée est la SOMME VRAIE, celle du catalogue ; le
     calendrier, lui, applique le plancher d'une heure du serveur. Le prix
     ne compte que les prix fermes, et dès qu'un geste n'en a pas, le total
     se dit « à partir de » : on ne promet jamais un chiffre qui bougerait. */
  const dureeTotale = choisies.reduce((t, s) => t + Number(dureeAuCalibre(s, contexteDeDuree) ?? 0), 0);

  /* CE QUE LE CODE RETIRE, LIGNE À LIGNE — 24 septembre 2026. Jamais un
     total opaque : une cliente doit voir LAQUELLE de ses prestations a
     bougé, sinon la surprise l'attend au comptoir. Le calcul vit dans
     `offres-pur`, éprouvé par son harnais ; ici on ne fait que l'afficher. */
  /* LE JOUR CHOISI JUGE UNE OFFRE DU JOUR DE LA VENUE — 2 novembre 2026 (le
     mercredi de la Maison) : MERCREDI15 ne court que pour une venue un
     mercredi. Sans jour choisi (`null`), elle ne court pas encore. Les autres
     offres l'ignorent et se jugent sur aujourd'hui, comme avant.
     L'HEURE CHOISIE AUSSI — 18 décembre 2026 (« le mercredi et le samedi de
     16h à 18h », Yéman) : un code borné en heures ne court que pour une
     heure de sa plage ; sans heure choisie, pas encore. Les offres sans
     plage ne la lisent pas. */
  const offreDuCodeTape = useMemo(() => offreDuCode(offres, code, new Date(), jour || null, heure?.heure ?? null), [offres, code, jour, heure]);
  /* LA PLACE LIMITÉE NE SE TAPE PAS — 4 novembre 2026. Son code, tapé ou venu
     d'un ancien lien, n'est pas un code d'offre : il ouvrirait la remise un
     samedi ou sur un jour plein. La remise se pose d'elle-même avec la place
     (`offreDuJour`, plus bas), et la page le dit. */
  const codeDesPlaces = estUnCodeDesPlaces(offres, code);
  const offreDuMoment = codeDesPlaces ? null : offreDuCodeTape;
  const offrePassee = useMemo(
    () => (offreDuMoment || codeDesPlaces ? null : offreDuCodePassee(offres, code, new Date(), jour || null, heure?.heure ?? null)),
    [offres, code, offreDuMoment, codeDesPlaces, jour, heure],
  );
  /* LA REMISE DE BIENVENUE D'UNE MARRAINE se calcule exactement comme celle
     d'une offre : mêmes lignes, même barre sur le prix (7 octobre 2026). */
  const etatDuCode = useInvitation(offreDuMoment ? '' : code);
  const invitation = invitationDe(etatDuCode);
  const offreDeBienvenue = useMemo<OffreCodee | null>(
    () => (invitation?.remise ? { active: true, discountPct: invitation.remise.pct, serviceIds: invitation.remise.serviceIds } : null),
    [invitation],
  );
  /* LE MERCREDI DE LA MAISON SE POSE DE LUI-MÊME — 2 novembre 2026. Une venue
     un mercredi, dans sa saison, sur un geste qu'il couvre : −15 % sans rien
     taper, et le code part avec la demande (le serveur le revérifie sur la
     date). Il ne s'ajoute à aucun autre code : un code d'offre qui court, ou
     celui d'une marraine, l'écarte. Un code mal tapé, qui n'ouvre rien, ne
     le lui fait pas perdre. */
  const unAutreCode = !!offreDuMoment || FORME_DU_CODE.test(codeNormalise(code));
  /* LES PLACES LIMITÉES — 4 novembre 2026. La règle est celle d'hier
     (`offreDuJourDeLaVenue`), chaque offre à places recevant les places de
     SON jour lues de la base : rien le samedi, rien un jour à zéro, rien
     au-delà de l'horizon, et jamais sur un jour qu'on n'a pas compté. Une
     seule remise : ses prix convenus connus (son lien de retour) l'écartent,
     comme le tarif de la Maison qu'elle choisit après qu'une place est
     partie. */
  const prixConvenusConnus = !!identiteLue && identiteLue !== 'passee' && !!identiteLue.prixConvenus;
  /* L'HEURE DE LA VENUE — 18 décembre 2026 (« le mercredi et le samedi de
     16h à 18h », Yéman) : `h`, l'heure où le rendez-vous commence. Une offre
     bornée en heures ne vaut que dans sa plage, et une heure absente ou
     inconnue (`null`) ne la prend pas. Les autres offres ne la lisent pas. */
  const venueDuJour = (iso: string | null | undefined, convenus: boolean, h?: string | null) => ({
    branchId: agenda?.branchId, dateIso: iso, serviceIds, dejaUnCode: unAutreCode,
    ...(convenus ? { prixConvenus: true } : {}), ...(tarifDeLaMaison ? { ecartee: true } : {}),
    ...(h !== undefined ? { heure: h } : {}),
  });
  /* LE PRIX SE JUGE À L'HEURE CHOISIE (18 décembre 2026) : 16 h un mercredi
     prend la remise, 10 h le même mercredi garde le plein tarif. Le serveur
     juge la même heure (`laPlaceCandidate`, `heure: time`). */
  const offreDuJour = useMemo(
    () => offreDuJourDuSite(offres, remisesParJour, venueDuJour(jour || null, prixConvenusConnus, heure?.heure ?? null)),
    [offres, remisesParJour, agenda?.branchId, jour, heure, serviceIds, unAutreCode, prixConvenusConnus, tarifDeLaMaison],
  );
  /* Ce que la place aurait donné sans ses prix convenus : pour le dire. */
  const offreSansSesTarifs = useMemo(
    () => (prixConvenusConnus ? offreDuJourDuSite(offres, remisesParJour, venueDuJour(jour || null, false, heure?.heure ?? null)) : null),
    [prixConvenusConnus, offres, remisesParJour, agenda?.branchId, jour, heure, serviceIds, unAutreCode, tarifDeLaMaison],
  );
  const sesTarifsConvenus = !!offreSansSesTarifs && estAPlaces(offreSansSesTarifs);
  /** Les places qui restent le jour choisi, pour l'offre à places qui s'y pose. */
  const placesDuChoix = offreDuJour && estAPlaces(offreDuJour) ? placesConnuesDe(remisesParJour, offreDuJour.id, jour) : null;
  /* Un jour changé, d'autres gestes : la place partie et le tarif choisi s'effacent.
     UNE AUTRE HEURE AUSSI (18 décembre 2026) : une remise bornée de 16 h à
     18 h se juge à l'heure ; « la dernière place vient de partir » et son
     bouton ne restent pas sous 10 h, où la remise ne valait pas. */
  useEffect(() => { setPlacePartie(null); setTarifDeLaMaison(false); }, [jour, heure?.heure, serviceIds]);
  const offreAppliquee = offreDuMoment ?? offreDeBienvenue ?? offreDuJour;
  /** L'offre à places posée sur cette venue : ses lignes disent « place limitée ». */
  const offreDesPlaces = offreAppliquee && estAPlaces(offreAppliquee) ? offreAppliquee : null;
  /* LE RITUEL SÓWÀ™ NE PREND AUCUNE REMISE (4 novembre 2026) : sa ligne garde
     son prix sous tout code et toute place. */
  /* LE SUPPLÉMENT DE LA REPRISE EST UNE LIGNE DE PLUS (23 décembre 2026) : le
     total et le prix confirmé le comptent, au prix du catalogue ; aucune offre
     ne le nomme, il garde son prix sous tout code. */
  const lignesAPrix = useMemo(
    () => [
      ...choisies.map((s) => ({ id: s.id, prixXof: prixFerme(s, ctx), ferme: prixFerme(s, ctx) > 0 && !gesteSansRemise(s) })),
      ...(majore ? [{ id: SUPPLEMENT_REPRISE_ID, prixXof: supplementXof, ferme: true }] : []),
    ],
    [choisies, ctx, majore, supplementXof],
  );
  const lignes = useMemo(
    () => lignesDuCode(lignesAPrix, offreAppliquee),
    /* `ctx` AUSSI (10 octobre 2026) : une formule choisie, puis un calibre,
       et le total restait au prix de la carte alors que chaque ligne disait
       déjà le prix du calibre. `lignesAPrix` le porte. */
    [lignesAPrix, offreAppliquee],
  );
  const compte = useMemo(() => ceQueLeCodeRetire(lignes), [lignes]);
  const netDe = (id: string): number => lignes.find((l) => l.id === id)?.net ?? 0;
  const remisee = (id: string): boolean => !!lignes.find((l) => l.id === id)?.remisee;

  /* LE NET D'UN CODE MONTE AU MILLIER — 2 novembre 2026. La règle du 23
     octobre 2026 (« pas de monnaie ») valait au Trône (`leTicket`,
     `arrondiDuCodeAuRdv`) : le rendez-vous posé par le site s'y lisait déjà à
     9 000 F quand cette page disait 8 500 F. Elle le dit désormais elle
     aussi, et le code retire d'autant moins. */
  const arrondi = arrondiDuNet(compte.net, compte.retire);
  const retireNet = Math.max(0, compte.retire - arrondi);
  const prixTotal = compte.net + arrondi;
  /* LE CALIBRE ANNONCÉ NE FAIT PAS UN PRIX FERME — 17 novembre 2026. Elle
     DIT son nombre de locks ; la Maison le compte au fauteuil. Dès qu'un
     geste choisi change de prix avec le calibre, le total se dit « à partir
     de », confirmé au fauteuil : jamais un prix promis sur une déclaration. */
  const prixAuCalibre = !!bandeChoisie && !!ctx && choisies.some((s) => prixSelonLeCalibre(s, ctx) !== prixSelonLeCalibre(s, {}));
  const prixFlou = prixAuCalibre || choisies.some((s) => !prixFerme(s, ctx) || s.priceMode === 'variable');
  const plein = serviceIds.length >= PLAFOND_GESTES;

  /* Les jours qui ont au moins une heure libre pour TOUS les gestes cochés,
     sur tout l'horizon (6 novembre 2026 : ce mois et les trois suivants). */
  const joursDuSite = useMemo(() => {
    if (!agenda || serviceIds.length === 0 || occupesEtat !== 'frais') return [];
    /* À la minute qui bat : aujourd'hui sans ses heures commencées, et aucun
       jour déjà passé (une page restée ouverte après minuit). */
    const maintenant = new Date(minute * 60_000);
    const aujourdhui = jourDeCotonou(maintenant.getTime());
    return horizon.jours
      .filter((iso) => iso >= aujourdhui)
      .map((iso) => ({ iso, heures: heuresLibres({ agenda: agendaAuCalibre ?? agenda, dateIso: iso, serviceIds, occupes, places: placesParJour, maintenant, lourde: teteLourde(lockCountAnnonce) }) }))
      .filter((j) => j.heures.length > 0);
  }, [agenda, agendaAuCalibre, serviceIds, occupes, placesParJour, occupesEtat, minute, lockCountAnnonce]);
  /* LE RETOUR AU PAYS (26 novembre 2026) : sur /retour-au-pays/, seuls les jours de son séjour. */
  const jours = useMemo(() => joursDuSite.filter((j) => dansLeSejour(sejourDuRetour, j.iso)), [joursDuSite, sejourDuRetour]);

  const heuresDuJour = jours.find((j) => j.iso === jour)?.heures ?? [];
  /* LA REMISE D'UNE PLACE, OU D'UN JOUR — 18 décembre 2026. Avec une heure,
     celle de cette place précise (les six prochaines places, les heures du
     jour). Sans heure, celle du jour, lue sur SES heures libres : la grille
     garde son cuivre un mercredi qui a encore 16 h ou 17 h de libre, et le
     perd quand sa plage est prise. Une offre sans plage ne lit pas l'heure :
     elle se lit comme avant. */
  const remiseDuJourDe = (iso: string | null | undefined, h?: string) => (h !== undefined
    ? offreDuJourDuSite(offres, remisesParJour, venueDuJour(iso, prixConvenusConnus, h))
    : offreDuJourSurSesHeures(offres, remisesParJour, venueDuJour(iso, prixConvenusConnus), (jours.find((j) => j.iso === iso)?.heures ?? []).map((x) => x.heure)));
  /** L'offre du jour choisi, sur ses heures : sa légende et ses heures marquées. */
  const offreDuJourEntier = jour ? remiseDuJourDe(jour) : null;
  const placesDuJourEntier = offreDuJourEntier && estAPlaces(offreDuJourEntier) ? placesConnuesDe(remisesParJour, offreDuJourEntier.id, jour) : null;
  /** Ses heures se marquent une à une quand la remise du jour est bornée en heures. */
  const marqueLesHeures = !!offreDuJourEntier && porteSurLHeureDeLaVenue(offreDuJourEntier);
  /** L'heure choisie tombe hors de la plage d'un jour à remise : la page le dit en trois mots. */
  const horsDeLaPlage = !!heure && !!offreDuJourEntier && marqueLesHeures && !lHeureTombeBien(offreDuJourEntier, heure.heure);
  /* L'HEURE CHOISIE QUI VIENT DE COMMENCER (12 novembre 2026) : elle quitte
     la réservation en cours, et la page le dit, plutôt que de la laisser
     partir vers un refus du serveur. */
  useEffect(() => {
    if (!heure || jour !== jourDeCotonou(minute * 60_000)) return;
    const [h, m] = heure.heure.split(':').map(Number);
    if (h * 60 + m > minutesDeCotonou(minute * 60_000)) return;
    setHeure(null);
    setErreur('Cette heure vient de commencer. Choisissez-en une autre, la liste est à jour.');
  }, [minute, jour, heure]);
  /* LES SIX PROCHAINES PLACES, tous jours confondus : la cliente pressée
     touche la première ; le mois entier se voit dessous, en grille. */
  const places = useMemo(() => prochainesPlaces(jours, 6), [jours]);
  /* Le nombre d'heures libres de chaque jour : la grille en tire ses états. */
  const heuresParJour = useMemo(() => new Map(jours.map((j) => [j.iso, j.heures.length])), [jours]);
  /* LE MOIS SUIT LE JOUR CHOISI (une place touchée, une phrase lue) ; des
     gestes changés rendent la main à la première place libre. */
  useEffect(() => { if (jour) { setMoisVu(jour.slice(0, 7)); setSensDuMois(0); } }, [jour]);
  useEffect(() => { setMoisVu(null); setSensDuMois(0); }, [serviceIds]);

  /* LA PHRASE LUE : ses gestes se posent tout de suite ; le jour et l'heure
     attendent que les heures libres de CES gestes soient calculées (mêmes
     fauteuils, mêmes murs que le reste du site), puis se posent s'ils sont
     libres, sinon le dit. */
  const [voulu, setVoulu] = useState<{ jour: string | null; heure: string | null } | null>(null);
  const [lu, setLuDeLaPhrase] = useState<{ texte: string; doutes: { mot: string; ids: string[] }[] } | null>(null);
  const lisLaPhrase = (phrase: string) => {
    /* « Demain à 10 h » se lit à Cotonou, pas sur le téléphone (26 novembre 2026). */
    const aCotonou = momentDuSalon();
    /* Sa dernière venue, gardée sur ce téléphone, lève un doute (« retwist »). */
    const lecture = departage(litLaPhrase(phrase, {
      aujourdhui: aCotonou.jour,
      minutes: aCotonou.minutes,
      prestations: prestations.map((p) => ({ id: p.id, name: p.name })),
    }), moi?.serviceIds ?? []);
    if (lecture.vide) { setLuDeLaPhrase({ texte: 'Nous n’avons pas compris. Essayez par exemple : « retwist mercredi à 10 h ».', doutes: [] }); return; }
    const ids = lecture.prestations.slice(0, PLAFOND_GESTES);
    if (ids.length) {
      setServiceIds(ids);
      setRepondu(true);
      if (!calibreId) setCalibreId('inconnu');
    }
    setJour('');
    setHeure(null);
    setErreur(null);
    const noms = ids.map((id) => nomEnFrancaisWa(prestations.find((p) => p.id === id)?.name ?? '').francais).filter(Boolean);
    const moment = [lecture.jour ? jourDit(lecture.jour) : null, lecture.heure ? `à ${lecture.heure.replace(':', ' h ').replace(' h 00', ' h')}` : null].filter(Boolean).join(' ');
    const compris = [noms.join(', '), moment].filter(Boolean).join(', ');
    setLuDeLaPhrase({
      texte: compris ? `Compris : ${compris}.` : 'Quel geste souhaitez-vous ?',
      doutes: lecture.doutes,
    });
    /* Le moment dit attend aussi le geste choisi dans un doute. */
    setVoulu((ids.length || lecture.doutes.length) && (lecture.jour || lecture.heure) ? { jour: lecture.jour, heure: lecture.heure } : null);
  };
  useEffect(() => {
    if (!voulu || serviceIds.length === 0 || occupesEtat !== 'frais') return;
    setVoulu(null);
    const leJour = voulu.jour ?? (voulu.heure ? jours.find((x) => x.heures.some((h) => h.heure === voulu.heure))?.iso : undefined) ?? jours[0]?.iso ?? null;
    const j = leJour ? jours.find((x) => x.iso === leJour) : undefined;
    if (!j) {
      setLuDeLaPhrase((l) => l && { ...l, texte: `${l.texte} ${voulu.jour ? `Le ${jourDit(voulu.jour)} n’a pas de place pour ce geste` : 'Pas de place ce jour-là'} : voici les prochaines.` });
      return;
    }
    setJour(j.iso);
    const h = voulu.heure ? j.heures.find((x) => x.heure === voulu.heure) : undefined;
    if (h) setHeure(h);
    else if (voulu.heure) setLuDeLaPhrase((l) => l && { ...l, texte: `${l.texte} Cette heure n’est pas libre ce jour-là : choisissez-en une autre.` });
  }, [voulu, jours, serviceIds.length, occupesEtat]);
  const ajouteDuDoute = (id: string) => {
    setServiceIds((prec) => (prec.includes(id) || prec.length >= PLAFOND_GESTES ? prec : [...prec, id]));
    setRepondu(true);
    if (!calibreId) setCalibreId('inconnu');
    setLuDeLaPhrase((l) => l && { ...l, doutes: l.doutes.filter((x) => !x.ids.includes(id)) });
  };
  /* La place touchée, le formulaire vient à elle : pas de défilement à
     chercher sur un téléphone. */
  useEffect(() => {
    if (!heure) return;
    try { document.getElementById('res-place')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch { /* sans défilement */ }
  }, [heure]);

  /* LES FORMULES RAPIDES : celles que la Maison a vues le plus souvent
     (useFormulesRapides, au Trône), gardées si tous leurs gestes se
     réservent par cette porte. Quatre au plus, en grandes cartes. */
  const formules = useMemo(() => (agenda?.formules ?? [])
    .map((f) => f.serviceIds.map((id) => prestations.find((x) => x.id === id)).filter(Boolean) as PrestationPublique[])
    .filter((gs, i) => gs.length > 0 && gs.length === (agenda?.formules ?? [])[i].serviceIds.length)
    .slice(0, 4), [agenda, prestations]);
  const choisirLaFormule = (gs: PrestationPublique[]) => {
    mesure('parcours_choisi', { parcours: besoin, chemin: 'formule' });
    setServiceIds(gs.map((g) => g.id));
    setRepondu(true);
    if (!calibreId) setCalibreId('inconnu');
    setJour('');
    setHeure(null);
  };
  const prendreLaPlace = (iso: string, h: { heure: string; maitre: string }) => {
    setErreur(null);
    setJour(iso);
    setHeure(h);
    /* La grille revient sur le mois de la place, même si le jour ne change pas. */
    setMoisVu(iso.slice(0, 7));
    setSensDuMois(0);
  };
  const autreChose = () => {
    setRetour(false);
    setServiceIds([]);
    setRepondu(false);
    setRang(0);
    setJour('');
    setHeure(null);
  };
  /* AJOUTER UN GESTE À UNE FORMULE — 1er novembre 2026. « Sur certains
     boutons on ne peut pas sélectionner plusieurs services » (Yéman) : une
     formule touchée, ou sa dernière venue refaite, ne laissait que
     « modifier », qui effaçait tout. Ici les gestes déjà pris RESTENT cochés
     et la composition s'ouvre famille par famille : elle ajoute un soin, une
     couleur, et la Maison additionne. */
  const ajouterUnGeste = () => {
    setRetour(false);
    setLaCouleur(false);
    setComposer(true);
    setRepondu(false);
    setRang(0);
    setJour('');
    setHeure(null);
  };
  /* « CE N'EST PAS MOI » ROUVRE LA PORTE — 11 octobre 2026 : une autre
     personne sur le même téléphone ne sortait de l'entretien qu'en retapant
     l'adresse. */
  const pasMoi = () => {
    oublieLaCliente();
    setMoi(null);
    setPrenom('');
    setNom('');
    setCivilite('');
    setNumero('');
    autreChose();
    surLaPorte?.();
  };
  const wa = lienWhatsApp(whatsapp, COMMUN.messages[besoin] ?? COMMUN.messages.inconnu);

  const basculerLaFamille = (id: string) => setPlies({ ...ouvert, [id]: !ouvert[id] });

  const basculerLeGeste = (id: string) => {
    setServiceIds((prec) => {
      if (prec.includes(id)) return prec.filter((x) => x !== id);
      /* Le septième ne rentre pas : `demande-submit` le retirerait sans un
         mot, autant le dire ici. */
      if (prec.length >= PLAFOND_GESTES) return prec;
      if (prec.length === 0) mesure('parcours_choisi', { parcours: besoin });
      return [...prec, id];
    });
    /* La durée change, donc les heures libres changent : ce qui était choisi
       ne vaut plus. */
    setJour('');
    setHeure(null);
  };

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    if (envoi || !heure || !jour || serviceIds.length === 0) return;
    if (!civilite) {
      setErreur(f.erreurCivilite);
      setCiviliteManque(true);
      try { (document.querySelector('#res-civilite + .calibres__choix button') as HTMLButtonElement | null)?.focus(); } catch { /* sans focus */ }
      return;
    }
    if (numero.replace(/\D/g, '').length < 8) {
      setErreur(f.erreurNumero);
      setNumeroInvalide(true);
      try { document.getElementById('res-numero')?.focus(); } catch { /* sans focus */ }
      return;
    }
    setNumeroInvalide(false);
    setErreur(null);
    setEnvoi(true);
    try {
      const supabase = await client();
      if (!supabase) { setErreur('La réservation n’est pas reliée pour l’instant. Écrivez-nous sur WhatsApp.'); return; }
      const { data, error } = await supabase.functions.invoke('demande-submit', {
        body: {
          genre: 'rdv',
          data: {
            prenom, civilite, telephone: numero, besoin, mot,
            /* LE NOM VOYAGE À PART (15 octobre 2026) : le prénom reste seul
               dans `prenom`, celui des messages (« Bonjour Madame A. »). */
            ...(nom.trim() ? { nom: nom.trim() } : {}),
            /* LE CODE VOYAGE, LE POURCENTAGE NON : c'est au serveur de
               résoudre le code contre les offres de la Maison. Un
               navigateur à qui l'on demanderait sa propre remise
               répondrait 90 le jour où quelqu'un s'en amuserait.
               LE CODE D'UNE MARRAINE VOYAGE AUSSI — 9 octobre 2026. Depuis
               le 24 septembre, seul le code d'une offre partait : celui d'une
               marraine (PRENOM-XXX) n'arrivait jamais au serveur, qui ne
               pouvait ni l'honorer ni prévenir la marraine. Un code de cette
               forme part donc toujours ; le serveur seul sait s'il est celui
               d'une Graine, et un code éteint s'y dit « inconnu », sans
               jamais refuser la place.
               DANS UN CHAMP À LUI, `codeAmie` (9 octobre 2026, au soir) :
               l'ANCIENNE fonction ne lit que `code`, et elle honorerait
               encore les anciens codes. Si cette page partait avant la
               fonction neuve (une publication des six sites un autre soir),
               le code d'une amie n'y ferait donc rien ; la neuve lit les deux. */
            ...(offreDuMoment ? { code: codeNormalise(code) }
              : FORME_DU_CODE.test(codeNormalise(code)) ? { codeAmie: codeNormalise(code) }
                /* L'offre du jour de la venue voyage par son code : le serveur
                   la revérifie sur la date du rendez-vous. Celui d'une offre à
                   places (4 novembre 2026) dit seulement « la page montrait la
                   remise de ce jour » : le serveur recompte la place lui-même,
                   et si elle vient de partir, il ne pose rien et le dit. */
                : offreDuJour?.code ? { code: codeNormalise(offreDuJour.code) } : {}),
            /* LE TARIF DE LA MAISON, CHOISI après qu'une place est partie : sans
               remise, sans refus. */
            ...(tarifDeLaMaison ? { tarifDeLaMaison: true } : {}),
            serviceIds, date: jour, time: heure.heure, master: heure.maitre,
            ...(bandeChoisie ? { lockCount: lockCountAnnonce, calibre: bandeChoisie.name } : {}),
            /* DEPUIS QUAND ? (23 décembre 2026) : ses réponses, celles des
               questions posées seulement. Le serveur pose le supplément
               lui-même ; la page ne l'envoie jamais dans `serviceIds`. */
            ...(questionsDuTemps.lavage || questionsDuTemps.reprise ? {
              depuisQuand: {
                ...(questionsDuTemps.lavage ? { lavage: depuisQuand.lavage, residus: depuisQuand.residus } : {}),
                ...(questionsDuTemps.reprise ? { reprise: depuisQuand.reprise } : {}),
              },
            } : {}),
            /* L'INDICATIF ET POUR QUI voyagent (11 octobre 2026) : le serveur
               lit `dial` depuis le 9 octobre, la page ne l'envoyait pas, et un
               numéro français devenait un numéro béninois. */
            dial: indicatif, pourQui,
            /* La porte du retour au pays (26 novembre 2026) : l'acompte de la saison, la note au Trône. */
            ...(estLaPageDuRetour() ? { parcours: PARCOURS_DU_RETOUR } : {}),
            ...(cleDuDepot.current ? { cle: cleDuDepot.current } : {}),
            /* L'OFFRE ET SA PAGE D'ORIGINE (1er décembre 2026) : le Trône range
               la demande dans l'une des six offres, et sait de quelle page elle vient. */
            ...(cleOffre ? { offre: cleOffre } : {}),
            ...(familleOuverte ? { famille: familleOuverte } : {}),
            ...(venueDe() ? { pageDOrigine: venueDe() } : {}),
            page: location.pathname, campagne: campagne() || undefined, consentement: true,
          },
        },
      });
      const r = (data ?? {}) as {
        ok?: boolean; error?: string;
        code?: string; codeApplique?: boolean;
        codeRaison?: 'inconnu' | 'sans-effet' | 'deja-utilise' | 'cadeau'
          | 'parrainage' | 'parrainage-soi-meme' | 'parrainage-deja-cliente' | 'parrainage-deja-utilise';
        marraine?: string; cadeau?: string; confirme?: boolean; accuse?: string;
        /* 3 novembre 2026 : la référence (une ancienne fonction ne la rend
           pas, elle se recalcule d'après `apptId`). */
        apptId?: string; reference?: string;
        /* 17 novembre 2026 : l'état de la place (« en-attente » : tenue deux
           heures, à confirmer sur WhatsApp), son échéance, son acompte ; et
           `deja` quand la demande était déjà enregistrée. */
        etat?: string; attenduJusquAu?: string; acompteXof?: number; deja?: boolean;
        /* 4 novembre 2026 : la place limitée posée (et son offre), ou la
           remise qu'elle a déjà et qui l'a écartée. */
        placeLimitee?: boolean; offreId?: string; uneSeuleRemise?: string;
      };
      if (error || !r.ok) {
        /* La raison est dans le corps de la réponse refusée, pas dans `data`
           (voir refus-du-serveur.ts, 10 octobre 2026). */
        const code = await raisonDuRefus(data, error);
        if (code === 'places_limitees') {
          /* LA DERNIÈRE PLACE EST PARTIE — 4 novembre 2026. Rien n'est posé ;
             l'heure reste libre. La page le dit, relit les places, et la
             cliente confirme au tarif de la Maison si elle le veut. */
          setPlacePartie(offreDuJour ?? { discountPct: 0 });
          if (agenda) {
            const suite = [horizon.du, horizon.au];
            setRemisesParJour(await placesDeLaRemise(agenda.branchId, suite[0], suite[suite.length - 1]));
          }
          return;
        }
        if (code.includes('creneau')) {
          setErreur(code === 'creneau_pris' || code === 'creneau_plafond'
            ? 'Cette heure vient d’être prise. Choisissez-en une autre, la liste est à jour.'
            : 'Ce moment ne se réserve plus en ligne. Choisissez-en un autre, la liste est à jour.');
          const suite = [horizon.du, horizon.au];
          /* Les places du jour se relisent avec les murs (2 novembre 2026) :
             un planning changé entre-temps ne repropose pas une seconde place
             que le serveur vient de refuser. */
          if (agenda) {
            const [murs, lues, remises] = await Promise.all([
              creneauxOccupes(agenda.branchId, suite[0], suite[suite.length - 1]),
              placesEnLigne(agenda.branchId, suite[0], suite[suite.length - 1]),
              placesDeLaRemise(agenda.branchId, suite[0], suite[suite.length - 1]),
            ]);
            setOccupes(murs);
            setPlacesParJour(lues);
            setRemisesParJour(remises);
          }
          setHeure(null);
        } else if (code.includes('rate')) {
          setErreur('Beaucoup de demandes d’un coup : réessayez dans quelques minutes, ou écrivez-nous sur WhatsApp.');
        } else if (code.includes('retiree')) {
          setErreur('Un des gestes choisis ne se réserve plus en ligne. Retirez-le, ou écrivez-nous sur WhatsApp.');
        } else if (code.includes('telephone')) {
          setErreur(f.erreurNumero);
          setNumeroInvalide(true);
        } else {
          setErreur('L’envoi n’a pas abouti. Écrivez-nous sur WhatsApp, nous vous répondons.');
        }
        return;
      }
      /* LE PRIX DE LA CONFIRMATION EST CELUI QUE LE SERVEUR A POSÉ — 4 novembre
         2026 (les places limitées). La place limitée : le serveur seul la tient,
         celle qu'il a posée compte, celle qu'il n'a pas posée ne compte pas ;
         une remise qu'elle a déjà (prix convenus, abonnement, famille) fait un
         prix que la page ne connaît pas, et la confirmation dit laquelle. */
      const offreDuServeur = r.placeLimitee
        ? (offres.find((o) => o.id === r.offreId) ?? (offreDuJour && estAPlaces(offreDuJour) ? offreDuJour : null))
        : null;
      const offreConfirmee = offreDuMoment ?? offreDeBienvenue ?? (offreDuJour && !estAPlaces(offreDuJour) ? offreDuJour : offreDuServeur);
      const duServeur = ceQueLeCodeRetire(lignesDuCode(lignesAPrix, offreConfirmee));
      const prixConfirme = duServeur.net + arrondiDuNet(duServeur.net, duServeur.retire);
      const uneSeuleRemise = phraseDUneSeuleRemise(r.uneSeuleRemise);
      setRecu({
        date: jour, heure: heure.heure, gestes: [...choisies.map((s) => s.name), ...(majore ? [nomDuSupplement] : [])],
        code: r.code, codeApplique: r.codeApplique, codeRaison: r.codeRaison,
        marraine: r.marraine, cadeau: r.cadeau, confirme: r.confirme === true,
        accuse: typeof r.accuse === 'string' ? r.accuse : undefined,
        resume: [dit(dureeTotale), !uneSeuleRemise && prixConfirme > 0 ? `${prixFlou ? 'à partir de ' : ''}${fmtMoney(prixConfirme, devise)}, ${prixAuCalibre ? 'confirmé au fauteuil' : 'à régler à la Maison'}` : ''].filter(Boolean).join(' · '),
        ...(r.placeLimitee ? { placeLimitee: phraseDeLaPlaceTenue(offreDuServeur) } : {}),
        ...(uneSeuleRemise ? { uneSeuleRemise } : {}),
        dureeMin: dureeTotale,
        ...(r.confirme === true || r.etat === 'en-attente' ? { reference: referenceDeLaReponse(r) || undefined } : {}),
        ...(typeof r.apptId === 'string' && r.apptId ? { apptId: r.apptId } : {}),
        ...(r.etat === 'en-attente' ? {
          etat: 'en-attente' as const, jusqua: heureDeCotonouDite(r.attenduJusquAu) || undefined,
          ...(Number(r.acompteXof) > 0 ? { acompteXof: Math.round(Number(r.acompteXof)) } : {}),
        } : r.confirme === true ? { etat: 'confirme' as const } : {}),
        ...(r.deja === true ? { deja: true } : {}),
      });
      /* Le téléphone la retient pour la prochaine fois : prénom, numéro,
         gestes, calibre. Jamais le maître, jamais le code. */
      retiensLaCliente({ prenom, ...(nom.trim() ? { nom } : {}), ...(civilite ? { civilite } : {}), numero, serviceIds, calibreId, besoin });
      /* Le diagnostic a fait son travail : il ne suit plus. */
      oublieLeDiagnostic();
      mesure('reservation_demandee', { parcours: besoin, genre: 'rdv', chemin: retour ? 'retour' : composer ? 'composer' : 'formule' });
    } catch {
      setErreur('L’envoi n’a pas abouti. Écrivez-nous sur WhatsApp, nous vous répondons.');
    } finally {
      setEnvoi(false);
    }
  };

  /* ── Reçue ───────────────────────────────────────────────────────── */
  if (recu) {
    /* EN ATTENTE DE SON OUI (17 novembre 2026) : la place est tenue, elle se
       confirme sur WhatsApp. Le mot prêt commence par « Je confirme » et porte
       sa référence : la Maison le reconnaît, écrit comme touché. */
    const enAttente = recu.etat === 'en-attente';
    const jeConfirme = `Je confirme mon rendez-vous du ${jourDit(recu.date)} à ${heureDite(recu.heure)}${recu.reference ? ` (réf. ${recu.reference})` : ''}.`;
    return (
      <div className="merci">
        {/* LA DERNIÈRE ÉTAPE SE VOIT (1er décembre 2026) : trois faites, et la
            confirmation en cours tant que la place attend son oui. */}
        <ol className="pas-reservation" aria-label="Les étapes de la réservation">
          {ETAPES_DE_LA_RESERVATION.map((e, i) => (
            <li key={e} className={i < 3 || (recu.confirme && !enAttente) ? 'fait' : 'ici'} aria-current={i === 3 ? 'step' : undefined}><span>{e}</span></li>
          ))}
        </ol>
        {/* C'EST RÉSERVÉ — 29 septembre 2026 : la place revérifiée libre
            par le serveur est tenue, la confirmation part sur WhatsApp dans
            la seconde. Si le serveur n'a pas pu poser le rendez-vous, la
            demande vit quand même et la Maison rappelle : on le dit. */}
        <p className="sur">{enAttente ? 'Place tenue' : recu.confirme ? 'Réservé' : recu.deja ? 'Déjà enregistrée' : 'Demande reçue'}</p>
        <h2>{enAttente ? 'Répondez «\u00a0Je confirme\u00a0» sur WhatsApp.'
          : recu.confirme ? `C’est réservé${prenomDevine(prenom) ? `, ${prenomDevine(prenom)}` : ''}.`
            : recu.deja ? 'Cette demande est déjà enregistrée.' : 'Votre place est demandée.'}</h2>
        <p className="merci__place">{jourDit(recu.date)}, à {recu.heure}.</p>
        {recu.resume && <p className="merci__resume">{recu.resume}</p>}
        {/* CE QU'ELLE A RÉSERVÉ, D'UN REGARD (1er décembre 2026) : l'offre, la
            prestation, la date, l'heure et le lieu. Les consignes suivent,
            sous « Avant de venir ». */}
        <dl className="merci__recap">
          {offreDite && besoin !== 'inconnu' && <div><dt>Offre</dt><dd>{offreDite}</dd></div>}
          {recu.gestes.length > 0 && (
            <div><dt>Prestation</dt><dd>{recu.gestes.map((n) => <span key={n} style={{ display: 'block' }}>{nomEnFrancaisWa(n).francais}{nomEnFrancaisWa(n).fon && <small>{nomEnFrancaisWa(n).fon}</small>}</span>)}</dd></div>
          )}
          <div><dt>Date</dt><dd>{jourDit(recu.date)}</dd></div>
          <div><dt>Heure</dt><dd>{heureDite(recu.heure)}{aLEtranger() ? ', heure de Cotonou' : ''}</dd></div>
          <div><dt>Lieu</dt><dd>{COMMUN.nom}<small>{COMMUN.editeur.adresseComplete}</small></dd></div>
        </dl>
        {/* LA RÉFÉRENCE, AVANT WHATSAPP — 3 novembre 2026 : « On-screen
            confirmation with reference number before the WhatsApp message »
            (Yéman). La même que dans la confirmation WhatsApp et au Trône. */}
        {(recu.confirme || enAttente) && recu.reference && (
          <p className="merci__reference">
            <span>Votre référence</span>
            <b>{recu.reference}</b>
            <small>À garder pour tout échange avec la Maison.</small>
          </p>
        )}
        {/* CE QUE LE SERVEUR A VRAIMENT FAIT — 11 octobre 2026. « La confirmation
            arrive sur WhatsApp » se lisait même quand l'accusé n'était pas parti
            (sans clés, échec Meta, numéro hors WhatsApp) : la page lit `accuse`
            et ne promet que ce qui est fait. */}
        {enAttente ? (
          recu.accuse === 'envoyé'
            ? <p className="merci__etat est-tenue"><b>La Maison vient de vous écrire sur WhatsApp</b>, au {indicatif} {numeroMasque(numero)}. Touchez « Je confirme »{recu.jusqua ? ` avant ${recu.jusqua}` : ' dans les deux heures'} : sans réponse, la place se libère.</p>
            : <p className="merci__etat est-tenue"><b>Votre place est tenue{recu.jusqua ? ` jusqu’à ${recu.jusqua}` : ' deux heures'}.</b> Écrivez « Je confirme » à la Maison sur WhatsApp, le bouton est juste dessous : sans réponse, la place se libère.</p>
        ) : recu.confirme ? (
          recu.accuse === 'envoyé'
            ? <p className="merci__etat est-partie"><b>La confirmation est partie sur WhatsApp</b>, au {indicatif} {numeroMasque(numero)}. La Maison choisit qui s’occupe de vous, et vous attend.</p>
            : recu.accuse === 'deja'
              ? <p className="merci__etat"><b>Votre place était déjà tenue</b> : rien n’a changé. La Maison vous attend.</p>
              : <p className="merci__etat est-tenue"><b>Votre place est tenue.</b> La Maison vous écrit sur WhatsApp pendant ses heures d’ouverture. Si rien n’arrive d’ici là, écrivez-lui : le bouton est juste dessous.</p>
        ) : recu.deja ? (
          <p>Votre référence est dans le message WhatsApp de la Maison. Pour une question, écrivez-lui : le bouton est juste dessous.</p>
        ) : (
          <p>La Maison vous confirme sur WhatsApp ou par téléphone, pendant ses heures d’ouverture.</p>
        )}
        {enAttente && recu.acompteXof ? (
          <p className="legende">Un acompte de {fmtMoney(recu.acompteXof, devise)} confirme ce rendez-vous : le lien pour le régler arrive avec votre « Je confirme ».</p>
        ) : null}
        {f.avantDeVenir[besoin] && (
          <div className="avant-de-venir"><b>Avant de venir</b><p>{f.avantDeVenir[besoin]}</p></div>
        )}
        {/* LE SORT DU CODE, DIT AU CLIC. Trois raisons possibles, et chacune
            a ses mots : une remise déjà prise n'est pas une faute, un code
            inconnu n'est pas un reproche, et un cadeau ne se déduit pas mais
            s'applique bien. Le silence, lui, laisserait croire à une remise
            qui n'aura pas lieu. */}
        {/* LA PLACE LIMITÉE, OU LA REMISE QU'ELLE A DÉJÀ — 4 novembre 2026 :
            aucun code à lire, la phrase de ce que le serveur a posé. */}
        {(recu.placeLimitee || recu.uneSeuleRemise) && (
          <p className="code-offre__dit est-bonne" style={{ marginTop: 14 }}>{recu.placeLimitee ?? recu.uneSeuleRemise}</p>
        )}
        {recu.code && !recu.placeLimitee && (
          <p className="code-offre__dit" style={{ marginTop: 14 }}>
            {/* LE PARRAINAGE — 28 septembre 2026 : quatre issues, chacune
                sans reproche ; la place, elle, est toujours demandée. */}
            {recu.codeRaison === 'parrainage' && recu.codeApplique
              ? `Bienvenue ! ${recu.marraine ? `${recu.marraine} vous offre la Maison` : 'Vous venez parrainée'} : votre remise de bienvenue${recu.cadeau ? `, ${recu.cadeau},` : ''} est portée sur votre rendez-vous.`
              : recu.codeRaison === 'parrainage'
              ? `Bienvenue ! ${recu.marraine ? `${recu.marraine} vous offre la Maison` : 'Vous venez parrainée'} : ${recu.cadeau ? `votre cadeau de bienvenue, ${recu.cadeau},` : 'votre cadeau de bienvenue'} vous attend à votre première visite.`
              : recu.codeRaison === 'parrainage-soi-meme'
                ? `${recu.code} est votre propre code de marraine : il se partage avec une amie. Votre place est demandée, au prix de la carte.`
                : recu.codeRaison === 'parrainage-deja-cliente'
                  ? `Le parrainage accueille les nouvelles clientes, et vous êtes déjà de la Maison. Votre place est demandée, au prix de la carte.`
                  : recu.codeRaison === 'parrainage-deja-utilise'
                    ? `Vous avez déjà été parrainée une fois. Votre place est demandée, au prix de la carte.`
            : recu.codeApplique && !recu.codeRaison
              ? `Le code ${recu.code} est porté sur votre demande.`
              : recu.codeRaison === 'deja-utilise'
                ? `Le code ${recu.code} a déjà servi avec ce numéro : il vaut une seule fois par personne. Votre place est demandée, au prix de la carte.`
                : recu.codeRaison === 'inconnu'
                  ? `Le code ${recu.code} ne court plus. Votre place est demandée, au prix de la carte.`
                  : recu.codeRaison === 'sans-effet'
                    /* UN CADEAU ET UN CODE SANS EFFET NE DISENT PAS LA MÊME
                       CHOSE, et ma phrase unique promettait trop pour le
                       second : là, rien ne sera donné. Distinction trouvée
                       par la session pair en éprouvant les cinq offres de
                       parcours contre la résolution réellement déployée. */
                    ? `Le code ${recu.code} ne porte sur aucun des gestes que vous avez choisis. Votre place est demandée, au prix de la carte.`
                    : `Le code ${recu.code} est noté sur votre demande. Ce qu’il donne s’applique à la Maison, le jour venu.`}
          </p>
        )}
        {/* SA DEMANDE, DANS SES MAINS — 28 septembre 2026. Le lien porte la
            demande écrite : elle l'envoie elle-même sur le WhatsApp de la
            Maison, la conversation s'ouvre de son côté, et la Maison lui
            répond dedans. « Une cliente doit être autonome du début à la
            fin » (Yéman). */}
        <div className="rangee">
          <a className={`btn ${recu.confirme && recu.accuse === 'envoyé' ? '' : 'btn--fort'}`} href={lienWhatsApp(whatsapp, enAttente ? jeConfirme : texteDeLaDemande(recu, `${prenom.trim()} ${nom.trim()}`, mot))} target="_blank" rel="noopener" onClick={() => mesure('whatsapp_clique', { parcours: besoin })}>{enAttente ? 'Écrire « Je confirme » sur WhatsApp' : recu.confirme ? 'Écrire à la Maison sur WhatsApp' : 'Envoyer ma demande sur WhatsApp'}</a>
          {/* L'AGENDA DU TÉLÉPHONE — un fichier .ics, à l'heure de Cotonou
              (3 novembre 2026 : celui du contrat, avec la référence). */}
          {recu.confirme && (
            <a className="btn" href={adresseDAgenda(ficheAgendaICS({
              apptId: recu.apptId || `${recu.date}-${recu.heure.replace(':', '')}`,
              date: recu.date, heure: recu.heure, dureeMin: recu.dureeMin ?? 60,
              titre: `Maison MND · ${recu.gestes.map((n) => nomEnFrancaisWa(n).francais).join(', ') || 'votre venue'}`,
              note: `${recu.reference ? `Réf. ${recu.reference}. ` : ''}Réservé depuis maisonmnd.com. Pour déplacer ou annuler, un mot sur WhatsApp suffit.`,
              lieu: `${COMMUN.nom}, ${COMMUN.editeur.adresseComplete}`,
            }))} download={nomDuFichierAgenda(recu.date)}>Ajouter à mon agenda</a>
          )}
        </div>
        {/* DÉPLACER, ANNULER — 3 novembre 2026 : deux liens qui écrivent à la
            Maison sur WhatsApp, le moment et la référence déjà dans le message ;
            la réception les comprend. */}
        {recu.confirme && recu.reference && (
          <p className="merci__changer">
            <a className="btn btn--lien" href={lienWhatsApp(whatsapp, motPourDeplacer(`${jourDit(recu.date)} à ${heureDite(recu.heure)}`, recu.reference))} target="_blank" rel="noopener" onClick={() => mesure('whatsapp_clique', { parcours: besoin, chemin: 'deplacer' })}>Déplacer</a>
            <a className="btn btn--lien" href={lienWhatsApp(whatsapp, motPourAnnuler(`${jourDit(recu.date)} à ${heureDite(recu.heure)}`, recu.reference))} target="_blank" rel="noopener" onClick={() => mesure('whatsapp_clique', { parcours: besoin, chemin: 'annuler' })}>Annuler</a>
          </p>
        )}
        <p className="legende">{enAttente ? 'Confirmé, vous recevez votre référence et le lien pour déplacer ou annuler.' : recu.confirme ? (recu.reference ? 'Déplacer et Annuler écrivent à la Maison sur WhatsApp, votre référence déjà dans le message.' : 'Pour une question, pour déplacer ou annuler votre venue : un mot sur WhatsApp suffit.') : 'La Maison vous répond dans cette conversation.'}</p>
        <p className="merci__liens"><a className="btn btn--lien" href={import.meta.env.BASE_URL}>Retour à l’accueil</a></p>
        {recu.confirme && (
          <div className="merci__attend"><h3>Nous vous attendons.</h3><p>Votre espace Ma Couronne s’ouvre à votre premier rendez-vous : vos venues, votre suivi, vos formules.</p></div>
        )}
      </div>
    );
  }

  /* ── Le calendrier se charge ──────────────────────────────────────── */
  /* 3 novembre 2026 : un chargeur visible, puis le repli et Réessayer. */
  if (agenda === undefined) {
    return (
      <div className="formulaire">
        {lent ? <RepliDuChargement phrase={PHRASE_DU_REPLI_DU_CALENDRIER} wa={wa} surReessayer={recharger} /> : <Chargeur texte="Le calendrier se charge." />}
      </div>
    );
  }

  /* ── Sans base : WhatsApp, qui marche toujours ────────────────────── */
  if (agenda === null) {
    return (
      <div className="formulaire">
        <p className="corps">La réservation en ligne n’est pas disponible pour l’instant. Écrivez-nous, nous vous répondons personnellement.</p>
        <p className="rangee">
          <button type="button" className="btn btn--fort" onClick={recharger}>Réessayer</button>
          <a className="btn btn--plein" href={wa} target="_blank" rel="noopener">Parler à MND sur WhatsApp</a>
        </p>
      </div>
    );
  }

  /* ── Rien à proposer ici : LA DEMANDE DE RAPPEL, jamais un cul-de-sac.
     C'est la leçon du 17 septembre : l'écran cherchait une catégorie que la
     Maison avait renommée, et n'offrait plus qu'un lien WhatsApp. ── */
  if (prestations.length === 0) {
    return (
      <>
        <p className="corps" style={{ marginBottom: 16 }}>
          {consultation
            ? 'Les consultations se prennent avec la Maison, de vive voix. Laissez-nous votre numéro, nous vous rappelons pour fixer l’heure.'
            : 'Dites-nous ce dont votre couronne a besoin. Nous vous rappelons pour fixer l’heure.'}
        </p>
        <Demande genre="rdv" besoin={besoin} />
      </>
    );
  }

  const choisi = serviceIds.length > 0;
  const seuleFamille = groupes.length === 1;
  /* L'assistant vaut pour les gestes qu'on choisit ; la consultation et la
     famille unique gardent l'écran d'avant. Le jour ne se montre qu'une fois
     toutes les questions posées. */
  const assistant = !consultation && !seuleFamille;
  /* Le calibre se demande avant tout geste, hors consultation (elle compte
     les locks au fauteuil) et quand la Maison a un barème. */
  /* La couleur seule ne le demande pas (30 octobre 2026) : son prix suit la
     longueur, jamais le nombre de locks ; ses gestes viennent tout de suite. */
  const demandeLeCalibre = !consultation && !(laCouleur && groupeDeLaCouleur) && bandes.length > 0 && calibreId === '';
  /* DEPUIS QUAND ? (23 décembre 2026) : le jour attend aussi les réponses des questions posées. */
  const pret = choisi && (!assistant || repondu) && leTempsRepondu;
  const familleEnCours = familles[Math.min(rang, Math.max(0, familles.length - 1))];
  const suivant = () => {
    if (rang + 1 >= familles.length) setRepondu(true); else setRang(rang + 1);
  };
  const boutonGeste = (s: PrestationPublique) => {
    const coche = serviceIds.includes(s.id);
    const ferme = plein && !coche;
    return (
      <button
        type="button"
        key={s.id}
        className={`geste-choix${coche ? ' est-choisi' : ''}${ferme ? ' est-ferme' : ''}`}
        aria-pressed={coche}
        aria-disabled={ferme || undefined}
        onClick={() => { if (!ferme) basculerLeGeste(s.id); }}
      >
        <span className="case" aria-hidden="true" />
        <span className="geste-nom"><b>{nomEnFrancaisWa(s.name).francais}</b>{nomEnFrancaisWa(s.name).fon && <span className="geste-fon">{nomEnFrancaisWa(s.name).fon}</span>}</span>
        <small>
          {s.durationMin ? dit(s.durationMin) : ''}
          {s.durationMin && prixDit(s, devise, ctx) ? ' · ' : ''}
          {prixDit(s, devise, ctx)
            ? <span className="prix">{prixDit(s, devise, ctx)}</span>
            : <span className="a-la-maison">prix à la Maison</span>}
        </small>
      </button>
    );
  };
  const ecranDeLaFamille = familleEnCours ? (
    <div className="assistant" key={familleEnCours.id}>
      <div className="gestes">{familleEnCours.items.map(boutonGeste)}</div>
      <div className="assistant__pied">
        {rang > 0 ? <button type="button" className="btn btn--lien" onClick={() => setRang(rang - 1)}>Revenir</button> : <span />}
        {familleEnCours.items.some((x) => serviceIds.includes(x.id))
          ? <button type="button" className="btn btn--fort" onClick={suivant}>Continuer</button>
          : <button type="button" className="btn" onClick={suivant}>Non, pas cette fois</button>}
        {/* « C'EST TOUT » — 11 octobre 2026 : celle qui ne veut qu'un shampoing
            traversait toutes les familles en répétant « Non, pas cette fois ». */}
        {choisi && rang + 1 < familles.length && <button type="button" className="btn btn--lien" onClick={() => setRepondu(true)}>C’est tout, passer au jour</button>}
      </div>
    </div>
  ) : null;
  const resumeDesReponses = (
    <div className="assistant__resume">
      {prepare.gestes.length > 0 && serviceIds.some((id) => prepare.gestes.includes(id)) && (
        <p className="legende">La Maison a préparé votre venue. Changez un geste si vous le souhaitez, puis choisissez votre jour.</p>
      )}
      {familles.map((g) => {
        const pris = g.items.filter((x) => serviceIds.includes(x.id));
        return (
          <div key={g.id} className="assistant__ligne">
            <span className="assistant__famille">{g.titre}</span>
            <span>{pris.length ? pris.map((x) => nomEnFrancaisWa(x.name).francais).join(', ') : 'Non, pas cette fois'}</span>
          </div>
        );
      })}
      {!choisi && <p className="legende">Choisissez au moins un geste pour voir les heures.</p>}
      <p><button type="button" className="btn btn--lien" onClick={() => { setRepondu(false); setRang(0); }}>Modifier mes réponses</button></p>
    </div>
  );

  const blocDuCode = (
    <>
          {/* LE CODE DE L'OFFRE — 24 septembre 2026. Il arrive rempli quand
              la cliente vient de la carte, et reste ouvert pour celle qui l'a
              lu sur une affiche. Il ne BLOQUE jamais une réservation : un
              code inconnu se dit sans reproche et le prix reste celui de la
              carte. On ne perd pas une venue sur une faute de frappe. */}
          <div className="code-offre">
            <label htmlFor="res-code">Code de remise ou de parrainage, si vous en avez un</label>
            <input
              id="res-code"
              name="code"
              value={code}
              placeholder="RENTREE10"
              autoComplete="off"
              onChange={(e) => setCode(codeNormalise(e.target.value))}
            />
            {offreDuMoment && compte.retire > 0 && (
              <>
                <p className="code-offre__dit est-bonne">
                  {offreDuMoment.title} · −{offreDuMoment.discountPct} % · le code retire {fmtMoney(retireNet, devise)} sur {compte.combien} {compte.combien > 1 ? 'gestes' : 'geste'}{arrondi > 0 ? ', arrondi au millier' : ''}.
                </p>
                {/* LA PROMESSE SE BORNE AVANT D'ÊTRE FAITE — 24 septembre
                    2026. « Le code est utilisable une fois par personne, non
                    cumulable » (Yéman). La Maison seule peut le vérifier, au
                    moment où le numéro arrive : cette page ne sait pas encore
                    qui réserve. On le DIT donc ici, pendant qu'elle choisit,
                    plutôt que de la laisser l'apprendre au comptoir. */}
                <p className="code-offre__dit">{porteSurLeJourDeLaVenue(offreDuMoment) ? 'Une offre à la fois.' : 'Une seule fois par personne, et une offre à la fois.'}</p>
              </>
            )}
            {/* L'OFFRE DU JOUR DE LA VENUE, POSÉE SANS RIEN TAPER — 2 novembre
                2026 ; LA PLACE LIMITÉE, sans code et avec son décompte, depuis le
                4 novembre 2026. */}
            {!offreDuMoment && !offreDeBienvenue && offreDuJour && compte.retire > 0 && (
              estAPlaces(offreDuJour) ? (
                <p className="code-offre__dit est-bonne">
                  {offreDuJour.title} · −{offreDuJour.discountPct} % · {fmtMoney(retireNet, devise)} de moins sur {compte.combien} {compte.combien > 1 ? 'gestes' : 'geste'}{arrondi > 0 ? ', arrondi au millier' : ''}. {placesDuChoix !== null ? `${ditLesPlaces(placesDuChoix)}. ` : ''}La remise se pose d’elle-même avec la place, sans code.
                </p>
              ) : (
                <p className="code-offre__dit est-bonne">
                  {offreDuJour.title} · −{offreDuJour.discountPct} % · {fmtMoney(retireNet, devise)} de moins sur {compte.combien} {compte.combien > 1 ? 'gestes' : 'geste'}{arrondi > 0 ? ', arrondi au millier' : ''}. Le code {offreDuJour.code} part avec votre demande.
                </p>
              )
            )}
            {/* SES TARIFS CONVENUS, CONNUS AVANT LA CONFIRMATION : une seule remise. */}
            {sesTarifsConvenus && <p className="code-offre__dit">{PHRASE_DES_TARIFS_CONVENUS}</p>}
            {/* LE CODE DES PLACES, TAPÉ OU VENU D'UN LIEN : il n'y a rien à taper. */}
            {codeDesPlaces && (
              <p className="code-offre__dit">Pas de code à taper pour les places limitées : la remise se pose d’elle-même avec la place, les jours où il en reste.</p>
            )}
            {offreDuMoment && compte.retire === 0 && (
              <p className="code-offre__dit">
                {offreDuMoment.title} · ce code ne porte sur aucun des gestes cochés. Il reste inscrit sur votre demande.
              </p>
            )}
            {/* Un code borné en heures se dit avec sa plage (18 décembre 2026) :
                « Ce code vaut pour un rendez-vous le mercredi ou le samedi, de
                16 h à 18 h. » */}
            {!offreDuMoment && offrePassee && (
              <p className="code-offre__dit">
                {porteSurLeJourDeLaVenue(offrePassee) || porteSurLHeureDeLaVenue(offrePassee) ? pourquoiLOffreNeCourtPas(offrePassee, new Date(), jour || null)
                  : offrePassee.du && offrePassee.au
                  ? `Ce code a couru du ${quandDit(offrePassee.du)} au ${quandDit(offrePassee.au)}. Il ne s’applique plus.`
                  : 'Ce code ne court plus.'}
              </p>
            )}
            {!offreDuMoment && !offrePassee && offreDeBienvenue && invitation && (
              compte.retire > 0 ? (
                <>
                  <p className="code-offre__dit est-bonne">
                    Bienvenue de la part de {invitation.prenom} · −{offreDeBienvenue.discountPct} % · {fmtMoney(retireNet, devise)} de moins sur {compte.combien} {compte.combien > 1 ? 'soins' : 'soin'}.
                  </p>
                  <p className="code-offre__dit">Sur les soins d’entretien, à votre première visite. Une seule remise à la fois : la meilleure s’applique.</p>
                </>
              ) : (
                <p className="code-offre__dit est-bonne">
                  Bienvenue de la part de {invitation.prenom} · −{offreDeBienvenue.discountPct} % sur les soins d’entretien. Aucun des gestes cochés n’en est encore.
                </p>
              )
            )}
            {/* UN CODE DE LA BONNE FORME NE PROMET PLUS RIEN PAR SA FORME —
                9 octobre 2026. « Votre cadeau se confirme à l'envoi » se lisait
                aussi sous un ancien code, qui ne donne plus rien : la page
                attend la réponse du serveur, puis dit ce qu'il a répondu. */}
            {!offreDuMoment && !offrePassee && !offreDeBienvenue && invitation && (
              <p className="code-offre__dit est-bonne">Bienvenue de la part de {invitation.prenom}. Votre cadeau de bienvenue se confirme à l’envoi, s’il s’agit de votre première visite.</p>
            )}
            {!offreDuMoment && !offrePassee && etatDuCode === 'attente' && (
              <p className="code-offre__dit">Ce code se vérifie à l’envoi de votre réservation.</p>
            )}
            {!offreDuMoment && !offrePassee && etatDuCode === 'inconnu' && (
              <p className="code-offre__dit">Ce code n’ouvre pas de cadeau de bienvenue. Vous pouvez réserver au prix de la carte.</p>
            )}
            {!offreDuMoment && !offrePassee && code && !codeDesPlaces && !FORME_DU_CODE.test(code) && (
              <p className="code-offre__dit">Nous ne connaissons pas ce code. Vous pouvez réserver, tout se règle au prix de la carte.</p>
            )}
          </div>
    </>
  );

  /* LE CHEMIN EXPRESS — 29 septembre 2026 : des formules à toucher, hors
     consultation et hors lien préparé par la Maison (elle a déjà choisi). */
  const express = !consultation && !composer && formules.length > 0 && prepare.gestes.length === 0;
  const court = express || retour;
  /* LA BARRE DU TOTAL — 3 novembre 2026 : « a live summary bar showing total
     duration + total price as services are selected » (Yéman). Les mêmes
     chiffres que « Votre venue » (le calibre, le code, le mercredi compris). */
  const barre = barreDuTotal({ nombre: choisies.length, dureeMin: dureeTotale, prix: prixTotal, flou: prixFlou, devise });
  /* LE BANDEAU DES PLACES LIMITÉES — 4 novembre 2026 : quand au moins un jour
     lu a encore une place, et pas pour une tête dont on sait les prix convenus.
     SA PLAGE TENUE — 18 décembre 2026 : une offre bornée en heures ne promet
     « de 16 h à 18 h » que si sa plage se dit, et qu'un jour de l'horizon a
     encore une heure libre dans sa plage pour les gestes choisis (lue comme
     la grille, `offreDuJourSurSesHeures`). Sans plage, rien ne change. */
  const lesPlacesOuvertes = prixConvenusConnus ? null : offreDesPlacesOuverte(offres, remisesParJour, agenda?.branchId);
  const unJourPorteLesPlaces = !!lesPlacesOuvertes && porteSurLHeureDeLaVenue(lesPlacesOuvertes)
    && jours.some((j) => !!offreDuJourSurSesHeures([lesPlacesOuvertes], remisesParJour, venueDuJour(j.iso, false), j.heures.map((x) => x.heure)));
  const desPlacesOuvertes = lesPlacesOuvertes && leBandeauTient(lesPlacesOuvertes, unJourPorteLesPlaces) ? lesPlacesOuvertes : null;
  const etatDesPlaces = etatDuChargeur(occupesEtat, lent ? DELAI_DU_CHARGEUR_MS : 0);
  const recapitulatif = `${[...choisies.map((x) => nomEnFrancaisWa(x.name).francais), ...(majore ? ['repousse de plus de 8 semaines'] : [])].join(' · ')}${dureeTotale ? ` · ${dit(dureeTotale)}` : ''}${prixTotal > 0 ? ` · ${prixFlou ? 'à partir de ' : ''}${fmtMoney(prixTotal, devise)}` : ''}`;
  const lesCalibres = (!consultation || ajoutsOuverts || ajoutsPris) && bandes.length > 0 ? (
    <div className="calibres" role="group" aria-label="Vos locks">
      <span className="calibres__titre">Vos locks</span>
      <div className="calibres__choix">
        {bandes.map((b) => (
          <button type="button" key={b.id} className={`calibre${calibreId === b.id ? ' est-choisi' : ''}`} aria-pressed={calibreId === b.id} onClick={() => setCalibreId(b.id)} title={etendueDeLaBande(b, bandes)}>{b.name} <span className="calibre__nombre">{etendueDeLaBande(b, bandes)}</span></button>
        ))}
        {/* RIEN N'EST PRÉ-MARQUÉ — 11 octobre 2026 : « Je ne sais pas » paraissait
            choisi avant qu'elle ait rien dit. */}
        <button type="button" className={`calibre${calibreId === 'inconnu' ? ' est-choisi' : ''}`} aria-pressed={calibreId === 'inconnu'} onClick={() => setCalibreId('inconnu')}>Je ne sais pas</button>
      </div>
    </div>
  ) : null;

  /* LE MOIS EN GRILLE — 6 novembre 2026. Le mois montré d'abord est celui de
     la première place libre, ou du jour déjà choisi ; les flèches et le doigt
     tournent les pages sans jamais sortir de l'horizon. */
  const premierMois = horizon.du.slice(0, 7);
  const dernierMois = horizon.au.slice(0, 7);
  const moisMontre = moisAMontrer({ vu: moisVu, jour, premierePlace: places[0]?.iso ?? null, premier: premierMois, dernier: dernierMois });
  const fleches = flechesDuMois(moisMontre, premierMois, dernierMois);
  const tourneLeMois = (k: -1 | 1) => {
    const cible = moisApres(moisMontre, k);
    if (!cible || cible < premierMois || cible > dernierMois) return;
    setSensDuMois(k);
    setMoisVu(cible);
  };
  const choisirLeJour = (iso: string) => {
    setJour(iso);
    setHeure(null);
    /* Ses heures paraissent juste dessous : on les amène sous le doigt. */
    try {
      requestAnimationFrame(() => document.getElementById('heures-du-jour')?.scrollIntoView({ behavior: defilementDoux(), block: 'nearest' }));
    } catch { /* sans défilement */ }
  };
  const uneRemiseDansLHorizon = jours.some((j) => !!remiseDuJourDe(j.iso));

  /* ── Les trois pas ────────────────────────────────────────────────── */
  return (
    <div className="reservation">
      {/* TROIS PAS, TROIS MOTS, UNE LIGNE — 11 octobre 2026 : « La consultation ·
          Le jour et l'heure · Votre numéro » se cassait sur deux lignes à 390 px.
          QUATRE ÉTAPES, DITES — 1er décembre 2026 : Mon offre, Mon créneau, Mes
          coordonnées, Confirmation. Sur un téléphone, seule l'étape en cours
          garde son nom ; les autres gardent leur chiffre (la feuille), et la
          ligne ne se casse toujours pas. */}
      <ol className="pas-reservation" aria-label="Les étapes de la réservation">
        <li className={pret ? 'fait' : 'ici'} aria-current={pret ? undefined : 'step'}><span>{ETAPES_DE_LA_RESERVATION[0]}</span></li>
        <li className={heure ? 'fait' : pret ? 'ici' : ''} aria-current={pret && !heure ? 'step' : undefined}><span>{ETAPES_DE_LA_RESERVATION[1]}</span></li>
        <li className={heure ? 'ici' : ''} aria-current={heure ? 'step' : undefined}><span>{ETAPES_DE_LA_RESERVATION[2]}</span></li>
        <li><span>{ETAPES_DE_LA_RESERVATION[3]}</span></li>
      </ol>
      {desPlacesOuvertes && <p className="bandeau-des-places" role="note">{bandeauDesPlaces(desPlacesOuvertes)}</p>}
      {/* LE PARCOURS SE VOIT — 3 novembre 2026 : venue d'une page (`?besoin=`),
          la cliente lit d'où elle vient, et en change d'un toucher. */}
      {besoin !== 'inconnu' ? (
        <p className="parcours-dit">
          <span>Votre offre : <b>{offreDite}</b></span>
          {surLaPorte && <button type="button" className="btn btn--lien" onClick={surLaPorte}>Changer d’offre</button>}
        </p>
      ) : surLaPorte && <p className="changer-porte"><button type="button" className="btn btn--lien" onClick={surLaPorte}>Changer d’offre</button></p>}
      {identiteLue && identiteLue !== 'passee' && (
        <p className="retour-lu" role="status">Bon retour{identiteLue.appel ? `, ${identiteLue.appel}` : ''}. Vos coordonnées sont prêtes : choisissez votre jour et votre heure.</p>
      )}
      {identiteLue === 'passee' && <p className="legende retour-lu--passe">Ce lien de retour ne vaut plus : vos coordonnées se tapent ici, une seule fois.</p>}
      {/* DÉJÀ VENUE À LA MAISON ? — 3 novembre 2026. Seulement quand ce
          téléphone ne la connaît pas (sinon « Bon retour » fait mieux) et que
          rien n'est encore choisi : c'est un raccourci, pas un détour. */}
      {!moi && !identiteLue && !prepare.gestes.length && !choisi && (
        <div className="retour-cliente">
          {!retourOuvert ? (
            <button type="button" className="btn btn--lien" onClick={() => setRetourOuvert(true)}>Déjà venue à la Maison ? Recevez votre réservation préparée</button>
          ) : (
            <form className="retour-cliente__forme" onSubmit={(e) => { e.preventDefault(); void demanderLeRetour(); }} noValidate>
              <label htmlFor="retour-numero" className="champ__titre">Déjà venue à la Maison ? Votre numéro WhatsApp</label>
              <div className="numero">
                <select className="indicatif" aria-label="Indicatif du pays" value={pays} onChange={(e) => setPays(e.target.value)}>
                  <optgroup label="Les plus fréquents">
                    {FREQUENTS.map((x) => <option key={x.name} value={x.name}>{x.dial} {x.name}</option>)}
                  </optgroup>
                  <optgroup label="Tous les pays">
                    {AUTRES_PAYS.map((x) => <option key={x.name} value={x.name}>{x.dial} {x.name}</option>)}
                  </optgroup>
                </select>
                <input id="retour-numero" inputMode="tel" autoComplete="tel-national" placeholder={f.numeroExemple} value={numero} onChange={(e) => { setNumero(e.target.value); setRetourDit(null); }} aria-invalid={retourDit?.faute === 'telephone' || undefined} />
              </div>
              <button type="submit" className="btn btn--fort" disabled={retourEnvoi}>{retourEnvoi ? 'Envoi en cours' : 'Recevoir ma réservation préparée'}</button>
              {retourDit && <p className={retourDit.faute ? 'erreur' : 'legende retour-cliente__dit'} role="status">{retourDit.phrase}</p>}
            </form>
          )}
        </div>
      )}
      {lu && (
        <div className="phrase-du-site__lu" role="status">
          <p>{lu.texte}</p>
          {lu.doutes.map((x) => (
            <p key={x.mot} className="phrase-du-site__doute">
              « {x.mot} » : lequel ?{' '}
              {x.ids.map((id) => {
                const p = prestations.find((q) => q.id === id);
                return p ? <button key={id} type="button" className="btn btn--lien" onClick={() => ajouteDuDoute(id)}>{nomEnFrancaisWa(p.name).francais}</button> : null;
              })}
            </p>
          ))}
        </div>
      )}

      {retour && choisi ? (
        /* BON RETOUR : sa dernière venue, cochée ; elle touche une place. */
        <div className="bloc-reservation bon-retour">
          <p className="sur">Bon retour</p>
          <h3>{moi?.prenom ? `Bon retour, ${prenomDevine(moi.prenom)}.` : 'Bon retour.'}</h3>
          <p className="corps">Refaire votre dernière venue ? <b>{recapitulatif}</b></p>
          {moi?.numero && <p className="legende">Votre numéro : <b>{numeroMasque(moi.numero)}</b>, en entier une fois votre place choisie.</p>}
          <p className="bon-retour__liens">
            <button type="button" className="btn btn--lien" onClick={ajouterUnGeste}>Ajouter un geste</button>
            <button type="button" className="btn btn--lien" onClick={autreChose}>Autre chose</button>
            <button type="button" className="btn btn--lien" onClick={pasMoi}>Ce n’est pas moi</button>
          </p>
          <PhraseDuSite onLire={(p) => { setRetour(false); lisLaPhrase(p); }} />
        </div>
      ) : express && !choisi ? (
        <div className="bloc-reservation">
          {/* LE CALIBRE AVANT LES FORMULES — 11 octobre 2026 : les prix des
              cartes suivent ce qu'elle dit de ses locks ; tant qu'elle n'a rien
              dit, ils disent « selon votre calibre ». */}
          {lesCalibres}
          <p className="sur">Vos gestes</p>
          <h3>Que souhaitez-vous ?</h3>
          <div className="formules">
            {formules.map((gs, i) => {
              const principal = gs.reduce((m, x) => (Number(x.durationMin ?? 0) > Number(m.durationMin ?? 0) ? x : m), gs[0]);
              const autres = gs.filter((x) => x !== principal).map((x) => nomEnFrancaisWa(x.name).francais);
              const duree = gs.reduce((t, x) => t + Number(x.durationMin ?? 0), 0);
              const prix = gs.reduce((t, x) => t + prixFerme(x, ctx), 0);
              const flou = gs.some((x) => !prixFerme(x, ctx) || x.priceMode === 'variable');
              return (
                <button type="button" key={gs.map((x) => x.id).join('|')} className={`formule${i === 0 ? ' formule--premiere' : ''}`} onClick={() => choisirLaFormule(gs)}>
                  <b>{nomEnFrancaisWa(principal.name).francais}</b>
                  {nomEnFrancaisWa(principal.name).fon && <span className="formule__fon">{nomEnFrancaisWa(principal.name).fon}</span>}
                  <span className="formule__avec">{autres.length > 0 ? `avec ${autres.join(', ')}` : 'seul, sans autre geste'}</span>
                  <small>{[dit(duree), calibreId === '' ? 'prix selon votre calibre' : prix > 0 ? `${flou ? 'à partir de ' : ''}${fmtMoney(prix, devise)}${calibreId === 'inconnu' ? ', compté au fauteuil' : ''}` : ''].filter(Boolean).join(' · ')}</small>
                </button>
              );
            })}
          </div>
          {/* UNE COULEUR ? — 30 octobre 2026 (maquette 8BpT93dX…, au
              sélecteur : une ligne sous les tuiles). Les tuiles restent les
              venues les plus prises ; la couleur a sa porte. */}
          {groupeDeLaCouleur && (
            <button type="button" className="porte-couleur" onClick={() => { setLaCouleur(true); setComposer(true); setRepondu(false); setRang(0); }}>
              <b>Une couleur ?</b>
              <small>{ceQueLaCouleurOffre(groupeDeLaCouleur.items)}</small>
            </button>
          )}
          <PhraseDuSite onLire={lisLaPhrase} />
          <p><button type="button" className="btn btn--lien" onClick={() => { setLaCouleur(false); setLesSoins(false); setComposer(true); setRepondu(false); setRang(0); }}>Composer moi-même, geste par geste</button></p>
        </div>
      ) : express && choisi ? (
        <div className="bloc-reservation">
          <p className="sur">Vos gestes</p>
          <p className="corps"><b>{recapitulatif}</b>{' '}<button type="button" className="btn btn--lien" onClick={autreChose}>modifier</button></p>
          <p><button type="button" className="btn btn--lien" onClick={ajouterUnGeste}>Ajouter un geste à cette venue</button></p>
          {lesCalibres}
        </div>
      ) : demandeLeCalibre ? (
        <div className="bloc-reservation">
          <p className="sur">Vos locks</p>
          <h3>Combien de locks, à peu près ?</h3>
          <p className="legende" style={{ marginBottom: 14 }}>Le prix de chaque geste suit votre calibre. La Maison compte au fauteuil ; ici, une idée suffit.</p>
          <div className="gestes">
            {bandes.map((b) => (
              <button type="button" key={b.id} className="geste-choix" onClick={() => setCalibreId(b.id)}>
                <span className="case" aria-hidden="true" />
                <b>{b.name}</b>
                <small>{etendueDeLaBande(b, bandes)}</small>
              </button>
            ))}
            <button type="button" className="geste-choix" onClick={() => setCalibreId('inconnu')}>
              <span className="case" aria-hidden="true" />
              <b>Je ne sais pas encore</b>
              <small>les prix de la carte, comptés au fauteuil</small>
            </button>
          </div>
        </div>
      ) : (
      <div className="bloc-reservation">
        {!consultation && calibreId && (
          <p className="legende" style={{ marginBottom: 10 }}>
            {bandeChoisie ? `Calibre ${bandeChoisie.name} · ${etendueDeLaBande(bandeChoisie, bandes)}` : 'Calibre à compter au fauteuil'}
            {' · '}<button type="button" className="tre-link-btn btn--lien" style={{ font: 'inherit', background: 'none', border: 0, padding: 0, color: 'var(--accent-profond)', cursor: 'pointer' }} onClick={() => { /* LES GESTES RESTENT (11 octobre 2026) : corriger son calibre effaçait tout ce qu'elle avait coché. */ setCalibreId(''); setJour(''); setHeure(null); }}>modifier</button>
          </p>
        )}
        <p className="sur">
          {assistant && !repondu && familleEnCours ? `Question ${rang + 1} sur ${familles.length}` : consultation ? 'La consultation' : 'Vos gestes'}
        </p>
        <h3>
          {assistant && !repondu && familleEnCours ? questionPour(familleEnCours.titre) : assistant ? 'Ce que vous avez choisi' : consultation ? 'Ce que nous allons regarder' : laCouleur && groupeDeLaCouleur ? 'Votre couleur' : lesSoins && groupesDesSoins.length > 0 ? 'Votre soin' : 'Ce dont votre couronne a besoin'}
        </h3>
        {laCouleur && groupeDeLaCouleur && (
          <p className="legende" style={{ marginBottom: 14 }}>
            Henné, indigo et plantes, sans ammoniaque. Un test sur mèche se fait avant ; la couleur demande une couronne saine.{' '}
            <button type="button" className="btn btn--lien" onClick={() => { setLaCouleur(false); setLesSoins(false); setRepondu(false); setRang(0); }}>Voir tous les gestes</button>
          </p>
        )}
        {lesSoins && !laCouleur && groupesDesSoins.length > 0 && (
          <p className="legende" style={{ marginBottom: 14 }}>
            Chaque soin répond à un besoin : cochez le vôtre.{' '}
            <button type="button" className="btn btn--lien" onClick={() => { setLesSoins(false); setRepondu(false); setRang(0); }}>Voir tous les gestes</button>
          </p>
        )}
        {assistant && !repondu && familleEnCours && (
          <p className="legende" style={{ marginBottom: 14 }}>
            {familleEnCours.titre} · cochez ce que vous voulez, ou passez. La Maison additionne la durée et le prix.
          </p>
        )}
        {!assistant && !consultation && !seuleFamille && (
          <p className="legende" style={{ marginBottom: 14 }}>
            Cochez tout ce que vous voulez faire en une seule venue. La Maison additionne la durée et le prix.
          </p>
        )}
        {assistant ? (repondu ? resumeDesReponses : ecranDeLaFamille) : groupes.map((g) => {
          const deplie = seuleFamille || ouvert[g.id];
          const pris = g.items.filter((s) => serviceIds.includes(s.id)).length;
          return (
            <div key={g.id} className={`famille${deplie ? ' est-depliee' : ''}${g.deLaPorte ? ' de-la-porte' : ''}`}>
              {!seuleFamille && (
                <button
                  type="button"
                  className="famille__tete"
                  aria-expanded={deplie}
                  onClick={() => basculerLaFamille(g.id)}
                >
                  <span className="famille__nom">
                    {g.deLaPorte && POUR_LA_PORTE[besoin] && <span className="famille__pour">{POUR_LA_PORTE[besoin]}</span>}
                    {g.titre}
                  </span>
                  <span className="famille__compte">
                    {pris > 0 ? `${pris} sur ${g.items.length}` : `${g.items.length} ${g.items.length > 1 ? 'gestes' : 'geste'}`}
                  </span>
                  <span className="famille__chevron" aria-hidden="true" />
                </button>
              )}
              {deplie && (
                <div className="gestes">
                  {g.items.map(boutonGeste)}
                </div>
              )}
            </div>
          );
        })}
        {consultation && <p className="legende" style={{ marginTop: 12 }}>Une création ou une réparation commence toujours par une consultation. Le devis vient après, et vous décidez ensuite.</p>}
        {/* AVEC LA CONSULTATION — 1er novembre 2026 : plié d'abord, pour que
            la consultation reste le geste de la porte ; ouvert, le calibre
            puis les familles, comme partout ailleurs sur le site. */}
        {consultation && groupesDesAjouts.length > 0 && (
          !ajoutsOuverts && !ajoutsPris ? (
            <p style={{ marginTop: 12 }}>
              <button type="button" className="btn btn--lien" onClick={() => setAjoutsOuverts(true)}>Ajouter un geste à la consultation</button>
            </p>
          ) : (
            <div className="ajouts-consultation" style={{ marginTop: 18 }}>
              <p className="sur">Avec la consultation</p>
              <p className="legende" style={{ marginBottom: 10 }}>
                Un lavage, un soin, une couleur : cochez ce que vous voulez faire dans la même venue. La Maison additionne la durée et le prix.
              </p>
              {lesCalibres}
              {calibreId === '' && bandes.length > 0 ? (
                <p className="legende">Dites d’abord combien de locks, à peu près : le prix de chaque geste en dépend.</p>
              ) : groupesDesAjouts.map((g) => {
                const deplie = ouvert[g.id];
                const pris = g.items.filter((s) => serviceIds.includes(s.id)).length;
                return (
                  <div key={g.id} className={`famille${deplie ? ' est-depliee' : ''}`}>
                    <button type="button" className="famille__tete" aria-expanded={!!deplie} onClick={() => basculerLaFamille(g.id)}>
                      <span className="famille__nom">{g.titre}</span>
                      <span className="famille__compte">{pris > 0 ? `${pris} sur ${g.items.length}` : `${g.items.length} ${g.items.length > 1 ? 'gestes' : 'geste'}`}</span>
                      <span className="famille__chevron" aria-hidden="true" />
                    </button>
                    {deplie && <div className="gestes">{g.items.map(boutonGeste)}</div>}
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>
      )}
      {/* DEPUIS QUAND ? — 23 décembre 2026. Deux rubriques de plus, dès qu'un
          geste les appelle : le dernier lavage (et les résidus), la dernière
          reprise de racines. En pastilles, comme le calibre ; le détox se
          propose d'un toucher, le prix de la reprise majorée se dit avant le jour. */}
      {choisi && !demandeLeCalibre && (!assistant || repondu) && (questionsDuTemps.lavage || questionsDuTemps.reprise) && (
        <div className="bloc-reservation depuis-quand venir">
          <p className="sur">Depuis quand ?</p>
          <h3>{questionsDuTemps.lavage && questionsDuTemps.reprise ? 'Votre dernier lavage, votre dernière reprise' : questionsDuTemps.lavage ? 'Votre dernier lavage' : 'Votre dernière reprise de racines'}</h3>
          {questionsDuTemps.lavage && (
            <>
              <div className="calibres" role="group" aria-labelledby="dq-lavage">
                <span className="calibres__titre" id="dq-lavage">Votre dernier lavage</span>
                <div className="calibres__choix">
                  {CHOIX_DU_LAVAGE.map(([v, t]) => (
                    <button type="button" key={v} className={`calibre${depuisQuand.lavage === v ? ' est-choisi' : ''}`} aria-pressed={depuisQuand.lavage === v} onClick={() => setDepuisQuand((d) => ({ ...d, lavage: v }))}>{t}</button>
                  ))}
                </div>
              </div>
              <div className="calibres" role="group" aria-labelledby="dq-residus">
                <span className="calibres__titre" id="dq-residus">Des résidus dans vos locks ?</span>
                <div className="calibres__choix">
                  {CHOIX_DES_RESIDUS.map(([v, t]) => (
                    <button type="button" key={v} className={`calibre${depuisQuand.residus === v ? ' est-choisi' : ''}`} aria-pressed={depuisQuand.residus === v} onClick={() => setDepuisQuand((d) => ({ ...d, residus: v }))}>{t}</button>
                  ))}
                </div>
              </div>
              {conseilleLeDetox && (leDetox ? (
                <div className="conseil-du-site" role="note">
                  <b>Un détox d’abord</b>
                  <small>Plus de {SEMAINES_AVANT_LE_DETOX} semaines sans lavage, ou des résidus : la Maison purifie avant de laver.</small>
                  {detoxPris
                    ? <p className="legende" style={{ margin: 0 }}>Détox ajouté à votre venue · <button type="button" className="btn btn--lien" onClick={() => basculerLeGeste(leDetox.id)}>retirer</button></p>
                    : <button type="button" className="btn btn--fort" disabled={plein} onClick={() => basculerLeGeste(leDetox.id)}>{`Ajouter ${nomEnFrancaisWa(leDetox.name).francais}${prixDit(leDetox, devise, ctx) ? ` · ${prixDit(leDetox, devise, ctx)}` : ''}`}</button>}
                </div>
              ) : (
                <p className="legende avertit">Un détox est conseillé : la Maison vous le proposera au fauteuil.</p>
              ))}
            </>
          )}
          {questionsDuTemps.reprise && (
            <>
              <div className="calibres" role="group" aria-labelledby="dq-reprise">
                <span className="calibres__titre" id="dq-reprise">Votre dernière reprise de racines</span>
                <div className="calibres__choix">
                  {CHOIX_DE_LA_REPRISE.map(([v, t]) => (
                    <button type="button" key={v} className={`calibre${depuisQuand.reprise === v ? ' est-choisi' : ''}`} aria-pressed={depuisQuand.reprise === v} onClick={() => setDepuisQuand((d) => ({ ...d, reprise: v }))}>{t}</button>
                  ))}
                </div>
              </div>
              {majore && <p className="legende avertit">Plus de {SEMAINES_AVANT_LA_MAJORATION} semaines de repousse : la reprise demande plus de travail{prixDeLaRepriseMajoree ? `, elle est à ${prixDeLaRepriseMajoree}` : `, ${fmtMoney(supplementXof, devise)} de plus`}.</p>}
              {depuisQuand.reprise === 'ne-sait-plus' && <p className="legende" style={{ marginTop: 10 }}>La Maison regarde vos racines au fauteuil : au-delà de {SEMAINES_AVANT_LA_MAJORATION} semaines de repousse, la reprise coûte {fmtMoney(supplementXof, devise)} de plus.</p>}
            </>
          )}
          {!leTempsRepondu && <p className="legende" style={{ marginTop: 12 }}>Répondez, et les jours libres s’affichent.</p>}
        </div>
      )}
      {pret && !court && (
        <div className="bloc-reservation venir">
          <p className="sur">Votre venue</p>
          <ul className="panier">
            {choisies.map((s) => (
              <li key={s.id} className="panier__ligne">
                <span className="panier__quoi">{nomEnFrancaisWa(s.name).francais}{nomEnFrancaisWa(s.name).fon && <small className="geste-fon">{nomEnFrancaisWa(s.name).fon}</small>}{enPlus(s) > 0 && <small className="geste-fon">repousse de plus de {SEMAINES_AVANT_LA_MAJORATION} semaines</small>}</span>
                <span className="panier__combien">
                  {s.durationMin ? dit(s.durationMin) : ''}
                  {s.durationMin && prixDit(s, devise, ctx) ? ' · ' : ''}
                  {/* LA LIGNE DIT SI LE CODE PORTE SUR ELLE, et le plein
                      reste visible barré : une remise qu'on ne peut pas
                      vérifier n'est pas une remise, c'est une affirmation. */}
                  {remisee(s.id)
                    ? (
                      <>
                        <s className="panier__plein">{prixDit(s, devise, ctx, enPlus(s))}</s>
                        <b className="panier__net">
                          {s.priceMode === 'variable' ? 'à partir de ' : ''}{fmtMoney(netDe(s.id) + enPlus(s), devise)}
                        </b>
                        {/* LA LIGNE DIT D'OÙ VIENT SA REMISE (4 novembre 2026). */}
                        {offreDesPlaces && <small className="panier__place">place limitée</small>}
                      </>
                    )
                    : prixDit(s, devise, ctx, enPlus(s))}
                </span>
                <button
                  type="button"
                  className="panier__oter"
                  aria-label={`Retirer ${nomEnFrancaisWa(s.name).francais}`}
                  onClick={() => basculerLeGeste(s.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="totaux">
            <p className="total"><span>Durée</span><b>{dit(dureeTotale) || 'à voir ensemble'}</b></p>
            <p className="total">
              <span>Prix</span>
              <b>{prixFlou && prixTotal > 0 ? <em>à partir de </em> : null}{prixTotal > 0 ? fmtMoney(prixTotal, devise) : 'à la Maison'}</b>
            </p>
          </div>
          {/* LE DÉCOMPTE DU JOUR CHOISI, sous le total (4 novembre 2026). */}
          {offreDesPlaces && placesDuChoix !== null && (
            <p className="legende remise-du-jour">{ditLesPlaces(placesDuChoix)} · Places limitées</p>
          )}
          {blocDuCode}
          {plein && <p className="legende avertit">Six gestes au plus dans une même venue. Retirez-en un pour en cocher un autre.</p>}
          {prixFlou && prixTotal > 0 && <p className="legende">{prixAuCalibre
            ? 'Vos locks se comptent au fauteuil : ce prix est un plancher, confirmé à la Maison.'
            : 'Un geste au moins se règle à la Maison : ce total est un plancher, jamais une promesse.'}</p>}
        </div>
      )}

      {pret && (
        <div className="bloc-reservation venir">
          <p className="sur">Le jour</p>
          <h3>Quand ?</h3>
          {/* L'HEURE PRISE SE DIT ICI — 11 octobre 2026. Le refus du serveur
              efface l'heure choisie, donc le formulaire et le message qu'il
              portait : la visiteuse voyait la liste revenir sans un mot. */}
          {erreur && !heure && <p className="erreur" role="alert">{erreur}</p>}
          {/* LE CHARGEUR DES PLACES — 3 novembre 2026 : trois points cuivre,
              puis, passé douze secondes ou à la panne, le repli qui relance. */}
          {etatDesPlaces === 'charge'
            ? <Chargeur texte="Les places se chargent." />
            : etatDesPlaces === 'lent' || etatDesPlaces === 'panne'
            ? <RepliDuChargement phrase={PHRASE_DU_REPLI_DES_PLACES} wa={wa} surReessayer={recharger} />
            : jours.length === 0
            ? (
              <p className="corps">
                {/* LA VRAIE BORNE, DITE — 6 novembre 2026 : plus « les trois
                    prochaines semaines », mais le dernier jour ouvert en ligne. */}
                {serviceIds.length > 1
                  ? `Aucune journée d’ici au ${dateDite(horizon.au)} ne peut accueillir ${dit(dureeTotale)} d’affilée. Retirez un geste, ou écrivez-nous et nous poserons votre venue sur deux fois.`
                  : `Aucune heure libre d’ici au ${dateDite(horizon.au)}. Écrivez-nous, nous trouverons ensemble.`}
                <br /><a className="btn btn--plein" style={{ marginTop: 12 }} href={wa} target="_blank" rel="noopener">Parler à MND sur WhatsApp</a>
              </p>
            )
            : (
              <>
                {/* LES PROCHAINES PLACES — une touche. La Maison attribue
                    le maître : la cliente choisit un moment, pas une main. */}
                <div className="places">
                  {places.map(({ iso, place }) => {
                    /* LA REMISE DU JOUR SE MARQUE EN CUIVRE (2 novembre 2026) :
                       elle se lit avant de toucher la place ; une place limitée
                       dit son décompte (4 novembre 2026). À SON HEURE (18
                       décembre 2026) : 10 h un mercredi n'a pas la remise de
                       16 h à 18 h. */
                    const duJour = remiseDuJourDe(iso, place.heure);
                    const restent = duJour && estAPlaces(duJour) ? placesConnuesDe(remisesParJour, duJour.id, iso) : null;
                    return (
                      <button
                        type="button"
                        key={`${iso}-${place.heure}`}
                        className={`place${jour === iso && heure?.heure === place.heure ? ' est-choisie' : ''}${duJour ? ' est-offre' : ''}`}
                        aria-pressed={jour === iso && heure?.heure === place.heure}
                        aria-label={duJour ? `${jourProche(iso)} à ${place.heure}, ${duJour.title}, −${duJour.discountPct} %${restent !== null ? `, ${ditLesPlaces(restent)}` : ''}` : undefined}
                        onClick={() => prendreLaPlace(iso, place)}
                      >
                        <span>{jourProche(iso)}</span><b>{place.heure}</b>
                        {duJour && <small className="remise-du-jour">−{duJour.discountPct} %</small>}
                        {restent !== null && <small className="places-du-jour">{ditLesPlaces(restent)}</small>}
                      </button>
                    );
                  })}
                </div>
                {/* Le téléphone vit ailleurs : ces heures sont celles de Cotonou (26 novembre 2026). */}
                {aLEtranger() && <p className="legende" style={{ marginTop: 8 }}>Heures de Cotonou.</p>}
                {/* LE MOIS EN GRILLE — 6 novembre 2026 (maquette « Le calendrier
                    du site », validée) : ce mois et les trois suivants, TOUT DE
                    SUITE sous les six places, sans bouton à ouvrir. Libre en
                    indigo pâle, la remise du jour en cuivre avec son « −X % »,
                    un point cuivre à deux heures ou moins, complet barré, fermé
                    grisé et sans toucher. Le doigt glisse d'un mois à l'autre
                    (PageUp, PageDown au clavier) ; les flèches se grisent aux
                    bornes. Un jour touché ouvre SES heures juste dessous. */}
                <div
                  className="mois-du-site"
                  onTouchStart={(e) => { const t = e.touches[0]; glisse.current = t ? { x: t.clientX, y: t.clientY } : null; }}
                  onTouchEnd={(e) => {
                    const d = glisse.current;
                    glisse.current = null;
                    const t = e.changedTouches[0];
                    if (!d || !t) return;
                    const k = sensDuGlisse(t.clientX - d.x, t.clientY - d.y);
                    if (k) tourneLeMois(k);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'PageDown') { e.preventDefault(); tourneLeMois(1); }
                    else if (e.key === 'PageUp') { e.preventDefault(); tourneLeMois(-1); }
                  }}
                >
                  <div className="mois-du-site__tete">
                    <button type="button" className="mois-du-site__fleche" aria-label="Mois précédent" disabled={!fleches.precedent} onClick={() => tourneLeMois(-1)}>‹</button>
                    <p className="mois-du-site__titre" aria-live="polite">{titreDuMois(moisMontre)}</p>
                    <button type="button" className="mois-du-site__fleche" aria-label="Mois suivant" disabled={!fleches.suivant} onClick={() => tourneLeMois(1)}>›</button>
                  </div>
                  <div className="mois-du-site__semaine" aria-hidden="true">
                    {LETTRES_DE_LA_SEMAINE.map((l, i) => <span key={i}>{l}</span>)}
                  </div>
                  <div key={moisMontre} className={`mois-du-site__grille${sensDuMois > 0 ? ' vient-de-droite' : sensDuMois < 0 ? ' vient-de-gauche' : ''}`} role="group" aria-label={`Les jours de ${titreDuMois(moisMontre)}`}>
                    {grilleDuMois(moisMontre).cases.map((iso, i) => {
                      if (!iso) return <span key={`vide-${i}`} className="mois-du-site__vide" aria-hidden="true" />;
                      const leJour = etatDuJour({ iso, du: horizon.du, au: horizon.au, ferme: jourFermeALaMaison(agenda, iso), heures: heuresParJour.get(iso) ?? 0 });
                      const libre = leJour.etat === 'libre';
                      /* La remise du jour et ses places limitées, sur un jour libre seulement. */
                      const duJour = libre ? remiseDuJourDe(iso) : null;
                      const restent = duJour && estAPlaces(duJour) ? placesConnuesDe(remisesParJour, duJour.id, iso) : null;
                      return (
                        <button
                          type="button"
                          key={iso}
                          className={`mois-du-site__jour est-${leJour.etat}${duJour ? ' est-offre' : ''}${leJour.peu ? ' est-peu' : ''}${jour === iso ? ' est-choisi' : ''}`}
                          disabled={!libre}
                          aria-pressed={libre ? jour === iso : undefined}
                          aria-label={libelleDuJour({ iso, du: horizon.du, jour: leJour, remise: duJour ? { titre: [duJour.title, laPlageDite(duJour)].filter(Boolean).join(', '), pct: Number(duJour.discountPct ?? 0) } : null, places: restent !== null ? ditLesPlaces(restent) : null })}
                          onClick={() => choisirLeJour(iso)}
                        >
                          <b>{Number(iso.slice(8))}</b>
                          {duJour && <small className="remise-du-jour">−{duJour.discountPct} %</small>}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mois-du-site__legende">
                    <span><i className="mois-du-site__l-libre" aria-hidden="true" />libre</span>
                    {uneRemiseDansLHorizon && <span><i className="mois-du-site__l-offre" aria-hidden="true" />remise du jour</span>}
                    <span><i className="mois-du-site__l-peu" aria-hidden="true" />peu de places</span>
                    <span><i className="mois-du-site__l-plein" aria-hidden="true" />complet ou fermé</span>
                  </p>
                  <p className="mois-du-site__horizon">Réservations ouvertes jusqu’au {dateDite(horizon.au)}.</p>
                </div>
                {jour && (
                  <div className="heures venir" id="heures-du-jour">
                    <p className="legende" style={{ width: '100%' }}>{jourDit(jour)}</p>
                    {/* LE DÉCOMPTE DU JOUR CHOISI, en toutes lettres (4 novembre 2026),
                        lu sur ses heures (18 décembre 2026) : le bandeau dit la
                        plage, « de 16 h à 18 h ». */}
                    {offreDuJourEntier && placesDuJourEntier !== null && (
                      <p className="legende remise-du-jour" style={{ width: '100%' }}>{ditLesPlaces(placesDuJourEntier)} · {bandeauDesPlaces(offreDuJourEntier)}</p>
                    )}
                    {heuresDuJour.map((h) => {
                      /* LA REMISE SUR SES SEULES HEURES — 18 décembre 2026 : une
                         remise bornée de 16 h à 18 h se marque sur 16:00 et 17:00
                         (la grille du site va à l'heure pile), en cuivre, jamais
                         sur 10:00. Sans plage, les heures restent nues, comme
                         avant. */
                      const aLHeure = marqueLesHeures ? remiseDuJourDe(jour, h.heure) : null;
                      const choisie = heure?.heure === h.heure;
                      return (
                        <button
                          type="button"
                          key={h.heure}
                          className={`heure${choisie ? ' est-choisie' : ''}${aLHeure ? ' est-offre' : ''}`}
                          aria-pressed={choisie}
                          aria-label={aLHeure ? `${h.heure}, −${aLHeure.discountPct} %` : undefined}
                          style={aLHeure && !choisie ? { borderColor: 'var(--accent)' } : undefined}
                          onClick={() => { setErreur(null); setHeure(h); }}
                        >
                          {h.heure}
                          {aLHeure && <small className="remise-du-jour" style={{ display: 'block', ...(choisie ? { color: 'inherit' } : {}) }}>−{aLHeure.discountPct} %</small>}
                        </button>
                      );
                    })}
                  </div>
                )}
                {jour && (
                  <p className="legende" style={{ marginTop: 12 }}>
                    {dureeTotale > 0 ? `Ces heures tiennent compte de ${dit(dureeTotale)} sur place.` : ''}
                    {aLEtranger() ? ' Heure de Cotonou.' : ''}
                  </p>
                )}
              </>
            )}
          <PrevenezMoi pret={etatDesPlaces === 'pret'} agenda={agenda} horizon={horizon} heuresParJour={heuresParJour} serviceIds={serviceIds} dureeMin={dureeTotale} lourde={teteLourde(lockCountAnnonce)} aujourdhui={jourDeCotonou(minute * 60_000)} />
        </div>
      )}

      {heure && jour && (
        <form id="res-place" className="formulaire venir" onSubmit={(e) => void envoyer(e)} noValidate>
          <p className="sur">Votre place</p>
          <h3 style={{ marginBottom: 6 }}>{jourDit(jour)}, à {heure.heure}</h3>
          <p className="legende" style={{ marginTop: -2 }}>
            {choisies.length > 1 ? `${choisies.length} gestes · ` : ''}
            {dit(dureeTotale)}
            {prixTotal > 0 ? ` · ${prixFlou ? 'à partir de ' : ''}${fmtMoney(prixTotal, devise)}` : ''}
          </p>
          {!offreDuMoment && !offreDeBienvenue && offreDuJour && compte.retire > 0 && (
            estAPlaces(offreDuJour)
              ? <p className="legende remise-du-jour">{offreDuJour.title} · −{offreDuJour.discountPct} % · {placesDuChoix !== null ? ditLesPlaces(placesDuChoix) : 'place limitée'}</p>
              : <p className="legende remise-du-jour">{offreDuJour.title} · −{offreDuJour.discountPct} % · code {offreDuJour.code}</p>
          )}
          {/* UNE HEURE HORS DE LA PLAGE, UN JOUR À REMISE (18 décembre 2026) :
              le plein tarif, et la plage dite en trois mots. */}
          {horsDeLaPlage && !offreDuMoment && !offreDeBienvenue && (
            <p className="legende remise-du-jour">{remiseDeLaPlage(offreDuJourEntier)}</p>
          )}
          {sesTarifsConvenus && <p className="legende">{PHRASE_DES_TARIFS_CONVENUS}</p>}
          {/* LA DERNIÈRE PLACE EST PARTIE — 4 novembre 2026 : rien n'est posé,
              l'heure reste à elle ; elle confirme au tarif de la Maison si
              elle le veut, en voyant le prix d'abord. */}
          {placePartie && (
            <div className="place-partie" role="alert">
              <p className="erreur">{phraseDeLaPlacePartie(placePartie)}</p>
              <button type="button" className="btn btn--fort" onClick={() => { setTarifDeLaMaison(true); setPlacePartie(null); }}>{BOUTON_DU_TARIF_DE_LA_MAISON}</button>
            </div>
          )}
          {tarifDeLaMaison && <p className="legende">Au tarif de la Maison, sans remise : touchez « Réserver » pour confirmer.</p>}
          {f.avantDeVenir[besoin] && (
            <div className="avant-de-venir"><b>Avant de venir</b><p>{f.avantDeVenir[besoin]}</p></div>
          )}
          {/* POUR QUI — 11 octobre 2026 : deux têtes du même numéro à la même
              heure (une mère et sa fille) sont deux venues, pas un doublon. */}
          <div className="champ">
            <span className="champ__titre" id="res-pourqui">Pour qui ?</span>
            <div className="calibres__choix" role="group" aria-labelledby="res-pourqui">
              {f.pourQui.map(([v, t]) => (
                <button type="button" key={v} className={`calibre${pourQui === v ? ' est-choisi' : ''}`} aria-pressed={pourQui === v} onClick={() => setPourQui(v as 'moi' | 'enfant' | 'autre')}>{t}</button>
              ))}
            </div>
            {pourQui !== 'moi' && <small>{f.pourQuiAide}</small>}
          </div>
          {/* LA CIVILITÉ — 13 octobre 2026 : « la réservation du site suppose
              que tout le monde est Madame » (Yéman). La sienne, celle de qui
              écrit le prénom ci-dessous ; la Maison écrit « Monsieur … ». */}
          <div className="champ">
            <span className="champ__titre" id="res-civilite">{f.civilite}</span>
            <div className="calibres__choix" role="group" aria-labelledby="res-civilite">
              {CIVILITES.map(({ cle, dit: mot }) => (
                <button type="button" key={cle} className={`calibre${civilite === cle ? ' est-choisi' : ''}`} aria-pressed={civilite === cle}
                  onClick={() => { setCivilite(cle); if (civiliteManque) { setCiviliteManque(false); setErreur(null); } }}>{mot}</button>
              ))}
            </div>
            {civiliteManque && <small role="alert">{f.erreurCivilite}</small>}
          </div>
          {/* LE PRÉNOM ET LE NOM, CHACUN SA CASE — 15 octobre 2026 : « créer
              des cases séparées pour le nom et le prénom » (Yéman). Le numéro
              passe dessous, sur toute la largeur. */}
          <div className="deux-champs">
            <div className="champ"><label htmlFor="res-prenom">{f.prenom}</label><input id="res-prenom" name="prenom" autoComplete="given-name" value={prenom} onChange={(e) => setPrenom(e.target.value)} /></div>
            <div className="champ"><label htmlFor="res-nom">{f.nom}</label><input id="res-nom" name="nom" autoComplete="family-name" value={nom} onChange={(e) => setNom(e.target.value)} /></div>
          </div>
          <div className="champ">
            <label htmlFor="res-numero">{f.numero}</label>
            {/* L'INDICATIF, +229 par défaut et modifiable — 11 octobre 2026 : un
                numéro français tapé sans indicatif devenait un faux numéro
                béninois, et la confirmation partait vers personne. */}
            <div className="numero">
              <select className="indicatif" aria-label="Indicatif du pays" value={pays} onChange={(e) => setPays(e.target.value)}>
                <optgroup label="Les plus fréquents">
                  {FREQUENTS.map((p) => <option key={p.name} value={p.name}>{p.dial} {p.name}</option>)}
                </optgroup>
                <optgroup label="Tous les pays">
                  {AUTRES_PAYS.map((p) => <option key={p.name} value={p.name}>{p.dial} {p.name}</option>)}
                </optgroup>
              </select>
              <input id="res-numero" name="numero" inputMode="tel" autoComplete="tel-national" placeholder={f.numeroExemple} value={numero} onChange={(e) => { setNumero(e.target.value); setNumeroInvalide(false); }} required aria-invalid={numeroInvalide || undefined} aria-describedby={numeroInvalide ? 'res-erreur' : 'res-numero-aide'} />
            </div>
            <small id="res-numero-aide">{f.numeroAide}</small>
          </div>
          {court && (code || codeOuvert) && <div className="bloc-code">{blocDuCode}</div>}
          {motOuvert || mot
            ? (
              <div className="champ">
                {diag && mot === diag.resume ? (
                  <div className="diag-joint">
                    <label htmlFor="res-mot">Votre diagnostic, joint à la demande</label>
                    <button type="button" className="btn btn--lien" onClick={() => { setMot(''); oublieLeDiagnostic(); }}>Retirer</button>
                  </div>
                ) : <label htmlFor="res-mot">Un mot, si vous voulez</label>}
                <textarea id="res-mot" name="mot" rows={diag && mot === diag.resume ? 3 : 2} value={mot} onChange={(e) => setMot(e.target.value)} />
              </div>
            )
            : null}
          {(!motOuvert && !mot) || (court && !code && !codeOuvert) ? (
            <p className="ajouts">
              {!motOuvert && !mot && <button type="button" className="btn btn--lien" onClick={() => setMotOuvert(true)}>Ajouter un mot</button>}
              {court && !code && !codeOuvert && <button type="button" className="btn btn--lien" onClick={() => setCodeOuvert(true)}>J’ai un code</button>}
            </p>
          ) : null}
          <button className="btn btn--plein" type="submit" disabled={envoi}>{envoi ? 'Réservation en cours' : 'Réserver'}</button>
          {/* LA PHRASE VAUT LA CASE (maquette validée le 29 septembre) : le
              bouton dit ce qu'il autorise, et rien d'autre. */}
          <p className="legende">En réservant, vous acceptez que la Maison vous écrive sur WhatsApp pour ce rendez-vous. Rien à payer aujourd’hui, le règlement se fait à la Maison.</p>
          {erreur && <p className="erreur" id="res-erreur" role="alert">{erreur}</p>}
        </form>
      )}
      {/* LA BARRE DU TOTAL, collante au bas de l'écran tant que la réservation
          se lit (3 novembre 2026). Rien avant le premier geste. */}
      {barre && (
        <div className="barre-du-total" role="status" aria-live="polite" aria-atomic="true" data-texte={texteDeLaBarre(barre)}>
          <span className="barre-du-total__gestes">{barre.gestes}{barre.duree ? ` · ${barre.duree}` : ''}</span>
          <b className="barre-du-total__prix">{barre.prix}</b>
        </div>
      )}
    </div>
  );
}

/* ── LA PORTE AVANT LE CALENDRIER — 22 septembre 2026 ────────────────────
   « Prendre rendez-vous », le bouton le plus visible du site, arrivait ici
   sans parcours ; et sans parcours, `porteDuBesoin` tranche « consultation ».
   Une cliente qui a des locks et veut un entretien ne pouvait pas réserver
   depuis ce bouton, et rien ne le lui disait. On demande d'abord où elle en
   est : trois réponses, chacune mène au bon endroit. Un clic de plus, zéro
   impasse. Le calendrier lui-même ne change pas : il vit dans `Calendrier`,
   avec tous ses crochets, et n'est monté qu'une fois le parcours connu. */
/* L'INVITATION — 28 septembre 2026 (carte de marraine validée). L'amie qui
   a scanné une carte arrive ici avec le code posé ; la fonction rend le
   PRÉNOM de la marraine (rien d'autre), et la page l'accueille par lui.
   Depuis le 9 octobre, la bannière ne paraît que pour le code d'une Graine,
   reconnu par le serveur ; un ancien code ne l'ouvre plus. */
function BanniereDInvitation() {
  const [c] = useState(codeDeLAdresse);
  const qui = invitationDe(useInvitation(c));
  if (!qui) return null;
  return (
    <div className="invitation sombre" role="note">
      <p className="sur">Une invitation</p>
      <p className="invitation__titre">
        {qui.remise ? `${qui.prenom} vous offre −${qui.remise.pct} % sur vos soins d’entretien.` : `${qui.prenom} vous offre la Maison.`}
      </p>
      <p className="invitation__ligne">
        {qui.remise
          ? 'À votre première visite : la remise se voit sur chaque soin concerné, au moment de choisir.'
          : qui.cadeau
            ? `Votre cadeau de bienvenue vous attend à votre première visite : ${qui.cadeau}.`
            : 'Votre cadeau de bienvenue vous attend à votre première visite.'}
        {' '}Son code est déjà posé.
      </p>
    </div>
  );
}

/* LA PORTE S'EFFACE POUR CELLE QUI REVIENT — 29 septembre 2026 : le
   téléphone qui a déjà réservé un entretien va droit au calendrier, où sa
   dernière venue l'attend. Une consultation ne se retient pas : elle se
   repose, elle ne se refait pas. */
const besoinDeLaMemoire = (): Besoin | '' => {
  const m = memoireDuSite();
  return m && m.besoin === 'entretien' ? 'entretien' : '';
};

export default function Reserver({ besoin: besoinInitial, initiales }: Props) {
  const [besoin, setBesoin] = useState<Besoin | ''>(
    (besoinInitial && besoinInitial !== 'inconnu' ? besoinInitial : '') || besoinDeLAdresse() || besoinDeLaMemoire() || besoinInitial || '',
  );
  /* CHANGER DE PORTE — 11 octobre 2026 : une fois le chemin choisi, rien ne
     ramenait à la question sans retaper l'adresse. L'adresse perd son
     parcours, garde le code. */
  const surLaPorte = () => {
    const codePose = codeDeLAdresse();
    try { history.replaceState(null, '', `${location.pathname}${codePose ? `?code=${encodeURIComponent(codePose)}` : ''}`); } catch { /* sans histoire */ }
    setBesoin('');
  };
  if (besoin && besoin !== 'inconnu') return <><BanniereDInvitation /><SejourDuRetour /><Calendrier besoin={besoin} initiales={initiales} surLaPorte={surLaPorte} /></>;
  /* LE CODE PASSE LA PORTE — 9 octobre 2026. L'amie qui arrive de /m/ porte
     `?code=` sans parcours ; « entretien » réécrivait l'adresse en
     `?besoin=` seul, et le calendrier, qui relit l'adresse en montant, ne
     trouvait plus le code que la bannière disait « déjà posé ». */
  const choisit = (o: OffreDeLaMaison) => {
    mesure('parcours_choisi', { parcours: o.besoin, chemin: `porte-${o.cle}` });
    const codePose = codeDeLAdresse();
    try { history.replaceState(null, '', `${location.pathname}?besoin=${o.besoin}${o.famille ? `&famille=${o.famille}` : ''}${codePose ? `&code=${encodeURIComponent(codePose)}` : ''}`); } catch { /* sans histoire, tant pis */ }
    setBesoin(o.besoin);
  };
  /* PLUS DE RAPPEL SOUS LA PORTE — 15 octobre 2026. « Pour votre enfant, ou
     si vous préférez qu'on vous appelle : laissez votre numéro » : « retirer
     cette phrase » (Yéman). L'enfant se dit dans « Pour qui ? », au moment
     de la place ; le rappel garde sa page, ouverte par « Me faire rappeler ». */
  return (
    <>
    <BanniereDInvitation />
    <SejourDuRetour />
    {/* LES OFFRES, À PARTIR DE LA SITUATION — 1er décembre 2026. « Réserver »,
        le bouton le plus visible du site, arrive ici sans offre choisie : la
        cliente y lit les six situations de la Maison, à la première personne,
        et chacune ouvre son calendrier (la consultation pour une création,
        une réparation ou un enfant ; les gestes pour l'entretien, les soins,
        la couleur). Les trois réponses du 22 septembre y sont toujours ; les
        soins, la couleur et MND Kids les ont rejointes. Celle qui hésite a
        sa porte : la consultation en cinq questions. */}
    <div className="porte-rdv" role="group" aria-labelledby="porte-rdv-titre">
      <h3 id="porte-rdv-titre">Quelle est votre situation ?</h3>
      <p className="porte-rdv__intro">Choisissez l’offre qui vous correspond : ses créneaux s’ouvrent aussitôt.</p>
      {OFFRES_DE_LA_MAISON.map((o) => (
        <button type="button" key={o.cle} className="porte-rdv__choix" onClick={() => choisit(o)}>
          <em>« {o.situation} »</em>
          <span>{o.nom}</span>
          <small>{o.porte}</small>
        </button>
      ))}
      <div className="porte-rdv__aide">
        <b>Vous hésitez sur le bon rendez-vous ?</b>
        <p>Cinq questions sur vos locks, puis la Maison vous propose votre rendez-vous.</p>
        <a className="btn" href={`${import.meta.env.BASE_URL}consultation/`} onClick={() => mesure('parcours_choisi', { parcours: 'inconnu', chemin: 'porte-aide' })}>M’aider à choisir</a>
      </div>
    </div>
    </>
  );
}
