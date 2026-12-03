import { appelDe } from './civilite';
import { dateDite } from './bilan-document';
import { maisonNom, signeLeMessage } from './identite';
import { envoieSurWhatsApp, type ResultatDEnvoi } from './whatsapp';
import type { InvoicePdfData } from './pdf';
import { BOUTONS_DE_L_ACCORD, QUESTION_DE_L_ACCORD, doitDemanderLAccord } from './accord-whatsapp-pur';

/* ══ JAMAIS DE REÇU POUR UN RATTRAPAGE — 18 octobre 2026 ═══════════════
   « Toutes les régularisations de versement des RDV du passé ne doivent en
   aucun cas recevoir un message de reçu de paiement. Juste les versements du
   jour et ceux qui sont prépayés. Je suis seule à travailler et j'accuse
   beaucoup de retard. Ne pas faire voir mon retard aux clients. » (Yéman)

   Le reçu part seulement pour l'argent reçu AUJOURD'HUI, pour un rituel
   d'aujourd'hui ou à venir (prépayé). Un rituel d'un jour passé, réglé ce
   matin ou daté de son jour, ne réveille personne : c'est la date du
   RITUEL qui juge, pas celle de la saisie. Une vente sans rituel juge sur
   son seul jour. */
export const recuAEnvoyer = (o: { jourDuPaiement: string; jourDuRituel?: string; aujourdhui: string }): boolean =>
  o.jourDuPaiement === o.aujourdhui && (!o.jourDuRituel || o.jourDuRituel >= o.aujourdhui);

/** POURQUOI LE REÇU NE PART PAS, DIT VRAI (relecture du 3 décembre 2026,
    les Portes du paiement, V3). La vente disait « un rattrapage d'un jour
    passé » aussi pour l'argent reçu AUJOURD'HUI sur le rituel d'un autre jour
    (la cliente revenue payer le reste) : c'est la règle du 18 octobre qui le
    tient, la date du rituel juge, et l'écran le dit tel quel. `null` : le
    reçu peut partir. `dateDe` : la date dite à l'écran. */
export const raisonSansRecu = (
  o: { jourDuPaiement: string; jourDuRituel?: string; aujourdhui: string },
  dateDe: (iso: string) => string,
): string | null => {
  if (recuAEnvoyer(o)) return null;
  if (o.jourDuPaiement !== o.aujourdhui) return 'Reçu non envoyé : la vente est datée d’un autre jour, et un rattrapage ne prévient pas la cliente.';
  return `Reçu non envoyé : le rituel date du ${dateDe(o.jourDuRituel ?? o.jourDuPaiement)}, et le règlement d’un rituel passé ne prévient pas la cliente (règle du 18 octobre).`;
};

/* ══ LE REÇU PART SEUL SUR SON WHATSAPP — 16 octobre 2026 ═══════════════
   MND PAY, sa décision : « envoyé seul sur son WhatsApp, dès que c'est
   payé ». Même chemin que le bilan de séance (`envoieLeBilan`) : dans la
   fenêtre de 24 heures, le PDF part avec un mot ; hors fenêtre, Meta
   n'accepte qu'un modèle approuvé, `recu_de_paiement`, qui porte le PDF en
   en-tête. Tant que Meta ne l'a pas approuvé, le refus se dit tel quel et
   la caissière garde le bouton « Lien WhatsApp » d'avant.

   Le modèle à créer chez Meta (catégorie Utilitaire, français) :
     en-tête : Document
     corps   : « Bonjour {{1}}, nous avons bien reçu votre règlement de {{2}}
               le {{3}}. Votre reçu est joint. »
     pied    : « mi nyɔ́ ɖɛkpɛ, votre beauté est déjà là »
   {{1}} son appel (« Madame Awa »), {{2}} le montant, {{3}} le jour AVEC
   l'année (règle de la Maison sur toute date qu'une cliente lit). */

export const MODELE_RECU = 'recu_de_paiement';

type Porteuse = Parameters<typeof appelDe>[0] & { id: string; phone?: string; branchId?: string };

/** Les trois variables du modèle. */
export const variablesDuRecu = (c: Porteuse, montant: string, jourIso: string): string[] =>
  [appelDe(c), montant, dateDite(jourIso)];

/** Le mot qui accompagne le PDF dans la fenêtre. */
/* Sans le numéro de la pièce (18 octobre 2026) : WhatsApp prenait
   « 2026-0160 » pour un téléphone. Il vit dans le nom du PDF joint. */
