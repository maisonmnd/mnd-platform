/* ══ LE TICKET DE LA CAISSE ET LE SOLDE D'UNE PIÈCE — 10 octobre 2026 ══
   Revue de code de la Maison. Quatre fautes d'argent vivaient dans des
   calculs écrits à même les écrans (Caisse, Factures), là où aucun banc ne
   pouvait les rejouer. Elles se calculent désormais ici, sans magasin ni
   React, et `scripts/verifie-revue-vente-bis` les éprouve une à une.

   1. LE CODE QUI GAGNE REMPLACE LA REMISE DÉJÀ POSÉE, il ne s'y ajoute pas.
      L'écran disait « on garde le code, la remise déjà posée est écartée »,
      et le net retranchait pourtant les deux : 80 000 F, −10 %, un code à
      12 000 F, et la cliente payait 60 000 F au lieu de 68 000 F.
   2. LE RITUEL REPRIS AU TICKET Y APPORTE SA REMISE ET SON ACOMPTE. Les
      lignes se posent à leur part du brut (`partsDuRituelXof`) ; la remise du
      rendez-vous (pourcentage, francs, forfait) et l'argent déjà reçu
      (acompte vérifié, versements) restaient au Carnet : la cliente payait le
      brut, et l'acompte une seconde fois.
   3. CHAQUE NATURE D'ARGENT A SON VERSEMENT. Sans versements écrits, la
      pièce en fabriquait un seul, du total entier, au moyen du comptant :
      la part avoir passait pour des billets au tiroir et à la clôture.
   4. « MARQUER PAYÉE » ÉCRIT LE VERSEMENT DU JOUR. Le simple statut rangeait
      l'argent au jour de la facture, sans caisse, et taisait le reste d'une
      pièce déjà réglée en partie. */

import { prixApresRemisePct, remiseEnFrancsArrondie } from '../../../../shared/arrondi-des-remises-pur';
import { laMeilleureEnFrancs, type CumulEnFrancs } from '../../../../shared/promos';
import {
  invoiceReglements, invoiceRegleXof, invoiceResteXof, invoiceSoldee, ligneNetXof,
  type Invoice, type InvoiceLine, type InvoicePayment, type PaymentMethod,
} from '../../../../shared/finance';
import type { Appointment } from '../../../../shared/agenda';
import type { TraceDuMoyen } from '../../../../shared/trace-du-moyen-pur';
import { estLigneDeFraisDeCarte, estVersementDeFraisDeCarte } from '../../../../shared/frais-de-carte-pur';
import { acompteDejaSurLaPiece, estLAcompteVrai } from './caisse/lignes-du-rituel-pur';

const f = (x: number): number => Math.max(0, Math.round(Number.isFinite(x) ? x : 0));

export type EntreeDuTicket = {
  /** Les lignes du ticket, remises de ligne comprises. */
  sousTotalXof: number;
  /** Les seules lignes de PRESTATION, remises de ligne comprises. */
  prestationsXof: number;
  /** La remise globale posée à la main : le pourcentage, puis les francs. */
  remisePct: number;
  remiseXof: number;
  /** La remise que le rendez-vous soldé porte déjà (son brut moins son net). */
  remiseDuRendezVousXof: number;
  /** Ce que le rendez-vous a déjà reçu : acompte vérifié et versements. */
  dejaRecuXof: number;
  /** Ce que le code tapé retirerait, et son nom. */
  promoBrutXof: number;
  nomDuCode: string;
  /** LA PART QUI NE PREND AUCUNE REMISE (4 novembre 2026) : les lignes d'un
      geste `sansRemise` (le Rituel Sówà™, `gesteSansRemise`). La remise sur
      tout, en pour cent comme en francs, ne la touche jamais. Absente : zéro,
      le ticket d'hier. */
  sansRemiseXof?: number;
};

export type Ticket = {
  cumul: CumulEnFrancs;
  /** Les remises qui s'appliquent VRAIMENT (zéro quand le code les écarte). */
  remisePct: number;
  remiseXof: number;
  remiseDuRendezVousXof: number;
  promoXof: number;
  /** Le net de la pièce : ce que vaut le ticket. */
  netXof: number;
  /** Ce que valent les prestations du ticket, toutes remises déduites. */
  partNetteXof: number;
  /** L'argent déjà reçu par le rendez-vous, imputé à ce ticket. */
  acompteXof: number;
  /** Ce qui reste à régler au comptoir (comptant et avoir). */
  aPayerXof: number;
  /** Ce que l'arrondi au millier a repris à la remise du code qui gagne. */
  arrondiXof: number;
  /** Le code retirait quelque chose, mais l'arrondi au millier a tout repris. */
  codeMangeParLArrondi: boolean;
  /** La part du ticket qui ne prend aucune remise (le Rituel Sówà™). */
  sansRemiseXof: number;
};

/* ══ LE RITUEL SÓWÀ™ NE PREND AUCUNE REMISE, MÊME POSÉE À LA MAIN ══════════
   4 novembre 2026, au sélecteur (Yéman) : la remise sur tout, en pour cent ou
   en francs, ne porte jamais sur une ligne `sansRemise`, et la remise de
   ligne ne s'ouvre pas sur elle. `leTicket` la tient hors de la remise sur
   tout (`sansRemiseXof`) ; la ligne, elle, garde son prix ici. */
export const remiseDeLaLigneTenue = (disc: number, sansRemise: boolean): number => (sansRemise ? 0 : disc);

/** L'ARRONDI DU CODE — 23 octobre 2026. « Quand les codes promos sont mis,
    calculés et arrondis au franc suivant. Pas de monnaie » (Yéman) ; au
    sélecteur : au 1 000 F supérieur. 84 000 F avec ROSE15 à 8 250 F ne fait
    plus 75 750 F mais 76 000 F. */
export const PALIER_DU_CODE_XOF = 1000;

/** LE TICKET, AU FRANC PRÈS. Même ordre que `invoiceTotal` : le pourcentage,
    puis les francs. La remise du rendez-vous compte comme « déjà posée » face
    au code : deux remises qui s'empilent se défendent mal (shared/promos). */
