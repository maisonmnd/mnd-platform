/* ══ LE DEVIS LISIBLE — 1er décembre 2026 (« La prochaine action », lot 4a) ══
   Choix C12, validé par Yéman : « Chaque ligne vient du catalogue et dit ce
   qu'elle couvre. Le prix convenu s'affiche avec sa date. La visio ou la
   consultation privée a sa ligne à part. Un état de plus : Refusé. À
   l'acceptation : « Planifier la séance ». »

   CE MODULE EST LA RÈGLE, PUR : ni magasin, ni horloge, ni fenêtre. Les
   Factures du Trône, Ma Couronne et le PDF du devis le lisent ; le banc
   `scripts/verifie-le-devis-lisible.mjs` l'éprouve.

   Ce qu'il dit :
   · une ligne du catalogue (son identifiant, ce qu'elle couvre, le prix
     convenu s'il s'applique) et ce que l'équipe lit du prix convenu ;
   · la ligne de la visio (offerte, 0 F) ou de la consultation privée (déjà
     réglée, déduite), jamais fondue dans une remise ;
   · l'état « refusée », la copie en un nouveau brouillon ;
   · la version partie chez la cliente, gardée lisible si on modifie après ;
   · le rendez-vous à planifier (« Planifier la séance »), jamais posé d'office ;
   · la prochaine étape dite à la cliente, telle que le chemin réel la fait ;
   · la relance d'un devis envoyé sans réponse depuis trois jours
     (`devisARelancer`, lue par les lots 1 et 3).

   LA DÉDUCTION DE LA PRIVÉE NE CHANGE PAS DE MÉCANIQUE : elle reste la
   remise nommée « Consultation privée, déduite » (`globalDiscountXof`), que
   relisent la mesure de la consultation, le devis en direct et sa copie au
   serveur. Ce qui change, c'est ce qu'on LIT : la ligne de la privée porte
   le montant déduit (`evaluation.deduiteXof`), et le papier le dit sur elle,
   plus dans le bloc des remises. Jamais de ligne négative en données. */
import type { Invoice, InvoiceLine, VersionEnvoyeeDuDevis } from './finance';
import { invoiceTotal, ligneNetXof } from './finance-pur';
import { LIBELLE_DE_LA_CONSULTATION_DEDUITE, estPerime, jourDeLInstant } from './devis-remis-pur';
import { enClairDe } from './en-clair-pur';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOUR_MS = 86_400_000;
/** Cotonou vit une heure après le temps universel, toute l'année. */
const DECALAGE_DE_COTONOU_MS = 3_600_000;

/** « 29 novembre », sans l'année : le devis porte déjà la sienne. */
export function jourSansAnnee(jour: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(jour ?? ''));
  if (!m) return '';
  const j = Number(m[3]);
  return `${j === 1 ? '1er' : j} ${MOIS[Number(m[2]) - 1]}`;
}
/** « 4 sept. » */
const jourCourt = (jour: string | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(jourDeLInstant(jour));
  if (!m) return '';
  const j = Number(m[3]);
  return `${j === 1 ? '1er' : j} ${MOIS_COURTS[Number(m[2]) - 1]}`;
};

/* ── LES LIGNES DU CATALOGUE ─────────────────────────────────────────── */

export type PrestationLue = { id: string; name: string; priceXof: number; enClair?: unknown };

/** Une prestation du catalogue posée sur le devis : son identifiant, son nom
    écrit tel quel, sa quantité, son tarif, et ce qu'elle couvre. Le prix
    convenu, quand la fiche en porte un, devient le tarif ; la ligne garde
    celui qu'elle aurait eu sans l'accord (`sansAccordXof`, le tarif du
    catalogue par défaut), pour que l'équipe le lise. `id` vient de l'appelant
    (le module ne tire pas de hasard). */
