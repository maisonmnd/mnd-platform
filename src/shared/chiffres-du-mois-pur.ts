/* ══ LES CHIFFRES DU MOIS, UN SEUL PAR QUESTION — 1er décembre 2026 ══════
   Audit du Trône, point A10, « Un seul chiffre par question », validé par
   Yéman. Le même mois ne donnait pas les mêmes chiffres selon l'écran : trois
   paniers moyens, deux façons de compter les clientes actives, quatre
   prévisions de fin de mois ; un rituel honoré et pas payé comptait à la
   fois dans « Encaissé » et dans « Impayés » ; le détail et l'export de la
   Synthèse oubliaient les charges récurrentes que le total comptait ; le
   remplissage d'Analytics reposait sur une capacité écrite en dur (15 jours
   × 10 h).

   ICI, UNE FONCTION PAR QUESTION, ET UNE DÉFINITION CHACUNE. Le Tableau de
   bord, la Synthèse, le Bilan mensuel, Analytics et Perle la lisent ; aucun
   n'en garde une copie. `scripts/verifie-un-seul-chiffre.mjs` le prouve.

     ENCAISSÉ DU MOIS (`encaisseDuMois`, `lignesEncaissees`) : l'argent entré
       dans le mois, jusqu'au jour dit. Les versements des factures, chacun à
       sa date (`invoiceReglements`) ; ce qu'un rituel honoré SANS PIÈCE a
       réellement reçu (son net moins son reste dû, acompte vérifié compris),
       au jour du rituel ; les règlements de formation et d'abonnement. Un
       rituel honoré et pas payé n'y entre pas : il est dans les Impayés. Un
       rituel qui a sa pièce (`jugeDesPieces`) ne compte que par elle.
     CHIFFRE D'AFFAIRES DU MOIS, « Gagné » (`honoresDuMois`) : les rituels
       honorés du mois à leur net ; une séance de formule ou la suite d'une
       série se compte en nombre, sans argent.
     RITUELS HONORÉS (`rituelsHonores`) : tous les rendez-vous honorés, la
       suite d'une série et la séance de formule comprises.
     PANIER MOYEN (`panierMoyen`) : le net moyen d'un rituel honoré qui
       rapporte (ni séance de formule, ni suite de série, net au-dessus de
       zéro). Panier × rituels qui rapportent = Gagné.
     IMPAYÉS (`impayes`) : à ce jour, les restes des factures, et le reste
       dû des rituels honorés avant aujourd'hui qui n'ont pas de pièce.
     CLIENTES ACTIVES (`clientesActives`) : les têtes distinctes venues (un
       rituel honoré) dans les 90 jours finis aujourd'hui ; ni une cliente de
       passage, ni une tête sans locks (rangée aux Inactives).
     NOUVELLES CLIENTES (`nouvellesClientes`) : celles dont la PREMIÈRE venue
       honorée tombe dans le mois (12 août 2026).
     DÉPENSES DU MOIS (`lignesDesDepenses`) : les lignes de la porte unique
       `depensesDuMois` (shared/finance.ts), récurrentes comprises, autant de
       fois qu'elles traversent le mois. Le détail et l'export les lisent :
       leur somme est le total.
     REMPLISSAGE (`remplissage`, `remplissageParMaitre`) : les minutes prises
       sur la capacité réelle (`occupationDesFauteuils`, shared/occupation-pur :
       fauteuils × minutes où la Maison reçoit, dès 08:30, jours fermés et
       fermetures annoncées exclus).
     PRÉVISION DE FIN DE MOIS : une seule, `prevoisLeMois`
       (shared/prevision-du-mois-pur), lue par `usePrevisionDuMois`. Aucun
       écran n'extrapole de son côté.

   Les jours sont ceux du salon : l'écran passe `momentDuSalon().jour`, jamais
   l'horloge du poste. Les montants sont en XOF ; le net et le reste d'un
   rendez-vous viennent des juges de la Maison (`apptNetXof`, `apptDueXof`),
   passés par l'écran (ils lisent le catalogue).

   Pur : aucun magasin, aucune base, aucun React. La fonction
   `conseil-du-matin` lit `clientesActives` d'ici. */

