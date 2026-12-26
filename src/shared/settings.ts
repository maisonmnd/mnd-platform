import { createStore, useStore } from './store';
import type { Plan } from './bascule-des-caisses-pur';
import type { ReglagesMndPay } from './mnd-pay-pur';
import type { FraisDesMoyens } from './frais-des-moyens-pur';
import type { FraisALaChargeDeLaMaison } from './marge-reelle-pur';
import type { ReglagesDuDossierComptable } from './dossier-comptable-pur';
import type { ReglagesRelances } from './relances-pur';
import type { ReglagesDictee } from './dictee-pur';
import type { ReglagesAssistants } from './assistants-pur';
import type { ReglagesDuLivre } from './maison-intelligente-pur';
import type { ReglagesDeLEquipeDuMatin } from './equipe-du-matin-pur';
import type { ReglageDuRetour } from './retour-au-pays-pur';

/* Paramètres de la Maison — persistés en localStorage (clé `mnd_settings`).
   Jours & heures d'ouverture, bascules de rituel/notifications, et les liens
   d'automatisation insérés tels quels dans les envois WhatsApp / SMS. */

export type DayHours = { key: string; label: string; open: string; close: string; closed: boolean };

export type Automations = {
  momoLink: string;
  mapsLink: string;
  reviewLink: string;
  itineraire: string;
};

/** L'INTERRUPTEUR D'UNE TOURNÉE DU SERVEUR — 26 décembre 2026 (la fête de
    couronne, les rappels d'échéance). Le serveur ne lit que `actif === true` ;
    `par` et `le` disent qui l'a touché, et quand. Absent = fermée. */
export type ReglageDUneTournee = { actif?: boolean; par?: string; le?: string };

