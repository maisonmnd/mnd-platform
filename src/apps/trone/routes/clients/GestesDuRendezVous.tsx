import { useState } from 'react';
import { Button, demande, toast } from '../../../../ds/components';
import { fmtMoney } from '../../../../shared/currency';
import { useBranch } from '../../../../shared/branches';
import { apptPaidXof, appointmentsStore, useAppointments, type Appointment } from '../../../../shared/agenda';
import { useStaff } from '../../../../shared/auth';
import { laMarqueDesFrais } from '../../../../shared/regler-la-seance-pur';
import { SANS_SERVEUR, scellerLesFrais } from '../finances/collecte-mtn';
import { useCategories, useProducts, useServices } from '../../../../shared/catalog';
import { useClients } from '../../../../shared/clients';
import { useBandSets, useModelBands } from '../../../../shared/pricing';
import { rdvsDuFoyerLeJour } from '../../../../shared/facture-du-foyer-pur';
import { invoicesStore } from '../../../../shared/finance';
import { useStore } from '../../../../shared/store';
import { useDroitsDeLaCaisse } from '../vente/caisse/usePeutEncaisser';
import { annulerLEncaissement, porteUnArgentEnLigne } from '../vente/caisse/les-entrees-de-la-vente-pur';
import { useEnvoiDeLaPiece } from '../vente/envoi-de-la-piece';
import { apptDueXof, tarifsDuRituel, todayISO, useServicesById } from './_shared';
import { cancelAppointmentPayment, deshonoreLeRituel, honoreSansEncaisser, piecesDuFoyer, prenomsDuFoyer } from './actions';
import { FenetreDuProchainRituel } from '../vente/SonProchainRituel';
import { laCarteSOuvreApresLHonneur } from '../../../../shared/carte-du-prochain-rituel';