import { invoiceReglements, invoiceResteXof } from './finance-pur';
import type { Invoice, InvoicePayment } from './finance';
import { aDefaitSesLocks, horsDesTetes } from './clients-pur';
import { occupationDesFauteuils, plusJours, type FenetreDOuverture } from './occupation-pur';

/* ── Ce que les chiffres lisent ── */

/** Ce qu'un compte lit d'un rendez-vous. */
export type RdvDesChiffres = {
  id: string;
  clientId: string;
  branchId: string;
  date: string;
  status: string;
  invoiceId?: string;
  seriesIndex?: number;
  coveredBySub?: boolean;
  payments?: readonly { invoiceId?: string }[];
};

/** Un règlement de formation ou d'abonnement (« jj/mm/aaaa » ou ISO). */
export type ReglementDUnPorteur = { date: string; amountXof: number };
export type PorteurDeReglements = { payments?: readonly ReglementDUnPorteur[] };

/** Le net et le reste dû d'un rendez-vous : les juges de la Maison
    (`apptNetXof`, `apptDueXof`, clients/_shared), passés par l'écran. */
export type PrixDesRendezVous<R> = { netDe: (a: R) => number; duDe: (a: R) => number };

export type DonneesDesChiffres<R extends RdvDesChiffres = RdvDesChiffres, P extends PorteurDeReglements = PorteurDeReglements> = {
  /** `null` : toutes les branches (Analytics). */
  branchId: string | null;
  rdvs: readonly R[];
  pieces: readonly Invoice[];
  apprenants: readonly P[];
  abonnes: readonly P[];
  prix: PrixDesRendezVous<R>;
};

/* ── Les jours ── */

const jourDe = (d: string | null | undefined): string => String(d ?? '').slice(0, 10);

/** Le jour d'un règlement de formation ou d'abonnement : « jj/mm/aaaa » ou
    ISO ; '' quand il ne se lit pas (il ne compte alors dans aucun mois). */
export function jourDuReglement(d: string | null | undefined): string {
  const t = String(d ?? '').trim();
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (fr) return `${fr[3]}-${fr[2]}-${fr[1]}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : '';
}

/** Le dernier jour d'un mois « aaaa-mm ». */
export function finDuMois(mk: string): string {
  const [a, m] = mk.split('-').map(Number);
  const n = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mk}-${String(n).padStart(2, '0')}`;
}

/** Les bornes d'un mois, arrêté au jour dit s'il tombe avant sa fin. */
export function bornesDuMois(mk: string, jusquAu?: string | null): { du: string; au: string } {
  const fin = finDuMois(mk);
  return { du: `${mk}-01`, au: jusquAu && jusquAu < fin ? jusquAu : fin };
}

const dansLaBranche = (branchId: string | null, x: { branchId?: string }): boolean => branchId === null || x.branchId === branchId;

/* ── Le rituel et sa pièce ── */

/** LE RITUEL A-T-IL SA PIÈCE ? La même règle que `aDejaSaPiece`
    (vente/encaissement-pur) : une facture qui le désigne (`apptId`), celle
    qu'il désigne (`invoiceId`), ou celle qu'un de ses versements a fait
    naître. Un rituel qui a sa pièce ne compte que par elle — dans
    l'Encaissé par ses versements, dans les Impayés par son reste. Jusqu'au
    1er décembre, seul `invoiceId` était lu : un rituel désigné par sa pièce
    comptait deux fois. */
export function jugeDesPieces(
  pieces: readonly Pick<Invoice, 'id' | 'kind' | 'apptId'>[],
): (a: Pick<RdvDesChiffres, 'id' | 'invoiceId' | 'payments'>) => boolean {
  const ids = new Set<string>();
  const parRdv = new Set<string>();
  for (const i of pieces) {
    if (i.kind !== 'facture') continue;
    ids.add(i.id);
    if (i.apptId) parRdv.add(i.apptId);
  }
  return (a) => parRdv.has(a.id)
    || (!!a.invoiceId && ids.has(a.invoiceId))
    || (a.payments ?? []).some((p) => !!p.invoiceId && ids.has(p.invoiceId));
}

