import { useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHead } from '../_ui';
import { Button, Card, Eyebrow, Field, Input, Select, Textarea, toast, demande } from '../../../../ds/components';
import { Toggle } from '../equipe/ui';
import { supabase } from '../../../../shared/supabase';
import { useAuth, useStaff as useMaTeteAuxParametres } from '../../../../shared/auth';
import { getSyncState, subscribeSync, tablePrete } from '../../../../shared/sync';
import { resumeDeLaMemoire, ditLePoids, ecrituresRecues, PLACE_ACCORDEE } from '../../../../shared/poids-de-la-memoire';
import { autoConfigStore, MOMO_QR_DEFAUT, MOMO_USSD_DEFAUT, MOMO_MARCHAND_DEFAUT, type AutoConfig } from '../equipe/data';
import { QrSvg } from '../equipe/Comptoir';
import { useBranch } from '../../../../shared/branches';
import { currencyByCode } from '../../../../shared/geo';
import { useSettings, type DayHours } from '../../../../shared/settings';
import { seuilsPropres, type SeuilsDePalier } from '../../../../shared/paliers';
import { RAISON_MAISON_MND } from '../../../../shared/registre';
import { useSegments, renameSegment, clientsStore, useClients } from '../../../../shared/clients';
import { bilanDesPhotos, enVignette, photoTropLourde, poidsLisible } from '../../../../shared/photo';
import { useServices, servicesStore } from '../../../../shared/catalog';
import { usePaymentMethods, paymentMethodsStore, invoicesStore } from '../../../../shared/finance';
import { appointmentsStore, wipeAppointments } from '../../../../shared/agenda';
import { createStore, useStore, magasinsEnMemoireSeule, estCleDeLaMaison } from '../../../../shared/store';
import { downloadBackup, restoreBackup, LAST_BACKUP_KEY, type RestoreReport } from '../../backup';
import { resetAllPaidInvoices } from '../clients/actions';
import { factoryResetServer, activateBlankAndReload, replaceHouseFromFile } from '../../houseReset';
import { ceQuiEffaceSOuvre } from '../../../../shared/effacement-de-la-direction-pur';
import { ReglageDesAbsencesCarte } from './ReglageDesAbsences';
import '../equipe/equipe.css'; // styles des composants partagés (Toggle, tre-*)
import { useStaff } from '../equipe/data';
import { useExceptionsHoraires, usePointageConfig, assurerCodeDuJour, type HoraireException } from '../equipe/payroll';
import { useBlocages, type Blocage } from '../../../../shared/blocages';
import { reglageDeLaReception, type ModeDeLaReception } from '../../../../shared/automate-wa';
import { receptionStore, useCompteDeLaReception, useReception } from '../../../../shared/reception-wa';
import { opaleStore, useCompteDOpale, useOpale } from '../../../../shared/opale';
import { MESSAGES_D_OPALE_PAR_JOUR, reglageDOpale, type QuiRepondWa } from '../../../../shared/opale-pur';
import { MESSAGES_D_OPALE_PAR_HEURE_MAX, MESSAGES_D_OPALE_PAR_HEURE_MIN, freinDOpale, opaleAuPlafond } from '../../../../shared/opale-plafond-pur';
import { dollarsDits } from '../../../../shared/maison-intelligente-pur';
import { uid } from '../../../../shared/store';
import {
  useModelBands, sortedBands, ecrisCalibresPartout, modelBandsStore, bandSetsStore,
  MODEL_BANDS_SEED, VEKPE_BANDS_SEED,
} from '../../../../shared/pricing';
import './systeme.css';
import { CarteMndPay } from './CarteMndPay';
import { SaisonDesFetesCarte } from './SaisonDesFetes';
import { LigneDeLaSauvegardeHors } from './SauvegardeHorsDeSupabase';
import { LigneDeLaPlaceDeLaBase } from './PlaceDeLaBase';
import { HEURES_DES_ETOILES, heureDite, reglagesDesEtoiles } from '../../../../shared/etoiles-pur';
import { CarteDesFrais } from './CarteDesFrais';
import { CarteRelances } from './CarteRelances';
import { CarteDiagnosticPhoto } from './CarteDiagnosticPhoto';
import { CarteDictee } from './CarteDictee';
import { MOTS_DE_LA_MAISON, motsPropres, nomDuMode } from '../../../../shared/dictee-pur';
import {
  TUILES, RAREMENT, NOTIFICATIONS, MOT_DU_VERROU, estIdTuile, verrouOuvert, sansAccent, tuilesTrouvees, rarementTrouves,
  resumeDesHeures, etatDesHeures, resumeWhatsApp, etatWhatsApp, resumePaiements, etatPaiements, resumeEnvois,
  resumeReservation, resumePointage, resumeDiagnostic, resumeNotifications, resumeDictee, resumePlaces, type Etat, type IdTuile,
} from './parametres-pur';
import { CartePlacesLimitees } from './CartePlacesLimitees';
import { CarteClotureDeGrenat } from './CarteClotureDeGrenat';
import { reglageDesPlaces } from '../clients/places-au-trone-pur';
import { useOffers } from '../../../../shared/offers';

/* Système · Paramètres — depuis le 29 octobre 2026, huit tuiles pour ce qui se
   règle au quotidien, cinq gestes rapides, « Rarement » pour le reste, et ce
   qui efface derrière un mot (maquette 5aXKK3Eu…, `parametres-pur.ts`). */

/* ---------- Identité de la Maison — DÉMÉNAGÉE dans `shared/identite` ----------
   Branchée le 13 août : le nom signe la barre latérale, l'écran de connexion,
   les factures et les reçus PDF ; la raison sociale, le pied des factures ;
   le fuseau, l'horloge du Trône. Le magasin vivait ici tant que rien ne le
   lisait — ses lecteurs sont partout, il vit désormais dans la couche
   partagée. Même clé (`mnd_house_identity`) : rien à migrer. */
import { useHouseIdentity, type HouseIdentity } from '../../../../shared/identite';
import { ChampDeDate } from '../../../../ds/dates';
import { cleWa, reglageDeLAutomate, type ModeDeLAutomate, type ReglageDeLAutomate } from '../../../../shared/automate-wa';
import { numeroWa } from '../../../../shared/conversations';
import { useEstDirection } from '../_vie';

const FUSEAU_OPTIONS = [
  'Cotonou · GMT+1', 'Abidjan · GMT', 'Lomé · GMT', 'Dakar · GMT',
  'Lagos · GMT+1', 'Douala · GMT+1', 'Paris · GMT+2',
];
const JOUR_LABEL: Record<string, string> = {
  lun: 'Lundi', mar: 'Mardi', mer: 'Mercredi', jeu: 'Jeudi',
  ven: 'Vendredi', sam: 'Samedi', dim: 'Dimanche',
};