export function leTicket(e: EntreeDuTicket): Ticket {
  const sous = Math.max(0, e.sousTotalXof);
  const prest = Math.min(sous, Math.max(0, e.prestationsXof));
  /* LE RITUEL SÓWÀ™ (4 novembre 2026) : sa part sort de la remise sur tout.
     C'est une prestation, elle ne dépasse donc jamais les prestations. */
  const sans = Math.min(Math.round(prest), f(e.sansRemiseXof ?? 0));
  const pct = Math.max(0, Math.min(100, e.remisePct));
  const xof = f(e.remiseXof);
  /* La remise du rendez-vous ne dépasse jamais ce que ses prestations valent
     au ticket : une ligne retirée n'emporte pas un geste plus grand qu'elle. */
  const rdv = Math.min(f(e.remiseDuRendezVousXof), Math.round(prest));
  const dejaPose = remiseEnFrancsArrondie(Math.round(sous - sans), pct) + xof + rdv;
  /* LE NET DU CODE MONTE AU MILLIER SUIVANT. Le code qui gagne écarte tout ce
     qui était posé : son net est le sous-total moins sa remise, et c'est ce
     net qui s'arrondit ; la remise rend la différence, jamais plus qu'elle ne
     vaut. L'arrondi se compte AVANT la comparaison des remises : un code que
     l'arrondi ramène sous la remise déjà posée ne gagne plus. */
  const brut = f(e.promoBrutXof);
  const netDuCode = Math.max(0, Math.round(sous) - brut);
  const arrondi = brut > 0 ? Math.min(brut, (PALIER_DU_CODE_XOF - (netDuCode % PALIER_DU_CODE_XOF)) % PALIER_DU_CODE_XOF) : 0;
  const cumul = laMeilleureEnFrancs(dejaPose, brut - arrondi, e.nomDuCode);
  const promoXof = cumul.codeConsomme ? brut - arrondi : 0;
  /* LE CODE QUI GAGNE ÉCARTE TOUT CE QUI ÉTAIT POSÉ : c'est ce que l'écran
     annonce, c'est donc ce que le net retranche. */
  const pctEff = cumul.codeConsomme ? 0 : pct;
  const xofEff = cumul.codeConsomme ? 0 : xof;
  const rdvEff = cumul.codeConsomme ? 0 : rdv;
  /* LA REMISE SUR TOUT PORTE SUR LE RESTE, JAMAIS SUR LE RITUEL SÓWÀ™. Le
     pourcentage se prend sur ce qui n'est pas lui ; les francs de la main
     s'arrêtent où il commence. Sans ligne sans remise (`sans` à zéro), le
     calcul est exactement celui d'hier. */
  /* L'ARRONDI DES REMISES EN % (7 novembre 2026) : « arrondis au franc rond
     suivant », au 500 F supérieur. Le net après le pourcentage monte au
     palier (jamais au-delà du prix avant remise) et la pièce l'écrit en
     FRANCS (`enFrancs`) : aucune lecture d'une pièce d'avant ne bouge. */
  const resteApresPct = prixApresRemisePct(Math.round(sous - sans), pctEff);
  const remisePctXof = Math.round(sous - sans) - resteApresPct;
  const xofTenu = sans > 0 ? Math.min(xofEff, Math.max(0, resteApresPct - rdvEff)) : xofEff;
  const netXof = Math.max(0, sans + resteApresPct - xofTenu - rdvEff - promoXof);
  /* La part des prestations : sa tranche de la remise du pourcentage, l'arrondi
     compris (tout le ticket en prestations : toute la remise). */
  const partPctXof = sous - sans > 0 ? Math.round((remisePctXof * Math.max(0, prest - sans)) / (sous - sans)) : 0;
  const partNetteXof = Math.max(0, sans + (Math.round(prest - sans) - partPctXof) - xofTenu - rdvEff - promoXof);
  const acompteXof = Math.min(f(e.dejaRecuXof), partNetteXof, netXof);
  /* LA PIÈCE ÉCRIT LE POURCENTAGE EN FRANCS quand le ticket porte une ligne
     sans remise : `invoiceTotal` l'appliquerait à toutes les lignes, Sówà
     compris. En francs exacts, la pièce dit le même net que le ticket. */
  const enFrancs = pctEff > 0;
  return {
    cumul, remisePct: enFrancs ? 0 : pctEff,
    remiseXof: enFrancs ? remisePctXof + xofTenu : xofTenu,
    remiseDuRendezVousXof: rdvEff, promoXof,
    netXof, partNetteXof, acompteXof, aPayerXof: Math.max(0, netXof - acompteXof),
    arrondiXof: cumul.codeConsomme ? arrondi : 0,
    codeMangeParLArrondi: brut > 0 && arrondi === brut,
    sansRemiseXof: sans,
  };
}

/** LE LIBELLÉ DU CODE SUR LA PIÈCE — 23 octobre 2026. « Comment savoir que
    ROSE15 est juste sur les services sur la facture, et surtout que la
    cliente comprenne ? » (Yéman) ; au sélecteur : une seule ligne qui dit
    tout, « ROSE15 · 15 % hors gamme, arrondi au millier ». Un code en francs
    dit « sur les prestations, hors gamme ». */
export const libelleDuCode = (code: string, pct: number, arrondiXof: number): string =>
  `${code} · ${pct > 0 ? `${Math.round(pct)} % hors gamme` : 'sur les prestations, hors gamme'}${arrondiXof > 0 ? ', arrondi au millier' : ''}`;

/** LA REMISE GAMME — 23 octobre 2026. « Ne pas faire de remise sur la gamme
    quand je passe un code de réduction sur les services. La gamme doit avoir
    sa remise à part. ROSE15 est 15 % hors gamme » (Yéman) ; au sélecteur :
    une case « Remise gamme ». Elle ne touche que les PRODUITS, se pose sur
    leur ligne (le code des prestations, qui écarte la remise globale, ne
    l'efface donc jamais) et ne s'empile pas sur la remise de la ligne : le
    produit garde la plus forte des deux. */
