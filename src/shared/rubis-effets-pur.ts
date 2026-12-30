/**
 * Rubis : ce que la consultation écrit dans le Trône.
 *
 * Le moteur (rubis-vue-pur) rend, à côté de l'écran, des FAITS (`aEcrire`) :
 * la tête, les réponses, les propositions ligne à ligne, son choix, sa place.
 * Ce module en tire les pièces que le Trône connaît déjà, sans rien inventer :
 *
 * - UN devis par consultation. Le Trône ne porte qu'une proposition par
 *   devis : on écrit celle qu'elle a choisie ; si elle réfléchit, la
 *   conseillée ; si elle a dit non pour le prix, la moins chère. Les autres
 *   se lisent dans la note du devis et dans son bilan. Le choix d'un toucher
 *   sur son téléphone viendra avec le Devis en direct (lot suivant).
 * - Les lignes viennent du Catalogue (`serviceId`, `produitId`) ; une ligne
 *   prévue plus tard porte sa semaine et n'entre pas dans la séance.
 * - La remise s'écrit EN FRANCS, au montant que l'écran a montré : le total
 *   de la pièce est celui qu'elle a vu, au franc près. La consultation réglée
 *   se déduit comme partout au Trône (remise nommée + ligne de la privée).
 * - Le bilan prend la forme du registre des bilans (jauges, points, rituel) :
 *   la fiche et Ma Couronne le lisent sans rien apprendre de neuf.
 * - Les réponses se rangent sur la fiche, dans le format des consultations
 *   (« ── Consultation · … ── », une question par numéro).
 *
 * PUR : ni magasin, ni React, ni réseau. La page (LaConsultation.tsx) écrit.
 */
import type { Invoice, InvoiceLine } from './finance';
import type { InvoicePdfData } from './pdf';
import type { Bilan, JaugeBilan, TempsRituel } from './bilans';
import { LIBELLE_DE_LA_CONSULTATION_DEDUITE } from './devis-remis-pur';
import { ligneDeLaPrivee } from './devis-lisible-pur';
import { JOURS_DU_REGARD, REGARD_ACCUEIL, REGARD_ORIGINE } from './regard-deduit-pur';
import { REGARDS } from './prochaine-marche-pur';
import { RETOUCHE_ADULTE, RETOUCHE_KIDS } from './retouche-comprise-pur';

export type LigneEcrite = {
  id: string; nom: string; clair: string; n: number; u: number; xof: number; w: number;
  ven: boolean; ws: number[] | null; deduit: boolean; produit: boolean; chezElle: boolean;
  forfait: boolean; minutes: number; dit: string; contient: string[] | null;
  /** la création d'après un défaisage : une autre journée (`w` = 1, le jour se choisit au Carnet) */
  autreJour?: boolean;
  /** LA REMISE DE LA LIGNE (23 décembre 2026) : le brut de la ligne, sa remise en francs (`xof` = `brut` − `remise`), et son mot (« − 50 % ») */
  brut?: number; remise?: number; remiseDit?: string;
};
export type PropositionEcrite = {
  nom: string; total: number; remise: number; net: number; lignes: LigneEcrite[];
  /** ce que la consultation réglée déduit de CETTE proposition (23 décembre 2026 : le Nouveau départ seul, dans une échelle) */
  consultationDeduite?: number;
};
export type FicheDite = { k: string; t: string; d: string; e: string };

/** Les faits que le moteur rend (`vueRubis(...).aEcrire`). */
export type FaitsDeRubis = {
  cliente: { cle: string | number; nom: string; civ: string; nouvelle?: boolean } | null;
  fiche: string | null; genre: string; court: string;
  pret: boolean; locks: number; longueur: number | null; recompte: boolean; calibre: string; cm: number;
  rythme: number; rythmeConseille: number;
  reponses: { id: string; q: string; v: unknown }[];
  aDevis: boolean; conseillee: number; propositions: PropositionEcrite[];
  remise: { nom: string; code: string; pct: number; xof: number } | null;
  /** `refuse` (26 décembre 2026) : la décision finale, elle a dit non. Le devis se ferme, refusé, sans relance ; le motif est facultatif. */
  faite: boolean; issue: 'choisit' | 'reflechit' | 'plus_tard' | 'refuse' | 'verdict' | null; choix: number | null; motif: string;
  place: { d: Date; h: string; iso?: string; heure?: string } | null;
  consultationDeduite: number; acompte: number; reste: number; aPayer: number;
  /** le taux d'acompte de CE devis (26 décembre 2026) ; absent : 30 % */
  acomptePct?: number;
  /** la consultation cochée « réglée », avant tout choix (son téléphone, lot 2) */
  consultationReglee?: number;
  relance: boolean; verdict: string; verdictTitre: string; priorite: string;
  messageDevis: string; messageRelance: string;
  doc: { tete: { k: string; v: string }[]; jauges: JaugeBilan[]; constat: string[]; reparation?: string[]; lavage: FicheDite[]; hydratation: FicheDite[]; suite: { k: string; v: string }[]; prochaine: string };
};

const LONGUEURS = ['court', 'mi-long', 'long'] as const;
const LONGUEURS_DITES = ['courtes', 'mi-longues', 'longues'];

/* ── LE DEVIS ────────────────────────────────────────────────────────── */

/** La proposition qui devient le devis : celle qu'elle a choisie ; sinon la
    conseillée ; sur un « non » pour le prix, la moins chère. Rien tant que la
    suite n'est pas posée, ni pour une Expertise (un verdict, pas un devis). */
export function rangDuDevis(f: FaitsDeRubis): number | null {
  if (!f.faite || !f.aDevis || !f.propositions.length) return null;
  if (f.issue === 'choisit') return f.choix != null && f.propositions[f.choix] ? f.choix : null;
  if ((f.issue === 'plus_tard' || f.issue === 'refuse') && f.motif === 'Le prix') return 0;
  if (f.issue === 'reflechit' || f.issue === 'plus_tard' || f.issue === 'refuse') return f.conseillee >= 0 && f.propositions[f.conseillee] ? f.conseillee : 0;
  return null;
}

/** L'état du devis écrit : elle a dit oui (acceptée), elle réfléchit ou on la
    relance (envoyée), elle a fermé la porte sans relance (refusée, avec son
    motif : la pièce reste, personne ne la relance). « Elle refuse » est la
    décision finale : refusée, quoi que dise le reste. */
export function etatDuDevis(f: FaitsDeRubis): 'acceptée' | 'envoyée' | 'refusée' | null {
  if (rangDuDevis(f) == null) return null;
  if (f.issue === 'choisit') return 'acceptée';
  if (f.issue === 'refuse') return 'refusée';
  if (f.issue === 'reflechit') return 'envoyée';
  return f.relance ? 'envoyée' : 'refusée';
}

