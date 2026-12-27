import { rouvreLaGammeDuRituel, rouvreLeRepasDeLaPiece } from '../../../../shared/repas-pur';
import { sansLaVisite } from '../../../../shared/reprise-nue';
import { suiteImposee } from '../../../../shared/retouche-comprise-pur';
import { toast, alerte, demande } from '../../../../ds/components';
import { dateDeLaReprise } from '../../../../shared/cadence';
import { clientsStore, familiesStore, aUnPrixConvenu, type Client } from '../../../../shared/clients';
import { appointmentsStore, apptPayeurId, apptPaidXof, venuesHonorees, type Appointment, type ApptPayment } from '../../../../shared/agenda';
import { fondeLaCouronne, servicesStore, type Service } from '../../../../shared/catalog';
import { joursDeLaTete } from '../../../../shared/clients';
import { estUnCodeDuJour, remiseDuComptoirRendue } from '../../../../shared/offres-pur';
import { invoicesStore, nouvelleFacture, creditMovementsStore, invoiceSoldee, type Invoice, type InvoicePayment, type PaymentMethod, lignesDuRituelPiece } from '../../../../shared/finance';
import { payerClientIdOf, estDependant } from '../../../../shared/accounts';
import { francsDuGeste } from '../../../../shared/pricing';
import { pointsRateStore, pointsHistoryStore, pointsEnabledStore, estDuCercle, cercleSeuilStore, offersStore } from '../../../../shared/offers';
import { uid } from '../../../../shared/store';
import { retirerPourboiresDesFactures } from '../../../../shared/tips';
import { poseLesMissionsDuRituel, retireLesMissionsDuRituel } from '../../../../shared/missions-prestataires';
import { ditLesMissionsRetirees } from '../../../../shared/missions-prestataires-pur';
import { consommerPourRituel, rembobinerRituel, retirerParReferences } from '../../../../shared/stock';
import { locksComptes } from '../../../../shared/achats-simples-pur';
import { detacherFacture } from '../../../../shared/laboratoire';
import { offreDesPlacesDuRdv } from './places-au-trone-pur';
/* Les styles partagés de l'équipe (tre-link-btn, tre-toggle) : les écrans qui importent ces actions les lisent (la fiche du rendez-vous, ses gestes). */
import '../equipe/equipe.css';
import { apptLabel, apptServices, apptNetXof, apptDueXof, svcPriceForAppt, remiseDeLigne, frShort, todayISO, frShortAn, tarifsDuRituel, prixAFiger, rituelDeshonore } from './_shared';
import { proposeLaProchaineSeanceApresLHonneur } from '../../../../shared/messages-de-l-abonnee';
import { lAcompteAMonter } from '../vente/encaissement-pur';
import { estLAcompteVrai, NOTE_DU_CARNET_MONTE } from '../vente/caisse/lignes-du-rituel-pur';
import { estVersementDeFraisDeCarte } from '../../../../shared/frais-de-carte-pur';

/* Actions transverses Clients & Agenda : fidélité (points Cercle), honneur, annulation d'un encaissement, pièce d'un RDV. L'encaissement lui-même vit dans la vente de la Caisse (Portes, V7). */

/* ---------- Fidélité — points attribués à l'honneur d'un RDV ---------- */

/** Attribue les points Cercle MND correspondant à un montant (1 point / `taux` F).
    N'écrit RIEN tant que le programme n'est pas activé (Cercle MND). */
export function awardLoyalty(clientId: string, amountXof: number, label: string): number {
  if (!pointsEnabledStore.get()) return 0;
  const rate = pointsRateStore.get() || 100;
  const pts = Math.max(0, Math.floor(amountXof / rate));
  if (pts <= 0 || !clientId) return 0;
  const client = clientsStore.get().find((c) => c.id === clientId);
  clientsStore.set((prev) =>
    prev.map((c) => (c.id === clientId ? { ...c, loyaltyPoints: (c.loyaltyPoints ?? 0) + pts } : c)),
  );
  pointsHistoryStore.set((prev) => [
    { id: `pt-${uid()}`, clientId, clientName: client?.name ?? '—', label, pts, at: new Date().toISOString() },
    ...prev,
  ]);
  return pts;
}

/** Passe un RDV à « honoré » et attribue les points Cercle une seule fois.

    LE CERCLE SE GAGNE AU 3ᵉ PASSAGE. Un passage ne l'ouvre pas : ce qui se donne
    à tout le monde ne récompense personne. On compte donc ses venues AVANT
    d'écrire — celle-ci comprise, puisqu'elle a lieu — et on n'attribue rien tant
    que le seuil n'est pas atteint. Les deux premières venues ne sont pas
    créditées après coup : elle entre au 3ᵉ passage, elle gagne à partir de là. */
/** LA REPRISE POSÉE À LA CLÔTURE — 3 septembre 2026.

    « Lorsque je finis un RDV pour une cliente, est-ce que le RDV suivant, selon
    la programmation 4, 6, 8 ou 10 semaines, une fois coché, peut
    automatiquement poser le RDV suivant ? » (Yéman).

    QUATRE GARDES, ET CHACUN A SA RAISON :
    · une cadence doit SE LIRE — posée à la main, ou OBSERVÉE sur au moins
      deux venues (jamais passage ni diaspora sans rythme posé) — et la fiche
      ne doit pas avoir COUPÉ la reprise (`sansRepriseAuto`). Depuis le
      9 septembre, le oui est le défaut : « que ça reprogramme
      automatiquement le prochain rendez-vous » (Yéman) — c'est le refus qui
      se coche, tête par tête.
    · elle ne doit AVOIR AUCUN RENDEZ-VOUS À VENIR. Sinon marquer honoré un
      rituel de la semaine dernière lui en poserait un second, et l'agenda
      compterait deux fois la même tête.
    · le rituel doit porter des prestations : on reprend ce qu'on a fait.
    · RIEN NE SE POSE DEUX FOIS pour le même rituel (`repriseDe`), quoi qu'il
      arrive — ré-honorer un rituel déjà clos est un geste courant, et il ne
      doit rien créer.

    LA DATE SE COMPTE DEPUIS LE RITUEL, jamais depuis le clic : marquer honoré
    trois jours plus tard décalerait la reprise d'autant, et la cadence
    dériverait d'un mois par an sans que personne ne comprenne pourquoi. */
export type ReprisePosee = { pose?: Appointment; raison?: string };


/* ══ UNE SEULE REMISE À LA VISITE SUIVANTE — 4 novembre 2026 ══════════════
   La place limitée appartient au jour qu'elle a pris : sa marque (le code et
   l'offre d'un jour de la venue, et l'écart « Ne pas l'appliquer ») ne passe
   pas à la suite, qui se rejuge à sa date. `sansLaVisite` la gardait : la
   reprise d'un rendez-vous à −15 % aurait compté une place prise au plein
   tarif, puis repris la remise à sa réouverture. La remise famille, elle, ne
   suit plus une tête passée aux prix convenus, ni abonnée à la date de la
   suite : la carte « Son prochain rituel » la rejuge à la date de sa place
   (`famPctDeLaTete`), au tarif de sa tête, sans rien recopier de la visite
   (4 novembre 2026 ; `laFamilleQuiSuitLaTete`, qui recopiait les francs de
   la visite pour la reprise d'office, s'en va avec elle). */
function sansLaPlaceDuJour(appt: Appointment): Partial<Appointment> {
  const offres = offersStore.get();
  return estUnCodeDuJour(appt.codeOffre, offres) || !!offreDesPlacesDuRdv(appt, offres)
    ? { codeOffre: undefined, offreId: undefined, horsOffreDuJour: undefined }
    : {};
}

/* ══ LA REPRISE N'EST PLUS POSÉE D'OFFICE · 4 novembre 2026 ═══════════════
   « Dans le parcours du rendez-vous des clients, quand on finit d'encaisser
   le paiement, j'aimerais voir la date du prochain rendez-vous à l'écran,
   qu'il soit validé, et pouvoir le modifier au besoin » (Yéman ; maquette
   `public/maquette-prochain-rituel-a-l-encaissement.html`, v2, tranchée au
   sélecteur). PROPOSÉ, VALIDÉ D'UN TOUCHER : la clôture ne pose plus rien.
   La carte « Son prochain rituel » (vente/SonProchainRituel.tsx) le propose
   après l'encaissement (« C'est réglé »), à la Caisse, et quand on marque un
   rituel honoré au Carnet ou au tableau de bord ; un toucher le pose.

   `poseLaReprise` reste parce que le sélecteur de statut de la fenêtre du
   rendez-vous l'appelle encore : elle ne pose plus rien et ne dit rien. Les
   gardes d'hier servent la carte : `pourquoiPasDeRepriseIci` et
   `prochainDejaPose` (reprise-nue), `suiteImposee` (après VÈKPÈ, La Retouche
   comprise), `sansLaVisite` et `sansLaPlaceDuJour` (rien du jour ne suit). */
