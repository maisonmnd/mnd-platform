/* ══ LES ABSENCES ET L'ACOMPTE — 1er décembre 2026 (audit B4) ═════════════
   « Un acompte demandé par défaut après deux absences » (proposition validée
   par Yéman). Paramètres › Le rendez-vous & l'acompte : sur combien de mois
   on compte les absences, à partir de combien, et le taux proposé d'office.

   LE TAUX EST SA DÉCISION : il n'a pas de valeur par défaut. Vide, la
   fenêtre du rendez-vous dit les absences sans rien demander de plus que
   les taux de la Maison par prestation. La règle : shared/annulations-pur. */
import { Card } from '../../../../ds/components';
import { useSettings } from '../../../../shared/settings';
import { quiEncaisse } from '../../../../shared/finance';
import { FENETRE_DES_ABSENCES_MOIS, SEUIL_DES_ABSENCES, reglageDesAbsences, type ReglageDesAbsences } from '../../../../shared/annulations-pur';

export function ReglageDesAbsencesCarte() {
  const [settings, setSettings] = useSettings();
  const r = reglageDesAbsences(settings.regleDesAbsences);
  const brut = settings.regleDesAbsences ?? {};
  const change = (patch: Partial<ReglageDesAbsences>) =>
    setSettings((s) => {
      const suivant: ReglageDesAbsences = { ...(s.regleDesAbsences ?? {}), ...patch, modifieLe: new Date().toISOString() };
      const par = quiEncaisse();
      if (par) suivant.modifiePar = par;
      return { ...s, regleDesAbsences: suivant };
    });
  const nombre = (raw: string, min: number, max: number): number | undefined => {
    if (raw.trim() === '') return undefined;
    const n = Math.round(Number(raw));
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : undefined;
  };
  return (
    <Card className="sys-section" style={{ marginTop: 18 }}>
      <div className="sys-section__title">Les absences et l’acompte</div>
      <div className="sys-section__cap">
        Une absence : elle n’est pas venue, sans prévenir (« Absente » à l’annulation). Un report, une annulation
        qu’elle a prévenue ou une annulation de la Maison n’en sont pas. Au seuil, la fenêtre d’un nouveau rendez-vous
        le dit et propose l’acompte d’office ; le comptoir peut le retirer pour cette fois. Le Carnet signale aussi le
        risque d’absence à ce même seuil.
      </div>
      <div className="sys-row">
        <div>
          <div className="sys-row__label">Compter les absences sur</div>
          <div className="sys-row__sub">En mois, jusqu’à aujourd’hui. Par défaut {FENETRE_DES_ABSENCES_MOIS}.</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            className="sys-select" type="number" min={1} max={36} step={1}
            value={brut.fenetreMois ?? ''} placeholder={String(FENETRE_DES_ABSENCES_MOIS)}
            onChange={(e) => change({ fenetreMois: nombre(e.target.value, 1, 36) })}
            style={{ width: 78, textAlign: 'right', fontFamily: 'var(--font-serif)' }}
            aria-label="Compter les absences sur combien de mois"
          />
          <span className="sys-row__value">mois</span>
        </div>
      </div>
      <div className="sys-row">
        <div>
          <div className="sys-row__label">À partir de</div>
          <div className="sys-row__sub">Le nombre d’absences qui déclenche l’acompte. Par défaut {SEUIL_DES_ABSENCES}.</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            className="sys-select" type="number" min={1} max={10} step={1}
            value={brut.seuil ?? ''} placeholder={String(SEUIL_DES_ABSENCES)}
            onChange={(e) => change({ seuil: nombre(e.target.value, 1, 10) })}
            style={{ width: 78, textAlign: 'right', fontFamily: 'var(--font-serif)' }}
            aria-label="Nombre d’absences qui déclenche l’acompte"
          />
          <span className="sys-row__value">absences</span>
        </div>
      </div>
      <div className="sys-row">
        <div>
          <div className="sys-row__label">Acompte proposé ensuite (%)</div>
          <div className="sys-row__sub">
            {r.acomptePct === null
              ? 'Pas encore réglé : c’est la décision de la direction. Vide, aucune prestation ne prend d’acompte de plus ; la fenêtre dit seulement les absences.'
              : `Chaque prestation prend au moins ${r.acomptePct} % ; une prestation dont le taux de la Maison est plus haut garde le sien.`}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            className="sys-select" type="number" min={1} max={100} step={1}
            value={brut.acomptePct ?? ''} placeholder="—"
            onChange={(e) => change({ acomptePct: nombre(e.target.value, 1, 100) })}
            style={{ width: 78, textAlign: 'right', fontFamily: 'var(--font-serif)' }}
            aria-label="Acompte proposé après les absences, en pourcentage"
          />
          <span className="sys-row__value">%</span>
        </div>
      </div>
    </Card>
  );
}
