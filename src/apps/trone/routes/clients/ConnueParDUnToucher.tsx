import { CANAUX_DE_CONNAISSANCE, CONNUE_PAR_DIT, QUESTION_DU_COMPTOIR, type ConnuePar } from '../../../../shared/connue-par-pur';

/* ══ « COMMENT NOUS AVEZ-VOUS CONNUS ? », D'UN TOUCHER — 1er décembre 2026 ══
   Audit du Trône, point B5. La question est obligatoire sur la fiche neuve
   du registre depuis le 2 novembre 2026 ; elle ne se posait nulle part
   ailleurs. En novembre, douze fiches neuves sur dix-sept sont nées sans
   elle : la cliente de passage (« prénom et téléphone, rien de plus »), le
   site, Ma Couronne, la consultation en ligne. Ici, la même liste fermée en
   puces, FACULTATIVE : un toucher la pose, un second la retire, rien
   n'empêche d'enregistrer. Jamais de texte libre (la règle du 2 novembre :
   rien d'un tiers ne s'écrit sur la fiche). Posée dans le petit formulaire
   de la cliente de passage, et sur « D'où elles viennent » pour rattraper
   les fiches du mois qui n'ont rien dit. */

export function ConnueParDUnToucher({ valeur, onChange, titre = QUESTION_DU_COMPTOIR, compact = false }: {
  valeur: ConnuePar | null | undefined;
  onChange: (k: ConnuePar | null) => void;
  /** Vide : les puces seules (une ligne de tableau les nomme déjà). */
  titre?: string;
  compact?: boolean;
}) {
  return (
    <div role="group" aria-label={titre || QUESTION_DU_COMPTOIR} style={{ display: 'grid', gap: 6 }}>
      {titre && (
        <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)' }}>
          {titre} <span style={{ opacity: 0.75 }}>· facultatif</span>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 4 : 6 }}>
        {CANAUX_DE_CONNAISSANCE.map((k) => (
          <button
            key={k}
            type="button"
            className={`trc-chip ${valeur === k ? 'is-active' : ''}`}
            aria-pressed={valeur === k}
            style={compact ? { padding: '5px 10px' } : undefined}
            onClick={() => onChange(valeur === k ? null : k)}
          >
            {CONNUE_PAR_DIT[k]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Ce que la réponse écrit sur la fiche : la réponse et son jour (le jour du
    salon, jamais celui du poste). Rien quand rien n'a été touché. */
export const reponseDuComptoir = (k: ConnuePar | null | undefined, jourDuSalon: string): { connuePar?: ConnuePar; connueParLe?: string } =>
  (k ? { connuePar: k, connueParLe: jourDuSalon } : {});
