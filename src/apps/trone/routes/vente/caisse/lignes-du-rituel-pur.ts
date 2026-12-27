/* ══ LES LIGNES D'UN RITUEL SUR SA PIÈCE — 3 décembre 2026 (Portes, V3) ═══
   Sorties de la fenêtre « Encaisser le rituel » (`clients/actions.tsx`, où
   elles vivaient en fermeture dans `confirm`) pour que la vente de la Caisse
   écrive LA MÊME pièce par LA MÊME règle quand elle reprend la pièce d'un
   rituel (P9, écran F de la maquette RL9nsdpE…). Déplacement seul : la
   fenêtre les importe, et `scripts/verifie-la-piece-reprise` prouve, sur des
   cas variés, la même sortie que la fermeture d'avant.

   LA RÈGLE, inchangée (17 et 18 août, 4 septembre, 7 novembre 2026) :
   · une ligne PAR prestation, à son prix plein au tarif de la tête, sa remise
     de ligne SUR elle (l'index vient de `serviceIds`, jamais de la liste
     retrouvée au catalogue) ;
   · ce que contient un forfait se grave sur sa ligne ;
   · le net au-dessus des prix pleins s'écrit en clair (« Ajustement ») ;
   · l'écart sous les prix pleins se lit en remise globale
     (`remiseDuRituelSurLaPiece`), jamais en rabotant une ligne ;
   · LE MOMENT PAYÉ EN PLUSIEURS VENUES SE FACTURE EN UNE LIGNE, au montant de
     sa part (« le tiers », « le quart ») : ventilé sur les prix pleins, il se
     lirait comme un Moment remisé des deux tiers. Aucune remise globale.

   Sans magasin ni React : seule `ligneFacture` tire l'identifiant d'une
   ligne. */
import { ligneFacture, type Invoice, type InvoiceLine, type InvoicePayment } from '../../../../../shared/finance';
import { invoiceReglements, ligneNetXof } from '../../../../../shared/finance-pur';

/** Ce qu'il faut savoir du rituel pour écrire ses lignes. */
export type LeRituelDesLignes<S extends { id: string; name: string; includes?: readonly unknown[] }> = {
  /** Les prestations retrouvées au catalogue (`apptServices`), dans leur ordre. */
  services: readonly S[];
  /** `serviceIds` du rendez-vous : c'est d'ici que vient l'index de la remise de ligne. */
  serviceIds: readonly string[];
  /** Le prix plein de chaque prestation au tarif de la tête (`personalPriceXof`), aligné sur `services`. */
  pleinsXof: readonly number[];
  /** La remise de la ligne à la position `i` de `serviceIds` (`remiseDeLigne`). */
  remiseDe: (i: number) => { pct: number; xof: number };
  /** Un Moment payé en plusieurs venues (`momentEnTrois`) : une ligne, à sa part. */
  moment: boolean;
  /** Le nom du forfait posé, vide sans forfait. */
  nomForfait: string;
  /** Le libellé du rituel quand aucun nom de forfait ne le dit (`apptLabel`). */
  libelle: string;
  /** Ce que vaut le rituel : son net (forfait, prix figé, part d'un Moment). */
  netXof: number;
  /** Ce que contient un forfait, gravé sur sa ligne (`detailDuForfait`). */
  detailDe: (sv: S, unitXof: number) => string[];
  /** LES LIGNES EXCEPTIONNELLES du rendez-vous (27 décembre 2026) : une ligne chacune, à son prix, après les gestes. */
  libres?: readonly { libelle: string; prixXof: number }[];
};

