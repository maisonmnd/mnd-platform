import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { agendaDeLaMaison, agendaEnCache, horizonDuSite } from '../agenda';
import { LETTRES_DE_LA_SEMAINE, dateDite, grilleDuMois, moisApres, titreDuMois } from '../calendrier-du-site-pur';
import { horlogeAilleurs, momentDuSalon } from '../../../shared/calendrier';
import {
  attentionDuRetour, joursDuSejour, partDuSejour, prochaineSaison, saisonDite, saisonDuJour, sejourDeLAdresse, sejourEcrit, SEJOUR_AU_PLUS_JOURS,
  type ReglageDuRetour, type SejourACotonou,
} from '../../../shared/retour-au-pays-pur';
import './retour.css';

/* ══ LE SÉJOUR À COTONOU — 26 novembre 2026 (« La diaspora, avant les fêtes ») ══
   La page /retour-au-pays/ monte la réservation du site (l'îlot `reserver`)
   et, en tête, ce bloc : la saison du retour (ses dates, la prochaine hors
   saison), puis ses dates de séjour à Cotonou, touchées dans le mois. Le
   calendrier de la réservation ne propose plus que les jours de son séjour,
   aux heures de Cotonou ; le reste (le rituel, la place, son numéro,
   l'acompte) est celui de la réservation, tel quel.

   LE SÉJOUR VIT DANS L'ADRESSE (`?sejour=2026-12-18.2027-01-05`) : le lien
   se partage, et la réservation le lit (`useSejourDuRetour`). Hors de cette
   page, rien ne s'affiche et rien ne change. */

/** La page du retour au pays, quelle que soit la base du site. */
export const estLaPageDuRetour = (): boolean => {
  try { return /\/retour-au-pays\/?$/.test(location.pathname); } catch { return false; }
};

