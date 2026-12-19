import { useEffect, useMemo, useState } from 'react';
import { Card, Input, Select, toast } from '../../../../ds/components';
import { Toggle } from '../equipe/ui';
import { useBranch } from '../../../../shared/branches';
import { useOffers } from '../../../../shared/offers';
import { useAppointments } from '../../../../shared/agenda';
import { jourCourtAn } from '../../../../shared/calendrier';
import { useEstDirection } from '../_vie';
import { isoDuJour, jourDeLaSemaine, laPlageDite, occupationDuJour, placesRestantes } from '../../../../shared/offres-pur';
import {
  BORNES_DES_PLACES, CODE_DES_PLACES, HEURES_DE_LA_PLAGE, ID_DES_PLACES, JOURS_REGLABLES, borne, finParDefaut, heureReglee,
  offresApresLeReglage, refusDeLaPlage, reglageDesPlaces,
  type ReglageDesPlaces,
} from '../clients/places-au-trone-pur';

/* ══ LES PLACES LIMITÉES, LEUR RÉGLAGE · 4 novembre 2026 ═══════════════════
   « J'aimerais avoir les jours des 15 % réglables sur le Trône avec le nombre
   de places » (Yéman ; maquette « Places limitées » AhFRNqiggFoaiR725iKSQe,
   « construis »). L'allumage, les jours (mardi à samedi), les places par jour
   (1 à 10), les jours à l'avance (1 à 60) et le pourcentage (5 à 50) s'écrivent
   sur l'offre `of-places-limitees` du magasin des offres, jamais en dur. Si
   l'offre n'existe pas encore, le premier enregistrement la crée avec les
   défauts et les gestes de l'ancienne offre du mercredi (offresApresLeReglage).

   LES HEURES · 18 décembre 2026. « Change l'offre de saison de mardi à
   vendredi à 2 jours le mercredi et le samedi de 16h à 18h » (Yéman). Deux
   menus, « de » et « à », bornent l'heure où le rendez-vous COMMENCE (`de`
   comprise, `à` exclue) ; « Toute la journée » retire la plage. Un début qui
   n'est pas avant la fin est refusé, jamais écrit. La carte dit aussi
   « seulement un jour vide » tel que l'offre le porte, sans plus le forcer.

   Réservé à la direction, comme les autres réglages sensibles : le reste du
   personnel le lit, ses commandes sont grisées. */

const NOMS: Record<string, string> = { Mar: 'Mardi', Mer: 'Mercredi', Jeu: 'Jeudi', Ven: 'Vendredi', Sam: 'Samedi' };

/** « 16 h », « 16 h 30 », pour les menus. */
const heureLue = (hhmm: string): string => {
  const [h, m] = hhmm.split(':');
  return m && m !== '00' ? `${Number(h)} h ${m}` : `${Number(h)} h`;
};

/** Un nombre qui se tape en entier, puis se borne : le valider à chaque
    frappe ferait de « 14 » un « 1 » ramené au minimum avant le « 4 ». */
function ChampNombre({ valeur, min, max, suffixe, libelle, actif, onValide }: {
  valeur: number; min: number; max: number; suffixe: string; libelle: string; actif: boolean; onValide: (n: number) => void;
}) {
  const [saisie, setSaisie] = useState(String(valeur));
  useEffect(() => { setSaisie(String(valeur)); }, [valeur]);
  const valide = () => {
    const n = borne(saisie.replace(/[^0-9]/g, ''), { min, max }, valeur);
    setSaisie(String(n));
    if (n !== valeur) onValide(n);
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={saisie}
        disabled={!actif}
        aria-label={libelle}
        onChange={(e) => setSaisie(e.target.value)}
        onBlur={valide}
        onKeyDown={(e) => { if (e.key === 'Enter') valide(); }}
        style={{ width: 84, textAlign: 'center', ...(actif ? {} : { cursor: 'not-allowed' }) }}
      />
      <span className="mnd-muted" style={{ fontSize: 12 }}>{suffixe}</span>
    </span>
  );
}