export const remiseDeLaLigneDuTicket = (genre: string, remiseLignePct: number, remiseGammePct: number): number => {
  const ligne = Math.max(0, Math.min(100, remiseLignePct || 0));
  return genre === 'product' ? Math.max(ligne, Math.max(0, Math.min(100, remiseGammePct || 0))) : ligne;
};

/** Un argent que le rendez-vous a reçu avant le comptoir. */
export type DejaRecu = { date: string; amountXof: number; note: string };

/** CE QUE LE RENDEZ-VOUS A DÉJÀ REÇU, VERSEMENT PAR VERSEMENT — 10 octobre
    2026, reprise de la revue. L'acompte vérifié au jour où il a été reconnu
    (ou, à défaut, au jour du rituel, comme le compte `apptCashOnDay`), puis
    chaque versement du journal à SA date. Un journal d'avant (le seul
    `paidXof`) ne dit pas son jour : il prend celui de la vente. La somme vaut
    l'acompte vérifié plus `apptPaidXof`, c'est-à-dire ce qu'`apptDueXof`
    retire déjà. */
export function lArgentDejaRecu(
  a: Pick<Appointment, 'date' | 'depositConfirmed' | 'depositXof' | 'depositConfirmedAt' | 'payments' | 'paidXof'>,
  jourDeLaVente: string,
): DejaRecu[] {
  const out: DejaRecu[] = [];
  if (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0) {
    out.push({ date: (a.depositConfirmedAt ?? a.date ?? jourDeLaVente).slice(0, 10), amountXof: f(Number(a.depositXof) || 0), note: 'Acompte reçu avant le comptoir' });
  }
  if (a.payments?.length) {
    for (const p of a.payments) {
      const m = f(Number(p.amountXof) || 0);
      if (m > 0) out.push({ date: (p.date || jourDeLaVente).slice(0, 10), amountXof: m, note: 'Reçu au Carnet avant le comptoir' });
    }
  } else if (f(Number(a.paidXof) || 0) > 0) {
    out.push({ date: jourDeLaVente, amountXof: f(Number(a.paidXof) || 0), note: 'Reçu au Carnet avant le comptoir' });
  }
  /* Dans l'ordre où l'argent est entré : c'est le plus ancien qui s'impute
     d'abord quand le ticket n'en prend qu'une part. */
  return out.map((d, i) => ({ d, i })).sort((x, y) => (x.d.date < y.d.date ? -1 : x.d.date > y.d.date ? 1 : x.i - y.i)).map((x) => x.d);
}

/** LE RITUEL QUI A DÉJÀ SA PIÈCE NE SE REPREND PAS AU TICKET — 10 octobre
    2026, reprise de la revue. Le Carnet tient « une pièce par rituel » : un
    second règlement s'inscrit sur la pièce existante, et l'acompte n'y est
    consommé qu'une fois (actions.tsx). La Caisse, elle, en ouvre toujours une
    neuve ; un rituel dont une pièce existe encore (après la suppression de
    la dernière de deux, par exemple) y réécrivait en « Acompte » l'argent de
    l'autre pièce, compté alors deux fois au chiffre d'affaires. Le lien se lit
    des trois côtés, comme au Carnet : la pièce nomme le rituel, le rituel
    nomme sa pièce, un versement nomme la sienne. */
export function aDejaSaPiece(
  a: Pick<Appointment, 'id' | 'invoiceId' | 'payments'>,
  pieces: readonly Pick<Invoice, 'id' | 'kind' | 'apptId'>[],
): boolean {
  return pieces.some((i) => i.kind === 'facture'
    && (i.apptId === a.id || (!!a.invoiceId && i.id === a.invoiceId) || (a.payments ?? []).some((p) => p.invoiceId === i.id)));
}

/** LES VERSEMENTS DE LA PIÈCE DU TICKET, un par nature d'argent, comme
    l'écran d'encaissement (actions.tsx) : le comptant entre au tiroir,
    l'avoir est un crédit consommé, l'acompte est entré un autre jour. Leur
    somme égale le net de la pièce. */