export function poseLaReprise(_appt: Appointment): ReprisePosee {
  return {};
}

/** LA SUITE QU'IMPOSE CE RITUEL, construite pour la carte (10 octobre 2026,
    « la création appelle sa retouche ») : après une création VÈKPÈ, La
    Retouche comprise à quatre semaines, offerte ; après elle, la première
    venue. Rien n'est écrit ici : la carte la pose d'un toucher. `null` : la
    suite ordinaire, son rituel habituel, s'applique. */
export function laSuiteImposeeDuRituel(appt: Appointment): { suite: Appointment; date: string; semaines: number } | null {
  if (!appt.clientId || appt.serviceIds.length === 0) return null;
  const cliente = clientsStore.get().find((c) => c.id === appt.clientId);
  if (!cliente) return null;
  const catalogue = servicesStore.get();
  const imposee = suiteImposee(appt, (id) => { const sv = catalogue.find((s) => s.id === id); return !!sv && fondeLaCouronne(sv); }, catalogue);
  if (!imposee) return null;
  const date = dateDeLaReprise(appt.date, imposee.semaines, joursDeLaTete(cliente));
  const suite: Appointment = {
    ...sansLaVisite(appt),
    /* La place limitée ne suit pas (4 novembre 2026) ; la famille non plus,
       ici comme avant : la Retouche comprise est offerte. Ni le lien de
       règlement, ni le foyer, ni la place tenue de la visite. */
    ...sansLaPlaceDuJour(appt),
    lienDeReglement: undefined, lienDuFoyer: undefined, tenue: undefined, hermine: undefined, poseePar: undefined,
    remiseFamille: undefined, remiseFamilleXof: undefined,
    id: `ap-${uid()}`,
    date,
    status: 'confirmé',
    source: 'trone',
    repriseDe: appt.id,
    serviceIds: imposee.serviceIds,
    mains: undefined,
    dureeMin: imposee.dureeMin,
    remisesLignes: imposee.remisesLignes,
    retoucheComprise: imposee.retoucheComprise,
    sinsinOffert: imposee.sinsinOffert,
    note: imposee.note,
  } as Appointment;
  return { suite, date, semaines: imposee.semaines };
}

export function honorAppointment(
  appt: Appointment,
  byId: Map<string, Service>,
  /* MUET quand un autre écran annonce le geste : l'encaissement dit « réglé,
     rituel honoré, reprise posée » en une seule ligne, plutôt que deux
     bandeaux qui se chevauchent. */
  opts: { muet?: boolean; caisse?: string } = {},
): { points: number; reprise: ReprisePosee } {
  /* ══ ON N'HONORE PAS CE QUI N'A PAS EU LIEU — 4 octobre 2026 ══════════════
     Nadège K. : sa reprise du 5 décembre honorée le 3 octobre à 15 h 10 a posé
     celle du 6 février, honorée sept secondes plus tard, qui a posé celle du
     10 avril. Seul l'encaissement refusait un rituel daté de demain ; le
     Carnet, le tableau de bord et l'écran d'encaissement passaient par ici
     sans garde. Le refus vit désormais ICI, pour tous les chemins. */
  if (appt.date > todayISO()) {
    if (!opts.muet) toast(`Le rituel du ${frShortAn(appt.date)} n’a pas encore eu lieu : il s’honore le jour venu.`);
    return { points: 0, reprise: { raison: 'ce rituel n’a pas encore eu lieu' } };
  }
  const total = apptNetXof(appt, byId);
  /* LES POINTS SUIVENT L'ARGENT. Un rituel offert reconnaît celle qui l'a payé,
     pas celle qui s'est assise : c'est elle qui a sorti les 110 000 F. Le rituel
     reste au parcours de la soignée — seule la reconnaissance change de main. */
  const beneficiaire = apptPayeurId(appt);
  /* LE CERCLE EST INDIVIDUEL, À PLEIN TARIF (25 août). Les points ne se gagnent
     que sur SA PROPRE venue : un rituel réglé pour un membre du foyer nourrit le
     Foyer, pas le Cercle de la payeuse (`estVenuePropre`). Une tête à prix
     convenu — sa reconnaissance est déjà son prix — et une tête dépendante n'en
     gagnent pas. On compte SES venues (par tête, pas par la payeuse), celle-ci
     comprise, sauf si un autre de SES rituels du même jour l'a déjà comptée. */
  const acquises = appointmentsStore.get();
  const beneficiaireClient = clientsStore.get().find((c) => c.id === beneficiaire);
  const families = familiesStore.get();
  const estVenuePropre = appt.clientId === beneficiaire;
  const dejaSaVenue = acquises.some((a) =>
    a.id !== appt.id && a.status === 'honoré' && a.date === appt.date && a.clientId === beneficiaire);
  const venues = venuesHonorees(acquises, beneficiaire, false) + (estVenuePropre && !dejaSaVenue ? 1 : 0);
  const eligible = estVenuePropre
    && !!beneficiaireClient
    && !aUnPrixConvenu(beneficiaireClient)
    && !estDependant(beneficiaireClient, families)
    && estDuCercle(venues, cercleSeuilStore.get());

  const awarded = appt.pointsAwarded || !eligible
    ? 0
    : awardLoyalty(beneficiaire, total, `Rituel honoré · ${frShort(appt.date)}`);
  /* LE PRIX SE FIGE À L'HONNEUR — 9 octobre 2026. Un rendez-vous sans prix
     enregistré se lisait au tarif de sa tête tant qu'il était à venir ; une
     fois honoré, il retomberait sur la lecture d'avant (le prix de vitrine).
     `prixAFiger` lit la ligne du magasin ENCORE NON HONORÉE, dans la même
     écriture : le prix figé est celui que l'écran montrait. Un prix déjà
     enregistré n'est jamais touché. */
  appointmentsStore.set((prev) =>
    prev.map((a) => (a.id === appt.id ? { ...a, ...prixAFiger(a, byId), status: 'honoré', pointsAwarded: true } : a)),
  );
  /* LE STOCK SUIT LE GESTE. La recette des services consommés s'écrit au journal
     des mouvements (référence rdv:<id>) — une seule fois : ré-honorer un rituel
     déjà consommé ne reconsomme rien. Un service sans recette ne décrémente
     rien, sans erreur. Voir shared/stock.ts. */
  consommerPourRituel({
    id: appt.id, branchId: appt.branchId, serviceIds: appt.serviceIds,
    /* Une recette « selon ses locks » se calcule sur SA tête (1er décembre 2026). */
    locks: locksComptes(clientsStore.get().find((c) => c.id === appt.clientId)?.lockCount),
  }, todayISO());

  /* ══ LA MISSION DU PRESTATAIRE NAÎT ICI — 1er novembre 2026 ═════════════
     « Quand Hermine ou Ziadath travaille, c'est forcément une mission qu'elle
     a prise. Il faut créer la mission et le paiement, qui sont transférés en
     dépenses » (Yéman). Le rituel honoré donne sa mission à chaque prestataire
     extérieur dont une prestation y figure (sa fiche : ses prestations du
     catalogue, le prix convenu de chacune, son règlement), UNE FOIS par
     rendez-vous : ré-honorer ne redonne rien. « Payée le jour même », la
     charge sort de la caisse de l'encaissement (`opts.caisse`) et entre dans
     les Dépenses ; « à payer », elle attend le bouton Payer. Le mot se dit
     même en muet : aucun autre écran n'annonce ce fait-là. La règle :
     shared/missions-prestataires-pur.ts. */
  const missions = poseLesMissionsDuRituel(appt, (id) => byId.get(id)?.name, { caisse: opts.caisse });
  if (missions.dit) toast(missions.dit);

  /* ══ LA PROCHAINE SÉANCE PROPOSÉE À L'ABONNÉE — 8 novembre 2026 (lot 4 de
     l'abonnement refait). « Merci, Awa. Votre prochaine séance : samedi
     23 janvier 2027 à 9 h ? » avec « Oui, je réserve » et « Une autre date » :
     « un message qui vient ce jour-là parce qu'ils nous font confiance »
     (Yéman). Pour une séance de FORMULE seulement, DÉPOSÉ en salle d'attente
     (jamais un envoi direct), une seule fois par séance quel que soit le
     chemin de l'honneur (`prochaine-seance-<rdvId>`), et seulement si le
     modèle `prochaine_seance` est noté approuvé. La règle : shared/messages-
     de-l-abonnee-pur.ts ; le dépôt : shared/messages-de-l-abonnee.ts. Rien
     n'attend ce dépôt : le comptoir continue. */
  proposeLaProchaineSeanceApresLHonneur(appt);

  /* LA REPRISE NE SE POSE PLUS ICI (4 novembre 2026) : la clôture se tait,
     et la carte « Son prochain rituel » propose la suite, validée d'un
     toucher (voir `poseLaReprise`). */
  const reprise: ReprisePosee = {};

  /* ── LA COURONNE NAÎT ICI — 19 août 2026 ─────────────────────────
     Un rituel honoré qui porte une création VÈKPÈ inscrit la date de la
     couronne au profil (« Couronne depuis »), à la date DU RITUEL — pas du
     clic. SEULEMENT si la fiche n'en porte pas déjà une : une seconde
     création (refonte) ne rajeunit pas une couronne, et une date posée à la
     main reste la vérité de la Maison. C'est ce champ qui nourrit le
     Couronnement (jour 365) — il ne se remplissait qu'à la main, donc
     presque jamais. S'honore = a eu lieu : l'encaissement, lui, ne fonde
     rien (on peut payer d'avance une couronne qui n'est pas née). */
  if (appt.clientId && appt.serviceIds.some((id) => {
    const sv = byId.get(id);
    return sv && fondeLaCouronne(sv);
  })) {
    clientsStore.set((prev) => prev.map((c) => (c.id === appt.clientId && !c.crownSince
      ? { ...c, crownSince: appt.date }
      : c)));
  }
  return { points: awarded, reprise };
}