/** Ce que le Catalogue sait d'une clé du moteur : sa prestation ou son produit, et son nom d'aujourd'hui. */
export type CibleDeLaLigne = { serviceId?: string; produitId?: string; nom?: string };

/** Le mot d'une remise de ligne : « remise − 20 % », ou « offert » (30 décembre 2026). L'espace y est ordinaire :
    son téléphone le rend ainsi, et la pièce dit alors les mêmes mots par les deux chemins. */
const motDeLaRemise = (l: LigneEcrite): string => (!l.remiseDit ? '' : l.remiseDit === 'offert' ? 'offert' : `remise ${l.remiseDit.replace(/\u00A0/g, ' ')}`);

const pareil = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Les lignes de la pièce. Le prix de chaque ligne est celui de l'écran ; la
    somme des lignes est le total de la proposition, au franc près. */
export function lignesDuDevis(p: PropositionEcrite, o: {
  cible: (cle: string) => CibleDeLaLigne | undefined;
  id: () => string;
  /** la consultation réglée, quand elle se déduit de CE devis */
  consultationDeduite?: number;
  /** le jour de la consultation (AAAA-MM-JJ) */
  jour?: string;
}): InvoiceLine[] {
  const lignes: InvoiceLine[] = p.lignes.flatMap((l): InvoiceLine[] => {
    const c = o.cible(l.id) ?? {};
    const label = c.nom?.trim() || l.nom;
    /* « À CHAQUE VENUE », UNE LIGNE PAR VENUE (lot 3a, 18 décembre 2026) : le soin
       qui revient à chaque venue s'écrivait en une ligne × n, sans semaine ; la
       séance prenait alors toutes les venues, et le programme ne savait pas les
       ranger. Chaque venue a maintenant sa ligne, à sa semaine (0 = la séance),
       au même prix unitaire : la somme ne bouge pas. */
    const ws = (l.ws ?? []).map((w) => Math.max(0, Math.round(Number(w) || 0)));
    /* LA REMISE DE LA LIGNE (23 décembre 2026) : la pièce écrit le prix brut et la remise en francs à côté
       (`discountXof`), jamais un prix unitaire maquillé ; le net de la ligne est celui de l'écran au franc près. */
    const remise = Math.max(0, Math.round(l.remise ?? 0));
    const remiseDite = remise ? motDeLaRemise(l) : '';
    const parVenue = remise / Math.max(1, ws.length);
    if (l.ven && !l.deduit && ws.length > 1 && l.u * ws.length === l.xof + remise && Number.isInteger(parVenue)) {
      const clairVenue = pareil(l.clair, label) ? '' : l.clair;
      return ws.map((w) => {
        const clair = [clairVenue, w > 0 ? `dans ${w} semaines` : '', remiseDite].filter(Boolean).join(' · ');
        return {
          id: o.id(), label, qty: 1, unitXof: l.u, discountPct: 0,
          ...(parVenue > 0 ? { discountXof: parVenue } : {}),
          ...(c.produitId ? { produitId: c.produitId } : {}),
          ...(c.serviceId ? { serviceId: c.serviceId } : {}),
          ...(clair ? { enClair: clair } : {}),
          ...(w > 0 ? { semaine: w } : {}),
          ...(l.contient?.length ? { detail: l.contient } : {}),
        };
      });
    }
    /* Le prix unitaire tient quand il retombe sur le montant ; sinon la ligne se dit en une fois. */
    const brut = l.xof + remise;
    const entier = brut === l.u * l.n;
    const qty = l.deduit || !entier ? 1 : Math.max(1, l.n);
    const unitXof = l.deduit ? 0 : entier ? l.u : brut;
    const quand = l.deduit ? 'avant la création, déduit de la création' : l.ven ? 'à chaque venue' : l.autreJour ? 'un autre jour' : l.w > 0 ? `dans ${l.w} semaines` : '';
    const clair = [pareil(l.clair, label) ? '' : l.clair, l.dit, quand, l.deduit ? '' : remiseDite].filter(Boolean).join(' · ');
    return [{
      id: o.id(), label, qty, unitXof, discountPct: 0,
      ...(remise > 0 && !l.deduit ? { discountXof: remise } : {}),
      ...(c.produitId ? { produitId: c.produitId } : {}),
      ...(c.serviceId && !l.deduit ? { serviceId: c.serviceId } : {}),
      ...(clair ? { enClair: clair } : {}),
      ...(l.w > 0 && !l.ven ? { semaine: l.w } : {}),
      /* La création après un défaisage : un autre jour, que le Carnet choisit (jamais une date comptée). */
      ...(l.autreJour && l.w > 0 && !l.ven ? { autreJour: true as const } : {}),
      ...(l.contient?.length ? { detail: l.contient } : {}),
    }];
  });
  const deduite = Math.max(0, Math.round(o.consultationDeduite ?? 0));
  if (deduite > 0) lignes.push(ligneDeLaPrivee(o.id(), o.jour, deduite));
  return lignes;
}

/** Les remises de la pièce, en francs : la remise ou le code, au montant de
    l'écran, et la consultation réglée quand elle se déduit de ce devis. */
export function remisesDuDevisDeRubis(f: FaitsDeRubis, rang: number): { globalDiscountXof?: number; discountLabel?: string; consultationDeduite: number } {
  const p = f.propositions[rang];
  if (!p) return { consultationDeduite: 0 };
  const deduite = f.issue === 'choisit' && f.choix === rang ? Math.max(0, Math.round(f.consultationDeduite)) : 0;
  const remise = Math.max(0, Math.round(p.remise));
  const francs = remise + deduite;
  if (francs <= 0) return { consultationDeduite: 0 };
  const noms = [deduite ? LIBELLE_DE_LA_CONSULTATION_DEDUITE : '', remise ? f.remise?.nom || 'Remise' : ''].filter(Boolean);
  return { globalDiscountXof: francs, discountLabel: noms.join(' · '), consultationDeduite: deduite };
}

/* ══ LES PROPOSITIONS EN PDF (Yéman, 24 décembre 2026) ═══════════════════
   « Une sauvegarde des différentes propositions en PDF sur l'espace
   consultation, et pouvoir les ouvrir individuellement. » Chaque proposition,
   prise ou non, s'ouvre au papier de la Maison : le gabarit du devis, titré
   « PROPOSITION 2 », le nom de la voie à la place du numéro de pièce, ses
   lignes, ses remises, la consultation déduite si elle la déduit. Rien ne se
   stocke en fichier : le carnet garde les propositions telles que l'écran les
   a montrées (`propositionsAArchiver`, dans `ecrit`), et le PDF se refait à la
   demande, au Trône comme sur la fiche cliente. */