export function ligneDuCatalogue(
  s: PrestationLue,
  o: { id: string; qty?: number; prixConvenuXof?: number; sansAccordXof?: number; accord?: { raison?: string; le?: string; par?: string } },
): InvoiceLine {
  const sansAccord = Math.max(0, Math.round(o.sansAccordXof ?? s.priceXof));
  const convenu = typeof o.prixConvenuXof === 'number' && o.prixConvenuXof > 0 ? Math.round(o.prixConvenuXof) : undefined;
  const enClair = enClairDe(s);
  return {
    id: o.id,
    label: s.name,
    qty: Math.max(1, Math.round(o.qty ?? 1)),
    unitXof: convenu ?? sansAccord,
    discountPct: 0,
    serviceId: s.id,
    ...(enClair ? { enClair } : {}),
    ...(convenu !== undefined && convenu !== sansAccord
      ? { prixConvenu: { xof: convenu, sansAccordXof: sansAccord, ...(o.accord?.raison ? { raison: o.accord.raison } : {}), ...(o.accord?.le ? { le: o.accord.le } : {}), ...(o.accord?.par ? { par: o.accord.par } : {}) } }
      : {}),
  };
}

/** Ce que l'équipe lit sous une ligne au prix convenu : « Prix convenu :
    15 000 F au lieu de 18 000 F · posé le 4 sept. par la direction », ou
    « · posé sur sa fiche » quand la fiche ne garde ni date ni raison. Rien
    quand la ligne n'en porte pas. La cliente, elle, ne lit que le prix. */
export function prixConvenuDit(l: Pick<InvoiceLine, 'prixConvenu'>, argent: (xof: number) => string): string {
  const p = l.prixConvenu;
  if (!p || !(p.xof > 0)) return '';
  const raison = p.raison?.trim() ? ` · ${p.raison.trim()}` : '';
  const quand = p.le && jourCourt(p.le)
    ? ` · posé le ${jourCourt(p.le)}${p.par?.trim() ? ` par ${p.par.trim()}` : ''}`
    : ' · posé sur sa fiche';
  return `Prix convenu : ${argent(p.xof)} au lieu de ${argent(p.sansAccordXof)}${raison}${quand}`;
}

/* ── LA VISIO OU LA CONSULTATION PRIVÉE, À PART ──────────────────────── */

/** La visio tenue : sa ligne, offerte, à 0 F. */
export function ligneDeLaVisio(id: string, debut: string): InvoiceLine {
  const jour = jourDeLInstant(debut);
  return {
    id, label: jour ? `Visio du ${jourSansAnnee(jour)}` : 'Visio', qty: 1, unitXof: 0, discountPct: 0,
    evaluation: { sorte: 'visio', ...(jour ? { jour } : {}) },
  };
}

/** La consultation privée, déjà réglée : sa ligne, à 0 F en données ; le
    montant déduit se lit sur elle (la remise nommée le retranche du total). */
export function ligneDeLaPrivee(id: string, jour: string | undefined, regleeXof: number): InvoiceLine {
  const j = jourDeLInstant(jour);
  const n = Math.max(0, Math.round(Number(regleeXof) || 0));
  return {
    id, label: j ? `Consultation privée du ${jourSansAnnee(j)}` : 'Consultation privée', qty: 1, unitXof: 0, discountPct: 0,
    evaluation: { sorte: 'privee', ...(j ? { jour: j } : {}), ...(n > 0 ? { deduiteXof: n } : {}) },
  };
}

export const estUneEvaluation = (l: Pick<InvoiceLine, 'evaluation'>): boolean => !!l.evaluation;

/** Ce que la ligne de l'évaluation dit, et ce qu'elle compte sur le papier. */
export function evaluationDite(l: Pick<InvoiceLine, 'evaluation'>, argent: (xof: number) => string): { couvre: string; tarif: string; montant: string; montantXof: number } | null {
  const e = l.evaluation;
  if (!e) return null;
  if (e.sorte === 'visio') {
    return { couvre: 'L’évaluation, à part du prix de l’intervention', tarif: 'offerte', montant: argent(0), montantXof: 0 };
  }
  const n = Math.max(0, Math.round(e.deduiteXof ?? 0));
  return n > 0
    ? { couvre: 'Déjà réglée, déduite de ce devis', tarif: argent(n), montant: `− ${argent(n)}`, montantXof: -n }
    : { couvre: 'L’évaluation, à part du prix de l’intervention', tarif: 'réglée', montant: argent(0), montantXof: 0 };
}

/** LA DÉDUCTION QUE LA LIGNE DE LA PRIVÉE PORTE, et la remise qui reste à
    dire. La remise nommée « Consultation privée, déduite » peut avoir été
    réunie à une autre (`avecLaDeduction` : « … · remise ») : on n'en retire
    que la part de la privée, jamais plus que la remise elle-même. */
