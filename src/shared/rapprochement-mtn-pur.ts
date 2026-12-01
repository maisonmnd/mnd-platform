/* ══ LE RAPPROCHEMENT MTN — 1er décembre 2026 ═════════════════════════════
   Audit du Trône, point B8 (validé par Yéman). Le solde du compte de
   collecte, lu chez MTN (Finances › MTN MoMo), n'était jamais mis face au
   tiroir « MTN Collection » des Caisses, qui en est le livre. Deux chiffres
   pour le même compte, et personne pour dire pourquoi ils diffèrent.

   ICI : le solde LU et le solde du LIVRE, chacun avec sa date ; l'écart ; et
   ce que la Maison sait déjà de cet écart, ligne à ligne, depuis le registre
   des règlements MTN (`collectes_mtn`, 0200). Ce qui reste se dit « à
   expliquer », jamais deviné.

   CE QUI EST SUR LE COMPTE ET SUR AUCUN TIROIR (l'écart attendu, positif) :
     · les MERCIS reçus par MTN : la pièce les porte à part (`tipXof`), le
       tiroir ne compte que le versement ; l'argent reste chez MTN, dû à
       l'équipe, qui reçoit ses pourboires en espèces le 5 ;
     · les ESSAIS reçus (100 F de la direction) : ils n'écrivent rien ;
     · les règlements reçus « À RAPPROCHER » (déjà réglée, reste changé, pièce
       introuvable) : l'argent est arrivé, rien ne le porte.
   Les frais, eux, ne font pas d'écart : depuis le 20 novembre 2026 le tiroir
   reçoit le versement, plus les frais gardés (entrée hors activité), moins
   les frais non couverts (dépense), soit exactement ce que MTN crédite.

   CE QUI NE PASSE PAS PAR LE TRÔNE (et fait le reste à expliquer) : un dépôt
   à l'agence, un retrait, un virement vers le compte de paie demandé à MTN.

   LE COMPTE DE PAIE n'a pas de tiroir : la paie qui en part n'écrit
   « Salaires » sur aucune caisse. Son solde se lit chez MTN ; il ne se
   rapproche pas d'un livre, et l'écran le dit, avec ce qui en est parti.

   Pur : ni magasin ni horloge lue en douce. Le banc
   `verifie-la-tresorerie-des-30-jours` le rejoue. */

import { fraisDeMtn } from './collecte-mtn-pur';
import { jourCourtDit, luDit, type LectureDuCompte } from './position-de-la-maison-pur';

/** Une ligne de `collectes_mtn`, telle que le rapprochement la lit. */
export type CollecteVue = {
  reference: string;
  genre: string;
  etat: string;
  montant_xof: number;
  pourboire_xof?: number | null;
  frais_xof?: number | null;
  a_rapprocher?: string | null;
  repondu_le?: string | null;
  demande_le?: string | null;
};

/** Une ligne de `paie_envois_mtn`, telle que le compte de paie la lit. */
export type EnvoiVu = { genre: string; etat: string; montant_xof: number; repondu_le?: string | null; programme_le?: string | null };

export type ExplicationDeLEcart = {
  cle: 'mercis' | 'essais' | 'a-rapprocher';
  dit: string;
  /** Positif : sur le compte MTN, sur aucun tiroir. */
  xof: number;
  nombre: number;
  /** Du premier au dernier, jours ISO. */
  du?: string;
  au?: string;
};

export type RapprochementMtn = {
  lu: { soldeXof: number; quand: string } | null;
  livre: { soldeXof: number; quand: string } | null;
  /** Lu moins livre ; `null` quand l'un des deux manque. */
  ecartXof: number | null;
  explications: ExplicationDeLEcart[];
  expliqueXof: number;
  /** L'écart que rien de connu n'explique ; `null` sans écart. */
  resteXof: number | null;
  /** Le compte de paie : son solde lu, et ce qui en est parti, reçu par MTN. */
  paie: { soldeXof: number | null; quand: string; envoyesXof: number; envois: number; depuis: string };
};

const entier = (n: unknown): number => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? v : 0;
};
const jourDe = (iso: string | null | undefined): string => {
  const ms = Date.parse(String(iso ?? ''));
  return Number.isFinite(ms) ? new Date(ms + 60 * 60 * 1000).toISOString().slice(0, 10) : '';
};
/** Ce que MTN a réellement crédité d'une demande reçue : le montant moins ses frais. */
const creditee = (c: CollecteVue): number => {
  const frais = Number.isFinite(Number(c.frais_xof)) && Number(c.frais_xof) > 0 ? entier(c.frais_xof) : fraisDeMtn(entier(c.montant_xof));
  return Math.max(0, entier(c.montant_xof) - frais);
};