export type PropositionArchivee = Pick<PropositionEcrite, 'nom' | 'total' | 'remise' | 'net' | 'lignes'> & {
  /** ce que la consultation réglée déduirait de cette proposition, prise */
  consultationDeduite: number;
};
export type PropositionsArchivees = {
  /** le nom de la remise ou du code de l'écran, vide sans remise */
  remiseNom: string;
  conseillee: number;
  /** la proposition prise (elle a choisi), sinon null */
  choix: number | null;
  propositions: PropositionArchivee[];
};

/** Ce que le carnet garde des propositions : `null` tant qu'il n'y a pas deux propositions. */
export function propositionsAArchiver(f: FaitsDeRubis): PropositionsArchivees | null {
  if (!f.aDevis || f.propositions.length < 2) return null;
  return {
    remiseNom: f.remise?.nom ?? '',
    conseillee: f.conseillee,
    choix: f.issue === 'choisit' && f.choix != null ? f.choix : null,
    propositions: f.propositions.map((p) => ({
      nom: p.nom, total: p.total, remise: p.remise, net: p.net, lignes: p.lignes,
      consultationDeduite: Math.max(0, Math.round(p.consultationDeduite ?? 0)),
    })),
  };
}

/** Ce qu'elle paierait pour cette proposition : son net, la consultation déduite si elle la déduit. */
export const aPayerPourLaProposition = (p: Pick<PropositionArchivee, 'net' | 'consultationDeduite'>): number =>
  Math.max(0, Math.round(p.net)) - Math.min(Math.max(0, Math.round(p.consultationDeduite)), Math.max(0, Math.round(p.net)));

/** LA PROPOSITION EN PIÈCE : un devis de passage, jamais rangé, que le papier
    de la Maison sait écrire comme les autres (`donneesDuPdfDeLaPiece`). Ses
    lignes sont celles de la proposition (`lignesDuDevis`), sa remise globale
    porte la remise de l'écran et la consultation déduite, nommées. */
export function pieceDeLaProposition(a: PropositionsArchivees, rang: number, o: {
  cible: (cle: string) => CibleDeLaLigne | undefined;
  id: () => string;
  /** le jour de la consultation (AAAA-MM-JJ) */
  jour: string;
  branchId: string;
  clientId: string;
  /** le nom d'une nouvelle venue, sans fiche encore */
  clientNom?: string;
}): Invoice | null {
  const p = a.propositions[rang];
  if (!p) return null;
  const net = Math.max(0, Math.round(p.net));
  const deduite = Math.min(Math.max(0, Math.round(p.consultationDeduite)), net);
  const lines = lignesDuDevis(p, { cible: o.cible, id: o.id, consultationDeduite: deduite, jour: o.jour });
  const remise = Math.max(0, Math.round(p.remise));
  const noms = [deduite ? LIBELLE_DE_LA_CONSULTATION_DEDUITE : '', remise ? a.remiseNom || 'Remise' : ''].filter(Boolean);
  return {
    id: `prop-${rang + 1}`, branchId: o.branchId, kind: 'devis', number: p.nom, clientId: o.clientId,
    ...(o.clientNom ? { clientName: o.clientNom } : {}),
    date: o.jour, lines, globalDiscountPct: 0, globalDiscountXof: remise + deduite,
    ...(noms.length ? { discountLabel: noms.join(' · ') } : {}),
    theme: 'Aube', status: 'brouillon',
  };
}

export const titreDeLaProposition = (rang: number): string => `PROPOSITION ${rang + 1}`;
export const nomDuFichierDeLaProposition = (rang: number): string => `Proposition-${rang + 1}`;

/** Le papier de la proposition : les données du devis, titrées et sans statut ; son mot dit
    son rang, le jour de la consultation (déjà dit : « 24 décembre 2026 »), et si elle est
    conseillée ou prise. */
export function papierDeLaProposition(d: InvoicePdfData, a: PropositionsArchivees, rang: number, jourDit: string): InvoicePdfData {
  const { status: _statut, ...reste } = d;
  const etat = a.choix === rang ? 'celle qu’elle a prise' : a.conseillee === rang ? 'conseillée par la Maison' : '';
  return {
    ...reste,
    titre: titreDeLaProposition(rang),
    nomDuFichier: nomDuFichierDeLaProposition(rang),
    note: `Proposition ${rang + 1} sur ${a.propositions.length} · consultation du ${jourDit}${etat ? ' · ' + etat : ''}.`,
  };
}

/** LA CONSULTATION QUE CHAQUE BILAN DÉDUIT : sa fiche au Catalogue, d'où le
    moteur lit le montant (aucun prix n'est écrit dans Rubis). Le suivi n'en
    déduit pas : il n'y a pas eu de consultation à part. */
export const REGARD_DU_BILAN: Record<string, string> = {
  f1: REGARD_ORIGINE, f2: 'sv-koko-bilan', f3: 'sv-koko-bilan', f4: REGARD_ACCUEIL,
};

/** LE REGARD NE SE DÉDUIT QU'UNE FOIS. Le devis de Rubis porte déjà la
    consultation réglée ; la fenêtre du rendez-vous propose, de son côté, de
    « Déduire » le Regard des trente derniers jours (regard-deduit-pur). Les
    deux ensemble, c'est 10 000 ou 15 000 F rendus deux fois. On rend donc le
    Regard que ce devis consomme : la page le marque pris (`deduitSur`) avant
    d'ouvrir la fenêtre, qui ne le propose alors plus. */
export function regardPrisParLeDevis(
  rdvs: readonly { id: string; clientId?: string; date: string; status: string; serviceIds: readonly string[]; deduitSur?: string }[],
  o: { clientId: string; aujourdhui: string },
): string | null {
  const jour = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) / 86_400_000;
  const libres = rdvs
    .filter((a) => a.clientId === o.clientId && a.status !== 'annulé' && !a.deduitSur
      && a.date.slice(0, 10) <= o.aujourdhui && jour(o.aujourdhui) - jour(a.date) <= JOURS_DU_REGARD
      && a.serviceIds.some((s) => REGARDS.includes(s)))
    .sort((a, b) => b.date.localeCompare(a.date));
  return libres[0]?.id ?? null;
}

