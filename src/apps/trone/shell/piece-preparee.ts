import type { Appointment } from '../../../shared/agenda';
import type { Client } from '../../../shared/clients';
import type { Service } from '../../../shared/catalog';
import { invoiceTotal, nouvelleFacture, type Invoice } from '../../../shared/finance';
import { versementsDejaRecus } from '../../../shared/terminer-et-regler-pur';
import {
  CHAMPS_DE_LA_FICHE_TOUJOURS, VERSION_DE_LA_PIECE_PREPAREE, empreinteDesChamps, lecteurDesChamps, nommeDejaUnePiece,
  type ChampsLus, type PiecePreparee,
} from '../../../shared/piece-preparee-pur';
import { lArgentDejaRecu } from '../routes/vente/encaissement-pur';
import { apptDueXof, prixAFiger, tarifsDuRituel } from '../routes/clients/_shared';
import { factureNeuveDuRituel } from '../routes/clients/actions';

/* ══ LA PIÈCE PRÉPARÉE, AU TRÔNE — 16 décembre 2026 ══════════════════════
   Ce que `useLaFinDuRituel` ① écrirait à la déclaration, calculé d'avance
   par le même chemin (`prixAFiger`, `tarifsDuRituel`, la pièce de
   « Terminer la séance », `versementsDejaRecus`), sur une VUE du rendez-vous
   et de la fiche qui relève chaque champ lu. Rien ne s'écrit ici : le
   magasin n'est pas touché, le numéro tiré n'est pas gardé (le serveur pose
   le sien). Voir `shared/piece-preparee-pur.ts`. */

export type ContexteDeLaPiece = {
  byId: Map<string, Service>;
  fiche: Client | undefined;
  bands: Parameters<typeof tarifsDuRituel>[1]['bands'];
  sets: Parameters<typeof tarifsDuRituel>[1]['sets'];
  cats: Parameters<typeof tarifsDuRituel>[1]['cats'];
  tousServices: readonly Service[];
  produits: readonly { id: string; priceXof: number }[];
  maintenantIso: string;
};

/** La pièce préparée d'un rendez-vous du jour, ou null quand il n'y a rien à
    préparer (rien à régler, une pièce nommée, un catalogue vide). */
export function laPiecePreparee(a: Appointment, ctx: ContexteDeLaPiece): PiecePreparee | null {
  if (a.status !== 'confirmé' || a.termineParElle || !a.date) return null;
  if (nommeDejaUnePiece(a as unknown as Record<string, unknown>)) return null;
  const lecteurFiche = ctx.fiche ? lecteurDesChamps(ctx.fiche) : null;
  const fiche = lecteurFiche?.vue;

  /* ① de la fin du rituel, pas à pas : le prix figé sur le rendez-vous tel
     qu'il est, puis tout le reste sur sa copie au prix figé, comme le magasin
     (`{ ...x, ...prixAFiger(x) }`). Les deux vues relèvent ce qu'on lit. */
  const lecteurAvant = lecteurDesChamps(a);
  const fige = prixAFiger(lecteurAvant.vue, ctx.byId);
  const lecteurApres = lecteurDesChamps<Appointment>({ ...a, ...fige });
  const frais = lecteurApres.vue;
  if (apptDueXof(frais, ctx.byId) <= 0) return null;
  const tarifs = tarifsDuRituel(frais, {
    client: fiche, bands: ctx.bands, sets: ctx.sets, cats: ctx.cats, byId: ctx.byId, tousServices: ctx.tousServices, produits: ctx.produits,
  });
  const neuve = factureNeuveDuRituel(frais, ctx.byId, a.branchId, tarifs.prixPlein, tarifs.gesteDe, fiche);
  if (neuve.status !== 'envoyée') return null;
  const inv: Invoice = nouvelleFacture(neuve);
  const deja = versementsDejaRecus({ rdvId: a.id, totalXof: invoiceTotal(inv), dejaRecu: lArgentDejaRecu(frais, a.date) });
  /* Le serveur pose l'identifiant, le numéro, la création et le rendez-vous. */
  const { id: _id, number: _numero, creeeLe: _creeeLe, ...facture } = inv;

  const avant = lecteurAvant.champs();
  const apres = lecteurApres.champs();
  const champsRdv: ChampsLus = avant === '*' || apres === '*' ? '*' : [...new Set([...avant, ...apres])].sort();
  const champsFiche = lecteurFiche?.champs() ?? [];
  return {
    v: VERSION_DE_LA_PIECE_PREPAREE,
    apptId: a.id,
    jour: a.date.slice(0, 10),
    branchId: a.branchId,
    prepareeLe: ctx.maintenantIso,
    rdv: { champs: champsRdv, empreinte: empreinteDesChamps(a as unknown as Record<string, unknown>, champsRdv) },
    fiche: ctx.fiche
      ? { id: ctx.fiche.id, champs: champsFiche, empreinte: empreinteDesChamps(ctx.fiche as unknown as Record<string, unknown>, champsFiche, CHAMPS_DE_LA_FICHE_TOUJOURS) }
      : null,
    ...(typeof fige.priceXof === 'number' ? { prixAFigerXof: fige.priceXof } : {}),
    facture: JSON.parse(JSON.stringify(facture)) as Record<string, unknown>,
    deja,
  };
}

/** Ce qui distingue deux pièces préparées, sans ce qui change à chaque calcul
    (les identifiants des lignes, l'heure) : le Trône ne réécrit que si cela bouge. */
export function signatureDeLaPiecePreparee(p: PiecePreparee): string {
  const lignes = (Array.isArray(p.facture.lines) ? p.facture.lines as Record<string, unknown>[] : []).map(({ id: _id, ...l }) => l);
  return JSON.stringify([p.jour, p.rdv, p.fiche, p.prixAFigerXof ?? null, { ...p.facture, lines: lignes }, p.deja]);
}