/** La valeur du menu « de » quand la plage posée ne se lit pas : jamais écrite. */
const PLAGE_ILLISIBLE = 'illisible';

/** Les heures d'un menu, l'heure posée comprise même hors de la grille. */
const heuresDuMenu = (liste: readonly string[], posee: string): string[] =>
  posee && !liste.includes(posee) ? [...liste, posee].sort() : [...liste];

export function CartePlacesLimitees() {
  const estDirection = useEstDirection();
  const { branch } = useBranch();
  const [offres, setOffres] = useOffers();
  const [rdvs] = useAppointments();
  const r = reglageDesPlaces(offres);

  const ecris = (changes: Partial<ReglageDesPlaces>, dit: string) => {
    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }
    setOffres((prev) => offresApresLeReglage(prev, changes, { branchId: branch?.id ?? '' }));
    toast(dit);
  };
  const basculeJour = (j: string) => {
    const jours = r.jours.includes(j) ? r.jours.filter((x) => x !== j) : [...r.jours, j];
    ecris({ jours }, r.jours.includes(j)
      ? `${NOMS[j]} décoché : plus de places ce jour-là.`
      : r.jourVide ? `${NOMS[j]} coché : ses places s’ouvrent les jours vides.` : `${NOMS[j]} coché : ses places s’ouvrent.`);
  };

  /* LES JOURS QUI S'OUVRENT, d'après le carnet : ce que le site, Ma Couronne
     et le comptoir montrent en ce moment. Les places se comptent par jour,
     la plage d'heures n'y change rien. */
  const aujourdhui = isoDuJour(new Date());
  const apercu = useMemo(() => {
    const o = offresApresLeReglage(offres, {}, { branchId: branch?.id ?? '' }).find((x) => x.id === ID_DES_PLACES);
    if (!o || !o.active) return [];
    const jours: { iso: string; reste: number }[] = [];
    for (let k = 0; k <= r.horizon; k += 1) {
      const d = new Date(`${aujourdhui}T12:00:00`);
      d.setDate(d.getDate() + k);
      const iso = isoDuJour(d);
      if (!r.jours.includes(jourDeLaSemaine(iso) ?? '')) continue;
      const reste = placesRestantes(o, iso, occupationDuJour(o, rdvs, iso, { branchId: o.branchId || branch?.id }), aujourdhui);
      if (reste !== null) jours.push({ iso, reste });
    }
    return jours;
  }, [offres, rdvs, r.horizon, r.jours, aujourdhui, branch?.id]);
  const ouverts = apercu.filter((j) => j.reste > 0);

  /* LA PLAGE D'HEURES (18 décembre 2026). Les menus montrent la plage posée,
     remise en `HH:MM` ; « Toute la journée » quand l'offre n'en porte pas. */
  const plageDite = r.heures ? laPlageDite({ heuresDeLaVenue: r.heures }) : '';
  const deSaisi = r.heures ? heureReglee(r.heures.de) : '';
  const aSaisi = r.heures ? heureReglee(r.heures.a) : '';
  /* UNE PLAGE POSÉE MAIS ILLISIBLE (18 décembre 2026) ne se montre pas en
     « Toute la journée » : elle ne remise personne. Le menu « de » le dit
     (« Plage illisible ») ; « Toute la journée » la retire, une heure la
     repose. */
  const plageIllisible = !!r.heures && !plageDite;
  const posePlage = (de: string, a: string) => {
    const refus = refusDeLaPlage({ de, a });
    if (refus) { toast(refus); return; }
    ecris({ heures: { de, a } }, `Remise ${laPlageDite({ heuresDeLaVenue: { de, a } })}.`);
  };
  const choisisDe = (de: string) => {
    if (!de) { ecris({ heures: null }, 'Toute la journée : l’heure du rendez-vous ne compte plus.'); return; }
    posePlage(de, plageIllisible ? (aSaisi > de ? aSaisi : finParDefaut(de)) : (aSaisi || finParDefaut(de)));
  };
  const choisisA = (a: string) => { posePlage(deSaisi, a); };
  const parJour = r.jourVide ? 'par jour vide' : 'par jour';

  return (
    <Card className="sys-section" style={{ marginTop: 18 }} data-places="reglages">
      <div className="sys-section__title">Places limitées</div>
      <div className="sys-section__cap" style={{ maxWidth: 680 }}>
        {r.jourVide ? 'Un jour encore vide' : 'Chaque jour coché'} ouvre {r.places} place{r.places > 1 ? 's' : ''} à −{r.pct} %{plageDite ? `, ${plageDite},` : ''} sur
        les shampoings, les lavages et les soins ({r.gestes} geste{r.gestes > 1 ? 's' : ''}). Le site les décompte : « Remise : il reste 3 places »,
        « il reste 2 places », « il reste une place », puis plus rien ce jour-là.
        {r.jourVide ? ' Une réservation au plein tarif ferme les places restantes ; une place prise est gardée.' : ' Une place prise est gardée.'}
        {' '}La remise se pose d’elle-même avec la place, sans code à taper (code interne {CODE_DES_PLACES}). Une seule remise :
        jamais pour une cliente aux prix convenus, abonnée ou qui a déjà une remise ; le Rituel Sówà™ n’en prend aucune.
      </div>
      <div className="mnd-muted" style={{ fontSize: 12, lineHeight: 1.55, maxWidth: 680, marginTop: 4 }}>
        Le site, Ma Couronne, la fenêtre du rendez-vous et la Caisse lisent ce réglage : un changement vaut partout.
        {!r.existe && ' L’offre n’est pas encore posée : le premier réglage la crée, éteinte tant que vous ne l’allumez pas.'}
        {!estDirection && ' Ce réglage appartient à la direction.'}
      </div>

      <div className="sys-row">
        <div>
          <div className="sys-row__label">La remise des places limitées</div>
          <div className="sys-row__sub">
            {r.active
              ? (r.jourVide ? 'Allumée : les jours vides ouvrent leurs places.' : 'Allumée : les jours cochés ouvrent leurs places.')
              : 'Éteinte : aucune place ne s’ouvre, nulle part.'}
          </div>
        </div>
        <Toggle
          on={r.active}
          onToggle={() => ecris({ active: !r.active }, r.active
            ? 'Places limitées éteintes : plus aucune remise de ce genre.'
            : r.jourVide ? 'Places limitées allumées : les jours vides ouvrent leurs places.' : 'Places limitées allumées : les jours cochés ouvrent leurs places.')}
        />
      </div>

      <div className="sys-row" style={{ alignItems: 'flex-start' }}>
        <div>
          <div className="sys-row__label">Les jours</div>
          <div className="sys-row__sub">
            {r.jours.length === 0 ? 'Aucun jour coché : la remise ne se pose nulle part.'
              : r.jourVide ? 'Seulement un jour où personne d’autre n’a réservé.' : 'Chaque jour coché, même s’il a déjà des rendez-vous.'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }} role="group" aria-label="Les jours des places limitées">
          {JOURS_REGLABLES.map((j) => (
            <button
              key={j}
              type="button"
              className={`sys-acces__chip${r.jours.includes(j) ? ' is-on' : ''}`}
              aria-pressed={r.jours.includes(j)}
              disabled={!estDirection}
              style={!estDirection ? { cursor: 'not-allowed' } : undefined}
              onClick={() => basculeJour(j)}
            >
              {NOMS[j]}
            </button>
          ))}
        </div>
      </div>

      <div className="sys-row" style={{ alignItems: 'flex-start' }} data-places="heures">
        <div>
          <div className="sys-row__label">Les heures</div>
          <div className="sys-row__sub">
            {!r.heures ? 'Toute la journée : l’heure du rendez-vous ne compte pas.'
              : plageDite ? `Un rendez-vous qui commence ${plageDite}. Hors de la plage, plein tarif.`
                : 'Plage illisible : aucune heure ne prend la remise. Choisissez-la de nouveau.'}
          </div>
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }} role="group" aria-label="Les heures des places limitées">
          <Select
            value={plageIllisible ? PLAGE_ILLISIBLE : deSaisi}
            disabled={!estDirection}
            aria-label="Début de la plage"
            onChange={(e) => choisisDe(e.target.value)}
            style={!estDirection ? { cursor: 'not-allowed' } : undefined}
          >
            {plageIllisible && <option value={PLAGE_ILLISIBLE} disabled>Plage illisible</option>}
            <option value="">Toute la journée</option>
            {heuresDuMenu(HEURES_DE_LA_PLAGE.slice(0, -1), deSaisi).map((h) => <option key={h} value={h}>de {heureLue(h)}</option>)}
          </Select>
          {r.heures && (
            <Select
              value={aSaisi}
              disabled={!estDirection}
              aria-label="Fin de la plage"
              onChange={(e) => choisisA(e.target.value)}
              style={!estDirection ? { cursor: 'not-allowed' } : undefined}
            >
              {!aSaisi && <option value="" disabled>Fin illisible</option>}
              {heuresDuMenu(HEURES_DE_LA_PLAGE.slice(1), aSaisi).map((h) => <option key={h} value={h}>à {heureLue(h)}</option>)}
            </Select>
          )}
        </span>
      </div>

      <div className="sys-row">
        <div>
          <div className="sys-row__label">Places par jour</div>
          <div className="sys-row__sub">De {BORNES_DES_PLACES.places.min} à {BORNES_DES_PLACES.places.max}. À la dernière, la remise disparaît de ce jour-là.</div>
        </div>
        <ChampNombre
          valeur={r.places} min={BORNES_DES_PLACES.places.min} max={BORNES_DES_PLACES.places.max}
          suffixe={r.places > 1 ? 'places' : 'place'} libelle="Places par jour" actif={estDirection}
          onValide={(n) => ecris({ places: n }, `${n === 1 ? 'Une place' : `${n} places`} ${parJour}, à −${r.pct} %.`)}
        />
      </div>

      <div className="sys-row">
        <div>
          <div className="sys-row__label">Jours à l’avance</div>
          <div className="sys-row__sub">De {BORNES_DES_PLACES.horizon.min} à {BORNES_DES_PLACES.horizon.max}. Au-delà, un jour n’ouvre pas encore ses places.</div>
        </div>
        <ChampNombre
          valeur={r.horizon} min={BORNES_DES_PLACES.horizon.min} max={BORNES_DES_PLACES.horizon.max}
          suffixe="jours" libelle="Jours à l’avance" actif={estDirection}
          onValide={(n) => ecris({ horizon: n }, `Les places s’ouvrent ${n} jours à l’avance.`)}
        />
      </div>

      <div className="sys-row">
        <div>
          <div className="sys-row__label">Le pourcentage</div>
          <div className="sys-row__sub">De {BORNES_DES_PLACES.pct.min} à {BORNES_DES_PLACES.pct.max} %. Le net monte au millier, comme tous les codes : pas de monnaie.</div>
        </div>
        <ChampNombre
          valeur={r.pct} min={BORNES_DES_PLACES.pct.min} max={BORNES_DES_PLACES.pct.max}
          suffixe="%" libelle="Le pourcentage" actif={estDirection}
          onValide={(n) => ecris({ pct: n }, `La remise des places passe à −${n} %.`)}
        />
      </div>

      {r.active && r.existe && (
        <div className="mnd-muted" style={{ fontSize: 12, lineHeight: 1.6, marginTop: 10, maxWidth: 680 }} data-places="apercu">
          {ouverts.length === 0
            ? `Dans les ${r.horizon} jours à venir, aucun jour${r.jourVide ? ' vide' : ''} n’a de place ouverte en ce moment.`
            : <>Ouverts en ce moment{plageDite ? `, ${plageDite}` : ''} : {ouverts.slice(0, 8).map((j) => `${jourCourtAn(j.iso)}, ${j.reste === 1 ? 'une place' : `${j.reste} places`}`).join(' · ')}{ouverts.length > 8 ? ` · et ${ouverts.length - 8} autres` : ''}.</>}
        </div>
      )}
    </Card>
  );
}