/* ══ ENCAISSER, C'EST HONORER — 13 septembre 2026 ═══════════════════════
   « Deux règles : encaisser va forcément avec honoré. Mais on peut honorer
   sans encaisser » (Yéman).

   LA MAISON DISAIT LE CONTRAIRE DEPUIS AOÛT : « encaisser ≠ honorer, on peut
   encaisser d'avance un rituel qui n'a pas encore eu lieu ». Au comptoir, cela
   faisait deux gestes pour une cliente qui paie en quittant le fauteuil, et le
   second s'oubliait : des rituels réglés restaient « confirmés », hors des
   venues, hors du Cercle, sans reprise posée.

   UN RITUEL DATÉ DE DEMAIN NE S'HONORE PAS pour autant. Honorer ce qui n'a pas
   eu lieu poserait sa reprise, consommerait sa recette et compterait une venue
   fantôme. L'écran le dit, et l'honneur attend le jour. L'ACOMPTE, lui, ne
   passe pas par ici : il se prend avant le rituel, par son propre chemin. */
export type HonneurDeLEncaissement = {
  etat: 'honore' | 'deja' | 'a-venir' | 'annule' | 'absent';
  reprise?: ReprisePosee;
  /** Les points du Cercle comptés par cet honneur (« C'est réglé » le dit). */
  points?: number;
};

export function honoreALEncaissement(
  apptId: string,
  byId: Map<string, Service>,
  opts: { muet?: boolean; caisse?: string } = {},
): HonneurDeLEncaissement {
  const a = appointmentsStore.get().find((x) => x.id === apptId);
  if (!a) return { etat: 'absent' };
  if (a.status === 'honoré') return { etat: 'deja' };
  if (a.status === 'annulé') return { etat: 'annule' };
  if (a.date > todayISO()) {
    if (!opts.muet) toast(`Le rituel du ${frShortAn(a.date)} n’a pas encore eu lieu : honorez-le le jour venu.`);
    return { etat: 'a-venir' };
  }
  const h = honorAppointment(a, byId, opts);
  return { etat: 'honore', reprise: h.reprise, points: h.points };
}

/* ══ HONORER SANS ENCAISSER, C'EST FACTURER — 4 octobre 2026 ══════════════
   « Je veux toujours un bouton honorer et payer, ou honorer et impayé, pour
   avoir une facture générée » (Yéman).

   Honorer et payer reste le geste d'« Encaisser ». Honorer sans payer
   laissait le rituel sans pièce : il n'apparaissait que dans « À facturer »,
   et la facture s'émettait à part, quand on y pensait. Les boutons qui
   honorent sans encaisser (Carnet, tableau de bord, écran d'encaissement)
   émettent désormais la pièce du même geste : « envoyée », à régler, au
   tarif de la tête quand l'écran le connaît. Un rituel qui ne doit rien
   (couvert, offert) n'a pas de pièce à réclamer : on n'en émet pas ici. */
export type HonneurFacture = { honore: boolean; facture?: Invoice; deja?: boolean; erreur?: string; reprise?: ReprisePosee };

export function honoreSansEncaisser(
  appt: Appointment,
  byId: Map<string, Service>,
  /* LE CONTEXTE TARIFAIRE ENTIER, plus seulement le prix plein — 9 octobre
     2026 : la pièce porte aussi le geste offert sur sa ligne (« Le Souffle,
     10 000 F, −100 % »), comme l'écran du rituel, au lieu d'en faire une
     remise globale que personne n'a consentie. */
  tarifs?: Pick<ReturnType<typeof tarifsDuRituel>, 'prixPlein' | 'gesteDe'>,
): HonneurFacture {
  const frais = appointmentsStore.get().find((a) => a.id === appt.id) ?? appt;
  if (frais.date > todayISO()) {
    toast(`Le rituel du ${frShortAn(frais.date)} n’a pas encore eu lieu : il s’honore le jour venu.`);
    return { honore: false };
  }
  const { reprise } = honorAppointment(frais, byId, { muet: true });
  const maj = appointmentsStore.get().find((a) => a.id === appt.id) ?? frais;
  let facture: Invoice | undefined;
  let deja = false;
  let erreur: string | undefined;
  if (apptDueXof(maj, byId) > 0) {
    const r = factureAEnvoyer(maj, byId, maj.branchId, tarifs?.prixPlein, tarifs?.gesteDe);
    if (r.ok) { facture = r.inv; deja = r.deja; } else erreur = r.erreur;
  }
  toast([
    'Rituel honoré',
    facture ? (deja ? `sa facture ${facture.number} attend déjà son règlement` : `facture ${facture.number} émise, à régler`) : '',
    erreur ? `facture non émise : ${erreur}` : '',
    reprise.pose ? `reprise posée le ${frShortAn(reprise.pose.date)} à ${reprise.pose.time}` : '',
  ].filter(Boolean).join(' · ') + '.');
  return { honore: true, facture, deja, erreur, reprise };
}

/* ══ LES PIÈCES DU FOYER — 27 octobre 2026 ═══════════════════════════════
   « La facture de N. et de son frère A. en un message, avec le total »
   (Yéman). Les rendez-vous du foyer ce jour-là (facture-du-foyer-pur.ts)
   donnent chacun SA pièce, au tarif de SA tête : `terminer` honore d'abord
   ceux qui ne le sont pas (le même geste que « Terminer la séance ») ; un
   rituel honoré qui doit encore donne sa pièce telle quelle. Un rituel qui
   ne doit rien n'en donne pas. L'envoi, lui, est `envoiDeLaPiece.foyer`. */
export function piecesDuFoyer(
  rdvs: readonly Appointment[],
  byId: Map<string, Service>,
  tarifsDe: (a: Appointment) => Pick<ReturnType<typeof tarifsDuRituel>, 'prixPlein' | 'gesteDe'>,
  o: { terminer: boolean },
): string[] {
  const ids: string[] = [];
  for (const a of rdvs) {
    const frais = appointmentsStore.get().find((x) => x.id === a.id) ?? a;
    if (frais.status === 'annulé') continue;
    if (frais.status !== 'honoré') {
      if (!o.terminer) continue;
      const h = honoreSansEncaisser(frais, byId, tarifsDe(frais));
      if (h.facture) ids.push(h.facture.id);
      continue;
    }
    if (apptDueXof(frais, byId) <= 0) continue;
    const t = tarifsDe(frais);
    const r = factureAEnvoyer(frais, byId, frais.branchId, t.prixPlein, t.gesteDe);
    if (r.ok) ids.push(r.inv.id);
    else toast(`Facture non émise : ${r.erreur}`);
  }
  return ids;
}