export type Settings = {
  /** ══ LES SEUILS DES PALIERS — 16 septembre 2026 ═══════════════════
      Maquette `maquette-les-trois-paliers.html`. Ce qui fait monter une
      cliente d'un palier, lu sur son carnet (`shared/paliers.ts`). Absent =
      les seuils proposés le 16 septembre ; un seuil absurde retombe dessus. */
  paliers?: Partial<import('./paliers').SeuilsDePalier>;
  /** UNE MAIN NON HABILITÉE SUR UN ACTE : avertir (défaut) ou refuser. Le
      réglage « strict » existe pour le jour où l'équipe grandit. */
  paliersStrict?: boolean;

  /* ══ LES RÉGLAGES DU FIL — 14 septembre 2026 ═══════════════════════
     Maquette `public/maquette-rattraper-un-message.html`, validée. Trois
     réglages, et chacun répond à une objection qui viendra du comptoir. */

  /** LES SECONDES DE RETENUE avant qu'un message quitte la Maison.
      Absent = huit, le temps du réflexe. Zéro coupe la retenue pour qui la
      trouve pénible : c'est un confort, pas une règle de sécurité. */
  retenueSecondes?: number;

  /** LES DEUX COCHES BLEUES. Marquer lu rassure la cliente — elle attend au
      lieu de réécrire — mais lui montre aussi qu'on l'a lue SANS répondre, ce
      qui se retourne contre la Maison un soir de rush. Absent = on marque lu,
      puisque c'est ce qui a été demandé. */
  cochesBleues?: boolean;

  /** LA SONNETTE. Absent = elle sonne. Le compte de la cloche, lui, ne se
      coupe jamais : c'est le SON qu'on éteint, pas l'information. */
  sonnette?: boolean;

  /** ── LE VERROU DES CAISSES — 22 août 2026 ──────────────────────
      « Mettre un code de sécurité avant d'ouvrir tout l'onglet caisse. »

      L'EMPREINTE, JAMAIS LE CODE — même règle que les caisses discrètes : on
      n'écrit que le SHA-256, et il n'existe en clair nulle part. Absent = pas
      de verrou, et l'écran s'ouvre comme avant : personne ne se retrouve
      enfermé dehors par une mise à jour.

      Le verrou vaut pour la SÉANCE : il se repose au rechargement. Et il ne
      remplace pas les droits — un compte qui n'a pas accès aux finances ne
      verra jamais cet écran, code ou pas. */
  codeCaissesHash?: string;
  /** Le même verrou pour le Coffre-fort — 22 août 2026. */
  codeCoffreHash?: string;
  /** Le même verrou pour les Prêts — 23 août 2026. Trois écrans, une seule
      mécanique : ce qui se recopie se corrige trois fois. */
  codePretsHash?: string;
  /** LE DÉPART DES CAISSES — 4 octobre 2026. « Je commence une nouvelle
      comptabilité à partir du 1er octobre. Le reste sera des corrections du
      passé » (Yéman). Un mois 'AAAA-MM' : les soldes des caisses ne comptent
      que les mouvements de ce mois et après, à partir de leur solde
      d'ouverture. Avant : l'historique reste lisible, il ne bouge plus aucun
      solde. Absent : les caisses comptent depuis toujours, comme avant. */
  caissesDepuis?: string;
  /** LA BASCULE D'OCTOBRE — 4 octobre 2026 : faite le…, et le départ des
      caisses qu'il y avait avant elle (pour le retour en arrière). Posée, le
      coffre repart lui aussi du mois de départ. */
  /* LE PLAN APPLIQUÉ, gardé avec elle — 10 octobre 2026 (revue). « Les
     déplacer » repartait d'un plan neuf qui oubliait les choix faits (une
     caisse gardée comme Banque redevenait ancienne, « La Banque » naissait à
     0). Absent sur la bascule du 4 octobre : il se reconstruit alors depuis
     les caisses (voir `planDeLaBasculeFaite`).
     UN PLAN PAR BRANCHE (reprise de la revue, même jour) : la bascule
     s'applique branche par branche, et ses destins portent des noms de
     caisses. Un seul plan pour la Maison aurait servi à une deuxième branche
     les caisses de la première. Clé : l'identifiant de la branche. */
  basculeDesCaisses?: { le: string; depuisAvant?: string; plans?: Record<string, Plan> };
  toggles: Record<string, boolean>;
  hours: DayHours[];
  automations: Automations;
  /** Acompte proposé par défaut (%) quand on ajoute une prestation à la table
      ci-dessous. Sert aussi de repli pour les réglages d'avant le taux par
      prestation. Ce n'est PLUS le taux appliqué : chaque prestation porte le sien. */
  onlineDepositPct: number;
  /** Acompte PAR PRESTATION : id de prestation → pourcentage (0–100).
      Une prestation absente de la table n'exige aucun acompte ; table vide =
      aucun acompte nulle part. */
  depositPctByService?: Record<string, number>;
  /** @deprecated Ancienne liste — toutes les prestations au taux global.
      Encore lue en repli tant que des réglages d'avant la bascule circulent. */
  depositServiceIds?: string[];
  /** LA SAISON DU RETOUR AU PAYS (26 novembre 2026, shared/retour-au-pays-pur) :
      ses fenêtres, son acompte (absent : la règle ci-dessus), une attention.
      Absente : les fenêtres par défaut, sans acompte propre. */
  saisonDuRetour?: ReglageDuRetour & { modifieLe?: string; modifiePar?: string };
  /** Frais de livraison à domicile (XOF). Lu par Ma Couronne · Gamme. */
  deliveryFeeXof: number;
  /** Ouvre l'encaissement en devise étrangère à la Caisse. Exceptionnel : on
      l'active le temps d'une facture, puis on le referme — d'où une bascule et
      non un réglage permanent. */
  fxEnabled?: boolean;
  /** LA CAPACITÉ DU CALENDRIER (réservation en ligne). Au-delà du plafond, Ma
      Couronne ne propose plus de créneau ce jour-là, même si des heures
      restent — la maison garde son souffle. 0 ou absent = illimité. Le
      comptoir, lui, n'est jamais bridé : poser un RDV à la main reste un
      geste du personnel, qui voit son carnet. */
  maxRdvParJourMaitre?: number;
  maxRdvParJourMaison?: number;
  /** LE BARÈME DES TRANCHES, SUSPENDU — 17 août 2026, demande de Yéman :
      « si je décide de suspendre le barème et rajouter des ateliers ou des
      prestations, besoin d'avoir la main ».

      SUSPENDRE, PAS EFFACER : les coefficients restent écrits sur la page du
      Juste Prix, intacts, et reprennent tels quels quand elle rallume. Le
      temps de remanier le catalogue, aucune prestation ne suit plus la taille
      de la couronne — les prix sont ceux du catalogue, nus.

      Ce que la suspension NE touche pas, et c'est voulu : le coefficient
      personnel d'une cliente et ses prix fermes (ce sont des accords avec
      ELLE, pas un barème), ni les prestations au lock ou au calibre (leur prix
      vient du comptage ou du plancher de tranche, jamais d'un coefficient). */
  baremeSuspendu?: boolean;
  /** MND PAY — 16 octobre 2026 (maquette UigU1Rr5…) : la caisse qui demande
      le paiement au téléphone de la cliente et le voit confirmé par FedaPay.
      Éteint tant que le compte FedaPay n'est pas ouvert et ses clés posées. */
  mndPay?: ReglagesMndPay;
  /** LES FRAIS DES MOYENS DE PAIEMENT — 22 novembre 2026 : ce que la direction
      a posé dans Paramètres › Paiements (voir frais-des-moyens-pur.ts). Le
      serveur collecte-mtn lit `mtnAjoutePct` et `mtnRetenuPct` ici. */
  frais?: FraisDesMoyens;
  /** LA MARGE RÉELLE — 2 décembre 2026 (audit B9) : la part des frais de
      chaque moyen que la Maison paie elle-même, en pour cent, posée par la
      direction au Juste Prix. Absente : 0 (voir marge-reelle-pur.ts). */
  fraisALaChargeDeLaMaison?: FraisALaChargeDeLaMaison;
  /** LE DOSSIER COMPTABLE — 3 décembre 2026 (audit B14) : les cotisations
      inscrites chaque mois (absent : éteint) et les comptes que la direction
      a corrigés (voir dossier-comptable-pur.ts). */
  dossierComptable?: ReglagesDuDossierComptable;
  /** LES RELANCES DES FACTURES — 18 octobre 2026 (maquette 4Hn8FWmp…) :
      allumées par la direction, le jour du lancement, et le rattrapage des
      trente jours d'avant validé une fois. La tournée du serveur les lit. */
  relances?: ReglagesRelances;
  /** LA CLÔTURE DE GRENAT — 4 novembre 2026 (maquette 9KCMgAb1…) : les heures
      (du salon) où Grenat relit la journée, deux au plus, de 8 h à 23 h ;
      absent = 15 h et 19 h. La fonction `cloture-du-jour` les lit
      (`heuresDeLaCloture`, cloture-du-jour-pur.ts). La direction seule les
      règle, dans Paramètres › Heures et jours. */
  cloture?: { heures?: number[] };
  /** LE CAISSIER DE GRENAT — 13 novembre 2026 (shared/le-caissier-pur.ts) :
      allumé par défaut (`actif` absent = oui). La fonction `cloture-du-jour`
      le lit à chaque passage (`reglagesDuCaissier`). La direction seule le
      règle, dans Paramètres › Heures et jours. Le délai de la facture seule
      (`factureApresMin`) n'existe plus depuis le 14 novembre 2026 : aucune
      facture ne part sans la direction. */
  caissier?: { actif?: boolean };
  /** LE BUREAU D'OPALE — 25 décembre 2026 (shared/bureau-d-opale-pur.ts) :
      la routine serveur (la fonction `cloture-du-jour`, moment « bureau »,
      cron 0305, chaque heure de 7 h à 20 h). `mode` absent = « essai » : elle
      lit, juge, écrit son compte rendu, et ne touche à rien (activation
      progressive) ; « actif » : elle fait seule les gestes sûrs (honoré,
      relier, le reçu, la question à l'équipe) ; « eteint » : rien. Le panneau
      du bureau au Trône vit quel que soit le mode. `emissionSeule` (choix
      O03) : Opale émet seule, au Trône, la facture d'un prix sûr ; absent =
      non, elle la propose et attend « Valider ». La direction seule règle,
      dans le panneau du bureau. */
  bureau?: { mode?: 'essai' | 'actif' | 'eteint'; emissionSeule?: boolean };
  /** OPALE AU TRÔNE — 15 décembre 2026 (shared/opale-au-trone-pur.ts) :
      allumée par défaut (`actif` absent = oui). Les consignes écrites à Opale
      sont lues et faites par la fonction `assistants-maison` (cron chaque
      minute, 0292), sans l'ordinateur. Éteinte : elles attendent l'Opale de
      l'ordinateur, comme avant. La direction seule la règle, dans Les
      assistants, sous « Écrire à un assistant ». */
  opaleAuTrone?: { actif?: boolean };
  /** LA DICTÉE MND — 31 octobre 2026 (maquette F7LksMC3…) : les mots de la
      Maison, le mode et le modèle par défaut, l'empreinte du jeton de la
      Dictée du bureau, et depuis le 2 novembre 2026 celle de chaque autre
      ordinateur (`postes`). La fonction `dictee-au-propre` les lit. */
  dictee?: ReglagesDictee;
  /** LES ASSISTANTS RELIÉS — 31 octobre 2026 (maquette TtHPKpjC…) : le rythme
      des passages (du jour et, depuis le 2 novembre 2026, du soir), les
      heures de veille, le silence avant d'avertir, la durée d'une place
      tenue. La fonction `assistants-maison`, le chien de garde de
      push-notify et l'écran « Les assistants » les lisent. */
  assistants?: ReglagesAssistants;
  /** LE LIVRE DES CRÉDITS — 2 novembre 2026 (la Maison intelligente) : le
      plafond de chaque professionnel en dollars par mois, dans les 200 $ de
      l'abonnement, et le seuil d'alerte. Lu par l'écran « Les assistants » et
      par Saphir (Conseil du matin) ; réglé par un souverain. */
  livreDesCredits?: ReglagesDuLivre;
  /** L'ÉQUIPE DU MATIN — 21 novembre 2026 : qui reçoit la journée à 6 h,
      comment Perle l'appelle, qui répond « À 9 h » ou « À 10 h », et
      l'heure au-delà de laquelle la réponse ne vaut plus. Lu par la
      fonction `equipe-du-matin` ; réglé dans les Réglages de Perle. */
  equipeDuMatin?: ReglagesDeLEquipeDuMatin;
  /** LA FÊTE DE COURONNE — 26 décembre 2026 : l'interrupteur de la tournée (voir `ReglageDUneTournee`)
      `fete-de-couronne` (au jour anniversaire de la Première Couronne d'un
      enfant, un mot aux parents). Absent = FERMÉE : rien ne part tant que la
      direction ne l'ouvre pas, dans les Réglages de Perle. La fonction ne lit
      que `actif === true` ; `par` et `le` disent qui a touché l'interrupteur. */
  feteDeCouronne?: ReglageDUneTournee;
  /** LES RAPPELS D'ÉCHÉANCE — 26 décembre 2026 : l'interrupteur de la tournée
      `rappels-d-echeance` (la veille de chaque échéance d'abonnement, et le
      prix revu après le comptage). Absent = FERMÉS. */
  rappelsDEcheance?: ReglageDUneTournee;
  /** LA SAISON DES FÊTES — 29 novembre 2026 : les lundis de décembre ouverts,
      la fermeture de janvier et sa reprise le 6, posés chaque année dans les
      journées exceptionnelles (`shared/saison-des-fetes-pur`). Absent = le
      mode par défaut, actif. */
  saisonDesFetes?: import('./saison-des-fetes-pur').SaisonDesFetes;
  /** LES ABSENCES — 1er décembre 2026 (audit B4, shared/annulations-pur) :
      sur combien de mois on les compte, à partir de combien, et le taux
      d'acompte proposé d'office ensuite. Le taux n'a PAS de défaut : c'est
      la décision de la direction. Absent : 12 mois, 2 absences, aucun taux. */
  regleDesAbsences?: import('./annulations-pur').ReglageDesAbsences;
};

