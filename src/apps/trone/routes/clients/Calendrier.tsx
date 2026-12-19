import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHead } from '../_ui';
import { useDeclareLeContexte } from '../../prochaine-action/contexte-de-l-ecran';
import { useRendezVousParLAdresse, VisiosDuJour } from '../../prochaine-action/rendez-vous-par-l-adresse';
import { gardeLeDossier, rdvsDeLaCliente } from '../../prochaine-action/rendez-vous-du-dossier';
import { useFichesParId, useMontrerLesEssais } from '../../../../shared/essai';
import { MONTRER_LES_ESSAIS, estUnRdvDEssai, nombreDEssais, rdvsDuCalendrier } from '../../../../shared/essai-pur';
import { BadgeEssai } from './BadgeEssai';
import { BadgeSuggere, classeDuSuggere } from './BadgeSuggere';
import { Button, Segs } from '../../../../ds/components';
import { useBranch, maitreParDefaut } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { bornesDuSalon, appointmentsStore, type Appointment } from '../../../../shared/agenda';
import { ditLeLieu } from '../../../../shared/at-your-home-pur';
import {
  PayStatusPill, RdvModal, ReminderBell, addDaysISO, apptDueXof, apptDurationMin, apptLabelDit, apptPayState, apptTotalXof, frShort, fromISO, pad2, timeToMin, toISO, todayISO,
  useBranchAppointmentsAvecEssais, useBranchClients, useServicesById, useClefDuTarif, type RdvInitial,
} from './_shared';
import { adresseDeLaVente } from '../vente/caisse/adresse-de-la-caisse-pur';
import { retourDuCalendrier, vueDemandee } from '../vente/caisse/les-entrees-de-la-vente-pur';
import { EnDirect } from './EnDirect';
import { FactureDepliee } from './FactureDepliee';
import { deplaceAvecLeFoyer, lesMarquesAvantLeDeplacement, placesOteesDites, quiSuit, remetsLesPlaces } from './foyer-gestes';
import type { MarqueDeLaPlace } from './places-au-trone-pur';
import { useStaff as useMyStaff } from '../../../../shared/auth';
import { useSettings } from '../../../../shared/settings';
import { staffAccessStore } from '../equipe/data';
import { useStore } from '../../../../shared/store';
import { peutEncaisser, voitLesPrix } from '../index';
import { BarreDeSaut } from './AllerA';
import { distanceDeLaSemaine, distanceDite, distanceDuMois, lundiDe } from './aller-a-pur';
import { voiesDuJour } from '../../../../shared/voies-pur';
import { etatDuReport } from '../../../../shared/a-reprogrammer-pur';
import { etatDuReportDit, rdvsAReprogrammer, remetsASonHeure } from './a-reprogrammer';
import { ditLaPlacePrise, ditLaRemise, HEURE_PASSEE, laPlaceDOrigine, peutRevenirASonHeure } from './le-filet-pur';
import { ListeDAttente } from './ListeDAttente';
import { openingForIso } from '../../../../shared/settings';
import { plagesBloquees, useBlocages } from '../../../../shared/blocages';
import { depassementDeLaFermeture, hhmmDeMinutes, PREMIER_RENDEZ_VOUS_MIN, teteLourde } from '../../../../shared/agenda-pur';
import { deplacementDuFoyer } from '../../../../shared/foyer-pur';
import { litLesPlacesALaBase, JUGE_SUR_CE_POSTE } from '../../../../shared/la-place-a-la-base';
import {
  avantLeDeplacement, defaisLeDeplacement, ditLaBase, ditLaPlace, DUREE_DU_DEFAIRE_MS, heureDeLaDepose, jugeLesPoses, laBaseVoitLesPoses,
  laPlaceALaBase, occupantsDuJour, peutGlisser, RAISON_DU_RITUEL_HONORE, type AvantLeDeplacement, type PoseAJuger,
} from '../../../../shared/la-regle-de-pose-pur';
import { jourEnLettres } from '../../../../shared/calendrier';

/* Calendrier — la journée par Maître, la semaine d'un regard. 08:00 → 18:00.
   Déplacer un rendez-vous : glisser le bloc vers un autre créneau (jour) ou un
   autre jour (semaine) ; cliquer l'ouvre en modification.

   UNE SEULE RÈGLE AU DÉPÔT — 1er décembre 2026 (audit du Trône, A5, validé
   par Yéman). Le glisser ne regardait que le même maître : ni les
   fauteuils, ni l'ouverture, ni 08:30, ni les jours fermés, et la vue
   semaine gardait l'heure d'un mardi sur un samedi qui ouvre à 9 h. Le
   dépôt passe désormais par le juge de la fenêtre du rendez-vous
   (`jugeLesPoses`, shared/la-regle-de-pose-pur.ts), foyer compris ; une
   place qui ne tient pas se dit, « Déplacer quand même » ou « Laisser à sa
   place » (l'ouverture et 08:30 ne se forcent pas). Une place qui tient se
   relit à la base avant d'écrire. Un rituel honoré ne se glisse plus (son
   chiffre resterait dans un autre mois). Après un déplacement, « Défaire »
   le remet à sa place, par une modification, quinze secondes. La grille du
   dépôt part de 08:30 et de l'ouverture du jour. */

const HOUR_PX = 56;
/** Ce qu'une carte occupe au moins à l'écran, en minutes : 30 px de haut et
    6 px d'écart (un rendez-vous de quinze minutes en prend plus). */
const CARTE_MIN_MIN = Math.ceil(((30 + 6) / HOUR_PX) * 60);
/** La hauteur où « Encaisser » tient en bas d'une carte sans rien couvrir : le
    nom (première ligne), la prestation (seconde), puis le bouton. En dessous,
    il se range dans la ligne de la prestation (18 novembre 2026). */
const CARTE_ENCAISSER_PX = 64;
/** Sous cette hauteur, une carte n'a qu'une ligne de titre (6 px de marge,
    une ligne de 16,5 px, la moitié d'une seconde). */
const CARTE_DEUX_LIGNES_PX = 44;
const SLOT_MIN = 30; // pas de la grille — calage identique au carnet
const WEEKDAYS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim']; // en-tête de la vue mois

/* Vrai sur téléphone (≤ 640 px) — bascule la vue en agenda vertical / pile de jours. */
function useIsPhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