export function remisesDuDevis(d: Pick<Invoice, 'lines' | 'globalDiscountXof' | 'discountLabel'>): {
  deduiteXof: number; francs: { label: string; xof: number } | null;
} {
  const francs = Math.max(0, Math.round(d.globalDiscountXof ?? 0));
  const label = (d.discountLabel ?? '').trim();
  const portee = d.lines.reduce((s, l) => s + (l.evaluation?.sorte === 'privee' ? Math.max(0, Math.round(l.evaluation.deduiteXof ?? 0)) : 0), 0);
  const nommee = label.includes(LIBELLE_DE_LA_CONSULTATION_DEDUITE);
  const deduite = nommee ? Math.min(portee, francs) : 0;
  const reste = francs - deduite;
  if (reste <= 0) return { deduiteXof: deduite, francs: null };
  const autre = deduite > 0
    ? label.split(' · ').filter((x) => x.trim() && !x.includes(LIBELLE_DE_LA_CONSULTATION_DEDUITE)).join(' · ').trim() || 'Remise'
    : label || 'Remise manuelle';
  return { deduiteXof: deduite, francs: { label: autre, xof: reste } };
}

/* ── LES ÉTATS ───────────────────────────────────────────────────────── */

/** Les quatre états que le Trône confirme lui-même (C12). Les autres
    (estimé, à valider, confirmé, payée) restent, avec leurs règles. */
export const ETATS_CONFIRMES_PAR_LE_TRONE = ['brouillon', 'envoyée', 'acceptée', 'refusée'] as const;

/** Un devis se refuse une fois parti chez elle, tant que sa séance n'est pas posée. */
const SE_REFUSE = ['estimé', 'à valider', 'envoyée', 'acceptée'];

/** Elle a dit non : l'état, la date, qui l'a noté, sa raison si elle l'a dite.
    Rien (null) sur une facture, un brouillon jamais parti, un devis déjà
    confirmé (sa séance est posée : on l'annule au Carnet) ou payé. */
export function refuseLeDevis(
  d: Pick<Invoice, 'kind' | 'status'>, quand: string, par?: string, raison?: string,
): Pick<Invoice, 'status' | 'refus'> | null {
  if (d.kind !== 'devis' || !SE_REFUSE.includes(d.status)) return null;
  const r = String(raison ?? '').replace(/\s+/g, ' ').trim();
  return { status: 'refusée', refus: { le: quand, ...(par?.trim() ? { par: par.trim() } : {}), ...(r ? { raison: r } : {}) } };
}

/** Un devis refusé ne se facture pas. */
export const seFacture = (d: Pick<Invoice, 'kind' | 'status'>): boolean => !(d.kind === 'devis' && d.status === 'refusée');

/** « Refusé le 3 décembre par Brice · trop cher pour l'instant ». */
export function refusDit(d: Pick<Invoice, 'refus'>): string {
  const r = d.refus;
  if (!r) return '';
  const j = jourDeLInstant(r.le);
  return `Refusé${j ? ` le ${jourSansAnnee(j)}` : ''}${r.par ? ` par ${r.par}` : ''}${r.raison ? ` · ${r.raison}` : ''}`;
}

/** « Proposer autre chose » : le devis refusé, recopié en un brouillon neuf.
    Les lignes, les remises, la cliente, le dossier et la consultation
    suivent ; ni l'état, ni la remise, ni l'envoi, ni le refus, ni le lien
    vers un rendez-vous, ni rien de l'argent. */
export function dupliqueEnBrouillon(
  d: Invoice,
  o: { id: string; number: string; date: string; creeeLe: string; idDeLigne: (i: number) => string },
): Invoice {
  const {
    refus: _refus, envoye: _envoye, remisLe: _remisLe, remisPar: _remisPar, remisHorsRegle: _hors, apptId: _appt,
    payments: _payments, payment: _payment, cashbox: _cashbox, time: _time, relanceDuDevis: _relance, whatsapp: _wa,
    lienDuDevis: _lien, devisDuFauteuil: _offre, choixDeLaCliente: _choix, auFauteuil: _fauteuil, aValiderPar: _av,
    encaissePar: _enc, tipXof: _tip, avoirXof: _avoir, depositCreditXof: _dep, reglementsEnLigne: _rel, fx: _fx,
    relancesPause: _rp, relancesDecalage: _rd, relanceProgrammee: _rprog, remplacements: _remp,
    ...reste
  } = d;
  return {
    ...reste,
    id: o.id,
    number: o.number,
    date: o.date,
    creeeLe: o.creeeLe,
    kind: 'devis',
    status: 'brouillon',
    dupliqueDe: d.id,
    lines: d.lines.map((l, i) => {
      const { remisLe: _r, ...ligne } = l;
      return { ...ligne, id: o.idDeLigne(i) };
    }),
  };
}

