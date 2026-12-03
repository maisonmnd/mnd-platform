/* ══ LA FACTURATION — 3 décembre 2026 ═══════════════════════════════════════
   « Construis » (Yéman), treize oui sur la maquette K2Joa1e51Pjj1Mvdwt6niC :
   « Factures & devis » devient « Facturation », un espace qui ouvre sur ce
   qui attend. Ici, les règles pures de cet espace ; les règles d'argent
   (total, versements, reste) restent celles de `finance-pur`, lues telles
   quelles, et l'état d'une pièce celui de `factures-de-la-maison-pur`.

   · L'ÉCHÉANCE (F03) : quatorze jours après l'émission, sauf si la pièce en
     porte une. Passée, la facture est « échue ».
   · LES TROIS CHIFFRES D'UNE PÉRIODE (F02) : facturé à la date d'émission,
     encaissé au jour de chaque versement, reste dû à la fin de la période
     (les pièces émises avant sa fin, les versements jusqu'à sa fin), et ce
     qui était déjà en retard à cette fin.
   · « À TRAITER » (F01) : les paiements à vérifier, les factures échues, les
     devis à préparer ou à finir, les relances dues, les séances à planifier,
     classés par échéance. Chaque ligne a une clé stable (Aujourd'hui s'en
     sert comme clé de prise).
   · LES PAIEMENTS SIGNALÉS (F05) : confirmés, ils deviennent un versement au
     jour où l'argent est entré ; refusés, ils gardent leur motif.
   · ENCAISSER UNE PARTIE (F11) : un versement du montant reçu, jamais plus
     que le reste ; la pièce passe « payée » seulement quand elle est soldée.

   Pur : `scripts/verifie-la-facturation.mjs` le prouve (et `--prouve`). */
import type { Invoice, InvoicePayment, PaymentMethod, VersementSignale } from './finance';
import { invoiceReglements, invoiceRegleXof, invoiceResteXof, invoiceTotal } from './finance-pur';
import { jourDecale } from './factures-de-la-maison-pur';

/* ── L'ÉCHÉANCE ──────────────────────────────────────────────────────────── */

/** Quatorze jours après l'émission, le défaut d'une facture sans échéance posée. */
export const JOURS_AVANT_L_ECHEANCE = 14;

/** Le jour avant lequel la facture se règle : le sien, sinon quatorze jours après son émission. */
export function echeanceDeLaFacture(f: Pick<Invoice, 'date' | 'echeance'>): string {
  const posee = (f.echeance ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(posee) ? posee : jourDecale(f.date.slice(0, 10), JOURS_AVANT_L_ECHEANCE);
}

/** Échue : un reste, et son échéance passée (le jour même est encore à temps). */
export function estEchue(f: Invoice, aujourdhui: string): boolean {
  return f.kind === 'facture' && f.status !== 'brouillon' && invoiceResteXof(f) > 0 && echeanceDeLaFacture(f) < aujourdhui;
}

/** Les jours entre deux dates ISO (b − a), sans fuseau. */
export function joursEntre(a: string, b: string): number {
  const [a1, a2, a3] = a.slice(0, 10).split('-').map(Number);
  const [b1, b2, b3] = b.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(b1, b2 - 1, b3) - Date.UTC(a1, a2 - 1, a3)) / 86_400_000);
}

/** L'échéance en mots : « en retard de 9 j », « en retard d'un jour »,
    « aujourd'hui », « demain », « le 9 déc. » (par `jourDit`). */
export function echeanceDite(echeance: string, aujourdhui: string, jourDit: (iso: string) => string): { mot: string; retard: boolean } {
  const d = joursEntre(aujourdhui, echeance);
  if (d < -1) return { mot: `en retard de ${-d} j`, retard: true };
  if (d === -1) return { mot: 'en retard d’un jour', retard: true };
  if (d === 0) return { mot: 'aujourd’hui', retard: false };
  if (d === 1) return { mot: 'demain', retard: false };
  return { mot: `le ${jourDit(echeance)}`, retard: false };
}

