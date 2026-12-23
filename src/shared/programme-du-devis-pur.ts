/* LE PROGRAMME D'UN DEVIS — Rubis, lot 3a (18 décembre 2026).

   Sa question du 17 décembre : « quand un devis est accepté et passe en
   facturation, où voit-on les étapes à venir avec les paiements ? » Nulle
   part : la Facturation ne montrait qu'une séance et un reste. Ce module lit
   un devis accepté comme un programme, une venue par semaine :

     · la séance (les lignes sans `semaine`), puis chaque venue d'après
       (`semaine` = le nombre de semaines après la séance) ;
     · ce que chaque venue coûte, au prix du devis (remises de ligne faites) ;
     · L37, sa règle : « à chaque venue, l'acompte compte d'abord sur la
       séance ». La remise du devis et l'acompte reçu se déduisent d'abord de
       la séance ; ce qui dépasse passe à la venue suivante ;
     · ce qui est réglé à chaque venue (les factures de son rendez-vous) et
       ce qui reste.

   L'ACOMPTE REÇU est l'argent du devis (son versement en ligne, ou posé sur la
   pièce) ou l'acompte de la séance reconnu au comptoir, jamais les deux pour
   le même argent : une séance qui porte `depositSurLeDevis` reconnaît
   l'argent du devis, elle ne l'ajoute pas.

   Pur : la Facturation, la fiche et Ma Couronne lisent le même programme. */
import type { Invoice, InvoiceLine } from './finance';
import { invoiceResteXof, invoiceReglements, invoiceTotal, ligneNetXof } from './finance-pur';
import { estUneVenueDApres, jourSansAnnee, seanceDuDevis, venueDuDevis } from './devis-lisible-pur';

/** Ce que le programme lit d'un rendez-vous. */
export type RdvDuProgramme = {
  id: string; clientId?: string; devisId?: string; note?: string; status?: string;
  date?: string; time?: string; master?: string;
  depositXof?: number; depositConfirmed?: boolean; depositConfirmedAt?: string; depositSurLeDevis?: string;
  /** la venue de la semaine N du devis (absent : la séance) */
  semaineDuDevis?: number;
};

const entier = (x: unknown): number => Math.max(0, Math.round(Number(x) || 0));

/* ── L37, LE PARTAGE ─────────────────────────────────────────────────────
   « À chaque venue, l'acompte compte d'abord sur la séance. » La remise du
   devis se déduit d'abord de la séance, puis l'acompte de ce qui y reste à
   payer ; ce qui dépasse passe à la venue suivante, et ainsi de suite. */

/** Les venues d'un devis, semaine par semaine (0 = la séance), au prix du
    devis (remises de ligne faites), et la remise de la pièce. */
export function venuesDuDevis(d: Pick<Invoice, 'lines' | 'globalDiscountPct' | 'globalDiscountXof'>): { semaines: number[]; prix: Map<number, number>; remiseXof: number } {
  const prix = new Map<number, number>([[0, 0]]);
  for (const l of d.lines) {
    if (l.evaluation) continue;
    const w = Math.max(0, Math.round(Number(l.semaine) || 0));
    prix.set(w, (prix.get(w) ?? 0) + ligneNetXof(l));
  }
  for (const [w, p] of prix) prix.set(w, Math.round(p));
  const semaines = [...prix.keys()].sort((a, b) => a - b);
  const sous = semaines.reduce((s, w) => s + prix.get(w)!, 0);
  const total = invoiceTotal({ lines: d.lines, globalDiscountPct: d.globalDiscountPct ?? 0, globalDiscountXof: d.globalDiscountXof ?? 0 } as Invoice);
  return { semaines, prix, remiseXof: Math.max(0, sous - total) };
}

/** Le partage L37 : pour chaque semaine, ce que la remise et l'acompte y déduisent. */
export function partageL37(semaines: readonly number[], prix: ReadonlyMap<number, number>, remiseXof: number, acompteXof: number): Map<number, { remiseXof: number; acompteXof: number }> {
  let remise = entier(remiseXof);
  let acompte = entier(acompteXof);
  const out = new Map<number, { remiseXof: number; acompteXof: number }>();
  for (const w of semaines) {
    const p = entier(prix.get(w));
    const r = Math.min(remise, p);
    const a = Math.min(acompte, p - r);
    out.set(w, { remiseXof: r, acompteXof: a });
    remise -= r;
    acompte -= a;
  }
  return out;
}