/* ── LA VERSION ENVOYÉE ──────────────────────────────────────────────── */

/** La version qui part, telle qu'elle part. */
export function versionDuDevis(d: Invoice, quand: string, par?: string): VersionEnvoyeeDuDevis {
  return {
    le: quand,
    ...(par?.trim() ? { par: par.trim() } : {}),
    lines: d.lines.map((l) => ({ ...l })),
    globalDiscountPct: d.globalDiscountPct ?? 0,
    ...(d.globalDiscountXof ? { globalDiscountXof: d.globalDiscountXof } : {}),
    ...(d.discountLabel ? { discountLabel: d.discountLabel } : {}),
    totalXof: invoiceTotal(d),
  };
}

const empreinteDesLignes = (lines: readonly InvoiceLine[]): string =>
  JSON.stringify(lines.map((l) => [l.label, l.qty, l.unitXof, l.discountPct || 0, l.discountXof || 0, l.serviceId ?? '', l.evaluation?.deduiteXof ?? 0]));

/** Le devis a-t-il bougé depuis la version partie ? (lignes, tarifs, remises) */
export function changeDepuisLEnvoi(d: Invoice): boolean {
  const e = d.envoye;
  if (!e) return false;
  return empreinteDesLignes(d.lines) !== empreinteDesLignes(e.lines)
    || (d.globalDiscountPct ?? 0) !== (e.globalDiscountPct ?? 0)
    || Math.round(d.globalDiscountXof ?? 0) !== Math.round(e.globalDiscountXof ?? 0)
    || invoiceTotal(d) !== e.totalXof;
}

/** LE DEVIS SORT (WhatsApp, PDF, impression, remise) : la version qui part
    se fige. Une sortie après une modification fige la nouvelle ; une sortie
    du même devis ne réécrit rien. Rend la marque à poser, ou {}. */
export function figeLEnvoi(d: Invoice, quand: string, par?: string): Pick<Invoice, 'envoye'> | Record<string, never> {
  if (d.kind !== 'devis' || d.status === 'refusée') return {};
  if (d.envoye && !changeDepuisLEnvoi(d)) return {};
  return { envoye: versionDuDevis(d, quand, par) };
}

/** La version partie, lue comme une pièce (pour l'aperçu « tel qu'envoyé »). */
export function pieceTelleQuEnvoyee(d: Invoice): Invoice | null {
  const e = d.envoye;
  if (!e) return null;
  return { ...d, lines: e.lines.map((l) => ({ ...l })), globalDiscountPct: e.globalDiscountPct, globalDiscountXof: e.globalDiscountXof, discountLabel: e.discountLabel };
}

/* ── LA SÉANCE ───────────────────────────────────────────────────────── */

type RdvLu = { id: string; clientId?: string; devisId?: string; note?: string; status?: string; semaineDuDevis?: number };

/** UNE VENUE D'APRÈS (Rubis, lot 3b, 18 décembre 2026) : un rendez-vous posé
    pour la semaine N d'un devis (`semaineDuDevis` > 0). Il porte le devis
    (`devisId`) sans être sa séance : rien de ce qui cherche la séance ne le
    prend. */
export const estUneVenueDApres = (a: { semaineDuDevis?: number }): boolean => (Number(a.semaineDuDevis) || 0) > 0;

/** Le rendez-vous de la séance née de ce devis, s'il existe. Le devis en
    direct porte déjà `apptId` : c'est le rendez-vous où il s'est composé, au
    fauteuil, pas la séance. Sa séance se reconnaît à `devisId`. Une venue
    d'après n'est jamais la séance. */