/* ── LES PAIEMENTS SIGNALÉS ──────────────────────────────────────────────── */

/** Les signalés qui attendent : ni confirmés ni refusés. */
export const signalesEnAttente = (f: Pick<Invoice, 'signales'>): VersementSignale[] =>
  (f.signales ?? []).filter((s) => !s.confirme && !s.refuse && s.amountXof > 0);

export const signaleXof = (f: Pick<Invoice, 'signales'>): number =>
  signalesEnAttente(f).reduce((s, x) => s + x.amountXof, 0);

/** Un signalé de plus sur la pièce. Le montant ne dépasse jamais le reste. */
export function signaleUnPaiement(
  f: Invoice,
  s: { id: string; date: string; amountXof: number; method: PaymentMethod; reference?: string; signaleLe: string; signalePar?: string },
): Pick<Invoice, 'signales'> | null {
  const montant = Math.round(Number(s.amountXof) || 0);
  if (!(montant > 0)) return null;
  const reste = invoiceResteXof(f);
  const signale: VersementSignale = {
    id: s.id, date: s.date.slice(0, 10), amountXof: Math.min(montant, Math.max(reste, 0)), method: s.method,
    ...(s.reference?.trim() ? { reference: s.reference.trim() } : {}),
    signaleLe: s.signaleLe, ...(s.signalePar ? { signalePar: s.signalePar } : {}),
  };
  return { signales: [...(f.signales ?? []), signale] };
}

/** CONFIRMER UN SIGNALÉ : le versement s'écrit au journal, AU JOUR OÙ L'ARGENT
    EST ENTRÉ (celui du signalé), avec son moyen, sa caisse et sa référence en
    note ; le signalé garde la trace de sa confirmation. La pièce passe
    « payée » seulement si elle est soldée. Rien ne s'écrit si le signalé
    n'attend plus, ou si la pièce n'a plus de reste. */
export function confirmeLeSignale(
  f: Invoice,
  signaleId: string,
  o: { versementId: string; le: string; par?: string; caisse?: string; time?: string },
): Pick<Invoice, 'signales' | 'payments' | 'status' | 'payment'> | null {
  const s = signalesEnAttente(f).find((x) => x.id === signaleId);
  if (!s) return null;
  const reste = invoiceResteXof(f);
  if (!(reste > 0)) return null;
  const montant = Math.min(s.amountXof, reste);
  const versement: InvoicePayment = {
    id: o.versementId, date: s.date, amountXof: montant, method: s.method,
    ...(o.caisse ? { cashbox: o.caisse } : {}),
    ...(o.time ? { time: o.time } : {}),
    ...(o.par ? { encaissePar: o.par } : {}),
    ...(s.reference ? { note: `Référence ${s.reference}` } : {}),
  };
  const payments = [...invoiceReglements(f), versement];
  const soldee = invoiceRegleXof({ ...f, payments }) >= invoiceTotal(f);
  return {
    signales: (f.signales ?? []).map((x) => (x.id === signaleId ? { ...x, confirme: { le: o.le, versementId: o.versementId, ...(o.par ? { par: o.par } : {}) } } : x)),
    payments,
    status: soldee ? 'payée' : f.status === 'brouillon' ? 'envoyée' : f.status,
    payment: f.payment ?? versement.method,
  };
}

/** REFUSER UN SIGNALÉ (« rien reçu ») : il reste sur la pièce, marqué, avec
    le motif s'il est dit. Le reste dû ne bouge pas. */
export function refuseLeSignale(f: Invoice, signaleId: string, o: { le: string; par?: string; raison?: string }): Pick<Invoice, 'signales'> | null {
  if (!signalesEnAttente(f).some((x) => x.id === signaleId)) return null;
  return {
    signales: (f.signales ?? []).map((x) => (x.id === signaleId
      ? { ...x, refuse: { le: o.le, ...(o.par ? { par: o.par } : {}), ...(o.raison?.trim() ? { raison: o.raison.trim() } : {}) } }
      : x)),
  };
}

/* ── ENCAISSER UNE PARTIE (F11) ──────────────────────────────────────────── */