/** LES LIGNES DU RITUEL, comme la fenêtre les écrit depuis le 17 août 2026. */
export function lignesDuRituel<S extends { id: string; name: string; includes?: readonly unknown[] }>(o: LeRituelDesLignes<S>): InvoiceLine[] {
  const { services, nomForfait, libelle, netXof: net } = o;
  const libres = (o.libres ?? []).map((l) => ({ libelle: l.libelle, prixXof: Math.max(0, Math.round(l.prixXof)) }));
  if (services.length === 0 && libres.length === 0) return [ligneFacture(nomForfait || libelle, net)];
  /* LE TIERS DU MOMENT SE FACTURE EN UNE LIGNE (7 novembre 2026) : « Le
     Moment se paie en 3 fois ». Ventilé sur les prix pleins des gestes,
     il se lirait comme un Moment remisé des deux tiers : or le tiers est
     une part d'un prix entier, jamais une remise. Sa pièce porte donc
     une ligne, au montant du tiers, et aucune remise globale. */
  if (o.moment) return [ligneFacture(nomForfait || libelle, net)];
  /* LA REMISE DE LIGNE RESTE SUR SA LIGNE — 18 août 2026 : « je dois
     voir la remise de 20 000 F sur la ligne de la prestation, avec les
     60 000 F barrés ». La ligne porte donc son prix plein ET sa remise ;
     seule la part restante (forfait, geste global) va à la remise globale.
     L'index vient de `serviceIds`, pas de `services` — même garde que
     dans `alignerFacturesDuRituel` : les deux divergent dès qu'une fiche
     a quitté le catalogue, et la remise irait au geste voisin. */
  const posRituel = services.map((sv) => o.serviceIds.indexOf(sv.id));
  const grossSum = o.pleinsXof.reduce((s, w) => s + w, 0) + libres.reduce((s, l) => s + l.prixXof, 0);
  const l = services.map((sv, idx) => {
    const ligne = ligneFacture(sv.name, o.pleinsXof[idx]);
    const r = o.remiseDe(posRituel[idx] >= 0 ? posRituel[idx] : idx);
    if (r.pct > 0) ligne.discountPct = r.pct;
    if (r.xof > 0) ligne.discountXof = r.xof;
    /* CE QUE LE FORFAIT CONTIENT, GRAVÉ SUR LA PIÈCE — 4 septembre 2026. Le
       contenu est ÉCRIT, jamais relu au catalogue : c'est la même règle
       que les prix d'époque. */
    const dedans = (sv.includes?.length ?? 0) > 0 ? o.detailDe(sv, ligne.unitXof) : [];
    if (dedans.length > 0) ligne.detail = dedans;
    return ligne;
  });
  /* La ligne exceptionnelle (27 décembre 2026) : son libellé, son prix, telle que la fenêtre l'a posée. */
  for (const x of libres) l.push(ligneFacture(x.libelle, x.prixXof));
  /* Cas rare : le net dépasse la somme des prix pleins (montant convenu
     au-dessus du barème). On l'ajoute en clair plutôt que de gonfler les
     lignes — même geste que `alignerFacturesDuRituel`. */
  if (net > grossSum) l.push(ligneFacture('Ajustement · prix consenti ce jour-là', net - grossSum));
  return l;
}

/** LA REMISE GLOBALE DU RITUEL : l'écart entre le net de ses lignes et ce
    qu'il vaut. Elle se mesure contre le net des LIGNES — les remises de ligne
    y sont déjà —, jamais contre les prix pleins, qui les compteraient deux
    fois. Sans prestation reconnue, aucune. */
export function remiseDuRituelSurLaPiece(lignes: readonly InvoiceLine[], avecPrestations: boolean, netXof: number): number {
  const netDesLignes = lignes.reduce((s, l) => s + ligneNetXof(l), 0);
  return avecPrestations && netDesLignes > netXof ? netDesLignes - netXof : 0;
}

/** LA NOTE DE L'ARGENT DU CARNET MONTÉ SUR UNE PIÈCE. « Terminer la séance »
    (`versementsDejaRecus`), la pièce neuve de la vente et la pièce reprise
    (`lArgentAMonterSurLaPiece`) y montent, sous la méthode « Acompte », ce que
    le carnet avait reçu avant elle, avec cette note (`lArgentDejaRecu`). */
export const NOTE_DU_CARNET_MONTE = 'Reçu au Carnet avant le comptoir';

/** L'ACOMPTE VRAI : un versement « Acompte » qui n'est pas l'argent du carnet
    monté (relecture du 3 décembre 2026, V3). Lu comme l'acompte, cet argent
    cachait la case « Acompte reçu et vérifié », et l'acompte vrai ne montait
    plus jamais sur la pièce : la vente le redemandait, ou la pièce restait
    « envoyée » d'un reste que le rendez-vous ne devait plus. */
export const estLAcompteVrai = (v: Pick<InvoicePayment, 'method' | 'note'>): boolean =>
  v.method === 'Acompte' && !(v.note ?? '').startsWith(NOTE_DU_CARNET_MONTE);

/** L'ACOMPTE N'EST CONSOMMÉ QU'UNE FOIS SUR UNE PIÈCE — 6 novembre 2026
    (Terminer et régler) : quand elle a déclaré avoir terminé, le Trône a déjà
    monté son acompte sur la pièce (`useLaFinDuRituel`). Encaissée ensuite au
    comptoir, la pièce ne le reçoit pas une seconde fois. L'argent du carnet
    monté sous la même méthode n'est pas lui (`estLAcompteVrai`). */
export const acompteDejaSurLaPiece = (piece: Invoice | null | undefined): boolean =>
  !!piece && invoiceReglements(piece).some(estLAcompteVrai);