/* ══ LES GESTES QUI SUIVENT LE PAIEMENT, DANS LA FICHE DU RENDEZ-VOUS ═══════
   Les Portes du paiement, V6 (15 décembre 2026 ; M08 en partie, M11). Ces
   gestes vivaient sous « Et ensuite » de la fenêtre « Encaisser le rituel »,
   qui ne s'ouvre plus depuis les écrans : ils trouvent leur place ici, AVANT
   que la fenêtre disparaisse (V7).
   · « Honorer sans prévenir » : honoré, sa facture émise, AUCUN message
     (`honoreSansEncaisser`) ; un rituel à venir ne s'honore pas ;
   · « Dés-honorer » : un rituel honoré qui n'a rien reçu ;
   · « Annuler l'encaissement » : LE SOUVERAIN SEUL, comme la base (0156 lui
     réserve l'effacement d'une pièce payée), sur un rendez-vous qui a reçu de
     l'argent ; refusé, avec sa phrase, quand une de ses pièces porte un
     argent reçu en ligne (il se retire par 0282, dans les Encaissements) ;
   · la facture du foyer, comme au Carnet.
   CONTRE-RELECTURE DU 15 DÉCEMBRE 2026 : les droits se lisent ICI, quel que
   soit l'écran qui ouvre la fiche (voir les prix ; la Caisse pour un geste
   qui écrit une pièce) ; « Honorer sans prévenir » ne s'offre qu'aux jours
   passés (le jour même, c'est « Terminer la séance ») ; chaque geste FERME
   la fiche, dont le statut affiché serait sinon périmé.
   « TERMINER LA SÉANCE », LE JOUR MÊME (Portes, V7 ; décision M08 de la
   directrice, 15 décembre 2026) : il honore le rituel et émet sa facture,
   SANS envoyer le lien Régler. Le lien part quand la cliente dit « J'ai
   terminé » (le chemin du règlement), ou par « Envoyer le lien Régler » de
   la vente. « Honorer sans prévenir » reste pour les jours passés. La
   facture du foyer : « Terminer les séances » n'envoie rien non plus ; la
   facture du foyer part ensuite, d'un geste exprès. « Corriger un
   versement » et « Envoyer / Renvoyer la facture » vivent dans Factures.

   « OFFRIR LES FRAIS » (Portes du paiement, VS, 16 décembre 2026 ; D7 et
   M10) : la direction SEULE coche la case ; le rendez-vous porte alors
   `fraisOfferts: { par, le, sceau }`, et toute demande MTN pour lui part
   sans les frais MTN (la vente, sa page Régler, son lien) : `collecte-mtn`
   relit la marque en base. KkiaPay garde les siens, la case le dit. Le
   reste de l'équipe lit la marque, sans la toucher. La case ne ferme pas
   la fiche (une marque, pas un statut).
   LE SCEAU (après la contre-relecture) : cocher DEMANDE le trio au serveur
   (`sceller-les-frais`, la direction seule ; `par` est son nom en base,
   `le` son heure), puis l'écrit tel quel. Hors ligne, ou refusée, la case
   ne se coche pas et une phrase le dit. Décocher retire la marque, sans
   appel. Une marque sans sceau vaut absente : ni case cochée, ni « Offerts
   par ». Le Trône ne peut pas vérifier le sceau ; le serveur, lui, le
   vérifie à chaque demande.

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
  const droits = useDroitsDeLaCaisse();
  const moi = useStaff();
  const [pieces] = useStore(invoicesStore);
  const envoiDeLaPiece = useEnvoiDeLaPiece();
  const aujourdhui = todayISO();
  const argent = (n: number) => fmtMoney(n, currency);
  const tarifsDe = (x: Appointment) => tarifsDuRituel(x, {
    client: clients.find((c) => c.id === x.clientId), bands, sets, cats: categories, byId, tousServices: services, produits,
  });
  /* LA CARTE DU PROCHAIN RITUEL (contre-relecture V7, P2) : honoré ici, le
     rituel propose sa suite comme au Carnet et au Tableau de bord ; la fiche
     se ferme quand la carte se ferme. */
  const [prochainPour, setProchainPour] = useState<string | null>(null);
  /* Le sceau demandé au serveur (la case se fige) ; sa phrase, s'il ne vient pas. */
  const [enScellement, setEnScellement] = useState(false);
  const [avisDuSceau, setAvisDuSceau] = useState<string | null>(null);
  if (prochainPour) return <FenetreDuProchainRituel rituelId={prochainPour} onClose={() => { setProchainPour(null); onClose(); }} />;

  if (appt.status === 'annulé' || !droits.voitLesPrix) return null;
  const paye = apptPaidXof(appt);
  /* Un jour PASSÉ (constat 6) : le jour même, c'est « Terminer la séance ». Émettre la pièce : la Caisse. */
  const honorable = appt.date < aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;
  /* Le jour même (M08) : « Terminer la séance », la même écriture, sans message. */
  const terminable = appt.date === aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;
  const deshonorable = appt.status === 'honoré' && paye <= 0;
  /* Les pièces que l'annulation effacerait : celles de `cancelAppointmentPayment`. */
  const sesPieces = new Set([appt.invoiceId, ...(appt.payments ?? []).map((p) => p.invoiceId)].filter(Boolean));
  const annulation = annulerLEncaissement({
    role: droits.role, payeXof: paye,
    enLigne: porteUnArgentEnLigne(pieces.filter((i) => sesPieces.has(i.id)), appt.payments ?? []),
  });

  /* LA FACTURE DU FOYER (27 octobre 2026), comme au Carnet : les rendez-vous
     du même compte ou du même numéro, ce jour-là, en une facture et un message. */
  const duJour = appt.date <= aujourdhui ? rdvsDuFoyerLeJour(appt, rdvs, clients) : [];
  const dusDuFoyer = duJour.filter((x) => x.status === 'honoré' && apptDueXof(x, byId) > 0);
  /* Terminer les séances émet leurs pièces : la Caisse ; envoyer la facture : voir les prix suffit. */
  const foyerATerminer = droits.peutEncaisser && duJour.length >= 2 && duJour.some((x) => x.status !== 'honoré');
  const foyerAEnvoyer = duJour.length >= 2 && !duJour.some((x) => x.status !== 'honoré') && dusDuFoyer.length >= 2;

  /* LES FRAIS MTN OFFERTS (VS) : la case à la direction seule, tant qu'il reste à régler (ou pour retirer la marque) ;
     la marque, lue par toute l'équipe qui voit les prix. */
  const direction = moi?.role === 'souverain' || moi?.role === 'gerant';
  const marque = laMarqueDesFrais(appt);
  const offreVisible = !!marque || (direction && apptDueXof(appt, byId) > 0);

  if (!honorable && !terminable && !deshonorable && annulation.geste === 'cache' && !foyerATerminer && !foyerAEnvoyer && !offreVisible) return null;

  const offreLesFrais = async (oui: boolean) => {
    if (!direction || enScellement) return;
    setAvisDuSceau(null);
    if (!oui) {
      /* Retirée, sans appel : la clé s'en va (l'envoi ne garde pas un `undefined`). */
      appointmentsStore.set((prev) => prev.map((a) => (a.id !== appt.id ? a : { ...a, fraisOfferts: undefined })));
      toast('Frais MTN de nouveau à sa charge');
      return;
    }
    const horsLigne = () => typeof navigator !== 'undefined' && navigator.onLine === false;
    if (horsLigne()) { setAvisDuSceau('Il faut le réseau pour offrir les frais.'); return; }
    setEnScellement(true);
    const r = await scellerLesFrais(appt.id);
    setEnScellement(false);
    if (r.erreur || !r.par || !r.le || !r.sceau) {
      setAvisDuSceau(horsLigne() || r.erreur === SANS_SERVEUR ? 'Il faut le réseau pour offrir les frais.' : r.erreur ?? 'Le serveur n’a pas scellé l’offre : les frais restent à sa charge.');
      return;
    }
    /* Le trio du serveur, tel quel, sur le rendez-vous relu au magasin. */
    const trio = { par: r.par, le: r.le, sceau: r.sceau };
    appointmentsStore.set((prev) => prev.map((a) => (a.id !== appt.id ? a : { ...a, fraisOfferts: trio })));
    toast('Frais MTN offerts sur ce rendez-vous');
  };

  const honore = () => {
    /* La même règle que « Honorer sans prévenir » de la fenêtre : honoré, la facture émise, rien envoyé. */
    const h = honoreSansEncaisser(appt, byId, tarifsDe(appt));
    if (h.honore && laCarteSOuvreApresLHonneur(appt.id)) setProchainPour(appt.id);
    else onClose();
  };
  const deshonore = async () => {
    if (await deshonoreLeRituel(appt, byId)) onClose();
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
    if (annulerLEncaissement({ role: droits.role, payeXof: apptPaidXof(appt), enLigne: porteUnArgentEnLigne(invoicesStore.get().filter((i) => sesPieces.has(i.id)), appt.payments ?? []) }).geste !== 'offert') return;
    const r = cancelAppointmentPayment(appt);
    const pieces = r.invoicesRemoved > 1 ? `${r.invoicesRemoved} factures supprimées` : 'facture supprimée';
    toast(`Encaissement annulé · ${argent(paye)}${r.invoicesRemoved > 0 ? ` · ${pieces}` : ''}`);
    onClose();
  };
  const foyer = (terminer: boolean) => {
    /* Terminer n'envoie rien (M08) : les pièces s'émettent ; envoyer la facture du foyer reste exprès. */
    const ids = piecesDuFoyer(duJour, byId, tarifsDe, { terminer });
    if (!terminer) void envoiDeLaPiece.foyer(ids, appt.date, { renvoi: true });
    onClose();
  };
  const qui = duJour.length >= 2 ? prenomsDuFoyer(duJour, clients) : '';

  return (
    <div className="trc-rdv5__gestes" data-fiche-rdv="gestes" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '10px 0 2px' }}>
      <span className="trc-rdv3__petit" style={{ flexBasis: '100%' }}>Et ensuite</span>
      {terminable && (
        <Button variant="ghost" size="sm" data-fiche-rdv="terminer-la-seance" title="Honoré, sa facture émise, sans message : le lien Régler part quand elle dit « J’ai terminé »" onClick={honore}>Terminer la séance</Button>
      )}
      {honorable && (
        <Button variant="ghost" size="sm" data-fiche-rdv="honorer-sans-prevenir" onClick={honore}>Honorer sans prévenir</Button>
      )}
      {deshonorable && (
        <button type="button" className="tre-link-btn tre-link-btn--danger" data-fiche-rdv="deshonorer" onClick={() => { void deshonore(); }}>
          Dés-honorer
        </button>
      )}
      {foyerATerminer && (
        <Button variant="ghost" size="sm" data-fiche-rdv="foyer" onClick={() => foyer(true)}>Terminer les séances de {qui}</Button>
      )}
      {foyerAEnvoyer && (
        <Button variant="ghost" size="sm" data-fiche-rdv="foyer" onClick={() => foyer(false)}>
          Envoyer la facture du foyer · {qui} · {argent(dusDuFoyer.reduce((n, x) => n + apptDueXof(x, byId), 0))}
        </Button>
      )}
      {annulation.geste === 'offert' && (
        <button type="button" className="tre-link-btn tre-link-btn--danger" data-fiche-rdv="annuler-l-encaissement" onClick={() => { void annule(); }}>
          Annuler l’encaissement ({argent(paye)})
        </button>
      )}
      {/* Un argent reçu en ligne (constat 8) : il se retire par sa voie nommée, dans les Encaissements. */}
      {annulation.geste === 'en-ligne' && (
        <span className="trc-rdv3__petit" data-fiche-rdv="argent-en-ligne" style={{ flexBasis: '100%' }}>{annulation.dit}</span>
      )}
      {offreVisible && (
        <div data-fiche-rdv="offrir-les-frais" style={{ flexBasis: '100%', display: 'grid', gap: 2 }}>
          {direction ? (
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!marque} disabled={enScellement} onChange={(e) => { void offreLesFrais(e.target.checked); }} aria-label="Offrir les frais MTN de ce rendez-vous" />
              <span>Offrir les frais <span className="trc-rdv3__petit">· direction</span></span>
            </label>
          ) : (
            <span data-fiche-rdv="frais-offerts">Frais offerts par la Maison</span>
          )}
          {avisDuSceau && <span role="alert" className="trc-rdv3__petit" data-fiche-rdv="frais-pas-scelles">{avisDuSceau}</span>}
          <span className="trc-rdv3__petit">
            Les frais MTN : toute demande MTN pour ce rendez-vous part sans eux, à la vente, sur sa page Régler, par son lien. KkiaPay garde les siens.
            {marque ? ` Offerts par ${marque.par}.` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