export function seanceDuDevis<R extends RdvLu>(
  d: Pick<Invoice, 'id' | 'apptId' | 'clientId' | 'number' | 'lienDuDevis'>, rdvs: readonly R[],
): R | undefined {
  const duFauteuil = d.lienDuDevis ? d.apptId : undefined;
  const vivant = (a: R) => a.status !== 'annulé' && !estUneVenueDApres(a);
  return rdvs.find((a) => a.devisId === d.id && a.id !== duFauteuil && vivant(a))
    ?? (!duFauteuil && d.apptId ? rdvs.find((a) => a.id === d.apptId && vivant(a)) : undefined)
    ?? rdvs.find((a) => vivant(a) && a.id !== duFauteuil && a.clientId === d.clientId && !!d.number && (a.note ?? '').includes(`Devis ${d.number} `));
}

/** Le rendez-vous de la venue de la semaine `semaine` de ce devis, s'il est posé. */
export function venueDuDevis<R extends RdvLu>(d: Pick<Invoice, 'id'>, rdvs: readonly R[], semaine: number): R | undefined {
  const w = Math.round(Number(semaine) || 0);
  if (w <= 0) return undefined;
  return rdvs.find((a) => a.devisId === d.id && a.status !== 'annulé' && Math.round(Number(a.semaineDuDevis) || 0) === w);
}

/** Les semaines d'après que porte un devis (ses lignes à `semaine` > 0, payantes). */
export const semainesDApres = (d: Pick<Invoice, 'lines'>): number[] =>
  [...new Set(d.lines.filter((l) => !l.evaluation && (Number(l.semaine) || 0) > 0 && ligneNetXof(l) > 0).map((l) => Math.round(Number(l.semaine))))].sort((a, b) => a - b);

/** LE CARNET GARDE LE PRIX DU DEVIS (30 décembre 2026). La fenêtre du
    rendez-vous reprenait le prix du Catalogue : un entretien réglé d'avance à
    − 20 % s'y posait plein, un soin offert s'y payait, et une création de 150
    locks se comptait sur les 136 de sa fiche. Chaque soin part donc avec son
    prix plein du devis (`prixDuDevis`) et sa remise de ligne
    (`remisesLignes`, dans l'ordre de `serviceIds`). Un soin posé deux fois le
    même jour garde le prix du Catalogue : la fenêtre ne connaît qu'un prix par
    soin. */
export function prixDuDevisAuCarnet(
  lignes: Invoice['lines'], serviceIds: readonly string[], idDuNom: (nom: string) => string | undefined = () => undefined,
): { prixDuDevis?: Record<string, number>; remisesLignes?: ({ pct?: number; xof?: number } | null)[] } {
  const prix: Record<string, number> = {};
  const remises = serviceIds.map((id) => {
    if (serviceIds.filter((x) => x === id).length > 1) return null;
    const siennes = lignes.filter((l) => !l.evaluation && (l.serviceId ?? idDuNom(l.label)) === id);
    const plein = Math.round(siennes.reduce((s, l) => s + (l.qty || 0) * (l.unitXof || 0), 0));
    if (!(plein > 0)) return null;
    prix[id] = plein;
    const net = Math.round(siennes.reduce((s, l) => s + ligneNetXof(l), 0));
    return net >= plein ? null : net <= 0 ? { pct: 100 } : { xof: plein - net };
  });
  return {
    ...(Object.keys(prix).length ? { prixDuDevis: prix } : {}),
    ...(remises.some(Boolean) ? { remisesLignes: remises } : {}),
  };
}

/** CE QUE LA FENÊTRE REÇOIT POUR UNE VENUE D'APRÈS : la cliente, les soins de
    cette semaine (par leur identifiant du Catalogue), la note, le devis et sa
    semaine. Le jour proposé : celui de la séance plus N semaines, s'il n'est
    pas passé ; l'heure, c'est la Maison qui la choisit. Le même maître que la
    séance. La remise sur tout le devis compte d'abord sur la
    séance (L37) ; celle d'une ligne suit sa ligne. */
