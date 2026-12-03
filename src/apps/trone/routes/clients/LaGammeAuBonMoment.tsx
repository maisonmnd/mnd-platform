import { useMemo } from 'react';
import { fmtMoney } from '../../../../shared/currency';
import type { Appointment } from '../../../../shared/agenda';
import { useAppointments } from '../../../../shared/agenda';
import { estArchivee, useProducts, useServices } from '../../../../shared/catalog';
import { useClients, useFamilies } from '../../../../shared/clients';
import { estMineur } from '../../../../shared/clients-pur';
import { payerClientIdOf } from '../../../../shared/accounts';
import { useInvoices } from '../../../../shared/finance';
import { useConsommations, useMouvementsStock, useProduitsStock } from '../../../../shared/stock';
import { laGammeEnRayon, seProposeEnLigne } from '../../../../shared/la-gamme-sort-du-stock-pur';
import { achatsDesPieces, laGammeAuBonMoment, venuesDuBonMoment, type PropositionDuBonMoment } from '../../../../shared/la-gamme-au-bon-moment-pur';
import { useReglageDuBonMoment } from '../../../../shared/la-gamme-au-bon-moment';
import './abonnement.css';
import './la-gamme-au-bon-moment.css';

/* ══ LA GAMME AU BON MOMENT, AU FAUTEUIL — 1er décembre 2026 (audit B7) ═════
   « Proposer le produit de la recette du soin du jour, ou celui qu'elle a
   acheté il y a quelques semaines et qui doit être fini. Au fauteuil comme
   sur la page « Régler ». Proposer aussi l'hydratation aux habituées du
   shampoing » (audit, validé par Yéman).

   Dans « Encaisser », au-dessus d'« Avant de partir » : jusqu'à trois
   propositions, chacune avec sa raison. Un produit s'ajoute au ticket par le
   panier de « La Gamme » (`auPanier`), qui met la ligne sur la pièce,
   l'encaisse et fait sortir le stock (A11) : rien de neuf dans la caisse. Un
   soin compagnon se dit à la cliente, pour sa prochaine venue.

   CET ÉCRAN NE DÉCIDE RIEN : la règle est `laGammeAuBonMoment`
   (shared/la-gamme-au-bon-moment-pur), la même que lit la page « Régler » ;
   ce qui est en rayon, la règle d'A11 (`laGammeEnRayon`). Ce qui a été
   proposé se note sur le rendez-vous à l'encaissement (actions.tsx). */

/** LES PROPOSITIONS DE CE RENDEZ-VOUS, lues sur les magasins du Trône. La
    vente de la Caisse (3 décembre 2026) passe son rendez-vous, ou, pour une
    vente libre, sa cliente, son jour et les prestations du ticket. */
export function useLaGammeAuBonMoment(
  appt: Pick<Appointment, 'id' | 'date' | 'clientId' | 'serviceIds' | 'offertPar' | 'invoiceId'>,
  branchId: string,
): PropositionDuBonMoment[] {
  const [produits] = useProducts();
  const [services] = useServices();
  const [pieces] = useInvoices();
  const [rdvs] = useAppointments();
  const [clients] = useClients();
  const [families] = useFamilies();
  const [recettes] = useConsommations();
  const [fiches] = useProduitsStock();
  const [mouvements] = useMouvementsStock();
  const [reglage] = useReglageDuBonMoment();
  return useMemo(() => {
    const jour = String(appt.date ?? '').slice(0, 10);
    if (!jour || !appt.clientId) return [];
    const fiche = clients.find((c) => c.id === appt.clientId);
    /* L'ENFANT : la proposition va au parent qui règle (ses achats et ceux
       de l'enfant comptent), jamais un soin compagnon. */
    const enfant = !!fiche && ((fiche.segments ?? []).includes('Enfant') || estMineur(fiche, jour));
    const payeur = appt.offertPar || (fiche ? payerClientIdOf(fiche, families) : appt.clientId);
    const enRayon = laGammeEnRayon({
      produits: produits.map((p) => ({ id: p.id, stock: p.stock, categoryId: p.categoryId })),
      fiches, mouvements, branchId,
    });
    const deLaMaison = pieces.filter((p) => !p.branchId || p.branchId === branchId);
    return laGammeAuBonMoment({
      jour,
      serviceIds: appt.serviceIds ?? [],
      pourIds: [...new Set([payeur, appt.clientId].filter(Boolean))],
      enfant,
      produits: produits.map((p) => ({ id: p.id, nom: p.name, xof: p.priceXof, categoryId: p.categoryId })),
      soins: services.map((s) => ({ id: s.id, nom: s.name, archive: estArchivee(s) })),
      seVend: (id) => seProposeEnLigne(enRayon.get(id)),
      recettes: recettes.filter((r) => r.branchId === branchId),
      fiches: fiches.filter((f) => f.branchId === branchId),
      achats: achatsDesPieces(deLaMaison),
      piecesDuJour: deLaMaison.filter((p) => p.apptId === appt.id || p.id === appt.invoiceId).map((p) => p.id),
      venues: venuesDuBonMoment(rdvs, appt.clientId, jour),
      reglage,
    });
  }, [appt.id, appt.date, appt.clientId, appt.offertPar, appt.invoiceId, appt.serviceIds, branchId,
    produits, services, pieces, rdvs, clients, families, recettes, fiches, mouvements, reglage]);
}

/** LA CARTE « POUR ELLE, AUJOURD'HUI » : un toucher met le produit au ticket
    (`auPanier`), un second l'en retire ; un soin se dit, pour sa prochaine venue. */
export function AuBonMoment({ propositions, panier, auPanier, currency }: {
  propositions: readonly PropositionDuBonMoment[];
  panier: Record<string, number>;
  auPanier: (id: string, delta: number) => void;
  currency: Parameters<typeof fmtMoney>[1];
}) {
  if (propositions.length === 0) return null;
  return (
    <div className="trc-avant trc-bon" aria-label="La Gamme au bon moment">
      <span className="trc-avant__t">Pour elle, aujourd’hui</span>
      <div className="trc-avant__choix">
        {propositions.map((p) => {
          if (p.genre === 'soin') {
            return (
              <div key={p.id} className="trc-avant__a trc-bon__soin" data-regle={p.regle}>
                <b>{p.nom}</b>
                <span className="trc-bon__raison">{p.raison}</span>
                <span className="trc-bon__geste">À lui dire</span>
              </div>
            );
          }
          const q = panier[p.id] ?? 0;
          return (
            <button key={p.id} type="button" className={`trc-avant__a ${q > 0 ? 'is-on' : ''}`} aria-pressed={q > 0} data-regle={p.regle}
              onClick={() => auPanier(p.id, q > 0 ? -q : 1)}>
              <b>{p.nom}</b>
              <span className="trc-avant__prix">{fmtMoney(p.xof, currency)}</span>
              <span className="trc-bon__raison">{p.raison}</span>
              <span className="trc-bon__geste">{q > 0 ? 'Ajouté au ticket' : 'Ajouter au ticket'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