/** Le versement d'une PARTIE du reste (ou de tout) : le montant reçu, borné au
    reste, jamais zéro. La pièce ne passe « payée » que soldée. C'est le
    pendant de `soldeDeLaPiece` (encaissement-pur) pour un montant libre ; le
    moyen, la caisse et la trace s'écrivent comme là-bas. */
export function encaisseUnePartie(
  f: Invoice,
  v: { id: string; jour: string; amountXof: number; moyen: PaymentMethod; caisse?: string; time?: string; encaissePar?: string;
    trace?: InvoicePayment['trace']; fx?: InvoicePayment['fx']; note?: string },
): Pick<Invoice, 'status' | 'payment' | 'payments'> | null {
  const reste = invoiceResteXof(f);
  const montant = Math.min(Math.round(Number(v.amountXof) || 0), reste);
  if (!(montant > 0)) return null;
  const payments: InvoicePayment[] = [...invoiceReglements(f), {
    id: v.id, date: v.jour.slice(0, 10), amountXof: montant, method: v.moyen,
    ...(v.caisse ? { cashbox: v.caisse } : {}),
    ...(v.time ? { time: v.time } : {}),
    ...(v.encaissePar ? { encaissePar: v.encaissePar } : {}),
    ...(v.trace ? { trace: v.trace } : {}),
    ...(v.fx ? { fx: v.fx } : {}),
    ...(v.note?.trim() ? { note: v.note.trim() } : {}),
  }];
  const soldee = montant >= reste;
  return { status: soldee ? 'payée' : f.status === 'brouillon' ? 'envoyée' : f.status, payment: f.payment ?? v.moyen, payments };
}

/* ── LA PÉRIODE ET SES TROIS CHIFFRES (F02) ──────────────────────────────── */

export type Periode = { cle: string; nom: string; de: string; a: string };

const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dernierJourDuMois = (an: number, mois: number): string => new Date(Date.UTC(an, mois, 0)).toISOString().slice(0, 10);
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** LES PÉRIODES OFFERTES : ce mois, le mois d'avant, depuis trois mois, l'année. */
export function periodesOffertes(aujourdhui: string): Periode[] {
  const [an, mois] = aujourdhui.slice(0, 10).split('-').map(Number);
  const ceMois = `${an}-${String(mois).padStart(2, '0')}`;
  const avant = new Date(Date.UTC(an, mois - 2, 1));
  const anAvant = avant.getUTCFullYear(); const moisAvant = avant.getUTCMonth() + 1;
  const troisMois = new Date(Date.UTC(an, mois - 3, 1));
  return [
    { cle: ceMois, nom: `${capital(MOIS_LONGS[mois - 1])} ${an}`, de: `${ceMois}-01`, a: dernierJourDuMois(an, mois) },
    { cle: `${anAvant}-${String(moisAvant).padStart(2, '0')}`, nom: `${capital(MOIS_LONGS[moisAvant - 1])} ${anAvant}`, de: `${anAvant}-${String(moisAvant).padStart(2, '0')}-01`, a: dernierJourDuMois(anAvant, moisAvant) },
    { cle: 'trois-mois', nom: `Depuis ${MOIS_LONGS[troisMois.getUTCMonth()]}`, de: troisMois.toISOString().slice(0, 10), a: dernierJourDuMois(an, mois) },
    { cle: `annee-${an}`, nom: `L’année ${an}`, de: `${an}-01-01`, a: `${an}-12-31` },
  ];
}

/** Une période par sa clé : un mois « AAAA-MM », une des périodes offertes, sinon ce mois. */
export function periodeDeLaCle(cle: string | null | undefined, aujourdhui: string): Periode {
  const offertes = periodesOffertes(aujourdhui);
  const trouvee = offertes.find((p) => p.cle === cle);
  if (trouvee) return trouvee;
  const m = /^(\d{4})-(\d{2})$/.exec(cle ?? '');
  if (m) {
    const an = Number(m[1]); const mois = Number(m[2]);
    if (mois >= 1 && mois <= 12) return { cle: `${m[1]}-${m[2]}`, nom: `${capital(MOIS_LONGS[mois - 1])} ${an}`, de: `${m[1]}-${m[2]}-01`, a: dernierJourDuMois(an, mois) };
  }
  return offertes[0];
}