/** Les prénoms du foyer, pour le libellé du bouton : « Nathael et Aloys ». */
export function prenomsDuFoyer(rdvs: readonly Appointment[], clients: readonly { id: string; name: string }[]): string {
  const qui = [...new Set(rdvs.map((a) => (clients.find((c) => c.id === a.clientId)?.name ?? '').split(' ')[0]).filter(Boolean))];
  return qui.length > 1 ? `${qui.slice(0, -1).join(', ')} et ${qui[qui.length - 1]}` : qui.join('');
}

/* ══ DÉ-HONORER — 13 septembre 2026 ══════════════════════════════════════
   « Je veux pouvoir déshonorer un RDV » (Yéman).

   LE GESTE MANQUAIT, ET L'ÉCRAN Y RENVOYAIT : « s'il n'a pas eu lieu,
   dés-honorez-le au Carnet », disait l'annulation d'encaissement, alors que le
   Carnet n'offrait que « Marquer honoré ». Seul le sélecteur de statut de la
   fiche savait revenir en arrière, et il ne défaisait que le stock : les points
   du Cercle restaient acquis, la reprise posée à la clôture restait à l'agenda,
   la couronne née ce jour-là restait sur la fiche.

   DÉFAIRE CE QUE L'HONNEUR A FAIT, ET RIEN D'AUTRE. `honorAppointment` pose
   cinq choses : le statut, les points, la recette, la reprise, la couronne.
   On les reprend une à une, chacune avec sa garde :
   · les points, là où ils ont été donnés (`reverseHonorPoints`) ;
   · la recette revient au stock (`rembobinerRituel`, sans effet s'il n'y a rien) ;
   · LA REPRISE RESTE (14 novembre 2026, voir plus bas) : dé-honorer ne
     retire plus aucun rendez-vous ;
   · la couronne ne s'efface que si elle porte LA DATE DE CE RITUEL, et
     qu'aucun autre rituel honoré du même jour ne la fonde.

   ══ UN RENDEZ-VOUS NE DISPARAÎT PAS TOUT SEUL — 14 novembre 2026 ═══════
   « J'avais pris son RDV du 29 décembre depuis le 19 septembre, elle a reçu
   une confirmation et aujourd'hui le RDV a disparu » (Yéman, pour Carla B.).

   LA PANNE, LUE DANS LES TRACES. Le 19 septembre 2026, son rituel du
   7 novembre passe « honoré » d'avance ; la clôture pose sa reprise
   (26 décembre), déplacée à la main au 29, confirmée à Carla par WhatsApp.
   Treize minutes plus tard, le sélecteur de la fiche remet le rituel à
   « confirmé » : une demi-seconde après, la reprise est effacée. Elle était
   « restée nue » (rien de réglé), la seule garde d'alors ; déplacée,
   annoncée, attendue, elle ne comptait pour rien.

   LA RÈGLE : dé-honorer ne retire JAMAIS la reprise. Elle reste au Carnet,
   et l'écran le dit ; la retirer est un geste à la main (qui laisse sa
   marque `repriseRetiree`, elle ne revient pas). Un rendez-vous de trop se
   voit et s'efface ; un rendez-vous promis et effacé ne se voit qu'au jour
   où la cliente arrive. Éprouvé par `verifie-la-reprise-nue`.

   L'ARGENT NE SE TOUCHE PAS ICI. Un rituel encaissé reste honoré (règle
   ci-dessus) : on annule d'abord l'encaissement, puis on dés-honore. */
export type HonneurRetire = {
  points: number;
  /** Sa reprise, qui reste au Carnet (14 novembre 2026) : jamais retirée ici. */
  repriseGardee?: Appointment;
  couronneEffacee: boolean;
  /** Les missions de prestataires nées de l'honneur et encore à payer, retirées (1er novembre 2026). */
  missionsRetirees: number;
};

/** Défait tout ce que l'honneur a posé, SAUF le statut : le sélecteur de la
    fiche l'écrit lui-même, le bouton « Dés-honorer » l'écrit après. */
export function retireLHonneur(appt: Appointment, byId: Map<string, Service>): HonneurRetire {
  const points = reverseHonorPoints(appt, 'Rituel dés-honoré');
  appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id ? { ...a, pointsAwarded: false } : a)));
  rembobinerRituel(appt.id);
  /* LES MISSIONS NÉES DE L'HONNEUR REPARTENT AVEC LUI, sauf celles déjà payées :
     l'argent est sorti, la ligne reste (1er novembre 2026). */
  const missionsRetirees = retireLesMissionsDuRituel(appt.id);

  const tous = appointmentsStore.get();
  /* La reprise reste, toujours (14 novembre 2026) : on la nomme, on n'y touche pas. */
  const repriseGardee = tous.find((a) => a.repriseDe === appt.id && a.status !== 'annulé');

  const fonde = (a: Appointment) => a.serviceIds.some((id) => {
    const sv = byId.get(id);
    return !!sv && fondeLaCouronne(sv);
  });
  let couronneEffacee = false;
  const cliente = appt.clientId ? clientsStore.get().find((c) => c.id === appt.clientId) : undefined;
  if (cliente && cliente.crownSince === appt.date && fonde(appt)
    && !tous.some((a) => a.id !== appt.id && a.clientId === appt.clientId
      && a.status === 'honoré' && a.date === appt.date && fonde(a))) {
    clientsStore.set((prev) => prev.map((c) => (c.id === cliente.id ? { ...c, crownSince: undefined } : c)));
    couronneEffacee = true;
  }
  return { points, repriseGardee, couronneEffacee, missionsRetirees };
}

/** Ce que le retrait a fait, en une ligne pour l'écran. */
export const ditLeRetrait = (r: HonneurRetire): string => `${[
  'Rituel dés-honoré',
  r.points > 0 ? `${r.points} point${r.points > 1 ? 's' : ''} du Cercle repris` : '',
  r.repriseGardee ? `son rendez-vous du ${frShortAn(r.repriseGardee.date)} à ${r.repriseGardee.time} reste au Carnet : retirez-le à la main s’il n’a plus lieu d’être` : '',
  r.couronneEffacee ? '« Couronne depuis » effacée de sa fiche' : '',
  ditLesMissionsRetirees(r.missionsRetirees),
].filter(Boolean).join(' · ')}.`;

/** Le bouton « Dés-honorer » : refus si le rituel est encaissé, confirmation,
    puis le retrait complet. Rend `true` quand le rituel a été dés-honoré. */
export async function deshonoreLeRituel(appt: Appointment, byId: Map<string, Service>): Promise<boolean> {
  const frais = appointmentsStore.get().find((a) => a.id === appt.id) ?? appt;
  if (frais.status !== 'honoré') return false;
  if (apptPaidXof(frais) > 0) {
    alerte(
      'Ce rituel est encaissé : un rituel encaissé reste honoré.\n\n'
      + 'Annulez d’abord l’encaissement (la fiche du rendez-vous, « Annuler l’encaissement », pour la direction), '
      + 'puis dés-honorez-le.',
    );
    return false;
  }
  const reprise = appointmentsStore.get().find((a) => a.repriseDe === frais.id && a.status !== 'annulé');
  const lignes = [
    `Dés-honorer le rituel du ${frShortAn(frais.date)} ?`,
    '',
    'Il redevient « confirmé » : il sort des venues de la tête et des chiffres du jour.',
    'Les points du Cercle gagnés à sa clôture sont repris, et sa recette revient au stock.',
  ];
  if (reprise) lignes.push(`Son rendez-vous du ${frShortAn(reprise.date)} à ${reprise.time}, posé à sa clôture, reste au Carnet : la cliente l’attend peut-être.`);
  if (!await demande({
    quoi: 'Rituel honoré',
    titre: `Dés-honorer le rituel du ${frShortAn(frais.date)} ?`,
    dit: lignes.slice(2).join('\n'),
    accepter: 'Dés-honorer le rituel',
    refuser: 'Le laisser honoré',
    dur: true,
  })) return false;
  const r = retireLHonneur(frais, byId);
  /* Redevenu « confirmé », il garde la lecture qu'il avait une fois honoré
     (9 octobre 2026, voir `rituelDeshonore`) : le passé ne bouge pas. */
  appointmentsStore.set((prev) => prev.map((a) => (a.id === frais.id ? rituelDeshonore(a, byId) : a)));
  toast(ditLeRetrait(r));
  return true;
}