/** La note de la pièce, lisible par elle : ses autres propositions. */
export function noteDuDevis(f: FaitsDeRubis, rang: number, argent: (n: number) => string): string {
  const autres = f.propositions.filter((_, i) => i !== rang).map((p) => `${p.nom}, ${argent(p.net)}`);
  const ici = f.propositions[rang];
  return [
    ici ? `Proposition ${ici.nom}, après votre consultation.` : '',
    autres.length ? `Vos autres propositions : ${autres.join(' · ')}.` : '',
  ].filter(Boolean).join(' ');
}

/** Les prestations de la SÉANCE : les lignes du Catalogue qui se font ce
    jour-là (ni une venue d'après, ni la ligne de la consultation). */
export function seanceDesLignes(lignes: readonly Pick<InvoiceLine, 'serviceId' | 'evaluation' | 'semaine'>[]): string[] {
  const ids = lignes.filter((l) => !l.evaluation && !((l.semaine ?? 0) > 0)).map((l) => l.serviceId).filter((x): x is string => !!x);
  return ids.filter((x, i) => ids.indexOf(x) === i);
}

/* ── SON TÉLÉPHONE EN DIRECT (lot 2, 18 décembre 2026) ───────────────────
   Les propositions de Rubis partent sur son téléphone par Le Devis en direct
   (shared/devis-en-direct) : chaque proposition y est un « modèle » qui porte
   ses lignes entières. Elle en choisit une d'un toucher ; la fonction écrit
   alors la pièce, ligne à ligne, au prix qu'elle a lu.

   UNE SEULE FAÇON D'ÉCRIRE UNE PROPOSITION : les lignes de l'offre sont
   celles de `lignesDuDevis`, la remise celle de l'écran. Que le oui vienne de
   son téléphone ou soit dit au fauteuil, la pièce est la même. */

/** L'acompte de Rubis quand rien n'est posé : 30 % de ce qui reste dû. Depuis le 26 décembre 2026, l'écran peut poser un autre
    taux pour un devis (`FaitsDeRubis.acomptePct`) : l'offre le porte, et sa page le lit. */
export const ACOMPTE_DE_RUBIS_PCT = 30;
/** Le taux d'acompte d'un devis de Rubis : celui des faits, entier de 0 à 100 ; sinon 30 %. */
export const tauxDAcompteDeRubis = (f: Pick<FaitsDeRubis, 'acomptePct'>): number =>
  Number.isInteger(f.acomptePct) && (f.acomptePct as number) >= 0 && (f.acomptePct as number) <= 100 ? (f.acomptePct as number) : ACOMPTE_DE_RUBIS_PCT;

/** L'identifiant d'une proposition dans l'offre : son rang, à partir de 1. */
export const idDeLaProposition = (rang: number): string => `p${rang + 1}`;
/** Le rang d'une proposition choisie sur son téléphone, ou null. */
export function rangDeLaProposition(id: string | undefined | null, combien: number): number | null {
  const m = /^p(\d+)$/.exec(String(id ?? ''));
  if (!m) return null;
  const rang = Number(m[1]) - 1;
  return rang >= 0 && rang < combien ? rang : null;
}

/** Ce que sa page dit d'une ligne : le soin en clair, sa quantité, son moment. */
function ligneDitePourElle(l: LigneEcrite, semaines?: number[]): string {
  const nom = majuscule((l.clair || l.nom).trim());
  const combien = l.dit ? ` · ${l.dit}` : l.n > 1 ? ` × ${l.n}` : '';
  const quand = l.deduit ? ' · avant la création, déduit' : semaines ? ` · semaines ${semaines.slice(0, -1).join(', ')} et ${semaines[semaines.length - 1]}` : l.ven ? ' · à chaque venue' : l.autreJour ? ' · un autre jour' : l.w > 0 ? ` · dans ${l.w} semaines` : '';
  const remise = l.remise && l.remiseDit ? ` · ${motDeLaRemise(l)}` : '';
  return `${nom}${combien}${quand}${remise}`;
}

/** Les mêmes soins remis, à plusieurs semaines, en une ligne (30 décembre 2026) : trois entretiens se lisent
    « × 3 · semaines 6, 12 et 18 », jamais en trois lignes qui poussent les autres hors de la page. */
function contenuPourElle(lignes: readonly LigneEcrite[]): string[] {
  const suite = (l: LigneEcrite) => l.w > 0 && !l.ven && !l.autreJour && !!l.remiseDit;
  const cle = (l: LigneEcrite) => `${l.id}|${l.remiseDit}`;
  const dites: string[] = [];
  const vues = new Set<string>();
  for (const l of lignes) {
    const pareilles = suite(l) ? lignes.filter((x) => suite(x) && cle(x) === cle(l)) : [];
    if (pareilles.length < 2) { dites.push(ligneDitePourElle(l)); continue; }
    if (vues.has(cle(l))) continue;
    vues.add(cle(l));
    dites.push(ligneDitePourElle({ ...l, n: pareilles.reduce((s, x) => s + x.n, 0) }, pareilles.map((x) => x.w)));
  }
  return dites;
}

/** L'offre que son téléphone reçoit : deux à quatre propositions, la
    conseillée, les trois places, la consultation réglée, l'acompte. `null`
    tant qu'il n'y a pas deux propositions (ni pour une Expertise). */
