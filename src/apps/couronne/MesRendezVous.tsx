import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useBranch } from '../../shared/branches';
import { ecrisRendezVous, useAppointments, type Appointment } from '../../shared/agenda';
import { useClients, useFamilies } from '../../shared/clients';
import { tetesPortees } from '../../shared/accounts';
import { useServices } from '../../shared/catalog';
import { askNotifyPermission, downloadIcs, notifyLocal, type IcsEvent } from '../../shared/ics';
import { enablePush, pushNotify, pushNotifyStaff } from '../../shared/push';
import { useExceptionsHoraires, useSettings } from '../../shared/settings';
import { useBlocages } from '../../shared/blocages';
import { useBilans, type Bilan } from '../../shared/bilans';
import { getSyncState, quandTablePrete, subscribeSync, tablePrete } from '../../shared/sync';
import { TABLES_DU_CARNET, ficheIntrouvable, lectureDesRdvEnEchec } from './fiche-pure';
import { BilanLecteur } from './Tabs';
import {
  DOW_LETTERS,
  MONTHS,
  dayLabelIso,
  dayLabelIsoFr,
  fmtDuration,
  freeSlots,
  placesDeLaRemiseDe,
  useAucuneRemise,
  useCreneauxOccupes,
  pad2,
  todayIso,
  useClientId,
} from './lib';
import { useOffers } from '../../shared/offers';
import { codeNormalise, estAPlaces, laPlageDite, porteSurLHeureDeLaVenue } from '../../shared/offres-pur';
import { estHorsDeLaPlage, estLaPlacePartie, laPlaceDuJour } from './places-pure';
import { etatDeLaSeance, seDeplaceEnLigne } from '../../shared/abonnee-pur';
import { estSuggere } from '../../shared/rendez-vous-suggere-pur';
import { etatDeLAttente } from '../../shared/rendez-vous-en-attente-pur';
import { decaleLeJour } from '../../shared/ia-faits-pur';
import { prenomDUsage } from '../../shared/civilite';
import { ETAT_SEANCE, appelleLaMaison, dateDansLaPhrase, leJour, seanceDuRelevé, useRelevesDe } from './releve';
import { annulationParElle } from '../../shared/terminer-et-regler-pur';
import { ReglerDAvance } from './ReglerAvantApres';
import { t, prix } from './i18n';
import { nomEtEnClair } from '../../shared/en-clair-pur';
import { momentDuSalon, moisDuSalon } from '../../shared/calendrier';
import HeuresDeCotonou from './HeuresDeCotonou';

/* MES RENDEZ-VOUS — voir, déplacer, annuler.
   Le déplacement reprend le calendrier de la réservation (créneaux libres réels) ;
   il repasse le rendez-vous « en attente » pour que la maison re-confirme.
   « Calendrier » télécharge un fichier .ics : le rappel natif du téléphone. */

/* LA FICHE D'UN RENDEZ-VOUS — 7 octobre 2026 (maquette « Le rendez-vous
   s'ouvre partout », validée : « construis »). Chaque carte de Ma Couronne qui
   montre un rendez-vous l'ouvre ICI, sur sa fiche : son moment, ses gestes,
   son acompte, et ce qu'on peut en faire (calendrier, déplacer, annuler ; ou,
   passé, le refaire et relire son bilan). `ouvrir` désigne la fiche à ouvrir
   d'entrée ; sans lui, l'écran s'ouvre sur la liste, comme avant.

   AUCUN NOM DE MAÎTRE : la Maison choisit qui s'occupe d'elle (règle des 30
   secondes, 29 septembre). Ce qui part au Trône garde le sien. */
type Props = {
  onClose: () => void;
  onBook: () => void;
  toast: (msg: string) => void;
  ouvrir?: string;
  /** LE GESTE DEMANDÉ DEPUIS L'ONGLET (20 octobre 2026) : la fiche s'ouvre
      directement sur l'annulation ou le déplacement, qui disent leur effet. */
  geste?: 'annuler' | 'deplacer';
  onRefaire?: (a: Appointment) => void;
};

