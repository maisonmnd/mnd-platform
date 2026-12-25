import { appointmentsStore, type Appointment } from '../../../../shared/agenda';
import type { Client } from '../../../../shared/clients';
import type { Service } from '../../../../shared/catalog';
import type { ModelBand, pricingOf } from '../../../../shared/pricing';
import { invoiceTotal, invoicesStore, type Invoice } from '../../../../shared/finance';
import { versementsDejaRecus } from '../../../../shared/terminer-et-regler-pur';
import { lArgentDejaRecu } from '../vente/encaissement-pur';
import { prixAFiger, tarifsDuRituel } from '../clients/_shared';
import { factureAEnvoyer } from '../clients/actions';

/* ══ LA FACTURE D'UN RENDEZ-VOUS HONORÉ, ÉCRITE SANS L'ENVOYER — 25 décembre 2026
   La pièce de « Terminer la séance » (`factureAEnvoyer`, au tarif de sa tête,
   prix figé au premier geste d'argent, acompte et versements d'avant montés
   dessus), écrite seulement si le rendez-vous n'en a pas : la même écriture
   que « Envoyer sa facture » de La journée et que le bureau d'Opale, en un
   seul endroit. Idempotente : un rendez-vous qui a déjà sa facture la rend
   (`deja`). L'ENVOI est un autre geste (la règle du 14 novembre : une facture
   non réglée ne part que sur le oui de la direction). */
export type ContexteTarifaire = {
  byId: Map<string, Service>;
  clients: readonly Client[];
  bands: ModelBand[];
  sets: Parameters<typeof pricingOf>[2];
  categories: Parameters<typeof pricingOf>[3];
  services: readonly Service[];
  produits: readonly { id: string; priceXof: number }[];
};

export function ecrisLaFactureDuRendezVous(a: Appointment, ctx: ContexteTarifaire): { ok: true; inv: Invoice; deja: boolean } | { ok: false; erreur: string } {
  const deja = invoicesStore.get().find((p) => p.apptId === a.id && p.kind === 'facture' && p.status !== 'brouillon');
  if (deja) return { ok: true, inv: deja, deja: true };
  appointmentsStore.set((prev) => prev.map((x) => (x.id === a.id ? { ...x, ...prixAFiger(x, ctx.byId) } : x)));
  const frais = appointmentsStore.get().find((x) => x.id === a.id) ?? a;
  const tarifs = tarifsDuRituel(frais, {
    client: ctx.clients.find((c) => c.id === frais.clientId), bands: ctx.bands, sets: ctx.sets, cats: ctx.categories, byId: ctx.byId, tousServices: ctx.services, produits: ctx.produits,
  });
  const r = factureAEnvoyer(frais, ctx.byId, frais.branchId, tarifs.prixPlein, tarifs.gesteDe);
  if (!r.ok) return r;
  if (!r.deja) {
    const dejaRecu = versementsDejaRecus({ rdvId: frais.id, totalXof: invoiceTotal(r.inv), dejaRecu: lArgentDejaRecu(frais, frais.date) });
    if (dejaRecu.length > 0) {
      const dejaXof = dejaRecu.reduce((t, v) => t + v.amountXof, 0);
      invoicesStore.set((prev) => prev.map((i) => (i.id === r.inv.id ? { ...i, payments: [...(i.payments ?? []), ...dejaRecu], depositCreditXof: (i.depositCreditXof ?? 0) + dejaXof } : i)));
    }
  }
  const inv = invoicesStore.get().find((i) => i.id === r.inv.id) ?? r.inv;
  return { ok: true, inv, deja: r.deja };
}

/** Un brouillon au prix sûr : il devient une facture émise. Rien si ce n'est plus un brouillon. */
export function termineLeBrouillon(pieceId: string): boolean {
  const p = invoicesStore.get().find((i) => i.id === pieceId);
  if (!p || p.status !== 'brouillon') return false;
  invoicesStore.set((prev) => prev.map((i) => (i.id === pieceId && i.status === 'brouillon' ? { ...i, status: 'envoyée' } : i)));
  return true;
}