export function offreDeRubis(f: FaitsDeRubis, o: {
  cible: (cle: string) => CibleDeLaLigne | undefined;
  /** le jour de la consultation (AAAA-MM-JJ) */
  jour: string;
  places: readonly { jour: string; heure: string }[];
}): OffreDeRubis | null {
  if (!f.aDevis || f.propositions.length < 2) return null;
  const reglee = Math.max(0, Math.round(Number(f.consultationReglee) || 0));
  /* LA CONSULTATION NE SE DÉDUIT QUE DE CERTAINES PROPOSITIONS (23 décembre 2026) : quand le moteur dit, proposition par
     proposition, ce qu'elle déduit et que ce n'est pas la même chose partout (le Nouveau départ seul, dans une échelle), chaque
     modèle porte sa propre `deductionXof` et l'offre n'en porte pas de globale. Sinon, comme avant : une déduction pour tous. */
  const deduiteDe = (p: PropositionEcrite) => Math.min(p.consultationDeduite != null ? Math.max(0, Math.round(p.consultationDeduite)) : reglee, Math.max(0, Math.round(p.net)));
  const parModele = f.propositions.some((p) => deduiteDe(p) !== Math.min(reglee, Math.max(0, Math.round(p.net))));
  let n = 0;
  const modeles = f.propositions.map((p, rang) => {
    const deduite = deduiteDe(p);
    const lignes = lignesDuDevis(p, { cible: o.cible, id: () => `o${++n}`, consultationDeduite: deduite, jour: o.jour })
      .map(({ id: _id, ...l }) => l);
    const remise = Math.max(0, Math.round(p.remise));
    return {
      id: idDeLaProposition(rang), nom: p.nom, xof: Math.max(0, Math.round(p.net)),
      dureeMin: p.lignes.filter((l) => l.w === 0 && !l.produit && !l.deduit).reduce((s, l) => s + (l.minutes || 0), 0),
      lignes,
      ...(parModele ? { deductionXof: deduite } : {}),
      ...(remise > 0 ? { remiseXof: remise, remiseNom: f.remise?.nom || 'Remise' } : {}),
      contenu: contenuPourElle(p.lignes).slice(0, 12),
      prestations: seanceDesLignes(lignes),
    };
  });
  const conseillee = f.conseillee >= 0 && f.conseillee < modeles.length ? f.conseillee : 0;
  const compte = f.pret && f.fiche !== 'f1' && f.locks > 0;
  return {
    modeleConseille: idDeLaProposition(conseillee),
    modeles,
    options: [],
    propositions: true,
    ...(compte ? { locks: Math.round(f.locks) } : {}),
    ...(compte && f.calibre ? { calibre: f.calibre } : {}),
    ...(f.remise ? { mot: f.remise.code ? `Votre code ${f.remise.code} est compté.` : 'Votre remise est comptée.' } : {}),
    places: o.places.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.jour) && /^\d{2}:\d{2}$/.test(x.heure)).slice(0, 3).map((x) => ({ jour: x.jour, heure: x.heure })),
    ...(reglee > 0 && !parModele ? { deductionXof: reglee } : {}),
    acomptePct: tauxDAcompteDeRubis(f),
  };
}

/** L'offre de Rubis, dans la forme du Devis en direct (sans sa version : la page la marque en l'écrivant). */
export type OffreDeRubis = {
  modeleConseille: string;
  modeles: {
    id: string; nom: string; xof: number; dureeMin: number;
    lignes: Omit<InvoiceLine, 'id'>[]; remiseXof?: number; remiseNom?: string; contenu: string[]; prestations: string[];
    /** la consultation réglée que CE modèle déduit (0 : rien) ; absente, c'est celle de l'offre */
    deductionXof?: number;
  }[];
  options: never[];
  propositions: true;
  locks?: number; calibre?: string; mot?: string;
  places: { jour: string; heure: string }[];
  deductionXof?: number;
  acomptePct: number;
};

/** Où en est son téléphone, dit court pour le Trône. */
export function etapeDuTelephone(
  d: { status?: string; lienDuDevis?: { ouvertLe?: string; valideLe?: string; accepteLe?: string; place?: { jour: string; heure: string }; paiement?: { moyen: string; montantXof: number } } } | undefined,
): { rang: 0 | 1 | 2 | 3 | 4 | 5 | 6; dit: string } {
  const l = d?.lienDuDevis;
  if (!l) return { rang: 0, dit: '' };
  if (l.paiement) return { rang: 6, dit: l.paiement.moyen === 'accueil' ? 'Place confirmée · règle à l’accueil' : 'Place confirmée · acompte réglé' };
  if (l.place) return { rang: 5, dit: 'Place choisie · acompte attendu' };
  if (l.accepteLe) return { rang: 4, dit: 'Devis accepté · elle choisit sa place' };
  if (l.valideLe) return { rang: 3, dit: 'Choix validé · elle relit' };
  if (l.ouvertLe) return { rang: 2, dit: 'Ouvert · elle choisit' };
  return { rang: 1, dit: 'Prêt · elle ne l’a pas encore ouvert' };
}

/** L'EMPREINTE D'UNE OFFRE, clés triées : la base rend un objet dans un autre
    ordre que celui où il a été écrit, et une comparaison mot pour mot ferait
    réécrire l'offre sans fin. */
export function empreinteDe(x: unknown): string {
  const tri = (v: unknown): unknown => (Array.isArray(v) ? v.map(tri)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, tri((v as Record<string, unknown>)[k])]))
      : v);
  return JSON.stringify(tri(x));
}

/** L'offre portée par une pièce, sans sa marque de version : ce qui se compare. */
export function offrePortee(offre: unknown): unknown {
  if (!offre || typeof offre !== 'object') return null;
  const { version: _version, ...reste } = offre as Record<string, unknown>;
  return reste;
}

/** LA MARQUE D'UNE OFFRE : un condensé de son contenu, pas une heure. Sa page
    renvoie la marque qu'elle a lue ; la fonction refuse de valider si l'offre
    porte une autre marque. Une marque tirée du contenu change si, et seulement
    si, un prix, une ligne ou une place a changé : une offre réécrite à
    l'identique ne lui fait pas relire son devis pour rien, et deux écritures
    dans la même milliseconde ne peuvent pas porter la même marque à tort. */
export function marqueDeLOffre(offre: unknown): string {
  const texte = empreinteDe(offrePortee(offre));
  /* Deux condensés de 32 bits croisés (cyrb53) : 53 bits, en base 36. */
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texte.length; i++) {
    const c = texte.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `o${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}`;
}

/** L'offre, avec sa marque : ce que le Trône écrit sur la pièce. */
export function offreMarquee<T extends object>(offre: T): T & { version: string } {
  return { ...offre, version: marqueDeLOffre(offre) };
}

/** LE LIEN APRÈS UN GESTE DU TRÔNE. Son oui dit au fauteuil vaut celui de son
    téléphone : la page du devis avance d'autant (elle ne lui redemande pas de
    valider ce qu'elle vient de dire), et la place posée au Trône devient la
    sienne, tenue vingt-quatre heures comme une place prise sur sa page. Un
    geste déjà fait par elle n'est jamais redaté. */
export function lienApresLeTrone<L extends { valideLe?: string; accepteLe?: string; placeLe?: string; place?: { jour: string; heure: string } }>(
  lien: L, quand: string, o: { accepte?: boolean; place?: { jour: string; heure: string } | null },
): L {
  const suite: L = { ...lien, valideLe: lien.valideLe ?? quand };
  if (o.accepte) suite.accepteLe = lien.accepteLe ?? quand;
  if (o.accepte && o.place && !lien.place) { suite.place = { jour: o.place.jour, heure: o.place.heure }; suite.placeLe = quand; }
  return suite;
}

/* ── LA FICHE ────────────────────────────────────────────────────────── */

/** Ce que la consultation apprend à la fiche. Une création ne compte pas ses
    locks (elles sont prévues, pas comptées) : elle n'écrit pas de comptage. */
