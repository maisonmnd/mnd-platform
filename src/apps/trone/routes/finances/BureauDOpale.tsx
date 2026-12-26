import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../../ds/components';
import { demandeUnTexte } from '../../../../ds/demande';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { useClients } from '../../../../shared/clients';
import { VERS } from '../../../../shared/prochaine-action-pur';
import { BOITES, dossiersAValiderEnGroupe, type Boite, type DossierDEncaissement } from '../../../../shared/bureau-d-opale-pur';
import { PORTEES, memoireDuDossier, type PorteeDuPrix } from '../../../../shared/memoire-des-prix-pur';
import { useMemoireDesPrix } from '../../../../shared/memoire-des-prix';
import { useAppointments } from '../../../../shared/agenda';
import { useServicesById } from '../clients/_shared';
import { nomDuSoinDit } from '../../../../shared/en-clair-pur';
import { messageDuBrouillon } from '../../../../shared/abonnement-propose-pur';
import { useEstDirection } from '../_vie';
import { peutVoir } from '../index';
import { useStaff } from '../../../../shared/auth';
import { settingsStore, useSettings, type Settings } from '../../../../shared/settings';
import { useStore } from '../../../../shared/store';
import { staffAccessStore } from '../equipe/data';
import { usePeutEncaisser } from '../vente/caisse/usePeutEncaisser';
import { adresseDeLaVente } from '../vente/caisse/adresse-de-la-caisse-pur';
import { useLeBureauDOpale } from './useLeBureauDOpale';
import { useGestesDuBureau, type ResultatDuGeste } from './useGestesDuBureau';
import './bureau-d-opale.css';

/* ══ LE BUREAU D'OPALE · LE PANNEAU — 25 décembre 2026 ════════════════════
   Le même panneau dans Aujourd'hui (à droite, sous La journée, pour qui voit
   les prix), dans La journée et dans la Caisse (`compact`). Sept boîtes en
   chips, les dossiers de la boîte ouverte en cartes : le jour, la cliente,
   le problème, ce qu'Opale a trouvé, ce qu'elle a fait, ce qu'elle propose,
   et le geste qui va avec (un seul plein : « Valider »). « Valider les N
   prêts » passe chaque dossier un à un et dit le résultat de chacun. Une
   clôture ne ferme rien ici : un dossier ouvert reste ouvert jusqu'à ce que
   ses sept états soient en ordre. Aucun nom de cliente dans le rapport. */

const BADGE: Record<Boite, string> = { fait: 'ok', pret: 'cuivre', arbitrage: 'ko', attend: 'doux', 'a-verifier': 'ko', 'a-transmettre': 'cuivre', 'a-recouvrer': 'doux' };
const CARTES_VISIBLES = 8;

const jourCourt = (iso: string): string => {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');
};