/** Ce qu'un rituel a réellement reçu : son net moins son reste dû (acompte
    vérifié et versements compris), jamais moins de zéro. */
export const recuSurLeRituel = <R,>(prix: PrixDesRendezVous<R>, a: R): number =>
  Math.max(0, Math.round(prix.netDe(a) - prix.duDe(a)));

/* ══ ENCAISSÉ ══════════════════════════════════════════════════════════ */

export type LigneEncaissee<R extends RdvDesChiffres = RdvDesChiffres, P extends PorteurDeReglements = PorteurDeReglements> =
  | { genre: 'versement'; jour: string; montant: number; piece: Invoice; versement: InvoicePayment }
  | { genre: 'rituel'; jour: string; montant: number; rdv: R }
  | { genre: 'formation' | 'abonnement'; jour: string; montant: number; porteur: P; reglement: ReglementDUnPorteur };

/** CE QUI EST ENTRÉ du jour `du` au jour `au` (bornes comprises), ligne à
    ligne. `exclues` : les caisses écartées (hors bilan) ; leurs versements
    n'entrent pas. Toute fenêtre d'argent des écrans se lit ici : la somme des
    lignes EST le chiffre. */
export function lignesEncaissees<R extends RdvDesChiffres, P extends PorteurDeReglements>(
  d: DonneesDesChiffres<R, P>, du: string, au: string, o: { exclues?: ReadonlySet<string> } = {},
): LigneEncaissee<R, P>[] {
  const dedans = (j: string): boolean => !!j && j >= du && j <= au;
  const out: LigneEncaissee<R, P>[] = [];
  for (const piece of d.pieces) {
    if (piece.kind !== 'facture' || !dansLaBranche(d.branchId, piece)) continue;
    for (const versement of invoiceReglements(piece)) {
      const j = jourDe(versement.date);
      if (!dedans(j) || (o.exclues && o.exclues.has(versement.cashbox ?? ''))) continue;
      out.push({ genre: 'versement', jour: j, montant: Number(versement.amountXof) || 0, piece, versement });
    }
  }
  const aSaPiece = jugeDesPieces(d.pieces);
  for (const rdv of d.rdvs) {
    if (rdv.status !== 'honoré' || !dansLaBranche(d.branchId, rdv) || !dedans(jourDe(rdv.date)) || aSaPiece(rdv)) continue;
    const montant = recuSurLeRituel(d.prix, rdv);
    if (montant > 0) out.push({ genre: 'rituel', jour: jourDe(rdv.date), montant, rdv });
  }
  for (const porteur of d.apprenants) {
    for (const reglement of porteur.payments ?? []) {
      const j = jourDuReglement(reglement.date);
      if (dedans(j)) out.push({ genre: 'formation', jour: j, montant: Number(reglement.amountXof) || 0, porteur, reglement });
    }
  }
  for (const porteur of d.abonnes) {
    for (const reglement of porteur.payments ?? []) {
      const j = jourDuReglement(reglement.date);
      if ((Number(reglement.amountXof) || 0) > 0 && dedans(j)) out.push({ genre: 'abonnement', jour: j, montant: Number(reglement.amountXof), porteur, reglement });
    }
  }
  return out;
}

const sommeDes = (l: readonly { montant: number }[]): number => l.reduce((s, x) => s + x.montant, 0);

/** L'ENCAISSÉ d'une fenêtre de jours. */
export const encaisseEntre = <R extends RdvDesChiffres, P extends PorteurDeReglements>(
  d: DonneesDesChiffres<R, P>, du: string, au: string, o: { exclues?: ReadonlySet<string> } = {},
): number => sommeDes(lignesEncaissees(d, du, au, o));

/** L'ENCAISSÉ DU MOIS `mk`, arrêté à `jusquAu` (le mois en cours s'arrête à
    aujourd'hui : « les revenus actuels, payés », Yéman, 1er octobre 2026). */