export function ficheApresRubis(f: FaitsDeRubis): { locks: number | null; cm: number; longueur: 'court' | 'mi-long' | 'long' | null; rythmeSemaines: number | null } {
  const compte = f.pret && f.fiche !== 'f1' && f.locks > 0;
  const rythmeDit = f.reponses.some((r) => r.id === 'rythme_choisi');
  return {
    locks: compte ? Math.round(f.locks) : null,
    cm: compte && Number(f.cm) > 0 ? Math.round(Number(f.cm)) : 0,
    longueur: f.pret && f.fiche !== 'f1' && f.longueur != null ? LONGUEURS[f.longueur] ?? null : null,
    rythmeSemaines: rythmeDit && f.rythme > 0 ? Math.round(f.rythme) : null,
  };
}

const reponseDite = (v: unknown): string =>
  Array.isArray(v) ? v.map(String).join(', ') : v === true ? 'Oui' : v === false ? 'Non' : String(v ?? '').trim() || '—';

/** Les réponses, rangées sur la fiche dans le format des consultations : la
    fiche les relit en cartes, question par question (consultNotes). */
export function noteDeRubis(f: FaitsDeRubis, jourDit: string, argent: (n: number) => string): string {
  const qa: [string, string][] = [];
  if (f.pret) qa.push([f.fiche === 'f1' ? 'Locks prévues' : 'Locks', `${f.locks} ${f.longueur != null ? LONGUEURS_DITES[f.longueur] : ''}${f.calibre ? ` · ${f.calibre}` : ''}`.trim()]);
  for (const r of f.reponses) if (r.id !== 'locks' && r.id !== 'longueur' && r.id !== 'calibre') qa.push([r.q, reponseDite(r.v)]);
  if (f.fiche === 'f3' && f.verdict) qa.push(['Verdict', f.verdictTitre + (f.priorite ? ` · ${f.priorite}` : '')]);
  if (f.propositions.length) qa.push(['Propositions', f.propositions.map((p) => `${p.nom} ${argent(p.net)}`).join(' · ')]);
  if (f.remise) qa.push([f.remise.code ? 'Code' : 'Remise', f.remise.nom]);
  const suite = f.issue === 'choisit' && f.choix != null && f.propositions[f.choix]
    ? `Elle choisit ${f.propositions[f.choix].nom}${f.place ? ` · séance ${f.place.iso ?? ''} ${f.place.heure ?? f.place.h}`.trimEnd() : ''}${f.acompte > 0 ? ` · acompte ${argent(f.acompte)}` : ' · acompte après son oui'}`
    : f.issue === 'reflechit' ? 'Elle réfléchit'
    : f.issue === 'plus_tard' ? `Pas pour l’instant${f.motif ? ` : ${f.motif}` : ''}`
    : f.issue === 'refuse' ? `Elle refuse le devis${f.motif ? ` : ${f.motif}` : ''}`
    : '';
  if (suite) qa.push(['Suite', suite]);
  return [`── Consultation · ${f.court || 'Consultation'} · ${jourDit} ──`, ...qa.map(([q, a], i) => `${i + 1}. ${q}\n   → ${a}`)].join('\n');
}

/* ── LE BILAN ────────────────────────────────────────────────────────── */

/** Le prochain numéro des bilans de consultation : MND-BC-AAAA-NNNN. Série à
    part des bilans de séance (MND-BS), ancrée début et fin comme elle. */
export function prochainNumeroDeConsultation(bilans: readonly { numero?: string }[], annee: number): string {
  const motif = new RegExp(`^MND-BC-${annee}-(\\d+)$`);
  let max = 0;
  for (const b of bilans) {
    const m = motif.exec(b.numero ?? '');
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `MND-BC-${annee}-${String(max + 1).padStart(4, '0')}`;
}

/** LA SUITE QUI SE DIT : seulement ce qui existe. Le moteur sait écrire « Place
    tenue 24 h » et « Votre réponse, d'un toucher sur WhatsApp » ; ni l'une ni
    l'autre n'est branchée dans ce lot, et une promesse imprimée sur son bilan
    serait une promesse non tenue. Ses propositions ne sont « gardées dans Ma
    Couronne » que si le devis y est vraiment. Une seule règle, pour l'écran et
    pour le bilan rangé au registre.

    SA SÉANCE ne se dit que posée au Carnet : `seance` porte le jour et l'heure
    du rendez-vous, et la ligne les prend. `null` : aucune séance posée, la
    ligne tombe (une place montrée à l'écran n'est pas une place tenue).
    Absente : l'aperçu pendant la consultation, la place choisie reste montrée. */
export type SeancePosee = { jour: string; heure: string; iso?: string };
export function suiteQuiSeDit<T extends { k: string; v: string }>(suite: readonly T[], o: { devisRemis: boolean; seance?: SeancePosee | null }): T[] {
  const posee = o.seance && o.seance.jour && o.seance.heure ? o.seance : null;
  return suite
    .filter((x) => x.k !== 'Place tenue' && x.k !== 'Votre réponse' && (x.k !== 'Vos propositions' || o.devisRemis)
      && (x.k !== 'Votre séance' || o.seance === undefined || !!posee))
    .map((x) => (x.k === 'Votre séance' && posee ? { ...x, v: `${posee.jour.charAt(0).toUpperCase()}${posee.jour.slice(1)} · ${posee.heure}` } : x));
}

/** Le bilan remis, dans la forme du registre : ses jauges, ce que nous avons
    vu, ce qui se fait à la Maison et chez elle, la suite. */
export function bilanDeRubis(f: FaitsDeRubis, o: {
  branchId: string; clientId: string; numero: string; jour: string; praticien?: string; apptId?: string;
  /** le devis est-il dans Ma Couronne ? (sinon le bilan ne le promet pas) */
  devisRemis?: boolean;
  /** sa séance, si elle est posée au Carnet (sinon le bilan n'en dit rien) */
  seance?: SeancePosee | null;
}): Omit<Bilan, 'id'> {
  const rituel: TempsRituel[] = f.doc.lavage.concat(f.doc.hydratation)
    .filter((x) => x.k !== 'Niveau' && x.t)
    .map((x) => ({ nom: x.t, cadence: x.d || x.k, texte: [x.k, x.e].filter(Boolean).join(' · ') }));
  const tete = f.doc.tete.map((x) => `${x.k} : ${x.v}`).join(' · ');
  const suite = suiteQuiSeDit(f.doc.suite, { devisRemis: !!o.devisRemis, seance: o.seance ?? null }).filter((x) => x.k !== 'Votre bilan').slice(0, 3).map((x) => `${x.k} : ${x.v}`).join('. ');
  const resume = [`${f.genre ? `${f.genre} · ` : ''}${f.court}.`, tete ? `${tete}.` : '', suite ? `${suite}.` : ''].filter(Boolean).join(' ');
  /* Sa prochaine visite en date se compte depuis la place montrée : elle ne se
     dit que si sa séance est posée ce jour-là. Sans place, c'est « Dans N semaines ». */
  const prochaine = !f.place || (!!o.seance?.iso && o.seance.iso === f.place.iso) ? f.doc.prochaine : '';
  return {
    branchId: o.branchId, clientId: o.clientId, numero: o.numero, date: o.jour, remisLe: o.jour,
    prestation: `Consultation · ${f.court}`,
    ...(o.praticien ? { praticien: o.praticien } : {}),
    ...(o.apptId ? { apptId: o.apptId } : {}),
    ...(prochaine ? { prochaineVisite: prochaine } : {}),
    jauges: f.doc.jauges.map((j) => ({ nom: j.nom, note: j.note, valeur: Math.max(1, Math.min(5, Math.round(j.valeur))) })),
    points: [tete, ...f.doc.constat, ...(f.doc.reparation ?? [])].filter(Boolean),
    rituel,
    ...(f.doc.constat.length ? { diagnostic: f.doc.constat.join('. ') + '.' } : {}),
    resume,
  };
}

/* ── LE MOT QUI PART SUR WHATSAPP ────────────────────────────────────── */

/** Le mot du bilan, sans la devise (l'écran la signe par `signeLeMessage`).
    Il ne promet que ce qui existe : le bilan dans Ma Couronne, et sa séance
    seulement quand elle est AU CARNET (`seance` vient du rendez-vous posé,
    jamais de la place montrée à l'écran : une place montrée n'est pas tenue). */
export function motDuBilan(f: FaitsDeRubis, argent: (n: number) => string, seance?: { jour: string; heure: string } | null): string {
  const qui = f.cliente?.civ?.trim() || '';
  const bonjour = `Bonjour${qui ? ` ${qui}` : ''}, votre bilan est prêt : il vous attend dans Ma Couronne.`;
  if (f.issue === 'choisit' && f.choix != null && f.propositions[f.choix]) {
    const quand = seance?.jour && seance.heure ? ` Votre séance : ${seance.jour} à ${seance.heure}.` : '';
    return `${bonjour}${quand}${quand && f.acompte > 0 ? ` Acompte : ${argent(f.acompte)}.` : ''}`;
  }
  if ((f.issue === 'reflechit' || (f.issue === 'plus_tard' && f.relance)) && f.propositions.length) {
    return `${bonjour} Vos propositions : ${f.propositions.map((p) => `${p.nom}, ${argent(p.net)}`).join(' · ')}. Pour dire oui, répondez simplement à ce message.`;
  }
  return bonjour;
}

/* ── LA TÊTE QUI S'ASSOIT ────────────────────────────────────────────── */

const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const jourDe = (iso: string): number => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;
const moisDe = (iso: string): number => +iso.slice(0, 4) * 12 + (+iso.slice(5, 7) - 1);
const moisAnDit = (iso: string): string => `${majuscule(MOIS_COURTS[+iso.slice(5, 7) - 1] ?? '')} ${iso.slice(0, 4)}`;

/** « 10 h », « 11 h 30 » : l'heure comme la Maison la dit. */
export const heureDite = (hhmm: string): string => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  if (!m) return '';
  return `${+m[1]} h${m[2] === '00' ? '' : ` ${m[2]}`}`;
};

