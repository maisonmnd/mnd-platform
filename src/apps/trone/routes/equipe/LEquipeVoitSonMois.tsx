import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Input } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { momentDuSalon } from '../../../../shared/calendrier';
import { useStore } from '../../../../shared/store';
import { useAuth, useStaff as useMonProfil } from '../../../../shared/auth';
import { usePiecesDeLaMaison, useRdvsDeLaMaison } from '../../../../shared/essai';
import { openingForIso } from '../../../../shared/settings';
import { useServices, useCategories, sousArbreOf } from '../../../../shared/catalog';
import { filStore, useFil, demandeOuverte, messageVisible, type FilMessage } from '../../../../shared/fil';
import { useObjectifsDuMois } from '../../../../shared/objectifs-du-mois';
import { fixeLObjectifDeLEquipe, useObjectifDeLEquipe } from '../../../../shared/objectif-de-l-equipe';
import {
  compteDeLaRegle, compteDit, productionDuMois, progressionVersLaPrime, type ProgressionVersLaPrime,
} from '../../../../shared/primes-de-seuil-pur';
import {
  ceQueCompteLaRegle, etatDeLaTache, gesteDeLaTache, jaugeDeLEquipe, lesTachesDe, marqueFaite, marqueRouverte,
  minuteDuSalonDite, objectifDeLEquipe, phraseDeLaProgression, phrasesDeLaJauge, quandDeLaTache, tachesEnTete,
} from '../../../../shared/l-equipe-voit-son-mois-pur';
import { revenuDuMois, useBranchAppointments, useServicesById } from '../clients/_shared';
import { peutVoir, voitLesPrix } from '../index';
import { staffAccessStore, useAnnuaire, nomDuCompte, useApprenants, useSubscribers, type StaffMember } from './data';
import { useSeuils } from './seuils';
import type { BaremePoints } from './payroll';
import './l-equipe-voit-son-mois.css';

/* ═══════════════════════════════════════════════════════════════════
   QUE L'ÉQUIPE VOIE SES TÂCHES ET SA PROGRESSION — 3 décembre 2026,
   audit du Trône B15, « construis » de Yéman.

   Les trois blocs qui ouvrent Mon mois, dans cet ordre : ses tâches, sa
   progression vers la prime, l'objectif de l'équipe. Les règles vivent dans
   `shared/l-equipe-voit-son-mois-pur.ts` et `shared/primes-de-seuil-pur.ts` ;
   ici, seulement ce qui se lit et ce qui se touche.
   ═══════════════════════════════════════════════════════════════════ */

/** Qui regarde : son rôle, ses domaines ouverts, la garde des écrans. */
function useQuiRegarde() {
  const monProfil = useMonProfil();
  const [acces] = useStore(staffAccessStore);
  const mesDomaines = acces[monProfil?.user_id ?? ''] ?? {};
  return {
    monProfil,
    peut: (chemin: string) => peutVoir(monProfil?.role, chemin, mesDomaines),
    voitLesFrancs: voitLesPrix(monProfil?.role, mesDomaines),
  };
}

/* ── 1. MES TÂCHES ────────────────────────────────────────────────────
   Les demandes du Fil qui lui sont adressées, la plus pressée en tête,
   chacune avec son geste direct et « C'est fait » (l'usage de « C'est fait,
   d'un toucher », 2 décembre 2026). Ce n'est pas un second registre : la
   marque est celle de Mes tâches, que le Fil et le Tableau lisent. Une ligne
   rangée se dit dix secondes, avec « Annuler ». */