export function versementsDuTicket(v: {
  nouvelId: () => string;
  date: string;
  time?: string;
  encaissePar?: string;
  comptantXof: number;
  moyen: PaymentMethod;
  caisse?: string;
  fx?: { code: string; rate: number; amount: number };
  /** La trace du chèque ou de la carte qui ferme le ticket (18 octobre 2026). */
  trace?: TraceDuMoyen;
  /** L'IDENTIFIANT DU VERSEMENT QUI FERME LE TICKET, tiré une fois avant
      (3 décembre 2026, P6) : la référence MTN de « Elle l'a déjà envoyé »
      se réserve pour lui au serveur, avant qu'il s'écrive (revue, 1.6). */
  idDuComptant?: string;
  /** LA NOTE DU VERSEMENT QUI FERME LE TICKET (17 décembre 2026, Portes,
      vague C) : celle de la capture lue (« Capture lue · réf. … »,
      `noteDeLaCapture`), quand la capture a donné son moyen. C'est elle qui
      reconnaît une capture déjà inscrite. */
  note?: string;
  avoirXof: number;
  acompteXof: number;
  acompteDate?: string;
  /** L'argent déjà reçu, versement par versement (`lArgentDejaRecu`). */
  dejaRecu?: readonly DejaRecu[];
  /** LA PIÈCE D'UN RITUEL REPRISE (3 décembre 2026, Portes, V3) : l'argent
      déjà reçu y est déjà, en versements. Il ne se réécrit pas en
      « Acompte » : seul l'acompte vérifié que la pièce ne porte pas encore
      (`acompteXof`, daté `acompteDate`) s'y ajoute, une fois. */
  reprise?: boolean;
}): InvoicePayment[] {
  const out: InvoicePayment[] = [];
  /* L'ARGENT DÉJÀ REÇU GARDE SES DATES — 10 octobre 2026, reprise de la
     revue. Fondu en un seul « Acompte » au jour de l'acompte ou de la vente,
     un versement de septembre posé au Carnet passait en octobre au chiffre
     d'affaires (`invoiceRegleAu` range chaque versement à SA date). Chacun
     s'inscrit donc à son jour, dans l'ordre où il est entré, jusqu'à ce que
     le ticket impute ; aucun ne porte de caisse : il est entré un autre
     jour, le tiroir d'aujourd'hui ne le reçoit pas. Sur une pièce reprise,
     il y est déjà : rien ne se réécrit (V3). */
  let reste = f(v.acompteXof);
  for (const d of v.reprise ? [] : v.dejaRecu ?? []) {
    if (reste <= 0) break;
    const m = Math.min(reste, f(d.amountXof));
    if (m <= 0) continue;
    out.push({ id: v.nouvelId(), date: d.date || v.date, amountXof: m, method: 'Acompte', note: d.note });
    reste -= m;
  }
  if (reste > 0) {
    out.push({
      id: v.nouvelId(), date: v.acompteDate || v.date, amountXof: reste,
      method: 'Acompte', note: v.reprise ? 'Acompte reçu avant le comptoir' : 'Reçu avant le comptoir',
    });
  }
  if (f(v.comptantXof) > 0) {
    out.push({
      id: v.idDuComptant || v.nouvelId(), date: v.date, amountXof: f(v.comptantXof), method: v.moyen,
      ...(v.caisse ? { cashbox: v.caisse } : {}),
      ...(v.time ? { time: v.time } : {}),
      ...(v.encaissePar ? { encaissePar: v.encaissePar } : {}),
      ...(v.fx ? { fx: v.fx } : {}),
      ...(v.trace ? { trace: v.trace } : {}),
      ...(v.note?.trim() ? { note: v.note.trim() } : {}),
    });
  }
  if (f(v.avoirXof) > 0) {
    out.push({
      id: v.nouvelId(), date: v.date, amountXof: f(v.avoirXof), method: 'Avoir',
      note: 'Réglé par avoir, crédit du compte',
      /* Son heure aussi (P5, L15, 2 décembre 2026). */
      ...(v.time ? { time: v.time } : {}),
    });
  }
  return out;
}

/** CE QUE LE RENDEZ-VOUS REÇOIT DE CE TICKET. L'acompte y est déjà compté
    (`apptDueXof` le retire) : seul l'argent du jour s'y inscrit, l'avoir
    d'abord sur le rituel, le comptant pour le reste. */
export function ceQueLeRendezVousRecoit(e: { partNetteXof: number; acompteXof: number; avoirXof: number }): { comptantXof: number; avoirXof: number } {
  const duJour = Math.max(0, f(e.partNetteXof) - f(e.acompteXof));
  const avoir = Math.min(f(e.avoirXof), duJour);
  return { comptantXof: duJour - avoir, avoirXof: avoir };
}

/* ══ LA VENTE REPREND LA PIÈCE D'UN RITUEL — 3 décembre 2026 (Portes, V3) ══
   Écran F de la maquette RL9nsdpE… (P9, « construis » du 2 décembre). Un
   rituel qui a déjà sa pièce (réglé en partie, le tiers ou le quart d'un
   Moment, l'acompte monté par « Terminer et régler ») s'encaisse dans la
   vente de la Caisse, et le versement s'inscrit sur CETTE pièce : jamais de
   pièce jumelle (revue des Portes, 2.5 : c'est cet écrivain, remplacement
   par identifiant, que la vente d'un lien Régler réutilisera, V2).

   LA RÈGLE DE LA FENÊTRE « Encaisser le rituel » (actions.tsx, 17 août 2026),
   dite ici une fois pour les deux chemins :
   · le journal de la pièce, matérialisé (`invoiceReglements` : la pièce
     d'avant le journal reçoit son `ip-<id>`), PLUS les versements de ce
     passage ;
   · les lignes se recalent sur le rituel (`lignesDuRituel`) ; la Gamme déjà
     réglée et les frais de carte d'avant RESTENT (leur argent est sur la
     pièce — la fenêtre perdait la Gamme d'avant) ; la Gamme et les frais de
     ce passage s'ajoutent ;
   · le statut suit l'argent (`invoiceSoldee`), au franc : plus de tolérance ;
   · le moyen et la caisse que lisent les écrans à un seul moyen sont ceux du
     PREMIER versement d'argent, ni acompte ni avoir (à défaut, l'avoir) ;
   · l'avoir, l'acompte et le pourboire se cumulent ;
   · la date reste celle de la pièce (le jour du rituel) et son numéro, sa
     série, ne changent pas.
   UNE SÉANCE 2+ D'UNE SÉRIE (`seriesIndex > 1`) ne vaut rien par la règle des
   séries : ses lignes ne se recalent pas, la pièce garde les siennes (jamais
   des lignes à zéro écrites par-dessus ce qui a été facturé). */
export type RepriseDeLaPiece = {
  /** Les lignes du rituel recalées (`lignesDuRituel`), ou `null` : la pièce
      garde les siennes (une séance 2+ d'une série, une pièce sans rituel). */
  lignesDuRituel: readonly InvoiceLine[] | null;
  /** La remise globale du rituel (`remiseDuRituelSurLaPiece`) et son libellé. */
  remiseDuRituelXof?: number;
  libelleDeLaRemise?: string;
  /** Une ligne d'avant qui est de la Gamme déjà réglée (elle reste). Par
      défaut, celle qui porte son produit. */
  estDeLaGamme?: (l: InvoiceLine) => boolean;
  /** La Gamme de ce passage (lignes de produit), puis ses frais de carte. */
  lignesEnPlus?: readonly InvoiceLine[];
  fraisEnPlus?: readonly InvoiceLine[];
  /** Les versements de ce passage, dans l'ordre où l'argent est entré. */
  versements: readonly InvoicePayment[];
  /** Ce que ce passage ajoute en avoir, en acompte (vérifié, pas encore sur
      la pièce) et en pourboire. */
  avoirXof?: number;
  acompteXof?: number;
  pourboireXof?: number;
  /** LE JOUR ET LA CAISSE DU POURBOIRE DE CE PASSAGE (contre-relecture V7,
      A2) : sur une pièce reprise, il entre au jour du geste, dans la caisse
      du moyen choisi, jamais au jour du premier versement d'avant
      (`pourboiresDesPieces` lit ces lignes d'abord). */
  pourboiresPoses?: readonly PourboirePose[];
  /** Le rendez-vous que la pièce nomme. */
  apptId?: string;
  /** Une note neuve (sinon la pièce garde la sienne) ; le reçu en devise du jour. */
  note?: string;
  fx?: Invoice['fx'];
};

