import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Field, Input, Modal, toast } from '../../../../../ds/components';
import { ChampDeDate } from '../../../../../ds/dates';
import { useBranch } from '../../../../../shared/branches';
import { fmtMoney } from '../../../../../shared/currency';
import { useSettings } from '../../../../../shared/settings';
import { enVigueur, useReglement } from '../../../../../shared/textes';
import { useRegistreRh, nouvelleLigneRh, retoucheRh, deposeLaPiece, prendsLaPiece, lienDeLaPiece } from '../../../../../shared/rh';
import { estPartie, estReliee, type PieceDuDossier, type TexteAPreparer } from '../../../../../shared/rh-pur';
import {
  usePrets, pretsStore, soldesParEmprunteur, retenuePrevueDuMois, retenueDeLaPart, restesParPret, projectionDeLaRetenue, type Pret,
} from '../../../../../shared/foyer';
import { maisonNom, maisonRaison, maisonVille, maisonEmployeur } from '../../../../../shared/identite';
import { texteDeLAvenant } from '../../../../../shared/papiers-a-signer';
import { chargeMaSignature, signatairesDe, useSecretariat } from '../../../../../shared/secretariat';
import { nombreEnLettres } from '../../../../../shared/nombre-en-lettres';
import { identiteDuPersonnel, imageDuCoffre } from '../../../../../shared/engagements-coffre';
import {
  FILTRES_DU_FIL, compteDesPapiers, echeancierDuPret, filDeLaPaie, jourCourt, jourDePaieDuBulletin, moisEnClair, duMoisEnClair,
  papiersDe, parMois, resumeDeLaPersonne, salaireDeBaseDuMois, sousLeFiltre, moisSuivant, moisPrecedent, enIso,
  type FiltreDuFil, type LigneDuFil, type Papier,
} from '../../../../../shared/personnel-pur';
import { staffStore, type StaffMember } from '../data';
import {
  useAdvances, usePayrollRuns, usePayrollParameters, useAttendance, useLeave, parametersFor, computePay, sansChargesSociales,
  plafondDeLaRetenue, congeBalance, asArray, ATTENDANCE_LABEL,
} from '../payroll';
import { usePrimes, useRetenues, PRIME_LABEL, RETENUE_LABEL, variablesDuMois, type PrimeType, type RetenueType } from '../variables-du-mois';
import { useAugmentations, augmentationsDe, inscrisUneAugmentation } from '../augmentations';
import { useCaissesOuvertes, EcranVerrouille, CLE_PRETS } from '../../finances/tiroirs';
import LettresAuDossier from '../../finances/LettresAuDossier';
import { lettresDuPretPdf } from '../../finances/lettres-du-pret-pdf';
import { jourEnClair, duMoisEnClair as duMoisDit, moisCourtEnClair, deLaMaison, avecArticle, peutSignerALEcran } from '../../finances/lettres-du-pret';
import { useCoffreDuPersonnel } from './LesPapiers';
import SignerLaPiece from './SignerLaPiece';
import { prepareLaLettre, type ModeleRh } from './lettres';
import { aujourdhuiRh, useQuiEcrit } from './_ui';

/* ══ L'ÉQUIPE, UNE PERSONNE À LA FOIS — 9 décembre 2026 ══════════════════

   « Trop difficile à retrouver, les avances ou retenues, les prêts, les
   bonus ou augmentation de salaire » (Yéman). Cinq endroits pour une
   personne ; désormais on ouvre la personne, et tout y est, dans l'ordre du
   temps. Maquette `maquette-le-personnel-une-personne-a-la-fois.html`,
   sept choix au sélecteur.

   LA LISTE À GAUCHE porte le nom d'abord (la colonne « Membre » sortait de
   l'écran au défilement : elle lisait des lignes sans nom) et un résumé
   chiffré ; LE DOSSIER À DROITE a cinq volets : Sa paie (le pont du mois et
   le fil daté), Son prêt (reste dû, modalités, échéancier, lettres), Ses
   papiers (état et signature à l'écran), Son temps, Sa fiche.

   RIEN N'EST CALCULÉ ICI QUI NE LE SOIT DÉJÀ AILLEURS : le net du mois passe
   par `computePay` et `retenuePrevueDuMois` comme le run ; les gestes
   (+ Avance, + Prime, + Retenue, Modifier) sont ceux de Personnel.tsx, prêtés
   par ses fenêtres ; le prêt s'écrit dans Les prêts au personnel. Ce que
   l'écran AJOUTE : l'augmentation par avenant, le report d'une échéance, la
   signature de l'avenant à l'écran, la copie signée au dossier. */

export type Volet = 'paie' | 'pret' | 'papiers' | 'temps' | 'fiche';
type FiltreListe = 'toutes' | 'fauteuil' | 'pret' | 'signer' | 'parties';

export type GestesDeLaPersonne = {
  avance: (m: StaffMember) => void;
  prime: (m: StaffMember) => void;
  retenue: (m: StaffMember) => void;
  fiche: (m: StaffMember) => void;
  dossier: (m: StaffMember) => void;
  reglement: (m: StaffMember) => void;
  entretien: (m: StaffMember) => void;
  depart: (m: StaffMember) => void;
};

const initiales = (nom: string): string => nom.trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase() ?? '').join('');
const dateFr = (iso: string): string => enIso(iso).split('-').reverse().join('/');
const classeEtat = (p: Papier): string =>
  p.etat === 'signe' || p.etat === 'valide' || p.etat === 'depose' ? 'is-ok' : p.etat === 'attend' ? 'is-attend' : p.etat === 'manquant' ? 'is-non' : 'is-nul';

