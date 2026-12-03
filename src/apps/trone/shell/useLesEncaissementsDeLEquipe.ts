import { useEffect, useState } from 'react';
import { useAuth } from '../../../shared/auth';
import { useBranch } from '../../../shared/branches';
import { appointmentsStore, useAppointments } from '../../../shared/agenda';
import { useCategories, useProducts, useServices } from '../../../shared/catalog';
import { useClients } from '../../../shared/clients';
import { invoiceTotal, invoicesStore, useInvoices } from '../../../shared/finance';
import { invoiceResteXof } from '../../../shared/finance-pur';
import { useBandSets, useModelBands } from '../../../shared/pricing';
import { supabase } from '../../../shared/supabase';
import { tablePrete } from '../../../shared/sync';
import { versementsDejaRecus } from '../../../shared/terminer-et-regler-pur';
import { encaissementAPreparer } from '../../../shared/encaissement-de-l-equipe-pur';
import { aDejaSaPiece, lArgentDejaRecu } from '../routes/vente/encaissement-pur';
import { apptDueXof, prixAFiger, tarifsDuRituel, useServicesById } from '../routes/clients/_shared';
import { factureAEnvoyer } from '../routes/clients/actions';

/* ══ L'ENCAISSEMENT PAR L'ÉQUIPE, AU TRÔNE — 3 décembre 2026 (lot 3) ══════
   Un membre de l'équipe a écrit à Opale « Awa 22000F espèces… » : la
   déclaration attend sa pièce (`encaissements_de_l_equipe`, état
   `a-preparer`, 0271). Le serveur ne connaît pas le tarif d'une tête : un
   poste ouvert écrit la pièce, comme le ① de useLaFinDuRituel (« J'ai
   terminé ») :
     1. il RÉSERVE au serveur (`reserve_l_encaissement`) : un seul poste
        prépare ; un poste qui se tait est relayé après 90 secondes ;
     2. le prix se fige (`prixAFiger`), la facture s'écrit au tarif de sa tête
        (`factureAEnvoyer`), SANS honorer ; l'acompte et les versements
        d'avant y montent (`versementsDejaRecus`) ;
     3. il dit la pièce et son reste (`prepare_l_encaissement`) : la base
        rappelle whatsapp-automate, qui envoie le récapitulatif.
   RIEN NE S'ÉCRIT SUR LA LIGNE DU RENDEZ-VOUS ici, hors le prix figé :
   l'honneur et la fin réelle viennent avec « Confirmer », au serveur.
   Ni useLaFinDuRituel ni `termineParElle` ne changent. */

type DeclarationAPreparer = {
  id: string; branch_id: string | null; rdv_id: string; etat: string; reserve_le: string | null;
  piece_id: string | null; staff_id: string; data: { arrete?: { remiseXof?: number }; remisePct?: number; accord?: { oui?: boolean } } | null;
};

/* LOT 3c (3 décembre 2026) : UNE REMISE CONFIRMÉE SUR WHATSAPP se pose ici,
   sur la pièce que ce poste a écrite, comme « Offrir un geste » de
   ReglementEnDirect : `globalDiscountXof += x` et `gesteDeLaMaison` (de quoi la
   retirer sans toucher au reste), signée de qui l'a confirmée ; puis le reste
   qui en sort (`geste_pose_sur_l_encaissement`) : la base rappelle
   whatsapp-automate, qui inscrit. */

const PAS_MS = 8_000;
const enCours = new Set<string>();
const sansSuite = new Set<string>();

