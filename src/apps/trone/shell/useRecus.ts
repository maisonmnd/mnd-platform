import { useMemo } from 'react';
import { useBranch } from '../../../shared/branches';
import {
  automatesDesFils, filsDeLaMaison, tetesDeLaMaison, useFilsArchives, useFilsAutomate, useFilsPrives, useMessagesWa,
} from '../../../shared/conversations';
import { rangeLesBoites } from '../../../shared/rangement-des-boites-pur';
import { useConversationsSupprimees } from '../../../shared/conversations-supprimees';
import { reglageDeLAutomate } from '../../../shared/automate-wa';
import { useDiscussions } from '../../../shared/discussions';
import { useDemandes } from '../../../shared/demandes';
import { useAppelsWa } from '../../../shared/appels-wa';
import { useAppels } from '../../../shared/appels';
import { useSignalements } from '../../../shared/entre-deux';
import { useFamilies } from '../../../shared/clients';
import { boitesDeLaMaison, type Boite, type EnvoiDeLaBoite } from '../../../shared/boite-unique-pur';
import { useRiensARepondre } from '../../../shared/rien-a-repondre';
import { useTriDesMessages } from '../../../shared/tri-des-messages';
import { useConversationsLues } from '../../../shared/conversations-lues';
import { recusDesBoites, type Recu } from '../../../shared/recus-pur';
import { useAutoConfig, useEnvois } from '../routes/equipe/data';
import { useBranchClients } from '../routes/clients/_shared';

/* ══ LES REÇUS, DEPUIS TOUS LES ÉCRANS · 6 novembre 2026 ═══════════════════
   « Je ne remarque jamais quand j'ai de nouveaux messages qui arrivent dans
   la conversation » (Yéman). Le compte des conversations reçues doit se voir
   SANS être sur l'écran des Conversations : sur l'entrée « Conversations »
   de la barre, dans le titre de l'onglet du navigateur, dans la pastille de
   la barre du haut. Ce crochet assemble les MÊMES boîtes que l'écran
   (`boitesDeLaMaison`, mêmes entrées, mêmes clés : c'est par la clé que la
   marque « lu » se partage) et laisse `recus-pur` juger. Il ne sonne pas :
   la seule sonnerie est celle des Conversations.

   LES BOÎTES SERVENT AUSSI À AUJOURD'HUI — 1er décembre 2026 (« La prochaine
   action ») : « Répondre à son message » lit les mêmes boîtes
   (`useLesBoites`). Elles se calculent une fois pour tout l'écran : le
   dernier calcul est gardé tant que ses entrées sont les mêmes objets. */

let dernierCalcul: { entrees: readonly unknown[]; boites: Boite[] } | null = null;
const memesEntrees = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/** LES BOÎTES DE LA MAISON (tiroir des clientes, archivées et supprimées
    retirées), comme les Conversations les rangent. */
export function useLesBoites(): Boite[] {
  const { branch } = useBranch();
  const clients = useBranchClients();
  const [messages] = useMessagesWa();
  const [prives] = useFilsPrives();
  const [archives] = useFilsArchives();
  const [supprimees] = useConversationsSupprimees();
  const [lignesDeLAutomate] = useFilsAutomate();
  const [cfg] = useAutoConfig();
  const { discussions } = useDiscussions();
  const [demandes] = useDemandes();
  const [appelsWa] = useAppelsWa();
  const [appels] = useAppels();
  const signalementsTous = useSignalements();
  const [envois] = useEnvois();
  const [familles] = useFamilies();
  const [riens] = useRiensARepondre();
  const { tri } = useTriDesMessages();

  return useMemo(() => {
    const entrees = [branch.id, clients, messages, prives, archives, supprimees, lignesDeLAutomate, cfg.automateWa, discussions, demandes, appelsWa, appels, signalementsTous, envois, familles, riens, tri];
    if (dernierCalcul && memesEntrees(dernierCalcul.entrees, entrees)) return dernierCalcul.boites;
    const signalements = signalementsTous.filter((s) => !s.branchId || s.branchId === branch.id);
    const tetes = tetesDeLaMaison({ clientes: clients, familles });
    const automates = automatesDesFils(lignesDeLAutomate, reglageDeLAutomate(cfg.automateWa).pauseHeures);
    /* L'heure ne change pas ce qui est reçu : on la lit au moment du calcul, elle n'est pas une dépendance. */
    const fils = filsDeLaMaison(messages, tetes, prives, Date.now(), branch.id, automates).filter((f) => f.tiroir === 'clientes' && !f.prive);
    const boitesBrutes = boitesDeLaMaison({
      fils, discussions, demandes, appelsWa, appels, signalements, envois: envois as unknown as EnvoiDeLaBoite[], clientes: clients, familles,
      maintenant: Date.now(), branchId: branch.id, tiroirs: ['clientes'], riensARepondre: riens, tri,
    });
    /* ARCHIVÉES ET SUPPRIMÉES (18 novembre 2026) : la même règle que l'écran
       (`rangeLesBoites`) ; une discussion rangée ne se compte pas reçue. */
    const boites = rangeLesBoites(boitesBrutes, archives, supprimees).actives;
    dernierCalcul = { entrees, boites };
    return boites;
  }, [branch.id, clients, messages, prives, archives, supprimees, lignesDeLAutomate, cfg.automateWa, discussions, demandes, appelsWa, appels, signalementsTous, envois, familles, riens, tri]);
}

export function useRecus(): Recu[] {
  const boites = useLesBoites();
  const [lues] = useConversationsLues();
  return useMemo(() => recusDesBoites(boites, lues), [boites, lues]);
}
