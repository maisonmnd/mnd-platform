import { useEffect, useMemo, useState } from 'react';
import {
  agendaDeLaMaison, creneauxOccupes, heuresLibres, horizonDuSite, placesEnLigne,
  type AgendaDeLaMaison,
} from '../revelateur/agenda';
import type { CarteDesPlaces, CreneauOccupe } from '../../shared/agenda-pur';

/* ══ SA PROPRE DATE — 3 décembre 2026 ══════════════════════════════════════
   « Dans le devis direct, votre place ou quand venez-vous : donner la
   possibilité au client de choisir sa propre date » (Yéman, sur la capture
   de « Quand venez-vous ? », qui n'offrait que la place proposée).

   LE MÊME CALENDRIER QUE LE SITE. Les heures libres se lisent comme sur
   maisonmnd.com, par la clé publique et rien d'autre (`agendaDeLaMaison`,
   `creneauxOccupes`, `placesEnLigne`, puis `heuresLibres`) : les jours
   fermés, les murs, les fauteuils, les deux têtes chez Team, 08:30 au plus
   tôt, la même borne de réservation. Pour la durée de SON rituel : les
   prestations de son devis (le modèle retenu et ses options), sa tête.

   CET ÉCRAN PROPOSE ; LE SERVEUR DISPOSE. La place choisie est tenue sur le
   devis (la fonction devis-en-direct la reçoit), puis l'équipe pose la
   séance au Trône (« Planifier la séance »), qui juge l'agenda à nouveau. */

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** « 10 h », « 10 h 30 » : une heure du calendrier, comme la Maison l'écrit. */
export const heureDite = (hhmm: string): string => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  return `${Number(m[1])} h${m[2] === '00' ? '' : ` ${m[2]}`}`;
};

type Lecture = { agenda: AgendaDeLaMaison; occupes: CreneauOccupe[]; places: CarteDesPlaces } | 'panne' | null;

export function SaPropreDate({ branchId, serviceIds, lourde, jour, heure, onChoisit }: {
  branchId: string;
  /** Les prestations de son devis : le modèle retenu, ses options. */
  serviceIds: readonly string[];
  /** Sa tête : 150 locks ou plus. */
  lourde: boolean;
  jour: string;
  heure: string;
  onChoisit: (jour: string, heure: string) => void;
}) {
  const horizon = useMemo(() => horizonDuSite(), []);
  const [lu, setLu] = useState<Lecture>(null);
  useEffect(() => {
    let vivant = true;
    void (async () => {
      try {
        const agenda = await agendaDeLaMaison(branchId || undefined);
        if (!agenda) { if (vivant) setLu('panne'); return; }
        const [occupes, places] = await Promise.all([
          creneauxOccupes(agenda.branchId, horizon.du, horizon.au),
          placesEnLigne(agenda.branchId, horizon.du, horizon.au),
        ]);
        if (vivant) setLu({ agenda, occupes, places });
      } catch {
        if (vivant) setLu('panne');
      }
    })();
    return () => { vivant = false; };
  }, [branchId, horizon.du, horizon.au]);

  /* Les heures libres de chaque jour de l'horizon, pour SA durée. */
  const libres = useMemo(() => {
    const out = new Map<string, string[]>();
    if (!lu || lu === 'panne' || serviceIds.length === 0) return out;
    for (const iso of horizon.jours) {
      const hs = heuresLibres({ agenda: lu.agenda, dateIso: iso, serviceIds: [...serviceIds], occupes: lu.occupes, places: lu.places, lourde }).map((x) => x.heure);
      if (hs.length) out.set(iso, hs);
    }
    return out;
  }, [lu, serviceIds, horizon.jours, lourde]);

  /* Les mois de l'horizon ; on s'ouvre sur celui du premier jour libre. */
  const mois = useMemo(() => [...new Set(horizon.jours.map((j) => j.slice(0, 7)))], [horizon.jours]);
  const [iMois, setIMois] = useState(0);
  useEffect(() => {
    const premier = horizon.jours.find((j) => libres.has(j));
    if (premier) setIMois(Math.max(0, mois.indexOf(premier.slice(0, 7))));
  }, [libres, horizon.jours, mois]);

  if (lu === null) return <p className="dv-doux dv-petit">La Maison regarde ses places libres…</p>;
  if (lu === 'panne') return <p className="dv-doux dv-petit">Les places libres ne se lisent pas pour l’instant. Choisissez parmi celles proposées, ou écrivez à la Maison.</p>;
  if (libres.size === 0) return <p className="dv-doux dv-petit">Aucune place libre pour ce rituel dans les semaines qui viennent. Écrivez à la Maison : elle vous en trouve une.</p>;

  const cle = mois[iMois] ?? mois[0];
  const [an, mm] = cle.split('-').map(Number);
  const premierDuMois = new Date(Date.UTC(an, mm - 1, 1));
  /* Lundi d'abord : la Maison compte sa semaine ainsi. */
  const decalage = (premierDuMois.getUTCDay() + 6) % 7;
  const nbJours = new Date(Date.UTC(an, mm, 0)).getUTCDate();
  const cases: (string | null)[] = [...Array(decalage).fill(null), ...Array.from({ length: nbJours }, (_, i) => `${cle}-${String(i + 1).padStart(2, '0')}`)];

  return (
    <div className="dv-cal dv-mois" aria-label="Choisir mon jour">
      <div className="dv-mois-tete">
        <button type="button" className="dv-fleche" aria-label="Mois précédent" disabled={iMois === 0} onClick={() => setIMois((i) => Math.max(0, i - 1))}>‹</button>
        <span className="dv-mois-nom">{MOIS[mm - 1]} {an}</span>
        <button type="button" className="dv-fleche" aria-label="Mois suivant" disabled={iMois >= mois.length - 1} onClick={() => setIMois((i) => Math.min(mois.length - 1, i + 1))}>›</button>
      </div>
      <div className="dv-grille" role="grid">
        {LETTRES.map((l, i) => <span key={`l${i}`} className="dv-grille-l" aria-hidden="true">{l}</span>)}
        {cases.map((iso, i) => {
          if (!iso) return <span key={`v${i}`} />;
          const ouvert = libres.has(iso);
          const pris = iso === jour;
          return (
            <button key={iso} type="button" className={`dv-case${pris ? ' pris' : ''}`} disabled={!ouvert} aria-pressed={pris}
              aria-label={`${Number(iso.slice(8))} ${MOIS[mm - 1]}${ouvert ? '' : ', complet ou fermé'}`}
              onClick={() => onChoisit(iso, '')}>
              {Number(iso.slice(8))}
            </button>
          );
        })}
      </div>
      {jour && libres.has(jour) && (
        <div className="dv-heures">
          {libres.get(jour)!.map((h) => (
            <button key={h} type="button" className={heure === h ? 'dv-heure pris' : 'dv-heure'} aria-pressed={heure === h} onClick={() => onChoisit(jour, h)}>
              {heureDite(h)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