/** Créneaux d'ouverture proposés — repris du prototype. */
export const HOUR_OPTIONS = [
  '07h00', '07h30', '08h00', '08h30', '09h00', '09h30', '10h00', '10h30', '11h00',
  '12h00', '13h00', '14h00', '15h00', '16h00', '17h00', '18h00', '18h30', '19h00',
  '19h30', '20h00', '20h30', '21h00', '22h00',
];

export const DEFAULT_HOURS: DayHours[] = [
  { key: 'lun', label: 'Lundi', open: '09h00', close: '19h00', closed: false },
  { key: 'mar', label: 'Mardi', open: '09h00', close: '19h00', closed: false },
  { key: 'mer', label: 'Mercredi', open: '09h00', close: '19h00', closed: false },
  { key: 'jeu', label: 'Jeudi', open: '09h00', close: '20h00', closed: false },
  { key: 'ven', label: 'Vendredi', open: '09h00', close: '20h00', closed: false },
  { key: 'sam', label: 'Samedi', open: '08h00', close: '20h00', closed: false },
  { key: 'dim', label: 'Dimanche', open: '10h00', close: '16h00', closed: true },
];

export const DEFAULT_SETTINGS: Settings = {
  toggles: {
    rappel: true,
    acompte: true,
    notifRdv: true,
    notifStock: true,
    notifPaie: true,
    notifCercle: false,
    auth: true,
    sauvegarde: true,
    export: true,
  },
  hours: DEFAULT_HOURS,
  automations: { momoLink: '', mapsLink: '', reviewLink: '', itineraire: '' },
  onlineDepositPct: 30,
  depositServiceIds: [],
  deliveryFeeXof: 2000,
};