export function encaisseDuMois<R extends RdvDesChiffres, P extends PorteurDeReglements>(
  d: DonneesDesChiffres<R, P>, mk: string, o: { jusquAu?: string | null; exclues?: ReadonlySet<string> } = {},
): number {
  const { du, au } = bornesDuMois(mk, o.jusquAu);
  return encaisseEntre(d, du, au, o);
}

/** CE QUI EST ENCORE ATTENDU DANS LE MOIS, à part de l'encaissé : les
    versements datés après aujourd'hui, et le reste dû des rendez-vous à
    venir du mois (ni annulés, ni honorés). `attendus` : tous ceux du Carnet ;
    `nombre` : ceux qui doivent encore. Rien n'en est acquis. */
export function attenduDuMois<R extends RdvDesChiffres, P extends PorteurDeReglements>(
  d: DonneesDesChiffres<R, P>, mk: string, aujourdhui: string,
): { versements: number; rendezVous: number; nombre: number; attendus: number; total: number } {
  const versements = Math.max(0, encaisseDuMois(d, mk) - encaisseDuMois(d, mk, { jusquAu: aujourdhui }));
  const tous = d.rdvs.filter((a) => dansLaBranche(d.branchId, a) && a.status !== 'annulé' && a.status !== 'honoré'
    && jourDe(a.date).slice(0, 7) === mk && jourDe(a.date) >= aujourdhui);
  const aRegler = tous.map((a) => d.prix.duDe(a)).filter((du) => du > 0);
  const rendezVous = aRegler.reduce((n, du) => n + du, 0);
  return { versements, rendezVous, nombre: aRegler.length, attendus: tous.length, total: versements + rendezVous };
}

/* ══ GAGNÉ, RITUELS, PANIER ═════════════════════════════════════════════ */

/** Ce que le compte des rituels lit d'un rendez-vous. */
export type RdvHonore = { clientId: string; date: string; status: string; coveredBySub?: boolean; seriesIndex?: number };

/** Une séance qui ne rapporte pas d'argent à son jour : la séance d'une
    formule (déjà payée), la suite d'une série. */
const sansArgent = (a: Pick<RdvHonore, 'coveredBySub' | 'seriesIndex'>): boolean => !!a.coveredBySub || (a.seriesIndex ?? 1) > 1;

/** LES RITUELS HONORÉS D'UN MOIS, jusqu'à un jour (inclus) : leur nombre,
    et ce qu'ils valent (« Gagné », le chiffre d'affaires du mois). La règle
    du « chiffre des prestations » : une séance de formule ou la suite d'une
    série se compte en nombre, sans argent ; un annulé ne compte nulle part.
    (Venue de tableau-de-bord-pur, 5 novembre 2026 ; elle vit ici.) */
export function honoresDuMois<T extends RdvHonore>(
  rdvs: readonly T[], mois: string, jusquA: string | null, netDe: (a: T) => number,
): { nombre: number; xof: number } {
  let nombre = 0; let xof = 0;
  for (const a of rdvs) {
    if (a.status !== 'honoré') continue;
    const j = jourDe(a.date);
    if (j.slice(0, 7) !== mois || (jusquA && j > jusquA)) continue;
    nombre += 1;
    if (sansArgent(a)) continue;
    xof += Math.max(0, netDe(a));
  }
  return { nombre, xof };
}

/** LE CHIFFRE D'AFFAIRES DU MOIS (« Gagné ») d'une branche. */
export const chiffreDAffairesDuMois = <R extends RdvDesChiffres, P extends PorteurDeReglements>(
  d: DonneesDesChiffres<R, P>, mk: string, jusquAu?: string | null,
): { nombre: number; xof: number } => honoresDuMois(d.rdvs.filter((a) => dansLaBranche(d.branchId, a)), mk, jusquAu ?? null, d.prix.netDe);

/** LES RITUELS HONORÉS d'une fenêtre : tous, la suite d'une série et la
    séance de formule comprises (elles se comptent en nombre). */