/* ── Le séjour, partagé entre ce bloc et le calendrier ───────────────── */
let sejourCourant: SejourACotonou | null | undefined;
const abonnes = new Set<() => void>();
const lisLeSejour = (): SejourACotonou | null => {
  if (sejourCourant === undefined) {
    try { sejourCourant = estLaPageDuRetour() ? sejourDeLAdresse(location.search) : null; } catch { sejourCourant = null; }
  }
  return sejourCourant;
};
const poseLeSejour = (s: SejourACotonou | null): void => {
  sejourCourant = s;
  try {
    const p = new URLSearchParams(location.search);
    if (s) p.set('sejour', sejourEcrit(s)); else p.delete('sejour');
    const q = p.toString();
    history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}`);
  } catch { /* sans histoire */ }
  abonnes.forEach((f) => f());
};
const abonneAuSejour = (f: () => void): (() => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };
/** Le séjour donné sur la page du retour ; `null` ailleurs, ou avant ses dates. */
export const useSejourDuRetour = (): SejourACotonou | null =>
  useSyncExternalStore(abonneAuSejour, lisLeSejour, () => null);

const plusDeJours = (iso: string, n: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function SejourDuRetour() {
  const [ici] = useState(estLaPageDuRetour);
  const sejour = useSejourDuRetour();
  const [reglage, setReglage] = useState<ReglageDuRetour | undefined>(() => agendaEnCache()?.saisonDuRetour as ReglageDuRetour | undefined);
  useEffect(() => {
    if (!ici) return;
    let vivant = true;
    void agendaDeLaMaison().then((a) => { if (vivant && a) setReglage(a.saisonDuRetour as ReglageDuRetour | undefined); }).catch(() => undefined);
    return () => { vivant = false; };
  }, [ici]);
  const aujourdhui = momentDuSalon().jour;
  const horizon = useMemo(() => horizonDuSite(), []);
  const enCours = saisonDuJour(aujourdhui, reglage);
  const prochaine = enCours ? null : prochaineSaison(aujourdhui, reglage);
  const attention = attentionDuRetour(reglage);
  const acompte = Number(reglage?.acomptePct);

  /* Le mois montré : celui de la saison en cours ou à venir, sinon ce mois-ci. */
  const premierMois = aujourdhui.slice(0, 7);
  const dernierMois = moisApres(premierMois, 8);
  const [mois, setMois] = useState(() => {
    const vise = sejour?.du ?? (enCours ? aujourdhui : prochaine?.du) ?? aujourdhui;
    const m = vise.slice(0, 7);
    return m < premierMois ? premierMois : m > dernierMois ? dernierMois : m;
  });
  /* L'arrivée touchée, en attendant le départ. */
  const [arrivee, setArrivee] = useState<string | null>(null);

  if (!ici) return null;

  const touche = (iso: string) => {
    if (!arrivee) { setArrivee(iso); poseLeSejour(null); return; }
    const du = iso < arrivee ? iso : arrivee;
    const au = iso < arrivee ? arrivee : iso;
    const longueur = Math.round((Date.parse(`${au}T12:00:00Z`) - Date.parse(`${du}T12:00:00Z`)) / 86_400_000);
    setArrivee(null);
    poseLeSejour(longueur > SEJOUR_AU_PLUS_JOURS ? { du, au: plusDeJours(du, SEJOUR_AU_PLUS_JOURS) } : { du, au });
  };
  const efface = () => { setArrivee(null); poseLeSejour(null); };
  const part = sejour ? partDuSejour(sejour, horizon) : null;
  const grille = grilleDuMois(mois);
  const dans = (iso: string): boolean => {
    if (arrivee) return iso === arrivee;
    return !!sejour && iso >= sejour.du && iso <= sejour.au;
  };

  return (
    <section className="sejour-retour" aria-labelledby="sejour-retour-titre">
      <p className="sur">Le retour au pays</p>
      <h3 id="sejour-retour-titre">Votre séjour à Cotonou</h3>
      {enCours && <p className="corps">La saison du retour au pays court {saisonDite(enCours)}. Vos places se réservent d’ici, d’où que vous soyez.</p>}
      {!enCours && prochaine && <p className="corps">La prochaine saison du retour au pays s’ouvre le {dateDite(prochaine.du)}, et court {saisonDite(prochaine)}. Vous pouvez déjà donner vos dates.</p>}
      {attention && <p className="legende avertit">{attention}</p>}
      <p className="legende">{arrivee ? 'Touchez maintenant le jour de votre départ.' : sejour ? 'Vos dates sont posées. Un toucher sur un autre jour les recommence.' : 'Touchez le jour de votre arrivée, puis celui de votre départ.'}</p>

      <div className="mois-du-site sejour-retour__mois">
        <div className="mois-du-site__tete">
          <button type="button" className="mois-du-site__fleche" aria-label="Mois précédent" disabled={mois <= premierMois} onClick={() => setMois(moisApres(mois, -1))}>‹</button>
          <p className="mois-du-site__titre" aria-live="polite">{titreDuMois(mois)}</p>
          <button type="button" className="mois-du-site__fleche" aria-label="Mois suivant" disabled={mois >= dernierMois} onClick={() => setMois(moisApres(mois, 1))}>›</button>
        </div>
        <div className="mois-du-site__semaine" aria-hidden="true">{LETTRES_DE_LA_SEMAINE.map((l, i) => <span key={i}>{l}</span>)}</div>
        <div className="mois-du-site__grille">
          {grille.cases.map((iso, i) => (iso === null
            ? <span key={`v${i}`} className="mois-du-site__vide" />
            : (
              <button type="button" key={iso} disabled={iso < aujourdhui}
                className={`mois-du-site__jour${iso < aujourdhui ? ' est-hors' : ' est-libre'}${dans(iso) ? ' sejour-retour__dans' : ''}${iso === sejour?.du || iso === sejour?.au || iso === arrivee ? ' est-choisi' : ''}`}
                aria-pressed={dans(iso)} aria-label={dateDite(iso)} onClick={() => touche(iso)}>
                <b>{Number(iso.slice(8))}</b>
              </button>
            )))}
        </div>
      </div>

      {sejour && part && (
        <div className="sejour-retour__dit" role="status">
          <p className="corps">Votre séjour : du {dateDite(sejour.du)} au {dateDite(sejour.au)}, {joursDuSejour(sejour)} jours.</p>
          {part.passe && <p className="legende">Ces dates sont passées. Touchez de nouvelles dates.</p>}
          {part.reservable && <p className="legende">Choisissez votre rituel ci-dessous : les places proposées sont celles de votre séjour, du {dateDite(part.reservable.du)} au {dateDite(part.reservable.au)}.{horlogeAilleurs() ? ' Heures de Cotonou.' : ''}</p>}
          {part.plusTard && <p className="legende">Les places du {dateDite(part.plusTard.du)} au {dateDite(part.plusTard.au)} s’ouvrent en ligne le {dateDite(part.plusTard.ouvreLe)}. Revenez ce jour-là, ou écrivez-nous : la Maison note vos dates.</p>}
          {Number.isFinite(acompte) && acompte > 0 && enCours && <p className="legende">Pendant la saison, votre place est tenue par un acompte de {acompte} %, réglé par carte d’où que vous soyez : son lien arrive avec votre confirmation sur WhatsApp.</p>}
          <button type="button" className="btn btn--lien" onClick={efface}>Changer mes dates</button>
        </div>
      )}
    </section>
  );
}
