import { lazy, Suspense, useEffect, useState } from 'react';
import { useStore } from '../../../shared/store';
import { useStaff } from '../../../shared/auth';
import { staffAccessStore } from '../routes/equipe/data';
import { versionDeIaMaison } from '../../../shared/ia-maison';
import { peutDemander, saitLAgentDesRendezVous } from '../../../shared/ia-maison-pur';
import { CHANTIER_DE_L_AGENT } from '../../../shared/agent-des-rendez-vous-pur';
import './agent-des-rendez-vous.css';

/* ══ PERLE, DANS LA BARRE DU HAUT — 18 novembre 2026 ═════════════════════
   « L'agent qu'on vient de créer, je veux que ce soit Perle aussi. C'est Perle
   son nom » (Yéman, le même jour). Perle est l'assistant de la Maison entre
   nous : le Trône la nomme ; devant une cliente, elle ne se nomme pas.
   « Dites-le. C'est posé. » La fenêtre se charge au premier toucher (elle
   porte la carte « Son prochain rituel » et la recherche des clientes).

   ELLE N'APPARAÎT QUE SI : la fonction ia-maison posée connaît le chantier
   (`saitLAgentDesRendezVous`), et la personne y a droit (la direction, ou la
   clientèle et la vente, `peutDemander`).

   DANS « CRÉER » DEPUIS LE 1er DÉCEMBRE 2026 (« La prochaine action », choix
   C03 : l'en-tête garde quatre éléments). Elle s'y appelle « Un rendez-vous en
   une phrase » ; la fenêtre et ses droits ne changent pas. */

const FenetreDeLAgent = lazy(() => import('./FenetreDeLAgent'));

/** Perle sait-elle poser un rendez-vous pour cette personne ? */
export function usePeutPoserEnUnePhrase(): boolean {
  const moi = useStaff();
  const accesTous = useStore(staffAccessStore)[0];
  const mesDomaines = accesTous[moi?.user_id ?? ''] ?? {};
  const [saitFaire, setSaitFaire] = useState(false);
  useEffect(() => {
    let vivant = true;
    void versionDeIaMaison().then((v) => { if (vivant) setSaitFaire(saitLAgentDesRendezVous(v)); });
    return () => { vivant = false; };
  }, []);
  return saitFaire && peutDemander(moi?.role, CHANTIER_DE_L_AGENT, mesDomaines);
}

/** La fenêtre de Perle, chargée au premier toucher. */
export function FenetreEnUnePhrase({ onClose }: { onClose: () => void }) {
  return (
    <Suspense fallback={null}>
      <FenetreDeLAgent onClose={onClose} />
    </Suspense>
  );
}
