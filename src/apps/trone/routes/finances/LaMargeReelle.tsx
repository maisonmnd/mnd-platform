/* ══ LA MARGE RÉELLE DE CHAQUE PRESTATION — 2 décembre 2026 ═══════════
   Audit du Trône, point B9, validé par Yéman (« construis ») : la marge par
   prestation dans le Juste Prix et dans la Synthèse, avec les frais réels de
   chaque moyen de paiement ; « À faire » compte les recettes qui manquent.

   Trois morceaux, une seule règle (shared/marge-reelle-pur.ts) :
   · LE JUSTE PRIX (`LaMargeAuJustePrix`) : chaque prestation au prix du
     catalogue, moins sa recette et les frais ; les frais que la Maison paie
     elle-même, moyen par moyen, et la part de chacun sur 90 jours ;
   · LA SYNTHÈSE (`LaMargeDuMois`) : le « Gagné » du mois, prestation par
     prestation, moins ce que leurs recettes ont consommé et les frais. La
     direction seule la lit : la marge est un chiffre de direction ;
   · À FAIRE (`GesteDesRecettes`) : les prestations faites en 90 jours qui
     n'ont pas de recette.

   UNE PRESTATION SANS RECETTE NE COÛTE PAS RIEN : sa ligne dit « recette à
   poser », et seulement ce qui se sait sans elle, « avant produits ». */
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { useServices } from '../../../../shared/catalog';
import { useClients } from '../../../../shared/clients';
import { useSettings } from '../../../../shared/settings';
import { coutMatiereXof, useConsommations, useProduitsStock } from '../../../../shared/stock';
import { useRdvsDeLaMaison, usePiecesDeLaMaison } from '../../../../shared/essai';
import { momentDuSalon } from '../../../../shared/calendrier';
import { splitByWeights } from '../../../../shared/pricing';
import { locksComptes } from '../../../../shared/achats-simples-pur';
import { prestationsFaites } from '../../../../shared/le-stock-pur';
import { tauxDit } from '../../../../shared/frais-de-carte-pur';
import {
  ETAT_DE_LA_RECETTE_DIT, MOYENS_DE_LA_MARGE, etatsDesRecettes, fenetreDuMelange, fraisApresSaisie, margeDuMois,
  margesDuCatalogue, melangeDesMoyens, morceauxDuPrix, recettesAPoser, tauxALaChargeDeLaMaison,
  type EtatDeLaRecette, type MoyenDit, type MoyenReglable,
} from '../../../../shared/marge-reelle-pur';
import { apptNetXof, donneesDesChiffres, useServicesById } from '../clients/_shared';
import { useApprenants, useSubscribers } from '../equipe/data';
import { useEstDirection } from '../_vie';
import { borneDuMois } from './synthese-graphes-pur';
import './marge-reelle.css';

/** Où se posent les recettes : Stock & Achats, onglet « Les soins ». */
export const OU_SE_POSENT_LES_RECETTES = '/home-rituals?onglet=soins';
/** Combien de lignes se lisent avant « toutes ». */
const PREMIERES = 12;

/* ── Les recettes de la branche et les prestations faites en 90 jours ── */
function useLesRecettes() {
  const { branch } = useBranch();
  const [services] = useServices();
  const [consommations] = useConsommations();
  const [fiches] = useProduitsStock();
  const [appts] = useRdvsDeLaMaison();
  /* Le jour du salon, jamais celui du poste. */
  const aujourdhui = momentDuSalon().jour;
  const etats = useMemo(() => etatsDesRecettes(consommations, fiches, branch.id), [consommations, fiches, branch.id]);
  const fois = useMemo(() => prestationsFaites(appts, branch.id, fenetreDuMelange(aujourdhui).du), [appts, branch.id, aujourdhui]);
  /* Le coût d'une recette : `coutMatiereXof` (shared/stock.ts), le même que
     Stock & Achats. `locks` absent : la tête moyenne de la recette. */
  const coutDe = useCallback(
    (serviceId: string, locks?: number) => coutMatiereXof(serviceId, consommations, fiches, branch.id, locks),
    [consommations, fiches, branch.id],
  );
  return { branch, services, appts, aujourdhui, etats, fois, coutDe };
}

