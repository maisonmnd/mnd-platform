import { Seal } from '../../../ds/components';

/* ══ L'UNIQUE ÉCRAN D'ATTENTE DU TRÔNE — 18 décembre 2026 ═══════════════
   « J'ai deux différentes étapes de vérification : vérification d'accès,
   et la Maison vous reconnaît. J'aimerais que ce soit one step » (Yéman).

   Il y avait deux écrans, dessinés par deux fichiers : la porte
   (`AuthGate`, une carte, « Vérification de vos accès… ») puis le Trône
   (`Shell`, le sceau et un mot, « Un instant, la Maison vous reconnaît. »).
   La porte attend désormais tout ce que le Trône attendait ; il ne reste
   qu'un écran, celui-ci, et les deux fichiers dessinent le même.

   ELLE NE PARAÎT QU'AU BOUT DE 400 ms (`.tr-attente__bloc`, trone.css) : sur
   un appareil déjà venu, la réponse arrive avant, et ce qui va vite ne doit
   rien montrer du tout. */
export function AttenteDeLaMaison({ mot = 'Un instant, la Maison vous reconnaît.' }: { mot?: string }) {
  return (
    <div className="tr-attente">
      <div className="tr-attente__bloc">
        <Seal color="copper" size={40} />
        <div className="tr-attente__nom">Le Trône</div>
        <p className="tr-attente__mot">{mot}</p>
        <div className="tr-attente__filet"><i /></div>
      </div>
    </div>
  );
}
