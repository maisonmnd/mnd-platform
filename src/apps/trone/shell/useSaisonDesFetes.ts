import { useEffect } from 'react';
import { useAuth } from '../../../shared/auth';
import { exceptionsHorairesStore, useExceptionsHoraires, useSettings } from '../../../shared/settings';
import { documentDescendu } from '../../../shared/sync';
import { gardeLEcriture } from '../../../shared/ecriture-automatique';
import { alignementDeLaSaison, saisonLue } from '../../../shared/saison-des-fetes-pur';

/* LA SAISON DES FÊTES, POSÉE SEULE — 29 novembre 2026.

   Dès le 1er novembre, le Trône pose dans les journées exceptionnelles la
   saison qui vient : les lundis de décembre « Ouvert » à leurs heures, la
   fermeture de janvier. La règle, pure et éprouvée, est
   `alignementDeLaSaison` (shared/saison-des-fetes-pur) ; ici, seulement les
   magasins qu'elle lit et l'écriture qu'elle demande.

   ON N'AGIT QUE SUR DU DESCENDU : les horaires de la Maison et la liste des
   journées doivent être arrivés du serveur. Sur ceux de naissance, la liste
   est vide, et le mode reposerait des journées que la Maison a déjà, ou en a
   retirées. L'écriture passe par la garde des automatismes : idempotente,
   elle n'écrit rien quand la liste porte déjà la saison. */

const jourISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function useSaisonDesFetes(): void {
  const { session } = useAuth();
  const [settings] = useSettings();
  const [exceptions] = useExceptionsHoraires();

  useEffect(() => {
    if (!session) return;
    if (!documentDescendu('mnd_settings') || !documentDescendu('mnd_horaires_exceptions')) return;
    const mode = saisonLue(settings.saisonDesFetes);
    const { ajouter, retirer, modifier } = alignementDeLaSaison({ aujourdhui: jourISO(), mode, exceptions: exceptions ?? [] });
    if (ajouter.length === 0 && retirer.length === 0 && modifier.length === 0) return;
    const aRetirer = new Set(retirer);
    const heures = new Map(modifier.map((m) => [m.id, m]));
    gardeLEcriture('saison des fêtes', exceptionsHorairesStore).set((prev) => {
      const liste = (prev ?? []).filter((x) => !aRetirer.has(x.id)).map((x) => {
        const h = heures.get(x.id);
        return h ? { ...x, open: h.open, close: h.close } : x;
      });
      /* Relu au moment d'écrire : une date qu'un autre geste vient de poser
         ne reçoit rien. */
      const prises = new Set(liste.filter((x) => !x.staffId).map((x) => x.date));
      return [...liste, ...ajouter.filter((j) => !prises.has(j.date))];
    });
  }, [session, settings.saisonDesFetes, exceptions]);
}
