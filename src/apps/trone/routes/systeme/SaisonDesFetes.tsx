import { useMemo, useState } from 'react';
import { Card, Input } from '../../../../ds/components';
import { Toggle } from '../equipe/ui';
import { useExceptionsHoraires, useSettings } from '../../../../shared/settings';
import {
  anneeDeLaSaison, journeesDeLaSaison, repriseDeLaSaison, saisonLue, type SaisonDesFetes,
} from '../../../../shared/saison-des-fetes-pur';

/* LA SAISON DES FÊTES, AU RÉGLAGE — 29 novembre 2026.

   « Tous les lundis du mois de décembre seront ouverts exceptionnellement.
   Poser ce système comme mode de fonctionnement dans le Trône » (Yéman).
   La carte dit le mode et le laisse régler ; le Trône pose seul, chaque année
   dès le 1er novembre, ses journées dans la liste des journées
   exceptionnelles, juste en dessous (`useSaisonDesFetes`). */

const premier = (n: number) => (n === 1 ? '1er' : String(n));
const HEURE = /^([01]?\d|2[0-3])h([0-5]\d)?$/;

export function SaisonDesFetesCarte() {
  const [settings, setSettings] = useSettings();
  const [exceptions] = useExceptionsHoraires();
  const mode = saisonLue(settings.saisonDesFetes);
  const [heures, setHeures] = useState({ open: mode.lundisDeDecembre.open, close: mode.lundisDeDecembre.close });

  const pose = (patch: (m: SaisonDesFetes) => SaisonDesFetes) =>
    setSettings((s) => ({ ...s, saisonDesFetes: patch(saisonLue(s.saisonDesFetes)) }));

  const aujourdhui = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);
  /* La saison qu'on montre : celle de cette fin d'année (ou de ce janvier), sinon la prochaine. */
  const annee = anneeDeLaSaison(aujourdhui) ?? new Date().getFullYear();
  const lundis = journeesDeLaSaison(annee, { ...mode, actif: true }).filter((j) => j.closed === false).map((j) => Number(j.date.slice(8)));
  const posees = (exceptions ?? []).filter((x) => !x.staffId && x.date >= `${annee}-12-01` && x.date <= `${annee + 1}-01-31`);
  const lundiPose = (j: number) => posees.find((x) => x.date === `${annee}-12-${String(j).padStart(2, '0')}`);

  const garde = (champ: 'open' | 'close') => {
    const v = heures[champ].trim();
    if (!HEURE.test(v)) { setHeures({ ...heures, [champ]: mode.lundisDeDecembre[champ] }); return; }
    pose((m) => ({ ...m, lundisDeDecembre: { ...m.lundisDeDecembre, [champ]: v } }));
  };
  const jour = (champ: 'du' | 'au', brut: string) => {
    const n = Math.round(Number(brut));
    if (!Number.isFinite(n) || n < 1 || n > 31) return;
    pose((m) => ({ ...m, fermeture: { ...m.fermeture, [champ]: n } }));
  };

  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div className="sys-section__title">La saison des fêtes</div>
      <div className="sys-section__cap">
        Chaque année, dès le 1er novembre, le Trône pose ces journées dans la liste ci-dessous.
        La réservation du site, Ma Couronne, WhatsApp et Perle les suivent.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 12 }}>
        <Toggle on={mode.actif} onToggle={() => pose((m) => ({ ...m, actif: !m.actif }))} label={mode.actif ? 'Le mode est actif' : 'Le mode est coupé'} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', opacity: mode.actif ? 1 : 0.5 }}>
          <Toggle on={mode.lundisDeDecembre.actif} onToggle={() => pose((m) => ({ ...m, lundisDeDecembre: { ...m.lundisDeDecembre, actif: !m.lundisDeDecembre.actif } }))} label="Les lundis de décembre ouverts, de" />
          <Input value={heures.open} onChange={(e) => setHeures({ ...heures, open: e.target.value })} onBlur={() => garde('open')} placeholder="08h00" style={{ width: 86, textAlign: 'center' }} aria-label="Ouverture des lundis de décembre" />
          <span className="mnd-muted" style={{ fontSize: 12 }}>à</span>
          <Input value={heures.close} onChange={(e) => setHeures({ ...heures, close: e.target.value })} onBlur={() => garde('close')} placeholder="20h30" style={{ width: 86, textAlign: 'center' }} aria-label="Fermeture des lundis de décembre" />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', opacity: mode.actif ? 1 : 0.5 }}>
          <Toggle on={mode.fermeture.actif} onToggle={() => pose((m) => ({ ...m, fermeture: { ...m.fermeture, actif: !m.fermeture.actif } }))} label="La Maison fermée du" />
          <Input inputMode="numeric" defaultValue={String(mode.fermeture.du)} onBlur={(e) => jour('du', e.target.value)} style={{ width: 56, textAlign: 'center' }} aria-label="Premier jour fermé en janvier" />
          <span className="mnd-muted" style={{ fontSize: 12 }}>au</span>
          <Input inputMode="numeric" defaultValue={String(mode.fermeture.au)} onBlur={(e) => jour('au', e.target.value)} style={{ width: 56, textAlign: 'center' }} aria-label="Dernier jour fermé en janvier" />
          <span style={{ fontSize: 13 }}>janvier, reprise le {premier(repriseDeLaSaison(mode))} janvier.</span>
        </div>

        <div className="mnd-muted" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
          {mode.actif && mode.lundisDeDecembre.actif
            ? <>Décembre {annee} : {lundis.map((j) => {
              const x = lundiPose(j);
              const etat = !x ? 'à poser' : x.closed === false ? 'ouvert' : 'fermé à la main';
              return `lundi ${premier(j)} (${etat})`;
            }).join(', ')}.</>
            : <>Les lundis de décembre restent fermés.</>}
          {' '}Pour garder un lundi fermé, passe-le à « Fermé » dans la liste plutôt que de le retirer : le mode ne le rouvrira pas.
          {' '}Le mode ne touche pas aux journées posées à la main, ni aux congés de l’équipe (Vacances annuelles).
        </div>
      </div>
    </Card>
  );
}