/** Un pourboire posé après coup : son jour, sa caisse, son montant (`Invoice.pourboiresPoses`). */
export type PourboirePose = { jour: string; caisse: string; xof: number };

/** LE POURBOIRE DE CE PASSAGE, À SON JOUR ET DANS SA CAISSE (contre-relecture
    V7, A2 et A5). Le merci d'une collecte MTN rapprochée est déjà sur le
    compte MTN : il va à sa caisse (MTN Collection). Le reste du pourboire va
    aux espèces de ce passage (la règle de `pourboiresDesPieces`), sinon à la
    caisse du moyen choisi dans la vente (le pourboire seul d'une pièce
    soldée), sinon à celle du premier argent du passage. Sans caisse connue :
    rien n'est noté, la règle d'avant s'applique. */
export function lesPourboiresDuPassage(o: {
  pourboireXof: number;
  jour: string;
  merci?: { xof: number; caisse: string } | null;
  versements: readonly InvoicePayment[];
  caisseDuMoyen?: string;
}): PourboirePose[] {
  const out: PourboirePose[] = [];
  let reste = f(o.pourboireXof);
  const jour = o.jour.slice(0, 10);
  if (o.merci && o.merci.caisse) {
    const x = Math.min(reste, f(o.merci.xof));
    if (x > 0) { out.push({ jour, caisse: o.merci.caisse, xof: x }); reste -= x; }
  }
  if (reste <= 0) return out;
  const argent = o.versements.filter((v) => v.method !== 'Acompte' && v.method !== 'Avoir' && !estVersementDeFraisDeCarte(v) && !v.fx && f(v.amountXof) > 0 && !!v.cashbox);
  /* Les espèces de ce passage d'abord, puis la caisse du moyen choisi, puis le premier argent. */
  const especes = argent.find((v) => /esp[eè]ces|cash|liquide/i.test(v.method ?? ''));
  const caisse = especes?.cashbox || o.caisseDuMoyen || argent[0]?.cashbox || '';
  if (caisse) out.push({ jour, caisse, xof: reste });
  return out;
}

/** LA PIÈCE SOLDÉE NE SE RECALCULE JAMAIS (contre-relecture V7, A1, décision
    du 15 décembre 2026) : rouverte pour un pourboire ou de la Gamme, ses
    lignes, sa remise (même en %, la Gamme d'avant comprise) et son total
    restent ce qu'elle a encaissé ; le pourboire et la Gamme neuve s'ajoutent.
    Recalée sur le rituel, elle perdait la part de la Gamme dans sa remise et
    repassait « envoyée » d'un reste que personne ne doit. */
export const pieceSoldeeAvant = (piece: Invoice): boolean =>
  piece.status === 'payée' && Math.round(invoiceResteXof(piece)) <= 0;

/** LA PIÈCE REPRISE : la même pièce, qui grandit. */
export function repriseDeLaPiece(piece: Invoice, r: RepriseDeLaPiece): Invoice {
  /* Une pièce soldée garde ses lignes (A1) : jamais recalée sur le rituel. */
  const lignesDuRituel = pieceSoldeeAvant(piece) ? null : r.lignesDuRituel;
  const journal = [...invoiceReglements(piece), ...r.versements];
  /* LE REFLET : le premier ARGENT de la pièce, ni acompte ni avoir (relecture
     du 3 décembre 2026). La pièce neuve d'un Moment dont l'acompte monte
     d'abord disait « Acompte », sans caisse, aux écrans à un seul moyen. */
  const premier = journal.find((v) => v.method !== 'Acompte' && v.method !== 'Avoir')
    ?? journal.find((v) => v.method === 'Avoir') ?? journal[0];
  const gamme = r.estDeLaGamme ?? ((l: InvoiceLine) => !!l.produitId);
  const fraisDAvant = piece.lines.filter((l) => estLigneDeFraisDeCarte(l));
  const enPlus = [...(r.lignesEnPlus ?? [])];
  const fraisEnPlus = [...(r.fraisEnPlus ?? [])];
  /* Au plus le pourboire de ce passage, chaque ligne à sa caisse (A2). */
  const posesDuPassage: PourboirePose[] = [];
  let aPoser = f(r.pourboireXof ?? 0);
  for (const p of r.pourboiresPoses ?? []) {
    const x = Math.min(aPoser, f(p.xof));
    if (x <= 0 || !p.caisse || !p.jour) continue;
    posesDuPassage.push({ jour: p.jour.slice(0, 10), caisse: p.caisse, xof: x });
    aPoser -= x;
  }
  let lignes: Pick<Invoice, 'lines' | 'globalDiscountPct' | 'globalDiscountXof' | 'discountLabel'>;
  if (lignesDuRituel) {
    const remise = f(r.remiseDuRituelXof ?? 0);
    lignes = {
      lines: [
        ...lignesDuRituel,
        /* LA GAMME DÉJÀ RÉGLÉE RESTE : son versement est sur la pièce. */
        ...piece.lines.filter((l) => !estLigneDeFraisDeCarte(l) && gamme(l)),
        ...enPlus,
        ...fraisDAvant,
        ...fraisEnPlus,
      ],
      globalDiscountPct: 0,
      globalDiscountXof: remise > 0 ? remise : undefined,
      discountLabel: remise > 0 ? r.libelleDeLaRemise : undefined,
    };
  } else {
    /* La pièce garde ses lignes. Son pourcentage se dit en francs sur CE
       qu'elle portait : il ne mord ni sur la Gamme ni sur les frais de ce
       passage, et son total d'avant ne bouge pas. */
    const sansFrais = piece.lines.filter((l) => !estLigneDeFraisDeCarte(l));
    const sous = piece.lines.reduce((s, l) => s + ligneNetXof(l), 0);
    const pct = Math.max(0, Math.min(100, piece.globalDiscountPct || 0));
    /* EN FRANCS RONDS (relecture du 3 décembre 2026) : le sous-total arrondi
       comme `invoiceTotal` l'arrondit. Sur un sous-total à centimes (12 347 F
       à −15 %), l'écart non arrondi laissait 5 centimes de reste : « Encaisser
       le reste » versait le reste exact, et la pièce restait « envoyée ». */
    const pctEnFrancs = pct > 0 ? Math.round(sous) - Math.round(sous * (1 - pct / 100)) : 0;
    const xof = pctEnFrancs + (piece.globalDiscountXof ?? 0);
    lignes = {
      lines: [...sansFrais, ...enPlus, ...fraisDAvant, ...fraisEnPlus],
      globalDiscountPct: 0,
      globalDiscountXof: xof > 0 ? xof : undefined,
      discountLabel: xof > 0 ? piece.discountLabel : undefined,
    };
  }
  const neuve: Invoice = {
    ...piece,
    ...lignes,
    payments: journal,
    /* Reflet du PREMIER argent : les écrans qui ne lisent qu'un moyen de
       paiement continuent de dire vrai. */
    payment: premier?.method ?? piece.payment,
    cashbox: premier?.cashbox ?? piece.cashbox,
    avoirXof: ((piece.avoirXof ?? 0) + f(r.avoirXof ?? 0)) || undefined,
    depositCreditXof: ((piece.depositCreditXof ?? 0) + f(r.acompteXof ?? 0)) || undefined,
    tipXof: ((piece.tipXof ?? 0) + f(r.pourboireXof ?? 0)) || undefined,
    /* Le pourboire de ce passage, à son jour et dans sa caisse (A2). */
    ...(posesDuPassage.length > 0 ? { pourboiresPoses: [...(piece.pourboiresPoses ?? []), ...posesDuPassage] } : {}),
    fx: r.fx ?? piece.fx,
    ...(r.note !== undefined ? { note: r.note || undefined } : {}),
    ...(r.apptId ? { apptId: r.apptId } : {}),
  };
  /* LE STATUT SUIT L'ARGENT, IL NE LE DÉCIDE PAS — au franc. */
  return { ...neuve, status: invoiceSoldee(neuve) ? 'payée' : 'envoyée' };
}