/* ── LE PROGRAMME LIT LE CARNET (23 décembre 2026) ─────────────────────
   « Samedi pour le défaisage, lundi pour la création, la Retouche comprise
   le 8 janvier » (Yéman). Le bilan montrait des dates calculées (la création
   « un autre jour », la Retouche à cinq semaines) : quand la Maison a posé
   les venues au Carnet, c'est le Carnet qui parle. */

/** Ce que cette lecture attend d'un rendez-vous. La séance elle-même (son rendez-vous
    au devis, sans semaine) revient en semaine 0 : posée un autre jour que la place
    choisie, c'est elle que le bilan montre. */
export type RdvPourLeProgramme = {
  id: string; clientId?: string; devisId?: string; status?: string; date?: string; time?: string;
  semaineDuDevis?: number; serviceIds?: readonly string[]; retoucheComprise?: boolean;
};

/** LES VENUES POSÉES D'UN DEVIS : la semaine N (`semaineDuDevis`) de ce devis,
    et la première Retouche comprise à venir de cette tête (celle que la
    clôture pose d'office, ou qu'un rendez-vous porte par sa prestation).
    Un rendez-vous annulé, sans jour, ou d'un jour passé, ne compte pas. */
export function venuesPoseesDuDevis(
  devis: { id: string; clientId: string } | null | undefined,
  rdvs: readonly RdvPourLeProgramme[],
  aujourdhui: string,
): { semaine: number; iso: string; heure: string; retouche?: boolean; id?: string }[] {
  if (!devis) return [];
  const vivants = rdvs.filter((a) => a.status !== 'annulé' && /^\d{4}-\d{2}-\d{2}/.test(String(a.date ?? '')) && String(a.date).slice(0, 10) >= aujourdhui);
  /* `id` : LE JOUR SE CHANGE DEPUIS LE BILAN (24 décembre 2026) — le bilan rouvre ce rendez-vous. */
  const venues: { semaine: number; iso: string; heure: string; retouche?: boolean; id?: string }[] = vivants
    .filter((a) => a.devisId === devis.id)
    .map((a) => ({ semaine: Math.round(Number(a.semaineDuDevis) || 0), iso: String(a.date).slice(0, 10), heure: heureDite(String(a.time ?? '')), id: a.id }))
    .sort((p, q) => p.semaine - q.semaine || p.iso.localeCompare(q.iso));
  const retouche = vivants
    .filter((a) => a.clientId === devis.clientId && a.devisId !== devis.id
      && (a.retoucheComprise === true || (a.serviceIds ?? []).some((id) => id === RETOUCHE_ADULTE || id === RETOUCHE_KIDS)))
    .sort((p, q) => String(p.date).localeCompare(String(q.date)) || String(p.time ?? '').localeCompare(String(q.time ?? '')))[0];
  return retouche
    ? venues.concat([{ semaine: 0, iso: String(retouche.date).slice(0, 10), heure: heureDite(String(retouche.time ?? '')), retouche: true, id: retouche.id }])
    : venues;
}

const ilYA = (jours: number): string => {
  if (jours <= 0) return 'aujourd’hui';
  if (jours < 14) return `il y a ${jours} jour${jours > 1 ? 's' : ''}`;
  if (jours < 70) return `il y a ${Math.round(jours / 7)} semaines`;
  return `il y a ${Math.round(jours / 30)} mois`;
};

