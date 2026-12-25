import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { asset } from '../../../../shared/asset';
import { PageHead, WaLien } from '../_ui';
import { Button, ChampTelephone, Field, Input, Modal, Select, Textarea, toast, alerte, demande, demandeUnTexte } from '../../../../ds/components';
import { numeroTelReel } from '../../../../shared/geo';
import { signeLeMessage } from '../../../../shared/identite';
import { useBranch } from '../../../../shared/branches';
import { RYTHMES_ABO, cadenceObservee, diraLeJourFavori, litSonJour, diraPourquoiPasDeJour, rythmeDeReprise } from '../../../../shared/cadence';
import { fmtMoney } from '../../../../shared/currency';
import { CASE_DE_LA_FICHE, PHRASE_DE_LA_CASE, estUneFicheDEssai } from '../../../../shared/essai-pur';
import { BadgeEssai } from './BadgeEssai';
import { maisonNom, maisonRaison, maisonRaisonDuPdfAu, maisonVille } from '../../../../shared/identite';
import { invoicePdf } from '../../../../shared/pdf';
import { aAccorde, aDefaitSesLocks, marqueSansLocks, RELACHE_SANS_LOCKS, clientsStore, segmentsStore, useSegments, usePersonas, useFamilies, ensureInitiePersona, estDePassage, horsDesTetes, estDiaspora, estCouronnee, estVisiteur, estDeLaMaison, sortiesDeLaMaison, MOIS_AVANT_SORTIE, joursAvantAnniversaire, remiseFamillePct, aUnPrixConvenu, depuisQuandALaMaison, joursDeLaTete, type Client, type Family, poseUnComptage, retireUnComptage } from '../../../../shared/clients';
import { CANAUX_DE_CONNAISSANCE, CONNUE_PAR_DIT, QUESTION_DU_COMPTOIR, estConnuePar, type ConnuePar } from '../../../../shared/connue-par-pur';
import { useCredits, creditBalanceOf } from '../../../../shared/finance';
import { holderOf, payerClientIdOf, statutFidelite } from '../../../../shared/accounts';
import { appointmentsStore, apptPayeurId, venuesHonorees, tetesVenues, type Appointment, estampilleLaPose, noteDeLaMaison } from '../../../../shared/agenda';
import { QUATRE_TEMPS, useClientTemps, tempsOf, tempsDone, nextTemps, setTemps } from '../../../../shared/temps';
import { useProducts, useServices, LONGUEURS, longueurLabel, type Service } from '../../../../shared/catalog';
import {
  bandOf, bandRange, sortedBands, useModelBands,
  calibreDeLaTete as calibreDeLaTeteAvecMarge, margeAJoue, MARGE_CALIBRE_LOCKS,
} from '../../../../shared/pricing';
import { envieLabel } from '../../../../shared/quiz';
import {
  enAttente, nomPropose, refuserEnfant, useEnfantsDeclares, validerEnfant, type EnfantDeclare,
} from '../../../../shared/enfants';
import { ageDe, estMineur, tetesPortees } from '../../../../shared/accounts';
import { lignesDesPayeurs, reglePourLesSiens } from '../../../../shared/payeurs-pur';
import { RegistreDesPayeurs } from './RegistreDesPayeurs';
import { CHEVEU_DIT, verdictCheveu } from '../../../../shared/cheveu-libre-pur';
import { demenageLeCompte, demenagementsProposes } from '../../../../shared/compte-ma-couronne-pur';
import { SIGNAL_NOMS, litObservation, type SignalCle } from '../../../../shared/persona';
import { aiEnabled, suggestClient } from '../../../../shared/ai';
import { filStore, useFil, nouveauMessage, canalCliente, notesDeLaCliente, dernierComptage, totalDuComptage, comptageEnClair } from '../../../../shared/fil';
import { serieDesComptages, type ComptageLu } from '../../../../shared/comptages';
import { CourbeDesJauges, CourbeDeLaPousse } from '../../../../ds/courbes';
import { derniereCouleur, dernierDeclencheur, ouvertureDuProgramme, suivreLeProtocole, useProtocoles, protocoleNatif, protocolesDeLaTete, etapesPourLaTete, aSonEcart, MOT_DE_L_ETAT } from '../../../../shared/protocoles';
import { useAuth } from '../../../../shared/auth';
import { useStaff } from '../equipe/data';
import { useInvoices, invoiceTotal, invoiceRegleXof, invoiceResteXof, type Invoice } from '../../../../shared/finance';
import { piecesParAnnee, toutesLesAnnees } from './documents-par-annee-pur';
import { RemplacerUnePrestation } from './RemplacerUnePrestation';
import { useEstDirection } from '../_vie';
import { refusAvantDEffacer, REFUS_DE_LA_FUSION } from '../../../../shared/effacement-de-la-direction-pur';
import { usePointsHistory, cercleSeuilStore, foyerSeuilStore, estDuCercle, pointsEnabledStore, useFoyerTiers, meilleurPalierFoyer, cercleActifStore, foyerActifStore } from '../../../../shared/offers';
import { dernierBilanDe, useBilans, seancesSansBilan } from '../../../../shared/bilans';
import { BilanModal, RegistreDesBilans } from './BilanModal';
import { CarteDeMarrainePanneau } from './CarteDeMarrainePanneau';
import { SonAvisGoogle } from './SonAvisGoogle';
import { CarteAbonnement } from './CarteAbonnement';
import { MomentEnTroisFiche } from './MomentEnTroisFiche';
import { ProgrammesDeLaFiche } from '../vente/SonProgramme';
import { CarteDuClub } from './CarteDuClub';
import { releveDeLAbonnee } from '../../../../shared/abonnee-pur';
import { AvantLeFauteuil } from './AvantLeFauteuil';
import { echeancierAPoser } from './gestes-de-l-abonnement';
import { jourDeCotonou } from '../../../../shared/ia-faits-pur';
import { facturesDuCompte, pourQui } from './factures-du-compte-pur';
import { useClientSessions, isOnline } from '../../../../shared/activity';
import { uid, useStore } from '../../../../shared/store';
import { useSettings } from '../../../../shared/settings';
import {
  palierDuCarnet, pasSuivant, jourLocal, PALIER_DIT, RANG_DU_PALIER, PALIERS as LES_PALIERS,
  type Palier, type PalierDeLaCliente,
} from '../../../../shared/paliers';
import { pushToClient } from '../../../../shared/push';
import { adresseDeLaVente } from '../vente/caisse/adresse-de-la-caisse-pur';
import { retourALaFiche } from '../vente/caisse/les-entrees-de-la-vente-pur';
import { BoutonDuPoint, FenetreDuPoint } from '../vente/FenetreDuPoint';
import { FenetreDesCivilites } from './FenetreDesCivilites';
import { useSubscribers, usePlans, prixVenduXof, contratPourLaDate, type Subscriber } from '../equipe/data';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Search } from 'lucide-react';
import {
  Avatar, ClientPicker, RdvModal, StatusPill, readImageDownscaled, type RdvInitial,
  addDaysISO, apptDueXof, apptLabelDit, apptResume, apptServices, apptNetXof, cadenceLabel, dureeEnClair, frLongAn,
  nomDuSoinDit, libelleDit,
  fromISO, predictNextVisit, relDays, timeToMin, todayISO, useBranchAppointmentsAvecEssais, useBranchClients, useServicesById, useClefDuTarif,
  type Cadence, frJourAn, frShortAn, PortesWhatsApp, lienDeLaConsultation } from './_shared';
import { useConsultationsRubis } from '../../../../shared/consultations-rubis';
import { consultationDite, sesConsultations, type ConsultationRubis } from '../../../../shared/consultations-rubis-pur';
import { aPayerPourLaProposition, papierDeLaProposition, pieceDeLaProposition } from '../../../../shared/rubis-effets-pur';
import { ficheDeLaCle } from '../../../../shared/rubis-catalogue-pur';
import { useLaPieceEnPdf } from '../vente/pdf-de-la-piece';
import { enClairDe, nomEtEnClair } from '../../../../shared/en-clair-pur';
import { accordDeLaCliente, decisionDite } from '../../../../shared/memoire-des-prix-pur';
import { useMemoireDesPrix } from '../../../../shared/memoire-des-prix';
import { ecrituresDeLaTete, ecrituresDuCompte, lignesImpayees, soldeDuCompte, tetesDuCompte, rendezVousAVenirDuFoyer } from '../../../../shared/compte';
import { survivantDe, fusionnerFiches } from '../../../../shared/fusion';
import { DemanderModal } from '../equipe/DemanderModal';
import { useAudiences } from '../equipe/useAudiences';
import { estUneAudienceConnue, membresDeLAudience, nomDeLAudience } from '../../../../shared/audiences-pur';
import './clients.css';
import { splitNotes, serializeNotes, ConsultCards, EditConsultModal, type ConsultBlock } from './consultNotes';
import { CarteModal } from './CarteModal';
import { DroitImageModal } from './DroitImageModal';
import { AccordSurLaFiche } from './AccordDesNouvelles';
import { AlbumDeLaTete } from './AlbumDeLaTete';
import { momentDuSalon } from '../../../../shared/calendrier';
import { ditLAccord, estMineure, exemplaireDe } from '../../../../shared/droit-image';
import { contratPdf } from '../../../../shared/pdf';
import FichesDeSoin from './FichesDeSoin';
import { ChampDeDate, DateEnClair } from '../../../../ds/dates';
import { cheminDeLaConversation, lienWaMe } from '../../../../shared/conversations';
import { appelDe, prenomDUsage } from '../../../../shared/civilite';
import { muetteSousSonPayeur, parleSurCeNumero } from '../../../../shared/voix-du-numero-pur';
import LiensAEnvoyer from '../../shell/LiensAEnvoyer';
import LaRoutineDeSoins from './LaRoutineDeSoins';
import { CIVILITES, civiliteNotee, estMuette, ficheAvecCivilite, prenomDevine, type Civilite } from '../../../../shared/civilite';
import { ID_DES_VILLES, ListeDesVilles } from './_villes';
import { nomEnFrancaisWa } from '../../../../shared/gestes-en-francais';
/* LA PROCHAINE ACTION, LOT 2 (1er décembre 2026) : la liste allégée, la
   recherche qui retrouve tout, la fiche en page, son histoire, ses sections. */
import { useStaff as useMonProfil } from '../../../../shared/auth';
import { staffAccessStore } from '../equipe/data';
import { peutEncaisser, voitLesPrix } from '../index';
import { VERS, ceQuiAttend } from '../../../../shared/prochaine-action-pur';
import { dossiersOuvertsDe } from '../../../../shared/dossiers-pur';
import { laClienteRepond, numeroVoile, rechercheEnCours } from '../../../../shared/recherche-des-clientes-pur';
import { useActions } from '../../prochaine-action/useActions';
import { useDossiers } from '../../prochaine-action/useDossiers';
import { useDeclareLeContexte } from '../../prochaine-action/contexte-de-l-ecran';
import { useTablesDeLaSuggestion } from '../../prochaine-action/useActions';
import { FenetreDeLaSuggestion } from '../vente/SonProchainRituel';
import { peutRecevoirUneSuggestion, voixDesDixDuLundi } from '../../../../shared/suggerer-un-rendez-vous-pur';
import { numerosEnStopDe } from '../../../../shared/peut-on-lui-ecrire-pur';
import { derniersMessagesHorsService, type EnvoiCompte } from '../../../../shared/dernier-message-pur';
import { useLesDixDuLundi } from '../../../../shared/les-dix-du-lundi';
import { documentDuLundiLu } from '../../../../shared/les-dix-du-lundi-pur';
import { useEnvois } from '../equipe/data';
import { useClients as useLeRegistre } from '../../../../shared/clients';
import { peutVoir } from '../index';
import { Section, useSectionsOuvertes, type CleDeSection } from './fiche/Section';
import { SonHistoire } from './fiche/SonHistoire';
import { DemandesOuvertes } from './fiche/DemandesOuvertes';
import {
  CeQuiLAttend, NOM_DES_COLONNES, NumeroVoile, ProchainRendezVous, enHautDeLaPage, gardeLaPositionDeLaListe,
  gardeLaVueDuPoste, rendsLaPositionDeLaListe, reprendsLaVueGardee, useColonnesEnPlus, type ColonnesEnPlus,
} from './fiche/la-liste';

/* Customers — le CRM 360 : recherche, tri, indicateurs, segments, persona attribué,
   prochain RDV prédit, fiche complète (finances, présence Ma Couronne, commandes,
   rendez-vous à venir, fidélité, historique) et ajout d'une cliente. */

/* « AU DERNIER RDV » À LA PLACE DU « + RDV » — 1er décembre 2026. « Le
   bouton + RDV n'est pas nécessaire là, plutôt besoin d'info de son dernier
   RDV », puis « je veux maintenir dernière visite et mon prochain RDV »
   (Yéman). Prochain RDV et Dernière visite restent tels quels ; une colonne
   dit ce qui a été fait au dernier rendez-vous. La colonne des gestes de
   ligne (84 px) ne vit plus que dans les vues qui en ont : Diaspora
   (Retirer) et Sortie (Studio, La ramener). Un rendez-vous se prend
   toujours par « Créer » ou depuis la fiche.
   LA GRILLE SE CALCULE (1er décembre 2026, La prochaine action) : cinq
   colonnes par défaut, et celles qu'on ajoute par « Colonnes » (voir
   `grille`, dans Customers). */

type SortKey = 'nom' | 'modele' | 'visite' | 'depense' | 'points' | 'anniversaire';

/* LES INDICATEURS SONT DES PORTES. Ils annonçaient trois chiffres sans donner
   les noms qui les composent : « 3 anniversaires sous 30 j » n'aide personne si
   retrouver les trois têtes demande de fouiller le carnet une fiche à la fois.

   Un focus IGNORE les registres et les segments, et compte sur la même
   population que la carte. C'est ce qui garantit que le chiffre annoncé et le
   nombre de lignes affichées sont le même nombre — un compteur qui ne mène pas
   exactement à ce qu'il compte fait douter des autres. */
type Focus = 'aucun' | 'nouvelles' | 'anniversaires' | 'enligne' | 'prixconvenu' | 'bilans';
const FOCUS_LABEL: Record<Exclude<Focus, 'aucun'>, string> = {
  nouvelles: 'Nouvelles ce mois',
  anniversaires: 'Anniversaires sous 30 j',
  enligne: 'En ligne · Ma Couronne',
  prixconvenu: 'Prix convenus',
  /* LES TÊTES DONT UNE SÉANCE ATTEND SON BILAN — le Tableau de bord y mène
     par `?focus=bilans`, et le nombre qu'il annonce est celui des séances. */
  bilans: 'Bilans à remettre',
};

/* ---------- La file des enfants déclarés ----------
   Le parent a écrit un prénom et une date de naissance depuis Ma Couronne. Il
   n'a désigné personne : rien dans sa demande ne pointe une fiche existante.
   C'est ici, et seulement ici, qu'une tête naît — et avec elle l'accès du
   parent à son suivi.

   ON MONTRE CE QU'ON S'APPRÊTE À CRÉER. Valider sans voir le nom complet, l'âge
   et le compte qui va s'ouvrir, c'est signer sans lire. */
function FileEnfants({ onClose }: { onClose: () => void }) {
  const { branch } = useBranch();
  const [declarations] = useEnfantsDeclares();
  const clients = useBranchClients();
  const [familles] = useFamilies();
  const today = todayISO();
  const [refusFor, setRefusFor] = useState<string | null>(null);
  const [motif, setMotif] = useState('');
  /* Le nom tel qu'il sera écrit sur la fiche. Le parent l'a donné, le comptoir
     le relit — une faute de frappe sur un nom d'enfant le suit partout. */
  const [noms, setNoms] = useState<Record<string, string>>({});

  const file = enAttente(declarations, branch.id);
  const parentDe = (d: EnfantDeclare) => clients.find((c) => c.id === d.clientId);

  return (
    <Modal title="Enfants déclarés" onClose={onClose} width={620}>
      <div className="mnd-muted" style={{ fontSize: 12.5, marginBottom: 14, lineHeight: 1.55 }}>
        Depuis le 13 août, un enfant se rattache tout seul depuis Ma Couronne, la fiche naît
        aussitôt. Ici n’arrivent plus que les cas à arbitrer : une tête déjà connue du carnet
        (même nom, même naissance), on ne s’annexe pas la fiche d’une autre. Si c’est bien son
        enfant : rattachez la fiche existante au compte famille (Finances › Comptes), puis
        refusez la demande avec un mot. Sinon, refusez simplement.
      </div>

      {file.length === 0 && <div className="trc-empty">Plus rien n’attend.</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {file.map((d) => {
          const parent = parentDe(d);
          const nomComplet = noms[d.id] ?? nomPropose(d);
          const age = ageDe(d.birthday, today);
          const fam = parent?.familyId ? familles.find((f) => f.id === parent.familyId) : undefined;
          return (
            <div
              key={d.id}
              style={{
                border: '1px solid var(--hairline)', borderLeft: '3px solid var(--color-copper)',
                borderRadius: 3, background: 'var(--surface-card)', padding: '14px 16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
                <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                  {/* LE NOM SE RELIT AVANT D'ÊTRE ÉCRIT. L'enfant porte le nom de
                      son père, et la maman est souvent inscrite sous son nom de
                      jeune fille : rien ne se déduit d'elle. */}
                  <Input
                    value={nomComplet}
                    onChange={(e) => setNoms((p) => ({ ...p, [d.id]: e.target.value }))}
                    style={{ fontFamily: 'var(--font-serif)', fontSize: 19, color: 'var(--color-indigo)' }}
                  />
                  <div className="trc-sub" style={{ marginTop: 5 }}>
                    {age !== undefined ? `${age} an${age > 1 ? 's' : ''} · née le ${frShortAn(d.birthday)}` : frShortAn(d.birthday)}
                    {' · déclaré par '}{parent?.name ?? 'une cliente inconnue'}
                    {' le '}{frShortAn(d.declareLe)}
                  </div>
                </div>
                <span className="trc-src">En attente</span>
              </div>

              <div className="trc-sub" style={{ marginTop: 10, lineHeight: 1.55 }}>
                {fam
                  ? <>Rejoindra <b style={{ fontWeight: 600 }}>{fam.name}</b>{fam.payerClientId === parent?.id ? '' : ', attention, le parent payeur de ce compte est quelqu’un d’autre'}.</>
                  : <>Ouvrira un compte famille au nom de <b style={{ fontWeight: 600 }}>{parent?.name ?? '—'}</b>, qui en sera le payeur.</>}
                {' '}Fiche sans e-mail ni mot de passe, un mineur n’a pas de compte.
              </div>

              {refusFor === d.id ? (
                <div style={{ marginTop: 12 }}>
                  <Field label="Pourquoi ce refus ? (le parent le lira)">
                    <Input
                      value={motif}
                      onChange={(e) => setMotif(e.target.value)}
                      placeholder="Sa fiche existe déjà au comptoir…"
                    />
                  </Field>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <Button size="sm" variant="copper" onClick={() => { refuserEnfant(d, motif, today); setRefusFor(null); setMotif(''); }}>
                      Confirmer le refus
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setRefusFor(null); setMotif(''); }}>Annuler</Button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  <Button
                    size="sm"
                    variant="indigo"
                    onClick={() => {
                      const r = validerEnfant(d, today, nomComplet);
                      if (!r.ok) alerte(r.erreur ?? 'Impossible de valider cette demande.');
                    }}
                  >
                    Ouvrir sa fiche
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRefusFor(d.id)}>Refuser</Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

/* Prédiction du prochain rendez-vous — le juge vit dans `shared/cadence.ts`
   (via `_shared`) : le tableau de bord et l'accueil de Ma Couronne le lisent
   aussi, et deux copies finiraient par dire deux dates pour la même tête. */

/** Chiffres seulement — pour wa.me et la recherche téléphone. */
const digitsOf = (s: string) => s.replace(/\D/g, '');

/* ----- Registre Diaspora — la liste à part du CRM (clientes vivant à l'étranger).
   Porté par le segment « Diaspora » (une seule vérité : la fiche), mais servi
   comme un registre de premier rang : bascule La Maison / Diaspora au-dessus
   de la liste, ajout par recherche, retrait d'un geste sur la ligne. */
const DIASPORA = 'Diaspora';
/* LE JUGE EST PARTAGÉ DEPUIS LE 16 AOÛT (`estDiaspora`, shared/clients) : il
   lit le SEGMENT comme avant, ET le champ `diaspora` que les autres écrans
   écrivent. Le registre annonçait « Diaspora 1 » quand la Maison en
   reconnaissait cinquante — deux vérités pour une notion, et personne ne le
   voyait. */
const isDiaspora = (c: Client) => estDiaspora(c);
/** Href téléphone — garde le + international. */
const telHref = (s: string) => `tel:${s.replace(/[^+\d]/g, '')}`;

/** Durée éditoriale : « 45 min », « 3 h 20 min ». */
const fmtDur = (sec: number): string => {
  const m = Math.max(1, Math.round(sec / 60));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r > 0 ? `${h} h ${r} min` : `${h} h`;
};

/** Âge éditorial de la couronne : « 24 j », « 8 mois », « 2 ans 3 mois ». */
const crownAge = (iso: string): string => {
  const days = Math.max(0, Math.round((Date.now() - fromISO(iso).getTime()) / 86400000));
  if (days < 30) return `${days} j`;
  if (days < 365) return `${Math.max(1, Math.round(days / 30))} mois`;
  const years = Math.floor(days / 365);
  const months = Math.round((days % 365) / 30);
  const y = `${years} an${years > 1 ? 's' : ''}`;
  return months > 0 ? `${y} ${months} mois` : y;
};

/** Anniversaire — date longue « 12 mars 1990 ». */
const frBirthday = (iso: string) =>
  fromISO(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Âge révolu + jours avant le prochain anniversaire (fenêtre discrète des
    14 j). Le compte des jours vient du juge partagé (`joursAvantAnniversaire`,
    shared/clients) — le même que le rappel de Ce qui presse. */
function bdayInfo(iso: string): { age: number; daysUntil: number; soon: boolean } {
  const b = fromISO(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const hadThisYear =
    today.getMonth() > b.getMonth() || (today.getMonth() === b.getMonth() && today.getDate() >= b.getDate());
  const age = today.getFullYear() - b.getFullYear() - (hadThisYear ? 0 : 1);
  const daysUntil = joursAvantAnniversaire(iso);
  return { age, daysUntil, soon: daysUntil >= 0 && daysUntil <= 14 };
}

/* Consultations (parsing / sérialisation / rendu / édition) : module partagé ./consultNotes */

/** Cellule « nombre de locks » (modèle) éditable À MÊME LA LISTE — c'est ce qui
    pilote le prix personnalisé (barème par tranches). Validation au blur / Entrée
    (le brouillon reste local pendant la frappe) ; clic capté pour ne pas ouvrir la
    fiche ; une valeur venue d'ailleurs (synchro) rafraîchit la case hors focus. */
function LocksCell({ client }: { client: Client }) {
  const asText = (n?: number) => (n != null ? String(n) : '');
  const [draft, setDraft] = useState(asText(client.lockCount));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(asText(client.lockCount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.lockCount, focused]);
  const commit = () => {
    setFocused(false);
    const raw = draft.replace(/[^0-9]/g, '');
    const v = raw === '' ? undefined : Math.max(0, parseInt(raw, 10));
    if (v !== client.lockCount) {
      clientsStore.set((prev) => prev.map((c) => (c.id === client.id ? { ...c, lockCount: v } : c)));
    }
  };
  return (
    <input
      className="mnd-input"
      inputMode="numeric"
      value={draft}
      placeholder="—"
      title="Nombre de locks (modèle), pilote le prix personnalisé"
      aria-label={`Nombre de locks de ${client.name}`}
      onClick={(e) => e.stopPropagation()}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      style={{ width: '100%', maxWidth: 84, textAlign: 'center', padding: '5px 6px', fontSize: 13 }}
    />
  );
}

/** LE PRÉNOM D'USAGE — 7 novembre 2026. « C'est important que, quand on leur
    écrit, on écrive toujours, dans leur rendez-vous et dans leur messagerie
    WhatsApp, tout le prénom composé » (Yéman, au sélecteur : deviné,
    corrigeable). Vide, le champ montre en gris ce que le Trône devine du nom ;
    écrit, il fait foi partout (shared/civilite `prenomDUsage`). Même geste que
    la cellule des locks : le brouillon reste local pendant la frappe, et
    s'enregistre sur la fiche au blur ou à Entrée. */
function ChampDuPrenomDUsage({ client, onPose }: { client: Client; onPose: (v: string | undefined) => void }) {
  const [draft, setDraft] = useState(client.prenomUsage ?? '');
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(client.prenomUsage ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id, client.prenomUsage, focused]);
  const commit = () => {
    setFocused(false);
    const net = draft.trim().replace(/\s+/g, ' ');
    setDraft(net);
    if (net !== (client.prenomUsage ?? '')) onPose(net || undefined);
  };
  const devine = prenomDevine(client.name);
  return (
    <input
      className="trc-v__champ"
      value={draft}
      placeholder={devine ? `Deviné : ${devine}` : 'Son prénom'}
      title="Le prénom que la Maison écrit dans ses messages, son rendez-vous et Ma Couronne"
      aria-label={`Prénom d’usage de ${client.name}`}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
}

/* LA DATE EN CLAIR vit dans `ds/dates` depuis le 13 septembre 2026, et s'écrit
   désormais jour · mois · année (elle était mois · jour · année depuis le
   13 août) : « quel que soit le service, respecter le même format » (Yéman).
   Les mois restent ici pour la naissance écrite en clair sur une ligne de
   membre. */
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/* LE CHAMP « STYLE DE COURONNE » EST RETIRÉ (13 août, décision de Yéman) :
   le calibre se COMPTE — il se déduit du nombre de locks par le barème
   (`calibreDe`), il ne se choisit plus dans une liste. `Client.crownStyle`
   reste porté par les fiches anciennes, il ne s'écrit plus. */

/** « 4 mars 2017 » — la naissance en clair sur une ligne de membre. */
const naissanceEnClair = (iso?: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${Number(m[3])} ${MOIS_FR[Number(m[2]) - 1]} ${m[1]}` : '';
};

/* + AJOUTER UN ENFANT À CE COMPTE (maquette du 9 août, écran 3). Un enfant
   reçoit une VRAIE fiche cliente — calibre, suivi, historique — mais sans
   e-mail ni mot de passe : une fiche sans identifiant de compte, comme toute
   tête inscrite au comptoir. « Mineur » ne se coche pas : il se déduit de la
   date de naissance — c'est elle qui ouvre l'espace du parent dans Ma
   Couronne, et qui détachera la fiche à la majorité. Mêmes gardes que le
   serveur (0044) : une tête déjà au carnet ne se double pas, une personne
   majeure se rattache dans Finances › Comptes. */
function AjoutEnfantAuCompte({ famille, parent, tetes }: { famille: Family; parent: Client; tetes: Client[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [prenom, setPrenom] = useState('');
  const [nom, setNom] = useState('');
  const [naissance, setNaissance] = useState<string | undefined>(undefined);
  const [erreur, setErreur] = useState('');

  const poser = () => {
    const nomComplet = `${prenom.trim()} ${nom.trim()}`.replace(/\s+/g, ' ').trim();
    if (!prenom.trim()) { setErreur('Il manque son prénom.'); return; }
    if (!nom.trim()) { setErreur('Il manque son nom de famille, le sien, tel qu’à l’état civil.'); return; }
    if (!naissance) { setErreur('Il manque sa date de naissance, c’est elle qui dit la minorité.'); return; }
    if (!estMineur({ birthday: naissance }, todayISO())) {
      setErreur('Cette personne est majeure, sa fiche se rattache au compte dans Finances › Comptes.');
      return;
    }
    const deja = tetes.some((c) => !c.archived
      && c.name.trim().replace(/\s+/g, ' ').toLowerCase() === nomComplet.toLowerCase()
      && c.birthday === naissance);
    if (deja) {
      setErreur('Cette tête est déjà au carnet, rattachez sa fiche existante au compte (Finances › Comptes).');
      return;
    }
    clientsStore.set((prev) => [...prev, {
      id: `enf-${uid()}`,
      branchId: parent.branchId,
      name: nomComplet,
      phone: '',
      city: parent.city ?? '',
      persona: parent.persona,
      since: todayISO(),
      birthday: naissance,
      familyId: famille.id,
      segments: ['Enfant'],
      priceCoef: parent.priceCoef ?? 1,
      loyaltyPoints: 0,
    }]);
    setPrenom(''); setNom(''); setNaissance(undefined); setErreur(''); setOuvert(false);
  };

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        style={{
          width: '100%', marginTop: 8, padding: '10px 13px', cursor: 'pointer',
          background: 'none', border: '1px dashed var(--copper-500)', borderRadius: 3,
          color: 'var(--copper-700)', font: 'inherit', fontSize: 12.5, letterSpacing: '.04em',
        }}
      >
        + Ajouter un enfant à ce compte
      </button>
    );
  }

  return (
    <div style={{ marginTop: 8, border: '1px dashed var(--copper-500)', borderRadius: 3, padding: '12px 13px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="tr-grid tr-grid--2">
        <Field label="Son prénom">
          <Input value={prenom} onChange={(e) => setPrenom(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Son nom de famille">
          <Input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Le sien, à l’état civil" autoComplete="off" />
        </Field>
      </div>
      <Field label="Sa date de naissance">
        <DateEnClair value={naissance} onChange={setNaissance} ariaLabel="Naissance de l’enfant" max={todayISO()} />
      </Field>
      {erreur && <div className="trc-sub" style={{ color: 'var(--copper-700)' }}>{erreur}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <Button size="sm" onClick={poser}>Poser l’enfant sur le compte</Button>
        <Button variant="ghost" size="sm" onClick={() => { setOuvert(false); setErreur(''); }}>Annuler</Button>
      </div>
    </div>
  );
}

/* LA MODALE DE FUSION (14 août) — choisir l'autre fiche, lire qui survit et
   ce qui suit, confirmer. La règle ne se choisit pas à la main : la fiche au
   COMPTE survit toujours (un compte ne déménage pas) ; sans compte des deux
   côtés, celle que l'on tient ouverte. Deux comptes : refus motivé. */
function FusionModal({ client, onClose, onDone }: {
  client: Client;
  onClose: () => void;
  onDone: (survivantId: string) => void;
}) {
  const tetes = useBranchClients();
  const appts = useBranchAppointmentsAvecEssais();
  const [autreId, setAutreId] = useState('');
  const autre = autreId && autreId !== client.id ? tetes.find((c) => c.id === autreId) : undefined;
  const duo = autre ? survivantDe(client, autre) : null;
  const refus = duo && 'erreur' in duo ? duo.erreur : null;
  const paire = duo && !('erreur' in duo) ? duo : null;
  const nRdv = paire ? appts.filter((x) => x.clientId === paire.absorbee.id).length : 0;
  const directionIci = useEstDirection();

  const fusionner = async () => {
    if (!paire) return;
    /* LA BASE LE GARDE (0264, A4) : la fiche fondue s'efface, la direction seule. */
    if (refusAvantDEffacer(directionIci, 'clients', [paire.absorbee], Date.now())) { toast(REFUS_DE_LA_FUSION); return; }
    const ok = await demande({
      quoi: 'Fusion de deux fiches',
      titre: `Fondre « ${paire.absorbee.name} » dans « ${paire.survivant.name} » ?`,
      dit: `Son histoire suit : ${nRdv} rendez-vous rejoignent la fiche qui reste.`,
      scelle: 'Puis sa fiche s’efface. Ce geste ne se défait pas.',
      accepter: 'Fondre les deux fiches',
      refuser: 'Garder les deux',
      dur: true,
    });
    if (!ok) return;
    fusionnerFiches(paire.survivant.id, paire.absorbee.id);
    onDone(paire.survivant.id);
  };

  return (
    <Modal title="Fusionner deux fiches." onClose={onClose} width={520}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="trc-sub" style={{ margin: 0, lineHeight: 1.6 }}>
          Deux fiches pour une même personne, l’une porte l’histoire, l’autre est née
          d’une inscription. La fusion les fond en une seule : l’historique suit
          (rendez-vous, factures, bilans, famille, avoir), les points s’additionnent,
          la coquille s’efface.
        </p>
        <Field label={`Fondre « ${client.name} » avec…`}>
          <ClientPicker value={autreId} onChange={setAutreId} placeholder="Chercher son autre fiche (nom, téléphone)…" />
        </Field>

        {refus && (
          <div className="trc-sub" style={{ color: 'var(--copper-700)', lineHeight: 1.6 }}>{refus}</div>
        )}

        {paire && (
          <div style={{ border: '1px solid var(--hairline)', borderLeft: '3px solid var(--color-indigo)', borderRadius: 3, background: 'var(--surface-card)', padding: '12px 14px' }}>
            <div className="trc-sub" style={{ lineHeight: 1.7 }}>
              Fiche gardée : <b style={{ fontWeight: 600, color: 'var(--color-indigo)' }}>{paire.survivant.name}</b>
              {paire.survivant.authUserId
                ? ', elle porte le compte Ma Couronne, le compte ne déménage pas.'
                : ', celle que vous tenez ouverte.'}
              <br />
              Fiche fondue : <b style={{ fontWeight: 600 }}>{paire.absorbee.name}</b>
              {nRdv > 0 ? `, ses ${nRdv} rendez-vous suivent,` : ','} son téléphone, sa famille et
              son histoire passent sur la fiche gardée, puis elle s’efface.
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="copper" style={{ flex: 1 }} onClick={fusionner} disabled={!paire}>
            Fusionner
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function Customers() {
  /* LE NAVIGATEUR DE L'ÉCRAN — depuis le 14 septembre, les gestes WhatsApp
     mènent aux Conversations du Trône plutôt qu'à `wa.me`. */
  const navigate = useNavigate();
  const { branch, currency } = useBranch();
  const clients = useBranchClients();
  const appts = useBranchAppointmentsAvecEssais();
  const [invoices] = useInvoices();
  const [sessions] = useClientSessions();
  const byId = useServicesById();
  const [personas] = usePersonas();
  const today = todayISO();
  const location = useLocation();
  /* QUI VOIT LES PRIX (`voitLesPrix`, routes/index) : Dépensé et la bande
     « Ce qui presse » se taisent pour les autres. Les accès ne changent pas. */
  const monProfil = useMonProfil();
  const mesDomaines = useStore(staffAccessStore)[0][monProfil?.user_id ?? ''] ?? {};
  const prixVisibles = voitLesPrix(monProfil?.role, mesDomaines);
  /* « Encaisser » mène à la Caisse (les Portes du paiement, V6) : seulement pour qui l'ouvre. */
  const peutEncaisserIci = peutEncaisser(monProfil?.role, mesDomaines);
  /* CE QUI L'ATTEND (socle, lot 1) : rien tant que le lot 1 n'a pas atterri. */
  const actions = useActions();
  const maintenant = Date.now();
  const [colonnes, basculeColonne] = useColonnesEnPlus();
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const [colonnesOuvertes, setColonnesOuvertes] = useState(false);
  /* LA VUE GARDÉE (choix C10) : la recherche, le registre, les filtres et le
     tri reviennent au retour d'une fiche, même après un rafraîchissement. */
  const vueGardee = useMemo(() => reprendsLaVueGardee(), []);
  const vueDe = <T extends string>(cle: string, permis: readonly T[], defaut: T): T =>
    (typeof vueGardee[cle] === 'string' && (permis as readonly string[]).includes(vueGardee[cle] as string) ? vueGardee[cle] as T : defaut);

  const [seg, setSeg] = useState(() => (typeof vueGardee.seg === 'string' ? vueGardee.seg : 'Tous'));
  /* LE PALIER SE FILTRE COMME UN SEGMENT — 16 septembre 2026. « Mettre à
     jour la fiche des clientes selon leur rituel » : le palier n'est écrit
     nulle part, il se lit sur le carnet, la fiche le dit déjà. Ici on le
     rend lisible sans ouvrir cent fiches : une pastille par tête, et un
     filtre pour voir d'un coup qui est en Fondation, en Élévation, en
     Souveraineté, ou sans rituel honoré. */
  const [palierFiltre, setPalierFiltre] = useState<'Tous' | Palier | 'Sans rituel'>(
    () => vueDe<'Tous' | Palier | 'Sans rituel'>('palier', ['Tous', 'Sans rituel', ...LES_PALIERS], 'Tous'),
  );
  const [query, setQuery] = useState(() => (typeof vueGardee.query === 'string' ? vueGardee.query : ''));
  const [q, setQ] = useState(() => (typeof vueGardee.query === 'string' ? vueGardee.query.trim() : ''));
  const [sort, setSort] = useState<SortKey>(
    () => vueDe<SortKey>('sort', ['nom', 'modele', 'visite', 'depense', 'points', 'anniversaire'], 'nom'),
  );
  /* LE MODÈLE RANGE LE CARNET (26 août) — le barème des calibres, pour trier et
     regrouper les têtes par tranche de locks. Une tête sans comptage n'a pas de
     calibre : elle se range à part, à la fin, plutôt que d'être rangée de force
     dans une tranche qu'on ne lui a jamais mesurée. */
  const [bandsCrm] = useModelBands();
  const rangDuCalibre = useMemo(() => {
    const m = new Map<string, number>();
    sortedBands(bandsCrm).forEach((b, i) => m.set(b.id, i));
    return m;
  }, [bandsCrm]);
  /* LE REGROUPEMENT SUIT LA MARGE : sans elle, une cliente rangée « Nano »
     dans la liste serait facturée en Micro au comptoir, et les deux écrans se
     contrediraient sur la même tête. */
  const calibreDeLaTete = (c: Client) => calibreDeLaTeteAvecMarge(c.lockCount, bandsCrm, c.margeCalibre);
  const groupeDeLaTete = (c: Client): string => {
    const b = calibreDeLaTete(c);
    return b ? (b.name?.trim() || bandRange(b, bandsCrm)) : 'Modèle non compté';
  };
  const [focus, setFocus] = useState<Focus>(
    () => vueDe<Focus>('focus', ['aucun', 'nouvelles', 'anniversaires', 'enligne', 'prixconvenu', 'bilans'], 'aucun'),
  );
  /* Un second clic sur la même carte referme — sinon il faudrait chercher par où
     revenir. Et les anniversaires se rangent d'office du plus proche au plus
     lointain : sur cette liste-là, c'est la seule question qu'on se pose. Le
     tri reste visible dans le sélecteur, donc modifiable. */
  const ouvrirFocus = (f: Exclude<Focus, 'aucun'>) => {
    setFocus((prev) => (prev === f ? 'aucun' : f));
    if (f === 'anniversaires' && focus !== 'anniversaires') setSort('anniversaire');
    else if (focus === 'anniversaires' && sort === 'anniversaire') setSort('nom');
  };
  /* LA FICHE EST UNE PAGE, À SON ADRESSE (1er décembre 2026, choix C11).
     `?id=` ouvrait le tiroir depuis Trouver, les Conversations, la cloche ;
     il ouvre maintenant la page de la fiche, et un clic sur une ligne l'écrit
     dans l'adresse. Le retour du navigateur ramène donc à la liste, telle
     qu'on l'a laissée (la vue gardée, et la position).

     `depuisLaListe` compte les fiches ouvertes depuis la liste (une fiche de
     membre ouverte depuis une autre en ajoute une) : « ‹ Clientes » recule
     d'autant, et une fiche ouverte depuis ailleurs revient à la liste. */
  const [params, setParams] = useSearchParams();
  const selId = params.get('id');
  const depuisLaListe = Number((location.state as { depuisLaListe?: number } | null)?.depuisLaListe ?? 0) || 0;
  const ouvreLaFiche = (id: string) => {
    gardeLaPositionDeLaListe();
    navigate(`/customers?id=${encodeURIComponent(id)}`, { state: { depuisLaListe: 1 } });
  };
  const ouvreUneAutreFiche = (id: string) =>
    navigate(`/customers?id=${encodeURIComponent(id)}`, { state: { depuisLaListe: depuisLaListe > 0 ? depuisLaListe + 1 : 0 } });
  const fermeLaFiche = () => {
    if (depuisLaListe > 0) navigate(-depuisLaListe);
    else navigate('/customers');
  };
  useEffect(() => {
    /* UN FOCUS DEMANDÉ PAR L'ADRESSE — « les 38 bilans à remettre doivent
       mener exactement aux 38 » (Yéman). Le Tableau de bord ouvre le carnet
       déjà resserré sur ces têtes-là. */
    const f = params.get('focus');
    if (f === 'bilans') setFocus('bilans');
  }, [params]);
  const [intake, setIntake] = useState(false);
  /* Les civilités à poser (28 octobre 2026) : la même fenêtre que dans l'Assistant Maison. */
  const [civilites, setCivilites] = useState(false);
  /* `?nouvelle=1` — le « + Cliente » de la barre du haut (20 octobre 2026)
     ouvre la fiche d'ajout. Le paramètre s'efface aussitôt : un
     rafraîchissement ne la rouvre pas, un second toucher la rouvre bien. */
  useEffect(() => {
    if (params.get('nouvelle') !== '1') return;
    setIntake(true);
    const reste = new URLSearchParams(params);
    reste.delete('nouvelle');
    setParams(reste, { replace: true });
  }, [params, setParams]);
  /* `?audience=` — « Voir les N » de l'Audience du Marketing (21 octobre
     2026). Le registre montre alors exactement les têtes du même juge
     (`audiences-pur`), sans quoi le chiffre de là-bas mentirait ici. */
  const [audienceVue, setAudienceVue] = useState<string | null>(null);
  useEffect(() => {
    const a = params.get('audience');
    if (a && estUneAudienceConnue(a)) setAudienceVue(a);
  }, [params]);
  const { base: baseDesAudiences, ctx: ctxDesAudiences } = useAudiences();
  const membresDeLAudienceVue = useMemo(
    () => (audienceVue ? membresDeLAudience(audienceVue, baseDesAudiences, ctxDesAudiences) : null),
    [audienceVue, baseDesAudiences, ctxDesAudiences],
  );
  const fermeLAudience = () => {
    setAudienceVue(null);
    if (params.get('audience')) {
      const reste = new URLSearchParams(params);
      reste.delete('audience');
      setParams(reste, { replace: true });
    }
  };
  /* La file des enfants declares depuis Ma Couronne, en attente de la Maison. */
  const [fileEnfants, setFileEnfants] = useState(false);
  const [declarations] = useEnfantsDeclares();
  const aValider = enAttente(declarations, branch.id);

  /* ----- Registres — La Maison, la Diaspora, les clientes de passage ----- */
  const [view, setView] = useState<'maison' | 'diaspora' | 'passage' | 'visiteur' | 'sortie' | 'payeurs'>(
    () => vueDe<'maison' | 'diaspora' | 'passage' | 'visiteur' | 'sortie' | 'payeurs'>('view', ['maison', 'diaspora', 'passage', 'visiteur', 'sortie', 'payeurs'], 'maison'),
  );
  /* La vue se garde à chaque geste (sessionStorage, par onglet du poste). */
  useEffect(() => {
    gardeLaVueDuPoste({ query, view, seg, palier: palierFiltre, sort, focus });
  }, [query, view, seg, palierFiltre, sort, focus]);
  const [diaQ, setDiaQ] = useState('');

  /* Le segment « Diaspora » doit exister dans la liste proposée aux fiches et à la
     nouvelle cliente — garanti au premier GESTE (ouverture du registre, ajout),
     jamais au montage, pour ne pas écraser une hydratation en cours. */
  const ensureDiasporaSegment = () =>
    segmentsStore.set((prev) => (prev.some((s) => s.trim().toLowerCase() === 'diaspora') ? prev : [...prev, DIASPORA]));
  /* OUVRIR LE REGISTRE NE CREE PLUS LE SEGMENT : plus personne ne l'ecrit, et
     le faire apparaitre dans la liste des segments reoffrirait le second
     interrupteur qu'on vient de retirer. */
  const openDiaspora = () => setView('diaspora');
  /* LE REGISTRE ECRIT LE CHAMP, COMME PARTOUT — 6 septembre 2026. Il posait le
     SEGMENT, et lui seul : une tete marquee depuis sa fiche ou depuis « A
     faire » (qui ecrivent le champ) apparaissait bien dans ce registre, mais
     « Retirer » ne la retirait pas — il n'effacait qu'un segment qu'elle
     n'avait jamais porte, et le clic avait l'air mort.

     ON POSE DONC LE CHAMP, et l'on RETIRE LES DEUX : c'est la seule facon
     qu'un interrupteur eteigne ce qu'un autre a allume. Le segment reste
     accepte en lecture, pour les fiches marquees avant aujourd'hui. */
  const addToDiaspora = (c: Client) => {
    clientsStore.set((prev) => prev.map((x) => (x.id === c.id ? { ...x, diaspora: true } : x)));
  };
  const removeFromDiaspora = (c: Client) =>
    clientsStore.set((prev) => prev.map((x) => (x.id === c.id
      ? { ...x, diaspora: undefined, segments: x.segments.filter((s) => s.trim().toLowerCase() !== 'diaspora') }
      : x)));

  /* LES REGISTRES SONT DISJOINTS : une cliente Diaspora quitte entièrement la
     liste de La Maison (nom compris) — elle ne vit que dans son registre. Une
     cliente de passage aussi, et pour une raison plus forte encore : elle n'est
     pas une relation, et tant qu'elle figure parmi les têtes de la Maison, tout
     ce qui se compte par tête ment un peu plus à chaque venue.

     LA MARQUE PRIME SUR LA DIASPORA — une passante étrangère est d'abord une
     passante ; l'inverse la ferait relancer comme une cliente installée. */
  const passageClients = useMemo(() => clients.filter(estDePassage), [clients]);
  /* LES VISITEURS — un compte ouvert sur Ma Couronne, aucune venue. Ils ne sont
     pas des clientes : les laisser dans « La Maison » gonflait les têtes
     couronnées à chaque inscription et écrasait la rétention (11 août). Ils ont
     leur registre, et deviennent des têtes le jour où ils s'assoient. */
  const venues = useMemo(() => tetesVenues(appts), [appts]);
  const visiteurClients = useMemo(() => clients.filter((c) => estVisiteur(c, venues)), [clients, venues]);
  /* LA MAISON = les couronnées ET les membres de famille pas encore assis
     (les enfants déclarés — Ezra, Togni, Tobi… — disparaissaient chez les
     Visiteurs, 12 août). Le compteur des têtes couronnées, lui, ne bouge pas. */
  const passageCount = passageClients.length;
  const visiteurCount = visiteurClients.length;
  /* LES PAYEURS — 18 décembre 2026 : ceux qui règlent pour les siens sans se
     coiffer (`payeuseSeulement`). Ils n'entraient dans aucun registre et ne
     sortaient que par la recherche ; une mère, un mari. Voir payeurs-pur. */
  const payeurClients = useMemo(() => clients.filter(reglePourLesSiens), [clients]);
  const payeurCount = payeurClients.length;
  const [famillesDuCarnet] = useFamilies();
  const lignesPayeurs = useMemo(() => lignesDesPayeurs(clients, famillesDuCarnet, today), [clients, famillesDuCarnet, today]);

  /* ── LES DEUX GESTES DE LA RUBRIQUE ────────────────────────────────
     « La ramener » POSE UN VERROU, il ne se contente pas d'effacer la marque :
     sans lui, la fiche ressortirait à la passe suivante puisque le carnet dit
     toujours la même chose, et un bouton qui s'annule tout seul est pire que
     pas de bouton. Il relâche aussi `locksDefaits`, sinon cinq portes
     continueraient de la taire pendant que le registre la montre. */
  const ramenerDansLaMaison = (c: Client) => {
    clientsStore.set((prev) => prev.map((x) => (x.id === c.id
      ? { ...x, resteDeLaMaison: true, ...RELACHE_SANS_LOCKS }
      : x)));
  };

  /* LE STUDIO, POUR CELLES QUI N'ONT PLUS DE LOCKS — et pour elles seulement.
     Celle qui dort en porte encore : lui proposer des tresses reviendrait à
     lui dire qu'on a renoncé à sa couronne.

     LE MESSAGE S'OUVRE DANS WHATSAPP, IL NE PART PAS. Rien ne quitte la Maison
     sans qu'une main l'ait relu : c'est un brouillon, pas un envoi. La devise
     est posée PAR LE CODE (`signeLeMessage`), jamais retapée. */
  const proposerLeStudio = (c: Client) => {
    /* « Madame Naffi » (relecture du 10 octobre 2026) : le brouillon part
       vers elle, il dit sa civilité comme tout message de la Maison. */
    const texte = signeLeMessage(
      `Bonjour ${appelDe(c)},\n\n`
      + 'Vos cheveux sont libres, et c’est une belle saison qui commence. Profitez-en pleinement.\n\n'
      + 'La Maison reste à vos côtés pour eux : les soins du cheveu afro, les twists, '
      + 'les extensions et les coiffures des grands jours.\n\n'
      /* L'ACCROCHE — une remise de 20 % sur la prochaine prestation.
         ELLE EST ANNONCÉE ICI, ELLE N'EST POSÉE NULLE PART : aucun
         coefficient ne se règle tout seul depuis un brouillon, et une
         remise qu'un message accorde sans que la fiche le sache serait
         découverte au comptoir, devant la cliente. Si elle revient, la
         Maison l'applique à la main (Juste Prix, ou un prix ferme). */
      + 'Pour marquer ce nouveau départ, la Maison vous offre 20 % sur votre prochaine prestation.\n\n'
      + 'Nous restons à votre disposition.',
    );
    /* ON NE SORT PAS DU TRÔNE (14 septembre) : le mot voyage jusqu'à sa
       conversation, où il se relit avant de partir — et où la Maison en
       gardera la trace, ce que `wa.me` ne faisait pas. */
    navigate(cheminDeLaConversation(c.phone, texte) ?? '/conversations');
  };
  /* Mémoïsés — deux filtres de plus sur toute la base à chaque frappe de la
     recherche ne payaient que deux compteurs. */

  /* Candidates à l'ajout : clientes de la maison PAS encore dans la liste. */
  const diaCandidates = useMemo(() => {
    const t = diaQ.trim().toLowerCase();
    if (!t) return [];
    const td = digitsOf(t);
    return clients
      .filter((c) => !isDiaspora(c) && !horsDesTetes(c))
      .filter((c) => c.name.toLowerCase().includes(t) || (td !== '' && (digitsOf(c.phone).includes(td) || (c.phone2 ? digitsOf(c.phone2).includes(td) : false))))
      .slice(0, 8);
  }, [clients, diaQ]);

  /* Recherche vivante — légèrement différée pour rester fluide sur les grandes maisons. */
  useEffect(() => {
    const t = window.setTimeout(() => setQ(query.trim().toLowerCase()), 180);
    return () => window.clearTimeout(t);
  }, [query]);

  /* La présence Ma Couronne se rafraîchit toute seule (battement de 30 s). */
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 30000);
    return () => window.clearInterval(t);
  }, []);

  const personaName = (id: string) => personas.find((p) => p.id === id)?.name ?? 'À classer';

  const apptsOf = (id: string) => appts.filter((a) => a.clientId === id);
  /* UNE LECTURE PAR TÊTE, LE MÊME JUGE QUE LA FICHE ET MA COURONNE. Les
     rendez-vous sont groupés une fois : cent têtes fois trois mille rituels
     se filtrent mal, se lisent bien. */
  const [reglagesDesPaliers] = useSettings();
  const palierParTete = useMemo(() => {
    const parTete = new Map<string, Appointment[]>();
    for (const a of appts) {
      if (!a.clientId) continue;
      const l = parTete.get(a.clientId);
      if (l) l.push(a); else parTete.set(a.clientId, [a]);
    }
    const auj = jourLocal();
    const lectures = new Map<string, PalierDeLaCliente>();
    for (const c of clients) lectures.set(c.id, palierDuCarnet(c, parTete.get(c.id) ?? [], byId, auj, reglagesDesPaliers.paliers));
    return lectures;
  }, [appts, clients, byId, reglagesDesPaliers.paliers]);

  const predictNext = (id: string): Cadence => predictNextVisit(appts, clients, id, today);

  /* Chiffres de la maison par cliente : dépense à vie (rituels honorés au net
     + factures payées hors règlements de RDV, pour ne rien compter deux fois)
     et dernière visite. */
  const stats = useMemo(() => {
    const linked = new Set<string>();
    for (const a of appts) if (a.invoiceId) linked.add(a.invoiceId);
    /* `last` : son DERNIER RENDEZ-VOUS honoré, entier (1er décembre 2026,
       « plutôt besoin d'info de son dernier RDV », Yéman) : la liste en dit
       la date, les gestes et la main. Deux venues le même jour : la plus
       tardive. */
    const m = new Map<string, { spend: number; lastISO: string | null; last: Appointment | null }>();
    for (const c of clients) m.set(c.id, { spend: 0, lastISO: null, last: null });
    for (const a of appts) {
      if (a.status !== 'honoré') continue;
      /* LA DÉPENSE SUIT L'ARGENT, LA VISITE SUIT LA TÊTE. Un rituel offert
         compte dans la dépense de celle qui l'a payé, mais la dernière venue
         reste celle de la cliente qui s'est assise — c'est son parcours. */
      const paye = m.get(apptPayeurId(a));
      if (paye) paye.spend += apptNetXof(a, byId);
      const vue = m.get(a.clientId);
      if (vue && (!vue.lastISO || a.date > vue.lastISO)) vue.lastISO = a.date;
      if (vue && (!vue.last || a.date > vue.last.date || (a.date === vue.last.date && (a.time ?? '') > (vue.last.time ?? '')))) vue.last = a;
    }
    for (const inv of invoices) {
      const s = m.get(inv.clientId);
      if (!s) continue;
      if (inv.kind === 'facture' && inv.status === 'payée' && !linked.has(inv.id)
        && !inv.lines.some((l) => l.label.startsWith('Règlement ·'))) {
        s.spend += invoiceTotal(inv);
      }
    }
    return m;
  }, [clients, appts, invoices, byId]);

  /* ══ LES INACTIVES — LA CINQUIÈME RUBRIQUE · 11 septembre 2026 ═══
     « Elles n'ont plus de locks, donc ce ne sont plus des clientes de
     l'atelier MND. Il faut les sortir et leur créer une rubrique » (Yéman).

     LE JUGE EST `raisonDeLaSortie` (shared/clients.ts), et il est seul : le
     registre liste, les compteurs cessent de compter, les relances se taisent.
     Trois lectures donneraient trois vérités, et un compteur qui annonce 1
     quand la Maison en reconnaît cinquante — c'est exactement ce qu'avait fait
     la Diaspora au mois d'août.

     LE REGISTRE NE PREND QUE DES TÊTES DE LA MAISON. Une passante n'a jamais
     été une relation, une visiteuse ne s'est jamais assise : sortir de la
     Maison suppose d'y être entrée, et leurs registres les tiennent déjà. */
  const sortiesParTete = useMemo(
    () => sortiesDeLaMaison(clients, appts, todayISO()),
    [clients, appts],
  );

  const sortieClients = useMemo(
    () => clients.filter((c) => sortiesParTete.has(c.id)),
    [clients, sortiesParTete],
  );
  const sortieCount = sortieClients.length;
  const sansLocksCount = useMemo(
    () => [...sortiesParTete.values()].filter((r) => r === 'sans-locks').length,
    [sortiesParTete],
  );

  /* LES REGISTRES RESTENT DISJOINTS — une sortie quitte « La Maison », nom
     compris, sinon elle s'afficherait deux fois et le compteur mentirait une
     troisième. */
  const maisonClients = useMemo(
    () => clients.filter((c) => estDeLaMaison(c, venues) && !isDiaspora(c) && !sortiesParTete.has(c.id)),
    [clients, venues, sortiesParTete],
  );
  /* LES SORTIES NE COMPTENT PLUS. C'était le but de toute l'affaire : une
     tête partie gonflait les têtes couronnées et écrasait la rétention sans
     qu'il se soit rien passé dans la Maison. */
  const { tetesCount, diasporaCount } = useMemo(() => ({
    tetesCount: clients.filter((c) => estCouronnee(c, venues) && !sortiesParTete.has(c.id)).length,
    diasporaCount: clients.filter((c) => isDiaspora(c) && estCouronnee(c, venues) && !sortiesParTete.has(c.id)).length,
  }), [clients, venues, sortiesParTete]);

  /* Qui est sur Ma Couronne en ce moment. */
  const onlineIds = useMemo(() => {
    void tick;
    const set = new Set<string>();
    for (const s of sessions) if (isOnline(s)) set.add(s.clientId);
    return set;
  }, [sessions, tick]);

  /* Indicateurs de tête de page. Ils comptent des TÊTES : les clientes de
     passage en sont exclues, sans quoi « Nouvelles ce mois » monterait à chaque
     inconnue reçue et ne dirait plus rien de ce que la Maison a gagné. Leur
     argent et leur travail comptent ailleurs — Synthèse, Bilan, production. */
  const monthKey = today.slice(0, 7);
  const tetes = useMemo(() => clients.filter((c) => estCouronnee(c, venues)), [clients, venues]);
  /* UNE SEULE SOURCE POUR LE CHIFFRE ET POUR LA LISTE. La carte compte, le clic
     filtre : si les deux s'écrivaient séparément, ils finiraient par diverger, et
     un compteur qui ne mène pas exactement à ce qu'il compte fait douter de tous
     les autres. On garde donc les TÊTES, pas leur nombre. */
  const tetesNouvelles = useMemo(
    () => tetes.filter((c) => (c.since ?? '').slice(0, 7) === monthKey),
    [tetes, monthKey],
  );
  const tetesAnniversaire = useMemo(
    () => tetes.filter((c) => c.birthday && bdayInfo(c.birthday).daysUntil <= 30),
    [tetes],
  );
  const tetesEnLigne = useMemo(() => clients.filter((c) => onlineIds.has(c.id)), [clients, onlineIds]);
  /* LES SÉANCES QUI ATTENDENT LEUR BILAN, puis leurs têtes. Le juge est celui
     du Tableau de bord (`seancesSansBilan`) : le carnet redit son nombre. */
  const [bilansDuCarnet] = useBilans();
  const seancesSansBilanDuJour = useMemo(
    () => seancesSansBilan(appts, bilansDuCarnet, todayISO()),
    [appts, bilansDuCarnet],
  );
  const tetesBilan = useMemo(() => {
    const ids = new Set(seancesSansBilanDuJour.map((a) => a.clientId));
    return clients.filter((c) => ids.has(c.id));
  }, [clients, seancesSansBilanDuJour]);
  const newThisMonth = tetesNouvelles.length;
  const bdaySoonCount = tetesAnniversaire.length;
  const onlineCount = tetesEnLigne.length;
  const passageThisMonth = passageClients.filter((c) => (c.since ?? '').slice(0, 7) === monthKey).length;

  /* LES TÊTES QUI PORTENT UN ACCORD — tous registres confondus. Un prix convenu
     ne connaît pas la frontière entre La Maison, la Diaspora et le passage : il
     a été consenti à une personne, où qu'elle soit rangée. Les filtrer par
     registre ferait mentir le compteur, comme les anniversaires avant lui. */
  const tetesPrixConvenu = useMemo(
    () => clients.filter(aUnPrixConvenu),
    [clients],
  );

  /* Chips de segments de La Maison : comptées HORS Diaspora (registres disjoints). */
  const segments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of maisonClients) for (const s of c.segments) counts.set(s, (counts.get(s) ?? 0) + 1);
    return [{ label: 'Tous', count: maisonClients.length }, ...[...counts].map(([label, count]) => ({ label, count }))];
  }, [maisonClients]);
  const chipsDePalier = useMemo(() => {
    const n = (p: Palier | null) => maisonClients.filter((c) => (palierParTete.get(c.id)?.palier ?? null) === p).length;
    return [
      { label: 'Tous' as const, count: maisonClients.length },
      ...LES_PALIERS.map((p) => ({ label: p, count: n(p) })),
      { label: 'Sans rituel' as const, count: n(null) },
    ];
  }, [maisonClients, palierParTete]);

  const filtered = useMemo(() => {
    /* LE FOCUS PASSE AVANT LES REGISTRES. Il reprend exactement la population de
       la carte cliquée — sans quoi « 3 anniversaires » afficherait deux lignes
       parce que la troisième est de la Diaspora, et le chiffre mentirait. */
    /* L'AUDIENCE DU MARKETING passe avant tout (21 octobre 2026) : « Voir les
       38 » montre les 38 du même juge, registres et segments mis de côté. */
    /* SAUF LA RECHERCHE (1er décembre 2026, choix C10) : dès qu'on tape, elle
       cherche dans TOUTES les clientes, sans tenir compte du registre affiché,
       des segments, des paliers ni d'un focus. On cherchait Houéfa dans La
       Maison quand elle était rangée De passage : « aucune cliente ». */
    const base = rechercheEnCours(q) ? clients : membresDeLAudienceVue ? membresDeLAudienceVue : focus === 'nouvelles'
      ? tetesNouvelles
      : focus === 'anniversaires'
        ? tetesAnniversaire
        : focus === 'enligne'
          ? tetesEnLigne
          : focus === 'prixconvenu'
            ? tetesPrixConvenu
            : focus === 'bilans'
              ? tetesBilan
            : view === 'passage'
            ? passageClients
            : view === 'payeurs'
            ? payeurClients
            : view === 'sortie'
            ? sortieClients
            : view === 'visiteur'
              ? visiteurClients
              : view === 'diaspora'
                ? clients.filter((c) => isDiaspora(c) && estCouronnee(c, venues) && !sortiesParTete.has(c.id))
                : maisonClients;
    const filtres = !rechercheEnCours(q) && !membresDeLAudienceVue && focus === 'aucun' && view === 'maison';
    let list = filtres && seg !== 'Tous'
      ? base.filter((c) => c.segments.includes(seg))
      : base;
    if (filtres && palierFiltre !== 'Tous') {
      list = list.filter((c) => (palierParTete.get(c.id)?.palier ?? 'Sans rituel') === palierFiltre);
    }
    /* La règle pure (`recherche-des-clientes-pur`) : sans accents ni
       majuscules, le prénom d'usage, et le numéro avec ou sans indicatif,
       avec ou sans le « 01 », dans le premier comme dans le second. */
    if (q) {
      list = list.filter((c) => laClienteRepond(c, q));
    }
    const st = (id: string) => stats.get(id);
    const arr = [...list];
    if (sort === 'nom' || (sort === 'depense' && !prixVisibles)) arr.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    /* PAR MODÈLE — les calibres dans l'ordre du barème (du plus fin au plus
       fourni), et dans chaque calibre le comptage décroissant, puis le nom. Les
       têtes jamais comptées ferment la marche : elles n'ont pas de calibre, et
       leur en inventer un fausserait le prix qu'on leur annonce. */
    else if (sort === 'modele') {
      const rang = (c: Client) => {
        const b = calibreDeLaTete(c);
        return b ? (rangDuCalibre.get(b.id) ?? 998) : 999;
      };
      arr.sort((a, b) => rang(a) - rang(b)
        || (b.lockCount ?? 0) - (a.lockCount ?? 0)
        || a.name.localeCompare(b.name, 'fr'));
    }
    else if (sort === 'visite') arr.sort((a, b) => (st(b.id)?.lastISO ?? '').localeCompare(st(a.id)?.lastISO ?? ''));
    else if (sort === 'depense') arr.sort((a, b) => (st(b.id)?.spend ?? 0) - (st(a.id)?.spend ?? 0));
    else if (sort === 'points') arr.sort((a, b) => (b.loyaltyPoints ?? 0) - (a.loyaltyPoints ?? 0));
    /* Le plus proche d'abord : sur une liste d'anniversaires, c'est la seule
       question qu'on se pose. Une tête sans date part à la fin. */
    else if (sort === 'anniversaire') {
      arr.sort((a, b) => (a.birthday ? bdayInfo(a.birthday).daysUntil : 9999)
        - (b.birthday ? bdayInfo(b.birthday).daysUntil : 9999));
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, maisonClients, passageClients, payeurClients, tetesNouvelles, tetesAnniversaire, tetesEnLigne,
    focus, seg, q, sort, stats, view, bandsCrm, rangDuCalibre, palierFiltre, palierParTete, membresDeLAudienceVue, prixVisibles]);

  /* ── LE GESTE GROUPÉ (26 août) ────────────────────────────────────
     Quatorze têtes à remettre « de passage » après un ménage du carnet, c'est
     quatorze fiches à ouvrir. On coche, et la Maison écrit une fois.

     DEUX GARDES : le mode ne s'allume qu'à la demande (le registre se lit bien
     plus souvent qu'il ne se coche), et l'écriture nomme ce qu'elle va faire,
     sur combien de têtes, avant de le faire. */
  const [selMode, setSelMode] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const basculeSelection = (id: string) => setSelection((prev) => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const quitterSelection = () => { setSelMode(false); setSelection(new Set()); };
  const marquerEnLot = async (dePassage: boolean) => {
    const ids = [...selection];
    if (ids.length === 0) return;
    const noms = clients.filter((c) => selection.has(c.id)).map((c) => c.name);
    const apercu = noms.slice(0, 6).join(', ') + (noms.length > 6 ? `, et ${noms.length - 6} autre${noms.length - 6 > 1 ? 's' : ''}` : '');
    const verbe = dePassage ? 'Marquer « de passage »' : 'Couronner';
    const ok = await demande({
      quoi: `Geste sur ${ids.length} tête${ids.length > 1 ? 's' : ''}`,
      titre: `${verbe} ${ids.length} tête${ids.length > 1 ? 's' : ''} ?`,
      dit: dePassage
        ? 'Elles sortent des têtes actives, de la rétention et des relances. Leur argent et leur travail restent comptés.'
        : 'Elles redeviennent des clientes de la Maison, comptées dans la rétention et les relances.',
      suite: apercu,
      accepter: dePassage ? `Marquer les ${ids.length}` : `Couronner les ${ids.length}`,
      refuser: 'Ne rien changer',
      dur: dePassage,
    });
    if (!ok) return;
    clientsStore.set((prev) => prev.map((c) => (selection.has(c.id)
      /* Le témoin se pose dans les deux sens : la Maison retient qu'elles ont
         porté la marque, et le geste inverse leur reste ouvert. */
      ? { ...c, dePassage: dePassage ? true : undefined, futDePassage: true }
      : c)));
    toast(`${ids.length} tête${ids.length > 1 ? 's' : ''} ${dePassage ? 'remise' : 'couronnée'}${ids.length > 1 ? 's' : ''}.`);
    quitterSelection();
  };

  /* SANS LOCKS, EN LOT — 20 novembre 2026. « Les clientes qui ont défait leurs
     locks, je veux les rendre inactives […] il y a des Gbàtà ou des locks
     défaits ailleurs » (Yéman). Le carnet sort seul celles qui ont défait au
     fauteuil ; celles qui ont défait ailleurs, la Maison le sait de vive voix,
     et les cocher une à une dans leur fiche serait le même ménage que pour
     « de passage ». La marque est datée du jour : seule une création honorée
     après la ramène. */
  const marquerSansLocksEnLot = async () => {
    const ids = [...selection];
    if (ids.length === 0) return;
    const noms = clients.filter((c) => selection.has(c.id)).map((c) => c.name);
    const apercu = noms.slice(0, 6).join(', ') + (noms.length > 6 ? `, et ${noms.length - 6} autre${noms.length - 6 > 1 ? 's' : ''}` : '');
    const ok = await demande({
      quoi: `Geste sur ${ids.length} tête${ids.length > 1 ? 's' : ''}`,
      titre: `${ids.length} tête${ids.length > 1 ? 's' : ''} sans locks ?`,
      dit: 'Elles ont défait leurs locks, ici ou ailleurs. Elles passent aux Inactives : hors des clientes actives, de la rétention et des relances. Leur argent et leur histoire restent comptés, et une nouvelle création les ramène toutes seules.',
      suite: apercu,
      accepter: `Passer les ${ids.length} aux Inactives`,
      refuser: 'Ne rien changer',
      dur: true,
    });
    if (!ok) return;
    const marque = marqueSansLocks(todayISO());
    clientsStore.set((prev) => prev.map((c) => (selection.has(c.id) ? { ...c, ...marque } : c)));
    toast(`${ids.length} tête${ids.length > 1 ? 's' : ''} sans locks, aux Inactives.`);
    quitterSelection();
  };

  /* Les têtes par calibre, comptées UNE fois — l'en-tête de groupe le dit, et
     le recompter à chaque ligne coûterait un balayage complet par ligne. */
  const comptesParCalibre = useMemo(() => {
    const m = new Map<string, number>();
    if (sort !== 'modele') return m;
    for (const c of filtered) {
      const g = groupeDeLaTete(c);
      m.set(g, (m.get(g) ?? 0) + 1);
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sort, bandsCrm]);

  /* LE PROCHAIN RENDEZ-VOUS POSÉ, avec son heure (« Aujourd'hui · 14:00 ») :
     le plus proche à venir, ni annulé ni honoré. Sans lui, la liste dit la
     date estimée d'après son rythme (`predictNextVisit`), comme avant. */
  const prochainParTete = useMemo(() => {
    const m = new Map<string, Appointment>();
    for (const a of appts) {
      if (!a.clientId || a.date < today || a.status === 'annulé' || a.status === 'honoré') continue;
      const d = m.get(a.clientId);
      if (!d || a.date < d.date || (a.date === d.date && timeToMin(a.time) < timeToMin(d.time))) m.set(a.clientId, a);
    }
    return m;
  }, [appts, today]);

  /* LES COLONNES DE LA LISTE : cinq par défaut, les autres derrière
     « Colonnes » (gardées par poste). Dépensé ne s'offre qu'à qui voit les
     prix. La colonne des gestes ne vit que dans les registres qui en ont
     (Diaspora : Retirer ; Inactives : Studio, La ramener). */
  const enRecherche = rechercheEnCours(q);
  const avecGestes = (view === 'diaspora' || view === 'sortie') && !enRecherche;
  const grille = [
    'minmax(0, 1.55fr)', 'minmax(0, 1.25fr)', 'minmax(0, .75fr)', 'minmax(0, 1.3fr)', 'minmax(0, .95fr)',
    ...(colonnes.persona ? ['minmax(0, .7fr)'] : []),
    ...(colonnes.points ? ['64px'] : []),
    ...(prixVisibles && colonnes.depense ? ['minmax(0, .8fr)'] : []),
    ...(colonnes.locks ? ['96px'] : []),
    ...(avecGestes ? ['84px'] : []),
  ].join(' ');
  const colonnesEnPlus = (Object.keys(NOM_DES_COLONNES) as (keyof ColonnesEnPlus)[]).filter((k) => k !== 'depense' || prixVisibles);
  /* CE QUI FILTRE SE DIT, et se défait d'un geste. */
  const filtresActifs = [
    view !== 'maison' ? ({ diaspora: 'Diaspora', passage: 'De passage', visiteur: 'Visiteurs', sortie: 'Inactives', payeurs: 'Payeurs' } as const)[view] : '',
    view === 'maison' && seg !== 'Tous' ? `Segment ${seg}` : '',
    view === 'maison' && palierFiltre !== 'Tous' ? `Palier ${palierFiltre}` : '',
  ].filter(Boolean);
  const nFiltres = filtresActifs.length + (focus !== 'aucun' ? 1 : 0);
  const registreDe = (c: Client): string => (sortiesParTete.has(c.id) || horsDesTetes(c) ? '' : isDiaspora(c) ? 'Diaspora' : estVisiteur(c, venues) ? 'Visiteur' : '');

  /* AU RETOUR D'UNE FICHE, la liste reprend sa place ; une fiche s'ouvre en
     haut de page. */
  useLayoutEffect(() => {
    if (selId) enHautDeLaPage(); else rendsLaPositionDeLaListe();
  }, [selId]);

  if (selId) {
    const selected = clients.find((c) => c.id === selId) ?? null;
    return selected ? (
      <Customer360
        key={selected.id}
        client={selected}
        personaName={personaName(selected.persona)}
        onClose={fermeLaFiche}
        onOpen={ouvreUneAutreFiche}
        appts={apptsOf(selected.id)}
        byId={byId}
        predicted={predictNext(selected.id)}
        prixVisibles={prixVisibles}
        peutEncaisserIci={peutEncaisserIci}
      />
    ) : (
      <div className="trv-lafiche">
        <div className="trv-lafiche__retour">
          <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" onClick={fermeLaFiche}>‹ Clientes</button>
        </div>
        <div className="trc-empty">Cette fiche n’est pas dans cette maison, ou elle a été archivée.</div>
      </div>
    );
  }

  return (
    <div className="mnd-rise trv-cl">
      <PageHead
        eyebrow={`${tetesCount} têtes couronnées · ${clients.length} fiches`}
        title="Clientes."
        actions={(
          <>
            {clients.some((c) => !c.archived && estMuette(c)) && (
              <Button variant="ghost" onClick={() => setCivilites(true)}>Civilités à poser ({clients.filter((c) => !c.archived && estMuette(c)).length})</Button>
            )}
            <Button variant="indigo" onClick={() => setIntake(true)}>+ Nouvelle cliente</Button>
          </>
        )}
      />

      {/* LES ENFANTS QUI ATTENDENT. Un parent a déclaré depuis Ma Couronne ; tant
          que la Maison n'a pas regardé, l'enfant n'existe pas et n'ouvre aucun
          accès. Une file qu'on ne voit pas est une file qu'on ne traite pas —
          elle s'annonce donc en haut de l'écran des clientes, pas dans un tiroir. */}
      {aValider.length > 0 && (
        <div
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 14, flexWrap: 'wrap', marginBottom: 16,
            background: 'var(--copper-50)', border: '1px solid var(--copper-300)',
            borderLeft: '3px solid var(--color-copper)', borderRadius: 'var(--radius-md)',
            padding: '13px 16px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>
              {aValider.length === 1
                ? 'Un enfant déclaré attend votre accord.'
                : `${aValider.length} enfants déclarés attendent votre accord.`}
            </div>
            <div className="trc-sub" style={{ marginTop: 2 }}>
              Tant que vous n’avez pas regardé, aucune fiche n’est créée et le parent n’a accès à rien.
            </div>
          </div>
          <Button variant="copper" size="sm" onClick={() => setFileEnfants(true)}>Examiner</Button>
        </div>
      )}
      {fileEnfants && <FileEnfants onClose={() => setFileEnfants(false)} />}

      {/* LA RECHERCHE AU PREMIER PLAN (1er décembre 2026, choix C10) : le nom
          ou le téléphone, et à côté seulement trois portes. Ce qui triait la
          liste (registres, segments, paliers, indicateurs) vit derrière
          « Filtrer » ; ce qui l'élargissait (points, dépensé, locks, persona),
          derrière « Colonnes ». */}
      <div className="trc-toolbar trv-cl-barre">
        <div className="trc-searchwrap">
          <Search size={17} aria-hidden="true" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom ou téléphone"
            aria-label="Chercher une cliente par nom ou téléphone"
          />
          {query && (
            <button type="button" className="trc-searchwrap__x" onClick={() => setQuery('')} aria-label="Effacer la recherche">×</button>
          )}
        </div>
        <span className="trv-cl-barre__portes">
          <Button variant="ghost" size="sm" aria-expanded={filtresOuverts} onClick={() => { setFiltresOuverts((v) => !v); setColonnesOuvertes(false); }}>
            Filtrer{nFiltres > 0 ? ` · ${nFiltres}` : ''}
          </Button>
          <Button variant="ghost" size="sm" aria-expanded={colonnesOuvertes} onClick={() => { setColonnesOuvertes((v) => !v); setFiltresOuverts(false); }}>
            Colonnes
          </Button>
          <Button variant="ghost" size="sm" onClick={() => (selMode ? quitterSelection() : setSelMode(true))}>
            {selMode ? 'Quitter la sélection' : 'Sélectionner'}
          </Button>
          <Select value={sort === 'depense' && !prixVisibles ? 'nom' : sort} onChange={(e) => setSort(e.target.value as SortKey)} style={{ width: 196, flex: 'none' }} aria-label="Trier les clientes">
            <option value="nom">Tri · Nom</option>
            <option value="modele">Tri · Modèle (calibre)</option>
            <option value="visite">Tri · Dernière visite</option>
            {prixVisibles && <option value="depense">Tri · Dépensé</option>}
            <option value="points">Tri · Points</option>
            <option value="anniversaire">Tri · Anniversaire</option>
          </Select>
        </span>
      </div>

      {filtresOuverts && (
        <div className="trv-cl-panneau" role="group" aria-label="Filtrer la liste">
          <span className="trv-sur">Indicateurs</span>
      {/* Indicateurs de la maison */}
      <div className="trc-kpis">
        <div className="trc-kpi"><b>{tetesCount}</b><span>Têtes couronnées</span></div>
        {/* TROIS INDICATEURS SONT DES PORTES. Ils annonçaient un chiffre sans
            donner les noms : « 3 anniversaires sous 30 j » n'aide personne si
            retrouver les trois têtes demande de fouiller le carnet. Un clic
            ouvre la liste exacte, un second la referme. « Têtes couronnées »
            reste un total — c'est déjà ce que le carnet montre au repos. */}
        <button
          type="button"
          className={`trc-kpi trc-kpi--porte ${focus === 'nouvelles' ? 'is-on' : ''}`}
          aria-pressed={focus === 'nouvelles'}
          title={focus === 'nouvelles' ? 'Revenir au carnet entier' : 'Voir les têtes ouvertes ce mois'}
          onClick={() => ouvrirFocus('nouvelles')}
        >
          <b>{newThisMonth}</b><span>Nouvelles ce mois</span>
        </button>
        <button
          type="button"
          className={`trc-kpi trc-kpi--porte ${focus === 'anniversaires' ? 'is-on' : ''}`}
          aria-pressed={focus === 'anniversaires'}
          title={focus === 'anniversaires' ? 'Revenir au carnet entier' : 'Voir qui fête bientôt, du plus proche au plus lointain'}
          onClick={() => ouvrirFocus('anniversaires')}
        >
          <b>{bdaySoonCount}</b><span>{'Anniversaires sous 30 j'}</span>
        </button>
        <button
          type="button"
          className={`trc-kpi trc-kpi--porte ${onlineCount > 0 ? 'trc-kpi--live' : ''} ${focus === 'enligne' ? 'is-on' : ''}`}
          aria-pressed={focus === 'enligne'}
          title={focus === 'enligne' ? 'Revenir au carnet entier' : 'Voir qui est sur Ma Couronne en ce moment'}
          onClick={() => ouvrirFocus('enligne')}
        >
          <b>{onlineCount}</b><span>En ligne · Ma Couronne</span>
        </button>
        {/* LES PRIX CONVENUS — 22 août 2026. La carte ne paraît que si la
            Maison en porte : un compteur à zéro sur un mécanisme qu'on
            n'utilise pas encombre le regard sans rien apprendre. */}
        {tetesPrixConvenu.length > 0 && (
          <button
            type="button"
            className={`trc-kpi trc-kpi--porte ${focus === 'prixconvenu' ? 'is-on' : ''}`}
            aria-pressed={focus === 'prixconvenu'}
            title={focus === 'prixconvenu'
              ? 'Revenir au carnet entier'
              : 'Voir les têtes avec qui un prix a été convenu, tous registres confondus'}
            onClick={() => ouvrirFocus('prixconvenu')}
          >
            <b>{tetesPrixConvenu.length}</b><span>Prix convenus</span>
          </button>
        )}
      </div>
          <span className="trv-sur">Registre</span>
      {/* Registres — la Maison, la Diaspora, et celles qui ne font que passer. */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <button
          className={`trc-chip ${view === 'maison' ? 'is-active' : ''}`}
          onClick={() => setView('maison')}
          style={{ fontSize: 12, padding: '9px 18px' }}
        >
          La Maison <span className="count">{maisonClients.length}</span>
        </button>
        <button
          className={`trc-chip ${view === 'diaspora' ? 'is-active' : ''}`}
          onClick={openDiaspora}
          style={{ fontSize: 12, padding: '9px 18px' }}
        >
          Diaspora <span className="count">{diasporaCount}</span>
        </button>
        <button
          className={`trc-chip ${view === 'passage' ? 'is-active' : ''}`}
          onClick={() => setView('passage')}
          style={{ fontSize: 12, padding: '9px 18px' }}
        >
          De passage <span className="count">{passageCount}</span>
        </button>
        {/* LES INACTIVES — même règle que les Visiteurs : une Maison dont
            personne n'est parti n'a pas à lire un compteur à zéro. */}
        {sortieCount > 0 && (
          <button
            className={`trc-chip ${view === 'sortie' ? 'is-active' : ''}`}
            onClick={() => setView('sortie')}
            style={{ fontSize: 12, padding: '9px 18px' }}
            title="Celles qui n’ont plus de locks, et celles qui ne viennent plus depuis plus de cinq mois"
          >
            Inactives <span className="count">{sortieCount}</span>
          </button>
        )}
        {/* LE REGISTRE DES VISITEURS ne paraît que s'il y en a : une Maison
            sans inscription en ligne n'a pas à lire un compteur à zéro. */}
        {visiteurCount > 0 && (
          <button
            className={`trc-chip ${view === 'visiteur' ? 'is-active' : ''}`}
            onClick={() => setView('visiteur')}
            style={{ fontSize: 12, padding: '9px 18px' }}
          >
            Visiteurs <span className="count">{visiteurCount}</span>
          </button>
        )}
        {/* LES PAYEURS — même règle : une Maison sans tiers payeur n'a pas à
            lire un compteur à zéro. */}
        {payeurCount > 0 && (
          <button
            className={`trc-chip ${view === 'payeurs' ? 'is-active' : ''}`}
            onClick={() => setView('payeurs')}
            style={{ fontSize: 12, padding: '9px 18px' }}
            title="Ceux qui règlent pour les siens sans se coiffer : une mère, un mari"
            data-registre-chip="payeurs"
          >
            Payeurs <span className="count">{payeurCount}</span>
          </button>
        )}
      </div>
      {view === 'maison' && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
          {segments.map((s) => (
            <button key={s.label} className={`trc-chip ${seg === s.label ? 'is-active' : ''}`} onClick={() => setSeg(s.label)}>
              {s.label} <span className="count">{s.count}</span>
            </button>
          ))}
        </div>
      )}
      {view === 'maison' && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="mnd-muted" style={{ fontSize: 11.5, letterSpacing: '.06em', textTransform: 'uppercase' }}>Palier</span>
          {chipsDePalier.map((p) => (
            <button key={p.label} className={`trc-chip ${palierFiltre === p.label ? 'is-active' : ''}`} onClick={() => setPalierFiltre(p.label)}>
              {p.label} <span className="count">{p.count}</span>
            </button>
          ))}
        </div>
      )}
        </div>
      )}
      {colonnesOuvertes && (
        <div className="trv-cl-panneau" role="group" aria-label="Colonnes de la liste">
          <span className="trv-sur">Ajouter</span>
          <div className="trv-cl-chips">
            {colonnesEnPlus.map((k) => (
              <button key={k} type="button" className={`trc-chip ${colonnes[k] ? 'is-active' : ''}`} aria-pressed={colonnes[k]} onClick={() => basculeColonne(k)}>
                {NOM_DES_COLONNES[k]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* UNE RECHERCHE SE DIT : elle a mis de côté le registre et les filtres. */}
      {enRecherche && (
        <div className="trc-focus">
          <span>
            Toutes les clientes · <b style={{ fontWeight: 600 }}>{filtered.length}</b>{filtered.length > 1 ? ' répondent' : ' répond'} à « {query.trim()} », registres et filtres mis de côté.
          </span>
          <button type="button" className="trc-focus__x" onClick={() => setQuery('')}>Effacer la recherche</button>
        </div>
      )}
      {!enRecherche && filtresActifs.length > 0 && focus === 'aucun' && !audienceVue && (
        <div className="trc-focus">
          <span>Filtré · {filtresActifs.join(' · ')} · <b style={{ fontWeight: 600 }}>{filtered.length}</b>{filtered.length > 1 ? ' têtes' : ' tête'}</span>
          <button type="button" className="trc-focus__x" onClick={() => { setView('maison'); setSeg('Tous'); setPalierFiltre('Tous'); }}>Voir tout le carnet</button>
        </div>
      )}
      {!enRecherche && (
        <>
      {/* CE QU'ON REGARDE SE DIT, ET SE REFERME. Une liste filtrée qui ne
          s'annonce pas se prend pour le carnet entier — et on croit avoir perdu
          des clientes. */}
      {audienceVue && membresDeLAudienceVue && (
        <div className="trc-focus">
          <span>
            Audience « {nomDeLAudience(audienceVue)} » · <b style={{ fontWeight: 600 }}>{filtered.length}</b>
            {filtered.length > 1 ? ' têtes' : ' tête'}
            {q ? ', recherche en cours' : ''}, comptées comme au Marketing.
          </span>
          <button type="button" className="trc-focus__x" onClick={fermeLAudience}>
            Voir tout le carnet
          </button>
        </div>
      )}
      {!audienceVue && focus !== 'aucun' && (
        <div className="trc-focus">
          <span>
            {FOCUS_LABEL[focus]} · <b style={{ fontWeight: 600 }}>{filtered.length}</b>
            {filtered.length > 1 ? ' têtes' : ' tête'}
            {/* LE NOMBRE DU TABLEAU DE BORD, REDIT ICI : 38 séances peuvent
                appartenir à 31 têtes, et le lecteur doit retrouver son 38. */}
            {focus === 'bilans' && !q
              ? ` · ${seancesSansBilanDuJour.length} séance${seancesSansBilanDuJour.length > 1 ? 's' : ''} sans bilan`
              : ''}
            {q ? ', recherche en cours' : ''}, registres et segments mis de côté.
          </span>
          <button type="button" className="trc-focus__x" onClick={() => setFocus('aucun')}>
            Voir tout le carnet
          </button>
        </div>
      )}
      {view === 'visiteur' && (
        <div className="trc-passage-banner">
          Une fiche sans aucune venue à ce jour, le plus souvent un compte ouvert seul sur Ma Couronne,
          parfois une tête déclarée qui n’est pas encore passée. Ils ne comptent ni dans les têtes
          couronnées, ni dans la rétention, la Maison ne les a pas encore couronnés. Rien à faire :
          le jour où l’un d’eux s’assied, il rejoint La Maison de lui-même. Les fiches créées au comptoir,
          elles, naissent « de passage » et vivent dans leur registre.
        </div>
      )}
      {view === 'payeurs' && (
        <RegistreDesPayeurs
          lignes={lignesPayeurs}
          clients={clients}
          onOuvre={ouvreLaFiche}
          onEmail={(id, email) => {
            clientsStore.set((prev) => prev.map((c) => (c.id === id ? { ...c, email } : c)));
            toast('E-mail posé : son compte Ma Couronne s’ouvrira sur les siens.');
          }}
        />
      )}

      {view === 'sortie' && (
        <div className="trc-passage-banner">
          Deux raisons, jamais confondues. <b>Sans locks</b> : son défaisage est honoré et aucune
          création n’est venue après, l’atelier n’a plus de prise sur elle, le Studio en a une.
          {' '}<b>Sans venir</b> : plus de {MOIS_AVANT_SORTIE} mois sans s’asseoir, hors diaspora,
          elle porte peut-être encore ses locks mais la Maison cesse de l’attendre.
          {' '}Elles restent au chiffre d’affaires, dans leur carnet et dans la recherche ; elles
          sortent des têtes couronnées, de la rétention et des relances. Aucune fiche n’est effacée,
          et le jour où l’une se rassied, elle revient d’elle-même.
          {sansLocksCount > 0 && ` ${sansLocksCount} sans locks sur ${sortieCount}.`}
        </div>
      )}

      {view === 'passage' && (
        <div className="trc-passage-banner">
          Elles sont venues une fois. Leur rituel compte au chiffre d’affaires et
          à la production du maître ; elles restent hors des têtes couronnées, de
          la rétention et des relances. La marque se lève d’elle-même à leur
          2ᵉ venue, ou d’un geste sur leur fiche.
          {passageThisMonth > 0 && ` ${passageThisMonth} reçue${passageThisMonth > 1 ? 's' : ''} ce mois-ci.`}
        </div>
      )}
      {/* Registre Diaspora : constituer la liste par recherche, sans ouvrir les fiches. */}
      {view === 'diaspora' && (
        <div style={{ marginBottom: 18 }}>
          <div className="trc-searchwrap" style={{ maxWidth: 480 }}>
            <Input
              value={diaQ}
              onChange={(e) => setDiaQ(e.target.value)}
              placeholder="Ajouter une cliente à la liste Diaspora (nom, téléphone)…"
              aria-label="Ajouter une cliente à la liste Diaspora"
            />
          </div>
          {diaCandidates.length > 0 && (
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              {diaCandidates.map((c) => (
                <button
                  key={c.id}
                  className="trc-chip"
                  onClick={() => addToDiaspora(c)}
                  title={`Ajouter ${c.name} à la liste Diaspora`}
                >
                  + {c.name}
                </button>
              ))}
            </div>
          )}
          {diaQ.trim() !== '' && diaCandidates.length === 0 && (
            <div className="trc-sub" style={{ marginTop: 10 }}>
              Aucune cliente hors Diaspora ne répond à cette recherche.
            </div>
          )}
        </div>
      )}
        </>
      )}

      {/* La barre du lot — elle ne paraît qu'en sélection, et dit toujours
          combien de têtes elle tient : on n'écrit pas sur un nombre inconnu. */}
      {selMode && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
          padding: '11px 14px', marginBottom: 14,
          border: '1px solid var(--copper-300)', borderRadius: 3, background: 'var(--copper-50)',
        }}>
          <span style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>
            {selection.size} tête{selection.size > 1 ? 's' : ''} choisie{selection.size > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            className="trc-note__geste"
            onClick={() => setSelection(new Set(filtered.map((c) => c.id)))}
          >
            Tout cocher ({filtered.length})
          </button>
          {selection.size > 0 && (
            <button type="button" className="trc-note__geste" onClick={() => setSelection(new Set())}>Tout décocher</button>
          )}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="ghost" size="sm" disabled={selection.size === 0} onClick={() => marquerEnLot(false)}>
              Couronner
            </Button>
            <Button variant="ghost" size="sm" disabled={selection.size === 0} onClick={marquerSansLocksEnLot}>
              Sans locks
            </Button>
            <Button variant="copper" size="sm" disabled={selection.size === 0} onClick={() => marquerEnLot(true)}>
              Marquer « de passage »
            </Button>
          </span>
        </div>
      )}

      {/* LE REGISTRE DES PAYEURS A SA FORME (plus haut) : la grille du carnet
          ne paraît pas sous lui, sauf en recherche, qui traverse tout. */}
      {(view !== 'payeurs' || enRecherche) && (
      <div className="trc-sheet trv-cl-liste">
        <div className="trc-sheet__head trv-cl-tete" style={{ gridTemplateColumns: grille }}>
          <span>Cliente</span>
          <span>Ce qui l’attend</span>
          <span>Dernière visite</span>
          <span>Au dernier RDV</span>
          <span>Prochain rendez-vous</span>
          {colonnes.persona && <span>Persona</span>}
          {colonnes.points && <span>Points</span>}
          {prixVisibles && colonnes.depense && <span>Dépensé</span>}
          {colonnes.locks && <span style={{ textAlign: 'center' }}>Locks</span>}
          {avecGestes && <span />}
        </div>
        {filtered.length === 0 && enRecherche && (
          <div className="trc-empty">Aucune cliente à ce nom ni à ce numéro. « + Nouvelle cliente » ouvre une fiche neuve.</div>
        )}
        {!enRecherche && filtered.length === 0 && (
          <div className="trc-empty">
            {view === 'passage'
              ? q
                ? `Aucune cliente de passage ne répond à « ${query.trim()} ».`
                : 'Aucune cliente de passage, elles s’enregistrent au fauteuil ou à la caisse, en deux champs.'
              : view === 'sortie'
              ? q
                ? `Aucune inactive ne répond à « ${query.trim()} ».`
                : 'Personne n’est sorti de la Maison, toutes les têtes portent leurs locks et reviennent.'
              : view === 'diaspora'
              ? q
                ? `Aucune cliente Diaspora ne répond à « ${query.trim()} ».`
                : 'La liste Diaspora est vide, cherchez une cliente ci-dessus et ajoutez-la d’un geste.'
              : clients.length === 0
                ? 'Aucune tête couronnée, ajoutez la première.'
                : q
                  ? `Aucune cliente ne répond à « ${query.trim()} ».`
                  : 'Aucune tête couronnée sur ce segment.'}
          </div>
        )}
        {filtered.map((c, i) => {
          const next = predictNext(c.id);
          const st = stats.get(c.id);
          const online = onlineIds.has(c.id);
          const bd = c.birthday ? bdayInfo(c.birthday) : null;
          const palierDeLaTete = palierParTete.get(c.id)?.palier ?? null;
          /* L'EN-TÊTE DE CALIBRE — seulement au tri par modèle, et seulement à
             la première tête de chaque tranche : le carnet se lit alors par
             groupes, chacun annoncé par son étendue et son compte. */
          const grp = sort === 'modele' ? groupeDeLaTete(c) : null;
          const ouvreGroupe = grp !== null && (i === 0 || groupeDeLaTete(filtered[i - 1]) !== grp);
          const bandeDuGrp = ouvreGroupe ? calibreDeLaTete(c) : undefined;
          const nDuGrp = ouvreGroupe && grp ? (comptesParCalibre.get(grp) ?? 0) : 0;
          const registre = enRecherche ? registreDe(c) : '';
          return (
            <Fragment key={c.id}>
            {ouvreGroupe && (
              <div style={{
                display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap',
                padding: '12px 14px 8px', borderTop: '1px solid var(--hairline)',
                background: 'var(--paper-2)',
              }}>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 18, color: 'var(--color-indigo)' }}>{grp}</span>
                {bandeDuGrp && (
                  <span className="mnd-muted" style={{ fontSize: 11.5 }}>{bandRange(bandeDuGrp, bandsCrm)}</span>
                )}
                <span className="mnd-muted" style={{ fontSize: 11.5, marginLeft: 'auto' }}>
                  {nDuGrp} tête{nDuGrp > 1 ? 's' : ''}
                </span>
              </div>
            )}
            <div
              className="trc-sheet__row trv-cl-ligne"
              style={{ gridTemplateColumns: grille, cursor: 'pointer', background: selection.has(c.id) ? 'var(--copper-50)' : undefined }}
              onClick={() => (selMode ? basculeSelection(c.id) : ouvreLaFiche(c.id))}
            >
              <span className="trv-cl-qui">
                {/* EN LOT — la case ne paraît qu'en mode sélection : le registre
                    se lit neuf fois sur dix, il ne se coche que rarement. */}
                {selMode && (
                  <input
                    type="checkbox"
                    checked={selection.has(c.id)}
                    onChange={() => basculeSelection(c.id)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Sélectionner ${c.name}`}
                    style={{ width: 17, height: 17, accentColor: 'var(--color-copper)', flex: 'none', cursor: 'pointer' }}
                  />
                )}
                <span className="trc-avatarwrap">
                  <Avatar client={c} size={36} ouvrable />
                  {online && <span className="trc-dot-online" title="En ligne sur Ma Couronne" />}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span className="trv-cl-nom">
                    <span className="trc-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                    {registre && <span className="trc-passage-tag">{registre}</span>}
                    {estDePassage(c) && <span className="trc-passage-tag">De passage</span>}
                    {/* CHAQUE FICHE DIT SA RAISON — les mélanger ferait perdre
                        la seule chose utile : ce qu'on peut encore lui proposer. */}
                    {sortiesParTete.get(c.id) === 'sans-locks' && (
                      <span className="trc-passage-tag" style={{ color: 'var(--copper-700)', borderColor: 'var(--copper-300)', background: 'var(--copper-50)' }}>
                        Sans locks
                      </span>
                    )}
                    {sortiesParTete.get(c.id) === 'dort' && (
                      <span className="trc-passage-tag" title={`Plus de ${MOIS_AVANT_SORTIE} mois sans venir`}>
                        Ne vient plus
                      </span>
                    )}
                    {c.resteDeLaMaison && (
                      <span className="trc-passage-tag" title="Ramenée à la main : elle ne sortira plus toute seule">
                        Gardée
                      </span>
                    )}
                    {/* UN PRIX CONVENU SE VOIT DE LOIN. Il commande de l'argent
                        à chaque venue ; l'apprendre en ouvrant le Profil, c'est
                        l'apprendre après avoir annoncé le mauvais prix. */}
                    {Object.keys(c.prixFixes ?? {}).length > 0 && (
                      <span className="trc-passage-tag" title="Des prix convenus avec elle, fiche → Profil → Ses prix fermes">
                        Prix convenus
                      </span>
                    )}
                    {/* Le JUSTE PRIX est l'autre prix préférentiel — un
                        coefficient sur TOUS ses prix. Il se règle dans
                        Finances → Le Juste Prix ; ici on le voit. */}
                    {(c.priceCoef ?? 1) > 0 && (c.priceCoef ?? 1) !== 1 && (
                      <span className="trc-passage-tag" title="Tous ses prix sont modulés, Finances → Le Juste Prix">
                        Juste Prix ×{String(c.priceCoef).replace('.', ',')}
                      </span>
                    )}
                    {bd && bd.daysUntil <= 30 && (
                      <span className="trc-bday-chip">{bd.daysUntil === 0 ? 'Anniv. aujourd’hui' : `Anniv. J−${bd.daysUntil}`}</span>
                    )}
                  </span>
                  <span className="trv-cl-sous">
                    {/* LE NUMÉRO VOILÉ (choix C10, maquette) : le Trône est un
                        écran de comptoir. Il garde ses deux portes du 15
                        septembre : la conversation dans le Trône, et l'app. */}
                    {c.phone && digitsOf(c.phone) ? <NumeroVoile phone={c.phone} /> : <span className="trv-cl-num trv-cl-num--vide">Sans numéro</span>}
                    {palierDeLaTete && (
                      <span className={`mnd-palier mnd-palier--${RANG_DU_PALIER[palierDeLaTete]}`} title={PALIER_DIT[palierDeLaTete].sous}>
                        {palierDeLaTete}
                      </span>
                    )}
                  </span>
                </span>
              </span>
              {/* CE QUI L'ATTEND (choix C10) : l'action la plus pressante du
                  socle, ou rien. */}
              <CeQuiLAttend action={ceQuiAttend(actions, c.id, maintenant)} maintenant={maintenant} />
              <span className="trv-cl-dt">
                <small className="trv-cl-lab">Dernière visite</small>
                {st?.lastISO ? relDays(st.lastISO) : <span className="trv-cl-rien">Jamais venue</span>}
              </span>
              <span className="trv-cl-dt trv-cl-dernier">
                <small className="trv-cl-lab">Au dernier RDV</small>
              {/* AU DERNIER RDV — 1er décembre 2026 (voir GRID) : les gestes en
                  français d'abord, puis le jour (avec l'année), la main et ce
                  qu'il a coûté. Tout se relit au survol quand la ligne coupe. */}
              {(() => {
                const a = st?.last;
                if (!a) return <span className="trc-sub">—</span>;
                const noms = apptServices(a, byId).map((s) => nomEnFrancaisWa(s.name).francais);
                const quoi = (noms.length > 3 ? [...noms.slice(0, 2), `${noms.length - 2} autres`] : noms).join(' + ') || a.forfait?.nom?.trim() || 'Rituel';
                const net = apptNetXof(a, byId);
                const detail = [frShortAn(a.date), (a.master ?? '').trim(), prixVisibles && net > 0 ? fmtMoney(net, currency) : ''].filter(Boolean);
                return (
                  <span className="trc-dernier" title={[`${frShortAn(a.date)}${a.time ? ` à ${a.time}` : ''}`, noms.join(' + ') || quoi, ...detail.slice(1)].join(' · ')}>
                    <span className="trc-dernier__quoi">{quoi}</span>
                    <span className="trc-dernier__plus">{detail.join(' · ')}</span>
                  </span>
                );
              })()}
              </span>
              <ProchainRendezVous rdv={prochainParTete.get(c.id)} estime={next.predicted ? next.iso : null} aujourdhui={today} />
              {colonnes.persona && (
                <span className="trv-cl-dt"><small className="trv-cl-lab">Persona</small><span className="trv-cl-persona">{personaName(c.persona)}</span></span>
              )}
              {colonnes.points && <span className="trv-cl-dt"><small className="trv-cl-lab">Points</small>{c.loyaltyPoints ?? 0}</span>}
              {prixVisibles && colonnes.depense && (
                <span className="trv-cl-dt trc-money"><small className="trv-cl-lab">Dépensé</small>{st && st.spend > 0 ? fmtMoney(st.spend, currency) : '—'}</span>
              )}
              {/* Nombre de locks (modèle) — renseigné directement dans la liste. */}
              {colonnes.locks && (
                <span className="trv-cl-dt trv-cl-locks" onClick={(e) => e.stopPropagation()}>
                  <small className="trv-cl-lab">Locks</small>
                  <LocksCell client={c} />
                </span>
              )}
              {avecGestes && (
              <span className="trc-rowacts" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                {view === 'diaspora' && (
                  <button
                    type="button"
                    className="trc-rowact"
                    onClick={(e) => { e.stopPropagation(); removeFromDiaspora(c); }}
                    title={`Retirer ${c.name} de la liste Diaspora (la fiche est conservée)`}
                  >
                    Retirer
                  </button>
                )}
                {view === 'sortie' && sortiesParTete.get(c.id) === 'sans-locks' && (
                  <button
                    type="button"
                    className="trc-rowact"
                    onClick={(e) => { e.stopPropagation(); proposerLeStudio(c); }}
                    title={`Ouvrir un message pour proposer le Studio à ${c.name.split(' ')[0]} (rien ne part sans vous)`}
                  >
                    Studio
                  </button>
                )}
                {view === 'sortie' && (
                  <button
                    type="button"
                    className="trc-rowact"
                    onClick={(e) => { e.stopPropagation(); ramenerDansLaMaison(c); }}
                    title={`Ramener ${c.name.split(' ')[0]} dans La Maison : elle ne ressortira plus toute seule`}
                  >
                    La ramener
                  </button>
                )}
              </span>
              )}
            </div>
            </Fragment>
          );
        })}
      </div>
      )}

      {intake && <IntakeModal onClose={() => setIntake(false)} personas={personas} />}
      {civilites && <FenetreDesCivilites onClose={() => setCivilites(false)} />}
    </div>
  );
}

/* ---------- Fiche 360 ----------
   LES CINQ ONGLETS SONT DEVENUS DES SECTIONS (1er décembre 2026, choix C11) :
   Aperçu, Profil, Compte (le relevé et le solde, 26 août), Parcours et
   Documents. Où chaque panneau est allé : voir le retour de Customer360. */

/** Le panneau en écriture vit dans une section : l'ouvrir ouvre d'abord la
    section qui le porte. */
const SECTION_DU_PANNEAU: Record<string, CleDeSection> = { tete: 'couronne', decide: 'preferences', joindre: 'profil' };

/** « mars 2024 » — depuis quand elle est de la Maison, sur la tête de sa fiche. */
const moisEtAnnee = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})/.exec(iso ?? '');
  return m ? `${MOIS_FR[Number(m[2]) - 1]} ${m[1]}` : '';
};

/* ── LE COMPTE D'UNE TÊTE ────────────────────────────────────────────
   REFAIT LE 26 AOÛT, sur un reproche juste de Yéman : « je ne comprends rien
   au compte crédit, c'est juste comme un relevé ». C'était exact. Un relevé dit
   ce qui s'est PASSÉ ; il ne dit pas quoi FAIRE, et il laissait faire l'addition
   de tête. La première version ouvrait sur trois cartouches et le va-et-vient
   complet : tout était là, rien ne répondait.

   L'ordre est donc renversé. LA PHRASE D'ABORD — « elle doit 45 000 F, depuis
   62 jours » — puis les seules livraisons NON soldées, puis la question du
   crédit, puis, replié, le relevé entier pour le jour où l'on vérifie un
   versement. Rien n'est stocké, tout se dérive de `shared/compte.ts`.

   LE MOT « PLAFOND » A DISPARU. Il ne veut rien dire au comptoir ; la question
   qu'on s'y pose est « peut-elle partir sans payer ? ». Le montant ne s'affiche
   qu'après un oui, et la conséquence s'écrit dessous en clair. */

const AGE_STYLE = (j: number): { bg: string; fg: string; bord: string } => (
  j >= 60 ? { bg: '#F7E4E0', fg: 'var(--color-brique, #96412E)', bord: '#E0B3A9' }
    : j >= 30 ? { bg: 'var(--copper-50)', fg: 'var(--copper-700)', bord: 'var(--copper-300)' }
      : { bg: 'var(--color-sable)', fg: 'var(--ink-soft)', bord: 'transparent' }
);

function PanneauCompte({
  client, byId, onEncaisser, onEncaisserLaPiece,
}: {
  client: Client;
  byId: ReturnType<typeof useServicesById>;
  /** La vente d'un rendez-vous (V6) ; absent pour qui n'ouvre pas la Caisse. */
  onEncaisser?: (a: Appointment) => void;
  /** Le reste d'une facture sans rendez-vous, dans la vente (V4, branché en V6). */
  onEncaisserLaPiece?: (pieceId: string) => void;
}) {
  const { currency } = useBranch();
  /* ── LES RENDEZ-VOUS DE TOUT LE FOYER — 28 août 2026 ────────────────
     « Je ne vois nulle part que Merine doit 36 400 F pour le compte de sa
     fille Chloey » (Yéman). La cause n'était pas dans le calcul : ce panneau
     recevait en prop les rendez-vous de LA SEULE TÊTE OUVERTE.

     Le compte d'un foyer se bâtissait donc sur les rituels d'une personne :
     sur la fiche de Merine, ceux de Chloey n'existaient tout simplement pas,
     et aucune somme ne pouvait les faire apparaître. Le moteur avait raison,
     on lui donnait la mauvaise matière.

     Il lit désormais LUI-MÊME les rendez-vous de la branche, comme il lit
     déjà les factures et les avoirs, et filtre sur les têtes du compte. Un
     écran qui décide de sa portée ne doit pas la recevoir de son parent. */
  const appts = useBranchAppointmentsAvecEssais();
  const [invoices] = useInvoices();
  const [credits] = useCredits();
  const [clients] = useStore(clientsStore);
  const [families] = useFamilies();
  const aujourdhui = todayISO();
  /* Le dû d'un rendez-vous à venir se lit au tarif de sa tête : le
     relevé se refait quand ce tarif change (10 octobre 2026). */
  const clefDuTarif = useClefDuTarif();

  const ids = useMemo(() => tetesDuCompte(client, clients, families), [client, clients, families]);
  /* LES PORTEURS D'AVOIR DE CE COMPTE. Un avoir appartient à la FAMILLE quand
     il y en a une, à la tête sinon — c'est la règle de `holderOf`, celle que
     suit déjà l'encaissement. On garde les deux formes : une tête rattachée
     depuis peu peut porter un avoir déposé avant son rattachement. */
  const porteurs = useMemo(() => {
    const vus = new Map<string, { type: 'client' | 'family'; id: string }>();
    for (const id of ids) {
      const t = clients.find((c) => c.id === id);
      if (!t) continue;
      const h = holderOf(t, families);
      vus.set(`${h.type}:${h.id}`, h);
      vus.set(`client:${t.id}`, { type: 'client', id: t.id });
    }
    return [...vus.values()];
  }, [ids, clients, families]);

  const ecritures = useMemo(() => ecrituresDuCompte({
    ids, porteurs, appts, invoices, credits, aujourdhui,
    netDuRituel: (a) => apptNetXof(a, byId),
    dûDuRituel: (a) => apptDueXof(a, byId),
  }), [ids, porteurs, appts, invoices, credits, aujourdhui, byId, clefDuTarif]);

  /* ── SES MOUVEMENTS, PAS CEUX DE SA MÈRE — 28 août ─────────────────
     « Les mouvements des enfants dans un foyer portent tous les mouvements de
     leur parent. Chloey et Kaitlyn doivent avoir des mouvements propres à
     elles-mêmes » (Yéman).

     Le relevé d'un foyer se lisait ENTIER sur la fiche de chaque tête : la
     fille voyait les rituels de sa sœur, et rien ne disait lesquels étaient
     les siens. On ouvre donc sur LES SIENS, et le foyer se demande.

     LES AVOIRS RESTENT AU FOYER : ils sont portés par le compte, jamais par
     une personne. C'est la payeuse qui a déposé, et n'importe quelle tête les
     consomme — les attribuer à l'une d'elles serait faux. */
  const enFoyer = ids.length > 1;
  const [portee, setPortee] = useState<'sienne' | 'foyer'>('sienne');
  const vues = useMemo(
    () => (enFoyer && portee === 'sienne' ? ecrituresDeLaTete(ecritures, client.id) : ecritures),
    [enFoyer, portee, ecritures, client.id],
  );
  const nomDeLaTete = (id?: string) => (id ? clients.find((c) => c.id === id)?.name : undefined);

  const solde = soldeDuCompte(vues);
  const impayes = useMemo(() => lignesImpayees(vues), [vues]);
  const totalDu = impayes.reduce((s, l) => s + l.resteXof, 0);
  const doit = totalDu > 0;
  const plusVieille = impayes[0];

  /* ── CE QUE LE FOYER DOIT, TOUJOURS VISIBLE — 28 août 2026 ──────────
     « Chloey reste devoir 36 400 F que je ne vois pas sur le compte du parent
     payeur » (Yéman). Conséquence directe de l'ouverture sur « ses
     mouvements » : Merine ne devait rien ELLE-MÊME, donc sa fiche annonçait
     « ne doit rien » — alors que son foyer devait 36 400 F, et que c'est elle
     qui règle.

     LE DÛ DU FOYER SE DIT SUR CHAQUE FICHE DU FOYER, quelle que soit la
     portée choisie. On peut regarder ses mouvements à elle sans cesser de
     savoir ce que la maisonnée doit : c'est la payeuse qu'on a devant soi. */
  const impayesFoyer = useMemo(() => lignesImpayees(ecritures), [ecritures]);
  const duFoyer = impayesFoyer.reduce((s, l) => s + l.resteXof, 0);
  const foyerDoitPlus = enFoyer && duFoyer > totalDu;
  const prenom = (client.name || '').trim().split(/\s+/)[0] || 'Elle';

  /* LE CRÉDIT, POSÉ COMME UNE QUESTION. L'état « oui » n'existe que si un
     montant est écrit : un oui sans montant n'autorise rien de mesurable, et
     laisserait croire à un crédit illimité. */
  const plafond = client.plafondCreditXof;
  const [ditOui, setDitOui] = useState<boolean>(!!plafond);
  const [brouillon, setBrouillon] = useState(plafond ? String(plafond) : '');
  useEffect(() => { setDitOui(!!plafond); setBrouillon(plafond ? String(plafond) : ''); }, [client.id, plafond]);

  const poserLeCredit = (oui: boolean, montant: string) => {
    const n = oui ? Math.max(0, Math.round(Number(montant) || 0)) : 0;
    clientsStore.set((prev) => prev.map((c) => (c.id === client.id
      ? { ...c, plafondCreditXof: n > 0 ? n : undefined } : c)));
  };
  const repondNon = () => {
    setDitOui(false); setBrouillon('');
    poserLeCredit(false, '');
    toast(`${prenom} règle désormais avant de partir.`);
  };
  const enregistreMontant = () => {
    const n = Math.max(0, Math.round(Number(brouillon) || 0));
    poserLeCredit(true, brouillon);
    if (n > 0) toast(`${prenom} peut partir en devant jusqu’à ${fmtMoney(n, currency)}.`);
  };

  const autorise = plafond ?? 0;
  const marge = Math.max(0, autorise - totalDu);
  const partPrise = autorise > 0 ? Math.min(100, Math.round((totalDu / autorise) * 100)) : 0;

  /* Le relevé entier : replié, car il ne sert qu'à vérifier. Le solde court
     ligne à ligne, chaque ligne portant l'état du compte APRÈS elle. */
  const [releveOuvert, setReleveOuvert] = useState(false);
  let courant = 0;
  const releve = vues.map((e) => {
    courant += e.creditXof - e.debitXof;
    return { e, apres: courant };
  }).reverse();

  const rituelDe = (refId: string) => appts.find((a) => a.id === refId);

  return (
    <div className="mnd-rise">

      {/* ① LA PHRASE — la réponse avant toute lecture. */}
      <div style={{ paddingBottom: doit ? 20 : 6, borderBottom: doit ? '1px solid var(--hairline)' : 'none' }}>
        <p style={{
          fontFamily: 'var(--font-serif)', fontWeight: 300, fontSize: 32, lineHeight: 1.18,
          margin: '0 0 6px', textWrap: 'balance',
        }}>
          {/* LA PHRASE NE PEUT PAS DIRE « NE DOIT RIEN » quand le foyer doit.
              Merine ne devait rien SUR SES PROPRES RITUELS, et sa fiche
              l'annonçait en grand et en vert — alors que sa maisonnée devait
              36 400 F et que c'est elle qui règle. La tête qu'on a devant soi
              répond du foyer : la phrase le dit. */}
          {doit ? (
            <>{prenom} doit <span style={{ color: 'var(--color-brique, #96412E)' }}>{fmtMoney(totalDu, currency)}</span> à la Maison.</>
          ) : foyerDoitPlus ? (
            <>Le foyer de {prenom} doit <span style={{ color: 'var(--color-brique, #96412E)' }}>{fmtMoney(duFoyer, currency)}</span> à la Maison.</>
          ) : solde > 0 ? (
            <>La Maison doit <span style={{ color: 'var(--color-indigo)' }}>{fmtMoney(solde, currency)}</span> à {prenom}.</>
          ) : (
            <><span style={{ color: 'var(--color-vert, #2E6B4F)' }}>{prenom} ne doit rien</span> à la Maison.</>
          )}
        </p>
        <p className="mnd-muted" style={{ fontSize: 13.5, margin: '0 0 16px' }}>
          {doit && plusVieille ? (
            <>Depuis <b style={{ fontWeight: 500, color: 'var(--ink)' }}>{plusVieille.depuisJours} jours</b>
              {' · '}{plusVieille.libelle.replace(/^Rituel · /, '')} du {frShortAn(plusVieille.date)}, jamais soldé.</>
          ) : foyerDoitPlus && impayesFoyer[0] ? (
            <>Depuis <b style={{ fontWeight: 500, color: 'var(--ink)' }}>{impayesFoyer[0].depuisJours} jours</b>
              {' · '}{impayesFoyer[0].libelle.replace(/^Rituel · /, '')} du {frShortAn(impayesFoyer[0].date)}, jamais soldé.
              {' '}Rien sur ses propres rituels.</>
          ) : solde > 0 ? 'un avoir dort sur son compte, il se consommera au prochain rituel'
            : 'tout est réglé'}
          {enFoyer && (portee === 'sienne'
            ? ` · ses mouvements seuls, foyer de ${ids.length} têtes`
            : ` · tout le foyer, ${ids.length} têtes`)}
        </p>

        {/* LE FOYER DOIT DAVANTAGE — la ligne qui manquait. Elle mène d'un
            clic au relevé qui l'explique : dire un chiffre sans donner le
            chemin qui y conduit, c'est laisser chercher. */}
        {foyerDoitPlus && (
          <p style={{ fontSize: 13.5, margin: '0 0 14px' }}>
            <span style={{ color: 'var(--color-brique, #96412E)', fontWeight: 500 }}>
              Le foyer doit {fmtMoney(duFoyer, currency)} en tout
            </span>
            <span className="mnd-muted">
              {totalDu > 0 ? `, dont ${fmtMoney(totalDu, currency)} sur ses propres rituels` : `, aucun sur les siens`}
            </span>
            {portee === 'sienne' && (
              <button
                type="button"
                className="tre-link-btn"
                style={{ marginLeft: 8 }}
                onClick={() => setPortee('foyer')}
              >
                voir tout le foyer
              </button>
            )}
          </p>
        )}

        {/* LA PORTÉE — on ouvre sur les SIENS : c'est sa fiche. Le foyer se
            demande, il ne s'impose pas. */}
        {enFoyer && (
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 14 }}>
            <button
              type="button"
              className={`tre-chip ${portee === 'sienne' ? 'is-on' : ''}`}
              onClick={() => setPortee('sienne')}
            >
              Ses mouvements
            </button>
            <button
              type="button"
              className={`tre-chip ${portee === 'foyer' ? 'is-on' : ''}`}
              onClick={() => setPortee('foyer')}
            >
              Tout le foyer · {ids.length} têtes
            </button>
          </div>
        )}
        {(doit || foyerDoitPlus) && (
          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
            {/* On encaisse la plus vieille dette ATTEIGNABLE : la sienne quand
                elle en a, celle du foyer sinon — c'est la payeuse qui règle. */}
            {(() => {
              const cible = plusVieille ?? impayesFoyer[0];
              const rdv = cible && rituelDe(cible.refId);
              if (rdv) return onEncaisser ? <Button variant="copper" size="sm" onClick={() => onEncaisser(rdv)}>Encaisser</Button> : null;
              return cible?.kind === 'facture' && onEncaisserLaPiece ? <Button variant="copper" size="sm" onClick={() => onEncaisserLaPiece(cible.refId)}>Encaisser</Button> : null;
            })()}
            <WaLien
              phone={client.phone}
              message={`Bonjour ${appelDe(client)}, la Maison MND revient vers vous : il reste ${fmtMoney(doit ? totalDu : duFoyer, currency)} à régler sur votre compte. Nous restons à votre écoute.`}
              style={{
                fontFamily: 'var(--font-sans)', fontSize: 12.5, fontWeight: 500, letterSpacing: '.04em',
                padding: '9px 17px', borderRadius: 3, border: '1px solid var(--copper-600)',
                color: 'var(--copper-700)', textDecoration: 'none',
              }}
            >
              Relancer sur WhatsApp
            </WaLien>
          </div>
        )}
      </div>

      {/* ② CE QUI RESTE DÛ — une livraison par ligne, la plus vieille d'abord. */}
      {doit && (
        <div style={{ marginTop: 22 }}>
          <span className="trc-microlabel">Ce qui reste dû</span>
          <div style={{ marginTop: 4 }}>
            {impayes.map((l, i) => {
              const age = AGE_STYLE(l.depuisJours);
              const rdv = rituelDe(l.refId);
              return (
                <div
                  key={`${l.kind}-${l.refId}`}
                  className="trc-compte__du"
                  style={{ borderTop: i === 0 ? 'none' : '1px solid var(--hairline)' }}
                >
                  <span className="mnd-muted" style={{ fontSize: 11.5, letterSpacing: '.03em' }}>{frShortAn(l.date)}</span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ fontSize: 14 }}>{l.libelle.replace(/^Rituel · /, '')}</span><br />
                    <span className="mnd-muted" style={{ fontSize: 12 }}>
                      {l.verseXof > 0
                        ? `${fmtMoney(l.verseXof, currency)} déjà versés sur ${fmtMoney(l.totalXof, currency)}`
                        : 'rien versé'}
                    </span>
                  </span>
                  <span style={{
                    fontSize: 11, letterSpacing: '.05em', textTransform: 'uppercase', fontWeight: 500,
                    padding: '4px 9px', borderRadius: 999, whiteSpace: 'nowrap',
                    background: age.bg, color: age.fg, border: `1px solid ${age.bord}`,
                  }}>
                    {l.depuisJours} jour{l.depuisJours > 1 ? 's' : ''}
                  </span>
                  <span style={{
                    fontFamily: 'var(--font-serif)', fontSize: 20, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
                  }}>
                    {fmtMoney(l.resteXof, currency)}
                  </span>
                  {rdv && onEncaisser
                    ? <Button variant="ghost" size="sm" onClick={() => onEncaisser(rdv)}>Encaisser</Button>
                    : !rdv && l.kind === 'facture' && onEncaisserLaPiece
                      ? <Button variant="ghost" size="sm" onClick={() => onEncaisserLaPiece(l.refId)}>Encaisser</Button>
                      : <span className="mnd-muted" style={{ fontSize: 11.5 }}>{rdv ? 'rituel' : 'facture'}</span>}
                </div>
              );
            })}
          </div>
          {impayes.length > 1 && (
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
              paddingTop: 12, marginTop: 4, borderTop: '2px solid var(--ink)',
            }}>
              <span className="trc-microlabel" style={{ margin: 0 }}>Total dû</span>
              <span style={{
                fontFamily: 'var(--font-serif)', fontSize: 25, color: 'var(--color-brique, #96412E)',
                fontVariantNumeric: 'tabular-nums',
              }}>
                {fmtMoney(totalDu, currency)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ③ LA QUESTION DU CRÉDIT — telle qu'elle se pose au comptoir. */}
      <div
        style={{
          marginTop: 24, padding: '18px 20px', borderRadius: 3,
          border: `1px solid ${ditOui ? 'var(--copper-300)' : 'var(--hairline)'}`,
          background: ditOui ? 'var(--copper-50)' : 'rgba(255,255,255,.5)',
        }}
      >
        {/* La question porte le PRÉNOM, pas un pronom : la Maison reçoit aussi
            des hommes, et « peut-elle » se trompait une fois sur vingt. */}
        <p style={{ fontFamily: 'var(--font-serif)', fontSize: 21, fontWeight: 300, margin: '0 0 12px' }}>
          {prenom} peut partir sans payer ?
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, cursor: 'pointer' }}>
            <input
              type="radio" name={`credit-${client.id}`} checked={!ditOui} onChange={repondNon}
              style={{ accentColor: 'var(--copper-600)', width: 15, height: 15 }}
            />
            Non, règlement avant de partir
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, cursor: 'pointer', flexWrap: 'wrap' }}>
            <input
              type="radio" name={`credit-${client.id}`} checked={ditOui}
              onChange={() => setDitOui(true)}
              style={{ accentColor: 'var(--copper-600)', width: 15, height: 15 }}
            />
            Oui, jusqu’à
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Input
                type="number" min={0} step={1000} value={brouillon}
                onChange={(e) => { setDitOui(true); setBrouillon(e.target.value); }}
                onBlur={() => ditOui && enregistreMontant()}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enregistreMontant(); } }}
                placeholder="—"
                aria-label={`Montant que ${prenom} peut devoir`}
                style={{ maxWidth: 108, textAlign: 'right' }}
              />
              <span className="mnd-muted" style={{ fontSize: 12 }}>{currency}</span>
            </span>
          </label>
        </div>

        {/* La conséquence, en clair — c'est elle qui rend la réponse utile. */}
        <div style={{ marginTop: 14, paddingTop: 13, borderTop: '1px solid var(--hairline)', fontSize: 13, lineHeight: 1.65 }}>
          {autorise > 0 ? (
            <>
              <div style={{ height: 5, borderRadius: 999, background: 'var(--color-sable)', overflow: 'hidden', margin: '0 0 9px' }}>
                <i style={{
                  display: 'block', height: '100%', width: `${partPrise}%`,
                  background: marge === 0 ? 'var(--color-brique, #96412E)' : 'var(--copper-600)',
                }} />
              </div>
              {totalDu === 0
                ? <>{prenom} ne doit rien : jusqu’à <b style={{ fontWeight: 500 }}>{fmtMoney(autorise, currency)}</b> peuvent partir sans être réglés.</>
                : marge > 0
                  ? <>{prenom} doit déjà <b style={{ fontWeight: 500 }}>{fmtMoney(totalDu, currency)}</b>. Il lui reste <b style={{ fontWeight: 500 }}>{fmtMoney(marge, currency)}</b> avant que la Maison vous prévienne au comptoir.</>
                  : <>{prenom} doit déjà <b style={{ fontWeight: 500, color: 'var(--color-brique, #96412E)' }}>{fmtMoney(totalDu, currency)}</b> : la marge est épuisée. La Maison vous préviendra au prochain encaissement partiel.</>}
            </>
          ) : (
            <span className="mnd-muted">
              Aucun crédit accordé. Si vous encaissez un rituel partiellement, la Maison vous le signalera au comptoir.
            </span>
          )}
        </div>
      </div>

      {/* ④ LE RELEVÉ ENTIER, REPLIÉ — il ne sert qu'à vérifier un versement. */}
      <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--hairline)' }}>
        <button
          type="button"
          onClick={() => setReleveOuvert((v) => !v)}
          style={{
            background: 'none', border: 'none', padding: 0, cursor: 'pointer',
            fontFamily: 'var(--font-sans)', fontSize: 12.5, fontWeight: 500,
            letterSpacing: '.04em', color: 'var(--copper-700)',
          }}
        >
          {releveOuvert ? '▾' : '▸'} Tout le compte · {releve.length} mouvement{releve.length > 1 ? 's' : ''}
        </button>

        {releveOuvert && (releve.length === 0 ? (
          <div className="mnd-muted" style={{ fontSize: 13, marginTop: 12 }}>
            Aucun mouvement : le compte s’ouvrira au premier rituel honoré.
          </div>
        ) : (
          <div style={{ marginTop: 12 }}>
            {releve.map(({ e, apres }) => (
              <div key={e.id} className="trc-compte__rel">
                <span className="mnd-muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{frShortAn(e.date)}</span>
                <span style={{ minWidth: 0 }}>
                  {e.libelle}
                  {e.detail && <span className="mnd-muted" style={{ fontSize: 11.5 }}> · {e.detail}</span>}
                  {/* En vue foyer, chaque ligne dit DE QUI elle est — sinon on
                      relit le même mélange qu'avant, en plus large. */}
                  {portee === 'foyer' && e.pour && e.pour !== client.id && (
                    <span style={{ fontSize: 11.5, color: 'var(--copper-700)' }}> · {nomDeLaTete(e.pour)}</span>
                  )}
                  {portee === 'foyer' && !e.pour && (
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}> · au foyer</span>
                  )}
                </span>
                <span style={{
                  fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
                  color: e.debitXof > 0 ? 'var(--ink)' : 'var(--color-vert, #2E6B4F)',
                }}>
                  {e.debitXof > 0 ? `− ${fmtMoney(e.debitXof, currency)}` : `+ ${fmtMoney(e.creditXof, currency)}`}
                </span>
                <span className="mnd-muted" style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontSize: 11.5 }}>
                  {fmtMoney(apres, currency)}
                </span>
              </div>
            ))}
            <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.6 }}>
              Le solde ne se stocke pas, il se recalcule : un chiffre écrit à côté de ses écritures finit toujours par
              les contredire. Une facture attachée à un rituel ne redit pas la dette, le rituel fait foi.
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Customer360({
  client, personaName, onClose, onOpen, appts, byId, predicted, prixVisibles, peutEncaisserIci,
}: {
  client: Client;
  personaName: string;
  /** Revenir à la liste, telle qu'on l'a laissée. */
  onClose: () => void;
  /** Passer à la fiche d'un autre membre du compte (sa page, son adresse). */
  onOpen: (id: string) => void;
  appts: ReturnType<typeof useBranchAppointmentsAvecEssais>;
  byId: ReturnType<typeof useServicesById>;
  predicted: Cadence;
  /** `voitLesPrix` : la bande « Ce qui presse » ne paraît que pour qui voit les prix. */
  prixVisibles: boolean;
  /** `peutEncaisser` (V6) : « Encaisser » ne paraît que pour qui ouvre la Caisse. */
  peutEncaisserIci: boolean;
}) {
  const { branch, currency } = useBranch();
  /* SON SOLDE DÛ se somme au rendu (`owing`, `due`), sans mémo : la fiche se
     redessine quand le tarif de la tête change (10 octobre 2026). */
  useClefDuTarif();
  const navigate = useNavigate();
  const [personas] = usePersonas();
  const [products] = useProducts();
  /* SES PRIX FERMES — le catalogue entier, pour en désigner un. */
  const [tousServices] = useServices();
  /* Le barème des tranches — pour dire le CALIBRE que son comptage donne. */
  const [bands] = useModelBands();
  /* ══ SON PALIER — 16 septembre 2026 ═════════════════════════════════
     Maquette `maquette-les-trois-paliers.html`. Où en est sa couronne, lu
     sur son carnet (jamais saisi), et le pas suivant : la prestation du
     palier d'au-dessus qu'elle n'a pas encore vécue. Le persona dit QUI elle
     est ; le palier dit OÙ elle en est. */
  const [reglagesPalier] = useSettings();
  const lecturePalier = useMemo(
    () => palierDuCarnet(client, appts, byId, jourLocal(), reglagesPalier.paliers),
    [client, appts, byId, reglagesPalier.paliers],
  );
  const pasSuivantDeLaTete = useMemo(() => {
    const vecus = new Set(appts.filter((a) => a.clientId === client.id && a.status === 'honoré').flatMap((a) => a.serviceIds));
    return pasSuivant(lecturePalier.palier, tousServices, vecus);
  }, [appts, client.id, lecturePalier.palier, tousServices]);
  const [fixSvc, setFixSvc] = useState('');
  const [fixMontant, setFixMontant] = useState('');
  /* La mémoire des prix (25 décembre 2026, phase G) : la raison, la date et
     la main derrière un prix ferme, quand il a été tranché au bureau d'Opale. */
  const [memoireDesPrix] = useMemoireDesPrix();
  /* SA CARTE — anniversaire, merci, Cercle. Elle s'ouvre depuis sa fiche :
     c'est en la lisant qu'on pense a l'envoyer. */
  const [carteOuverte, setCarteOuverte] = useState(false);
  /* SON DROIT À L'IMAGE — un document à faire signer, pas une case. */
  const [droitOuvert, setDroitOuvert] = useState(false);
  /* SON EXEMPLAIRE SE REJOUE DEPUIS L'ACCORD GARDÉ, jamais depuis le texte du
     jour : un document réimprimé qui dirait autre chose que ce qu'elle a signé
     serait un faux, et c'est le seul papier de la Maison qui puisse finir
     devant un tribunal. */
  const reimprime = async (a: NonNullable<Client['accordImage']>) => {
    const t = exemplaireDe(a, {
      maison: maisonNom(), raison: maisonRaison(), ville: branch.city, tete: client.name,
    });
    try {
      await contratPdf({
        houseName: maisonNom(), ville: branch.city, villeDuSiege: maisonVille(),
        titre: t.titre, entete: t.entete, articles: t.articles,
        signataire: a.signePar, pourEnfant: a.pourEnfant,
        jourLisible: a.at.split('-').reverse().join('/'),
        signature: a.signature, pied: t.pied,
        filename: `droit-image-${client.name.split(' ')[0].toLowerCase()}.pdf`,
      });
    } catch { toast('Le PDF n’a pas pu être produit.'); }
  };
  /* Le prix ferme en cours de correction — édité EN PLACE, comme partout :
     retirer puis reposer faisait deux gestes (et un trou entre les deux). */
  const [fixEdit, setFixEdit] = useState<null | { sid: string; montant: string }>(null);
  const [invoices] = useInvoices();
  const [pointsHistory] = usePointsHistory();
  /* Le carnet de la tête — lu dans Le Fil, écrit dans Le Fil. */
  const { session: maSession } = useAuth();
  const [equipeFil] = useStaff();
  const [tousFil] = useFil();
  const monMailFiche = (maSession?.user?.email ?? '').trim().toLowerCase();
  const monNomFiche = equipeFil.find((m) => (m.email ?? '').trim().toLowerCase() === monMailFiche)?.name
    || monMailFiche.split('@')[0] || 'La maison';
  const notesTete = notesDeLaCliente(tousFil, branch.id, client.id);
  const comptageRecent = dernierComptage(tousFil, branch.id, client.id);
  const [noteTexte, setNoteTexte] = useState('');
  const poserLaNote = () => {
    const dit = noteTexte.trim();
    if (!dit) return;
    filStore.set((prev) => [...prev, nouveauMessage({
      branchId: branch.id,
      canal: canalCliente(client.id),
      auteurMail: monMailFiche,
      auteurNom: monNomFiche,
      texte: dit,
      piece: { kind: 'cliente', id: client.id, label: client.name },
    })]);
    setNoteTexte('');
    toast('Note posée sur sa fiche.');
  };
  /* Reprendre et effacer SA note — la même règle que Le Fil, où ces notes
     vivent : on ne touche qu'à ce qu'on a écrit soi-même. Le garde-fou est
     redit ici, car l'écran n'est pas le seul juge : un bouton caché n'est pas
     une permission. */
  const [noteEditee, setNoteEditee] = useState<string | null>(null);
  const [noteEditTexte, setNoteEditTexte] = useState('');
  const maNote = (id: string) => {
    const n = notesTete.find((x) => x.id === id);
    return n && n.auteurMail.trim().toLowerCase() === monMailFiche ? n : null;
  };
  const enregistrerLaNote = (id: string) => {
    const dit = noteEditTexte.trim();
    if (!dit || !maNote(id)) return;
    filStore.set((prev) => prev.map((m) => (m.id === id ? { ...m, texte: dit } : m)));
    setNoteEditee(null);
    toast('Note reprise.');
  };
  const effacerLaNote = async (id: string) => {
    if (!maNote(id)) return;
    if (!await demande({
      quoi: 'Note du Fil',
      titre: 'Effacer cette note ?',
      dit: 'Elle disparaîtra aussi du Fil, pour tout le monde.',
      scelle: 'Une note effacée ne se récupère pas.',
      accepter: 'Effacer la note',
      refuser: 'Garder la note',
      dur: true,
    })) return;
    filStore.set((prev) => prev.filter((m) => m.id !== id));
    toast('Note effacée.');
  };
  const [sessions] = useClientSessions();
  const [subs] = useSubscribers();
  const [plans] = usePlans();
  /* SES FORMULES — 20 octobre 2026 : la pastille « ★ Abonnée » est devenue la
     carte Abonnement de l'aperçu (`CarteAbonnement`), qui lit le juge unique. */
  const aDesFormules = subs.some((s) => s.clientId === client.id);
  /* Compte & avoir — porté par le compte famille (parent payeur) ou la cliente. */
  const [families] = useFamilies();
  const [credits] = useCredits();
  /* Le lien perdu n'est pas une famille absente : la famille dont elle est
     la PAYEUSE la porte tout autant (14 août — même règle que tetesPortees). */
  const clientFamily = (client.familyId ? families.find((f) => f.id === client.familyId) : undefined)
    ?? families.find((f) => f.payerClientId === client.id);
  const avoirBal = creditBalanceOf(credits, holderOf(client, families));
  const clientPayerName = clientFamily
    ? clientsStore.get().find((c) => c.id === payerClientIdOf(client, families))?.name ?? 'le parent'
    : client.name;
  /* LES SECTIONS DE DROITE (1er décembre 2026) — elles ont pris la place des
     onglets ; celles qu'on garde ouvertes se retiennent par poste. `ouvreEtVa`
     ouvre la section qui porte un champ, puis l'amène à l'œil (et le met en
     saisie si c'est un champ) : les portes de la fiche mènent au panneau, pas
     à la page. */
  const { ouvertes, bascule, ouvre } = useSectionsOuvertes();
  const ouvreEtVa = (section: CleDeSection | null, id: string) => {
    if (section) ouvre(section);
    window.setTimeout(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) window.setTimeout(() => el.focus(), 250);
    }, 80);
  };
  /* LE CONTEXTE DE L'ÉCRAN (choix C03, lot 1) : depuis sa fiche, « Créer »
     naît avec la cliente déjà remplie. */
  useDeclareLeContexte({ clientId: client.id, prenom: (client.prenomUsage ?? '').trim() || prenomDevine(client.name) || client.name.split(' ')[0] });
  /* SES DEMANDES OUVERTES (lot 3) : vides et propres tant qu'il n'a pas atterri. */
  const dossiers = dossiersOuvertsDe(useDossiers(), client.id);
  /* LA NOTE S'ÉCRIT SOUS LES QUATRE GESTES, et se reprend depuis l'histoire. */
  const [composeur, setComposeur] = useState(false);
  /* « Créer › Une note sur sa fiche » arrive par `&note=1` : le champ s'ouvre,
     et l'adresse oublie le paramètre (un retour ne le rouvrirait pas). */
  const [paramsDeLaFiche, setParamsDeLaFiche] = useSearchParams();
  useEffect(() => {
    if (paramsDeLaFiche.get('note') !== '1') return;
    setComposeur(true);
    const suite = new URLSearchParams(paramsDeLaFiche);
    suite.delete('note');
    setParamsDeLaFiche(suite, { replace: true });
  }, [paramsDeLaFiche, setParamsDeLaFiche]);
  /* « RETOUR À SA FICHE » DEPUIS LA VENTE (les Portes du paiement, V6) :
     `&focus=compte` ouvre la section Compte et l'amène à l'œil ; l'adresse
     l'oublie (un rafraîchissement ne la rouvre pas). */
  useEffect(() => {
    if (paramsDeLaFiche.get('focus') !== 'compte') return;
    ouvreEtVa('compte', 'fiche-section-compte');
    const suite = new URLSearchParams(paramsDeLaFiche);
    suite.delete('focus');
    setParamsDeLaFiche(suite, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsDeLaFiche, setParamsDeLaFiche]);
  /* ══ SUGGÉRER UN RENDEZ-VOUS — 2 décembre 2026 ══════════════════════════
     Le cinquième geste : la carte « Son prochain rituel » depuis aujourd'hui
     (`FenetreDeLaSuggestion`). Il suit l'accès au Calendrier (il pose un
     rendez-vous) ; grisé, une ligne dit pourquoi (`peutRecevoirUneSuggestion`).
     `&suggerer=1` (le geste d'Aujourd'hui) l'ouvre, une fois tout descendu. */
  const monProfilDeLaFiche = useMonProfil();
  const [accesDeLaFiche] = useStore(staffAccessStore);
  const voitLeCalendrier = peutVoir(monProfilDeLaFiche?.role, '/calendrier', accesDeLaFiche[monProfilDeLaFiche?.user_id ?? ''] ?? {});
  const [leRegistre] = useLeRegistre();
  const [envoisDeLaFiche] = useEnvois();
  const [dixDuLundiBrut] = useLesDixDuLundi();
  const suggestionPrete = useTablesDeLaSuggestion();
  const [suggerer, setSuggerer] = useState(false);
  const jourDuSalonDeLaFiche = momentDuSalon().jour;
  const verdictDeLaSuggestion = useMemo(() => peutRecevoirUneSuggestion({
    fiche: client,
    rdvs: appts.filter((a) => a.clientId === client.id),
    aujourdhui: jourDuSalonDeLaFiche,
    numerosEnStop: numerosEnStopDe(leRegistre),
    dernierMessage: derniersMessagesHorsService((envoisDeLaFiche as unknown as EnvoiCompte[]).filter((e) => e.clientId === client.id)).get(client.id) ?? null,
    voixDuLundi: voixDesDixDuLundi(documentDuLundiLu(dixDuLundiBrut), branch.id, jourDuSalonDeLaFiche).get(client.id) ?? null,
    depuis: 'fiche',
  }), [client, appts, jourDuSalonDeLaFiche, leRegistre, envoisDeLaFiche, dixDuLundiBrut, branch.id]);
  const peutSuggerer = suggestionPrete && voitLeCalendrier && verdictDeLaSuggestion.oui;
  useEffect(() => {
    if (paramsDeLaFiche.get('suggerer') !== '1' || !suggestionPrete) return;
    const suite = new URLSearchParams(paramsDeLaFiche);
    suite.delete('suggerer');
    setParamsDeLaFiche(suite, { replace: true });
    if (!voitLeCalendrier) return;
    if (verdictDeLaSuggestion.oui) setSuggerer(true);
    else toast(verdictDeLaSuggestion.dit);
  }, [paramsDeLaFiche, setParamsDeLaFiche, suggestionPrete, voitLeCalendrier, verdictDeLaSuggestion]);
  const reprendsLaNote = (id: string) => {
    const n = notesTete.find((x) => x.id === id);
    if (!n || n.auteurMail.trim().toLowerCase() !== monMailFiche) return;
    setNoteEditee(id);
    setNoteEditTexte(n.texte);
    setComposeur(true);
    ouvreEtVa(null, 'c360-note');
  };
  /* UNE LIGNE DE L'HISTOIRE OUVRE SON RENDEZ-VOUS, par-dessus la fiche. */
  const ouvreLeRdv = (rdvId: string) => {
    const a = tousLesRdv.find((x) => x.id === rdvId);
    if (a) setEditAppt(a); else toast('Ce rendez-vous n’est plus au carnet.');
  };
  useEffect(() => { setComposeur(false); setNoteTexte(''); }, [client.id]);
  const [bookOpen, setBookOpen] = useState(false);
  /* LE LIEN DE RÉSERVATION DEPUIS SA FICHE (12 novembre 2026) : la fenêtre
     des liens à envoyer, son appel et son numéro déjà remplis. Une fiche
     d'enfant ne prête pas son prénom au numéro d'un parent (règle du
     4 novembre 2026, `voix-du-numero-pur`) : le message dit « Bonjour, » et
     la fenêtre s'ouvre sur MND Kids. */
  const [liensOuverts, setLiensOuverts] = useState(false);
  /* SA ROUTINE, REMISE AVEC LE RENDEZ-VOUS (17 novembre 2026) : le diagnostic
     en cinq questions du site est fermé ; la Maison compose la routine en
     trois temps depuis la fiche, et l'envoie. */
  const [routineOuverte, setRoutineOuverte] = useState(false);
  /* LA RÈGLE ELLE-MÊME, pas une copie (17 novembre 2026) : recopiée à la main,
     elle oubliait l'enfant SANS DATE DE NAISSANCE rattachée au compte famille
     d'un parent qui porte ce numéro. La fenêtre s'ouvrait à son prénom, sur
     le lien « tout », au numéro du parent. */
  const ficheDEnfant = !parleSurCeNumero(client, 'phone', todayISO())
    || muetteSousSonPayeur(client, 'phone', clientsStore.get(), families, todayISO());
  const appelDuLien = ficheDEnfant ? '' : appelDe(client);
  const [photoBusy, setPhotoBusy] = useState(false);
  /* ══ LA PHOTO SE CHANGE ET SE RETIRE AU MÊME ENDROIT — 11 sept. 2026 ══
     « Avoir la possibilité de supprimer les photos sur le profil des clients
     ou de remplacer la photo » (Yéman). Les deux gestes EXISTAIENT, et c'est
     bien le problème : changer se faisait d'un clic sur le portrait, retirer
     était un lien gris au bas de l'onglet Profil, posé à côté de la date
     d'ancienneté. Personne ne va chercher une photo près d'une date.

     Une action qu'on ne trouve pas n'existe pas : elle se redemande, et l'on
     finit par croire qu'elle n'a jamais été faite. Les deux vivent donc sur le
     portrait, là où l'on regarde quand on pense à la photo.

     LE MENU NE PARAÎT QUE S'IL Y A UN CHOIX À FAIRE. Sans photo, le clic
     ouvre directement le sélecteur : imposer un menu d'un seul item pour
     ajouter un portrait ajouterait un geste à celui qu'on fait le plus. */
  const [menuPhoto, setMenuPhoto] = useState(false);
  const fichierPhoto = useRef<HTMLInputElement>(null);
  const coinPhoto = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!menuPhoto) return;
    const dehors = (e: MouseEvent) => {
      if (!coinPhoto.current?.contains(e.target as Node)) setMenuPhoto(false);
    };
    document.addEventListener('mousedown', dehors);
    return () => document.removeEventListener('mousedown', dehors);
  }, [menuPhoto]);
  const [adjust, setAdjust] = useState<RdvInitial | null>(null);
  const [editAppt, setEditAppt] = useState<Appointment | null>(null);
  /* « ENCAISSER » OUVRE LA VENTE (les Portes du paiement, V6, 15 décembre
     2026) : depuis « Ce qui presse », le Moment en trois venues et le Compte,
     la vente du rendez-vous ; une facture sans rendez-vous, son reste (V4).
     « Retour à sa fiche » y ramène, la section Compte ouverte. */
  const encaisse = peutEncaisserIci
    ? (a: Appointment) => navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: retourALaFiche(client.id) } })
    : undefined;
  const encaisseLaPiece = peutEncaisserIci
    ? (pieceId: string) => navigate(VERS.encaisserLaPiece(pieceId), { state: { retour: retourALaFiche(client.id) } })
    : undefined;
  /* LE POINT DU COMPTE (28 octobre 2026) : la tête dont on ouvre le point. */
  const [pointDe, setPointDe] = useState<string | null>(null);
  const [pickPersona, setPickPersona] = useState(false);
  /* LA SAISIE D'UN COMPTAGE — le jour proposé est celui du dernier rituel, pas
     celui du clic : on compte au fauteuil et l'on saisit parfois le soir. */
  const [cptLocks, setCptLocks] = useState('');
  const [cptJour, setCptJour] = useState('');
  const [cptNote, setCptNote] = useState('');
  /* La note du comptage se deplie : elle sert une fois sur dix, et prenait
     la moitie de la rangee de saisie. */
  const [cptNoteOuverte, setCptNoteOuverte] = useState(false);
  /* Les Quatre Temps ne changent qu'au bilan : replies par defaut. */
  const [tempsOuverts, setTempsOuverts] = useState(false);
  /* UN SEUL PANNEAU EN ÉCRITURE À LA FOIS. La fiche se lit ; on n'y écrit
     que par exception, et deux formulaires ouverts la ramèneraient au mur
     de cases qu'elle était. '' = tout en lecture. */
  const [panEdite, setPanEdite] = useState('');
  /* QUELLE SUITE SE DÉCALE POUR ELLE. '' = aucune ; on n'ouvre qu'une
     cadence à la fois, sinon les deux tableaux de jours se confondent. */
  const [decale, setDecale] = useState<'' | 'couleur' | 'pousse'>('');

  /* ══ SON JOUR, LU DE SES VENUES — 6 septembre 2026 ═══════════════
     « Le jour qui remporte le plus sous le carnet d'un client, remplir
     automatiquement ce jour favori dans sa fiche » (Yéman).

     LE CARNET SAVAIT DÉJÀ QUEL JOUR ELLE VIENT, et personne ne l'avait
     compté : le champ attendait une main, restait vide sur presque toutes
     les têtes, et la prédiction tombait donc n'importe quel jour — y
     compris ceux où elle ne vient jamais.

     ON NE REVIENT JAMAIS SUR UNE DÉCISION. La déduction ne se pose que sur
     une fiche MUETTE, et cesse dès qu'une main a touché le sélecteur : sans
     cela, remettre « n'importe quel jour » se verrait annulé à la visite
     suivante, sans que personne comprenne pourquoi. */
  /* SON ANCIENNETÉ VRAIE : le carnet fait foi quand il remonte plus loin
     que la création de sa fiche. */
  const depuisLaMaison = useMemo(() => depuisQuandALaMaison(client, appts), [client, appts]);
  /* CE QUE LE CARNET DIT DE SES JOURS, avec la raison quand rien ne se
     dégage : un champ vide et muet est pire qu'une valeur sans sa raison,
     on ne sait pas si le Trône n'a pas cherché ou s'il attend autre chose. */
  const lectureDuJour = useMemo(() => litSonJour(appts, client.id), [appts, client.id]);
  /* ══ SA CADENCE SE LIT TOUTE SEULE — 9 septembre 2026 ══════════════
     « Tout comme les jours favoris » (Yéman) : l'observée vient du même juge
     que la reprise et la prédiction ; un rythme posé à la main garde le
     dernier mot. */
  const cadenceObs = useMemo(() => cadenceObservee(appts, client.id), [appts, client.id]);
  /* LA FICHE DIT CE QUE LA CLÔTURE FERA (relecture du 10 octobre 2026).
     Elle annonçait « reprise à la clôture » dès qu'une cadence se lisait,
     diaspora, tête de passage et locks défaits compris ; la clôture, elle,
     refusait (`poseLaReprise`) et le comptoir l'apprenait par un bandeau, après
     avoir lu le contraire sur la fiche. Le même juge que la clôture,
     `rythmeDeReprise`, décide ici ; quand il refuse alors qu'une cadence se
     lit, la fiche dit pourquoi, avec les motifs de la clôture. */
  const rythme = useMemo(() => rythmeDeReprise(client, appts), [client, appts]);
  const repriseActive = !client.sansRepriseAuto && !!rythme;
  const sansRepriseCar = client.sansRepriseAuto || rythme ? null
    : client.payeuseSeulement ? { court: 'règle pour les siens', dit: 'elle règle pour les siens et ne se coiffe pas, pas de reprise' }
    : estDePassage(client) ? { court: 'tête de passage', dit: 'c’est une tête de passage, pas de reprise sans rythme posé' }
      : estDiaspora(client) ? { court: 'diaspora', dit: 'elle vit à l’étranger, pas de reprise sans rythme posé' }
        : aDefaitSesLocks(client) ? { court: 'locks défaits', dit: 'elle a défait ses locks' }
          : null;
  /* LA PASTILLE DE SA SEMAINE S'ALLUME, observée comprise : « mets en
     indigo, en évidence, les semaines de chacun » (Yéman). La main allumée
     reste la main ; cliquer la pastille observée la fige en rythme posé. */
  const semEnEvidence = client.rythmeSemaines ?? cadenceObs?.semaines;
  const jourFavori = lectureDuJour.favori;

  /* L'ÉCRITURE NE SE FAIT PLUS ICI — 6 septembre 2026. « Remettre à jour
     toutes les fiches des clientes » : une écriture à l'ouverture d'une fiche
     n'atteint que celles qu'on ouvre. Le rattrapage de la coquille les aligne
     toutes, d'un seul geste (voir `useReconcileClients`). */
  const sesJours = joursDeLaTete(client);
  /* LES PROTOCOLES DE LA MAISON, decales par SON ecart s'il existe. Une
     seule source pour le Trone et Ma Couronne. */
  const [lesProtocoles] = useProtocoles();
  const etapesCouleur = etapesPourLaTete(protocoleNatif(lesProtocoles, 'couleur').etapes, client.ecartProtocole?.couleur);
  const etapesPousse = etapesPourLaTete(protocoleNatif(lesProtocoles, 'pousse').etapes, client.ecartProtocole?.pousse);
  /* LES PROTOCOLES ÉCRITS PAR LA MAISON qui concernent cette tête, et ceux
     qu'il reste à lui poser. Les deux natifs n'y sont pas : ils ont leur
     propre mécanique d'ouverture, plus haut. */
  const protosLibres = useMemo(
    () => protocolesDeLaTete(lesProtocoles, client.protocolesPoses),
    [lesProtocoles, client.protocolesPoses],
  );
  const aPoser = useMemo(
    () => lesProtocoles.filter((x) => !x.natif && !client.protocolesPoses?.[x.id]),
    [lesProtocoles, client.protocolesPoses],
  );
  const [cptCm, setCptCm] = useState('');
  /* ══ REPRENDRE UN COMPTAGE — 5 septembre 2026 ═════════════════════
     « Éditer la note de comptage de locks au besoin » (Yéman).

     ON SE REPREND TOUJOURS. Un mot mal tapé, une mèche remesurée cinq minutes
     plus tard, un chiffre inversé : il fallait retirer la ligne et la
     reposer, ce qui perd la note qu'on venait justement corriger. */
  const [cptEdite, setCptEdite] = useState<string | null>(null);
  /* LE JOUR D'OUVERTURE DU PROGRAMME, en cours de saisie. */
  const [progJour, setProgJour] = useState('');
  const [editLocks, setEditLocks] = useState('');
  const [editCm, setEditCm] = useState('');
  const [editNote, setEditNote] = useState('');
  const [fusionOpen, setFusionOpen] = useState(false);
  const [allTemps] = useClientTemps();
  const myTemps = tempsOf(allTemps, client.id);
  const today = todayISO();

  /* Identité éditable — nom, téléphone, ville, segment principal. État local,
     enregistré en un geste ; réinitialisé quand on change de cliente. */
  const [segmentList] = useSegments();
  /* L'indicatif du pays est posé par le sélecteur du champ (défaut : la branche) ;
     `numeroTelReel` ramène à vide un champ qui ne porte qu'un indicatif, pour ne
     pas enregistrer un « +229 » creux. */
  const [idName, setIdName] = useState(client.name);
  const [idPhone, setIdPhone] = useState(client.phone);
  const [idPhone2, setIdPhone2] = useState(client.phone2 ?? '');
  /* Qui répond à chaque numéro (« Maman », « Papa »), 27 octobre 2026. */
  const [idPhoneNom, setIdPhoneNom] = useState(client.phoneNom ?? '');
  const [idPhone2Nom, setIdPhone2Nom] = useState(client.phone2Nom ?? '');
  const [idEmail, setIdEmail] = useState(client.email ?? '');
  const [idCity, setIdCity] = useState(client.city);
  /* Sa profession (7 novembre 2026). */
  const [idProfession, setIdProfession] = useState(client.profession ?? '');
  useEffect(() => {
    setIdName(client.name);
    setIdPhone(client.phone);
    setIdPhone2(client.phone2 ?? '');
    setIdPhoneNom(client.phoneNom ?? '');
    setIdPhone2Nom(client.phone2Nom ?? '');
    setIdEmail(client.email ?? '');
    setIdCity(client.city);
    setIdProfession(client.profession ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id]);

  /* Confirmer la date prédite en un geste : un vrai RDV, duplicata du dernier rituel
     (mêmes prestations, même maître, même heure) posé à la date anticipée. */
  const confirmPredicted = () => {
    if (!predicted.iso || !predicted.template) return;
    const t = predicted.template;
    const created: Appointment = {
      id: uid(),
      branchId: branch.id,
      clientId: client.id,
      serviceIds: [...t.serviceIds],
      date: predicted.iso,
      time: t.time,
      master: t.master,
      status: 'confirmé',
      source: 'trone',
    };
    appointmentsStore.set((prev) => [...prev, estampilleLaPose(created)]);
  };

  /* Ajuster avant de confirmer : ouvre la modale pré-remplie du duplicata. */
  const adjustPredicted = () => {
    const t = predicted.template;
    setAdjust({
      clientId: client.id,
      serviceIds: t ? [...t.serviceIds] : undefined,
      date: predicted.iso ?? undefined,
      time: t?.time,
      master: t?.master,
    });
  };

  /* La couronne — persistance immédiate ; ce bloc alimente le statut dans Ma Couronne. */
  const patch = (p: Partial<Client>) =>
    clientsStore.set((prev) => prev.map((c) => (c.id === client.id ? { ...c, ...p } : c)));

  /* LES JOURS DE LA SEMAINE, avec ceux que la Maison ferme — lus des réglages,
     jamais écrits en dur : le jour de fermeture est un choix de la Maison, et
     il a déjà bougé. Lundi en tête, comme on lit une semaine de travail. */
  const [reglagesSalon] = useSettings();
  const JOURS_SEMAINE = useMemo(() => {
    const cles = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
    const noms = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    return [1, 2, 3, 4, 5, 6, 0].map((n) => ({
      n,
      label: noms[n],
      ferme: !!reglagesSalon.hours.find((h) => h.key === cles[n])?.closed,
    }));
  }, [reglagesSalon]);

  /* Photo de profil — réduite avant d'être écrite (voir readImageDownscaled).
     Le portrait suit la cliente partout : listes, carnet, factures, Ma Couronne. */
  const onPhoto = async (file?: File) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      patch({ photo: await readImageDownscaled(file) });
    } catch {
      alerte('Cette image n’a pas pu être lue. Essayez une photo JPEG ou PNG.');
    } finally {
      setPhotoBusy(false);
    }
  };

  /* ON DEMANDE AVANT DE RETIRER. Le portrait suit la cliente partout (listes,
     carnet, factures, Ma Couronne) et il ne se récupère pas : le fichier
     d'origine est sur un téléphone, pas dans le Trône. */
  const retirerLaPhoto = async () => {
    setMenuPhoto(false);
    if (!await demande({
      quoi: 'Portrait de la cliente',
      titre: `Retirer la photo de ${client.name} ?`,
      dit: 'Elle disparaîtra des listes, du carnet et de Ma Couronne. La fiche et son histoire ne bougent pas.',
      scelle: 'Le fichier d’origine est sur un téléphone, pas dans Le Trône : il faudra la reprendre pour en remettre une.',
      accepter: 'Retirer la photo',
      refuser: 'Garder la photo',
      dur: true,
    })) return;
    patch({ photo: null });
  };

  const choisirUnFichier = () => {
    setMenuPhoto(false);
    fichierPhoto.current?.click();
  };

  /* Enregistrement de l'identité — le nom ne peut pas être vidé ; le segment
     principal remplace le premier segment (ou le retire si laissé vide). */
  const idDirty =
    idName !== client.name || numeroTelReel(idPhone) !== client.phone || idCity !== client.city
    || numeroTelReel(idPhone2) !== (client.phone2 ?? '') || idEmail !== (client.email ?? '')
    || idPhoneNom.trim() !== (client.phoneNom ?? '') || idPhone2Nom.trim() !== (client.phone2Nom ?? '')
    || idProfession.trim() !== (client.profession ?? '');
  /* UN ENREGISTREMENT MUET SE LIT COMME UNE PANNE. L'écriture se faisait bien,
     mais rien ne le disait : le bouton se grisait, et l'on croyait que le clic
     n'avait servi à rien. On le dit donc, brièvement. */
  const [idSaved, setIdSaved] = useState(false);
  useEffect(() => {
    if (!idSaved) return;
    const t = window.setTimeout(() => setIdSaved(false), 2600);
    return () => window.clearTimeout(t);
  }, [idSaved]);
  const saveIdentity = () => {
    patch({
      name: idName.trim() || client.name, phone: numeroTelReel(idPhone), phone2: numeroTelReel(idPhone2) || undefined,
      phoneNom: idPhoneNom.trim() || undefined, phone2Nom: numeroTelReel(idPhone2) ? idPhone2Nom.trim() || undefined : undefined,
      email: idEmail.trim() || undefined, city: idCity.trim(), profession: idProfession.trim() || undefined,
    });
    setIdSaved(true);
  };

  /* Segments — multi-sélection depuis la liste gérée (Paramètres), persistée immédiatement. */
  const toggleSegment = (seg: string) =>
    patch({ segments: client.segments.includes(seg) ? client.segments.filter((s) => s !== seg) : [...client.segments, seg] });
  const addSegment = async () => {
    const name = await demandeUnTexte({
      quoi: 'Segment de la Maison',
      titre: 'Ajouter un segment ?',
      dit: 'Il rejoindra la liste proposée dans le CRM, sur tous les appareils, et sera posé sur cette fiche.',
      etiquette: 'Le nom du segment',
      gabarit: 'Diaspora, Mariée, Étudiante…',
      accepter: 'Ajouter le segment',
      refuser: 'Ne rien ajouter',
    });
    if (!name) return;
    segmentsStore.set((prev) => (prev.some((s) => s.toLowerCase() === name.toLowerCase()) ? prev : [...prev, name]));
    if (!client.segments.some((s) => s.toLowerCase() === name.toLowerCase())) patch({ segments: [...client.segments, name] });
  };

  /* Cadeau anniversaire — pousse une notification à la cliente + garde une trace au Trône. */
  const [giftBusy, setGiftBusy] = useState(false);
  const giftedThisYear = !!client.birthdayGiftAt && client.birthdayGiftAt.slice(0, 4) === todayISO().slice(0, 4);
  const giftBirthday = async () => {
    const first = appelDe(client);
    /* UN CADEAU SE CONFIRME (20 novembre 2026) : il part sur son téléphone et
       se note « offert cette année ». Un clic à côté ne doit rien offrir. */
    if (!await demande({
      quoi: 'Séance anniversaire',
      titre: giftedThisYear ? `Renvoyer le cadeau à ${first} ?` : `Offrir une séance d’anniversaire à ${first} ?`,
      dit: giftedThisYear
        ? 'La notification repart sur son téléphone, si elle a activé Ma Couronne.'
        : 'Une notification part sur son téléphone si elle a activé Ma Couronne, et la séance est notée offerte cette année.',
      accepter: giftedThisYear ? 'Renvoyer' : 'Offrir la séance',
      refuser: 'Ne rien envoyer',
    })) return;
    setGiftBusy(true);
    const n = await pushToClient(
      client.id,
      `Joyeux anniversaire, ${maisonNom()}`,
      `${first}, une séance vous est offerte pour votre anniversaire. La Maison vous attend pour la célébrer.`,
      '/couronne/',
      client.email,
    );
    patch({ birthdayGiftAt: todayISO() });
    setGiftBusy(false);
    alerte(
      n > 0
        ? `Cadeau envoyé, notification reçue sur le téléphone de ${first}.`
        : `Cadeau enregistré côté Trône. ${first} n'a pas activé les notifications sur Ma Couronne, rien poussé sur son téléphone.`,
    );
  };
  /* OFFERTE PAR ERREUR — le geste inverse (20 novembre 2026). Une marque qui
     ne se défait nulle part est un piège. */
  const retirerLeCadeau = async () => {
    const first = appelDe(client);
    if (!await demande({
      quoi: 'Séance anniversaire',
      titre: `Retirer la séance offerte à ${first} ?`,
      dit: 'Sa fiche ne la dira plus offerte cette année.',
      suite: 'Une notification déjà reçue sur son téléphone ne se rappelle pas.',
      accepter: 'Retirer la séance',
      refuser: 'La garder',
    })) return;
    patch({ birthdayGiftAt: undefined });
    toast(`Séance anniversaire retirée de la fiche de ${first}.`);
  };

  /* Note de la maison — texte libre éditable, consultations préservées à part. */
  const parsedNotes = splitNotes(client.notes);
  const [consultOpen, setConsultOpen] = useState(false);
  /* L'ARCHIVE (23 décembre 2026) : ses consultations menées à l'écran de Rubis, à rouvrir. */
  const [lignesRubis] = useConsultationsRubis();
  const consultationsDeRubis = useMemo(() => sesConsultations(lignesRubis, client.id), [lignesRubis, client.id]);
  /* LES PROPOSITIONS EN PDF (24 décembre 2026) : chaque consultation du carnet garde ses propositions ;
     la fiche en ouvre une au papier de la Maison, d'un toucher, sans rouvrir le formulaire. */
  const { buildPdfData: papierDeLaPiece } = useLaPieceEnPdf();
  const cibleDeRubis = (cle: string) => {
    const produit = products.find((p) => p.id === cle);
    if (produit) return { produitId: produit.id, nom: produit.name };
    const f = ficheDeLaCle(cle, tousServices);
    return f ? { serviceId: f.id, nom: f.name } : undefined;
  };
  const ouvreLaProposition = (c: ConsultationRubis, rang: number) => {
    const a = c.ecrit?.propositions;
    if (!a) return;
    const piece = pieceDeLaProposition(a, rang, { cible: cibleDeRubis, id: () => `il-${uid()}`, jour: c.jour, branchId: c.branchId, clientId: client.id });
    if (piece) void invoicePdf(papierDeLaProposition(papierDeLaPiece(piece), a, rang, frLongAn(c.jour)));
  };
  const [noteText, setNoteText] = useState(parsedNotes.free);
  const noteDirty = noteText.trim() !== parsedNotes.free;
  const saveNote = () => {
    const merged = [noteText.trim(), parsedNotes.consultRaw].filter(Boolean).join('\n\n');
    patch({ notes: merged || undefined });
  };

  /* Modifier / supprimer une consultation enregistrée (depuis la fiche 360). */
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const editBlock = editIdx != null ? parsedNotes.blocks[editIdx] ?? null : null;
  const persistBlocks = (blocks: ConsultBlock[]) => {
    patch({ notes: serializeNotes(noteText, blocks) || undefined });
    setEditIdx(null);
  };
  const saveConsult = (updated: ConsultBlock) => {
    if (editIdx == null) return;
    persistBlocks(parsedNotes.blocks.map((b, i) => (i === editIdx ? updated : b)));
  };
  const deleteConsult = async () => {
    if (editIdx == null) return;
    if (!await demande({
      quoi: 'Consultation du dossier',
      titre: 'Supprimer cette consultation ?',
      dit: 'Elle quitte le dossier de la cliente, avec ce qui y a été observé.',
      scelle: 'Rien ne pourra la rétablir, sauf une sauvegarde antérieure à aujourd’hui.',
      accepter: 'Supprimer la consultation',
      refuser: 'Garder la consultation',
      dur: true,
    })) return;
    persistBlocks(parsedNotes.blocks.filter((_, i) => i !== editIdx));
  };

  const bday = client.birthday ? bdayInfo(client.birthday) : null;
  const phoneDigits = digitsOf(client.phone);
  const phone2Digits = client.phone2 ? digitsOf(client.phone2) : '';

  /* Itinéraire vers la cliente : position GPS précise (partagée à la livraison)
     si disponible, sinon recherche par ville. */
  const itineraireHref = client.geo
    ? `https://www.google.com/maps/dir/?api=1&destination=${client.geo.lat},${client.geo.lng}`
    : client.city.trim()
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(client.city.trim())}`
      : null;

  /* Amène un champ d'identité à l'œil et le met en saisie (Appeler/Itinéraire sans info). */
  /* ══ LES CINQ CASES SONT DEVENUES DES PORTES — 11 septembre 2026 ══
     « Rendre cliquable : locks, à la maison, cadence, longueur, couronne »
     (Yéman). Elles ANNONÇAIENT sans rien ouvrir : lire « Longueur · à
     constater » et devoir ensuite chercher dans quel panneau elle se saisit,
     c'est exactement le geste que la bande devait épargner.

     CHACUNE MÈNE À CE QUI LA CORRIGE, et la même précision qu'ailleurs : on
     n'ouvre pas « la fiche », on ouvre LE panneau, déplié, sous les yeux.
     « À la Maison » ne se corrige pas, elle se raconte : elle mène à Son
     histoire (1er décembre 2026 ; elle menait au Parcours). Le panneau vit
     dans une section : elle s'ouvre d'abord. */
  const ouvrePanneau = (nom: string) => {
    ouvre(SECTION_DU_PANNEAU[nom] ?? 'couronne');
    setPanEdite(nom);
    /* Après le rendu, sinon on chercherait un panneau que React n'a pas
       encore déplié — et la page ne bougerait pas d'un pixel. */
    window.setTimeout(() => {
      document.getElementById(`c360-pan-${nom}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const focusField = (id: string) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => el.focus(), 250);
  };

  /* ----- Fiche financière ----- */
  const honored = appts.filter((a) => a.status === 'honoré');
  /* VENUES, PAS LIGNES — deux rituels le même jour font une seule visite. C'est
     ce que compte `usePassageVivant` pour lever la marque ; la fiche doit dire
     le même chiffre, sinon le comptoir voit « 2 séances » et s'étonne qu'elle
     soit encore de passage. */
  const venues = venuesHonorees(appts, client.id);
  /* LE STATUT DE FIDÉLITÉ (25 août) : Cercle par SES venues, ou prix convenu, ou
     Foyer. Un seul juge, `statutFidelite`, partagé avec Ma Couronne. Il faut TOUT
     le carnet de la branche pour la dépense du foyer. */
  const branchAppts = useBranchAppointmentsAvecEssais();
  const clientsBranche = useBranchClients();
  const [seuilCercle] = useStore(cercleSeuilStore);
  const [seuilFoyer] = useStore(foyerSeuilStore);
  const [pointsOn] = useStore(pointsEnabledStore);
  const [cercleOuvert] = useStore(cercleActifStore);
  const [foyerOuvert] = useStore(foyerActifStore);
  const statut = statutFidelite(client, clientsBranche, families, branchAppts, seuilCercle, seuilFoyer, cercleOuvert, foyerOuvert);
  const venuesCercle = statut.venues;
  const [foyerTiers] = useFoyerTiers();
  const palierFoyer = statut.foyer ? meilleurPalierFoyer(statut.depenseFoyer, foyerTiers) : null;
  const myInvoices = invoices.filter((i) => i.clientId === client.id);

  /* Bilan de séance — le Carnet de Suivi se RÉDIGE et se REMET depuis la
     modale (BilanModal) : la remise s'enregistre au registre, la cliente le
     lit sur Ma Couronne, l'impression reste. L'ancien lien direct vers la
     papeterie amnésique est parti avec elle. */
  const [bilanOpen, setBilanOpen] = useState(false);
  const [registreOuvert, setRegistreOuvert] = useState(false);
  const [demanderOuvert, setDemanderOuvert] = useState(false);
  /* Documents : l'année dépliée, une seule à la fois ; null = la plus récente. */
  const [anneeOuverte, setAnneeOuverte] = useState<{ de: string; annee: string } | null>(null);
  /* Documents : l'outil « Remplacer une prestation », ouvert pour cette fiche. */
  const [remplaceOuvertPour, setRemplaceOuvertPour] = useState<string | null>(null);
  const estDirection = useEstDirection();
  const [tousBilans] = useBilans();
  const dernierBilan = dernierBilanDe(tousBilans, client.id);
  /* SES BILANS À ELLE, dans l'ordre du temps — c'est la suite qui fait la
     courbe, pas le dernier relevé. */
  const mesBilans = tousBilans.filter((b) => b.clientId === client.id);
  /* CE QU'ELLE A DÉPENSÉ, ET NON CE QU'ELLE A REÇU. Un rituel qu'on lui a
     offert ne compte pas dans sa dépense ; un rituel qu'elle a offert à une
     autre, si — et il ne figure pas dans `appts`, qui ne contient que ses
     rendez-vous à elle. On relit donc tout le carnet de la branche. */
  const carnetBranche = useBranchAppointmentsAvecEssais();
  const tetesBranche = useBranchClients();
  /* Les têtes qu'elle porte — ses mineurs, si elle est le parent payeur. */
  const [famillesFiche] = useFamilies();
  const portees = tetesPortees(client, tetesBranche, famillesFiche, todayISO());
  const nomTete = (id: string | undefined) => tetesBranche.find((c) => c.id === id)?.name ?? 'une cliente';

  /* ----- LE COMPTE FAMILLE, TEL QUE FINANCES LE TIENT -----
     Le rattachement se décide dans Comptes & Avoirs, mais il se lit ici : c'est
     sur la fiche qu'on se demande qui règle pour qui. On montre donc le compte
     entier — tous ses membres, pas seulement les mineurs — avec le parent
     payeur et l'avoir du compte, et chaque membre s'ouvre d'un clic. */
  const membresDuCompte = useMemo(() => {
    if (!clientFamily) return [] as Client[];
    const payeur = clientFamily.payerClientId;
    return tetesBranche
      .filter((c) => c.familyId === clientFamily.id && c.id !== client.id)
      .sort((a, b) => {
        /* Le payeur d'abord — c'est lui qui explique le compte. Puis les aînés :
           un foyer se lit du plus grand au plus petit. */
        if (a.id === payeur) return -1;
        if (b.id === payeur) return 1;
        return (a.birthday ?? '').localeCompare(b.birthday ?? '');
      });
  }, [clientFamily, tetesBranche, client.id]);
  const estLePayeur = clientFamily?.payerClientId === client.id;
  /* LES RENDEZ-VOUS DU FOYER, sur la fiche de celle qui règle et qui amène.
     Les siens sont déjà listés plus haut ; ici, ceux des autres membres. */
  const tousLesRdv = useBranchAppointmentsAvecEssais();
  const rdvDuFoyer = useMemo(
    () => (estLePayeur
      ? rendezVousAVenirDuFoyer(tousLesRdv, membresDuCompte.map((m) => m.id), today)
      : []),
    [estLePayeur, tousLesRdv, membresDuCompte, today],
  );
  const nomDe = (id: string) => tetesBranche.find((c) => c.id === id)?.name ?? 'Un membre';
  const avoirDuCompte = clientFamily
    ? creditBalanceOf(credits, { type: 'family', id: clientFamily.id })
    : 0;

  /* LES FACTURES DU COMPTE. Tout est réglé par le parent, mais chaque pièce
     reste au nom de celle qu'elle concerne : la facture d'un enfant ne
     figurait donc nulle part sur la fiche du parent, alors que c'est lui qui
     l'a payée — et qui vient la réclamer.
     26 OCTOBRE 2026 : CHACUNE LES SIENNES, LE PAYEUR TOUTES. La rubrique
     montrait, chez CHAQUE membre, toutes les pièces des autres : la fiche
     d'une enfant portait toutes celles de sa mère (« le compte enfant doit
     avoir juste la facture qui le concerne », Yéman). Voir
     factures-du-compte-pur.ts. */
  const clienteDuRdv = useMemo(() => new Map(carnetBranche.map((a) => [a.id, a.clientId])), [carnetBranche]);
  const documentsDuCompte = useMemo(() => {
    if (membresDuCompte.length === 0) return [];
    return facturesDuCompte(invoices, {
      moi: client.id, autresMembres: membresDuCompte.map((m) => m.id), estLePayeur, clienteDuRdv,
    });
  }, [invoices, membresDuCompte, client.id, estLePayeur, clienteDuRdv]);
  /* Pour qui est une pièce, quand ce n'est pas la tête à qui elle est adressée. */
  const pourUneAutre = (o: (typeof invoices)[number]): string | null => {
    const qui = pourQui(o, clienteDuRdv);
    return qui && qui !== o.clientId ? nomTete(qui) : null;
  };
  const payesParElle = carnetBranche.filter((a) => a.status === 'honoré' && apptPayeurId(a) === client.id);
  const offertsAElle = honored.filter((a) => a.offertPar && a.offertPar !== client.id);
  const offertsParElle = payesParElle.filter((a) => a.clientId !== client.id);

  /* LE LIEN QUI COMPTE, ET NON LE LIEN TOUT COURT — 16 août 2026.

     « 4 documents à 35 000 F font 140 000 F » (Yéman, sur la fiche de Kèmi qui
     en affichait 105 000). `linkedIds` se construisait sur TOUS ses
     rendez-vous : une pièce payée dont le rituel n'est PAS compté — pas encore
     honoré, ou payé par le compte famille — était donc retranchée des extras…
     pendant que son rituel, lui, ne comptait pas non plus. L'argent tombait
     ENTRE DEUX CHAISES et disparaissait du total dépensé, sans que rien ne le
     signale.

     L'INVARIANT, désormais : une pièce payée compte EXACTEMENT UNE FOIS — par
     son rituel quand ce rituel est compté, par elle-même sinon. On ne retranche
     donc que les pièces des rituels DÉJÀ dans `payesParElle`, y compris celles
     de leurs versements successifs. */
  const linkedIds = useMemo(() => {
    const set = new Set<string>();
    for (const a of payesParElle) {
      if (a.invoiceId) set.add(a.invoiceId);
      for (const p of a.payments ?? []) if (p.invoiceId) set.add(p.invoiceId);
    }
    return set;
  }, [payesParElle]);
  /* Factures payées hors règlements de RDV (produits, POS) — évite le double
     comptage. Les pièces « Règlement · … » restent écartées : ce sont les
     versements partiels d'un rituel, jamais une dépense à part. */
  const paidExtras = myInvoices.filter((i) =>
    i.kind === 'facture' && i.status === 'payée' && !linkedIds.has(i.id)
    && !i.lines.some((l) => l.label.startsWith('Règlement ·')),
  );
  const spend = payesParElle.reduce((s, a) => s + apptNetXof(a, byId), 0)
    + paidExtras.reduce((s, i) => s + invoiceTotal(i), 0);
  const basketCount = payesParElle.length + paidExtras.length;
  const basket = basketCount > 0 ? Math.round(spend / basketCount) : 0;

  /* Solde dû — tout RDV non annulé dont il reste à encaisser. */
  const owing = appts
    .filter((a) => a.status !== 'annulé' && apptDueXof(a, byId) > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  /* ══ CE QUI PRESSE, UNE SEULE DÉFINITION — 20 octobre 2026 ══════════════
     Le solde de la cliente vient du juge unique (`soldeDeLaCliente`) : ses
     rituels qui gardent un reste ET les échéances échues de ses formules,
     l'à venir à part, l'avoir à part. Six calculs disaient « ce qu'elle
     doit » au Trône ; celui-ci est celui que Ma Couronne lui montre. */
  const releveDuSolde = releveDeLAbonnee({
    jour: jourDeCotonou(), clientId: client.id, subs, plans, appts, invoices,
    prixDuContrat: (s, p) => prixVenduXof(s as Subscriber, p, s.cycle ?? 'mensuel'),
    restesHorsFormule: owing.map((a) => ({ id: a.id, genre: 'rituel' as const, date: a.date, resteXof: apptDueXof(a, byId) })),
  });
  const solde = releveDuSolde.solde;
  /* UN CONTRAT SANS ÉCHÉANCIER N'EST JAMAIS EN RETARD (20 octobre 2026) : son
     reste est « à convenir avec la Maison » (le juge le met à part), jamais
     ajouté à ce qui est dû aujourd'hui. */
  const echeanciersAPoser = releveDuSolde.contrats.map((c) => ({ c, ap: echeancierAPoser(c) })).filter((x) => !!x.ap);
  const lignesDues = solde.lignes.filter((l) => l.statut === 'a-regler-aujourdhui' || l.statut === 'en-retard');
  const due = lignesDues.reduce((n, l) => n + l.montantXof, 0);
  const rituelsEchus = owing.filter((a) => a.date <= jourDeCotonou());
  const echeancesEchues = lignesDues.filter((l) => l.genre === 'echeance' || l.genre === 'resiliation');
  /* LE RELEVÉ DE COMPTE — un rituel par ligne, à ce qu'il RESTE à payer (pas
     à son prix plein : ce qui a déjà été versé n'est plus dû, et un relevé
     qui le réclamerait serait faux). Le numéro porte la date du jour et
     l'identifiant de la cliente : deux relevés du même jour ne se confondent
     pas, et aucun compteur de facture n'est consommé — un relevé ne se
     comptabilise pas, il constate.

     LE RITUEL SE RÉSUME (15 août) : `apptResume` et non `apptLabel`, et LE
     COMPTE OUVRE LA LIGNE dès qu'il y a plusieurs gestes — « 3 prestations ·
     A + B + C ». Un rituel entier se présentait sous le seul nom de sa
     première prestation, coupé net par le papier : 75 000 F semblaient
     réclamés pour un shampoing. La QUANTITÉ reste à 1 — la ligne compte des
     RITUELS, et son prix unitaire est ce qu'il en reste à payer. */
  const releveDeCompte = async () => {
    if (!owing.length) return;
    /* LA LIGNE LÉGALE, COMME SUR LES FACTURES (10 octobre 2026) : un relevé
       qui réclame de l'argent nomme la Maison qui le réclame, RCCM et IFU.
       Le jour du relevé décide, par le même juge que la facture
       (`maisonRaisonDuPdfAu`) : un seul jour pour le numéro, la date, la note
       et la ligne, jamais deux lectures de l'horloge. */
    const jour = todayISO();
    const lignes = owing.map((a) => {
      /* Le compte se prend sur les prestations RETROUVÉES au catalogue, comme
         le résumé : une prestation retirée du catalogue ne doit pas faire
         annoncer trois noms puis n'en montrer que deux. */
      const n = apptServices(a, byId).length;
      const resume = apptResume(a, byId);
      return {
        label: `${frShortAn(a.date)} · ${n > 1 ? `${n} prestations · ` : ''}${resume}`,
        qty: 1,
        unit: fmtMoney(apptDueXof(a, byId), currency),
        total: fmtMoney(apptDueXof(a, byId), currency),
      };
    });
    await invoicePdf({
      kind: 'releve',
      number: `${jour.replace(/-/g, '')}-${client.id.slice(-4).toUpperCase()}`,
      houseName: maisonNom(),
      date: jour,
      clientName: client.name,
      clientPhone: client.phone,
      lines: lignes,
      subtotal: fmtMoney(due, currency),
      total: fmtMoney(due, currency),
      reste: fmtMoney(due, currency),
      status: 'à régler',
      note: `Relevé arrêté au ${frLongAn(jour)} · ${owing.length} rituel${owing.length > 1 ? 's' : ''} non soldé${owing.length > 1 ? 's' : ''}.`,
      legal: maisonRaisonDuPdfAu(jour),
    });
  };

  const myPoints = pointsHistory.filter((e) => e.clientId === client.id).slice(0, 4);

  /* ----- Présence Ma Couronne ----- */
  const mySessions = sessions.filter((s) => s.clientId === client.id);
  const onlineNow = mySessions.some((s) => isOnline(s));
  const lastSeenISO = mySessions.reduce<string | null>(
    (acc, s) => (!acc || s.lastSeenAt > acc ? s.lastSeenAt : acc), null,
  );
  const totalSec = mySessions.reduce((s, x) => s + (x.durationSec || 0), 0);
  const lastScreen = mySessions
    .slice()
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))[0]?.screen;

  /* ----- Factures & devis — tous ses documents, du plus récent au plus ancien.
     Chacun s'ouvre depuis la fiche : la maison n'a plus à quitter la cliente
     pour retrouver une pièce. ----- */
  const documents = [...myInvoices].sort((a, b) => b.date.localeCompare(a.date));

  /* UNE PIÈCE, UNE LIGNE — 26 octobre 2026 (« mieux voir chaque rubrique, que
     tout soit mieux écrit ») : la date d'abord, le numéro en petit, ce que la
     pièce paie, le montant, et son état en mots. « Réglée » se dit doucement ;
     un reste se lit en rouge avec son montant. Un devis reste gris : il ne
     compte dans aucun total. */
  /* Chaque libellé avec ses mots en clair, lus au catalogue par le nom
     exact (1er décembre 2026) : la pièce, elle, garde le nom écrit. */
  const prestationDe = (o: Invoice): string => {
    const ls = (o.lines ?? []).map((l) => (l.label ?? '').trim()).filter(Boolean).map((l) => libelleDit(l, tousServices));
    if (ls.length === 0) return '';
    return ls.length === 1 ? ls[0] : `${ls[0]} et ${ls.length - 1} autre${ls.length > 2 ? 's' : ''}`;
  };
  const etatDeLaPiece = (o: Invoice): { texte: string; ton: 'ok' | 'du' | 'doux' } => {
    if (o.kind === 'devis') return { texte: o.status === 'acceptée' ? 'Accepté' : 'Devis', ton: 'doux' };
    if (o.status === 'brouillon') return { texte: 'Brouillon', ton: 'doux' };
    const reste = invoiceResteXof(o);
    return reste > 0 ? { texte: `Reste ${fmtMoney(reste, currency)}`, ton: 'du' } : { texte: 'Réglée', ton: 'ok' };
  };
  /* UN CLIC OUVRE LE RENDEZ-VOUS — 27 octobre 2026 (« quand je clique sur un
     document, il faut l'ouvrir… ouvre le RDV, pas la facture », Yéman). La
     ligne envoyait vers Factures, DERRIÈRE la fiche restée ouverte : rien ne
     paraissait s'ouvrir. Le rendez-vous de la pièce (son `apptId`, sinon celui
     qui la porte en `invoiceId`) s'ouvre ici, par-dessus la fiche ; une vente
     sans rendez-vous (la Gamme) ouvre sa facture.
     DEPUIS QUE LA FICHE EST UNE PAGE (1er décembre 2026), la facture prend sa
     place, et le retour du navigateur ramène à la fiche : la refermer d'abord
     ferait deux navigations qui se croisent. */
  const rdvDeLaPiece = (o: Invoice): Appointment | undefined =>
    (o.apptId ? carnetBranche.find((a) => a.id === o.apptId) : undefined) ?? carnetBranche.find((a) => a.invoiceId === o.id);
  const ouvreLaPiece = (o: Invoice) => {
    const rdv = rdvDeLaPiece(o);
    if (rdv) { setEditAppt(rdv); return; }
    navigate(`/factures?id=${o.id}`);
  };
  const piecesEnLignes = (pieces: Invoice[], o2: { avecPour: boolean; avecQui?: boolean }) => (
    <div className="trc-lignes-doc">
      <div className="trc-lignes-doc__legende" aria-hidden="true">
        <span>Date</span><span>Pièce</span><span>{o2.avecQui ? 'Pour qui · prestation' : 'Prestation'}</span>
        <span className="num">Montant</span><span className="num">État</span>
      </div>
      {pieces.map((o) => {
        const etat = etatDeLaPiece(o);
        const avecPour = o2.avecPour;
        const quoi = `${o.kind === 'devis' ? 'Devis · ' : ''}${o2.avecQui ? `${nomTete(o.clientId)} · ` : ''}${prestationDe(o)}${avecPour && pourUneAutre(o) ? ` · pour ${pourUneAutre(o)}` : ''}`;
        return (
          <button
            type="button"
            key={o.id}
            className={`trc-ligne-doc${o.kind === 'devis' ? ' est-devis' : ''}`}
            title={rdvDeLaPiece(o) ? `Ouvrir le rendez-vous de la pièce ${o.number}` : `Ouvrir ${o.kind === 'devis' ? 'le devis' : 'la facture'} ${o.number}`}
            onClick={() => ouvreLaPiece(o)}
          >
            <span className="trc-ligne-doc__date">{frJourAn(o.date)}</span>
            <span className="trc-ligne-doc__no">{o.number}</span>
            <span className="trc-ligne-doc__quoi" title={(o.lines ?? []).map((l) => libelleDit(l.label, tousServices)).join(' · ')}>{quoi || '—'}</span>
            <span className="trc-ligne-doc__montant">{fmtMoney(invoiceTotal(o), currency)}</span>
            <span className={`trc-ligne-doc__etat est-${etat.ton}`}>{etat.texte}</span>
          </button>
        );
      })}
    </div>
  );

  /* ----- Rendez-vous ----- */
  const history = [...appts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  /* ══ LES NOTES DU CARNET REMONTENT SUR LA FICHE — 5 septembre 2026 ══
     « Quand je prends RDV et je mets une note, est-ce que cela peut apparaître
     quelque part sur la fiche du client aussi ? » (Yéman).

     ELLES DORMAIENT DANS LEUR RITUEL. « Comptage de locks ce jour : 445 » est
     une observation clinique : elle ne vaut pas pour un rendez-vous, elle vaut
     pour une TÊTE, et sa valeur vient justement de la suite — 427 en février,
     445 en mai, on voit la couronne pousser. Il fallait rouvrir chaque
     rendez-vous, un par un, pour la reconstituer.

     ON NE RECOPIE RIEN. La note reste écrite sur son rituel, seul endroit où
     elle se corrige ; la fiche ne fait que la LIRE, avec sa date. Une note
     recopiée sur deux documents finit par en contredire un.

     LES NOTES DE LA MAISON, PAS CELLES DES MACHINES. Les rendez-vous posés par
     la cadence ou la reprise portent une note technique (« Cadence de
     l'abonnement », « Reprise posée à la clôture ») : elles ne disent rien de
     la tête et encombreraient le fil. */
  const notesDuCarnet = [...appts]
    .map((a) => ({ appt: a, dit: noteDeLaMaison(a.note) }))
    .filter((n) => n.dit !== '')
    .sort((x, y) => y.appt.date.localeCompare(x.appt.date));

  const upcomingAll = appts
    .filter((a) => a.date >= today && a.status !== 'annulé' && a.status !== 'honoré')
    .sort((a, b) => a.date.localeCompare(b.date) || timeToMin(a.time) - timeToMin(b.time));
  const upcoming = upcomingAll[0];

  /* CHOISIR À LA MAIN, C'EST FIGER. La lecture automatique (shared/persona.ts)
     relit l'archétype à chaque mouvement du carnet ; sans ce verrou, elle
     effacerait le lendemain le jugement porté ici. */
  const setPersona = (persona: string) => {
    clientsStore.set((prev) => prev.map((c) => (c.id === client.id ? { ...c, persona, personaFige: true } : c)));
    setPickPersona(false);
  };

  /* Rendre la fiche à la lecture automatique — le prochain mouvement du carnet
     la reclassera. */
  const libererPersona = () =>
    clientsStore.set((prev) => prev.map((c) => (c.id === client.id ? { ...c, personaFige: undefined } : c)));

  /* Retrait doux — la cliente disparaît des listes sans quitter la Maison. */
  const archiveClient = async () => {
    if (!await demande({
      quoi: 'Retrait doux',
      titre: `Archiver ${client.name} ?`,
      dit: 'Elle sort des listes et des relances sans être supprimée. Sa fiche, son histoire et ses factures restent.',
      suite: 'Vous pourrez la rappeler à tout moment depuis les archives.',
      accepter: 'Archiver la fiche',
      refuser: 'Garder dans les listes',
    })) return;
    patch({ archived: true });
    onClose();
  };

  /* Suppression définitive — les rendez-vous restent au carnet. */
  const deleteClient = async () => {
    /* LA BASE LE GARDE (0264, A4) : la direction seule supprime une fiche ; l'archive reste à tous. */
    const refusA4 = refusAvantDEffacer(estDirection, 'clients', [client], Date.now());
    if (refusA4) { toast(refusA4); return; }
    if (!await demande({
      quoi: 'Suppression définitive',
      titre: `Supprimer la fiche de ${client.name} ?`,
      dit: 'Sa fiche quitte la Clientèle, avec ses notes, ses photos et son suivi.',
      suite: appts.length > 0
        ? `Elle porte ${appts.length} rendez-vous, qui resteront au carnet : la Maison doit pouvoir les justifier.`
        : undefined,
      scelle: 'Rien ne pourra la rétablir, sauf une sauvegarde antérieure à aujourd’hui.',
      accepter: 'Supprimer définitivement',
      refuser: 'Garder la fiche',
      dur: true,
    })) return;
    clientsStore.set((prev) => prev.filter((c) => c.id !== client.id));
    onClose();
  };

  const orderStatusClass = (s: Invoice['status']) =>
    s === 'payée' || s === 'acceptée' ? 'trc-src' : 'trc-src trc-src--indigo';

  return (
    <div className="trv-lafiche mnd-rise">
      {/* ══ LA FICHE EST UNE PAGE — 1er décembre 2026 (La prochaine action,
          choix C11) ══════════════════════════════════════════════════════
          « Une page avec son adresse, à la place du tiroir. En haut : prochain
          rendez-vous, demandes ouvertes, quatre gestes. Puis une seule
          histoire. Les cinq onglets d'aujourd'hui deviennent les sections de
          droite » (maquette validée). L'adresse est `/customers?id=` : le
          retour du navigateur ramène à la liste telle qu'on l'a laissée.

          RIEN DES CINQ ONGLETS N'EST PARTI. Aperçu, Profil, Compte, Parcours
          et Documents se sont rangés : la tête porte ce qui décide, l'histoire
          remplace l'historique du carnet, les rendez-vous à venir et le
          journal des notes, et chaque panneau a trouvé sa section. */}
      <div className="trv-lafiche__retour">
        <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" onClick={onClose}>‹ Clientes</button>
      </div>

      <div className="trv-lafiche-haut">
        <section className="trv-lafiche-carte trv-lafiche-ident" aria-label="Qui elle est">
          <div className="trv-lafiche-ident__qui">
          <span className="trc-avatarwrap" ref={coinPhoto}>
            {/* TOUT SE FAIT SUR LE PORTRAIT. Sans photo, le clic ouvre le
                sélecteur ; avec une photo, il ouvre les deux choix. Le badge
                appareil dit qu'il y a quelque chose à faire ici. */}
            <button
              type="button"
              className="trc-avatar-edit"
              style={{ border: 'none', padding: 0, background: 'none' }}
              disabled={photoBusy}
              title={photoBusy ? 'Traitement…' : client.photo ? 'Changer ou retirer la photo' : 'Ajouter une photo'}
              aria-haspopup={client.photo ? 'menu' : undefined}
              aria-expanded={client.photo ? menuPhoto : undefined}
              onClick={() => (client.photo ? setMenuPhoto((v) => !v) : choisirUnFichier())}
            >
              <Avatar client={client} size={64} />
              <span className="trc-avatar-edit__badge" aria-hidden>{photoBusy ? '…' : <Camera size={12} strokeWidth={1.6} aria-hidden />}</span>
            </button>
            <input
              ref={fichierPhoto}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              disabled={photoBusy}
              onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ''; }}
            />
            {menuPhoto && client.photo && (
              <span className="trc-photomenu" role="menu">
                <button type="button" role="menuitem" onClick={choisirUnFichier}>
                  Changer la photo
                </button>
                <button type="button" role="menuitem" className="trc-photomenu__ote" onClick={retirerLaPhoto}>
                  Retirer la photo
                </button>
              </span>
            )}
            {onlineNow && <span className="trc-dot-online" title="En ligne sur Ma Couronne" />}
          </span>
            <div className="trv-lafiche-ident__nom">
              <h1 className="trv-lafiche-ident__h">{client.name}{estUneFicheDEssai(client) && <BadgeEssai />}</h1>
              <span className="trv-lafiche-ident__sous">
                {[numeroVoile(client.phone) || 'Sans numéro', depuisLaMaison ? `cliente depuis ${moisEtAnnee(depuisLaMaison)}` : ''].filter(Boolean).join(' · ')}
              </span>
              {/* LE CALIBRE SOUS SON NOM — 5 septembre 2026 : c'est ce qui commande
                  son prix. Absent tant qu'on n'a pas compté. */}
              <span className="trv-lafiche-ident__sous">
                {personaName}{client.city ? ` · ${client.city}` : ''}
                {(() => {
                  const b = calibreDeLaTeteAvecMarge(client.lockCount, bands, client.margeCalibre);
                  if (!b || !client.lockCount) return null;
                  return <> · {b.name} · {client.lockCount} locks</>;
                })()}
              </span>
            </div>
          </div>
          {/* LES MARQUES QUI CHANGENT LA DÉCISION : son palier, ses prix
              convenus, le Juste Prix, la marque « de passage ». Une fiche qui ne
              compte pas comme les autres doit le DIRE avant tout le reste. */}
          {(lecturePalier.palier || estDePassage(client) || client.payeuseSeulement || Object.keys(client.prixFixes ?? {}).length > 0 || ((client.priceCoef ?? 1) > 0 && (client.priceCoef ?? 1) !== 1)) && (
            <div className="trv-lafiche-marques">
              {lecturePalier.palier && (
                <span className={`mnd-palier mnd-palier--${RANG_DU_PALIER[lecturePalier.palier]}`} title={PALIER_DIT[lecturePalier.palier].sous}>
                  {lecturePalier.palier}
                </span>
              )}
              {client.payeuseSeulement && <span className="trv-pil trv-pil--faire" title="Elle règle pour les siens et ne se coiffe pas : hors des effectifs, des têtes du foyer et des relances">Règle pour les siens · hors des effectifs</span>}
              {estDePassage(client) && !client.payeuseSeulement && <span className="trv-pil trv-pil--faire" title="Hors têtes actives et relances">De passage</span>}
              {Object.keys(client.prixFixes ?? {}).length > 0 && (
                <button type="button" className="trv-pil trv-pil--faire trv-pil--porte" title="Le détail se lit et se corrige dans Avantages, « Ses prix fermes »." onClick={() => ouvreEtVa('avantages', 'fiche-section-avantages')}>
                  {Object.keys(client.prixFixes ?? {}).length} prix convenu{Object.keys(client.prixFixes ?? {}).length > 1 ? 's' : ''}
                </button>
              )}
              {(client.priceCoef ?? 1) > 0 && (client.priceCoef ?? 1) !== 1 && (
                <span className="trv-pil" title="Tous ses prix sont modulés par ce coefficient, il se règle dans Finances → Le Juste Prix.">
                  Juste Prix ×{String(client.priceCoef).replace('.', ',')}
                </span>
              )}
            </div>
          )}
          {/* LES CINQ GESTES (maquette ; le cinquième, « Suggérer un
              rendez-vous », le 2 décembre 2026) : le rendez-vous s'ouvre
              prérempli comme le « + RDV » d'hier, la suggestion part de sa
              dernière venue, la demande naît avec sa cliente, la note s'écrit
              ici, la conversation s'ouvre dans le Trône. */}
          <div className="trv-lafiche-gestes">
            <Button variant="copper" size="sm" onClick={() => setBookOpen(true)}>Prendre un rendez-vous</Button>
            {voitLeCalendrier && (
              <Button variant="ghost" size="sm" disabled={!peutSuggerer} title={suggestionPrete && !verdictDeLaSuggestion.oui ? verdictDeLaSuggestion.dit : undefined} onClick={() => setSuggerer(true)}>Suggérer un rendez-vous</Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => navigate(VERS.nouvelleDemande(client.id))}>Créer une demande</Button>
            <Button variant="ghost" size="sm" aria-expanded={composeur} onClick={() => { setNoteEditee(null); setComposeur((v) => !v); }}>Ajouter une note</Button>
            {client.phone && phoneDigits ? (
              <Button variant="ghost" size="sm" onClick={() => navigate(cheminDeLaConversation(client.phone) ?? '/conversations')}>Ouvrir la conversation</Button>
            ) : (
              <Button variant="ghost" size="sm" title="Ajoutez un numéro dans son profil" onClick={() => { ouvrePanneau('joindre'); ouvreEtVa('profil', 'c360-phone'); }}>Ouvrir la conversation</Button>
            )}
          </div>
          {/* Le geste grisé dit pourquoi, en une ligne : « Déjà un rendez-vous le 9 déc. », « Jamais venue… ». */}
          {voitLeCalendrier && suggestionPrete && !verdictDeLaSuggestion.oui && (
            <p className="trv-lafiche-gestes__pourquoi" data-suggestion={verdictDeLaSuggestion.raison}>{verdictDeLaSuggestion.dit}</p>
          )}
          {/* LA NOTE S'ÉCRIT AU MÊME ENDROIT, et se reprend d'ici : la règle du
              Fil (on ne touche qu'à ce qu'on a écrit soi-même) ne bouge pas. */}
          {composeur && (
            <div className="trv-lafiche-note" id="c360-note">
              {noteEditee ? (
                <>
                  <input
                    className="mnd-input"
                    value={noteEditTexte}
                    onChange={(ev) => setNoteEditTexte(ev.target.value)}
                    aria-label="Reprendre la note"
                    onKeyDown={(ev) => { if (ev.key === 'Enter') { enregistrerLaNote(noteEditee); setComposeur(false); } }}
                    autoFocus
                  />
                  <Button variant="ghost" size="sm" disabled={!noteEditTexte.trim()} onClick={() => { enregistrerLaNote(noteEditee); setComposeur(false); }}>Enregistrer</Button>
                  <Button variant="ghost" size="sm" onClick={() => { void effacerLaNote(noteEditee); setNoteEditee(null); setComposeur(false); }}>Effacer</Button>
                  <Button variant="ghost" size="sm" onClick={() => { setNoteEditee(null); setComposeur(false); }}>Annuler</Button>
                </>
              ) : (
                <>
                  <input
                    className="mnd-input"
                    value={noteTexte}
                    onChange={(e) => setNoteTexte(e.target.value)}
                    placeholder="Une note sur cette tête…"
                    aria-label="Une note sur cette tête"
                    onKeyDown={(e) => { if (e.key === 'Enter') poserLaNote(); }}
                    autoFocus
                  />
                  <Button variant="ghost" size="sm" disabled={!noteTexte.trim()} onClick={poserLaNote}>Noter</Button>
                  <Button variant="ghost" size="sm" onClick={() => setComposeur(false)}>Fermer</Button>
                </>
              )}
            </div>
          )}
          {/* Le contact rapide de l'ancien en-tête : appeler, l'application
              WhatsApp, le second numéro, l'itinéraire, le lien de réservation
              et sa routine. Une info manquante mène au champ qui la porte. */}
          <div className="trv-lafiche-liens">
            <div className="trc-cover-acts">
              {client.phone ? (
                <a className="trc-cover-act" href={telHref(client.phone)}>Appeler</a>
              ) : (
                <button type="button" className="trc-cover-act trc-cover-act--off" title="Ajoutez un numéro dans l’identité" onClick={() => { ouvrePanneau('joindre'); ouvreEtVa('profil', 'c360-phone'); }}>Appeler</button>
              )}

              {client.phone && phoneDigits ? (
                <>
                  {/* ══ LA SECONDE PORTE — 15 septembre 2026 ═══════════════
                      « Je veux garder la possibilité d'ouvrir le wa.me
                      WhatsApp app de mon téléphone et en même temps la
                      possibilité de rester dans le Trône » (Yéman). La veille,
                      j'avais trop corrigé : j'ai ramené dix-neuf liens dans le
                      Trône au lieu d'en ajouter un second à côté.

                      CE QU'ON PERD EN SORTANT, et le survol le dit : un
                      message écrit dans l'application n'entre pas dans le fil
                      de la Maison. Ce n'est pas un défaut, c'est le prix de
                      cette porte — WhatsApp ne raconte à personne ce qu'on
                      tape chez lui. */}
                  <a
                    className="trc-cover-act"
                    href={lienWaMe(client.phone) ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    title="Ouvrir l’application WhatsApp. Ce qui s’y écrit n’entre pas dans le fil de la Maison."
                  >
                    WhatsApp · l’app
                  </a>
                </>
              ) : (
                <button type="button" className="trc-cover-act trc-cover-act--off" title="Ajoutez un numéro dans l’identité" onClick={() => { ouvrePanneau('joindre'); ouvreEtVa('profil', 'c360-phone'); }}>WhatsApp</button>
              )}

              {/* Second numéro — seulement s'il existe, pour ne pas charger l'en-tête. */}
              {client.phone2 && (
                <a className="trc-cover-act" href={telHref(client.phone2)} title={`Deuxième numéro · ${client.phone2}`}>Appeler · 2</a>
              )}
              {client.phone2 && phone2Digits && (
                <Link className="trc-cover-act" to={cheminDeLaConversation(client.phone2) ?? '/conversations'} title={`Deuxième numéro · ${client.phone2}`}>WhatsApp · 2</Link>
              )}

              {itineraireHref ? (
                <a
                  className="trc-cover-act"
                  href={itineraireHref}
                  target="_blank"
                  rel="noreferrer"
                  title={client.geo ? 'Position GPS précise partagée par la cliente' : 'Itinéraire vers la ville renseignée'}
                >
                  Itinéraire
                </a>
              ) : (
                <button type="button" className="trc-cover-act trc-cover-act--off" title="Ajoutez une ville dans l’identité" onClick={() => { ouvrePanneau('joindre'); ouvreEtVa('profil', 'c360-city'); }}>Itinéraire</button>
              )}

              {/* LE LIEN DE RÉSERVATION (12 novembre 2026) : les parcours du
                  site et le chemin du salon, par WhatsApp ou par l'App. */}
              <button
                type="button"
                className="trc-cover-act trc-cover-act--btn"
                title="Envoyer un lien pour réserver, ou le chemin du salon"
                onClick={() => setLiensOuverts(true)}
              >
                Lien de réservation
              </button>
              <button
                type="button"
                className="trc-cover-act trc-cover-act--btn"
                title="Composer sa routine de soins en trois temps, et la lui envoyer"
                onClick={() => setRoutineOuverte(true)}
              >
                Sa routine
              </button>
            </div>
          </div>
        </section>

            {/* Prochain RDV — réel, ou prédit avec confirmation en un geste. La
                carte indigo de la tête (maquette) : elle ouvre le rendez-vous, et
                dit combien d'autres suivent, lus dans Son histoire. */}
            <div className="trc-next" aria-label="Prochain rendez-vous">
              <div className="trc-next__eyebrow">{upcoming ? 'Prochain rendez-vous' : 'Prochain rendez-vous · prédit'}</div>
              <div className="trc-next__date">
                {upcoming ? `${frLongAn(upcoming.date)} · ${upcoming.time}` : predicted.iso ? `≈ ${frLongAn(predicted.iso)}` : 'À reconquérir'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--indigo-100)', marginTop: 6 }}>
                {upcoming
                  ? `${apptLabelDit(upcoming, byId)} · ${upcoming.master}`
                  : predicted.template
                    ? `${apptLabelDit(predicted.template, byId)} · ${predicted.template.master}`
                    : 'La maison anticipe sa cadence, proposez le fauteuil.'}
              </div>

              {/* Analyse de la cadence — visible seulement sur une prédiction */}
              {!upcoming && predicted.iso && (
                <div className="trc-next__cadence">
                  {predicted.avgDays
                    ? <>Revient {cadenceLabel(predicted.avgDays)}{predicted.sample >= 1 ? ` · d’après ${predicted.sample + 1} visites` : ''}{predicted.confidence ? ` · confiance ${predicted.confidence}` : ''}.</>
                    : 'Première cadence estimée, à confirmer.'}
                  {predicted.overdueDays > 0 && <span className="trc-next__overdue">En retard de {predicted.overdueDays} j</span>}
                </div>
              )}

              {upcoming && (
                <div className="trc-next__acts">
                  <Button variant="ghost-invert" size="sm" onClick={() => setEditAppt(upcoming)}>Ouvrir le rendez-vous</Button>
                  {upcomingAll.length > 1 && (
                    <button type="button" className="trv-lafiche-autres" onClick={() => ouvreEtVa(null, 'fiche-histoire')}>
                      Puis {upcomingAll.length - 1} autre{upcomingAll.length > 2 ? 's' : ''} à venir
                    </button>
                  )}
                </div>
              )}

              {/* LES GESTES DE LA BANDE NE SE RÉPÈTENT PAS ICI quand elle les
                  porte déjà : deux boutons identiques à dix centimètres l'un de
                  l'autre font douter d'avoir cliqué le bon. Sans les prix, la
                  bande ne paraît pas : la carte les porte. « + Proposer un
                  rendez-vous » est devenu le geste « Prendre un rendez-vous »
                  de la tête (1er décembre 2026) : il ne se répète plus ici. */}
              {(due > 0 || !prixVisibles) && !upcoming && predicted.iso && predicted.template && (
                <div className="trc-next__acts">
                  <Button variant="copper" size="sm" onClick={confirmPredicted}>Confirmer ce rendez-vous</Button>
                  <Button variant="ghost-invert" size="sm" onClick={adjustPredicted}>Ajuster la date</Button>
                </div>
              )}
            </div>
      </div>

      {/* AVANT LE FAUTEUIL (31 octobre 2026, choix 1) : le briefing du prochain
          passage, replié, sous la tête. Il vivait sous chaque passage à venir
          de l'historique du carnet. */}
      {upcoming && (
        <div className="trv-lafiche-avant">
          <AvantLeFauteuil appt={upcoming} />
        </div>
      )}

      <DemandesOuvertes dossiers={dossiers} aujourdhui={today} maintenant={Date.now()} />

        {/* ══ ① CE QUI PRESSE OUVRE LA PAGE — 5 septembre 2026 ═════════
            « Page à restructurer. Tout est empilé, les informations viennent
            dans tous les sens » (Yéman, maquette validée).

            LE SOLDE DÛ SE LISAIT PLUS BAS QU'UN CHAMP DE NOTE VIDE. Neuf blocs
            à la même hauteur, dans une colonne : on ouvre une fiche pour
            DÉCIDER, elle répondait en inventaire. Une seule bande dit
            maintenant ce qui attend, avec le geste à côté.

            ELLE RESTE QUAND IL N'Y A RIEN. Une bande qui disparaît fait sauter
            la page d'une fiche à l'autre, et l'œil perd son point d'entrée. */}
      {prixVisibles && (
        <div className={`trc-presse ${due > 0 ? '' : 'trc-presse--calme'}`}>
          <span className="trc-presse__l">
            <span className="trc-presse__t">{due > 0 ? 'Ce qui presse' : 'Rien à recouvrer'}</span>
            <span className="trc-presse__v">
              {due > 0
                ? fmtMoney(due, currency)
                : upcoming ? `${frLongAn(upcoming.date)} · ${upcoming.time}`
                : predicted.iso ? `Elle revient vers le ${frShortAn(predicted.iso)}`
                : 'À reconquérir'}
            </span>
            <span className="trc-presse__s">
              {due > 0
                ? [
                  rituelsEchus.length ? `${rituelsEchus.length} rituel${rituelsEchus.length > 1 ? 's' : ''} · le plus ancien du ${frJourAn(rituelsEchus[0].date)}` : '',
                  echeancesEchues.length ? `${echeancesEchues.length} échéance${echeancesEchues.length > 1 ? 's' : ''} de formule` : '',
                  solde.avoirXof > 0 ? `avoir de ${fmtMoney(solde.avoirXof, currency)} à part` : '',
                  ...lignesDues.filter((l) => l.genre === 'resiliation').map((l) => `reste de résiliation dû le ${frJourAn(l.dueIso ?? '')}`),
                  ...echeanciersAPoser.map((x) => `à convenir avec la Maison · ${fmtMoney(x.ap?.resteXof ?? 0, currency)}, échéancier à poser`),
                ].filter(Boolean).join(' · ')
                : echeanciersAPoser.length ? echeanciersAPoser.map((x) => `Rien d’échu · à convenir avec la Maison, ${fmtMoney(x.ap?.resteXof ?? 0, currency)} : échéancier à poser`).join(' · ')
                : upcoming ? 'Tout est réglé, le fauteuil est posé.'
                : 'Tout est réglé. Rien au carnet.'}
            </span>
          </span>
          <span className="trc-presse__acts">
            {/* LE POINT DU COMPTE — 28 octobre 2026 : dès deux factures à
                régler sur son compte (famille ou elle seule), un PDF et un
                lien, en un toucher, au payeur du compte. */}
            {/* LE POINT FINANCIER (21 novembre 2026) : ses rendez-vous et ses
                factures, les remises, le suivi WhatsApp et les relances
                programmées, sur une page (`/point`). */}
            <Button variant="ghost" size="sm" onClick={() => navigate(`/point?id=${encodeURIComponent(client.id)}`)}>Le point</Button>
            <BoutonDuPoint teteId={client.id} className="mnd-btn mnd-btn--copper mnd-btn--sm" libelle="Envoyer le point" court onOpen={setPointDe} />
            {due > 0 ? (
              <>
                {/* LE RELEVÉ DE COMPTE (15 août) — « comme ça il voit toutes les
                    factures impayées », une pièce, un rituel par ligne. */}
                <Button variant="ghost" size="sm" onClick={() => void releveDeCompte()}>Relevé de compte</Button>
                {rituelsEchus.length > 0 && encaisse && <Button variant="copper" size="sm" onClick={() => encaisse(rituelsEchus[0])}>Encaisser</Button>}
                {echeancesEchues.length > 0 && (
                  <Button variant={rituelsEchus.length ? 'ghost' : 'copper'} size="sm" onClick={() => ouvreEtVa('avantages', 'carte-abonnement')}>
                    Sa formule
                  </Button>
                )}
              </>
            ) : !upcoming && predicted.iso && predicted.template ? (
              <>
                <Button variant="copper" size="sm" onClick={confirmPredicted}>Confirmer ce rendez-vous</Button>
                <Button variant="ghost" size="sm" onClick={adjustPredicted}>Ajuster la date</Button>
              </>
            ) : null}
          </span>
        </div>
      )}
        {/* ══ ①bis-bis LE MOMENT EN TROIS VENUES — 7 novembre 2026 : l'échéancier
            de ses trois tiers, seulement tant qu'il reste dû. */}
        <MomentEnTroisFiche client={client} appts={appts} onEncaisser={encaisse} />
        {/* ══ ①ter SON PROGRAMME — Rubis, lot 3a (18 décembre 2026) : ses devis
            acceptés, venue par venue (le jour, ce qui s'y fait, ce qu'elle y règle),
            tant qu'il en reste. */}
        <ProgrammesDeLaFiche clientId={client.id} devis={invoices} rdvs={appts} factures={invoices}
          argent={(x) => fmtMoney(x, currency)} onOuvrir={(d) => navigate(`/factures?id=${d.id}`)} />

      <div className="trv-lafiche-deux">
        <SonHistoire
          client={client}
          appts={appts}
          byId={byId}
          monMail={monMailFiche}
          onOuvrirRdv={ouvreLeRdv}
          onReprendreNote={reprendsLaNote}
          onEffacerNote={(id) => { void effacerLaNote(id); }}
        />

        <div className="trv-lafiche-plis">
          <Section cle="couronne" titre="Sa couronne" resume={client.lockCount ? `${client.lockCount} locks` : 'à compter'} ouverte={ouvertes.has('couronne')} onBascule={bascule}>
            <div className="trv-lafiche-pile">
        {/* ══ CINQ CHIFFRES, ZÉRO PHRASE — 6 septembre 2026 ═══════════════
            Maquette validée. « Nous ne sommes pas de grands lecteurs. »

            CE QU'ON OUVRE LA FICHE POUR SAVOIR — son calibre, sa cadence, son
            ancienneté — arrivait après six blocs de formulaire. Il ouvre
            maintenant la page, en valeurs, chacune lisible sans lire.

            LE VIDE PORTE UN GESTE, PAS UNE PHRASE : un tiret, et le bouton qui
            le comble. Une case grise de la taille d'une case remplie ne se
            distingue pas d'une valeur, et une fiche neuve devenait un mur. */}
        <div className="trc-bande">
          <button
            type="button"
            className="trc-bande__c trc-bande__c--porte"
            onClick={() => ouvrePanneau('tete')}
            title={client.lockCount ? 'Revoir son comptage et son calibre' : 'Compter sa tête'}
          >
            <u>Locks</u>
            <span className={`trc-bande__v ${client.lockCount ? '' : 'is-vide'}`}>
              {client.lockCount ?? '—'}
            </span>
            <span className="trc-bande__s">
              {(() => {
                const b = calibreDeLaTeteAvecMarge(client.lockCount, bands, client.margeCalibre);
                if (!client.lockCount) return 'à compter';
                return b?.name ? `${b.name}${client.margeCalibre ? ` · marge ${MARGE_CALIBRE_LOCKS}` : ''}` : 'hors calibre';
              })()}
            </span>
          </button>
          <button
            type="button"
            className="trc-bande__c trc-bande__c--porte"
            onClick={() => ouvrePanneau('decide')}
            title="Son rythme, sa reprise à la clôture et ses jours favoris"
          >
            <u>Cadence</u>
            <span className={`trc-bande__v ${client.rythmeSemaines || cadenceObs ? '' : 'is-vide'}`}>
              {client.rythmeSemaines ? `${client.rythmeSemaines} sem.` : cadenceObs ? `≈ ${cadenceObs.semaines} sem.` : '—'}
            </span>
            <span className="trc-bande__s">
              {repriseActive
                ? (rythme?.observe ? 'observée · reprise à la clôture' : 'reprise à la clôture')
                : client.sansRepriseAuto
                  ? 'reprise coupée'
                  : sansRepriseCar
                    ? `pas de reprise · ${sansRepriseCar.court}`
                    : 'en observation'}
            </span>
          </button>
          <button
            type="button"
            className="trc-bande__c trc-bande__c--porte"
            onClick={() => ouvreEtVa(null, 'fiche-histoire')}
            title="Lire son histoire, celle que cette durée résume"
          >
            <u>À la Maison</u>
            {/* DEPUIS SON PREMIER RITUEL CONNU, pas depuis la création de sa
                fiche : la reprise de 2025 a rendu l'écart criant. */}
            <span className={`trc-bande__v ${depuisLaMaison ? '' : 'is-vide'}`}>
              {depuisLaMaison ? dureeEnClair(depuisLaMaison, todayISO()) : '—'}
            </span>
            <span className="trc-bande__s">{depuisLaMaison ? frJourAn(depuisLaMaison) : 'date inconnue'}</span>
          </button>
          <button
            type="button"
            className="trc-bande__c trc-bande__c--porte"
            onClick={() => ouvrePanneau('tete')}
            title={client.longueur ? 'Changer la longueur travaillée par défaut' : 'Constater sa longueur'}
          >
            <u>Longueur</u>
            <span className={`trc-bande__v ${client.longueur ? '' : 'is-vide'}`}>
              {client.longueur ? longueurLabel(client.longueur).split(' ')[0] : '—'}
            </span>
            <span className="trc-bande__s">{client.longueur ? 'travaillée par défaut' : 'à constater'}</span>
          </button>
          <button
            type="button"
            className="trc-bande__c trc-bande__c--porte"
            onClick={() => ouvrePanneau('tete')}
            title={client.crownSince ? 'Revoir le jour de sa couronne' : 'Poser le jour de sa couronne'}
          >
            <u>Couronne</u>
            {/* SON ÂGE, PAS LE QUANTIÈME. « Couronne · 21 » ne disait rien : le
                21 était le jour du mois, lu par accident du premier mot de la
                date. La case voisine annonce une durée, celle-ci se lit comme
                elle : elles disent donc la même chose, de la même façon. */}
            <span className={`trc-bande__v ${client.crownSince ? '' : 'is-vide'}`}>
              {client.crownSince ? dureeEnClair(client.crownSince, todayISO()) : '—'}
            </span>
            <span className="trc-bande__s">
              {client.crownSince ? frJourAn(client.crownSince) : 'jour inconnu'}
            </span>
          </button>
        </div>
              <div className="trc-fiche">
        {/* La couronne — partagé avec Ma Couronne.

            L'EN-TÊTE RÉSUMÉ EST PARTI (11 août). Il répétait les champs du
            dessous — « Style à définir », « 114 locks », « naissance à
            renseigner » disaient trois fois ce que les cellules montrent
            déjà — et comme il vivait à dix centimètres des champs, l'œil le
            prenait pour un AUTRE bloc, jamais à jour du premier. La carte ne
            garde que ce que les champs ne disent pas : le calibre que le
            comptage donne, et l'envie qu'elle a déclarée. */}
        <div id="c360-pan-tete" className={`trc-pan ${panEdite === 'tete' ? 'trc-pan--edite' : ''}`}>
          <div className="trc-pan__t">
            <span>Sa tête</span>
            <button type="button" className="trc-pan__mod" onClick={() => setPanEdite((v) => (v === 'tete' ? '' : 'tete'))}>
              {panEdite === 'tete' ? 'Replier' : 'Modifier'}
            </button>
          </div>
          {panEdite !== 'tete' && (
            <>
              <div className="trc-v"><u>Locks</u><span className={`is-fort ${client.lockCount ? '' : 'is-vide'}`}>{client.lockCount ?? '—'}</span></div>
              <div className="trc-v"><u>Calibre</u>
                <span className={calibreDeLaTeteAvecMarge(client.lockCount, bands, client.margeCalibre)?.name ? '' : 'is-vide'}>
                  {calibreDeLaTeteAvecMarge(client.lockCount, bands, client.margeCalibre)?.name ?? '—'}
                </span>
              </div>
              <div className="trc-v"><u>Marge</u><span className={client.margeCalibre ? '' : 'is-vide'}>{client.margeCalibre ? `${MARGE_CALIBRE_LOCKS} locks` : 'aucune'}</span></div>
              <div className="trc-v"><u>Longueur</u><span className={client.longueur ? '' : 'is-vide'}>{client.longueur ? longueurLabel(client.longueur) : 'à constater'}</span></div>
            </>
          )}
          {panEdite === 'tete' && (<>
          {/* ══ DEUX NATURES, DEUX BLOCS — 6 septembre 2026 ═══════════════
              « La couronne · statut Ma Couronne » disait deux choses, et
              aucune ne se comprenait seule. Surtout, le bloc mêlait CE QUE SA
              TÊTE EST — des faits mesurés au fauteuil — et CE QUE LA MAISON A
              DÉCIDÉ pour elle : sa cadence, son jour, son produit. Les mêler
              faisait croire qu'on constate ce qu'en réalité on choisit. */}
          <div className="trc-crown">
            {/* LE CALIBRE, LU DU COMPTAGE — c'est LA réponse que la saisie des
                locks produit : elle se dit ici, sinon remplir le champ semble
                ne rien faire. */}
            {client.lockCount ? (
              <>
              <div className="trc-crown__meta">
                {(() => {
                  const b = calibreDeLaTeteAvecMarge(client.lockCount, bands, client.margeCalibre);
                  return b?.name
                    ? `Calibre ${b.name} · ${client.lockCount} locks, c'est lui qui choisit ses créations et son barème.`
                    : `${client.lockCount} locks, comptage inscrit, il pilote son prix personnalisé.`;
                })()}
              </div>

              {/* ══ LA MARGE DE CALIBRE — 1er septembre 2026 ═══════════════
                  « Une marge de 10 locks que je peux appliquer ou non sur la
                  fiche des clientes pour qu'elles ne paient pas le prix
                  supérieur. Exemple : 351 locks l'emmène dans les tarifs Nano,
                  pourtant la cliente peut rester en Micro » (Yéman).

                  L'INTERRUPTEUR NE PARAÎT QU'UNE FOIS LA TÊTE COMPTÉE : sans
                  comptage il n'y a pas de calibre, donc rien à adoucir, et le
                  proposer ferait croire à un réglage qui n'agit pas.

                  ON DIT CE QUE LA MARGE FAIT, AVANT ET APRÈS. Une faveur muette
                  ne se relit pas : dans six mois, personne ne saurait pourquoi
                  deux têtes de 351 locks ne paient pas le même prix. */}
              <button
                type="button"
                className={`tre-chip ${client.margeCalibre ? 'is-on' : ''}`}
                style={{ marginTop: 9, fontSize: 11.5 }}
                onClick={() => patch({ margeCalibre: !client.margeCalibre || undefined })}
              >
                Marge de {MARGE_CALIBRE_LOCKS} locks
              </button>
              <div className="trc-crown__meta" style={{ marginTop: 6 }}>
                {(() => {
                  const brut = bandOf(client.lockCount, bands);
                  const avec = calibreDeLaTeteAvecMarge(client.lockCount, bands, true);
                  const joue = margeAJoue(client.lockCount, bands, true);
                  if (!joue) {
                    return client.margeCalibre
                      ? `Accordée, mais sans effet ici : ${client.lockCount} locks tombent en plein dans ${brut?.name ?? 'sa tranche'}.`
                      : `${client.lockCount} locks tombent en plein dans ${brut?.name ?? 'sa tranche'}, la marge n'y changerait rien.`;
                  }
                  return client.margeCalibre
                    ? `Elle dépasse ${avec?.name} de peu : la Maison lui laisse le tarif ${avec?.name} au lieu de ${brut?.name}.`
                    : `Elle ne dépasse ${avec?.name} que de ${(client.lockCount ?? 0) - (bands.find((x) => x.id === avec?.id)?.maxLocks ?? 0)} locks. La marge lui garderait le tarif ${avec?.name}.`;
                })()}
              </div>
              </>
            ) : client.lockCountDeclare ? (
              /* ELLE A DÉCLARÉ AU TUNNEL — la réservation en tient la durée,
                 mais le prix attend le comptage : la ligne le rappelle pour que
                 le fauteuil compte à sa prochaine venue. */
              <div className="trc-crown__meta">
                {(() => {
                  const b = bandOf(client.lockCountDeclare, bands);
                  return `Elle se déclare ${b?.name ? `calibre ${b.name}` : `à ${client.lockCountDeclare} locks`}, durée de créneau seulement. Compter au fauteuil pour ouvrir son prix.`;
                })()}
              </div>
            ) : (
              <div className="trc-crown__meta">Locks à compter, sans eux, les prix s’annoncent « dès ».</div>
            )}
            {/* SA COURONNE : DES LOCKS, OU LE CHEVEU LIBRE — 7 décembre 2026.
                Une tête sans locks ne voit que le Studio et le plateau, sur Ma
                Couronne comme au comptoir ; l'Atelier se tait. Rien dit = rien
                retiré. Le choix se lit en clair pour que la fiche se relise. */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 9 }}>
              {(['locks', 'libre'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`tre-chip ${client.cheveu === k ? 'is-on' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => patch({ cheveu: client.cheveu === k ? undefined : k })}
                >
                  {CHEVEU_DIT[k]}
                </button>
              ))}
            </div>
            <div className="trc-crown__meta" style={{ marginTop: 6 }}>
              {verdictCheveu(client) === 'libre'
                ? 'Cheveu libre : Ma Couronne et le comptoir lui montrent le Studio et le plateau, pas les ateliers de locks. La carte entière s’ouvre d’un clic.'
                : verdictCheveu(client) === 'locks'
                  ? (client.cheveu ? 'Elle porte des locks : toute la Maison lui est ouverte.' : 'Lue à locks, par son comptage : toute la Maison lui est ouverte.')
                  : 'Rien dit : la Maison ne retire rien. Dites « cheveu libre » pour une tête sans locks.'}
            </div>
            {/* CE QU'ELLE EST VENUE CHERCHER, dit par elle au quiz de Ma Couronne.
                En lecture seule : une envie se déclare, elle ne se corrige pas
                depuis le comptoir. */}
            {client.envie && (
              <div className="trc-crown__meta" style={{ color: 'var(--copper-700)' }}>
                Son envie · {envieLabel(client.envie)}
                {client.envieAt ? ` · dite le ${frShortAn(client.envieAt)}` : ''}
              </div>
            )}
            {/* LE STYLE À LA MAIN EST RETIRÉ (13 août) : le calibre se COMPTE
                — il se lit juste au-dessus, déduit du nombre de locks. */}
            <div className="trc-crown__grid">
              <Field label="Nombre de locks">
                <Input
                  type="number"
                  min={0}
                  value={client.lockCount ?? ''}
                  onChange={(e) => patch({ lockCount: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })}
                  placeholder="—"
                />
              </Field>
              {/* SA LONGUEUR PAR DÉFAUT (11 août) — c'est elle qui donne ses
                  VRAIS prix sur Ma Couronne, où il n'y a pas de sélecteur.
                  Chaque rendez-vous fige toujours la sienne ; ici c'est le
                  point de départ, à tenir à jour quand elle pousse. */}
              <Field label="Longueur travaillée · par défaut">
                <Select
                  value={client.longueur ?? ''}
                  onChange={(e) => patch({ longueur: (e.target.value || undefined) as Client['longueur'] })}
                >
                  <option value="">— à constater —</option>
                  {LONGUEURS.map((l) => <option key={l.id} value={l.id}>{l.label} · {l.hint}</option>)}
                </Select>
              </Field>
              <Field label="Couronne depuis">
                {/* LA MAIN POSE, ET L'ALIGNEMENT S'ARRÊTE. La couronne suit son
                    premier VÈKPÈ™ honoré et se réaligne quand il bouge ; une
                    date écrite ici ne se réécrit plus jamais. */}
                <DateEnClair
                  value={client.crownSince}
                  onChange={(iso) => patch({ crownSince: iso, crownPose: true })}
                  ariaLabel="Couronne depuis"
                  max={todayISO()}
                />
                {client.crownPose && (
                  <div className="mnd-muted" style={{ fontSize: 11, marginTop: 5, lineHeight: 1.5 }}>
                    Posée à la main : elle ne suivra plus son premier VÈKPÈ™.
                  </div>
                )}
              </Field>
              {/* « MAÎTRE PRÉFÉRÉ(E) » RETIRÉ DU STATUT (13 août, demande de
                  Yéman) : la préférence est À ELLE — elle se dit dans le
                  Profil de Ma Couronne (`preferredMaster` vit toujours, la
                  reco et la réservation le lisent). */}
              {/* SON JOUR À ELLE (16 août, demande de Yéman : « il y a des
                  clientes qui ne veulent venir que le samedi »). Il ne bloque
                  rien — le comptoir pose le rendez-vous qu'il veut — il
                  commande LA PRÉDICTION : « quand la Maison l'attend » se pose
                  alors sur son jour, au premier qui suit l'échéance. */}
            </div>
          </div>
          </>)}
        </div>
              </div>
              {comptageRecent && (
                <div className="trc-comptage">
                  <b>{totalDuComptage(comptageRecent.comptage)} locks</b>
                  <span>
                    {comptageEnClair(comptageRecent.comptage)}
                    {', '}compté par {comptageRecent.auteurNom}, {comptageRecent.at.slice(0, 10).split('-').reverse().join('/')}
                  </span>
                  {totalDuComptage(comptageRecent.comptage) !== (client.lockCount ?? 0) && (
                    <button
                      type="button"
                      className="trc-comptage__report"
                      onClick={() => clientsStore.set((prev) => prev.map((c) => (c.id === client.id
                        ? { ...c, lockCount: totalDuComptage(comptageRecent.comptage) }
                        : c)))}
                    >
                      Reporter sur la fiche · {client.lockCount ?? 0} → {totalDuComptage(comptageRecent.comptage)}
                    </button>
                  )}
                </div>
              )}
              <div id="c360-comptages" className="trv-lafiche-pile">
        {/* ══ LE COMPTAGE DES LOCKS, DANS LE TEMPS ═══════════════════════
            « Je peux avoir quelque part de formel où je peux tracker le
            comptage des locks ? Parfois ça change » puis « inclure le comptage
            de manière indépendante au fil. Parfois je compte juste le total,
            pas le devant gauche, droite, derrière gauche, derrière » (Yéman,
            5 septembre 2026, maquette validée).

            DEUX GESTES, UNE SEULE SUITE. Le Fil compte quart par quart — c'est
            ainsi qu'on recompte le quadrant qui cloche sans refaire la tête — et
            la fiche prend le total, pour les jours où c'est tout ce qu'on a. Un
            geste qui exige plus que ce qu'on sait finit par ne pas être fait, et
            le chiffre reste dans une note.

            LE NOMBRE SEUL NE RACONTE RIEN : c'est l'écart qui dit le
            dédoublement, et le calibre qui dit que son tarif vient de changer. */}
        {(() => {
          const serie = serieDesComptages(tousFil, branch.id, client);
          const jourPropose = cptJour || history[0]?.date || today;
          const poser = () => {
            const n = Math.max(0, Math.round(parseInt(cptLocks.replace(/[^0-9]/g, ''), 10) || 0));
            if (n <= 0) { toast('Combien de locks ?'); return; }
            const cm = Math.max(0, Math.round(parseFloat(cptCm.replace(',', '.')) || 0));
            poseUnComptage(client.id, {
              iso: jourPropose,
              locks: n,
              ...(cm > 0 ? { longueurCm: cm } : {}),
              ...(cptNote.trim() ? { note: cptNote.trim() } : {}),
              ...(monNomFiche ? { par: monNomFiche } : {}),
            });
            setCptLocks(''); setCptNote(''); setCptJour(''); setCptCm('');
            toast(`${n} locks comptés le ${frJourAn(jourPropose)}.`);
          };
          /* LA SAISIE, ÉCRITE UNE FOIS : elle sert sous une série comme sous
             une fiche jamais comptée. */
          const saisie = (
            <>
              <div style={{ display: 'flex', gap: 8, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--hairline)', flexWrap: 'wrap' }}>
                <Input
                  inputMode="numeric"
                  value={cptLocks}
                  onChange={(e) => setCptLocks(e.target.value.replace(/[^0-9]/g, ''))}
                  /* UN EXEMPLE CHIFFRÉ SE LIT COMME UNE VALEUR. « 427 » en
                     gris dans la case donnait l'impression que la Maison avait
                     retenu quelque chose, et l'on cherchait d'où il venait. */
                  placeholder="locks"
                  aria-label="Nombre de locks"
                  style={{ width: 96, textAlign: 'right', flex: 'none' }}
                />
                <ChampDeDate compact sens="arriere" value={jourPropose} onChange={setCptJour} max={today} style={{ width: 156, flex: 'none' }} ariaLabel="Jour du comptage" />
                {/* LA MÈCHE TÉMOIN, DANS LE MÊME GESTE. Demander une seconde
                    visite au fauteuil pour un seul chiffre, c'est s'assurer
                    qu'il ne sera jamais pris. */}
                <Input
                  inputMode="decimal"
                  value={cptCm}
                  onChange={(e) => setCptCm(e.target.value.replace(/[^0-9,.]/g, ''))}
                  placeholder="cm"
                  aria-label="Longueur de la mèche témoin, en centimètres"
                  title="La mèche témoin, en centimètres, facultatif : c'est elle qui trace la pousse"
                  style={{ width: 78, textAlign: 'right', flex: 'none' }}
                />
                {/* LA NOTE SE DÉPLIE — elle sert une fois sur dix et prenait la
                    moitié de la rangée, quand la mèche témoin, seule mesure qui
                    nourrit la courbe de pousse, était le champ le plus étroit. */}
                {cptNoteOuverte ? (
                  <Input
                    autoFocus
                    value={cptNote}
                    onChange={(e) => setCptNote(e.target.value)}
                    placeholder="Un mot, si besoin…"
                    aria-label="Note du comptage"
                    style={{ flex: '1 1 130px', minWidth: 0 }}
                  />
                ) : (
                  <button type="button" className="tre-link-btn" style={{ flex: 'none' }} onClick={() => setCptNoteOuverte(true)}>
                    + une note
                  </button>
                )}
                <Button variant="copper" onClick={poser} style={{ flex: 'none' }}>Compter</Button>
              </div>
              {/* LE LIEN SORT DU PARAGRAPHE. Il s'y cachait au bout de trois
                  lignes : un geste qu'on ne trouve pas est un geste qui
                  n'existe pas. */}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginTop: 7 }}>
                <button type="button" className="tre-link-btn" onClick={() => navigate(`/fil?compter=${client.id}`)}>
                  Compter quart par quart →
                </button>
                <span className="mnd-muted" style={{ fontSize: 11, lineHeight: 1.55, flex: '1 1 260px' }}>
                  Le jour proposé est celui de son dernier rituel. Le dernier comptage devient son
                  nombre de locks, donc son tarif ; les rendez-vous déjà posés gardent leur prix.
                </span>
              </div>
            </>
          );
          return (
            <div>
              <span className="trc-microlabel">
                Le comptage des locks{serie.length > 0 ? ` · ${serie.length}` : ''}
              </span>
              {serie.length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
                  Jamais comptée. Son calibre, donc son tarif, attend ce chiffre.
                </div>
              )}
              {/* ══ LA COURBE, À PARTIR DE TROIS COMPTAGES ═══════════════
                  En dessous, deux chiffres et une flèche disent tout, et un
                  dessin à deux points se lit comme une tendance qui n'existe
                  pas. À trois, la couronne commence à raconter quelque chose. */}
              {serie.length >= 3 && (() => {
                const pts = [...serie].reverse();
                const hauts = pts.map((c) => c.locks);
                const bas = Math.min(...hauts);
                const haut = Math.max(...hauts);
                const etendue = Math.max(1, haut - bas);
                const L = 520;
                const H = 96;
                const xy = pts.map((c, i) => ({
                  x: 14 + (i * (L - 28)) / Math.max(1, pts.length - 1),
                  y: 12 + (1 - (c.locks - bas) / etendue) * (H - 30),
                  c,
                }));
                return (
                  <svg viewBox={`0 0 ${L} ${H}`} style={{ width: '100%', height: 96, display: 'block', margin: '4px 0 2px' }}
                    role="img" aria-label={`Comptages : ${hauts.join(', ')} locks`}>
                    <polyline points={xy.map((p2) => `${p2.x},${p2.y}`).join(' ')} fill="none" stroke="var(--color-copper)" strokeWidth="2" />
                    {xy.map((p2, i) => (
                      <circle key={p2.c.iso || 'h'} cx={p2.x} cy={p2.y} r={i === xy.length - 1 ? 5 : 3.5}
                        fill={i === xy.length - 1 ? 'var(--color-indigo)' : 'var(--color-copper)'}
                        stroke="var(--surface-card, #fff)" strokeWidth="2" />
                    ))}
                    {/* LES BORNES SEULEMENT : cinq étiquettes sur la largeur
                        d'une carte se chevauchent et ne se lisent plus. */}
                    <text x={14} y={H - 3} fontSize="9.5" fill="var(--ink-soft)">{frJourAn(pts[0].iso)}</text>
                    <text x={L - 14} y={H - 3} fontSize="9.5" fill="var(--ink-soft)" textAnchor="end">{frJourAn(pts[pts.length - 1].iso)}</text>
                  </svg>
                );
              })()}
              {serie.map((c) => {
                const bande = calibreDeLaTeteAvecMarge(c.locks, bands, client.margeCalibre);
                return (
                  <div key={c.iso || 'herite'} style={{ display: 'flex', alignItems: 'baseline', gap: 14, padding: '11px 0', borderTop: '1px solid var(--hairline)' }}>
                    {/* ══ L'ÉCART D'ABORD, LE TOTAL ENSUITE — 6 septembre 2026 ══
                        Arbitrage de la Maison, et le code le disait déjà en
                        commentaire sans que l'écran le montre : « 427 » ne
                        raconte rien. « −18 » dit une casse qu'il faut regarder,
                        « +247 » dit un dédoublement. C'est l'écart qu'on lit.

                        LE PREMIER COMPTAGE N'A PAS D'ÉCART : il ne suit rien.
                        Il garde donc son total en tête, à sa place. */}
                    <span
                      style={{
                        fontFamily: 'var(--font-serif)', fontSize: 26, lineHeight: 1, minWidth: 84,
                        fontVariantNumeric: 'tabular-nums',
                        color: c.ecart === null || c.ecart === 0 ? 'var(--ink-soft)'
                          : c.ecart > 0 ? '#4A6B52' : 'var(--trv-error, #96412E)',
                      }}
                    >
                      {c.ecart === null ? c.locks : c.ecart === 0 ? '=' : `${c.ecart > 0 ? '+' : '−'}${Math.abs(c.ecart)}`}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5 }}>
                        {c.origine === 'herite' ? 'Compté avant le suivi' : frJourAn(c.iso)}
                        <b style={{ marginLeft: 8, fontWeight: 500, color: 'var(--color-indigo)', fontVariantNumeric: 'tabular-nums' }}>
                          {c.locks} locks
                        </b>
                        {bande && <span className="mnd-muted" style={{ marginLeft: 8, fontSize: 11 }}>{bande.name}</span>}
                        {/* UN COMPTAGE PARTIEL SE DIT : trois quarts sur quatre
                            font un total qu'on croirait complet. */}
                        {!c.complet && <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--trv-error, #96412E)' }}>partiel</span>}
                      </div>
                      {cptEdite === c.iso ? (
                        <div style={{ display: 'flex', gap: 7, marginTop: 6, flexWrap: 'wrap' }}>
                          <Input
                            inputMode="numeric"
                            value={editLocks}
                            onChange={(e) => setEditLocks(e.target.value.replace(/[^0-9]/g, ''))}
                            aria-label="Nombre de locks"
                            style={{ width: 82, textAlign: 'right', flex: 'none' }}
                          />
                          <Input
                            inputMode="decimal"
                            value={editCm}
                            onChange={(e) => setEditCm(e.target.value.replace(/[^0-9,.]/g, ''))}
                            placeholder="cm"
                            aria-label="Longueur de la mèche témoin"
                            style={{ width: 72, textAlign: 'right', flex: 'none' }}
                          />
                          <Input
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            placeholder="Un mot, si besoin…"
                            aria-label="Note du comptage"
                            style={{ flex: '1 1 140px', minWidth: 0 }}
                          />
                          <Button
                            variant="copper"
                            style={{ flex: 'none' }}
                            onClick={() => {
                              const n = Math.max(0, Math.round(parseInt(editLocks.replace(/[^0-9]/g, ''), 10) || 0));
                              if (n <= 0) { toast('Combien de locks ?'); return; }
                              const cm = Math.max(0, Math.round(parseFloat(editCm.replace(',', '.')) || 0));
                              /* LE MÊME JOUR REMPLACE : `poseUnComptage` écrase
                                 la ligne de cette date, c'est exactement ce
                                 qu'une correction doit faire. La main qui
                                 corrige devient la main qui a compté. */
                              poseUnComptage(client.id, {
                                iso: c.iso,
                                locks: n,
                                ...(cm > 0 ? { longueurCm: cm } : {}),
                                ...(editNote.trim() ? { note: editNote.trim() } : {}),
                                ...(monNomFiche ? { par: monNomFiche } : {}),
                              });
                              setCptEdite(null);
                              toast('Comptage corrigé.');
                            }}
                          >
                            Enregistrer
                          </Button>
                          <Button variant="ghost" style={{ flex: 'none' }} onClick={() => setCptEdite(null)}>Annuler</Button>
                        </div>
                      ) : (
                        <div className="mnd-muted" style={{ fontSize: 11 }}>
                          {c.origine === 'herite'
                            ? 'Jour inconnu, il n’a pas été inventé.'
                            : <>{c.enClair ? `${c.enClair} · ` : ''}{c.auteurNom}{c.origine === 'fil' ? ' · au fil' : ''}</>}
                          {c.longueurCm ? ` · mèche témoin ${c.longueurCm} cm` : ''}
                        </div>
                      )}
                    </span>
                    {/* ON NE REPREND QUE CE QU'ON A ÉCRIT ICI. Un comptage du
                        Fil est un message : le corriger ou l'effacer depuis la
                        fiche laisserait la conversation dire le contraire. */}
                    {c.origine === 'fiche' && cptEdite !== c.iso && (
                      <span style={{ flex: 'none', display: 'inline-flex', gap: 10 }}>
                        <button
                          type="button"
                          className="tre-link-btn"
                          title="Corriger ce comptage"
                          onClick={() => {
                            setCptEdite(c.iso);
                            setEditLocks(String(c.locks));
                            setEditCm(c.longueurCm ? String(c.longueurCm) : '');
                            setEditNote(c.enClair ?? '');
                          }}
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          className="tre-link-btn"
                          title="Retirer ce comptage"
                          onClick={() => { retireUnComptage(client.id, c.iso); toast('Comptage retiré.'); }}
                        >
                          Retirer
                        </button>
                      </span>
                    )}
                  </div>
                );
              })}
              {saisie}
            </div>
          );
        })()}
              </div>
        {/* ══ LE SUIVI DE LA COURONNE, EN COURBES — 5 septembre 2026 ═════
            (maquette validée)

            « Des courbes qui peuvent servir de suivi et d'évaluation pour
            fidéliser les clients » (Yéman).

            LA MAISON NOTAIT DÉJÀ, ET NE MONTRAIT RIEN : quatre jauges par
            bilan, remises à la cliente depuis le début, jamais mises bout à
            bout. C'est la pente qui parle, pas la note du jour.

            CHAQUE FIGURE S'ABSTIENT TANT QU'ELLE N'A RIEN À DIRE — deux points
            ne font pas une tendance, et un dessin vide fait douter du reste. */}
        {/* ══ CE QUI DOIT SUIVRE UNE COULEUR — 5 septembre 2026 ═════════
            « La suite naturelle des soins pré-requis suite à une décoloration »
            puis « se référer aux différents soins du catalogue » (Yéman).

            LE CATALOGUE DISAIT DÉJÀ L'ORDRE, en toutes lettres : la Couleur
            inclut un DÀNDÀN™, le WÈWÈ™ se prend « avant tout soin réparateur »,
            le GBÌGBÌ™ vise les locks « post chimiques ». On n'a rien inventé,
            on l'a écrit.

            IL NE POSE RIEN TOUT SEUL. Il dit ce qui est dû et quand ; c'est le
            comptoir qui pose le rendez-vous. Un agenda qui se remplit sans
            qu'on l'ait demandé fait perdre plus de temps qu'il n'en donne. */}
        {(() => {
          /* LES DEUX PROTOCOLES SE LISENT PAREIL. L'un répare ce qu'une couleur
             a ouvert, l'autre garde les centimètres ; ce sont deux suites de
             rendez-vous, et rien ne gagne à ce qu'elles s'affichent
             différemment. */
          const teinte = (e: string) => (e === 'fait' ? '#4A6B52'
            : e === 'en-retard' ? 'var(--trv-error, #96412E)'
            : e === 'a-poser' ? 'var(--copper-700)'
            : e === 'pose' ? 'var(--color-indigo)' : 'var(--ink-soft)');
          /* ══ DU CODE DE L'ÉTAPE À SA PRESTATION — 6 septembre 2026 ══════
             Le protocole désigne un soin par son CODE NU (`PLT·40`), la seule
             chose qui ne bouge jamais ; le catalogue, lui, en tient trois, une
             par longueur (`PLT·40·C`, `·M`, `·L`).

             ON POSE CELLE DE SA LONGUEUR. À défaut de longueur connue, le
             mi-long : c'est le milieu, et le comptoir corrigera d'un clic dans
             la modale plutôt que de tout composer. */
          const prestationDeLEtape = (code: string): Service | undefined => {
            const nu = (c?: string) => (c ?? '').replace(/·[CML]$/, '');
            const candidats = tousServices.filter((sv) => nu(sv.code) === code);
            if (candidats.length <= 1) return candidats[0];
            const suffixe = client.longueur === 'court' ? 'C' : client.longueur === 'long' ? 'L' : 'M';
            return candidats.find((sv) => (sv.code ?? '').endsWith(`·${suffixe}`)) ?? candidats[0];
          };

          const rendre = (titre: string, depart: Appointment, etapes: ReturnType<typeof suivreLeProtocole>,
            cle?: 'couleur' | 'pousse') => {
            const restent = etapes.filter((e) => e.etat !== 'fait').length;
            /* SA CADENCE À ELLE. Les jours de la Maison, ou les siens : on
               écrit un tableau parallèle aux étapes, jamais les soins. */
            const maison = protocoleNatif(lesProtocoles, cle === 'pousse' ? 'pousse' : 'couleur').etapes;
            const sien = cle ? (client.ecartProtocole?.[cle] ?? []) : [];
            const ecarte = !!cle && aSonEcart(maison, sien);
            const poseLEcart = (i: number, j: number) => {
              if (!cle) return;
              const suite = maison.map((e, k) => (k === i ? j : (sien[k] ?? e.jours)));
              patch({ ecartProtocole: { ...(client.ecartProtocole ?? {}), [cle]: suite } });
            };
            const rendLaDoctrine = () => {
              if (!cle) return;
              const reste = { ...(client.ecartProtocole ?? {}) };
              delete reste[cle];
              patch({ ecartProtocole: Object.keys(reste).length > 0 ? reste : undefined });
              setDecale('');
              toast('Elle suit de nouveau la cadence de la Maison.');
            };
            return (
              <div style={{ marginTop: 12 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                  <span className="trc-microlabel" style={{ marginBottom: 0 }}>
                    {titre} du {frJourAn(depart.date)}
                    {restent === 0 ? ' · tenu' : ` · ${restent} à venir`}
                  </span>
                  {/* SA PROPRE CADENCE SE DIT, TOUJOURS. Un écart survit à la
                      doctrine : si la Maison décale une étape, cette tête garde
                      la sienne. Muet, il la ferait dériver sans que personne le
                      voie. */}
                  {ecarte && (
                    <span style={{ fontSize: 10.5, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>
                      sa propre cadence
                    </span>
                  )}
                  {cle && (
                    <button
                      type="button"
                      className="tre-link-btn"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => setDecale((v) => (v === cle ? '' : cle))}
                    >
                      {decale === cle ? 'Replier' : 'Décaler pour elle'}
                    </button>
                  )}
                </div>
                {cle && decale === cle && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', padding: '10px 0 2px' }}>
                    {maison.map((e, i) => (
                      <span key={`${cle}-dec-${i}`} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <span className="mnd-muted" style={{ fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase' }}>
                          {e.nom.split(' ·')[0]}
                        </span>
                        <Input
                          inputMode="numeric"
                          value={String(sien[i] ?? e.jours)}
                          onChange={(ev) => poseLEcart(i, Math.max(0, parseInt(ev.target.value.replace(/[^0-9]/g, ''), 10) || 0))}
                          aria-label={`Jours de ${e.nom} pour cette tête`}
                          style={{ width: 62, textAlign: 'right', padding: '4px 8px' }}
                        />
                      </span>
                    ))}
                    {ecarte && (
                      <Button variant="ghost" size="sm" style={{ flex: 'none' }} onClick={rendLaDoctrine}>
                        Rendre la cadence de la Maison
                      </Button>
                    )}
                  </div>
                )}
                {etapes.map((e) => (
                  <div key={`${titre}-${e.jours}-${e.code}`} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: '1px solid var(--hairline)', alignItems: 'flex-start' }}>
                    <span style={{ flex: 'none', width: 54, fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>
                      J+{e.jours}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {/* Le nom de l'étape et les mots en clair de la
                          prestation qu'elle pose (1er décembre 2026). */}
                      <div style={{ fontSize: 13 }}>{nomEtEnClair(e.nom, enClairDe(prestationDeLEtape(e.code)))}</div>
                      <div className="mnd-muted" style={{ fontSize: 11, lineHeight: 1.5 }}>
                        {/* LE RENDEZ-VOUS PRIS SE DIT AVANT TOUT LE RESTE : une
                            étape qui réclame alors que la date est prise est une
                            alerte fausse, et deux alertes fausses suffisent à ce
                            qu'on ne lise plus les vraies. */}
                        {e.etat === 'fait' ? `Fait le ${frJourAn(e.faitLe ?? '')}`
                          : e.etat === 'pose' ? `Rendez-vous pris le ${frJourAn(e.poseLe ?? '')}`
                          : `Attendu le ${frJourAn(e.dueIso)}`}
                        {' · '}{e.pourquoi}
                      </div>
                    </span>
                    {/* CHAQUE ÉTAT PORTE UN MOT AUTANT QU'UNE COULEUR : une
                        pastille seule ne se lit pas pour tout le monde, et ne
                        s'imprime pas. */}
                    {/* CHAQUE ÉTAT PORTE UN MOT, ET CE QUI RESTE À FAIRE PORTE
                        LE GESTE. Le protocole disait ce qui est dû sans donner
                        aucun moyen de le poser : il fallait retenir la
                        prestation et la date, fermer la fiche, rouvrir un
                        rendez-vous, tout retaper. Un rappel qu'on ne peut pas
                        suivre d'un geste n'est pas un rappel, c'est un
                        reproche.

                        LA MODALE S'OUVRE DÉJÀ REMPLIE — sa tête, le soin à sa
                        longueur, le jour attendu — et rien n'est écrit tant
                        qu'on n'a pas confirmé : le protocole ne pose toujours
                        rien tout seul.

                        RIEN POUR « FAIT » NI « RENDEZ-VOUS PRIS » : proposer
                        de reposer ce qui l'est déjà est la meilleure façon de
                        créer un doublon. */}
                    <span style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 10.5, letterSpacing: '.08em', textTransform: 'uppercase', color: teinte(e.etat) }}>
                        {MOT_DE_L_ETAT[e.etat]}
                      </span>
                      {e.etat !== 'fait' && e.etat !== 'pose' && (() => {
                        const sv = prestationDeLEtape(e.code);
                        if (!sv) {
                          /* LA PRESTATION MANQUE AU CATALOGUE : on le dit, plutôt
                             qu'un bouton qui ouvrirait une modale vide. */
                          return (
                            <span className="mnd-muted" style={{ fontSize: 10.5 }} title={`Aucune prestation au code ${e.code}`}>
                              absente du catalogue
                            </span>
                          );
                        }
                        return (
                          <Button
                            variant={e.etat === 'en-retard' ? 'copper' : 'ghost'}
                            size="sm"
                            style={{ flex: 'none' }}
                            onClick={() => setAdjust({
                              clientId: client.id,
                              serviceIds: [sv.id],
                              date: e.dueIso,
                              note: `${titre} · ${e.nom}`,
                            })}
                          >
                            Poser
                          </Button>
                        );
                      })()}
                    </span>
                  </div>
                ))}
              </div>
            );
          };
          const couleur = derniereCouleur(appts, client.id, byId);
          /* ══ LA MAISON DÉCIDE QUAND LE PROGRAMME S'OUVRE — 5 septembre ══
             « Je dois voir le programme de pousse et modifier moi-même quand
             il doit s'ouvrir » (Yéman).

             IL NE SE MONTRAIT QUE DERRIÈRE UN VÍVÍVÓ™ HONORÉ : une tête qui
             commence après une conversation n'avait rien à quoi s'accrocher, et
             le bloc restait invisible — impossible de l'ouvrir, encore moins de
             le décaler. La décision passe désormais avant la déduction. */
          const { depart: activateur, pose } = ouvertureDuProgramme({
            pose: client.programmeDepuis, appts, clientId: client.id, byId,
          });
          const poserLOuverture = (iso: string) => {
            clientsStore.set((prev) => prev.map((c) => (c.id === client.id
              ? { ...c, ...(iso ? { programmeDepuis: iso } : { programmeDepuis: undefined }) }
              : c)));
            setProgJour('');
            toast(iso ? `Programme de pousse ouvert au ${frJourAn(iso)}.` : 'Programme de pousse refermé.');
          };
          return (
            <>
              {couleur && rendre('Après sa couleur', couleur,
                suivreLeProtocole({ couleur, appts, byId, aujourdhui: today, etapes: etapesCouleur }), 'couleur')}

              {activateur
                ? (
                  <>
                    {rendre(pose ? 'Son programme de pousse, ouvert' : 'Son programme de pousse, depuis son VÍVÍVÓ™', activateur,
                      suivreLeProtocole({ couleur: activateur, appts, byId, aujourdhui: today, etapes: etapesPousse }), 'pousse')}
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <ChampDeDate compact sens="arriere" value={progJour || activateur.date} onChange={setProgJour} max={today} style={{ width: 156, flex: 'none' }} ariaLabel="Jour d’ouverture du programme" />
                      <Button variant="ghost" style={{ flex: 'none' }}
                        onClick={() => poserLOuverture(progJour || activateur.date)}>
                        {pose ? 'Décaler l’ouverture' : 'Fixer cette date'}
                      </Button>
                      {pose && (
                        <button type="button" className="tre-link-btn" onClick={() => poserLOuverture('')}>
                          Refermer le programme
                        </button>
                      )}
                      <span className="mnd-muted" style={{ fontSize: 11 }}>
                        {pose
                          ? 'Date posée à la main : elle passe avant son dernier VÍVÍVÓ™.'
                          : 'Lu sur son dernier VÍVÍVÓ™. Fixez une date pour décider vous-même.'}
                      </span>
                    </div>
                  </>
                )
                : (
                  /* SANS DÉCLENCHEUR, LE BLOC EXISTE QUAND MÊME. Un programme
                     qu'on ne voit pas est un programme qu'on n'ouvre jamais. */
                  <div style={{ marginTop: 12 }}>
                    <span className="trc-microlabel">Son programme de pousse</span>
                    <div className="mnd-muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
                      Pas encore ouvert. Il se pose sur un VÍVÍVÓ™ honoré, ou sur le jour que vous
                      choisissez ici, et déroule DÀNDÀN™ à quatre semaines, GBÌGBÌ™ à huit, WÈWÈ™ et
                      la remesure à douze.
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      <ChampDeDate compact sens="arriere" value={progJour || today} onChange={setProgJour} max={today} style={{ width: 156, flex: 'none' }} ariaLabel="Jour d’ouverture du programme" />
                      <Button variant="copper" style={{ flex: 'none' }}
                        onClick={() => poserLOuverture(progJour || today)}>
                        Ouvrir son programme
                      </Button>
                    </div>
                  </div>
                )}

              {/* ══ LES PROTOCOLES QUE LA MAISON ÉCRIT ════════════════════
                  « Allow me to add new protocoles and attribute it to
                  clients » (6 septembre 2026).

                  UN PROTOCOLE S'OUVRE DE DEUX FAÇONS, jamais d'une troisième :
                  la Maison l'a POSÉ sur cette tête, ou l'une de ses prestations
                  déclenchantes a été honorée. Un protocole qui s'ouvrirait tout
                  seul sur toutes les têtes noierait les vraies échéances sous
                  des rappels que personne n'a demandés. */}
              {protosLibres.map((pr) => {
                const poseIso = client.protocolesPoses?.[pr.id];
                const parLeSoin = pr.declencheurs.length > 0
                  ? dernierDeclencheur(appts, client.id, byId, pr.declencheurs)
                  : undefined;
                /* LA DATE POSÉE PASSE AVANT LE SOIN : la Maison a décidé, et une
                   décision bat une déduction. */
                const depart = poseIso
                  ? ({ ...(parLeSoin ?? couleur ?? appts[0]), date: poseIso } as Appointment)
                  : parLeSoin;
                if (!depart) return null;
                return (
                  <div key={pr.id}>
                    {rendre(pr.nom, depart, suivreLeProtocole({
                      couleur: depart, appts, byId, aujourdhui: today, etapes: pr.etapes,
                    }))}
                    {poseIso && (
                      <button
                        type="button"
                        className="tre-link-btn"
                        onClick={() => {
                          const reste = { ...(client.protocolesPoses ?? {}) };
                          delete reste[pr.id];
                          patch({ protocolesPoses: Object.keys(reste).length > 0 ? reste : undefined });
                          toast(`${pr.nom} refermé pour elle.`);
                        }}
                      >
                        Refermer {pr.nom.toLowerCase()}
                      </button>
                    )}
                  </div>
                );
              })}

              {/* POSER UN PROTOCOLE SUR ELLE. Il n'apparaît que s'il en reste
                  un à poser : un sélecteur vide fait chercher ce qui n'existe
                  pas. */}
              {aPoser.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <span className="trc-microlabel">Lui poser un protocole</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Select
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        const nom = lesProtocoles.find((x) => x.id === e.target.value)?.nom ?? 'Protocole';
                        patch({ protocolesPoses: { ...(client.protocolesPoses ?? {}), [e.target.value]: progJour || today } });
                        toast(`${nom} ouvert pour elle au ${frJourAn(progJour || today)}.`);
                      }}
                      style={{ flex: '1 1 240px' }}
                    >
                      <option value="">— choisir un protocole —</option>
                      {aPoser.map((pr) => <option key={pr.id} value={pr.id}>{pr.nom}</option>)}
                    </Select>
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}>
                      il s’ouvrira au {frJourAn(progJour || today)}
                    </span>
                  </div>
                </div>
              )}
            </>
          );
        })()}
        <CourbeDesJauges bilans={mesBilans} />
        <CourbeDeLaPousse serie={serieDesComptages(tousFil, branch.id, client)} />
        {/* ══ LES QUATRE TEMPS DESCENDENT, ET SE REPLIENT ═══════════════
            6 septembre 2026, arbitrage de la Maison.

            ILS OUVRAIENT LA PAGE alors qu'ils ne changent qu'au bilan. Ce
            qu'on vient chercher dans un parcours — où en est sa couronne, ce
            qui lui est dû — se trouvait dessous, et il fallait les franchir
            chaque fois. RIEN N'EST RETIRÉ : un clic les ouvre, et le titre dit
            toujours où elle en est, sans qu'on ait à déplier. */}
        <div>
          <button
            type="button"
            onClick={() => setTempsOuverts((v) => !v)}
            style={{
              display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', width: '100%',
              gap: 12, cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit',
            }}
          >
            <span className="trc-microlabel" style={{ marginBottom: 0 }}>
              Les quatre temps · {tempsDone(myTemps)}/4
              {nextTemps(myTemps) ? ` · en cours : ${nextTemps(myTemps)!.name}` : ' · couronne complète'}
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--copper-700)', flex: 'none' }}>
              {tempsOuverts ? 'Replier' : 'Ouvrir'}
            </span>
          </button>
          {tempsOuverts && (
            <div style={{ marginTop: 10 }}>
        {/* Les quatre temps — où en est sa couronne dans le protocole. */}
          <div className="trc-temps">
            {QUATRE_TEMPS.map((t) => {
              const on = !!myTemps[t.key];
              return (
                <div key={t.key} className={`trc-temps__step ${on ? 'is-on' : ''}`}>
                  <button
                    type="button"
                    className="trc-temps__mark"
                    title={on ? `Fait le ${frShortAn(myTemps[t.key]!)}, cliquer pour retirer` : 'Marquer ce temps aujourd’hui'}
                    aria-pressed={on}
                    onClick={() => setTemps(client.id, t.key, on ? '' : today)}
                  >
                    {t.no}
                  </button>
                  <div className="trc-temps__body">
                    <div className="trc-temps__name">{t.name}</div>
                    <div className="trc-temps__essence">{t.essence}</div>
                    {on && (
                      <ChampDeDate compact sens="arriere" value={myTemps[t.key] ?? ''} onChange={(iso) => setTemps(client.id, t.key, iso)} max={today} className="trc-temps__date" ariaLabel={`Date du temps ${t.name}`} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
            </div>
          )}
        </div>
              <div className="trc-c360-actions">
                <button className="trc-c360-linkbtn" onClick={() => setBilanOpen(true)} title="Rédiger le bilan, l'enregistrer au registre, l'imprimer">
                  {dernierBilan ? `Bilan de séance · dernier remis ${frShortAn(dernierBilan.remisLe)} →` : 'Bilan de séance · rédiger & remettre →'}
                </button>
                {mesBilans.length > 0 && (
                  <button className="trc-c360-linkbtn" onClick={() => setRegistreOuvert(true)} title="Renvoyer un bilan signé par WhatsApp, l'imprimer">
                    Ses bilans remis ({mesBilans.length}) · renvoyer, imprimer →
                  </button>
                )}
              </div>
        {/* Consultations — repliable pour alléger la fiche. Depuis le 23 décembre 2026, le carnet de
            Rubis y est aussi : chaque consultation menée à l'écran, à rouvrir pour la modifier ou
            la réajuster depuis le formulaire (« Rouvrir » ; celle du jour se reprend). */}
        {(parsedNotes.blocks.length > 0 || consultationsDeRubis.length > 0) && (
          <div>
            <button
              type="button"
              className="trc-consult-toggle"
              onClick={() => setConsultOpen((v) => !v)}
              aria-expanded={consultOpen}
            >
              <span className="trc-microlabel">Consultations · {parsedNotes.blocks.length + consultationsDeRubis.length}</span>
              <span className="trc-consult-toggle__chev">{consultOpen ? 'Masquer ▲' : 'Afficher ▼'}</span>
            </button>
            {consultOpen && consultationsDeRubis.length > 0 && (
              <div className="trc-consult-rubis" data-consultations-de-rubis>
                {consultationsDeRubis.map((c) => {
                  const d = consultationDite(c, today);
                  return (
                    <div key={c.id} className="trc-consult-rubis__ligne">
                      <div className="trc-consult-rubis__texte">
                        <div className="trc-consult-rubis__jour">{d.titre}</div>
                        {d.details.length > 0 && <div className="trc-consult-rubis__details">{d.details.join(' · ')}</div>}
                        {(c.ecrit?.propositions?.propositions.length ?? 0) > 1 && (
                          <div className="trc-consult-rubis__pdfs" data-propositions-en-pdf>
                            {c.ecrit!.propositions!.propositions.map((p, i) => (
                              <button key={i} type="button" className="trc-consult-rubis__pdf" onClick={() => ouvreLaProposition(c, i)} title={`Ouvrir la proposition ${i + 1} en PDF`}>
                                {i + 1} · {p.nom} · {fmtMoney(aPayerPourLaProposition(p), currency)}{c.ecrit!.propositions!.choix === i ? ' · prise' : ''} · PDF
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="trc-c360-linkbtn"
                        onClick={() => navigate(lienDeLaConsultation(client.id, c.jour))}
                        title={d.duJour ? 'Reprendre la consultation du jour dans le formulaire' : 'Rouvrir cette consultation dans le formulaire, pour la modifier ou la réajuster'}
                      >
                        {d.duJour ? 'Reprendre →' : 'Rouvrir →'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            {consultOpen && parsedNotes.blocks.length > 0 && <ConsultCards blocks={parsedNotes.blocks} onEdit={(i) => setEditIdx(i)} />}
          </div>
        )}
            </div>
          </Section>

          <Section cle="profil" titre="Profil" resume={personaName} ouverte={ouvertes.has('profil')} onBascule={bascule}>
            <div className="trv-lafiche-pile">
              <div className="trc-fiche">
        {/* LA JOINDRE — ses coordonnées. En lecture, trois valeurs ; le
            formulaire ne paraît que si on le demande. */}
        <div className={`trc-pan ${panEdite === 'joindre' ? 'trc-pan--edite' : ''}`}>
          <div className="trc-pan__t">
            <span>La joindre</span>
            <button type="button" className="trc-pan__mod" onClick={() => setPanEdite((v) => (v === 'joindre' ? '' : 'joindre'))}>
              {panEdite === 'joindre' ? 'Replier' : 'Modifier'}
            </button>
          </div>
          {panEdite !== 'joindre' && (
            <>
              {/* LA CIVILITÉ (2 octobre 2026) : « Madame Naffi » dans les messages.
                  Un clic suffit et s'enregistre aussitôt, comme le genre des cartes. */}
              <div className="trc-v"><u>Civilité</u><span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                {CIVILITES.map((x) => (
                  <button key={x.cle} type="button" className={`trc-chip ${civiliteNotee(client) === x.cle ? 'is-active' : ''}`}
                    onClick={() => patch(ficheAvecCivilite(x.cle))}>{x.dit}</button>
                ))}
              </span></div>
              {/* LE PRÉNOM D'USAGE (7 novembre 2026) : « tout le prénom composé »
                  dans ses messages. Vide, le gris dit ce que le Trône devine. */}
              <div className="trc-v trc-v--champ"><u>Prénom d’usage</u>
                <ChampDuPrenomDUsage client={client} onPose={(v) => patch({ prenomUsage: v })} />
              </div>
              <div className="trc-v"><u>Tél.</u><span className={client.phone ? '' : 'is-vide'}>{client.phone ? `${client.phoneNom ? `${client.phoneNom} · ` : ''}${client.phone}` : '—'}</span></div>
              {client.phone2 && (
                <div className="trc-v"><u>Tél. 2</u><span>{`${client.phone2Nom ? `${client.phone2Nom} · ` : ''}${client.phone2}`}</span></div>
              )}
              <div className="trc-v"><u>E-mail</u><span className={client.email ? '' : 'is-vide'}>{client.email || '—'}</span></div>
              <div className="trc-v"><u>Ville</u><span className={client.city ? '' : 'is-vide'}>{client.city || '—'}</span></div>
              <div className="trc-v"><u>Profession</u><span className={client.profession ? '' : 'is-vide'}>{client.profession || '—'}</span></div>
              <div className="trc-v"><u>Anniv.</u><span className={client.birthday ? '' : 'is-vide'}>{client.birthday ? frBirthday(client.birthday) : '—'}</span></div>
              {/* SON CADEAU (20 novembre 2026) : hors du formulaire, loin
                  d'« Enregistrer ses coordonnées », et chaque geste confirmé. */}
              {client.birthday && (
                <div className="trc-v"><u>Son cadeau</u><span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {giftedThisYear && <span>Séance offerte le {frShortAn(client.birthdayGiftAt!)}</span>}
                  <button type="button" className="trc-note__geste" disabled={giftBusy} onClick={() => void giftBirthday()}>
                    {giftBusy ? 'Envoi…' : giftedThisYear ? 'Renvoyer' : 'Offrir une séance anniversaire'}
                  </button>
                  {giftedThisYear && (
                    <button type="button" className="trc-note__geste" disabled={giftBusy} onClick={() => void retirerLeCadeau()}>
                      Retirer
                    </button>
                  )}
                </span></div>
              )}
              {/* « Comment nous avez-vous connus ? » (2 novembre 2026) : un clic
                  s'enregistre aussitôt, comme la civilité. */}
              <div className="trc-v"><u>Nous connaît par</u><span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                {CANAUX_DE_CONNAISSANCE.map((k) => (
                  <button key={k} type="button" className={`trc-chip ${estConnuePar(client.connuePar) && client.connuePar === k ? 'is-active' : ''}`}
                    onClick={() => patch({ connuePar: k, connueParLe: todayISO() })}>{CONNUE_PAR_DIT[k]}</button>
                ))}
              </span></div>
            </>
          )}
          {panEdite === 'joindre' && (<>
          <span className="trc-microlabel">Identité</span>
          <div className="trc-crown__grid">
            <Field label="Nom complet">
              <Input value={idName} onChange={(e) => setIdName(e.target.value)} placeholder="Nom et prénom" />
            </Field>
            <Field label="Téléphone">
              <ChampTelephone id="c360-phone" value={idPhone} onChange={setIdPhone} dialDefaut={branch.dial} />
            </Field>
            {/* QUI RÉPOND (27 octobre 2026) : sur la fiche d'un enfant, le
                rendez-vous prévient le parent qui l'a pris. Le premier numéro
                est celui du parent qui paie : la facture y part. */}
            <Field label="Qui répond à ce numéro (facultatif)">
              <Input value={idPhoneNom} onChange={(e) => setIdPhoneNom(e.target.value)} placeholder="Maman, papa… (celui qui paie)" />
            </Field>
            <Field label="Deuxième téléphone (facultatif)">
              <ChampTelephone id="c360-phone2" value={idPhone2} onChange={setIdPhone2} dialDefaut={branch.dial} />
            </Field>
            {numeroTelReel(idPhone2) && (
              <Field label="Qui répond au deuxième (facultatif)">
                <Input value={idPhone2Nom} onChange={(e) => setIdPhone2Nom(e.target.value)} placeholder="Papa, maman…" />
              </Field>
            )}
            <Field label="Adresse e-mail">
              <Input type="email" value={idEmail} onChange={(e) => setIdEmail(e.target.value)} placeholder="—" autoComplete="email" />
            </Field>
            <Field label="Ville">
              <Input id="c360-city" list={ID_DES_VILLES} value={idCity} onChange={(e) => setIdCity(e.target.value)} placeholder="Cotonou, Abomey-Calavi, Paris…" />
              <ListeDesVilles />
              {client.villeDeduiteLe && idCity === client.city && client.city && (
                <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>Déduite de l’indicatif du numéro : précisez la ville si vous la connaissez.</span>
              )}
            </Field>
            <Field label="Profession">
              <Input id="c360-profession" value={idProfession} onChange={(e) => setIdProfession(e.target.value)} placeholder="Infirmière, avocate, enseignante…" autoComplete="organization-title" />
            </Field>
          </div>
          {/* ══ UN BOUTON PAR BLOC, NOMMÉ PAR CE QU'IL EMPORTE ═══════════
              6 septembre 2026, arbitrage de la Maison.

              IL FLOTTAIT AU MILIEU DU FORMULAIRE, à hauteur d'une phrase
              d'information, et n'emportait que cinq champs quand tout le reste
              de la page s'écrit à la frappe. DEUX COMPORTEMENTS DANS UN MÊME
              ÉCRAN, et rien ne le disait : on cliquait par prudence sur un
              bouton qui ne concernait pas ce qu'on venait de changer.

              Il descend donc à la fin de SON bloc, il nomme ce qu'il emporte,
              et ce qui s'écrit tout seul le dit en clair. */}
          <div className="trc-bday">
            <div className="trc-bday__field">
              <Field label="Anniversaire">
                <DateEnClair value={client.birthday} onChange={(iso) => patch({ birthday: iso })} ariaLabel="Anniversaire" max={todayISO()} />
              </Field>
            </div>
            {client.birthday && bday && (
              <div className="trc-bday__info">
                <span className="trc-bday__age">{frBirthday(client.birthday)} · {bday.age} ans</span>
                {bday.soon && <span className="trc-bday-chip">Anniversaire bientôt</span>}
              </div>
            )}
          </div>
          {/* 7 novembre 2026 (Y.) : « mettre le bouton Enregistrer ses coordonnées en dessous de Anniversaire ». Il ferme le bloc, après la date de naissance.
              20 novembre 2026 (Y.) : « au lieu d'Enregistrer ses coordonnées, j'ai appuyé Offrir une séance d'anniversaire ; ces deux boutons sont trop proches ». Le cadeau a quitté le formulaire : il vit dans la lecture, sous l'anniversaire (`SonCadeau`), et il demande toujours confirmation. */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--hairline)' }}>
            <span className="trc-sub" style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              {/* « Retirer la photo » VIVAIT ICI, à côté d'une date d'ancienneté,
                  et n'y était trouvé par personne. Il est remonté sur le
                  portrait, avec « Changer la photo » : deux gestes sur la même
                  chose se cherchent au même endroit. */}
              Cliente depuis le {client.since ? frLongAn(client.since) : '—'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              {idSaved && !idDirty && (
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, color: 'var(--trv-success, var(--color-indigo))' }}>
                  Enregistré.
                </span>
              )}
              <Button variant="indigo" size="sm" disabled={!idDirty} onClick={saveIdentity}>
                Enregistrer ses coordonnées
              </Button>
            </span>
          </div>
          </>)}
        </div>
              </div>
              <div>
            <span className="trc-microlabel">Persona attribué</span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid var(--hairline)', borderRadius: 3, padding: '10px 13px', background: 'var(--surface-card)' }}>
              <span style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>{personaName}</span>
              <button style={{ background: 'none', border: '1px solid var(--color-argile)', borderRadius: 2, cursor: 'pointer', fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--color-indigo)', padding: '7px 12px' }} onClick={() => setPickPersona((v) => !v)}>
                Changer ▾
              </button>
            </div>
            {pickPersona && (
              <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {personas.map((p) => (
                  <button key={p.id} className={`trc-chip ${p.id === client.persona ? 'is-active' : ''}`} onClick={() => setPersona(p.id)}>
                    {p.name}
                  </button>
                ))}
              </div>
            )}
            {/* CE QUE LA MAISON OBSERVE D'ELLE. Le carnet dit ce qu'elle a pris ;
                ceci dit comment elle l'a pris — et ce qu'on y lit s'affiche,
                pour que la phrase se corrige quand la lecture se trompe. */}
            <div style={{ marginTop: 14 }}>
              <span className="trc-microlabel">Ce que la maison observe d’elle</span>
              <Textarea
                value={client.observation ?? ''}
                onChange={(e) => patch({ observation: e.target.value || undefined })}
                placeholder="Comment elle réagit au prix, son rythme pendant le rituel, ce qu’elle annonce pour la suite…"
                style={{ minHeight: 76, resize: 'vertical', fontSize: 13, lineHeight: 1.5 }}
              />
              {(() => {
                const lu = Object.entries(litObservation(client.observation));
                if (!client.observation?.trim()) {
                  /* Le champ vide n'a pas besoin d'un mode d'emploi : le
                     placeholder du dessus donne déjà les exemples. Une ligne
                     dit l'essentiel, le survol garde le reste. */
                  return (
                    <div
                      className="trc-sub"
                      style={{ marginTop: 6, lineHeight: 1.5 }}
                      title="La maison y lira le rapport au prix, la hâte, les séjours, un grand jour à venir, une fibre fragile, et en tiendra compte pour son archétype."
                    >
                      Phrases libres, la maison en tient compte pour son archétype.
                    </div>
                  );
                }
                return (
                  <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5 }}>
                    {lu.length === 0
                      ? 'La maison n’y lit aucun signal, reformulez si vous en attendiez un.'
                      : <>La maison y lit : {lu.map(([k]) => SIGNAL_NOMS[k as SignalCle]).join(' · ')}.</>}
                  </div>
                );
              })()}
            </div>
            {/* D'OÙ VIENT CET ARCHÉTYPE — figé par la Maison, ou relu au carnet.
                Un rangement dont on ignore l'origine ne se corrige jamais. */}
            <div className="trc-sub" style={{ marginTop: 8, lineHeight: 1.5 }}>
              {client.personaFige ? (
                <>
                  Choisi par la Maison, la lecture automatique ne le corrige plus.{' '}
                  <button
                    type="button"
                    className="tre-link-btn"
                    onClick={libererPersona}
                  >
                    Rendre à la lecture du carnet
                  </button>
                </>
              ) : (
                'Relu à chaque mouvement du carnet, choisir ci-dessus le fige.'
              )}
            </div>
              </div>
          {/* CE QU'ELLE EST POUR LA MAISON — une relation, ou un passage.
              Distinct de l'archétype juste au-dessus : le persona dit son GOÛT,
              ceci dit son STATUT. Les confondre reviendrait à choisir entre
              savoir ce qu'elle aime et savoir si elle revient. */}
          {/* ══ TROIS FAMILLES, TROIS BLOCS — 6 septembre 2026 ═══════════════
              Le bloc mêlait ce qu'elle EST (couronnée, visiteuse, de passage),
              ce qu'on NE LUI RÉCLAME PLUS (ailleurs, sans locks) et ce qu'on
              PEUT FAIRE (sa carte) sur une seule ligne de pastilles. Trois
              natures différentes qui se ressemblaient : on cliquait « Sa
              carte » en croyant poser un état.

              L'ACTION MONTE DANS LE TITRE, où l'œil cherche les gestes ; les
              deux familles d'états se rangent dessous, chacune sous son mot.
              Ce n'est pas décoratif : c'est ce qui dit qu'un clic à gauche
              change ce qu'elle est, et un clic à droite ouvre une image. */}
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span className="trc-microlabel">Sa place à la Maison</span>
              <button
                type="button"
                className="trc-rowact trc-rowact--rdv"
                title={`Anniversaire, merci, Cercle · dessiner une carte pour ${client.name}`}
                onClick={() => setCarteOuverte(true)}
              >
                Sa carte
              </button>
            </div>
            {carteOuverte && <CarteModal client={client} onClose={() => setCarteOuverte(false)} />}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {/* TROIS PLACES, DONT UNE QUI NE SE CHOISIT PAS.
                  « Visiteur » n'est pas un réglage : c'est ce que dit le carnet
                  quand personne ne s'est encore assis. On l'affiche pour que la
                  fiche explique d'elle-même pourquoi elle ne compte pas dans les
                  têtes — mais on ne le rend pas cliquable : il n'y aurait rien à
                  écrire, et un bouton qui ne fait rien se lit comme une panne. */}
              <button
                type="button"
                className={`trc-chip ${!estDePassage(client) && venues >= 1 ? 'is-active' : ''}`}
                disabled={venues === 0}
                title={venues === 0 ? 'Elle ne s’est pas encore assise, c’est sa venue qui la couronnera.' : undefined}
                style={venues === 0 ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
                /* La Maison retient qu'elle a porté la marque : si ses venues
                   retombent sous le seuil, elle la retrouvera d'elle-même. */
                /* ET LA REND À LA MACHINE : `passagePose` levé, la marque
                   redeviendra automatique si ses venues retombent. Le garder
                   figerait la fiche sur une décision qu'on vient de défaire. */
                onClick={() => patch({ dePassage: undefined, futDePassage: true, passagePose: undefined })}
              >
                Tête couronnée
              </button>
              <button
                type="button"
                className={`trc-chip ${!estDePassage(client) && venues === 0 ? 'is-active' : ''}`}
                disabled
                title="Constat du carnet, pas un réglage : aucune venue à ce jour."
                style={{ opacity: !estDePassage(client) && venues === 0 ? 1 : 0.4, cursor: 'not-allowed' }}
              >
                Visiteur
              </button>
              {/* ELLE TIENT MAINTENANT, MÊME SUR UNE TÊTE REVENUE — 6 septembre
                  2026. `usePassageVivant` la retirait dès deux venues honorées,
                  et il avait raison : elle est revenue, c'est un fait observé.
                  Le clic était donc interdit ici, et il le fallait.

                  Mais la Maison veut parfois dire d'une tête qu'elle ne
                  s'entretient pas, même vue trois fois. `passagePose` fait
                  taire la machine sur cette fiche : une décision bat une
                  déduction, comme pour le persona et le jour favori. Elle se
                  rend d'un clic sur « Tête couronnée ». */}
              <button
                type="button"
                className={`trc-chip ${estDePassage(client) ? 'is-active' : ''}`}
                title={venues >= 2
                  ? 'Elle est revenue, mais la Maison tranche : la marque tiendra.'
                  : undefined}
                onClick={() => patch({ dePassage: true, futDePassage: true, passagePose: true })}
              >
                De passage
              </button>

            </div>
            {/* UNE LIGNE, PAS UN PARAGRAPHE (retour de Yéman, 11 août — « trop
                de texte »). L'état se dit en une phrase ; la doctrine complète
                vit au survol, pour qui la cherche. */}
            <div
              className="trc-sub"
              style={{ marginTop: 8, lineHeight: 1.5 }}
              title={estDePassage(client)
                ? 'Son argent et son travail comptent (chiffre, production, primes) ; elle reste hors des têtes couronnées, de la rétention et des relances.'
                : venues === 0
                  ? 'Elle reste hors des têtes couronnées et de la rétention, sans rien à faire : sa première venue honorée l’y fera entrer d’elle-même.'
                  : 'Têtes couronnées, rétention, relances, tout ce qui compte des relations la compte.'}
            >
              {estDePassage(client)
                ? `De passage, la marque se lève à sa 2ᵉ venue (${venues} à ce jour).`
                : venues === 0
                  ? 'Aucune venue, c’est sa première qui la couronnera.'
                  : venues >= 2
                    ? `Une relation, revenue ${venues} fois. « De passage » se lèverait aussitôt.`
                    : 'Elle compte comme relation.'}
            </div>
            <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5 }}>
              {/* UNE SEULE HORLOGE (10 octobre 2026) : le Cercle fermé, on dit
                  ses venues, la Graine se lit à côté. */}
              {!statut.cercleOuvert
                ? (statut.convenu ? 'Prix convenu · sa reconnaissance est déjà son prix.'
                  : statut.dependant ? 'Rattachée à un foyer.'
                    : `${venuesCercle} venue${venuesCercle > 1 ? 's' : ''} honorée${venuesCercle > 1 ? 's' : ''} en douze mois.`)
                : statut.convenu
                ? 'Prix convenu · sa reconnaissance est déjà son prix. Elle n’entre pas au Cercle et ne cumule pas de points.'
                : statut.dependant
                  ? `Dépendante du foyer · ses venues nourrissent le Foyer, pas le Cercle.${statut.foyer ? ` Foyer : ${fmtMoney(statut.depenseFoyer, currency)} / ${fmtMoney(statut.seuilFoyer, currency)}.` : ''}`
                  : statut.membreCercle
                    ? `Du Cercle · ${(client.loyaltyPoints ?? 0).toLocaleString('fr-FR')} points.`
                    : `Cercle à sa ${seuilCercle}ᵉ venue, elle en a ${venuesCercle}.`}
              {statut.foyer && !statut.dependant && statut.foyerOuvert && (
                <> Foyer : {fmtMoney(statut.depenseFoyer, currency)} cumulés{palierFoyer ? <>, sceau « {nomDuSoinDit(tousServices.find((s) => s.id === palierFoyer.serviceId)) || 'soin'} » à offrir à la maisonnée.</> : '.'}</>
              )}
            </div>

            {/* ══ CE QU'ON NE LUI RÉCLAME PLUS ═══════════════════════════════
                « À côté de "vit ailleurs" : sans locks » (Yéman). Elles se
                posent depuis « À faire », là où on s'en aperçoit ; elles se
                RETIRENT ici. Une marque qui ne se défait nulle part est un
                piège.

                ELLES NE DISENT PAS SA PLACE, elles disent ce que la Maison
                cesse de lui demander. Mêlées aux trois autres, on les prenait
                pour un statut de plus. */}
            <div style={{ marginTop: 16 }}>
              <span className="trc-microlabel">Ce qu’on ne lui réclame plus</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {/* ══ UN SEUL INTERRUPTEUR — 6 septembre 2026 ═════════════
                    « Vit ailleurs et Diaspora ont la même fonctionnalité ? »
                    (Yéman). Oui, et aucune des deux ne voyait ce que faisait
                    l'autre : `estDiaspora` lit LE CHAMP ET LE SEGMENT, mais
                    cette pastille ne lisait que le champ. Poser le segment
                    « Diaspora » sortait donc la tête du compte et de la
                    cadence, le témoin restant éteint — l'écart qu'on met des
                    mois à comprendre.

                    ELLE LIT MAINTENANT LE MÊME JUGE que tout le reste, et
                    quand on l'éteint elle éteint LES DEUX SOURCES : sans cela
                    une marque posée par le segment ne se serait pas retirée
                    ici, et le clic aurait eu l'air mort.

                    ON ÉCRIT LE CHAMP, jamais le segment (leçon du 16 août) :
                    un segment se renomme et s'efface depuis une liste, et le
                    prédicat casserait en silence. */}
                <button
                  type="button"
                  className={`trc-chip ${isDiaspora(client) ? 'is-active' : ''}`}
                  title="Elle vit ailleurs : on ne prédit pas son retour, et on ne lui réclame ni compte ni cadence."
                  onClick={() => patch(isDiaspora(client)
                    ? { diaspora: undefined, segments: client.segments.filter((x) => x.trim().toLowerCase() !== 'diaspora') }
                    : { diaspora: true })}
                >
                  Diaspora
                </button>
                <button
                  type="button"
                  className={`trc-chip ${client.locksDefaits ? 'is-active' : ''}`}
                  title="Elle a défait ses locks, ici ou ailleurs : elle passe aux Inactives, et il n’y a plus rien à compter. Une nouvelle création la ramène toute seule."
                  onClick={() => patch(client.locksDefaits ? RELACHE_SANS_LOCKS : marqueSansLocks(todayISO()))}
                >
                  Sans locks
                </button>
                {/* LE VERROU DE LA CINQUIÈME RUBRIQUE — 11 septembre 2026.
                    Il ne se POSE pas ici : on le pose là où on la voit sortie,
                    d'un bouton « La ramener » dans le registre des Inactives.
                    Il se RELÂCHE ici, et c'est la règle de toute la Maison :
                    une marque qui ne se défait nulle part est un piège. */}
                {client.resteDeLaMaison && (
                  <button
                    type="button"
                    className="trc-chip is-active"
                    title="Ramenée à la main : elle ne sortira plus toute seule, quoi que dise le carnet. Cliquez pour relâcher."
                    onClick={() => patch({ resteDeLaMaison: undefined })}
                  >
                    Gardée dans la Maison
                  </button>
                )}
              </div>
              {/* LA PHRASE NE PARAÎT QUE SI UNE MARQUE EST POSÉE : expliquer
                  une exemption qui n'existe pas fait lire pour rien. */}
              {(client.diaspora || client.locksDefaits || estDePassage(client)) && (
                <div className="trc-sub" style={{ marginTop: 8, lineHeight: 1.5 }}>
                  Hors du compte, de la cadence, de la mèche et de la longueur.
                  Elle garde l’e-mail et le bilan.
                  {client.locksDefaits && !estDePassage(client) && (
                    <> Sans locks{client.locksDefaitsLe ? ` depuis le ${new Date(`${client.locksDefaitsLe.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}, elle est rangée aux Inactives ; une nouvelle création la ramène.</>
                  )}
                </div>
              )}
            </div>
          </div>
          <div>
            <span className="trc-microlabel">Segments</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {/* « DIASPORA » N'EST PLUS ICI — elle a son interrupteur dans
                  « Ce qu'on ne lui réclame plus », juste au-dessus. Deux
                  pastilles pour un seul réglage, et l'on se demande toujours
                  laquelle est la bonne. Le segment continue d'exister dans les
                  données, et le registre Clientes › Diaspora avec lui. */}
              {[...new Set([...segmentList, ...client.segments])]
                .filter((s) => s.trim().toLowerCase() !== 'diaspora')
                .map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`trc-chip ${client.segments.includes(s) ? 'is-active' : ''}`}
                  onClick={() => toggleSegment(s)}
                >
                  {s}
                </button>
              ))}
              <button type="button" className="trc-chip" style={{ borderStyle: 'dashed', color: 'var(--copper-600)' }} onClick={addSegment}>
                + Segment
              </button>
            </div>
          </div>
              <div>
              <span className="trc-microlabel">Sa porte</span>
              <div className={`trc-presence ${onlineNow ? 'is-online' : ''}`}>
                <span className="trc-presence__dot" />
                <span>
                  {mySessions.length === 0
                    ? 'Jamais connectée à Ma Couronne.'
                    : onlineNow
                      ? `En ligne maintenant${lastScreen ? ` · ${lastScreen}` : ''}${totalSec > 0 ? ` · ${fmtDur(totalSec)} au total` : ''}`
                      : `Vue ${lastSeenISO ? relDays(lastSeenISO.slice(0, 10)) : '—'}${totalSec > 0 ? ` · ${fmtDur(totalSec)} au total` : ''}`}
                </span>
              </div>
              </div>
              <div className="trc-c360-actions">
                {/* LA TROISIÈME PORTE « DEMANDER » — 20 août, dernière pièce de la
                    liste du Fil : la facture et le rituel l'avaient, la fiche non.
                    La demande part avec LA CLIENTE attachée : celui qui la reçoit
                    ouvre sa fiche d'un clic. */}
                <button className="trc-c360-linkbtn" onClick={() => setDemanderOuvert(true)} title="La demande part dans Le Fil et sur le Tableau, la fiche attachée">
                  Demander à quelqu’un de s’en occuper →
                </button>
              </div>
            {/* ══ SON AVIS GOOGLE — 20 octobre 2026 ═════════════════════
                L'avis relié dans Vitrines › Les avis Google, et sa réponse. */}
            <SonAvisGoogle client={client} />
        {/* ── CE QUI NE SE FAIT QU'UNE FOIS ──────────────────────────
            Fusionner deux fiches, retirer une tête de la Maison : deux gestes
            qui ne se rattrapent pas. Ils vivaient au milieu du reste, à hauteur
            d'un champ de ville. Ils descendent au bas de la page, derrière un
            filet, là où l'on ne clique pas par mégarde. */}
        <div className="trc-profil trc-profil--sensible">
          <span className="trc-microlabel trc-profil__garde">Zone sensible · ces gestes ne se défont pas</span>
        {/* Note de la maison — texte libre éditable */}
        <div>
          <span className="trc-microlabel">Note de la maison</span>
          <textarea
            className="trc-dossier-notes"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={3}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <Button variant="indigo" size="sm" disabled={!noteDirty} onClick={saveNote}>Enregistrer</Button>
          </div>
        </div>

        {/* LA FUSION — le geste qui soude un doublon sans SQL (14 août).
            Une cliente inscrite avant que sa fiche ne porte son adresse vit
            en deux fiches : la vraie (l'histoire) et la neuve (le compte).
            Ce bouton les fond en une seule — l'historique suit, la coquille
            s'efface. */}
        <div style={{ marginTop: 14 }}>
          <span className="trc-microlabel">Deux fiches pour une même personne ?</span>
          <Button variant="ghost" size="sm" onClick={() => setFusionOpen(true)}>
            Fusionner avec une autre fiche…
          </Button>
        </div>

        {/* Retrait de la Maison — archive (doux) ou suppression définitive */}
        <div className="trc-danger">
          <span className="trc-microlabel">Retirer de la Maison</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Button variant="ghost" size="sm" onClick={archiveClient}>
              Archiver la cliente
            </Button>
            <button type="button" className="trc-danger__btn" onClick={deleteClient}>
              Supprimer la cliente
            </button>
          </div>
          <p className="trc-danger__note">
            L’archivage la retire des listes sans l’effacer. La suppression est définitive.
          </p>
        </div>

        {fusionOpen && (
          <FusionModal
            client={client}
            onClose={() => setFusionOpen(false)}
            onDone={(survivantId) => {
              setFusionOpen(false);
              onOpen(survivantId);
            }}
          />
        )}
        </div>
            </div>
          </Section>

          <Section cle="photos" titre="Photos" resume={client.photo ? 'son portrait' : 'aucune'} ouverte={ouvertes.has('photos')} onBascule={bascule}>
            {/* SES PHOTOS : les séances et les bilans ne gardent aucune photo au
                Trône (le bilan garde ses jauges, la séance ses gestes) ; seul son
                portrait se montre ici, avec ses deux gestes. */}
            <div className="trv-lafiche-photos">
              <Avatar client={client} size={112} />
              <div className="trv-lafiche-photos__gestes">
                <Button variant="ghost" size="sm" disabled={photoBusy} onClick={choisirUnFichier}>{client.photo ? 'Changer la photo' : 'Ajouter une photo'}</Button>
                {client.photo && <Button variant="ghost" size="sm" disabled={photoBusy} onClick={() => void retirerLaPhoto()}>Retirer la photo</Button>}
                <span className="trv-lafiche-petit">Les séances et les bilans ne gardent pas de photo au Trône : seul son portrait se montre ici.</span>
              </div>
            </div>
          </Section>

          <Section cle="preferences" titre="Préférences" resume={client.rythmeSemaines ? `toutes les ${client.rythmeSemaines} sem.` : undefined} ouverte={ouvertes.has('preferences')} onBascule={bascule}>
            <div className="trv-lafiche-pile">
              <div className="trc-fiche">
        {/* CE QUE LA MAISON A DÉCIDÉ — des choix, pas des faits. Ils commandent
            la prédiction, la reprise et son Carnet de Suivi. */}
        <div id="c360-pan-decide" className={`trc-pan ${panEdite === 'decide' ? 'trc-pan--edite' : ''}`}>
          <div className="trc-pan__t">
            <span>La Maison décide</span>
            <button type="button" className="trc-pan__mod" onClick={() => setPanEdite((v) => (v === 'decide' ? '' : 'decide'))}>
              {panEdite === 'decide' ? 'Replier' : 'Modifier'}
            </button>
          </div>
          {panEdite !== 'decide' && (
            <>
              <div className="trc-v"><u>Cadence</u><span className={`is-fort ${client.rythmeSemaines || cadenceObs ? '' : 'is-vide'}`}>{client.rythmeSemaines ? `${client.rythmeSemaines} sem.` : cadenceObs ? `≈ ${cadenceObs.semaines} sem. · observée` : 'en observation'}</span></div>
              <div className="trc-v"><u>Reprise</u><span className={repriseActive ? '' : 'is-vide'}>{repriseActive ? 'à la clôture' : client.sansRepriseAuto ? 'coupée à la main' : sansRepriseCar ? `aucune · ${sansRepriseCar.court}` : 'dès que la cadence se lira'}</span></div>
              <div className="trc-v"><u>{sesJours.length > 1 ? 'Ses jours favoris' : 'Son jour favori'}</u>
                <span className={sesJours.length === 0 ? 'is-vide' : ''}>
                  {sesJours.length === 0
                    ? 'tous'
                    : sesJours.map((n) => JOURS_SEMAINE.find((j) => j.n === n)?.label ?? '').filter(Boolean).join(' ou ')}
                </span>
              </div>
              {/* D'OÙ VIENT CE JOUR. Une valeur posée sans sa raison ne se
                  conteste pas : on la subit, ou on l'efface au hasard. */}
              {!client.jourPose && (
                <div className="mnd-muted" style={{ fontSize: 10.5, lineHeight: 1.5, paddingTop: 4 }}>
                  {jourFavori && sesJours.length > 0 && sesJours[0] === jourFavori.jour
                    ? diraLeJourFavori(
                      jourFavori,
                      JOURS_SEMAINE.find((j) => j.n === jourFavori.jour)?.label ?? '',
                      jourFavori.jours[1] !== undefined
                        ? JOURS_SEMAINE.find((j) => j.n === jourFavori.jours[1])?.label
                        : undefined,
                    )
                    : diraPourquoiPasDeJour(
                      lectureDuJour,
                      lectureDuJour.tete ? JOURS_SEMAINE.find((j) => j.n === lectureDuJour.tete!.jour)?.label : undefined,
                    )}
                </div>
              )}
              <div className="trc-v"><u>Produit</u>
                <span className={client.recoProductId ? '' : 'is-vide'}>
                  {products.find((x) => x.id === client.recoProductId)?.name ?? 'aucun'}
                </span>
              </div>
            </>
          )}
          {panEdite === 'decide' && (<>
          <span className="trc-microlabel">Ce que la Maison a décidé pour elle</span>
          <div className="trc-crown">
            <div className="trc-crown__grid">
              <Field label="Ses jours favoris · commandent la prédiction">
                {/* SEPT PASTILLES, DEUX AU PLUS — 6 septembre 2026.
                    « Si elle a fait 4 fois le mardi et 4 fois le mercredi,
                    sélectionne les deux : la cadence peut proposer l'un ou
                    l'autre » (Yéman).

                    UN SÉLECTEUR NE SAIT DIRE QU'UNE CHOSE. Il fallait des
                    pastilles pour en dire deux, et elles montrent d'un coup ce
                    qui est retenu au lieu de le cacher dans une liste fermée.

                    TROIS NE SERAIENT PLUS UNE PRÉFÉRENCE, mais une
                    disponibilité : la troisième pousse la plus ancienne
                    dehors, plutôt que de refuser le clic sans rien dire. */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {JOURS_SEMAINE.map((j) => {
                    const on = sesJours.includes(j.n);
                    return (
                      <button
                        key={j.n}
                        type="button"
                        className={`tre-chip ${on ? 'is-on' : ''}`}
                        onClick={() => {
                          const suivants = on
                            ? sesJours.filter((n) => n !== j.n)
                            : [...sesJours, j.n].slice(-2);
                          patch({
                            joursPreferes: suivants.length > 0 ? suivants : undefined,
                            jourPrefere: undefined,
                            /* LA MAIN TRANCHE, ET LA DÉDUCTION SE TAIT POUR TOUJOURS. */
                            jourPose: true,
                          });
                        }}
                      >
                        {j.label}{j.ferme ? ' · fermé' : ''}
                      </button>
                    );
                  })}
                </div>
                {sesJours.length === 0 && (
                  <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                    Aucun jour retenu : la prédiction tombera n'importe quel jour ouvert.
                  </div>
                )}
                {sesJours.some((n) => JOURS_SEMAINE.find((j) => j.n === n)?.ferme) && (
                  <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, color: 'var(--copper-700)' }}>
                    La Maison est fermée l'un de ces jours-là, la prédiction glissera au premier jour ouvert.
                  </div>
                )}
              </Field>
              {/* ══ SA CADENCE SE LIT, LA REPRISE EST LE DÉFAUT — 9 sept. ═══
                  « Que la cadence ne se remplisse plus à la main, mais
                  automatiquement selon le calcul des derniers rendez-vous ;
                  et que ça reprogramme automatiquement le prochain
                  rendez-vous » (Yéman). L'observée vient du juge
                  cadenceObservee — celui de la prédiction et de la reprise.
                  Poser un rythme à la main reste possible et GARDE LE DERNIER
                  MOT ; la case ci-dessous COUPE la reprise, tête par tête. */}
              <Field label="Sa cadence · la reprise">
                <div className="mnd-muted" style={{ fontSize: 11.5, marginBottom: 8, lineHeight: 1.55 }}>
                  {cadenceObs
                    ? <>Observée sur ses venues : <b style={{ fontWeight: 600, color: 'var(--color-indigo)' }}>≈ {cadenceObs.semaines} semaines</b> ({cadenceLabel(cadenceObs.jours)}, {cadenceObs.sample} intervalle{cadenceObs.sample > 1 ? 's' : ''}, confiance {cadenceObs.confidence}).</>
                    : <>Pas encore de cadence observée : il faut au moins deux venues honorées.</>}
                </div>
                <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                  {RYTHMES_ABO.map((sem) => (
                    <button
                      key={sem} type="button"
                      className={`tre-chip ${semEnEvidence === sem ? 'is-on' : ''}`}
                      onClick={() => patch({ rythmeSemaines: client.rythmeSemaines === sem ? undefined : sem })}
                    >
                      {sem} semaines
                    </button>
                  ))}
                </div>
                <div className="mnd-muted" style={{ fontSize: 10.5, marginTop: 5 }}>
                  Un rythme posé à la main remplace l’observée ; le décocher la laisse reprendre la main.
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 10, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!client.sansRepriseAuto}
                    onChange={(e) => patch({ sansRepriseAuto: e.target.checked ? undefined : true })}
                    style={{ accentColor: 'var(--color-copper)' }}
                  />
                  <span style={{ fontSize: 12.5 }}>Poser la reprise dès qu’un rituel est honoré</span>
                </label>
                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.55 }}>
                  {client.sansRepriseAuto
                    ? <>Coupée pour elle : la Maison n’écrira aucun rendez-vous à sa place.</>
                    : rythme
                      ? <>Le prochain rendez-vous se posera <b>{rythme.semaines} semaines</b> après le rituel honoré, sur son jour favori et une porte ouverte. Rien ne se pose si elle en a déjà un à venir.</>
                      : sansRepriseCar
                        ? <>Aucune reprise ne se posera : {sansRepriseCar.dit}. Un rythme posé à la main ci-dessus l’armera.</>
                        : <>Elle s’armera toute seule dès que deux venues honorées donneront une cadence. Jamais pour une tête de passage ni une diaspora sans rythme posé.</>}
                </div>
              </Field>
              {/* SES PAPIERS SUR WHATSAPP — 4 novembre 2026 (« trop de messages ») :
                  la case coupée, ni reçu ni facture ne partent seuls vers elle. */}
              <Field label="Reçus et factures sur WhatsApp">
                <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!client.sansPapiersWa}
                    onChange={(e) => patch({ sansPapiersWa: e.target.checked ? undefined : true })}
                    style={{ accentColor: 'var(--color-copper)' }}
                  />
                  <span style={{ fontSize: 12.5 }}>Lui envoyer son reçu et sa facture sur WhatsApp</span>
                </label>
                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.55 }}>
                  {client.sansPapiersWa
                    ? <>Coupé pour elle : ni reçu ni facture ne partent seuls. « Renvoyer la facture » reste possible, exprès.</>
                    : <>Le reçu part à l’encaissement, la facture en terminant la séance. La case de l’encaissement peut les retenir, une fois.</>}
                </div>
              </Field>
              {/* PASSE AU COMPTOIR — 6 novembre 2026 (Terminer et régler, son
                  arbitrage : « toutes les clientes ; une case "Passe au comptoir"
                  sur la fiche pour l'éteindre »). Cochée, elle ne termine ni ne
                  règle elle-même : Ma Couronne, le site et le WhatsApp de la
                  Maison la renvoient au comptoir. */}
              <Field label="Terminer et régler elle-même">
                <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={client.passeAuComptoir === true}
                    onChange={(e) => patch({ passeAuComptoir: e.target.checked ? true : undefined })}
                    style={{ accentColor: 'var(--color-copper)' }}
                  />
                  <span style={{ fontSize: 12.5 }}>Passe au comptoir</span>
                </label>
                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.55 }}>
                  {client.passeAuComptoir
                    ? <>Éteint pour elle : ni « Terminer mon rituel » dans Ma Couronne, ni « Terminer et régler » sur le site, ni lien de règlement sur WhatsApp. Elle règle au comptoir.</>
                    : <>À la fin de son rituel, elle peut terminer et régler depuis son téléphone : Ma Couronne, son code sur le site, ou « J’ai terminé » sur le WhatsApp de la Maison.</>}
                </div>
              </Field>
              {/* FICHE D'ESSAI — 7 novembre 2026 (« des RDV test qui ne vont pas
                  dans notre liste de RDV, ni dans le chiffre d'affaires »,
                  Yéman). La direction seule la coche : tout ce qui appartient à
                  cette cliente marche comme pour une vraie, mais ne compte nulle
                  part (shared/essai-pur.ts). */}
              {estDirection && (
                <Field label="Fiche d’essai">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: estDirection ? 'pointer' : 'default' }}>
                    <input
                      type="checkbox"
                      checked={client.essai === true}
                      disabled={!estDirection}
                      onChange={(e) => patch({ essai: e.target.checked ? true : undefined })}
                      style={{ accentColor: 'var(--color-copper)' }}
                    />
                    <span style={{ fontSize: 12.5 }}>{CASE_DE_LA_FICHE}</span>
                  </label>
                  <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.55 }}>{PHRASE_DE_LA_CASE}</div>
                </Field>
              )}
              {/* LA REMISE DU RITUEL COMPLET — 5 novembre 2026 (« Celles que je
                  coche », Yéman) : shampoing et reprise au même rituel, 5 000 F
                  de moins sur le shampoing, tout seuls. Le geste vit au
                  Catalogue (KLƆKLƆ™ Essentiel), réservé aux fiches cochées. */}
              <Field label="Remise du rituel complet">
                <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!!client.remiseDuRituelComplet}
                    onChange={(e) => patch({ remiseDuRituelComplet: e.target.checked ? true : undefined })}
                    style={{ accentColor: 'var(--color-copper)' }}
                  />
                  <span style={{ fontSize: 12.5 }}>Shampoing et reprise au même rituel : sa remise se pose seule</span>
                </label>
                <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.55 }}>
                  {client.remiseDuRituelComplet
                    ? <>Cochée : quand elle fait le shampoing et une reprise SÍNSIN™, le shampoing baisse du geste réglé au Catalogue. C’est sa seule remise du rituel.</>
                    : <>Non cochée : le geste du rituel complet ne s’applique pas à elle.</>}
                </div>
              </Field>
              <Field label="Produit recommandé · son Carnet de Suivi">
                <Select value={client.recoProductId ?? ''} onChange={(e) => patch({ recoProductId: e.target.value || undefined })}>
                  <option value="">— aucun —</option>
                  {products.slice().sort((a, b) => a.order - b.order).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} · {fmtMoney(p.priceXof, currency)}</option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
          </>)}
        </div>
              </div>
              <div className="tr-grid">
          {/* ══ CE QU'ELLE AUTORISE — 6 septembre 2026 ═══════════════════
              Posé AVANT l'outil qui s'en servira : le rendu par intelligence
              artificielle enverrait sa photo hors de la Maison, et cette
              décision-là se prend une fois, calmement, pas au moment où
              quelqu'un veut essayer un bouton.

              DEUX ACCORDS, PAS UN. Être montrée dans la vitrine du salon et
              voir son visage partir vers un service étranger ne se demandent
              pas ensemble. Un seul interrupteur lui ferait dire oui à ce
              qu'elle n'a pas lu.

              ILS PORTENT LEUR DATE : un consentement sans date ne se défend
              pas. C'est elle, la preuve, pas la pastille allumée. */}
          <div>
            <span className="trc-microlabel">Ce qu’elle autorise</span>
            {(() => {
              /* ══ UN DOCUMENT SIGNÉ, PAS DEUX CASES — 6 septembre 2026 ══
                 « Où est le contrat du droit à l'image signé par la
                 cliente ? » (Yéman). Il n'existait pas : la fiche portait
                 deux dates posées PAR LA MAISON, c'est-à-dire par celui qui
                 en profite. Elles ne valaient rien.

                 CE QUI SE LIT ICI EST L'ÉTAT DU DOCUMENT, jamais un réglage :
                 il n'y a plus rien à cocher sur cette fiche, il y a quelqu'un
                 à faire signer. */
              const mineure = estMineure(client.birthday, todayISO());
              const a = client.accordImage;
              return (
                <>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="trc-rowact trc-rowact--rdv"
                      onClick={() => setDroitOuvert(true)}
                    >
                      {a && !a.retireLe ? 'Refaire signer' : 'Faire signer le droit à l’image'}
                    </button>
                    {/* ══ SON EXEMPLAIRE, À TOUT MOMENT — 6 septembre 2026 ══
                        « Je veux aussi la version PDF à imprimer et remettre
                        au client » (Yéman). Il ne se produisait qu'à la
                        seconde de la signature : un téléchargement qui échoue,
                        une imprimante éteinte, et l'exemplaire n'existait plus.

                        IL SE REJOUE À L'IDENTIQUE depuis l'accord gardé, y
                        compris pour un accord retiré ou expiré : c'est
                        justement là qu'on a besoin de relire ce qui a été
                        signé. Le texte suit le TERME de l'accord, pas la règle
                        du jour, sinon l'exemplaire dirait cinq ans sous une
                        signature donnée pour deux. */}
                    {a && (
                      <button
                        type="button"
                        className="trc-rowact"
                        title="Réimprimer le document tel qu’elle l’a signé, pour le lui remettre."
                        onClick={() => void reimprime(a)}
                      >
                        Son exemplaire
                      </button>
                    )}
                    {a && !a.retireLe && (
                      <button
                        type="button"
                        className="trc-rowact"
                        title="Elle retire son accord. Le document reste au dossier : savoir qu’il a existé compte autant que savoir qu’il ne vaut plus."
                        onClick={() => patch({ accordImage: { ...a, retireLe: todayISO() } })}
                      >
                        Elle retire son accord
                      </button>
                    )}
                  </div>
                  <div className="trc-sub" style={{ marginTop: 8, lineHeight: 1.5 }}>
                    {ditLAccord(a, todayISO(), mineure)}
                  </div>
                  {/* CE QUE LES DEUX DATES D'AVANT VALENT ENCORE : elles sont
                      lues, pour ne pas redemander à qui a déjà dit oui, mais
                      la fiche dit franchement qu'elles ne sont pas signées. */}
                  {!a && (client.accordVitrine || client.accordSimulation) && (
                    <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5, color: 'var(--copper-700)' }}>
                      Un accord a été noté à la main, sans document ni signature. Il tient pour
                      l’instant, il ne tiendrait pas devant une contestation.
                    </div>
                  )}
                  {droitOuvert && (
                    <DroitImageModal client={client} onClose={() => setDroitOuvert(false)} />
                  )}
                </>
              );
            })()}
          </div>
          {/* LES NOUVELLES DE LA MAISON — 21 octobre 2026. Oui ou non, daté, tel
              qu'elle l'a dit : sans « oui », aucune campagne WhatsApp ne lui
              part, jamais (règle de WhatsApp, choix de Yéman). Les rappels, les
              confirmations et les reçus n'en dépendent pas.
              D'UN BOUTON (26 novembre 2026, l'audit B1) : la réponse dit son
              jour et d'où elle vient, et ne se corrige qu'ici, au jour du
              salon ; un STOP ne se lève qu'en second toucher (AccordDesNouvelles.tsx). */}
          <AccordSurLaFiche client={client} />
          {/* L'ALBUM DE LA TÊTE (3 décembre 2026, audit B13) : avant, après, et ce que son droit à l'image permet. */}
          <AlbumDeLaTete client={client} />
              </div>
            </div>
          </Section>

          <Section cle="avantages" titre="Avantages" resume={pointsOn ? `${client.loyaltyPoints ?? 0} points` : (lecturePalier.palier ?? undefined)} ouverte={ouvertes.has('avantages')} onBascule={bascule}>
            <div className="trv-lafiche-pile">
              <div className="trc-profil">
        {/* ══ SA COURONNE, OÙ ELLE EN EST — 16 septembre 2026 ══════════════
            Elle monte, elle ne redescend jamais ; rien ne se dit avant son
            premier rituel honoré. */}
        <div className="trc-palier">
          <span className="trc-palier__mot">
            {lecturePalier.palier ?? 'Pas encore de palier'}
            {lecturePalier.palier && (
              <span className={`mnd-palier mnd-palier--${RANG_DU_PALIER[lecturePalier.palier]}`}>{lecturePalier.palier}</span>
            )}
          </span>
          {lecturePalier.palier ? (
            <>
              <span className="trc-palier__l">Ce qui l’y a menée</span>
              <span className="trc-palier__v">
                {lecturePalier.motif}{lecturePalier.depuis ? `, le ${frJourAn(lecturePalier.depuis)}` : ''} · {lecturePalier.resume}
              </span>
              <span className="trc-palier__l">Ce que cela dit</span>
              <span className="trc-palier__v">{PALIER_DIT[lecturePalier.palier].couronne}</span>
            </>
          ) : (
            <>
              <span className="trc-palier__l">Pourquoi</span>
              <span className="trc-palier__v">La Maison ne dit rien de ce qu’elle n’a pas vu : son premier rituel honoré la posera en Fondation.</span>
            </>
          )}
          <span className="trc-palier__l">Le pas suivant</span>
          <span className="trc-palier__v">
            {pasSuivantDeLaTete
              ? <><b>{nomDuSoinDit(pasSuivantDeLaTete)}</b> · {pasSuivantDeLaTete.palier}</>
              : lecturePalier.palier === 'Souveraineté'
                ? 'Elle a vécu tous les actes de Souveraineté du catalogue.'
                : 'Aucune prestation du palier suivant qu’elle n’ait déjà vécue.'}
          </span>
        </div>
              </div>
        {/* ══ ①bis SA FORMULE — 20 octobre 2026 : la carte Abonnement, sous ce
            qui presse. Elle ne paraît que pour une tête qui a ou a eu une formule. */}
        {aDesFormules && <CarteAbonnement client={client} appts={appts} invoices={invoices} />}
        {/* ══ ①ter LE CLUB DES PETITES COURONNES — 21 octobre 2026 : le
            collier de cauris d'un enfant (MND Kids). Rien pour un adulte. */}
        <CarteDuClub client={client} appts={appts} />
          {/* SES PRIX FERMES — un montant convenu avec elle, geste par geste.
              Le Juste Prix est un COEFFICIENT : il multiplie ce que rend le
              barème, donc il ne sait pas dire « elle paie 20 000 F, quoi
              qu'annonce le catalogue », et il s'applique à TOUTES ses
              prestations à la fois. Ici le montant est ferme : il passe avant
              le calibre, le tarif au lock, le plancher et le coefficient. */}
          <div>
            <span
              className="trc-microlabel"
              title="Ni son nombre de locks ni une révision du catalogue ne le déplaceront, au fauteuil comme sur Ma Couronne, c’est ce montant qui sort."
            >
              Ses prix fermes
            </span>
            <div className="trc-sub" style={{ marginTop: 4, marginBottom: 8, lineHeight: 1.5 }}>
              Un montant convenu avec elle, geste par geste, rien ne le déplace.
            </div>

            {Object.entries(client.prixFixes ?? {}).map(([sid, montant]) => {
              const sv = tousServices.find((x) => x.id === sid);
              const enEdition = fixEdit?.sid === sid;
              const editNum = enEdition ? (parseInt(fixEdit.montant.replace(/[^0-9]/g, ''), 10) || 0) : 0;
              return (
                /* Pas de `trf-tally` ici : la classe vit dans finances.css, que
                   les écrans Clientes ne chargent pas — la ligne s'affichait
                   sans espacement, nom et prix collés. Le style se porte
                   lui-même, comme les pastilles de la modale RDV. */
                <div
                  key={sid}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                    padding: '9px 0', borderTop: '1px solid var(--hairline)', flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, color: 'var(--ink-soft)', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {/* Une prestation disparue du catalogue garde son accord : on
                        le dit plutôt que d'afficher une ligne muette. */}
                    {sv ? nomDuSoinDit(sv) : 'Prestation retirée du catalogue'}
                    {(() => {
                      const accord = accordDeLaCliente(memoireDesPrix, client.id, sid);
                      return accord && accord.prixXof === montant
                        ? <small style={{ fontSize: 11.5, color: 'var(--ink-soft)', fontStyle: 'italic' }}>{decisionDite(accord)}</small>
                        : null;
                    })()}
                  </span>
                  {enEdition ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Input
                        inputMode="numeric"
                        value={fixEdit.montant}
                        onChange={(e) => setFixEdit({ sid, montant: e.target.value })}
                        style={{ width: 120, textAlign: 'right' }}
                        aria-label={`Prix ferme, ${sv?.name ?? sid}`}
                      />
                      <Button
                        variant="indigo"
                        size="sm"
                        disabled={editNum <= 0}
                        onClick={() => {
                          if (editNum <= 0) return;
                          patch({ prixFixes: { ...(client.prixFixes ?? {}), [sid]: editNum } });
                          setFixEdit(null);
                        }}
                      >
                        Enregistrer
                      </Button>
                      <button className="trc-c360-linkbtn trc-c360-linkbtn--muted" onClick={() => setFixEdit(null)}>
                        Annuler
                      </button>
                    </span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 13.5, fontWeight: 500, color: 'var(--color-indigo)' }}>
                        {fmtMoney(montant, currency)}
                      </span>
                      <button
                        className="trc-c360-linkbtn"
                        onClick={() => setFixEdit({ sid, montant: String(montant) })}
                      >
                        Modifier
                      </button>
                      <button
                        className="trc-c360-linkbtn trc-c360-linkbtn--muted"
                        onClick={() => {
                          const reste = { ...(client.prixFixes ?? {}) };
                          delete reste[sid];
                          patch({ prixFixes: Object.keys(reste).length ? reste : undefined });
                        }}
                      >
                        Retirer
                      </button>
                    </span>
                  )}
                </div>
              );
            })}

            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 10 }}>
              <Select value={fixSvc} onChange={(e) => setFixSvc(e.target.value)} style={{ flex: 1, minWidth: 200 }}>
                <option value="">— choisir une prestation —</option>
                {tousServices
                  .filter((sv) => !(client.prixFixes ?? {})[sv.id])
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
                  .map((sv) => <option key={sv.id} value={sv.id}>{nomDuSoinDit(sv)}</option>)}
              </Select>
              <Input
                inputMode="numeric"
                value={fixMontant}
                onChange={(e) => setFixMontant(e.target.value)}
                placeholder={`Prix (${currency})`}
                style={{ width: 140, textAlign: 'right' }}
              />
              <Button
                variant="indigo"
                size="sm"
                disabled={!fixSvc || !(parseInt(fixMontant.replace(/[^0-9]/g, ''), 10) > 0)}
                onClick={() => {
                  const n = parseInt(fixMontant.replace(/[^0-9]/g, ''), 10) || 0;
                  if (!fixSvc || n <= 0) return;
                  patch({ prixFixes: { ...(client.prixFixes ?? {}), [fixSvc]: n } });
                  setFixSvc('');
                  setFixMontant('');
                }}
              >
                Poser le prix
              </Button>
            </div>
          </div>
            {/* ══ SA CARTE DE MARRAINE — 28 septembre 2026 ══════════════ */}
            <CarteDeMarrainePanneau client={client} />
              <div className="trc-docs-onglet">
        <section className="trc-docs">
          <header className="trc-docs__tete">
            <h3 className="trc-docs__titre">Points cercle</h3>
            <span className="trc-docs__resume">{client.loyaltyPoints ?? 0} pts</span>
          </header>
          {myPoints.length > 0 ? (
            <div className="trc-lignes-doc">
              <div className="trc-lignes-doc__legende trc-ligne-pts" aria-hidden="true">
                <span>Date</span><span>Derniers mouvements</span><span className="num">Points</span>
              </div>
              {myPoints.map((e) => (
                <div className="trc-ligne-pts" key={e.id}>
                  <span className="trc-ligne-doc__date">{frJourAn(e.at.slice(0, 10))}</span>
                  <span className="trc-ligne-doc__quoi">{e.label}</span>
                  <span className={`trc-ligne-pts__pts${e.pts < 0 ? ' est-moins' : ''}`}>{e.pts > 0 ? `+${e.pts}` : e.pts} pts</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="trc-docs__vide">Aucun mouvement de points.</div>
          )}
        </section>
              </div>
            </div>
          </Section>

          <Section cle="foyer" titre="Foyer" resume={clientFamily ? `${membresDuCompte.length + 1} membres` : 'personne'} ouverte={ouvertes.has('foyer')} onBascule={bascule}>
            <div className="trv-lafiche-pile">
              {/* LA FICHE D'UN ENFANT RENVOIE VERS LE PARENT QUI RÈGLE (maquette). */}
              {clientFamily && !estLePayeur && clientFamily.payerClientId && clientFamily.payerClientId !== client.id && (
                <button type="button" className="trv-lafiche-payeur" onClick={() => onOpen(clientFamily.payerClientId!)}>
                  <span>{nomTete(clientFamily.payerClientId)} règle pour elle</span>
                  <span className="trv-lafiche-payeur__va">Ouvrir sa fiche →</span>
                </button>
              )}
              {/* LE COMPTE MA COURONNE DÉMÉNAGE VERS LE PARENT (8 décembre 2026).
                  Le compte s'était rattaché à la fiche de l'enfant, qui portait
                  l'adresse de la maman : Ma Couronne saluait l'enfant et la
                  maman ne voyait pas ses filles (la base n'ouvre les mineures
                  qu'au parent payeur). Ici, la direction passe le compte à la
                  payeuse ; l'adresse suit si elle n'en a pas. Rien d'autre ne
                  bouge. */}
              {clientFamily && clientFamily.payerClientId && demenagementsProposes(
                client, tetesBranche.find((c) => c.id === clientFamily.payerClientId), membresDuCompte,
              ).map((d) => (
                <div key={d.de.id} style={{ border: '1px solid var(--copper-300)', background: 'var(--copper-50)', borderRadius: 3, padding: '10px 13px', marginBottom: 10 }}>
                  <div className="trc-sub" style={{ lineHeight: 1.5 }}>
                    {d.de.id === client.id
                      ? <>Cette fiche porte le <b style={{ fontWeight: 600 }}>compte Ma Couronne</b> : c’est elle que Ma Couronne salue, et c’est {nomTete(d.vers.id)} qui règle. Un enfant n’a pas de compte : le compte va au parent payeur, qui voit alors ses mineures et réserve pour elles.</>
                      : <><b style={{ fontWeight: 600 }}>{d.de.name}</b> porte le compte Ma Couronne du foyer, et c’est cette fiche qui règle. Le compte lui revient : Ma Couronne la saluera, et elle verra ses mineures.</>}
                    {d.refus ? <> <span style={{ color: 'var(--ink-soft)' }}>{d.refus}</span></> : null}
                  </div>
                  {!d.refus && estDirection && (
                    <button
                      type="button"
                      className="trv-minibtn"
                      style={{ marginTop: 8 }}
                      onClick={async () => {
                        const ok = await demande({
                          quoi: 'Le compte Ma Couronne change de fiche',
                          titre: `Donner le compte Ma Couronne de « ${d.de.name ?? 'cette fiche'} » à « ${d.vers.name ?? 'la payeuse'} » ?`,
                          dit: `À sa prochaine connexion, Ma Couronne saluera ${prenomDUsage(d.vers) || d.vers.name || 'la payeuse'} et lui montrera les mineures de son foyer. Les rendez-vous de chaque fiche restent où ils sont.${(d.vers.email ?? '').trim() ? '' : ' Son adresse e-mail suit le compte.'}`,
                          scelle: 'La fiche de départ ne porte plus de compte.',
                          accepter: 'Donner le compte',
                          refuser: 'Laisser ainsi',
                        });
                        if (!ok) return;
                        clientsStore.set((prev) => demenageLeCompte(prev, d.de.id, d.vers.id));
                        toast(`Le compte Ma Couronne est à ${d.vers.name ?? 'la payeuse'}.`);
                      }}
                    >
                      Donner le compte à {nomTete(d.vers.id)}
                    </button>
                  )}
                  {!d.refus && !estDirection && (
                    <div className="trc-sub" style={{ marginTop: 6, color: 'var(--ink-soft)' }}>Geste réservé à la direction.</div>
                  )}
                </div>
              ))}
            {/* LES TÊTES QU'ELLE PORTE. Elles n'apparaissent que si elle est le
                PARENT PAYEUR du compte : un membre de la famille qui ne règle
                pas ne porte personne. Et un enfant en sort le jour de ses
                dix-huit ans — ses données lui appartiennent alors. */}
            {/* LE RATTACHEMENT SE FAIT AILLEURS, ET ON LE DIT. Les enfants
                s'accrochent au compte famille, dans Finances › Comptes & Avoirs.
                Rien ne l'indiquait ici — or c'est ici qu'on les cherche. Le lien
                ouvre directement le bon compte, ou en prépare un neuf avec elle
                comme parent payeur. */}
            {/* LE COMPTE FAMILLE NE PARAÎT QUE S'IL EXISTE. Il s'affichait sur
                TOUTES les fiches, avec sa phrase « elle n'est rattachée à aucun
                compte » et son bouton d'ouverture : cent soixante-dix-huit
                fiches portaient donc un bloc qui ne concernait presque personne,
                et proposaient un compte à des clientes qui n'ont pas de foyer à
                tenir. Le rattachement se fait là où il se décide — Finances ›
                Comptes & Avoirs — et se LIT ici quand il existe. */}
            {/* ELLE RÈGLE POUR LES SIENS, ELLE NE SE COIFFE PAS (8 décembre 2026).
                « La maman ne se coiffe pas au salon, juste la maman payeuse »
                (Yéman). Dit ici, sur la fiche de la payeuse : elle sort du
                barème famille (un parent et deux enfants font −10 %), des
                rendez-vous « ensemble » et du compte des têtes de Ma Couronne.
                Un clic la remet au fauteuil. */}
            {clientFamily && estLePayeur && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
                <button
                  type="button"
                  className={`tre-chip ${client.payeuseSeulement ? 'is-on' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => patch({ payeuseSeulement: client.payeuseSeulement ? undefined : true })}
                >
                  Elle règle pour les siens, elle ne se coiffe pas à la Maison
                </button>
                <span className="trc-sub">
                  {client.payeuseSeulement
                    ? 'Elle ne compte pas comme une tête du foyer : ni au barème famille, ni aux rendez-vous « ensemble ».'
                    : 'Dites-le si elle ne s’assoit jamais au fauteuil : le barème famille et les rendez-vous « ensemble » ne la compteront plus.'}
                </span>
              </div>
            )}
            {clientFamily && (
            <div style={{ marginTop: 14 }}>
              <span className="trc-microlabel">
                {clientFamily.name}
                {membresDuCompte.length ? ` · ${membresDuCompte.length + 1} membres` : ''}
              </span>

              <div style={{ border: '1px solid var(--hairline)', borderLeft: '3px solid var(--color-indigo)', borderRadius: 3, background: 'var(--surface-card)' }}>
                  {/* CE QUE FINANCES EN SAIT, dit ici : qui règle, et ce qui
                      reste d'avance sur le compte. */}
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, padding: '10px 13px', borderBottom: '1px solid var(--hairline)' }}>
                    <span className="trc-sub">
                      Parent payeur · <b style={{ fontWeight: 600, color: 'var(--copper-700)' }}>
                        {estLePayeur ? 'elle-même' : (nomTete(clientFamily.payerClientId) || 'à désigner')}
                      </b>
                    </span>
                    <span className="trc-sub" style={{ flex: 'none' }}>
                      Avoir · <b style={{ fontWeight: 600, color: avoirDuCompte > 0 ? 'var(--copper-700)' : 'var(--ink-soft)' }}>{fmtMoney(avoirDuCompte, currency)}</b>
                    </span>
                  </div>

                  {/* L'AVANTAGE DU COMPTE — la remise famille se lit ici même,
                      pas seulement dans Finances › Comptes : c'est sur cette
                      fiche qu'on prend le rendez-vous qui la portera. */}
                  <div className="trc-sub" style={{ padding: '10px 13px', borderBottom: '1px solid var(--hairline)', lineHeight: 1.5 }}>
                    {/* UNE SEULE REMISE (4 novembre 2026) : aux prix convenus, ou
                        abonnée, la tête ne prend pas la remise de son compte. */}
                    {remiseFamillePct(clientFamily, tetesBranche, todayISO()) > 0 && (aUnPrixConvenu(client) || !!contratPourLaDate(subs, client.id, todayISO(), plans)) ? (
                      <>Remise famille · <b style={{ fontWeight: 600 }}>aucune pour elle</b> : {aUnPrixConvenu(client) ? 'ses prix convenus s’appliquent' : 'sa formule court'} (une seule remise). Les autres têtes du compte gardent −{remiseFamillePct(clientFamily, tetesBranche, todayISO())}%.</>
                    ) : remiseFamillePct(clientFamily, tetesBranche, todayISO()) > 0 ? (
                      <>Remise famille · <b style={{ fontWeight: 600, color: 'var(--copper-700)' }}>−{remiseFamillePct(clientFamily, tetesBranche, todayISO())}%</b>
                        {clientFamily.remisePct === undefined ? ' (barème du foyer)' : ' (personnalisée)'}, posée d'office sur les rendez-vous des membres, hors forfaits.</>
                    ) : (
                      <>Remise famille · <b style={{ fontWeight: 600 }}>aucune</b>, ce compte n'en porte pas (réglable dans Finances › Comptes).</>
                    )}
                  </div>

                  {membresDuCompte.length === 0 && (
                    <div className="trc-sub" style={{ padding: '10px 13px' }}>
                      Elle est seule sur ce compte pour l’instant.
                    </div>
                  )}

                  {/* CHAQUE MEMBRE S'OUVRE. Un compte qu'on ne peut pas parcourir
                      oblige à refermer la fiche et à chercher le nom à la main. */}
                  {membresDuCompte.map((m) => {
                    const a = ageDe(m.birthday, todayISO());
                    const mineur = estMineur(m, todayISO());
                    return (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => onOpen(m.id)}
                        title={`Ouvrir la fiche de ${m.name}`}
                        style={{
                          width: '100%', textAlign: 'left', background: 'none', border: 'none',
                          borderBottom: '1px solid var(--hairline)', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          gap: 10, padding: '9px 13px', font: 'inherit',
                        }}
                      >
                        <span style={{ minWidth: 0 }}>
                          <span style={{ fontSize: 13, color: 'var(--color-indigo)', display: 'block' }}>{m.name}</span>
                          <span className="trc-sub">
                            {/* L'ÂGE SE LIT, IL NE SE SAISIT PAS DEUX FOIS : il
                                vient de la naissance déjà portée par la fiche. */}
                            {a !== undefined
                              ? `${a} an${a > 1 ? 's' : ''}${naissanceEnClair(m.birthday) ? ` · ${naissanceEnClair(m.birthday)}` : ''}`
                              : 'naissance à renseigner'}
                            {m.lockCount ? ` · ${m.lockCount} locks` : ''}
                          </span>
                        </span>
                        <span className="trc-src" style={{ flex: 'none' }}>
                          {m.id === clientFamily.payerClientId ? (m.payeuseSeulement ? 'Règle pour tous · ne se coiffe pas' : 'Règle pour tous') : mineur ? 'Mineur' : 'Membre'}
                        </span>
                      </button>
                    );
                  })}
                </div>

              {/* POSER UN ENFANT EN UN GESTE (écran 3) — le compte existe déjà,
                  c'est le geste qui manquait. L'enfant hérite de la ville, du
                  persona et du coefficient du parent payeur, comme au serveur. */}
              <AjoutEnfantAuCompte
                famille={clientFamily}
                parent={tetesBranche.find((c) => c.id === clientFamily.payerClientId) ?? client}
                tetes={tetesBranche}
              />

              {portees.length > 0 && (
                <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5 }}>
                  Elle les retrouve dans Ma Couronne et réserve pour eux. Un seul règlement, un seul
                  avoir, et un seul compteur du Cercle pour tout le foyer.
                </div>
              )}
              {/* LA MINORITÉ NE SE PRÉSUME PAS. Sans date de naissance, la base
                  refuse au parent l'accès à son espace — et on ne le voit nulle
                  part si on ne le dit pas ici. */}
              {clientFamily && estLePayeur && membresDuCompte.some((m) => !m.birthday) && (
                <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5, color: 'var(--copper-700)' }}>
                  {membresDuCompte.filter((m) => !m.birthday).length} membre(s) sans date de naissance,
                  elle ne les verra pas dans Ma Couronne tant qu’elle manque.
                </div>
              )}

              <button
                type="button"
                className="trc-c360-linkbtn"
                style={{ marginTop: 8 }}
                onClick={() => navigate(`/comptes?famille=${clientFamily.id}`)}
              >
                Modifier le compte · rattacher →
              </button>
            </div>
            )}
            {/* ══ LES RENDEZ-VOUS DU FOYER — 7 septembre 2026 ═══════════
                « Je dois avoir le résumé des rendez-vous de la famille ou du
                foyer sur le compte parent » (Yéman). La payeuse ne voyait que
                les siens : pour savoir quand ses enfants passaient, il fallait
                ouvrir chaque fiche. C'est elle qui règle et qui amène.

                CHAQUE LIGNE OUVRE LA FICHE DU MEMBRE, pas le rendez-vous : on
                modifie un rendez-vous depuis la tête qu'il concerne, jamais
                depuis une autre. */}
            {estLePayeur && clientFamily && (
              <div>
                <span className="trc-microlabel">
                  Rendez-vous à venir du foyer · {rdvDuFoyer.length}
                </span>
                {rdvDuFoyer.length === 0 ? (
                  <div className="trc-sub" style={{ fontSize: 12.5, padding: '6px 0 2px' }}>
                    Aucun rendez-vous à venir pour les {membresDuCompte.length} autre{membresDuCompte.length > 1 ? 's' : ''} membre{membresDuCompte.length > 1 ? 's' : ''} du foyer.
                  </div>
                ) : (
                  <div className="trc-upcoming">
                    {rdvDuFoyer.map((a) => (
                      <button
                        key={a.id} type="button" className="trc-upcoming__row"
                        onClick={() => onOpen(a.clientId)}
                        title={`Ouvrir la fiche de ${nomDe(a.clientId)}`}
                      >
                        <span className="trc-upcoming__date">{frShortAn(a.date)} · {a.time}</span>
                        <span className="trc-upcoming__svc" title={apptLabelDit(a, byId)}>
                          <b style={{ fontWeight: 500, color: 'var(--color-indigo)' }}>{nomDe(a.clientId)}</b>
                          {' · '}{apptLabelDit(a, byId)}{a.master ? ` · ${a.master}` : ''}
                        </span>
                        <StatusPill status={a.status} rdv={a} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
              {!clientFamily && (
                <span className="trv-lafiche-petit">Personne n’est rattaché à son compte. Le rattachement se fait dans Finances › Comptes &amp; Avoirs.</span>
              )}
            </div>
          </Section>

          <Section cle="compte" titre="Compte" resume={due > 0 ? (prixVisibles ? `${fmtMoney(due, currency)} à régler` : 'à régler') : 'rien à recouvrer'} ouverte={ouvertes.has('compte')} onBascule={bascule}>
            <div className="trv-lafiche-pile">
            <div>
              <span className="trc-microlabel">Ce qu’elle représente</span>
              <div className="trc-finrow">
                <div className="trc-ministat"><b>{fmtMoney(spend, currency)}</b><span>Total dépensé</span></div>
                <div className="trc-ministat"><b>{basket > 0 ? fmtMoney(basket, currency) : '—'}</b><span>Panier moyen</span></div>
                <div className="trc-ministat"><b>{honored.length}</b><span>Séances</span></div>
                {/* Les points ne paraissent que si le programme est ALLUMÉ : un zéro
                    d'un programme éteint se lit comme une panne — l'absence est une
                    décision, pas un oubli. */}
                {pointsOn && <div className="trc-ministat"><b>{client.loyaltyPoints ?? 0}</b><span>Points cercle</span></div>}
              </div>
              {/* LES DEUX CÔTÉS DU GESTE. Sans ces lignes, la fiche d'Ahmed montre
                  une séance sans dépense — on la croit impayée — et celle de Rhanda
                  une dépense sans séance — on la croit fausse. */}
              {(offertsAElle.length > 0 || offertsParElle.length > 0) && (
                <div className="trc-finrow" style={{ display: 'block' }}>
                  {offertsAElle.length > 0 && (
                    <div className="trc-sub" style={{ lineHeight: 1.55 }}>
                      {offertsAElle.length === 1 ? 'Un rituel lui a été offert' : `${offertsAElle.length} rituels lui ont été offerts`} :{' '}
                      {offertsAElle.map((a) => `${nomTete(a.offertPar)} · ${frShortAn(a.date)}`).join(' · ')}.
                      Ces montants comptent dans la dépense de qui les a réglés, pas dans la sienne.
                    </div>
                  )}
                  {offertsParElle.length > 0 && (
                    <div className="trc-sub" style={{ lineHeight: 1.55, marginTop: offertsAElle.length > 0 ? 6 : 0 }}>
                      Elle a offert {offertsParElle.length === 1 ? 'une séance' : `${offertsParElle.length} séances`} :{' '}
                      {offertsParElle.map((a) => `${nomTete(a.clientId)} · ${frShortAn(a.date)}`).join(' · ')}.
                      Compté dans sa dépense et ses points.
                    </div>
                  )}
                </div>
              )}
              {/* LE COMPTE S'OUVRE D'ICI. La carte annonçait un compte et un avoir
                  sans y mener : pour verser un avoir, changer le payeur ou rattacher
                  une tête, il fallait deviner que tout cela vit dans Finances. */}
              {(clientFamily || avoirBal > 0) && (
                <button
                  type="button"
                  title={clientFamily ? `Ouvrir ${clientFamily.name} dans Comptes & Avoirs` : 'Ouvrir Comptes & Avoirs'}
                  /* SON COMPTE, PAS L'ANNUAIRE. Sans foyer, le lien menait à la
                     liste entière : « Avoir de la cliente → » annonçait un
                     compte et ouvrait cent noms. */
                  onClick={() => navigate(clientFamily ? `/comptes?famille=${clientFamily.id}` : `/comptes?cliente=${client.id}`)}
                  className="trc-compte-lien"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10, width: '100%', textAlign: 'left', font: 'inherit', cursor: 'pointer', border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '10px 13px' }}
                >
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 12.5, color: 'var(--color-indigo)' }}>
                      {clientFamily ? `Compte ${clientFamily.name}` : 'Avoir de la cliente'}
                      <span aria-hidden style={{ color: 'var(--copper-700)', marginLeft: 6 }}>→</span>
                    </span>
                    <span className="trc-sub" style={{ fontSize: 11 }}>
                      {clientFamily ? `Réglé par ${clientPayerName}` : 'crédit prépayé'} · avoir disponible
                      {clientFamily && membresDuCompte.length > 0 && ` · ${membresDuCompte.length + 1} membres`}
                      {estLePayeur && rdvDuFoyer.length > 0 && ` · ${rdvDuFoyer.length} rendez-vous à venir dans le foyer`}
                    </span>
                  </span>
                  <span style={{ fontFamily: 'var(--font-serif)', fontSize: 20, color: avoirBal > 0 ? 'var(--copper-700)' : 'var(--ink-soft)', flex: 'none' }}>{fmtMoney(avoirBal, currency)}</span>
                </button>
              )}
            </div>
              <PanneauCompte client={client} byId={byId} onEncaisser={encaisse} onEncaisserLaPiece={encaisseLaPiece} />
            </div>
          </Section>

          <Section cle="documents" titre="Documents" resume={documents.length > 0 ? `${documents.length} pièce${documents.length > 1 ? 's' : ''}` : undefined} ouverte={ouvertes.has('documents')} onBascule={bascule}>
            <div className="trc-docs-onglet">
        {/* Les fiches de soin en PDF, en tête (11 novembre 2026, « ranger les fiches de M. G. »). */}
        <FichesDeSoin clientId={client.id} />
        {/* ══ TROIS RUBRIQUES, CHACUNE SON TITRE ET SON TOTAL — 26 octobre 2026 ══
            « J'ai besoin de mieux voir chaque rubrique et que tout soit mieux
            écrit » (Yéman, sur cet onglet). Factures & devis, Factures du
            compte, Points cercle : un titre lisible, le résumé chiffré à
            droite, un filet entre deux. Les années se replient : la ligne de
            l'année EST la ligne du tableau (factures, total, réglé, reste), et
            elle s'ouvre sur ses pièces, une seule à la fois, la plus récente
            ouverte d'emblée. La légende des colonnes est dite une fois. */}
        {(() => {
          /* ANNÉE PAR ANNÉE (« un détail précis sur son total de chaque année,
             bien distinct ») : un devis n'entre dans aucun total
             (documents-par-annee-pur.ts). */
          const annees = piecesParAnnee(documents, invoiceTotal, invoiceRegleXof);
          const tout = toutesLesAnnees(annees);
          const m = (x: number) => fmtMoney(x, currency);
          const nFactures = (k: number, d: number) => `${k} facture${k > 1 ? 's' : ''}${d > 0 ? ` + ${d} devis` : ''}`;
          const ouverte = anneeOuverte?.de === client.id ? anneeOuverte.annee : annees[0]?.annee;
          const bascule = (annee: string) => setAnneeOuverte({ de: client.id, annee: ouverte === annee ? '' : annee });
          return (
            <section className="trc-docs">
              <header className="trc-docs__tete">
                <h3 className="trc-docs__titre">Factures & devis</h3>
                {documents.length > 0 && (
                  <span className="trc-docs__resume">
                    {nFactures(tout.factures, tout.devis)} · {m(tout.totalXof)}
                    {tout.factures > 0 && (tout.resteXof > 0
                      ? <> · <b className="est-du">reste {m(tout.resteXof)}</b></>
                      : ' · tout est réglé')}
                  </span>
                )}
              </header>
              {documents.length === 0 && (
                <div className="trc-docs__vide">Aucun document : ses factures et devis apparaîtront ici.</div>
              )}
              {estDirection && documents.some((o) => o.kind !== 'devis') && (remplaceOuvertPour === client.id
                ? <RemplacerUnePrestation clientId={client.id} documents={documents} onFerme={() => setRemplaceOuvertPour(null)} />
                : (
                  <div className="trc-docs__outils">
                    <button type="button" className="trc-remplace__lien" onClick={() => setRemplaceOuvertPour(client.id)}>
                      Remplacer une prestation sur ses factures…
                    </button>
                  </div>
                ))}
              {documents.length > 0 && (
                <div className="trc-annees-cadre">
                  <table className="trc-annees">
                    <thead>
                      <tr><th>Année</th><th className="num">Pièces</th><th className="num">Total</th><th className="num">Réglé</th><th className="num">Reste</th></tr>
                    </thead>
                    <tbody>
                      {annees.map((a) => {
                        const ouvert = ouverte === a.annee;
                        return (
                          <Fragment key={a.annee}>
                            <tr className={`trc-annees__an${ouvert ? ' est-ouvert' : ''}`} onClick={() => bascule(a.annee)}>
                              <td>
                                <button type="button" className="trc-annees__bascule" aria-expanded={ouvert} onClick={(e) => { e.stopPropagation(); bascule(a.annee); }}>
                                  <span className="trc-chevron" aria-hidden="true" />{a.annee}
                                </button>
                              </td>
                              <td className="num">{nFactures(a.factures, a.devis)}</td>
                              <td className="num">{m(a.totalXof)}</td>
                              <td className="num">{m(a.regleXof)}</td>
                              <td className={`num${a.resteXof > 0 ? ' est-du' : ' est-nul'}`}>{m(a.resteXof)}</td>
                            </tr>
                            {ouvert && (
                              <tr className="trc-annees__detail">
                                <td colSpan={5}>{piecesEnLignes(a.pieces, { avecPour: true })}</td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                    {annees.length > 1 && (
                      <tfoot>
                        <tr className="est-total">
                          <td>Toutes</td><td className="num">{nFactures(tout.factures, tout.devis)}</td>
                          <td className="num">{m(tout.totalXof)}</td><td className="num">{m(tout.regleXof)}</td>
                          <td className={`num${tout.resteXof > 0 ? ' est-du' : ''}`}>{m(tout.resteXof)}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </section>
          );
        })()}
        {/* LES PIÈCES DU RESTE DU COMPTE. Chaque facture reste au nom de celle
            qu'elle concerne — c'est juste — mais elle est réglée par le parent,
            et c'est lui qui vient la réclamer. Elle ne figurait nulle part chez
            lui. Elles s'ouvrent d'ici comme les siennes. */}
        {documentsDuCompte.length > 0 && (
          <section className="trc-docs">
            <header className="trc-docs__tete">
              <h3 className="trc-docs__titre">{estLePayeur ? 'Factures du compte' : 'Réglées par le compte'}</h3>
              <span className="trc-docs__resume">
                {documentsDuCompte.length} pièce{documentsDuCompte.length > 1 ? 's' : ''} · {fmtMoney(documentsDuCompte.filter((o) => o.kind !== 'devis').reduce((n, o) => n + invoiceTotal(o), 0), currency)}
              </span>
            </header>
            <div className="trc-docs__note">
              {estLePayeur
                ? 'Au nom des autres membres, réglées par elle.'
                : `Ses rituels, au nom de ${nomTete(clientFamily?.payerClientId)}, qui règle le compte.`}
            </div>
            {piecesEnLignes(documentsDuCompte, { avecPour: estLePayeur, avecQui: true })}
          </section>
        )}
            </div>
          </Section>
        </div>
      </div>

        {bilanOpen && (
          <BilanModal client={client} honored={honored} byId={byId} branchId={client.branchId} onClose={() => setBilanOpen(false)} />
        )}
        {registreOuvert && <RegistreDesBilans client={client} onClose={() => setRegistreOuvert(false)} />}
        {demanderOuvert && (
          <DemanderModal
            piece={{ kind: 'cliente', id: client.id, label: client.name }}
            sousTitre={`La fiche de ${client.name}`}
            onClose={() => setDemanderOuvert(false)}
          />
        )}
      {bookOpen && <RdvModal onClose={() => setBookOpen(false)} initial={{ clientId: client.id }} title={`Rendez-vous · ${client.name.split(' ')[0]}.`} />}
      {suggerer && <FenetreDeLaSuggestion clientId={client.id} onClose={() => setSuggerer(false)} />}
      {liensOuverts && (
        <LiensAEnvoyer
          appel={appelDuLien === 'Madame, Monsieur' ? '' : appelDuLien}
          numero={client.phone ?? ''}
          choisi={ficheDEnfant ? 'enfant' : 'tout'}
          surFermer={() => setLiensOuverts(false)}
        />
      )}
      {routineOuverte && (
        <LaRoutineDeSoins
          appel={appelDuLien === 'Madame, Monsieur' ? '' : appelDuLien}
          numero={client.phone ?? ''}
          surFermer={() => setRoutineOuverte(false)}
        />
      )}
      {adjust && <RdvModal onClose={() => setAdjust(null)} initial={adjust} title={`Rendez-vous · ${client.name.split(' ')[0]}.`} />}
      {editAppt && <RdvModal onClose={() => setEditAppt(null)} appt={editAppt} />}
      {pointDe && <FenetreDuPoint teteId={pointDe} onClose={() => setPointDe(null)} />}
      {editBlock && (
        <EditConsultModal block={editBlock} onSave={saveConsult} onDelete={deleteConsult} onClose={() => setEditIdx(null)} />
      )}
    </div>
  );
}

/* ---------- Ajout d'une cliente ---------- */
function IntakeModal({ onClose, personas }: { onClose: () => void; personas: ReturnType<typeof usePersonas>[0] }) {
  const { branch } = useBranch();
  const [segmentList] = useSegments();
  /* PRÉNOM ET NOM SÉPARÉS (13 août) — même règle que l'inscription Ma
     Couronne : la Maison lit le prénom en tête (« Bonjour, Merine. »,
     pastilles, rappels), la fiche garde un nom unique « Prénom Nom ». */
  const [prenom, setPrenom] = useState('');
  const [nomFamille, setNomFamille] = useState('');
  const nomComplet = `${prenom.trim()} ${nomFamille.trim()}`.replace(/\s+/g, ' ').trim();
  /* Madame par défaut : presque toutes les têtes de la Maison (2 octobre 2026). */
  const [civilite, setCivilite] = useState<Civilite>('madame');
  const [phone, setPhone] = useState(branch.dial + ' ');
  const [email, setEmail] = useState('');
  /* ══ LA VILLE ATTEND, ELLE NE DEVINE PAS — 6 septembre 2026 ═══════
     « Pourquoi une ville de Suru-Lere est figée ? Leave it blank for all »
     (Yéman).

     C'EST LA MÊME FAUTE QUE LA CASE DU NOM PRÉ-REMPLI, corrigée le
     2 septembre : une case remplie d'office n'est pas une commodité,
     c'est un piège. Il suffit de ne pas la changer pour inscrire à
     Suru-Lere une cliente de Calavi, et l'écran a l'air rempli
     correctement. La Maison n'a aucune raison de croire que la personne
     devant le comptoir habite son quartier. */
  const [city, setCity] = useState('');
  /* Toute nouvelle tête couronnée entre « Initiée » — la maison la nommera
     autrement quand elle la connaîtra. Le persona d'accueil est créé au besoin
     (idempotent) : ici on est au Trône, donc côté personnel, seul habilité à
     écrire les personas. */
  const [persona, setPersona] = useState('');
  useEffect(() => { setPersona(ensureInitiePersona()); }, []);
  const [birthday, setBirthday] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [segments, setSegments] = useState<string[]>([]);
  const [lockCount, setLockCount] = useState('');
  const [crownSince, setCrownSince] = useState('');
  /* QUELLE TÊTE — 19 décembre 2026 : la nouvelle fiche dit tout de suite des
     locks ou du cheveu afro, pour que le menu de réservation suive. Vide
     reste permis : la Maison ne retire rien à une tête qu'elle ne sait pas. */
  const [cheveu, setCheveu] = useState<'' | 'locks' | 'libre'>('');
  /* « Comment nous avez-vous connus ? » (2 novembre 2026, le socle de la
     Maison intelligente) : un toucher, demandé à chaque nouvelle fiche. */
  const [connuePar, setConnuePar] = useState<ConnuePar | null>(null);
  /* L'ACCORD DES NOUVELLES AU COMPTOIR (2 novembre 2026, choix de Yéman au
     sélecteur) : 1 fiche sur 308 l'avait. Sans « oui », aucune envie ni
     relance de Perle ne part par Meta ; les rappels et confirmations, si. */
  const [accordNouvelles, setAccordNouvelles] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [why, setWhy] = useState<string | null>(null);

  /* L'IA propose, la maison dispose : la suggestion remplit les champs, elle ne
     valide rien. Rien n'est écrit tant que le maître n'a pas enregistré. */
  const suggest = async () => {
    if (!nomComplet) { setError('Donnez d’abord un nom, l’IA n’a rien à lire.'); return; }
    setError(null);
    setWhy(null);
    setThinking(true);
    try {
      /* ON N'ENVOIE QUE CE QUI SERT AU CLASSEMENT. Le nom, l'e-mail, le
         telephone et l'anniversaire partaient vers l'API du prestataire
         d'intelligence artificielle — hors du territoire — alors qu'aucune
         regle du prompt ne les utilise. Le rangement en persona et en segments
         se decide sur le style, la densite et l'anciennete. */
      const s = await suggestClient(
        {
          name: '',
          city: city.trim(),
          /* Le style est retiré du système : le classement se décide sur la
             densité (locks) et l'ancienneté. */
          crownStyle: '',
          lockCount: lockCount === '' ? undefined : Number(lockCount),
          crownSince,
          country: branch.country,
        },
        personas.map((p) => ({ id: p.id, name: p.name, essence: p.essence })),
        segmentList,
      );
      if (s.personaId) setPersona(s.personaId);
      if (s.segments.length) setSegments(s.segments);
      setWhy(s.why || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Suggestion impossible.');
    } finally {
      setThinking(false);
    }
  };

  const onPhoto = async (file?: File) => {
    if (!file) return;
    try {
      setPhoto(await readImageDownscaled(file));
    } catch {
      setError('Cette image n’a pas pu être lue. Essayez une photo JPEG ou PNG.');
    }
  };

  const toggleSeg = (s: string) => setSegments((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const save = () => {
    if (!prenom.trim()) { setError('Indiquez son prénom.'); return; }
    if (!nomFamille.trim()) { setError('Indiquez son nom de famille.'); return; }
    if (!connuePar) { setError('Demandez comment la Maison a été connue : un toucher suffit, « Ne sait plus » compte aussi.'); return; }
    if (accordNouvelles === null) { setError('Demandez si la personne veut les nouvelles de la Maison sur WhatsApp : oui ou non, d’un toucher.'); return; }
    const client: Client = {
      id: uid(),
      branchId: branch.id,
      ...ficheAvecCivilite(civilite),
      name: nomComplet,
      phone: numeroTelReel(phone),
      email: email.trim() || undefined,
      /* VIDE RESTE VIDE : une ville qu'on n'a pas demandée ne s'invente pas. */
      city: city.trim(),
      persona,
      since: todayISO(),
      photo,
      segments,
      priceCoef: 1.0,
      loyaltyPoints: 0,
      birthday: birthday || undefined,
      diaspora: branch.country !== 'Bénin' && branch.country !== "Côte d’Ivoire",
      lockCount: lockCount === '' ? undefined : Math.max(0, Number(lockCount)),
      crownSince: crownSince || undefined,
      cheveu: cheveu || undefined,
      /* UNE FICHE DU COMPTOIR NAÎT « DE PASSAGE » (décision de Yéman, 11 août).
         Sans la marque, une tête créée avant sa première venue tombait dans le
         registre des VISITEURS — pensé pour les comptes auto-inscrits sur Ma
         Couronne, avec un bandeau qui le prétendait. La relation, elle, se
         PROUVE : la marque se lève d'elle-même à la 2ᵉ venue honorée
         (usePassageVivant), rien à entretenir. */
      dePassage: true,
      connuePar,
      connueParLe: todayISO(),
      nouvelles: { oui: accordNouvelles, le: momentDuSalon().jour, par: 'comptoir' },
    };
    clientsStore.set((prev) => [...prev, client]);
    onClose();
  };

  return (
    <Modal title="Nouvelle tête couronnée." onClose={onClose} width={540}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {photo ? (
            <img src={photo} alt="" className="trc-avatar" style={{ width: 64, height: 64 }} />
          ) : (
            <span className="trc-avatar" style={{ width: 64, height: 64, fontSize: 24 }}>{prenom.trim() ? prenom.trim()[0] : '＋'}</span>
          )}
          <label style={{ cursor: 'pointer', fontSize: 11, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--copper-600)', border: '1px dashed var(--copper-500)', borderRadius: 2, padding: '9px 14px' }}>
            Ajouter une photo
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void onPhoto(e.target.files?.[0])} />
          </label>
        </div>

        <Field label="Civilité">
          <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {CIVILITES.map((x) => (
              <button key={x.cle} type="button" className={`trc-chip ${civilite === x.cle ? 'is-active' : ''}`} onClick={() => setCivilite(x.cle)}>{x.dit}</button>
            ))}
          </span>
        </Field>

        <div className="tr-grid tr-grid--2">
          <Field label="Prénom">
            <Input value={prenom} onChange={(e) => setPrenom(e.target.value)} placeholder="Son prénom" autoComplete="given-name" />
          </Field>
          <Field label="Nom de famille">
            <Input value={nomFamille} onChange={(e) => setNomFamille(e.target.value)} placeholder="Son nom" autoComplete="family-name" />
          </Field>
        </div>

        <div className="tr-grid tr-grid--2">
          <Field label="Téléphone">
            <ChampTelephone value={phone} onChange={setPhone} dialDefaut={branch.dial} />
          </Field>
          <Field label="Adresse e-mail">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </Field>
          <Field label="Ville">
            <Input list={ID_DES_VILLES} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Cotonou, Abomey-Calavi, Paris…" />
            <ListeDesVilles />
          </Field>
        </div>

        <Field label={QUESTION_DU_COMPTOIR}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {CANAUX_DE_CONNAISSANCE.map((k) => (
              <button key={k} type="button" className={`trc-chip ${connuePar === k ? 'is-active' : ''}`} onClick={() => setConnuePar(k)}>{CONNUE_PAR_DIT[k]}</button>
            ))}
          </div>
        </Field>

        <Field label="Les nouvelles de la Maison sur WhatsApp ?">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className={`trc-chip ${accordNouvelles === true ? 'is-active' : ''}`} aria-pressed={accordNouvelles === true} onClick={() => setAccordNouvelles(true)}>Oui, volontiers</button>
            <button type="button" className={`trc-chip ${accordNouvelles === false ? 'is-active' : ''}`} aria-pressed={accordNouvelles === false} onClick={() => setAccordNouvelles(false)}>Non merci</button>
          </div>
          <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5 }}>Les envies, les offres et les relances. Les rappels et les confirmations partent dans tous les cas.</div>
        </Field>

        <div className="tr-grid tr-grid--2">
          <Field label="Persona de départ">
            <Select value={persona} onChange={(e) => setPersona(e.target.value)}>
              {personas.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Anniversaire">
            <DateEnClair value={birthday || undefined} onChange={(iso) => setBirthday(iso ?? '')} ariaLabel="Anniversaire" max={todayISO()} />
          </Field>
        </div>

        {/* L'IA lit ce qui est saisi et propose persona + segments. Elle remplit
            les champs, elle ne valide rien : le maître garde la main. */}
        {aiEnabled() && (
          <div
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              gap: 10, flexWrap: 'wrap', border: '1px solid var(--hairline)',
              borderRadius: 'var(--radius-md)', padding: '10px 12px', background: 'var(--copper-50)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: 'var(--copper-700)' }}>
                {why ?? 'La maison peut lire cette fiche et proposer un persona et des segments.'}
              </div>
            </div>
            <Button variant="ghost" disabled={thinking} onClick={() => void suggest()}>
              {thinking ? 'La maison réfléchit…' : 'Suggérer'}
            </Button>
          </div>
        )}

        <div>
          <span className="trc-microlabel">La couronne · partagé avec Ma Couronne</span>
          <Field label="Quelle tête ?">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['locks', 'libre'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`trc-chip ${cheveu === k ? 'is-active' : ''}`}
                  aria-pressed={cheveu === k}
                  onClick={() => setCheveu(cheveu === k ? '' : k)}
                >
                  {CHEVEU_DIT[k]}
                </button>
              ))}
            </div>
          </Field>
          {cheveu !== 'libre' && (
            <div className="tr-grid tr-grid--2" style={{ marginTop: 10 }}>
              <Field label="Nombre de locks">
                <Input type="number" min={0} value={lockCount} onChange={(e) => setLockCount(e.target.value)} placeholder="—" />
              </Field>
              <Field label="Couronne depuis">
                <DateEnClair value={crownSince || undefined} onChange={(iso) => setCrownSince(iso ?? '')} ariaLabel="Couronne depuis" max={todayISO()} />
              </Field>
            </div>
          )}
          <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5 }}>
            {cheveu === 'libre'
              ? 'Cheveu afro, sans locks : Ma Couronne et le comptoir lui montrent le Studio et le plateau, pas l’Atelier des locks.'
              : cheveu === 'locks'
                ? 'Tête à locks : toute la Maison lui est ouverte.'
                : 'Rien dit : la Maison ne retire rien. Dites-le ici, ou plus tard au moment du rendez-vous.'}
          </div>
        </div>

        <div>
          <span className="trc-microlabel">Segments</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {segmentList.map((s) => (
              <button key={s} className={`trc-chip ${segments.includes(s) ? 'is-active' : ''}`} onClick={() => toggleSeg(s)}>{s}</button>
            ))}
          </div>
        </div>

        {error && <div style={{ fontSize: 12, color: 'var(--copper-700)' }}>{error}</div>}

        <div className="trc-sub" style={{ lineHeight: 1.5 }}>
          Elle naît « de passage » : son argent et son travail comptent dès aujourd’hui, et sa
          2ᵉ venue honorée la fera tête couronnée d’elle-même.
        </div>
        <Button variant="indigo" onClick={save}>Enregistrer la cliente</Button>
      </div>
    </Modal>
  );
}
