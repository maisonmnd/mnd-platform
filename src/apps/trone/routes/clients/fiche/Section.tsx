/* ══ LES SECTIONS DE LA FICHE · 1er décembre 2026 ═════════════════════════
   La prochaine action, lot 2, choix C11 : « Les cinq onglets d'aujourd'hui
   deviennent les sections de droite. » Aperçu, Profil, Compte, Parcours et
   Documents ne sont plus des onglets ; RIEN de leur contenu ne disparaît, chaque
   panneau s'est rangé dans une section repliable (voir Customer360).

   CE QUI EST OUVERT SE GARDE, PAR POSTE : la caisse qui vit dans le Compte le
   retrouve ouvert à la fiche suivante, le maître qui ne regarde que Sa couronne
   aussi. Le navigateur le retient (une commodité, pas une donnée : s'il oublie,
   seule Sa couronne s'ouvre). */
import { useCallback, useState, type ReactNode } from 'react';

export type CleDeSection =
  | 'couronne' | 'profil' | 'photos' | 'preferences' | 'avantages' | 'foyer' | 'compte' | 'documents';

const CLE_DU_POSTE = 'mnd_trone_fiche_sections';
const PAR_DEFAUT: CleDeSection[] = ['couronne'];

function lisLesOuvertes(): Set<CleDeSection> {
  try {
    const brut = window.localStorage.getItem(CLE_DU_POSTE);
    if (!brut) return new Set(PAR_DEFAUT);
    const l = JSON.parse(brut) as unknown;
    return new Set(Array.isArray(l) ? (l.filter((x) => typeof x === 'string') as CleDeSection[]) : PAR_DEFAUT);
  } catch {
    return new Set(PAR_DEFAUT);
  }
}

/** Les sections ouvertes, et le geste qui en ouvre ou en ferme une. `ouvre`
    ne referme jamais : il sert aux portes de la fiche (« Sa formule »,
    « Ajoutez un numéro ») qui mènent à un panneau précis. */
export function useSectionsOuvertes(): {
  ouvertes: Set<CleDeSection>;
  bascule: (k: CleDeSection) => void;
  ouvre: (k: CleDeSection) => void;
} {
  const [ouvertes, setOuvertes] = useState<Set<CleDeSection>>(lisLesOuvertes);
  const ecris = (s: Set<CleDeSection>) => {
    try { window.localStorage.setItem(CLE_DU_POSTE, JSON.stringify([...s])); } catch { /* le poste oublie : rien de grave */ }
  };
  const bascule = useCallback((k: CleDeSection) => setOuvertes((avant) => {
    const s = new Set(avant);
    if (s.has(k)) s.delete(k); else s.add(k);
    ecris(s);
    return s;
  }), []);
  const ouvre = useCallback((k: CleDeSection) => setOuvertes((avant) => {
    if (avant.has(k)) return avant;
    const s = new Set(avant);
    s.add(k);
    ecris(s);
    return s;
  }), []);
  return { ouvertes, bascule, ouvre };
}

/** Une section : son titre, ce qu'elle résume à droite (« 186 locks »,
    « rien à recouvrer »), et son contenu, rendu seulement quand elle est
    ouverte (une fiche fermée ne calcule pas ses courbes). */
export function Section({
  cle, titre, resume, ouverte, onBascule, children,
}: {
  cle: CleDeSection;
  titre: string;
  resume?: ReactNode;
  ouverte: boolean;
  onBascule: (k: CleDeSection) => void;
  children: ReactNode;
}) {
  return (
    <section className={`trv-lafiche-pli${ouverte ? ' is-ouverte' : ''}`} id={`fiche-section-${cle}`}>
      <button
        type="button"
        className="trv-lafiche-pli__tete"
        aria-expanded={ouverte}
        aria-controls={`fiche-section-${cle}-corps`}
        onClick={() => onBascule(cle)}
      >
        <span className="trv-lafiche-pli__titre">{titre}</span>
        {resume !== undefined && resume !== null && resume !== '' && <span className="trv-lafiche-pli__resume">{resume}</span>}
        <span className="trv-lafiche-pli__signe" aria-hidden="true">{ouverte ? '–' : '+'}</span>
      </button>
      {ouverte && (
        <div className="trv-lafiche-pli__corps" id={`fiche-section-${cle}-corps`}>
          {children}
        </div>
      )}
    </section>
  );
}