/* ---------- Annulation d'encaissement ----------
   Deux registres vivent côte à côte : la FACTURE (pièce comptable) et le RDV
   (paidXof, statut, points). Supprimer une facture ne rembobinait pas le RDV —
   il restait « payé » à jamais. Ces fonctions font l'annulation COMPLÈTE. */

/** Reprend les points Cercle attribués à l'honneur du RDV, si on retrouve
    l'attribution exacte dans l'historique. Renvoie les points repris (0 sinon). */
function reverseHonorPoints(appt: Appointment, motif = 'Encaissement annulé'): number {
  /* On reprend LÀ OÙ ON A DONNÉ — chez la payeuse quand le rituel était offert.
     Viser la soignée retirerait des points à quelqu'un qui n'en a jamais reçu. */
  const beneficiaire = apptPayeurId(appt);
  if (!appt.pointsAwarded || !beneficiaire) return 0;
  const label = `Rituel honoré · ${frShort(appt.date)}`;
  const entry = pointsHistoryStore.get().find((e) => e.clientId === beneficiaire && e.label === label && e.pts > 0);
  if (!entry) return 0;
  clientsStore.set((prev) =>
    prev.map((c) => (c.id === beneficiaire ? { ...c, loyaltyPoints: Math.max(0, (c.loyaltyPoints ?? 0) - entry.pts) } : c)),
  );
  pointsHistoryStore.set((prev) => [
    { id: `pt-${uid()}`, clientId: beneficiaire, clientName: entry.clientName, label: `${motif} · ${frShort(appt.date)}`, pts: -entry.pts, at: new Date().toISOString() },
    ...prev,
  ]);
  return entry.pts;
}

/** Annule l'encaissement d'un rituel : le RDV redevient impayé et les pièces
    émises pour ce règlement sont supprimées. IL NE TOUCHE NI À L'HONNEUR NI AUX
    POINTS — voir la note dans le corps de la fonction. */
/* RENDRE L'AVOIR CONSOMME PAR UNE FACTURE. Sans ce geste, annuler ou supprimer
   un encaissement remettait le rituel « impaye » tout en laissant le compte de
   la cliente debite : elle payait deux fois, une fois avec son credit detruit,
   une fois au re-encaissement. `resetAllPaidInvoices` savait deja le faire ;
   les deux chemins courants, non. */
export function restituerAvoir(invoiceId: string): void {
  const usages = creditMovementsStore.get().filter((m) => m.kind === 'usage' && m.invoiceId === invoiceId);
  if (!usages.length) return;
  const ids = new Set(usages.map((m) => m.id));
  creditMovementsStore.set((prev) => prev.filter((m) => !ids.has(m.id)));
}

/** CE QUE L'ARGENT RENDU LIBÈRE — 10 octobre 2026. Le prix figé par un
    versement (`prixFigeParLArgent`) s'efface avec le marqueur si le rendez-vous
    n'est pas honoré et si `priceXof` vaut encore ce montant ; sinon seul le
    marqueur s'en va. Pure : rend les champs à écrire. */
export const prixLibereParLAnnulation = (
  a: Pick<Appointment, 'status' | 'priceXof' | 'prixFigeParLArgent'>,
): Partial<Pick<Appointment, 'priceXof' | 'prixFigeParLArgent'>> => {
  if (typeof a.prixFigeParLArgent !== 'number') return {};
  const libre = a.status !== 'honoré' && a.priceXof === a.prixFigeParLArgent;
  return libre ? { priceXof: undefined, prixFigeParLArgent: undefined } : { prixFigeParLArgent: undefined };
};

/** CE QUE FIGE UN PASSAGE À L'ÉCRAN D'ENCAISSEMENT — 10 octobre 2026,
    relecture. Le prix se figeait au seul versement du rituel
    (`settleTotal > 0`). Or « la Gamme seule » (un flacon sur un rituel de
    demain, sans rien verser pour lui) écrit AUSSI la pièce du rituel, ses
    lignes au tarif de la tête (40 000 F), et pose `invoiceId` : le rendez-vous
    porte alors une pièce, `contexteDeLaTete` cesse de le lire au tarif de la
    tête, et il retombait au prix de vitrine (28 000 F). Au règlement suivant,
    la pièce se reconformait à ce prix plus bas : 12 000 F perdus. Toute pièce
    rattachée fige donc le prix qu'elle porte, avec le marqueur de l'argent
    (`prixFigeParLArgent`) : annuler l'encaissement le libère comme un
    versement. Pure : rend les champs à écrire. */
export function prixFigeAuReglement(
  appt: Appointment,
  byId: Map<string, Service>,
  e: { settleTotal: number; totalGamme: number },
): { priceXof?: number; prixFigeParLArgent?: number } {
  const prixFige = e.settleTotal > 0 || e.totalGamme > 0 ? prixAFiger(appt, byId) : {};
  /* Le marqueur dit que c'est L'ARGENT qui a figé ce prix (10 octobre
     2026) : annuler l'encaissement le rendra au tarif de la tête. */
  return typeof prixFige.priceXof === 'number'
    ? { ...prixFige, prixFigeParLArgent: prixFige.priceXof } : prixFige;
}

export function cancelAppointmentPayment(appt: Appointment): { invoicesRemoved: number } {
  /* TOUTES LES PIÈCES QUE CET ENCAISSEMENT A PRODUITES, pas seulement la
     dernière. Le rendez-vous ne retient qu'un `invoiceId` ; un rituel réglé en
     plusieurs fois porte autant de factures que de versements, et chacune se
     nomme dans le journal. Or l'annulation efface le journal ENTIER (`payments`
     et `paidXof` repartent à zéro) : ne traiter que la dernière laissait les
     précédentes « payée » et détachées — elles continuaient de compter au
     chiffre d'affaires pendant que le rituel, lui, redevenait impayé. */
  const ids = new Set<string>();
  if (appt.invoiceId) ids.add(appt.invoiceId);
  for (const p of appt.payments ?? []) if (p.invoiceId) ids.add(p.invoiceId);

  /* ON SUPPRIME LA PIÈCE, ON NE L'ABANDONNE PAS. Elle repassait « envoyée » et
     restait dans la base, détachée de son rituel : une créance fantôme qui
     gonflait les impayés, alertait sans fin dans le tiroir, et s'offrait au
     « Solder par l'avoir » que les pièces liées, elles, refusent. Le 8 août, un
     même rituel repris cinq fois au comptoir en avait laissé quatre derrière
     lui, pour 212 000 F d'impayés qui n'existaient pas. Une facture atteste un
     paiement : le paiement annulé, elle n'a plus d'objet.
     L'avoir consommé est rendu d'abord — sinon le compte de la cliente reste
     débité d'un crédit détruit avec la pièce. */
  for (const id of ids) restituerAvoir(id);
  const aSupprimer = invoicesStore.get().filter((i) => ids.has(i.id));
  const invoicesRemoved = aSupprimer.length;
  if (invoicesRemoved > 0) {
    invoicesStore.set((prev) => prev.filter((i) => !ids.has(i.id)));
    /* LA PIÈCE EMPORTE SES VENTES DE PRODUITS : les sorties de stock
       référencées sur son numéro se rembobinent — ré-encaisser réécrira les
       siennes, sinon chaque cycle de correction décomptait une fois de plus.
       Et si une préparation du Laboratoire pointait cette pièce, elle est
       libérée plutôt que murée sur une facture disparue. */
    retirerParReferences(aSupprimer.map((i) => i.number));
    detacherFacture(aSupprimer.map((i) => i.id));
    /* Les parts de pourboire de ces pièces s'en vont avec elles — 19 août :
       « quand je supprime une facture de pourboire, ça doit supprimer le
       pourboire inscrit chez chacun ». L'encaissement annulé, personne n'a
       touché cet argent. */
    retirerPourboiresDesFactures(ids);
  }
  /* ANNULER UN ENCAISSEMENT N'EFFACE QUE DE L'ARGENT. Ce geste faisait aussi
     retomber le rituel de « honoré » à « confirmé » et reprenait les points de
     l'honneur — il défaisait un geste qu'il n'avait jamais posé. Encaisser
     n'honore pas (c'est écrit plus bas : on encaisse d'avance un rituel qui n'a
     pas encore eu lieu) ; annuler ne doit donc pas dés-honorer. Un rituel a eu
     lieu ou non — que la cliente ait payé ne change rien à ce fait.
     Le prix de cette confusion : le rituel dé-honoré ne comptait PLUS NULLE PART
     (`apptRev` ne retient que les honorés sans facture, `invRev` que les pièces
     payées — et la pièce venait d'être supprimée). Le chiffre d'affaires perdait
     le montant en silence. Il revient désormais au Carnet, et le rituel rejoint
     les impayés, ce qu'il est. Dés-honorer reste possible au Carnet, à la main,
     quand c'est bien l'honneur qui était faux. */
  appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
    ? {
        ...a,
        paidXof: undefined,
        /* LE JOURNAL SUIT L'ANNULATION. Il survivait a l'encaissement annule :
           le reste du revenait au total, mais la trace du versement restait
           affichee — un argent rendu qui continuait de figurer comme recu. */
        payments: undefined,
        invoiceId: undefined,
        /* ══ LA GAMME ROUVRE AVEC L'ANNULATION — 7 septembre 2026 ═══════
           « Il reste les 30 000 F de la Gamme, je ne vois pas comment régler
           ça » (Yéman). L'annulation rendait TOUT l'argent, mais les lignes de
           Gamme restaient gravées « réglées » : l'écran d'encaissement ne les
           proposait plus jamais, et les flacons devenaient introuvables à
           facturer. L'argent rendu rouvre la promesse — c'est le même geste
           que `paidXof` qui repart à zéro. */
        /* Un repas payé à part garde son règlement : sa pièce existe toujours (21 décembre 2026). */
        gamme: rouvreLaGammeDuRituel(a.gamme),
        /* LE PRIX QUE CET ARGENT AVAIT FIGÉ SE LIBÈRE — 10 octobre 2026,
           décision de la direction. Tout versement fige le prix d'un rendez-vous
           qui n'en avait pas (`prixFigeParLArgent`) ; l'argent rendu, le
           rendez-vous à venir revient au tarif de sa tête. Jamais un prix
           retouché dans la fenêtre (il ne vaut plus le marqueur), jamais un
           rituel honoré : il a eu lieu, il garde le sien. */
        ...prixLibereParLAnnulation(a),
        /* LA REMISE DU COMPTOIR S'EN VA AVEC SA PIÈCE — 10 octobre 2026,
           relecture. La pièce « Offre … · ROSE15 » vient d'être supprimée :
           les 12 000 F qu'elle avait écrits au rendez-vous n'ont plus rien
           qui les justifie (`remiseDuComptoirRendue`). */
        ...remiseDuComptoirRendue(a),
      }
    : a)));
  return { invoicesRemoved };
}