/** Ce que le Trône sait d'une tête, tel que la page le lit de ses magasins. */
export type TeteDuTrone = {
  id: string; nom: string; civ: string;
  locks?: number; locksDeclarees?: number; longueur?: 'court' | 'mi-long' | 'long';
  comptages?: readonly { iso: string; locks: number; cm?: number }[];
  rythmeSemaines?: number; depuis?: string;
  /** ses venues honorées, AAAA-MM-JJ */
  venues: readonly string[];
  /** son rendez-vous du jour */
  heureDuJour?: string; motDuJour?: string; consultationDuJour?: boolean;
  /** son dernier bilan à jauges */
  dernierBilan?: { jour: string; jauges: readonly { nom: string; valeur: number }[] } | null;
  /** son dernier achat de la Gamme */
  dernierAchat?: { nom: string; jour: string } | null;
  /** la brume achetée il y a plus de trois mois */
  vapoVieux?: boolean;
  devisEnAttente?: number;
  promo?: { code: string; pct?: number; xof?: number; j: number; h: string } | null;
  /** Rubis, lot 2c : ce que ses consultations passées savent (ce qui ne
      change pas d'une venue à l'autre), et la dernière, dite en une ligne. */
  sait?: Record<string, unknown>;
  derniereConsultation?: string;
};

const CLE_DE_LA_JAUGE: Record<string, string> = {
  'cuir chevelu': 'jauge_cuir', racines: 'jauge_racines', hydratation: 'jauge_hydratation',
  'densité et tenue': 'jauge_densite', 'densité & tenue': 'jauge_densite',
};

/** La cliente telle que le premier temps la montre : ce qu'on sait d'elle,
    son histoire, et le bilan que Rubis suggère. */
export function clienteDeRubis(t: TeteDuTrone, aujourdhui: string): Record<string, unknown> {
  const venues = [...t.venues].filter((v) => /^\d{4}-\d{2}-\d{2}/.test(v)).sort();
  const derniere = venues[venues.length - 1];
  const comptages = [...(t.comptages ?? [])].filter((c) => c.locks > 0 && /^\d{4}-\d{2}-\d{2}/.test(c.iso)).sort((a, b) => a.iso.localeCompare(b.iso));
  const dernierComptage = comptages[comptages.length - 1];
  const locks = t.locks && t.locks > 0 ? t.locks : t.locksDeclarees && t.locksDeclarees > 0 ? t.locksDeclarees : null;
  const vise = !(t.locks && t.locks > 0) && !!locks;
  const ageMois = dernierComptage ? Math.max(0, moisDe(aujourdhui) - moisDe(dernierComptage.iso)) : locks && !vise ? 12 : 0;
  /* Les douze derniers mois, du plus ancien au plus récent : venue ou non. */
  const mois = Array.from({ length: 12 }, (_, i) => {
    const m = moisDe(aujourdhui) - (11 - i);
    return venues.some((v) => moisDe(v) === m) ? 1 : 0;
  });
  /* Son rythme réel : l'écart moyen entre ses venues, en semaines. */
  const ecarts = venues.slice(1).map((v, i) => jourDe(v) - jourDe(venues[i])).filter((n) => n > 0);
  const rythme = ecarts.length ? Math.max(1, Math.round(ecarts.reduce((s, n) => s + n, 0) / ecarts.length / 7)) : t.rythmeSemaines ?? null;
  const jauges: Record<string, number> = {};
  for (const j of t.dernierBilan?.jauges ?? []) {
    const k = CLE_DE_LA_JAUGE[j.nom.trim().toLowerCase()];
    if (k && j.valeur >= 1 && j.valeur <= 5) jauges[k] = Math.round(j.valeur);
  }
  const consult = (t.derniereConsultation ?? '').trim();
  const aHistoire = venues.length > 0 || comptages.length > 0 || Object.keys(jauges).length > 0 || !!consult;
  const marque = venues.length === 0 ? 'Jamais venue' : venues.length === 1 ? 'Venue une fois' : `${venues.length} venues`;
  /* Le bilan suggéré : sa consultation du jour ou une tête sans locks ouvre un
     projet ; une habituée, son suivi. Sinon, on ne suggère rien. */
  const suggere = !locks && venues.length === 0 ? 0 : venues.length >= 2 ? 4 : null;
  const pourquoi = suggere === 0 ? 'Jamais venue, pas encore de locks' : suggere === 4 ? `${venues.length} venues${derniere ? ` · dernière ${ilYA(Math.round(jourDe(aujourdhui) - jourDe(derniere)))}` : ''}` : '';
  const depuis = t.depuis && /^\d{4}-\d{2}/.test(t.depuis) ? `Depuis ${MOIS_LONGS[+t.depuis.slice(5, 7) - 1]} ${t.depuis.slice(0, 4)}` : venues[0] ? `Depuis ${MOIS_LONGS[+venues[0].slice(5, 7) - 1]} ${venues[0].slice(0, 4)}` : 'Nouvelle fiche';
  return {
    cle: t.id, nom: t.nom, civ: t.civ, marque, heure: t.heureDuJour ? heureDite(t.heureDuJour) : '',
    locks, longueur: t.longueur ? LONGUEURS.indexOf(t.longueur) : null, ageMois, ...(vise ? { vise: true } : {}),
    mot: (t.motDuJour ?? '').trim().slice(0, 90), suggere, pourquoi, ...(t.vapoVieux ? { vapoVieux: true } : {}),
    sait: { ...(t.sait ?? {}) },
    histo: aHistoire ? {
      ...(consult ? { consult } : {}),
      depuis, venues: venues.length, rythme,
      derniere: derniere ? ilYA(Math.round(jourDe(aujourdhui) - jourDe(derniere))) : '',
      mois,
      comptages: comptages.slice(-4).map((c) => ({ q: moisAnDit(c.iso), locks: c.locks, cm: c.cm ?? 0 })),
      jauges: Object.keys(jauges).length ? jauges : null,
      jaugesLe: t.dernierBilan?.jour ? `${MOIS_LONGS[+t.dernierBilan.jour.slice(5, 7) - 1]} ${t.dernierBilan.jour.slice(0, 4)}` : '',
      pris: t.dernierAchat ? `${t.dernierAchat.nom} · ${MOIS_LONGS[+t.dernierAchat.jour.slice(5, 7) - 1]}` : 'Rien encore',
      devis: t.devisEnAttente ? `${t.devisEnAttente === 1 ? 'Un devis' : `${t.devisEnAttente} devis`} sans réponse` : 'Aucun en cours',
    } : null,
    promo: t.promo ?? null,
  };
}