export function rituelsHonores<R extends RdvDesChiffres>(d: Pick<DonneesDesChiffres<R>, 'branchId' | 'rdvs'>, du: string, au: string): number {
  let n = 0;
  for (const a of d.rdvs) {
    const j = jourDe(a.date);
    if (a.status === 'honoré' && dansLaBranche(d.branchId, a) && j >= du && j <= au) n += 1;
  }
  return n;
}

/** LE PANIER MOYEN d'une fenêtre : le net moyen d'un rituel honoré qui
    rapporte. Ni la séance d'une formule, ni la suite d'une série, ni un
    rituel offert (net nul) ne tirent la moyenne vers le bas : ils n'ont rien
    rapporté ce jour-là. `rituels` : combien rapportent ; `plusGros` : le plus
    gros d'entre eux. */
export function panierMoyen<R extends RdvDesChiffres>(
  d: Pick<DonneesDesChiffres<R>, 'branchId' | 'rdvs' | 'prix'>, du: string, au: string,
): { xof: number; rituels: number; plusGros: number } {
  let n = 0; let somme = 0; let plusGros = 0;
  for (const a of d.rdvs) {
    const j = jourDe(a.date);
    if (a.status !== 'honoré' || !dansLaBranche(d.branchId, a) || j < du || j > au || sansArgent(a)) continue;
    const net = Math.max(0, d.prix.netDe(a));
    if (net <= 0) continue;
    n += 1; somme += net; plusGros = Math.max(plusGros, net);
  }
  return { xof: n > 0 ? Math.round(somme / n) : 0, rituels: n, plusGros };
}

/* ══ IMPAYÉS ════════════════════════════════════════════════════════════ */

/** LES IMPAYÉS, à ce jour : les factures qui gardent un reste, et les
    rituels honorés AVANT aujourd'hui, sans pièce, qui doivent encore (le
    rituel du jour est à la caisse, pas en retard). Un rendez-vous passé sans
    état n'y est pas : rien n'a été fait. */
export function impayes<R extends RdvDesChiffres, P extends PorteurDeReglements>(d: DonneesDesChiffres<R, P>, aujourdhui: string): {
  xof: number; resteFactures: number; resteRituels: number;
  pieces: { piece: Invoice; resteXof: number }[];
  rituels: { rdv: R; duXof: number }[];
} {
  const aSaPiece = jugeDesPieces(d.pieces);
  const pieces = d.pieces
    .filter((i) => i.kind === 'facture' && dansLaBranche(d.branchId, i))
    .map((piece) => ({ piece, resteXof: invoiceResteXof(piece) }))
    .filter((x) => x.resteXof > 0);
  const rituels = d.rdvs
    .filter((a) => a.status === 'honoré' && dansLaBranche(d.branchId, a) && jourDe(a.date) < aujourdhui && !aSaPiece(a))
    .map((rdv) => ({ rdv, duXof: d.prix.duDe(rdv) }))
    .filter((x) => x.duXof > 0);
  const resteFactures = pieces.reduce((s, x) => s + x.resteXof, 0);
  const resteRituels = rituels.reduce((s, x) => s + x.duXof, 0);
  return { xof: resteFactures + resteRituels, resteFactures, resteRituels, pieces, rituels };
}

/* ══ LES TÊTES ══════════════════════════════════════════════════════════ */

/** La fenêtre des clientes actives, en jours, aujourd'hui compris. */
export const TETES_ACTIVES_JOURS = 90;

/** Ce que le compte des têtes lit d'une fiche. */
export type FicheDesChiffres = { id: string; dePassage?: boolean; locksDefaits?: boolean; resteDeLaMaison?: boolean };

/** UNE TÊTE QUI NE COMPTE PAS parmi les actives : la cliente de passage (« le
    tort n'est pas de les enregistrer, c'est de les COMPTER comme des
    clientes », 9 août 2026) et la tête sans locks rangée aux Inactives
    (« qu'elles ne figurent plus dans la liste des clientes actives », 20
    novembre 2026), sauf si la Maison l'a gardée. */
export const teteEcartee = (c: Omit<FicheDesChiffres, 'id'> | undefined): boolean =>
  !!c && (horsDesTetes(c) || (aDefaitSesLocks(c) && !c.resteDeLaMaison));