/** L'ACOMPTE À MONTER SUR LA PIÈCE : vérifié, et pas encore sur elle. Une
    fois, jamais deux (`acompteDejaSurLaPiece`, la garde de « Terminer et
    régler »). Sans pièce, il monte sur la neuve. */
export const lAcompteAMonter = (
  a: Pick<Appointment, 'depositXof' | 'depositConfirmed'>,
  piece: Invoice | null | undefined,
): number => (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0 && !acompteDejaSurLaPiece(piece) ? f(Number(a.depositXof) || 0) : 0);

/** L'ARGENT QUE LA PIÈCE REPRISE NE PORTE PAS ENCORE — 3 décembre 2026 (V3).
    Une pièce émise par « Terminer la séance » (`factureAEnvoyer`) ne porte ni
    l'acompte vérifié ni ce que le carnet a reçu avant elle : reprise telle
    quelle, la vente ferait payer une seconde fois ce que le rituel a déjà
    reçu. Cet argent monte donc sur la pièce, chacun à son jour, sans caisse
    (il est entré un autre jour : la règle d'une pièce neuve, 10 octobre
    2026) :
    · l'acompte vérifié qu'elle ne porte pas (`lAcompteAMonter`, une fois) ;
    · un versement du carnet qui ne nomme AUCUNE pièce et qu'elle ne porte pas
      (même identifiant, ou même montant le même jour). Un versement qui nomme
      cette pièce y est déjà : il ne monte jamais, et il retire d'abord son
      jumeau du compte (relecture du 3 décembre 2026) ; un versement qui en
      nomme une autre est sur l'autre ;
    · un carnet d'avant le journal (le seul `paidXof`) : ce qu'il dit de plus
      que la pièce, au jour de la vente.
    Rien de ce qui est déjà sur la pièce ne se réécrit. */