/* ── L'ACOMPTE DU DEVIS, PORTÉ À LA SÉANCE ───────────────────────────── */

/** L'argent déjà reçu SUR le devis : son versement réglé en ligne (Le Devis en
    direct), ou posé sur la pièce. Le jour est celui du premier versement. */
export function acompteRecuSurLeDevis(d: Pick<Invoice, 'payments' | 'lienDuDevis'>): { montantXof: number; le?: string } {
  const vers = (d.payments ?? []).filter((p) => entier(p.amountXof) > 0 && p.method !== 'Avoir');
  const montantXof = vers.reduce((s, p) => s + entier(p.amountXof), 0);
  if (montantXof <= 0) return { montantXof: 0 };
  const jours = vers.map((p) => String(p.date ?? '').slice(0, 10)).filter((j) => /^\d{4}-\d{2}-\d{2}$/.test(j)).sort();
  const le = jours[0] ?? (String(d.lienDuDevis?.paiement?.le ?? '').slice(0, 10) || undefined);
  return { montantXof, ...(le ? { le } : {}) };
}

/** CE QUE LA SÉANCE PREND DE L'ACOMPTE DU DEVIS. Sans cela, l'acompte réglé sur
    sa page restait sur le devis : « Terminer la séance » faisait la facture du
    rendez-vous sans lui, et lui redemandait tout. La séance le reconnaît reçu
    (`depositConfirmed`), au jour de l'argent, et dit d'où il vient
    (`depositSurLeDevis`) pour que le registre ne le compte pas deux fois.
    `null` : rien à changer (rien de reçu, séance annulée ou faite, acompte
    reconnu au comptoir, ou déjà porté au même montant). */
export function acompteDuDevisALaSeance(
  d: Pick<Invoice, 'id' | 'payments' | 'lienDuDevis' | 'lines' | 'globalDiscountPct' | 'globalDiscountXof'>,
  rdv: Pick<RdvDuProgramme, 'devisId' | 'status' | 'depositXof' | 'depositConfirmed' | 'depositSurLeDevis' | 'semaineDuDevis'> | null | undefined,
): { depositXof: number; depositConfirmed: true; depositConfirmedAt?: string; depositSurLeDevis: string } | null {
  if (!rdv || rdv.devisId !== d.id || estUneVenueDApres(rdv)) return null;
  if (rdv.status === 'annulé' || rdv.status === 'honoré') return null;
  const recu = acompteRecuSurLeDevis(d);
  if (recu.montantXof <= 0) return null;
  /* Un acompte reconnu au comptoir, sur le rendez-vous : c'est un autre argent. */
  if (rdv.depositConfirmed && rdv.depositSurLeDevis !== d.id) return null;
  /* L37 (lot 3b) : la séance prend ce qui lui revient ; ce qui dépasse attend la venue suivante. */
  const v = venuesDuDevis(d);
  const part = partageL37(v.semaines, v.prix, v.remiseXof, recu.montantXof).get(0)?.acompteXof ?? 0;
  if (part <= 0) return null;
  if (rdv.depositConfirmed && rdv.depositSurLeDevis === d.id && entier(rdv.depositXof) === part) return null;
  return { depositXof: part, depositConfirmed: true, ...(recu.le ? { depositConfirmedAt: recu.le } : {}), depositSurLeDevis: d.id };
}

/** CE QU'UNE VENUE D'APRÈS PREND DE L'ACOMPTE (L37, lot 3b) : la part qui
    dépasse ce que la séance et les venues d'avant doivent. L'argent est déjà
    au registre (le versement du devis, ou l'acompte de la séance reconnu au
    comptoir) : la venue le reconnaît reçu, avec `depositSurLeDevis`, et le
    registre ne le recompte pas. `null` : rien à porter. */