export const dansLaPeriode = (jour: string | undefined, p: Pick<Periode, 'de' | 'a'>): boolean => {
  const j = (jour ?? '').slice(0, 10);
  return !!j && j >= p.de && j <= p.a;
};

export type ChiffresDeLaPeriode = {
  /** Facturé : les factures émises (hors brouillons) dont la date est dans la période. */
  factureXof: number;
  pieces: number;
  /** Encaissé : les versements dont le jour est dans la période, chacun au sien. */
  encaisseXof: number;
  versements: number;
  /** Reste dû à la FIN de la période : les pièces émises avant sa fin, leurs versements jusqu'à sa fin. */
  resteXof: number;
  ouvertes: number;
  /** Ce qui, à cette fin, était déjà échu. */
  retardXof: number;
};

/** Le reste d'une facture tel qu'il était un jour donné : ses versements jusqu'à ce jour. */
export function resteAuJour(f: Invoice, jour: string): number {
  const regle = invoiceReglements(f).filter((p) => p.amountXof > 0 && (p.date ?? '').slice(0, 10) <= jour).reduce((s, p) => s + p.amountXof, 0);
  return Math.max(0, invoiceTotal(f) - regle);
}

export function chiffresDeLaPeriode(factures: readonly Invoice[], p: Periode, aujourdhui: string): ChiffresDeLaPeriode {
  let factureXof = 0; let pieces = 0; let encaisseXof = 0; let versements = 0; let resteXof = 0; let ouvertes = 0; let retardXof = 0;
  /* Le retard se juge au jour le plus proche : la fin de la période, ou aujourd'hui si elle court encore. */
  const fin = p.a < aujourdhui ? p.a : aujourdhui;
  for (const f of factures) {
    if (f.kind !== 'facture') continue;
    const emise = f.status !== 'brouillon' && invoiceTotal(f) > 0;
    if (emise && dansLaPeriode(f.date, p)) { factureXof += invoiceTotal(f); pieces += 1; }
    for (const v of invoiceReglements(f)) {
      if (!(v.amountXof > 0) || !dansLaPeriode(v.date, p)) continue;
      encaisseXof += v.amountXof; versements += 1;
    }
    if (emise && f.date.slice(0, 10) <= p.a) {
      const reste = resteAuJour(f, p.a);
      if (reste > 0) {
        resteXof += reste; ouvertes += 1;
        if (echeanceDeLaFacture(f) < fin) retardXof += reste;
      }
    }
  }
  return { factureXof, pieces, encaisseXof, versements, resteXof, ouvertes, retardXof };
}

/* ── LES VERSEMENTS D'UNE PÉRIODE (F04, l'onglet Paiements) ──────────────── */

export type VersementLu = {
  cle: string;
  pieceId: string;
  numero: string;
  clientId: string;
  date: string;
  amountXof: number;
  method: string;
  reference?: string;
  caisse?: string;
  etat: 'confirme' | 'a-verifier' | 'refuse';
  par?: string;
};

/** Tous les versements d'une période, un par ligne : les confirmés au jour de
    l'argent, les signalés qui attendent (toujours montrés, ils sont à
    traiter), les refusés de la période. Les signalés d'abord, puis du plus
    récent au plus ancien. */