export function MesTachesEnTete() {
  const navigate = useNavigate();
  const { branch } = useBranch();
  const { session } = useAuth();
  const { monProfil, peut, voitLesFrancs } = useQuiRegarde();
  const [tous] = useFil();
  const [invoices] = usePiecesDeLaMaison();
  const [annuaire] = useAnnuaire();
  const monMail = (session?.user?.email ?? '').trim().toLowerCase();
  const monNom = nomDuCompte(annuaire, monMail, monProfil?.name?.trim() || monMail.split('@')[0] || 'La maison');
  /* Le jour du salon, jamais celui du poste. */
  const aujourdhui = momentDuSalon().jour;

  const { ouvertes, aPrendre } = useMemo(() => lesTachesDe(tous, {
    branchId: branch.id,
    monMail,
    visible: (m) => messageVisible(m, monMail, !voitLesFrancs),
    ouverte: (m) => demandeOuverte(m, invoices),
  }), [tous, branch.id, monMail, voitLesFrancs, invoices]);
  const tete = tachesEnTete(ouvertes, aujourdhui);

  const [rangee, setRangee] = useState<{ id: string; auteur: string } | null>(null);
  useEffect(() => {
    if (!rangee) return;
    const t = window.setTimeout(() => setRangee(null), 10_000);
    return () => window.clearTimeout(t);
  }, [rangee]);
  const cestFait = (m: FilMessage) => {
    const le = minuteDuSalonDite(momentDuSalon());
    filStore.set((prev) => prev.map((x) => (x.id === m.id ? marqueFaite(x, le, monNom) : x)));
    setRangee({ id: m.id, auteur: m.auteurNom || 'La Maison' });
  };
  const annule = () => {
    if (!rangee) return;
    filStore.set((prev) => prev.map((x) => (x.id === rangee.id ? marqueRouverte(x) : x)));
    setRangee(null);
  };

  const versToutes = peut('/mes-taches');
  return (
    <Card className="tmm-bloc" style={{ padding: '18px 20px' }}>
      <div className="tmm-tete" data-tmm="mes-taches">
        <span className="tre-rates__title">Mes tâches</span>
        <span className="mnd-muted tmm-sous">
          {ouvertes.length === 0
            ? 'Rien à faire en plus'
            : `${ouvertes.length} à faire${tete.enRetard ? ` · ${tete.enRetard} en retard` : ''}${tete.duJour ? ` · ${tete.duJour} pour aujourd’hui` : ''}`}
        </span>
      </div>

      {rangee && (
        <p className="tmm-rangee" role="status" data-tmm="rangee">
          <span>C’est fait. {rangee.auteur} le verra au Fil et au Tableau.</span>
          <button type="button" onClick={annule}>Annuler</button>
        </p>
      )}

      {tete.montrees.length === 0
        ? <p className="tmm-rien">Rien à faire en plus aujourd’hui. Les séances restent dans l’agenda.</p>
        : (
          <ul className="tmm-taches">
            {tete.montrees.map((m) => {
              const geste = gesteDeLaTache(m, peut);
              const quand = quandDeLaTache(m, aujourdhui);
              const retard = etatDeLaTache(m, aujourdhui) === 'retard';
              return (
                <li key={m.id} className={`tmm-tache${retard ? ' est-retard' : ''}`} data-tache={m.id}>
                  <div className="tmm-tache__corps">
                    <b className="tmm-tache__titre">{m.texte}</b>
                    <span className="tmm-tache__dit">
                      {[`Demandée par ${m.auteurNom || 'la Maison'}`, quand].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  <div className="tmm-tache__gestes">
                    {geste && (
                      <button type="button" className="tmm-btn tmm-btn--plein" onClick={() => navigate(geste.vers)}>{geste.libelle}</button>
                    )}
                    <button type="button" className="tmm-btn" data-tmm="c-est-fait" onClick={() => cestFait(m)}>C’est fait</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

      {versToutes && (tete.reste > 0 || aPrendre.length > 0 || ouvertes.length > 0) && (
        <div className="tmm-pied">
          {aPrendre.length > 0 && (
            <button type="button" className="tmm-lien" onClick={() => navigate('/mes-taches')}>
              {aPrendre.length} à prendre
            </button>
          )}
          <button type="button" className="tmm-lien" onClick={() => navigate('/mes-taches')}>
            {tete.reste > 0 ? `Toutes mes tâches (${ouvertes.length})` : 'Toutes mes tâches'}
          </button>
        </div>
      )}
    </Card>
  );
}

/* ── 2. MA PROGRESSION VERS LA PRIME ──────────────────────────────────
   LE CALCUL DE PERSONNEL & PAIE, pas un second : `productionDuMois` et
   `compteDeLaRegle` (shared/primes-de-seuil-pur). La production de la
   branche se calcule entière (une tête faite à deux se partage), mais
   l'écran ne lit qu'UNE fiche, la sienne : ni le compte, ni la prime, ni le
   salaire d'une autre ne s'affichent ici. */
export function MaProgressionVersLaPrime({ moi, equipe, points, bareme }: {
  moi: StaffMember;
  equipe: readonly StaffMember[];
  points: number;
  bareme: BaremePoints;
}) {
  const { branch, currency } = useBranch();
  const [appts] = useRdvsDeLaMaison();
  const [services] = useServices();
  const [categories] = useCategories();
  const [seuils] = useSeuils();
  const mois = momentDuSalon().jour.slice(0, 7);
  const prestations = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const production = useMemo(
    () => productionDuMois(appts, { branchId: branch.id, mois, prestations, equipe }),
    [appts, branch.id, mois, prestations, equipe],
  );
  /* SA fiche, et elle seule. */
  const maFiche = production.get(moi.id);
  const fmt = (x: number) => fmtMoney(x, currency);

  const lignes = seuils
    .map((regle) => ({
      regle,
      p: progressionVersLaPrime(regle, compteDeLaRegle(regle, maFiche,
        regle.cible.kind === 'categorie' ? sousArbreOf(categories, regle.cible.id) : undefined)),
    }))
    .filter((x) => x.p.paliers.length > 0);
  const desPoints = bareme.seuilPrime > 0
    ? progressionVersLaPrime({ paliers: [{ seuil: bareme.seuilPrime, montantXof: bareme.primeXof }] }, points)
    : null;
  const nomDuService = (id: string) => services.find((s) => s.id === id)?.name;
  const nomDeLaFamille = (id: string) => { const c = categories.find((x) => x.id === id); return c ? (c.fon || c.label) : undefined; };

  return (
    <Card className="tmm-bloc" style={{ padding: '18px 20px', marginTop: 14 }}>
      <div className="tmm-tete" data-tmm="progression">
        <span className="tre-rates__title">Ma progression vers la prime</span>
        <span className="mnd-muted tmm-sous">Ce mois-ci, à ce jour</span>
      </div>
      {lignes.length === 0 && !desPoints
        ? <p className="tmm-rien">Aucune prime n’est réglée ce mois-ci.</p>
        : (
          <ul className="tmm-primes">
            {lignes.map(({ regle, p }) => (
              <LigneDePrime
                key={regle.id}
                nom={regle.libelle || 'Prime de seuil'}
                compte={ceQueCompteLaRegle(regle.cible, { service: nomDuService, famille: nomDeLaFamille })}
                p={p}
                phrase={phraseDeLaProgression(p, fmt)}
              />
            ))}
            {desPoints && (
              <LigneDePrime
                nom="Les points du pointage"
                compte="l’arrivée et le départ pointés, la ponctualité"
                p={desPoints}
                phrase={phraseDeLaProgression(desPoints, fmt, 'points')}
              />
            )}
          </ul>
        )}
      <p className="tmm-note">
        Compté sur les rendez-vous honorés du mois où vous êtes désignée sur la prestation, ou à défaut le maître
        du rendez-vous. Un geste fait à deux compte pour moitié. Une prime acquise s’inscrit par la direction, dans la paie.
      </p>
    </Card>
  );
}

function LigneDePrime({ nom, compte, p, phrase }: { nom: string; compte: string; p: ProgressionVersLaPrime; phrase: string }) {
  const haut = p.paliers.length ? p.paliers[p.paliers.length - 1].seuil : 1;
  return (
    <li className="tmm-prime">
      <div className="tmm-prime__tete">
        <span className="tmm-prime__nom">{nom}</span>
        <span className="tmm-prime__compte">{compteDit(p.compte)}{p.suivant ? ` sur ${compteDit(p.suivant.seuil)}` : ''}</span>
      </div>
      <div className="tmm-jauge">
        <svg viewBox="0 0 100 10" preserveAspectRatio="none" width="100%" height="10" aria-hidden="true">
          <rect x="0" y="3" width="100" height="4" className="tmm-jauge__fond" />
          <rect x="0" y="3" width={100 * p.part} height="4" className="tmm-jauge__plein" />
          {p.paliers.map((pa) => (
            <line key={pa.seuil} x1={100 * pa.seuil / haut} x2={100 * pa.seuil / haut} y1="0" y2="10" className="tmm-jauge__palier" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="tmm-jauge__paliers" aria-hidden="true">
          {p.paliers.map((pa) => (
            <span key={pa.seuil} style={{ left: `${100 * pa.seuil / haut}%` }}>{compteDit(pa.seuil)}</span>
          ))}
        </div>
      </div>
      <span className="tmm-prime__dit">{phrase}</span>
      <span className="tmm-prime__compte-quoi">Compté : {compte}.</span>
    </li>
  );
}

/* ── 3. L'OBJECTIF DE L'ÉQUIPE ────────────────────────────────────────
   L'ENCAISSÉ EST CELUI DU TABLEAU DE BORD : `revenuDuMois` (clients/_shared,
   qui lit `encaisseDuMois` de shared/chiffres-du-mois-pur, audit A10), avec
   les mêmes données et la même borne (aujourd'hui, au salon). Les deux
   écrans ne peuvent pas dire deux chiffres.
   NOTE (3 décembre 2026) : un audit voisin (B14) a trouvé que
   `lignesEncaissees` compte deux fois les règlements d'abonnement que leur
   facture porte déjà (80 000 F en novembre 2026). La jauge en hérite comme
   le tableau de bord ; la correction appartient à A10, pas à cet écran.

   L'objectif retenu : celui que la direction pose ici pour l'équipe, sinon
   celui des Prévisions, sinon rien — et rien ne s'affiche pour l'équipe.
   L'équipe lit le pourcentage et les jours qui restent ; les francs, seule la
   personne qui voit déjà les prix au Trône (`voitLesPrix`). */
export function LObjectifDeLEquipe({ direction }: { direction: boolean }) {
  const { branch, currency } = useBranch();
  const { voitLesFrancs } = useQuiRegarde();
  const [invoices] = usePiecesDeLaMaison();
  const appts = useBranchAppointments();
  const byId = useServicesById();
  const [apprenants] = useApprenants();
  const [abonnes] = useSubscribers();
  const [objEquipe] = useObjectifDeLEquipe();
  const [objPrevisions] = useObjectifsDuMois();
  const aujourdhui = momentDuSalon().jour;
  const mk = aujourdhui.slice(0, 7);
  const nomDuMois = new Date(`${mk}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' });

  const objectif = objectifDeLEquipe(objEquipe, objPrevisions, branch.id, mk);
  const tuCeMois = objEquipe?.[branch.id]?.[mk] === 0;
  const encaisse = useMemo(
    () => revenuDuMois({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }, mk, { cut: aujourdhui }),
    [invoices, appts, byId, apprenants, abonnes, branch.id, mk, aujourdhui],
  );

  if (!objectif && !direction) return null;

  const jauge = objectif ? jaugeDeLEquipe({ encaisseXof: encaisse, objectifXof: objectif.xof, aujourdhui, ouvertureDe: openingForIso }) : null;
  const fmt = (x: number) => fmtMoney(x, currency);
  const dit = jauge && objectif
    ? phrasesDeLaJauge(jauge, { encaisseXof: encaisse, objectifXof: objectif.xof, fmt: voitLesFrancs ? fmt : undefined })
    : null;

  return (
    <Card className="tmm-bloc" style={{ padding: '18px 20px', marginTop: 14 }}>
      <div className="tmm-tete" data-tmm="objectif">
        <span className="tre-rates__title">L’objectif de l’équipe</span>
        <span className="mnd-muted tmm-sous">L’encaissé de {nomDuMois}, à ce jour</span>
      </div>
      {jauge && dit ? (
        <>
          <div className="tmm-objectif__titre">{dit.titre}</div>
          <div className="tmm-jauge tmm-jauge--equipe">
            <svg viewBox="0 0 100 14" preserveAspectRatio="none" width="100%" height="14" role="img" aria-label={`${dit.titre}. ${dit.jours}`}>
              <rect x="0" y="4" width="100" height="6" className="tmm-jauge__fond" />
              <rect x="0" y="4" width={100 * jauge.part} height="6" className="tmm-jauge__plein" />
              {jauge.total > 0 && (
                <line x1={100 * jauge.partDuMois} x2={100 * jauge.partDuMois} y1="0" y2="14" className="tmm-jauge__mois" vectorEffect="non-scaling-stroke" />
              )}
            </svg>
          </div>
          <div className="tmm-objectif__jours">{dit.jours}</div>
          {dit.francs && <div className="tmm-objectif__francs">{dit.francs}</div>}
          <p className="tmm-note">Le trait marque les jours d’ouverture déjà passés : la jauge devant lui, le mois est en avance.</p>
        </>
      ) : (
        <p className="tmm-rien">
          {tuCeMois ? 'Rien n’est montré à l’équipe ce mois-ci.' : 'Aucun objectif n’est fixé : l’équipe ne voit rien tant qu’il n’est pas posé.'}
        </p>
      )}
      {direction && (
        <ReglageDeLObjectif
          branchId={branch.id}
          mk={mk}
          nomDuMois={nomDuMois}
          source={objectif?.source ?? null}
          tuCeMois={tuCeMois}
          fmt={fmt}
          objectifXof={objectif?.xof ?? null}
        />
      )}
    </Card>
  );
}

const LES_FRANCS_DITS = 'L’équipe au fauteuil lit le pourcentage ; les francs, seulement qui voit déjà les prix au Trône.';

/** LA DIRECTION POSE L'OBJECTIF MONTRÉ À L'ÉQUIPE — pour ce mois et cette
    branche. Sans lui, l'équipe voit celui des Prévisions. */
function ReglageDeLObjectif({ branchId, mk, nomDuMois, source, tuCeMois, fmt, objectifXof }: {
  branchId: string; mk: string; nomDuMois: string; source: 'equipe' | 'previsions' | null; tuCeMois: boolean;
  fmt: (x: number) => string; objectifXof: number | null;
}) {
  const [saisie, setSaisie] = useState('');
  const pose = () => {
    const v = Number(saisie.replace(/\D/g, ''));
    if (v > 0) { fixeLObjectifDeLEquipe(branchId, mk, v); setSaisie(''); }
  };
  return (
    <div className="tmm-reglage" data-tmm="reglage-objectif">
      <div className="tmm-reglage__dit">
        {source === 'equipe' && objectifXof ? `Posé pour l’équipe en ${nomDuMois} : ${fmt(objectifXof)}. ${LES_FRANCS_DITS}` : null}
        {source === 'previsions' && objectifXof ? `C’est l’objectif du mois des Prévisions (${fmt(objectifXof)}). ${LES_FRANCS_DITS}` : null}
        {!source ? (tuCeMois ? 'Vous avez choisi de ne rien montrer ce mois-ci.' : 'Ni objectif pour l’équipe, ni objectif dans les Prévisions.') : null}
      </div>
      <form className="tmm-reglage__ligne" onSubmit={(e) => { e.preventDefault(); pose(); }}>
        <Input
          aria-label={`Objectif montré à l’équipe en ${nomDuMois}`}
          inputMode="numeric"
          placeholder="Objectif de l’équipe, en francs"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          style={{ maxWidth: 240 }}
        />
        <button type="submit" className="tmm-btn tmm-btn--plein" disabled={!Number(saisie.replace(/\D/g, ''))}>Montrer à l’équipe</button>
      </form>
      <div className="tmm-reglage__ligne">
        {source !== null && <button type="button" className="tmm-lien" onClick={() => fixeLObjectifDeLEquipe(branchId, mk, 0)}>Ne rien montrer ce mois-ci</button>}
        {(source === 'equipe' || tuCeMois) && <button type="button" className="tmm-lien" onClick={() => fixeLObjectifDeLEquipe(branchId, mk, null)}>Reprendre celui des Prévisions</button>}
      </div>
    </div>
  );
}

/* ── LE REPLI — les blocs d'avant, sous les trois premiers ──────────── */
export function Replie({ titre, compte, children, ouvertDabord = false }: {
  titre: string; compte?: string; children: ReactNode; ouvertDabord?: boolean;
}) {
  const [ouvert, setOuvert] = useState(ouvertDabord);
  return (
    <section className="tmm-replie" data-tmm="replie">
      <button type="button" className="tmm-replie__bouton" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
        {titre}{compte ? ` · ${compte}` : ''}
      </button>
      {ouvert && <div className="tmm-replie__corps">{children}</div>}
    </section>
  );
}