export function venueDuDevisAPoser(
  d: Invoice, semaine: number, idDuNom: (nom: string) => string | undefined,
  o: { seance?: { date?: string; master?: string }; aujourdhui: string },
): { clientId: string; serviceIds: string[]; note: string; devisId: string; semaineDuDevis: number; date?: string; master?: string } & ReturnType<typeof prixDuDevisAuCarnet> {
  const w = Math.max(1, Math.round(Number(semaine) || 0));
  const deLaVenue = d.lines.filter((l) => !l.evaluation && Math.round(Number(l.semaine) || 0) === w);
  const serviceIds = [...new Set(deLaVenue.map((l) => l.serviceId ?? idDuNom(l.label)).filter((x): x is string => !!x))];
  const sans = deLaVenue.filter((l) => !(l.serviceId ?? idDuNom(l.label))).length;
  /* Un autre jour (23 décembre 2026) : la création après un défaisage n'a pas de jour compté, la Maison le choisit. */
  const autreJour = deLaVenue.some((l) => l.autreJour);
  const t = o.seance?.date && !autreJour ? Date.parse(`${o.seance.date}T12:00:00Z`) : NaN;
  const propose = Number.isFinite(t) ? new Date(t + w * 7 * 86400000).toISOString().slice(0, 10) : '';
  return {
    clientId: d.forClientId ?? d.clientId,
    serviceIds,
    note: `Devis ${d.number} · ${autreJour ? 'un autre jour' : `semaine ${w}`}.${sans > 0 ? ' Une ligne libre du devis est à reprendre à la main.' : ''}`,
    devisId: d.id,
    semaineDuDevis: w,
    ...prixDuDevisAuCarnet(deLaVenue, serviceIds, idDuNom),
    ...(propose && propose >= o.aujourdhui ? { date: propose } : {}),
    ...(o.seance?.master ? { master: o.seance.master } : {}),
  };
}

/** « Planifier la séance » : elle a dit oui (accepté, ou confirmé sans
    séance au Carnet), et aucun rendez-vous vivant n'en est né. */
export function seanceAPlanifier(d: Invoice, rdvs: readonly RdvLu[]): boolean {
  if (d.kind !== 'devis') return false;
  if (d.status !== 'acceptée' && d.status !== 'confirmé') return false;
  return !seanceDuDevis(d, rdvs);
}

/** Ce que la fenêtre du rendez-vous reçoit pour la séance : la cliente, les
    prestations du devis (une par ligne du catalogue, par son identifiant, ou
    par son nom pour une ligne d'avant), sa note, ses remises, et le lien au
    devis. Ni jour ni heure, sauf la place qu'elle a déjà choisie sur son
    téléphone (devis en direct) : c'est la Maison qui CHOISIT le jour. */
export function seanceDuDevisAPoser(
  d: Invoice, idDuNom: (nom: string) => string | undefined,
): { clientId: string; serviceIds: string[]; note: string; devisId: string; discountPct?: number; discountXof?: number; date?: string; time?: string; master?: string } & ReturnType<typeof prixDuDevisAuCarnet> {
  /* Une ligne prévue à une venue d'après (`semaine`, 18 décembre 2026) n'est
     pas de la séance : elle reste au devis, le Carnet ne la pose pas ce jour-là. */
  const deLaSeance = d.lines.filter((l) => !l.evaluation && !((l.semaine ?? 0) > 0));
  const serviceIds = deLaSeance
    .map((l) => l.serviceId ?? idDuNom(l.label))
    .filter((x): x is string => !!x);
  const place = d.lienDuDevis?.place;
  const sans = deLaSeance.length - serviceIds.length;
  return {
    clientId: d.forClientId ?? d.clientId,
    serviceIds,
    note: `Devis ${d.number} accepté : la séance.${sans > 0 ? ' Une ligne libre du devis est à reprendre à la main.' : ''}`,
    devisId: d.id,
    ...prixDuDevisAuCarnet(deLaSeance, serviceIds, idDuNom),
    ...(d.globalDiscountPct ? { discountPct: d.globalDiscountPct } : {}),
    ...(d.globalDiscountXof ? { discountXof: d.globalDiscountXof } : {}),
    ...(place?.jour ? { date: place.jour } : {}),
    ...(place?.heure ? { time: place.heure } : {}),
    ...(d.master ? { master: d.master } : {}),
  };
}

/** La séance posée : la pièce prend son rendez-vous (`apptId`) et passe
    « confirmé ». Le devis en direct garde son `apptId` (celui du fauteuil). */
export function devisApresLaSeance(d: Pick<Invoice, 'status' | 'lienDuDevis' | 'apptId'>, rdvId: string): Pick<Invoice, 'status'> & Partial<Pick<Invoice, 'apptId'>> {
  return {
    status: d.status === 'payée' ? 'payée' : 'confirmé',
    ...(d.lienDuDevis && d.apptId ? {} : { apptId: rdvId }),
  };
}