const bornes = (l: readonly CollecteVue[]): { du?: string; au?: string } => {
  const jours = l.map((c) => jourDe(c.repondu_le ?? c.demande_le)).filter(Boolean).sort();
  return jours.length ? { du: jours[0], au: jours[jours.length - 1] } : {};
};
const periodeDite = (e: { du?: string; au?: string }): string =>
  !e.du ? '' : e.du === e.au ? `, le ${jourCourtDit(e.du)}` : `, du ${jourCourtDit(e.du)} au ${jourCourtDit(e.au)}`;

/** LE RAPPROCHEMENT du compte de collecte et de son tiroir, et le compte de paie. */
export function rapprochementMtn(o: {
  /** Le compte de collecte lu chez MTN. */
  collecte: LectureDuCompte | null;
  /** Le tiroir « MTN Collection » : son solde (celui des Caisses) et son dernier mouvement ; `null` : il n'existe pas encore. */
  livre: { soldeXof: number; dernierMouvement?: string } | null;
  collectes: readonly CollecteVue[];
  /** Le compte de paie lu chez MTN, et ses envois. */
  paie: LectureDuCompte | null;
  envois: readonly EnvoiVu[];
  /** Le premier jour compté pour les envois du compte de paie (le 1er du mois). */
  envoisDepuis: string;
  maintenantMs: number;
}): RapprochementMtn {
  const lu = o.collecte && typeof o.collecte.soldeXof === 'number' && Number.isFinite(o.collecte.soldeXof)
    ? { soldeXof: entier(o.collecte.soldeXof), quand: o.collecte.luLeMs ? luDit(o.collecte.luLeMs, o.maintenantMs) : 'lu' }
    : null;
  const livre = o.livre
    ? { soldeXof: entier(o.livre.soldeXof), quand: o.livre.dernierMouvement ? `livre au ${jourCourtDit(o.livre.dernierMouvement)}` : 'livre, sans mouvement ce mois' }
    : null;

  const recues = o.collectes.filter((c) => c && c.etat === 'recu');
  const aRapprocher = recues.filter((c) => !!c.a_rapprocher);
  const essais = recues.filter((c) => c.genre === 'essai' && !c.a_rapprocher);
  const reglees = recues.filter((c) => c.genre !== 'essai' && !c.a_rapprocher);
  const avecMerci = reglees.filter((c) => entier(c.pourboire_xof) > 0);

  const explications: ExplicationDeLEcart[] = [];
  const mercisXof = avecMerci.reduce((s, c) => s + entier(c.pourboire_xof), 0);
  if (mercisXof > 0) {
    const b = bornes(avecMerci);
    explications.push({ cle: 'mercis', xof: mercisXof, nombre: avecMerci.length, ...b,
      dit: `Les mercis reçus par MTN (${avecMerci.length})${periodeDite(b)} : sur le compte, dus à l’équipe, le tiroir ne les compte pas.` });
  }
  const essaisXof = essais.reduce((s, c) => s + creditee(c), 0);
  if (essaisXof > 0) {
    const b = bornes(essais);
    explications.push({ cle: 'essais', xof: essaisXof, nombre: essais.length, ...b,
      dit: `Les essais reçus (${essais.length})${periodeDite(b)} : ils n’écrivent sur aucun tiroir.` });
  }
  const rapXof = aRapprocher.reduce((s, c) => s + creditee(c), 0);
  if (rapXof > 0) {
    const b = bornes(aRapprocher);
    explications.push({ cle: 'a-rapprocher', xof: rapXof, nombre: aRapprocher.length, ...b,
      dit: `Les règlements reçus à rapprocher (${aRapprocher.length})${periodeDite(b)} : arrivés chez MTN, sur aucune pièce.` });
  }
  const expliqueXof = explications.reduce((s, e) => s + e.xof, 0);
  const ecartXof = lu && livre ? lu.soldeXof - livre.soldeXof : null;

  const partis = o.envois.filter((e) => e && e.etat === 'recu' && jourDe(e.repondu_le ?? e.programme_le) >= o.envoisDepuis);
  const paieLue = !!o.paie && typeof o.paie.soldeXof === 'number' && Number.isFinite(o.paie.soldeXof);
  return {
    lu, livre, ecartXof, explications, expliqueXof,
    resteXof: ecartXof === null ? null : ecartXof - expliqueXof,
    paie: {
      soldeXof: paieLue ? entier(o.paie!.soldeXof) : null,
      quand: paieLue && o.paie!.luLeMs ? luDit(o.paie!.luLeMs, o.maintenantMs) : 'pas lu',
      envoyesXof: partis.reduce((s, e) => s + Math.max(0, entier(e.montant_xof)), 0),
      envois: partis.length,
      depuis: o.envoisDepuis,
    },
  };
}