/** LES CLIENTES ACTIVES : les têtes distinctes venues (un rituel honoré)
    pendant les `jours` derniers jours, aujourd'hui compris, sans les têtes
    écartées. Une tête sans fiche connue compte (rien ne dit de l'écarter). */
export function clientesActives(
  rdvs: readonly RdvHonore[], aujourdhui: string, jours: number, fiches: readonly FicheDesChiffres[],
): number {
  const depuis = plusJours(jourDe(aujourdhui), -(Math.max(1, Math.floor(jours)) - 1));
  const parId = new Map(fiches.map((c) => [c.id, c]));
  const tetes = new Set<string>();
  for (const a of rdvs) {
    const j = jourDe(a.date);
    if (a.status !== 'honoré' || !a.clientId || j < depuis || j > aujourdhui) continue;
    if (teteEcartee(parId.get(a.clientId))) continue;
    tetes.add(a.clientId);
  }
  return tetes.size;
}

/** LES NOUVELLES CLIENTES d'un mois : les têtes dont la PREMIÈRE venue
    honorée (sur tout le carnet donné) tombe dans le mois, jusqu'au jour dit.
    La passante y est : sa première venue est un fait (12 août 2026).
    `tetes` : les fiches de la branche, quand l'écran la regarde seule. */
export function nouvellesClientes(
  rdvs: readonly RdvHonore[], mk: string, o: { jusquAu?: string | null; tetes?: ReadonlySet<string> } = {},
): number {
  const premiere = new Map<string, string>();
  for (const a of rdvs) {
    if (a.status !== 'honoré' || !a.clientId) continue;
    const j = jourDe(a.date);
    const cur = premiere.get(a.clientId);
    if (!cur || j < cur) premiere.set(a.clientId, j);
  }
  const { du, au } = bornesDuMois(mk, o.jusquAu);
  let n = 0;
  for (const [id, j] of premiere) if (j >= du && j <= au && (!o.tetes || o.tetes.has(id))) n += 1;
  return n;
}

/* ══ DÉPENSES ═══════════════════════════════════════════════════════════ */

/** Ce que les lignes lisent d'une dépense. */
export type DepenseDesChiffres = {
  branchId: string;
  date: string;
  recurring?: 'mensuel' | 'hebdomadaire' | null;
  stopped?: boolean;
  paused?: boolean;
};

/** Les règles de la Maison, passées par l'écran (shared/finance.ts) :
    `expenseOccurrences`, `expenseTotal`, `estUneCharge`. */
export type ReglesDesDepenses<E> = {
  occurrences: (e: E, mk: string) => number;
  total: (e: E) => number;
  estUneCharge: (e: E) => boolean;
};

/** Le jour où une récurrente tombe dans un mois qui n'est pas le sien : le
    même quantième (borné à la fin du mois) pour la mensuelle, le premier jour
    de la même semaine pour l'hebdomadaire. */
export function jourDansLeMois(e: Pick<DepenseDesChiffres, 'date' | 'recurring'>, mk: string): string {
  const j = jourDe(e.date);
  if (j.slice(0, 7) === mk || !e.recurring) return j;
  const fin = finDuMois(mk);
  if (e.recurring === 'mensuel') return `${mk}-${String(Math.min(Number(j.slice(8, 10)) || 1, Number(fin.slice(8, 10)))).padStart(2, '0')}`;
  const voulu = new Date(`${j}T12:00:00Z`).getUTCDay();
  for (let k = `${mk}-01`; k <= fin; k = plusJours(k, 1)) if (new Date(`${k}T12:00:00Z`).getUTCDay() === voulu) return k;
  return `${mk}-01`;
}

export type LigneDeDepense<E> = { depense: E; jour: string; occurrences: number; montant: number; recurrente: boolean };

/** LES DÉPENSES DU MOIS, ligne à ligne, avec la règle exacte de
    `depensesDuMois` (shared/finance.ts) : la branche, ni suspendue ni hors de
    la Maison, autant de fois qu'elle traverse le mois ; avec `jusquAu`, une
    ponctuelle engagée plus tard n'y est pas (une récurrente l'est). La
    somme des lignes est le total : le détail et l'export de la Synthèse les
    lisent, les récurrentes comprises. */