export function lArgentAMonterSurLaPiece(
  a: Pick<Appointment, 'date' | 'depositConfirmed' | 'depositXof' | 'depositConfirmedAt' | 'payments' | 'paidXof'>,
  piece: Invoice,
  jourDeLaVente: string,
): DejaRecu[] {
  const out: DejaRecu[] = [];
  const acompte = lAcompteAMonter(a, piece);
  if (acompte > 0) out.push({ date: (a.depositConfirmedAt ?? a.date ?? jourDeLaVente).slice(0, 10), amountXof: acompte, note: 'Acompte reçu avant le comptoir' });
  /* Ce que le carnet peut retrouver sur la pièce : ni la Gamme, ni les frais de
     carte, ni l'acompte vérifié (le rendez-vous le tient à part). */
  const pool = invoiceReglements(piece).filter((p) => !/^Gamme\b/.test(p.note ?? '') && !estVersementDeFraisDeCarte(p));
  const depot = f(Number(a.depositXof) || 0);
  if (a.depositConfirmed && depot > 0) {
    /* L'acompte VRAI seulement : l'argent du carnet monté n'est pas lui. */
    const k = pool.findIndex((p) => estLAcompteVrai(p) && f(p.amountXof) === depot);
    if (k >= 0) pool.splice(k, 1);
  }
  if (a.payments?.length) {
    const pris = new Set<number>();
    /** Le jumeau libre d'une ligne du carnet sur la pièce : même identifiant,
        sinon même montant le même jour parmi ceux que `accepte` retient. */
    const jumeau = (v: { id: string; amountXof: number; date?: string }, accepte: (p: InvoicePayment) => boolean): number => {
      const m = f(Number(v.amountXof) || 0);
      const jour = (v.date || jourDeLaVente).slice(0, 10);
      const k = pool.findIndex((p, i) => !pris.has(i) && p.id === v.id);
      return k >= 0 ? k : pool.findIndex((p, i) => !pris.has(i) && accepte(p) && f(p.amountXof) === m && p.date.slice(0, 10) === jour);
    };
    /* 1. LES LIGNES QUI NOMMENT CETTE PIÈCE Y SONT (relecture du 3 décembre
       2026) : chacune retire d'abord du pool son jumeau, un argent du
       comptoir (jamais un argent monté), pour qu'une ligne sans pièce du même
       montant, du même jour, ne s'apparie pas à sa place et ne reste pas
       à jamais hors de la pièce. Ventilée (la Gamme sortie), elle peut n'en
       avoir aucun : rien n'est retiré. */
    for (const v of a.payments) {
      if (v.invoiceId !== piece.id) continue;
      const k = jumeau(v, (p) => p.method !== 'Acompte');
      if (k >= 0) pris.add(k);
    }
    /* 2. Une ligne sans pièce : sur la pièce si un jumeau libre l'y attend ;
       sinon, elle monte. Une ligne qui nomme une autre pièce est sur l'autre. */
    for (const v of a.payments) {
      if (v.invoiceId) continue;
      const m = f(Number(v.amountXof) || 0);
      if (m <= 0) continue;
      const jour = (v.date || jourDeLaVente).slice(0, 10);
      const k = jumeau(v, () => true);
      if (k >= 0) { pris.add(k); continue; }
      out.push({ date: jour, amountXof: m, note: 'Reçu au Carnet avant le comptoir' });
    }
  } else {
    const paye = f(Number(a.paidXof) || 0);
    const surLaPiece = pool.reduce((s, p) => s + f(p.amountXof), 0);
    if (paye > surLaPiece) out.push({ date: jourDeLaVente, amountXof: paye - surLaPiece, note: 'Reçu au Carnet avant le comptoir' });
  }
  return out.map((d, i) => ({ d, i })).sort((x, y) => (x.d.date < y.d.date ? -1 : x.d.date > y.d.date ? 1 : x.i - y.i)).map((x) => x.d);
}

/** CE QUE LE RENDEZ-VOUS REÇOIT D'UNE REPRISE (3 décembre 2026, V3) : le
    carnet ventile comme la pièce. L'avoir règle le rituel d'abord ; puis
    l'argent du passage qui n'est ni acompte, ni avoir, ni frais de carte, ni
    Gamme, jusqu'au reste du rituel : une ligne `pay-…` par versement touché,
    à sa caisse, qui NOMME la pièce. Ni l'acompte (le rendez-vous le tient à
    part), ni la Gamme, ni les frais n'entrent au carnet. */
export function leCarnetDeLaReprise(o: {
  versements: readonly InvoicePayment[];
  resteDuRituelXof: number;
  avoirXof: number;
  pieceId: string;
  date: string;
  time?: string;
  nouvelId: () => string;
}): { recuXof: number; avoirSurRituelXof: number; lignes: { id: string; amountXof: number; date: string; time?: string; method: PaymentMethod; cashbox?: string; invoiceId: string }[] } {
  const avoirSurRituel = Math.min(f(o.avoirXof), f(o.resteDuRituelXof));
  let reste = Math.max(0, f(o.resteDuRituelXof) - avoirSurRituel);
  const lignes: { id: string; amountXof: number; date: string; time?: string; method: PaymentMethod; cashbox?: string; invoiceId: string }[] = [];
  let comptant = 0;
  for (const v of o.versements) {
    if (reste <= 0) break;
    if (v.method === 'Acompte' || v.method === 'Avoir' || estVersementDeFraisDeCarte(v) || /^Gamme\b/.test(v.note ?? '')) continue;
    const m = Math.min(reste, f(v.amountXof));
    if (m <= 0) continue;
    lignes.push({ id: o.nouvelId(), amountXof: m, date: o.date, ...(o.time ? { time: o.time } : {}), method: v.method, ...(v.cashbox ? { cashbox: v.cashbox } : {}), invoiceId: o.pieceId });
    reste -= m;
    comptant += m;
  }
  if (avoirSurRituel > 0) lignes.push({ id: o.nouvelId(), amountXof: avoirSurRituel, date: o.date, ...(o.time ? { time: o.time } : {}), method: 'Avoir', invoiceId: o.pieceId });
  return { recuXof: comptant + avoirSurRituel, avoirSurRituelXof: avoirSurRituel, lignes };
}

/** LA GAMME DU PASSAGE, EN ARGENT : ce que la Gamme du ticket prend aux
    versements, une fois l'avoir posé sur le rituel d'abord (V3). */
export const laGammeEnArgent = (gammeXof: number, avoirXof: number, resteDuRituelXof: number): number =>
  Math.max(0, f(gammeXof) - (f(avoirXof) - Math.min(f(avoirXof), f(resteDuRituelXof))));

/** CE QUE LA VENTE DEMANDE POUR LE RITUEL REPRIS (V3) : le reste de sa pièce,
    jamais plus que ce que le rendez-vous doit encore (`apptDueXof`, « ce que
    le comptoir fait payer est ce que le rendez-vous doit », 10 octobre 2026).
    Une pièce qui ignore de l'argent reçu au carnet qu'on ne sait pas lui
    rattacher garde son reste ; la vente ne le redemande pas. Une séance 2+
    d'une série ne doit rien par la règle des séries : sa pièce garde le
    sien, sans plafond (`plafondXof` absent). */
export const ceQueDemandeLaReprise = (resteDeLaPieceXof: number, plafondXof?: number): number =>
  plafondXof === undefined ? f(resteDeLaPieceXof) : Math.min(f(resteDeLaPieceXof), f(plafondXof));

/** ÉCRIRE LA PIÈCE REPRISE : elle REMPLACE celle qui porte son identifiant,
    jamais une seconde à côté. Absente (effacée entre la lecture et
    l'écriture), elle s'écrit une fois : l'argent n'est jamais perdu. */