/* ── … et les frais que la Maison paie, sur l'encaissé des 90 jours ── */
function useLaMarge() {
  const r = useLesRecettes();
  const { currency } = useBranch();
  const [invoices] = usePiecesDeLaMaison();
  const [apprenants] = useApprenants();
  const [abonnes] = useSubscribers();
  const [settings, setSettings] = useSettings();
  const byId = useServicesById();
  const melange = useMemo(() => {
    const { du, au } = fenetreDuMelange(r.aujourdhui);
    return melangeDesMoyens(donneesDesChiffres({ invoices, appts: r.appts, byId, apprenants, abonnes, branchId: r.branch.id }), du, au, settings);
  }, [invoices, r.appts, byId, apprenants, abonnes, r.branch.id, r.aujourdhui, settings]);
  return { ...r, currency, byId, settings, setSettings, melange };
}

/* ── La barre d'un prix : produits, frais, ce qui reste ── */
function BarreDeLaMarge({ prix, produits, frais }: { prix: number; produits: number; frais: number }) {
  const W = 110;
  const H = 8;
  const m = morceauxDuPrix(prix, produits, frais);
  const pct = (x: number) => Math.round(x * 100);
  return (
    <svg className="tmr-barre" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Produits ${pct(m.produits)} %, frais ${pct(m.frais)} %, marge ${pct(m.reste)} %`}>
      <rect x={0} y={0} width={W} height={H} rx={2} fill="var(--tmr-fond)" />
      <rect x={0} y={0} width={W * m.produits} height={H} fill="var(--tmr-produits)" />
      <rect x={W * m.produits} y={0} width={W * m.frais} height={H} fill="var(--tmr-frais)" />
      <rect x={W * (m.produits + m.frais)} y={0} width={W * m.reste} height={H} fill="var(--tmr-marge)" />
    </svg>
  );
}

function Legende() {
  return (
    <div className="tmr-legende" aria-hidden="true">
      <span><i style={{ background: 'var(--tmr-produits)' }} />produits</span>
      <span><i style={{ background: 'var(--tmr-frais)' }} />frais de paiement</span>
      <span><i style={{ background: 'var(--tmr-marge)' }} />marge</span>
    </div>
  );
}

/** Ce qui manque, dit à la place d'un chiffre. */
const Manque = ({ etat }: { etat: EtatDeLaRecette }) => <span className="tmr-manque">{ETAT_DE_LA_RECETTE_DIT[etat]}</span>;

/* ═══════════ LE JUSTE PRIX ═══════════ */

export function LaMargeAuJustePrix() {
  const m = useLaMarge();
  const navigate = useNavigate();
  const estDirection = useEstDirection();
  const [toutes, setToutes] = useState(false);
  const [voirFrais, setVoirFrais] = useState(false);
  const f = (x: number) => fmtMoney(x, m.currency);
  const taux = m.melange.tauxMoyenPct;

  const lignes = useMemo(
    () => margesDuCatalogue({ prestations: m.services, etats: m.etats, coutDe: (id) => m.coutDe(id), tauxPct: taux, fois: m.fois }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m.services, m.etats, m.fois, taux, m.coutDe],
  );
  const aPoser = recettesAPoser({ prestations: m.services, etats: m.etats, fois: m.fois });
  const avecRecette = lignes.filter((l) => l.margeXof !== null).length;
  const vues = toutes ? lignes : lignes.slice(0, PREMIERES);

  /* La direction pose ce que la Maison paie d'un moyen ; vide, 0 revient. */
  const pose = (id: MoyenReglable, nom: string, saisie: string) => {
    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }
    if (!fraisApresSaisie(id, saisie, m.settings.fraisALaChargeDeLaMaison)) { toast('Un taux de 0 à 10 %, par exemple 1,2.'); return; }
    m.setSettings((x) => ({ ...x, fraisALaChargeDeLaMaison: fraisApresSaisie(id, saisie, x.fraisALaChargeDeLaMaison) ?? x.fraisALaChargeDeLaMaison }));
    toast(saisie.trim() === '' ? `${nom} : la Maison ne paie rien, 0 %.` : `${nom} : la Maison paie ${saisie.trim().replace('.', ',')} %.`);
  };

  return (
    <div className="trf-panel tmr" style={{ padding: '20px 22px', marginBottom: 18 }} data-marge="juste-prix">
      <div className="tmr-tete">
        <div className="trf-panel__title" style={{ marginBottom: 0 }}>La marge réelle de chaque prestation</div>
        <span className="tmr-sous">au prix du catalogue, moins ses produits et les frais de paiement</span>
      </div>

      <div className="tmr-tuiles">
        <div className={`tmr-tuile${avecRecette ? '' : ' tmr-tuile--creux'}`}>
          <span className="tmr-tuile__l">Avec leur recette</span>
          <span className="tmr-tuile__v">{avecRecette}<small>sur {lignes.length}</small></span>
          <span className="tmr-tuile__d">{avecRecette ? 'leur marge réelle se lit ci-dessous' : 'Aucune encore : sans recette, la marge ne se dit pas.'}</span>
        </div>
        <div className={`tmr-tuile${aPoser.combien ? ' tmr-tuile--creux' : ''}`}>
          <span className="tmr-tuile__l">Faites sans recette</span>
          <span className="tmr-tuile__v">{aPoser.combien}<small>sur {aPoser.faites} faites en 90 jours</small></span>
          <span className="tmr-tuile__d">
            {aPoser.combien
              ? <button type="button" className="tmr-lien" onClick={() => navigate(OU_SE_POSENT_LES_RECETTES)}>Poser leurs recettes</button>
              : 'Toutes les prestations faites ont leur recette.'}
          </span>
        </div>
        <div className="tmr-tuile">
          <span className="tmr-tuile__l">Frais à la charge de la Maison</span>
          <span className="tmr-tuile__v">{tauxDit(taux)} %</span>
          <span className="tmr-tuile__d">
            en moyenne sur l’encaissé des 90 derniers jours{' · '}
            <button type="button" className="tmr-lien" onClick={() => setVoirFrais((v) => !v)}>{voirFrais ? 'replier' : 'moyen par moyen'}</button>
          </span>
        </div>
      </div>

      {voirFrais && <LesFraisDeLaMaison m={m} estDirection={estDirection} onPose={pose} />}

      {lignes.length === 0 ? (
        <div className="trf-empty">Aucune prestation à prix fixe au catalogue.</div>
      ) : (
        <>
          <div className="mnd-scroll-x">
            <table className="tmr-table">
              <thead>
                <tr>
                  <th>Prestation</th>
                  <th>Faite · 90 j</th>
                  <th>Prix</th>
                  <th>Produits</th>
                  <th>Frais</th>
                  <th>Marge</th>
                  <th aria-label="Répartition du prix" />
                </tr>
              </thead>
              <tbody>
                {vues.map((l) => (
                  <tr key={l.serviceId} data-recette={l.recette}>
                    <td title={l.nom}>{l.nom}</td>
                    <td>{l.fois || '·'}</td>
                    <td>{f(l.prixXof)}</td>
                    <td>{l.produitsXof === null ? <Manque etat={l.recette} /> : f(l.produitsXof)}</td>
                    <td>{f(l.fraisXof)}</td>
                    <td>
                      {l.margeXof === null ? (
                        <span className="tmr-avant" title="Prix moins frais : la marge partielle, avant les produits de sa recette">
                          avant produits {f(l.avantProduitsXof)}
                        </span>
                      ) : (
                        <span className={l.margeXof < 0 ? 'tmr-perte' : 'tmr-marge'}>
                          {f(l.margeXof)}{l.margePct !== null ? ` · ${l.margePct} %` : ''}
                        </span>
                      )}
                    </td>
                    <td>{l.produitsXof !== null && <BarreDeLaMarge prix={l.prixXof} produits={l.produitsXof} frais={l.fraisXof} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Legende />
          {lignes.length > PREMIERES && (
            <div className="tmr-plus">
              <button type="button" className="tmr-lien" onClick={() => setToutes((v) => !v)}>
                {toutes ? `seulement les ${PREMIERES} premières` : `les ${lignes.length} prestations`}
              </button>
            </div>
          )}
        </>
      )}
      <div className="tmr-note">
        Le prix est celui du catalogue : une prestation qui suit le barème coûte plus ou moins selon la tête, sa
        marge réelle de chaque mois se lit dans la Synthèse. Une recette « selon ses locks » se compte ici sur une tête
        moyenne. Ni les forfaits, ni les prix sur devis : leurs gestes ont leurs propres recettes.
      </div>
    </div>
  );
}

/* ── Les frais que la Maison paie, moyen par moyen ── */
function LesFraisDeLaMaison({ m, estDirection, onPose }: {
  m: ReturnType<typeof useLaMarge>;
  estDirection: boolean;
  onPose: (id: MoyenReglable, nom: string, saisie: string) => void;
}) {
  const partDe = (id: MoyenDit['id']) => m.melange.parts.find((p) => p.moyen === id)?.part ?? 0;
  const pct = (x: number) => (x > 0 && x < 0.005 ? '< 1 %' : `${Math.round(x * 100)} %`);
  return (
    <div className="tmr-frais" data-frais-de-la-maison>
      <div className="tmr-sous" style={{ marginBottom: 4 }}>
        La part de chaque moyen dans l’encaissé du {m.melange.du.split('-').reverse().join('/')} à aujourd’hui, et ce que la Maison
        paie elle-même de ses frais. Les frais ajoutés pour la cliente se règlent dans Paramètres › Paiements.
      </div>
      {MOYENS_DE_LA_MARGE.map((d) => {
        const t = tauxALaChargeDeLaMaison(d.id, m.settings);
        return (
          <div key={d.id} className="tmr-frais__ligne" data-moyen={d.id}>
            <span className="tmr-frais__nom">{d.nom}<span className="tmr-frais__sous">{d.sous}</span></span>
            <span className="tmr-frais__part">{pct(partDe(d.id))}</span>
            <span className="tmr-frais__taux">
              {d.source === 'reglage' && estDirection ? (
                <CaseDuTaux nom={d.nom} valeur={tauxDit(t)} onPose={(s) => onPose(d.id as MoyenReglable, d.nom, s)} />
              ) : (
                <span>{tauxDit(t)}</span>
              )}
              <span>%</span>
            </span>
          </div>
        );
      })}
      {m.melange.inconnuXof > 0 && (
        <div className="tmr-note">
          {fmtMoney(m.melange.inconnuXof, m.currency)} encaissés sans moyen dit (formations, abonnements, rituels réglés sans
          versement inscrit) ne pèsent pas dans le taux.
        </div>
      )}
    </div>
  );
}

/** Une case qui se laisse faire : le brouillon vit jusqu'à la sortie. */
function CaseDuTaux({ nom, valeur, onPose }: { nom: string; valeur: string; onPose: (saisie: string) => void }) {
  const [brouillon, setBrouillon] = useState<string | null>(null);
  return (
    <input
      className="mnd-input"
      inputMode="decimal"
      autoComplete="off"
      value={brouillon ?? valeur}
      aria-label={`${nom}, ce que la Maison paie, en pour cent`}
      onFocus={(e) => { const c = e.currentTarget; setBrouillon(valeur); requestAnimationFrame(() => c.select()); }}
      onChange={(e) => setBrouillon(e.target.value)}
      onBlur={() => { const b = brouillon; setBrouillon(null); if (b !== null && b.trim() !== valeur) onPose(b); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') { setBrouillon(valeur); requestAnimationFrame(() => (e.target as HTMLInputElement).blur()); }
      }}
    />
  );
}

/* ═══════════ LA SYNTHÈSE ═══════════ */

export function LaMargeDuMois({ month, monthName }: { month: string; monthName: string }) {
  const estDirection = useEstDirection();
  const m = useLaMarge();
  const [clients] = useClients();
  const navigate = useNavigate();
  const [toutes, setToutes] = useState(false);
  const f = (x: number) => fmtMoney(x, m.currency);
  const taux = m.melange.tauxMoyenPct;

  const r = useMemo(() => {
    const locksDe = new Map(clients.map((c) => [c.id, locksComptes(c.lockCount)]));
    return margeDuMois({
      rdvs: m.appts, branchId: m.branch.id, mois: month, jusquAu: borneDuMois(month, m.aujourdhui) ?? null,
      /* Le « Gagné » de la porte unique (A10) : le net du rendez-vous. */
      netDe: (a) => apptNetXof(a, m.byId),
      /* Ventilé au prorata des prix du catalogue, comme le chiffre par maison. */
      partage: splitByWeights,
      poidsDe: (id) => m.byId.get(id)?.priceXof ?? 0,
      etats: m.etats,
      coutDe: (id, a) => m.coutDe(id, locksDe.get(a.clientId)),
      tauxPct: taux,
      nomDe: (id) => m.byId.get(id)?.name ?? 'Prestation retirée du catalogue',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, m.appts, m.branch.id, month, m.aujourdhui, m.byId, m.etats, m.coutDe, taux]);

  /* LA MARGE EST UN CHIFFRE DE DIRECTION : la Synthèse garde ses droits, ce
     panneau ne s'ouvre qu'au souverain et au gérant. */
  if (!estDirection) return null;

  const vues = toutes ? r.lignes : r.lignes.slice(0, PREMIERES);
  return (
    <div className="trf-panel tmr" style={{ marginTop: 18 }} data-marge="synthese">
      <div className="tmr-tete">
        <div className="trf-panel__title" style={{ marginBottom: 0 }}>La marge des prestations · {monthName}</div>
        <span className="tmr-sous">le « Gagné » des rituels honorés, moins leurs produits et les frais de paiement</span>
      </div>

      {r.rituels === 0 ? (
        <div className="trf-empty" style={{ marginTop: 12 }}>Aucun rituel honoré en {monthName}, aucune marge à lire.</div>
      ) : (
        <>
          <div className="tmr-tuiles">
            <div className="tmr-tuile">
              <span className="tmr-tuile__l">Gagné sur les rituels</span>
              <span className="tmr-tuile__v">{f(r.gagneXof)}</span>
              <span className="tmr-tuile__d">{r.rituels} rituel{r.rituels > 1 ? 's' : ''} honoré{r.rituels > 1 ? 's' : ''}</span>
            </div>
            <div className={`tmr-tuile${r.mesure.prestations ? '' : ' tmr-tuile--creux'}`}>
              <span className="tmr-tuile__l">Marge réelle</span>
              {r.mesure.prestations ? (
                <>
                  <span className="tmr-tuile__v">{f(r.mesure.margeXof)}</span>
                  <span className="tmr-tuile__d">sur {f(r.mesure.gagneXof)} gagnés par {r.mesure.prestations} prestation{r.mesure.prestations > 1 ? 's' : ''} avec leur recette</span>
                </>
              ) : (
                <>
                  <span className="tmr-tuile__v" style={{ fontSize: 18 }}>Recettes à poser</span>
                  <span className="tmr-tuile__d">Aucune prestation de ce mois n’a sa recette : sa marge ne se dit pas.</span>
                </>
              )}
            </div>
            <div className={`tmr-tuile${r.sansRecette.prestations ? ' tmr-tuile--creux' : ''}`}>
              <span className="tmr-tuile__l">Sans recette</span>
              <span className="tmr-tuile__v">{f(r.sansRecette.gagneXof)}</span>
              <span className="tmr-tuile__d">
                {r.sansRecette.prestations
                  ? <>gagnés par {r.sansRecette.prestations} prestation{r.sansRecette.prestations > 1 ? 's' : ''} ; avant produits {f(r.sansRecette.avantProduitsXof)}.{' '}
                    <button type="button" className="tmr-lien" onClick={() => navigate(OU_SE_POSENT_LES_RECETTES)}>Poser leurs recettes</button></>
                  : 'Toutes les prestations du mois ont leur recette.'}
              </span>
            </div>
          </div>

          <div className="mnd-scroll-x">
            <table className="tmr-table">
              <thead>
                <tr>
                  <th>Prestation</th>
                  <th>Rituels</th>
                  <th>Gagné</th>
                  <th>Produits</th>
                  <th>Frais</th>
                  <th>Marge</th>
                  <th aria-label="Répartition du gagné" />
                </tr>
              </thead>
              <tbody>
                {vues.map((l) => (
                  <tr key={l.serviceId} data-recette={l.recette}>
                    <td title={l.nom}>{l.nom}</td>
                    <td>{l.fois}</td>
                    <td>{f(l.gagneXof)}</td>
                    <td>{l.produitsXof === null ? <Manque etat={l.recette} /> : f(l.produitsXof)}</td>
                    <td>{f(l.fraisXof)}</td>
                    <td>
                      {l.margeXof === null
                        ? <span className="tmr-avant">avant produits {f(l.avantProduitsXof)}</span>
                        : <span className={l.margeXof < 0 ? 'tmr-perte' : 'tmr-marge'}>{f(l.margeXof)}</span>}
                    </td>
                    <td>{l.produitsXof !== null && <BarreDeLaMarge prix={l.gagneXof} produits={l.produitsXof} frais={l.fraisXof} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Legende />
          {r.lignes.length > PREMIERES && (
            <div className="tmr-plus">
              <button type="button" className="tmr-lien" onClick={() => setToutes((v) => !v)}>
                {toutes ? `seulement les ${PREMIERES} premières` : `les ${r.lignes.length} prestations du mois`}
              </button>
            </div>
          )}
          <div className="tmr-note">
            Le « Gagné » est celui du tableau de bord : le net de chaque rituel honoré, ventilé sur ses prestations au prorata
            de leurs prix. La séance d’une formule et la suite d’une série n’apportent rien ce jour-là, mais leurs produits
            comptent. Frais de paiement à la charge de la Maison : {tauxDit(taux)} % en moyenne sur 90 jours, moyen par moyen
            dans le Juste Prix.
            {r.horsPrestationXof > 0 && <> {f(r.horsPrestationXof)} viennent de rendez-vous sans prestation au catalogue.</>}
          </div>
        </>
      )}
    </div>
  );
}

/* ═══════════ À FAIRE ═══════════ */

/** LE GESTE DES RECETTES : les prestations faites en 90 jours sans recette.
    La carte des autres gestes, à la même place ; tenu, il se tait. */
export function GesteDesRecettes() {
  const r = useLesRecettes();
  const navigate = useNavigate();
  const { combien } = recettesAPoser({ prestations: r.services, etats: r.etats, fois: r.fois });
  if (combien === 0) return null;
  return (
    <div className={`trp-af-geste${combien >= 40 ? '' : ' trp-af-geste--moyen'}`} data-geste="recette">
      <span className="trp-af-geste__n">{combien}</span>
      <span className="trp-af-geste__q">prestation{combien > 1 ? 's' : ''} faite{combien > 1 ? 's' : ''} sans recette</span>
      <button type="button" className="trp-btn trp-af-geste__b" onClick={() => navigate(OU_SE_POSENT_LES_RECETTES)}>Poser</button>
      <span className="trp-af-geste__d">ouvre leur marge réelle</span>
    </div>
  );
}
