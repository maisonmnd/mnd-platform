/* LA RELANCE DU DEVIS, À TROIS JOURS — 18 décembre 2026 (Rubis, lot 2b).

   « Une seule relance, à J+3 » (Yéman, la règle du professionnel des devis).
   Quand la Maison ouvre ses propositions sur son téléphone (la carte « Son
   téléphone » de la consultation), le Trône dépose dans la salle d'attente
   UNE ligne, une par devis (`idDeLaRelanceDuDevis`), qui partira trois jours
   plus tard à 10 h, heure de Cotonou (le dimanche passe au lundi). Le
   facteur (`envois-partent`) la porte avec le modèle `devis_pret` et son
   bouton « Voir mes propositions », qui ouvre sa page du devis.

   JUSTE AVANT DE PARTIR, le facteur RELIT LE DEVIS
   (`pourquoiLaRelanceDuDevisNePartPlus`) : effacé, plus un devis, un autre
   lien, déjà accepté (ou sa place prise, son acompte réglé), refusé, ou déjà
   relancé à la main par l'équipe depuis le dépôt, et elle ne part pas
   (« périmé », la raison dite). Partie, le facteur pose la marque de la
   relance sur le devis (`relanceDuDevis`) : la carte « Relancer le devis »
   d'Aujourd'hui repart de là, comme après une relance à la main.

   La porte d'Opale s'y applique comme à tout modèle automatique (registre
   de `porte-des-modeles-pur`, famille `relance-devis`) : jamais deux fois,
   rien à qui a écrit depuis le dépôt (la conversation est ouverte, l'équipe
   ou Opale y répond), sa civilité juste.

   Le bloc ⟨relance-du-devis⟩ vit à l'identique dans `envois-partent`
   (`node scripts/terminer-copie-serveur.mjs` ; le banc des douze lunes
   compare). Module PUR : ni Supabase, ni DOM, ni horloge. */
import { DECALAGE_DU_SALON_H } from './salle-des-envois';

/* ⟨relance-du-devis⟩ */
/** Le type de la ligne d'envoi. */
export const TYPE_DE_LA_RELANCE_DU_DEVIS = 'relance-devis';
/** LE MODÈLE META (Utility, français), pour la relance et pour le lien hors
    fenêtre : « Bonjour {{1}}, votre devis de la Maison MND est prêt : vos
    propositions vous attendent. Choisissez la vôtre, puis validez d’un
    toucher. » Pied : la devise. Bouton « Voir mes propositions », adresse
    dynamique de la page de paiement (`…/trone/payer.html?tg={{1}}`), {{1}}
    étant `d-<jeton>` (`parametreDuDevis`). */
export const MODELE_DES_PROPOSITIONS = 'devis_pret';
/** Les mots du modèle, {{1}} posé : ce que le fil montre de ce qui est parti. */
export const texteDesPropositions = (appel: string): string =>
  `Bonjour ${appel.replace(/\s+/g, ' ').trim() || 'à vous'}, votre devis de la Maison MND est prêt : vos propositions vous attendent. Choisissez la vôtre, puis validez d’un toucher.`;

/** Le devis tel que la relance le relit, juste avant de partir. */
export type DevisALaRelance = {
  kind?: string;
  status?: string;
  lienDuDevis?: {
    jeton?: string;
    accepteLe?: string;
    place?: { jour?: string };
    paiement?: { le?: string };
  };
  relanceDuDevis?: { le?: string };
};

/** POURQUOI LA RELANCE NE PART PLUS, ou `null` : elle part. Le devis relu
    doit être encore un devis envoyé, au même lien, sans réponse (ni accepté,
    ni place, ni acompte, ni refus), et pas relancé à la main depuis le dépôt.
    Ses choix validés sans « Oui, j'accepte le devis » attendent encore : la
    relance part. */
export function pourquoiLaRelanceDuDevisNePartPlus(
  d: DevisALaRelance | null | undefined,
  l: { jeton?: unknown; deposeLe?: unknown },
): string | null {
  if (!d) return 'le devis n’existe plus';
  if (d.kind !== 'devis') return 'la pièce n’est plus un devis';
  const lien = d.lienDuDevis;
  if (!lien?.jeton || lien.jeton !== String(l.jeton ?? '')) return 'son lien a changé';
  if (lien.paiement?.le || lien.place?.jour || lien.accepteLe) return 'elle a déjà accepté son devis';
  if (d.status === 'refusée') return 'le devis est refusé';
  if (d.status !== 'envoyée') return 'le devis n’attend plus sa réponse';
  const relance = Date.parse(String(d.relanceDuDevis?.le ?? ''));
  const depose = Date.parse(String(l.deposeLe ?? ''));
  if (Number.isFinite(relance) && (!Number.isFinite(depose) || relance >= depose)) return 'l’équipe l’a déjà relancée';
  return null;
}
/* ⟨/relance-du-devis⟩ */

/** Trois jours sans réponse (la règle des devis, choix C05). */
export const JOURS_AVANT_LA_RELANCE = 3;
/** L'heure de la relance, heure de Cotonou (celle des relances de la Maison). */
export const HEURE_DE_LA_RELANCE_DU_DEVIS = 10;

/** La ligne de la relance : une par devis, jamais deux (la clé primaire). */
export const idDeLaRelanceDuDevis = (pieceId: string): string =>
  `env-relance-devis-${pieceId}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 160);

/** QUAND ELLE PART : trois jours après, à 10 h, heure de Cotonou ; un
    dimanche passe au lundi. */
export function partDeLaRelanceDuDevis(maintenantMs: number): number {
  const decalage = DECALAGE_DU_SALON_H * 3_600_000;
  const jour = new Date(maintenantMs + decalage);
  jour.setUTCHours(0, 0, 0, 0);
  jour.setUTCDate(jour.getUTCDate() + JOURS_AVANT_LA_RELANCE);
  if (jour.getUTCDay() === 0) jour.setUTCDate(jour.getUTCDate() + 1);
  return jour.getTime() + HEURE_DE_LA_RELANCE_DU_DEVIS * 3_600_000 - decalage;
}

/** LE COLIS : son appel dans le corps, `d-<jeton>` dans le bouton. */
export const colisDeLaRelanceDuDevis = (o: { numero: string; appel: string; parametre: string }) => ({
  genre: 'whatsapp' as const,
  numero: o.numero,
  modele: MODELE_DES_PROPOSITIONS,
  composants: [
    { type: 'body' as const, parameters: [{ type: 'text' as const, text: o.appel.replace(/\s+/g, ' ').trim() || 'à vous' }] },
    { type: 'button' as const, sub_type: 'url' as const, index: '0', parameters: [{ type: 'text' as const, text: o.parametre }] },
  ],
  texteAuFil: texteDesPropositions(o.appel),
  parQui: 'Le Trône',
});