export function versementsDeLaPeriode(factures: readonly Invoice[], p: Periode): VersementLu[] {
  const out: VersementLu[] = [];
  for (const f of factures) {
    if (f.kind !== 'facture') continue;
    for (const v of invoiceReglements(f)) {
      if (!(v.amountXof > 0) || !dansLaPeriode(v.date, p)) continue;
      const ref = /^Référence (.+)$/.exec(v.note ?? '')?.[1] ?? v.trace?.momo?.ref;
      out.push({ cle: `v:${f.id}:${v.id}`, pieceId: f.id, numero: f.number, clientId: f.clientId, date: v.date, amountXof: v.amountXof, method: v.method, ...(ref ? { reference: ref } : {}), ...(v.cashbox ? { caisse: v.cashbox } : {}), etat: 'confirme', ...(v.encaissePar ? { par: v.encaissePar } : {}) });
    }
    for (const s of f.signales ?? []) {
      if (s.confirme) continue;
      if (s.refuse && !dansLaPeriode(s.date, p)) continue;
      out.push({ cle: `s:${f.id}:${s.id}`, pieceId: f.id, numero: f.number, clientId: f.clientId, date: s.date, amountXof: s.amountXof, method: s.method, ...(s.reference ? { reference: s.reference } : {}), etat: s.refuse ? 'refuse' : 'a-verifier', ...(s.signalePar ? { par: s.signalePar } : {}) });
    }
  }
  const rang = (e: VersementLu['etat']) => (e === 'a-verifier' ? 0 : 1);
  return out.sort((x, y) => rang(x.etat) - rang(y.etat) || y.date.localeCompare(x.date) || x.cle.localeCompare(y.cle));
}

/* ── À TRAITER (F01) ─────────────────────────────────────────────────────── */

export type SorteATraiter = 'verifier' | 'echue' | 'preparer' | 'finir' | 'relancer' | 'planifier';

export type LigneATraiter = {
  /** Stable : la clé de prise d'Aujourd'hui. */
  cle: string;
  sorte: SorteATraiter;
  piece: Invoice;
  /** Le verbe du bouton. */
  verbe: string;
  /** Ce qui attend, en mots. */
  quoi: string;
  /** Le jour avant lequel il faut l'avoir fait. */
  echeance: string;
  /** Un signalé, pour « vérifier ». */
  signale?: VersementSignale;
};

/** Les délais d'« À traiter » : deux jours pour un devis après sa visio ou sa
    création, deux jours pour poser la séance d'un devis accepté. */
export const JOURS_POUR_LE_DEVIS = 2;

export type JugesDesDevis = {
  /** La relance est due (devis-lisible-pur, `relanceDuDevisDue`) : depuis quand. */
  relanceDue: (d: Invoice) => { depuis: string } | null;
  /** La séance reste à poser (devis-lisible-pur, `seanceAPlanifier`). */
  seanceAPoser: (d: Invoice) => boolean;
  /** Le jour de la visio tenue de ce devis, s'il y en a une. */
  jourDeLaVisio?: (d: Invoice) => string | undefined;
};