export default function MesRendezVous({ onClose, onBook, toast, ouvrir, geste, onRefaire }: Props) {
  const { branch, currency } = useBranch();
  const [services] = useServices();
  const [appts] = useAppointments();
  const clientId = useClientId();
  /* LE FOYER ENTIER (TEMPS 2) : les rendez-vous des têtes qu'elle porte se
     lisent ici aussi — réserver pour Keli puis ne plus la voir serait pire
     que ne rien ouvrir. La RLS (0036) ne montre que les mineurs de SA famille. */
  const [tousClients] = useClients();
  const [familles] = useFamilies();
  const moi = tousClients.find((c) => c.id === clientId);
  const tetes = useMemo(
    () => (moi ? tetesPortees(moi, tousClients, familles, todayIso()) : []),
    [moi, tousClients, familles],
  );

  /* LE RELEVÉ DE CHAQUE TÊTE (20 octobre 2026) : l'état d'une séance, son
     rang dans la formule et l'effet d'une annulation se lisent au juge
     unique, le même que l'accueil et le Trône. */
  const idsDesTetes = useMemo(() => [clientId, ...tetes.map((x) => x.id)], [clientId, tetes]);
  const releves = useRelevesDe(idsDesTetes);
  const jourC = leJour();
  const seanceDe = (a: Appointment) => seanceDuRelevé(releves.get(a.clientId) ?? null, a.id);
  const etatDit = (a: Appointment) => ETAT_SEANCE[etatDeLaSeance(a, jourC)];
  /* « JE CONFIRME » (15 novembre 2026, le rendez-vous suggéré) : son oui, écrit
     sur le rendez-vous comme le bouton WhatsApp l'écrit ; la relance trois
     jours avant ne part plus, le rappel de la veille suivra. */
  /* PROPOSÉ PAR LA MAISON : une suggestion posée après sa venue. Une place
     qu'elle a prise elle-même sur le site et qui attend son « Je confirme »
     (`attenduJusquAu`, 18 novembre 2026) porte la même marque pour faire
     taire les rappels, mais elle l'a réservée : elle se confirme sur
     WhatsApp, jamais par ce bouton. */
  const proposeeParLaMaison = (a: Appointment): boolean => estSuggere(a) && etatDeLAttente(a) === null;
  const confirmeLaProposition = async (a: Appointment) => {
    const ok = await ecrisRendezVous(a.id, { confirmeeParLaClienteLe: new Date().toISOString(), autreMomentDemandeLe: undefined });
    toast(ok
      ? t('C’est noté : la Maison vous attend le {jour} à {heure}.', { jour: dayLabelIso(a.date), heure: a.time })
      : t('Votre confirmation n’est pas arrivée à la maison. Réessayez dans un instant.'));
  };
  /** Les heures qui séparent maintenant du début de la séance (heure de Cotonou). */
  const heuresAvant = (a: Appointment): number =>
    (Date.parse(`${a.date}T${a.time.length === 5 ? a.time : '00:00'}:00+01:00`) - Date.now()) / 3_600_000;
  /** Ce que l'annulation fera, dit AVANT d'agir. */
  const effetDeLAnnulation = (a: Appointment): { texte: string; compte: boolean } => {
    const x = seanceDe(a);
    const moins24 = heuresAvant(a) < 24;
    if (!x || !x.s.compte) {
      return moins24
        ? { texte: t('À moins de 24 h, le créneau est déjà tenu pour vous. Écrivez à la Maison si vous ne pouvez pas venir.'), compte: false }
        : { texte: t('Plus de 24 h avant : rien n’est dû, le créneau est rendu.'), compte: false };
    }
    /* UNE SÉANCE DE FORMULE NE SE PERD PAS (6 novembre 2026) : annulée à
       n'importe quelle heure, elle revient à la formule. */
    const ligne = x.c.seances.find((l) => a.serviceIds.includes(l.serviceId));
    return ligne && ligne.incluses !== null && ligne.disponibles !== null
      ? { texte: t('Rien n’est compté. La séance revient à votre formule : {avant} → {apres} disponibles sur {total}.', { avant: ligne.disponibles, apres: ligne.disponibles + 1, total: ligne.incluses }), compte: false }
      : { texte: t('Rien n’est compté, la séance revient à votre formule.'), compte: false };
  };
  /** La séance d'une formule ne se déplace pas au-delà de sa fin. */
  const finPourDeplacer = (a: Appointment): string | null => {
    const x = seanceDe(a);
    if (!x || !x.s.compte) return null;
    return x.c.mode === 'cycle' ? (x.c.lune ? decaleLeJour(x.c.lune.au, -1) : null) : x.c.finIso;
  };

  const mine = useMemo(
    () => {
      const miens = new Set([clientId, ...tetes.map((x) => x.id)]);
      return appts
        .filter((a) => miens.has(a.clientId))
        .slice()
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    },
    [appts, clientId, tetes]
  );

  /* « À venir » se juge à Cotonou, pas sur le téléphone (26 novembre 2026). */
  const salon = momentDuSalon();
  const nowTime = `${pad2(Math.floor(salon.minutes / 60))}:${pad2(salon.minutes % 60)}`;
  const today = todayIso();
  const isUpcoming = (a: Appointment) =>
    (a.status === 'confirmé' || a.status === 'en attente') &&
    (a.date > today || (a.date === today && a.time >= nowTime));

  const upcoming = mine.filter(isUpcoming);

  /* La fiche ouverte : désignée d'entrée (une carte, une notification), ou
     touchée dans la liste. Une nouvelle désignation la remplace. */
  const [ficheId, setFicheId] = useState<string | null>(ouvrir ?? null);
  useEffect(() => { if (ouvrir) setFicheId(ouvrir); }, [ouvrir]);
  const fiche = ficheId ? mine.find((a) => a.id === ficheId) : undefined;
  /* UNE FICHE INTROUVABLE N'EST PAS UNE FICHE QUI SE CHARGE — 10 octobre
     2026 (revue de code). Un rendez-vous effacé au Trône, ou d'une tête sortie
     du foyer, gardait l'écran sur « se charge » pour toujours, sans retour
     vers la liste : une notification gardée y ramenait à chaque fois. Une
     fois les rendez-vous lus, l'écran dit qu'il n'est plus au carnet.

     LUS, ET BIEN LUS (reprise du même jour). « Prête » veut dire résolue, même
     sur une lecture ÉCHOUÉE, et « les miens » dépend aussi des fiches et du
     foyer : le RDV d'une fille mineure, ouvert à froid, se disait disparu le
     temps que les fiches arrivent, et un poste hors ligne déclarait disparu
     ce qu'il ne pouvait que ne pas joindre. On attend les trois tables, et on
     ne dit « plus au carnet » que sur une lecture réussie (`fiche-pure.ts`). */
  const [tablesLues, setTablesLues] = useState(() => TABLES_DU_CARNET.every((x) => tablePrete(x)));
  useEffect(() => {
    if (tablesLues) return;
    for (const x of TABLES_DU_CARNET) quandTablePrete(x, () => setTablesLues(TABLES_DU_CARNET.every((y) => tablePrete(y))));
  }, [tablesLues]);
  const etatSync = useSyncExternalStore(subscribeSync, getSyncState, getSyncState);
  const introuvable = ficheIntrouvable({
    tablesResolues: tablesLues,
    lectureEnEchec: lectureDesRdvEnEchec(etatSync),
    enLigne: etatSync.online && (typeof navigator === 'undefined' || navigator.onLine !== false),
  });
  const ouvreLaFiche = (a: Appointment) => setFicheId(a.id);
  const auClavier = (a: Appointment) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvreLaFiche(a); }
  };
  const [bilans] = useBilans();
  const bilanDe = (a: Appointment): Bilan | undefined =>
    bilans.find((b) => b.apptId === a.id) ?? bilans.find((b) => !b.apptId && b.clientId === a.clientId && b.date === a.date);
  const [bilanOuvert, setBilanOuvert] = useState<Bilan | null>(null);
  /* Le net annoncé à la réservation, quand il a été figé : jamais recalculé ici. */
  const netAnnonce = (a: Appointment): number | null =>
    a.priceXof == null ? null : Math.max(0, Math.round(a.priceXof * (1 - (a.discountPct ?? 0) / 100)) - (a.discountXof ?? 0));
  /* Ses cinq derniers passages, en résumé (29 septembre 2026). */
  const past = mine.filter((a) => !isUpcoming(a)).slice(-5).reverse();

  /* `pourLaMaison` : ce qui part au Trône (push du personnel) reste en
     français ; ce qu'elle lit suit sa langue. */
  const names = (a: Appointment, pourLaMaison = false) => {
    /* Ce qu'elle lit porte les mots en clair (25 novembre 2026, « Rituel
       Sówà™ (traitement anti-poux) ») ; ce qui part au Trône, le nom seul. */
    const base = a.serviceIds.map((id) => services.find((s) => s.id === id))
      .map((s) => (s ? (pourLaMaison ? s.name : nomEtEnClair(s.name, s.enClair)) : ''))
      .filter(Boolean).join(' + ') ||
      (pourLaMaison ? 'Rituel de la maison' : t('Rituel de la maison'));
    /* Le rituel d'une tête portée se nomme : « — pour Keli ». */
    const tete = a.clientId !== clientId ? tetes.find((x) => x.id === a.clientId) : undefined;
    if (!tete) return base;
    const prenom = prenomDUsage(tete);
    return pourLaMaison ? `${base}, pour ${prenom}` : t('{rituel}, pour {prenom}', { rituel: base, prenom });
  };

  const durationOf = (a: Appointment) => {
    const total = a.serviceIds.reduce((n, id) => n + (services.find((s) => s.id === id)?.durationMin ?? 60), 0);
    return total || 60;
  };

  /* ---- Calendrier du téléphone : un événement par séance (série complète) ---- */
  const addToCalendar = (a: Appointment) => {
    const group = a.seriesId ? mine.filter((x) => x.seriesId === a.seriesId && x.status !== 'annulé') : [a];
    const events: IcsEvent[] = group.map((x) => ({
      title: `Maison MND · ${names(x)}`,
      description: x.seriesTotal ? t('Séance {i}/{n}', { i: x.seriesIndex ?? '', n: x.seriesTotal }) : branch.name,
      location: branch.name,
      dateIso: x.date,
      time: x.time,
      durationMin: durationOf(x),
      alarmMin: 120,
    }));
    downloadIcs(events, 'rituel-maison-mnd.ics');
    toast(t('Fichier calendrier téléchargé, votre téléphone vous rappellera 2 h avant.'));
  };

  /* ---- Modifier : nouvelle date + heure, comme à la réservation ---- */
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [monthIdx, setMonthIdx] = useState(0);
  const [selIso, setSelIso] = useState<string | null>(null);

  /* QUATRE FENÊTRES, DONC TROIS MOIS PLEINS DEVANT SOI — 6 septembre 2026,
     « ouvrir le calendrier sur 4 mois pour le client ».

     MÊME RÈGLE QU'À LA RÉSERVATION, et ce n'est pas un détail de symétrie :
     une cliente qui peut RÉSERVER à quatre mois mais ne peut REPORTER qu'à
     trois se heurte au mur sur le chemin le plus agaçant des deux, celui où
     elle a déjà un rendez-vous et cherche à s'arranger. */
  const months = useMemo(() => {
    /* À partir du mois du salon (26 novembre 2026). */
    return moisDuSalon(4).map(({ y, m }) => ({ y, m, label: `${MONTHS[m]} ${y}` }));
  }, []);
  /* Borné : un index hors liste rendrait `month` indéfini, et l'écran blanc. */
  const month = months[Math.min(Math.max(0, monthIdx), months.length - 1)];

  /* L'agenda sans le rendez-vous déplacé : son propre créneau redevient libre. */
  const others = useMemo(() => (editing ? appts.filter((x) => x.id !== editing.id) : appts), [appts, editing]);

  /* Les murs du calendrier — `freeSlots` les lit dans les registres, l'abonnement
     d'ici re-rend la grille quand ils bougent. */
  const [blocages] = useBlocages();
  const [exceptions] = useExceptionsHoraires();

  /* CE QUE LE SALON A DÉJÀ PRIS, vu du serveur — la RLS ne montre à une
     cliente que ses propres rendez-vous (migration 0079).

     ET SANS CELUI QU'ELLE DÉPLACE : son ancien créneau doit redevenir libre,
     ici comme dans `others`. On le reconnaît à son jour, son heure et son
     maître, les trois seules choses que le serveur consent à dire. */
  const fenetreOccup = useMemo(() => {
    const p0 = months[0];
    const dn = months[months.length - 1];
    return {
      du: `${p0.y}-${pad2(p0.m + 1)}-01`,
      au: `${dn.y}-${pad2(dn.m + 1)}-${pad2(new Date(dn.y, dn.m + 1, 0).getDate())}`,
    };
  }, [months]);
  const occupesTous = useCreneauxOccupes(branch.id, fenetreOccup.du, fenetreOccup.au);
  const occupes = useMemo(() => (editing
    ? occupesTous.filter((c) => !(c.jour === editing.date && c.debut === editing.time && c.maitre === editing.master))
    : occupesTous), [occupesTous, editing]);

  /* Les heures d'ouverture arrivent APRÈS le premier rendu : sans elles dans
     les dépendances, la grille garde sa réponse d'avant. Voir Booking. */
  const [reglages] = useSettings();

  /* ══ SA PLACE LIMITÉE, AU DÉPLACEMENT — 4 novembre 2026 ═══════════════
     Un rendez-vous qui tient une place (Places limitées, −15 %) la GARDE à
     sa date, même si le jour s'est rempli depuis (`offreTenue`). Un autre
     jour ne la garde que s'il y reste des places, telles que la base les
     dit. Le calendrier le montre en cuivre AVANT qu'elle ne choisisse, et la
     Maison redit le prix en confirmant tout déplacement. Aux prix convenus
     ou abonnée, rien ne se montre (une seule remise). */
  const [offresDeLaMaison] = useOffers();
  const aucuneRemise = useAucuneRemise(editing?.clientId);
  const placeTenue = editing
    ? offresDeLaMaison.find((o) => estAPlaces(o)
      && ((!!editing.offreId && editing.offreId === o.id) || (!!editing.codeOffre && codeNormalise(editing.codeOffre) === codeNormalise(o.code))))
    : undefined;
  /* À SON HEURE — 18 décembre 2026 (« le mercredi et le samedi de 16h à
     18h », Yéman). Une place bornée en heures ne tient qu'à une heure de sa
     plage, même à sa date : déplacée de 16 h à 10 h, elle ne tient plus.
     `quand` : l'heure d'un créneau, ou les heures libres d'un jour pour le
     calendrier (le jour se marque si l'une tombe dans la plage). */
  const laPlaceVautLe = (iso: string | undefined, quand: string | readonly string[], sansRemiseDeLaTete: boolean): boolean => !!iso && !!editing && !!placeTenue && !!laPlaceDuJour([placeTenue], {
    branchId: editing.branchId,
    dateIso: iso,
    serviceIds: editing.serviceIds,
    carte: placesDeLaRemiseDe(branch.id),
    aujourdhui: today,
    ...(typeof quand === 'string' ? { heure: quand } : { heuresDuJour: quand }),
    aucuneRemise: sansRemiseDeLaTete,
    offreTenue: iso === editing.date ? placeTenue.id : undefined,
  });
  /* Ce qu'elle VOIT : le cuivre et « −15 % », jamais aux prix convenus. */
  const laPlaceTientLe = (iso: string | undefined, quand: string | readonly string[]): boolean => laPlaceVautLe(iso, quand, aucuneRemise);
  /* ══ SA PLACE NE SURVIT PAS AU DÉPLACEMENT — 18 décembre 2026 ═════════
     Décision de la session : une place tenue ne survit ni à une heure sortie
     de la plage, ni à un jour sorti de ses jours. `deplacer_une_seance`
     garde le code, l'offre et les remises de ligne, et la garde de la base ne
     rejuge pas une place tenue le même jour : déplacée de 16 h à 10 h, elle
     garderait sa remise à 10 h. La fonction ne sait pas ôter la marque ; Ma
     Couronne ne PROPOSE donc que les jours et les heures où la place la suit
     (la règle de l'offre, comme la base, sans regarder la tête). Pour un
     autre moment, elle écrit à la Maison, qui déplace au Trône et ôte la
     marque. */
  const laPlaceLaSuit = (iso: string | undefined, quand: string | readonly string[]): boolean => laPlaceVautLe(iso, quand, false);

  const calCells = useMemo(() => {
    if (!editing) return [];
    const dur = durationOf(editing);
    /* LA SÉANCE D'UNE FORMULE : pas au-delà de sa fin, et plus d'ici à moins
       de 24 h : la Maison décide (tranché au sélecteur le 20 octobre 2026). */
    const fin = finPourDeplacer(editing);
    const bloque = !!seanceDe(editing)?.s.compte && !seDeplaceEnLigne(editing, new Date().toISOString());
    const first = new Date(month.y, month.m, 1);
    const daysIn = new Date(month.y, month.m + 1, 0).getDate();
    /* Les heures libres voyagent avec le jour (18 décembre 2026) : sa place
       bornée en heures ne marque que le jour où l'une tombe dans sa plage. */
    const cells: { key: string; day: number | null; iso?: string; free: boolean; heures: string[] }[] = [];
    for (let i = 0; i < first.getDay(); i++) cells.push({ key: `b${i}`, day: null, free: false, heures: [] });
    for (let d = 1; d <= daysIn; d++) {
      const iso = `${month.y}-${pad2(month.m + 1)}-${pad2(d)}`;
      const heures = !bloque && iso >= today && (!fin || iso <= fin) ? freeSlots(iso, editing.master, dur, others, services, branch.id, occupes) : [];
      cells.push({ key: iso, day: d, iso, free: heures.length > 0, heures });
    }
    return cells;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, month, others, services, branch.id, today, blocages, exceptions, occupes, reglages]);

  const dayTimes =
    editing && selIso ? freeSlots(selIso, editing.master, durationOf(editing), others, services, branch.id, occupes) : [];
  /* Les heures proposées : celles où sa place la suit, si elle en tient une
     (18 décembre 2026) ; toutes les heures libres sinon, comme avant. */
  const heuresProposees = placeTenue ? dayTimes.filter((h) => laPlaceLaSuit(selIso ?? undefined, h)) : dayTimes;
  /* « Votre remise vaut de 16 h à 18 h : … » ; la plage illisible ne se dit
     pas, elle ne prend aucune heure. */
  const laRemiseVautA = (): string => {
    const plage = laPlageDite(placeTenue);
    return plage
      ? t('Votre remise vaut {plage} : choisissez l’une de ces heures, ou écrivez à la Maison.', { plage })
      : t('Votre remise ne vaut pas à cette heure : choisissez-en une autre, ou écrivez à la Maison.');
  };

  const openEdit = (a: Appointment) => {
    setEditing(a);
    setMonthIdx(0);
    setSelIso(null);
  };

  /* LE DÉPLACEMENT PORTE LE MÊME RISQUE QUE L'ANNULATION — un rituel déplacé
     ici et resté à sa vieille heure au Trône, c'est une cliente qui vient
     quand personne ne l'attend. Même chemin, même vérification, même aveu. */
  const reschedule = async (heure: string) => {
    if (!editing || !selIso) return;
    /* JAMAIS UN MOMENT OÙ SA PLACE NE LA SUIT PAS (18 décembre 2026) : la
       liste ne les propose pas ; un écran resté ouvert pendant que la Maison
       règle son offre ne les envoie pas non plus. */
    if (placeTenue && !laPlaceLaSuit(selIso, heure)) {
      toast(aucuneRemise ? t('Pour ce jour, écrivez à la Maison.') : laRemiseVautA());
      return;
    }
    const a = editing;
    const iso = selIso;
    setEditing(null);
    setSelIso(null);
    /* Le libellé du Trône reste en français ; le sien suit sa langue. */
    const label = `${names(a, true)} · ${dayLabelIsoFr(iso)} à ${heure}`;
    /* LE SERVEUR D'ABORD (20 octobre 2026) : `deplacer_une_seance` vérifie la
       fin du contrat, la place et la lune. Tant qu'il n'est pas posé en base,
       l'écriture d'avant prend le relais. */
    const parLaMaison = await appelleLaMaison<{ ok?: boolean; raison?: string }>('deplacer_une_seance', { p_appt_id: a.id, p_date: iso, p_time: heure });
    if (!parLaMaison.ok && !parLaMaison.absente) {
      toast(parLaMaison.raison === 'moins_de_24_h' ? t('À moins de 24 h, écrivez à la Maison : elle la déplace avec vous.')
        : parLaMaison.raison === 'fin' ? t('Cette date est après la fin de votre formule.')
          : parLaMaison.raison === 'place' ? t('Ce moment vient d’être pris. Choisissez-en un autre.')
            /* HORS DE LA PLAGE (18 décembre 2026) : la garde refuse la remise
               à cette heure. Ce n'est pas une place partie : le jour en garde,
               à d'autres heures, et on le dit avec la plage. */
            : estHorsDeLaPlage(parLaMaison.raison)
              ? (aucuneRemise ? t('La Maison n’a pas pu déplacer cette séance. Écrivez-lui.') : laRemiseVautA())
            /* LA PLACE LIMITÉE PARTIE (4 novembre 2026) : le garde des places
               refuse ; rien ne bouge, et aucun prix ne change en silence. */
            : estLaPlacePartie(parLaMaison.raison)
              ? t('La dernière place à −{pct} % de ce jour vient de partir. Choisissez un jour en cuivre, ou écrivez à la Maison.', { pct: Math.round(placeTenue?.discountPct ?? 0) })
              : t('La Maison n’a pas pu déplacer cette séance. Écrivez-lui.'));
      return;
    }
    const transmis = parLaMaison.ok ? true : await ecrisRendezVous(a.id, { date: iso, time: heure, status: 'en attente' });
    if (!transmis) {
      toast(t('Déplacement non transmis, prévenez la maison.'));
      setNonTransmis({ a: { ...a, date: iso, time: heure }, geste: 'déplacement' });
      return;
    }
    void pushNotifyStaff(
      'Rendez-vous déplacé · Ma Couronne',
      `${a.clientName ?? 'Une cliente'} · ${label}, à confirmer`,
      '/trone/#/calendrier',
    );
    const body = t('{rituel} · {jour} à {heure}, en attente de confirmation de la maison.', { rituel: names(a), jour: dayLabelIso(iso), heure });
    const titre = t('Rendez-vous modifié');
    void enablePush(clientId).then((subbed) => {
      if (subbed) void pushNotify(clientId, titre, body, `${import.meta.env.BASE_URL}#/rdv/${a.id}`);
      else void askNotifyPermission().then((ok) => { if (ok) notifyLocal(titre, body); });
    });
    toast(t('Rendez-vous déplacé, la maison confirmera.'));
  };

  /* ---- Annuler : confirmation explicite, l'acompte reste acquis ---- */
  const [cancelling, setCancelling] = useState<Appointment | null>(null);

  /* L'ANNULATION QUI N'ARRIVAIT PAS (16 août) — le rituel du 19 août, annulé
     ici, n'est jamais revenu annulé au Trône : l'écriture partait, le serveur
     l'écartait sans un mot, et l'écran félicitait. Trois défauts réparés :
     ① on DEMANDE au serveur ce qu'il a fait (`ecrisRendezVous`) ; ② si rien
     n'est passé, on le DIT — une bande cuivre, pas un toast vert qui s'efface ;
     ③ LA MAISON EST PRÉVENUE : le seul push partait à la cliente elle-même,
     personne au salon n'apprenait qu'un créneau se libérait. */
  /* CE QUI N'EST PAS PARTI — le rendez-vous tel qu'elle le veut, et le geste
     qu'elle a fait. Les deux sont nécessaires pour le redire et le refaire. */
  const [nonTransmis, setNonTransmis] = useState<{ a: Appointment; geste: 'annulation' | 'déplacement' } | null>(null);

  const annuler = async (a: Appointment) => {
    /* RÉGLÉ D'AVANCE, IL NE S'ANNULE PAS D'ICI (7 novembre 2026, « Régler
       avant et après ») : aucun remboursement ne part tout seul ; elle écrit à
       la Maison, qui annule au Trône et décide. La base le refuse aussi
       (`annuler_une_seance` et la garde, 0172). */
    if (annulationParElle(a) === 'ecrire-a-la-maison') { toast(t('Ce rendez-vous est réglé d’avance : écrivez à la Maison pour l’annuler.')); return; }
    /* LE SERVEUR D'ABORD (20 octobre 2026) : `annuler_une_seance` date
       l'annulation ; le juge rend ensuite la séance à la formule. Tant qu'il n'est
       pas posé en base, l'écriture d'avant prend le relais. */
    const parLaMaison = await appelleLaMaison<{ ok?: boolean; raison?: string }>('annuler_une_seance', { p_appt_id: a.id });
    if (!parLaMaison.ok && parLaMaison.raison === 'regle_d_avance') { toast(t('Ce rendez-vous est réglé d’avance : écrivez à la Maison pour l’annuler.')); return; }
    if (!parLaMaison.ok && !parLaMaison.absente) { toast(t('La Maison n’a pas pu annuler cette séance. Écrivez-lui.')); return; }
    const transmis = parLaMaison.ok ? true : await ecrisRendezVous(a.id, { status: 'annulé' });
    const body = t('{rituel} du {jour} à {heure}, annulé.', { rituel: names(a), jour: dayLabelIso(a.date), heure: a.time });
    const titre = t('Rendez-vous annulé');
    if (transmis) {
      setNonTransmis(null);
      void pushNotifyStaff(
        'Rendez-vous annulé · Ma Couronne',
        `${a.clientName ?? 'Une cliente'} · ${names(a, true)} · ${dayLabelIsoFr(a.date)} à ${a.time}`,
        '/trone/#/calendrier',
      );
      void enablePush(clientId).then((subbed) => {
        if (subbed) void pushNotify(clientId, titre, body, `${import.meta.env.BASE_URL}#/rdv/${a.id}`);
        else void askNotifyPermission().then((ok) => { if (ok) notifyLocal(titre, body); });
      });
      toast(t('Rendez-vous annulé, la maison est prévenue.'));
      return;
    }
    /* DIRE VRAI : sur ce téléphone il est annulé, au salon il ne l'est pas.
       Tant qu'elle n'a pas appelé, le créneau lui reste réservé. */
    setNonTransmis({ a, geste: 'annulation' });
    toast(t('Annulation non transmise, prévenez la maison.'));
  };

  const confirmCancel = () => {
    if (!cancelling) return;
    const a = cancelling;
    setCancelling(null);
    void annuler(a);
  };

  /* LE GESTE DEMANDÉ DEPUIS L'ONGLET, une fois, quand la fiche est là. */
  const gesteFait = useRef<string | null>(null);
  useEffect(() => {
    if (!geste || !fiche || gesteFait.current === `${fiche.id}:${geste}`) return;
    gesteFait.current = `${fiche.id}:${geste}`;
    if (geste === 'annuler') setCancelling(fiche);
    else openEdit(fiche);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geste, fiche?.id]);

  return (
    <div className="mc-overlayscreen mc-slide" style={{ zIndex: 42 }}>
      <div className="mc-flowhead mc-flowhead--split">
        <div>
          {editing ? (
            <>
              <button className="mc-linkback" onClick={() => { setEditing(null); setSelIso(null); }}>
                ← {fiche ? t('Votre rituel') : t('Mes rendez-vous')}
              </button>
              <h1 className="mc-flowhead__h1" style={{ marginTop: 8 }}>{t('Déplacer le rituel.')}</h1>
            </>
          ) : ficheId ? (
            <>
              <button className="mc-linkback" onClick={() => setFicheId(null)}>
                ← {t('Mes rendez-vous')}
              </button>
              <h1 className="mc-flowhead__h1" style={{ marginTop: 8 }}>{t('Votre rituel.')}</h1>
            </>
          ) : (
            <>
              <div className="mc-micro-eyebrow">{t('Votre agenda · la maison suit')}</div>
              <h1 className="mc-flowhead__h1" style={{ marginTop: 4 }}>{t('Mes rendez-vous.')}</h1>
            </>
          )}
        </div>
        <button className="mc-x" aria-label={t('Fermer')} onClick={onClose}>✕</button>
      </div>

      <div className="mc-scroll mc-flowbody">
        {/* L'ANNULATION QUI N'EST PAS PARTIE — elle reste à l'écran tant que le
            geste n'a pas abouti. Un toast s'efface en deux secondes ; un
            créneau qu'on croit rendu, non. */}
        {nonTransmis && (
          <div className="mc-nontransmis">
            <b>{nonTransmis.geste === 'annulation'
              ? t('Votre annulation n’est pas arrivée à la maison.')
              : t('Votre déplacement n’est pas arrivé à la maison.')}</b>
            <span>
              {nonTransmis.geste === 'annulation'
                ? t('{rituel}, annulé sur ce téléphone, mais la Maison garde encore votre créneau du {jour} à {heure}.', { rituel: names(nonTransmis.a), jour: dayLabelIso(nonTransmis.a.date), heure: nonTransmis.a.time })
                : t('{rituel}, déplacé sur ce téléphone au {jour} à {heure}, mais la Maison vous attend encore à l’ancienne heure.', { rituel: names(nonTransmis.a), jour: dayLabelIso(nonTransmis.a.date), heure: nonTransmis.a.time })}
              {' '}
              {branch.phone
                ? t('Appelez la maison au {tel}, ou réessayez dans un instant.', { tel: branch.phone })
                : t('Appelez la maison, ou réessayez dans un instant.')}
            </span>
            <button
              className="mc-textbtn"
              onClick={() => {
                const { a, geste } = nonTransmis;
                if (geste === 'annulation') void annuler(a);
                else void ecrisRendezVous(a.id, { date: a.date, time: a.time, status: 'en attente' })
                  .then((ok) => {
                    if (!ok) { toast(t('Toujours pas transmis, appelez la maison.')); return; }
                    setNonTransmis(null);
                    toast(t('Déplacement transmis, la maison confirmera.'));
                  });
              }}
            >
              {t('Réessayer')} →
            </button>
          </div>
        )}
        {editing ? (
          /* -------- déplacement : calendrier + heures libres -------- */
          <div className="mc-fade">
            <div className="mc-prefillnote">
              {t('{rituel} · actuellement {jour} à {heure}', { rituel: names(editing), jour: dayLabelIso(editing.date), heure: editing.time })}
              {editing.seriesTotal ? <>{' · '}{t('séance {i}/{n}', { i: editing.seriesIndex ?? '', n: editing.seriesTotal })}</> : null}
            </div>
            {(() => {
              /* L'EFFET DU DÉPLACEMENT, DIT AVANT D'AGIR (décision 3). */
              const x = seanceDe(editing);
              if (!x || !x.s.compte) return null;
              const fin = finPourDeplacer(editing);
              /* À MOINS DE 24 H, PAS EN LIGNE : la Maison la déplace avec elle
                 (tranché au sélecteur). Rien n'est jamais compté. */
              const enLigne = seDeplaceEnLigne(editing, new Date().toISOString());
              const numero = (branch.phone ?? '').replace(/\D/g, '');
              return (
                <div className={`ab-effet ${enLigne ? '' : 'is-compte'}`} style={{ margin: '0 0 14px' }}>
                  {!enLigne
                    ? (
                      <>
                        {t('À moins de 24 h, écrivez à la Maison : elle la déplace avec vous.')}
                        {numero && (
                          <>
                            {' '}
                            <a href={`https://wa.me/${numero}?text=${encodeURIComponent(`Bonjour, je voudrais déplacer ma séance du ${dayLabelIsoFr(editing.date)} à ${editing.time}.`)}`}
                              target="_blank" rel="noreferrer">{t('Écrire à la Maison')}</a>
                          </>
                        )}
                      </>
                    )
                    : fin
                      ? t('Votre séance reste dans votre formule ; choisissez un autre moment avant le {date}.', { date: dateDansLaPhrase(fin) })
                      : t('Votre séance reste dans votre formule.')}
                </div>
              );
            })()}
            <div className="mc-calnav">
              <button onClick={() => setMonthIdx(Math.max(0, monthIdx - 1))} disabled={monthIdx === 0}>‹</button>
              {/* Le mois se dit à l'affichage, dans sa langue (MONTHS suit la langue). */}
              <span>{`${MONTHS[month.m]} ${month.y}`}</span>
              <button
                onClick={() => setMonthIdx(Math.min(months.length - 1, monthIdx + 1))}
                disabled={monthIdx === months.length - 1}
              >
                ›
              </button>
            </div>
            <div className="mc-calgrid mc-calgrid--dows">
              {DOW_LETTERS.map((d, i) => <div key={i}>{d}</div>)}
            </div>
            <div className="mc-calgrid">
              {calCells.map((c) => {
                if (c.day === null) return <span key={c.key} />;
                /* Le jour où sa place limitée tient, en cuivre (4 novembre 2026). */
                const tient = c.free && laPlaceTientLe(c.iso, c.heures);
                /* Un jour où sa place ne la suit pas ne se choisit pas
                   (18 décembre 2026) : la Maison le déplace avec elle. */
                const horsDeSaPlace = c.free && !!placeTenue && !laPlaceLaSuit(c.iso, c.heures);
                const libre = c.free && !horsDeSaPlace;
                return (
                  <button
                    key={c.key}
                    className={`mc-calday ${c.iso === selIso ? 'is-sel' : ''} ${libre ? 'is-free' : 'is-off'}${tient ? ' is-offre' : ''}`}
                    onClick={() => {
                      if (!c.free) { toast(t('Aucune disponibilité ce jour.')); return; }
                      if (horsDeSaPlace) {
                        toast(aucuneRemise ? t('Pour ce jour, écrivez à la Maison.') : t('Votre remise ne tient pas ce jour. Choisissez un jour en cuivre, ou écrivez à la Maison.'));
                        return;
                      }
                      setSelIso(c.iso!);
                    }}
                  >
                    {c.day}
                    {tient && <small className="mc-calday__offre">−{placeTenue?.discountPct ?? 0} %</small>}
                    {libre && c.iso !== selIso && !tient && <i />}
                  </button>
                );
              })}
            </div>
            <div className="mc-callegend">
              <span />{t('Jours avec créneaux libres')} · {fmtDuration(durationOf(editing))}
            </div>
            {/* LA LÉGENDE DIT SA PLAGE ET CE QUI RESTE À FAIRE (18 décembre
                2026) : seuls les jours en cuivre se proposent ; pour un autre
                moment, elle écrit à la Maison. Aux prix convenus, aucune
                remise ne se dit. */}
            {placeTenue && (aucuneRemise ? (
              <div className="mc-callegend">
                <span />{t('Pour un autre moment, écrivez à la Maison.')}
              </div>
            ) : (
              <div className="mc-callegend mc-callegend--offre">
                <span />{laPlageDite(placeTenue)
                  ? t('Places limitées : votre remise de {pct} % tient les jours en cuivre, {plage}. Pour un autre moment, écrivez à la Maison.', { pct: Math.round(placeTenue.discountPct ?? 0), plage: laPlageDite(placeTenue) })
                  : t('Places limitées : votre remise de {pct} % tient les jours en cuivre. Pour un autre jour, écrivez à la Maison.', { pct: Math.round(placeTenue.discountPct ?? 0) })}
              </div>
            ))}

            {selIso && (
              <div className="mc-fade" style={{ marginTop: 20 }}>
                <div className="mc-micro-eyebrow" style={{ marginBottom: 10 }}>{dayLabelIso(selIso)} · {t('heures libres')}</div>
                {/* SA REMISE A SES HEURES (18 décembre 2026) : le toucher
                    déplace aussitôt, on le dit donc AVANT : seules les heures
                    de sa plage se proposent, « Votre remise vaut de 16 h à
                    18 h : choisissez l’une de ces heures, ou écrivez à la
                    Maison. » */}
                {placeTenue && !aucuneRemise && laPlageDite(placeTenue) && heuresProposees.length > 0 && (
                  <div className="mc-callegend mc-callegend--offre" style={{ margin: '0 0 10px' }}>
                    <span />{laRemiseVautA()}
                  </div>
                )}
                <div className="mc-stack">
                  {heuresProposees.map((heure) => {
                    /* Une offre sans plage vaut toute la journée : ses heures restent comme avant. */
                    const tientIci = porteSurLHeureDeLaVenue(placeTenue) && laPlaceTientLe(selIso, heure);
                    return (
                      <button key={heure} className="mc-slotcard" onClick={() => reschedule(heure)}>
                        <div>
                          <div className="mc-slotcard__time">{heure}</div>
                          <div className="mc-slotcard__who">{fmtDuration(durationOf(editing))}</div>
                        </div>
                        <span className="mc-slotcard__free">{t('Choisir')}{tientIci ? ` · −${placeTenue?.discountPct ?? 0} %` : ''}</span>
                      </button>
                    );
                  })}
                  {heuresProposees.length === 0 && (
                    <div className="mc-emptyline">{t('Plus de créneau ce jour, choisissez un autre jour.')}</div>
                  )}
                </div>
                {heuresProposees.length > 0 && <HeuresDeCotonou />}
              </div>
            )}
            <div className="mc-footnote" style={{ textAlign: 'left', marginTop: 16 }}>
              {t('Le déplacement repasse le rendez-vous en attente, la maison le re-confirme.')}
            </div>
          </div>
        ) : fiche ? (
          /* -------- la fiche d'UN rendez-vous -------- */
          (() => {
            const a = fiche;
            const aVenir = isUpcoming(a);
            const net = netAnnonce(a);
            const bilan = !aVenir ? bilanDe(a) : undefined;
            const tete = a.clientId !== clientId ? tetes.find((x) => x.id === a.clientId) : undefined;
            return (
              <div className="mc-fade mc-fiche">
                <div className="mc-micro-eyebrow">{aVenir ? t('Votre rituel') : t('Votre rituel · passé')}</div>
                <div className="mc-fiche__quand">{dayLabelIso(a.date)}<br />{a.time}</div>
                <div className="mc-fiche__etat">
                  <span className={`mc-stchip ${etatDit(a).cls}`}>{t(etatDit(a).dit)}</span>
                  <span>{fmtDuration(durationOf(a))} · {branch.name}</span>
                </div>
                <div className="mc-recapcard" style={{ textAlign: 'left' }}>
                  {tete && <div className="mc-recapcard__meta">{t('Pour {prenom}', { prenom: prenomDUsage(tete) })}</div>}
                  {a.serviceIds.map((id, i) => {
                    const s = services.find((x) => x.id === id);
                    return (
                      <div key={`${id}-${i}`} className="mc-recapcard__line">
                        <span>{s ? nomEtEnClair(s.name, s.enClair) : t('Rituel de la maison')}</span>
                        <span>{s?.durationMin ? fmtDuration(s.durationMin) : ''}</span>
                      </div>
                    );
                  })}
                  {a.seriesTotal && (
                    <div className="mc-recapcard__line"><span>{t('Séance {i}/{n}', { i: a.seriesIndex ?? '', n: a.seriesTotal })}</span><span /></div>
                  )}
                  {(() => {
                    /* CE QU'ELLE CONSOMME DE LA FORMULE (20 octobre 2026). */
                    const x = seanceDe(a);
                    if (!x || !x.s.compte) return null;
                    return (
                      <div className="mc-recapcard__line">
                        <span>{t('Incluse')}</span>
                        <span>{x.c.mode === 'cycle' || !x.s.rang || !x.s.total
                          ? t('{nom} · 0 F', { nom: x.c.nom })
                          : t('séance {n} sur {total} · {nom} · 0 F', { n: x.s.rang, total: x.s.total, nom: x.c.nom })}</span>
                      </div>
                    );
                  })()}
                  {net != null && !seanceDe(a)?.s.compte && (
                    <div className="mc-recapcard__line"><span>{t('Total annoncé')}</span><span>{prix(net, currency)}</span></div>
                  )}
                  {a.depositXof != null && (
                    <div className="mc-recapcard__line"><span>{a.depositConfirmed ? t('Acompte reçu') : t('Acompte')}</span><span>{prix(a.depositXof, currency)}</span></div>
                  )}
                </div>
                {/* RÉGLER D'AVANCE (7 novembre 2026) : jusqu'à l'heure du rituel, au prix connu. */}
                {aVenir && <ReglerDAvance rdv={a} />}
                {/* LE RENDEZ-VOUS SUGGÉRÉ (15 novembre 2026) : la Maison l'a proposé
                    après sa venue ; elle n'a rien réservé. Un toucher le confirme,
                    ou elle choisit un autre moment. */}
                {aVenir && proposeeParLaMaison(a) && (
                  <div className="mc-propose">
                    <b>{t('Proposé par la Maison')}</b>
                    <span>{t('Après votre dernière venue, la Maison vous garde cette place. Vous n’avez rien réservé : confirmez-la d’un toucher, ou choisissez un autre moment.')}</span>
                    <div className="mc-fiche__acts">
                      <button className="mc-rdvact" onClick={() => { void confirmeLaProposition(a); }}>{t('Je confirme')}</button>
                      <button className="mc-rdvact" onClick={() => openEdit(a)}>{t('Un autre moment')}</button>
                    </div>
                  </div>
                )}
                {aVenir ? (
                  <div className="mc-fiche__acts">
                    <button className="mc-rdvact" onClick={() => addToCalendar(a)}>{t('Calendrier')}</button>
                    <button className="mc-rdvact" onClick={() => openEdit(a)}>{t('Déplacer')}</button>
                    <button className="mc-rdvact mc-rdvact--danger" onClick={() => setCancelling(a)}>{t('Annuler')}</button>
                  </div>
                ) : (
                  <div className="mc-stack" style={{ gap: 10 }}>
                    {onRefaire && a.serviceIds.length > 0 && (
                      <button className="mc-cta mc-cta--copper" onClick={() => onRefaire(a)}>{t('Refaire ce rituel')}</button>
                    )}
                    {bilan && (
                      <button className="mc-cta mc-cta--outline" onClick={() => setBilanOuvert(bilan)}>{t('Lire mon bilan de séance')}</button>
                    )}
                  </div>
                )}
                {branch.mapsUrl && (
                  <a className="mc-textbtn" href={branch.mapsUrl} target="_blank" rel="noopener noreferrer">{t('Itinéraire vers la Maison →')}</a>
                )}
                <div className="mc-footnote" style={{ textAlign: 'left' }}>{t('La Maison choisit qui s’occupe de vous.')}</div>
              </div>
            );
          })()
        ) : ficheId ? (
          <div className="mc-stack" style={{ gap: 12 }}>
            <div className="mc-emptyline">{introuvable === 'plus-au-carnet'
              ? t('Ce rendez-vous n’est plus au carnet.')
              : introuvable === 'injoignable'
                ? t('Ce rendez-vous ne se lit pas pour l’instant : la connexion manque.')
                : t('Le rendez-vous se charge.')}</div>
            <button className="mc-cta mc-cta--outline" onClick={() => setFicheId(null)}>{t('Mes rendez-vous')}</button>
          </div>
        ) : (
          /* -------- liste : à venir puis passés récents -------- */
          <div className="mc-fade">
            <div className="mc-sectionlabel" style={{ margin: '0 0 10px' }}>{t('À venir')}</div>
            {upcoming.length === 0 && (
              <div className="mc-emptyzone">
                <div className="mc-emptyzone__glyph">♛</div>
                <div className="mc-emptyzone__t">{t('Aucun rituel à venir.')}</div>
                <div className="mc-emptyzone__s">
                  {t('Votre couronne mérite sa prochaine séance, la maison vous attend.')}
                </div>
                <button className="mc-cta mc-cta--copper" style={{ marginTop: 22 }} onClick={onBook}>
                  {t('Réserver un rituel')}
                </button>
              </div>
            )}
            <div className="mc-stack" style={{ gap: 10 }}>
              {upcoming.map((a) => (
                <div key={a.id} className="mc-rdvcard mc-rdvcard--ouvrable" role="button" tabIndex={0} onClick={() => ouvreLaFiche(a)} onKeyDown={auClavier(a)}>
                  <div className="mc-rdvcard__top">
                    <span className="mc-rdvcard__when">{dayLabelIso(a.date)} · {a.time}</span>
                    <span className={`mc-stchip ${etatDit(a).cls}`}>{t(etatDit(a).dit)}</span>
                  </div>
                  <div className="mc-rdvcard__svc">{names(a)}</div>
                  <div className="mc-rdvcard__meta">{fmtDuration(durationOf(a))} · {branch.name}</div>
                  {(a.seriesTotal || a.depositXof != null) && (
                    <div className="mc-rdvcard__chips">
                      {a.seriesTotal && <span className="mc-pillseal">{t('Séance {i}/{n}', { i: a.seriesIndex ?? '', n: a.seriesTotal })}</span>}
                      {a.depositXof != null && (
                        <span className="mc-pillseal">{a.depositConfirmed ? t('Acompte reçu') : t('Acompte')} · {prix(a.depositXof, currency)}</span>
                      )}
                    </div>
                  )}
                  <div className="mc-rdvcard__acts" onClick={(e) => e.stopPropagation()}>
                    {proposeeParLaMaison(a) && <button className="mc-rdvact" onClick={() => { void confirmeLaProposition(a); }}>{t('Je confirme')}</button>}
                    <button className="mc-rdvact" onClick={() => openEdit(a)}>{proposeeParLaMaison(a) ? t('Un autre moment') : t('Modifier')}</button>
                    <button className="mc-rdvact" onClick={() => addToCalendar(a)}>{t('Calendrier')}</button>
                    <button className="mc-rdvact mc-rdvact--danger" onClick={() => setCancelling(a)}>{t('Annuler')}</button>
                  </div>
                </div>
              ))}
            </div>

            {past.length > 0 && (
              <>
                <div className="mc-sectionlabel" style={{ margin: '24px 0 10px' }}>{t('Passés récents')}</div>
                <div className="mc-stack" style={{ gap: 10 }}>
                  {past.map((a) => (
                    <div key={a.id} className="mc-rdvcard mc-rdvcard--past mc-rdvcard--ouvrable" role="button" tabIndex={0} onClick={() => ouvreLaFiche(a)} onKeyDown={auClavier(a)}>
                      <div className="mc-rdvcard__top">
                        <span className="mc-rdvcard__when">{dayLabelIso(a.date)} · {a.time}</span>
                        <span className={`mc-stchip ${etatDit(a).cls}`}>{t(etatDit(a).dit)}</span>
                      </div>
                      <div className="mc-rdvcard__svc">{names(a)}</div>
                      <div className="mc-rdvcard__meta">{branch.name}</div>
                      {a.seriesTotal && (
                        <div className="mc-rdvcard__chips">
                          <span className="mc-pillseal">{t('Séance {i}/{n}', { i: a.seriesIndex ?? '', n: a.seriesTotal })}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            {upcoming.length > 0 && (
              <div className="mc-footnote" style={{ textAlign: 'left', marginTop: 18 }}>
                {t('Les rappels passent par votre calendrier (bouton « Calendrier ») et par l’app ouverte, la maison ne peut pas encore vous notifier à distance.')}
              </div>
            )}
          </div>
        )}

        {bilanOuvert && (() => {
          const porteuse = tousClients.find((c) => c.id === bilanOuvert.clientId) ?? moi;
          return porteuse ? (
            <BilanLecteur
              bilan={bilanOuvert}
              porteuse={porteuse}
              onClose={() => setBilanOuvert(null)}
            />
          ) : null;
        })()}

        {/* -------- feuille de confirmation d'annulation -------- */}
        {/* RÉGLÉ D'AVANCE (7 novembre 2026) : la feuille ne propose pas
            d'annuler ; elle dit d'écrire à la Maison, qui annule au Trône et
            décide du règlement. Garder le rendez-vous reste là. */}
        {cancelling && annulationParElle(cancelling) === 'ecrire-a-la-maison' && (() => {
          const numero = (branch.phone ?? '').replace(/\D/g, '');
          return (
            <div className="mc-paysheet mc-fade">
              <div className="mc-paysheet__card mc-rise" style={{ textAlign: 'left' }}>
                <div className="mc-micro-eyebrow">{t('Annulation')}</div>
                <div className="mc-cancel__t">{t('Ce rendez-vous est réglé d’avance.')}</div>
                <div className="mc-cancel__s">
                  {t('{rituel} · {jour} à {heure}.', { rituel: names(cancelling), jour: dayLabelIso(cancelling.date), heure: cancelling.time })}
                </div>
                <div className="ab-effet" style={{ margin: '12px 0 0' }}>
                  {t('Pour l’annuler, écrivez à la Maison : elle s’en occupe avec vous, et votre règlement avec.')}
                </div>
                <div className="mc-cancel__acts">
                  {numero && (
                    <a className="mc-cta mc-cta--copper" href={`https://wa.me/${numero}?text=${encodeURIComponent(`Bonjour, je voudrais annuler mon rendez-vous du ${dayLabelIsoFr(cancelling.date)} à ${cancelling.time}, réglé d’avance.`)}`}
                      target="_blank" rel="noreferrer">{t('Écrire à la Maison')}</a>
                  )}
                  <button className="mc-cta mc-cta--quiet" onClick={() => setCancelling(null)}>{t('Garder le rendez-vous')}</button>
                </div>
              </div>
            </div>
          );
        })()}
        {cancelling && annulationParElle(cancelling) === 'permise' && (
          <div className="mc-paysheet mc-fade">
            <div className="mc-paysheet__card mc-rise" style={{ textAlign: 'left' }}>
              <div className="mc-micro-eyebrow">{t('Annulation')}</div>
              <div className="mc-cancel__t">{t('Annuler ce rendez-vous ?')}</div>
              <div className="mc-cancel__s">
                {t('{rituel} · {jour} à {heure}.', { rituel: names(cancelling), jour: dayLabelIso(cancelling.date), heure: cancelling.time })}
              </div>
              {(() => {
                const e = effetDeLAnnulation(cancelling);
                return <div className={`ab-effet ${e.compte ? 'is-compte' : ''}`} style={{ margin: '12px 0 0' }}>{e.texte}</div>;
              })()}
              {cancelling.depositXof != null && (
                <div className="mc-cancel__warn">
                  {t('L’acompte de {montant} reste acquis à la maison.', { montant: prix(cancelling.depositXof, currency) })}
                </div>
              )}
              <div className="mc-cancel__acts">
                <button className="mc-cta mc-cta--danger" onClick={confirmCancel}>{t('Annuler le rendez-vous')}</button>
                <button className="mc-cta mc-cta--quiet" onClick={() => setCancelling(null)}>{t('Garder le rendez-vous')}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