export const motDuRecu = (c: Porteuse, montant: string, jourIso: string): string =>
  signeLeMessage(`${maisonNom()} · reçu\nBonjour ${appelDe(c)}, nous avons bien reçu votre règlement de ${montant} le ${dateDite(jourIso)}. Votre reçu est joint.`);

/** ENVOIE LE REÇU. Jamais d'exception : la vente est faite, un reçu qui ne
    part pas se dit à l'écran, il ne défait rien. */
export async function envoieLeRecu(o: {
  client: Porteuse;
  pdf: InvoicePdfData;
  montant: string;
  jourIso: string;
  parQui?: string;
  /** Une clé d'unicité : deux postes n'envoient qu'un reçu (règlement en ligne,
      25 octobre 2026). ENTIÈRE, sans suffixe d'étape (1er novembre 2026,
      une-piece-un-message-pur.ts) : le mot et le modèle la partagent. La
      fenêtre fermée se juge au serveur AVANT la réservation, et une étape
      refusée par Meta rend la clé (« non-remis ») : la suivante la reprend. */
  cleUnique?: string;
}): Promise<ResultatDEnvoi> {
  const tel = (o.client.phone ?? '').trim();
  if (!tel) return { ok: false, erreur: 'Pas de numéro sur sa fiche : le reçu n’est pas parti.' };
  const { invoiceEnPiece } = await import('./pdf');
  const piece = await invoiceEnPiece(o.pdf);
  const base = { numero: tel, piece, clientId: o.client.id, branchId: o.client.branchId, parQui: o.parQui };
  const cle = o.cleUnique ? { cleUnique: o.cleUnique } : {};
  let r = await envoieSurWhatsApp({ ...base, texte: motDuRecu(o.client, o.montant, o.jourIso), ...cle });
  /* Le mot est passé : la fenêtre de 24 heures est ouverte, la question des
     nouvelles peut suivre (2 novembre 2026, une seule fois pour toujours). */
  if (r.ok) void demandeLAccordApresLeRecu(o.client, o.parQui);
  if (!r.ok && /fenêtre/i.test(r.erreur)) {
    r = await envoieSurWhatsApp({
      ...base, modele: MODELE_RECU, variables: variablesDuRecu(o.client, o.montant, o.jourIso), enTete: 'document', ...cle,
    });
  }
  return r;
}

/** L'ACCORD DES NOUVELLES APRÈS UN REÇU — 2 novembre 2026, maquette
    « Nouvelles par WhatsApp » (Q6aGAyTUKKJc6c2roJgHhN), choix de Yéman au
    sélecteur : la question suit un reçu parti DANS la fenêtre de 24 heures
    (message libre, deux boutons), une seule fois par personne pour toujours,
    jamais pour un enfant ni une fiche qui a déjà répondu. La réponse est lue
    par le webhook (boutons NOUVELLES:oui / NOUVELLES:non). Jamais
    d'exception : le reçu est parti, la question n'est qu'un plus. */
export async function demandeLAccordApresLeRecu(client: Porteuse, parQui?: string): Promise<boolean> {
  try {
    const [{ clientsStore }, { estMineur }, { jourDuSalon }] = await Promise.all([import('./clients'), import('./clients-pur'), import('./envois')]);
    const fiche = clientsStore.get().find((c) => c.id === client.id);
    const tel = (fiche?.phone ?? client.phone ?? '').trim();
    if (!fiche || !tel) return false;
    const aujourdhui = jourDuSalon(new Date().toISOString());
    const juge = doitDemanderLAccord(fiche, { moment: 'recu', fenetreOuverte: true, estEnfant: estMineur(fiche, aujourdhui) });
    if (!juge.oui) return false;
    const r = await envoieSurWhatsApp({
      numero: tel, texte: QUESTION_DE_L_ACCORD, boutons: BOUTONS_DE_L_ACCORD.map((b) => ({ id: b.id, titre: b.titre })),
      clientId: fiche.id, branchId: fiche.branchId, parQui, cleUnique: `accord-nouvelles-${fiche.id}`,
    });
    if (!r.ok) return false;
    clientsStore.set((prev) => prev.map((c) => (c.id === fiche.id ? { ...c, nouvellesDemandeesLe: aujourdhui } : c)));
    return true;
  } catch {
    return false;
  }
}