/** Fraction d'acompte (0–1) exigée en ligne — défaut 30 %. */
export const onlineDepositRate = (): number => {
  const pct = settingsStore.get().onlineDepositPct;
  return typeof pct === 'number' && pct >= 0 && pct <= 100 ? pct / 100 : 0.3;
};

/** Pourcentage d'acompte d'UNE prestation. 0 = aucun acompte exigé. */
export const depositPctFor = (serviceId: string): number => {
  const s = settingsStore.get();
  const map = s.depositPctByService;
  if (map && serviceId in map) {
    const p = map[serviceId];
    return typeof p === 'number' && p > 0 && p <= 100 ? p : 0;
  }
  /* Repli — réglages d'avant le taux par prestation : la liste + le taux global. */
  if (s.depositServiceIds?.includes(serviceId)) {
    const g = s.onlineDepositPct;
    return typeof g === 'number' && g > 0 && g <= 100 ? g : 30;
  }
  return 0;
};

/** Fraction (0–1) d'acompte d'une prestation. */
export const depositRateFor = (serviceId: string): number => depositPctFor(serviceId) / 100;

/** Une prestation exige-t-elle un acompte ? */
export const serviceRequiresDeposit = (serviceId: string): boolean => depositPctFor(serviceId) > 0;

/** Ids des prestations qui exigent un acompte (vide = aucune). */
export const depositServiceIds = (): string[] => {
  const s = settingsStore.get();
  const map = s.depositPctByService;
  if (map) return Object.keys(map).filter((id) => depositPctFor(id) > 0);
  return s.depositServiceIds ?? [];
};

