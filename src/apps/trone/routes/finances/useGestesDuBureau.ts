import { useBranch } from '../../../../shared/branches';
import { useStaff as useMaTete } from '../../../../shared/auth';
import { appointmentsStore } from '../../../../shared/agenda';
import { servicesStore, priceModeOf, useCategories, useProducts, useServices } from '../../../../shared/catalog';
import { clientsStore, useClients } from '../../../../shared/clients';
import { isFixedPrice } from '../../../../shared/pricing';
import { decisionDuPrixDit, refusDuPrixDit, type PorteeDuPrix } from '../../../../shared/memoire-des-prix-pur';
import { gardeUneDecisionDePrix } from '../../../../shared/memoire-des-prix';
import { appelDe, prenomDUsage } from '../../../../shared/civilite';
import { signeLeMessage } from '../../../../shared/identite';
import { lignesDeLaProgrammation, numeroDuProgramme } from '../../../../shared/envois-programmes-pur';
import { messageDuBrouillon, type BrouillonDAbonnement } from '../../../../shared/abonnement-propose-pur';
import { programmeLesLignes } from '../clients/envois-programmes-donnees';
import { lienMaCouronne } from '../clients/liens-des-qr-codes';
import { nomDuSoinDit } from '../../../../shared/en-clair-pur';
import { uid } from '../../../../shared/store';
import { useBandSets, useModelBands } from '../../../../shared/pricing';
import { invoicesStore, invoiceTotal } from '../../../../shared/finance';
import { francsDits, totalDeLaPiece, versementsDeLaPiece } from '../../../../shared/cloture-du-jour-pur';
import { tranche } from '../../../../shared/cloture-du-jour';
import { dossiersAValiderEnGroupe, gesteDuBureauToujoursValable, type DossierDEncaissement, type FaitsDuBureau, type GesteDuBureau } from '../../../../shared/bureau-d-opale-pur';
import { demandeALEquipe, noteLeFaitDuBureau } from '../../../../shared/bureau-d-opale';
import { useServicesById } from '../clients/_shared';
import { useEnvoiDeLaPiece } from '../vente/envoi-de-la-piece';
import { ecrisLaFactureDuRendezVous, termineLeBrouillon } from './emettre-la-facture';

/* ══ LES GESTES DU BUREAU D'OPALE, AU TRÔNE — 25 décembre 2026 ════════════
   Un dossier « prêt » porte un geste sûr ; la direction (ou qui ouvre la
   Caisse) le valide d'un toucher, un à un ou en lot. CHAQUE GESTE :
   · se relit juste avant d'écrire, sur les faits frais (`gesteDuBureauToujoursValable`) ;
   · passe par L'ÉCRITURE DE TOUJOURS, idempotente (la facture de « Terminer
     la séance », le reçu et la facture par la salle d'attente avec leur clé
     d'unicité, l'honneur posé comme Grenat le pose) ;
   · se note au journal du bureau, par référence, sans nom de cliente.
   Un résultat par dossier, jamais « tout est fait » : ce qui a échoué dit pourquoi.
   LA RÈGLE DU 14 NOVEMBRE tient ici aussi : une facture non réglée ne part
   que par la main de la direction (`souverain`). */

export type ResultatDuGeste = { reference: string; ok: boolean; dit: string };

