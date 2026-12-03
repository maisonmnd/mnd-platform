/* ══ APRÈS L'ENCAISSEMENT — 3 décembre 2026 (Portes du paiement, V3) ══════
   Ce que « C'est réglé » de la fenêtre « Encaisser le rituel » disait seul, et
   que « Encaissé » de la vente de la Caisse dit désormais aussi : la vente
   reprend la pièce d'un rituel (P9), elle doit donc finir comme la fenêtre.
   Sortis de clients/actions.tsx, pour les deux :
   · L'ACCORD DES NOUVELLES AU COMPTOIR (26 novembre 2026, l'audit, B1) :
     elle est devant vous, la ligne tant que sa fiche n'a pas répondu ;
   · LA PREMIÈRE VISITE (26 novembre 2026, B2) : avant qu'elle parte, son
     prochain rituel se propose ;
   · L'AVIS GOOGLE DE LA PREMIÈRE VENUE (18 août 2026) : le rituel soldé, la
     première pièce de cette tête, la conversation ouverte le mot déjà écrit,
     rien ne part sans la main du comptoir. */
import { cheminDeLaConversation } from '../../../../shared/conversations';
import { prenomDUsage } from '../../../../shared/civilite';
import { invoiceRegleXof, invoicesStore } from '../../../../shared/finance';
import type { Appointment } from '../../../../shared/agenda';
import type { Client } from '../../../../shared/clients';
import { PREMIERE_VISITE_DIT, PREMIERE_VISITE_TITRE } from '../../../../shared/la-deuxieme-visite-pur';
import { autoConfigStore, automationsActiveStore, REVIEW_LINK_DEFAUT } from '../equipe/data';
import { addDaysISO, todayISO } from '../clients/_shared';

export { AccordAuComptoir } from '../clients/AccordDesNouvelles';

/** CE QUI SUIT LE RÈGLEMENT, DIT : sa première visite, ou son prochain
    rendez-vous, une étape à part. */
export function laSuiteDite(premiereVisite: boolean): { titre: string; dit: string } {
  return premiereVisite
    ? { titre: PREMIERE_VISITE_TITRE, dit: PREMIERE_VISITE_DIT }
    : { titre: 'Ensuite : son prochain rendez-vous', dit: 'Une nouvelle étape, à part de ce règlement. Rien n’est posé tant que vous ne le décidez pas.' };
}

/** L'AVIS GOOGLE DE LA PREMIÈRE VENUE — 18 août 2026. « Je veux que mes
    nouvelles clientes de passage laissent un avis Google une fois la
    prestation terminée. » Le moment est celui où le rituel vient d'être
    soldé : on ouvre la conversation avec le message déjà écrit, un seul geste
    pour l'envoyer. Seulement à la PREMIÈRE pièce soldée de cette tête (une
    habituée relancée à chaque passage finirait par ne plus rien laisser),
    jamais quand l'avis sans main des Paramètres est allumé (la fonction
    `avis-google` écrit déjà), jamais pour un rituel d'avant-hier ou plus
    vieux (18 octobre 2026). Rend le chemin de la conversation, ou rien.
    `piecesDuRituel` : les pièces de CE rituel, qui ne comptent pas comme
    « d'avant » (la vente ne pose pas toujours `apptId` sur la sienne). */
export function cheminDeLAvisDeLaPremiereVenue(o: {
  /** Ce passage a soldé le rituel (de l'argent, et plus rien de dû). */
  soldeIci: boolean;
  rituel: Pick<Appointment, 'id' | 'clientId' | 'date' | 'invoiceId'>;
  tete: Pick<Client, 'phone'> & Partial<Client> | undefined;
  piecesDuRituel?: readonly string[];
}): string | undefined {
  if (!o.soldeIci || automationsActiveStore.get()['avis-premiere-venue'] === false) return undefined;
  const tel = (o.tete?.phone ?? '').replace(/\D/g, '');
  const lien = (autoConfigStore.get().reviewLink || REVIEW_LINK_DEFAUT).trim();
  const exclues = new Set(o.piecesDuRituel ?? []);
  /* Les pièces d'AVANT : celles des autres rituels de cette tête. */
  const dejaReglees = invoicesStore.get().filter((i) =>
    i.kind === 'facture' && i.clientId === o.rituel.clientId
    && i.apptId !== o.rituel.id && i.id !== o.rituel.invoiceId && !exclues.has(i.id)
    && invoiceRegleXof(i) > 0).length;
  if (!tel || !lien || dejaReglees > 0 || autoConfigStore.get().avisAuto === true || o.rituel.date < addDaysISO(todayISO(), -1)) return undefined;
  /* Tout le prénom composé (7 novembre 2026). */
  const prenom = prenomDUsage(o.tete as Client | undefined);
  const mot = `Merci pour votre passage à la Maison MND${prenom ? `, ${prenom}` : ''}. `
    + `Si le cœur vous en dit, un avis nous aiderait beaucoup : ${lien}`;
  return cheminDeLaConversation(tel, mot) ?? '/conversations';
}