/** Acompte dû pour un panier — chaque prestation à SON taux, remise répercutée.
    Source unique de la règle : Ma Couronne et Le Trône doivent tomber d'accord. */
export function depositForServices(
  items: { id: string; priceXof: number }[],
  discountPct = 0,
): number {
  const f = 1 - (discountPct || 0) / 100;
  return Math.round(items.reduce((n, s) => n + s.priceXof * f * depositRateFor(s.id), 0));
}

/** Frais de livraison à domicile (XOF) — défaut 2 000 F ; 0 = livraison gratuite. */
export const deliveryFee = (): number => {
  const n = settingsStore.get().deliveryFeeXof;
  return typeof n === 'number' && n >= 0 ? Math.round(n) : 2000;
};

export const settingsStore = createStore<Settings>('mnd_settings', DEFAULT_SETTINGS);

export function useSettings() {
  return useStore(settingsStore);
}

/* ---------- Heures d'ouverture résolues (partagé Trône ↔ Ma Couronne) ---------- */

/** '09h30' → minutes depuis minuit. Vit dans `agenda-pur.ts` (17 septembre
    2026), d'où le site public le lit sans tirer la couche de données. */
export { hourToMin } from './agenda-pur';
import { hourToMin as _hourToMin, ouvertureDuJour } from './agenda-pur';

