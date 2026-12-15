import { Button, demande, toast } from '../../../../ds/components';
import { fmtMoney } from '../../../../shared/currency';
import { useBranch } from '../../../../shared/branches';
import { apptPaidXof, useAppointments, type Appointment } from '../../../../shared/agenda';
import { useCategories, useProducts, useServices } from '../../../../shared/catalog';
import { useClients } from '../../../../shared/clients';
import { useBandSets, useModelBands } from '../../../../shared/pricing';
import { rdvsDuFoyerLeJour } from '../../../../shared/facture-du-foyer-pur';
import { useEstDirection } from '../_vie';
import { useEnvoiDeLaPiece } from '../vente/envoi-de-la-piece';
import { apptDueXof, tarifsDuRituel, todayISO, useServicesById } from './_shared';
import { cancelAppointmentPayment, deshonoreLeRituel, honoreSansEncaisser, piecesDuFoyer, prenomsDuFoyer } from './actions';

/* ══ LES GESTES QUI SUIVENT LE PAIEMENT, DANS LA FICHE DU RENDEZ-VOUS ═══════
   Les Portes du paiement, V6 (15 décembre 2026 ; M08 en partie, M11). Ces
   gestes vivaient sous « Et ensuite » de la fenêtre « Encaisser le rituel »,
   qui ne s'ouvre plus depuis les écrans : ils trouvent leur place ici, AVANT
   que la fenêtre disparaisse (V7).
   · « Honorer sans prévenir » : honoré, sa facture émise, AUCUN message
     (`honoreSansEncaisser`) ; un rituel à venir ne s'honore pas ;
   · « Dés-honorer » : un rituel honoré qui n'a rien reçu ;
   · « Annuler l'encaissement » : la direction seule (`useEstDirection`, un
     seul juge), sur un rendez-vous qui a reçu de l'argent ;
   · la facture du foyer, comme au Carnet.
   « Terminer la séance · le reste part sur son WhatsApp » N'Y EST PAS : M08
   attend la réponse de la directrice et du chemin du règlement (critique
   5.3) ; la fenêtre le garde jusqu'à V7. « Corriger un versement » et
   « Envoyer / Renvoyer la facture » vivent dans Factures.

   CHARGÉ À LA DEMANDE par la fiche du rendez-vous (`_shared`) : `actions`
   importe déjà `_shared`, un import direct ferait une boucle. */
export default function GestesDuRendezVous({ appt: entrant, onClose }: { appt: Appointment; onClose: () => void }) {
  const [rdvs] = useAppointments();
  /* Le rendez-vous relu au magasin : la copie de l'ouverture vieillit dès qu'on l'honore. */
  const appt = rdvs.find((a) => a.id === entrant.id) ?? entrant;
  const { currency } = useBranch();
  const byId = useServicesById();
  const [clients] = useClients();
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const [categories] = useCategories();
  const [services] = useServices();
  const [produits] = useProducts();
  const estDirection = useEstDirection();
  const envoiDeLaPiece = useEnvoiDeLaPiece();
  const aujourdhui = todayISO();
  const argent = (n: number) => fmtMoney(n, currency);
  const tarifsDe = (x: Appointment) => tarifsDuRituel(x, {
    client: clients.find((c) => c.id === x.clientId), bands, sets, cats: categories, byId, tousServices: services, produits,
  });

  if (appt.status === 'annulé') return null;
  const paye = apptPaidXof(appt);
  const passe = appt.date <= aujourdhui;
  const honorable = passe && appt.status !== 'honoré';
  const deshonorable = appt.status === 'honoré' && paye <= 0;
  const annulable = estDirection && paye > 0;

  /* LA FACTURE DU FOYER (27 octobre 2026), comme au Carnet : les rendez-vous
     du même compte ou du même numéro, ce jour-là, en une facture et un message. */
  const duJour = passe ? rdvsDuFoyerLeJour(appt, rdvs, clients) : [];
  const dusDuFoyer = duJour.filter((x) => x.status === 'honoré' && apptDueXof(x, byId) > 0);
  const foyerATerminer = duJour.length >= 2 && duJour.some((x) => x.status !== 'honoré');
  const foyerAEnvoyer = duJour.length >= 2 && !foyerATerminer && dusDuFoyer.length >= 2;

  if (!honorable && !deshonorable && !annulable && !foyerATerminer && !foyerAEnvoyer) return null;

  const honore = () => {
    /* La même règle que « Honorer sans prévenir » de la fenêtre : honoré, la facture émise, rien envoyé. */
    honoreSansEncaisser(appt, byId, tarifsDe(appt));
  };
  const annule = async () => {
    if (!await demande({
      quoi: 'Encaissement',
      titre: `Annuler l’encaissement de ${argent(paye)} ?`,
      dit: 'Le rituel redevient impayé, et l’avoir consommé est rendu au compte.',
      scelle: 'La ou les factures émises pour ce règlement sont SUPPRIMÉES : une pièce atteste un paiement, et le paiement annulé elle n’a plus d’objet.',
      accepter: 'Annuler l’encaissement',
      refuser: 'Garder l’encaissement',
      dur: true,
    })) return;
    const r = cancelAppointmentPayment(appt);
    const pieces = r.invoicesRemoved > 1 ? `${r.invoicesRemoved} factures supprimées` : 'facture supprimée';
    toast(`Encaissement annulé · ${argent(paye)}${r.invoicesRemoved > 0 ? ` · ${pieces}` : ''}`);
    onClose();
  };
  const foyer = (terminer: boolean) => {
    void envoiDeLaPiece.foyer(piecesDuFoyer(duJour, byId, tarifsDe, { terminer }), appt.date, { renvoi: !terminer });
  };
  const qui = duJour.length >= 2 ? prenomsDuFoyer(duJour, clients) : '';

  return (
    <div className="trc-rdv5__gestes" data-fiche-rdv="gestes" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '10px 0 2px' }}>
      <span className="trc-rdv3__petit" style={{ flexBasis: '100%' }}>Et ensuite</span>
      {honorable && (
        <Button variant="ghost" size="sm" data-fiche-rdv="honorer-sans-prevenir" onClick={honore}>Honorer sans prévenir</Button>
      )}
      {deshonorable && (
        <button type="button" className="tre-link-btn tre-link-btn--danger" data-fiche-rdv="deshonorer" onClick={() => { void deshonoreLeRituel(appt, byId); }}>
          Dés-honorer
        </button>
      )}
      {foyerATerminer && (
        <Button variant="ghost" size="sm" data-fiche-rdv="foyer" onClick={() => foyer(true)}>Terminer les séances de {qui} · une facture du foyer</Button>
      )}
      {foyerAEnvoyer && (
        <Button variant="ghost" size="sm" data-fiche-rdv="foyer" onClick={() => foyer(false)}>
          Envoyer la facture du foyer · {qui} · {argent(dusDuFoyer.reduce((n, x) => n + apptDueXof(x, byId), 0))}
        </Button>
      )}
      {annulable && (
        <button type="button" className="tre-link-btn tre-link-btn--danger" data-fiche-rdv="annuler-l-encaissement" onClick={() => { void annule(); }}>
          Annuler l’encaissement ({argent(paye)})
        </button>
      )}
    </div>
  );
}
