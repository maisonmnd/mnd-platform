import { NavLink, useLocation } from 'react-router-dom';
import { CalendarDays, Inbox, MessagesSquare, Sun, Users, type LucideIcon } from 'lucide-react';
import { entreeAllumee, type LaBarre } from '../routes/index';

/* ══ LA BARRE DU BAS, POUR TOUS — 1er décembre 2026 ═══════════════════════
   « La prochaine action », choix C02 : « Au téléphone : une barre du bas pour
   tous, avec les cinq entrées. » Elle remplace la barre des gestes des maîtres
   (BarreEquipe, 31 août 2026), qui ne paraissait qu'à eux. Elle tend les
   mêmes portes que le haut de la barre latérale (`laBarre`) : une entrée
   fermée à la personne n'y paraît pas. Téléphone seulement (shell.css) ; cinq
   cases égales, sans défilement de côté.

   « POINTER » RESTE À UN TOUCHER pour un maître : il vit en tête
   d'Aujourd'hui (l'entrée de tous), qui mène à Mon mois (`?pointer=1`). */

const ICONES: Record<string, LucideIcon> = {
  '/': Sun, '/customers': Users, '/demandes': Inbox, '/calendrier': CalendarDays, '/gerard': MessagesSquare,
};
/** Au téléphone, « Conversations » se dit « Messages » (la maquette). */
const MOT_COURT: Record<string, string> = { '/gerard': 'Messages' };

export default function BarreDuBas({ haut: tout, pastilles }: { haut: LaBarre['haut']; pastilles: Record<string, number> }) {
  const { pathname } = useLocation();
  /* CINQ CASES, TOUJOURS (3 décembre 2026) : « Devis en direct » vit dans la
     barre latérale, à côté des Rendez-vous ; au téléphone, il s'ouvre par le
     menu (« Ouvrir le menu »), et la barre garde ses cinq entrées sans
     défilement. */
  const haut = tout.filter((e) => !e.pasAuTelephone);
  if (haut.length === 0) return null;
  return (
    <nav className="tr-barre" aria-label="Les cinq entrées">
      {haut.map((e) => {
        const Icone = ICONES[e.path] ?? Sun;
        const n = pastilles[e.path] ?? 0;
        return (
          <NavLink key={e.path} to={e.vers} end={e.path === '/'} className={() => `tr-barre__it${entreeAllumee(e.path, pathname) ? ' active' : ''}`}>
            <span className="tr-barre__ic">
              <Icone size={17} aria-hidden />
              {n > 0 && <i className="tr-barre__pastille">{n > 99 ? '99+' : n}</i>}
            </span>
            <span className="tr-barre__mot">{MOT_COURT[e.path] ?? e.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