export function acompteDuDevisALaVenue(
  d: Pick<Invoice, 'id' | 'apptId' | 'clientId' | 'number' | 'payments' | 'lienDuDevis' | 'lines' | 'globalDiscountPct' | 'globalDiscountXof'>,
  rdv: Pick<RdvDuProgramme, 'devisId' | 'status' | 'depositXof' | 'depositConfirmed' | 'depositSurLeDevis' | 'semaineDuDevis'> | null | undefined,
  rdvs: readonly RdvDuProgramme[],
): { depositXof: number; depositConfirmed: true; depositConfirmedAt?: string; depositSurLeDevis: string } | null {
  if (!rdv || rdv.devisId !== d.id || !estUneVenueDApres(rdv)) return null;
  if (rdv.status === 'annulé' || rdv.status === 'honoré') return null;
  if (rdv.depositConfirmed && rdv.depositSurLeDevis !== d.id) return null;
  const { acompteXof, acompteLe } = acompteDuProgramme(d, rdvs);
  if (acompteXof <= 0) return null;
  const v = venuesDuDevis(d);
  const w = Math.round(Number(rdv.semaineDuDevis));
  const part = partageL37(v.semaines, v.prix, v.remiseXof, acompteXof).get(w)?.acompteXof ?? 0;
  if (part <= 0) return null;
  if (rdv.depositConfirmed && entier(rdv.depositXof) === part) return null;
  return { depositXof: part, depositConfirmed: true, ...(acompteLe ? { depositConfirmedAt: acompteLe } : {}), depositSurLeDevis: d.id };
}

/** L'acompte reçu pour le programme : l'argent du devis, ou celui reconnu au
    comptoir sur la séance, jamais les deux pour le même argent. */
function acompteDuProgramme(
  d: Pick<Invoice, 'id' | 'apptId' | 'clientId' | 'number' | 'payments' | 'lienDuDevis'>, rdvs: readonly RdvDuProgramme[],
): { acompteXof: number; acompteLe?: string; seance?: RdvDuProgramme } {
  const seance = seanceDuDevis(d, rdvs);
  const surLeDevis = acompteRecuSurLeDevis(d);
  const auComptoir = seance && seance.depositConfirmed && !seance.depositSurLeDevis ? entier(seance.depositXof) : 0;
  const acompteLe = surLeDevis.le ?? (auComptoir ? String(seance?.depositConfirmedAt ?? '').slice(0, 10) || undefined : undefined);
  return { acompteXof: surLeDevis.montantXof + auComptoir, ...(acompteLe ? { acompteLe } : {}), ...(seance ? { seance } : {}) };
}

/* ── LE PROGRAMME ────────────────────────────────────────────────────── */

export type EtatDeLaVenue = 'a-poser' | 'posee' | 'faite' | 'reglee' | 'comprise';

export type VenueDuProgramme = {
  /** 0 = la séance ; sinon, semaines après la séance */
  semaine: number;
  titre: string;
  /** ce qui s'y fait, une fois chaque soin */
  soins: string[];
  /** au prix du devis */
  prixXof: number;
  /** la remise et l'acompte qui comptent sur cette venue (L37) */
  deduitXof: number;
  /** la part de l'acompte reçu qui se déduit ici (L37) */
  acompteIciXof: number;
  aPayerXof: number;
  regleXof: number;
  resteXof: number;
  jour?: string;
  heure?: string;
  /** le jour est compté depuis la séance, pas encore posé au Carnet */
  estime: boolean;
  /** la création après un défaisage : un autre jour, que le Carnet choisit ; aucune date comptée */
  autreJour?: boolean;
  rdvId?: string;
  etat: EtatDeLaVenue;
  etatDit: string;
};

export type ProgrammeDuDevis = {
  devisId: string;
  numero: string;
  venues: VenueDuProgramme[];
  /** le devis, remises faites */
  totalXof: number;
  remiseXof: number;
  /** l'acompte reçu (devis ou séance) */
  acompteXof: number;
  acompteLe?: string;
  /** demandé à la séance, pas encore reçu */
  acompteAttenduXof: number;
  /** l'acompte et ce qui est réglé aux venues */
  regleXof: number;
  resteXof: number;
  prochaine: VenueDuProgramme | null;
  fini: boolean;
};

const ajouteJours = (iso: string, n: number): string => {
  const t = Date.parse(`${iso}T12:00:00Z`);
  if (!Number.isFinite(t)) return '';
  return new Date(t + n * 86400000).toISOString().slice(0, 10);
};