export function aTraiter(
  pieces: readonly Invoice[], aujourdhui: string, juges: JugesDesDevis,
  argent: (xof: number) => string, jourDit: (iso: string) => string,
): LigneATraiter[] {
  const out: LigneATraiter[] = [];
  for (const f of pieces) {
    if (f.kind === 'facture') {
      if (f.status === 'brouillon') continue;
      for (const s of signalesEnAttente(f)) {
        out.push({
          cle: `verifier:${f.id}:${s.id}`, sorte: 'verifier', piece: f, signale: s, verbe: 'Vérifier le versement',
          quoi: `Paiement à vérifier · ${argent(s.amountXof)} par ${s.method}${s.reference ? `, réf. ${s.reference}` : ', sans référence'} · ${f.number}`,
          echeance: aujourdhui,
        });
      }
      /* Une facture échue dont un paiement attend d'être vérifié ne fait
         qu'une ligne : vérifier le versement est le geste qui la règle. */
      if (estEchue(f, aujourdhui) && signalesEnAttente(f).length === 0) {
        out.push({
          cle: `echue:${f.id}`, sorte: 'echue', piece: f, verbe: 'Ouvrir la facture',
          quoi: `Facture échue · ${f.number} du ${jourDit(f.date)} · reste ${argent(invoiceResteXof(f))}`,
          echeance: echeanceDeLaFacture(f),
        });
      }
      continue;
    }
    /* Un devis. */
    const visio = juges.jourDeLaVisio?.(f);
    if (f.status === 'brouillon' || f.status === 'estimé') {
      const depuis = visio ?? (f.creeeLe ?? f.date).slice(0, 10);
      out.push({
        cle: `preparer:${f.id}`, sorte: visio ? 'preparer' : 'finir', piece: f, verbe: visio ? 'Préparer le devis' : 'Finir le devis',
        quoi: visio ? `Devis à préparer · visio du ${jourDit(visio)} · ${f.number}` : `Devis à finir · ${f.number}`,
        echeance: jourDecale(depuis, JOURS_POUR_LE_DEVIS),
      });
      continue;
    }
    const due = juges.relanceDue(f);
    if (due) {
      out.push({
        cle: `relancer:${f.id}`, sorte: 'relancer', piece: f, verbe: 'Relancer',
        quoi: `Relance due · ${f.number} envoyé le ${jourDit(due.depuis)}, sans réponse`,
        echeance: jourDecale(due.depuis.slice(0, 10), 3),
      });
      continue;
    }
    if ((f.status === 'acceptée' || f.status === 'confirmé') && juges.seanceAPoser(f)) {
      const depuis = (f.auFauteuil?.le ?? f.envoye?.le ?? f.date).slice(0, 10);
      out.push({
        cle: `planifier:${f.id}`, sorte: 'planifier', piece: f, verbe: 'Planifier la séance',
        quoi: `Devis accepté · ${f.number} · la séance reste à poser`,
        echeance: jourDecale(depuis, JOURS_POUR_LE_DEVIS),
      });
    }
  }
  /* À échéance égale, l'argent d'abord (un versement à vérifier, une facture
     échue), puis ce que la cliente attend (relance, séance), puis le devis. */
  const RANG: Record<SorteATraiter, number> = { verifier: 0, echue: 1, relancer: 2, planifier: 3, preparer: 4, finir: 5 };
  return out.sort((x, y) => x.echeance.localeCompare(y.echeance) || RANG[x.sorte] - RANG[y.sorte] || x.cle.localeCompare(y.cle));
}

/** Les trois groupes d'« À traiter » : en retard, aujourd'hui, ensuite. */
export function groupesATraiter(lignes: readonly LigneATraiter[], aujourdhui: string): { retard: LigneATraiter[]; jour: LigneATraiter[]; ensuite: LigneATraiter[] } {
  return {
    retard: lignes.filter((l) => l.echeance < aujourdhui),
    jour: lignes.filter((l) => l.echeance === aujourdhui),
    ensuite: lignes.filter((l) => l.echeance > aujourdhui),
  };
}

/* ── LE PROJET DU DEVIS (F07, F10) ───────────────────────────────────────── */

/** Les trois phrases du projet, celles qui sont écrites. */
export function projetDit(d: Pick<Invoice, 'projet'>): { titre: string; texte: string }[] {
  const p = d.projet ?? {};
  return [
    { titre: 'La zone concernée', texte: (p.zone ?? '').trim() },
    { titre: 'Le travail prévu', texte: (p.travail ?? '').trim() },
    { titre: 'Le résultat recherché', texte: (p.resultat ?? '').trim() },
  ].filter((x) => x.texte !== '');
}

/* ── L'HISTORIQUE D'UNE PIÈCE (F12) ──────────────────────────────────────── */

export type EvenementDeLaPiece = { le: string; texte: string };

/** Ce qui est arrivé à la pièce, lu sur ses marques : écrite, envoyée,
    relancée, refusée, partie sur WhatsApp, chaque versement, chaque paiement
    signalé (puis confirmé ou refusé), chaque prestation remplacée, la pause
    des relances. Du plus ancien au plus récent. */