export function lignesDesDepenses<E extends DepenseDesChiffres>(
  depenses: readonly E[], branchId: string, mk: string, regles: ReglesDesDepenses<E>, jusquAu?: string | null,
): LigneDeDepense<E>[] {
  const out: LigneDeDepense<E>[] = [];
  for (const e of depenses) {
    if (e.branchId !== branchId || e.stopped || !regles.estUneCharge(e)) continue;
    const occurrences = regles.occurrences(e, mk);
    if (occurrences === 0) continue;
    const ponctuelle = !e.recurring || !!e.paused;
    if (jusquAu && ponctuelle && (e.date ?? '') > jusquAu) continue;
    out.push({ depense: e, jour: jourDansLeMois(e, mk), occurrences, montant: regles.total(e) * occurrences, recurrente: !ponctuelle });
  }
  return out;
}

/* ══ REMPLISSAGE ════════════════════════════════════════════════════════ */

/** Ce que le remplissage lit d'un rendez-vous (sa vraie durée, posée par l'écran). */
export type RdvDuRemplissage = { date: string; time: string; status: string; dureeMin: number; master?: string };

/** LE REMPLISSAGE d'une fenêtre : les minutes prises (confirmé, en attente,
    honoré) sur la capacité réelle — fauteuils × minutes où la Maison reçoit,
    jamais avant 08:30, jours fermés et fermetures annoncées exclus. Le calcul
    est celui de L'occupation (`occupationDesFauteuils`). */
export function remplissage(o: {
  rdvs: readonly RdvDuRemplissage[]; du: string; au: string; sieges: number;
  ouvertureDe: (jour: string) => FenetreDOuverture | null | undefined;
}): { taux: number | null; capaciteMin: number; occupeMin: number } {
  const occ = occupationDesFauteuils({ rdvs: o.rdvs, du: o.du, au: o.au, vue: 'pris', sieges: o.sieges, ouvertureDe: o.ouvertureDe });
  return { taux: occ.total.taux, capaciteMin: occ.total.capaciteMin, occupeMin: occ.total.occupeMin };
}

/** LE REMPLISSAGE PAR MAÎTRE : un maître tient un fauteuil, sur les mêmes
    heures où la Maison reçoit. */
export function remplissageParMaitre(o: {
  rdvs: readonly RdvDuRemplissage[]; du: string; au: string; maitres: readonly string[];
  ouvertureDe: (jour: string) => FenetreDOuverture | null | undefined;
}): { nom: string; taux: number | null; capaciteMin: number; occupeMin: number }[] {
  return o.maitres.map((nom) => ({
    nom,
    ...remplissage({ rdvs: o.rdvs.filter((r) => r.master === nom), du: o.du, au: o.au, sieges: 1, ouvertureDe: o.ouvertureDe }),
  }));
}

/* ══ LA FIN DU MOIS ═════════════════════════════════════════════════════ */

/** LA FIN DU MOIS SOUS LA TUILE DE L'ENCAISSÉ (Synthèse, Bilan) : le mois en
    cours dit LA prévision de la Maison (`prevoisLeMois`, sa fourchette, la
    même qu'au tableau de bord et à Analytics) ; un mois à venir, ce qui est
    déjà au carnet et reste à régler, dit comme tel. Le « projeté » d'avant
    (l'encaissé plus tout le carnet) était une quatrième prévision. */
export function finDeMoisDite(
  mois: string, moisEnCours: string, prevision: { basXof: number; hautXof: number },
  auCarnet: { total: number } | null, fmt: (x: number) => string,
): string | undefined {
  if (mois === moisEnCours) return `Prévision fin de mois : ${fmt(prevision.basXof)} à ${fmt(prevision.hautXof)}`;
  if (mois > moisEnCours && auCarnet && auCarnet.total > 0) return `Au carnet, encore à régler : ${fmt(auCarnet.total)}`;
  return undefined;
}