/** Fenêtre d'ouverture d'une date ISO — la disponibilité de réservation la
    respecte, EXCEPTIONS COMPRISES : « deux sources d'horaires pour une seule
    maison, c'est une de trop » — la fermeture exceptionnelle saisie pour la
    paie ferme AUSSI la réservation en ligne (celle de la Maison ; celles d'une
    personne restent l'affaire du pointage). */
export function openingForIso(dateIso: string): { closed: boolean; openMin: number; closeMin: number } {
  /* LE CALCUL EST AILLEURS, et c'est voulu : le site public le lit aussi, et
     il ne peut pas importer ce fichier (qui tire la synchronisation). Ici,
     on ne fait que lui passer les murs de la Maison. */
  return ouvertureDuJour(dateIso, settingsStore.get().hours, exceptionsHorairesStore.get());
}
void _hourToMin;

/* ══ LE VERROU DU JOUR FERMÉ — 5 septembre 2026 ═════════════════════
   « Je ne sais pas comment il a pu prendre RDV le lundi 12 octobre puisque le
   salon est fermé » (Yéman).

   LE CALENDRIER DE MA COURONNE JUGEAIT DÉJÀ (`creneauxDuJour` rend zéro
   créneau un jour fermé), MAIS RIEN NE JUGEAIT AU MOMENT D'ÉCRIRE. Entre les
   deux, tout peut arriver : des horaires pas encore descendus du serveur, une
   date pré-remplie qui n'est jamais passée par le calendrier, un retour en
   arrière du navigateur sur un écran vieux d'une minute. Un écran qui propose
   bien et n'empêche rien finit toujours par laisser passer.

   DEUX GARDES, ET LE SECOND COMPTE PLUS QUE LE PREMIER :

   ① `joursFermesParmi` relit l'ouverture réelle de chaque date, juste avant
     d'écrire. C'est le dernier mot, et il ne dépend d'aucun état d'écran.

   ② `horairesDescendus` dit si les horaires de LA MAISON sont arrivés, ou si
     l'on raisonne encore sur ceux de naissance — où le lundi est OUVERT. Sans
     lui, le premier garde bénirait un lundi fermé en toute bonne foi. */
export const joursFermesParmi = (isos: readonly string[]): string[] =>
  [...new Set(isos.filter((iso) => iso && openingForIso(iso).closed))];

/** Les horaires de la Maison sont-ils descendus, ou lit-on ceux de naissance ?
    Sans backend, ils le sont d'office : il n'y a rien à attendre. */
export const horairesDescendus = (): boolean => documentDescendu('mnd_settings');

