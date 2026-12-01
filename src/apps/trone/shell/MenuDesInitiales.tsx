import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';

/* ══ SOUS VOS INITIALES — 1er décembre 2026 ═══════════════════════════════
   « La prochaine action », choix C03 : l'en-tête garde quatre éléments
   (Trouver, la cloche, Créer, vos initiales). Dicter, Rechercher (les
   fondateurs seuls), l'empreinte et la sortie passent sous les initiales.

   LE MENU RESTE MONTÉ, CACHÉ : Rechercher et l'empreinte ouvrent leur propre
   fenêtre, qui vit dans leur composant ; démonter le menu à sa fermeture la
   refermerait aussitôt. On le cache donc (`hidden`), on ne le démonte pas. */

const initialesDe = (nom: string): string =>
  nom.trim().split(/[\s.·-]+/).filter(Boolean).slice(0, 2).map((m) => m.charAt(0)).join('').toUpperCase() || '·';

export default function MenuDesInitiales({ nom, onSortir, children }: { nom: string; onSortir: () => void; children?: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return undefined;
    const dehors = (e: MouseEvent) => { if (!racine.current?.contains(e.target as Node)) setOuvert(false); };
    const echap = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    document.addEventListener('mousedown', dehors);
    document.addEventListener('keydown', echap);
    return () => { document.removeEventListener('mousedown', dehors); document.removeEventListener('keydown', echap); };
  }, [ouvert]);

  return (
    <div className="tr-moi" ref={racine}>
      <button
        type="button"
        className="tr-moi__bouton"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        title={nom}
        onClick={() => setOuvert((v) => !v)}
      >
        {initialesDe(nom)}
      </button>
      {/* Un toucher sur une ligne la fait agir, puis le menu se cache. */}
      <div className="tr-moi__menu" role="menu" aria-label={nom} hidden={!ouvert} onClick={() => setOuvert(false)}>
        <div className="tr-moi__nom">{nom}</div>
        {children}
        <button type="button" role="menuitem" className="tr-moi__item tr-moi__sortir" onClick={onSortir}>
          <LogOut size={15} aria-hidden />
          <span>Se déconnecter</span>
        </button>
      </div>
    </div>
  );
}