/** Ligne de réglage éditable — libellé (+ sous-titre) à gauche, contrôle à droite. */
function EditRow({ l, sub, children }: { l: string; sub?: string; children: ReactNode }) {
  return (
    <div className="sys-row">
      <div>
        <div className="sys-row__label">{l}</div>
        {sub && <div className="sys-row__sub">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

/* ── LA LIGNE QUI S'ÉCRIT SANS CÉRÉMONIE (13 août) ──────────────────────
   « Renommer » puis « Valider », c'était deux gestes pour changer un mot.
   La ligne est désormais UN champ, toujours ouvert : chaque lettre
   s'enregistre à la frappe (le magasin synchronisé porte la liste entière),
   et ▲▼ règlent l'ordre — celui des menus et des chips d'encaissement.

   Deux gardes au moment de quitter le champ : un nom vidé REVIENT à ce
   qu'il était (retirer une ligne est le geste « Retirer », pas la touche
   effacer), et un nom déjà pris ailleurs revient aussi — deux lignes du
   même nom seraient indistinguables partout où la liste se propose.

   ⚠ CLÉ PAR POSITION, jamais par contenu : une clé qui contient le nom
   remonte le composant À CHAQUE LETTRE — le champ perdrait le focus. */
function LigneListe({ nom, existe, premier, dernier, renomme, bouge, retire, aria }: {
  nom: string;
  /** Le nom est-il déjà porté par une AUTRE ligne ? (insensible à la casse) */
  existe: (candidat: string) => boolean;
  premier: boolean;
  dernier: boolean;
  renomme: (val: string) => void;
  bouge: (dir: -1 | 1) => void;
  retire: () => void;
  aria: string;
}) {
  const [draft, setDraft] = useState(nom);
  const [focus, setFocus] = useState(false);
  const avant = useRef(nom);
  /* Une valeur venue d'ailleurs (synchro, ▲▼) rafraîchit le champ hors frappe. */
  useEffect(() => { if (!focus) setDraft(nom); }, [nom, focus]);
  const fleche: CSSProperties = { fontSize: 13, lineHeight: 1, padding: '6px 8px' };
  return (
    <div className="sys-row sys-row--items">
      <input
        className="sys-select"
        value={draft}
        onFocus={() => { setFocus(true); avant.current = nom; }}
        onChange={(e) => { setDraft(e.target.value); renomme(e.target.value); }}
        onBlur={() => {
          setFocus(false);
          const t = draft.trim();
          if (!t || (t.toLowerCase() !== avant.current.trim().toLowerCase() && existe(t))) {
            renomme(avant.current); setDraft(avant.current);
            if (t) toast('Ce nom existe déjà dans la liste.');
          } else if (t !== draft) {
            renomme(t); setDraft(t);
          }
        }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        style={{ flex: 1, marginRight: 12, fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--color-indigo)' }}
        aria-label={aria}
      />
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <Button size="sm" variant="ghost" style={fleche} onClick={() => bouge(-1)} disabled={premier} aria-label={`Monter ${nom}`}>▲</Button>
        <Button size="sm" variant="ghost" style={fleche} onClick={() => bouge(1)} disabled={dernier} aria-label={`Descendre ${nom}`}>▼</Button>
        <Button size="sm" variant="ghost" style={{ color: 'var(--copper-700)' }} onClick={retire}>Retirer</Button>
      </div>
    </div>
  );
}

/* ---------- Les calibres des modèles — LA BASE (13 août, demande de Yéman) ----------

   Les calibres (Jumbo… Galaxy) sont la colonne vertébrale des tailles : le même
   langage commande la création, l'entretien et la lecture des prix. Ils
   vivaient uniquement DANS le barème du Juste Prix — introuvables comme
   référentiel. Leur base est ICI : noms et bornes de locks. Une évolution
   s'applique à TOUS les barèmes (`ecrisCalibresPartout`) ; les COEFFICIENTS de
   prix et de durée, eux, restent l'affaire du Juste Prix. */
/* SAISIE À VALIDATION AU BLUR — le tableau des calibres est TRIÉ : écrire à
   chaque frappe re-triait les tranches en pleine saisie (taper « 350 » passe
   par 3 puis 35 — la ligne sautait en tête et une autre case arrivait sous
   les doigts, constaté par Yéman le 13 août). Le brouillon reste local tant
   que la case a le focus ; Entrée ou la sortie de case enregistre, Échap
   annule. Même remède que les cellules du barème au Juste Prix. */
function CaseCalibre({ valeur, onCommit, numerique, width, placeholder, ariaLabel }: {
  valeur: string;
  onCommit: (v: string) => void;
  numerique?: boolean;
  width: number;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState(valeur);
  const [focused, setFocused] = useState(false);
  const annule = useRef(false);
  useEffect(() => {
    if (!focused) setDraft(valeur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valeur, focused]);
  const commit = () => {
    setFocused(false);
    if (annule.current) { annule.current = false; setDraft(valeur); return; }
    onCommit(draft);
  };
  return (
    <Input
      value={draft}
      inputMode={numerique ? 'numeric' : undefined}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') { annule.current = true; (e.target as HTMLInputElement).blur(); }
      }}
      style={{ width, textAlign: numerique ? 'right' : undefined }}
    />
  );
}

function CalibresCard() {
  const navigate = useNavigate();
  const [bands] = useModelBands();
  const sorted = sortedBands(bands);

  const renomme = (id: string, name: string) =>
    ecrisCalibresPartout((prev) => prev.map((b) => (b.id === id ? { ...b, name: name.trim() || undefined } : b)));
  const borne = (id: string, v: string) => {
    const n = parseInt(v.replace(/[^0-9]/g, ''), 10);
    if (!Number.isFinite(n) || n <= 0) return;
    ecrisCalibresPartout((prev) => prev.map((b) => (b.id === id ? { ...b, maxLocks: n } : b)));
  };
  const retire = async (id: string) => {
    if (sorted.length <= 1) return;
    const nom = sorted.find((b) => b.id === id)?.name ?? 'ce calibre';
    if (!await demande({
      quoi: 'Calibres de la Maison',
      titre: `Retirer le calibre « ${nom} » de TOUS les barèmes ?`,
      dit: 'Les têtes de cette plage tomberont dans le calibre voisin, et leur prix changera.',
      scelle: 'Le retrait vaut pour tous les barèmes à la fois, celui de la Maison comme ceux des ateliers.',
      accepter: 'Retirer le calibre',
      refuser: 'Garder le calibre',
      dur: true,
    })) return;
    ecrisCalibresPartout((prev) => prev.filter((b) => b.id !== id));
  };
  const ajoute = () => {
    const lastMax = sorted.reduce((m, b) => Math.max(m, b.maxLocks ?? 0), 0);
    ecrisCalibresPartout((prev) => [...prev, { id: `mb-${uid()}`, maxLocks: lastMax + 100, coef: 1, durCoef: 1 }]);
  };
  const retablit = async () => {
    if (!await demande({
      quoi: 'Calibres de la Maison',
      titre: 'Rétablir les 7 calibres recommandés ?',
      dit: 'De Jumbo à Pico puis Galaxy, tels que la Maison les a définis.',
      scelle: 'Les calibres actuels seront remplacés dans TOUS les barèmes. Notez-les si vous y tenez.',
      accepter: 'Rétablir les 7 calibres',
      refuser: 'Garder les miens',
      dur: true,
    })) return;
    modelBandsStore.set(() => MODEL_BANDS_SEED.map((b) => ({ ...b })));
    bandSetsStore.set((prev) => (prev['atl-i-vekpe'] ? { ...prev, 'atl-i-vekpe': VEKPE_BANDS_SEED.map((b) => ({ ...b })) } : prev));
  };

  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div className="sys-section__title">Les calibres des modèles</div>
      <div className="sys-section__cap" style={{ maxWidth: 660 }}>
        La colonne vertébrale des tailles, le même langage de la naissance à l’entretien.
        Le calibre se constate au KÒKÒ™ et s’inscrit sur la fiche. Renommer, déplacer une
        borne, ajouter ou retirer un calibre s’applique à <b>tous</b> les barèmes ;
        les coefficients de prix et de durée se règlent au Juste Prix.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14, maxWidth: 560 }}>
        {sorted.map((b, i) => {
          const depuis = i === 0 ? 1 : (sorted[i - 1].maxLocks ?? 0) + 1;
          const dernier = i === sorted.length - 1;
          return (
            <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', border: '1px solid var(--hairline)', borderRadius: 4, padding: '9px 12px' }}>
              <CaseCalibre
                valeur={b.name ?? ''}
                placeholder="Nom du calibre"
                onCommit={(v) => renomme(b.id, v)}
                width={130}
                ariaLabel="Nom du calibre"
              />
              <span className="mnd-muted" style={{ fontSize: 12, flex: 'none' }}>de {depuis} à</span>
              {b.maxLocks === null ? (
                /* LE GESTE INVERSE (13 août) : la tranche infinie ne pouvait
                   recevoir un plafond qu'en la SUPPRIMANT. Saisir une borne le
                   pose ; laisser vide la garde infinie. */
                <>
                  <CaseCalibre
                    numerique
                    valeur=""
                    onCommit={(v) => borne(b.id, v)}
                    width={78}
                    placeholder="∞"
                    ariaLabel={`Poser un plafond au calibre ${b.name ?? ''}`}
                  />
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>
                    sans plafond, saisir une borne le pose
                  </span>
                </>
              ) : (
                <>
                  <CaseCalibre
                    numerique
                    valeur={String(b.maxLocks)}
                    onCommit={(v) => borne(b.id, v)}
                    width={78}
                    ariaLabel={`Borne haute du calibre ${b.name ?? ''}`}
                  />
                  <span className="mnd-muted" style={{ fontSize: 12 }}>locks</span>
                  {/* LA DERNIÈRE TRANCHE DOIT POUVOIR REDEVENIR SANS PLAFOND —
                      une borne posée dessus fait sortir du barème toute tête
                      au-delà (« modèle inconnu »), et rien ne permettait de
                      revenir en arrière. */}
                  {dernier && (
                    <button
                      className="trv-minibtn"
                      onClick={() => ecrisCalibresPartout((prev) => prev.map((x) => (x.id === b.id ? { ...x, maxLocks: null } : x)))}
                      title="Retirer le plafond, les têtes au-delà restent dans ce calibre"
                    >
                      Sans plafond
                    </button>
                  )}
                </>
              )}
              <span style={{ flex: 1 }} />
              <button
                className="trv-minibtn"
                onClick={() => retire(b.id)}
                disabled={sorted.length <= 1}
                title="Retirer ce calibre de tous les barèmes"
              >
                Retirer
              </button>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
        <Button size="sm" variant="ghost" onClick={ajoute}>+ Ajouter un calibre</Button>
        <Button size="sm" variant="ghost" onClick={retablit}>Rétablir les 7 recommandés</Button>
        <Button size="sm" variant="ghost" onClick={() => navigate('/juste-prix')}>Les coefficients · Le Juste Prix →</Button>
      </div>
      {sorted.every((b) => b.maxLocks !== null) ? (
        <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, marginTop: 8, lineHeight: 1.55, color: 'var(--copper-700)' }}>
          Attention : aucune tranche sans plafond, une tête au-delà de{' '}
          {Math.max(...sorted.map((b) => b.maxLocks ?? 0))} locks sortirait du barème
          (« modèle inconnu »). « Sans plafond » sur la dernière tranche referme la porte.
        </div>
      ) : (
        <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.55 }}>
          La dernière tranche n’a pas de plafond, aucune tête ne peut sortir du barème.
        </div>
      )}
    </Card>
  );
}

/* ---------- Sauvegarde de la Maison — exporter tout d'un geste, restaurer sans risque ----------
   Née de l'incident du 24 juil. 2026 (RDV et factures effacés du serveur). L'export
   photographie toutes les clés `mnd_*` ; la restauration n'AJOUTE que ce qui manque. */
/* ── LE POIDS DES PHOTOS — 29 août 2026 ──────────────────────────────
   « Organization exceeded its quota. Projects will be restricted from
   23 Sep, 2026. » Le relevé a désigné un seul coupable : les photos des fiches
   pesaient 2 874 ko, soit 98,5 % de tout ce que l'application télécharge à
   CHAQUE ouverture. Cinq gigaoctets de trafic mensuel tenaient 1 400
   ouvertures ; le salon les épuisait.

   LES NOUVELLES SONT DÉJÀ RÉGLÉES (`readImageDownscaled` fait des vignettes
   depuis ce jour). Restent les anciennes, et elles ne se reprennent pas toutes
   seules : recomprimer en silence au chargement, ce serait écrire dans la base
   de la Maison sans qu'elle l'ait demandé. Elle le fait donc d'un geste, et
   voit ce que ça rend avant de le faire.

   AUCUNE PHOTO NE SE PERD. `enVignette` rend l'original plutôt que rien quand
   l'image est illisible, et ne rend jamais plus lourd qu'elle n'a reçu. */
function LePoidsDesPhotos({ toast }: { toast: (m: string) => void }) {
  const [clients] = useClients();
  const [enCours, setEnCours] = useState(false);
  const [fait, setFait] = useState(0);
  const bilan = useMemo(() => bilanDesPhotos(clients), [clients]);

  if (bilan.avecPhoto === 0) return null;

  const alleger = async () => {
    setEnCours(true);
    setFait(0);
    let rendu = 0;
    let touchees = 0;
    for (const c of clients) {
      if (!photoTropLourde(c.photo)) continue;
      const avant = c.photo as string;
      let apres = avant;
      try { apres = await enVignette(avant); } catch { apres = avant; }
      if (apres !== avant) {
        rendu += (avant.length - apres.length) * 0.75;
        touchees += 1;
        /* Fiche par fiche, jamais en bloc : si le navigateur se ferme au
           milieu, ce qui est fait est gardé et le reste se reprend. */
        clientsStore.set((prev) => prev.map((x) => (x.id === c.id ? { ...x, photo: apres } : x)));
      }
      setFait((n) => n + 1);
    }
    setEnCours(false);
    toast(touchees > 0
      ? `${touchees} photo${touchees > 1 ? 's' : ''} allégée${touchees > 1 ? 's' : ''}, ${poidsLisible(Math.round(rendu))} rendus à chaque ouverture.`
      : 'Toutes les photos sont déjà légères.');
  };

  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 4, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="sys-section__title">Le poids des photos</div>
          <div className="sys-section__cap" style={{ maxWidth: 640 }}>
            Les photos des fiches voyagent avec elles : elles redescendent à chaque ouverture de
            l’application, sur chaque poste. Une vignette suffit pour un rond de 48 px, et pèse
            sept fois moins. Les nouvelles photos sont déjà réduites ; ce bouton reprend les
            anciennes, une par une. Aucune photo n’est perdue, aucune n’est rendue plus lourde.
          </div>
        </div>
        <span className="sys-badge-count">
          {bilan.avecPhoto} photo{bilan.avecPhoto > 1 ? 's' : ''} · {poidsLisible(bilan.totalOctets)}
        </span>
      </div>

      {bilan.aAlleger > 0 ? (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
          <Button variant="copper" disabled={enCours} onClick={() => void alleger()}>
            {enCours ? `En cours… ${fait}/${bilan.aAlleger}` : `Alléger ${bilan.aAlleger} photo${bilan.aAlleger > 1 ? 's' : ''}`}
          </Button>
          <span className="mnd-muted" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
            {poidsLisible(bilan.aAllegerOctets)} aujourd’hui, environ{' '}
            {poidsLisible(Math.round(bilan.aAllegerOctets / 7))} après. Rendus à chaque ouverture,
            sur chaque appareil.
          </span>
        </div>
      ) : (
        <div className="mnd-muted" style={{ fontSize: 12.5, marginTop: 12 }}>
          Toutes les photos sont déjà des vignettes. Rien à faire.
        </div>
      )}
    </Card>
  );
}


function SauvegardeCard({ deverrouille }: { deverrouille: boolean }) {
  const [clients] = useStore(clientsStore);
  const [appts] = useStore(appointmentsStore);
  const [invoices] = useStore(invoicesStore);
  const [svcs] = useStore(servicesStore);
  const [lastAt, setLastAt] = useState<string | null>(() => localStorage.getItem(LAST_BACKUP_KEY));
  const [report, setReport] = useState<RestoreReport | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const modeRef = useRef<'add' | 'update' | 'replace'>('add');

  const openPicker = (mode: 'add' | 'update' | 'replace') => {
    modeRef.current = mode;
    fileRef.current?.click();
  };

  const fmtLast = lastAt
    ? new Date(lastAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : null;
  const staleDays = lastAt ? Math.floor((Date.now() - new Date(lastAt).getTime()) / 86_400_000) : null;
  const stale = staleDays !== null && staleDays >= 7;

  const doExport = () => {
    const { fileName } = downloadBackup();
    setLastAt(localStorage.getItem(LAST_BACKUP_KEY));
    setReport(null);
    toast(`Sauvegarde téléchargée, ${fileName}. Rangez-la en lieu sûr (Drive, clé USB…).`);
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // permet de re-choisir le même fichier
    if (!f) return;
    const mode = modeRef.current;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await f.text());
    } catch {
      toast('Fichier illisible, ce n’est pas un JSON valide.');
      return;
    }
    if (mode === 'replace') {
      if (!await demande({
        quoi: 'Remplacement de la Maison',
        titre: 'REMPLACER toute la Maison par ce fichier ?',
        dit: 'Tout est vidé, le serveur comme ce poste, puis la Maison est reconstruite À L’IDENTIQUE du fichier : ajouts, mises à jour ET suppressions.',
        scelle: 'Ce que contient la Maison aujourd’hui et qui n’est pas dans le fichier sera perdu, pour tout le monde et sur tous les appareils.',
        accepter: 'Remplacer toute la Maison',
        refuser: 'Ne rien remplacer',
        dur: true,
      })) return;
      try {
        setReport(null);
        toast('Remplacement en cours, vidage puis rechargement…');
        await replaceHouseFromFile(parsed);
      } catch (err) {
        toast(`Remplacement impossible : ${err instanceof Error ? err.message : 'erreur.'}`);
      }
      return;
    }
    try {
      const rep = restoreBackup(parsed, { overwrite: mode === 'update' });
      setReport(rep);
      toast(
        mode === 'update'
          ? `${rep.totalAdded} fiche${rep.totalAdded > 1 ? 's' : ''} appliquée${rep.totalAdded > 1 ? 's' : ''}, les fiches existantes ont été mises à jour.`
          : rep.totalAdded > 0
            ? `${rep.totalAdded} enregistrement${rep.totalAdded > 1 ? 's' : ''} restauré${rep.totalAdded > 1 ? 's' : ''}, rien d'existant n'a été touché.`
            : 'Rien à restaurer, tout ce que contient ce fichier est déjà dans la Maison.',
      );
    } catch (err) {
      setReport(null);
      toast(`Restauration impossible : ${err instanceof Error ? err.message : 'fichier illisible.'}`);
    }
  };

  /* ELLE NE REND QUE SA PROPRE CARTE — 6 septembre 2026. Elle en rendait trois :
     « Cet appareil » et « Le poids des photos » sortaient sous un nom qui ne les
     annonçait pas, dans une famille qui ne les décrivait pas. Deux réglages
     qu'on ne trouve qu'en défilant n'existent qu'à moitié. */
  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 4, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="sys-section__title">Sauvegarde de la Maison</div>
          <div className="sys-section__cap" style={{ maxWidth: 640 }}>
            Un geste, un fichier : clientes, rendez-vous, factures, catalogue, finances et réglages,
            toute la Maison dans un JSON à ranger en lieu sûr (Drive, clé USB, e-mail à soi-même).
            Faites-le chaque semaine. « Restaurer » n’ajoute que ce qui manque (sans rien écraser) ;
            « Mettre à jour » remplace en plus les fiches déjà présentes (même identifiant) ; « Remplacer »
            reconstruit toute la Maison À L’IDENTIQUE du fichier, avec suppressions, pour appliquer une migration.
          </div>
        </div>
        <span className="sys-badge-count">
          {clients.length} clientes · {appts.length} RDV · {invoices.length} factures · {svcs.length} prestations
        </span>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
        <Button variant="copper" onClick={doExport}>Exporter toute la Maison (JSON)</Button>
        {/* LA PHOTOGRAPHIE DU SERVEUR — 19 août. L'export ci-contre lit ce que
            CE POSTE voit ; quand le serveur perd une table, les postes
            s'alignent et l'export d'après ne contient plus rien (les
            formulaires du 30 juillet, perdus trois semaines sans un bruit).
            Ceci interroge la BASE elle-même : toutes les tables, découvertes
            à l'exécution, comptes du personnel compris. Souverain seulement —
            la fonction le vérifie côté serveur. */}
        <Button
          variant="ghost"
          onClick={() => {
            void (async () => {
              if (!supabase) { toast('Serveur non configuré.'); return; }
              toast('Photographie du serveur en cours…');
              const { data, error } = await supabase.rpc('sauvegarde_maison');
              if (error) { toast(`Refusé : ${error.message}`); return; }
              const d = new Date();
              const p2 = (n: number) => String(n).padStart(2, '0');
              const nom = `maison-mnd-serveur-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.json`;
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
              a.download = nom;
              a.click();
              URL.revokeObjectURL(a.href);
              const meta = data as { nb_tables?: number; lignes?: number };
              toast(`Photographie du serveur téléchargée, ${meta.nb_tables ?? '?'} tables, ${meta.lignes ?? '?'} lignes.`);
            })();
          }}
        >
          Photographie du serveur (complète)
        </Button>
        <Button variant="ghost" onClick={() => openPicker('add')}>Restaurer depuis un fichier…</Button>
        {/* CE QUI ÉCRASE SE MONTRE AU MOT EFFACER (29 octobre 2026) : « Mettre à
            jour » partait sans rien demander, et « Remplacer » reconstruit toute
            la Maison. Restaurer, qui n'ajoute que ce qui manque, reste à portée. */}
        {deverrouille && (
          <>
            <Button variant="ghost" onClick={() => openPicker('update')}>Mettre à jour depuis un fichier (écrase l’existant)…</Button>
            <Button variant="ghost" onClick={() => openPicker('replace')}>Remplacer toute la Maison par un fichier…</Button>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => void onFile(e)}
          aria-label="Fichier de sauvegarde à restaurer"
        />
        <span className="sys-row__sub" style={stale ? { color: 'var(--copper-700)' } : undefined}>
          {fmtLast
            ? `Dernière sauvegarde sur ce poste : ${fmtLast}${stale ? ', pensez à en refaire une.' : '.'}`
            : 'Aucune sauvegarde encore téléchargée sur ce poste.'}
        </span>
      </div>
      <LigneDeLaSauvegardeHors />
      <LigneDeLaPlaceDeLaBase />

      {report && (
        <div className="tre-inline-note" style={{ marginTop: 14 }}>
          <span className="mark">✦</span>
          <span>
            {report.totalAdded > 0 ? (
              <>
                Restauré depuis la sauvegarde
                {report.exportedAt ? ` du ${new Date(report.exportedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''} :{' '}
                {report.added.map((a) => `${a.n} ${a.label}`).join(' · ')}. Rien d’existant n’a été modifié.
              </>
            ) : (
              <>Ce fichier ne contient rien qui manque à la Maison, aucune écriture n’a été faite.</>
            )}
          </span>
        </div>
      )}
    </Card>
  );
}

/* ── CET APPAREIL — 21 août 2026 ────────────────────────────────────
   « Mon compte MacBook s'ouvre mais avec des clientes à 0. Quand je redémarre,
   toujours la même chose. Comment mettre à jour ? »

   Trois causes possibles, et aucune ne se voyait à l'écran : un compte qui
   n'est pas du personnel (la base lui refuse les fiches — zéro n'est pas une
   perte, c'est un refus), une branche vide sélectionnée (tout est filtré par
   branche), ou un cache local resté vide qui ne se laisse plus remplir.

   Le remède existait — vider `mnd_*` et recharger — mais il demandait la
   console du navigateur, ce qui le rendait inutilisable sur un Mac au
   comptoir. Il est ici, avec le diagnostic qui dit laquelle des trois. */
/* LE POIDS DE LA MÉMOIRE se lit au tic de cinq secondes et à l'ouverture,
   jamais dans le corps du rendu (relecture du 10 octobre 2026) : relire tout
   le localStorage à chaque signal de synchro ou de fiche coûtait une copie
   de plusieurs Mo par rendu, pour une mesure qui n'a pas changé. */
const litLaMemoire = () => {
  try {
    return resumeDeLaMemoire(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k) ?? ''] as const), 3);
  } catch { return null; }
};

function CetAppareil() {
  const { session } = useAuth();
  const { branch } = useBranch();
  const [clients] = useClients();
  const [sync, setSync] = useState(getSyncState());
  useEffect(() => subscribeSync(() => setSync(getSyncState())), []);

  /* LE POIDS ET LE TRAFIC SE RELISENT TOUTES LES CINQ SECONDES (1er octobre
     2026). Ils ne tiennent à aucun magasin : sans cette horloge, le panneau
     afficherait la mesure du moment où on l'a ouvert. */
  const [memoire, setMemoire] = useState(litLaMemoire);
  useEffect(() => {
    const t = window.setInterval(() => setMemoire(litLaMemoire()), 5000);
    return () => window.clearInterval(t);
  }, []);
  const recues = ecrituresRecues();
  const recuesEnTout = recues.reduce((n, r) => n + r.n, 0);

  const mail = (session?.user?.email ?? '').trim().toLowerCase();
  /* RIEN EN ATTENTE = ON PEUT REPARTIR SANS RIEN PERDRE. Une écriture jamais
     poussée n'existe que sur cet appareil : la jeter avec le cache serait la
     perdre pour de bon. Le bouton le dit avant, et refuse tant qu'il y a une
     poussée en souffrance. */
  const enAttente = sync.pending + sync.failed;

  const repartirDuServeur = async () => {
    if (enAttente > 0 && !await demande({
      quoi: 'Écritures en souffrance',
      titre: `${enAttente} écriture(s) de cet appareil ne sont pas parties au serveur.`,
      dit: 'Repartir du serveur maintenant les perdrait.',
      scelle: 'Mieux vaut attendre que la pastille de synchronisation repasse au vert.',
      accepter: 'Repartir quand même',
      refuser: 'Attendre le vert',
      dur: true,
    })) return;
    if (!await demande({
      quoi: 'Mémoire de cet appareil',
      titre: 'Tout redemander au serveur ?',
      dit: 'Cet appareil va oublier ce qu’il garde en mémoire et tout redemander au serveur.',
      suite: 'La Maison n’est pas touchée : rien n’est effacé côté serveur, et les autres appareils ne changent pas. Vous devrez vous reconnecter.',
      accepter: 'Repartir du serveur',
      refuser: 'Garder la mémoire',
    })) return;
    /* LA MÉMOIRE ENTIÈRE ET LA SESSION, comme le bouton le promet (29 octobre
       2026) : les magasins vivent sous « trone::mnd_* », que l'ancien filtre
       `mnd_` ne voyait pas, et la session restait ouverte alors que le texte
       annonce qu'il faudra se reconnecter. La déconnexion ne vise que CE poste. */
    for (const k of Object.keys(localStorage)) {
      if (estCleDeLaMaison(k)) localStorage.removeItem(k);
    }
    try { await supabase?.auth.signOut({ scope: 'local' }); } catch { /* hors ligne : la page rechargée redemandera */ }
    location.reload();
  };

  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div className="sys-section__title">Cet appareil</div>
      <div className="sys-section__cap" style={{ maxWidth: 640 }}>
        Ce que CE poste voit, utile quand un écran affiche zéro alors que la Maison est pleine.
        Les trois lignes ci-dessous disent laquelle des trois causes est la bonne.
      </div>

      <div className="sys-appareil">
        <div className="sys-appareil__row">
          <span className="sys-appareil__lab">Compte connecté</span>
          <span className="sys-appareil__val">{mail || 'aucun, poste hors ligne'}</span>
        </div>
        <div className="sys-appareil__row">
          <span className="sys-appareil__lab">Branche affichée</span>
          <span className="sys-appareil__val">{branch.name} · {branch.currency}</span>
        </div>
        <div className="sys-appareil__row">
          <span className="sys-appareil__lab">Clientes vues ici</span>
          <span className="sys-appareil__val">
            {clients.length}
            {clients.length === 0 && (
              <span className="sys-appareil__note">
                {' '}, si la Maison en compte, c’est que ce compte n’a pas les droits,
                que la branche affichée est vide, ou que la mémoire de ce poste est restée à zéro.
              </span>
            )}
          </span>
        </div>
        {/* LA LECTURE DES FICHES, DITE À VOIX HAUTE. Une table écartée pour
            cause de droits ne fait aucun bruit — c'est voulu (un maître n'a
            pas à voir de rouge parce que la paie lui est fermée). Mais un
            écran vide sans explication est pire qu'une alerte de trop. */}
        <div className="sys-appareil__row">
          <span className="sys-appareil__lab">Lecture du serveur</span>
          <span className="sys-appareil__val">
            {tablePrete('clients')
              ? 'les fiches ont été lues au moins une fois'
              : 'pas encore lues, session en cours de restauration, ou poste hors ligne'}
          </span>
        </div>
        {sync.ecartees.length > 0 && (
          <div className="sys-appareil__row">
            <span className="sys-appareil__lab">Tables écartées</span>
            <span className="sys-appareil__val">
              {sync.ecartees.join(', ')}
              <span className="sys-appareil__note">, les droits de ce compte les refusent. Ce n’est pas une panne, mais ces écrans resteront vides.</span>
            </span>
          </div>
        )}
        {sync.failedWhy.length > 0 && (
          <div className="sys-appareil__row">
            <span className="sys-appareil__lab">Refus du serveur</span>
            <span className="sys-appareil__val">
              {sync.failedWhy.map((f) => `${f.table} · ${f.raison}`).join(' ; ')}
            </span>
          </div>
        )}
        {magasinsEnMemoireSeule().length > 0 && (
          <div className="sys-appareil__row">
            <span className="sys-appareil__lab">Mémoire saturée</span>
            <span className="sys-appareil__val">
              {magasinsEnMemoireSeule().join(', ')}
              <span className="sys-appareil__note">, le navigateur refuse d’écrire ces données sur ce poste. La Maison continue de tourner (tout vit en mémoire et sur le serveur), mais « Repartir du serveur » fera de la place.</span>
            </span>
          </div>
        )}
        {/* CE QUI PÈSE, ET CE QUI ARRIVE. Les deux mesures qui manquaient pour
            dire pourquoi un poste rame : elles ne se lisent que sur lui. */}
        {memoire && (
          <div className="sys-appareil__row">
            <span className="sys-appareil__lab">Mémoire de ce poste</span>
            <span className="sys-appareil__val">
              {ditLePoids(memoire.total)} sur environ {ditLePoids(PLACE_ACCORDEE)} accordés par le navigateur
              {memoire.lourdes.some((c) => c.caracteres >= 1024) && (
                <span className="sys-appareil__note">
                  {' '}· le plus lourd : {memoire.lourdes.filter((c) => c.caracteres >= 1024).map((c) => `${c.nom} ${ditLePoids(c.caracteres)}${c.surface === 'Le Trône' ? '' : ` (${c.surface})`}`).join(', ')}
                </span>
              )}
              {memoire.presDuBout && (
                <span className="sys-appareil__note">
                  {' '}· la place arrive au bout : « Le poids des photos », juste en dessous, en rend le plus.
                </span>
              )}
            </span>
          </div>
        )}
        <div className="sys-appareil__row">
          <span className="sys-appareil__lab">Reçu des autres postes</span>
          <span className="sys-appareil__val">
            {recuesEnTout === 0
              ? 'rien depuis une minute'
              : `${recuesEnTout} écriture${recuesEnTout > 1 ? 's' : ''} depuis une minute (${recues.slice(0, 4).map((r) => `${r.table} ${r.n}`).join(', ')})`}
            {recuesEnTout >= 30 && (
              <span className="sys-appareil__note">
                {' '}· c’est beaucoup : chaque écriture reçue fait redessiner l’écran.
              </span>
            )}
          </span>
        </div>
        <div className="sys-appareil__row">
          <span className="sys-appareil__lab">Écritures en attente</span>
          <span className="sys-appareil__val">
            {enAttente === 0 ? 'aucune, tout est parti au serveur' : `${enAttente}, attendez le vert avant de repartir`}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
        <Button variant="copper" onClick={repartirDuServeur}>Repartir du serveur</Button>
        <span className="mnd-muted" style={{ fontSize: 11.5, maxWidth: 520, lineHeight: 1.55 }}>
          Vide la mémoire de CET appareil et redemande tout à la base. Le serveur fait foi :
          rien n’est effacé, aucun autre poste n’est touché. À faire quand un écran reste
          obstinément vide après un rechargement.
        </span>
      </div>
    </Card>
  );
}

/* ---------- Zone sensible — annuler tous les encaissements (repartir à zéro) ----------
   Supprime les factures PAYÉES de la branche et rembobine leurs rituels (impayés).
   Geste rare, explicite, à deux temps ; sauvegarde recommandée avant. */
function ResetEncaissementsCard() {
  const { branch } = useBranch();
  const [invoices] = useStore(invoicesStore);
  const [armed, setArmed] = useState(false);
  const paidCount = invoices.filter((i) => i.branchId === branch.id && i.kind === 'facture' && i.status === 'payée').length;
  /* Ce geste efface des factures payées : la direction seule (4 novembre
     2026, règle 5 de la clôture de Grenat ; la base le garde, 0156). */
  const souverainIci = useMaTeteAuxParametres()?.role === 'souverain';

  const doReset = () => {
    if (!souverainIci) { toast('Une facture payée ne s’efface que par la direction.'); setArmed(false); return; }
    const r = resetAllPaidInvoices(branch.id);
    setArmed(false);
    toast(
      r.invoices > 0
        ? `${r.invoices} facture${r.invoices > 1 ? 's' : ''} payée${r.invoices > 1 ? 's' : ''} supprimée${r.invoices > 1 ? 's' : ''} · ${r.appts} rituel${r.appts > 1 ? 's' : ''} remis à impayé${r.avoirsRestored ? ` · ${r.avoirsRestored} avoir${r.avoirsRestored > 1 ? 's' : ''} restauré${r.avoirsRestored > 1 ? 's' : ''}` : ''}. Ré-encaissez-les un à un.`
        : 'Aucune facture payée à annuler.',
    );
  };

  return (
    <Card className="sys-section" style={{ marginTop: 18, borderColor: 'var(--copper-300)' }}>
      <div className="sys-section__title" style={{ color: 'var(--copper-700)' }}>Zone sensible · annuler les encaissements</div>
      <div className="sys-section__cap" style={{ maxWidth: 660 }}>
        Supprime <b>toutes les factures payées</b> de {branch.name} et remet leurs rituels à <b>impayé</b>, pour
        repasser chaque paiement à la main. Les numéros de facture repartiront de zéro ; les avoirs consommés
        sont restaurés. <b>Exportez d’abord une sauvegarde</b> (carte ci-dessus) : sans elle, c’est irréversible.
        Les pourboires déjà saisis ne sont pas repris, vérifiez-les après.
      </div>
      <div style={{ marginTop: 14 }}>
        {!armed ? (
          <Button
            variant="ghost"
            style={{ color: 'var(--copper-700)', borderColor: 'var(--copper-300)' }}
            disabled={paidCount === 0}
            onClick={() => setArmed(true)}
          >
            {paidCount > 0 ? `Annuler ${paidCount} facture${paidCount > 1 ? 's' : ''} payée${paidCount > 1 ? 's' : ''}…` : 'Aucune facture payée à annuler'}
          </Button>
        ) : (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--copper-700)' }}>
              Supprimer {paidCount} facture{paidCount > 1 ? 's' : ''} payée{paidCount > 1 ? 's' : ''} et remettre leurs rituels à impayé ?
            </span>
            <Button variant="copper" onClick={doReset}>Oui, tout remettre à impayé</Button>
            <Button variant="ghost" onClick={() => setArmed(false)}>Annuler</Button>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ---------- Zone sensible — VIDER tous les rendez-vous (repartir à zéro) ----------
   Effacement volontaire côté serveur (contourne le garde-fou anti-masse), puis
   rechargement pour ré-hydrater d'un serveur vide. Sauvegarde impérative avant. */
function ViderRdvCard() {
  const { branch } = useBranch();
  const [appts] = useStore(appointmentsStore);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  /* TOUS les rendez-vous, pas ceux de la branche courante : l'effacement ne
     filtre plus par branche (voir wipeAppointments), sinon ceux rattachés à une
     branche supprimée restaient au serveur. Compter par branche annonçait « 407
     rendez-vous » quand il y en avait 792 à effacer. */
  const count = appts.length;

  const doWipe = async () => {
    setBusy(true);
    try {
      const n = await wipeAppointments(branch.id);
      toast(`${n} rendez-vous supprimé${n > 1 ? 's' : ''}. La page se recharge sur un carnet vide…`);
      window.setTimeout(() => window.location.reload(), 1100);
    } catch (e) {
      setBusy(false);
      setArmed(false);
      toast(`Échec de la suppression : ${e instanceof Error ? e.message : 'serveur injoignable'}. Rien n’a été effacé.`);
    }
  };

  return (
    <Card className="sys-section" style={{ marginTop: 18, borderColor: 'var(--copper-300)' }}>
      <div className="sys-section__title" style={{ color: 'var(--copper-700)' }}>Zone sensible · vider tous les rendez-vous</div>
      <div className="sys-section__cap" style={{ maxWidth: 660 }}>
        Supprime <b>tous les rendez-vous de la Maison</b>, toutes branches comprises, définitivement,
        côté serveur, pour repartir d’un carnet vide avant un nouvel import. <b>Exportez d’abord une sauvegarde</b> (carte ci-dessus) :
        sans elle, c’est irréversible. Les factures, clientes et le catalogue ne sont pas touchés.
      </div>
      <div style={{ marginTop: 14 }}>
        {!armed ? (
          <Button
            variant="ghost"
            style={{ color: 'var(--copper-700)', borderColor: 'var(--copper-300)' }}
            disabled={count === 0}
            onClick={() => setArmed(true)}
          >
            {count > 0 ? `Vider ${count} rendez-vous…` : 'Aucun rendez-vous à vider'}
          </Button>
        ) : (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--copper-700)' }}>
              Supprimer définitivement les {count} rendez-vous de la Maison, toutes branches ? (Avez-vous exporté la sauvegarde ?)
            </span>
            <Button variant="copper" onClick={() => void doWipe()} disabled={busy}>{busy ? 'Suppression…' : 'Oui, tout vider'}</Button>
            <Button variant="ghost" onClick={() => setArmed(false)} disabled={busy}>Annuler</Button>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ---------- Zone sensible — RÉINITIALISER TOUTE LA MAISON (repartir à zéro) ----------
   Vide le serveur (tout sauf branches + accès) et pose le mode « Maison à blanc »
   pour ne pas repeupler. Double confirmation, sauvegarde impérative. */
function FactoryResetCard() {
  const [step, setStep] = useState(0); // 0 repos · 1 armé · 2 confirmation finale
  const [busy, setBusy] = useState(false);
  /* LA SOUVERAINE SEULE (1er décembre 2026, A4), comme l'annulation des
     encaissements : la carte ne se montre à personne d'autre. */
  const souveraineIci = useMaTeteAuxParametres()?.role === 'souverain';

  const doReset = async () => {
    if (!souveraineIci) { toast('Réinitialiser la Maison est réservé à un compte souverain.'); setStep(0); return; }
    setBusy(true);
    try {
      const failed = await factoryResetServer();
      if (failed.length) {
        setBusy(false);
        setStep(0);
        toast(`Réinitialisation incomplète, ${failed.length} table(s) en échec, rien n’a été touché en local. Réessayez. (${failed[0]})`);
        return;
      }
      toast('Maison réinitialisée. Rechargement sur une Maison vierge…');
      window.setTimeout(() => activateBlankAndReload(), 1200);
    } catch (e) {
      setBusy(false);
      setStep(0);
      toast(`Échec : ${e instanceof Error ? e.message : 'serveur injoignable'}. Rien n’a été effacé.`);
    }
  };

  if (!souveraineIci) return null;
  return (
    <Card className="sys-section" style={{ marginTop: 18, borderColor: '#8f3b30' }}>
      <div className="sys-section__title" style={{ color: '#8f3b30' }}>Zone critique · réinitialiser toute la Maison</div>
      <div className="sys-section__cap" style={{ maxWidth: 680 }}>
        Efface <b>toutes les données</b>, clientes, rendez-vous, factures, finances, catalogue, équipe,
        réglages, pour repartir d’une Maison vierge avant un nouvel import. On conserve seulement vos
        <b> branches</b> et votre <b>compte d’accès</b>. <b>Exportez d’abord une sauvegarde</b> (tout en haut) :
        sans elle, c’est définitif. La sauvegarde froide de l’ancien ERP n’est pas touchée.
      </div>
      <div style={{ marginTop: 14 }}>
        {step === 0 && (
          <Button variant="ghost" style={{ color: '#8f3b30', borderColor: '#8f3b30' }} onClick={() => setStep(1)}>
            Tout réinitialiser…
          </Button>
        )}
        {step === 1 && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: '#8f3b30' }}>
              Avez-vous <b>exporté la sauvegarde</b> ? Ceci efface tout, définitivement.
            </span>
            <Button variant="ghost" style={{ color: '#8f3b30', borderColor: '#8f3b30' }} onClick={() => setStep(2)}>J’ai ma sauvegarde, continuer</Button>
            <Button variant="ghost" onClick={() => setStep(0)}>Annuler</Button>
          </div>
        )}
        {step === 2 && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: '#8f3b30', fontWeight: 600 }}>
              Dernière étape, effacer TOUTE la Maison maintenant ?
            </span>
            <Button variant="copper" onClick={() => void doReset()} disabled={busy}>{busy ? 'Effacement…' : 'Oui, tout effacer et repartir à zéro'}</Button>
            <Button variant="ghost" onClick={() => setStep(0)} disabled={busy}>Annuler</Button>
          </div>
        )}
      </div>
    </Card>
  );
}


/* ══ LA MAISON RÉPOND SUR WHATSAPP · 9 octobre 2026 ═══════════════════
   Maquette « Réserver sur WhatsApp », validée le 9 octobre 2026. Décision de
   la direction : un interrupteur à trois positions, éteint, essai, ouvert.
   LIVRÉ EN ESSAI AVEC UNE LISTE VIDE : personne n'est servi tant que la
   direction n'a pas saisi ses numéros. La base remet le réglage en forme et
   ne laisse que la direction le changer (0125) ; ici, on ne fait que le
   dire, et le montrer en lecture au reste du personnel. */
const MODES_DE_L_AUTOMATE: { value: ModeDeLAutomate; label: string; dit: string }[] = [
  { value: 'eteint', label: 'Éteint', dit: 'Personne n’est servi : l’équipe répond à tout, comme avant.' },
  { value: 'essai', label: 'Essai', dit: 'Seuls les numéros d’essai ci-dessous sont servis, même rangés dans Équipe. Toutes les autres clientes reçoivent la réponse de l’équipe.' },
  { value: 'ouvert', label: 'Ouvert', dit: 'Toutes les clientes qui écrivent pour un rendez-vous sont servies, et les numéros d’essai aussi. Jamais l’équipe ni les prestataires.' },
];
const HORIZONS_DES_PLACES = [7, 10, 14, 21, 30];
const DUREES_DE_LA_MAIN = [1, 2, 4, 8, 12, 24, 48, 72];

function LaMaisonRepondSurWhatsApp({ brut, ecris }: {
  brut: Partial<ReglageDeLAutomate> | undefined;
  ecris: (r: ReglageDeLAutomate) => void;
}) {
  const estDirection = useEstDirection();
  const [equipe] = useStaff();
  const [clients] = useClients();
  const [saisi, setSaisi] = useState('');
  const r = reglageDeLAutomate(brut);
  const change = (patch: Partial<ReglageDeLAutomate>) => {
    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }
    ecris({ ...r, ...patch });
  };
  const ajoute = () => {
    const n = numeroWa(saisi);
    if (n.length < 8) { toast('Ce numéro n’est pas lisible. Huit chiffres, ou le numéro complet avec son indicatif.'); return; }
    if (r.numerosEssai.some((x) => cleWa(x) === cleWa(n))) { toast('Ce numéro est déjà servi en essai.'); setSaisi(''); return; }
    if (r.numerosEssai.length >= 20) { toast('Vingt numéros d’essai au plus.'); return; }
    change({ numerosEssai: [...r.numerosEssai, n] });
    setSaisi('');
  };
  /* À QUI EST CE NUMÉRO : l'équipe d'abord, comme la base range les fils. */
  const quiEst = (n: string): string | null => {
    const m = equipe.find((x) => numeroWa(x.phone) === n);
    if (m) return `${m.name.split(' ')[0]} · équipe`;
    const c = clients.find((x) => numeroWa(x.phone) === n || numeroWa(x.phone2) === n);
    return c ? c.name.split(' ')[0] : null;
  };
  const personne = r.mode === 'eteint' || (r.mode === 'essai' && r.numerosEssai.length === 0);
  /* UN NUMÉRO D'ESSAI PORTÉ PAR UNE FICHE CLIENTE (relecture du 9 octobre
     2026) : en essai, l'automate ne pose que sur une fiche dont c'est le
     PREMIER numéro, et ce rendez-vous-là est un vrai rendez-vous confirmé
     (sa confirmation, son rappel). On le dit avant l'essai. */
  const fichesDesEssais = r.numerosEssai.flatMap((n) => clients
    .filter((c) => !c.archived && (numeroWa(c.phone) === n || numeroWa(c.phone2) === n))
    .map((c) => {
      const prenom = c.name.split(' ')[0];
      return numeroWa(c.phone) === n
        ? `le +${n} est le numéro de ${prenom} : un essai « pour ${prenom} » pose un vrai rendez-vous confirmé sur sa fiche`
        : `le +${n} n’est que le second numéro de ${prenom} : l’essai ne touche jamais sa fiche`;
    }));
  const mode = MODES_DE_L_AUTOMATE.find((m) => m.value === r.mode) ?? MODES_DE_L_AUTOMATE[1];
  const choixDe = (liste: number[], v: number) => (liste.includes(v) ? liste : [...liste, v].sort((a, b) => a - b));

  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div className="sys-section__title">La Maison répond sur WhatsApp</div>
      <div className="sys-section__cap" style={{ maxWidth: 680 }}>
        Quand une cliente écrit pour un rendez-vous, la Maison lui répond seule, lui propose de vraies
        places libres et pose le rendez-vous confirmé à son « Je confirme », la nuit comprise. Jamais de
        prix, jamais d’annulation, jamais le jour même ; une création passe toujours par sa consultation.
        Au deuxième message non compris, à une question de prix, à un vocal ou une photo, la main passe à
        l’équipe et l’alarme sonne.
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
        <div className="mnd-segs" role="radiogroup" aria-label="La réponse automatique">
          {MODES_DE_L_AUTOMATE.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={r.mode === m.value}
              className={`mnd-seg ${r.mode === m.value ? 'is-active' : ''}`}
              disabled={!estDirection}
              style={!estDirection ? { cursor: 'not-allowed' } : undefined}
              onClick={() => change({ mode: m.value })}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="mnd-muted" style={{ fontSize: 12, maxWidth: '52ch', lineHeight: 1.5 }}>{mode.dit}</span>
      </div>

      {personne && (
        <div style={{
          marginTop: 12, padding: '9px 12px', borderLeft: '3px solid var(--color-brique, #96412E)',
          background: '#F7E4E0', color: '#6E2618', fontSize: 12.5, lineHeight: 1.5, borderRadius: 3, maxWidth: 680,
        }}>
          <b>Personne n’est servi.</b>{' '}
          {r.mode === 'eteint'
            ? 'La réponse automatique est éteinte.'
            : 'En essai, seuls les numéros saisis ci-dessous sont servis, et la liste est vide.'}
        </div>
      )}

      <div style={{ borderTop: '1px solid var(--hairline)', marginTop: 16, paddingTop: 14 }}>
        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>
          Les numéros d’essai
        </div>
        <div className="mnd-muted" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.5, maxWidth: 640 }}>
          Servis en essai comme en ouvert, même rangés dans Équipe. Vingt au plus.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {r.numerosEssai.length === 0 && <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun numéro.</span>}
          {fichesDesEssais.length > 0 && (
            <div style={{
              flexBasis: '100%', padding: '9px 12px', borderLeft: '3px solid var(--color-brique, #96412E)',
              background: '#F7E4E0', color: '#6E2618', fontSize: 12.5, lineHeight: 1.5, borderRadius: 3, maxWidth: 680,
            }}>
              <b>Des fiches clientes portent ces numéros.</b>{' '}
              {fichesDesEssais.join(' ; ')}.
            </div>
          )}
          {r.numerosEssai.map((n) => {
            const qui = quiEst(n);
            return (
              <span key={n} className="tre-chip is-on" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'default' }}>
                +{n}{qui ? ` · ${qui}` : ''}
                {estDirection && (
                  <button
                    type="button"
                    onClick={() => change({ numerosEssai: r.numerosEssai.filter((x) => x !== n) })}
                    aria-label={`Retirer le +${n}`}
                    style={{ border: 0, background: 'none', cursor: 'pointer', font: 'inherit', color: 'inherit', textDecoration: 'underline', padding: 0 }}
                  >
                    Retirer
                  </button>
                )}
              </span>
            );
          })}
        </div>
        {estDirection && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, maxWidth: 480 }}>
            <Input
              value={saisi}
              onChange={(e) => setSaisi(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajoute(); } }}
              placeholder="+229 01 97 00 00 00"
              aria-label="Un numéro d’essai"
              style={{ flex: 1, minWidth: 180 }}
            />
            <Button variant="ghost" size="sm" onClick={ajoute} disabled={!numeroWa(saisi)}>Ajouter</Button>
          </div>
        )}
      </div>

      <div className="tr-grid tr-grid--2" style={{ marginTop: 16 }}>
        <label className="mnd-field">
          <span className="mnd-field__label">Les places proposées, jusqu’à</span>
          <Select
            value={String(r.horizonJours)}
            disabled={!estDirection}
            onChange={(e) => change({ horizonJours: Number(e.target.value) })}
          >
            {choixDe(HORIZONS_DES_PLACES, r.horizonJours).map((j) => (
              <option key={j} value={j}>{j} jours</option>
            ))}
          </Select>
        </label>
        <label className="mnd-field">
          <span className="mnd-field__label">La main de l’équipe tient</span>
          <Select
            value={String(r.pauseHeures)}
            disabled={!estDirection}
            onChange={(e) => change({ pauseHeures: Number(e.target.value) })}
          >
            {choixDe(DUREES_DE_LA_MAIN, r.pauseHeures).map((h) => (
              <option key={h} value={h}>{h} h</option>
            ))}
          </Select>
        </label>
      </div>
      <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.55, maxWidth: 680 }}>
        {estDirection
          ? 'Dès qu’une personne de l’équipe tape une lettre dans un fil que l’automate mène, ou y envoie un message, il se tait sur ce fil pendant cette durée. « Rendre à l’automate », dans le fil, le relance.'
          : 'Ce réglage appartient à la direction : il se lit ici, il se change depuis un compte de la direction.'}
      </div>
    </Card>
  );
}

/* ══ L'ASSISTANT RÉPOND EN PHRASES · 27 octobre 2026 ═════════════════
   « Je veux que mon assistant WhatsApp soit conçu comme cela » (Yéman, sur
   une vidéo de démonstration ; maquette JeSZdwemTYVLfppqhUf3TF). Là où
   l'automate se taisait (une question, un prix, un merci), Claude répond
   avec la voix et les règles de « Proposer une réponse ». Livré en ESSAI :
   les numéros d'essai de l'automate seulement, puis tout le monde. */
const MODES_DE_LA_RECEPTION: { value: ModeDeLaReception; label: string; dit: string }[] = [
  { value: 'non', label: 'Non', dit: 'L’automate se tait comme avant sur ce qu’il ne reconnaît pas : la Maison répond elle-même.' },
  { value: 'essai', label: 'Essai', dit: 'Seuls les numéros d’essai de l’automate, ci-dessus, reçoivent ses réponses en phrases.' },
  { value: 'tous', label: 'Tout le monde', dit: 'Chaque personne qui écrit reçoit une réponse, jour et nuit, là où l’automate est ouvert. Jamais l’équipe ni les prestataires.' },
];

function LAssistantRepondEnPhrases() {
  const estDirection = useEstDirection();
  const [brut] = useReception();
  const [compte] = useCompteDeLaReception();
  const r = reglageDeLaReception(brut);
  const mode = MODES_DE_LA_RECEPTION.find((m) => m.value === r.mode) ?? MODES_DE_LA_RECEPTION[1];
  const mois = new Date(Date.now() + 3_600_000).toISOString().slice(0, 7);
  const ceMois = compte?.[mois];
  const change = (m: ModeDeLaReception) => {
    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }
    receptionStore.set({ mode: m });
  };
  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div className="sys-section__title">L’assistant répond en phrases</div>
      <div className="sys-section__cap" style={{ maxWidth: 680 }}>
        Là où l’automate se taisait (une question, un prix, un merci, un mot qu’il ne reconnaît pas),
        l’assistant de la Maison répond avec la voix du site : la consultation avant tout devis de
        création ou de réparation, le nombre de locks avant le prix de la carte, une liste à toucher pour
        chaque choix. Sa santé, une plainte, une photo : il le dit avec égards et passe la main à l’équipe.
        Il ne se fait jamais passer pour une personne.
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
        <div className="mnd-segs" role="radiogroup" aria-label="L’assistant répond en phrases">
          {MODES_DE_LA_RECEPTION.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={r.mode === m.value}
              className={`mnd-seg ${r.mode === m.value ? 'is-active' : ''}`}
              disabled={!estDirection}
              style={!estDirection ? { cursor: 'not-allowed' } : undefined}
              onClick={() => change(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="mnd-muted" style={{ fontSize: 12, maxWidth: '52ch', lineHeight: 1.5 }}>{mode.dit}</span>
      </div>
      <div className="mnd-muted" style={{ fontSize: 12, marginTop: 10, lineHeight: 1.55, maxWidth: 680 }}>
        Ce mois-ci : {ceMois?.appels ?? 0} réponse{(ceMois?.appels ?? 0) > 1 ? 's' : ''} écrite{(ceMois?.appels ?? 0) > 1 ? 's' : ''}
        {ceMois?.usd ? `, environ ${ceMois.usd.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} $ pris sur les crédits API inclus` : ''}.
        Vingt réponses au plus par numéro en vingt-quatre heures ; au-delà, la main passe à l’équipe.
      </div>
    </Card>
  );
}

/* ══ QUI RÉPOND SUR WHATSAPP · 4 novembre 2026 ═══════════════════════
   « L'automate fait beaucoup d'erreurs. J'aimerais que ce soit Opale qui
   gère les conversations du Trône » (Yéman). Opale lit tout le fil, répond
   en phrases, pose et déplace les rendez-vous sous verrou, et passe la main
   à l'équipe pour ce qui revient à une personne. L'automate reste en
   réserve : un toucher le rallume. */
const QUI_REPOND: { value: QuiRepondWa; label: string; dit: string }[] = [
  { value: 'opale', label: 'Opale', dit: 'Opale répond à toutes les clientes, jour et nuit, et à l’équipe pour ses numéros d’essai. Les réglages de l’automate ci-dessous ne servent plus, sauf ses numéros d’essai et la durée de la main de l’équipe.' },
  { value: 'automate', label: 'L’automate', dit: 'L’ancien automate répond, avec ses listes, comme avant le 4 novembre 2026.' },
];

function QuiRepondSurWhatsApp() {
  const estDirection = useEstDirection();
  const [brut] = useOpale();
  const [compte] = useCompteDOpale();
  const [reglages] = useSettings();
  const r = reglageDOpale(brut);
  const choix = QUI_REPOND.find((q) => q.value === r.qui) ?? QUI_REPOND[1];
  const mois = new Date(Date.now() + 3_600_000).toISOString().slice(0, 7);
  const ceMois = compte?.[mois];
  /* SON PLAFOND DU MOIS ET LE FREIN DU NUMÉRO (1er décembre 2026, audit A8) :
     le plafond se règle au livre des crédits (Les assistants), le frein ici ;
     la fonction lit les mêmes règles (opale-plafond-pur). */
  const auPlafond = opaleAuPlafond({ compte, livre: reglages.livreDesCredits, mois });
  const frein = freinDOpale(brut);
  const change = (qui: QuiRepondWa) => {
    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }
    opaleStore.set({ ...(brut ?? {}), qui });
  };
  const regleLeFrein = (v: string) => {
    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }
    const n = Number(v);
    if (v.trim() === '' || !Number.isFinite(n)) return;
    opaleStore.set({ ...(brut ?? {}), qui: r.qui, parHeure: freinDOpale({ parHeure: n }) });
  };
  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div className="sys-section__title">Qui répond sur WhatsApp</div>
      <div className="sys-section__cap" style={{ maxWidth: 680 }}>
        Opale lit toute la conversation, la fiche, l’agenda et le catalogue, puis répond en phrases, avec la voix
        de la Maison. Elle propose les vraies places, écrit le récapitulatif, et ne pose le rendez-vous qu’au oui
        de la cliente ; elle déplace chez le même maître. Une annulation, la santé, une plainte, l’argent, une
        photo ou un vocal : elle passe la main à l’équipe, qui est prévenue. Quand une personne écrit, Opale se tait.
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
        <div className="mnd-segs" role="radiogroup" aria-label="Qui répond sur WhatsApp">
          {QUI_REPOND.map((q) => (
            <button
              key={q.value}
              type="button"
              role="radio"
              aria-checked={r.qui === q.value}
              className={`mnd-seg ${r.qui === q.value ? 'is-active' : ''}`}
              disabled={!estDirection}
              style={!estDirection ? { cursor: 'not-allowed' } : undefined}
              onClick={() => change(q.value)}
            >
              {q.label}
            </button>
          ))}
        </div>
        <span className="mnd-muted" style={{ fontSize: 12, maxWidth: '52ch', lineHeight: 1.5 }}>{choix.dit}</span>
      </div>
      <div className="mnd-muted" style={{ fontSize: 12, marginTop: 10, lineHeight: 1.55, maxWidth: 680 }}>
        Ce mois-ci : {ceMois?.appels ?? 0} appel{(ceMois?.appels ?? 0) > 1 ? 's' : ''} à Claude
        {`, ${dollarsDits(auPlafond.depenseUsd)} sur son plafond de ${dollarsDits(auPlafond.plafondUsd)}, au prix réel de Claude, pris sur les crédits API inclus.`}
        {auPlafond.auPlafond
          ? ' Plafond atteint : jusqu’au 1er, Opale se tait et l’automate en réserve prend chaque tour.'
          : ' À son plafond, Opale se tait jusqu’au 1er et l’automate en réserve prend chaque tour ; la direction est prévenue.'}
        {' Le plafond se règle dans Les assistants, au livre des crédits.'}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        <span className="mnd-muted" style={{ fontSize: 12 }}>Au plus</span>
        <input
          type="number" min={MESSAGES_D_OPALE_PAR_HEURE_MIN} max={MESSAGES_D_OPALE_PAR_HEURE_MAX} step={1}
          className="sys-select" style={{ width: 72 }} value={frein} disabled={!estDirection}
          aria-label="Messages d’Opale par numéro et par heure" onChange={(e) => regleLeFrein(e.target.value)}
        />
        <span className="mnd-muted" style={{ fontSize: 12, maxWidth: '60ch', lineHeight: 1.5 }}>
          {`messages d’Opale par numéro et par heure, et ${MESSAGES_D_OPALE_PAR_JOUR} en vingt-quatre heures ; au-delà, l’automate en réserve prend le tour, et l’équipe est prévenue s’il ne sert pas ce numéro.`}
        </span>
      </div>
    </Card>
  );
}

export default function Parametres() {
  const [exceptions, setExceptions] = useExceptionsHoraires();
  const [blocages, setBlocages] = useBlocages();
  const [preuve, setPreuve] = usePointageConfig();
  const navigate = useNavigate();

  /* LE CODE DU JOUR NAÎT SEUL. On l'assure au premier regard porté sur cet
     écran ; le Comptoir fait de même de son côté, et la synchro les accorde. */
  const aujourdhuiIso = new Date().toISOString().slice(0, 10);
  useEffect(() => {
    if (preuve.exigerPreuve) assurerCodeDuJour(preuve, aujourdhuiIso, setPreuve);
  }, [preuve, aujourdhuiIso, setPreuve]);
  const codeAujourdhui = preuve.codeDate === aujourdhuiIso ? (preuve.codeValeur ?? '') : '';
  const [equipe] = useStaff();
  const { branch, currency } = useBranch();
  const [settings, setSettings] = useSettings();
  const [autoCfgRaw, setAutoCfgRaw] = useStore(autoConfigStore);
  const [services] = useServices();
  const [identity, setIdentity] = useHouseIdentity();
  const [segments, setSegments] = useSegments();
  const [payMethods] = usePaymentMethods();
  const [newSeg, setNewSeg] = useState('');
  const [segEditIdx, setSegEditIdx] = useState<number | null>(null);
  const [segEditVal, setSegEditVal] = useState('');
  const [newPay, setNewPay] = useState('');

  /** Écrit un champ d'identité / de rituel dans le magasin dédié (persistance immédiate). */
  const setIdent = (field: keyof HouseIdentity, val: string) =>
    setIdentity((s) => ({ ...s, [field]: val }));

  /** Acompte exigé en ligne (%) — borné 0–100, entier ; lu par Ma Couronne. */
  const setDepositPct = (raw: string) => {
    const n = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
    setSettings((s) => ({ ...s, onlineDepositPct: n }));
  };

  /** Plafond de rendez-vous par jour — entier, 0 = sans limite ; lu par la réservation. */
  const setCapacite = (champ: 'maxRdvParJourMaitre' | 'maxRdvParJourMaison', raw: string) => {
    const n = Math.max(0, parseInt(raw.replace(/[^0-9]/g, ''), 10) || 0);
    setSettings((s) => ({ ...s, [champ]: n }));
  };

  /** Les noms qu'un blocage peut viser : ceux que portent les rendez-vous —
      les maîtres du catalogue d'abord, l'équipe en complément. */
  const maitresDuCalendrier = Array.from(new Set(
    [...services.map((s) => s.master), ...equipe.map((m) => m.name)].filter(Boolean),
  )).sort() as string[];

  /** Frais de livraison à domicile (XOF) — entier ≥ 0 ; lu par Ma Couronne · Gamme. */
  const setDeliveryFee = (raw: string) => {
    const n = Math.max(0, Math.round(Number(raw) || 0));
    setSettings((s) => ({ ...s, deliveryFeeXof: n }));
  };

  /* ══ LES SEUILS DES PALIERS — 16 septembre 2026 ═════════════════════
     Ce qui fait monter une cliente d'un palier, lu sur son carnet. Entier ≥ 1 :
     un zéro ferait monter tout le monde au premier jour. Lus par la fiche,
     Ma Couronne et la Synthèse (`shared/paliers.ts`). */
  const seuilsPaliers = seuilsPropres(settings.paliers);
  const setSeuilPalier = (champ: keyof SeuilsDePalier, raw: string) => {
    const n = Math.max(1, Math.round(Number(raw) || 0));
    setSettings((s) => ({ ...s, paliers: { ...seuilsPropres(s.paliers), [champ]: n } }));
  };

  /* Acompte par prestation : la table `depositPctByService` fait foi. On la
     reconstruit une fois à partir des anciens réglages (liste + taux global)
     pour ne pas perdre le paramétrage existant à la bascule. */
  const depositMap: Record<string, number> =
    settings.depositPctByService
    ?? Object.fromEntries((settings.depositServiceIds ?? []).map((id) => [id, settings.onlineDepositPct ?? 30]));
  const depositIds = Object.keys(depositMap).filter((id) => (depositMap[id] ?? 0) > 0);

  /** Ajoute/retire une prestation de la table (au taux par défaut à l'ajout). */
  const toggleDepositService = (id: string) =>
    setSettings((s) => {
      const cur: Record<string, number> =
        s.depositPctByService
        ?? Object.fromEntries((s.depositServiceIds ?? []).map((x) => [x, s.onlineDepositPct ?? 30]));
      const next = { ...cur };
      if (id in next) delete next[id];
      else next[id] = s.onlineDepositPct ?? 30;
      return { ...s, depositPctByService: next };
    });

  /** Taux propre à une prestation (0–100). */
  const setDepositPctFor = (id: string, raw: string) =>
    setSettings((s) => {
      const cur: Record<string, number> =
        s.depositPctByService
        ?? Object.fromEntries((s.depositServiceIds ?? []).map((x) => [x, s.onlineDepositPct ?? 30]));
      const n = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
      return { ...s, depositPctByService: { ...cur, [id]: n } };
    });

  /* LES STYLES DE COURONNE SONT RETIRÉS DU SYSTÈME (13 août, décision de
     Yéman) : le calibre se COMPTE — il se déduit du nombre de locks par le
     barème des modèles, il ne se choisit plus dans une liste. La carte et
     ses gestes ont disparu ; `normalizeStyles` reste, les segments s'en
     servent. */
  const normalizeStyles = (list: string[]): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of list) {
      const t = s.trim();
      if (!t) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(t);
    }
    return out;
  };

  /* ----- Segments de clientèle — même gestion (ajout / renommage / retrait) ----- */
  const addSeg = () => {
    const t = newSeg.trim();
    if (!t) return;
    setSegments((prev) => normalizeStyles([...prev, t]));
    setNewSeg('');
  };
  const commitSegRename = (idx: number) => {
    const t = segEditVal.trim();
    /* `renameSegment` et non un simple map : le segment est recopié dans chaque
       fiche cliente. Renommer la seule liste laissait les fiches porter l'ancien
       libellé — orphelin, absent de la liste, introuvable au filtre. */
    if (t) renameSegment(segments[idx], t);
    setSegEditIdx(null);
    setSegEditVal('');
  };
  const removeSeg = async (idx: number, name: string) => {
    if (!await demande({
      quoi: 'Segment du CRM',
      titre: `Retirer le segment « ${name} » ?`,
      dit: 'Il ne sera plus proposé dans le CRM.',
      suite: 'Les fiches déjà taguées le gardent : rien ne se perd du côté des clientes.',
      accepter: 'Retirer le segment',
      refuser: 'Garder le segment',
    })) return;
    setSegments((prev) => prev.filter((_, i) => i !== idx));
    if (segEditIdx === idx) setSegEditIdx(null);
  };

  /* ----- Modes de paiement — même gestion (ajout / renommage / retrait) ----- */
  const addPay = () => {
    const t = newPay.trim();
    if (!t) return;
    paymentMethodsStore.set((prev) => normalizeStyles([...prev, t]));
    setNewPay('');
  };
  const renommePay = (idx: number, val: string) =>
    paymentMethodsStore.set((prev) => prev.map((s, i) => (i === idx ? val : s)));
  const bougePay = (idx: number, dir: -1 | 1) =>
    paymentMethodsStore.set((prev) => {
      const j = idx + dir;
      if (j < 0 || j >= prev.length) return prev;
      const n = [...prev];
      [n[idx], n[j]] = [n[j], n[idx]];
      return n;
    });
  const removePay = async (idx: number, name: string) => {
    if (!await demande({
      quoi: 'Mode de paiement',
      titre: `Retirer le mode « ${name} » ?`,
      dit: 'Il ne sera plus proposé à l’encaissement, ni aux Factures ni à l’Académie.',
      suite: 'Les écritures déjà passées par ce mode le gardent.',
      accepter: 'Retirer le mode',
      refuser: 'Garder le mode',
    })) return;
    paymentMethodsStore.set((prev) => prev.filter((_, i) => i !== idx));
  };

  const setHour = (key: string, field: keyof DayHours, val: string | boolean) =>
    setSettings((s) => ({
      ...s,
      hours: s.hours.map((d) => (d.key === key ? { ...d, [field]: val } : d)),
    }));

  /* Les liens d'automatisation vivaient en DOUBLE : `settings.automations` ici et
     `autoConfigStore` dans Marketing — mêmes champs, jamais synchronisés, si bien
     que remplir l'un laissait l'autre vide. Marketing porte les automatisations
     elles-mêmes, donc son magasin fait foi ; Paramètres écrit désormais dedans.
     `settings.automations` n'est plus que la source d'une reprise unique. */
  /* TOUT LE DOCUMENT D'ABORD · 9 octobre 2026. Ce mélange ne recomposait
     que sept champs, et chaque retouche d'un lien réécrivait le document
     avec eux seuls : l'avis sans main, la salle d'attente, les heures calmes,
     le Wi-Fi s'effaçaient en silence, et le réglage de la réponse
     automatique aurait suivi. On part donc du document entier, et seuls ces
     champs-ci prennent leur repli. */
  const autoCfg: AutoConfig = {
    ...autoCfgRaw,
    momoLink: autoCfgRaw.momoLink || settings.automations.momoLink,
    mapsLink: autoCfgRaw.mapsLink || settings.automations.mapsLink,
    reviewLink: autoCfgRaw.reviewLink || settings.automations.reviewLink,
    itineraire: autoCfgRaw.itineraire || settings.automations.itineraire,
    /* Le compte marchand MoMo — le document vivant est né avant ces champs :
       le repli sur les valeurs du document officiel les fait exister, et la
       première retouche les inscrit pour de bon. */
    momoQr: autoCfgRaw.momoQr || MOMO_QR_DEFAUT,
    momoUssd: autoCfgRaw.momoUssd || MOMO_USSD_DEFAUT,
    momoMarchand: autoCfgRaw.momoMarchand || MOMO_MARCHAND_DEFAUT,
  };
  /* VOS ÉTOILES (22 novembre 2026) : les réglages lus comme la fonction les lit. */
  const etoilesCfg = reglagesDesEtoiles(autoCfgRaw);
  const setAuto = (field: keyof AutoConfig, val: string) =>
    setAutoCfgRaw({ ...autoCfg, [field]: val });

  const openDays = useMemo(() => settings.hours.filter((d) => !d.closed).length, [settings.hours]);

  /* ══ LES TUILES, LA RECHERCHE ET LES GESTES — 29 octobre 2026 ══════════
     Maquette 5aXKK3Eu… : la tuile ouverte se lit dans l'adresse
     (`/parametres?ouvre=paiements`), pour qu'un autre écran puisse y mener
     et que le retour du navigateur la referme. */
  const estDirection = useEstDirection();
  const [params, setParams] = useSearchParams();
  const brutOuverte = params.get('ouvre');
  const ouverte: IdTuile | null = estIdTuile(brutOuverte) ? brutOuverte : null;
  const ouvre = (id: IdTuile | null) => {
    const p = new URLSearchParams(params);
    if (id) p.set('ouvre', id); else p.delete('ouvre');
    setParams(p, { replace: true });
  };
  const panneauRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ouverte) panneauRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [ouverte]);

  const [recherche, setRecherche] = useState('');
  const question = recherche.trim();
  const tuilesVues = question ? tuilesTrouvees(question) : TUILES.map((t) => t.id);
  const raresVus = question ? rarementTrouves(question) : RAREMENT.map((r) => r.id);
  /* `?ouvre=identite` (depuis les Textes) déplie « Rarement » d'arrivée. */
  const rareDemande = RAREMENT.some((r) => r.id === brutOuverte);
  const [rarementOuvert, setRarementOuvert] = useState(rareDemande);
  const rarementDeplie = rarementOuvert || (!!question && raresVus.length > 0);
  const rarementRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (rareDemande) rarementRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [rareDemande]);
  const [mot, setMot] = useState('');
  /* LE MOT NE SUFFIT PLUS — 1er décembre 2026 (audit A4) : « Réinitialiser
     toute la Maison » s'ouvrait par EFFACER tapé, sans demander qui tapait.
     La souveraine seule voit ce qui efface ; la base, elle, refuse déjà à
     l'équipe l'effacement des clientes, de l'argent et de l'agenda (0264). */
  const souveraineIci = useMaTeteAuxParametres()?.role === 'souverain';
  const deverrouille = ceQuiEffaceSOuvre(souveraineIci ? 'souverain' : undefined, verrouOuvert(mot));
  const [sensiblesOuvert, setSensiblesOuvert] = useState(false);

  /* Le WhatsApp : la carte et le geste « pause » écrivent par le même chemin. */
  const reglageWa = reglageDeLAutomate(autoCfgRaw.automateWa);
  const ecrisLAutomate = (r: ReglageDeLAutomate) => setAutoCfgRaw({ ...autoCfg, automateWa: r });
  const [reception] = useReception();
  const modeAssistant = reglageDeLaReception(reception).mode;

  /* Les places limitées (4 novembre 2026) : la tuile lit l'offre du magasin des offres. */
  const [offresDeLaMaison] = useOffers();
  const resumes: Record<IdTuile, { dit: string; etat: Etat }> = {
    heures: { dit: resumeDesHeures(settings.hours), etat: etatDesHeures(settings.hours) },
    whatsapp: { dit: resumeWhatsApp(reglageWa.mode, modeAssistant, reglageWa.horizonJours), etat: etatWhatsApp(reglageWa.mode) },
    paiements: {
      dit: resumePaiements(payMethods.length, !!settings.mndPay?.actif, !!settings.relances?.actives),
      etat: etatPaiements(!!settings.mndPay?.actif, !!settings.relances?.actives),
    },
    envoyer: resumeEnvois(autoCfg),
    reservation: {
      dit: resumeReservation(settings.onlineDepositPct ?? 0, depositIds.length, settings.maxRdvParJourMaitre ?? 0, settings.maxRdvParJourMaison ?? 0),
      etat: { ton: 'neutre', dit: 'réglée' },
    },
    pointage: resumePointage(!!preuve.exigerPreuve, preuve.rayonM),
    diagnostic: resumeDiagnostic((autoCfgRaw as { diagnosticPhoto?: unknown }).diagnosticPhoto === true),
    notifications: { dit: resumeNotifications(settings.toggles), etat: { ton: 'ok', dit: 'reliées' } },
    dictee: resumeDictee(motsPropres([...MOTS_DE_LA_MAISON, ...(settings.dictee?.mots ?? [])]).length, nomDuMode(settings.dictee?.modeParDefaut ?? 'note'), !!settings.dictee?.bureau),
    places: resumePlaces(reglageDesPlaces(offresDeLaMaison)),
  };
  const nomDe = (id: IdTuile) => TUILES.find((t) => t.id === id)?.nom ?? id;

  /* ── LES GESTES RAPIDES ── */
  const [formulaire, setFormulaire] = useState<'fermer' | 'bloquer' | null>(null);
  const demain = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const [ferme, setFerme] = useState<{ date: string; staffId: string; note: string; ouvert: boolean; open: string; close: string }>({ date: demain, staffId: '', note: '', ouvert: false, open: '', close: '' });
  /* LE FORMULAIRE SE MONTRE OÙ L'ON A CLIQUÉ — 6 novembre 2026. « Les journées
     exceptionnelles ne s'ouvrent pas dans les paramètres » (Yéman) : le formulaire
     s'ouvrait en haut du panneau, 800 pixels au-dessus du bouton, hors de la vue.
     Il vit maintenant dans sa carte, sous son bouton, et l'écran le montre. */
  const formulaireRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!formulaire) return;
    const t = window.setTimeout(() => {
      formulaireRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      formulaireRef.current?.querySelector<HTMLElement>('input, select, button')?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(t);
  }, [formulaire]);
  const [bloque, setBloque] = useState<{ date: string; master: string; debut: string; fin: string; motif: string }>({ date: demain, master: '', debut: '12h00', fin: '14h00', motif: '' });
  const dateLisible = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const geste = (g: 'fermer' | 'bloquer') => { setFormulaire(g); ouvre('heures'); };
  const fermeLeJour = () => {
    if (!ferme.date) { toast('Choisissez le jour.'); return; }
    if (ferme.ouvert && !ferme.open.trim() && !ferme.close.trim()) { toast('Écrivez au moins une heure : celle d’ouverture ou celle de fermeture.'); return; }
    setExceptions([...exceptions, {
      id: `hx-${uid()}`, date: ferme.date,
      ...(ferme.ouvert ? { open: ferme.open.trim(), close: ferme.close.trim(), closed: false } : { open: '', close: '', closed: true }),
      ...(ferme.staffId ? { staffId: ferme.staffId } : {}), ...(ferme.note.trim() ? { note: ferme.note.trim() } : {}),
    }]);
    const heures = ferme.ouvert ? `, de ${ferme.open.trim() || 'l’heure habituelle'} à ${ferme.close.trim() || 'l’heure habituelle'}` : '';
    toast(ferme.staffId
      ? `Journée posée le ${dateLisible(ferme.date)}${heures} pour ${equipe.find((m) => m.id === ferme.staffId)?.name ?? 'cette personne'}.`
      : ferme.ouvert
        ? `Journée exceptionnelle le ${dateLisible(ferme.date)}${heures} : la réservation suit ces heures-là.`
        : `La Maison est fermée le ${dateLisible(ferme.date)} : la réservation en ligne ne propose plus ce jour.`);
    setFormulaire(null);
    setFerme({ date: demain, staffId: '', note: '', ouvert: false, open: '', close: '' });
  };
  const bloqueLeCreneau = () => {
    if (!bloque.date) { toast('Choisissez le jour du créneau.'); return; }
    setBlocages([...blocages, {
      id: `blk-${uid()}`, branchId: branch?.id ?? '', date: bloque.date,
      ...(bloque.master ? { master: bloque.master } : {}),
      ...(bloque.debut.trim() || bloque.fin.trim() ? { debut: bloque.debut.trim() || undefined, fin: bloque.fin.trim() || undefined } : {}),
      ...(bloque.motif.trim() ? { motif: bloque.motif.trim() } : {}),
    }]);
    toast(`Créneau bloqué le ${dateLisible(bloque.date)}${bloque.debut && bloque.fin ? `, de ${bloque.debut} à ${bloque.fin}` : ', toute la journée'}.`);
    setFormulaire(null);
    setBloque({ date: demain, master: '', debut: '12h00', fin: '14h00', motif: '' });
  };

  /* La pause se souvient, sur ce poste, de ce que l'automate faisait avant :
     « Rallumer » le remet là, et à défaut en essai, le plus prudent. */
  const CLE_AVANT_PAUSE = 'trone-pause-whatsapp-avant';
  const pauseWhatsApp = () => {
    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }
    if (reglageWa.mode === 'eteint') {
      let avant: ModeDeLAutomate = 'essai';
      try { const v = localStorage.getItem(CLE_AVANT_PAUSE); if (v === 'ouvert' || v === 'essai') avant = v; } catch { /* sans mémoire */ }
      ecrisLAutomate({ ...reglageWa, mode: avant });
      toast(avant === 'ouvert' ? 'WhatsApp répond de nouveau à toutes les clientes.' : 'WhatsApp répond de nouveau, en essai.');
    } else {
      try { localStorage.setItem(CLE_AVANT_PAUSE, reglageWa.mode); } catch { /* sans mémoire */ }
      ecrisLAutomate({ ...reglageWa, mode: 'eteint' });
      toast('WhatsApp est en pause : l’automate ne répond plus seul, l’équipe répond à tout.');
    }
  };

  /* « Tout vérifier » : une question à chaque fonction, sans rien déclencher
     (les mêmes que `scripts/sonde-les-fonctions.mjs`). */
  type Verif = { nom: string; ok: boolean; dit: string };
  const [verifs, setVerifs] = useState<Verif[] | null>(null);
  const toutVerifier = async () => {
    if (!supabase) { setVerifs([{ nom: 'La Maison', ok: false, dit: 'pas de connexion au serveur.' }]); return; }
    setVerifs([]);
    const sonde = async (fonction: string): Promise<Record<string, unknown> | null> => {
      const { data, error } = await supabase!.functions.invoke(fonction, { method: 'GET' });
      if (!error) return (data ?? {}) as Record<string, unknown>;
      /* Une fonction qui refuse le GET répond quand même : elle existe. */
      const rep = (error as { context?: Response }).context;
      if (rep && typeof rep.status === 'number' && rep.status !== 404) {
        try { return (await rep.clone().json()) as Record<string, unknown>; } catch { return {}; }
      }
      return null;
    };
    const version = (c: Record<string, unknown>) => (typeof c.version === 'string' ? ` (${c.version.split(' ')[0]})` : '');
    const liste: [string, string, (c: Record<string, unknown>) => string][] = [
      ['L’automate WhatsApp', 'whatsapp-automate', (c) => `répond${version(c)}.`],
      ['L’assistant qui répond', 'reception-wa', (c) => `répond${version(c)}, clé de Claude ${c.claude === 'oui' ? 'posée' : 'absente'}.`],
      ['FedaPay', 'mnd-pay', (c) => `répond${version(c)}, clé FedaPay ${(c.secrets as { fedapay?: boolean } | undefined)?.fedapay ? 'posée' : 'pas posée'}.`],
      ['Les relances', 'relances-factures', (c) => `répond${version(c)}.`],
      ['Le diagnostic photo', 'diagnostic-locks', (c) => `répond${version(c)}.`],
    ];
    const resultats = await Promise.all(liste.map(async ([nom, fonction, dit]) => {
      try {
        const c = await sonde(fonction);
        return c ? { nom, ok: true, dit: dit(c) } : { nom, ok: false, dit: 'ne répond pas : la fonction n’est pas déployée.' };
      } catch {
        return { nom, ok: false, dit: 'ne répond pas.' };
      }
    }));
    setVerifs(resultats);
  };
  const sauvegarder = () => {
    const { fileName } = downloadBackup();
    toast(`Sauvegarde téléchargée, ${fileName}. Rangez-la en lieu sûr (Drive, clé USB…).`);
  };

  /* Ce qui ne se règle pas ici : la recherche dit où aller plutôt que « rien ». */
  const AILLEURS: { mots: string; ou: string; vers: string }[] = [
    { mots: 'wifi wi-fi reseau mot de passe', ou: 'QR de la Maison', vers: '/qr-codes' },
    { mots: 'texte textes reglement fiche poste contrat', ou: 'Les textes de la Maison', vers: '/textes' },
    { mots: 'acces role roles droits personnel compte', ou: 'Accès & rôles', vers: '/acces' },
    { mots: 'rappel rappels veille anniversaire marketing', ou: 'Marketing › Automatisations', vers: '/marketing' },
    { mots: 'devise branche branches monnaie', ou: 'Branches', vers: '/branches' },
  ];
  const ailleurs = question
    ? AILLEURS.filter((a) => sansAccent(question).split(/\s+/).some((t) => t.length > 2 && sansAccent(a.mots).includes(t)))
    : [];

  return (
    <div className="mnd-rise">
      {/* LE BOUTON « ENREGISTRER » EST SUPPRIMÉ (13 août, décision de Yéman) :
          il ne sauvait rien — chaque réglage s'écrit à la frappe dans son
          magasin synchronisé. Un bouton qui ne commande rien ment ; la vérité
          se dit une fois, dans le sous-titre. */}
      <PageHead
        eyebrow="Système · La Maison"
        title="Paramètres."
        sub={`${branch.name} · tout s'enregistre à la frappe.`}
      />

      <div className="prm-cherche">
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11 11 L15 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        <input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && tuilesVues.length === 1) ouvre(tuilesVues[0]);
            if (e.key === 'Escape') setRecherche('');
          }}
          placeholder="Chercher un réglage : heures, acompte, WhatsApp, relances…"
          aria-label="Chercher un réglage"
          autoComplete="off"
        />
      </div>
      {question && (
        <p className="prm-trouve" aria-live="polite">
          {tuilesVues.length + raresVus.length === 0 && ailleurs.length === 0
            ? `Rien pour « ${question} ». Essayez un autre mot : heures, acompte, momo, pointage.`
            : `${tuilesVues.length} tuile${tuilesVues.length > 1 ? 's' : ''}${raresVus.length ? `, ${raresVus.length} réglage${raresVus.length > 1 ? 's' : ''} dans « Rarement »` : ''}.`}
          {ailleurs.map((a) => (
            <span key={a.vers}> Ce réglage-là vit ailleurs : <Link to={a.vers}>{a.ou}</Link>.</span>
          ))}
        </p>
      )}

      {/* ── LES GESTES RAPIDES ─────────────────────────────────────────
          Ceux qu'on fait sans vouloir chercher la bonne carte. */}
      <div className="prm-gestes" role="group" aria-label="Gestes rapides">
        <button type="button" className="prm-geste" onClick={() => geste('fermer')}>Fermer la Maison un jour</button>
        <button type="button" className="prm-geste" onClick={() => geste('bloquer')}>Bloquer un créneau</button>
        <button
          type="button"
          className={`prm-geste${reglageWa.mode === 'eteint' ? ' is-pause' : ''}`}
          onClick={pauseWhatsApp}
          disabled={!estDirection}
          title={estDirection ? undefined : 'Réservé à la direction'}
        >
          {reglageWa.mode === 'eteint' ? 'Rallumer WhatsApp' : 'Mettre WhatsApp en pause'}
        </button>
        <button type="button" className="prm-geste" onClick={() => void toutVerifier()}>Tout vérifier</button>
        <button type="button" className="prm-geste" onClick={sauvegarder}>Sauvegarder la Maison</button>
      </div>
      {verifs && (
        <div className="prm-verifs" aria-live="polite">
          <div className="prm-verifs__tete">
            <span>Tout vérifier</span>
            <button type="button" className="tre-link-btn" onClick={() => setVerifs(null)}>Fermer</button>
          </div>
          {verifs.length === 0
            ? <div className="prm-verif">Je demande à chaque fonction…</div>
            : verifs.map((v) => (
              <div key={v.nom} className={`prm-verif${v.ok ? '' : ' is-ko'}`}>
                <b>{v.nom}</b> {v.dit}
              </div>
            ))}
        </div>
      )}

      {/* ── LES HUIT TUILES ── */}
      <div className="prm-tuiles">
        {TUILES.filter((t) => tuilesVues.includes(t.id)).map((t) => {
          const r = resumes[t.id];
          return (
            <button
              type="button"
              key={t.id}
              className={`prm-tuile${ouverte === t.id ? ' is-ouverte' : ''}`}
              aria-expanded={ouverte === t.id}
              aria-controls="prm-panneau"
              onClick={() => { setFormulaire(null); ouvre(ouverte === t.id ? null : t.id); }}
            >
              <span className="prm-tuile__nom">{t.nom}</span>
              <span className="prm-tuile__resume">{r.dit}</span>
              <span className={`prm-etat prm-etat--${r.etat.ton}`}>{r.etat.dit}</span>
            </button>
          );
        })}
      </div>

      {/* ── LE PANNEAU OUVERT ─────────────────────────────────────────
          Un seul à la fois ; sa tête reste collée en haut tant qu'on règle. */}
      {ouverte && (
        <section id="prm-panneau" ref={panneauRef} className="prm-panneau" aria-label={nomDe(ouverte)}>
          <div className="prm-panneau__tete">
            <span className="prm-panneau__nom">{nomDe(ouverte)}</span>
            <button type="button" className="tre-link-btn" onClick={() => { setFormulaire(null); ouvre(null); }}>Fermer</button>
          </div>

          {ouverte === 'heures' && (
            <>
              {/* ── LES HEURES DU SALON ─────────────────────────────────────
                  UNE SEULE CARTE, UNE SEULE DONNÉE. Il en existait deux : celle-ci,
                  qui commande les créneaux réservables (`openingForIso`), et une autre
                  branchée sur un second document jamais lu par la réservation. « Mon
                  mois » lisait la seconde, restée à ses valeurs de départ, et
                  annonçait 9 h quand la Maison ouvrait à 8 h. */}
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 4 }}>
                  <div>
                    <div className="sys-section__title">Les heures du salon</div>
                    <div className="sys-section__cap">
                      Le salon n’accepte des rendez-vous que pendant ces plages. Elles décident aussi de
                      l’amplitude du Calendrier, de l’heure à laquelle on est « à l’heure » au pointage,
                      et de ce qui compte comme heure au-delà.
                    </div>
                  </div>
                  <span className="sys-badge-count">{openDays} / 7 jours</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                  {settings.hours.map((d) => (
                    <div key={d.key} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ width: 92, fontFamily: 'var(--font-sans)', fontSize: 13 }}>{JOUR_LABEL[d.key] ?? d.key}</span>
                      <button
                        className={`tre-chip ${d.closed ? '' : 'is-on'}`}
                        onClick={() => setHour(d.key, 'closed', !d.closed)}
                        style={{ fontSize: 11.5, minWidth: 78 }}
                      >
                        {d.closed ? 'Fermé' : 'Ouvert'}
                      </button>
                      {!d.closed && (
                        <>
                          <Input value={d.open} onChange={(e) => setHour(d.key, 'open', e.target.value)} placeholder="hh h mm" style={{ width: 92, textAlign: 'center' }} />
                          <span className="mnd-muted" style={{ fontSize: 12 }}>→</span>
                          <Input value={d.close} onChange={(e) => setHour(d.key, 'close', e.target.value)} placeholder="hh h mm" style={{ width: 92, textAlign: 'center' }} />
                        </>
                      )}
                      {d.closed && <span className="mnd-muted" style={{ fontSize: 12 }}>Fermé ce jour</span>}
                    </div>
                  ))}
                </div>

                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.55 }}>
                  Écris l’heure comme « 08h00 ». Le Calendrier couvre la plus large amplitude de la
                  semaine : un seul jour ouvert à 8 h suffit à faire commencer la grille à 8 h.
                </div>
              </Card>

              {/* ── LA SAISON DES FÊTES (29 novembre 2026) : les lundis de
                  décembre ouverts et la fermeture de janvier, posés chaque année
                  dans les journées exceptionnelles juste en dessous. */}
              <SaisonDesFetesCarte />

              {/* ── LES JOURNÉES EXCEPTIONNELLES ────────────────────────────
                  Un inventaire, une fermeture, une personne à qui l'on a demandé de
                  venir plus tard. Sans elles, le pointage jugeait en retard quelqu'un
                  qui faisait exactement ce qu'on lui avait demandé. */}
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div className="sys-section__title">Journées exceptionnelles</div>
                <div className="sys-section__cap">
                  Un inventaire, une fermeture, une arrivée décalée pour une personne. Ce jour-là,
                  l’horaire ci-dessous remplace celui de la semaine, et le pointage juge sur lui.
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  {exceptions.length === 0 && (
                    <div className="mnd-muted" style={{ fontSize: 12.5 }}>
                      Aucune. La semaine type s’applique tous les jours.
                    </div>
                  )}
                  {[...exceptions].sort((a, b) => (a.date < b.date ? 1 : -1)).map((ex) => {
                    const maj = (patch: Partial<HoraireException>) =>
                      setExceptions(exceptions.map((x) => (x.id === ex.id ? { ...x, ...patch } : x)));
                    return (
                      <div key={ex.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', border: '1px solid var(--hairline)', borderRadius: 4, padding: '10px 12px' }}>
                        <ChampDeDate compact sens="avant" value={ex.date} onChange={(iso) => maj({ date: iso })} style={{ width: 150 }} />
                        <Select
                          value={ex.staffId ?? ''}
                          onChange={(e) => maj({ staffId: e.target.value || undefined })}
                          style={{ width: 190 }}
                        >
                          <option value="">Toute la Maison</option>
                          {equipe.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </Select>
                        <button
                          className={`tre-chip ${ex.closed ? '' : 'is-on'}`}
                          onClick={() => maj({ closed: !ex.closed })}
                          style={{ fontSize: 11.5, minWidth: 78 }}
                        >
                          {ex.closed ? 'Fermé' : 'Ouvert'}
                        </button>
                        {!ex.closed && (
                          <>
                            <Input value={ex.open ?? ''} onChange={(e) => maj({ open: e.target.value })} placeholder="hh h mm" style={{ width: 86, textAlign: 'center' }} />
                            <span className="mnd-muted" style={{ fontSize: 12 }}>→</span>
                            <Input value={ex.close ?? ''} onChange={(e) => maj({ close: e.target.value })} placeholder="hh h mm" style={{ width: 86, textAlign: 'center' }} />
                          </>
                        )}
                        <Input value={ex.note ?? ''} onChange={(e) => maj({ note: e.target.value })} placeholder="Inventaire" style={{ flex: 1, minWidth: 130 }} />
                        <button
                          className="tre-link-btn tre-link-btn--danger"
                          onClick={() => setExceptions(exceptions.filter((x) => x.id !== ex.id))}
                          aria-label="Retirer cette journée"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>

                {formulaire !== 'fermer' && (
                  <div style={{ marginTop: 12 }}>
                    <button className="tre-link-btn" onClick={() => setFormulaire('fermer')}>
                      + Journée exceptionnelle
                    </button>
                  </div>
                )}
              {formulaire === 'fermer' && (
                <div ref={formulaireRef}><Card className="sys-section prm-formulaire" style={{ marginTop: 12 }}>
                  <div className="sys-section__title">{ferme.ouvert ? 'Une journée aux heures exceptionnelles' : 'Fermer la Maison un jour'}</div>
                  <div className="sys-section__cap">{ferme.ouvert
                    ? 'Un inventaire, une arrivée décalée : ce jour-là, ces heures remplacent celles de la semaine. Une heure laissée vide garde celle de la semaine.'
                    : 'Un jour férié, un inventaire, une fermeture. Ce jour-là, la réservation en ligne ne propose plus rien ; une personne seule garde son horaire.'}</div>
                  <div className="prm-formulaire__ligne">
                    <ChampDeDate compact value={ferme.date} onChange={(iso) => setFerme({ ...ferme, date: iso })} style={{ width: 170 }} />
                    <Select value={ferme.staffId} onChange={(e) => setFerme({ ...ferme, staffId: e.target.value })} style={{ width: 200 }} aria-label="Pour qui">
                      <option value="">Toute la Maison</option>
                      {equipe.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </Select>
                    <button type="button" className={`tre-chip ${ferme.ouvert ? 'is-on' : ''}`} onClick={() => setFerme({ ...ferme, ouvert: !ferme.ouvert })} style={{ fontSize: 11.5, minWidth: 78 }} aria-label="Fermé ou ouvert ce jour">
                      {ferme.ouvert ? 'Ouvert' : 'Fermé'}
                    </button>
                    {ferme.ouvert && (
                      <>
                        <Input value={ferme.open} onChange={(e) => setFerme({ ...ferme, open: e.target.value })} placeholder="hh h mm" style={{ width: 86, textAlign: 'center' }} aria-label="Ouverture" />
                        <span className="mnd-muted" style={{ fontSize: 12 }}>→</span>
                        <Input value={ferme.close} onChange={(e) => setFerme({ ...ferme, close: e.target.value })} placeholder="hh h mm" style={{ width: 86, textAlign: 'center' }} aria-label="Fermeture" />
                      </>
                    )}
                    <Input value={ferme.note} onChange={(e) => setFerme({ ...ferme, note: e.target.value })} placeholder="Note lue par les clientes, par exemple : inventaire" style={{ flex: 1, minWidth: 200 }} aria-label="Note" />
                  </div>
                  <div className="prm-formulaire__gestes">
                    <Button variant="copper" onClick={fermeLeJour}>{ferme.ouvert ? 'Poser cette journée' : 'Fermer ce jour'}</Button>
                    <Button variant="ghost" onClick={() => setFormulaire(null)}>Annuler</Button>
                  </div>
                </Card></div>
              )}

                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.55 }}>
                  Une heure laissée vide garde celle de la semaine : décaler la seule ouverture est donc
                  possible sans retoucher la fermeture. Une exception nominative l’emporte sur celle de la
                  Maison, le plus précis gagne. Une exception de la Maison ferme aussi la réservation
                  en ligne ce jour-là : sa note peut être lue par les clientes, écris-la pour elles.
                </div>
              </Card>

              {/* ── LES CRÉNEAUX BLOQUÉS ── un mur posé à la main dans la réservation. */}
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div className="sys-section__title">Créneaux bloqués</div>
                <div className="sys-section__cap">
                  Une pause de midi, un maître pris ailleurs : la plage disparaît de la réservation,
                  comme si un rendez-vous l’occupait. Pour fermer une date entière à toute la Maison,
                  préfère la journée exceptionnelle ci-dessus, une seule vérité par question.
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  {blocages.length === 0 && (
                    <div className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun créneau bloqué.</div>
                  )}
                  {[...blocages].sort((a, b) => (a.date < b.date ? 1 : -1)).map((bl) => {
                    const maj = (patch: Partial<Blocage>) =>
                      setBlocages(blocages.map((x) => (x.id === bl.id ? { ...x, ...patch } : x)));
                    const journee = !bl.debut && !bl.fin;
                    return (
                      <div key={bl.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', border: '1px solid var(--hairline)', borderRadius: 4, padding: '10px 12px' }}>
                        <ChampDeDate compact sens="avant" value={bl.date} onChange={(iso) => maj({ date: iso })} style={{ width: 150 }} />
                        <Select
                          value={bl.master ?? ''}
                          onChange={(e) => maj({ master: e.target.value || undefined })}
                          style={{ width: 190 }}
                        >
                          <option value="">Toute la Maison</option>
                          {maitresDuCalendrier.map((nom) => (
                            <option key={nom} value={nom}>{nom}</option>
                          ))}
                        </Select>
                        <button
                          className={`tre-chip ${journee ? 'is-on' : ''}`}
                          onClick={() => maj(journee ? { debut: '12h00', fin: '14h00' } : { debut: undefined, fin: undefined })}
                          style={{ fontSize: 11.5, minWidth: 106 }}
                        >
                          {journee ? 'Journée entière' : 'Une plage'}
                        </button>
                        {!journee && (
                          <>
                            <Input value={bl.debut ?? ''} onChange={(e) => maj({ debut: e.target.value })} placeholder="hh h mm" style={{ width: 86, textAlign: 'center' }} />
                            <span className="mnd-muted" style={{ fontSize: 12 }}>→</span>
                            <Input value={bl.fin ?? ''} onChange={(e) => maj({ fin: e.target.value })} placeholder="hh h mm" style={{ width: 86, textAlign: 'center' }} />
                          </>
                        )}
                        <Input value={bl.motif ?? ''} onChange={(e) => maj({ motif: e.target.value })} style={{ flex: 1, minWidth: 130 }} />
                        <button
                          className="tre-link-btn tre-link-btn--danger"
                          onClick={() => setBlocages(blocages.filter((x) => x.id !== bl.id))}
                          aria-label="Retirer ce créneau"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>

                {formulaire !== 'bloquer' && (
                  <div style={{ marginTop: 12 }}>
                    <button className="tre-link-btn" onClick={() => setFormulaire('bloquer')}>
                      + Bloquer un créneau
                    </button>
                  </div>
                )}
              {formulaire === 'bloquer' && (
                <div ref={formulaireRef}><Card className="sys-section prm-formulaire" style={{ marginTop: 12 }}>
                  <div className="sys-section__title">Bloquer un créneau</div>
                  <div className="sys-section__cap">Une pause de midi, un maître pris ailleurs : la plage disparaît de la réservation en ligne et de l’automate. Laissez les heures vides pour toute la journée.</div>
                  <div className="prm-formulaire__ligne">
                    <ChampDeDate compact value={bloque.date} onChange={(iso) => setBloque({ ...bloque, date: iso })} style={{ width: 170 }} />
                    <Select value={bloque.master} onChange={(e) => setBloque({ ...bloque, master: e.target.value })} style={{ width: 200 }} aria-label="Pour qui">
                      <option value="">Toute la Maison</option>
                      {maitresDuCalendrier.map((nom) => <option key={nom} value={nom}>{nom}</option>)}
                    </Select>
                    <Input value={bloque.debut} onChange={(e) => setBloque({ ...bloque, debut: e.target.value })} placeholder="hh h mm" style={{ width: 92, textAlign: 'center' }} aria-label="De" />
                    <span className="mnd-muted" style={{ fontSize: 12 }}>→</span>
                    <Input value={bloque.fin} onChange={(e) => setBloque({ ...bloque, fin: e.target.value })} placeholder="hh h mm" style={{ width: 92, textAlign: 'center' }} aria-label="À" />
                    <Input value={bloque.motif} onChange={(e) => setBloque({ ...bloque, motif: e.target.value })} placeholder="Motif lu par les clientes" style={{ flex: 1, minWidth: 180 }} aria-label="Motif" />
                  </div>
                  <div className="prm-formulaire__gestes">
                    <Button variant="copper" onClick={bloqueLeCreneau}>Bloquer ce créneau</Button>
                    <Button variant="ghost" onClick={() => setFormulaire(null)}>Annuler</Button>
                  </div>
                </Card></div>
              )}

                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.55 }}>
                  Le motif peut être lu par les clientes, écris ce qui peut se dire à une cliente,
                  jamais les affaires de la maison. Une absence de plusieurs jours se pose jour par
                  jour : on voit ce qu’on bloque.
                </div>
              </Card>
              {/* LES HEURES DE LA CLÔTURE DE GRENAT (4 novembre 2026) : 15 h et 19 h par défaut, la direction seule. */}
              <CarteClotureDeGrenat />
            </>
          )}

          {ouverte === 'whatsapp' && (
            <>
              {/* ══ QUI RÉPOND · 4 novembre 2026 : Opale, ou l'automate en réserve ══ */}
              <QuiRepondSurWhatsApp />
              {/* ══ LA MAISON RÉPOND SUR WHATSAPP · 9 octobre 2026 ═══════════ */}
              <LaMaisonRepondSurWhatsApp
                brut={autoCfgRaw.automateWa}
                ecris={ecrisLAutomate}
              />
              <LAssistantRepondEnPhrases />
            </>
          )}

          {ouverte === 'paiements' && (
            <>
              {/* ---------- Encaissement · modes de paiement ---------- */}
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 4 }}>
                  <div>
                    <div className="sys-section__title">Les modes de paiement</div>
                    <div className="sys-section__cap">
                      Les moyens de règlement proposés PARTOUT où l’argent se dit : encaissement,
                      Caisse, Factures, Académie, avoirs, prêts, paie du personnel et prestataires.
                      Écris directement dans la ligne : chaque lettre s’enregistre ; ▲▼ règlent l’ordre
                      des boutons à la Caisse. Les pièces déjà encaissées gardent leur libellé.
                    </div>
                  </div>
                  <span className="sys-badge-count">{payMethods.length} mode{payMethods.length > 1 ? 's' : ''}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {payMethods.map((s, i) => (
                    <LigneListe
                      key={i}
                      nom={s}
                      existe={(c) => payMethods.some((x, k) => k !== i && x.trim().toLowerCase() === c.toLowerCase())}
                      premier={i === 0}
                      dernier={i === payMethods.length - 1}
                      renomme={(v) => renommePay(i, v)}
                      bouge={(d) => bougePay(i, d)}
                      retire={() => removePay(i, s)}
                      aria={`Nom du mode de paiement ${i + 1}`}
                    />
                  ))}
                  {payMethods.length === 0 && (
                    <div className="sys-row" style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', color: 'var(--ink-soft)' }}>
                      Aucun mode de paiement, ajoutez le premier ci-dessous.
                    </div>
                  )}
                </div>

                <div className="sys-additem" style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                  <Input
                    value={newPay}
                    onChange={(e) => setNewPay(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') addPay(); }}
                    placeholder="Nouveau mode"
                    style={{ flex: 1 }}
                  />
                  <Button variant="copper" onClick={addPay} disabled={!newPay.trim()}>Ajouter</Button>
                </div>

                {/* Exceptionnel, d'où une bascule : on l'ouvre le temps d'une facture,
                    on la referme après. Fermée, la Caisse n'encaisse qu'en {currency}. */}
                <div className="sys-row" style={{ marginTop: 14 }}>
                  <div>
                    <div className="sys-row__label">Paiement en devise étrangère</div>
                    <div className="sys-row__sub">
                      Ouvre à la Caisse le règlement dans une autre devise que le {currency}, la cliente
                      paie en euros, en dollars… La facture reste en {currency} ; la devise reçue et son
                      taux sont consignés. À refermer une fois la facture réglée.
                    </div>
                  </div>
                  <Toggle on={!!settings.fxEnabled} onToggle={() => setSettings((s) => ({ ...s, fxEnabled: !s.fxEnabled }))} />
                </div>
              </Card>

              {/* LES FRAIS DES MOYENS DE PAIEMENT — 22 novembre 2026 : tous les taux, ici seulement. */}
              <CarteDesFrais />
              {/* MND PAY — 16 octobre 2026 : la caisse qui demande le paiement. */}
              <CarteMndPay />
              {/* LES RELANCES DES FACTURES (18 octobre 2026) : leur interrupteur et le rattrapage. */}
              <CarteRelances />
            </>
          )}

          {ouverte === 'envoyer' && (
            /* LES INFORMATIONS QUE LES MESSAGES AUTOMATIQUES GLISSENT. Elles se
               règlent ICI seulement depuis le 29 octobre 2026 : Marketing ›
               Automatisations les montre et renvoie ici (un réglage, un seul
               endroit). Le « lien de paiement Mobile Money » n'est plus
               demandé : écrit, jamais lu ; le QR et le code USSD font ce travail. */
            <Card className="sys-section" style={{ marginTop: 18 }}>
              <div className="sys-section__title">Ce qu’on envoie aux clientes</div>
              <div className="sys-section__cap" style={{ maxWidth: 640 }}>
                Le chemin et les liens que le Trône glisse tels quels dans la confirmation du rendez-vous,
                les rappels et les demandes d’avis, sur WhatsApp et par SMS.
              </div>
              <div className="tr-grid tr-grid--2" style={{ marginTop: 8 }}>
                <label className="mnd-field" style={{ gridColumn: '1 / -1' }}>
                  <span className="mnd-field__label">Itinéraire · texte libre</span>
                  <Textarea rows={5} value={autoCfg.itineraire} onChange={(e) => setAuto('itineraire', e.target.value)} />
                </label>
                <label className="mnd-field">
                  <span className="mnd-field__label">Lien Google Maps (itinéraire)</span>
                  <Input value={autoCfg.mapsLink} onChange={(e) => setAuto('mapsLink', e.target.value)} />
                </label>
                <label className="mnd-field">
                  <span className="mnd-field__label">Lien Google Avis</span>
                  <Input value={autoCfg.reviewLink} onChange={(e) => setAuto('reviewLink', e.target.value)} />
                </label>
                {/* VOS ÉTOILES (22 novembre 2026) : le bon moment de la demande, et son unique rappel. */}
                <label className="mnd-field">
                  <span className="mnd-field__label">Vos étoiles · quand part la demande</span>
                  <Select
                    value={etoilesCfg.moment === 'aussitot' ? 'aussitot' : etoilesCfg.moment === 'lendemain' ? `l${etoilesCfg.heure}` : String(etoilesCfg.heure)}
                    onChange={(e) => setAutoCfgRaw({ ...autoCfg, etoiles: e.target.value === 'aussitot' ? { ...etoilesCfg, moment: 'aussitot' } : e.target.value.startsWith('l') ? { ...etoilesCfg, moment: 'lendemain', heure: Number(e.target.value.slice(1)) } : { ...etoilesCfg, moment: 'soir', heure: Number(e.target.value) } })}
                  >
                    {/* LE LENDEMAIN, PAR DÉFAUT (3 décembre 2026, audit B11) : la fin de séance ne porte plus trois messages. */}
                    {HEURES_DES_ETOILES.map((h) => <option key={`l${h}`} value={`l${h}`}>Le lendemain à {heureDite(h)}</option>)}
                    {HEURES_DES_ETOILES.map((h) => <option key={h} value={String(h)}>Le soir même à {heureDite(h)}</option>)}
                    <option value="aussitot">Dès que sa facture est réglée</option>
                  </Select>
                </label>
                <label className="mnd-field">
                  <span className="mnd-field__label">Vos étoiles · le rappel</span>
                  <Select value={etoilesCfg.rappel ? 'oui' : 'non'} onChange={(e) => setAutoCfgRaw({ ...autoCfg, etoiles: { ...etoilesCfg, rappel: e.target.value === 'oui' } })}>
                    <option value="oui">Un seul, le lendemain, si elle n’a pas touché son bouton</option>
                    <option value="non">Aucun rappel</option>
                  </Select>
                </label>
                {/* L'AVIS SANS MAIN (19 août 2026) : son interrupteur a quitté cet
                    écran le 27 octobre 2026 (restes du lot 3 de l'Assistant Maison).
                    Les voix qui écrivent seules s'allument à UN endroit : Assistant
                    Maison › Ce que ça rapporte › « Qui écrit seul », qui écrit la
                    même clé (`mnd_auto_config.avisAuto`). Ici, l'état seul se lit. */}
                <div style={{ gridColumn: '1 / -1', fontSize: 12, lineHeight: 1.5 }} className="mnd-muted">
                  Demande d’avis sans main : <b>{autoCfgRaw.avisAuto === true ? 'allumée' : 'éteinte'}</b>.
                  {' '}Elle s’allume et s’éteint dans <Link to="/gerard?vue=rapporte">Assistant Maison › Ce que ça rapporte › Qui écrit seul</Link>.
                </div>
              </div>

              {/* ── LE QR MARCHAND MoMo ──────────────────────────────────
                  Le « lien de paiement » de la Maison n'est pas un lien : c'est le
                  QR du compte marchand MTN, décodé du document officiel
                  (« Scannez et payez ») puis REDESSINÉ par le moteur QR de la
                  maison — même donnée, même lecture au scan, mais net à toutes les
                  tailles et jamais dépendant d'une capture d'écran. */}
              <div style={{ borderTop: '1px solid var(--hairline)', marginTop: 16, paddingTop: 14 }}>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>
                  Paiement Mobile Money · le QR de la Maison
                </div>
                <div className="mnd-muted" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.5, maxWidth: 640 }}>
                  Le code du compte marchand MTN MoMo, redessiné par la maison, la même donnée que
                  l’affiche « Scannez et payez ». Montre-le à l’écran quand une cliente règle en MoMo ;
                  le code USSD est le chemin sans appareil photo.
                </div>

                <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start', marginTop: 14 }}>
                  <div style={{ border: '1px solid var(--hairline)', borderRadius: 4, padding: '12px 14px' }}>
                    <QrSvg valeur={autoCfg.momoQr || MOMO_QR_DEFAUT} style={{ width: 148, height: 148, display: 'block' }} />
                    <div style={{ textAlign: 'center', marginTop: 8, fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--color-indigo)' }}>
                      {autoCfg.momoMarchand}
                    </div>
                    <div className="mnd-muted" style={{ textAlign: 'center', fontSize: 11.5, marginTop: 2 }}>
                      {autoCfg.momoUssd}
                    </div>
                  </div>

                  <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <label className="mnd-field">
                      <span className="mnd-field__label">Nom affiché, compte marchand</span>
                      <Input value={autoCfg.momoMarchand ?? ''} onChange={(e) => setAuto('momoMarchand', e.target.value)} />
                    </label>
                    <label className="mnd-field">
                      <span className="mnd-field__label">Code USSD, sans appareil photo</span>
                      <Input value={autoCfg.momoUssd ?? ''} onChange={(e) => setAuto('momoUssd', e.target.value)} />
                    </label>
                    <label className="mnd-field">
                      <span className="mnd-field__label">Donnée du QR, identifiant marchand</span>
                      <Input value={autoCfg.momoQr ?? ''} onChange={(e) => setAuto('momoQr', e.target.value)} />
                    </label>
                    <div className="mnd-muted" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
                      Dans le code USSD, « montant » se remplace par la somme en francs, 15 000 F se
                      compose *880*41*909099*15000#. Ne touche à la donnée du QR que si MTN te remet
                      un nouveau document marchand.
                    </div>
                  </div>
                </div>
              </div>
              <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 14 }}>
                Le Wi-Fi des clientes se règle dans <Link to="/qr-codes">QR de la Maison</Link>.
              </div>
            </Card>
          )}

          {ouverte === 'reservation' && (
            <>
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div className="sys-section__title">Le rendez-vous & l’acompte</div>
                <div className="sys-section__cap">Les règles qui cadrent chaque rendez-vous, et ce que Ma Couronne exige à la réservation.</div>
                <div className="sys-row">
                  <div>
                    <div className="sys-row__label">Acompte exigé en ligne (%)</div>
                    <div className="sys-row__sub">Ce que la cliente règle à la réservation sur Ma Couronne.</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      className="sys-select"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.onlineDepositPct}
                      onChange={(e) => setDepositPct(e.target.value)}
                      style={{ width: 78, textAlign: 'right', fontFamily: 'var(--font-serif)' }}
                      aria-label="Acompte exigé en ligne en pourcentage"
                    />
                    <span className="sys-row__value">%</span>
                  </div>
                </div>
                <div className="sys-row" style={{ display: 'block' }}>
                  <div style={{ marginBottom: 8 }}>
                    <div className="sys-row__label">Prestations exigeant un acompte</div>
                    <div className="sys-row__sub">
                      Sélectionnez les prestations, puis fixez le taux de CHACUNE, au Trône comme sur
                      Ma Couronne. Aucune sélectionnée = aucun acompte, confirmation directe. Le taux
                      ci-dessus ne sert plus que de valeur proposée à l’ajout.
                    </div>
                  </div>
                  {services.length === 0 ? (
                    <div className="sys-row__sub">Aucune prestation au catalogue.</div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {services.map((sv) => {
                          const on = depositIds.includes(sv.id);
                          return (
                            <button
                              key={sv.id}
                              type="button"
                              onClick={() => toggleDepositService(sv.id)}
                              style={{
                                border: `1px solid ${on ? 'var(--color-copper)' : 'var(--hairline)'}`,
                                borderRadius: 3,
                                padding: '7px 12px',
                                fontSize: 12,
                                cursor: 'pointer',
                                fontFamily: 'var(--font-sans)',
                                background: on ? 'var(--color-copper)' : 'var(--surface-card)',
                                color: on ? 'var(--color-ivoire)' : 'var(--ink)',
                              }}
                            >
                              {sv.name}
                            </button>
                          );
                        })}
                      </div>

                      {depositIds.length > 0 && (
                        <div style={{ marginTop: 12, display: 'grid', gap: 6 }}>
                          <div className="sys-row__sub" style={{ marginBottom: 2 }}>Taux par prestation</div>
                          {depositIds.map((id) => {
                            const sv = services.find((x) => x.id === id);
                            if (!sv) return null; // prestation retirée du catalogue depuis
                            return (
                              <div
                                key={id}
                                style={{
                                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                  gap: 10, borderBottom: '1px solid var(--hairline)', paddingBottom: 6,
                                }}
                              >
                                <span style={{ fontSize: 13 }}>{sv.name}</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <input
                                    className="sys-select"
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={depositMap[id] ?? 0}
                                    onChange={(e) => setDepositPctFor(id, e.target.value)}
                                    style={{ width: 78, textAlign: 'right', fontFamily: 'var(--font-serif)' }}
                                    aria-label={`Acompte de ${sv.name} en pourcentage`}
                                  />
                                  <span className="sys-row__value">%</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </Card>

              {/* LES ABSENCES ET L'ACOMPTE (audit B4, 1er décembre 2026). */}
              <ReglageDesAbsencesCarte />

              {/* ── LE CALENDRIER DE RÉSERVATION ────────────────────────────
                  Ce que les horaires ne savent pas dire : combien de rendez-vous la
                  Maison accepte par jour. Le comptoir, lui, n'est pas bridé : poser
                  un rendez-vous à la main reste un geste du personnel. */}
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div className="sys-section__title">Le calendrier de réservation</div>
                <div className="sys-section__cap">
                  Ce que la réservation en ligne peut proposer, au-delà des heures d’ouverture : le
                  nombre de rendez-vous que la journée accepte. Les créneaux fermés à la main sont
                  dans la tuile « Heures et jours ».
                </div>
                <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 12 }}>
                  <Field label="Plafond par maître et par jour">
                    <Input
                      inputMode="numeric"
                      value={String(settings.maxRdvParJourMaitre ?? 0)}
                      onChange={(e) => setCapacite('maxRdvParJourMaitre', e.target.value)}
                      style={{ width: 90, textAlign: 'right' }}
                    />
                  </Field>
                  <Field label="Plafond pour toute la Maison, par jour">
                    <Input
                      inputMode="numeric"
                      value={String(settings.maxRdvParJourMaison ?? 0)}
                      onChange={(e) => setCapacite('maxRdvParJourMaison', e.target.value)}
                      style={{ width: 90, textAlign: 'right' }}
                    />
                  </Field>
                </div>
                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.55 }}>
                  0 = sans limite. Le plafond compte les rendez-vous non annulés du jour : atteint,
                  la réservation en ligne ne propose plus aucun créneau, même si des heures restent.
                </div>
              </Card>

              {/* ══ LES PALIERS — 16 septembre 2026 ═══════════════════════════
                  Trois nombres, et une règle qui ne redescend jamais. */}
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div className="sys-section__title">Les paliers de la couronne</div>
                <div className="sys-section__cap">Ce qui fait monter une cliente d’un palier, lu sur son carnet, et ce qu’on fait d’une main non habilitée.</div>
                {([
                  ['elevationRituels', 'Élévation au Nᵉ rituel honoré', 'ou à N mois de couronne, le premier des deux. Souveraineté au premier acte de Souveraineté honoré, ou à N mois.', 'rituels'],
                  ['elevationMois', 'Élévation à N mois de couronne', 'compté depuis la naissance de sa couronne, quand elle est datée sur la fiche.', 'mois'],
                  ['souveraineteMois', 'Souveraineté à N mois de couronne', 'un acte de Souveraineté honoré l’y mène aussi, plus tôt.', 'mois'],
                ] as [keyof SeuilsDePalier, string, string, string][]).map(([champ, label, sub, unite]) => (
                  <div className="sys-row" key={champ}>
                    <div>
                      <div className="sys-row__label">{label}</div>
                      <div className="sys-row__sub">{sub}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        className="sys-select"
                        type="number"
                        min={1}
                        step={1}
                        value={seuilsPaliers[champ]}
                        onChange={(e) => setSeuilPalier(champ, e.target.value)}
                        style={{ width: 78, textAlign: 'right', fontFamily: 'var(--font-serif)' }}
                        aria-label={label}
                      />
                      <span className="sys-row__value">{unite}</span>
                    </div>
                  </div>
                ))}
                <div className="sys-row">
                  <div>
                    <div className="sys-row__label">Une main non habilitée sur un acte</div>
                    <div className="sys-row__sub">Au rendez-vous, quand l’acte dépasse l’habilitation de toutes les mains posées. Sans habilitation posée, rien ne se dit.</div>
                  </div>
                  <select
                    className="sys-select"
                    value={settings.paliersStrict ? 'refuser' : 'avertir'}
                    onChange={(e) => setSettings((s) => ({ ...s, paliersStrict: e.target.value === 'refuser' }))}
                    aria-label="Une main non habilitée sur un acte"
                  >
                    <option value="avertir">Avertir, la direction tranche</option>
                    <option value="refuser">Refuser le rendez-vous</option>
                  </select>
                </div>
              </Card>
            </>
          )}

          {ouverte === 'pointage' && (
            /* ── LA PREUVE DE PRÉSENCE ───────────────────────────────────
               Sans elle, le pointage n'est qu'une déclaration : rien n'empêche de
               l'écrire depuis son lit. La position d'abord — aucun geste quotidien —
               et le code en secours, parce qu'une journée de travail ne peut pas
               dépendre d'un satellite. */
            <Card className="sys-section" style={{ marginTop: 18 }}>
              <div className="sys-section__title">Preuve de présence au pointage</div>
              <div className="sys-section__cap">
                Sans elle, « Arrivée » est une déclaration que rien ne vérifie. On demande d’abord la
                position du téléphone ; le code affiché au comptoir prend le relais quand le GPS refuse.
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '14px 0 10px' }}>
                <button
                  className={`tre-chip ${preuve.exigerPreuve ? '' : 'is-on'}`}
                  onClick={() => setPreuve({ ...preuve, exigerPreuve: false })}
                >
                  Confiance, aucune vérification
                </button>
                <button
                  className={`tre-chip ${preuve.exigerPreuve ? 'is-on' : ''}`}
                  onClick={() => setPreuve({ ...preuve, exigerPreuve: true })}
                >
                  Vérifier la présence
                </button>
              </div>

              {preuve.exigerPreuve && (
                <>
                  <div className="tr-grid tr-grid--2" style={{ marginTop: 6 }}>
                    <Field label="Position du salon">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Input
                          value={preuve.lat !== undefined ? String(preuve.lat) : ''}
                          onChange={(e) => setPreuve({ ...preuve, lat: Number(e.target.value) || undefined })}
                          placeholder="latitude"
                          style={{ width: 118 }}
                        />
                        <Input
                          value={preuve.lng !== undefined ? String(preuve.lng) : ''}
                          onChange={(e) => setPreuve({ ...preuve, lng: Number(e.target.value) || undefined })}
                          placeholder="longitude"
                          style={{ width: 118 }}
                        />
                      </div>
                      {/* LA POSITION SE CAPTURE DEPUIS LE SALON — saisir des
                          coordonnées à la main est le meilleur moyen de se tromper
                          d'un chiffre et de rendre le pointage impossible. */}
                      <button
                        className="tre-link-btn"
                        style={{ marginTop: 8 }}
                        onClick={() => {
                          if (!navigator.geolocation) { toast('Position indisponible sur cet appareil.'); return; }
                          navigator.geolocation.getCurrentPosition(
                            (pos) => {
                              setPreuve({
                                ...preuve,
                                lat: Math.round(pos.coords.latitude * 1e6) / 1e6,
                                lng: Math.round(pos.coords.longitude * 1e6) / 1e6,
                              });
                              toast('Position du salon enregistrée.');
                            },
                            () => toast('Position refusée, autorisez-la dans le navigateur.'),
                            { enableHighAccuracy: true, timeout: 8000 },
                          );
                        }}
                      >
                        Utiliser ma position actuelle, à faire DEPUIS le salon
                      </button>
                    </Field>
                    <Field label="Rayon accepté (mètres)">
                      <Input
                        inputMode="numeric"
                        value={String(preuve.rayonM)}
                        onChange={(e) => setPreuve({ ...preuve, rayonM: Math.max(20, parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 150) })}
                        style={{ width: 110, textAlign: 'right' }}
                      />
                      <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.5 }}>
                        150 m est un bon départ : le GPS hésite de quelques dizaines de mètres en intérieur,
                        et un rayon trop serré refuserait des gens réellement présents.
                      </div>
                    </Field>
                  </div>

                  {/* LE BOUTON DU MATIN A DISPARU le 6 août. Il fallait le presser
                      chaque jour — donc on l'oubliait, et le jour de l'oubli
                      personne ne pouvait plus pointer sans GPS. */}
                  <Field label="Code du jour">
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
                      <span style={{ fontFamily: 'var(--font-serif)', fontSize: 30, letterSpacing: '.22em', color: 'var(--color-indigo)' }}>
                        {codeAujourdhui || '— — — —'}
                      </span>
                      <button className="tre-link-btn" onClick={() => navigate('/comptoir')}>
                        Ouvrir l’affichage du comptoir
                      </button>
                    </div>
                    <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.55 }}>
                      Il se renouvelle seul chaque jour, rien à presser. Il ne sert qu’à celles et ceux
                      dont le téléphone ne donne pas sa position ; ce qu’il prouve, c’est d’être passé
                      le lire. Pose l’affichage du comptoir sur une tablette au salon, ou recopie ces
                      quatre chiffres à la main.
                    </div>
                    <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.55 }}>
                      L’équipe ne le voit jamais dans l’application : un code que le logiciel montre au
                      téléphone qui s’en sert ne prouve plus rien.
                    </div>
                  </Field>
                </>
              )}
            </Card>
          )}

          {/* LE DIAGNOSTIC PHOTO (19 octobre 2026) : l'interrupteur et la table « à valider », direction seule. */}
          {ouverte === 'diagnostic' && <CarteDiagnosticPhoto />}

          {/* LA DICTÉE MND (31 octobre 2026) : les mots de la Maison, le mode et le cerveau au départ, le jeton du bureau. */}
          {ouverte === 'dictee' && <CarteDictee />}

          {/* LES PLACES LIMITÉES (4 novembre 2026) : l'allumage, les jours, les places, l'horizon et le pourcentage, direction seule. */}
          {ouverte === 'places' && <CartePlacesLimitees />}

          {ouverte === 'notifications' && (
            /* LES TROIS SUJETS QUE LA CLOCHE SAIT TAIRE. Ils étaient affichés
               grisés « à venir », alors que la cloche du Trône
               (shell/Notifications.tsx) les lisait déjà ; « Clôture de paie »
               commandait en réalité les factures en attente. Ils deviennent de
               vrais interrupteurs, sous leur vrai nom (29 octobre 2026). */
            <Card className="sys-section" style={{ marginTop: 18 }}>
              <div className="sys-section__title">La cloche du Trône</div>
              <div className="sys-section__cap">Ce que la cloche annonce en haut de l’écran. Éteint, le sujet n’y paraît plus ; rien d’autre ne change.</div>
              {NOTIFICATIONS.map((r) => (
                <div key={r.k} className="sys-row">
                  <div>
                    <div className="sys-row__label">{r.l}</div>
                    <div className="sys-row__sub">{r.sub}</div>
                  </div>
                  <Toggle on={settings.toggles[r.k] !== false} onToggle={() => setSettings((s) => ({ ...s, toggles: { ...s.toggles, [r.k]: s.toggles[r.k] === false } }))} />
                </div>
              ))}
            </Card>
          )}
        </section>
      )}

      {/* ══ RAREMENT ════════════════════════════════════════════════════
          Ce qui se règle une fois l'an : replié, mais la recherche y entre. */}
      <div className="prm-repli" ref={rarementRef}>
        <button
          type="button"
          className="prm-repli__tete"
          aria-expanded={rarementDeplie}
          onClick={() => setRarementOuvert(!rarementDeplie)}
        >
          <span>Rarement · identité, calibres, segments, livraison, cet appareil</span>
          <span className="prm-repli__geste">{rarementDeplie ? 'Fermer' : 'Ouvrir'}</span>
        </button>
        {rarementDeplie && (
          <div className="prm-repli__corps">
            {raresVus.includes('identite') && (
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div className="sys-section__title">Identité de la Maison</div>
                <div className="sys-section__cap">
                  Le nom signe la barre latérale, l’écran de connexion, les factures et les reçus PDF ;
                  la raison sociale, la ligne légale au pied des factures ; le fuseau, la date affichée
                  en haut du Trône. Les textes de la Maison les lisent ici. La branche (Système → Branches)
                  garde son propre nom de lieu et sa devise.
                </div>
                <EditRow l="Nom de la Maison" sub="Il se propage à la frappe, regarde la barre latérale.">
                  <input
                    className="sys-input"
                    value={identity.nom}
                    onChange={(e) => setIdent('nom', e.target.value)}
                    aria-label="Nom de la Maison"
                  />
                </EditRow>
                <EditRow l="Raison sociale" sub="La ligne légale des factures, RCCM et IFU compris.">
                  <input
                    className="sys-input"
                    value={identity.raison}
                    onChange={(e) => setIdent('raison', e.target.value)}
                    aria-label="Raison sociale"
                  />
                </EditRow>
                {/* L'EMPLOYEUR, SÉPARÉ DE LA RAISON — champ ouvert le 10 octobre 2026
                    précisément pour pouvoir basculer sans toucher à la raison, puis
                    basculé le 13 : l'équipe est employée par la Maison. Le champ
                    reste libre, le code ne contredira pas le comptable. */}
                <EditRow l="Employeur de l’équipe" sub="Nommé au règlement intérieur, aux lettres du prêt et aux pièces d’employeur du Secrétariat. Les pièces déjà signées gardent l’employeur de leur jour.">
                  <input
                    className="sys-input"
                    value={identity.employeur ?? ''}
                    placeholder={RAISON_MAISON_MND}
                    onChange={(e) => setIdent('employeur', e.target.value)}
                    aria-label="Employeur de l’équipe"
                  />
                </EditRow>
                {/* LA VILLE DU SIÈGE, PAS CELLE DU FAUTEUIL. L'atelier est à Suru-Léré,
                    la Maison signe Cotonou : c'est le siège qui figure sur un tampon
                    et au bas d'un contrat. */}
                <EditRow l="Ville du siège" sub="Celle qui signe le tampon et les documents. La branche garde la sienne.">
                  <input
                    className="sys-input"
                    value={identity.ville ?? ''}
                    onChange={(e) => setIdent('ville', e.target.value)}
                    aria-label="Ville du siège"
                  />
                </EditRow>
                <EditRow l="Fuseau horaire" sub="L’horloge du Trône : en voyage, tu vois le jour du salon.">
                  <select
                    className="sys-select"
                    value={identity.fuseau}
                    onChange={(e) => setIdent('fuseau', e.target.value)}
                    aria-label="Fuseau horaire"
                  >
                    {FUSEAU_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </EditRow>
              </Card>
            )}

            {/* LES CALIBRES DÉCRIVENT DES TAILLES DE COURONNE, pas des données. */}
            {raresVus.includes('calibres') && <CalibresCard />}

            {raresVus.includes('segments') && (
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 4 }}>
                  <div>
                    <div className="sys-section__title">Segments de clientèle</div>
                    <div className="sys-section__cap">
                      Les segments proposés dans les fiches clientes (VIP, Prospect, Cercle…). Ajoutez, renommez, retirez ;
                      une fiche déjà taguée conserve ses segments même s’ils sont retirés d’ici.
                    </div>
                  </div>
                  <span className="sys-badge-count">{segments.length} segment{segments.length > 1 ? 's' : ''}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {segments.map((s, i) => (
                    <div key={`${s}-${i}`} className="sys-row sys-row--items">
                      {segEditIdx === i ? (
                        <>
                          <input
                            className="sys-select"
                            value={segEditVal}
                            autoFocus
                            onChange={(e) => setSegEditVal(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') commitSegRename(i); if (e.key === 'Escape') setSegEditIdx(null); }}
                            style={{ flex: 1, marginRight: 12 }}
                            aria-label="Renommer le segment"
                          />
                          <div style={{ display: 'flex', gap: 8 }}>
                            <Button size="sm" variant="copper" onClick={() => commitSegRename(i)}>Valider</Button>
                            <Button size="sm" variant="ghost" onClick={() => setSegEditIdx(null)}>Annuler</Button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="sys-row__label" style={{ fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--color-indigo)' }}>{s}</div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <Button size="sm" variant="ghost" onClick={() => { setSegEditIdx(i); setSegEditVal(s); }}>Renommer</Button>
                            <Button size="sm" variant="ghost" style={{ color: 'var(--copper-700)' }} onClick={() => removeSeg(i, s)}>Retirer</Button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  {segments.length === 0 && (
                    <div className="sys-row" style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', color: 'var(--ink-soft)' }}>
                      Aucun segment, ajoutez le premier ci-dessous.
                    </div>
                  )}
                </div>

                <div className="sys-additem" style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                  <Input
                    value={newSeg}
                    onChange={(e) => setNewSeg(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') addSeg(); }}
                    placeholder="Nouveau segment"
                    style={{ flex: 1 }}
                  />
                  <Button variant="copper" onClick={addSeg} disabled={!newSeg.trim()}>Ajouter</Button>
                </div>
              </Card>
            )}

            {raresVus.includes('livraison') && (
              <Card className="sys-section" style={{ marginTop: 18 }}>
                <div className="sys-row" style={{ borderTop: 0 }}>
                  <div>
                    <div className="sys-section__title">Frais de livraison à domicile</div>
                    <div className="sys-row__sub">Ajoutés en ligne à la commande produits sur Ma Couronne. 0 = livraison offerte.</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      className="sys-select"
                      type="number"
                      min={0}
                      step={500}
                      value={settings.deliveryFeeXof}
                      onChange={(e) => setDeliveryFee(e.target.value)}
                      style={{ width: 96, textAlign: 'right', fontFamily: 'var(--font-serif)' }}
                      aria-label="Frais de livraison à domicile en francs CFA"
                    />
                    <span className="sys-row__value">F</span>
                  </div>
                </div>
              </Card>
            )}

            {/* ══ CET APPAREIL ══ ce que CE poste peut encore écrire, et ce qui pèse dessus. */}
            {raresVus.includes('appareil') && (
              <>
                <CetAppareil />
                <LePoidsDesPhotos toast={toast} />
              </>
            )}
          </div>
        )}
      </div>

      {/* ══ SAUVEGARDE ET ZONES SENSIBLES ═══════════════════════════════
          À LA FIN, délibérément : on ne croise pas « réinitialiser toute la
          Maison » en cherchant un horaire. Et ce qui efface ne se montre
          qu'au mot EFFACER, écrit en entier (29 octobre 2026). */}
      <div className="prm-repli">
        <button
          type="button"
          className="prm-repli__tete"
          aria-expanded={sensiblesOuvert}
          onClick={() => setSensiblesOuvert(!sensiblesOuvert)}
        >
          <span>Sauvegarde et zones sensibles</span>
          <span className="prm-repli__geste">{sensiblesOuvert ? 'Fermer' : 'Ouvrir'}</span>
        </button>
        {sensiblesOuvert && (
          <div className="prm-repli__corps">
            <SauvegardeCard deverrouille={deverrouille} />

            {!souveraineIci ? (
              <div className="prm-verrou">
                <div className="prm-verrou__titre">Ce qui efface</div>
                <p>
                  Mettre à jour ou remplacer la Maison depuis un fichier, annuler les encaissements,
                  vider les rendez-vous, tout réinitialiser : ces gestes sont réservés à un compte souverain.
                </p>
              </div>
            ) : (
            <div className="prm-verrou">
              <div className="prm-verrou__titre">Ce qui efface</div>
              <p>
                Mettre à jour ou remplacer la Maison depuis un fichier, annuler les encaissements,
                vider les rendez-vous, tout réinitialiser. Exportez d’abord une sauvegarde. Pour
                montrer ces gestes, écrivez <b>{MOT_DU_VERROU}</b>.
              </p>
              <div className="prm-verrou__ligne">
                <Input
                  value={mot}
                  onChange={(e) => setMot(e.target.value)}
                  placeholder={MOT_DU_VERROU}
                  aria-label={`Écrire ${MOT_DU_VERROU} pour montrer ce qui efface`}
                  autoComplete="off"
                  spellCheck={false}
                  style={{ width: 160 }}
                />
                {deverrouille && <Button variant="ghost" onClick={() => setMot('')}>Reverrouiller</Button>}
              </div>
            </div>
            )}

            {deverrouille && (
              <>
                {/* ---------- Zone sensible — annuler les encaissements ---------- */}
                <ResetEncaissementsCard />

                {/* ---------- Zone sensible — vider tous les rendez-vous ---------- */}
                <ViderRdvCard />

                {/* ---------- Zone critique — réinitialiser toute la Maison ---------- */}
                <FactoryResetCard />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