/** LE PROCHAIN JOUR OÙ LA PORTE S'OUVRE, à partir d'une date incluse.

    Proposer une autre date en repartant du jour fermé lui-même ferait tomber
    la proposition une semaine plus tard sur le même mur. Quatorze essais : deux
    semaines fermées d'affilée n'existent pas, et si elles existaient, mieux
    vaut rendre la date de départ que boucler sans fin. */
export const prochainJourOuvert = (isoDepart: string): string => {
  /* LE LENDEMAIN SE CALCULE EN HEURE LOCALE, JAMAIS PAR `toISOString`. Minuit
     local à Cotonou (UTC+1) vaut 23 h la veille en UTC : la date « avancée »
     retombait sur celle d'hier, la boucle tournait quatorze fois sur le même
     jour fermé et rendait le jour de départ. Le harnais l'a vu ; au comptoir
     on aurait seulement trouvé que le bouton ne proposait rien. */
  const lendemain = (iso: string): string => {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + 1);
    const mois = String(d.getMonth() + 1).padStart(2, '0');
    const jour = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mois}-${jour}`;
  };
  let iso = isoDepart;
  for (let i = 0; i < 14; i += 1) {
    if (!openingForIso(iso).closed) return iso;
    iso = lendemain(iso);
  }
  return isoDepart;
};

/* ---------- Exceptions d'horaires — UNE date, des heures à part ----------
   Déménagées ici depuis la paie (equipe/payroll) le 12 août : le calendrier
   de réservation doit les lire aussi, et Ma Couronne ne peut pas importer un
   module du Trône. Une exception SANS `staffId` vaut pour toute la Maison —
   c'est elle que la réservation respecte ; avec `staffId`, elle ne parle
   qu'au pointage. La clé du document ne change pas. */
export type HoraireException = {
  id: string;
  date: string;       // AAAA-MM-JJ
  staffId?: string;   // absent = toute la Maison
  open?: string;
  close?: string;
  closed?: boolean;
  note?: string;
};
export const exceptionsHorairesStore = createStore<HoraireException[]>('mnd_horaires_exceptions', []);
export const useExceptionsHoraires = () => useStore(exceptionsHorairesStore);

/** L'horaire qui s'applique VRAIMENT à une personne un jour donné (paie). */
export const horaireEffectif = (
  date: string,
  staffId: string | undefined,
  semaine: Record<string, { open: string; close: string; closed: boolean }>,
  exceptions: HoraireException[],
  jourDeLaSemaine: (d: string) => string,
): { open: string; close: string; closed: boolean; exception?: HoraireException } => {
  const base = semaine[jourDeLaSemaine(date)] ?? { open: '09h00', close: '19h00', closed: false };
  const duJour = exceptions.filter((e) => e.date === date);
  /* Le plus précis d'abord : la personne, puis la Maison. */
  const ex = duJour.find((e) => e.staffId && e.staffId === staffId) ?? duJour.find((e) => !e.staffId);
  if (!ex) return base;
  return {
    open: ex.open?.trim() || base.open,
    close: ex.close?.trim() || base.close,
    closed: ex.closed ?? base.closed,
    exception: ex,
  };
}

/* ---------- Marque & thème ---------- */
export type Brand = {
  accent: string;
  mono: string;
  verbe: string;
};

export const DEFAULT_ACCENT = '#B97A4A';
export const DEFAULT_VERBE = 'Le cheveu est une couronne. Nous en sommes les orfèvres.';

export const DEFAULT_BRAND: Brand = {
  accent: DEFAULT_ACCENT,
  mono: 'copper',
  verbe: DEFAULT_VERBE,
};

export const brandStore = createStore<Brand>('mnd_brand', DEFAULT_BRAND);

export function useBrand() {
  return useStore(brandStore);
}

import { bindDocument, documentDescendu } from './sync';
bindDocument(settingsStore, 'mnd_settings');
bindDocument(brandStore, 'mnd_brand');
bindDocument(exceptionsHorairesStore, 'mnd_horaires_exceptions');