/* ── CE QUE LA CLIENTE LIT ───────────────────────────────────────────── */

/** LA PROCHAINE ÉTAPE, TELLE QUE LE CHEMIN RÉEL LA FAIT. `papier` : le PDF
    qui part sur WhatsApp ; `couronne` : sa cloche, où le bouton est à côté. */
export function laSuiteDuDevis(d: Pick<Invoice, 'kind' | 'status' | 'aValiderPar'>, ou: 'papier' | 'couronne'): string {
  if (d.kind !== 'devis') return '';
  const accepter = ou === 'couronne'
    ? 'Touchez le bouton ci-dessous, ou répondez « J’accepte » à la Maison sur WhatsApp'
    : 'Répondez « J’accepte » à la Maison sur WhatsApp, ou acceptez-le dans Ma Couronne';
  switch (d.status) {
    case 'brouillon':
    case 'estimé':
      return 'C’est une estimation : le nombre exact de locks se confirme au fauteuil. La Maison vous confirme ensuite le prix ferme.';
    case 'à valider':
      return d.aValiderPar === 'cliente'
        ? `${accepter} : la Maison vous écrit ensuite pour fixer le jour de votre séance.`
        : 'La Maison vérifie votre devis. Elle vous écrit dès qu’il est confirmé.';
    case 'envoyée':
      return `${accepter} : la Maison vous écrit ensuite pour fixer le jour de votre séance.`;
    case 'acceptée':
      return 'Vous avez accepté : la Maison vous écrit pour fixer le jour de votre séance.';
    case 'confirmé':
      return 'Votre séance est fixée : elle se lit dans Ma Couronne, à vos rendez-vous.';
    default:
      return '';
  }
}

/** Les lignes de l'intervention dites à la cliente : le nom, ce qu'il
    couvre, la quantité et ce qu'elle paie. L'évaluation se dit à part. */
export type LigneDite = { nom: string; couvre: string; qty: number; montant: string };
export function lignesDites(
  d: Pick<Invoice, 'lines'>, argent: (xof: number) => string, enClairDuLibelle: (libelle: string) => string,
): { intervention: LigneDite[]; evaluation: LigneDite[] } {
  const intervention: LigneDite[] = [];
  const evaluation: LigneDite[] = [];
  for (const l of d.lines) {
    const e = evaluationDite(l, argent);
    if (e) { evaluation.push({ nom: l.label, couvre: e.couvre, qty: 1, montant: e.tarif === 'offerte' ? 'offerte' : e.montant }); continue; }
    intervention.push({ nom: l.label, couvre: (l.enClair ?? '').trim() || enClairDuLibelle(l.label), qty: l.qty, montant: argent(Math.round(ligneNetXof(l))) });
  }
  return { intervention, evaluation };
}

/** LE PAPIER DU DEVIS (le PDF) : la ligne de l'évaluation dit « offerte » ou
    « déduite » sur elle-même, la déduction quitte le bloc des remises (le
    sous-total devient la somme des lignes lues), et la suite s'écrit sous le
    mot du maître. Une facture passe telle quelle. */
export function papierDuDevis<P extends {
  kind: string;
  lines: { label: string; qty: number; unit: string; total: string; detail?: string[] }[];
  subtotal: string; discount?: string; remises?: { label: string; value: string }[]; total: string; note?: string;
}>(papier: P, d: Invoice, argent: (xof: number) => string): P {
  if (d.kind !== 'devis' || papier.kind !== 'devis') return papier;
  const { deduiteXof, francs } = remisesDuDevis(d);
  const lines = papier.lines.map((pl, i) => {
    const l = d.lines[i];
    const e = l ? evaluationDite(l, argent) : null;
    if (!l || !e) return pl;
    return { ...pl, label: l.label, qty: 1, unit: e.tarif, total: e.montant, detail: [e.couvre] };
  });
  const brut = d.lines.reduce((s, l) => s + l.qty * l.unitXof, 0);
  const net = invoiceTotal(d);
  const disc = Math.round(brut - deduiteXof - net);
  const remises = (papier.remises ?? []).filter((r) => !(deduiteXof > 0 && r.label === (d.discountLabel ?? 'Remise')));
  if (deduiteXof > 0 && francs) remises.push({ label: francs.label, value: `− ${argent(francs.xof)}` });
  const suite = laSuiteDuDevis(d, 'papier');
  return {
    ...papier,
    lines,
    subtotal: argent(Math.round(brut - deduiteXof)),
    discount: disc > 0 ? `− ${argent(disc)}` : undefined,
    remises,
    note: suite ? `${papier.note ? `${papier.note}\n` : ''}La suite : ${suite}` : papier.note,
  };
}