const ETAT_DIT: Record<EtatDeLaVenue, string> = {
  'a-poser': 'À poser', posee: 'Au Carnet', faite: 'Faite', reglee: 'Réglée', comprise: 'Comprise',
};

/** Le programme d'un devis. `null` pour une facture, ou un devis sans soin. */
export function programmeDuDevis(d: Invoice, o: {
  rdvs: readonly RdvDuProgramme[];
  factures: readonly Invoice[];
  /** le nom d'un soin (par défaut, le libellé de la ligne) */
  nomDe?: (l: InvoiceLine) => string;
}): ProgrammeDuDevis | null {
  if (d.kind !== 'devis') return null;
  const lignes = d.lines.filter((l) => !l.evaluation);
  if (!lignes.length) return null;
  const nom = o.nomDe ?? ((l: InvoiceLine) => l.label);

  /* Les venues : la séance, puis chaque semaine du devis. */
  const soinsDe = new Map<number, string[]>();
  for (const l of lignes) {
    const w = Math.max(0, Math.round(Number(l.semaine) || 0));
    const s = soinsDe.get(w) ?? [];
    const n = nom(l).trim();
    if (n && !s.includes(n)) s.push(n);
    soinsDe.set(w, s);
  }
  const { semaines, prix, remiseXof } = venuesDuDevis(d);
  const prixDe = (w: number) => prix.get(w) ?? 0;
  /* UN AUTRE JOUR (23 décembre 2026) : la création après un défaisage porte
     `semaine` 1 pour l'ordre, mais personne n'a choisi son jour. Le programme
     ne lui en compte aucun (« À fixer ») ; une fois posée au Carnet, les venues
     d'après se comptent depuis elle, pas depuis la séance. */
  const autres = new Set<number>();
  for (const l of lignes) if (l.autreJour && (Number(l.semaine) || 0) > 0) autres.add(Math.round(Number(l.semaine)));
  const ancre = [...autres].map((w) => { const r = venueDuDevis(d, o.rdvs, w); return r?.date ? { w, jour: r.date } : null; }).find((x) => !!x) ?? null;

  const totalXof = invoiceTotal(d);

  /* L'acompte reçu : l'argent du devis, ou celui reconnu au comptoir sur la séance. */
  const { acompteXof, acompteLe, seance } = acompteDuProgramme(d, o.rdvs);
  const acompteAttenduXof = acompteXof === 0 && seance && !seance.depositConfirmed ? entier(seance.depositXof) : 0;

  /* L37 : la remise et l'acompte d'abord sur la séance, le reste à la suite. */
  const partage = partageL37(semaines, prix, remiseXof, acompteXof);

  const placeJour = d.lienDuDevis?.place?.jour;
  const placeHeure = d.lienDuDevis?.place?.heure;
  const jourSeance = seance?.date ?? placeJour;

  const venues: VenueDuProgramme[] = semaines.map((w) => {
    const prixXof = prixDe(w);
    const part = partage.get(w) ?? { remiseXof: 0, acompteXof: 0 };
    const deduitXof = part.remiseXof + part.acompteXof;
    const aPayerXof = Math.max(0, prixXof - deduitXof);
    /* La séance, ou la venue posée pour cette semaine (lot 3b). */
    const rdv = w === 0 ? seance : venueDuDevis(d, o.rdvs, w);
    const factures = rdv ? o.factures.filter((f) => f.kind === 'facture' && f.apptId === rdv.id) : [];
    /* L'acompte monté sur la facture est déjà compté plus haut. */
    const verse = factures.reduce((s, f) => s + invoiceReglements(f).filter((p) => p.method !== 'Acompte').reduce((x, p) => x + entier(p.amountXof), 0), 0);
    const regleXof = Math.min(aPayerXof, verse);
    const resteXof = factures.length ? Math.min(aPayerXof - regleXof, factures.reduce((s, f) => s + invoiceResteXof(f), 0)) : aPayerXof - regleXof;
    const fait = rdv?.status === 'honoré';
    const etat: EtatDeLaVenue = prixXof === 0 ? 'comprise'
      : fait ? (resteXof === 0 ? 'reglee' : 'faite')
        : rdv ? 'posee' : 'a-poser';
    const etatDit = etat === 'faite' ? 'Faite, reste à régler'
      : (etat === 'posee' || etat === 'a-poser') && aPayerXof === 0 ? `${ETAT_DIT[etat]} · déjà réglée`
        : ETAT_DIT[etat];
    /* Le jour : celui de son rendez-vous ; sinon la place (la séance), ou la séance plus N semaines ;
       jamais pour « un autre jour », et depuis la création posée pour ce qui la suit. */
    const autre = w > 0 && autres.has(w);
    const jour = rdv?.date ?? (w === 0 ? jourSeance
      : autre ? undefined
        : ancre && w > ancre.w ? ajouteJours(ancre.jour, 7 * (w - ancre.w))
          : jourSeance ? ajouteJours(jourSeance, 7 * w) : undefined);
    const heure = rdv ? rdv.time : w === 0 ? placeHeure : undefined;
    return {
      semaine: w,
      titre: w === 0 ? 'La séance' : autre ? 'Un autre jour' : `Semaine ${w}`,
      ...(autre ? { autreJour: true } : {}),
      soins: soinsDe.get(w) ?? [],
      prixXof, deduitXof, acompteIciXof: part.acompteXof, aPayerXof, regleXof, resteXof,
      ...(jour ? { jour } : {}),
      ...(heure ? { heure } : {}),
      estime: rdv ? false : w > 0 || !placeJour,
      ...(rdv ? { rdvId: rdv.id } : {}),
      etat, etatDit,
    };
  });

  const regleXof = Math.min(totalXof, acompteXof) + venues.reduce((s, v) => s + v.regleXof, 0);
  const resteXof = venues.reduce((s, v) => s + v.resteXof, 0);
  const prochaine = venues.find((v) => v.etat === 'a-poser' || v.etat === 'posee' || (v.etat === 'faite' && v.resteXof > 0)) ?? null;
  return {
    devisId: d.id, numero: d.number, venues, totalXof, remiseXof, acompteXof,
    ...(acompteLe ? { acompteLe } : {}),
    acompteAttenduXof, regleXof, resteXof, prochaine, fini: !prochaine,
  };
}