export function BureauDOpale({ compact = false, boiteOuverte }: { compact?: boolean; boiteOuverte?: Boite }) {
  const navigate = useNavigate();
  const { currency } = useBranch();
  const moi = useStaff();
  const [accesTous] = useStore(staffAccessStore);
  const peut = (chemin: string) => peutVoir(moi?.role, chemin, accesTous[moi?.user_id ?? ''] ?? {});
  const direction = useEstDirection();
  const encaisse = usePeutEncaisser();
  const peutValider = direction || encaisse;
  const [clients] = useClients();
  const nomDe = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const { dossiers, comptes, faits, rapport, brouillons } = useLeBureauDOpale();
  const { applique, valideEnGroupe, trancheLeDossier, ditLePrix, proposeLAbonnement, ecarteLAbonnement, souverain } = useGestesDuBureau();
  /* L'abonnement proposé (O08) : le brouillon part sur le oui de la direction, ou se tait. */
  const propose = (d: DossierDEncaissement) => {
    const b = brouillons.get(d.reference);
    if (!b) return;
    setResultats([proposeLAbonnement(d, b)]);
  };
  const ecarte = async (d: DossierDEncaissement) => {
    const b = brouillons.get(d.reference);
    if (!b) return;
    const mot = await demandeUnTexte({
      quoi: 'Le bureau d’Opale', titre: 'Pas de formule pour elle ?', dit: `Aucune formule ne lui sera proposée pendant six mois.`,
      etiquette: 'Pourquoi (facultatif)', gabarit: 'Elle part en voyage ; elle préfère payer à la carte…',
      accepter: 'Écarter', refuser: 'Laisser ouvert',
    });
    if (mot === null) return;
    setResultats([ecarteLAbonnement(d, b, mot)]);
  };
  /* La mémoire des prix (phase G, O06) : ce que la Maison a déjà tranché pour
     cette cliente ou cette prestation, dit sur la carte avant qu'elle ne
     retranche ; et le petit formulaire « Dire le prix », trois portées. */
  const [memoire] = useMemoireDesPrix();
  const [appts] = useAppointments();
  const byId = useServicesById();
  const prestationsDe = (rdvId?: string): readonly string[] => (rdvId ? appts.find((a) => a.id === rdvId)?.serviceIds ?? [] : []);
  const memoireDe = (d: DossierDEncaissement): string[] =>
    memoireDuDossier(memoire, { clientId: d.clientId, serviceIds: prestationsDe(d.rdvId), rdvId: d.rdvId }, (sid) => { const sv = byId.get(sid); return sv ? nomDuSoinDit(sv) : undefined; });
  const [prixEnCours, setPrixEnCours] = useState<{ reference: string; montant: string; raison: string; portee: PorteeDuPrix } | null>(null);
  const disLePrix = (d: DossierDEncaissement) => {
    if (!prixEnCours || prixEnCours.reference !== d.reference) return;
    const xof = parseInt(prixEnCours.montant.replace(/[^0-9]/g, ''), 10);
    const r = ditLePrix(d, { portee: prixEnCours.portee, prixXof: Number.isFinite(xof) ? xof : NaN, raison: prixEnCours.raison });
    setResultats([r]);
    if (r.ok) setPrixEnCours(null);
  };
  /* Les réglages de la routine serveur et de l'émission seule (O03) : la direction seule, dans `mnd_settings.bureau`. */
  const [reglages] = useSettings();
  const regleLeBureau = (part: NonNullable<Settings['bureau']>) => {
    if (!souverain) return;
    settingsStore.set((prev) => ({ ...prev, bureau: { ...(prev.bureau ?? {}), ...part } }));
  };

  const ouverts = useMemo(() => dossiers.filter((d) => d.boite !== 'fait'), [dossiers]);
  const premiereBoite = (): Boite => boiteOuverte ?? (comptes.find((c) => c.boite !== 'fait' && c.n > 0)?.boite ?? 'pret');
  const [boite, setBoite] = useState<Boite>(premiereBoite);
  useEffect(() => { if (boiteOuverte) setBoite(boiteOuverte); }, [boiteOuverte]);
  const siens = useMemo(() => ouverts.filter((d) => d.boite === boite), [ouverts, boite]);
  const [toutVoir, setToutVoir] = useState(false);
  useEffect(() => { setToutVoir(false); }, [boite]);
  const montres = toutVoir || compact ? siens.slice(0, compact ? 4 : siens.length) : siens.slice(0, CARTES_VISIBLES);
  const prets = dossiersAValiderEnGroupe(dossiers).filter((d) => !(d.gesteSur?.genre === 'envoyer-le-papier' && d.gesteSur.papier === 'facture' && !souverain));
  const [enCours, setEnCours] = useState(false);
  const [resultats, setResultats] = useState<ResultatDuGeste[] | null>(null);
  const francs = (xof: number) => fmtMoney(xof, currency);

  const valideUn = async (d: DossierDEncaissement) => {
    if (!peutValider) { toast('Valider un dossier demande d’ouvrir la Caisse.'); return; }
    setEnCours(true);
    try { setResultats([await applique(d, faits)]); } finally { setEnCours(false); }
  };
  /* L'ÉTAT DIT PAR LA DIRECTION (le garde-fou du 26 décembre 2026) : un
     rendez-vous passé depuis plus de sept jours sans état n'est plus demandé à
     l'équipe ; la direction dit Venue, Absente ou Annulé, et le Carnet l'écrit
     comme la main l'écrirait. */
  const ditLEtat = async (d: DossierDEncaissement, etat: 'honoré' | 'absente' | 'annulé') => {
    if (!direction) { toast('La direction seule dit l’état d’un rendez-vous passé.'); return; }
    if (!d.rdvId) return;
    setEnCours(true);
    try {
      setResultats([await applique({ ...d, gesteSur: { genre: 'noter-l-etat', cle: `etat:${d.rdvId}`, rdvId: d.rdvId, etat, parLaDirection: true, dit: `${d.jour} ${d.heure ?? ''} : la direction dit ${etat}.` } }, faits)]);
    } finally { setEnCours(false); }
  };
  const valideTout = async () => {
    if (!peutValider || !prets.length) return;
    setEnCours(true);
    try { setResultats(await valideEnGroupe(prets, faits)); } finally { setEnCours(false); }
  };
  const tranche = async (d: DossierDEncaissement) => {
    if (!direction) { toast('La direction seule tranche.'); return; }
    if (!d.cleDeDecision) { toast('Ce dossier se règle sur sa pièce.'); return; }
    const mot = await demandeUnTexte({
      quoi: 'Le bureau d’Opale', titre: d.decision?.dit ?? 'Trancher ?', dit: `${d.probleme}. ${d.trouve.join(' ; ')}`,
      etiquette: 'Votre décision, en une phrase', gabarit: 'La facture a raison : le Carnet est à corriger.',
      accepter: 'Trancher', refuser: 'Laisser ouvert',
    });
    if (mot === null) return;
    trancheLeDossier(d.cleDeDecision, mot, d.reference);
    setResultats([{ reference: d.reference, ok: true, dit: `Tranché : « ${mot} ».` }]);
  };
  const confirmeLePrix = (d: DossierDEncaissement) => {
    if (!direction) { toast('La direction seule confirme un prix.'); return; }
    if (!d.cleDeDecision) return;
    trancheLeDossier(d.cleDeDecision, d.decision?.genre === 'prix' ? d.decision.options[0] : 'Prix confirmé', d.reference);
    setResultats([{ reference: d.reference, ok: true, dit: 'Prix confirmé : le dossier passe « prêt », Opale émet la facture sur votre « Valider ».' }]);
  };
  const ouvre = (d: DossierDEncaissement) => {
    if (d.genre === 'collecte') { navigate(d.rdvId ? adresseDeLaVente({ rdv: d.rdvId, collecte: d.reference.slice('enc:collecte:'.length) }) : '/mtn'); return; }
    if (d.pieceId) { navigate(`/factures?id=${d.pieceId}`); return; }
    if (d.rdvId) navigate(VERS.rendezVous(d.rdvId));
  };

  const gestes = (d: DossierDEncaissement) => {
    const voirLaPiece = d.pieceId ? <button type="button" className="bo__btn" onClick={() => ouvre(d)}>{d.genre === 'devis' ? 'Ouvrir le devis' : 'Ouvrir la facture'}</button> : null;
    const voirLeRdv = d.rdvId ? <button type="button" className="bo__btn" onClick={() => navigate(VERS.rendezVous(d.rdvId!))}>Voir le rendez-vous</button> : null;
    switch (d.boite) {
      case 'pret': {
        if (d.genre === 'abonnement') {
          return (<>
            {direction && <button type="button" className="bo__btn bo__btn--plein" data-bo="proposer-la-formule" onClick={() => propose(d)}>Proposer la formule</button>}
            {direction && <button type="button" className="bo__btn" data-bo="pas-pour-elle" onClick={() => void ecarte(d)}>Pas pour elle</button>}
          </>);
        }
        const factureSansDroit = d.gesteSur?.genre === 'envoyer-le-papier' && d.gesteSur.papier === 'facture' && !souverain;
        return (<>
          {d.gesteSur && !factureSansDroit && peutValider && <button type="button" className="bo__btn bo__btn--plein" disabled={enCours} data-bo="valider" onClick={() => void valideUn(d)}>{d.gesteSur.genre === 'noter-l-etat' ? (d.gesteSur.etat === 'honoré' ? 'Passer honoré' : d.gesteSur.etat === 'absente' ? 'Noter absente' : 'Noter annulé') : 'Valider'}</button>}
          {voirLaPiece ?? voirLeRdv}
        </>);
      }
      case 'arbitrage':
        return (<>
          {d.decision?.genre === 'prix' && direction && d.cleDeDecision && <button type="button" className="bo__btn bo__btn--plein" data-bo="confirmer-le-prix" onClick={() => confirmeLePrix(d)}>{d.decision.options[0]}</button>}
          {d.decision?.genre === 'prix' && direction && d.cleDeDecision && d.rdvId && (
            <button type="button" className="bo__btn" data-bo="dire-le-prix" aria-expanded={prixEnCours?.reference === d.reference}
              onClick={() => setPrixEnCours((p) => (p?.reference === d.reference ? null : { reference: d.reference, montant: d.argentXof > 0 ? String(d.argentXof) : '', raison: '', portee: 'rendez-vous' }))}>
              Dire le prix
            </button>
          )}
          {d.decision?.genre === 'prix' && voirLeRdv && <span className="bo__ou">{voirLeRdv}</span>}
          {d.decision?.genre === 'venue' && direction && d.rdvId && (
            <>
              <button type="button" className="bo__btn bo__btn--plein" disabled={enCours} data-bo="dire-venue" onClick={() => void ditLEtat(d, 'honoré')}>Venue</button>
              <button type="button" className="bo__btn" disabled={enCours} data-bo="dire-absente" onClick={() => void ditLEtat(d, 'absente')}>Absente</button>
              <button type="button" className="bo__btn" disabled={enCours} data-bo="dire-annule" onClick={() => void ditLEtat(d, 'annulé')}>Annulé</button>
            </>
          )}
          {d.decision?.genre !== 'prix' && d.decision?.genre !== 'venue' && direction && d.cleDeDecision && <button type="button" className="bo__btn" data-bo="trancher" onClick={() => void tranche(d)}>Trancher</button>}
          {d.decision?.genre !== 'prix' && (voirLaPiece ?? voirLeRdv)}
        </>);
      case 'attend':
        return (<>
          {d.gesteSur?.genre === 'demander-a-l-equipe' && peutValider && <button type="button" className="bo__btn" data-bo="demander" onClick={() => void valideUn(d)}>Demander à l’équipe</button>}
          {voirLaPiece ?? voirLeRdv}
        </>);
      case 'a-verifier':
        return d.genre === 'collecte'
          ? <button type="button" className="bo__btn" data-bo="ranger" onClick={() => ouvre(d)}>{d.rdvId ? 'Ranger sur sa séance' : 'Voir les collectes MTN'}</button>
          : voirLaPiece;
      case 'a-transmettre':
        return (<>
          {d.gesteSur && souverain && <button type="button" className="bo__btn bo__btn--plein" disabled={enCours} data-bo="envoyer" onClick={() => void valideUn(d)}>{d.gesteSur.genre === 'envoyer-le-papier' && d.gesteSur.papier === 'recu' ? 'Envoyer le reçu' : 'Envoyer la facture'}</button>}
          {voirLaPiece}
        </>);
      case 'a-recouvrer':
        return (<>
          {d.clientId && peut('/point') && <button type="button" className="bo__btn" onClick={() => navigate(`/point?client=${encodeURIComponent(d.clientId!)}`)}>Faire le point</button>}
          {voirLaPiece}
        </>);
      default: return null;
    }
  };

  return (
    <section className={`bo${compact ? ' bo--compact' : ''}`} data-bo="bureau" aria-label="Le bureau d’Opale">
      <header className="bo__tete">
        <div className="bo__titres">
          <span className="bo__sur">Opale · les encaissements</span>
          <p className="bo__rapport" data-bo="rapport">{rapport}</p>
        </div>
        <div className="bo__droite">
          {prets.length > 0 && peutValider && (
            <button type="button" className="bo__btn bo__btn--plein" disabled={enCours} data-bo="valider-tout" onClick={() => void valideTout()}>
              {prets.length === 1 ? 'Valider le dossier prêt' : `Valider les ${prets.length} prêts`}
            </button>
          )}
          {souverain && !compact && (
            <div className="bo__reglages" data-bo="reglages">
              <label className="bo__reglage">
                <span>Routine serveur</span>
                <select value={reglages.bureau?.mode ?? 'essai'} data-bo="mode" onChange={(e) => regleLeBureau({ mode: e.target.value as 'essai' | 'actif' | 'eteint' })}>
                  <option value="essai">À l’essai : elle lit, ne touche à rien</option>
                  <option value="actif">Active : les gestes sûrs, seule</option>
                  <option value="eteint">Éteinte</option>
                </select>
              </label>
              <label className="bo__reglage bo__reglage--case">
                <input type="checkbox" data-bo="emission-seule" checked={reglages.bureau?.emissionSeule === true} onChange={(e) => regleLeBureau({ emissionSeule: e.target.checked })} />
                <span>Opale émet seule la facture d’un prix sûr</span>
              </label>
            </div>
          )}
        </div>
      </header>

      <div className="bo__boites" role="group" aria-label="Les boîtes" data-bo="boites">
        {BOITES.filter((b) => b.k !== 'fait').map((b) => {
          const c = comptes.find((x) => x.boite === b.k);
          return (
            <button key={b.k} type="button" aria-pressed={boite === b.k} className={`bo__boite est-${BADGE[b.k]}`} title={b.dit} data-bo-boite={b.k} onClick={() => setBoite(b.k)}>
              <span>{b.nom}</span><b>{c?.n ?? 0}</b>
            </button>
          );
        })}
      </div>

      {resultats && (
        <div className="bo__resultats" role="status" data-bo="resultats">
          {resultats.map((r) => <p key={r.reference} className={r.ok ? 'ok' : 'ko'}>{r.dit}</p>)}
          <button type="button" className="bo__lien" onClick={() => setResultats(null)}>Fermer</button>
        </div>
      )}

      {siens.length === 0
        ? <p className="bo__rien">{BOITES.find((b) => b.k === boite)?.dit} : rien dans cette boîte.</p>
        : (
          <ul className="bo__liste">
            {montres.map((d) => (
              <li key={d.reference} className="bo__carte" data-bo-dossier={d.reference} data-bo-boite-du={d.boite}>
                <span className="bo__jour">{jourCourt(d.jour)}{d.heure ? <small>{d.heure}</small> : null}</span>
                <div className="bo__corps">
                  <p className="bo__qui">
                    {d.clientId && peut('/customers')
                      ? <button type="button" className="bo__nom" onClick={() => navigate(VERS.fiche(d.clientId!))}>{nomDe.get(d.clientId) ?? 'Cliente'}</button>
                      : <span className="bo__nom">{d.clientId ? nomDe.get(d.clientId) ?? 'Cliente' : d.genre === 'collecte' ? 'Payeuse à identifier' : 'Sans fiche'}</span>}
                    <small>{[d.numero, d.libelle].filter(Boolean).join(' · ')}</small>
                  </p>
                  <p className="bo__probleme">{d.probleme}{d.argentXof > 0 ? <span className="bo__argent"> · {francs(d.argentXof)}</span> : null}</p>
                  {!compact && d.trouve.length > 0 && <ul className="bo__trouve">{d.trouve.map((t, i) => <li key={i}>{t}</li>)}</ul>}
                  {!compact && d.decision?.genre === 'prix' && memoireDe(d).length > 0 && (
                    <ul className="bo__memoire" data-bo="memoire" aria-label="Ce que la Maison a déjà tranché">{memoireDe(d).map((t, i) => <li key={i}>{t}</li>)}</ul>
                  )}
                  {!compact && d.fait.length > 0 && <p className="bo__fait">Fait : {d.fait[d.fait.length - 1]}</p>}
                  <p className="bo__proposition">{d.proposition}</p>
                  {!compact && d.genre === 'abonnement' && brouillons.get(d.reference) && (
                    <p className="bo__message" data-bo="message-du-brouillon">{messageDuBrouillon(brouillons.get(d.reference)!, { nomDe: (sid) => { const sv = byId.get(sid); return sv ? nomDuSoinDit(sv) : undefined; }, lienCouronne: 'Ma Couronne' }).replace(' : Ma Couronne', '')}</p>
                  )}
                  {prixEnCours?.reference === d.reference && (
                    <form className="bo__prix" data-bo="prix" onSubmit={(e) => { e.preventDefault(); disLePrix(d); }}>
                      <label className="bo__prix__champ">
                        <span>Le prix, en francs</span>
                        <input inputMode="numeric" autoFocus value={prixEnCours.montant} data-bo="prix-montant" onChange={(e) => setPrixEnCours((p) => (p ? { ...p, montant: e.target.value } : p))} />
                      </label>
                      <label className="bo__prix__champ bo__prix__champ--large">
                        <span>Pourquoi</span>
                        <input value={prixEnCours.raison} data-bo="prix-raison" placeholder="Locks très fines, geste convenu au fauteuil…" onChange={(e) => setPrixEnCours((p) => (p ? { ...p, raison: e.target.value } : p))} />
                      </label>
                      <fieldset className="bo__prix__portees" data-bo="prix-portees">
                        <legend>Jusqu’où il porte</legend>
                        {PORTEES.map((po) => (
                          <label key={po.k} className="bo__prix__portee" title={po.dit}>
                            <input type="radio" name={`portee-${d.reference}`} value={po.k} checked={prixEnCours.portee === po.k} onChange={() => setPrixEnCours((p) => (p ? { ...p, portee: po.k } : p))} />
                            <span>{po.nom}</span>
                          </label>
                        ))}
                      </fieldset>
                      <p className="bo__prix__dit">{PORTEES.find((po) => po.k === prixEnCours.portee)?.dit}</p>
                      <span className="bo__prix__gestes">
                        <button type="submit" className="bo__btn bo__btn--plein" data-bo="prix-garder">Garder ce prix</button>
                        <button type="button" className="bo__btn" onClick={() => setPrixEnCours(null)}>Laisser ouvert</button>
                      </span>
                    </form>
                  )}
                </div>
                <span className={`bo__badge est-${BADGE[d.boite]}`}>{BOITES.find((b) => b.k === d.boite)?.nom}</span>
                <span className="bo__gestes">{gestes(d)}</span>
              </li>
            ))}
          </ul>
        )}
      {!compact && siens.length > CARTES_VISIBLES && (
        <button type="button" className="bo__lien" aria-expanded={toutVoir} onClick={() => setToutVoir((v) => !v)}>{toutVoir ? 'Replier' : `Voir les ${siens.length - CARTES_VISIBLES} autres`}</button>
      )}
      {compact && siens.length > 4 && <button type="button" className="bo__lien" onClick={() => navigate(`/la-journee?bureau=${boite}`)}>Voir les {siens.length - 4} autres à La journée</button>}
    </section>
  );
}