export function verseSurLaPiece<P extends { id: string }>(prev: readonly P[], piece: P): P[] {
  return prev.some((x) => x.id === piece.id) ? prev.map((x) => (x.id === piece.id ? piece : x)) : [piece, ...prev];
}

/** LA PIÈCE RELUE AU MOMENT D'ÉCRIRE A-T-ELLE CHANGÉ ? (relecture du
    3 décembre 2026, V3). `tenue` : celle que la vente tient depuis son
    ouverture, absente quand le rituel n'en avait pas (la vente d'un rituel
    encore au ticket, un Moment sans pièce). Une autre pièce, la même qui a
    reçu de l'argent, ou une pièce NÉE pendant la vente (« Terminer la
    séance », « J'ai terminé » de la cliente, un autre poste) : elle a changé,
    et la vente n'écrit rien, ni jumelle, ni deux fois le même rituel. */
export const laPieceAChange = (tenue: Invoice | null | undefined, relue: Invoice | null | undefined): boolean =>
  (tenue ? !relue || relue.id !== tenue.id || invoiceRegleXof(relue) !== invoiceRegleXof(tenue) : !!relue);

/** SUR UN RITUEL FIGÉ, LE TICKET NE PORTE QUE LA GAMME (relecture du
    3 décembre 2026, V3). Ses prestations sont sur sa pièce ; une prestation
    au ticket y entrerait comme de la Gamme (son argent noté « Gamme, produits
    emportés », lu par les commissions produit, hors du carnet), ou une
    seconde fois quand c'est la sienne. Les lignes qui ne sont pas des
    produits, à retirer avant d'encaisser : une prestation de plus se vend à
    part, en vente libre. */
export const horsGammeSurLaReprise = <L extends { kind: string }>(lignes: readonly L[]): L[] =>
  lignes.filter((l) => l.kind !== 'product');
/** Ce que l'écran dit des prestations grisées sur un rituel figé. */
export const RAISON_DE_LA_GAMME_SEULE = 'Sur la pièce reprise, seule la Gamme s’ajoute : une prestation de plus se vend à part, en vente libre.';

/** LA NOTE D'UN VERSEMENT DE LA GAMME : c'est elle que lisent le carnet
    (`argentHorsDuCarnet`) et les commissions produit. */
export const NOTE_DE_LA_GAMME = 'Gamme, produits emportés';

/** LA GAMME SUR SON PROPRE VERSEMENT, SUR UNE PIÈCE REPRISE (3 décembre 2026,
    V3) : comme dans la fenêtre, l'argent des produits ne se lit pas comme
    celui du rituel. Sinon, tant que le rituel doit encore, la pièce porte
    plus que le carnet, et « Inscrire au carnet » compterait les flacons
    comme un règlement du rituel. Le rituel se paie d'abord (le carnet prend
    les premiers versements) : la Gamme se taille dans les DERNIERS versements
    d'argent, ni acompte, ni avoir, ni frais de carte. Un versement taillé
    garde sa trace ; sa part de Gamme, un identifiant neuf et la note. */
export function separeLaGamme(versements: readonly InvoicePayment[], gammeXof: number, nouvelId: () => string): InvoicePayment[] {
  let reste = f(gammeXof);
  const out: InvoicePayment[][] = versements.map((v) => [v]);
  for (let i = versements.length - 1; i >= 0 && reste > 0; i--) {
    const v = versements[i];
    if (v.method === 'Acompte' || v.method === 'Avoir' || estVersementDeFraisDeCarte(v) || /^Gamme\b/.test(v.note ?? '')) continue;
    const m = Math.min(reste, f(v.amountXof));
    if (m <= 0) continue;
    reste -= m;
    if (m === f(v.amountXof)) {
      out[i] = [{ ...v, note: v.note ? `${NOTE_DE_LA_GAMME} · ${v.note}` : NOTE_DE_LA_GAMME }];
      continue;
    }
    const { trace: _trace, note: _note, id: _id, ...sansTrace } = v;
    out[i] = [{ ...v, amountXof: f(v.amountXof) - m }, { ...sansTrace, id: nouvelId(), amountXof: m, note: NOTE_DE_LA_GAMME }];
  }
  return out.flat();
}

/** « MARQUER PAYÉE » : la pièce passe payée PAR UN VERSEMENT, daté du jour où
    l'argent entre, à la caisse choisie, du reste dû et de lui seul. Les
    versements déjà reçus restent tels quels. Depuis le 3 décembre 2026 (V3),
    une enveloppe de la reprise : la même règle écrit le journal. */
export function soldeDeLaPiece(
  inv: Invoice,
  v: { id: string; jour: string; moyen: PaymentMethod; caisse?: string; time?: string; encaissePar?: string; trace?: TraceDuMoyen;
    /** Reçu en devise (Zelle, Interac, Revolut, PayPal, 21 octobre 2026). */
    fx?: { code: string; rate: number; amount: number } },
): Pick<Invoice, 'status' | 'payment' | 'payments'> {
  const reste = invoiceResteXof(inv);
  const versements: InvoicePayment[] = reste > 0
    ? [{
      id: v.id, date: v.jour, amountXof: reste, method: v.moyen,
      ...(v.caisse ? { cashbox: v.caisse } : {}),
      ...(v.time ? { time: v.time } : {}),
      ...(v.encaissePar ? { encaissePar: v.encaissePar } : {}),
      ...(v.trace ? { trace: v.trace } : {}),
      ...(v.fx ? { fx: v.fx } : {}),
    }]
    : [];
  const reprise = repriseDeLaPiece(inv, { lignesDuRituel: null, versements });
  /* Le reste versé, la pièce est soldée : « payée », au moyen choisi. */
  return { status: reprise.status, payment: v.moyen, payments: reprise.payments };
}

/** Le bouton attend sa caisse quand la branche en a. */
export const caisseManquante = (caisse: string, caissesDeLaBranche: number): boolean =>
  caissesDeLaBranche > 0 && !caisse;