/* ── LA RELANCE ──────────────────────────────────────────────────────── */

/** Trois jours sans réponse (choix C05). */
export const RELANCE_DU_DEVIS_MS = 3 * JOUR_MS;

const instant = (iso: string | undefined): number => {
  const s = String(iso ?? '');
  if (!s) return NaN;
  /* Un jour seul se lit à minuit, heure de Cotonou. */
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Date.parse(`${s}T00:00:00.000Z`) - DECALAGE_DE_COTONOU_MS;
  return Date.parse(s);
};

/** Ce qui attend sa réponse : envoyé, ou ferme et à valider par elle. */
const attendSaReponse = (d: Pick<Invoice, 'status' | 'aValiderPar'>): boolean =>
  d.status === 'envoyée' || (d.status === 'à valider' && d.aValiderPar === 'cliente');

/** LA RELANCE DUE : depuis quand le devis attend (son envoi, ou la dernière
    relance), l'échéance (trois jours après), et s'il a passé ses quinze
    jours (il faut alors le renouveler avant de le renvoyer). null : rien à
    relancer — une facture, une commande de la Boutique, un devis qui
    n'attend pas sa réponse, ou dont les trois jours ne sont pas passés. */
export function relanceDuDevisDue(
  d: Pick<Invoice, 'kind' | 'status' | 'aValiderPar' | 'date' | 'remisLe' | 'envoye' | 'relanceDuDevis'> & { boutique?: unknown },
  maintenant: number,
): { depuis: string; echeance: string; perime: boolean } | null {
  if (d.kind !== 'devis' || (typeof d.boutique === 'object' && d.boutique !== null)) return null;
  if (!attendSaReponse(d)) return null;
  const envoi = [d.envoye?.le, d.remisLe].map(instant).filter(Number.isFinite);
  const parti = envoi.length ? Math.max(...envoi) : instant(d.date);
  const relance = instant(d.relanceDuDevis?.le);
  const depuis = Number.isFinite(relance) && relance > parti ? relance : parti;
  if (!Number.isFinite(depuis)) return null;
  const echeance = depuis + RELANCE_DU_DEVIS_MS;
  if (maintenant < echeance) return null;
  const aujourdhui = new Date(maintenant + DECALAGE_DE_COTONOU_MS).toISOString().slice(0, 10);
  return {
    depuis: new Date(depuis).toISOString(),
    echeance: new Date(echeance).toISOString(),
    perime: estPerime({ kind: d.kind, status: d.status, date: d.date, remisLe: d.remisLe }, aujourdhui),
  };
}

/** UN DEVIS ENVOYÉ SANS RÉPONSE DEPUIS TROIS JOURS devient l'action
    « Relancer le devis » (lot 1 hors demande, lot 3 dans une demande).
    Vrai aussi quand il a passé ses quinze jours : l'action reste, et
    `relanceDuDevisDue(...).perime` dit qu'il faut d'abord le renouveler. */
export const devisARelancer = (
  devis: Parameters<typeof relanceDuDevisDue>[0], maintenant: number,
): boolean => relanceDuDevisDue(devis, maintenant) !== null;

/** La relance faite : elle repart pour trois jours. */
export const marqueLaRelance = (quand: string, par?: string): Pick<Invoice, 'relanceDuDevis'> =>
  ({ relanceDuDevis: { le: quand, ...(par?.trim() ? { par: par.trim() } : {}) } });

/** Le mot de la relance, sans la devise (l'écran la signe). */
export const motDeLaRelance = (appel: string): string =>
  `Bonjour ${appel}, avez-vous pu lire votre devis ? Pour l’accepter, répondez simplement « J’accepte » : la Maison vous écrit ensuite pour fixer le jour de votre séance. Une question, un changement : écrivez-nous.`;