export function useGestesDuBureau() {
  const { branch } = useBranch();
  const me = useMaTete();
  const souverain = me?.role === 'souverain';
  const moi = me?.name?.trim() || 'La direction';
  const byId = useServicesById();
  const [clients] = useClients();
  const [categories] = useCategories();
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const [services] = useServices();
  const [produits] = useProducts();
  const envoiDeLaPiece = useEnvoiDeLaPiece();

  const jourDuDernierVersement = (pieceId: string): string | undefined => {
    const p = invoicesStore.get().find((i) => i.id === pieceId);
    if (!p) return undefined;
    const dates = versementsDeLaPiece(p as never).map((v) => (v.date ?? '').slice(0, 10)).filter(Boolean).sort();
    return dates[dates.length - 1] ?? p.date;
  };

  /** Un geste, relu puis écrit. */
  const applique = async (d: DossierDEncaissement, faitsFrais: FaitsDuBureau): Promise<ResultatDuGeste> => {
    const g: GesteDuBureau | undefined = d.gesteSur;
    if (!g) return { reference: d.reference, ok: false, dit: 'Rien à faire seul sur ce dossier.' };
    if (!gesteDuBureauToujoursValable(g, faitsFrais)) return { reference: d.reference, ok: false, dit: 'Relu à l’instant : les faits ont changé, le geste ne vaut plus.' };
    const le = new Date().toISOString();
    switch (g.genre) {
      case 'passer-honore': {
        const a = appointmentsStore.get().find((x) => x.id === g.rdvId);
        if (!a) return { reference: d.reference, ok: false, dit: 'Le rendez-vous n’est plus au Carnet.' };
        if (a.status !== 'honoré') appointmentsStore.set((prev) => prev.map((x) => (x.id === g.rdvId && x.status !== 'honoré' ? { ...x, status: 'honoré', honoreParGrenat: { le, moment: 'bureau' } } : x)));
        noteLeFaitDuBureau(d.reference, 'Passé honoré (réglé en entier).', moi);
        return { reference: d.reference, ok: true, dit: 'Passé honoré.' };
      }
      case 'relier-la-piece': {
        appointmentsStore.set((prev) => prev.map((x) => (x.id === g.rdvId && x.invoiceId !== g.pieceId ? { ...x, invoiceId: g.pieceId } : x)));
        invoicesStore.set((prev) => prev.map((i) => (i.id === g.pieceId && i.apptId !== g.rdvId ? { ...i, apptId: g.rdvId } : i)));
        noteLeFaitDuBureau(d.reference, `Facture ${d.numero ?? g.pieceId} reliée au rendez-vous.`, moi);
        return { reference: d.reference, ok: true, dit: `${d.numero ?? 'La facture'} reliée au rendez-vous.` };
      }
      case 'emettre-la-facture': {
        /* Un brouillon au prix sûr se termine ; sans pièce, la facture de « Terminer la séance » s'écrit. */
        if (d.pieceId && termineLeBrouillon(d.pieceId)) {
          noteLeFaitDuBureau(d.reference, `Brouillon ${d.numero ?? d.pieceId} terminé : facture émise à ${francsDits(g.montantXof)}.`, moi);
          return { reference: d.reference, ok: true, dit: `${d.numero ?? 'Le brouillon'} est une facture émise.` };
        }
        const a = appointmentsStore.get().find((x) => x.id === g.rdvId);
        if (!a) return { reference: d.reference, ok: false, dit: 'Le rendez-vous n’est plus au Carnet.' };
        const r = ecrisLaFactureDuRendezVous(a, { byId, clients, bands, sets, categories, services, produits });
        if (!r.ok) return { reference: d.reference, ok: false, dit: `Sa facture n’a pas pu s’écrire (${r.erreur}).` };
        const total = invoiceTotal(r.inv);
        if (total !== g.montantXof) {
          /* Le prix écrit n'est pas celui relu : la pièce existe, la direction le saura. */
          noteLeFaitDuBureau(d.reference, `Facture ${r.inv.number} ${r.deja ? 'déjà écrite' : 'émise'} à ${francsDits(total)} (le bureau lisait ${francsDits(g.montantXof)}).`, moi);
          return { reference: d.reference, ok: true, dit: `Facture ${r.inv.number} à ${francsDits(total)}, et non ${francsDits(g.montantXof)} : à relire.` };
        }
        noteLeFaitDuBureau(d.reference, `Facture ${r.inv.number} ${r.deja ? 'déjà écrite' : 'émise'} à ${francsDits(total)}.`, moi);
        return { reference: d.reference, ok: true, dit: r.deja ? `Facture ${r.inv.number} existait déjà.` : `Facture ${r.inv.number} émise à ${francsDits(total)}.` };
      }
      case 'envoyer-le-papier': {
        const p = invoicesStore.get().find((i) => i.id === g.pieceId);
        if (!p) return { reference: d.reference, ok: false, dit: 'La pièce n’existe plus.' };
        if (g.papier === 'facture') {
          if (!souverain) return { reference: d.reference, ok: false, dit: 'Une facture non réglée ne part que par la direction (règle du 14 novembre).' };
          await envoiDeLaPiece.aRegler(g.pieceId, p.date, { memePasse: true });
          noteLeFaitDuBureau(d.reference, `Facture ${p.number} envoyée sur le oui de la direction.`, moi);
          return { reference: d.reference, ok: true, dit: `Facture ${p.number} : envoi demandé.` };
        }
        const jourDuPaiement = jourDuDernierVersement(g.pieceId) ?? p.date;
        await envoiDeLaPiece.apresReglement(g.pieceId, totalDeLaPiece(p as never), jourDuPaiement, p.date, { memePasse: true });
        noteLeFaitDuBureau(d.reference, `Reçu ${p.number} envoyé.`, moi);
        return { reference: d.reference, ok: true, dit: `Reçu ${p.number} : envoi demandé.` };
      }
      case 'demander-a-l-equipe': {
        const neuve = demandeALEquipe(g.rdvId);
        if (neuve) noteLeFaitDuBureau(d.reference, 'Question posée à l’équipe : ce rendez-vous a-t-il eu lieu ?', moi);
        return { reference: d.reference, ok: true, dit: neuve ? 'Question notée : elle part à l’équipe par WhatsApp au prochain passage d’Opale.' : 'La question était déjà posée.' };
      }
      case 'noter-l-etat': {
        /* L'état que l'équipe a dit s'écrit sur le rendez-vous, comme la main
           l'écrirait : honoré (la marque de Grenat porte le moment
           « équipe »), absente (annulé, absente datée), ou annulé. Un
           rendez-vous déjà sorti de « confirmé » ne bouge pas. */
        const a = appointmentsStore.get().find((x) => x.id === g.rdvId);
        if (!a) return { reference: d.reference, ok: false, dit: 'Le rendez-vous n’est plus au Carnet.' };
        if (a.status === 'honoré' || a.status === 'annulé') return { reference: d.reference, ok: true, dit: `Le Carnet le disait déjà ${a.status}.` };
        const jour = le.slice(0, 10);
        appointmentsStore.set((prev) => prev.map((x) => {
          if (x.id !== g.rdvId || x.status === 'honoré' || x.status === 'annulé') return x;
          if (g.etat === 'honoré') return { ...x, status: 'honoré', honoreParGrenat: { le, moment: g.parLaDirection ? 'direction' : 'equipe' } };
          if (g.etat === 'absente') return { ...x, status: 'annulé', annuleeLe: le, absente: { le: jour, par: g.parLaDirection ? 'la direction' : 'l’équipe' } };
          return { ...x, status: 'annulé', annuleeLe: le, annuleePar: 'cliente' };
        }));
        noteLeFaitDuBureau(d.reference, `${g.etat === 'honoré' ? 'Passé honoré' : g.etat === 'absente' ? 'Notée absente' : 'Noté annulé'}, ${g.parLaDirection ? 'sur le mot de la direction' : 'sur la réponse de l’équipe'}.`, moi);
        return { reference: d.reference, ok: true, dit: g.etat === 'honoré' ? 'Passé honoré : sa facture suit.' : g.etat === 'absente' ? 'Notée absente.' : 'Noté annulé.' };
      }
    }
  };

  /** « Valider les N prêts » : chaque dossier, un à un, un résultat chacun. */
  const valideEnGroupe = async (dossiers: readonly DossierDEncaissement[], faitsFrais: FaitsDuBureau): Promise<ResultatDuGeste[]> => {
    const out: ResultatDuGeste[] = [];
    for (const d of dossiersAValiderEnGroupe(dossiers)) out.push(await applique(d, faitsFrais));
    return out;
  };

  /** Trancher un arbitrage : la clé du dossier, le mot de la direction. */
  const trancheLeDossier = (cle: string, mot: string, reference: string) => {
    tranche({ branchId: branch.id, cle, par: moi, mot });
    noteLeFaitDuBureau(reference, `Tranché par la direction : « ${mot} ».`, moi);
  };

  /* ══ DIRE LE PRIX — la mémoire des prix (phase G, choix O06) ═══════════
     La direction tranche un prix douteux et dit jusqu'où il porte. Dans
     tous les cas le Carnet reçoit le prix FIGÉ (`priceXof`), ce qui rend le
     prix sûr à la relecture suivante (prixEstSur) ; la clé du dossier est
     tranchée ; la décision se garde avec qui, quand, pourquoi. En plus :
     · « cliente » écrit le prix convenu sur sa fiche (`prixFixes`), là où le
       tarif de toujours le lira ;
     · « catalogue » écrit le prix de la prestation au Catalogue (prix fixe
       seulement). Rien n'est calculé ici : memoire-des-prix-pur. */
  const ditLePrix = (d: DossierDEncaissement, o: { portee: PorteeDuPrix; prixXof: number; raison: string }): ResultatDuGeste => {
    if (!d.rdvId || !d.cleDeDecision) return { reference: d.reference, ok: false, dit: 'Ce dossier se règle sur sa pièce.' };
    const a = appointmentsStore.get().find((x) => x.id === d.rdvId);
    if (!a) return { reference: d.reference, ok: false, dit: 'Le rendez-vous n’est plus au Carnet.' };
    const serviceIds = a.serviceIds ?? [];
    const sv = serviceIds.length === 1 ? servicesStore.get().find((s) => s.id === serviceIds[0]) : undefined;
    const prixFixe = sv ? isFixedPrice(sv) || (priceModeOf(sv) === 'fixe' && !sv.ratePerLock && !sv.prixParLongueur && !sv.paliersDeLocks && !sv.scalesWithModel) : undefined;
    const dit = { portee: o.portee, prixXof: o.prixXof, raison: o.raison, rdvId: a.id, clientId: a.clientId, serviceIds, avantXof: d.argentXof };
    const refus = refusDuPrixDit(dit, { prixFixe });
    if (refus) return { reference: d.reference, ok: false, dit: refus };
    const le = new Date().toISOString();
    appointmentsStore.set((prev) => prev.map((x) => (x.id === a.id && x.priceXof !== o.prixXof ? { ...x, priceXof: o.prixXof } : x)));
    if (o.portee === 'cliente' && a.clientId && sv) {
      clientsStore.set((prev) => prev.map((c) => (c.id === a.clientId && c.prixFixes?.[sv.id] !== o.prixXof ? { ...c, prixFixes: { ...(c.prixFixes ?? {}), [sv.id]: o.prixXof } } : c)));
    }
    if (o.portee === 'catalogue' && sv) {
      servicesStore.set((prev) => prev.map((s) => (s.id === sv.id && s.priceXof !== o.prixXof ? { ...s, priceXof: o.prixXof } : s)));
    }
    gardeUneDecisionDePrix(decisionDuPrixDit(dit, { branchId: branch.id, par: moi, le }));
    tranche({ branchId: branch.id, cle: d.cleDeDecision, par: moi, mot: `${francsDits(o.prixXof)} (${o.portee}) : ${o.raison.trim()}` });
    const ou = o.portee === 'cliente' ? ', convenu sur sa fiche' : o.portee === 'catalogue' ? ', posé au Catalogue pour toutes' : '';
    noteLeFaitDuBureau(d.reference, `Prix dit par la direction : ${francsDits(o.prixXof)}${ou} (${o.raison.trim()}).`, moi);
    return { reference: d.reference, ok: true, dit: `${francsDits(o.prixXof)}${ou} : le dossier passe « prêt », Opale émet la facture sur votre « Valider ».` };
  };

  /* ══ L'ABONNEMENT PROPOSÉ (O08) ════════════════════════════════════════
     Le brouillon d'Opale part sur le oui de la direction, par la salle
     d'attente (une ligne « programme », au nom de Perle, qui passe par le
     modèle d'ouverture si sa fenêtre est fermée) ; la clé se tranche, la
     proposition se tait quatre-vingt-dix jours. « Pas pour elle » la tait
     cent quatre-vingts jours. Rien n'est signé ici : la formule se prend à
     sa prochaine venue, au comptoir, ou dans Ma Couronne. */
  const nomDuSoin = (sid: string): string | undefined => { const sv = byId.get(sid); return sv ? nomDuSoinDit(sv) : undefined; };
  const proposeLAbonnement = (d: DossierDEncaissement, b: BrouillonDAbonnement): ResultatDuGeste => {
    if (me?.role !== 'souverain' && me?.role !== 'gerant') return { reference: d.reference, ok: false, dit: 'La direction seule propose une formule.' };
    const c = clients.find((x) => x.id === b.clientId);
    if (!c) return { reference: d.reference, ok: false, dit: 'Sa fiche n’existe plus.' };
    const numero = numeroDuProgramme(c.phone || c.phone2 || '');
    if (!numero) return { reference: d.reference, ok: false, dit: 'Pas de numéro WhatsApp sur sa fiche : rien ne part.' };
    const texte = messageDuBrouillon(b, { nomDe: nomDuSoin, lienCouronne: lienMaCouronne() });
    const lignes = lignesDeLaProgrammation({
      lotId: `prog-${uid()}`, branchId: branch.id, modele: 'libre', texte, prevuMs: Date.now(), repeter: 'jamais',
      agent: 'perle', mode: 'seul', telephone: 'moi', demander: false, prive: false, auteur: moi, ...(me?.user_id ? { auteurUserId: me.user_id } : {}),
    }, [{ clientId: c.id, nom: c.name, prenom: prenomDUsage(c) || c.name.trim().split(/\s+/)[0] || c.name, appel: appelDe(c), numero }], Date.now(), signeLeMessage);
    programmeLesLignes(lignes);
    tranche({ branchId: branch.id, cle: b.clePropose, par: moi, mot: `Formule « ${b.plan.name} » proposée par WhatsApp (Perle).` });
    noteLeFaitDuBureau(d.reference, `Formule « ${b.plan.name} » proposée par WhatsApp, au nom de Perle, sur le oui de la direction.`, moi);
    return { reference: d.reference, ok: true, dit: `Proposition de « ${b.plan.name} » déposée à la salle d’attente : elle part au nom de Perle.` };
  };
  const ecarteLAbonnement = (d: DossierDEncaissement, b: BrouillonDAbonnement, mot?: string): ResultatDuGeste => {
    if (me?.role !== 'souverain' && me?.role !== 'gerant') return { reference: d.reference, ok: false, dit: 'La direction seule écarte une proposition.' };
    tranche({ branchId: branch.id, cle: b.cleEcarte, par: moi, mot: mot?.trim() || 'Pas de formule à lui proposer pour l’instant.' });
    noteLeFaitDuBureau(d.reference, `Pas de formule pour elle (six mois)${mot?.trim() ? ` : ${mot.trim()}` : ''}.`, moi);
    return { reference: d.reference, ok: true, dit: 'Noté : aucune formule ne lui sera proposée pendant six mois.' };
  };

  return { applique, valideEnGroupe, trancheLeDossier, ditLePrix, proposeLAbonnement, ecarteLAbonnement, souverain };
}