export function useLesEncaissementsDeLEquipe(): void {
  const { session } = useAuth();
  const { branch } = useBranch();
  const [appts] = useAppointments();
  const [invoices] = useInvoices();
  const [clients] = useClients();
  const [categories] = useCategories();
  const [services] = useServices();
  const [produits] = useProducts();
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const byId = useServicesById();
  const [declarations, setDeclarations] = useState<DeclarationAPreparer[]>([]);

  /* Les déclarations qui attendent une pièce, relues toutes les huit secondes. */
  useEffect(() => {
    const sb = supabase;
    if (!session || !sb) return;
    let vivant = true;
    const lis = async () => {
      const { data, error } = await sb.from('encaissements_de_l_equipe').select('id, branch_id, rdv_id, etat, reserve_le, piece_id, staff_id, data')
        .in('etat', ['a-preparer', 'a-poser-le-geste']).limit(50);
      if (!vivant || error) return;
      setDeclarations((data ?? []) as DeclarationAPreparer[]);
    };
    void lis();
    const minuterie = window.setInterval(() => { void lis(); }, PAS_MS);
    return () => { vivant = false; window.clearInterval(minuterie); };
  }, [session]);

  useEffect(() => {
    const sb = supabase;
    if (!session || !sb || !tablePrete('appointments') || !tablePrete('invoices') || !tablePrete('clients') || byId.size === 0) return;
    const maintenant = Date.now();
    for (const l of declarations) {
      if (enCours.has(l.id) || sansSuite.has(l.id)) continue;
      if (l.branch_id && l.branch_id !== branch.id) continue;
      if (!encaissementAPreparer(l, maintenant)) continue;
      if (l.etat === 'a-poser-le-geste') {
        /* La pièce doit être sur ce poste : sinon un autre poste la prendra. */
        const piece = invoicesStore.get().find((i) => i.id === l.piece_id);
        const x = Math.round(Number(l.data?.arrete?.remiseXof) || 0);
        if (!piece || !(x > 0)) continue;
        enCours.add(l.id);
        void (async () => {
          try {
            const { data: prise, error: refus } = await sb.rpc('reserve_l_encaissement', { p_id: l.id });
            if (refus) throw new Error(refus.message);
            if (prise !== true) return;
            const fraiche = invoicesStore.get().find((i) => i.id === piece.id) ?? piece;
            let neuve = fraiche;
            /* Déjà posé (une reprise après une coupure) : on ne le pose pas deux fois.
               LOT 3d : une seconde remise ACCORDÉE par la direction s'ajoute au geste
               d'avant ; sa déclaration la marque (`demande`), pour ne la poser qu'une fois. */
            const accordee = l.data?.accord?.oui === true;
            const dejaPose = accordee ? fraiche.gesteDeLaMaison?.demande === l.id : !!fraiche.gesteDeLaMaison;
            if (!dejaPose) {
              const pct = Math.round(Number(l.data?.remisePct) || 0);
              const avant = accordee ? Math.max(0, Number(fraiche.gesteDeLaMaison?.xof) || 0) : 0;
              neuve = {
                ...fraiche,
                globalDiscountXof: (Number(fraiche.globalDiscountXof) || 0) + x,
                gesteDeLaMaison: {
                  xof: avant + x, mode: pct > 0 && avant === 0 ? 'pct' : 'xof', dit: pct > 0 && avant === 0 ? pct : avant + x,
                  quand: new Date().toISOString(), par: l.staff_id, ...(accordee ? { demande: l.id } : {}),
                },
              };
              invoicesStore.set((prev) => prev.map((i) => (i.id === neuve.id ? neuve : i)));
            }
            const reste = Math.max(0, Math.round(invoiceResteXof(neuve)));
            const { error } = await sb.rpc('geste_pose_sur_l_encaissement', { p_id: l.id, p_reste_xof: reste });
            if (error) throw new Error(error.message);
          } catch (err) {
            console.warn('[l’encaissement de l’équipe] geste :', err);
          } finally {
            enCours.delete(l.id);
          }
        })();
        continue;
      }
      /* Le rendez-vous doit être sur ce poste : sinon un autre poste le prendra. */
      const a = appointmentsStore.get().find((x) => x.id === l.rdv_id);
      if (!a) continue;
      enCours.add(l.id);
      void (async () => {
        try {
          const { data: prise, error: refus } = await sb.rpc('reserve_l_encaissement', { p_id: l.id });
          if (refus) throw new Error(refus.message);
          if (prise !== true) return;
          const siennes = () => invoicesStore.get().filter((i) => i.apptId === a.id && i.kind === 'facture');
          let piece = siennes().find((i) => invoiceResteXof(i) > 0) ?? siennes()[0];
          if (!piece) {
            /* Une pièce porte déjà ce rituel, liée autrement : n'en écrire aucune autre. */
            if (aDejaSaPiece(a, invoicesStore.get())) { sansSuite.add(l.id); return; }
            appointmentsStore.set((prev) => prev.map((x) => (x.id === a.id ? { ...x, ...prixAFiger(x, byId) } : x)));
            const frais = appointmentsStore.get().find((x) => x.id === a.id);
            if (!frais) return;
            if (apptDueXof(frais, byId) <= 0) {
              /* Rien à régler (couvert, offert) : la Maison le dit à qui a déclaré. */
              const { error } = await sb.rpc('prepare_l_encaissement', { p_id: l.id, p_piece_id: '', p_reste_xof: 0 });
              if (error) throw new Error(error.message);
              return;
            }
            const tarifs = tarifsDuRituel(frais, {
              client: clients.find((c) => c.id === frais.clientId),
              bands, sets, cats: categories, byId, tousServices: services, produits,
            });
            const r = factureAEnvoyer(frais, byId, frais.branchId, tarifs.prixPlein, tarifs.gesteDe);
            if (!r.ok) { sansSuite.add(l.id); console.warn('[l’encaissement de l’équipe] pièce non écrite :', r.erreur); return; }
            if (!r.deja) {
              const deja = versementsDejaRecus({ rdvId: frais.id, totalXof: invoiceTotal(r.inv), dejaRecu: lArgentDejaRecu(frais, frais.date) });
              if (deja.length > 0) {
                const dejaXof = deja.reduce((s, v) => s + v.amountXof, 0);
                invoicesStore.set((prev) => prev.map((i) => (i.id === r.inv.id ? { ...i, payments: [...(i.payments ?? []), ...deja], depositCreditXof: (i.depositCreditXof ?? 0) + dejaXof } : i)));
              }
            }
            piece = invoicesStore.get().find((i) => i.id === r.inv.id) ?? r.inv;
          }
          const reste = Math.max(0, Math.round(invoiceResteXof(piece)));
          const { error } = await sb.rpc('prepare_l_encaissement', { p_id: l.id, p_piece_id: piece.id, p_reste_xof: reste });
          if (error) throw new Error(error.message);
        } catch (err) {
          /* La réservation garde l'unicité ; ce poste ou un autre reprendra après 90 secondes. */
          console.warn('[l’encaissement de l’équipe] :', err);
        } finally {
          enCours.delete(l.id);
        }
      })();
    }
  }, [session, declarations, appts, invoices, clients, categories, services, produits, bands, sets, byId, branch.id]);
}
