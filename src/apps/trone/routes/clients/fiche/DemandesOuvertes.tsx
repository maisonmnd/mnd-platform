/* ══ SES DEMANDES OUVERTES · 1er décembre 2026 ═════════════════════════════
   La prochaine action, lot 2 (la fiche), sur le socle du lot 3 (Demandes) :
   « Demandes ouvertes · N », l'offre, ce qu'elle veut, l'étape en pastille,
   qui s'en occupe et pour quand, et « Ouvrir » vers sa demande. Tant que le
   lot 3 n'a pas atterri, `useDossiers` ne rend rien : la carte le dit en une
   ligne, sans trou. */
import { Link } from 'react-router-dom';
import type { Dossier } from '../../../../../shared/dossiers-pur';
import { NOM_DE_L_ETAPE, NOM_DE_L_OFFRE, QUI_AGIT, VERS, enRetard } from '../../../../../shared/prochaine-action-pur';
import { jourDuRendezVous } from './la-liste';

const PASTILLE: Record<string, string> = { maison: 'trv-pil--faire', cliente: '', personne: 'trv-pil--ok' };

export function DemandesOuvertes({
  dossiers, aujourdhui, maintenant,
}: {
  dossiers: readonly Dossier[];
  aujourdhui: string;
  maintenant: number;
}) {
  return (
    <section className="trv-lafiche-carte trv-dem" aria-label="Demandes ouvertes">
      <span className="trv-sur">Demandes ouvertes · {dossiers.length}</span>
      {dossiers.length === 0 && <span className="trv-dem__rien">Aucune demande ouverte.</span>}
      {dossiers.map((d) => {
        const tard = enRetard(d, maintenant);
        const echeance = d.echeance ? jourDuRendezVous(d.echeance.slice(0, 10), undefined, aujourdhui) : '';
        return (
          <div key={d.id} className="trv-dem__ligne">
            <div className="trv-dem__quoi">
              <span>
                {d.offre && <b>{NOM_DE_L_OFFRE[d.offre]}</b>}
                {d.offre ? ' · ' : ''}{d.titre}{d.pour ? ` · pour ${d.pour}` : ''}
              </span>
              <span className="trv-dem__etat">
                <span className={`trv-pil ${tard ? 'trv-pil--tard' : PASTILLE[QUI_AGIT[d.etape]] ?? ''}`}>{NOM_DE_L_ETAPE[d.etape]}</span>
                <small>{[d.responsable ?? 'À attribuer', echeance].filter(Boolean).join(' · ')}{d.aFaire ? ` · ${d.aFaire}` : ''}</small>
              </span>
            </div>
            <Link className="mnd-btn mnd-btn--sm" to={VERS.demande(d.id)}>Ouvrir</Link>
          </div>
        );
      })}
    </section>
  );
}