export default function LEquipe({ team, aDesAnciennes, voirAnciennes, setVoirAnciennes, estDirection, gestes, ouverture }: {
  team: StaffMember[];
  aDesAnciennes: boolean;
  voirAnciennes: boolean;
  setVoirAnciennes: (v: boolean) => void;
  estDirection: boolean;
  gestes: GestesDeLaPersonne;
  /** Une personne et un volet demandés d'ailleurs (la grille des papiers). */
  ouverture?: { id: string; volet: Volet; n: number } | null;
}) {
  const { branch, currency } = useBranch();
  const navigate = useNavigate();
  const { moi } = useQuiEcrit();
  const jour = aujourdhuiRh();
  const [advances] = useAdvances();
  const [primes] = usePrimes();
  const [retenues] = useRetenues();
  const [prets] = usePrets();
  const [runs] = usePayrollRuns();
  const [params] = usePayrollParameters();
  const [augmentations] = useAugmentations();
  const [pointages] = useAttendance();
  const [conges] = useLeave();
  const registre = useRegistreRh();
  const [etatReglement] = useReglement();
  const [reglages] = useSettings();
  const ouvertes = useCaissesOuvertes();
  const { identites, lettres } = useCoffreDuPersonnel(team, estDirection);
  const versionDuReglement = enVigueur(etatReglement).version;

  const [cur, setCur] = useState<string>(team[0]?.id ?? '');
  const [volet, setVolet] = useState<Volet>('paie');
  const [filtreFil, setFiltreFil] = useState<FiltreDuFil>('tout');
  const [filtreListe, setFiltreListe] = useState<FiltreListe>('toutes');
  const [recherche, setRecherche] = useState('');
  const [ouvertSurMobile, setOuvertSurMobile] = useState(false);
  const [augmenterFor, setAugmenterFor] = useState<StaffMember | null>(null);
  const [signerPiece, setSignerPiece] = useState<{ m: StaffMember; piece: PieceDuDossier; texte: TexteAPreparer } | null>(null);
  /* LA SIGNATURE DE LA DIRECTION, GARDÉE AU SECRÉTARIAT — lot 2 : lue une
     fois, posée sur chaque papier préparé, à côté du sceau. */
  const [secretariat] = useSecretariat();
  const [maSignature, setMaSignature] = useState<{ trace: string; nom: string } | null>(null);
  useEffect(() => {
    if (!estDirection || !moi) { setMaSignature(null); return; }
    let vivant = true;
    void chargeMaSignature(moi).then((u) => {
      if (!vivant) return;
      const sig = signatairesDe(secretariat).find((s) => s.userId === moi);
      setMaSignature(u ? { trace: u, nom: sig?.nom ?? 'La direction' } : null);
    });
    return () => { vivant = false; };
  }, [moi, estDirection, secretariat]);
  /* Le texte à signer : celui de la pièce ; pour un avenant d'avant le lot 2, recomposé. */
  const texteDe = (m: StaffMember, piece: PieceDuDossier): TexteAPreparer | null => {
    if (piece.texte) return piece.texte;
    if (piece.type !== 'avenant') return null;
    const a = augmentationsDe(augmentations, m.id).find((x) => x.avenantId === piece.id);
    if (!a) return null;
    return texteDeLAvenant({ maison: maisonNom(), raison: maisonRaison(), ville: maisonVille(), nom: m.name, fonction: m.role, deXof: a.deXof, aXof: a.aXof, effetLe: a.effetLe, note: a.note, signatureMaison: maSignature });
  };
  const ouvreLaSignature = (m: StaffMember, piece: PieceDuDossier) => {
    const texte = texteDe(m, piece);
    if (!texte) { toast('Ce papier n’a pas de texte à signer ici : déposez la copie signée.'); return; }
    setSignerPiece({ m, piece, texte });
  };
  /* « Préparer depuis le modèle » : la lettre du Secrétariat, remplie depuis la fiche, s'ouvre dans l'éditeur. */
  const prepareDepuisLeModele = (m: StaffMember, modele: ModeleRh) => {
    const id = prepareLaLettre({ modele, fiche: m, branchId: branch.id, moi });
    navigate('/secretariat', { state: { onglet: 'documents', ouvre: id } });
  };
  const modeleDuContrat = (m: StaffMember): ModeleRh => (m.contractType === 'prestataire' ? 'contrat-prestation' : m.contractType === 'apprentissage' ? 'contrat-apprentissage' : 'contrat-travail');
  const [aReporter, setAReporter] = useState<string | null>(null);

  useEffect(() => {
    if (!ouverture) return;
    setCur(ouverture.id); setVolet(ouverture.volet); setOuvertSurMobile(true);
  }, [ouverture]);
  useEffect(() => {
    if (team.length && !team.some((m) => m.id === cur)) setCur(team[0].id);
  }, [team, cur]);

  /* ── Ce que chaque personne porte, calculé une fois pour la liste et le dossier ── */
  const parPersonne = useMemo(() => {
    const out = new Map<string, {
      fil: LigneDuFil[]; papiers: Papier[]; restePret: number; pretsDe: Pret[]; periode: string; base: number;
      net: { base: number; prime: number; avance: number; retenues: number; pret: number; net: number; fige: boolean; prestataire: boolean };
    }>();
    const avancesL = asArray(advances);
    const runsL = asArray(runs);
    const moisCourant = jour.slice(0, 7);
    const moisDAvant = moisPrecedent(moisCourant);
    for (const m of team) {
      const pieces = registre.filter((l): l is PieceDuDossier => l.genre === 'piece' && l.staffId === m.id);
      const pretsDe = prets.filter((p) => p.branchId === branch.id && p.personneId === m.id);
      const augs = augmentationsDe(augmentations, m.id);
      const avenantSigne = (id: string | undefined) => (id ? !!pieces.find((p) => p.id === id)?.fichier : undefined);
      const fil = filDeLaPaie({
        staffId: m.id, avances: avancesL, primes: asArray(primes?.[m.id] as never), retenues: asArray(retenues?.[m.id] as never),
        prets: pretsDe, augmentations: augs, runs: runsL, avenantSigne,
        libellePrime: (t) => PRIME_LABEL[t as PrimeType] ?? t, libelleRetenue: (t) => RETENUE_LABEL[t as RetenueType] ?? t,
      });
      const aUnPret = pretsDe.some((p) => p.type === 'pret');
      const papiers = papiersDe({
        fiche: m, pieces, reglementEnVigueur: versionDuReglement, identite: identites[m.id] ?? 'inconnu',
        pret: aUnPret ? (lettres[m.id] ?? { signees: false, vierges: false }) : null, jour,
      });
      const restePret = soldesParEmprunteur(prets, branch.id).find((s) => s.personneId === m.id)?.reste ?? 0;

      /* LE BULLETIN QUI VIENT : celui du mois d'avant s'il n'est pas encore
         versé, sinon celui du mois courant. Le run, quand il existe, fait foi. */
      const runDe = (per: string) => runsL.find((r) => r.period === per && r.lines.some((l) => l.employeeId === m.id));
      const rAvant = runDe(moisDAvant);
      const lAvant = rAvant?.lines.find((l) => l.employeeId === m.id);
      const periode = rAvant && !(lAvant?.payeLe || rAvant.paidAt) ? moisDAvant : moisCourant;
      const run = runDe(periode);
      const ligne = run?.lines.find((l) => l.employeeId === m.id);
      const p = parametersFor(periode, params);
      const prestataire = m.contractType === 'prestataire';
      const base = salaireDeBaseDuMois(m.salaireXof ?? 0, augs, periode);
      let net = { base, prime: 0, avance: 0, retenues: 0, pret: 0, net: 0, fige: false, prestataire };
      if (ligne) {
        net = {
          base: ligne.gains.base, prime: ligne.gains.prime, avance: ligne.deductions.avance, retenues: ligne.deductions.autresRetenues,
          pret: ligne.deductions.retenuePret ?? 0, net: ligne.result.net, fige: true, prestataire: !!ligne.prestataire,
        };
      } else if (!prestataire) {
        const v = variablesDuMois({ staffId: m.id, period: periode, primes, retenues, tips: [] });
        const avance = avancesL.filter((a) => a && a.employeeId === m.id && a.period === periode).reduce((x, a) => x + (a.amountXof ?? 0), 0);
        const gains = { base, heuresSup: 0, prime: (m.primeXof ?? 0) + v.prime, pourboires: 0, commission: 0, indemnites: 0 };
        const prevu = retenuePrevueDuMois(prets, branch.id, { id: m.id, nom: m.name, baseXof: base }, periode);
        const pp = m.contractType === 'apprentissage' ? sansChargesSociales(p) : p;
        const plafond = prevu ? plafondDeLaRetenue(computePay(gains, { avance, autresRetenues: v.retenues }, pp).net, pp) : null;
        const retenuePret = prevu ? Math.min(prevu.prevuXof, plafond ?? prevu.prevuXof) : 0;
        net = { base, prime: gains.prime, avance, retenues: v.retenues, pret: retenuePret, net: computePay(gains, { avance, autresRetenues: v.retenues, retenuePret }, pp).net, fige: false, prestataire };
      }
      out.set(m.id, { fil, papiers, restePret, pretsDe, periode, base, net });
    }
    return out;
  }, [team, advances, primes, retenues, prets, runs, params, augmentations, registre, versionDuReglement, identites, lettres, jour, branch.id]);

  const resumeDe = (m: StaffMember) => {
    const d = parPersonne.get(m.id);
    if (!d) return [];
    const c = compteDesPapiers(d.papiers);
    return resumeDeLaPersonne({
      restePretXof: d.restePret, avanceDuMoisXof: d.net.avance, primeDuMoisXof: d.net.fige ? 0 : d.net.prime - (m.primeXof ?? 0), aSigner: c.aSigner, manquants: c.manquants,
    });
  };

  const liste = team.filter((m) => {
    const d = parPersonne.get(m.id);
    const partie = estPartie(m, jour);
    if (filtreListe === 'parties') return partie;
    if (partie && filtreListe !== 'toutes') return false;
    if (filtreListe === 'fauteuil' && !m.auFauteuil) return false;
    if (filtreListe === 'pret' && !((d?.restePret ?? 0) > 0)) return false;
    if (filtreListe === 'signer' && !(d && compteDesPapiers(d.papiers).aSigner > 0)) return false;
    const q = recherche.trim().toLowerCase();
    if (!q) return true;
    const puces = resumeDe(m).map((x) => x.texte).join(' ').toLowerCase();
    return `${m.name} ${m.role} ${m.contractType ?? ''} ${puces}`.toLowerCase().includes(q);
  });

  const m = team.find((x) => x.id === cur) ?? null;
  const d = m ? parPersonne.get(m.id) : undefined;

  const ouvrePersonne = (id: string, v?: Volet) => { setCur(id); if (v) setVolet(v); setOuvertSurMobile(true); };

  /* ── Les gestes propres à cet écran ── */
  const reporteLEcheance = (pret: Pret, mois: string, defaire: boolean) => {
    pretsStore.set((prev) => prev.map((p) => {
      if (p.id !== pret.id || !p.retenue) return p;
      const sautes = new Set(p.retenue.moisSautes ?? []);
      if (defaire) sautes.delete(mois); else sautes.add(mois);
      return { ...p, retenue: { ...p.retenue, moisSautes: [...sautes].sort() } };
    }));
    setAReporter(null);
    toast(defaire ? `Le bulletin ${duMoisEnClair(mois)} retient de nouveau.` : `Échéance ${duMoisEnClair(mois)} reportée en fin d’échéancier.`);
  };

  const deposeLaCopieSignee = async (personne: StaffMember, piece: PieceDuDossier, f: File | undefined) => {
    if (!f) return;
    const pris = await prendsLaPiece(f);
    if (pris.erreur || !pris.fichier) { toast(pris.erreur ?? 'Ce fichier ne se lit pas.', 7000); return; }
    const r = await deposeLaPiece(personne.id, piece.id, !!piece.partage, pris.fichier);
    if (r.erreur || !r.fichier) { toast(r.erreur ?? 'La copie n’est pas partie.', 7000); return; }
    retoucheRh(piece, { fichier: r.fichier });
    toast(piece.partage ? 'Copie signée rangée ; elle la lit dans son espace.' : 'Copie signée rangée.');
  };

  const ouvreLaPiece = async (piece: PieceDuDossier) => {
    if (!piece.fichier) return;
    const url = await lienDeLaPiece(piece.fichier.chemin);
    if (url) window.open(url, '_blank', 'noopener'); else toast('Cette pièce ne s’ouvre qu’en ligne.');
  };

  const pretsVerrouilles = !!reglages.codePretsHash && !ouvertes.has(CLE_PRETS);

  return (
    <div className={`rh-deux ${ouvertSurMobile ? 'is-ouvert' : ''}`}>
      {/* ── LA LISTE ── */}
      <aside className="rh-liste">
        <div className="rh-liste__cherche">
          <Input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Un nom, un rôle, « prêt », « à signer »…" aria-label="Chercher dans l’équipe" />
        </div>
        <div className="rh-filtres">
          {([['toutes', 'Toutes'], ['fauteuil', 'Au fauteuil'], ['pret', 'Avec un prêt'], ['signer', 'À signer']] as [FiltreListe, string][]).map(([k, l]) => (
            <button key={k} type="button" className={filtreListe === k ? 'is-on' : ''} onClick={() => setFiltreListe(k)}>{l}</button>
          ))}
          {aDesAnciennes && (
            <button type="button" className={filtreListe === 'parties' ? 'is-on' : ''} onClick={() => { setFiltreListe('parties'); if (!voirAnciennes) setVoirAnciennes(true); }}>Parties</button>
          )}
        </div>
        <div>
          {liste.map((p) => (
            <button key={p.id} type="button" className={`rh-pers ${p.id === cur ? 'is-on' : ''}`} onClick={() => ouvrePersonne(p.id)}>
              <span className="rh-pers__ini">{initiales(p.name)}</span>
              <span className="rh-pers__nom">{p.name}<small>{estPartie(p, jour) ? `partie le ${dateFr(p.archiveeLe ?? '')}` : p.role}</small></span>
              <span className="rh-pers__res">
                {resumeDe(p).map((x, i) => <i key={i} className={x.ton === 'cuivre' ? 'is-cuivre' : x.ton === 'alerte' ? 'is-alerte' : ''}>{x.texte}</i>)}
              </span>
            </button>
          ))}
          {liste.length === 0 && <div className="mnd-muted" style={{ padding: '22px 14px', fontSize: 13 }}>Personne sous ce filtre.</div>}
        </div>
      </aside>

      {/* ── LE DOSSIER ── */}
      <div className="rh-dossier">
        {!m || !d ? (
          <div className="mnd-muted" style={{ fontSize: 13.5 }}>Touche une personne.</div>
        ) : (
          <>
            <div className="rh-dossier__tete">
              <div>
                <button type="button" className="rh-geste is-petit rh-retour" style={{ marginBottom: 8 }} onClick={() => setOuvertSurMobile(false)}>‹ L’équipe</button>
                <h2>{m.name}</h2>
                <div className="rh-dossier__sous">
                  {m.role} · {m.auFauteuil ? 'au fauteuil' : 'hors fauteuil'}
                  {m.contractType ? ` · ${m.contractType}` : ''}
                  {m.since ? ` · depuis le ${dateFr(m.since)}` : ''}
                  {m.contractType === 'CDD' && m.finContrat ? ` · jusqu’au ${dateFr(m.finContrat)}` : ''}
                  {estPartie(m, jour) ? ` · partie le ${dateFr(m.archiveeLe ?? '')}` : ''}
                </div>
              </div>
              <div className="rh-net">
                <div className="mnd-stat__label">{d.net.fige ? 'Net du bulletin' : 'Net prévu'} · paie du {jourCourt(jourDePaieDuBulletin(d.periode))}</div>
                <div className="rh-net__gros">{d.net.prestataire && !d.net.fige ? 'sur facture' : fmtMoney(Math.max(0, d.net.net), currency)}</div>
                <small>
                  bulletin {duMoisEnClair(d.periode)}
                  {d.net.base ? ` · base ${fmtMoney(d.net.base, currency)}` : ''}
                  {d.net.avance ? ` · avance ${fmtMoney(d.net.avance, currency)}` : ''}
                  {d.net.pret ? ` · prêt ${fmtMoney(d.net.pret, currency)}` : ''}
                </small>
              </div>
            </div>

            <div className="rh-gestes">
              <button type="button" className="rh-geste" onClick={() => gestes.avance(m)}>+ Avance</button>
              <button type="button" className="rh-geste" onClick={() => gestes.prime(m)}>+ Prime</button>
              <button type="button" className="rh-geste" onClick={() => gestes.retenue(m)}>+ Retenue</button>
              {d.restePret > 0
                ? <button type="button" className="rh-geste" onClick={() => setVolet('pret')}>Voir le prêt</button>
                : <button type="button" className="rh-geste" onClick={() => navigate(`/prets-personnel?membre=${m.id}`)}>+ Prêt</button>}
              {m.contractType !== 'prestataire' && (
                <button type="button" className="rh-geste" onClick={() => setAugmenterFor(m)}>Augmenter le salaire</button>
              )}
              <button type="button" className="rh-geste" style={{ marginLeft: 'auto' }} onClick={() => gestes.fiche(m)}>Modifier la fiche</button>
            </div>

            <div className="rh-volets">
              <button type="button" className={volet === 'paie' ? 'is-on' : ''} onClick={() => setVolet('paie')}>Sa paie</button>
              {d.pretsDe.some((p) => p.type === 'pret') && (
                <button type="button" className={volet === 'pret' ? 'is-on' : ''} onClick={() => setVolet('pret')}>
                  Son prêt{d.restePret > 0 ? <small>· reste {fmtMoney(d.restePret, currency)}</small> : <small>· soldé</small>}
                </button>
              )}
              <button type="button" className={volet === 'papiers' ? 'is-on' : ''} onClick={() => setVolet('papiers')}>
                Ses papiers{compteDesPapiers(d.papiers).aSigner > 0 ? <small>· {compteDesPapiers(d.papiers).aSigner} à signer</small> : null}
              </button>
              <button type="button" className={volet === 'temps' ? 'is-on' : ''} onClick={() => setVolet('temps')}>Son temps</button>
              <button type="button" className={volet === 'fiche' ? 'is-on' : ''} onClick={() => setVolet('fiche')}>Sa fiche</button>
            </div>

            {volet === 'paie' && (
              <>
                {!d.net.prestataire && (
                  <div className="rh-pont">
                    <div><span className="mnd-stat__label">Base</span><b>{fmtMoney(d.net.base, currency)}</b></div>
                    <div className="is-plus"><span className="mnd-stat__label">Primes</span><b>+ {fmtMoney(d.net.prime, currency)}</b></div>
                    <div className="is-moins"><span className="mnd-stat__label">Avances</span><b>− {fmtMoney(d.net.avance, currency)}</b></div>
                    <div className="is-moins"><span className="mnd-stat__label">Retenues</span><b>− {fmtMoney(d.net.retenues, currency)}</b></div>
                    <div className="is-moins"><span className="mnd-stat__label">Prêt</span><b>− {fmtMoney(d.net.pret, currency)}</b></div>
                    <div className="is-egal"><span className="mnd-stat__label">Net</span><b>{fmtMoney(Math.max(0, d.net.net), currency)}</b><small>{d.net.fige ? 'figé par le run' : 'après CNSS et ITS · le run fait foi'}</small></div>
                  </div>
                )}
                <div className="rh-fil">
                  <div className="rh-fil__tete">
                    <h3>Le fil de sa paie</h3>
                    <div className="rh-filtres">
                      {FILTRES_DU_FIL.map(([k, l]) => <button key={k} type="button" className={filtreFil === k ? 'is-on' : ''} onClick={() => setFiltreFil(k)}>{l}</button>)}
                    </div>
                  </div>
                  {parMois(d.fil.filter((l) => sousLeFiltre(l, filtreFil))).map((g) => (
                    <div key={g.mois}>
                      <div className="rh-fil__mois">{moisEnClair(g.mois)}</div>
                      {g.lignes.map((l) => (
                        <div key={l.id} className="rh-ligne">
                          <span className="rh-ligne__d">{jourCourt(l.date)}</span>
                          <span className="rh-ligne__q">{l.titre}{l.sous ? <small>{l.sous}</small> : null}</span>
                          <span className={`rh-ligne__m ${l.sens === 'moins' ? 'is-moins' : l.sens === 'plus' ? 'is-plus' : ''}`}>
                            {l.sens === 'moins' ? '− ' : l.sens === 'plus' ? '+ ' : ''}{fmtMoney(Math.abs(l.montantXof), currency)}
                          </span>
                          <span className={`rh-etat ${l.ton === 'ok' ? 'is-ok' : l.ton === 'attend' ? 'is-attend' : 'is-nul'}`}>{l.etat}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  {d.fil.filter((l) => sousLeFiltre(l, filtreFil)).length === 0 && (
                    <div className="rh-ligne"><span /><span className="mnd-muted">Rien sous ce filtre.</span></div>
                  )}
                </div>
              </>
            )}

            {volet === 'pret' && (
              pretsVerrouilles
                ? <EcranVerrouille titre="Le prêt est verrouillé." cle={CLE_PRETS} hash={reglages.codePretsHash} />
                : <VoletDuPret m={m} pretsDe={d.pretsDe} restePret={d.restePret} base={m.salaireXof ?? 0} periode={d.periode} runs={asArray(runs)}
                    estDirection={estDirection} currency={currency} aReporter={aReporter} setAReporter={setAReporter} reporte={reporteLEcheance}
                    versLesPrets={() => navigate(`/prets-personnel?membre=${m.id}`)} plafondPct={parametersFor(d.periode, params).plafondRetenuePretPct}
                    params={params} tousLesPrets={prets} branchId={branch.id} jour={jour} />
            )}

            {volet === 'papiers' && (
              <>
                <div className="rh-papiers">
                  {d.papiers.map((p) => {
                    const piece = p.pieceId ? registre.find((l): l is PieceDuDossier => l.genre === 'piece' && l.id === p.pieceId) : undefined;
                    return (
                      <div key={p.cle} className="rh-papier">
                        <div><b>{p.titre}</b><small>{p.sous}</small></div>
                        <span className={`rh-etat ${classeEtat(p)}`}>{p.etat === 'attend' ? 'Attend sa signature' : p.etat === 'signe' ? 'Signé' : p.etat === 'manquant' ? 'Manquant' : p.etat === 'sans-objet' ? 'Sans objet' : p.etat === 'valide' ? 'Valide' : 'Déposé'}</span>
                        <div className="rh-papier__acts">
                          {piece && !piece.fichier && (piece.texte || piece.type === 'avenant') && (
                            <button type="button" className="rh-geste is-petit is-cuivre" onClick={() => ouvreLaSignature(m, piece)}>Signer à l’écran</button>
                          )}
                          {piece && !piece.fichier && (
                            <label className="rh-geste is-petit" style={{ cursor: 'pointer' }}>
                              Déposer la copie signée
                              <input type="file" accept="image/*,application/pdf" hidden onChange={(e) => { void deposeLaCopieSignee(m, piece, e.target.files?.[0]); e.target.value = ''; }} />
                            </label>
                          )}
                          {piece?.fichier && <button type="button" className="rh-geste is-petit" onClick={() => void ouvreLaPiece(piece)}>Ouvrir</button>}
                          {p.colonne === 'reglement' && p.etat !== 'sans-objet' && (
                            <button type="button" className={`rh-geste is-petit ${p.aSigner ? 'is-cuivre' : ''}`} onClick={() => gestes.reglement(m)}>{p.aSigner ? 'Signer à l’écran' : 'Ouvrir'}</button>
                          )}
                          {p.colonne === 'lettres-du-pret' && (
                            <button type="button" className={`rh-geste is-petit ${p.aSigner || p.aPreparer ? 'is-cuivre' : ''}`} onClick={() => setVolet('pret')}>{p.etat === 'signe' ? 'Voir' : 'Signer dans Son prêt'}</button>
                          )}
                          {p.colonne === 'fiche-de-poste' && p.aPreparer && (
                            <button type="button" className="rh-geste is-petit is-cuivre" onClick={() => prepareDepuisLeModele(m, 'fiche-de-poste')}>Préparer depuis le modèle</button>
                          )}
                          {p.colonne === 'fiche-de-poste' && (
                            <button type="button" className="rh-geste is-petit" onClick={() => gestes.entretien(m)}>Fiche & entretien</button>
                          )}
                          {p.colonne === 'contrat' && p.aPreparer && (
                            <button type="button" className="rh-geste is-petit is-cuivre" onClick={() => prepareDepuisLeModele(m, modeleDuContrat(m))}>Préparer depuis le modèle</button>
                          )}
                          {(p.colonne === 'contrat' && p.etat === 'manquant') || p.colonne === 'aptitude' || p.colonne === 'identite' || p.colonne === 'cnss' ? (
                            <button type="button" className="rh-geste is-petit" onClick={() => (p.colonne === 'cnss' ? gestes.fiche(m) : gestes.dossier(m))}>{p.etat === 'manquant' ? 'Déposer' : 'Dossier'}</button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="rh-gestes">
                  <button type="button" className="rh-geste" onClick={() => gestes.dossier(m)}>+ Déposer une pièce au dossier</button>
                  <button type="button" className="rh-geste" onClick={() => navigate('/secretariat')}>Préparer un papier au Secrétariat</button>
                </div>
              </>
            )}

            {volet === 'temps' && <VoletDuTemps m={m} pointages={asArray(pointages)} conges={asArray(conges)} jour={jour} joursParMois={parametersFor(jour.slice(0, 7), params).congesJoursParMois} />}

            {volet === 'fiche' && (
              <>
                <div className="rh-cases">
                  <div><span className="mnd-stat__label">Matricule</span><b>{m.matricule || '·'}</b></div>
                  <div><span className="mnd-stat__label">Téléphone</span><b>{m.phone || '·'}</b>{m.paiement ? <small>paiement · {m.paiement}</small> : <small>aucune coordonnée de paiement</small>}</div>
                  <div><span className="mnd-stat__label">Son entrée dans le Trône</span><b>{estReliee(m) ? 'Compte relié' : 'Sans compte'}</b><small>{m.compteMail || m.email || 'aucune adresse'}</small></div>
                  <div><span className="mnd-stat__label">Salaire de base</span><b>{m.contractType === 'prestataire' ? 'sur facture' : fmtMoney(m.salaireXof ?? 0, currency)}</b>
                    {augmentationsDe(augmentations, m.id)[0] ? <small>depuis le {dateFr(augmentationsDe(augmentations, m.id)[0].effetLe)}</small> : null}</div>
                  <div><span className="mnd-stat__label">Commission</span><b>{m.commissionne ? `${m.commissionTauxPct ?? m.commissionPct ?? 'barème'} %` : 'Non commissionnée'}</b></div>
                  <div><span className="mnd-stat__label">Atelier</span><b>{m.atelier || branch.city || '·'}</b></div>
                  <div><span className="mnd-stat__label">CNSS · IFU</span><b>{m.cnssNum || '·'} · {m.ifu || '·'}</b></div>
                  <div><span className="mnd-stat__label">Urgence</span><b>{m.urgence?.telephone ? `${m.urgence.nom || '·'} · ${m.urgence.telephone}` : 'À renseigner'}</b>{m.urgence?.lien ? <small>{m.urgence.lien}</small> : null}</div>
                </div>
                <div className="rh-gestes">
                  <button type="button" className="rh-geste" onClick={() => gestes.fiche(m)}>Modifier la fiche</button>
                  <button type="button" className="rh-geste" onClick={() => gestes.dossier(m)}>Le dossier (contrat, aptitude, urgence)</button>
                  <button type="button" className="rh-geste" onClick={() => gestes.entretien(m)}>Fiche & entretien</button>
                  {!estPartie(m, jour) && <button type="button" className="rh-geste" onClick={() => gestes.depart(m)}>Préparer un départ</button>}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {augmenterFor && (
        <AugmenterLeSalaire m={augmenterFor} currency={currency} moi={moi} branchId={branch.id} signatureMaison={maSignature} onClose={() => setAugmenterFor(null)}
          onSignerMaintenant={(piece, texte) => setSignerPiece({ m: augmenterFor, piece, texte })} />
      )}
      {signerPiece && (
        <SignerLaPiece personne={signerPiece.m} piece={signerPiece.piece} texte={signerPiece.texte} parLaDirection onClose={() => setSignerPiece(null)} />
      )}
    </div>
  );
}

/* ── SON PRÊT ─────────────────────────────────────────────────────────── */

function VoletDuPret({ m, pretsDe, restePret, base, periode, runs, estDirection, currency, aReporter, setAReporter, reporte, versLesPrets, plafondPct, params, tousLesPrets, branchId, jour }: {
  m: StaffMember; pretsDe: Pret[]; restePret: number; base: number; periode: string;
  runs: { period: string; paidAt?: string; lines: { employeeId: string; deductions: { retenuePret?: number }; payeLe?: string }[] }[];
  estDirection: boolean; currency: string; aReporter: string | null; setAReporter: (k: string | null) => void;
  reporte: (p: Pret, mois: string, defaire: boolean) => void; versLesPrets: () => void; plafondPct?: number;
  params: Parameters<typeof parametersFor>[1]; tousLesPrets: Pret[]; branchId: string; jour: string;
}) {
  const lesPrets = pretsDe.filter((p) => p.type === 'pret').slice().sort((a, b) => b.date.localeCompare(a.date));
  const rembourse = pretsDe.filter((p) => p.type === 'remboursement').reduce((n, p) => n + p.amountXof, 0);
  const prete = lesPrets.reduce((n, p) => n + p.amountXof, 0);
  const restes = restesParPret(lesPrets, rembourse);
  const courant = lesPrets.find((p) => (restes.get(p.id) ?? 0) > 0) ?? lesPrets[0];
  if (!courant) return <div className="mnd-muted">Aucun prêt.</div>;
  const part = courant.retenue?.partPct ?? 0;
  const mens = courant.retenue ? retenueDeLaPart(part, base) : (courant.retenueXof ?? 0);
  /* L'échéancier repart du premier bulletin non versé : ce que les bulletins
     versés ont retenu est déjà dans « remboursé ». */
  const depuis = courant.retenue && courant.retenue.premierMois > periode ? courant.retenue.premierMois : periode;
  const ech = echeancierDuPret({ resteXof: restePret, mensXof: mens, depuisMois: depuis, moisSautes: courant.retenue?.moisSautes });
  const derniere = ech.filter((e) => !e.sautee).slice(-1)[0];
  const retenuesFaites = runs.filter((r) => r.lines.some((l) => l.employeeId === m.id && (l.deductions.retenuePret ?? 0) > 0 && (l.payeLe || r.paidAt))).map((r) => r.period).sort();
  /* LES LETTRES SE SIGNENT ICI — lot 2 (15 décembre 2026). Les mêmes
     termes que Les prêts au personnel : le prêt enregistré, sa part, son
     premier bulletin, le plafond du net habituel ; la porte de la signature
     (`peutSignerALEcran`) est la même, pour que la copie signée dise
     toujours le prêt du registre. */
  const premierMois = courant.retenue?.premierMois ?? periode;
  const plan = courant.retenue ? projectionDeLaRetenue(courant.amountXof, mens, premierMois) : [];
  const bareme = parametersFor(premierMois, params);
  const netHabituel = computePay({ base, heuresSup: 0, prime: m.primeXof ?? 0, pourboires: 0, commission: 0, indemnites: 0 }, { avance: 0, autresRetenues: 0 }, bareme).net;
  const plafondXof = plafondDeLaRetenue(netHabituel, bareme);
  const autres = retenuePrevueDuMois(tousLesPrets.filter((x) => x.id !== courant.id), branchId, { id: m.id, nom: m.name, baseXof: base }, premierMois)?.prevuXof ?? 0;
  const trop = plafondXof != null && mens + autres > plafondXof;
  const termes = { amountXof: courant.amountXof, date: courant.date, motif: courant.motif, personneId: courant.personneId, retenue: courant.retenue ? { partPct: courant.retenue.partPct, premierMois: courant.retenue.premierMois } : undefined };
  const signable = !!courant.retenue && peutSignerALEcran(termes, termes, { trop, mensXof: mens, baseXof: base });
  const fabriqueLesLettres = async (signature?: { mention?: string; trace: string; signePar: string; jourDit: string }) => {
    const rangees = await identiteDuPersonnel(m.id);
    const identite = rangees && rangees[0] ? await imageDuCoffre(rangees[0].chemin) : null;
    const raison = maisonEmployeur();
    const motif = (courant.motif ?? '').trim();
    return lettresDuPretPdf({
      maison: maisonNom(), raison, ville: maisonVille(), deLaMaison: deLaMaison(maisonNom()), avecArticle: avecArticle(maisonNom()),
      societe: raison.split('·')[0].trim() || maisonNom(), nom: m.name, fonction: m.role || undefined, telephone: m.phone || undefined,
      depuisDit: /^\d{4}-\d{2}-\d{2}/.test(m.since ?? '') ? jourEnClair(m.since) : undefined,
      montantXof: courant.amountXof, montantEnLettres: nombreEnLettres(courant.amountXof), dateDite: jourEnClair(courant.date),
      motif: motif && motif !== 'Prêt' ? motif : undefined, baseXof: base, partPct: part, mensXof: mens, mois: plan.length,
      premierMoisDit: duMoisDit(premierMois), plafondPct: bareme.plafondRetenuePretPct,
      plan: plan.map(({ mois, retenueXof, resteApresXof }) => ({ mois, retenueXof, resteApresXof })),
      identite: identite ?? undefined, signature, moisCourt: moisCourtEnClair,
    });
  };
  return (
    <>
      <div className="rh-pret">
        <div>
          <div className="mnd-stat__label">Prêt de {fmtMoney(courant.amountXof, currency)} · {dateFr(courant.date)}{lesPrets.length > 1 ? ` · ${lesPrets.length} prêts en tout (${fmtMoney(prete, currency)})` : ''}</div>
          <div className="rh-dossier__sous">
            {courant.cashbox ? `caisse ${courant.cashbox}` : 'hors caisse'}{courant.method ? ` · ${courant.method}` : ''}
            {mens > 0 ? ` · ${fmtMoney(mens, currency)} par bulletin` : ''}
            {courant.retenue ? ` · ${part.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % du salaire de base` : ''}
            {courant.motif ? ` · ${courant.motif}` : ''}
          </div>
        </div>
        <div className="rh-net">
          <div className="mnd-stat__label">Reste dû</div>
          <div className="rh-net__gros">{fmtMoney(restePret, currency)}</div>
          <small>remboursé {fmtMoney(rembourse, currency)}{derniere ? ` · dernier bulletin prévu : ${moisEnClair(derniere.mois)}` : restePret > 0 ? '' : ' · soldé'}</small>
        </div>
        <div className="rh-pret__jauge"><i style={{ width: `${prete > 0 ? Math.min(100, Math.round((rembourse / prete) * 100)) : 0}%` }} /></div>
      </div>

      <div className="rh-gestes">
        <button type="button" className="rh-geste" onClick={versLesPrets}>Remboursement anticipé</button>
        <button type="button" className="rh-geste" onClick={versLesPrets}>Corriger le prêt</button>
        {restePret <= 0 ? null : <button type="button" className="rh-geste" onClick={versLesPrets}>Solder</button>}
        <button type="button" className="rh-geste" style={{ marginLeft: 'auto' }} onClick={versLesPrets}>Ouvrir Les prêts au personnel</button>
      </div>

      <div>
        <h3 style={{ font: '400 19px var(--font-serif)', color: 'var(--color-indigo)', margin: '0 0 8px' }}>Les modalités</h3>
        <div className="rh-cases">
          <div><span className="mnd-stat__label">Retenue</span><b>{mens > 0 ? `${fmtMoney(mens, currency)} par bulletin` : 'Aucune retenue réglée'}</b>
            <small>{courant.retenue ? 'par la part du salaire : si la base change, la part reste et la durée suit' : courant.retenueXof ? 'montant fixe' : 'remboursement à la main'}</small></div>
          <div><span className="mnd-stat__label">Premier bulletin</span><b>{courant.retenue ? moisEnClair(courant.retenue.premierMois) : '·'}</b>
            {courant.retenue ? <small>payé le {dateFr(jourDePaieDuBulletin(courant.retenue.premierMois))}</small> : null}</div>
          <div><span className="mnd-stat__label">Plafond de la retenue</span><b>{plafondPct ? `${plafondPct} % du net` : 'À fixer avec le comptable'}</b><small>{plafondPct ? 'paramètres de paie' : 'Obligations · jamais inventé'}</small></div>
          <div><span className="mnd-stat__label">Échéance manquée</span><b>Reportée en fin d’échéancier</b><small>jamais deux retenues sur un bulletin</small></div>
          <div><span className="mnd-stat__label">Départ avant la fin</span><b>Retenu sur le solde de tout compte</b><small>dans la limite du plafond · le surplus reste dû, écrit au dossier</small></div>
          <div><span className="mnd-stat__label">Intérêt</span><b>Aucun</b><small>la Maison ne prête pas pour gagner</small></div>
        </div>
      </div>

      <div>
        <h3 style={{ font: '400 19px var(--font-serif)', color: 'var(--color-indigo)', margin: '0 0 8px' }}>L’échéancier</h3>
        <table className="rh-ech">
          <thead><tr><th>N°</th><th>Bulletin</th><th>Paie du</th><th>Montant</th><th>État</th><th /></tr></thead>
          <tbody>
            {retenuesFaites.map((per, i) => (
              <tr key={`f-${per}`}><td>{i + 1}</td><td>{moisEnClair(per)}</td><td>{dateFr(jourDePaieDuBulletin(per))}</td><td className="is-m">·</td><td><span className="rh-etat is-ok">Faite</span></td><td /></tr>
            ))}
            {ech.map((e, i) => {
              const cle = `${courant.id}:${e.mois}`;
              return (
                <tr key={cle} className={e.sautee ? 'is-sautee' : i === 0 || (i > 0 && ech.slice(0, i).every((x) => x.sautee)) ? 'is-suiv' : ''}>
                  <td>{e.sautee ? '·' : retenuesFaites.length + e.rang}</td>
                  <td>{moisEnClair(e.mois)}</td>
                  <td>{dateFr(jourDePaieDuBulletin(e.mois))}</td>
                  <td className="is-m">{e.sautee ? 'reportée' : fmtMoney(e.retenueXof, currency)}</td>
                  <td><span className={`rh-etat ${e.sautee ? 'is-nul' : e.resteApresXof === 0 ? 'is-attend' : 'is-nul'}`}>{e.sautee ? 'Reportée' : e.resteApresXof === 0 ? 'Prévue · solde' : 'Prévue'}</span></td>
                  <td>
                    {courant.retenue && estDirection && (
                      e.sautee
                        ? <button type="button" className="rh-geste is-petit" onClick={() => reporte(courant, e.mois, true)}>Retenir quand même</button>
                        : aReporter === cle
                          ? <button type="button" className="rh-geste is-petit is-cuivre" onClick={() => reporte(courant, e.mois, false)}>Confirmer le report</button>
                          : <button type="button" className="rh-geste is-petit" onClick={() => setAReporter(cle)}>Reporter</button>
                    )}
                  </td>
                </tr>
              );
            })}
            {ech.length === 0 && retenuesFaites.length === 0 && (
              <tr><td colSpan={6} className="mnd-muted">{restePret > 0 ? 'Aucune retenue réglée : le remboursement se fait à la main, dans Les prêts au personnel.' : 'Prêt soldé.'}</td></tr>
            )}
          </tbody>
        </table>
        <p className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6 }}>
          Les montants prévus suivent le salaire de base du jour ; le bulletin les borne au reste dû et au plafond.
        </p>
      </div>

      <div>
        <h3 style={{ font: '400 19px var(--font-serif)', color: 'var(--color-indigo)', margin: '0 0 8px' }}>Les lettres · la demande et l’engagement</h3>
        <LettresAuDossier staffId={m.id} pretId={courant.id} estDirection={estDirection} jour={courant.date}
          fabriqueLePdf={courant.retenue ? fabriqueLesLettres : undefined}
          aSigner={signable ? {
            nom: m.name, montantXof: courant.amountXof, montantEnLettres: nombreEnLettres(courant.amountXof),
            mensXof: mens, mois: plan.length, partPct: part, devise: currency, jourDit: jourEnClair(courant.date),
          } : undefined}
          onSignee={(s) => pretsStore.set((prev) => prev.map((x) => (x.id === courant.id ? { ...x, signatureDesLettres: { ...s, at: jour } } : x)))} />
        <p className="mnd-muted" style={{ fontSize: 11.5, marginTop: 8 }}>
          {courant.signatureDesLettres ? `Signées à l’écran le ${dateFr(courant.signatureDesLettres.at)} par ${courant.signatureDesLettres.signePar}. ` : ''}
          {!courant.retenue ? 'Les lettres ne se préparent que pour un prêt remboursé par le salaire : réglez la retenue dans Les prêts au personnel. ' : trop ? 'La retenue dépasse le plafond du net : corrigez le prêt avant de faire signer. ' : ''}
          Un prêt corrigé réécrit les lettres et les renvoie à signer ; l’ancienne copie signée reste au coffre, datée.
        </p>
      </div>
    </>
  );
}

/* ── SON TEMPS ────────────────────────────────────────────────────────── */

function VoletDuTemps({ m, pointages, conges, jour, joursParMois }: {
  m: StaffMember;
  pointages: { employeeId: string; date: string; status: keyof typeof ATTENDANCE_LABEL }[];
  conges: { employeeId: string; type: string; startDate: string; endDate: string; days: number; status: string }[];
  jour: string; joursParMois: number;
}) {
  const mois = jour.slice(0, 7);
  const duMois = pointages.filter((p) => p.employeeId === m.id && p.date.slice(0, 7) === mois);
  const n = (s: string) => duMois.filter((p) => p.status === s).length;
  const solde = m.since ? congeBalance(m.since, conges as never, m.id, joursParMois) : { acquis: 0, pris: 0, solde: 0 };
  const prochain = conges.filter((c) => c.employeeId === m.id && c.status === 'approuve' && c.endDate >= jour).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const enAttente = conges.filter((c) => c.employeeId === m.id && c.status === 'demande').length;
  return (
    <>
      <div className="rh-cases">
        <div><span className="mnd-stat__label">{moisEnClair(mois)}</span><b>{duMois.length} jour{duMois.length > 1 ? 's' : ''} pointé{duMois.length > 1 ? 's' : ''}</b>
          <small>{n('retard')} retard{n('retard') > 1 ? 's' : ''} · {n('absent') + n('absent_injustifie' as never)} absence{n('absent') > 1 ? 's' : ''} · {n('maladie')} maladie</small></div>
        <div><span className="mnd-stat__label">Congés</span><b>{solde.acquis} j acquis · {solde.pris} j pris</b><small>solde {solde.solde} j</small></div>
        <div><span className="mnd-stat__label">Prochain congé</span><b>{prochain ? `${dateFr(prochain.startDate)} → ${dateFr(prochain.endDate)}` : 'Aucun approuvé'}</b>{enAttente ? <small>{enAttente} demande{enAttente > 1 ? 's' : ''} en attente</small> : null}</div>
      </div>
      <p className="mnd-muted" style={{ fontSize: 12 }}>Le pointage jour par jour, les congés et le planning restent dans « Temps et congés » (sous Plus). Ici, l’essentiel.</p>
    </>
  );
}

/* ── AUGMENTER LE SALAIRE ─────────────────────────────────────────────── */

function AugmenterLeSalaire({ m, currency, moi, branchId, signatureMaison, onClose, onSignerMaintenant }: {
  m: StaffMember; currency: string; moi: string; branchId: string; signatureMaison: { trace: string; nom: string } | null;
  onClose: () => void; onSignerMaintenant: (piece: PieceDuDossier, texte: TexteAPreparer) => void;
}) {
  const [montant, setMontant] = useState('');
  const [effetLe, setEffetLe] = useState(() => `${moisSuivant(new Date().toISOString().slice(0, 7))}-01`);
  const [note, setNote] = useState('');
  const de = m.salaireXof ?? 0;
  const a = parseInt(montant, 10) || 0;
  const garde = (puisSigner: boolean) => {
    if (!(a > 0) || a === de) return;
    /* L'AVENANT D'ABORD, puis la ligne qui le nomme : une augmentation sans
       papier n'existe pas. La pièce attend sa signature (sans fichier) et
       porte son texte, pour qu'elle se signe ici ou depuis Mon espace. */
    const texte = texteDeLAvenant({ maison: maisonNom(), raison: maisonRaison(), ville: maisonVille(), nom: m.name, fonction: m.role, deXof: de, aXof: a, effetLe, note, signatureMaison });
    const piece = nouvelleLigneRh<PieceDuDossier>({
      genre: 'piece', branchId: m.branchId || branchId, staffId: m.id, type: 'avenant',
      titre: `Avenant · salaire porté à ${fmtMoney(a, currency)} au ${dateFr(effetLe)}`, le: effetLe, partage: true, par: moi, texte,
    });
    inscrisUneAugmentation({ staffId: m.id, deXof: de, aXof: a, effetLe, note, avenantId: piece.id, par: moi });
    /* La fiche porte le salaire d'aujourd'hui : le run du mois d'avant
       l'effet relit l'ancien par `salaireDeBaseDuMois`. */
    staffStore.set((prev) => prev.map((x) => (x.id === m.id ? { ...x, salaireXof: a } : x)));
    toast(`Augmentation inscrite : ${fmtMoney(de, currency)} → ${fmtMoney(a, currency)} au ${dateFr(effetLe)}.${puisSigner ? '' : ' L’avenant attend sa signature dans « Ses papiers » ou dans son espace.'}`, 7000);
    onClose();
    if (puisSigner) onSignerMaintenant(piece, texte);
  };
  return (
    <Modal title="Augmenter le salaire." onClose={onClose} width={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="mnd-muted" style={{ fontSize: 12.5 }}>
          <strong style={{ fontWeight: 500, color: 'var(--color-indigo)' }}>{m.name}</strong> · base aujourd’hui {fmtMoney(de, currency)} par mois.
        </div>
        <div className="tr-grid tr-grid--2">
          <Field label={`Nouveau salaire de base · ${currency === 'XOF' ? 'F' : currency} / mois`}>
            <Input value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" autoFocus />
          </Field>
          <Field label="À compter du">
            <ChampDeDate compact sens="avant" value={effetLe} onChange={(iso) => setEffetLe(iso)} />
          </Field>
        </div>
        <Field label="Note (facultatif)">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Un an de Maison, nouvelle responsabilité…" />
        </Field>
        {a > 0 && a !== de && (
          <div className="tre-inline-note">
            <span className="mark">✦</span>
            <span>{a > de ? '+' : '−'} {fmtMoney(Math.abs(a - de), currency)} par mois. Le bulletin {duMoisEnClair(effetLe.slice(0, 7))} le porte déjà ; l’avenant se signe à l’écran dans « Ses papiers ».</span>
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="ghost" onClick={() => garde(false)} disabled={!(a > 0) || a === de}>Inscrire, signer plus tard</Button>
          <Button variant="copper" style={{ flex: 1 }} onClick={() => garde(true)} disabled={!(a > 0) || a === de}>Inscrire et faire signer maintenant</Button>
        </div>
      </div>
    </Modal>
  );
}