/** À la SUPPRESSION d'une facture : rembobine le rituel qu'elle réglait — le
    montant seul. L'honneur et les points ne bougent pas (même raison que dans
    `cancelAppointmentPayment`). Renvoie le RDV touché, ou null si la facture ne
    réglait aucun rituel. */
export function rewindPaymentForDeletedInvoice(invoiceId: string, amountXof: number): Appointment | null {
  restituerAvoir(invoiceId);
  /* LA PIÈCE D'UN REPAS PAYÉ À PART (21 décembre 2026) ne règle aucun rituel :
     ses lignes redeviennent à régler, et rien d'autre ne bouge. */
  if (appointmentsStore.get().some((a) => a.gamme?.some((l) => l.pieceId === invoiceId))) {
    appointmentsStore.set((prev) => prev.map((a) => (a.gamme?.some((l) => l.pieceId === invoiceId) ? { ...a, gamme: rouvreLeRepasDeLaPiece(a.gamme, invoiceId) } : a)));
  }
  const tous = appointmentsStore.get();
  /* LE RITUEL QUE CETTE PIÈCE RÉGLAIT. Par le lien du rendez-vous — qui ne
     retient que sa DERNIÈRE facture — ou, à défaut, par le versement qui nomme
     la pièce : un rituel réglé en deux fois porte deux factures, et supprimer la
     première ne rembobinait rien du tout. */
  const appt = tous.find((a) => a.invoiceId === invoiceId)
    ?? tous.find((a) => (a.payments ?? []).some((p) => p.invoiceId === invoiceId));
  if (!appt) return null;
  const newPaid = Math.max(0, (appt.paidXof ?? 0) - Math.max(0, amountXof));
  /* LA PIÈCE EMPORTE SES PROPRES VERSEMENTS dès qu'ils la nomment. Sans ce lien
     (journaux d'avant), on rembobine du même montant, du versement le plus
     récent au plus ancien — ce qui reprenait l'argent de la mauvaise date. */
  const journalInitial = appt.payments ?? [];
  const siens = journalInitial.some((p) => p.invoiceId === invoiceId);
  let journal: ApptPayment[];
  if (siens) {
    journal = journalInitial.filter((p) => p.invoiceId !== invoiceId);
  } else {
    journal = [...journalInitial];
    let aReprendre = Math.max(0, amountXof);
    while (aReprendre > 0 && journal.length) {
      const dernier = journal[journal.length - 1];
      if (dernier.amountXof <= aReprendre) {
        aReprendre -= dernier.amountXof;
        journal.pop();
      } else {
        journal[journal.length - 1] = { ...dernier, amountXof: dernier.amountXof - aReprendre };
        aReprendre = 0;
      }
    }
  }
  /* SUPPRIMER UNE PIÈCE N'EFFACE QUE DE L'ARGENT — comme l'annulation, et pour
     la même raison : un rituel a eu lieu ou non, le sort de sa facture n'y
     change rien. Le dés-honorer le faisait sortir de TOUS les chiffres à la
     fois, faute d'être encore compté ni par le Carnet ni par une pièce. */
  appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
    ? {
        ...a,
        paidXof: newPaid > 0 ? newPaid : undefined,
        payments: journal.length ? journal : undefined,
        /* On ne coupe le lien que si c'est BIEN cette pièce-là. Supprimer le
           premier règlement d'un rituel qui en compte deux ne doit pas détacher
           la facture qui, elle, existe toujours. */
        invoiceId: a.invoiceId === invoiceId ? undefined : a.invoiceId,
        /* Plus aucun argent sur le rendez-vous : le prix que l'argent avait
           figé se libère, comme à l'annulation (10 octobre 2026). Tant qu'un
           versement reste, il reste figé. */
        ...(newPaid <= 0 && journal.length === 0 ? prixLibereParLAnnulation(a) : {}),
        /* Et la remise que le comptoir avait écrite s'en va avec le dernier
           argent (10 octobre 2026, comme à l'annulation). */
        ...(newPaid <= 0 && journal.length === 0 ? remiseDuComptoirRendue(a) : {}),
      }
    : a)));
  return appt;
}

/** REMISE À ZÉRO des encaissements : SUPPRIME toutes les factures PAYÉES d'une
    branche et rembobine leurs rituels (impayés, honoré → confirmé, points repris),
    pour re-passer chaque paiement à la main avec des factures neuves. Les usages
    d'avoir liés sont annulés (le solde du compte est restauré). Ne touche NI les
    devis, NI les factures non payées (brouillon/envoyée). Renvoie le décompte.
    ⚠ Destructif : à faire APRÈS une sauvegarde. Les pourboires déjà saisis
    (magasin séparé) ne sont pas repris — à vérifier à la main. */