export default function Calendrier() {
  const moi = useMyStaff();
  /* LA GRILLE SUIT LES HEURES DU SALON. Elle était figée à 8 h – 18 h pendant
     que « Mon mois » jugeait la ponctualité sur 9 h – 20 h : un maître arrivé
     à 8 h 55 pouvait se croire en retard, et le fauteuil de 19 h n'existait
     pas à l'écran. */
  const [reglagesMaison] = useSettings();
  const { ouverture: OPEN_HOUR, fermeture: CLOSE_HOUR } = bornesDuSalon(
    Object.fromEntries(reglagesMaison.hours.map((d) => [d.key, { open: d.open, close: d.close, closed: d.closed }])),
  );
  /* CE N'EST PAS LE ROLE QUI DECIDE DES PRIX, C'EST LE DOMAINE OUVERT. Gerard
     tient le secretariat ET le fauteuil : maitre par son role, il encaisse
     pourtant, et un comptoir sans montants ne sert a rien. */
  const mesDomaines = useStore(staffAccessStore)[0][moi?.user_id ?? ''] ?? {};
  const estMaitre = !voitLesPrix(moi?.role, mesDomaines);
  /* « Encaisser » mène à la Caisse (V6) : il ne se montre qu'à qui l'ouvre. */
  const peutEncaisserIci = peutEncaisser(moi?.role, mesDomaines);
  const { branch, currency } = useBranch();
  const tousLesRdv = useBranchAppointmentsAvecEssais();
  const clients = useBranchClients();
  /* LES ESSAIS (7 novembre 2026, fiches d'essai) : les rendez-vous d'une fiche
     d'essai n'y paraissent pas, sauf si on les demande ; ils occupent pourtant
     le fauteuil (`tousLesRdv` juge les chevauchements). */
  const fichesDuCalendrier = useFichesParId();
  const [montrerLesEssais, setMontrerLesEssais] = useMontrerLesEssais();
  const appts = useMemo(() => rdvsDuCalendrier(tousLesRdv, fichesDuCalendrier, montrerLesEssais), [tousLesRdv, fichesDuCalendrier, montrerLesEssais]);
  const nombreDEssaisCaches = useMemo(() => nombreDEssais(tousLesRdv, fichesDuCalendrier), [tousLesRdv, fichesDuCalendrier]);
  /* À REPROGRAMMER (19 novembre 2026) : hors de la grille, dans leur colonne. */
  const aReprogrammer = useMemo(() => rdvsAReprogrammer(tousLesRdv), [tousLesRdv]);
  const estEssai = (a: Appointment) => estUnRdvDEssai(a, fichesDuCalendrier);
  const byId = useServicesById();
  /* LA PASTILLE DE PAIEMENT SUIT LE TARIF DE LA TÊTE (10 octobre 2026).
     `apptPayState` se lit au rendu, aucun mémo ne le garde : il suffit que
     l'écran se redessine quand le tarif change. */
  useClefDuTarif();
  const today = todayISO();
  /* LE NOM MÈNE À LA FICHE (15 août, demande de Yéman). Le carnet dit qui
     vient ; quand il manque son téléphone — la cloche du rappel barrée le
     signale — il fallait quitter le Calendrier, ouvrir les Clientes et la
     retrouver à la main. Toucher son nom ouvre sa fiche ; toucher le reste du
     bloc ouvre toujours le rituel. */
  const navigate = useNavigate();
  const ouvrirFiche = (clientId: string) => navigate(`/customers?id=${clientId}`);
  /* UN RITUEL HONORÉ QUI DOIT ENCORE NE S'EFFACE PAS — 25 octobre 2026 (« je
     ne retrouve pas le RDV du client Brice dans calendrier, il a pourtant un
     impayé »). Le Calendrier pâlissait TOUT rituel honoré et lui retirait
     « Encaisser » : un rituel rendu mais pas réglé y devenait presque
     invisible, alors que c'est de l'argent à aller chercher. Il ne pâlit
     désormais que s'il ne doit plus rien ; sinon il se marque en cuivre, dit
     son reste (« à encaisser » pour qui ne voit pas les prix) et garde son
     bouton. Le juge est celui du Carnet (`apptPayState`). */
  const doitEncore = (a: Appointment) => { const e = apptPayState(a, byId); return e === 'impayé' || e === 'partiel'; };
  const estEfface = (a: Appointment) => a.status === 'honoré' && !doitEncore(a);
  const honoreDu = (a: Appointment) => a.status === 'honoré' && doitEncore(a);
  const resteDit = (a: Appointment) => (estMaitre ? 'à encaisser' : `reste ${fmtMoney(apptDueXof(a, byId), currency)}`);
  const aEncaisser = (a: Appointment) => peutEncaisserIci && (a.status === 'honoré' ? doitEncore(a) : apptPayState(a, byId) !== 'payé');

  const isPhone = useIsPhone();
  /* OUVRIR À UN JOUR — 27 octobre 2026 : le tableau de bord (la prévision
     du mois) mène ici sur le jour touché, `?jour=AAAA-MM-JJ`, en vue jour. */
  const [params] = useSearchParams();
  const jourDemande = /^\d{4}-\d{2}-\d{2}$/.test(params.get('jour') ?? '') ? (params.get('jour') as string) : null;
  const [view, setView] = useState<'jour' | 'semaine' | 'mois'>('jour');
  const [anchor, setAnchor] = useState(jourDemande ?? today);
  /* LE JOUR DEMANDÉ SUIT L'ADRESSE — 14 novembre 2026. Trouver mène ici
     (« dans 3 semaines ») même quand le Calendrier est déjà ouvert : sans ce
     suivi, l'écran gardait son jour et l'adresse disait autre chose. */
  /* `&vue=` (V6, 15 décembre 2026) : le retour de la vente rend la semaine ou le mois qu'on regardait. */
  const vueDeLAdresse = vueDemandee(params.get('vue'));
  useEffect(() => {
    if (!jourDemande) return;
    setAnchor(jourDemande);
    setView(vueDeLAdresse);
  }, [jourDemande, vueDeLAdresse]);
  /* ALLER À — 14 novembre 2026, maquette « Dans trois semaines ». */
  const [allerOuvert, setAllerOuvert] = useState(false);
  /* Prise de RDV : pré-remplissage du nouveau rendez-vous (jour touché, et en vue
     jour l'heure + le maître de la colonne). null = pas de création en cours. */
  const [createInit, setCreateInit] = useState<RdvInitial | null>(null);
  const [editAppt, setEditAppt] = useState<Appointment | null>(null);
  /* « ENCAISSER » OUVRE LA VENTE (les Portes du paiement, V6, 15 décembre
     2026) : la carte, la facture dépliée et la fiche du rendez-vous mènent à
     `/caisse?rdv=` ; « Retour au Calendrier » ramène à ce jour, dans cette vue
     (la semaine reste la semaine). La fenêtre ne s'ouvre plus d'ici. */
  const encaisse = (a: Appointment) => navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: retourDuCalendrier(anchor, view) } });
  /* LA FACTURE DÉPLIÉE (2 décembre 2026, « déplier pour voir toute la
     facture ») : le rendez-vous de la vue jour dont la facture est ouverte
     sous sa carte. Un seul à la fois ; changer de jour ou de vue la replie. */
  const [factureOuverte, setFactureOuverte] = useState<string | null>(null);
  const replieLaFacture = useCallback(() => setFactureOuverte(null), []);
  useEffect(() => { setFactureOuverte(null); }, [anchor, view]);
  /* EN DIRECT (25 novembre 2026) : le Calendrier est le seul écran où un
     rendez-vous d'essai se voit ; sa fiche y ouvre son devis et son règlement. */
  const [directAppt, setDirectAppt] = useState<Appointment | null>(null);
  /* « LA PROCHAINE ACTION » (1er décembre 2026, lot 1) : `?rdv=` ouvre une fiche,
     `?nouveau=1&client=&services=&dossier=` une création remplie, qui garde sa
     demande ; « Créer » lit le jour regardé. */
  const [dossierDuNouveau, setDossierDuNouveau] = useState<{ dossierId: string; avant: Set<string> } | null>(null);
  useRendezVousParLAdresse({
    ouvreLeRdv: (a) => setEditAppt(a),
    ouvreLaCreation: (initial, dossierId) => {
      setDossierDuNouveau(dossierId ? { dossierId, avant: rdvsDeLaCliente(initial.clientId) } : null);
      setCreateInit({ date: todayISO(), ...initial });
    },
  });
  useDeclareLeContexte({ jour: anchor });

  /* — Déplacement direct (glisser-déposer natif) — */
  const [dragId, setDragId] = useState<string | null>(null); // rituel en cours de déplacement
  const [dropKey, setDropKey] = useState<string | null>(null); // zone survolée (surbrillance)
  const [hint, setHint] = useState<string | null>(null); // indication brève (chevauchement…)
  const grabOffsetY = useRef(0); // prise dans le bloc — pour un calage naturel
  const didDrag = useRef(false); // distingue glisser d'un simple clic
  const touchStart = useRef<{ x: number; y: number; moved: boolean } | null>(null); // tap vs glissement tactile
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashHint = (msg: string) => {
    setHint(msg);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), 2600);
  };

  const clientOf = (id: string) => clients.find((c) => c.id === id);
  const clientName = (id: string) => clientOf(id)?.name ?? 'Cliente de passage';
  /* LE NOM D'UN RENDEZ-VOUS VENU DU SITE — 17 septembre 2026. Une place
     demandée en ligne n'a pas encore de fiche (`clientId` vide) : sans ce
     repli, tout le carnet public s'appelait « Cliente de passage ». Le
     prénom laissé au site tient jusqu'à ce que la Maison ouvre la fiche. */
  const nomDuRdv = (a: Appointment) => clientOf(a.clientId)?.name ?? a.clientName ?? 'Cliente de passage';

  /* Marque « k/N » d'une séance appartenant à une série multi-séances. */
  const serieMark = (a: Appointment): string | null =>
    a.seriesIndex && a.seriesTotal && a.seriesTotal > 1 ? `${a.seriesIndex}/${a.seriesTotal}` : null;

  /* PRIS SUR WHATSAPP · 9 octobre 2026 : la réponse automatique l'a posé
     confirmé au « Je confirme » de la cliente. La marque le dit au calendrier,
     à côté de la série. */
  /* RÉSERVÉ SUR LE SITE (1er décembre 2026, « La prochaine action ») : la même
     marque, pour un rendez-vous pris sur le site (`source: 'site'`). */
  const marqueWhatsApp = (a: Appointment) => (a.source === 'whatsapp'
    ? <span className="trc-cal__serie" title="Pris sur WhatsApp, réponse automatique">WhatsApp</span>
    : a.source === 'site' ? <span className="trc-cal__serie" title="Réservé sur le site">Réservé sur le site</span>
    : null);

  /* LA RÈGLE DE LA FENÊTRE, AU DÉPÔT (1er décembre 2026, audit A5) : les
     fauteuils de la branche, le maître, la tête lourde, l'ouverture du jour,
     08:30, les murs. Les chevauchements se jugent sur TOUS les rendez-vous,
     ceux des fiches d'essai compris (ils occupent le fauteuil). */
  const [blocages] = useBlocages();
  const sieges = Math.max(0, branch.seats ?? 0);
  const lourdeDuRdv = (a: Appointment) => teteLourde((a as { locksAnnonces?: unknown }).locksAnnonces) || teteLourde(clientOf(a.clientId)?.lockCount);
  const jourDitCal = (iso: string) => jourEnLettres(iso).replace(/^./, (c) => c.toLowerCase());

  /** Position Y (px, dans la colonne) → heure calée sur la grille, jamais
      avant l'ouverture du jour ni avant 08:30, au plus tard une demi-heure
      avant la fermeture. */
  const yToTime = (y: number, iso: string): string =>
    heureDeLaDepose({ brutMin: OPEN_HOUR * 60 + (y / HOUR_PX) * 60, pasMin: SLOT_MIN, ouverture: openingForIso(iso), grilleDeMin: OPEN_HOUR * 60, grilleAMin: CLOSE_HOUR * 60 });

  const onDragStart = (e: React.DragEvent, a: Appointment) => {
    if (!peutGlisser(a)) { e.preventDefault(); flashHint(RAISON_DU_RITUEL_HONORE); return; }
    setDragId(a.id);
    didDrag.current = true;
    grabOffsetY.current = e.nativeEvent.offsetY || 0;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', a.id); // Firefox exige une charge utile
  };

  const endDrag = () => {
    setDragId(null);
    setDropKey(null);
  };

  const onDragEnd = () => {
    endDrag();
    // Après un glisser (réussi OU abandonné), libère le clic suivant — sinon le
    // prochain clic réel serait avalé par le garde-fou didDrag. Différé (setTimeout 0)
    // pour gober l'éventuel clic parasite qui suivrait immédiatement le dépôt.
    window.setTimeout(() => { didDrag.current = false; }, 0);
  };

  /* LE FOYER SUIT LE GLISSER — 4 novembre 2026 (le parcours du foyer,
     arbitrage 1). Un rendez-vous du foyer glissé à un autre jour ou une autre
     heure emmène ses sœurs (même jour, même écart), chacune chez son maître ;
     la colonne d'arrivée ne change que le maître du rendez-vous glissé.
     « Seulement elle » se coche dans la fenêtre du rendez-vous. */
  /* LE DÉPÔT, JUGÉ PUIS RELU À LA BASE (1er décembre 2026). Une place qui ne
     tient pas attend la main (`aTrancher`) ; un déplacement fait se défait
     un moment (`aDefaire`). */
  type Depot = { a: Appointment; next: { date: string; time: string; master: string } };
  const [aTrancher, setATrancher] = useState<(Depot & { texte: string }) | null>(null);
  const [aDefaire, setADefaire] = useState<{ avant: AvantLeDeplacement[]; marques: MarqueDeLaPlace[]; texte: string } | null>(null);
  const defaireTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (defaireTimer.current) clearTimeout(defaireTimer.current); }, []);

  /** Les poses du geste : elle à sa nouvelle place, et les têtes de son
      foyer qui la suivent (même jour, même écart, chacune chez son maître). */
  const posesDuDepot = (d: Depot): PoseAJuger[] => {
    const suite = deplacementDuFoyer({ rdv: d.a, rdvs: tousLesRdv, date: d.next.date, time: d.next.time });
    const lignes = suite.length ? suite : [{ id: d.a.id, date: d.next.date, time: d.next.time }];
    return lignes.map((x) => {
      const r = tousLesRdv.find((y) => y.id === x.id) ?? d.a;
      return {
        id: r.id, iso: x.date, heure: x.time, dureeMin: apptDurationMin(r, byId),
        maitre: r.id === d.a.id ? d.next.master : r.master, lourde: lourdeDuRdv(r), qui: nomDuRdv(r),
      };
    });
  };

  const applyMove = (a: Appointment, next: { date: string; time: string; master: string }) => {
    if (a.date === next.date && a.time === next.time && a.master === next.master) return;
    if (!peutGlisser(a)) { flashHint(RAISON_DU_RITUEL_HONORE); return; }
    const d: Depot = { a, next };
    const poses = posesDuDepot(d);
    const ids = poses.map((p) => p.id);
    const echec = jugeLesPoses({
      poses,
      occupantsDe: (iso) => occupantsDuJour(tousLesRdv, iso, { sauf: ids, dureeDe: (x) => apptDurationMin(x, byId), locksDe: (id) => clientOf(id)?.lockCount, quiDe: nomDuRdv }),
      ouvertureDe: openingForIso,
      bloquesDe: (iso, m) => plagesBloquees(blocages, branch.id, iso, m),
      sieges,
      depassementDe: (iso) => depassementDeLaFermeture(iso, today),
    });
    if (echec) {
      const p = poses[echec.indice];
      const r = ditLaPlace(echec.verdict, { heure: p.heure, maitre: p.maitre, jourDit: jourDitCal(p.iso), sansIssue: true });
      const qui = poses.length > 1 ? `${p.qui ?? 'Une tête du foyer'} : ` : '';
      /* L'ouverture et 08:30 ne se forcent pas : le rituel reste à sa place. */
      if (!r || echec.verdict.sansPasseDroit) { flashHint(`${qui}${r?.texte ?? 'Cette place ne tient pas.'} Le rituel reste à sa place.`); return; }
      setATrancher({ ...d, texte: `${qui}${r.texte}` });
      return;
    }
    void relisLaBasePuisDeplace(d, poses);
  };

  /* LA BASE AVANT D'ÉCRIRE : un autre poste, Ma Couronne, le site ou Opale
     ont pu prendre la place depuis. Hors ligne, le poste décide seul. */
  const relisLaBasePuisDeplace = async (d: Depot, poses: PoseAJuger[]) => {
    const iso = d.next.date;
    setHint('La place se vérifie à la base…');
    const lu = await litLesPlacesALaBase(branch.id, iso);
    if (!lu.lu) { deplace(d, lu.pourquoi === 'hors-ligne' ? JUGE_SUR_CE_POSTE : null); return; }
    const retirer = poses
      .map((p) => tousLesRdv.find((x) => x.id === p.id))
      .filter((x): x is Appointment => !!x && x.status !== 'annulé' && !!x.time)
      .map((x) => ({ jour: x.date, maitre: x.master ?? '', debut: x.time }));
    const echec = laBaseVoitLesPoses({ creneaux: lu.creneaux, poses, retirer, sieges });
    if (echec) {
      const p = poses[echec.indice];
      setHint(null);
      setATrancher({ ...d, texte: ditLaBase(echec.verdict, { heure: p.heure, maitre: p.maitre, jourDit: jourDitCal(p.iso) }) ?? 'La base voit cette place prise.' });
      return;
    }
    deplace(d, null);
  };

  /** LE DÉPLACEMENT, ÉCRIT, et sa photo d'avant pour « Défaire ». */
  const deplace = ({ a, next }: Depot, note: string | null) => {
    const avant = avantLeDeplacement(appointmentsStore.get(), posesDuDepot({ a, next }).map((p) => p.id));
    /* La place qui ne tient plus à sa nouvelle heure tombe ; « Défaire »
       la rend (18 décembre 2026). */
    const marques = lesMarquesAvantLeDeplacement(a, next);
    const suit = quiSuit(a);
    const n = deplaceAvecLeFoyer(a, next, { lePrix: (r) => apptTotalXof(r, byId) });
    setATrancher(null);
    setHint(null);
    if (n === 0) return;
    const foyer = n > 1 && suit ? ` ${suit} suit, chacune à son fauteuil ; seulement elle : dans sa fenêtre.` : '';
    const otee = placesOteesDites(marques);
    if (defaireTimer.current) clearTimeout(defaireTimer.current);
    setADefaire({ avant, marques, texte: `Rituel déplacé à ${frShort(next.date)} · ${next.time}.${foyer}${otee ? ` ${otee}` : ''}${note ? ` ${note}` : ''}` });
    defaireTimer.current = setTimeout(() => setADefaire(null), DUREE_DU_DEFAIRE_MS);
  };

  /* LE FILET (3 décembre 2026, carte D-7) : « Le remettre à son heure ».
     Un rendez-vous à reprogrammer d'aujourd'hui ou de demain revient à SA
     place d'origine (sa date, son heure, son maître), jugée par la règle
     du comptoir puis relue à la base, comme un dépôt. Une place qui ne
     tient plus se dit ; « Remettre quand même » reste au comptoir, sauf
     avant l'ouverture ou 08:30. */
  const [aRemettre, setARemettre] = useState<{ a: Appointment; texte: string } | null>(null);
  const remetsLe = async (a: Appointment, quandMeme = false) => {
    if (!peutRevenirASonHeure(a, Date.now())) { setARemettre(null); flashHint(HEURE_PASSEE); return; }
    const duree = apptDurationMin(a, byId);
    let note = '';
    if (!quandMeme) {
      const { verdict } = laPlaceDOrigine(a, {
        durationMin: duree,
        ouverture: openingForIso(a.date),
        occupes: occupantsDuJour(tousLesRdv, a.date, { sauf: [a.id], dureeDe: (x) => apptDurationMin(x, byId), locksDe: (id) => clientOf(id)?.lockCount, quiDe: nomDuRdv }),
        bloques: plagesBloquees(blocages, branch.id, a.date, a.master ?? ''),
        sieges,
        lourde: lourdeDuRdv(a),
        depassementMin: depassementDeLaFermeture(a.date, today),
      });
      if (!verdict.libre) {
        const r = ditLaPlace(verdict, { heure: a.time, maitre: a.master, jourDit: jourDitCal(a.date), sansIssue: true });
        if (!r || verdict.sansPasseDroit) { flashHint(`${r?.texte ?? 'Son heure ne tient plus.'} Il reste à reprogrammer.`); return; }
        setARemettre({ a, texte: ditLaPlacePrise(r.texte) });
        return;
      }
      setHint('La place se vérifie à la base…');
      const lu = await litLesPlacesALaBase(branch.id, a.date);
      if (lu.lu) {
        const vb = laPlaceALaBase({ creneaux: lu.creneaux, iso: a.date, heure: a.time, durationMin: duree, sieges, maitre: a.master, lourde: lourdeDuRdv(a) });
        if (!vb.libre) {
          setHint(null);
          setARemettre({ a, texte: ditLaPlacePrise(ditLaBase(vb, { heure: a.time, maitre: a.master, jourDit: jourDitCal(a.date) }) ?? 'La base voit cette place prise.') });
          return;
        }
      } else if (lu.pourquoi === 'hors-ligne') note = ` ${JUGE_SUR_CE_POSTE}`;
    }
    setARemettre(null);
    setHint(null);
    if (!remetsASonHeure(a.id)) { flashHint('Il vient d’être repris ailleurs : rouvrez-le pour voir sa place.'); return; }
    flashHint(`${ditLaRemise(frShort(a.date), a.time)}${note}`);
  };

  /** « DÉFAIRE » : chacun retrouve sa date, son heure, son maître et son
      foyer d'avant, PAR UNE MODIFICATION (jamais effacer puis recréer). */
  const defais = () => {
    const d = aDefaire;
    if (!d) return;
    appointmentsStore.set((prev) => defaisLeDeplacement(prev, d.avant));
    remetsLesPlaces(d.marques);
    if (defaireTimer.current) clearTimeout(defaireTimer.current);
    setADefaire(null);
    flashHint('Déplacement défait : le rituel est revenu à sa place.');
  };

  /* Dépose en vue jour : la colonne porte le maître, l'ordonnée donne l'heure. */
  const onDropDay = (e: React.DragEvent, master: string) => {
    e.preventDefault();
    const a = appts.find((x) => x.id === dragId);
    endDrag();
    if (!a) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top - grabOffsetY.current;
    applyMove(a, { date: anchor, time: yToTime(y, anchor), master });
  };

  /* Dépose en vue semaine : la colonne porte le jour ; heure et maître conservés. */
  const onDropWeek = (e: React.DragEvent, iso: string) => {
    e.preventDefault();
    const a = appts.find((x) => x.id === dragId);
    endDrag();
    if (!a) return;
    applyMove(a, { date: iso, time: a.time, master: a.master });
  };

  /* — Déplacement au doigt (tactile) — miroir du glisser natif, sans HTML5 DnD.
     Les événements tactiles restent ciblés sur le bloc d'origine ; on retrouve la
     colonne survolée via elementFromPoint aux attributs data-daycol / data-weekday. */
  const onTouchStartAppt = (e: React.TouchEvent, a: Appointment) => {
    setDragId(a.id);
    // On NE marque PAS encore didDrag : un simple tap doit ouvrir la modale.
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY, moved: false };
    // Prise dans le bloc (vue jour) — pour un calage naturel de l'heure.
    grabOffsetY.current = t.clientY - e.currentTarget.getBoundingClientRect().top;
  };

  const onTouchMoveDrag = (e: React.TouchEvent) => {
    if (!dragId || !touchStart.current) return;
    const t = e.touches[0];
    // En deçà du seuil, c'est encore un tap : on laisse faire (pas de déplacement).
    if (!touchStart.current.moved && Math.hypot(t.clientX - touchStart.current.x, t.clientY - touchStart.current.y) < 8) return;
    touchStart.current.moved = true;
    didDrag.current = true; // désormais c'est un glissement : neutralise le clic parasite
    e.preventDefault(); // empêche le défilement de la page pendant le glisser
    const el = document.elementFromPoint(t.clientX, t.clientY);
    const dayCol = el?.closest('[data-daycol]');
    const weekDay = el?.closest('[data-weekday]');
    if (dayCol) setDropKey(`d:${dayCol.getAttribute('data-daycol')}`);
    else if (weekDay) setDropKey(`w:${weekDay.getAttribute('data-weekday')}`);
    else setDropKey(null);
  };

  const onTouchEndDrag = (e: React.TouchEvent) => {
    const moved = touchStart.current?.moved ?? false;
    touchStart.current = null;
    // Tap sans glissement : on ne déplace rien, le clic ouvrira la modale.
    if (!moved) { endDrag(); return; }
    const a = appts.find((x) => x.id === dragId);
    const t = e.changedTouches[0];
    const el = t ? document.elementFromPoint(t.clientX, t.clientY) : null;
    if (a && el) {
      if (view === 'jour') {
        const dayCol = el.closest('[data-daycol]');
        const master = dayCol?.getAttribute('data-daycol');
        if (dayCol && master) {
          const rect = dayCol.getBoundingClientRect();
          const y = t.clientY - rect.top - grabOffsetY.current;
          applyMove(a, { date: anchor, time: yToTime(y, anchor), master });
        }
      } else if (view === 'semaine' || view === 'mois') {
        const weekDay = el.closest('[data-weekday]');
        const iso = weekDay?.getAttribute('data-weekday');
        if (weekDay && iso) applyMove(a, { date: iso, time: a.time, master: a.master });
      }
    }
    endDrag();
    // Le glissement a posé didDrag=true : on le libère pour ne pas avaler le tap suivant.
    window.setTimeout(() => { didDrag.current = false; }, 0);
  };

  /* Après un glisser, neutralise le clic parasite qui rouvrirait la modale. */
  const clickAppt = (a: Appointment) => {
    if (didDrag.current) {
      didDrag.current = false;
      return;
    }
    setEditAppt(a);
  };

  /* Toucher un créneau VIDE d'une colonne-maître (vue jour) ouvre la prise de RDV,
     pré-remplie du jour, de l'heure calée sur la grille et du maître de la colonne.
     On ignore les touchers sur un rituel ou un bouton (leurs propres gestes), et le
     clic parasite qui suit un glisser. « Non assigné » → aucun maître imposé. */
  const clickDaySlot = (e: React.MouseEvent, master: string) => {
    if (didDrag.current) { didDrag.current = false; return; }
    const el = e.target as HTMLElement;
    if (el.closest('.trc-cal__appt') || el.closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const time = yToTime(e.clientY - rect.top, anchor);
    const known = branch.masters.includes(master);
    setCreateInit(known ? { date: anchor, time, master } : { date: anchor, time });
  };

  /* Toucher un jour VIDE (vue semaine) ouvre la prise de RDV pré-remplie de ce jour. */
  const clickWeekDay = (e: React.MouseEvent, iso: string) => {
    if (didDrag.current) { didDrag.current = false; return; }
    const el = e.target as HTMLElement;
    if (el.closest('.trc-week__chip') || el.closest('button')) return;
    setCreateInit({ date: iso });
  };

  /* Ouvre la journée dans la vue Jour (depuis un numéro de case du mois). */
  const openDay = (iso: string) => { setAnchor(iso); setView('jour'); };

  /* Case du mois : un chip ouvre le rituel ; sur téléphone toute la case ouvre la
     journée (les cases sont trop petites pour manipuler des rituels) ; sur grand
     écran, le vide prend un rendez-vous ce jour-là. */
  const clickMonthCell = (e: React.MouseEvent, iso: string) => {
    if (didDrag.current) { didDrag.current = false; return; }
    const el = e.target as HTMLElement;
    if (el.closest('.trc-month__chip') || el.closest('button')) return;
    if (isPhone) { openDay(iso); return; }
    setCreateInit({ date: iso });
  };

  const hours = useMemo(() => {
    const out: string[] = [];
    for (let h = OPEN_HOUR; h <= CLOSE_HOUR; h++) out.push(`${pad2(h)}:00`);
    return out;
  }, []);

  /* — vue jour : colonnes par Maître —
     On part des maîtres de la branche, MAIS on ajoute une colonne pour tout maître
     présent dans les RDV du jour et absent de la liste (y compris un maître vide,
     regroupé sous « Non assigné »). Sans ça, un rendez-vous dont le maître ne
     correspond à aucune colonne disparaissait purement du planning du jour. */
  const dayCols = useMemo(() => {
    const dayAppts = appts
      .filter((a) => a.date === anchor && a.status !== 'annulé')
      .sort((a, b) => timeToMin(a.time) - timeToMin(b.time));
    const known = new Set(branch.masters);
    /* LA COLONNE DU MAÎTRE PAR DÉFAUT PASSE EN TÊTE — 1er septembre 2026.
       C'est là que le regard tombe, et c'est là que la Maison pose le plus de
       rendez-vous. L'ordre de `branch.masters` reste celui de la saisie ; on ne
       le réécrit pas, on le lit autrement. */
    const dabord = maitreParDefaut(branch);
    const ordonnes = dabord
      ? [dabord, ...branch.masters.filter((m) => m !== dabord)]
      : branch.masters;
    const cols = ordonnes.map((m) => ({ name: m, appts: dayAppts.filter((a) => a.master === m) }));
    for (const m of [...new Set(dayAppts.filter((a) => !known.has(a.master)).map((a) => a.master))]) {
      cols.push({ name: m || 'Non assigné', appts: dayAppts.filter((a) => a.master === m) });
    }
    return cols;
  }, [branch.masters, appts, anchor]);

  /* — vue jour sur TÉLÉPHONE : agenda vertical (tous maîtres confondus, par heure) —
     la grille multi-colonnes est illisible sur un petit écran ; on la remplace par
     une liste claire, chaque rituel touchable pour l'ouvrir. */
  const dayList = useMemo(
    () => appts
      .filter((a) => a.date === anchor && a.status !== 'annulé')
      .sort((a, b) => timeToMin(a.time) - timeToMin(b.time)),
    [appts, anchor],
  );

  /* — vue semaine : du lundi au dimanche autour de l'ancre — */
  const week = useMemo(() => {
    const d = fromISO(anchor);
    const dow = (d.getDay() + 6) % 7; // lundi = 0
    const monday = addDaysISO(anchor, -dow);
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(monday, i);
      return {
        iso,
        dow: fromISO(iso).toLocaleDateString('fr-FR', { weekday: 'short' }),
        num: fromISO(iso).getDate(),
        isToday: iso === today,
        appts: appts
          .filter((a) => a.date === iso && a.status !== 'annulé')
          .sort((a, b) => timeToMin(a.time) - timeToMin(b.time)),
      };
    });
  }, [anchor, appts, today]);

  /* — vue mois : grille de semaines (lundi → dimanche) couvrant le mois de l'ancre —
     On part du lundi de la semaine du 1er, jusqu'au dimanche de la semaine du dernier
     jour : 5 ou 6 rangées selon le mois. Les jours hors-mois restent affichés (estompés)
     pour une grille pleine, cliquables comme les autres. */
  const monthCells = useMemo(() => {
    const d = fromISO(anchor);
    const year = d.getFullYear();
    const mon = d.getMonth();
    const firstDow = (new Date(year, mon, 1).getDay() + 6) % 7; // lundi = 0
    const startIso = addDaysISO(toISO(new Date(year, mon, 1)), -firstDow);
    const daysInMonth = new Date(year, mon + 1, 0).getDate();
    const rows = Math.ceil((firstDow + daysInMonth) / 7);
    return Array.from({ length: rows * 7 }, (_, i) => {
      const iso = addDaysISO(startIso, i);
      const dd = fromISO(iso);
      return {
        iso,
        num: dd.getDate(),
        inMonth: dd.getMonth() === mon,
        isToday: iso === today,
        appts: appts
          .filter((a) => a.date === iso && a.status !== 'annulé')
          .sort((a, b) => timeToMin(a.time) - timeToMin(b.time)),
      };
    });
  }, [anchor, appts, today]);

  const shift = (dir: 1 | -1) => setAnchor((cur) => {
    if (view === 'mois') {
      const d = fromISO(cur);
      return toISO(new Date(d.getFullYear(), d.getMonth() + dir, 1)); // 1er du mois voisin
    }
    return addDaysISO(cur, view === 'jour' ? dir : dir * 7);
  });

  const navLabel =
    view === 'jour'
      ? frShort(anchor)
      : view === 'semaine'
        ? `${frShort(week[0].iso)} → ${frShort(week[6].iso)}`
        : fromISO(anchor).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  /* LA DISTANCE, SOUS LA DATE : on sait toujours où l'on est. « Aujourd'hui »
     paraît dès qu'on s'en éloigne, au même endroit. */
  const distance = view === 'jour'
    ? distanceDite(anchor, today)
    : view === 'semaine' ? distanceDeLaSemaine(anchor, today) : distanceDuMois(anchor, today);
  const surAujourdhui = view === 'jour'
    ? anchor === today
    : view === 'semaine' ? lundiDe(anchor) === lundiDe(today) : anchor.slice(0, 7) === today.slice(0, 7);

  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  /* Les bandes du jour montré où aucun rendez-vous ne commence : avant
     08:30 et avant l'ouverture, après la fermeture (1er décembre 2026). */
  const horsDesPlaces = (() => {
    const o = openingForIso(anchor);
    const grilleDe = OPEN_HOUR * 60;
    const grilleA = (CLOSE_HOUR + 1) * 60;
    const px = (min: number) => ((min - grilleDe) / 60) * HOUR_PX;
    if (o.closed) return [{ cle: 'ferme', top: 0, height: px(grilleA), titre: 'La Maison est fermée ce jour-là.' }];
    const debut = Math.max(o.openMin, PREMIER_RENDEZ_VOUS_MIN);
    /* La grâce de la fermeture (14 décembre 2026) : aucun rendez-vous n'y
       commence, mais un rituel commencé avant peut y finir ; la bande le dit. */
    const grace = depassementDeLaFermeture(anchor, today);
    const apres = grace > 0
      ? `La Maison ferme à ${hhmmDeMinutes(o.closeMin)} : aucun rendez-vous n’y commence, mais un rituel commencé avant peut finir jusqu’à ${hhmmDeMinutes(o.closeMin + grace)}.`
      : 'La Maison est fermée à cette heure.';
    return [
      ...(debut > grilleDe ? [{ cle: 'avant', top: 0, height: px(debut), titre: `Aucun rendez-vous avant ${pad2(Math.floor(debut / 60))}:${pad2(debut % 60)}.` }] : []),
      ...(o.closeMin < grilleA ? [{ cle: 'apres', top: px(o.closeMin), height: px(grilleA) - px(o.closeMin), titre: apres }] : []),
    ];
  })();

  return (
    <div className="mnd-rise">
      <PageHead
        eyebrow="Le Carnet · Calendrier"
        title="Calendrier."
        actions={
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1px solid var(--hairline)', borderRadius: 2, padding: '8px 12px' }}>
              <button onClick={() => shift(-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-soft)', fontSize: 13 }} aria-label="Précédent">‹</button>
              <button
                onClick={() => setAnchor(today)}
                title="Revenir à aujourd’hui"
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 12, letterSpacing: '.06em', color: 'var(--color-indigo)', display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.25 }}
              >
                <span>{navLabel}</span>
                <span className="tr-distance">{distance}</span>
              </button>
              <button onClick={() => shift(1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-soft)', fontSize: 13 }} aria-label="Suivant">›</button>
            </div>
            {!surAujourdhui && (
              <Button variant="ghost" size="sm" onClick={() => setAnchor(today)}>Aujourd’hui</Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setAllerOuvert((o) => !o)} aria-expanded={allerOuvert}>Aller à…</Button>
            <Segs<'jour' | 'semaine' | 'mois'>
              options={[
                { value: 'jour', label: 'Jour' },
                { value: 'semaine', label: 'Semaine' },
                { value: 'mois', label: 'Mois' },
              ]}
              value={view}
              onChange={setView}
            />
            {(nombreDEssaisCaches > 0 || montrerLesEssais) && (
              <label
                title="Les rendez-vous des fiches d’essai ne comptent nulle part ; ils occupent pourtant le fauteuil."
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--ink-soft)', cursor: 'pointer' }}
              >
                <input type="checkbox" checked={montrerLesEssais} onChange={(e) => setMontrerLesEssais(e.target.checked)} style={{ accentColor: 'var(--color-copper)' }} />
                {MONTRER_LES_ESSAIS}
              </label>
            )}
            <Button variant="copper" onClick={() => setCreateInit({ date: anchor })}>+ Nouveau RDV</Button>
          </>
        }
      />

      {allerOuvert && (
        <div className="tr-aller-pop">
          <BarreDeSaut
            id="calendrier-aller-a"
            aujourdhui={today}
            choisi={anchor}
            autoFocus
            onSaut={(iso) => { setAnchor(iso); setAllerOuvert(false); }}
          />
        </div>
      )}

      {view === 'jour' && <VisiosDuJour jour={anchor} />}
      <ListeDAttente sansPrix={estMaitre} />
      {/* À REPROGRAMMER (19 novembre 2026) : les rendez-vous empêchés quittent
          la grille (leur place est rendue) et attendent ici leur nouvelle date. */}
      <div className={aReprogrammer.length ? 'trc-cal-et-report' : undefined}>
      <div className="trc-cal-et-report__grille">
      {/* Vue JOUR · téléphone — agenda vertical, tous maîtres confondus */}
      {view === 'jour' && isPhone && (
        <div className="trc-agenda">
          {dayList.length === 0 ? (
            <div className="trc-agenda__empty">
              Aucun rituel ce jour, touchez « + » pour en prendre un.
            </div>
          ) : (
            dayList.map((a) => {
              const startMin = timeToMin(a.time);
              const dur = apptDurationMin(a, byId);
              const live = anchor === today && nowMin >= startMin && nowMin < startMin + dur && a.status !== 'honoré';
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`trc-agenda__row ${classeDuSuggere(a)} ${live ? 'is-live' : ''} ${estEfface(a) ? 'is-muted' : ''} ${honoreDu(a) ? 'is-du' : ''}`}
                  onClick={() => setEditAppt(a)}
                >
                  <span className="trc-agenda__time">{a.time}</span>
                  <span className="trc-agenda__main">
                    <span className="trc-agenda__client">
                      {/* Le nom mène à sa fiche ici aussi. La ligne est DÉJÀ un
                          bouton : on ne peut pas en imbriquer un second — un
                          span qui porte le rôle et la touche Entrée fait le
                          même geste sans casser le balisage. */}
                      <span
                        role="button"
                        tabIndex={0}
                        className={`trc-cal__who ${clientOf(a.clientId)?.phone ? '' : 'is-manquant'}`}
                        onClick={(e) => { e.stopPropagation(); ouvrirFiche(a.clientId); }}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ouvrirFiche(a.clientId); } }}
                        title={clientOf(a.clientId)?.phone
                          ? `Ouvrir la fiche de ${nomDuRdv(a)}`
                          : `${nomDuRdv(a)} n’a pas de téléphone, ouvrir sa fiche pour l’inscrire`}
                      >
                        {nomDuRdv(a)}
                      </span>
                      {estEssai(a) && <BadgeEssai />}
                      <BadgeSuggere a={a} />
                      {serieMark(a) && <span className="trc-cal__serie">{serieMark(a)}</span>}
                      {marqueWhatsApp(a)}
                      {honoreDu(a) && <span className="trc-cal__reste">{resteDit(a)}</span>}
                      {live && <span style={{ opacity: .75, fontWeight: 400 }}> · en cours</span>}
                    </span>
                    {/* Chez elle (Maison MND at your home) : l'adresse au survol. */}
                    <span className="trc-agenda__svc" title={ditLeLieu(a) || undefined}>{apptLabelDit(a, byId)} · {a.master}</span>
                  </span>
                  <span className="trc-agenda__side" onClick={(e) => e.stopPropagation()}>
                    <PayStatusPill a={a} byId={byId} />
                    <ReminderBell appt={a} client={clientOf(a.clientId)} byId={byId} className="trc-remind--sm" size={13} />
                    {/* UN RITUEL RÉGLÉ N'A PLUS RIEN À ENCAISSER (14 août,
                        Yéman) : la pastille dit « payé » et le bouton
                        proposait quand même de recommencer. Le juge est
                        celui de la modale — un seul avis sur l'argent reçu. */}
                    {aEncaisser(a) && (
                      <button type="button" className="trc-agenda__pay" onClick={(e) => { e.stopPropagation(); encaisse(a); }}>Encaisser</button>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {view === 'jour' && !isPhone && (
        <div className="trc-cal" style={{ marginTop: 0 }}>
          <div className="trc-cal__masters">
            <div style={{ width: 64, flex: 'none' }} />
            {dayCols.map((m) => (
              <div className="trc-cal__mhead" key={m.name}>
                <span
                  className="trc-avatar"
                  style={{ width: 34, height: 34, fontSize: 14 }}
                >
                  {m.name.slice(0, 2)}
                </span>
                <div>
                  <div className="trc-cal__mname">{m.name}</div>
                  <div className="trc-cal__mcount">{m.appts.length} rituel{m.appts.length > 1 ? 's' : ''}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="trc-cal__body">
            <div className="trc-cal__hours">
              {hours.map((h) => (
                <div className="trc-cal__hour" key={h}>
                  <span>{h}</span>
                </div>
              ))}
            </div>
            {dayCols.map((m, colonne) => {
              /* CÔTE À CÔTE (18 novembre 2026) : deux rendez-vous qui se
                 chevauchent chez le même maître partagent la largeur au lieu de
                 se cacher l'un sous l'autre (`voiesDuJour`). La fin compte la
                 hauteur minimale d'une carte : c'est l'écran qu'on range. */
              const voies = voiesDuJour(m.appts.map((a) => {
                const debutMin = timeToMin(a.time);
                return { id: a.id, debutMin, finMin: debutMin + Math.max(apptDurationMin(a, byId), CARTE_MIN_MIN) };
              }));
              return (
              <div
                className={`trc-cal__col ${dropKey === `d:${m.name}` ? 'is-drop' : ''}`}
                key={m.name}
                data-daycol={m.name}
                style={{ height: hours.length * HOUR_PX, cursor: 'copy' }}
                title="Touchez un créneau libre pour prendre un rendez-vous"
                onDragOver={(e) => { if (dragId) { e.preventDefault(); setDropKey(`d:${m.name}`); } }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropKey((k) => (k === `d:${m.name}` ? null : k)); }}
                onDrop={(e) => onDropDay(e, m.name)}
                onClick={(e) => clickDaySlot(e, m.name)}
              >
                {/* HORS DES PLACES DU JOUR (1er décembre 2026) : avant 08:30 ou
                    l'ouverture, après la fermeture. Rien ne s'y dépose. */}
                {horsDesPlaces.map((b) => (
                  <div key={b.cle} className="trc-cal__hors-places" style={{ top: b.top, height: b.height }} title={b.titre} aria-hidden="true" />
                ))}
                {m.appts.map((a) => {
                  const startMin = timeToMin(a.time);
                  const dur = apptDurationMin(a, byId);
                  const top = ((startMin - OPEN_HOUR * 60) / 60) * HOUR_PX;
                  const h = Math.max(30, (dur / 60) * HOUR_PX - 6);
                  const live = anchor === today && nowMin >= startMin && nowMin < startMin + dur && a.status !== 'honoré';
                  const cls = live ? 'trc-cal__appt--deep' : estEfface(a) ? 'trc-cal__appt--muted' : honoreDu(a) ? 'trc-cal__appt--du' : '';
                  const v = voies.get(a.id) ?? { voie: 0, voies: 1 };
                  /* Seul, la carte garde les marges de la colonne (6 px de
                     chaque côté) ; partagée, chaque voie prend sa part de la
                     largeur utile, 4 px entre deux cartes. */
                  const largeur = v.voies > 1
                    ? { left: `calc(6px + (100% - 12px) * ${v.voie} / ${v.voies})`, right: 'auto', width: `calc((100% - 12px) / ${v.voies} - 4px)` }
                    : {};
                  /* PARTAGÉE ET COURTE (une seule ligne de titre) : le nom seul,
                     sur une ligne. « 10:00 · Prénom Nom » passait à la ligne
                     dans une voie étroite, et la seconde ligne était coupée à
                     moitié ; l'heure se lit à la place de la carte dans la
                     grille, et reste dans l'infobulle (18 novembre 2026). */
                  const courte = v.voies > 1 && h < CARTE_DEUX_LIGNES_PX;
                  /* « Encaisser » au bas de la carte : la carte partagée lui garde sa place. */
                  const encaisseEnBas = aEncaisser(a) && h >= CARTE_ENCAISSER_PX;
                  /* LA FLÈCHE DE LA FACTURE (2 décembre 2026) : au bout de la ligne
                     de la prestation ; sur une carte partagée et courte, dont cette
                     ligne passe hors de la carte, au bout du nom. Seulement pour qui
                     voit les prix. */
                  const ouverte = factureOuverte === a.id;
                  const deplier = estMaitre ? null : (
                    <button
                      type="button"
                      className={`trc-cal__deplier ${ouverte ? 'is-ouvert' : ''}`}
                      data-deplier={a.id}
                      draggable={false}
                      onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onClick={(e) => { e.stopPropagation(); setFactureOuverte(ouverte ? null : a.id); }}
                      aria-expanded={ouverte}
                      aria-label={`${ouverte ? 'Replier' : 'Déplier'} la facture de ${nomDuRdv(a)}`}
                      title={ouverte ? 'Replier la facture' : 'Déplier la facture'}
                    >
                      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                  );
                  return (
                    <div
                      className={`trc-cal__appt trc-cal__appt--drag ${cls} ${classeDuSuggere(a)} ${dragId === a.id ? 'is-dragging' : ''} ${v.voies > 1 ? 'trc-cal__appt--partage' : ''} ${courte ? 'trc-cal__appt--courte' : ''} ${encaisseEnBas ? 'trc-cal__appt--encaisse' : ''} ${ouverte ? 'is-facture-ouverte' : ''}`}
                      key={a.id}
                      data-rdv={a.id}
                      style={{ top, height: h, ...largeur }}
                      title={`${a.time} · ${nomDuRdv(a)} · ${apptLabelDit(a, byId)}, ${peutGlisser(a) ? 'glisser pour déplacer' : 'honoré, il reste à sa date'}, cliquer pour modifier`}
                      draggable
                      onDragStart={(e) => onDragStart(e, a)}
                      onDragEnd={onDragEnd}
                      onTouchStart={(e) => onTouchStartAppt(e, a)}
                      onTouchMove={onTouchMoveDrag}
                      onTouchEnd={onTouchEndDrag}
                      onClick={() => clickAppt(a)}
                    >
                      {/* Rappel WhatsApp — épinglé au coin haut-droit, à l'écart du
                          bouton Encaisser ; invisible sur un rituel passé ou honoré. */}
                      <ReminderBell appt={a} client={clientOf(a.clientId)} byId={byId} className="trc-remind--cal" size={12} />
                      {/* La cliente d'abord : un rituel de 30 min ne fait que 30 px
                          de haut, et `overflow: hidden` n'y laisse tenir qu'UNE
                          ligne. C'est le nom qui doit survivre à la coupe, pas le
                          rituel — on lit un carnet pour savoir qui vient. */}
                      <div className="trc-cal__appt-title">
                        {!courte && <span className="trc-cal__heure">{a.time}<span className="trc-cal__point"> · </span></span>}
                        <button
                          type="button"
                          className={`trc-cal__who ${clientOf(a.clientId)?.phone ? '' : 'is-manquant'}`}
                          draggable={false}
                          onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }}
                          onClick={(e) => { e.stopPropagation(); ouvrirFiche(a.clientId); }}
                          title={clientOf(a.clientId)?.phone
                            ? `Ouvrir la fiche de ${nomDuRdv(a)}`
                            : `${nomDuRdv(a)} n’a pas de téléphone, ouvrir sa fiche pour l’inscrire`}
                        >
                          {nomDuRdv(a)}
                        </button>
                        {estEssai(a) && <BadgeEssai />}
                        <BadgeSuggere a={a} />
                        {serieMark(a) && <span className="trc-cal__serie">{serieMark(a)}</span>}
                        {marqueWhatsApp(a)}
                        {honoreDu(a) && <span className="trc-cal__reste">{resteDit(a)}</span>}
                        {/* L'INDIGO SE DIT EN TOUTES LETTRES. La couleur seule
                            voulait dire « au fauteuil en ce moment » — et il
                            fallait le savoir pour la comprendre (question de
                            Yéman, 11 août). */}
                        {live && <span style={{ opacity: .75, fontWeight: 400 }}> · en cours</span>}
                        {courte && deplier}
                      </div>
                      <div className="trc-cal__appt-sub" style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{apptLabelDit(a, byId)}</span>
                        {/* LE NOM N'EST JAMAIS SOUS « ENCAISSER » (18 novembre
                            2026, essai réel : une carte courte et partagée, le
                            bouton du bas couvrait la ligne du nom). Sous
                            CARTE_ENCAISSER_PX, le bouton entre dans cette ligne,
                            à la place de la pastille ; plus court encore, la
                            ligne est coupée, et la carte ouverte encaisse. */}
                        {aEncaisser(a) && h < CARTE_ENCAISSER_PX ? (
                          <button
                            type="button"
                            className="trc-cal__encaisser trc-cal__encaisser--ligne"
                            draggable={false}
                            onClick={(e) => { e.stopPropagation(); encaisse(a); }}
                            title="Encaisser ce rituel"
                          >
                            Encaisser
                          </button>
                        ) : (
                          <span className="trc-cal__regle" style={{ pointerEvents: 'none', flex: 'none' }}><PayStatusPill a={a} byId={byId} /></span>
                        )}
                        {!courte && deplier}
                      </div>
                      {/* Réglé = plus rien à encaisser — même juge qu'ailleurs. */}
                      {aEncaisser(a) && h >= CARTE_ENCAISSER_PX && (
                        <button
                          className="trc-cal__encaisser"
                          draggable={false}
                          onClick={(e) => { e.stopPropagation(); encaisse(a); }}
                          title="Encaisser ce rituel"
                        >
                          Encaisser
                        </button>
                      )}
                    </div>
                  );
                })}
                {/* LA FACTURE DÉPLIÉE, sous sa carte (au-dessus quand la journée
                    finit et que la place manque) ; dans la dernière colonne, elle
                    s'aligne à droite pour rester dans le calendrier. */}
                {(() => {
                  const a = factureOuverte ? m.appts.find((x) => x.id === factureOuverte) : undefined;
                  if (!a || estMaitre) return null;
                  const startMin = timeToMin(a.time);
                  const top = ((startMin - OPEN_HOUR * 60) / 60) * HOUR_PX;
                  const h = Math.max(30, (apptDurationMin(a, byId) / 60) * HOUR_PX - 6);
                  const hauteur = hours.length * HOUR_PX;
                  const dessous = hauteur - (top + h + 4);
                  const dessus = top - 4;
                  const enBas = dessous >= 320 || dessous >= dessus;
                  const derniere = dayCols.length > 1 && colonne === dayCols.length - 1;
                  return (
                    <FactureDepliee
                      key={a.id}
                      a={a}
                      byId={byId}
                      currency={currency}
                      nom={nomDuRdv(a)}
                      onFermer={replieLaFacture}
                      onEncaisser={aEncaisser(a) ? () => { setFactureOuverte(null); encaisse(a); } : undefined}
                      placement={{
                        ...(enBas ? { top: top + h + 4, maxHeight: Math.max(160, dessous - 6) } : { bottom: hauteur - top + 4, maxHeight: Math.max(160, dessus - 6) }),
                        ...(derniere ? { right: 6 } : { left: 6 }),
                      }}
                    />
                  );
                })()}
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Vue SEMAINE · téléphone — pile de jours, pleine largeur */}
      {view === 'semaine' && isPhone && (
        <div className="trc-weekstack">
          {week.map((d) => (
            <div
              key={d.iso}
              className={`trc-weekstack__day ${d.isToday ? 'is-today' : ''}`}
              onClick={(e) => clickWeekDay(e, d.iso)}
            >
              <div className="trc-weekstack__head">
                <span className="trc-weekstack__dow">{d.dow} {d.num}</span>
                <span className="trc-weekstack__count">{d.appts.length} rituel{d.appts.length > 1 ? 's' : ''}</span>
              </div>
              {d.appts.length === 0 ? (
                <div className="trc-weekstack__empty">Libre, touchez pour prendre un rendez-vous.</div>
              ) : (
                d.appts.map((a) => {
                  const first = byId.get(a.serviceIds[0]);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className="trc-agenda__row"
                      onClick={(e) => { e.stopPropagation(); setEditAppt(a); }}
                    >
                      <span className="trc-agenda__time">{a.time}</span>
                      <span className="trc-agenda__main">
                        <span className="trc-agenda__client">
                          {nomDuRdv(a)}
                          {estEssai(a) && <BadgeEssai />}
                          {serieMark(a) && <span className="trc-cal__serie">{serieMark(a)}</span>}
                          {marqueWhatsApp(a)}
                        </span>
                        <span className="trc-agenda__svc">{first?.name ?? 'Rituel'} · {a.master}</span>
                      </span>
                      <span className="trc-agenda__side">
                        <span style={{ pointerEvents: 'none' }}><PayStatusPill a={a} byId={byId} /></span>
                        <ReminderBell appt={a} client={clientOf(a.clientId)} byId={byId} className="trc-remind--sm" size={13} />
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ))}
        </div>
      )}

      {view === 'semaine' && !isPhone && (
        <div className="trc-cal" style={{ marginTop: 0 }}>
          <div className="trc-week">
            {week.map((d) => (
              <div
                className={`trc-week__day ${dropKey === `w:${d.iso}` ? 'is-drop' : ''}`}
                key={d.iso}
                data-weekday={d.iso}
                style={{ cursor: 'copy' }}
                title="Touchez un jour pour prendre un rendez-vous"
                onDragOver={(e) => { if (dragId) { e.preventDefault(); setDropKey(`w:${d.iso}`); } }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropKey((k) => (k === `w:${d.iso}` ? null : k)); }}
                onDrop={(e) => onDropWeek(e, d.iso)}
                onClick={(e) => clickWeekDay(e, d.iso)}
              >
                <div className="trc-week__head" style={d.isToday ? { background: 'var(--color-sable)' } : undefined}>
                  <div className="trc-week__dow">{d.dow}</div>
                  <div className="trc-week__num" style={d.isToday ? { color: 'var(--color-indigo)' } : undefined}>{d.num}</div>
                </div>
                <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 120 }}>
                  {d.appts.map((a) => {
                    const first = byId.get(a.serviceIds[0]);
                    const deep = a.status === 'confirmé' || a.status === 'en attente';
                    return (
                      <div
                        className={`trc-week__chip trc-week__chip--drag ${deep ? 'trc-week__chip--deep' : ''} ${honoreDu(a) ? 'trc-week__chip--du' : ''} ${classeDuSuggere(a)} ${dragId === a.id ? 'is-dragging' : ''}`}
                        key={a.id}
                        title={`${nomDuRdv(a)} · ${a.master}, ${peutGlisser(a) ? 'glisser vers un autre jour' : 'honoré, il reste à sa date'}, cliquer pour modifier`}
                        draggable
                        onDragStart={(e) => onDragStart(e, a)}
                        onDragEnd={onDragEnd}
                        onTouchStart={(e) => onTouchStartAppt(e, a)}
                        onTouchMove={onTouchMoveDrag}
                        onTouchEnd={onTouchEndDrag}
                        onClick={() => clickAppt(a)}
                      >
                        <b>{a.time}</b>
                        {/* Le nom sort de l'infobulle : sur une semaine on cherche
                            une cliente, pas une heure. */}
                        <i className="trc-week__who">{nomDuRdv(a)}</i>
                        <i>
                          {a.master[0]} · {first?.name ?? 'Rituel'}
                          {estEssai(a) ? ' · Essai' : ''}{classeDuSuggere(a) ? ' · Suggéré' : ''}{serieMark(a) ? ` · ${serieMark(a)}` : ''}{a.source === 'whatsapp' ? ' · WhatsApp' : a.source === 'site' ? ' · Site' : ''}
                        </i>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                          <span style={{ pointerEvents: 'none', display: 'inline-flex' }}>
                            <PayStatusPill a={a} byId={byId} />
                          </span>
                          <ReminderBell appt={a} client={clientOf(a.clientId)} byId={byId} className="trc-remind--chip" size={12} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Vue MOIS — grille de semaines. Le numéro ouvre la journée, un chip ouvre le
          rituel, un jour vide prend un rendez-vous ; glisser un chip le déplace. */}
      {view === 'mois' && (
        <div className="trc-month">
          <div className="trc-month__head">
            {WEEKDAYS.map((w) => (
              <div className="trc-month__dow" key={w}>{w}</div>
            ))}
          </div>
          <div className="trc-month__grid">
            {monthCells.map((c) => (
              <div
                key={c.iso}
                className={`trc-month__cell ${c.inMonth ? '' : 'is-out'} ${c.isToday ? 'is-today' : ''} ${dropKey === `w:${c.iso}` ? 'is-drop' : ''}`}
                data-weekday={c.iso}
                style={{ cursor: 'copy' }}
                title={isPhone ? 'Toucher pour ouvrir la journée' : 'Cliquer un jour vide pour prendre un rendez-vous'}
                onDragOver={(e) => { if (dragId) { e.preventDefault(); setDropKey(`w:${c.iso}`); } }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropKey((k) => (k === `w:${c.iso}` ? null : k)); }}
                onDrop={(e) => onDropWeek(e, c.iso)}
                onClick={(e) => clickMonthCell(e, c.iso)}
              >
                <div className="trc-month__daynum">
                  <button
                    type="button"
                    className={`trc-month__numbtn ${c.isToday ? 'is-today' : ''}`}
                    onClick={(e) => { e.stopPropagation(); openDay(c.iso); }}
                    title="Ouvrir la journée"
                  >
                    {c.num}
                  </button>
                  {c.appts.length > 0 && <span className="trc-month__count">{c.appts.length}</span>}
                </div>
                {/* Chips détaillés — grand écran seulement (les cases mobiles n'ont pas la place). */}
                {!isPhone && c.appts.length > 0 && (
                  <div className="trc-month__list">
                    {c.appts.slice(0, 3).map((a) => (
                      <div
                        key={a.id}
                        className={`trc-month__chip trc-month__chip--drag ${estEfface(a) ? 'is-muted' : ''} ${honoreDu(a) ? 'is-du' : ''} ${classeDuSuggere(a)} ${dragId === a.id ? 'is-dragging' : ''}`}
                        title={`${a.time} · ${nomDuRdv(a)} · ${apptLabelDit(a, byId)}, ${peutGlisser(a) ? 'glisser vers un autre jour' : 'honoré, il reste à sa date'}, cliquer pour modifier`}
                        draggable
                        onDragStart={(e) => onDragStart(e, a)}
                        onDragEnd={onDragEnd}
                        onTouchStart={(e) => onTouchStartAppt(e, a)}
                        onTouchMove={onTouchMoveDrag}
                        onTouchEnd={onTouchEndDrag}
                        onClick={(e) => { e.stopPropagation(); clickAppt(a); }}
                      >
                        <b>{a.time}</b> <span className="trc-month__who">{nomDuRdv(a)}</span>
                      </div>
                    ))}
                    {c.appts.length > 3 && (
                      <button
                        type="button"
                        className="trc-month__more"
                        onClick={(e) => { e.stopPropagation(); openDay(c.iso); }}
                      >
                        +{c.appts.length - 3} autres
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      </div>
      {aReprogrammer.length > 0 && (
        <aside className="trc-report" aria-label="À reprogrammer">
          <h3>À reprogrammer <span>{aReprogrammer.length}</span></h3>
          <p className="trc-report__aide">Leur place est rendue. Reposez une date quand elle a choisi, ou laissez Opale lui proposer des places sur WhatsApp.</p>
          {aReprogrammer.map((a) => {
            const etat = etatDuReport(a, Date.now());
            return (
              <div key={a.id} className={`trc-report__carte${etat === 'equipe' ? ' est-equipe' : ''}`}>
                <b>{nomDuRdv(a)}</b>
                <span>{apptLabelDit(a, byId) || 'Rituel'}</span>
                <span><s>{frShort(a.date)} · {a.time}</s>{a.master ? ` · ${a.master}` : ''}</span>
                <span className="trc-report__etat">{etatDuReportDit(a, Date.now())}</span>
                <div className="trc-report__gestes">
                  {peutRevenirASonHeure(a, Date.now()) && (
                    <button type="button" className="trc-report__btn trc-report__btn--plein" onClick={() => void remetsLe(a)}>Le remettre à son heure</button>
                  )}
                  <button type="button" className={`trc-report__btn${peutRevenirASonHeure(a, Date.now()) ? '' : ' trc-report__btn--plein'}`} onClick={() => setEditAppt(a)}>Reposer une date</button>
                  {a.clientId && <button type="button" className="trc-report__btn" onClick={() => ouvrirFiche(a.clientId)}>Sa fiche</button>}
                </div>
              </div>
            );
          })}
        </aside>
      )}
      </div>

      {/* LE DÉPÔT À TRANCHER, PUIS « DÉFAIRE » (1er décembre 2026, audit A5) ;
          LA REMISE À SON HEURE QUI NE TIENT PLUS (3 décembre 2026, D-7). */}
      {aRemettre ? (
        <div className="trc-cal__toast trc-cal__toast--choix" role="alert">
          <span>{aRemettre.texte}</span>
          <span className="trc-cal__toast-gestes">
            <button type="button" onClick={() => setARemettre(null)}>Le laisser à reprogrammer</button>
            <button type="button" className="est-plein" onClick={() => void remetsLe(aRemettre.a, true)}>Remettre quand même</button>
          </span>
        </div>
      ) : aTrancher ? (
        <div className="trc-cal__toast trc-cal__toast--choix" role="alert">
          <span>{aTrancher.texte}</span>
          <span className="trc-cal__toast-gestes">
            <button type="button" onClick={() => setATrancher(null)}>Laisser à sa place</button>
            <button type="button" className="est-plein" onClick={() => deplace(aTrancher, null)}>Déplacer quand même</button>
          </span>
        </div>
      ) : aDefaire ? (
        <div className="trc-cal__toast trc-cal__toast--choix" role="status">
          <span>{aDefaire.texte}</span>
          <span className="trc-cal__toast-gestes">
            <button type="button" className="est-plein" onClick={defais}>Défaire</button>
          </span>
        </div>
      ) : hint && <div className="trc-cal__toast" role="status">{hint}</div>}

      {/* Bouton flottant — prise de RDV au pouce, toujours à portée sur mobile. */}
      <button
        className="trc-cal__fab"
        aria-label="Prendre un rendez-vous"
        title="Prendre un rendez-vous"
        onClick={() => setCreateInit({ date: anchor })}
      >
        +
      </button>

      {/* LE CALENDRIER NE PORTE AUCUN MONTANT — mais les modales qu'il ouvre en
          portent : la fiche du rendez-vous affiche le prix de chaque prestation,
          et l'encaissement toute la caisse. Un maître vient y lire sa journée et
          remplir ses mains, pas le chiffre de la Maison.

          On lui laisse donc la fiche du rituel EN LECTURE (`sansPrix`), et on lui
          ferme l'encaissement. Masquer le bouton n'aurait pas suffi : la modale
          s'ouvre aussi depuis la fiche. */}
      {/* IL PEUT POSER UN RENDEZ-VOUS. Le lui refuser obligeait à passer par le
          secrétariat pour la moindre cliente qui repart en fixant sa prochaine
          venue — un aller-retour pour rien, au comptoir, devant elle. Il le
          pose donc, sans jamais voir un prix : le tarif se lit au catalogue et
          se règle à la caisse, pas au fauteuil. */}
      {createInit && (
        <RdvModal
          onClose={() => {
            if (dossierDuNouveau) gardeLeDossier(createInit.clientId, dossierDuNouveau.avant, dossierDuNouveau.dossierId);
            setDossierDuNouveau(null);
            setCreateInit(null);
          }}
          initial={createInit}
          sansPrix={estMaitre}
        />
      )}
      {editAppt && (
        <RdvModal
          onClose={() => setEditAppt(null)}
          appt={editAppt}
          sansPrix={estMaitre}
          onEncaisser={peutEncaisserIci ? (a) => { setEditAppt(null); encaisse(a); } : undefined}
          onEnDirect={estMaitre ? undefined : (a) => { setEditAppt(null); setDirectAppt(a); }}
        />
      )}
      {directAppt && !estMaitre && <EnDirect appt={directAppt} onClose={() => setDirectAppt(null)} />}
    </div>
  );
}