export function historiqueDeLaPiece(f: Invoice, argent: (xof: number) => string): EvenementDeLaPiece[] {
  const out: EvenementDeLaPiece[] = [];
  const pose = (le: string | undefined, texte: string) => { if (le) out.push({ le, texte }); };
  pose(f.creeeLe ?? f.date, f.kind === 'devis' ? 'Devis écrit.' : f.apptId ? 'Facture écrite à la fin du rituel.' : 'Facture écrite.');
  if (f.auFauteuil) pose(f.auFauteuil.le, `Devis composé au fauteuil${f.auFauteuil.par ? ` par ${f.auFauteuil.par}` : ''}.`);
  if (f.envoye) pose(f.envoye.le, `Devis envoyé${f.envoye.par ? ` par ${f.envoye.par}` : ''}, à ${argent(f.envoye.totalXof)}.`);
  if (f.relanceDuDevis) pose(f.relanceDuDevis.le, `Relancée${f.relanceDuDevis.par ? ` par ${f.relanceDuDevis.par}` : ''}.`);
  if (f.refus) pose(f.refus.le, `Refusé${f.refus.raison ? ` : « ${f.refus.raison} »` : ''}.`);
  if (f.whatsapp) pose(f.whatsapp.partieLe, `Partie sur son WhatsApp${f.whatsapp.dAilleurs ? ', depuis un autre poste' : f.whatsapp.parQui ? ` par ${f.whatsapp.parQui}` : ''}.`);
  for (const v of invoiceReglements(f)) {
    if (!(v.amountXof > 0)) continue;
    pose(v.date, `${argent(v.amountXof)} par ${v.method}${v.cashbox ? ` · ${v.cashbox}` : ''}${v.encaissePar ? `, encaissé par ${v.encaissePar}` : ''}.`);
  }
  for (const s of f.signales ?? []) {
    pose(s.signaleLe, `${argent(s.amountXof)} par ${s.method} signalé${s.signalePar ? ` par ${s.signalePar}` : ''}${s.reference ? `, référence ${s.reference}` : ', sans référence'} : à vérifier.`);
    if (s.confirme) pose(s.confirme.le, `Paiement signalé de ${argent(s.amountXof)} confirmé${s.confirme.par ? ` par ${s.confirme.par}` : ''}, compté au jour de l’argent.`);
    if (s.refuse) pose(s.refuse.le, `Paiement signalé de ${argent(s.amountXof)} refusé${s.refuse.raison ? ` : « ${s.refuse.raison} »` : ''}.`);
  }
  for (const r of f.remplacements ?? []) pose(r.le, `Prestation remplacée : ${r.de} → ${r.vers}.`);
  if (f.relancesPause) pose(f.relancesPause.le, `Relances en pause${f.relancesPause.par ? ` par ${f.relancesPause.par}` : ''}.`);
  return out.sort((a, b) => a.le.localeCompare(b.le));
}

/* ── LE RÉCAPITULATIF DE LA FACTURE (F10) ────────────────────────────────── */

export type LigneDuRecap = { label: string; xof: number; sorte: 'total' | 'versement' | 'signale' | 'reste' | 'soldee' };

/** « Total facturé · Acompte confirmé par MTN MoMo · Reste à régler » : un
    seul versement avant le total se dit « Acompte », les autres « Versement ». */
export function recapDeLaFacture(f: Invoice, jourDit: (iso: string) => string): LigneDuRecap[] {
  const total = invoiceTotal(f);
  const vers = invoiceReglements(f).filter((p) => p.amountXof > 0);
  const out: LigneDuRecap[] = [{ label: 'Total facturé', xof: total, sorte: 'total' }];
  vers.forEach((v, i) => {
    const acompte = vers.length > 1 ? i === 0 && v.amountXof < total : v.amountXof < total;
    out.push({ label: `${acompte ? 'Acompte' : 'Versement'} confirmé par ${v.method} · le ${jourDit(v.date)}`, xof: v.amountXof, sorte: 'versement' });
  });
  for (const s of signalesEnAttente(f)) out.push({ label: `Signalé par ${s.method}, à vérifier`, xof: s.amountXof, sorte: 'signale' });
  const reste = invoiceResteXof(f);
  out.push(reste > 0 ? { label: 'Reste à régler', xof: reste, sorte: 'reste' } : { label: 'Soldée', xof: 0, sorte: 'soldee' });
  return out;
}