export function resetAllPaidInvoices(branchId: string): { invoices: number; appts: number; avoirsRestored: number } {
  const paid = invoicesStore.get().filter((i) => i.branchId === branchId && i.kind === 'facture' && i.status === 'payée');
  if (paid.length === 0) return { invoices: 0, appts: 0, avoirsRestored: 0 };
  const paidIds = new Set(paid.map((i) => i.id));

  /* Rituels réglés par ces factures (lien invoiceId) → rembobinés d'un bloc. */
  const linked = appointmentsStore.get().filter((a) => a.invoiceId && paidIds.has(a.invoiceId));
  for (const a of linked) {
    reverseHonorPoints(a); // reprise best-effort avant de couper le lien
    /* Le stock rembobine avec l'encaissement : les sorties de la recette
       disparaissent du journal, la réserve remonte. Sans cela, annuler puis
       ré-encaisser consommerait la recette deux fois. */
    rembobinerRituel(a.id);
  }
  if (linked.length) {
    const linkedIds = new Set(linked.map((a) => a.id));
    /* Un rituel honoré qui redevient « confirmé » garde la lecture qu'il avait
       (9 octobre 2026, voir `rituelDeshonore`) : sans elle, tout l'historique
       encaissé à la Caisse, jamais figé, se relirait au tarif du jour. */
    const parIdDuCatalogue = new Map(servicesStore.get().map((s) => [s.id, s] as const));
    appointmentsStore.set((prev) => prev.map((a) => (linkedIds.has(a.id)
      ? { ...(a.status === 'honoré' ? rituelDeshonore(a, parIdDuCatalogue) : a), ...remiseDuComptoirRendue(a), paidXof: undefined, invoiceId: undefined, pointsAwarded: false }
      : a)));
  }

  /* Avoirs consommés par ces factures : on retire l'écriture d'usage → le solde
     du compte remonte, comme si l'encaissement n'avait jamais eu lieu. */
  const usages = creditMovementsStore.get().filter((m) => m.kind === 'usage' && m.invoiceId && paidIds.has(m.invoiceId));
  if (usages.length) {
    const usageIds = new Set(usages.map((m) => m.id));
    creditMovementsStore.set((prev) => prev.filter((m) => !usageIds.has(m.id)));
  }

  /* Suppression des factures payées (les numéros repartiront de zéro) — et
     avec elles, d'un seul geste, toutes les sorties de stock qu'elles
     référencent, plus les préparations qu'elles tenaient. */
  invoicesStore.set((prev) => prev.filter((i) => !paidIds.has(i.id)));
  retirerParReferences(paid.map((i) => i.number));
  detacherFacture(paid.map((i) => i.id));

  return { invoices: paid.length, appts: linked.length, avoirsRestored: usages.length };
}

/* ══ LA FENÊTRE « ENCAISSER LE RITUEL » EST RETIRÉE — 15 décembre 2026 (Portes du paiement, V7) ══
   `PayAppointmentModal` et son écran « C'est réglé » (`EcranCEstRegle`) ont
   quitté le Trône : une seule fenêtre encaisse, la vente de la Caisse (D5).
   Ce qu'elle savait encore faire vit dans la vente
   (`vente/caisse/ce-que-savait-la-fenetre-pur`) : le rituel offert, le
   forfait qui a bougé, la Gamme ou le pourboire d'un rituel réglé, la
   collecte MTN à rapprocher ; « Terminer la séance » honore sans envoyer le
   lien Régler (décision M08 de la directrice). Restent ici les écrivains que
   d'autres écrans appellent : la pièce d'un rituel non encaissé
   (`factureAEnvoyer`), celle d'un rituel déjà réglé
   (`emettreLaPieceDuRituelRegle`), l'honneur, l'annulation. */

/** ÉMETTRE LA FACTURE D'UN RITUEL NON ENCAISSÉ (15 août) — « comment je gère
    une facture impayée ? Je dois l'envoyer au client, j'ai besoin de
    télécharger la pièce. »

    Jusqu'ici, une pièce ne naissait qu'à l'ENCAISSEMENT : un rituel rendu et
    non payé n'avait rien à envoyer, et il fallait ressaisir ses lignes à la
    main dans Factures & devis pour réclamer son dû.

    La série est MND, jamais F : la série F est forcée « payée » par le
    constructeur, et la lecture des résidus (F + envoyée = encaissement
    annulé) resterait fausse. Cette pièce-ci naît « envoyée » — un dû réclamé,
    pas un franc encaissé. Elle n'entre dans aucune caisse et ne change pas
    l'état de paiement du rituel : encaisser plus tard suivra son chemin
    normal.

    Idempotente : un rituel qui porte déjà sa facture ouverte ne la réémet pas
    — deux réclamations pour la même dette, c'est une dette qui double. */
export function factureAEnvoyer(
  appt: Appointment,
  byId: Map<string, Service>,
  branchId: string,
  /** LE PRIX PLEIN DE CHAQUE PRESTATION, AU TARIF DE LA TÊTE — 4 septembre
      2026. Même dette que `alignerFacturesDuRituel` le 12 août : `svcPriceForAppt`
      ne connaît que la longueur et le catalogue, et ignore les planchers par
      calibre, le tarif au lock et le Juste Prix. L'appelant passe SON contexte
      tarifaire ; le repli reste l'ancien calcul pour ne rien casser d'un appel
      nu, mais il sous-tarife toute tête qui n'est pas au barème de référence. */
  prixPlein: (s: Service) => number = (s) => svcPriceForAppt(appt, s),
  /** LE GESTE DE LA MAISON SUR CHAQUE LIGNE — 9 octobre 2026. Même règle que
      `alignerFacturesDuRituel` : le geste l'emporte sur la remise de ligne
      (on ne remise pas ce qui est déjà donné). Sans contexte, aucun geste :
      l'appel nu garde son comportement d'avant. */
  gesteOf: (s: Service) => number = () => 0,
): { ok: true; inv: Invoice; deja: boolean } | { ok: false; erreur: string } {
  const du = apptDueXof(appt, byId);
  /* ══ UNE PIÈCE À ZÉRO EST UNE ATTESTATION — 4 septembre 2026 ═══════
     « Je ne vois toujours pas le bouton sur le RDV. La facture ne peut pas être
     émise » (Yéman).

     LE GARDE REFUSAIT TOUT RITUEL QUI NE DOIT RIEN. Le raisonnement était juste
     pour une RÉCLAMATION — on ne réclame pas ce qu'on n'attend pas — mais il
     confondait deux papiers. Une cliente dont le rituel est couvert par son
     abonnement, ou offert, a droit à une PIÈCE : ce qui a été fait, ce que cela
     vaut, et pourquoi elle ne doit rien. C'est ce papier-là qu'elle garde, et
     c'est lui qui manque à son histoire quand il n'existe pas.

     ELLE NAÎT SOLDÉE, jamais « envoyée » : une pièce qui ne réclame rien ne
     doit pas aller grossir les impayés du mois. Le sens est le même que le
     bouton « Solder · rien à encaisser » de l'écran des factures. */
  const soldeeDeNaissance = du <= 0;
  const dejaLa = invoicesStore.get().find((i) => i.apptId === appt.id && i.kind === 'facture'
    && (soldeeDeNaissance || i.status !== 'payée'));
  if (dejaLa) return { ok: true, inv: dejaLa, deja: true };

  const inv = nouvelleFacture(factureNeuveDuRituel(appt, byId, branchId, prixPlein, gesteOf));
  const avecLien: Invoice = { ...inv, apptId: appt.id };
  invoicesStore.set((prev) => [avecLien, ...prev]);
  return { ok: true, inv: avecLien, deja: false };
}

/** LA PIÈCE DE « TERMINER LA SÉANCE », SANS L'ÉCRIRE — 16 décembre 2026 (la
    pièce préparée). Ce que `factureAEnvoyer` passe à `nouvelleFacture`, mot
    pour mot : le Trône ouvert la prépare d'avance pour le serveur
    (`piece-preparee-pur`). `tete` : la fiche de la soignée, quand l'appelant
    la tient déjà (la vue qui relève les champs lus) ; sinon celle du magasin. */