/** Un devis dont le programme se montre : elle a dit oui (accepté, confirmé
    par sa séance, ou réglé), ou sa séance est au Carnet. */
export function programmeAMontrer(d: Pick<Invoice, 'kind' | 'status'>, aUneSeance: boolean): boolean {
  if (d.kind !== 'devis') return false;
  return d.status === 'acceptée' || d.status === 'confirmé' || d.status === 'payée' || aUneSeance;
}

/** CE QU'ELLE LIT (Ma Couronne) : ses règles du 17 novembre, jamais
    « extensions » ni « faux cheveux » (« cheveux naturels »), jamais « salon »
    (« la Maison »). Le Catalogue garde ses noms ; seul l'écran de la cliente change. */
export function motsPourElle(nom: string): string {
  return String(nom ?? '')
    .replace(/\bextensions?\s+naturelles?\b/gi, 'cheveux naturels')
    .replace(/\bfaux\s+cheveux\b/gi, 'cheveux naturels')
    .replace(/\bextensions?\b/gi, 'cheveux naturels')
    .replace(/\bau\s+salon\b/gi, 'à la Maison')
    .replace(/\bsalon\b/gi, 'Maison')
    .replace(/^cheveux naturels/, 'Cheveux naturels')
    .replace(/\s+/g, ' ').trim();
}

/** Le jour d'une venue, dit court : « 22 déc. », ou « vers le 19 janv. » quand
    il est compté depuis la séance. Sans jour : « à fixer ». */
export function jourDeLaVenueDit(v: Pick<VenueDuProgramme, 'jour' | 'heure' | 'estime'>): string {
  const j = jourSansAnnee(v.jour);
  if (!j) return 'À fixer';
  if (v.estime) return `Vers le ${j}`;
  const h = /^(\d{1,2}):(\d{2})/.exec(String(v.heure ?? ''));
  if (!h) return j;
  return `${j} · ${Number(h[1])} h${h[2] === '00' ? '' : ` ${h[2]}`}`;
}