export function factureNeuveDuRituel(
  appt: Appointment,
  byId: Map<string, Service>,
  branchId: string,
  prixPlein: (s: Service) => number = (s) => svcPriceForAppt(appt, s),
  gesteOf: (s: Service) => number = () => 0,
  tete: Client | undefined = clientsStore.get().find((c) => c.id === appt.clientId),
): Parameters<typeof nouvelleFacture>[0] {
  const du = apptDueXof(appt, byId);
  const soldeeDeNaissance = du <= 0;
  const services = apptServices(appt, byId);
  const net = apptNetXof(appt, byId);
  /* UNE LIGNE PAR PRESTATION, à son prix plein ET avec sa remise : la cliente
     doit reconnaître son rituel dans la pièce, geste compris.

     L'INDEX VIENT DE `serviceIds`, PAS DE `services` — même garde que partout
     ailleurs : les deux divergent dès qu'une fiche a quitté le catalogue, et la
     remise irait au geste voisin, en silence. */
  const { lines: lignes, remiseGlobaleXof: remise } = lignesDuRituelPiece({
    gestes: services.map((sv) => {
      const pos = appt.serviceIds.indexOf(sv.id);
      const r = remiseDeLigne(appt, pos >= 0 ? pos : 0);
      /* Un geste en francs s'écrit en francs (5 novembre 2026). */
      const fr = francsDuGeste(gesteOf, sv);
      if (fr > 0) return { nom: sv.name, pleinXof: prixPlein(sv), remisePct: 0, remiseXof: fr };
      const g = Math.max(0, Math.min(100, Math.round(gesteOf(sv))));
      return { nom: sv.name, pleinXof: prixPlein(sv), remisePct: g > 0 ? g : r.pct, remiseXof: g > 0 ? 0 : r.xof };
    }).concat(
      /* LES LIGNES EXCEPTIONNELLES (27 décembre 2026) : une ligne chacune, à son prix, sans remise. */
      (appt.lignesLibres ?? []).map((l) => ({ nom: l.libelle, pleinXof: Math.max(0, Math.round(l.prixXof)), remisePct: 0, remiseXof: 0 })),
    ),
    netXof: net,
    libelleNu: apptLabel(appt, byId),
  });
  /* LE PAYEUR DU FOYER, COMME À L'ENCAISSEMENT — 15 décembre 2026.
     « Quand je termine la séance la facture doit aller directement chez son
     mari » (Yéman) : son mari est le ★ payeur de leur foyer. La voie
     « Encaisser » mettait déjà la pièce au nom du payeur (`payerClientIdOf`,
     la soignée en mention, `forClientId`) ; celle-ci, qui sert « Terminer la
     séance », le Point et la facture du foyer, ne lisait que `apptPayeurId` :
     la pièce restait au nom de la soignée, et l'envoi, qui écrit au
     `clientId`, partait sur SON WhatsApp. Même règle ici, même ordre : le
     geste offert d'abord, puis le compte famille, puis elle-même. */
  const payeurId = appt.offertPar || (tete ? payerClientIdOf(tete, familiesStore.get()) : apptPayeurId(appt));
  const payeurFiche = payeurId !== appt.clientId ? clientsStore.get().find((c) => c.id === payeurId) : undefined;
  return {
    branchId,
    serie: 'MND',
    status: soldeeDeNaissance ? 'payée' : 'envoyée',
    /* LA PIÈCE PORTE LE JOUR DU RITUEL, PAS CELUI OÙ ON LA RÉCLAME.
       Sans cette ligne, `nouvelleFacture` retombait sur aujourd'hui : une
       facture éditée avec trois semaines de retard datait du jour de la
       saisie, et le chiffre d'affaires du mois de la prestation partait
       grossir celui du mois du rattrapage. La voie « Encaisser » le faisait
       déjà (`invDate = appt.date`) ; celle-ci l'avait oublié.
       Repli sur aujourd'hui seulement si le rituel n'a pas de date. */
    date: appt.date || undefined,
    clientId: payeurId,
    clientName: payeurFiche?.name ?? appt.clientName,
    forClientId: payeurId !== appt.clientId ? appt.clientId : undefined,
    lines: lignes,
    globalDiscountXof: remise || undefined,
    discountLabel: remise > 0 && appt.remiseFamille ? 'Remise famille' : undefined,
    theme: 'Aube',
    master: appt.master,
    /* LA PIÈCE DIT POURQUOI ELLE NE RÉCLAME RIEN. Un papier à zéro sans un mot
       se lit comme une erreur de la Maison, et c'est la cliente qui appelle
       pour comprendre. */
    note: soldeeDeNaissance
      ? `Rituel du ${appt.date}${appt.coveredBySub ? ', couvert par son abonnement' : ', rien à régler'}.`
      : `Rituel du ${appt.date}${(appt.paidXof ?? 0) > 0 ? ` · déjà réglé ${appt.paidXof}, reste ${du}` : ''}`,
  };
}

/* ══ LA PIÈCE D'UN RITUEL DÉJÀ RÉGLÉ — 7 septembre 2026 ══════════════

   « J'ai toujours des rituels sans pièce en janvier, février, mars… rectifie
   ça » (Yéman).

   `factureAEnvoyer` sait déjà construire la pièce ; ce qu'il ne faisait pas,
   c'est MONTER LES VERSEMENTS DESSUS. Or `invoiceReglements` invente un
   versement à toute pièce « payée » sans journal — daté du jour de la pièce,
   sans tiroir : la caisse « Reprise 2025 » aurait disparu du registre à
   l'instant même où la pièce naissait. Les versements montent donc avec leur
   date, leur moyen et leur caisse, et le rendez-vous garde le lien des deux
   côtés — c'est lui qui sort la ligne du registre des « sans pièce ». */
export function emettreLaPieceDuRituelRegle(
  appt: Appointment,
  byId: Map<string, Service>,
  branchId: string,
): { ok: boolean; deja: boolean; pieceId?: string } {
  /* UN RITUEL RENDU SEULEMENT (contre-relecture V7, 15 décembre 2026, P1) :
     un rendez-vous à venir, en attente ou annulé ne reçoit pas de pièce de
     rituel réglé. Une facture « payée » d'avance, ou à 0 F, pour une séance
     pas encore faite resterait si elle était annulée. */
  if (appt.status !== 'honoré') return { ok: false, deja: false };
  const r = factureAEnvoyer(appt, byId, branchId);
  if (!r.ok) return { ok: false, deja: false };
  const inv = r.inv;
  const versements: InvoicePayment[] = (appt.payments ?? [])
    .filter((v) => (v.amountXof ?? 0) > 0)
    .map((v) => ({
      id: v.id, date: v.date, amountXof: v.amountXof,
      method: (v.method ?? 'Espèces') as PaymentMethod,
      ...(v.cashbox ? { cashbox: v.cashbox } : {}),
      ...(v.note ? { note: v.note } : {}),
    }));
  invoicesStore.set((prev) => prev.map((i) => {
    if (i.id !== inv.id) return i;
    const journal = [
      ...(i.payments ?? []),
      ...versements.filter((v) => !(i.payments ?? []).some((x) => x.id === v.id)),
    ];
    /* L'ACOMPTE VÉRIFIÉ ET L'ARGENT D'UN CARNET D'AVANT LE JOURNAL (P1) : ils
       montent sur la pièce, comme la vente les monte (`lArgentAMonterSurLaPiece`),
       en « Acompte » sans caisse, à leur jour. Sans eux, la pièce restait
       « envoyée » d'un reste que le rituel ne doit pas (l'acompte), ou naissait
       « payée » sans journal, et `invoiceReglements` lui inventait un versement.
       Une pièce d'avant déjà soldée ne reçoit rien de plus : sans journal,
       elle reste telle quelle ; avec son journal, rien n'y manque. */
    const soldeeDAvant = r.deja && i.status === 'payée';
    const monte: InvoicePayment[] = [];
    if (!soldeeDAvant) {
      const acompte = lAcompteAMonter(appt, { ...i, payments: journal });
      if (acompte > 0) {
        monte.push({ id: `ip-${uid()}`, date: (appt.depositConfirmedAt ?? appt.date ?? todayISO()).slice(0, 10), amountXof: acompte, method: 'Acompte', note: 'Acompte reçu avant le comptoir' });
      }
      const carnetDAvant = (appt.payments?.length ?? 0) === 0 ? Math.round(Number(appt.paidXof) || 0) : 0;
      /* Ce que la pièce porte déjà de cet argent : ni la Gamme, ni les frais de
         carte, ni l'acompte vrai (le rendez-vous le tient à part). */
      const dejaSurLaPiece = journal
        .filter((v) => !/^Gamme\b/.test(v.note ?? '') && !estVersementDeFraisDeCarte(v) && !estLAcompteVrai(v))
        .reduce((s, v) => s + (Number(v.amountXof) || 0), 0);
      if (carnetDAvant > dejaSurLaPiece) {
        monte.push({ id: `ip-${uid()}`, date: (appt.date || todayISO()).slice(0, 10), amountXof: carnetDAvant - dejaSurLaPiece, method: 'Acompte', note: NOTE_DU_CARNET_MONTE });
      }
    }
    if (journal.length === (i.payments?.length ?? 0) && monte.length === 0) return i;
    const posee = { ...i, payments: [...journal, ...monte] };
    return { ...posee, status: invoiceSoldee(posee) ? 'payée' as const : 'envoyée' as const };
  }));
  appointmentsStore.set((prev) => prev.map((x) => (x.id === appt.id
    ? {
        ...x,
        invoiceId: inv.id,
        payments: x.payments?.map((v) => ({ ...v, invoiceId: inv.id })),
      }
    : x)));
  /* La pièce émise (ou retrouvée) : Encaissements et la fiche du rendez-vous l'ouvrent ensuite (Portes, V6). */
  return { ok: true, deja: r.deja, pieceId: inv.id };
}
