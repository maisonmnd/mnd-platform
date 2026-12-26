// cloture-du-jour - Grenat, la cloture de la journee (15 h, 19 h, le mot du matin).
//
// LA PREMIERE LIGNE EST VOLONTAIREMENT PAUVRE : un fichier qu'on colle a la
// main doit commencer par quelque chose qui survit a un collage de travers.

/* ═══════════════════════════════════════════════════════════════════
   CLOTURE-DU-JOUR — Grenat, le professionnel de l'argent · 4 novembre 2026.

   « Tous les jours à 15 h et à 19 h, qu'Opale clôture toutes les factures,
   qu'elles soient terminées, envoyées aux clients, et qu'on puisse faire la
   caisse du jour » (Yéman). Maquette 9KCMgAb1qksSVcEXDiKaHE validée : c'est
   Grenat qui porte la clôture, Opale garde les messages.

   QUI L'APPELLE :
     - le cron `cloture-de-grenat` (0156), chaque heure de 8 h à 23 h à
       Cotonou, avec la clé service : elle ne travaille qu'aux heures RÉGLÉES
       (`mnd_settings.cloture.heures`, défaut 15 et 19), une fois par heure ;
     - le cron `cloture-de-grenat-matin`, à 6 h 45 : la veille relue en
       entier (un rendez-vous fini après 19 h), pour le Conseil de Saphir ;
     - un essai, clé service et {"source":"essai"} : la clôture s'écrit,
       personne n'est prévenu ;
     - LE CAISSIER (13 novembre 2026, cron `le-caissier-de-grenat` de 0207,
       toutes les cinq minutes de 7 h à 23 h), {"moment":"caisse"} : entre
       deux clôtures, les gestes sûrs dès qu'ils sont vrais, le comptoir
       prévenu d'un rituel fini sans encaissement ; aucune facture non
       réglée ne part sans la direction, depuis le 14 novembre 2026, ni du
       caissier ni des clôtures (bloc ⟨le-caissier⟩, l'original est
       src/shared/le-caissier-pur.ts). Ni compte rendu de clôture, ni bilan :
       ses marques sont sur les rendez-vous (`caissier`, `honoreParGrenat`
       au moment « caisse »). Avec {"source":"essai"}, il dit ce qu'il ferait
       et n'écrit rien.

   CE QU'ELLE FAIT, et rien d'autre :
     ① lire la journée (par pages de mille : le plafond de Supabase) ;
     ② juger avec la RÈGLE RECOPIÉE ci-dessous (⟨cloture-du-jour⟩, l'original
        est src/shared/cloture-du-jour-pur.ts ; le banc compare les deux) ;
     ③ faire les TROIS GESTES SÛRS, chacun relu juste avant d'écrire
        (`gesteToujoursValable` sur la ligne fraîche) et écrit SOUS
        CONDITION (`updated_at` inchangé) : jamais sur une donnée qui a bougé.
          · passer « honoré » un rendez-vous entièrement réglé encore
            « confirmé » (marqué `honoreParGrenat` : le Trône en fait les
            suites, points, stock, reprise, comme au comptoir) ;
          · relier une facture à son rendez-vous, un seul candidat ;
          · déposer le papier d'une pièce dans la salle d'attente, statut
            « à-préparer » : le PDF ne se fait qu'au Trône, qui le prépare et
            le pose « en-attente » ; le facteur le porte, jamais d'ici ;
     ④ écrire son compte rendu (`clotures_de_grenat`) et son bilan pour
        Saphir (`assistants_bilans`, « grenat:<jour> ») ;
     ⑤ prévenir la direction ET la personne au comptoir ce jour-là (les
        comptes qui ont écrit une pièce aujourd'hui, lus dans `traces`),
        une notification, des nombres, jamais un nom.
   LES DÉPENSES DU JOUR (5 novembre 2026, « Oui, il les relit à 19 h ») :
   elle LIT les dépenses du jour, celles qui attendent un oui, celles
   écrites pour l'écart d'un comptage, et les comptages de tiroir du jour ;
   la règle les met sous les yeux. Elle n'écrit JAMAIS une dépense.
   UNE SEULE EXCEPTION, ÉCRITE NOIR SUR BLANC (15 décembre 2026, L'équilibre
   du dirigeant, arbitrage 1 : « Opale reçoit, Grenat calcule et classe ») :
   à la clôture des dépenses (19 h), Grenat ÉCRIT `data.classement` sur une
   dépense du jour qui n'en porte pas : d'où vient l'argent, où il va vraiment,
   sa confiance (bloc ⟨equilibre⟩). Jamais le montant, la caisse, la catégorie,
   l'état ; jamais sur une dépense refusée ni déjà classée ; sous condition
   `updated_at` inchangé ; rien à l'essai. La direction tranche au Trône
   (Finances › L'équilibre) ce qui est en dessous de la confiance suffisante.
   LA DÎME DU 1er (15 décembre 2026, lot 2, bloc ⟨dime⟩) : à chaque passage
   (ni le caissier, ni un essai), la dîme du mois clos encore estimée s'ARRÊTE
   au document de l'équilibre (sous condition `updated_at`) ; de 7 h à 21 h,
   une fois, le rappel part au WhatsApp du SOUVERAIN (jamais d'un gérant), avec
   un toucher « Versée » (dans sa fenêtre de 24 h ; sinon le modèle
   WA_TEMPLATE_DIME s'il est posé), et une notification sans le mot ni le
   chiffre. Le toucher, relayé par whatsapp-webhook ({geste: 'dime-versee'},
   la clé service), pose le prélèvement « Dîme » et la sortie de l'enveloppe
   du Coffre, chacun sous son identifiant du mois : jamais deux fois. Le fil
   de WhatsApp n'en garde qu'une trace neutre (le gérant le lit aussi).
   LES PANNES DU JOUR (12 novembre 2026, le choix du moyen, lot D) : elle lit
   les épisodes de `pannes_des_moyens` (0204) nés ce jour et les DIT, au
   compte rendu et dans sa notification (« MTN muet de 14 h 02 à 14 h 31 ») ;
   elle n'en écrit aucun, et une panne ne retient jamais la journée.
   Jamais : dire venue, absente, annulée ; toucher un prix, une remise, un
   paiement ; effacer une pièce ; encaisser.

   AUCUN SECRET ICI : SUPABASE_URL et CLE_SERVICE (ou SUPABASE_SERVICE_ROLE_KEY)
   viennent de l'environnement ; pour la dîme, WA_TOKEN, WA_PHONE_ID et, une
   fois le modèle approuvé chez Meta, WA_TEMPLATE_DIME.

   Déploiement : `node scripts/mise-en-ligne.mjs fonction cloture-du-jour
   --commit <sha> --jwt non` (la porte est jugée ici). Vérifier : un GET rend
   sa version.
   ═══════════════════════════════════════════════════════════════════ */

import { createClient } from 'npm:@supabase/supabase-js@2';

/* ══ LA RÈGLE DE LA CLÔTURE, recopiée à l'identique de
   src/shared/cloture-du-jour-pur.ts (une fonction Edge ne lit rien du
   dépôt). Le banc `verifie-la-cloture-du-jour` et celui des douze lunes (R8)
   comparent la copie à l'original, caractère pour caractère. ══ */
/* ⟨cloture-du-jour⟩ */
export const VERSION_DE_LA_CLOTURE = '2026-12-16-a';

/** Cotonou vit à UTC + 1, toute l'année. */
export const DECALAGE_DE_COTONOU_MIN = 60;

/** Les heures de la clôture quand rien n'est réglé : 15 h et 19 h. */
export const HEURES_DE_LA_CLOTURE_PAR_DEFAUT: readonly number[] = [15, 19];

/** LES HEURES RÉGLÉES (Système › Paramètres, `mnd_settings.cloture.heures`),
    bornées de 8 h à 23 h, sans doublon, dans l'ordre ; deux au plus. Une
    liste vide ou illisible rend les heures par défaut. */
export function heuresDeLaCloture(reglage: unknown): number[] {
  const brut = Array.isArray(reglage) ? reglage : [];
  const vues = [...new Set(brut.map((h) => Number(h)).filter((h) => Number.isInteger(h) && h >= 8 && h <= 23))].sort((a, b) => a - b);
  return vues.length ? vues.slice(0, 2) : [...HEURES_DE_LA_CLOTURE_PAR_DEFAUT];
}

/** Un instant lu à Cotonou : son jour, son heure, ses minutes depuis minuit. */
export function aCotonouLe(ms: number): { jour: string; heure: number; minutes: number; jourDeLaSemaine: number } {
  const d = new Date(ms + DECALAGE_DE_COTONOU_MIN * 60_000);
  return { jour: d.toISOString().slice(0, 10), heure: d.getUTCHours(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), jourDeLaSemaine: d.getUTCDay() };
}

/** « 14:30 » → 870 ; `null` quand l'heure ne se lit pas. */
export const minutesDeLHeure = (hhmm: unknown): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]); const mm = Number(m[2]);
  return h <= 23 && mm <= 59 ? h * 60 + mm : null;
};

/** « 15 h 00 », « 9 h 30 » : l'heure telle que la clôture la dit. */
export const heureEnClair = (minutes: number): string => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

/** « 45 000 F » : les francs, sans devise étrangère (la clôture compte en XOF). */
export const francsDits = (xof: number): string => {
  const n = Math.round(Number(xof) || 0);
  const signe = n < 0 ? '−' : '';
  return `${signe}${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;
};

/** Les initiales d'une cliente, jamais son nom : « A. M. G. P. », « J.-L. ». */
export function initialesDe(nom: unknown): string {
  const mots = String(nom ?? '').trim().split(/\s+/).filter(Boolean);
  if (!mots.length) return 'Cliente';
  return mots.map((mot) => mot.split('-').filter(Boolean).map((p) => `${p.charAt(0).toUpperCase()}.`).join('-')).join(' ');
}

/* ── LA DURÉE, LE PRIX, L'ARGENT D'UN RENDEZ-VOUS ─────────────────────── */

/** Ce que la durée lit d'une prestation du catalogue. */
export type PrestationLue = { durationMin?: number; dureeParLongueur?: Partial<Record<string, number>> };

/** LA DURÉE D'UN RENDEZ-VOUS, la même règle que `dureeDuRendezVous`
    (agenda-pur.ts) : ce qui est écrit sur le rendez-vous fait foi, sinon la
    grille par longueur, sinon le catalogue, une heure si rien ne se lit. */
export function dureeLue(
  a: { dureeMin?: number; serviceIds?: readonly string[]; longueur?: string },
  prestations: ReadonlyMap<string, PrestationLue>,
): number {
  return a.dureeMin
    || (a.serviceIds ?? []).map((id) => prestations.get(id)).filter((s): s is PrestationLue => !!s).reduce(
      (somme, s) => somme + ((a.longueur ? s.dureeParLongueur?.[a.longueur] : undefined) ?? (Number(s.durationMin) || 0)),
      0,
    ) || 60;
}

/** Un versement tel que la clôture le lit (du Carnet ou de la pièce). */
export type VersementLu = {
  id?: string; date?: string; amountXof?: number; method?: string; cashbox?: string; time?: string;
  invoiceId?: string; note?: string; encaissePar?: string;
  /** Un versement en devise (le billet étranger est entier dans son tiroir). */
  fx?: { code?: string; rate?: number; amount?: number } | null;
};

/** Le rendez-vous tel que la clôture le lit. `prixXof` : son prix net, quand
    on le connaît (le Trône le lit comme le Carnet, le serveur seulement s'il
    est figé) ; `dureeMin` : sa durée résolue ; `qui` : le nom à réduire en
    initiales ; `libelle` : ses gestes, dits. */
export type RdvLu = {
  id: string; branchId?: string; clientId?: string; qui?: string; libelle?: string;
  date: string; time?: string; dureeMin?: number; status?: string;
  absente?: { le?: string } | null; annuleePar?: string;
  invoiceId?: string; payments?: VersementLu[]; paidXof?: number;
  depositXof?: number; depositConfirmed?: boolean;
  prixXof?: number;
  /* Ce qu'il porte de remises. */
  codeOffre?: string; offreId?: string; remiseFamille?: boolean; remiseFamilleXof?: number;
  discountPct?: number; discountXof?: number; remiseDuComptoirXof?: number;
  remisesLignes?: ({ pct?: number; xof?: number } | null)[];
  forfait?: { totalXof?: number } | null; subId?: string; coverKind?: string; sinsinOffert?: boolean;
  seriesIndex?: number; creeLe?: string;
  /** Passé honoré par Grenat : le Trône en fait les suites (points, stock, reprise). */
  honoreParGrenat?: { le?: string } | null;
};

/** Le prix net d'un rendez-vous dont le prix est FIGÉ (`priceXof`), la même
    lecture qu'`apptNetXof` : séance de suite à zéro, forfait, prix moins la
    remise du rendez-vous. Sans prix figé : `undefined`, le prix ne se devine
    pas (le serveur ne lit pas le tarif de la tête). */
export function prixFigeLu(a: { priceXof?: unknown; seriesIndex?: number; forfait?: { totalXof?: number } | null; discountPct?: number; discountXof?: number }): number | undefined {
  if (a.seriesIndex && a.seriesIndex > 1) return 0;
  if (a.forfait) return Math.max(0, Math.round(Number(a.forfait.totalXof) || 0));
  if (typeof a.priceXof !== 'number' || !Number.isFinite(a.priceXof)) return undefined;
  return Math.max(0, Math.round(a.priceXof * (1 - (Number(a.discountPct) || 0) / 100)) - (Number(a.discountXof) || 0));
}

/** L'argent du Carnet : le journal des versements, sinon `paidXof`. */
export const argentDuCarnet = (a: Pick<RdvLu, 'payments' | 'paidXof'>): number =>
  a.payments?.length ? a.payments.reduce((s, p) => s + (Number(p.amountXof) || 0), 0) : Number(a.paidXof) || 0;

/** L'acompte reconnu reçu. */
export const acompteRecu = (a: Pick<RdvLu, 'depositXof' | 'depositConfirmed'>): number =>
  a.depositConfirmed ? Math.max(0, Number(a.depositXof) || 0) : 0;

/** Ce qui reste dû, quand le prix est connu. */
export const resteDuRdv = (a: RdvLu): number | undefined =>
  typeof a.prixXof === 'number' ? Math.max(0, a.prixXof - argentDuCarnet(a) - acompteRecu(a)) : undefined;

/** ENTIÈREMENT RÉGLÉ : un prix connu, de l'argent reçu, plus rien dû. */
export const estEntierementRegle = (a: RdvLu): boolean =>
  typeof a.prixXof === 'number' && a.prixXof > 0 && argentDuCarnet(a) + acompteRecu(a) > 0 && resteDuRdv(a) === 0;

/* ── LA PIÈCE ─────────────────────────────────────────────────────────── */

export type LigneLue = { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number; produitId?: string; label?: string; frais?: string };

export type PieceLue = {
  id: string; branchId?: string; kind?: string; number?: string; clientId?: string; forClientId?: string; clientName?: string;
  date?: string; lines?: LigneLue[]; globalDiscountPct?: number; globalDiscountXof?: number; discountLabel?: string;
  status?: string; payment?: string; payments?: VersementLu[]; cashbox?: string; time?: string;
  apptId?: string; pourboireDe?: string; tipXof?: number; creeeLe?: string;
  /** Les pourboires posés après coup, chacun à son jour et dans sa caisse (`Invoice.pourboiresPoses`, V7, A2). */
  pourboiresPoses?: { jour?: string; caisse?: string; xof?: number }[];
  /** Une pièce en devise : son pourboire n'ajoute rien au tiroir. */
  fx?: { code?: string; rate?: number; amount?: number } | null;
  whatsapp?: { partieLe?: string; modele?: string } | null;
  /** Posé par la direction juste avant l'effacement (0156) : le motif écrit. */
  effacement?: { motif?: string; par?: string; le?: string } | null;
};

const ligneNette = (l: LigneLue): number =>
  Math.max(0, (Number(l.qty) || 0) * (Number(l.unitXof) || 0) * (1 - (Number(l.discountPct) || 0) / 100) - (Number(l.discountXof) || 0));

/** Le total d'une pièce, la même lecture qu'`invoiceTotal`. */
export function totalDeLaPiece(p: Pick<PieceLue, 'lines' | 'globalDiscountPct' | 'globalDiscountXof'>): number {
  const sous = (p.lines ?? []).reduce((s, l) => s + ligneNette(l), 0);
  return Math.max(0, Math.round(sous * (1 - (Number(p.globalDiscountPct) || 0) / 100)) - (Number(p.globalDiscountXof) || 0));
}

/** Une ligne de pièce qui n'est pas le rituel : un produit de la Gamme, ou
    les frais de la carte (21 novembre 2026, `shared/frais-de-carte-pur`). */
const horsDuRituelSurLaPiece = (l: LigneLue): boolean =>
  !!l.produitId || l.frais === 'carte' || (l.label ?? '').startsWith('Frais de paiement par carte');

/** La part RITUEL d'une pièce : ses lignes de prestation, la Gamme et les frais de la carte ôtés. */
export function rituelDeLaPiece(p: Pick<PieceLue, 'lines' | 'globalDiscountPct' | 'globalDiscountXof'>): number {
  const lignes = p.lines ?? [];
  if (!lignes.some(horsDuRituelSurLaPiece)) return totalDeLaPiece(p);
  return totalDeLaPiece({ ...p, lines: lignes.filter((l) => !horsDuRituelSurLaPiece(l)) });
}

/** Les versements d'une pièce, la même lecture qu'`invoiceReglements` : une
    pièce d'avant le journal, soldée, en reçoit un d'une entrée. */
export function versementsDeLaPiece(p: PieceLue): VersementLu[] {
  if (p.payments && p.payments.length > 0) return p.payments;
  if (p.status !== 'payée') return [];
  return [{ id: `ip-${p.id}`, date: p.date, amountXof: totalDeLaPiece(p), method: p.payment ?? 'Espèces', cashbox: p.cashbox, time: p.time }];
}

/** L'argent d'une pièce pour son RITUEL : ni l'acompte reçu avant, ni la
    Gamme, ni les frais de la carte (`argentHorsDuCarnet`, caisse-du-versement.ts). */
export const argentDuRituelSurLaPiece = (p: PieceLue): number =>
  versementsDeLaPiece(p).filter((v) => v.method !== 'Acompte' && !/^Gamme\b/.test(v.note ?? '') && !/^Frais de carte\b/.test(v.note ?? '')).reduce((s, v) => s + (Number(v.amountXof) || 0), 0);

/** Une pièce PAYÉE : de l'argent y est entré (ou elle se dit soldée). */
export const pieceAPaye = (p: PieceLue): boolean =>
  p.status === 'payée' || versementsDeLaPiece(p).some((v) => (Number(v.amountXof) || 0) > 0);

const estUneFacture = (p: PieceLue): boolean => (p.kind ?? 'facture') === 'facture' && !p.pourboireDe;

/** Les pièces d'un rendez-vous, par l'un des trois liens (`estLieALaPiece`). */
export const piecesDuRdv = (a: RdvLu, pieces: readonly PieceLue[]): PieceLue[] =>
  pieces.filter((p) => estUneFacture(p) && (p.apptId === a.id || a.invoiceId === p.id || (a.payments ?? []).some((v) => v.invoiceId === p.id)));

/* ── LE MOYEN ET LE TIROIR ────────────────────────────────────────────── */

/** Le nom de la caisse FedaPay avant le 12 novembre 2026. */
const ANCIEN_NOM_MND_PAY = 'MND PAY';

/** LA FAMILLE D'UN MOYEN, la même que `familleDuMoyen` (caisse-du-soir-pur). */
export function familleLue(r: { method?: string; cashbox?: string }): string {
  if (r.cashbox === 'KkiaPay' || /^kkiapay/i.test(r.method ?? '')) return 'KkiaPay, en ligne';
  /* MTN Collection et FedaPay à part (12 novembre 2026) : avant la règle
     du MoMo, qui les rangeait sous « MTN MoMo » par leur moyen. */
  if (r.cashbox === 'MTN Collection' || /^mtn collection$/i.test((r.method ?? '').trim())) return 'MTN Collection, en ligne';
  if (r.cashbox === 'FedaPay' || r.cashbox === ANCIEN_NOM_MND_PAY) return 'FedaPay, en ligne';
  if (/esp[eè]ces|cash|liquide/i.test(r.method ?? '')) return 'Espèces';
  const m = (r.method ?? '').trim();
  if (/mtn|momo/i.test(m) && /priv[ée]|perso/i.test(m)) return 'MoMo Privé';
  if (/mtn|momo/i.test(m)) return 'MTN MoMo';
  if (/moov/i.test(m)) return 'Moov Money';
  if (/^mobile money$/i.test(m)) return 'Mobile Money';
  return m || 'Autre';
}
const ORDRE_DES_MOYENS = ['Espèces', 'MTN MoMo', 'MoMo Privé', 'Moov Money', 'Mobile Money', 'Carte', 'Virement bancaire', 'KkiaPay, en ligne', 'MTN Collection, en ligne', 'FedaPay, en ligne'];
const rangDuMoyen = (f: string): number => { const i = ORDRE_DES_MOYENS.indexOf(f); return i < 0 ? 50 : i; };

/** Le tiroir d'un versement, la même règle que le journal de caisse. */
export const tiroirDuVersement = (p: PieceLue, v: VersementLu): string => v.cashbox ?? p.cashbox ?? 'Caisse principale';

/* ── LES POURBOIRES, CHACUN À SON JOUR (Portes du paiement, A2, 16 décembre 2026) ──
   LA MÊME RÈGLE QUE `pourboiresDesPieces` (caisse-du-jour-pur.ts, la caisse
   du jour du Trône), recopiée parce que ce module n'importe rien (la fonction
   ne lit rien du dépôt) ; le banc confronte les deux, pièce par pièce. Avant,
   la clôture ajoutait tout le pourboire de CHAQUE pièce qui avait un
   versement ce jour-là : une pièce réglée en deux jours le comptait deux
   fois, un pourboire posé un jour sans versement n'était pas compté.
   Le pourboire est un fait de la PIÈCE. Ceux posés après coup
   (`pourboiresPoses` : la pièce soldée rouverte pour un pourboire, le merci
   d'une collecte) d'abord, à leur jour et dans leur caisse. Le reste arrive
   avec le premier versement, une seule fois, dans la caisse du versement en
   espèces de ce jour-là, à défaut celle du premier. Une pièce en devise n'en
   ajoute pas (le billet étranger est déjà entier dans son tiroir), un
   versement en devise non plus ; l'avoir et l'acompte ne sont pas des
   billets du jour. Sans caisse connue, rien.
   La maison et le genre se lisent comme au Trône (contre-relecture d'A2) :
   la maison à l'égalité (une pièce sans maison n'est d'aucune), le genre
   posé (une pièce sans genre n'est pas une facture). Sans maison demandée,
   toutes les maisons ; ni le Trône ni le serveur n'en demandent jamais
   aucune. */
export type PourboireLu = { invoiceId: string; cashbox: string; xof: number; jour: string };
const jourLu = (d: string | undefined): string => String(d ?? '').slice(0, 10);
const enEspecesLu = (m: string | undefined): boolean => /esp[eè]ces|cash|liquide/i.test(m ?? '');

/** Tous les pourboires des pièces lues de la maison, chacun à son jour et dans sa caisse. */
export function pourboiresDesPiecesLues(pieces: readonly PieceLue[], branchId?: string): PourboireLu[] {
  const out: PourboireLu[] = [];
  for (const i of pieces) {
    if ((branchId !== undefined && i.branchId !== branchId) || i.kind !== 'facture') continue;
    const tout = Math.round(Number(i.tipXof) || 0);
    if (!(tout > 0) || i.fx) continue;
    let poses = 0;
    for (const p of i.pourboiresPoses ?? []) {
      const x = Math.min(tout - poses, Math.round(Number(p.xof) || 0));
      if (x <= 0 || !p.caisse || !p.jour) continue;
      out.push({ invoiceId: i.id, cashbox: p.caisse, xof: x, jour: jourLu(p.jour) });
      poses += x;
    }
    const xof = tout - poses;
    if (xof <= 0) continue;
    const vs = versementsDeLaPiece(i).filter((v) => v.method !== 'Avoir' && v.method !== 'Acompte' && (Number(v.amountXof) || 0) > 0);
    if (vs.length === 0) continue;
    const leJour = (v: VersementLu) => jourLu(v.date || i.date);
    const jour = vs.map(leJour).sort()[0];
    const ceJour = vs.filter((v) => leJour(v) === jour).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
    const porteur = ceJour.find((v) => enEspecesLu(v.method)) ?? ceJour[0];
    if (porteur.fx) continue;
    const cashbox = porteur.cashbox ?? i.cashbox;
    if (!cashbox) continue;
    out.push({ invoiceId: i.id, cashbox, xof, jour });
  }
  return out;
}

/* ── L'OUVERTURE DU JOUR ──────────────────────────────────────────────── */

export type HeuresDuJourLues = { key?: string; open?: string; close?: string; closed?: boolean };
export type ExceptionLue = { date?: string; staffId?: string; closed?: boolean };
const CLES_DES_JOURS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

/** LA MAISON EST-ELLE FERMÉE CE JOUR ? La même lecture qu'`ouvertureDuJour`
    (agenda-pur.ts) : le jour de la semaine réglé, puis l'exception de la
    Maison (sans personne nommée). Jamais supposé : dimanche et lundi sont
    fermés parce que les horaires le disent. */
export function laMaisonEstFermee(jour: string, semaine: readonly HeuresDuJourLues[], exceptions: readonly ExceptionLue[] = []): boolean {
  const dow = new Date(`${jour}T00:00:00Z`).getUTCDay();
  const j = semaine.find((h) => h.key === CLES_DES_JOURS[dow]);
  if (!j) return true;
  const ex = exceptions.find((e) => e.date === jour && !e.staffId);
  /* Posée « Ouvert » (`closed: false`), une journée de la Maison ouvre un jour
     que la semaine ferme : les lundis de décembre (29 novembre 2026). */
  if (j.closed) return ex?.closed !== false;
  return !!ex?.closed;
}

/* ── LE REÇU DU JOUR ──────────────────────────────────────────────────── */

/** JAMAIS DE PAPIER POUR UN RATTRAPAGE, la règle de `recuAEnvoyer`
    (recu-whatsapp.ts, « ne pas faire voir mon retard aux clients ») : le
    papier ne part que pour un rituel d'aujourd'hui (ou à venir), et le reçu
    seulement pour l'argent reçu aujourd'hui. */
export const papierDuJour = (o: { jourDuPaiement?: string; jourDuRituel?: string; aujourdhui: string }): boolean =>
  (!o.jourDuPaiement || o.jourDuPaiement === o.aujourdhui) && (!o.jourDuRituel || o.jourDuRituel >= o.aujourdhui);

/* ── LES FAITS ET CE QUI EN SORT ──────────────────────────────────────── */

export type FicheLue = { id: string; nom?: string; sansPapiersWa?: boolean; aUnNumero?: boolean; prixConvenus?: boolean };
export type OffreLue = { id?: string; code?: string; active?: boolean; placesParJour?: number; jourVideSeulement?: boolean };
/** Une pièce effacée, lue dans `traces` (opération « efface » sur invoices). */
export type EffacementLu = { traceId: string; pieceId: string; faitLe: string; par?: string; porte?: string; avant: PieceLue | null };
/** Ce que la direction a tranché : la clé d'un constat ou d'une alarme. */
export type DecisionLue = { cle: string; par?: string; le?: string; mot?: string };
/** Une ligne de la salle d'attente qui porte le papier d'une pièce. */
export type EnvoiDePapierLu = { id: string; type?: string; statut?: string; invoiceId?: string };

export type FaitsDeLaJournee = {
  jour: string;
  maintenantMs: number;
  branchId?: string;
  /** La Maison est fermée ce jour (ses horaires le disent). */
  ferme?: boolean;
  rdvs: readonly RdvLu[];
  pieces: readonly PieceLue[];
  fiches: readonly FicheLue[];
  offres?: readonly OffreLue[];
  effacements?: readonly EffacementLu[];
  decisions?: readonly DecisionLue[];
  envois?: readonly EnvoiDePapierLu[];
  /** Les dépenses (5 novembre 2026) : celles du jour, et celles qui attendent
      un oui. Absentes : la clôture ne dit rien des dépenses. */
  depenses?: readonly DepenseLue[];
  /** Les comptages de tiroir du jour (`clotures_caisse`), pour l'écart. */
  comptages?: readonly ComptageLu[];
  /** L'heure de la relecture des dépenses : la dernière clôture du jour (19 h par défaut). */
  heureDesDepenses?: number;
  /** Les pannes de MTN et de FedaPay (12 novembre 2026, 0204). Absentes : la
      clôture n'en dit rien. */
  pannes?: readonly PanneLue[];
};

/** Le type de la ligne d'envoi du papier d'une pièce, et son identifiant :
    une pièce, une seule ligne, jamais deux (la clé primaire tient la porte). */
export const TYPE_DU_PAPIER = 'papier-de-la-piece';
export const idDuPapier = (pieceId: string): string => `env-piece-${pieceId}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 160);
/** La ligne déposée par le serveur, que le Trône prépare (le PDF ne se fait qu'au Trône). */
export const A_PREPARER = 'à-préparer';

export type GesteDuComptoir = 'encaisser' | 'honore' | 'absente' | 'annulee';
export type EtatDuRdv = 'a-venir' | 'en-cours' | 'a-encaisser' | 'sans-etat' | 'regle' | 'a-revoir' | 'clos' | 'annule';

export type ConstatDuRdv = {
  id: string; heure: string; finDite: string; qui: string; libelle?: string;
  etat: EtatDuRdv; etatDit: string; dit: string;
  gestes: GesteDuComptoir[];
  pieceId?: string; numero?: string;
  /** Ce qui reste à revoir, chacun avec sa clé (la direction peut trancher). */
  aRevoir: { cle: string; dit: string }[];
  /** Fini après la dernière clôture du jour : il se relit au mot de 7 h. */
  finMin: number;
};

export type GesteSur =
  | { genre: 'envoyer-le-papier'; cle: string; pieceId: string; rdvId?: string; papier: 'recu' | 'facture'; montantXof: number; dit: string }
  | { genre: 'passer-honore'; cle: string; rdvId: string; dit: string }
  | { genre: 'relier-la-piece'; cle: string; rdvId: string; pieceId: string; dit: string };

export type Alarme = {
  cle: string; traceId: string; pieceId: string; numero: string; faitLe: string; par?: string; motif?: string;
  argentXof: number; argentDuJourXof: number;
  sort: 'perdue' | 'refaite' | 'fondue';
  successeur?: { id: string; numero: string; argentXof: number };
  ecartXof?: number;
  tranchee?: DecisionLue;
  dit: string;
  /** Ouverte tant que la direction n'a pas tranché (une pièce fondue, son argent dans une autre, ne bloque pas). */
  ouverte: boolean;
};

export type CaisseDuJour = {
  totalXof: number; versements: number; pourboiresXof: number;
  parMoyen: { famille: string; totalXof: number }[];
  parTiroir: { tiroir: string; totalXof: number }[];
  /** Encaissé ce jour sur une pièce effacée, pas encore tranché : toujours compté. */
  sortiDesComptesXof: number;
  /** Ce qui reste à encaisser sur les rendez-vous passés et non honorés. */
  resteAEncaisserXof: number; rdvAEncaisser: number;
};

export type ComptesDeLaJournee = {
  rdv: number; clos: number; aVenir: number; enCours: number; aEncaisser: number; sansEtat: number; regles: number;
  aRevoir: number; alarmes: number; gestes: number; papiersEnSalle: number;
};

export type ClotureDuJour = {
  version: string; jour: string; ecriteA: string;
  ferme: boolean;
  rdvs: ConstatDuRdv[];
  pieces: { id: string; numero: string; dit: string; aRevoir: { cle: string; dit: string }[]; papier: 'parti' | 'en-salle' | 'excepte' | 'a-envoyer' | 'a-autoriser' | 'sans-numero' | 'sans-objet' }[];
  gestes: GesteSur[];
  alarmes: Alarme[];
  caisse: CaisseDuJour;
  comptes: ComptesDeLaJournee;
  verdict: { close: boolean; dit: string; reste: string[] };
  /** Les dépenses du jour, relues (absentes des comptes rendus d'avant le 5 novembre 2026). */
  depenses?: DepensesDuJour;
  /** Les pannes du jour, dites (absentes quand elles n'ont pas été lues). */
  pannes?: PanneDuJour[];
};

const nombreDit = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;

/** LES REMISES D'UN RENDEZ-VOUS, par nature : la règle « une seule remise »
    (4 novembre 2026) en compte une de trop dès qu'il y en a deux. */
export function remisesDuRdv(a: RdvLu, fiche?: FicheLue): string[] {
  const natures = new Set<string>();
  /* `discountPct` EST la remise famille quand `remiseFamille` le dit ;
     `discountXof` porte la part famille (`remiseFamilleXof`) et la part d'un
     code honoré au comptoir (`remiseDuComptoirXof`) : seul le reste est de
     la main (agenda.ts, 10 octobre 2026). */
  const famillePart = Math.max(0, Number(a.remiseFamilleXof) || 0);
  const comptoirPart = Math.max(0, Number(a.remiseDuComptoirXof) || 0);
  const code = !!(a.codeOffre || a.offreId) || comptoirPart > 0;
  if (code) natures.add('code');
  if (a.remiseFamille || famillePart > 0) natures.add('famille');
  const lignesALaMain = !(a.codeOffre || a.offreId) && (a.remisesLignes ?? []).some((r) => !!r && ((Number(r.pct) || 0) > 0 || (Number(r.xof) || 0) > 0));
  const pctALaMain = !a.remiseFamille && (Number(a.discountPct) || 0) > 0;
  const xofALaMain = (Number(a.discountXof) || 0) - famillePart - comptoirPart > 0;
  if (pctALaMain || xofALaMain || lignesALaMain || a.forfait) natures.add('main');
  if (a.sinsinOffert) natures.add('geste');
  if (a.subId || a.coverKind) natures.add('abonnee');
  if (fiche?.prixConvenus) natures.add('prix convenus');
  return [...natures];
}

/** LA PLACE LIMITÉE TENUE SUR UN JOUR QUI N'ÉTAIT PAS VIDE : un autre
    rendez-vous du jour, sans la place, posé AVANT elle ; ou plus de places
    prises que l'offre n'en donne. Sans heure de pose, on ne juge pas. */
export function pourquoiLaPlaceNeTientPas(a: RdvLu, rdvs: readonly RdvLu[], offres: readonly OffreLue[]): string | null {
  const offre = offres.find((o) => (!!a.offreId && o.id === a.offreId) || (!!a.codeOffre && !!o.code && o.code.trim().toUpperCase() === a.codeOffre.trim().toUpperCase()));
  if (!offre || !(Math.floor(Number(offre.placesParJour) || 0) > 0)) return null;
  const memeJour = rdvs.filter((r) => r.date === a.date && r.status !== 'annulé' && (!a.branchId || !r.branchId || r.branchId === a.branchId));
  const sienne = (r: RdvLu) => (!!offre.id && r.offreId === offre.id) || (!!offre.code && !!r.codeOffre && r.codeOffre.trim().toUpperCase() === offre.code.trim().toUpperCase());
  const prises = memeJour.filter(sienne);
  if (prises.length > Math.floor(Number(offre.placesParJour))) return `${prises.length} places prises pour ${Math.floor(Number(offre.placesParJour))} permises`;
  if (!offre.jourVideSeulement) return null;
  const posee = Date.parse(a.creeLe ?? '');
  if (!Number.isFinite(posee)) return null;
  const avant = memeJour.some((r) => r.id !== a.id && !sienne(r) && Date.parse(r.creeLe ?? '') < posee);
  return avant ? 'la place limitée a été prise un jour qui avait déjà un rendez-vous' : null;
}

/* ── LES DÉPENSES DU JOUR — 5 novembre 2026 ─────────────────────────────
   « Comment Grenat saisit les dépenses ? » Il ne les saisit pas ; « Oui, il
   les relit à 19 h » (Yéman, 5 novembre 2026 ; maquette 9KCMgAb1…, section
   8). GRENAT RELIT, IL NE SAISIT JAMAIS UNE DÉPENSE. Il met sous les yeux :
     · les dépenses « à valider » qui attendent (posées par Opale ou par
       l'équipe) : « Valider », « Refuser », la validation de toujours ;
     · les dépenses du jour sans qui a payé : « Dire qui a payé » ouvre leur
       fiche ;
     · un jour ouvert sans aucune dépense saisie : il le DEMANDE, à l'heure
       de la relecture (la dernière clôture du jour) ; « Saisir une
       dépense », ou « Rien aujourd'hui », une décision de la direction ;
     · un écart de tiroir au comptage sans dépense en face : « C'était une
       dépense », ou « Laisser l'écart, avec sa note ».
   UNE JOURNÉE RESTE CLOSE avec une dépense à compléter : seule une dépense
   à valider DU JOUR bloque le comptage (le tiroir attendu la compte déjà
   comme sortie, le livre pas encore). Sans dépenses lues, rien ne se dit :
   l'absence de faits n'est pas un jour sans dépense.
   « PAS BESOIN DE PHOTO » (Yéman, 5 novembre 2026) : Grenat ne réclame
   jamais la photo du reçu, à aucun montant ; seul « qui a payé » manquant
   rend une dépense à compléter. La photo se joint toujours librement
   depuis la fiche de la dépense. */

/** Une dépense telle que la clôture la lit (`expenses`, finance.ts). */
export type DepenseLue = {
  id: string; branchId?: string; label?: string; amountXof?: number; items?: readonly { amountXof?: number }[] | null;
  date?: string; cashbox?: string; category?: string;
  /** Qui l'a payée ; `laMaisonAPaye` : « La Maison elle-même », dit au formulaire. */
  porteur?: string; laMaisonAPaye?: boolean;
  /** La photo du reçu (`fichier`), lue sans jamais être réclamée. */
  fichier?: unknown;
  /** Une récurrente, une charge de la paie, l'intérêt d'une échéance : rien de saisi ce jour. */
  recurring?: string | null; source?: string; empruntId?: string;
  /** Écrite pour l'écart d'un comptage (« C'était une dépense ») : la clôture du tiroir. */
  ecartDe?: string;
  validation?: { etat?: string; soumisLe?: string; soumisPar?: string } | null;
};

/** Le comptage d'un tiroir, tel que la clôture le lit (`clotures_caisse`, caisse-du-soir-pur.ts). */
export type ComptageLu = {
  id: string; branchId?: string; cashbox?: string; date?: string; ecartXof?: number; note?: string;
  /** Les dépenses écrites PENDANT le comptage (« C'était une dépense »). */
  depenses?: readonly string[];
  le?: string; reprend?: string; validation?: { verdict?: string } | null;
};

/** Le montant d'une dépense, la même lecture qu'`expenseTotal`. */
export const montantDeLaDepense = (e: Pick<DepenseLue, 'amountXof' | 'items'>): number =>
  e.items && e.items.length ? e.items.reduce((s, it) => s + (Number(it.amountXof) || 0), 0) : Number(e.amountXof) || 0;

/** Elle attend un oui, la même lecture qu'`estEnAttente`. */
export const depenseEnAttente = (e: Pick<DepenseLue, 'validation'>): boolean => e.validation?.etat === 'attente';

/** Les heures écoulées depuis la soumission, la même lecture qu'`heuresDattente`. */
export function heuresDAttente(e: Pick<DepenseLue, 'validation'>, maintenantMs: number): number | null {
  if (!depenseEnAttente(e)) return null;
  const t = Date.parse(e.validation?.soumisLe ?? '');
  if (Number.isNaN(t)) return null;
  return Math.max(0, (maintenantMs - t) / 3_600_000);
}

/** SAISIE À LA MAIN : ni une récurrente (elle court seule de mois en mois),
    ni une charge écrite par la paie, ni l'intérêt d'une échéance d'emprunt. */
export const saisieALaMain = (e: Pick<DepenseLue, 'recurring' | 'source' | 'empruntId'>): boolean =>
  !e.recurring && !e.source && !e.empruntId;

/** CE QUI MANQUE À UNE DÉPENSE : qui a payé (un porteur, ou « La Maison
    elle-même » dite au formulaire). Jamais la photo du reçu : « Pas besoin
    de photo » (Yéman, 5 novembre 2026). */
export function ceQuiManqueALaDepense(e: DepenseLue): 'porteur'[] {
  const manque: 'porteur'[] = [];
  if (!String(e.porteur ?? '').trim() && !e.laMaisonAPaye) manque.push('porteur');
  return manque;
}

const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 1er novembre 2026 », « 4 novembre 2026 » : la date dite, l'année toujours. */
export const dateDite = (iso: unknown): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m || !MOIS_DITS[Number(m[2]) - 1]) return String(iso ?? '');
  return `${Number(m[3])}${Number(m[3]) === 1 ? 'er' : ''} ${MOIS_DITS[Number(m[2]) - 1]} ${m[1]}`;
};

export type GesteDeDepense = 'valider' | 'refuser' | 'dire-qui-a-paye' | 'saisir' | 'rien-aujourdhui' | 'c-etait-une-depense' | 'laisser-l-ecart';

export type ConstatDeDepense = {
  cle: string;
  genre: 'jour-sans-depense' | 'a-valider' | 'a-completer' | 'ecart-sans-depense';
  heure: string; quoi: string; dit: string; etatDit: string;
  gestes: GesteDeDepense[];
  /** Seule une dépense à valider DU JOUR bloque le comptage. */
  bloque: boolean;
  depenseId?: string; comptageId?: string; tiroir?: string; montantXof?: number;
  manque?: 'porteur'[];
  /** La note du comptage, quand l'écart en a une : « Laisser l'écart » la garde. */
  note?: string;
};

export type DepensesDuJour = {
  /** Les dépenses ont été lues. */
  lues: boolean;
  /** L'heure de la relecture est passée : la question du jour sans dépense
      se pose, et les nombres entrent dans la notification. */
  relues: boolean;
  constats: ConstatDeDepense[];
  /** Les dépenses saisies à la main ce jour (en attente comprises), et leur total. */
  saisies: number; totalXof: number;
  comptes: { aValiderDuJour: number; aValiderAvant: number; aCompleter: number; sansDepense: number; ecarts: number };
  /** Ce qui reste à dire sans bloquer, en nombres (à l'heure de la relecture). */
  aDire: string[];
};

/** La clé de « Rien aujourd'hui » et celle de « Laisser l'écart, avec sa note ». */
export const cleDuJourSansDepense = (jour: string): string => `sans-depense:${jour}`;
export const cleDeLEcart = (comptageId: string): string => `ecart:${comptageId}`;

/** LES DÉPENSES DU JOUR, relues : ce que Grenat met sous les yeux. Pure. */
export function depensesDuJour(o: {
  jour: string; maintenantMs: number; minutesMaintenant: number; branchId?: string; ferme: boolean;
  depenses?: readonly DepenseLue[]; comptages?: readonly ComptageLu[]; heureDesDepenses?: number;
  tranche: ReadonlyMap<string, DecisionLue>;
}): DepensesDuJour {
  const comptes = { aValiderDuJour: 0, aValiderAvant: 0, aCompleter: 0, sansDepense: 0, ecarts: 0 };
  if (!o.depenses) return { lues: false, relues: false, constats: [], saisies: 0, totalXof: 0, comptes, aDire: [] };
  const heure = Number.isInteger(o.heureDesDepenses) ? Number(o.heureDesDepenses) : 19;
  const relues = o.minutesMaintenant >= heure * 60;
  const deLaMaison = (b?: string) => !o.branchId || !b || b === o.branchId;
  const vivantes = o.depenses.filter((e) => deLaMaison(e.branchId) && e.validation?.etat !== 'refusee');
  const saisies = vivantes.filter((e) => e.date === o.jour && saisieALaMain(e));
  const enAttente = vivantes.filter((e) => depenseEnAttente(e) && String(e.date ?? '') <= o.jour)
    .sort((a, b) => String(a.validation?.soumisLe ?? '').localeCompare(String(b.validation?.soumisLe ?? '')) || a.id.localeCompare(b.id));
  const heureDe = (iso?: string): string => {
    const t = Date.parse(iso ?? '');
    if (!Number.isFinite(t)) return '';
    const ici = aCotonouLe(t);
    return ici.jour === o.jour ? heureEnClair(ici.minutes) : '';
  };
  const quoiDe = (e: DepenseLue) => `${String(e.label ?? '').trim() || 'Dépense'} · ${francsDits(montantDeLaDepense(e))}`;
  const manqueDit = (m: 'porteur'[]) => (m.includes('porteur') ? 'sans qui a payé' : '');
  const constats: ConstatDeDepense[] = [];

  /* LE JOUR OUVERT SANS AUCUNE DÉPENSE : demandé, jamais supposé, à l'heure
     de la relecture ; « Rien aujourd'hui » de la direction le ferme. */
  const cleSans = cleDuJourSansDepense(o.jour);
  if (relues && !o.ferme && saisies.length === 0 && !o.tranche.has(cleSans)) {
    const aujourdhui = aCotonouLe(o.maintenantMs).jour === o.jour;
    constats.push({ cle: cleSans, genre: 'jour-sans-depense', heure: '', etatDit: 'À dire', bloque: false,
      quoi: aujourdhui ? 'Aucune dépense saisie aujourd’hui' : 'Aucune dépense saisie ce jour-là',
      dit: 'Rien acheté, rien payé de la caisse ? Le comptage du soir le dira.', gestes: ['saisir', 'rien-aujourdhui'] });
    comptes.sansDepense = 1;
  }

  /* LES DÉPENSES À VALIDER, la plus ancienne d'abord. */
  for (const e of enAttente) {
    const duJour = e.date === o.jour;
    const h = heuresDAttente(e, o.maintenantMs);
    const attente = h === null ? 'à valider' : h < 1 ? 'à valider depuis moins d’une heure' : `à valider depuis ${nombreDit(Math.floor(h), 'heure', 'heures')}`;
    const qui = String(e.validation?.soumisPar ?? '').trim();
    const debut = [duJour ? '' : `Du ${dateDite(e.date)}`, qui ? `posée par ${qui}` : 'posée par l’équipe', attente].filter(Boolean).join(', ');
    const manque = ceQuiManqueALaDepense(e);
    const dit = `${debut.charAt(0).toUpperCase()}${debut.slice(1)}.${e.cashbox ? ` ${e.cashbox}.` : ''}${manque.length ? ` ${manqueDit(manque).replace(/^./, (x) => x.toUpperCase())}.` : ''}`;
    constats.push({ cle: `depense-a-valider:${e.id}`, genre: 'a-valider', heure: heureDe(e.validation?.soumisLe), quoi: quoiDe(e), dit, etatDit: 'À valider',
      gestes: ['valider', 'refuser'], bloque: duJour, depenseId: e.id, montantXof: montantDeLaDepense(e), ...(manque.length ? { manque } : {}) });
    if (duJour) comptes.aValiderDuJour += 1; else comptes.aValiderAvant += 1;
  }

  /* LES DÉPENSES DU JOUR À COMPLÉTER : qui a payé, rien d'autre (jamais la photo). */
  for (const e of saisies) {
    if (depenseEnAttente(e)) continue;
    const manque = ceQuiManqueALaDepense(e);
    if (!manque.length) continue;
    const ou = [String(e.category ?? '').trim(), String(e.cashbox ?? '').trim()].filter(Boolean).join(', ');
    const dit = ou ? `${ou} : ${manqueDit(manque)}.` : `${manqueDit(manque).replace(/^./, (x) => x.toUpperCase())}.`;
    constats.push({ cle: `depense-a-completer:${e.id}`, genre: 'a-completer', heure: '', quoi: quoiDe(e), dit, etatDit: 'À compléter',
      gestes: ['dire-qui-a-paye'],
      bloque: false, depenseId: e.id, montantXof: montantDeLaDepense(e), manque });
    comptes.aCompleter += 1;
  }

  /* L'ÉCART DE TIROIR SANS DÉPENSE EN FACE : il manque de l'argent au
     comptage du jour, aucune dépense n'a été écrite pendant le comptage ni
     pour lui après, la direction n'y a pas encore répondu (acceptée ou
     reprise), aucun recomptage ne le remplace. */
  const comptages = (o.comptages ?? []).filter((c) => deLaMaison(c.branchId) && c.date === o.jour);
  for (const c of comptages) {
    const ecart = Math.round(Number(c.ecartXof) || 0);
    if (ecart >= 0) continue;
    if (c.depenses?.length || c.validation) continue;
    if ((o.comptages ?? []).some((x) => x.reprend === c.id)) continue;
    if (vivantes.some((e) => e.ecartDe === c.id)) continue;
    if (o.tranche.has(cleDeLEcart(c.id))) continue;
    const note = String(c.note ?? '').trim();
    const aQuelleHeure = heureDe(c.le);
    constats.push({ cle: cleDeLEcart(c.id), genre: 'ecart-sans-depense', heure: aQuelleHeure, etatDit: 'Écart', bloque: false,
      quoi: `Tiroir ${String(c.cashbox ?? '').trim() || 'sans nom'} · ${francsDits(-ecart)} de moins que l’attendu`,
      dit: `Au comptage${aQuelleHeure ? ` de ${aQuelleHeure}` : ''}, un écart sans dépense en face : une dépense oubliée ?${note ? ` Sa note : « ${note} ».` : ''}`,
      gestes: ['c-etait-une-depense', 'laisser-l-ecart'], comptageId: c.id, tiroir: c.cashbox, montantXof: -ecart, ...(note ? { note } : {}) });
    comptes.ecarts += 1;
  }

  const aDire = relues ? [
    comptes.aValiderAvant ? nombreDit(comptes.aValiderAvant, 'dépense d’un jour passé à valider', 'dépenses de jours passés à valider') : '',
    comptes.aCompleter ? nombreDit(comptes.aCompleter, 'dépense à compléter', 'dépenses à compléter') : '',
    comptes.sansDepense ? 'aucune dépense saisie' : '',
    comptes.ecarts ? nombreDit(comptes.ecarts, 'écart de tiroir sans dépense', 'écarts de tiroir sans dépense') : '',
  ].filter(Boolean) : [];
  return { lues: true, relues, constats, saisies: saisies.length, totalXof: saisies.reduce((s, e) => s + montantDeLaDepense(e), 0), comptes, aDire };
}

/* ── LES PANNES DU JOUR (12 novembre 2026, le choix du moyen, lot D) ──── */

/** Une panne de MTN ou de FedaPay telle que la base la tient (0204) : un
    épisode, une ligne, quel que soit le nombre de postes qui l'ont vue. */
export type PanneLue = {
  id: string; prestataire: string; branchId?: string;
  debut: string; derniereVue: string; fin?: string | null; finPar?: string | null; vues?: number;
};
/** Une panne dite : « MTN muet de 14 h 02 à 14 h 31 ». */
export type PanneDuJour = { id: string; prestataire: string; nom: string; debut: string; de: string; a?: string; enCours: boolean; dit: string };

/** Une panne vit dix minutes après son dernier échec : la mesure de
    `PANNE_RETENUE_MS` (choix-du-moyen-pur), confrontée au banc. */
export const PANNE_RETENUE_DE_LA_CLOTURE_MS = 10 * 60_000;
const NOM_DE_LA_PANNE: Record<string, string> = { mtn: 'MTN', fedapay: 'FedaPay' };

/** LES PANNES D'UN JOUR, dites : celles de cette maison, nées ce jour à
    Cotonou, dans l'ordre. Finie, « de 14 h 02 à 14 h 31 » (sa fin, ou son
    dernier échec) ; vue en une seule minute, « à 14 h 02 » ; encore vive,
    « depuis 14 h 02 ». Sans pannes lues, rien. */
export function pannesDuJour(o: { jour: string; maintenantMs: number; branchId?: string; pannes?: readonly PanneLue[] }): PanneDuJour[] | undefined {
  if (!o.pannes) return undefined;
  const heureDe = (ms: number) => heureEnClair(aCotonouLe(ms).minutes);
  return o.pannes
    .filter((p) => (!o.branchId || !p.branchId || p.branchId === o.branchId)
      && Number.isFinite(Date.parse(p.debut)) && aCotonouLe(Date.parse(p.debut)).jour === o.jour)
    .slice()
    .sort((a, b) => Date.parse(a.debut) - Date.parse(b.debut) || a.id.localeCompare(b.id))
    .map((p) => {
      const nom = NOM_DE_LA_PANNE[p.prestataire] ?? p.prestataire;
      const debut = Date.parse(p.debut);
      const vue = Date.parse(p.derniereVue);
      const derniere = Number.isFinite(vue) ? Math.max(vue, debut) : debut;
      const finMs = p.fin ? Date.parse(p.fin) : NaN;
      const enCours = !p.fin && o.maintenantMs - derniere < PANNE_RETENUE_DE_LA_CLOTURE_MS;
      const de = heureDe(debut);
      const a = enCours ? undefined : heureDe(Number.isFinite(finMs) ? finMs : derniere);
      const dit = enCours ? `${nom} muet depuis ${de}` : a === de ? `${nom} muet à ${de}` : `${nom} muet de ${de} à ${a}`;
      return { id: p.id, prestataire: p.prestataire, nom, debut: p.debut, de, ...(a !== undefined ? { a } : {}), enCours, dit };
    });
}

/** LA CLÔTURE D'UNE JOURNÉE. Pure : les mêmes faits rendent toujours la
    même clôture, à l'écran comme au serveur. */
export function clotureDuJour(f: FaitsDeLaJournee): ClotureDuJour {
  const jour = f.jour;
  const maintenant = aCotonouLe(f.maintenantMs);
  const minutesMaintenant = maintenant.jour > jour ? 24 * 60 + 1 : maintenant.jour < jour ? -1 : maintenant.minutes;
  const tranche = new Map((f.decisions ?? []).map((d) => [d.cle, d] as const));
  const pieces = f.pieces.filter((p) => !f.branchId || !p.branchId || p.branchId === f.branchId);
  const rdvs = f.rdvs
    .filter((a) => a.date === jour && (!f.branchId || !a.branchId || a.branchId === f.branchId))
    .slice()
    .sort((a, b) => (minutesDeLHeure(a.time) ?? 9999) - (minutesDeLHeure(b.time) ?? 9999) || a.id.localeCompare(b.id));
  const ficheDe = (id?: string): FicheLue | undefined => (id ? f.fiches.find((c) => c.id === id) : undefined);
  const gestes: GesteSur[] = [];
  const constats: ConstatDuRdv[] = [];
  const piecesDuJour = new Set<string>();

  /* LES PIÈCES SANS RENDEZ-VOUS, candidates au lien : une facture qu'aucun
     rendez-vous ne nomme et qui ne nomme aucun rendez-vous. */
  const nommees = new Set<string>();
  for (const a of f.rdvs) for (const p of piecesDuRdv(a, pieces)) nommees.add(p.id);
  const orphelines = pieces.filter((p) => estUneFacture(p) && !p.apptId && !nommees.has(p.id));

  for (const a of rdvs) {
    const debut = minutesDeLHeure(a.time);
    const fin = (debut ?? 0) + Math.max(1, Math.round(Number(a.dureeMin) || 60));
    const fiche = ficheDe(a.clientId);
    const qui = initialesDe(a.qui ?? fiche?.nom);
    const base = { id: a.id, heure: debut === null ? '—' : heureEnClair(debut), finDite: heureEnClair(fin), qui, libelle: a.libelle, finMin: fin };
    const aRevoir: { cle: string; dit: string }[] = [];
    const revoir = (cle: string, dit: string) => { if (!tranche.has(cle)) aRevoir.push({ cle, dit }); };
    const passe = minutesMaintenant >= fin;
    const commence = debut !== null && minutesMaintenant >= debut;
    const leurs = piecesDuRdv(a, pieces);
    for (const p of leurs) piecesDuJour.add(p.id);
    const piece = leurs[0];
    const numero = piece?.number;

    /* L'annulé et l'absente sont des états finals : rien à clore. */
    if (a.status === 'annulé') {
      constats.push({ ...base, etat: 'annule', etatDit: a.absente ? 'Absente' : 'Annulé', dit: a.absente ? 'Elle n’est pas venue.' : 'Rendez-vous annulé.', gestes: [], aRevoir: [] });
      continue;
    }
    const reste = resteDuRdv(a);
    const recu = argentDuCarnet(a) + acompteRecu(a);

    if (a.status !== 'honoré') {
      if (!passe) {
        constats.push({ ...base, etat: commence ? 'en-cours' : 'a-venir', etatDit: commence ? 'En cours' : 'À venir',
          dit: commence ? `Au fauteuil jusque vers ${heureEnClair(fin)}` : 'Pas encore son heure', gestes: [], aRevoir: [] });
        continue;
      }
      /* RÈGLE 1 : passé, encore « confirmé ». Réglé en entier : Grenat le
         passe honoré seul. Sinon, la main dit ce qui s'est passé. */
      if (estEntierementRegle(a)) {
        gestes.push({ genre: 'passer-honore', cle: `honore:${a.id}`, rdvId: a.id, dit: `${qui} · ${base.heure} : réglé en entier, encore « confirmé » ; Grenat le passe honoré.` });
        constats.push({ ...base, etat: 'regle', etatDit: 'Réglé', dit: `Fini vers ${heureEnClair(fin)}, réglé en entier : Grenat le passe honoré`, gestes: [], aRevoir: [], pieceId: piece?.id, numero });
        continue;
      }
      if (typeof reste === 'number' && reste > 0) {
        constats.push({ ...base, etat: 'a-encaisser', etatDit: 'À encaisser',
          dit: recu > 0 ? `Fini vers ${heureEnClair(fin)}, ${francsDits(reste)} restent à encaisser` : `Fini vers ${heureEnClair(fin)}, pas encore encaissé`,
          gestes: ['encaisser', 'absente', 'annulee'], aRevoir: [], pieceId: piece?.id, numero });
        continue;
      }
      constats.push({ ...base, etat: 'sans-etat', etatDit: 'Sans état', dit: `Fini vers ${heureEnClair(fin)} : ni honoré, ni absente, ni annulée`,
        gestes: ['honore', 'absente', 'annulee'], aRevoir: [], pieceId: piece?.id, numero });
      continue;
    }

    /* RÈGLE 2 : honoré, une seule facture, au même prix, le même argent. */
    if (leurs.length === 0) {
      const candidates = orphelines.filter((p) => (p.clientId === a.clientId || p.forClientId === a.clientId) && !!a.clientId && p.date === a.date
        && typeof a.prixXof === 'number' && rituelDeLaPiece(p) === a.prixXof);
      if (candidates.length === 1) {
        const p = candidates[0];
        piecesDuJour.add(p.id);
        gestes.push({ genre: 'relier-la-piece', cle: `relier:${a.id}`, rdvId: a.id, pieceId: p.id, dit: `${qui} · ${base.heure} : la facture ${p.number ?? ''} est la sienne (même cliente, même jour, même prix) ; Grenat la relie.` });
        constats.push({ ...base, etat: 'regle', etatDit: 'À relier', dit: `Honoré ; sa facture ${p.number ?? ''} n’était reliée à rien, Grenat la relie`, gestes: [], aRevoir: [], pieceId: p.id, numero: p.number });
        continue;
      }
      if ((a.prixXof ?? 0) > 0 || recu > 0) {
        revoir(`sans-facture:${a.id}`, candidates.length > 1 ? `honoré sans facture reliée : ${candidates.length} factures pourraient être la sienne` : 'honoré sans facture');
      }
    } else if (leurs.length > 1) {
      revoir(`deux-factures:${a.id}`, `${leurs.length} factures pour un seul rendez-vous (${leurs.map((p) => p.number ?? p.id).join(', ')})`);
    } else {
      if (typeof a.prixXof === 'number' && rituelDeLaPiece(piece) !== a.prixXof) {
        revoir(`prix:${a.id}`, `prix différent : ${francsDits(a.prixXof)} au rendez-vous, ${francsDits(rituelDeLaPiece(piece))} sur ${numero ?? 'la facture'}`);
      }
      const surLaPiece = argentDuRituelSurLaPiece(piece);
      const auCarnet = argentDuCarnet(a);
      if (surLaPiece !== auCarnet) {
        revoir(`argent:${a.id}`, `argent différent : ${francsDits(auCarnet)} au Carnet, ${francsDits(surLaPiece)} sur ${numero ?? 'la facture'}`);
      }
      if (piece.status === 'brouillon') revoir(`brouillon:${a.id}`, `${numero ?? 'sa facture'} est encore un brouillon`);
    }

    /* RÈGLE 3 : une seule remise, et la place limitée seulement un jour vide. */
    const natures = remisesDuRdv(a, fiche);
    if (natures.length > 1) revoir(`remise:${a.id}`, `deux remises sur un rendez-vous (${natures.join(' et ')}) : une seule est permise`);
    const place = pourquoiLaPlaceNeTientPas(a, f.rdvs, f.offres ?? []);
    if (place) revoir(`place:${a.id}`, place);

    const argentDit = recu > 0 ? `${francsDits(recu)} reçus` : 'rien reçu';
    const dit = typeof reste === 'number' && reste > 0
      ? `Honoré${numero ? ` · ${numero}` : ''} · ${francsDits(reste)} à régler`
      : `Honoré${numero ? ` · ${numero}` : ''} · ${argentDit}`;
    constats.push({
      ...base, etat: aRevoir.length ? 'a-revoir' : 'clos', etatDit: aRevoir.length ? 'À revoir' : 'Clos',
      dit, gestes: !leurs.length && typeof reste === 'number' && reste > 0 ? ['encaisser'] : [], aRevoir, pieceId: piece?.id, numero,
    });
  }

  /* RÈGLE 4 : le papier de chaque facture terminée, une fois, par la salle. */
  const versementsDuJour = (p: PieceLue) => versementsDeLaPiece(p).filter((v) => (v.date ?? p.date) === jour && v.method !== 'Avoir' && v.method !== 'Acompte');
  const lesPieces: ClotureDuJour['pieces'] = [];
  const reliees = new Map<string, string>();
  for (const g of gestes) if (g.genre === 'relier-la-piece') reliees.set(g.pieceId, g.rdvId);
  for (const p of pieces) {
    if (!estUneFacture(p)) continue;
    const duJour = piecesDuJour.has(p.id) || p.date === jour || versementsDuJour(p).length > 0;
    if (!duJour) continue;
    const rdv = f.rdvs.find((a) => a.id === p.apptId || a.id === reliees.get(p.id) || a.invoiceId === p.id || (a.payments ?? []).some((v) => v.invoiceId === p.id));
    const numero = p.number ?? p.id;
    const aRevoir: { cle: string; dit: string }[] = [];
    let papier: ClotureDuJour['pieces'][number]['papier'] = 'sans-objet';
    let dit = '';
    const terminee = p.status === 'payée' || p.status === 'envoyée';
    const jourDuRituel = rdv?.date ?? p.date;
    if (p.status === 'brouillon') {
      dit = 'brouillon : pas de papier tant qu’elle n’est pas terminée';
    } else if (!terminee) {
      dit = 'pas terminée';
    } else if (p.whatsapp?.partieLe) {
      papier = 'parti'; dit = 'papier parti sur son WhatsApp';
    } else {
      const ligne = (f.envois ?? []).find((e) => e.invoiceId === p.id && (e.type ?? TYPE_DU_PAPIER) === TYPE_DU_PAPIER);
      const payeuse = ficheDe(p.clientId);
      const soignee = ficheDe(p.forClientId ?? p.clientId);
      const destinataire = payeuse?.aUnNumero ? payeuse : soignee;
      const reste = Math.max(0, totalDeLaPiece(p) - versementsDeLaPiece(p).reduce((s, v) => s + (Number(v.amountXof) || 0), 0));
      const aujourdhui = versementsDuJour(p);
      const dernierPaiement = versementsDeLaPiece(p).map((v) => v.date ?? p.date ?? '').sort().at(-1);
      const genre: 'recu' | 'facture' = reste > 0 ? 'facture' : 'recu';
      if (ligne && ['en-attente', 'retenu', 'en-envoi', A_PREPARER, 'envoyé'].includes(ligne.statut ?? '')) {
        papier = 'en-salle'; dit = ligne.statut === 'retenu' ? 'papier retenu en salle par une main' : 'papier en salle d’attente';
      } else if (ligne && ligne.statut === 'écarté') {
        papier = 'excepte'; dit = 'papier écarté de la salle par une main';
      } else if (!destinataire) {
        papier = 'excepte'; dit = 'vente sans fiche : pas de papier';
      } else if (destinataire.sansPapiersWa) {
        papier = 'excepte'; dit = 'pas de reçu ni de facture par WhatsApp (sa fiche le dit)';
      } else if (!destinataire.aUnNumero) {
        papier = 'sans-numero'; dit = 'pas de numéro sur sa fiche : le papier ne peut pas partir';
        if (!tranche.has(`papier:${p.id}`)) aRevoir.push({ cle: `papier:${p.id}`, dit: `${numero} : pas de numéro sur sa fiche, le papier ne peut pas partir` });
      } else if (!papierDuJour({ jourDuPaiement: genre === 'recu' ? dernierPaiement : undefined, jourDuRituel, aujourdhui: jour })) {
        papier = 'excepte'; dit = 'rattrapage d’un jour passé : pas de papier, le retard reste invisible';
      } else if (genre === 'recu' && aujourdhui.length === 0) {
        papier = 'excepte'; dit = 'réglée avant ce jour : son reçu était l’affaire de ce jour-là';
      } else if (genre === 'facture') {
        /* AUCUNE FACTURE NON RÉGLÉE NE PART SEULE — 14 novembre 2026, Yéman :
           « aucune facture part s'il n'est pas encaissé, je dois autoriser
           cela », puis au sélecteur « Oui, toutes » (celles du caissier ET
           celles que Grenat envoyait à 15 h et 19 h). Grenat la montre à la
           direction, qui l'envoie d'un toucher depuis La journée ; le reçu
           d'un paiement, lui, part toujours seul. */
        papier = 'a-autoriser'; dit = 'la facture à régler attend l’autorisation de la direction';
      } else {
        papier = 'a-envoyer';
        const montant = genre === 'recu' ? aujourdhui.reduce((s, v) => s + (Number(v.amountXof) || 0), 0) : reste;
        dit = genre === 'recu' ? 'le reçu n’est pas parti' : 'la facture à régler n’est pas partie';
        gestes.push({ genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, rdvId: rdv?.id, papier: genre, montantXof: montant,
          dit: `${numero} : ${genre === 'recu' ? 'le reçu' : 'la facture'} part par la salle d’attente.` });
      }
    }
    lesPieces.push({ id: p.id, numero, dit, aRevoir, papier });
  }

  /* RÈGLE 5 : la pièce payée effacée. */
  const alarmes: Alarme[] = [];
  for (const e of f.effacements ?? []) {
    const avant = e.avant;
    if (!avant || !estUneFacture(avant) || !pieceAPaye(avant)) continue;
    if (f.branchId && avant.branchId && avant.branchId !== f.branchId) continue;
    if (aCotonouLe(Date.parse(e.faitLe)).jour !== jour) continue;
    const argent = versementsDeLaPiece(avant).filter((v) => v.method !== 'Avoir' && v.method !== 'Acompte').reduce((s, v) => s + (Number(v.amountXof) || 0), 0);
    const argentDuJour = versementsDuJour(avant).reduce((s, v) => s + (Number(v.amountXof) || 0), 0);
    /* LA PIÈCE QUI LA SUIT : celle du même rendez-vous, sinon une pièce de la
       même cliente, du même jour, qui n'est à aucun autre rendez-vous. Elle
       l'a FONDUE si chacun de ses versements s'y retrouve (même identifiant,
       ou même montant, même jour, même moyen : « Rassembler les pièces ») ;
       elle l'a REFAITE si elle est née après l'effacement (ou sans heure de
       naissance). Une pièce plus ancienne qui n'a pas son argent n'est rien. */
    const candidate = pieces.find((s) => s.id !== avant.id && estUneFacture(s) && (avant.apptId
      ? s.apptId === avant.apptId
      : !!avant.clientId && s.clientId === avant.clientId && s.date === avant.date && !s.apptId));
    const sesVersements = candidate ? versementsDeLaPiece(candidate) : [];
    const pris = new Set<number>();
    const fondue = !!candidate && versementsDeLaPiece(avant).every((v) => {
      const k = sesVersements.findIndex((w, i) => !pris.has(i) && ((!!v.id && w.id === v.id) || (w.amountXof === v.amountXof && (w.date ?? '') === (v.date ?? '') && (w.method ?? '') === (v.method ?? ''))));
      if (k < 0) return false;
      pris.add(k);
      return true;
    });
    const neeLe = Date.parse(candidate?.creeeLe ?? '');
    const successeur = candidate && (fondue || !Number.isFinite(neeLe) || neeLe >= Date.parse(e.faitLe)) ? candidate : undefined;
    const cle = `effacement:${e.traceId}`;
    const decision = tranche.get(cle);
    const numero = avant.number ?? avant.id;
    const heure = heureEnClair(aCotonouLe(Date.parse(e.faitLe)).minutes);
    const premier = versementsDeLaPiece(avant).map((v) => v.time).filter(Boolean).sort()[0];
    const remis = premier ? ` ; à ${heureEnClair(minutesDeLHeure(premier) ?? 0)}, ${francsDits(argent)} avaient été remis` : `, ${francsDits(argent)} y étaient entrés`;
    const motif = avant.effacement?.motif?.trim() || undefined;
    let sort: Alarme['sort'] = 'perdue';
    let dit: string;
    let ecart: number | undefined;
    if (successeur && fondue) {
      sort = 'fondue';
      dit = `${numero} effacée à ${heure} : fondue dans ${successeur.number ?? successeur.id}, son argent y est.`;
    } else if (successeur) {
      sort = 'refaite';
      ecart = argentDuRituelSurLaPiece(successeur) - argent;
      dit = `${numero} effacée à ${heure}${e.par ? ` par ${e.par}` : ''}, refaite par ${successeur.number ?? successeur.id}${remis}.`
        + (ecart > 0 ? ` Si les ${francsDits(ecart)} de plus n’ont pas été reçus, le tiroir sera court de ${francsDits(ecart)}. À dire avant le comptage.`
          : ecart < 0 ? ` La nouvelle pièce porte ${francsDits(-ecart)} de moins : à dire avant le comptage.` : '');
    } else {
      dit = `${numero} effacée à ${heure}${e.par ? ` par ${e.par}` : ''}${remis} ; ils ne sont plus comptés. L’argent reste compté jusqu’à la décision de la direction.`;
    }
    if (motif) dit += ` Motif : « ${motif} ».`;
    const ouverte = !decision && sort !== 'fondue';
    alarmes.push({
      cle, traceId: e.traceId, pieceId: avant.id, numero, faitLe: e.faitLe, par: e.par, motif, argentXof: argent, argentDuJourXof: argentDuJour, sort,
      ...(successeur ? { successeur: { id: successeur.id, numero: successeur.number ?? successeur.id, argentXof: argentDuRituelSurLaPiece(successeur) } } : {}),
      ...(ecart !== undefined ? { ecartXof: ecart } : {}),
      ...(decision ? { tranchee: decision } : {}),
      dit, ouverte,
    });
  }

  /* RÈGLE 6 : la caisse du jour, l'argent reçu ce jour, par moyen et par tiroir. */
  const parMoyen = new Map<string, number>();
  const parTiroir = new Map<string, number>();
  let total = 0; let nb = 0;
  for (const p of pieces) {
    if ((p.kind ?? 'facture') !== 'facture') continue;
    const vs = versementsDuJour(p);
    if (!vs.length) continue;
    for (const v of vs) {
      const m = Number(v.amountXof) || 0;
      total += m; nb += 1;
      const fam = familleLue({ method: v.method, cashbox: v.cashbox ?? p.cashbox });
      parMoyen.set(fam, (parMoyen.get(fam) ?? 0) + m);
      const t = tiroirDuVersement(p, v);
      parTiroir.set(t, (parTiroir.get(t) ?? 0) + m);
    }
  }
  /* SES POURBOIRES, chacun à son jour (A2, 16 décembre 2026) : la règle de la
     caisse du jour du Trône, jamais tout le pourboire d'une pièce à chacun de
     ses versements. Toutes les pièces lues, la maison à l'égalité comme au
     Trône : une pièce sans maison n'y porte pas de pourboire. */
  const pourboires = pourboiresDesPiecesLues(f.pieces, f.branchId).filter((x) => x.jour === jour).reduce((s, x) => s + x.xof, 0);
  const sortiDesComptes = alarmes.filter((x) => x.ouverte && x.sort === 'perdue').reduce((s, x) => s + x.argentDuJourXof, 0);
  const aEncaisser = constats.filter((c) => c.etat === 'a-encaisser');
  const resteAEncaisser = aEncaisser.reduce((s, c) => s + (resteDuRdv(rdvs.find((a) => a.id === c.id) as RdvLu) ?? 0), 0);
  const caisse: CaisseDuJour = {
    totalXof: total, versements: nb, pourboiresXof: pourboires,
    parMoyen: [...parMoyen.entries()].sort(([a], [b]) => rangDuMoyen(a) - rangDuMoyen(b) || a.localeCompare(b, 'fr')).map(([famille, totalXof]) => ({ famille, totalXof })),
    parTiroir: [...parTiroir.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([tiroir, totalXof]) => ({ tiroir, totalXof })),
    sortiDesComptesXof: sortiDesComptes,
    resteAEncaisserXof: resteAEncaisser, rdvAEncaisser: aEncaisser.length,
  };

  /* LES DÉPENSES DU JOUR, relues : seule une dépense à valider du jour bloque. */
  const depenses = depensesDuJour({
    jour, maintenantMs: f.maintenantMs, minutesMaintenant, branchId: f.branchId, ferme: !!f.ferme,
    depenses: f.depenses, comptages: f.comptages, heureDesDepenses: f.heureDesDepenses, tranche,
  });

  /* LE VERDICT : ce qui reste, dit en nombres ; jamais un nom. */
  const compte = (e: EtatDuRdv) => constats.filter((c) => c.etat === e).length;
  const aRevoirEnTout = constats.reduce((s, c) => s + c.aRevoir.length, 0) + lesPieces.reduce((s, p) => s + p.aRevoir.length, 0);
  const alarmesOuvertes = alarmes.filter((a) => a.ouverte).length;
  const comptes: ComptesDeLaJournee = {
    rdv: constats.length, clos: compte('clos') + compte('annule'), aVenir: compte('a-venir'), enCours: compte('en-cours'),
    aEncaisser: compte('a-encaisser'), sansEtat: compte('sans-etat'), regles: compte('regle'),
    aRevoir: aRevoirEnTout, alarmes: alarmesOuvertes, gestes: gestes.length, papiersEnSalle: lesPieces.filter((p) => p.papier === 'en-salle').length,
  };
  const aClore = comptes.aEncaisser + comptes.sansEtat;
  const reste: string[] = [];
  if (aClore) reste.push(`${nombreDit(aClore, 'rendez-vous à clore', 'rendez-vous à clore')}`);
  if (comptes.aVenir + comptes.enCours) reste.push(`${nombreDit(comptes.aVenir + comptes.enCours, 'rendez-vous pas encore fini', 'rendez-vous pas encore finis')}`);
  if (aRevoirEnTout) reste.push(nombreDit(aRevoirEnTout, 'facture à revoir', 'factures à revoir'));
  if (alarmesOuvertes) reste.push(nombreDit(alarmesOuvertes, 'pièce payée effacée à trancher', 'pièces payées effacées à trancher'));
  if (depenses.comptes.aValiderDuJour) reste.push(nombreDit(depenses.comptes.aValiderDuJour, 'dépense à valider', 'dépenses à valider'));
  /* CE QUE GRENAT FAIT SEUL NE RETIENT PAS LE COMPTAGE — 5 novembre 2026, Yéman :
     un papier qui attend son passage ne grise plus « Clôturer la caisse ». */
  const ferme = !!f.ferme;
  const close = reste.length === 0;
  const dit = close
    ? (ferme && constats.length === 0 && total === 0 ? 'La Maison est fermée ce jour : rien à clore.' : 'La journée est close : la caisse peut se compter.')
    : alarmesOuvertes && !aClore ? (alarmesOuvertes > 1 ? `${alarmesOuvertes} factures payées ont été effacées` : 'Une facture payée a été effacée')
      : `${reste[0].charAt(0).toUpperCase()}${reste[0].slice(1)}, la caisse ne se compte pas encore`;
  /* LES PANNES DU JOUR : dites, jamais retenues (rien à clore pour elles). */
  const pannes = pannesDuJour({ jour, maintenantMs: f.maintenantMs, branchId: f.branchId, pannes: f.pannes });
  return {
    version: VERSION_DE_LA_CLOTURE, jour, ecriteA: new Date(f.maintenantMs).toISOString(), ferme,
    rdvs: constats, pieces: lesPieces, gestes, alarmes, caisse, comptes, verdict: { close, dit, reste }, depenses,
    ...(pannes ? { pannes } : {}),
  };
}

/** LA NOTIFICATION DE LA CLÔTURE : « Clôture de 19 h : 6 rendez-vous à clore,
    1 facture à revoir. » Des nombres, jamais une cliente. À l'heure de la
    relecture, les dépenses s'y disent aussi, en nombres (5 novembre 2026) ;
    les pannes du jour en dernier, « Pannes du jour : MTN muet de 14 h 02 à
    14 h 31. » (12 novembre 2026). */
export function notificationDeLaCloture(
  c: Pick<ClotureDuJour, 'verdict' | 'comptes' | 'alarmes'> & { depenses?: Pick<DepensesDuJour, 'aDire'>; pannes?: readonly Pick<PanneDuJour, 'dit'>[] },
  heure: number | 'matin',
): { titre: string; corps: string } {
  const titre = heure === 'matin' ? 'La clôture d’hier' : `Clôture de ${heure} h`;
  const aDire = c.depenses?.aDire ?? [];
  const pannesDites = (c.pannes ?? []).map((p) => p.dit);
  const enDernier = pannesDites.length ? ` Pannes du jour : ${pannesDites.join(', ')}.` : '';
  if (c.verdict.close) {
    return { titre, corps: `${aDire.length ? `La journée est close : la caisse peut se compter. À voir aussi : ${aDire.join(', ')}.` : 'La journée est close : la caisse peut se compter.'}${enDernier}` };
  }
  return { titre, corps: `${`${[...c.verdict.reste, ...aDire].join(', ')}.`.replace(/^./, (x) => x.toUpperCase())}${enDernier}` };
}

/** L'ÉTAT DU RENDEZ-VOUS APRÈS UN GESTE DE GRENAT, relu juste avant
    d'écrire : le geste ne vaut que si le rendez-vous frais le demande encore
    (jamais sur une donnée qui a bougé). */
export function gesteToujoursValable(g: GesteSur, f: FaitsDeLaJournee): boolean {
  return clotureDuJour(f).gestes.some((x) => x.cle === g.cle && x.genre === g.genre
    && (x.genre !== 'relier-la-piece' || (g.genre === 'relier-la-piece' && x.pieceId === g.pieceId)));
}
/* ⟨/cloture-du-jour⟩ */

/* ══ LA RÈGLE DU BUREAU D'OPALE (25 décembre 2026), recopiée à l'identique de
   src/shared/bureau-d-opale-pur.ts, à la suite du bloc ⟨cloture-du-jour⟩ dont
   elle dépend. Le banc `verifie-le-bureau-d-opale` compare la copie à
   l'original, caractère pour caractère. ══ */
/* ⟨bureau-d-opale⟩ */
export const VERSION_DU_BUREAU = '2026-12-26-a';

const JOUR_MS = 86_400_000;

/* ── LES SEPT ÉTATS ─────────────────────────────────────────────────────── */

/** 1. Le rendez-vous : ce que le Carnet en dit, à l'heure qu'il est. */
export type EtatRendezVous = 'a-venir' | 'en-cours' | 'passe-sans-etat' | 'honore' | 'absente' | 'annule' | 'sans-rendez-vous';
/** 2. Les prestations : prévues à la pose, déclarées par la main (honoré ou fin de rituel), figées sur une pièce. */
export type EtatPrestations = 'prevues' | 'declarees' | 'figees' | 'inconnues';
/** 3. Le ticket : rien, prêt (un prix sûr, Opale peut émettre), douteux (un prix à trancher), figé (la pièce existe). */
export type EtatTicket = 'absent' | 'pret' | 'douteux' | 'fige';
/** 4. La facture. */
export type EtatFacture = 'aucune' | 'brouillon' | 'emise' | 'soldee' | 'plusieurs';
/** 5. Le paiement : rien, une partie, tout, un signalé à vérifier, trop. */
export type EtatPaiement = 'rien' | 'partiel' | 'complet' | 'a-verifier' | 'trop-percu' | 'sans-objet';
/** 6. Le rapprochement : les espèces n'en ont pas ; l'argent électronique est rapproché quand il vit sur sa pièce. */
export type EtatRapprochement = 'sans-objet' | 'a-rapprocher' | 'rapproche';
/** 7. La transmission du papier. */
export type EtatTransmission = 'sans-objet' | 'a-transmettre' | 'a-autoriser' | 'transmise' | 'exceptee';

export type SeptEtats = {
  rendezVous: EtatRendezVous;
  prestations: EtatPrestations;
  ticket: EtatTicket;
  facture: EtatFacture;
  paiement: EtatPaiement;
  rapprochement: EtatRapprochement;
  transmission: EtatTransmission;
};

/* ── LES SEPT BOÎTES ────────────────────────────────────────────────────── */

export type Boite = 'fait' | 'pret' | 'arbitrage' | 'attend' | 'a-verifier' | 'a-transmettre' | 'a-recouvrer';

export const BOITES: readonly { k: Boite; nom: string; dit: string }[] = [
  { k: 'fait', nom: 'Fait', dit: 'Terminé, ou fait par Opale' },
  { k: 'pret', nom: 'Prêt à valider', dit: 'Opale a tout préparé : un oui suffit' },
  { k: 'arbitrage', nom: 'Arbitrage', dit: 'Deux vérités se contredisent : la direction tranche' },
  { k: 'attend', nom: 'Attend une information', dit: 'Opale a demandé, la réponse n’est pas là' },
  { k: 'a-verifier', nom: 'Paiement à vérifier', dit: 'Un argent déclaré, pas encore prouvé' },
  { k: 'a-transmettre', nom: 'Facture à transmettre', dit: 'Le papier attend l’autorisation de la direction' },
  { k: 'a-recouvrer', nom: 'Solde à recouvrer', dit: 'Facturé, pas réglé' },
];

/* ── CE QU'OPALE PEUT FAIRE SEULE ───────────────────────────────────────── */

/** Les gestes sûrs du bureau : ceux de Grenat, et l'émission d'une facture au
    prix sûr d'un rendez-vous honoré (phase C : « appliquer les règles
    certaines, calculer, préparer »). `demander-a-l-equipe` ne touche à rien :
    Opale pose la question par WhatsApp (lot 2). */
export type GesteDuBureau =
  | { genre: 'passer-honore'; cle: string; rdvId: string; dit: string }
  | { genre: 'relier-la-piece'; cle: string; rdvId: string; pieceId: string; dit: string }
  | { genre: 'emettre-la-facture'; cle: string; rdvId: string; montantXof: number; dit: string }
  | { genre: 'envoyer-le-papier'; cle: string; pieceId: string; rdvId?: string; papier: 'recu' | 'facture'; montantXof: number; dit: string }
  | { genre: 'demander-a-l-equipe'; cle: string; rdvId: string; dit: string }
  /** L'équipe a répondu (par WhatsApp ou au Trône) : l'état qu'elle dit s'écrit sur le rendez-vous. Ce n'est pas Opale qui dit venue ou absente : c'est la main qui l'a vue. */
  | { genre: 'noter-l-etat'; cle: string; rdvId: string; etat: 'honoré' | 'absente' | 'annulé'; dit: string; parLaDirection?: boolean };

/* ── LE BOUTON DE L'ÉQUIPE, « Venue », « Absente », « Annulé » ──────────── */
/** La réponse rapide du modèle WhatsApp de la question (`WA_TEMPLATE_RDV_A_EU_LIEU`)
    porte le rendez-vous et la réponse ; le webhook la lit et la rend à la
    fonction `cloture-du-jour` (geste `bureau-reponse`), qui juge : le numéro
    est celui d'un membre de l'équipe, la question était posée, pas encore
    répondue. Le webhook en garde une copie (bloc ⟨bouton-du-bureau⟩). */
export const PREFIXE_DU_BOUTON_DU_BUREAU = 'BUREAU_VENUE';
export const RE_BOUTON_DU_BUREAU = /^BUREAU_VENUE:([A-Za-z0-9_-]{1,64}):(venue|absente|annulee)$/;
export type ReponseDeLEquipe = 'venue' | 'absente' | 'annulee';
export const chargeDuBoutonDuBureau = (rdvId: string, reponse: ReponseDeLEquipe): string => `${PREFIXE_DU_BOUTON_DU_BUREAU}:${rdvId}:${reponse}`;
export function lisLeBoutonDuBureau(id: unknown): { rdvId: string; reponse: ReponseDeLEquipe } | null {
  const m = RE_BOUTON_DU_BUREAU.exec(String(id ?? ''));
  return m ? { rdvId: m[1], reponse: m[2] as ReponseDeLEquipe } : null;
}
/** L'état du Carnet que dit une réponse de l'équipe. */
export const etatDitParLEquipe = (r: ReponseDeLEquipe): 'honoré' | 'absente' | 'annulé' => (r === 'venue' ? 'honoré' : r === 'absente' ? 'absente' : 'annulé');
/** Les variables du modèle de la question, dans l'ordre du corps : {{1}} qui
    on appelle, {{2}} le rendez-vous (jour, heure, prénom), {{3}} le soin. Le
    texte au fil, pour les Conversations, dit la même chose. */
export function questionALEquipe(o: { appel: string; jour: string; heure?: string; prenom?: string; soin?: string }): { variables: [string, string, string]; texte: string } {
  const [y, m, d] = o.jour.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const quand = Number.isFinite(date.getTime()) ? date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : o.jour;
  const rdv = `${quand}${o.heure ? ` à ${o.heure.replace(':', ' h ')}` : ''}${o.prenom ? `, ${o.prenom}` : ''}`;
  const soin = o.soin?.trim() || 'le soin prévu';
  return {
    variables: [o.appel, rdv, soin],
    texte: `Bonjour ${o.appel}. Le rendez-vous de ${rdv} (${soin}) a-t-il eu lieu ? Répondez d’un bouton : Venue, Absente ou Annulé. La Maison range le dossier.`,
  };
}

export type DecisionAttendue =
  | { genre: 'venue'; dit: string }               // venue, absente ou annulée ?
  | { genre: 'prix'; dit: string; options: string[] }
  | { genre: 'autoriser-le-papier'; dit: string }
  | { genre: 'verifier-le-paiement'; dit: string }
  | { genre: 'ranger-la-collecte'; dit: string }
  | { genre: 'trancher'; dit: string };

/* ── LE DOSSIER ─────────────────────────────────────────────────────────── */

export type DossierDEncaissement = {
  /** Stable : `enc:rdv:<id>`, `enc:piece:<id>`, `enc:collecte:<id>`, `enc:devis:<id>` ; au Trône seulement, `enc:abonnement:<cliente>:<formule>` (le brouillon d'abonnement, O08 : jamais au serveur). */
  reference: string;
  genre: 'rendez-vous' | 'piece' | 'collecte' | 'devis' | 'abonnement';
  rdvId?: string;
  pieceId?: string;
  numero?: string;
  clientId?: string;
  /** Le jour qui fait foi : celui du rendez-vous, sinon de la pièce, sinon de la collecte. */
  jour: string;
  heure?: string;
  libelle?: string;
  etats: SeptEtats;
  boite: Boite;
  /** Plus c'est haut, plus c'est pressant : l'ancienneté en jours, plus l'argent en jeu (un point par 10 000 F). */
  priorite: number;
  /** L'argent en jeu : ce qui reste à encaisser, ou le montant à facturer, ou la collecte à ranger. */
  argentXof: number;
  /** Ce qui cloche, en une phrase. */
  probleme: string;
  /** Les preuves relues, courtes. */
  trouve: string[];
  /** Ce qu'Opale a déjà fait (le journal du bureau) sur ce dossier. */
  fait: string[];
  /** Ce qu'elle propose : son geste sûr, ou la question. */
  proposition: string;
  gesteSur?: GesteDuBureau;
  decision?: DecisionAttendue;
  /** La clé que « Trancher » écrit dans `cloture_decisions` : tranchée, le dossier ne revient pas (ou avance). */
  cleDeDecision?: string;
  /** Ce qui manque pour avancer. */
  manque: string[];
};

/* ── CE QUE LE BUREAU LIT ───────────────────────────────────────────────── */

/** Un versement signalé (une capture, un « j'ai payé ») qui attend sa preuve. */
export type SignaleLu = { id: string; pieceId: string; amountXof: number; method?: string; reference?: string; signaleLe?: string; confirme?: boolean; refuse?: boolean };
/** Une collecte électronique reçue sans pièce (`collectes_mtn` non rapprochée, registre à ranger). */
export type CollecteLue = { id: string; montantXof: number; moyen: string; le: string; clientId?: string; reference?: string; rdvId?: string };
/** Ce qu'Opale a demandé à l'équipe pour un rendez-vous sans état, et la réponse si elle est venue. */
export type DemandeALEquipeLue = { rdvId: string; le: string; reponse?: 'venue' | 'absente' | 'annulee'; repondueLe?: string };
/** Une ligne du journal du bureau : ce qu'Opale a fait, par clé de dossier. */
export type FaitDOpaleLu = { reference: string; le: string; dit: string };
/** Une pièce telle que le bureau la lit : celle de Grenat, et les signalés. */
export type PieceDuBureau = PieceLue & { signales?: SignaleLu[]; echeance?: string; devisId?: string; prixSur?: boolean };
/** Un rendez-vous tel que le bureau le lit : celui de Grenat, et si son prix est FIGÉ (posé à la main ou à l'encaissement) plutôt que relu du tarif. */
export type RdvDuBureau = RdvLu & { prixFige?: boolean; serviceIds?: readonly string[]; /** Le maître du rendez-vous (`master`) : la question lui est posée, et comptée. */ maitre?: string };

export type FaitsDuBureau = {
  aujourdhui: string;
  maintenantMs: number;
  branchId?: string;
  rdvs: readonly RdvDuBureau[];
  pieces: readonly PieceDuBureau[];
  fiches: readonly FicheLue[];
  collectes?: readonly CollecteLue[];
  demandes?: readonly DemandeALEquipeLue[];
  faits?: readonly FaitDOpaleLu[];
  envois?: readonly EnvoiDePapierLu[];
  /** Les clés tranchées par la direction (`cloture_decisions`) : un « à revoir » tranché ne revient pas. */
  decisions?: readonly DecisionLue[];
  /** Au-delà, un rendez-vous ou une pièce ne fait plus de dossier (le ménage) ; 120 jours sans réglage. Un reste dû n'a pas d'horizon. */
  horizonJours?: number;
  /** Un reçu part encore seul tant de jours après le règlement ; au-delà il attend son oui. Sept sans réglage. */
  rattrapageDuRecuJours?: number;
  /** La question à l'équipe ne se pose que pour un rendez-vous passé depuis tant de jours au plus. Sept sans réglage. */
  fenetreDeLaQuestionJours?: number;
};

export const HORIZON_PAR_DEFAUT_JOURS = 120;
export const RATTRAPAGE_DU_RECU_PAR_DEFAUT_JOURS = 7;
/** LE GARDE-FOU DE LA QUESTION (26 décembre 2026). Le premier passage actif
    aurait posé 56 questions « ce rendez-vous a-t-il eu lieu ? » à quatre
    membres de l'équipe, pour des rendez-vous remontant au 27 août : personne
    ne s'en souvient, et une rafale pareille fait ignorer les suivantes. La
    question ne se pose que pour un rendez-vous passé depuis tant de jours au
    plus ; au-delà, le dossier va aux arbitrages, et la direction dit l'état
    (Venue, Absente, Annulé) depuis le panneau. */
export const FENETRE_DE_LA_QUESTION_JOURS = 7;
/** Et jamais plus de tant de questions par personne et par passage ; les
    autres attendent l'heure suivante, les plus récentes d'abord. */
export const QUESTIONS_PAR_PERSONNE_ET_PASSAGE = 5;
/** Au-delà de ce pourcentage, une remise appartient à la direction (la règle des plafonds de `pricing.ts`). */
export const PLAFOND_DE_REMISE_PCT = 49;

/* ── LES PETITS JUGES ───────────────────────────────────────────────────── */

const estFacture = (p: PieceLue): boolean => (p.kind ?? 'facture') === 'facture' && !p.pourboireDe;
const estDevis = (p: PieceLue): boolean => p.kind === 'devis';

const joursEntre = (a: string, b: string): number => {
  const [a1, a2, a3] = a.slice(0, 10).split('-').map(Number);
  const [b1, b2, b3] = b.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(b1, b2 - 1, b3) - Date.UTC(a1, a2 - 1, a3)) / JOUR_MS);
};

const MOYENS_ELECTRONIQUES = /momo|mobile money|moov|kkiapay|fedapay|collection|carte|virement/i;
/** L'argent qui passe par une banque ou un opérateur : il se rapproche. Les espèces, l'acompte et l'avoir, non. */
export const estElectronique = (v: Pick<VersementLu, 'method'>): boolean => MOYENS_ELECTRONIQUES.test(v.method ?? '');

/** Le reste d'une pièce : son total moins ses versements (la même lecture qu'`invoiceResteXof`). */
export const resteDeLaPiece = (p: PieceLue): number =>
  Math.max(0, totalDeLaPiece(p) - versementsDeLaPiece(p).reduce((s, v) => s + (Number(v.amountXof) || 0), 0));

const signalesEnAttente = (p: PieceDuBureau): SignaleLu[] => (p.signales ?? []).filter((s) => !s.confirme && !s.refuse && (Number(s.amountXof) || 0) > 0);

/** La plus forte remise en pourcentage d'un rendez-vous, lignes et ensemble. */
export function remiseMaxPct(a: RdvLu): number {
  const lignes = (a.remisesLignes ?? []).map((r) => Number(r?.pct) || 0);
  return Math.max(Number(a.discountPct) || 0, ...lignes, 0);
}

/** LE PRIX D'UN RENDEZ-VOUS EST-IL SÛR ? Connu et positif ; figé à la pose
    ou relu d'une tête sans prix convenus ; une seule remise ; sous le
    plafond. Sinon, il se tranche : Opale n'émet pas une facture sur un prix
    qu'elle ne peut pas expliquer. */
export function prixEstSur(a: RdvDuBureau, fiche?: FicheLue): { sur: boolean; pourquoi: string[] } {
  const pourquoi: string[] = [];
  if (typeof a.prixXof !== 'number' || !(a.prixXof > 0)) pourquoi.push('prix inconnu');
  if (!a.prixFige && fiche?.prixConvenus) pourquoi.push('prix convenus sur sa fiche, prix du rendez-vous relu du tarif');
  const natures = remisesDuRdv(a, fiche).filter((n) => n !== 'prix convenus');
  if (natures.length > 1) pourquoi.push(`deux remises (${natures.join(' et ')})`);
  const pct = remiseMaxPct(a);
  if (pct > PLAFOND_DE_REMISE_PCT) pourquoi.push(`remise de ${pct} %, au-delà de ${PLAFOND_DE_REMISE_PCT} %`);
  return { sur: pourquoi.length === 0, pourquoi };
}

const finDuRdvMin = (a: RdvLu): number => (minutesDeLHeure(a.time) ?? 0) + Math.max(1, Math.round(Number(a.dureeMin) || 60));

/** L'état du rendez-vous à l'instant, la lecture de Grenat (début, durée, statut). */
export function etatDuRendezVous(a: RdvLu, f: Pick<FaitsDuBureau, 'aujourdhui' | 'maintenantMs'>): EtatRendezVous {
  if (a.status === 'annulé') return a.absente ? 'absente' : 'annule';
  if (a.status === 'honoré') return 'honore';
  const ici = aCotonouLe(f.maintenantMs);
  const minutes = ici.jour > a.date ? 24 * 60 + 1 : ici.jour < a.date ? -1 : ici.minutes;
  if (minutes >= finDuRdvMin(a)) return 'passe-sans-etat';
  const debut = minutesDeLHeure(a.time);
  return debut !== null && minutes >= debut ? 'en-cours' : 'a-venir';
}

/* ── LA TRANSMISSION ────────────────────────────────────────────────────── */

export function etatDeLaTransmission(
  p: PieceLue, o: { fiche?: FicheLue; payeuse?: FicheLue; envois?: readonly EnvoiDePapierLu[]; aujourdhui: string; rattrapageJours: number },
): { etat: EtatTransmission; dit: string; papier?: 'recu' | 'facture'; dernierPaiement?: string } {
  const terminee = p.status === 'payée' || p.status === 'envoyée';
  if (!terminee) return { etat: 'sans-objet', dit: p.status === 'brouillon' ? 'brouillon : pas de papier tant qu’elle n’est pas terminée' : 'pas terminée' };
  if (p.whatsapp?.partieLe) return { etat: 'transmise', dit: 'papier parti sur son WhatsApp' };
  const ligne = (o.envois ?? []).find((e) => e.invoiceId === p.id && (e.type ?? 'papier-de-la-piece') === 'papier-de-la-piece');
  if (ligne && ['en-attente', 'retenu', 'en-envoi', 'à-préparer', 'envoyé'].includes(ligne.statut ?? '')) return { etat: 'transmise', dit: 'papier en salle d’attente' };
  if (ligne && ligne.statut === 'écarté') return { etat: 'exceptee', dit: 'papier écarté de la salle par une main' };
  const destinataire = o.payeuse?.aUnNumero ? o.payeuse : o.fiche;
  if (!destinataire) return { etat: 'exceptee', dit: 'vente sans fiche : pas de papier' };
  if (destinataire.sansPapiersWa) return { etat: 'exceptee', dit: 'pas de reçu ni de facture par WhatsApp (sa fiche le dit)' };
  if (!destinataire.aUnNumero) return { etat: 'exceptee', dit: 'pas de numéro sur sa fiche : le papier ne peut pas partir' };
  const reste = resteDeLaPiece(p);
  if (reste > 0) return { etat: 'a-autoriser', dit: 'la facture à régler attend l’autorisation de la direction', papier: 'facture' };
  const dernierPaiement = versementsDeLaPiece(p).map((v) => v.date ?? p.date ?? '').filter(Boolean).sort().at(-1) ?? p.date ?? o.aujourdhui;
  const age = joursEntre(dernierPaiement, o.aujourdhui);
  if (age > o.rattrapageJours) return { etat: 'a-autoriser', dit: `réglée il y a ${age} jours : le reçu ne part plus seul`, papier: 'recu', dernierPaiement };
  return { etat: 'a-transmettre', dit: 'le reçu n’est pas parti', papier: 'recu', dernierPaiement };
}

/* ── LE PAIEMENT ET LE RAPPROCHEMENT D'UNE PIÈCE ────────────────────────── */

function paiementDeLaPiece(p: PieceDuBureau): { etat: EtatPaiement; resteXof: number; signaleXof: number } {
  const total = totalDeLaPiece(p);
  const verse = versementsDeLaPiece(p).reduce((s, v) => s + (Number(v.amountXof) || 0), 0);
  const signale = signalesEnAttente(p).reduce((s, x) => s + (Number(x.amountXof) || 0), 0);
  const reste = Math.max(0, total - verse);
  if (signale > 0) return { etat: 'a-verifier', resteXof: reste, signaleXof: signale };
  if (total <= 0) return { etat: 'sans-objet', resteXof: 0, signaleXof: 0 };
  if (verse > total) return { etat: 'trop-percu', resteXof: 0, signaleXof: 0 };
  if (reste === 0) return { etat: 'complet', resteXof: 0, signaleXof: 0 };
  return { etat: verse > 0 ? 'partiel' : 'rien', resteXof: reste, signaleXof: 0 };
}

/** L'argent électronique d'une pièce est rapproché dès qu'il vit sur elle
    (`verse_sur_la_piece`, `range_sur_sa_piece` l'y posent) ; ce qui reste à
    rapprocher, ce sont les collectes SANS pièce, qui font leur propre dossier. */
function rapprochementDeLaPiece(p: PieceLue): EtatRapprochement {
  const vs = versementsDeLaPiece(p);
  if (!vs.some(estElectronique)) return 'sans-objet';
  return 'rapproche';
}

/* ── LE JUGE ────────────────────────────────────────────────────────────── */

const priorite = (ageJours: number, argentXof: number): number => Math.max(0, ageJours) + Math.round(Math.max(0, argentXof) / 10_000);

const heureDite = (a: RdvLu): string | undefined => {
  const m = minutesDeLHeure(a.time);
  return m === null ? undefined : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function dossiersDuBureau(f: FaitsDuBureau): DossierDEncaissement[] {
  const horizon = f.horizonJours ?? HORIZON_PAR_DEFAUT_JOURS;
  const rattrapage = f.rattrapageDuRecuJours ?? RATTRAPAGE_DU_RECU_PAR_DEFAUT_JOURS;
  const fenetreQuestion = f.fenetreDeLaQuestionJours ?? FENETRE_DE_LA_QUESTION_JOURS;
  const tranchees = new Set((f.decisions ?? []).map((d) => d.cle));
  const demandeDe = new Map((f.demandes ?? []).map((d) => [d.rdvId, d] as const));
  const faitsDe = (reference: string): string[] => (f.faits ?? []).filter((x) => x.reference === reference).sort((a, b) => a.le.localeCompare(b.le)).map((x) => x.dit);
  const pieces = f.pieces.filter((p) => !f.branchId || !p.branchId || p.branchId === f.branchId);
  const rdvs = f.rdvs.filter((a) => !f.branchId || !a.branchId || a.branchId === f.branchId);
  const ficheDe = (id?: string): FicheLue | undefined => (id ? f.fiches.find((c) => c.id === id) : undefined);
  const out: DossierDEncaissement[] = [];
  const piecesVues = new Set<string>();

  /* Les pièces qu'aucun rendez-vous ne nomme : candidates au lien. */
  const nommees = new Set<string>();
  for (const a of rdvs) for (const p of piecesDuRdv(a, pieces)) nommees.add(p.id);
  const orphelines = pieces.filter((p) => estFacture(p) && !p.apptId && !nommees.has(p.id));

  /* ── UN DOSSIER PAR RENDEZ-VOUS PASSÉ ─────────────────────────────────── */
  for (const a of rdvs) {
    const age = joursEntre(a.date, f.aujourdhui);
    if (age < 0 || age > horizon) continue;
    const etatRdv = etatDuRendezVous(a, f);
    if (etatRdv === 'a-venir' || etatRdv === 'en-cours') continue;
    const fiche = ficheDe(a.clientId);
    const leurs = piecesDuRdv(a, pieces) as PieceDuBureau[];
    for (const p of leurs) piecesVues.add(p.id);
    const piece = leurs[0];
    const reference = `enc:rdv:${a.id}`;
    const base = {
      reference, genre: 'rendez-vous' as const, rdvId: a.id, clientId: a.clientId, jour: a.date, heure: heureDite(a), libelle: a.libelle,
      pieceId: piece?.id, numero: piece?.number, fait: faitsDe(reference),
    };
    const recu = argentDuCarnet(a) + acompteRecu(a);
    const reste = resteDuRdv(a);

    /* Annulé, absente : un dossier clos, sauf si de l'argent a été reçu (un acompte à rendre ou à garder : la direction). */
    if (etatRdv === 'annule' || etatRdv === 'absente') {
      if (recu > 0 && !tranchees.has(`acompte:${a.id}`)) {
        out.push({
          ...base, boite: 'arbitrage', priorite: priorite(age, recu), argentXof: recu,
          etats: { rendezVous: etatRdv, prestations: 'inconnues', ticket: 'absent', facture: leurs.length ? 'emise' : 'aucune', paiement: 'partiel', rapprochement: 'sans-objet', transmission: 'sans-objet' },
          probleme: `${etatRdv === 'absente' ? 'Absente' : 'Annulé'}, ${francsDits(recu)} reçus`,
          trouve: [`${francsDits(recu)} au Carnet (acompte ou versement)`],
          proposition: 'Garder l’acompte, le rendre, ou le reporter sur sa prochaine venue : la direction dit.',
          decision: { genre: 'trancher', dit: 'Que devient cet argent ?' }, cleDeDecision: `acompte:${a.id}`, manque: [],
        });
      }
      continue;
    }

    /* PASSÉ, SANS ÉTAT : personne n'a dit si elle est venue. Réglé en entier,
       Grenat le passe honoré seul ; sinon Opale demande à l'équipe (lot 2),
       et le dossier attend sa réponse. */
    if (etatRdv === 'passe-sans-etat') {
      const demande = demandeDe.get(a.id);
      const etats: SeptEtats = {
        rendezVous: 'passe-sans-etat', prestations: 'prevues', ticket: piece ? 'fige' : 'absent',
        facture: piece ? (piece.status === 'brouillon' ? 'brouillon' : piece.status === 'payée' ? 'soldee' : 'emise') : 'aucune',
        paiement: recu > 0 ? (reste === 0 ? 'complet' : 'partiel') : 'rien', rapprochement: 'sans-objet', transmission: 'sans-objet',
      };
      const argent = typeof reste === 'number' ? reste : (a.prixXof ?? 0);
      if (typeof a.prixXof === 'number' && a.prixXof > 0 && recu > 0 && reste === 0) {
        out.push({
          ...base, etats: { ...etats, paiement: 'complet' }, boite: 'pret', priorite: priorite(age, 0), argentXof: 0,
          probleme: 'Réglé en entier, encore « confirmé »',
          trouve: [`${francsDits(recu)} reçus pour ${francsDits(a.prixXof)}`],
          proposition: 'Grenat le passe honoré.',
          gesteSur: { genre: 'passer-honore', cle: `honore:${a.id}`, rdvId: a.id, dit: `${a.date} ${base.heure ?? ''} : réglé en entier, encore « confirmé » ; passer honoré.` },
          manque: [],
        });
        continue;
      }
      if (demande?.reponse) {
        /* La réponse est là : l'état qu'elle dit s'écrit sur le rendez-vous
           (geste sûr `noter-l-etat`, au Trône ou par la routine), et le
           dossier suit son cours (honoré : la facture ; absente, annulé : clos). */
        const etat = etatDitParLEquipe(demande.reponse);
        out.push({
          ...base, etats, boite: 'pret', priorite: priorite(age, argent), argentXof: argent,
          probleme: 'Passé sans état : l’équipe a répondu',
          trouve: [`L’équipe dit : ${demande.reponse === 'venue' ? 'venue' : demande.reponse === 'absente' ? 'absente' : 'annulée'}${demande.repondueLe ? ` (${demande.repondueLe.slice(0, 10)})` : ''}`],
          proposition: etat === 'honoré' ? 'Passer honoré, puis préparer la facture.' : etat === 'absente' ? 'Noter absente.' : 'Noter annulé.',
          gesteSur: { genre: 'noter-l-etat', cle: `etat:${a.id}`, rdvId: a.id, etat, dit: `${a.date} ${base.heure ?? ''} : l’équipe dit ${demande.reponse} ; noter ${etat}.` },
          manque: [],
        });
        continue;
      }
      /* TROP VIEUX POUR L'ÉQUIPE (le garde-fou du 26 décembre 2026) : au-delà
         de la fenêtre, et tant qu'aucune question n'a été posée, Opale ne
         demande plus ; la direction dit l'état, ou tranche. */
      if (!demande && age > fenetreQuestion) {
        if (tranchees.has(`venue:${a.id}`)) continue;
        out.push({
          ...base, etats, boite: 'arbitrage', priorite: priorite(age, argent), argentXof: argent,
          probleme: `Passé depuis ${age} jours sans état`,
          trouve: [recu > 0 ? `${francsDits(recu)} reçus` : 'rien reçu', `Plus de ${fenetreQuestion} jours : Opale ne demande plus à l’équipe, qui ne s’en souviendrait pas`],
          proposition: 'La direction dit : venue, absente ou annulée.',
          decision: { genre: 'venue', dit: 'Venue, absente ou annulée ?' }, cleDeDecision: `venue:${a.id}`, manque: [],
        });
        continue;
      }
      out.push({
        ...base, etats, boite: 'attend', priorite: priorite(age, argent), argentXof: argent,
        probleme: 'Passé sans état : venue, absente ou annulée ?',
        trouve: [recu > 0 ? `${francsDits(recu)} reçus` : 'rien reçu', ...(demande ? [`Demandé à l’équipe le ${demande.le.slice(0, 10)}`] : [])],
        proposition: demande ? 'La question est posée à l’équipe ; Opale attend sa réponse.' : 'Opale demande à l’équipe par WhatsApp : « Ce rendez-vous a-t-il eu lieu ? »',
        ...(demande ? {} : { gesteSur: { genre: 'demander-a-l-equipe', cle: `venue:${a.id}`, rdvId: a.id, dit: `${a.date} ${base.heure ?? ''} : passé, sans état ; demander à l’équipe.` } }),
        decision: { genre: 'venue', dit: 'Venue, absente ou annulée ?' },
        manque: ['la réponse de l’équipe'],
      });
      continue;
    }

    /* HONORÉ. */
    const prestations: EtatPrestations = leurs.length ? 'figees' : 'declarees';
    if (leurs.length === 0) {
      /* Sans facture : une orpheline à relier (un seul candidat), sinon une
         facture à émettre au prix sûr, sinon un arbitrage. */
      const candidates = orphelines.filter((p) => !!a.clientId && (p.clientId === a.clientId || p.forClientId === a.clientId) && p.date === a.date
        && typeof a.prixXof === 'number' && rituelDeLaPiece(p) === a.prixXof);
      if (candidates.length === 1) {
        const p = candidates[0];
        piecesVues.add(p.id);
        out.push({
          ...base, pieceId: p.id, numero: p.number, boite: 'pret', priorite: priorite(age, 0), argentXof: 0,
          etats: { rendezVous: 'honore', prestations: 'figees', ticket: 'fige', facture: p.status === 'payée' ? 'soldee' : 'emise', paiement: paiementDeLaPiece(p).etat, rapprochement: rapprochementDeLaPiece(p), transmission: 'sans-objet' },
          probleme: 'Honoré, sa facture n’est reliée à rien',
          trouve: [`${p.number ?? p.id} : même cliente, même jour, même prix (${francsDits(rituelDeLaPiece(p))})`],
          proposition: 'Grenat relie la facture au rendez-vous.',
          gesteSur: { genre: 'relier-la-piece', cle: `relier:${a.id}`, rdvId: a.id, pieceId: p.id, dit: `${p.number ?? p.id} est la sienne ; la relier.` },
          manque: [],
        });
        continue;
      }
      if (!((a.prixXof ?? 0) > 0 || recu > 0)) continue; // une venue sans prix ni argent : rien à encaisser (une séance de suite, un geste)
      if (tranchees.has(`sans-facture:${a.id}`)) continue;
      /* « Confirmer ce prix » (la direction) : le prix relu devient sûr, Opale émet. */
      const surete = tranchees.has(`prix-confirme:${a.id}`) ? { sur: true, pourquoi: ['Prix confirmé par la direction'] } : prixEstSur(a, fiche);
      const argent = a.prixXof ?? recu;
      const etats: SeptEtats = {
        rendezVous: 'honore', prestations, ticket: surete.sur ? 'pret' : 'douteux', facture: 'aucune',
        paiement: recu > 0 ? (reste === 0 ? 'complet' : 'partiel') : 'rien', rapprochement: 'sans-objet', transmission: 'sans-objet',
      };
      if (candidates.length > 1) {
        out.push({
          ...base, etats: { ...etats, ticket: 'douteux' }, boite: 'arbitrage', priorite: priorite(age, argent), argentXof: argent,
          probleme: `Honoré sans facture reliée : ${candidates.length} factures pourraient être la sienne`,
          trouve: candidates.map((p) => `${p.number ?? p.id} du ${p.date ?? '?'}, ${francsDits(rituelDeLaPiece(p))}`),
          proposition: 'Dire laquelle est la sienne, ou aucune.',
          decision: { genre: 'trancher', dit: 'Quelle facture est la sienne ?' }, cleDeDecision: `sans-facture:${a.id}`, manque: [],
        });
        continue;
      }
      if (surete.sur) {
        out.push({
          ...base, etats, boite: 'pret', priorite: priorite(age, argent), argentXof: argent,
          probleme: 'Honoré sans facture',
          trouve: [`Prix ${a.prixFige ? 'figé' : 'du tarif'} : ${francsDits(a.prixXof ?? 0)}`, ...surete.pourquoi, recu > 0 ? `${francsDits(recu)} déjà reçus au Carnet` : 'rien reçu'],
          proposition: `Émettre la facture à ${francsDits(a.prixXof ?? 0)}${recu > 0 ? `, avec ses ${francsDits(recu)} reçus` : ''}.`,
          gesteSur: { genre: 'emettre-la-facture', cle: `facture:${a.id}`, rdvId: a.id, montantXof: a.prixXof ?? 0, dit: `${a.date} ${base.heure ?? ''} : honoré sans facture, prix sûr ; émettre la facture à ${francsDits(a.prixXof ?? 0)}.` },
          manque: [],
        });
      } else {
        out.push({
          ...base, etats, boite: 'arbitrage', priorite: priorite(age, argent), argentXof: argent,
          probleme: 'Honoré sans facture, prix à trancher',
          trouve: surete.pourquoi.concat(recu > 0 ? [`${francsDits(recu)} déjà reçus au Carnet`] : []),
          proposition: 'Dire le prix, ou confirmer celui du rendez-vous ; Opale émet ensuite.',
          decision: { genre: 'prix', dit: 'Quel prix pour cette venue ?', options: [typeof a.prixXof === 'number' ? `Celui du rendez-vous, ${francsDits(a.prixXof)}` : 'Celui du tarif', 'Un autre prix'] },
          cleDeDecision: `prix-confirme:${a.id}`, manque: ['un prix sûr'],
        });
      }
      continue;
    }

    /* Honoré avec pièce(s). */
    if (leurs.length > 1 && !tranchees.has(`deux-factures:${a.id}`)) {
      out.push({
        ...base, boite: 'arbitrage', priorite: priorite(age, leurs.reduce((s, p) => s + resteDeLaPiece(p), 0)), argentXof: leurs.reduce((s, p) => s + totalDeLaPiece(p), 0),
        etats: { rendezVous: 'honore', prestations, ticket: 'fige', facture: 'plusieurs', paiement: 'sans-objet', rapprochement: 'sans-objet', transmission: 'sans-objet' },
        probleme: `${leurs.length} factures pour un seul rendez-vous`,
        trouve: leurs.map((p) => `${p.number ?? p.id} : ${francsDits(totalDeLaPiece(p))}, reste ${francsDits(resteDeLaPiece(p))}`),
        proposition: 'Rassembler les pièces, ou dire laquelle est de trop.',
        decision: { genre: 'trancher', dit: 'Laquelle garder ?' }, cleDeDecision: `deux-factures:${a.id}`, manque: [],
      });
      continue;
    }
    const p = piece;
    const paiement = paiementDeLaPiece(p);
    const facture: EtatFacture = p.status === 'brouillon' ? 'brouillon' : p.status === 'payée' || (paiement.etat === 'complet' && p.status !== 'brouillon') ? 'soldee' : 'emise';
    const transmission = etatDeLaTransmission(p, { fiche, payeuse: ficheDe(p.clientId), envois: f.envois, aujourdhui: f.aujourdhui, rattrapageJours: rattrapage });
    const etats: SeptEtats = { rendezVous: 'honore', prestations, ticket: 'fige', facture, paiement: paiement.etat, rapprochement: rapprochementDeLaPiece(p), transmission: transmission.etat };
    const contradictions: string[] = [];
    const clesDesContradictions: string[] = [];
    if (typeof a.prixXof === 'number' && rituelDeLaPiece(p) !== a.prixXof && !tranchees.has(`prix:${a.id}`)) clesDesContradictions.push(`prix:${a.id}`);
    if (typeof a.prixXof === 'number' && rituelDeLaPiece(p) !== a.prixXof && !tranchees.has(`prix:${a.id}`)) contradictions.push(`prix différent : ${francsDits(a.prixXof)} au rendez-vous, ${francsDits(rituelDeLaPiece(p))} sur ${p.number ?? 'la facture'}`);
    const surLaPiece = argentDuRituelSurLaPiece(p);
    const auCarnet = argentDuCarnet(a);
    if (surLaPiece !== auCarnet && !tranchees.has(`argent:${a.id}`)) clesDesContradictions.push(`argent:${a.id}`);
    if (surLaPiece !== auCarnet && !tranchees.has(`argent:${a.id}`)) contradictions.push(`argent différent : ${francsDits(auCarnet)} au Carnet, ${francsDits(surLaPiece)} sur ${p.number ?? 'la facture'}`);
    if (contradictions.length) {
      out.push({
        ...base, etats, boite: 'arbitrage', priorite: priorite(age, paiement.resteXof), argentXof: Math.max(paiement.resteXof, Math.abs(surLaPiece - auCarnet)),
        probleme: contradictions.length > 1 ? 'Le rendez-vous et la facture ne disent pas la même chose' : contradictions[0].replace(/^./, (x) => x.toUpperCase()),
        trouve: contradictions, proposition: 'Dire lequel a raison ; Opale aligne l’autre.',
        decision: { genre: 'trancher', dit: 'Le Carnet ou la facture ?' }, cleDeDecision: clesDesContradictions[0], manque: [],
      });
      continue;
    }
    if (facture === 'brouillon') {
      const surete = tranchees.has(`prix-confirme:${a.id}`) ? { sur: true, pourquoi: ['Prix confirmé par la direction'] } : prixEstSur(a, fiche);
      out.push({
        ...base, etats, boite: surete.sur ? 'pret' : 'arbitrage', priorite: priorite(age, totalDeLaPiece(p)), argentXof: totalDeLaPiece(p),
        probleme: `${p.number ?? 'Sa facture'} est encore un brouillon`,
        trouve: [`${francsDits(totalDeLaPiece(p))} sur le brouillon`, ...surete.pourquoi],
        proposition: surete.sur ? 'Terminer la facture au prix du rendez-vous.' : 'Dire le prix, puis terminer la facture.',
        ...(surete.sur ? { gesteSur: { genre: 'emettre-la-facture', cle: `facture:${a.id}`, rdvId: a.id, montantXof: totalDeLaPiece(p), dit: `${p.number ?? p.id} : brouillon au prix sûr ; la terminer.` } } : { decision: { genre: 'prix', dit: 'Quel prix ?', options: [`Celui du brouillon, ${francsDits(totalDeLaPiece(p))}`, 'Un autre prix'] }, cleDeDecision: `prix-confirme:${a.id}` }),
        manque: surete.sur ? [] : ['un prix sûr'],
      });
      continue;
    }
    if (paiement.etat === 'a-verifier') {
      out.push({
        ...base, etats, boite: 'a-verifier', priorite: priorite(age, paiement.signaleXof), argentXof: paiement.signaleXof,
        probleme: `${francsDits(paiement.signaleXof)} signalés, pas encore prouvés`,
        trouve: signalesEnAttente(p).map((s) => `${francsDits(Number(s.amountXof) || 0)} par ${s.method ?? '?'}${s.reference ? ` · réf. ${s.reference}` : ' · sans référence'}`),
        proposition: 'Vérifier l’entrée d’argent ; confirmer ou refuser. Une capture seule ne suffit pas.',
        decision: { genre: 'verifier-le-paiement', dit: 'L’argent est-il entré ?' }, manque: ['la preuve du virement'],
      });
      continue;
    }
    if (paiement.etat === 'trop-percu' && !tranchees.has(`trop-percu:${a.id}`)) {
      out.push({
        ...base, etats, boite: 'arbitrage', priorite: priorite(age, 0), argentXof: 0,
        probleme: 'Plus reçu que facturé', trouve: [`${francsDits(totalDeLaPiece(p))} facturés, ${francsDits(versementsDeLaPiece(p).reduce((s, v) => s + (Number(v.amountXof) || 0), 0))} reçus`],
        proposition: 'Un pourboire mal rangé, ou un avoir à poser : la direction dit.', decision: { genre: 'trancher', dit: 'Pourboire, avoir, ou erreur ?' }, cleDeDecision: `trop-percu:${a.id}`, manque: [],
      });
      continue;
    }
    if (transmission.etat === 'a-transmettre') {
      out.push({
        ...base, etats, boite: 'pret', priorite: priorite(age, 0), argentXof: 0,
        probleme: 'Réglée, le reçu n’est pas parti', trouve: [transmission.dit],
        proposition: 'Le reçu part par la salle d’attente.',
        gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, rdvId: a.id, papier: 'recu', montantXof: totalDeLaPiece(p), dit: `${p.number ?? p.id} : le reçu part par la salle.` },
        manque: [],
      });
      continue;
    }
    if (transmission.etat === 'a-autoriser') {
      const papier = transmission.papier ?? 'facture';
      out.push({
        ...base, etats, boite: paiement.resteXof > 0 ? 'a-transmettre' : 'a-transmettre', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof,
        probleme: papier === 'facture' ? `Facture à régler non transmise, ${francsDits(paiement.resteXof)} dus` : 'Réglée, reçu jamais parti',
        trouve: [transmission.dit],
        proposition: papier === 'facture' ? 'Envoyer la facture à la cliente (votre oui, règle du 14 novembre).' : 'Envoyer le reçu, même tard (votre oui).',
        gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, rdvId: a.id, papier, montantXof: papier === 'facture' ? paiement.resteXof : totalDeLaPiece(p), dit: `${p.number ?? p.id} : ${papier === 'facture' ? 'la facture' : 'le reçu'} part par la salle, sur votre oui.` },
        decision: { genre: 'autoriser-le-papier', dit: 'Envoyer ?' }, manque: ['votre oui'],
      });
      continue;
    }
    if (paiement.resteXof > 0) {
      out.push({
        ...base, etats, boite: 'a-recouvrer', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof,
        probleme: `${francsDits(paiement.resteXof)} restent dus`, trouve: [`Facture ${p.number ?? p.id} ${transmission.etat === 'transmise' ? 'transmise' : transmission.dit}`],
        proposition: 'Faire le point avec elle (relances, plan).', manque: ['son règlement'],
      });
      continue;
    }
    out.push({ ...base, etats, boite: 'fait', priorite: 0, argentXof: 0, probleme: '', trouve: [], proposition: '', manque: [] });
  }

  /* ── LES PIÈCES SANS RENDEZ-VOUS (ventes libres, factures à part) ─────── */
  for (const p of pieces) {
    if (piecesVues.has(p.id) || !estFacture(p) || !p.date) continue;
    const age = joursEntre(p.date, f.aujourdhui);
    if (age < 0) continue;
    const paiement = paiementDeLaPiece(p);
    const fiche = ficheDe(p.forClientId ?? p.clientId);
    const transmission = etatDeLaTransmission(p, { fiche, payeuse: ficheDe(p.clientId), envois: f.envois, aujourdhui: f.aujourdhui, rattrapageJours: rattrapage });
    const reference = `enc:piece:${p.id}`;
    const base = { reference, genre: 'piece' as const, pieceId: p.id, numero: p.number, clientId: p.clientId, jour: p.date, fait: faitsDe(reference) };
    const facture: EtatFacture = p.status === 'brouillon' ? 'brouillon' : paiement.etat === 'complet' || p.status === 'payée' ? 'soldee' : 'emise';
    const etats: SeptEtats = { rendezVous: 'sans-rendez-vous', prestations: 'figees', ticket: 'fige', facture, paiement: paiement.etat, rapprochement: rapprochementDeLaPiece(p), transmission: transmission.etat };
    if (facture === 'brouillon') {
      if (age > horizon) continue;
      out.push({ ...base, etats, boite: 'attend', priorite: priorite(age, totalDeLaPiece(p)), argentXof: totalDeLaPiece(p), probleme: `${p.number ?? 'Une facture'} est restée brouillon`, trouve: [`${francsDits(totalDeLaPiece(p))}, du ${p.date}`], proposition: 'La terminer, ou l’effacer si elle ne vaut plus.', decision: { genre: 'trancher', dit: 'Terminer ou effacer ?' }, manque: [] });
      continue;
    }
    if (paiement.etat === 'a-verifier') {
      out.push({ ...base, etats, boite: 'a-verifier', priorite: priorite(age, paiement.signaleXof), argentXof: paiement.signaleXof, probleme: `${francsDits(paiement.signaleXof)} signalés, pas encore prouvés`, trouve: signalesEnAttente(p).map((s) => `${francsDits(Number(s.amountXof) || 0)} par ${s.method ?? '?'}${s.reference ? ` · réf. ${s.reference}` : ''}`), proposition: 'Vérifier l’entrée d’argent ; confirmer ou refuser.', decision: { genre: 'verifier-le-paiement', dit: 'L’argent est-il entré ?' }, manque: ['la preuve'] });
      continue;
    }
    if (transmission.etat === 'a-transmettre' && age <= horizon) {
      out.push({ ...base, etats, boite: 'pret', priorite: priorite(age, 0), argentXof: 0, probleme: 'Réglée, le reçu n’est pas parti', trouve: [transmission.dit], proposition: 'Le reçu part par la salle d’attente.', gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, papier: 'recu', montantXof: totalDeLaPiece(p), dit: `${p.number ?? p.id} : le reçu part par la salle.` }, manque: [] });
      continue;
    }
    if (transmission.etat === 'a-autoriser' && (paiement.resteXof > 0 || age <= horizon)) {
      const papier = transmission.papier ?? 'facture';
      out.push({ ...base, etats, boite: 'a-transmettre', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof, probleme: papier === 'facture' ? `Facture à régler non transmise, ${francsDits(paiement.resteXof)} dus` : 'Réglée, reçu jamais parti', trouve: [transmission.dit], proposition: papier === 'facture' ? 'Envoyer la facture (votre oui).' : 'Envoyer le reçu, même tard (votre oui).', gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, papier, montantXof: papier === 'facture' ? paiement.resteXof : totalDeLaPiece(p), dit: `${p.number ?? p.id} : le papier part par la salle, sur votre oui.` }, decision: { genre: 'autoriser-le-papier', dit: 'Envoyer ?' }, manque: ['votre oui'] });
      continue;
    }
    if (paiement.resteXof > 0) {
      out.push({ ...base, etats, boite: 'a-recouvrer', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof, probleme: `${francsDits(paiement.resteXof)} restent dus`, trouve: [`Facture ${p.number ?? p.id}, ${transmission.etat === 'transmise' ? 'transmise' : transmission.dit}`], proposition: 'Faire le point avec elle.', manque: ['son règlement'] });
    }
  }

  /* ── LES DEVIS ACCEPTÉS SANS SUITE ────────────────────────────────────── */
  for (const p of pieces) {
    if (!estDevis(p) || !p.date) continue;
    if (p.status !== 'acceptée' && p.status !== 'confirmé') continue;
    const age = joursEntre(p.date, f.aujourdhui);
    if (age < 0 || age > horizon) continue;
    const aSonRdv = !!p.apptId && rdvs.some((a) => a.id === p.apptId && a.status !== 'annulé');
    const rdvParDevis = rdvs.find((a) => (a as RdvLu & { devisId?: string }).devisId === p.id && a.status !== 'annulé');
    if (aSonRdv || rdvParDevis) continue;
    const reference = `enc:devis:${p.id}`;
    out.push({
      reference, genre: 'devis', pieceId: p.id, numero: p.number, clientId: p.clientId, jour: p.date, fait: faitsDe(reference),
      etats: { rendezVous: 'sans-rendez-vous', prestations: 'prevues', ticket: 'pret', facture: 'aucune', paiement: 'rien', rapprochement: 'sans-objet', transmission: 'sans-objet' },
      boite: 'attend', priorite: priorite(age, totalDeLaPiece(p)), argentXof: totalDeLaPiece(p),
      probleme: `Devis ${p.status === 'confirmé' ? 'confirmé' : 'accepté'} sans rendez-vous`,
      trouve: [`${p.number ?? p.id} : ${francsDits(totalDeLaPiece(p))}, ${p.status} le ${p.date}`],
      proposition: 'Lui proposer sa place (Opale, par WhatsApp), ou poser le rendez-vous.',
      decision: { genre: 'trancher', dit: 'Poser le rendez-vous ?' }, manque: ['une date'],
    });
  }

  /* ── LES COLLECTES SANS PIÈCE ─────────────────────────────────────────── */
  for (const c of f.collectes ?? []) {
    const jour = c.le.slice(0, 10);
    const age = joursEntre(jour, f.aujourdhui);
    const reference = `enc:collecte:${c.id}`;
    const candidates = pieces.filter((p) => estFacture(p) && p.status !== 'brouillon' && (!c.clientId || p.clientId === c.clientId || p.forClientId === c.clientId) && resteDeLaPiece(p) === c.montantXof);
    out.push({
      reference, genre: 'collecte', clientId: c.clientId, jour, fait: faitsDe(reference),
      etats: { rendezVous: 'sans-rendez-vous', prestations: 'inconnues', ticket: 'absent', facture: 'aucune', paiement: 'complet', rapprochement: 'a-rapprocher', transmission: 'sans-objet' },
      boite: 'a-verifier', priorite: priorite(age, c.montantXof), argentXof: c.montantXof,
      probleme: `${francsDits(c.montantXof)} reçus par ${c.moyen}, sans pièce`,
      trouve: [`Reçu le ${jour}${c.reference ? ` · réf. ${c.reference}` : ''}${c.clientId ? '' : ' · payeuse non identifiée'}`, ...(candidates.length ? [`${candidates.length === 1 ? 'Une facture a' : `${candidates.length} factures ont`} exactement ce reste : ${candidates.map((p) => p.number ?? p.id).join(', ')}`] : [])],
      proposition: candidates.length === 1 ? `Ranger sur ${candidates[0].number ?? candidates[0].id} (votre oui : un paiement ne se rapproche jamais seul).` : 'Dire à quelle pièce cet argent appartient, ou « pas à elle ».',
      decision: { genre: 'ranger-la-collecte', dit: 'Sur quelle pièce ?' }, manque: ['la pièce'],
    });
  }

  return out.sort((x, y) => y.priorite - x.priorite || x.jour.localeCompare(y.jour) || x.reference.localeCompare(y.reference));
}

/* ── LES BOÎTES, COMPTÉES ───────────────────────────────────────────────── */

export type CompteDeBoite = { boite: Boite; n: number; argentXof: number };

export function comptesDesBoites(dossiers: readonly DossierDEncaissement[]): CompteDeBoite[] {
  return BOITES.map(({ k }) => {
    const siens = dossiers.filter((d) => d.boite === k);
    return { boite: k, n: siens.length, argentXof: siens.reduce((s, d) => s + d.argentXof, 0) };
  });
}

/** Les dossiers qu'un seul oui valide ensemble : ceux de la boîte « prêt »
    qui portent un geste sûr (phase F : « Permets de valider en groupe les
    dossiers complets et conformes »). Un dossier prêt qui attend une main
    (la réponse de l'équipe à appliquer) n'en est pas. */
export const dossiersAValiderEnGroupe = (dossiers: readonly DossierDEncaissement[]): DossierDEncaissement[] =>
  dossiers.filter((d) => d.boite === 'pret' && !!d.gesteSur && d.gesteSur.genre !== 'demander-a-l-equipe');

/** Ce qu'Opale fait SEULE, sans attendre : les gestes de Grenat (honoré,
    relier, le reçu du jour) et la question à l'équipe. Jamais l'émission
    d'une facture tant que le niveau « en carte » tient (choix O03 : la
    direction peut passer l'émission « seule » depuis la charte). */
export function gestesSeule(dossiers: readonly DossierDEncaissement[], o: { emissionSeule: boolean }): GesteDuBureau[] {
  const out: GesteDuBureau[] = [];
  for (const d of dossiers) {
    const g = d.gesteSur;
    if (!g) continue;
    if (d.boite === 'a-transmettre') continue; // la règle du 14 novembre
    if (g.genre === 'emettre-la-facture' && !o.emissionSeule) continue;
    out.push(g);
  }
  return out;
}

/* ── LE RAPPORT DU SOIR ─────────────────────────────────────────────────── */

const nombreDitDuBureau = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;

/** « Bureau d'Opale : 4 dossiers prêts (2 factures à émettre, 2 reçus),
    3 arbitrages, 32 attendent l'équipe, 47 soldes à recouvrer
    (1 657 000 F). » Des nombres, jamais une cliente. */
export function rapportDuSoir(dossiers: readonly DossierDEncaissement[], faitsDuJour: number): string {
  const c = Object.fromEntries(comptesDesBoites(dossiers).map((x) => [x.boite, x])) as Record<Boite, CompteDeBoite>;
  const morceaux: string[] = [];
  if (faitsDuJour) morceaux.push(`${nombreDitDuBureau(faitsDuJour, 'geste fait', 'gestes faits')} aujourd’hui`);
  if (c.pret.n) morceaux.push(`${nombreDitDuBureau(c.pret.n, 'dossier prêt', 'dossiers prêts')} à valider`);
  if (c.arbitrage.n) morceaux.push(nombreDitDuBureau(c.arbitrage.n, 'arbitrage', 'arbitrages'));
  if (c.attend.n) morceaux.push(`${c.attend.n} ${c.attend.n > 1 ? 'attendent' : 'attend'} une réponse`);
  if (c['a-verifier'].n) morceaux.push(`${nombreDitDuBureau(c['a-verifier'].n, 'paiement à vérifier', 'paiements à vérifier')} (${francsDits(c['a-verifier'].argentXof)})`);
  if (c['a-transmettre'].n) morceaux.push(`${nombreDitDuBureau(c['a-transmettre'].n, 'papier', 'papiers')} à transmettre sur votre oui`);
  if (c['a-recouvrer'].n) morceaux.push(`${nombreDitDuBureau(c['a-recouvrer'].n, 'solde à recouvrer', 'soldes à recouvrer')} (${francsDits(c['a-recouvrer'].argentXof)})`);
  if (!morceaux.length) return 'Bureau d’Opale : tout est en ordre.';
  return `Bureau d’Opale : ${morceaux.join(', ')}.`;
}

/** UN GESTE SÛR VAUT-IL ENCORE ? Relu sur les faits frais, juste avant
    d'écrire : la même règle que Grenat (`gesteToujoursValable`). */
export function gesteDuBureauToujoursValable(g: GesteDuBureau, f: FaitsDuBureau): boolean {
  const dossiers = dossiersDuBureau(f);
  /* L'état dit par la direction (le garde-fou) vaut tant que le dossier est à l'arbitrage « venue » : le rendez-vous est encore sans état. */
  if (g.genre === 'noter-l-etat' && g.parLaDirection) return dossiers.some((d) => d.rdvId === g.rdvId && d.boite === 'arbitrage' && d.decision?.genre === 'venue');
  return dossiers.some((d) => d.gesteSur?.cle === g.cle && d.gesteSur.genre === g.genre
    && (g.genre !== 'relier-la-piece' || (d.gesteSur.genre === 'relier-la-piece' && d.gesteSur.pieceId === g.pieceId)));
}

/** LES QUESTIONS D'UN PASSAGE, LIMITÉES : au plus `max` par personne (le maître
    du rendez-vous), les plus récentes d'abord ; les autres attendent l'heure
    suivante et disent pourquoi. Les gestes qui ne sont pas des questions
    passent tels quels, dans l'ordre. */
export function questionsAPoser<G extends { genre: string; cle: string; rdvId?: string }>(
  gestes: readonly G[], o: { maitreDe: (rdvId: string) => string | undefined; jourDe?: (rdvId: string) => string | undefined; max?: number },
): { gardes: G[]; ecartes: { geste: G; pourquoi: string }[] } {
  const max = o.max ?? QUESTIONS_PAR_PERSONNE_ET_PASSAGE;
  const questions = gestes.filter((g) => g.genre === 'demander-a-l-equipe' && !!g.rdvId);
  const ordre = [...questions].sort((x, y) => (o.jourDe?.(y.rdvId!) ?? '').localeCompare(o.jourDe?.(x.rdvId!) ?? ''));
  const parPersonne = new Map<string, number>();
  const gardees = new Set<G>();
  const ecartes: { geste: G; pourquoi: string }[] = [];
  for (const g of ordre) {
    const qui = o.maitreDe(g.rdvId!) ?? '';
    const n = parPersonne.get(qui) ?? 0;
    if (n >= max) { ecartes.push({ geste: g, pourquoi: `${max} questions déjà à cette personne ce passage ; la sienne attend l’heure suivante` }); continue; }
    parPersonne.set(qui, n + 1);
    gardees.add(g);
  }
  return { gardes: gestes.filter((g) => g.genre !== 'demander-a-l-equipe' || gardees.has(g)), ecartes };
}
/* ⟨/bureau-d-opale⟩ */

/* ⟨le-caissier⟩ */
export const VERSION_DU_CAISSIER = '2026-11-14-b';

/** Le caissier passe toutes les cinq minutes (le cron de 0207). */
export const RYTHME_DU_CAISSIER_MIN = 5;
/** Le comptoir est prévenu quinze minutes après la fin prévue d'un rituel où rien n'est encaissé. */
export const COMPTOIR_PREVENU_APRES_MIN = 15;
/** Le reçu d'une pièce payée part quand la pièce n'a plus bougé depuis quinze minutes. */
export const RECU_APRES_MIN = 15;
/** Un rendez-vous saisi depuis moins de quinze minutes n'est pas suivi : une main est dessus. */
export const SAISI_IL_Y_A_MOINS_DE_MIN = 15;
/** La clé du document où le caissier note « comptoir prévenu », par maison et par jour. */
export const cleDesPrevenus = (branche: string, jour: string): string => `caissier:${branche}:${jour}`;

/** Les réglages du caissier (`mnd_settings.caissier`) : allumé par défaut. */
export type ReglagesDuCaissier = { actif: boolean };

export function reglagesDuCaissier(brut: unknown): ReglagesDuCaissier {
  const r = (brut && typeof brut === 'object' ? brut : {}) as { actif?: unknown };
  return { actif: r.actif !== false };
}

/** LA MARQUE DU CAISSIER : le comptoir prévenu, et quand. Depuis le 14
    novembre 2026 au soir, elle vit dans le document `cleDesPrevenus` ; les
    lignes d'avant la portent encore sur le rendez-vous (lue, jamais écrite). */
export type MarqueDuCaissier = { demandeLe?: string };

/** Ce que le caissier lit d'un rendez-vous, en plus de ce que lit la clôture. */
export type RdvDuCaissier = RdvLu & { offertPar?: string; termineParElle?: unknown; caissier?: MarqueDuCaissier | null };
/** Une fiche, et la case « Passe au comptoir ». */
export type FicheDuCaissier = FicheLue & { passeAuComptoir?: boolean };
/** Une pièce, et l'heure de sa dernière écriture (`updated_at` de la base). */
export type PieceDuCaissier = PieceLue & { modifieeLe?: string };

export type FaitsDuCaissier = {
  jour: string;
  maintenantMs: number;
  /** Les constats de la clôture du même instant (`clotureDuJour(...).rdvs`). */
  constats: readonly ConstatDuRdv[];
  rdvs: readonly RdvDuCaissier[];
  fiches: readonly FicheDuCaissier[];
  pieces: readonly PieceDuCaissier[];
  reglages: ReglagesDuCaissier;
  /** Les rendez-vous déjà dits au comptoir ce jour : identifiant → instant (le document `cleDesPrevenus`). */
  prevenus?: Readonly<Record<string, string>>;
};

export type DecisionDuCaissier = { genre: 'prevenir-le-comptoir'; cle: string; rdvId: string; titre: string; corps: string };

/** LA FACTURE PEUT-ELLE PARTIR QUAND LA DIRECTION L'AUTORISE ? `null` : oui ;
    sinon pourquoi pas, en clair. La destinataire est celle de la clôture : la
    payeuse si elle a un numéro, sinon la cliente du rituel. */
export function pourquoiPasDeFacture(a: RdvDuCaissier, fiches: readonly FicheDuCaissier[]): string | null {
  const soignee = fiches.find((x) => x.id === a.clientId);
  const payeuse = a.offertPar ? fiches.find((x) => x.id === a.offertPar) : soignee;
  const destinataire = payeuse?.aUnNumero ? payeuse : soignee;
  if (!soignee || !destinataire) return 'sans fiche';
  if (destinataire.sansPapiersWa) return 'pas de facture par WhatsApp (sa fiche le dit)';
  if (!destinataire.aUnNumero) return 'pas de numéro sur sa fiche';
  return null;
}

/** CE QU'IL FAUT SAVOIR AVANT D'AUTORISER, en clair (rien ne l'empêche). */
export function aSavoirAvantDEnvoyer(a: RdvDuCaissier, fiches: readonly FicheDuCaissier[]): string[] {
  const soignee = fiches.find((x) => x.id === a.clientId);
  const payeuse = a.offertPar ? fiches.find((x) => x.id === a.offertPar) : undefined;
  const dits: string[] = [];
  if (soignee?.passeAuComptoir || payeuse?.passeAuComptoir) dits.push('elle règle d’habitude au comptoir');
  if ((Number(a.depositXof) || 0) > 0 && !a.depositConfirmed) dits.push('un acompte attend d’être vérifié');
  if (argentDuCarnet(a) + acompteRecu(a) > 0) dits.push('une partie est déjà encaissée');
  return dits;
}

/** LA NOTIFICATION DU COMPTOIR : des initiales et un montant, jamais un nom. */
export function notificationDuComptoir(c: Pick<ConstatDuRdv, 'qui' | 'finDite'>, resteXof: number): { titre: string; corps: string } {
  return {
    titre: `À encaisser · ${c.qui || 'une cliente'}`,
    corps: `Fini vers ${c.finDite} · ${francsDits(resteXof)}. Encaissez-la ; sa facture ne part qu’avec l’accord de la direction (La journée).`,
  };
}

/** Le rituel que le caissier suit : passé, encore « confirmé », un reste dû,
    et pas terminé par elle (sa porte a déjà prévenu l'équipe et écrit sa pièce). */
function suivi(c: ConstatDuRdv, f: FaitsDuCaissier): { a: RdvDuCaissier; reste: number } | null {
  if (c.etat !== 'a-encaisser') return null;
  const a = f.rdvs.find((r) => r.id === c.id);
  if (!a || a.status !== 'confirmé' || a.termineParElle) return null;
  /* Saisi depuis moins de quinze minutes : une main est dessus (le 14 novembre 2026, 21 h 05). */
  const saisi = Date.parse(a.creeLe ?? '');
  if (Number.isFinite(saisi) && f.maintenantMs - saisi < SAISI_IL_Y_A_MOINS_DE_MIN * 60_000) return null;
  const reste = resteDuRdv(a);
  return typeof reste === 'number' && reste > 0 ? { a, reste } : null;
}

/** ② : CE QUE LE CAISSIER DÉCIDE À CE PASSAGE. Seulement le jour même (un
    jour passé est l'affaire de la clôture et de la direction). */
export function decisionsDuCaissier(f: FaitsDuCaissier): DecisionDuCaissier[] {
  if (!f.reglages.actif) return [];
  const ici = aCotonouLe(f.maintenantMs);
  if (ici.jour !== f.jour) return [];
  const sorties: DecisionDuCaissier[] = [];
  for (const c of f.constats) {
    const s = suivi(c, f);
    if (!s || prevenuLe(s.a, f)) continue;
    if (ici.minutes < c.finMin + COMPTOIR_PREVENU_APRES_MIN) continue;
    sorties.push({ genre: 'prevenir-le-comptoir', cle: `comptoir:${s.a.id}`, rdvId: s.a.id, ...notificationDuComptoir(c, s.reste) });
  }
  return sorties;
}

/** Le moment où le comptoir a été prévenu : le document du jour, sinon la marque d'avant sur la ligne. */
function prevenuLe(a: RdvDuCaissier, f: FaitsDuCaissier): string | undefined {
  return f.prevenus?.[a.id] ?? a.caissier?.demandeLe;
}

/** ① LE SEUL GESTE DE LA CLÔTURE QUE LE CAISSIER FAIT ENTRE DEUX CLÔTURES :
    déposer le reçu d'une pièce payée qui n'a plus bougé depuis quinze
    minutes (une ligne de salle, jamais une écriture sur le rendez-vous ni sur
    la pièce). Honorer et relier : aux clôtures de 15 h et 19 h seulement
    (14 novembre 2026). Une facture à régler : JAMAIS (la direction
    l'autorise). */
export function gesteDuCaissier(g: GesteSur, f: FaitsDuCaissier): boolean {
  if (!f.reglages.actif) return false;
  const ici = aCotonouLe(f.maintenantMs);
  if (ici.jour !== f.jour) return false;
  if (g.genre !== 'envoyer-le-papier' || g.papier !== 'recu') return false;
  const p = f.pieces.find((x) => x.id === g.pieceId);
  const calme = Date.parse(p?.modifieeLe ?? '');
  return !!p && Number.isFinite(calme) && f.maintenantMs - calme >= RECU_APRES_MIN * 60_000;
}

/** CE QUE L'ÉCRAN DIT DU CAISSIER, rendez-vous par rendez-vous (La journée). */
export type LigneDuCaissier = {
  rdvId: string; qui: string; heure: string; finDite: string;
  etat: 'a-venir' | 'prevenu' | 'facture-partie' | 'honore-seul';
  dit: string;
  /** La facture peut partir quand la direction l'autorise. */
  peutEnvoyer: boolean;
  /** Ce qu'il faut savoir avant d'autoriser. */
  aSavoir: string[];
};

export function lignesDuCaissier(f: FaitsDuCaissier & { facturesParties?: ReadonlySet<string> }): LigneDuCaissier[] {
  const lignes: LigneDuCaissier[] = [];
  const heureDe = (iso?: string): string => {
    const ms = Date.parse(iso ?? '');
    return Number.isFinite(ms) ? heureEnClair(aCotonouLe(ms).minutes) : '';
  };
  for (const c of f.constats) {
    const a = f.rdvs.find((r) => r.id === c.id);
    if (!a) continue;
    const base = { rdvId: a.id, qui: c.qui, heure: c.heure, finDite: c.finDite };
    const honore = a.honoreParGrenat as { le?: string; moment?: string } | null | undefined;
    if (honore?.moment === 'caisse') {
      lignes.push({ ...base, etat: 'honore-seul', dit: `Réglé en entier : passé honoré seul à ${heureDe(honore.le)}.`, peutEnvoyer: false, aSavoir: [] });
      continue;
    }
    const s = suivi(c, f);
    if (!s) continue;
    if (c.pieceId && f.facturesParties?.has(c.pieceId)) {
      lignes.push({ ...base, etat: 'facture-partie', dit: 'Sa facture est partie sur son WhatsApp, avec son bouton de règlement.', peutEnvoyer: false, aSavoir: [] });
      continue;
    }
    const pourquoiPas = pourquoiPasDeFacture(s.a, f.fiches);
    const le = prevenuLe(s.a, f);
    const prevenu = le ? `Comptoir prévenu à ${heureDe(le)}` : `Le comptoir sera prévenu vers ${heureEnClair(c.finMin + COMPTOIR_PREVENU_APRES_MIN)}`;
    const suite = pourquoiPas ? `sa facture ne peut pas partir (${pourquoiPas})` : 'sa facture attend votre « Envoyer »';
    lignes.push({ ...base, etat: le ? 'prevenu' : 'a-venir', dit: `${prevenu} ; ${francsDits(s.reste)} à encaisser, ${suite}.`,
      peutEnvoyer: !pourquoiPas, aSavoir: aSavoirAvantDEnvoyer(s.a, f.fiches) });
  }
  return lignes;
}
/* ⟨/le-caissier⟩ */

/* ══ L'ÉQUILIBRE DU DIRIGEANT (15 décembre 2026), recopié à l'identique de
   src/shared/equilibre-du-dirigeant-pur.ts : les deux axes d'une dépense (d'où
   vient l'argent, où il va vraiment) et le classement que Grenat propose à la
   clôture de 19 h. Le banc verifie-l-equilibre-du-dirigeant compare la copie à
   l'original, caractère pour caractère. ══ */
/* ⟨equilibre⟩ */

export const VERSION_DE_L_EQUILIBRE = '2026-12-15-d';

/** La clé du document (table `documents`), réservée au souverain (0291). */
export const CLE_DE_L_EQUILIBRE = 'mnd_equilibre_du_dirigeant';

/** Le taux de la dîme quand rien n'est réglé : 10 %. */
export const TAUX_DE_LA_DIME_PAR_DEFAUT = 10;

/** Au-dessous de cette confiance, une dépense attend un mot de la direction. */
export const CONFIANCE_SUFFISANTE = 80;

export type Provenance = 'maison' | 'perso' | 'foyer';
export type Destination = 'maison' | 'foyer' | 'mixte';
export type ParQui = 'Grenat' | 'Opale' | 'direction' | 'regle';

/** Une part d'une dépense mixte : sa destination et sa part en pour cent. Les parts font 100. */
export type PartDuClassement = { destination: 'maison' | 'foyer'; pct: number; motif?: string };

/** LE CLASSEMENT D'UNE DÉPENSE, écrit dans `data.classement` (aucune migration).
    Il se relit toujours : qui l'a posé, quand, avec quelle confiance, et ce
    qu'il remplace (`avant`), pour qu'aucune recatégorisation ne soit muette. */
export type Classement = {
  provenance: Provenance;
  destination: Destination;
  /** Le motif du foyer (École, Santé, Nourriture…), quand la destination est le foyer ou mixte. */
  motif?: string;
  sousMotif?: string;
  parts?: PartDuClassement[];
  parQui: ParQui;
  /** L'instant du classement, ISO. */
  le: string;
  /** 0 à 100. La direction vaut 100. */
  confiance: number;
  /** La règle apprise qui a parlé, s'il y en a une. */
  regleId?: string;
  /** Le classement qu'il remplace, en clair. */
  avant?: { provenance: Provenance; destination: Destination; motif?: string; parQui: ParQui; le: string };
};

/** UNE RÈGLE APPRISE : la direction a tranché une fois, Grenat réemploie. */
export type RegleApprise = {
  id: string;
  /** Les mots-clés, à plat (sans accents, minuscules). Tous doivent être dans le libellé. */
  mots: string[];
  destination: Destination;
  motif?: string;
  parts?: PartDuClassement[];
  apprisLe: string;
  /** Combien de fois elle a servi. */
  fois: number;
};

/** L'estimation de la dîme d'un mois, telle que tenue au fil des jours. */
export type DimeDuMois = {
  /** aaaa-mm */
  mois: string;
  resultatReelXof: number;
  dimeXof: number;
  taux: number;
  /** « estimee » tant que le mois court ; « arretee » à la clôture du mois (lot 2). */
  etat: 'estimee' | 'arretee';
  calculeeLe: string;
  calculeePar: ParQui | string;
  /* Lot 2 (shared/la-dime-pur.ts) : la maison du calcul, l'arrêt (qui, quand,
     l'arrêt d'avant quand la direction arrête de nouveau), le rappel du 1er. */
  branchId?: string;
  arreteeLe?: string;
  arreteePar?: string;
  avant?: { dimeXof: number; resultatReelXof: number; arreteeLe?: string; arreteePar?: string };
  rappelLe?: string;
};

/** LOT 2 · UNE ENVELOPPE DU FOYER : un nom, un rythme, un montant (par mois,
    ou par an pour l'annuel et le saisonnier, mensualisés en provision). */
export type RythmeDEnveloppe = 'mensuel-fixe' | 'mensuel-variable' | 'annuel' | 'saisonnier';
export type EnveloppeDuFoyer = {
  id: string;
  nom: string;
  /** Le motif du foyer qu'elle couvre (pour relire l'observé). */
  motif?: string;
  /** L'argent de poche nommé : le bénéficiaire des prélèvements. */
  pour?: string;
  rythme: RythmeDEnveloppe;
  montantXof: number;
  /** Les mois (1 à 12) où l'annuel ou le saisonnier tombe. */
  moisDuGros?: number[];
  niveau: 'essentielle' | 'equilibre' | 'confort';
};

/** LE DOCUMENT `mnd_equilibre_du_dirigeant` : le taux, les règles apprises, la
    dîme par mois ; au lot 2, les enveloppes du foyer et ce que le versement
    reprend par défaut (la paroisse, le moyen). */
export type EquilibreDuDirigeant = {
  version: 1;
  tauxDime: number;
  regles: RegleApprise[];
  dimes: DimeDuMois[];
  enveloppes?: EnveloppeDuFoyer[];
  paroisse?: string;
  moyen?: string;
};

export const EQUILIBRE_PAR_DEFAUT: EquilibreDuDirigeant = { version: 1, tauxDime: TAUX_DE_LA_DIME_PAR_DEFAUT, regles: [], dimes: [] };

/** Le taux réglé, borné de 0 à 100 ; sinon le défaut. */
export const tauxDeLaDime = (doc: Partial<EquilibreDuDirigeant> | null | undefined): number => {
  const t = Number(doc?.tauxDime);
  return Number.isFinite(t) && t >= 0 && t <= 100 ? t : TAUX_DE_LA_DIME_PAR_DEFAUT;
};

/* ── LES MOTS ─────────────────────────────────────────────────────────────── */

/** Sans accents, en minuscules, l'apostrophe droite. (La même règle que la phrase.) */
export const aPlat = (s: unknown): string => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[’`´]/g, "'").replace(/[  \t]/g, ' ');

export const motsDe = (s: unknown): string[] => aPlat(s).split(/[^a-z0-9]+/).filter(Boolean);

/** LES MOTS DU FOYER et le motif qu'ils disent (les motifs de Maison & Foyer :
    `MOTIFS_FOYER_SEED`). Ce qui n'y est pas ne se devine pas, Grenat demande.

    DEUX SORTES DE MOTS. Les SÛRS ne parlent que de la famille (l'école, la
    crèche, la nounou, le pédiatre, « le foyer ») : ce sont ceux que la phrase
    refusait déjà à l'équipe, et Opale avec elle. Les PROBABLES parlent souvent
    du foyer mais aussi du salon (le marché, les courses, la pharmacie, une
    consultation) : ils ne se lisent foyer que sous la main du souverain, et
    sur une dépense déjà au registre ils ne font qu'une proposition à trancher,
    jamais une charge retirée en silence. */
export const MOTS_DU_FOYER: ReadonlyArray<{ mots: readonly string[]; motif: string; sousMotif?: string; sur: boolean }> = [
  { mots: ['ecole', 'ecoles', 'scolarite', 'scolaire', 'scolaires'], motif: 'École', sousMotif: 'Scolarité', sur: true },
  { mots: ['cantine'], motif: 'École', sousMotif: 'Cantine', sur: true },
  { mots: ['creche', 'garderie', 'nounou'], motif: 'Maison', sousMotif: 'Entretien', sur: true },
  { mots: ['pediatre'], motif: 'Santé', sousMotif: 'Consultation', sur: true },
  { mots: ['pharmacie', 'medicament', 'medicaments'], motif: 'Santé', sousMotif: 'Pharmacie', sur: false },
  { mots: ['medecin', 'docteur', 'hopital', 'clinique', 'consultation'], motif: 'Santé', sousMotif: 'Consultation', sur: false },
  { mots: ['analyses', 'laboratoire'], motif: 'Santé', sousMotif: 'Analyses', sur: false },
  { mots: ['cahiers'], motif: 'École', sousMotif: 'Fournitures', sur: false },
  { mots: ['marche', 'legumes', 'poisson', 'viande', 'riz', 'tomates', 'provisions'], motif: 'Nourriture', sousMotif: 'Marché', sur: false },
  { mots: ['supermarche', 'erevan', 'courses'], motif: 'Nourriture', sousMotif: 'Supermarché', sur: false },
  { mots: ['restaurant', 'resto'], motif: 'Nourriture', sousMotif: 'Restaurant', sur: false },
  { mots: ['enfants', 'maman', 'papa'], motif: 'Divers', sur: false },
  /* En dernier : un motif nommé ailleurs dans la phrase passe devant (« marché,
     caisse du foyer » est de la Nourriture). */
  { mots: ['foyer', 'famille'], motif: 'Divers', sur: true },
];

/** Les mots qui disent « pour la Maison » quand ils accompagnent un mot du foyer
    (« marché pour le salon ») : la Maison l'emporte. */
const MOTS_DE_LA_MAISON = new Set(['salon', 'maison', 'mnd', 'atelier', 'clientes', 'cliente', 'rituel', 'fauteuil']);

/** Les mots souvent MIXTES : Grenat propose moitié-moitié et demande. */
export const MOTS_MIXTES: ReadonlyArray<{ mots: readonly string[]; motif: string }> = [
  { mots: ['carburant', 'essence', 'gasoil'], motif: 'Transport' },
  { mots: ['telephone', 'credit', 'forfait', 'data', 'internet', 'wifi'], motif: 'Maison' },
  { mots: ['electricite', 'sbee', 'eau', 'soneb'], motif: 'Maison' },
];

/** Le motif du foyer que disent les mots, s'ils en disent un, et s'il est sûr.
    Un mot de la Maison à côté (« pour le salon ») : rien. `seulementSur` : les
    mots probables se taisent (l'équipe, Opale). */
export function motifDuFoyerDesMots(
  mots: readonly string[], o: { seulementSur?: boolean } = {},
): { motif: string; sousMotif?: string; sur: boolean } | null {
  if (mots.some((m) => MOTS_DE_LA_MAISON.has(m) && m !== 'maison')) return null;
  for (const l of MOTS_DU_FOYER) {
    if (o.seulementSur && !l.sur) continue;
    if (mots.some((m) => l.mots.includes(m))) return { motif: l.motif, ...(l.sousMotif ? { sousMotif: l.sousMotif } : {}), sur: l.sur };
  }
  return null;
}

/** Un mot mixte dans le libellé : le motif du foyer de la part foyer. */
export function motifMixteDesMots(mots: readonly string[]): string | null {
  for (const l of MOTS_MIXTES) if (mots.some((m) => l.mots.includes(m))) return l.motif;
  return null;
}

/** La règle apprise qui parle : tous ses mots dans le libellé ; la plus précise (le plus de mots) d'abord. */
export function regleQuiParle(libelle: unknown, regles: readonly RegleApprise[]): RegleApprise | null {
  const mots = new Set(motsDe(libelle));
  const candidates = regles
    .filter((r) => Array.isArray(r.mots) && r.mots.length > 0 && r.mots.every((m) => mots.has(aPlat(m))))
    .sort((a, b) => b.mots.length - a.mots.length || String(b.apprisLe).localeCompare(String(a.apprisLe)));
  return candidates[0] ?? null;
}

/* ── LA PROVENANCE ──────────────────────────────────────────────────────── */

export type CaisseLue = { name: string; role?: string; horsBilan?: boolean };

/** La dépense telle que la règle la lit : rien de plus que ce qu'il faut. */
export type DepenseAClasser = {
  id: string;
  label?: string;
  category?: string;
  subcategory?: string;
  cashbox?: string;
  avancee?: boolean;
  horsMaison?: boolean;
  classement?: Classement | null;
};

const MOTS_DU_PRIVE = /\b(prive|privee|perso|personnel)\b/;

/** D'OÙ VIENT L'ARGENT. Avancé de sa poche : personnel. Une caisse du foyer
    (rôle `foyer` ou hors bilan) : le foyer. Une caisse dont le nom dit
    « perso » ou « privé » : personnel. Sinon : la Maison. */
export function provenanceDe(e: Pick<DepenseAClasser, 'cashbox' | 'avancee'>, caisses: readonly CaisseLue[]): Provenance {
  if (e.avancee) return 'perso';
  const nom = String(e.cashbox ?? '').trim();
  const c = caisses.find((x) => x.name === nom);
  if (c && (c.role === 'foyer' || c.horsBilan)) return 'foyer';
  if (MOTS_DU_PRIVE.test(aPlat(nom))) return 'perso';
  return 'maison';
}

/* ── LE CLASSEMENT PROPOSÉ ──────────────────────────────────────────────── */

export type ContexteDuClassement = {
  caisses: readonly CaisseLue[];
  regles: readonly RegleApprise[];
  /** L'instant, ISO. */
  maintenant: string;
  parQui?: 'Grenat' | 'Opale';
};

/** CE QUE GRENAT PROPOSE pour une dépense. Déterministe : la même dépense, le
    même classement. La direction tranche ce qui est en dessous de la
    confiance suffisante.
      · déjà « hors Maison » : le foyer, sûr (la direction l'a cochée) ;
      · une règle apprise qui parle : ce qu'elle dit, sûr ;
      · un mot du foyer dans le libellé : le foyer et son motif, assez sûr ;
      · un mot mixte : moitié-moitié, à répartir ;
      · sinon : la Maison, dans sa catégorie, sûr si la catégorie est connue. */
export function classementPropose(e: DepenseAClasser, ctx: ContexteDuClassement): Classement {
  const parQui: ParQui = ctx.parQui ?? 'Grenat';
  const provenance = provenanceDe(e, ctx.caisses);
  const mots = motsDe(`${e.label ?? ''} ${e.subcategory ?? ''}`);
  const base = { provenance, parQui, le: ctx.maintenant };
  if (e.horsMaison) {
    const m = motifDuFoyerDesMots(mots);
    return { ...base, destination: 'foyer', motif: m?.motif ?? 'Divers', ...(m?.sousMotif ? { sousMotif: m.sousMotif } : {}), confiance: m ? 95 : 85 };
  }
  const regle = regleQuiParle(e.label, ctx.regles);
  if (regle) {
    return {
      ...base, destination: regle.destination, ...(regle.motif ? { motif: regle.motif } : {}),
      ...(regle.parts ? { parts: regle.parts.map((p) => ({ ...p })) } : {}),
      parQui: 'regle', confiance: 92, regleId: regle.id,
    };
  }
  /* Un mot sûr, ou un mot probable payé par la Caisse du foyer : le foyer,
     assez sûr pour compter. Un mot probable payé par la Maison ou de sa poche :
     une proposition à trancher. */
  const foyer = motifDuFoyerDesMots(mots);
  if (foyer) return { ...base, destination: 'foyer', motif: foyer.motif, ...(foyer.sousMotif ? { sousMotif: foyer.sousMotif } : {}), confiance: foyer.sur || provenance === 'foyer' ? 82 : 60 };
  const mixte = motifMixteDesMots(mots);
  if (mixte) {
    return { ...base, destination: 'mixte', motif: mixte, parts: [{ destination: 'maison', pct: 50 }, { destination: 'foyer', pct: 50, motif: mixte }], confiance: 50 };
  }
  const categorieConnue = Boolean(String(e.category ?? '').trim()) && aPlat(e.category) !== 'divers';
  return { ...base, destination: 'maison', confiance: categorieConnue ? 90 : 70 };
}

/** Le classement qui vaut pour une dépense : celui qu'elle porte, sinon la proposition. */
export const classementDe = (e: DepenseAClasser, ctx: ContexteDuClassement): Classement =>
  e.classement && e.classement.destination ? e.classement : classementPropose(e, ctx);

/** Les parts font-elles 100, chacune entre 0 et 100 ? */
export const partsValides = (parts: readonly PartDuClassement[] | undefined): boolean =>
  Array.isArray(parts) && parts.length >= 2
  && parts.every((p) => Number.isFinite(p.pct) && p.pct >= 0 && p.pct <= 100 && (p.destination === 'maison' || p.destination === 'foyer'))
  && parts.reduce((s, p) => s + p.pct, 0) === 100;

/** LA PART DE LA MAISON, de 0 à 1 : ce qui est une charge. */
export function partMaison(c: Pick<Classement, 'destination' | 'parts'>): number {
  if (c.destination === 'maison') return 1;
  if (c.destination === 'foyer') return 0;
  if (!partsValides(c.parts)) return 0.5;
  return (c.parts ?? []).filter((p) => p.destination === 'maison').reduce((s, p) => s + p.pct, 0) / 100;
}

/** LA PART DE LA MAISON QUE LES CHIFFRES RETIENNENT. Une proposition en
    dessous de la confiance suffisante, que la direction n'a pas tranchée,
    reste une charge entière : rien ne sort des charges tant que personne n'a
    rien dit. Tranchée, ou assez sûre, elle compte selon sa part. */
export const partMaisonRetenue = (c: Pick<Classement, 'destination' | 'parts' | 'confiance' | 'parQui'>): number =>
  c.parQui !== 'direction' && !(c.confiance >= CONFIANCE_SUFFISANTE) ? 1 : partMaison(c);

/* ── LE PRÉLÈVEMENT MIROIR ─────────────────────────────────────────────── */

/** Une dépense tranchée « foyer » ou « mixte » à l'écran laisse un prélèvement
    au journal du foyer, pour que Maison & Foyer le voie contre son enveloppe.
    Ce prélèvement est le MIROIR de la dépense : les chiffres de l'équilibre le
    sautent, la dépense le compte déjà. Son identifiant le dit. */
export const PREFIXE_DU_MIROIR = 'plv-eq-';
export const idDuMiroir = (depenseId: string): string => `${PREFIXE_DU_MIROIR}${depenseId}`;
export const estUnMiroir = (id: unknown): boolean => String(id ?? '').startsWith(PREFIXE_DU_MIROIR);

/** UN PRÉLÈVEMENT QUI VERSE LA DÎME (lot 2 ; la règle d'`estUneDime`,
    shared/la-dime-pur.ts) : réservée avant la rémunération, la dîme n'est ni
    ce que le foyer a pris, ni son besoin. Jamais comptée deux fois. */
export const estUnVersementDeDime = (p: { id?: unknown; motif?: unknown }): boolean =>
  String(p.id ?? '').startsWith('plv-dime-') || aPlat(p.motif).trim() === 'dime';

/** LE CLASSEMENT TRANCHÉ PAR LA DIRECTION : confiance 100, l'ancien gardé en clair. */
export function classementTranche(
  avant: Classement | null | undefined,
  choix: { provenance?: Provenance; destination: Destination; motif?: string; sousMotif?: string; parts?: PartDuClassement[] },
  maintenant: string,
): Classement {
  const parts = choix.destination === 'mixte' ? (partsValides(choix.parts) ? choix.parts : [{ destination: 'maison' as const, pct: 50 }, { destination: 'foyer' as const, pct: 50 }]) : undefined;
  return {
    provenance: choix.provenance ?? avant?.provenance ?? 'maison',
    destination: choix.destination,
    ...(choix.motif ? { motif: choix.motif } : {}),
    ...(choix.sousMotif ? { sousMotif: choix.sousMotif } : {}),
    ...(parts ? { parts } : {}),
    parQui: 'direction',
    le: maintenant,
    confiance: 100,
    ...(avant ? { avant: { provenance: avant.provenance, destination: avant.destination, ...(avant.motif ? { motif: avant.motif } : {}), parQui: avant.parQui, le: avant.le } } : {}),
  };
}

/** LA RÈGLE QU'ON APPREND d'un classement tranché : les mots du libellé (sans
    les petits mots), la destination, le motif, les parts. Rien à apprendre d'un
    libellé sans mot ; rien non plus si la direction a dit « la Maison » sur une
    catégorie connue (c'est déjà la règle de fond). */
const PETITS_MOTS = new Set(['le', 'la', 'les', 'de', 'du', 'des', 'un', 'une', 'et', 'a', 'au', 'aux', 'pour', 'par', 'en', 'sur', 'avec', 'chez', 'ce', 'cet', 'cette', 'paye', 'payee', 'f', 'fcfa', 'cfa']);
export function regleApprise(libelle: unknown, c: Classement, id: string): RegleApprise | null {
  const mots = [...new Set(motsDe(libelle).filter((m) => !PETITS_MOTS.has(m) && !/^\d+$/.test(m)))].slice(0, 4);
  if (!mots.length) return null;
  if (c.destination === 'maison') return null;
  return {
    id, mots, destination: c.destination, ...(c.motif ? { motif: c.motif } : {}),
    ...(c.parts ? { parts: c.parts.map((p) => ({ ...p })) } : {}),
    apprisLe: c.le, fois: 0,
  };
}

/** Les règles après qu'on en a appris une : la même liste de mots remplace l'ancienne. */
export function avecLaRegle(regles: readonly RegleApprise[], r: RegleApprise | null): RegleApprise[] {
  if (!r) return [...regles];
  const cle = r.mots.join(' ');
  return [...regles.filter((x) => x.mots.join(' ') !== cle), r];
}

/* ── À CLASSER ──────────────────────────────────────────────────────────── */

export type GesteAClasser = 'Classer' | 'Répartir' | 'Nommer';

export type LigneAClasser = {
  id: string;
  geste: GesteAClasser;
  classement: Classement;
  montantXof: number;
};

/** Une dépense du mois attend un mot quand son classement n'est pas de la
    direction et que sa confiance ne suffit pas : mixte à répartir, le reste à
    classer ; le foyer sans motif, à nommer. */
export function ligneAClasser(e: DepenseAClasser & { montantXof: number }, ctx: ContexteDuClassement): LigneAClasser | null {
  const c = classementDe(e, ctx);
  if (c.parQui === 'direction') return null;
  if (c.destination === 'mixte' && !(c.confiance >= CONFIANCE_SUFFISANTE)) return { id: e.id, geste: 'Répartir', classement: c, montantXof: e.montantXof };
  if (c.destination === 'foyer' && !c.motif) return { id: e.id, geste: 'Nommer', classement: c, montantXof: e.montantXof };
  if (c.confiance >= CONFIANCE_SUFFISANTE) return null;
  return { id: e.id, geste: 'Classer', classement: c, montantXof: e.montantXof };
}

/* ── LES CHIFFRES DU MOIS ───────────────────────────────────────────────── */

/** Une dépense du mois avec ce qu'elle pèse ce mois (occurrences comprises, comme `depensesDuMois`). */
export type DepenseDuMois = DepenseAClasser & { montantDuMoisXof: number };

/** Un prélèvement du foyer tel que la règle le lit. */
export type PrelevementLu = { id?: string; amountXof: number; provenance?: Provenance | null; motif?: string };

/** LES CHARGES RÉELLES : la part Maison de chaque dépense, selon son classement.
    Une dépense sans classement et sans « hors Maison » compte entière (la règle
    d'hier) ; une proposition incertaine aussi (`partMaisonRetenue`) : rien ne
    disparaît des charges tant que la direction n'a rien dit, sauf ce que les
    mots sûrs du foyer disent clairement. */
export function chargesReelles(depenses: readonly DepenseDuMois[], ctx: ContexteDuClassement): number {
  return Math.round(depenses.reduce((s, e) => s + e.montantDuMoisXof * partMaisonRetenue(classementDe(e, ctx)), 0));
}

/** CE QUE LE FOYER A PRIS À LA MAISON ce mois : les prélèvements (hors ceux
    payés d'argent personnel ou du foyer, hors les miroirs), et la part foyer
    des dépenses payées par une caisse de la Maison. */
export function prisParLeFoyer(depenses: readonly DepenseDuMois[], prelevements: readonly PrelevementLu[], ctx: ContexteDuClassement): number {
  const desDepenses = depenses.reduce((s, e) => {
    const c = classementDe(e, ctx);
    if (c.provenance !== 'maison') return s;
    return s + e.montantDuMoisXof * (1 - partMaisonRetenue(c));
  }, 0);
  const desPrelevements = prelevements
    .filter((p) => !estUnMiroir(p.id) && p.provenance !== 'perso' && p.provenance !== 'foyer' && !estUnVersementDeDime(p))
    .reduce((s, p) => s + (Number(p.amountXof) || 0), 0);
  return Math.round(desDepenses + desPrelevements);
}

/** LES AVANCES PERSONNELLES pour la Maison : payé de sa poche, destiné à la Maison (sa part). */
export const avancesPersonnelles = (depenses: readonly DepenseDuMois[], ctx: ContexteDuClassement): number =>
  Math.round(depenses.reduce((s, e) => {
    const c = classementDe(e, ctx);
    return c.provenance === 'perso' ? s + e.montantDuMoisXof * partMaisonRetenue(c) : s;
  }, 0));

/** LE NIVEAU DE SÉPARATION, en pour cent : la part de ce qui va au foyer qui
    est passée par l'argent du foyer ou l'argent personnel, et non par une
    caisse de la Maison. 100 : la Maison ne paie plus rien du foyer. `null`
    quand rien n'est allé au foyer. */
export function niveauDeSeparation(depenses: readonly DepenseDuMois[], prelevements: readonly PrelevementLu[], ctx: ContexteDuClassement): number | null {
  let auFoyer = 0;
  let parLaMaison = 0;
  for (const e of depenses) {
    const c = classementDe(e, ctx);
    const part = e.montantDuMoisXof * (1 - partMaisonRetenue(c));
    if (part <= 0) continue;
    auFoyer += part;
    if (c.provenance === 'maison') parLaMaison += part;
  }
  for (const p of prelevements) {
    if (estUnMiroir(p.id) || estUnVersementDeDime(p)) continue;
    const x = Number(p.amountXof) || 0;
    if (x <= 0) continue;
    auFoyer += x;
    if (p.provenance !== 'perso' && p.provenance !== 'foyer') parLaMaison += x;
  }
  if (auFoyer <= 0) return null;
  return Math.round((1 - parLaMaison / auFoyer) * 100);
}

/* ── L'ORDRE DE RÉPARTITION ─────────────────────────────────────────────── */

export type OrdreDeRepartition = {
  encaisseXof: number;
  chargesReellesXof: number;
  resultatReelXof: number;
  tauxDime: number;
  dimeXof: number;
  soldeARepartirXof: number;
  courXof: number;
  grenierXof: number;
  tenueDeTresorerieXof: number;
  soutenableXof: number;
};

/** LA DÎME : le taux du résultat réel, quand il est positif ; sinon zéro. Jamais reportée. */
export const dimeDe = (resultatReelXof: number, taux: number): number =>
  resultatReelXof > 0 && taux > 0 ? Math.round((resultatReelXof * taux) / 100) : 0;

/** L'ORDRE, celui du cahier des charges : encaissé − charges réelles = résultat
    réel ; − la dîme = le solde à répartir ; − La Cour et Le Grenier (les parts
    de la règle du Partage, sur le solde) − la tenue de trésorerie = la
    rémunération soutenable. Un résultat nul ou négatif ne laisse rien :
    ni dîme, ni réserves, ni rémunération. */
export function ordreDeRepartition(o: {
  encaisseXof: number; chargesReellesXof: number; tauxDime: number;
  pctReinvest: number; pctReserve: number; tenueDeTresorerieXof?: number;
}): OrdreDeRepartition {
  const encaisse = Math.round(o.encaisseXof);
  const charges = Math.round(o.chargesReellesXof);
  const resultat = encaisse - charges;
  const dime = dimeDe(resultat, o.tauxDime);
  const solde = Math.max(0, resultat - dime);
  const cour = Math.round((solde * Math.max(0, o.pctReinvest)) / 100);
  const grenier = Math.round((solde * Math.max(0, o.pctReserve)) / 100);
  const tenue = Math.max(0, Math.round(o.tenueDeTresorerieXof ?? 0));
  const soutenable = Math.max(0, solde - cour - grenier - tenue);
  return {
    encaisseXof: encaisse, chargesReellesXof: charges, resultatReelXof: resultat, tauxDime: o.tauxDime, dimeXof: dime,
    soldeARepartirXof: solde, courXof: cour, grenierXof: grenier, tenueDeTresorerieXof: tenue, soutenableXof: soutenable,
  };
}

/** LA DÎME ESTIMÉE D'UN MOIS QUI COURT, à inscrire au document. */
export function dimeEstimee(mois: string, resultatReelXof: number, taux: number, maintenant: string, parQui: ParQui): DimeDuMois {
  return { mois, resultatReelXof: Math.round(resultatReelXof), dimeXof: dimeDe(resultatReelXof, taux), taux, etat: 'estimee', calculeeLe: maintenant, calculeePar: parQui };
}

/** Les dîmes après celle-ci : une arrêtée ne se remplace jamais par une estimée. */
export function avecLaDime(dimes: readonly DimeDuMois[], d: DimeDuMois): DimeDuMois[] {
  const ancienne = dimes.find((x) => x.mois === d.mois);
  if (ancienne && ancienne.etat === 'arretee' && d.etat === 'estimee') return [...dimes];
  return [...dimes.filter((x) => x.mois !== d.mois), d].sort((a, b) => a.mois.localeCompare(b.mois));
}

/* ── LE BESOIN DU FOYER, OBSERVÉ ─────────────────────────────────────────── */

export type Niveau = 'essentielle' | 'equilibre' | 'confort';

/** Le niveau que couvre un motif du foyer. Ce qui n'est pas nommé est de l'équilibre. */
export function niveauDuMotif(motif: unknown): Niveau {
  const m = aPlat(motif);
  if (['maison', 'nourriture', 'ecole', 'sante', 'transport'].includes(m)) return 'essentielle';
  if (['epargne', 'loisirs', 'projets', 'voyage', 'vacances'].includes(m)) return 'confort';
  return 'equilibre';
}

export type BesoinObserve = {
  /** Les mois lus (aaaa-mm), clos. */
  mois: string[];
  parMotif: { motif: string; parMoisXof: number; niveau: Niveau }[];
  essentielleXof: number;
  equilibreXof: number;
  confortXof: number;
};

/** CE QUE LE FOYER COÛTE PAR MOIS, lu sur les mois clos donnés : la moyenne par
    motif, puis les trois niveaux cumulés (l'équilibre comprend l'essentielle,
    le confort comprend l'équilibre). Sans mois : trois zéros, rien d'inventé. */
export function besoinObserve(
  mois: readonly string[],
  lignes: readonly { mois: string; motif?: string; amountXof: number }[],
): BesoinObserve {
  const n = mois.length;
  const parMotif = new Map<string, number>();
  if (n > 0) {
    const gardes = new Set(mois);
    for (const l of lignes) {
      if (!gardes.has(l.mois)) continue;
      const motif = String(l.motif ?? '').trim() || 'Divers';
      parMotif.set(motif, (parMotif.get(motif) ?? 0) + (Number(l.amountXof) || 0));
    }
  }
  const liste = [...parMotif.entries()]
    .map(([motif, total]) => ({ motif, parMoisXof: Math.round(total / Math.max(1, n)), niveau: niveauDuMotif(motif) }))
    .sort((a, b) => b.parMoisXof - a.parMoisXof);
  const somme = (f: (x: Niveau) => boolean) => liste.filter((x) => f(x.niveau)).reduce((s, x) => s + x.parMoisXof, 0);
  const essentielle = somme((x) => x === 'essentielle');
  const equilibre = essentielle + somme((x) => x === 'equilibre');
  const confort = equilibre + somme((x) => x === 'confort');
  return { mois: [...mois], parMotif: liste, essentielleXof: essentielle, equilibreXof: equilibre, confortXof: confort };
}

/** Les `n` mois clos avant `mk` (aaaa-mm), du plus ancien au plus récent. */
export function moisClosAvant(mk: string, n: number): string[] {
  const [y, m] = mk.split('-').map(Number);
  if (!y || !m) return [];
  const out: string[] = [];
  for (let i = n; i >= 1; i -= 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

/* ── LA PHRASE QUI VA AU FOYER ──────────────────────────────────────────── */

/** CE QUE DIT UNE PHRASE DU FOYER : son motif, et d'où vient l'argent selon les
    mots (« de ma poche », « MoMo perso » : personnel ; « caisse du foyer » : le
    foyer ; sinon la caisse de la Maison qu'elle nomme ou la caisse par défaut). */
export function lectureDuFoyer(
  phrase: unknown, regles: readonly RegleApprise[] = [], o: { seulementSur?: boolean } = {},
): { motif: string; sousMotif?: string; provenance: Provenance } | null {
  const mots = motsDe(phrase);
  /* L'équipe (et Opale) : les seuls mots sûrs, jamais une règle apprise de la
     direction (« marché → foyer » est vrai pour elle, pas pour le comptoir). */
  const regle = o.seulementSur ? null : regleQuiParle(phrase, regles);
  const lu = regle && regle.destination === 'foyer' ? { motif: regle.motif ?? 'Divers' } : motifDuFoyerDesMots(mots, o);
  if (!lu) return null;
  const dit = { motif: lu.motif, ...('sousMotif' in lu && lu.sousMotif ? { sousMotif: lu.sousMotif } : {}) };
  const p = aPlat(phrase);
  const provenance: Provenance = /\b(ma poche|de ma poche|mon argent|momo perso|momo prive|perso|prive|privee)\b/.test(p) ? 'perso'
    : /caisse du foyer|argent du foyer/.test(p) ? 'foyer' : 'maison';
  return { ...dit, provenance };
}

/** « Grenat lit : Scolarité · 150 000 F · le foyer, École · pris sur Caisse du mois · aujourd'hui. » : le morceau du foyer. */
export const ditLeFoyer = (f: { motif: string; sousMotif?: string; provenance: Provenance }, caisse?: string): string => {
  const ou = f.provenance === 'perso' ? 'payé de votre poche, hors de la Maison' : f.provenance === 'foyer' ? 'pris sur la Caisse du foyer' : `pris sur ${caisse ?? 'la caisse'}, un prélèvement, pas une charge`;
  return `le foyer, ${f.motif}${f.sousMotif ? ` (${f.sousMotif})` : ''} · ${ou}`;
};

/* ⟨/equilibre⟩ */

/* ══ LA DÎME, DE L'ESTIMÉE À LA VERSÉE (15 décembre 2026, lot 2), recopiée à
   l'identique de src/shared/la-dime-pur.ts : l'arrêt du 1er, le rappel au
   souverain, le toucher « Versée ». Le banc verifie-l-equilibre-du-dirigeant
   compare la copie à l'original. ══ */
/* ⟨dime⟩ */

export const VERSION_DE_LA_DIME = '2026-12-15-c';

/** Le motif du prélèvement qui verse la dîme. */
export const MOTIF_DE_LA_DIME = 'Dîme';

/** Le préfixe du prélèvement qui verse la dîme d'un mois. */
export const PREFIXE_DU_VERSEMENT_DE_DIME = 'plv-dime-';

/** LES IDENTIFIANTS, tirés de la maison et du mois : un geste rejoué réécrit la même ligne. */
export const idDuVersementDeLaDime = (branchId: string, mois: string): string => `${PREFIXE_DU_VERSEMENT_DE_DIME}${branchId}-${mois}`;
/** La mise de côté : la forme des dotations du Coffre (`dotationId(branche, 'dime', mois)`). */
export const idDeLaMiseDeCote = (branchId: string, mois: string): string => `dot-${branchId}-dime-${mois}`;
/** La sortie du Coffre au versement. */
export const idDeLaSortieDuCoffre = (branchId: string, mois: string): string => `cof-dime-${branchId}-${mois}`;

const aPlatDime = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** UN VERSEMENT DE DÎME : l'identifiant du Trône, ou le motif « Dîme » posé à la main. */
export const estUneDime = (p: { id?: unknown; motif?: unknown }): boolean =>
  String(p.id ?? '').startsWith(PREFIXE_DU_VERSEMENT_DE_DIME) || aPlatDime(p.motif) === 'dime';

/** LES OFFRANDES, LES DONS, LES INTENTIONS DE MESSE : un registre à part, jamais
    mêlé à la dîme. Ce sont des prélèvements du foyer comme les autres. */
export const estUneOffrande = (p: { motif?: unknown }): boolean =>
  /^(offrandes?|dons?|intentions? de messe|quete)\b/.test(aPlatDime(p.motif));

/** LE NUMÉRO AU FORMAT DE META (la règle de `numeroWa`, shared/conversations). */
export const numeroDeMeta = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
};
/** LA CLÉ D'UN NUMÉRO, pour comparer l'ancien (8 chiffres) et le nouveau (01…) : la règle de `cleWa`. */
export const cleDuNumero = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('22901')) return `229${d.slice(5)}`;
  if (d.length === 10 && d.startsWith('01')) return `229${d.slice(2)}`;
  if (d.length === 8) return `229${d}`;
  return d;
};

/** CE QUE LE FIL DE WHATSAPP GARDE du rappel et de sa réponse : la conversation
    du souverain se lit aussi par un gérant (0102) ; le Trône n'y écrit ni le
    mot ni le chiffre. Le message parti, lui, les porte. */
export const TRACE_DU_RAPPEL = 'Un engagement du 1er à honorer (le détail au Trône, réservé au souverain).';
export const TRACE_DE_LA_REPONSE = 'Engagement du 1er noté au Trône.';

/** Le mois d'avant (aaaa-mm). */
/** Le jour d'un instant à Cotonou (UTC+1, sans heure d'été), aaaa-mm-jj :
    l'écran écrit l'instant en UTC, une dîme arrêtée à 0 h 30 est du jour même
    à Cotonou. Un instant illisible garde ses dix premiers signes. */
export function jourDeLArret(iso?: string | null): string {
  const t = Date.parse(String(iso ?? ''));
  return Number.isFinite(t) ? new Date(t + 3_600_000).toISOString().slice(0, 10) : String(iso ?? '').slice(0, 10);
}

export function moisPrecedent(mk: string): string {
  const [y, m] = String(mk).split('-').map(Number);
  if (!y || !m) return '';
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** LE MOIS QU'UN VERSEMENT ACQUITTE : celui qu'il porte ; sinon, posé à la main,
    le mois d'avant sa date (la dîme d'un mois se verse au début du suivant). */
export const moisAcquitte = (p: { date?: unknown; dime?: { mois?: unknown } | null }): string =>
  String(p.dime?.mois ?? '').match(/^\d{4}-\d{2}$/) ? String(p.dime?.mois) : moisPrecedent(String(p.date ?? '').slice(0, 7));

const MOIS_DE_LA_DIME = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « novembre 2026 ». */
export const moisDit = (mk: string): string => {
  const [y, m] = String(mk).split('-').map(Number);
  return y && m >= 1 && m <= 12 ? `${MOIS_DE_LA_DIME[m - 1]} ${y}` : String(mk);
};

/** « 114 000 F » : les milliers séparés d'une espace. */
export const francsDime = (n: number): string => `${Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;

/** LA DÎME D'UN MOIS, telle que le document la garde (`dimes`). */
export type DimeGardee = {
  mois: string;
  resultatReelXof: number;
  dimeXof: number;
  taux: number;
  etat: 'estimee' | 'arretee';
  calculeeLe: string;
  calculeePar: string;
  /** La maison du calcul (une seule aujourd'hui). */
  branchId?: string;
  arreteeLe?: string;
  arreteePar?: string;
  /** L'arrêt d'avant, quand la direction arrête de nouveau : rien de muet. */
  avant?: { dimeXof: number; resultatReelXof: number; arreteeLe?: string; arreteePar?: string };
  /** Le rappel du 1er est parti (une fois). */
  rappelLe?: string;
};

/** L'ARRÊT D'UNE DÎME. La direction arrête sur les chiffres du jour ; le serveur,
    le 1er au matin, sur la dernière estimée. Un arrêt qui en remplace un autre
    garde l'ancien en clair ; le rappel déjà parti reste parti. */
export function dimeArretee(prec: DimeGardee | null | undefined, o: {
  mois: string; resultatReelXof: number; dimeXof: number; taux: number; maintenant: string; par: string; branchId?: string;
}): DimeGardee {
  return {
    mois: o.mois,
    resultatReelXof: Math.round(o.resultatReelXof),
    dimeXof: Math.max(0, Math.round(o.dimeXof)),
    taux: o.taux,
    etat: 'arretee',
    calculeeLe: prec?.calculeeLe ?? o.maintenant,
    calculeePar: prec?.calculeePar ?? o.par,
    ...(o.branchId ?? prec?.branchId ? { branchId: o.branchId ?? prec?.branchId } : {}),
    arreteeLe: o.maintenant,
    arreteePar: o.par,
    ...(prec && prec.etat === 'arretee'
      ? { avant: { dimeXof: prec.dimeXof, resultatReelXof: prec.resultatReelXof, ...(prec.arreteeLe ? { arreteeLe: prec.arreteeLe } : {}), ...(prec.arreteePar ? { arreteePar: prec.arreteePar } : {}) } }
      : {}),
    ...(prec?.rappelLe ? { rappelLe: prec.rappelLe } : {}),
  };
}

/** L'ARRÊT DU 1er, au serveur : la dîme du mois d'avant, encore estimée, devient
    arrêtée sur ses propres chiffres. Rien à arrêter : `null` (déjà arrêtée,
    jamais estimée, ou le mois n'est pas fini). */
export function arretDuPremier(dimes: readonly DimeGardee[], moisCourant: string, maintenant: string): DimeGardee[] | null {
  const mois = moisPrecedent(moisCourant);
  const d = dimes.find((x) => x.mois === mois);
  if (!mois || !d || d.etat !== 'estimee') return null;
  const arretee = dimeArretee(d, { mois, resultatReelXof: d.resultatReelXof, dimeXof: d.dimeXof, taux: d.taux, maintenant, par: 'Grenat', ...(d.branchId ? { branchId: d.branchId } : {}) });
  return [...dimes.filter((x) => x.mois !== mois), arretee].sort((a, b) => a.mois.localeCompare(b.mois));
}

export type EtatDeLaDime = 'en-cours' | 'a-arreter' | 'sans-dime' | 'arretee' | 'au-coffre' | 'versee';

export const ETAT_DE_LA_DIME_DIT: Record<EtatDeLaDime, string> = {
  'en-cours': 'Estimée, le mois court',
  'a-arreter': 'À arrêter',
  'sans-dime': 'Sans dîme',
  arretee: 'Arrêtée, à mettre de côté',
  'au-coffre': 'Au Coffre, à verser',
  versee: 'Versée',
};

/** L'ÉTAT D'UNE DÎME, lu sur le document, le Coffre et les versements du mois.
    `auCoffreXof` : ce que porte l'enveloppe pour ce mois (mise de côté moins
    sortie) ; `verseXof` : les versements qui acquittent ce mois. */
export function etatDeLaDime(o: {
  mois: string; moisCourant: string; dime?: DimeGardee | null; auCoffreXof: number; verseXof: number;
}): { etat: EtatDeLaDime; dimeXof: number; resteXof: number; aMettreDeCoteXof: number } {
  const dimeXof = Math.max(0, Math.round(o.dime?.dimeXof ?? 0));
  if (o.mois >= o.moisCourant) return { etat: 'en-cours', dimeXof, resteXof: 0, aMettreDeCoteXof: 0 };
  if (!o.dime || o.dime.etat !== 'arretee') return { etat: 'a-arreter', dimeXof, resteXof: 0, aMettreDeCoteXof: 0 };
  if (dimeXof <= 0) return { etat: 'sans-dime', dimeXof: 0, resteXof: 0, aMettreDeCoteXof: 0 };
  const resteXof = Math.max(0, dimeXof - Math.max(0, Math.round(o.verseXof)));
  if (resteXof === 0) return { etat: 'versee', dimeXof, resteXof: 0, aMettreDeCoteXof: 0 };
  const aMettreDeCoteXof = Math.max(0, resteXof - Math.max(0, Math.round(o.auCoffreXof)));
  return { etat: aMettreDeCoteXof === 0 ? 'au-coffre' : 'arretee', dimeXof, resteXof, aMettreDeCoteXof };
}

/* ── LE RAPPEL DU 1er ─────────────────────────────────────────────────────── */

/** Pas avant 7 h (le Conseil du matin), jamais après 21 h. */
export const HEURE_DU_RAPPEL = 7;
export const HEURE_LIMITE_DU_RAPPEL = 21;

/** LE RAPPEL PART-IL ? La dîme du mois d'avant, arrêtée, non nulle, pas versée,
    pas encore rappelée, et l'heure du matin. Arrêtée par Grenat (le 1er au
    matin) : dès 7 h. Arrêtée à l'écran par la direction : le matin suivant,
    jamais le jour même (elle vient de la voir). `jour` : aaaa-mm-jj à Cotonou. */
export function rappelAFaire(o: { moisCourant: string; jour: string; heure: number; dime?: DimeGardee | null; verseXof: number }): boolean {
  const d = o.dime;
  if (!d || d.mois !== moisPrecedent(o.moisCourant)) return false;
  if (o.heure < HEURE_DU_RAPPEL || o.heure >= HEURE_LIMITE_DU_RAPPEL) return false;
  const avantAujourdhui = d.arreteePar === 'Grenat' || jourDeLArret(d.arreteeLe) < String(o.jour);
  return d.etat === 'arretee' && d.dimeXof > 0 && !d.rappelLe && avantAujourdhui && Math.round(o.verseXof) < d.dimeXof;
}

/** Le rappel noté au document, pour ne jamais repartir. */
export const avecLeRappel = (dimes: readonly DimeGardee[], mois: string, le: string): DimeGardee[] =>
  dimes.map((x) => (x.mois === mois ? { ...x, rappelLe: le } : x));

/** Le libellé du toucher, et son identifiant (« dime-versee:<maison>:<aaaa-mm> »). */
export const BOUTON_VERSEE = 'Versée';
export const PREFIXE_DU_BOUTON_VERSEE = 'dime-versee:';
export const idDuBoutonVersee = (branchId: string, mois: string): string => `${PREFIXE_DU_BOUTON_VERSEE}${branchId}:${mois}`;
export function lisLeBoutonVersee(id: unknown): { branchId: string; mois: string } | null {
  const m = String(id ?? '').match(/^dime-versee:([A-Za-z0-9_-]{1,80}):(\d{4}-(0[1-9]|1[0-2]))$/);
  return m ? { branchId: m[1], mois: m[2] } : null;
}

/** LE RAPPEL, dans la voix de la Maison : le mois, le montant arrêté, où il dort. */
export function texteDuRappel(o: { prenom?: string; mois: string; dimeXof: number; auCoffreXof: number }): string {
  const ou = o.auCoffreXof >= o.dimeXof
    ? 'Elle attend au Coffre, enveloppe Dîme.'
    : o.auCoffreXof > 0
      ? `${francsDime(o.auCoffreXof)} attendent au Coffre, enveloppe Dîme.`
      : 'Elle n’est pas encore mise de côté au Coffre.';
  return `${o.prenom ? `Bonjour ${o.prenom}, l` : 'L'}a dîme de ${moisDit(o.mois)} est arrêtée : ${francsDime(o.dimeXof)}. ${ou} Touchez « ${BOUTON_VERSEE} » une fois versée.`;
}

/** LE MODÈLE META, hors de la fenêtre de 24 heures (secret WA_TEMPLATE_DIME,
    fiche docs/modeles-whatsapp-la-dime.md) : « Bonjour {{1}}, la dîme de {{2}}
    est arrêtée : {{3}}. Touchez « Versée » une fois versée. », une réponse
    rapide « Versée » qui porte l'identifiant du toucher. */
export function composantsDuRappel(o: { prenom: string; mois: string; dimeXof: number; branchId: string }): unknown[] {
  return [
    { type: 'body', parameters: [o.prenom || 'Madame', moisDit(o.mois), francsDime(o.dimeXof)].map((text) => ({ type: 'text', text })) },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: idDuBoutonVersee(o.branchId, o.mois) }] },
  ];
}

/** La notification du rappel, sur l'écran verrouillé : ni le mot, ni le chiffre. */
export const NOTIFICATION_DU_RAPPEL = { titre: 'Un engagement du 1er', corps: 'À honorer : Finances › L’équilibre.' };

/** Le mot rendu au toucher « Versée ». */
export function texteApresVersee(o: { mois: string; dimeXof: number; deja: boolean }): string {
  if (o.deja) return `La dîme de ${moisDit(o.mois)} est déjà notée versée.`;
  return `Notée versée : la dîme de ${moisDit(o.mois)}, ${francsDime(o.dimeXof)}. La paroisse, le moyen et la pièce se complètent au Trône, Finances › L’équilibre.`;
}
export const TEXTE_DIME_INTROUVABLE = 'Cette dîme n’est plus à verser au Trône. Rien n’est noté.';

/** LA LIGNE DU CONSEIL DU MATIN : sans le mot, sans le chiffre. Elle paraît tant
    que la dîme du mois d'avant, arrêtée, attend son versement. */
export const LIGNE_DU_CONSEIL = 'Un engagement du 1er à honorer.';
export function ligneDuConseil(o: { moisCourant: string; dime?: DimeGardee | null; verseXof: number }): string | null {
  const d = o.dime;
  if (!d || d.mois !== moisPrecedent(o.moisCourant) || d.etat !== 'arretee' || !(d.dimeXof > 0)) return null;
  return Math.round(o.verseXof) < d.dimeXof ? LIGNE_DU_CONSEIL : null;
}

/* ── LES LIGNES QU'ON ÉCRIT ───────────────────────────────────────────────── */

/** Ce que dit un versement de dîme, en plus d'un prélèvement. */
export type DetailDuVersement = { mois: string; paroisse?: string; moyen?: string; piece?: string; par: string; le: string };

/** LE VERSEMENT : un prélèvement du souverain, motif « Dîme ». La provenance est
    la Maison (l'argent sort de l'enveloppe du Coffre ou d'une caisse). */
export function versementDeLaDime(o: {
  branchId: string; mois: string; dimeXof: number; date: string; paroisse?: string; moyen?: string; piece?: string; par: string; le: string;
}): { id: string; branchId: string; date: string; beneficiaire: string; motif: string; note: string; amountXof: number; provenance: 'maison'; dime: DetailDuVersement } {
  const court = (s?: string) => String(s ?? '').trim().slice(0, 80);
  const paroisse = court(o.paroisse);
  const moyen = court(o.moyen);
  const piece = court(o.piece);
  return {
    id: idDuVersementDeLaDime(o.branchId, o.mois),
    branchId: o.branchId,
    date: o.date,
    beneficiaire: paroisse || 'Paroisse',
    motif: MOTIF_DE_LA_DIME,
    note: `Dîme de ${moisDit(o.mois)}`,
    amountXof: Math.max(0, Math.round(o.dimeXof)),
    provenance: 'maison',
    dime: { mois: o.mois, ...(paroisse ? { paroisse } : {}), ...(moyen ? { moyen } : {}), ...(piece ? { piece } : {}), par: o.par, le: o.le },
  };
}

/** LA SORTIE DU COFFRE au versement : ce que l'enveloppe porte pour ce mois, pas plus. */
export function sortieDuCoffre(o: { branchId: string; mois: string; montantXof: number; date: string; paroisse?: string }): {
  id: string; branchId: string; kind: 'virement'; amountXof: number; date: string; bank: string; note: string; origine: 'reserve'; enveloppe: 'dime';
} | null {
  const montant = Math.round(o.montantXof);
  if (!(montant > 0)) return null;
  return {
    id: idDeLaSortieDuCoffre(o.branchId, o.mois), branchId: o.branchId, kind: 'virement', amountXof: montant, date: o.date,
    bank: String(o.paroisse ?? '').trim().slice(0, 80) || 'Paroisse', note: `Réserve · Dîme · versée (${moisDit(o.mois)})`,
    origine: 'reserve', enveloppe: 'dime',
  };
}

/** CE QUE L'ENVELOPPE PORTE POUR UN MOIS : sa mise de côté moins sa sortie. */
export function auCoffrePourLeMois(lignes: readonly { id?: unknown; kind?: unknown; amountXof?: unknown; enveloppe?: unknown }[], branchId: string, mois: string): number {
  const dot = idDeLaMiseDeCote(branchId, mois);
  const sortie = idDeLaSortieDuCoffre(branchId, mois);
  let n = 0;
  for (const l of lignes) {
    if (l.enveloppe !== 'dime') continue;
    const x = Math.round(Number(l.amountXof) || 0);
    if (l.id === dot && l.kind === 'depot') n += x;
    else if (l.id === sortie) n -= x;
  }
  return Math.max(0, n);
}

/** CE QUI A ÉTÉ VERSÉ POUR UN MOIS : les versements de dîme qui l'acquittent. */
export const verseePourLeMois = (prelevements: readonly { id?: unknown; motif?: unknown; date?: unknown; amountXof?: unknown; branchId?: unknown; dime?: { mois?: unknown } | null }[], branchId: string, mois: string): number =>
  Math.round(prelevements
    .filter((p) => (p.branchId === undefined || p.branchId === branchId) && estUneDime(p) && moisAcquitte(p) === mois)
    .reduce((s, p) => s + (Number(p.amountXof) || 0), 0));

/* ⟨/dime⟩ */

/* 2026-11-17-a : la clé du cron comparée à temps constant (⟨cle-du-cron⟩). */
/* 2026-11-29-a : un jour que la semaine ferme, posé « Ouvert » par la Maison (les lundis de décembre), se clôture. */
/* 2026-12-15-a : à la clôture des dépenses (19 h), Grenat CLASSE chaque dépense du jour qui n'a pas de classement (⟨equilibre⟩) : les deux axes, jamais le montant. */
/* 2026-12-15-b : la dîme du 1er (⟨dime⟩, L'équilibre du dirigeant, lot 2) : l'arrêt du mois clos, le rappel au souverain, le toucher « Versée » relayé par le webhook. */
/* 2026-12-15-c : une dîme arrêtée à l'écran se rappelle le matin suivant, jamais le jour même ; l'arrêt de Grenat, dès 7 h. */
/* 2026-12-15-d : le jour de l'arrêt lu à Cotonou (UTC+1) : une dîme arrêtée à l'écran entre minuit et 1 h se rappelle aussi le matin suivant. */
/* 2026-12-16-a : la règle 6 lit le pourboire posé (Portes du paiement, A2) : chacun à son jour, la règle de la caisse du jour du Trône (`pourboiresDesPiecesLues`), plus tout le pourboire à chaque versement ; les pièces d'un pourboire posé ce jour sont lues. */
/* 2026-12-26-a : LE GARDE-FOU DE LA QUESTION (bloc ⟨bureau-d-opale⟩ 2026-12-26-a) : la question « ce rendez-vous a-t-il eu lieu ? » ne se pose que pour un rendez-vous passé depuis sept jours au plus (FENETRE_DE_LA_QUESTION_JOURS ; au-delà, l'arbitrage de la direction, qui dit l'état au panneau), et cinq au plus par personne et par passage (QUESTIONS_PAR_PERSONNE_ET_PASSAGE, `questionsAPoser`, les plus récentes d'abord ; les autres sont dites dans les passes). Le 25 au soir, le premier passage actif en aurait posé 56 d'un coup, jusqu'au 27 août.
   2026-12-25-a : LE BUREAU D'OPALE (mission du 25 décembre 2026, phases C, F, G ; bloc ⟨bureau-d-opale⟩) : le moment « bureau » (cron 0305, chaque heure de 7 h à 20 h) lit l'horizon entier, juge chaque dossier d'encaissement, fait seul les gestes sûrs en mode « actif » (`mnd_settings.bureau.mode`, « essai » par défaut : rien n'est écrit que le compte rendu), pose la question « ce rendez-vous a-t-il eu lieu ? » à l'équipe par WhatsApp (WA_TEMPLATE_RDV_A_EU_LIEU), reçoit sa réponse (geste `bureau-reponse`, par le webhook), et dit le rapport du soir à la direction à 19 h. */
const VERSION = '2026-12-26-a';
/** Le caissier dit ses rendez-vous à La journée, comme la clôture. */
const ETIQUETTE_DU_CAISSIER = 'mnd-caissier';
const ADRESSE = '/trone/#/la-journee';
const ETIQUETTE = 'mnd-cloture';
/** Mille lignes par page : le plafond de Supabase. Au-delà de vingt pages, on s'arrête. */
const PAGE = 1000;
const PAGES_AU_PLUS = 20;
/** Un appel à push-notify ne pend jamais au-delà. */
const ENVOI_MAX_MS = 8_000;

// deno-lint-ignore no-explicit-any
type Base = any;
type Ligne = { id: string; branch_id?: string | null; data?: Record<string, unknown> | null; updated_at?: string; [k: string]: unknown };

declare const Deno: {
  env: { get(nom: string): string | undefined };
  serve(f: (req: Request) => Promise<Response>): void;
};

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const dis = (quoi: string, plus: Record<string, unknown> = {}) => console.log(JSON.stringify({ fonction: 'cloture-du-jour', quoi, ...plus }));

/** Minuit d'un jour de Cotonou (UTC+1), en ISO UTC. */
const minuitDe = (jour: string): string => new Date(Date.parse(`${jour}T00:00:00Z`) - DECALAGE_DE_COTONOU_MIN * 60_000).toISOString();
const lendemain = (jour: string): string => new Date(Date.parse(`${jour}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Toutes les lignes d'une requête, par pages de mille (le plafond de Supabase). */
async function parPages(requete: (de: number, a: number) => PromiseLike<{ data: Ligne[] | null; error: unknown }>): Promise<Ligne[]> {
  const tout: Ligne[] = [];
  for (let i = 0; i < PAGES_AU_PLUS; i += 1) {
    const { data, error } = await requete(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(String((error as { message?: string })?.message ?? error));
    const lot = data ?? [];
    tout.push(...lot);
    if (lot.length < PAGE) break;
  }
  return tout;
}

/** Des identifiants en tranches de cent : une liste `in` trop longue dépasse l'adresse. */
async function parTranches(ids: readonly string[], lis: (tranche: string[]) => Promise<Ligne[]>): Promise<Ligne[]> {
  const tout: Ligne[] = [];
  const uniques = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < uniques.length; i += 100) tout.push(...await lis(uniques.slice(i, i + 100)));
  return tout;
}

type Prestation = { name?: string; durationMin?: number; dureeParLongueur?: Partial<Record<string, number>> };

/** Le rendez-vous de la base, lu comme la règle le lit. Le prix n'est connu
    que FIGÉ (`prixFigeLu`) : le serveur ne lit pas le tarif de la tête. */
function rdvDe(l: Ligne, prestations: ReadonlyMap<string, Prestation>, nomDe: (id?: string) => string | undefined): RdvLu {
  const d = (l.data ?? {}) as Record<string, unknown> & RdvLu & { serviceIds?: string[]; clientName?: string; priceXof?: unknown; longueur?: string };
  return {
    ...d,
    id: l.id,
    branchId: (d.branchId as string | undefined) ?? (l.branch_id ?? undefined),
    qui: nomDe(d.clientId) ?? d.clientName,
    libelle: (d.serviceIds ?? []).map((id) => prestations.get(id)?.name).filter(Boolean).join(', ') || undefined,
    dureeMin: dureeLue(d, prestations),
    prixXof: prixFigeLu(d),
  };
}

/** Les comptes du personnel qui ont tenu le comptoir aujourd'hui : ceux qui
    ont ENCAISSÉ, c'est-à-dire écrit une pièce depuis le Trône (la trace,
    0092). « Qui a encaissé ce jour-là » (Yéman, 5 novembre 2026) : un maître
    qui a seulement posé ou déplacé un rendez-vous n'est pas prévenu. */
async function lesComptesDuComptoir(sb: Base, jour: string): Promise<string[]> {
  const lignes = await parPages((de, a) => sb.from('traces').select('id, compte')
    .eq('table_name', 'invoices').eq('porte', 'trone').not('compte', 'is', null)
    .gte('fait_le', minuitDe(jour)).lt('fait_le', minuitDe(lendemain(jour))).order('id').range(de, a));
  return [...new Set(lignes.map((t) => String(t.compte ?? '')).filter(Boolean))];
}

/** Une notification par compte, des nombres seulement : le titre et le corps
    viennent de `notificationDeLaCloture` (ou, pour le caissier, de
    `notificationDuComptoir` : des initiales et un montant). */
async function previens(sb: Base, url: string, service: string, jour: string, note: { titre: string; corps: string }, etiquette = ETIQUETTE): Promise<number> {
  const { data: souverains } = await sb.from('staff').select('user_id').eq('role', 'souverain');
  const direction = ((souverains ?? []) as Ligne[]).map((s) => String(s.user_id ?? '')).filter(Boolean);
  let comptoir: string[] = [];
  try { comptoir = await lesComptesDuComptoir(sb, jour); } catch (e) { dis('comptoir illisible', { motif: String((e as Error)?.message ?? e).slice(0, 80) }); }
  const { data: personnel } = comptoir.length ? await sb.from('staff').select('user_id').in('user_id', comptoir) : { data: [] };
  const destinataires = [...new Set([...direction, ...((personnel ?? []) as Ligne[]).map((s) => String(s.user_id ?? ''))].filter(Boolean))];
  let envoyes = 0;
  for (const userId of destinataires) {
    try {
      const r = await fetch(`${url}/functions/v1/push-notify`, {
        method: 'POST', signal: AbortSignal.timeout(ENVOI_MAX_MS),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${service}` },
        body: JSON.stringify({ mode: 'to-staff', userId, title: note.titre, body: note.corps, url: ADRESSE, tag: etiquette }),
      });
      envoyes += Number(((await r.json().catch(() => ({}))) as { sent?: number }).sent ?? 0) || 0;
    } catch (e) {
      dis('notification en échec', { motif: String((e as Error)?.message ?? e).slice(0, 80) });
    }
  }
  return envoyes;
}

/* ══ LA DÎME DU 1er · 15 décembre 2026 (L'équilibre du dirigeant, lot 2) ═══
   Les règles sont au bloc ⟨dime⟩ ; ici, ce qui lit et écrit. */
type MetaDeLaDime = { jeton: string; phoneId: string; modele: string };
const metaDeLaDime = (): MetaDeLaDime => ({
  jeton: (Deno.env.get('WA_TOKEN') ?? '').trim(),
  phoneId: (Deno.env.get('WA_PHONE_ID') ?? '').trim(),
  modele: (Deno.env.get('WA_TEMPLATE_DIME') ?? '').trim(),
});

/** LES NUMÉROS DU SOUVERAIN, jamais d'un gérant : les comptes `souverain`, leur
    fiche d'équipe (par le nom, la règle de la remise), leur téléphone. */
async function lesNumerosDuSouverain(sb: Base): Promise<{ numero: string; prenom: string }[]> {
  const { data: st, error } = await sb.from('staff').select('name').eq('role', 'souverain');
  if (error) { dis('dîme · souverains illisibles', { motif: String(error.message ?? '').slice(0, 80) }); return []; }
  const noms = new Set(((st ?? []) as Ligne[]).map((x) => String(x.name ?? '').trim()).filter(Boolean));
  if (noms.size === 0) return [];
  const { data: t } = await sb.from('team').select('id, data');
  const vus = new Set<string>();
  const out: { numero: string; prenom: string }[] = [];
  for (const x of (t ?? []) as Ligne[]) {
    const nom = String(x.data?.name ?? '').trim();
    const numero = numeroDeMeta(x.data?.phone);
    if (!noms.has(nom) || numero.length < 8 || vus.has(cleDuNumero(numero))) continue;
    vus.add(cleDuNumero(numero));
    out.push({ numero, prenom: nom.split(/\s+/)[0] });
  }
  return out;
}

/** SA FENÊTRE DE 24 HEURES : un message entrant de ce numéro depuis moins de 23 h 30. */
async function saFenetreEstOuverte(sb: Base, numero: string, ms: number): Promise<boolean> {
  const { data, error } = await sb.from('messages_wa').select('id').eq('data->>numero', numero).eq('data->>sens', 'entrant')
    .gte('data->>quand', new Date(ms - 23.5 * 3_600_000).toISOString()).limit(1);
  return !error && (data ?? []).length > 0;
}

/** Un message à Meta : l'identifiant rendu, ou rien (jamais d'exception). */
async function envoieDeLaDime(meta: MetaDeLaDime, charge: Record<string, unknown>): Promise<string> {
  try {
    const r = await fetch(`https://graph.facebook.com/v20.0/${meta.phoneId}/messages`, {
      method: 'POST', signal: AbortSignal.timeout(ENVOI_MAX_MS),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${meta.jeton}` },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...charge }),
    });
    const corps = (await r.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { message?: string } };
    if (!r.ok) { dis('dîme · envoi refusé', { motif: String(corps?.error?.message ?? `HTTP ${r.status}`).slice(0, 120) }); return ''; }
    return String(corps?.messages?.[0]?.id ?? '');
  } catch (e) {
    dis('dîme · envoi en échec', { motif: String((e as Error)?.message ?? e).slice(0, 80) });
    return '';
  }
}

/** LA TRACE AU FIL : neutre, ni le mot ni le chiffre (le gérant lit ce fil, 0102). */
async function laTraceNeutre(sb: Base, numero: string, waId: string, texte: string, modele?: string): Promise<void> {
  const idFil = `wa-${waId}`;
  await sb.from('messages_wa').upsert({
    id: idFil, branch_id: null,
    data: { id: idFil, waId, sens: 'sortant', numero, texte, type: 'text', quand: new Date().toISOString(), etat: 'en-route', ...(modele ? { modele } : {}), parQui: 'Opale' },
  }, { onConflict: 'id' });
}

/** Une notification au souverain seul, sans le mot ni le chiffre. */
async function previensLeSouverain(sb: Base, url: string, service: string, note: { titre: string; corps: string }): Promise<number> {
  const { data: souverains } = await sb.from('staff').select('user_id').eq('role', 'souverain');
  let envoyes = 0;
  for (const userId of [...new Set(((souverains ?? []) as Ligne[]).map((x) => String(x.user_id ?? '')).filter(Boolean))]) {
    try {
      const r = await fetch(`${url}/functions/v1/push-notify`, {
        method: 'POST', signal: AbortSignal.timeout(ENVOI_MAX_MS),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${service}` },
        body: JSON.stringify({ mode: 'to-staff', userId, title: note.titre, body: note.corps, url: '/trone/#/equilibre', tag: 'mnd-engagement' }),
      });
      envoyes += Number(((await r.json().catch(() => ({}))) as { sent?: number }).sent ?? 0) || 0;
    } catch (e) {
      dis('dîme · notification en échec', { motif: String((e as Error)?.message ?? e).slice(0, 80) });
    }
  }
  return envoyes;
}

/** La maison vedette, quand la dîme ne dit pas la sienne. */
async function laMaisonDeLaDime(sb: Base): Promise<string> {
  const { data } = await sb.from('branches').select('id, data').limit(100);
  const lignes = (data ?? []) as Ligne[];
  const b = lignes.find((x) => x.data?.flagship === true || x.data?.flagship === 'true') ?? lignes[0];
  return String(b?.id ?? '');
}

/** Les versements posés depuis le mois (une dîme se verse le mois suivant). */
async function lesVersementsDepuis(sb: Base, mois: string): Promise<{ id: string; branchId?: unknown; motif?: unknown; date?: unknown; amountXof?: unknown; dime?: { mois?: unknown } | null }[]> {
  const lignes = await parPages((de, a) => sb.from('prelevements').select('id, branch_id, data').gte('data->>date', `${mois}-01`).order('id').range(de, a));
  return lignes.map((l) => ({ ...(l.data ?? {}), id: String(l.id), branchId: l.data?.branchId ?? l.branch_id ?? undefined }));
}

/** Les deux lignes du Coffre d'un mois : la mise de côté et la sortie. */
async function lesLignesDuCoffre(sb: Base, branchId: string, mois: string): Promise<{ id: string; kind?: unknown; amountXof?: unknown; enveloppe?: unknown }[]> {
  const { data } = await sb.from('coffre_movements').select('id, data').in('id', [idDeLaMiseDeCote(branchId, mois), idDeLaSortieDuCoffre(branchId, mois)]);
  return ((data ?? []) as Ligne[]).map((l) => ({ ...(l.data ?? {}), id: String(l.id) }));
}

/** ① L'ARRÊT DU MOIS CLOS, ② LE RAPPEL DU 1er. Rend des marques, jamais un montant. */
async function laDimeDuPremier(sb: Base, url: string, service: string, ici: { jour: string; heure: number }, ms: number): Promise<Record<string, unknown>> {
  const moisCourant = ici.jour.slice(0, 7);
  const { data: lu, error } = await sb.from('documents').select('data, updated_at').eq('key', CLE_DE_L_EQUILIBRE).maybeSingle();
  if (error || !lu?.data) return { rien: error ? 'document illisible' : 'aucun document' };
  let doc = lu.data as Record<string, unknown>;
  let version = typeof lu.updated_at === 'string' ? lu.updated_at : '';
  /* Toute écriture sous condition : si la direction écrit à cet instant, on
     repasse à l'heure suivante. */
  const ecris = async (dimes: DimeGardee[]): Promise<boolean> => {
    if (!version) return false;
    const { data: ecrit } = await sb.from('documents').update({ data: { ...doc, dimes } }).eq('key', CLE_DE_L_EQUILIBRE).eq('updated_at', version).select('updated_at');
    const ligne = ((ecrit ?? []) as { updated_at?: string }[])[0];
    if (!ligne) return false;
    doc = { ...doc, dimes };
    version = String(ligne.updated_at ?? '');
    return true;
  };
  const dimesDe = (): DimeGardee[] => (Array.isArray(doc.dimes) ? doc.dimes as DimeGardee[] : []);
  let arretee = false;
  const apres = arretDuPremier(dimesDe(), moisCourant, new Date(ms).toISOString());
  if (apres) {
    if (!(await ecris(apres))) return { rien: 'le document a bougé (arrêt)' };
    arretee = true;
  }
  const mois = moisPrecedent(moisCourant);
  const dime = dimesDe().find((d) => d.mois === mois);
  if (!dime) return { arretee };
  const branchId = String(dime.branchId ?? '') || await laMaisonDeLaDime(sb);
  if (!branchId) return { arretee, rien: 'aucune maison' };
  const verse = verseePourLeMois(await lesVersementsDepuis(sb, mois), branchId, mois);
  if (!rappelAFaire({ moisCourant, jour: ici.jour, heure: ici.heure, dime, verseXof: verse })) return { arretee, rappel: false };
  /* La marque d'abord : deux passages ne rappellent jamais deux fois. */
  if (!(await ecris(avecLeRappel(dimesDe(), mois, new Date(ms).toISOString())))) return { arretee, rien: 'le document a bougé (rappel)' };
  const auCoffre = auCoffrePourLeMois(await lesLignesDuCoffre(sb, branchId, mois), branchId, mois);
  const meta = metaDeLaDime();
  let parWhatsApp = 0;
  let horsFenetre = 0;
  if (meta.jeton && meta.phoneId) {
    for (const s of await lesNumerosDuSouverain(sb)) {
      const corps = texteDuRappel({ prenom: s.prenom, mois, dimeXof: dime.dimeXof, auCoffreXof: auCoffre });
      let waId = '';
      if (await saFenetreEstOuverte(sb, s.numero, ms)) {
        waId = await envoieDeLaDime(meta, {
          to: s.numero, type: 'interactive',
          interactive: { type: 'button', body: { text: corps }, action: { buttons: [{ type: 'reply', reply: { id: idDuBoutonVersee(branchId, mois), title: BOUTON_VERSEE } }] } },
        });
      } else if (meta.modele) {
        waId = await envoieDeLaDime(meta, {
          to: s.numero, type: 'template',
          template: { name: meta.modele, language: { code: 'fr' }, components: composantsDuRappel({ prenom: s.prenom, mois, dimeXof: dime.dimeXof, branchId }) },
        });
      } else horsFenetre += 1;
      if (waId) { parWhatsApp += 1; await laTraceNeutre(sb, s.numero, waId, TRACE_DU_RAPPEL, meta.modele || undefined); }
    }
  }
  const notifies = await previensLeSouverain(sb, url, service, NOTIFICATION_DU_RAPPEL);
  return { arretee, rappel: true, parWhatsApp, horsFenetre, notifies };
}

/** ③ LE TOUCHER « VERSÉE », relayé par le webhook : le versement et la sortie
    du Coffre, chacun sous son identifiant du mois. Rend un code, jamais un montant. */
async function laDimeVersee(sb: Base, corps: { id?: unknown; numero?: unknown }, ms: number): Promise<Record<string, unknown>> {
  const b = lisLeBoutonVersee(corps.id);
  const numero = numeroDeMeta(corps.numero);
  if (!b || !numero) return { ok: false, code: 'bouton' };
  const souverains = await lesNumerosDuSouverain(sb);
  if (!souverains.some((x) => cleDuNumero(x.numero) === cleDuNumero(numero))) { dis('dîme · toucher venu d’un autre numéro'); return { ok: false, code: 'pas-le-souverain' }; }
  const meta = metaDeLaDime();
  const reponds = async (texte: string): Promise<void> => {
    if (!meta.jeton || !meta.phoneId) return;
    const waId = await envoieDeLaDime(meta, { to: numero, type: 'text', text: { body: texte } });
    if (waId) await laTraceNeutre(sb, numero, waId, TRACE_DE_LA_REPONSE);
  };
  const { data: lu } = await sb.from('documents').select('data').eq('key', CLE_DE_L_EQUILIBRE).maybeSingle();
  const doc = (lu?.data ?? {}) as { dimes?: unknown; paroisse?: string; moyen?: string };
  const dime = (Array.isArray(doc.dimes) ? doc.dimes as DimeGardee[] : []).find((d) => d && d.mois === b.mois);
  if (!dime || dime.etat !== 'arretee' || !(dime.dimeXof > 0)) { await reponds(TEXTE_DIME_INTROUVABLE); return { ok: false, code: 'introuvable' }; }
  const reste = dime.dimeXof - verseePourLeMois(await lesVersementsDepuis(sb, b.mois), b.branchId, b.mois);
  if (reste <= 0) { await reponds(texteApresVersee({ mois: b.mois, dimeXof: dime.dimeXof, deja: true })); return { ok: true, code: 'deja' }; }
  const jour = aCotonouLe(ms).jour;
  const v = versementDeLaDime({ branchId: b.branchId, mois: b.mois, dimeXof: reste, date: jour, paroisse: doc.paroisse, moyen: doc.moyen, par: 'WhatsApp', le: new Date(ms).toISOString() });
  const { error: errV } = await sb.from('prelevements').insert({ id: v.id, branch_id: b.branchId, data: v });
  if (errV) {
    const { data: deja } = await sb.from('prelevements').select('id').eq('id', v.id).maybeSingle();
    if (deja) { await reponds(texteApresVersee({ mois: b.mois, dimeXof: dime.dimeXof, deja: true })); return { ok: true, code: 'deja' }; }
    dis('dîme · versement non écrit', { motif: String(errV.message ?? '').slice(0, 80) });
    return { ok: false, code: 'echec' };
  }
  const auCoffre = auCoffrePourLeMois(await lesLignesDuCoffre(sb, b.branchId, b.mois), b.branchId, b.mois);
  const sortie = sortieDuCoffre({ branchId: b.branchId, mois: b.mois, montantXof: Math.min(auCoffre, reste), date: jour, paroisse: doc.paroisse });
  if (sortie) {
    const { error: errS } = await sb.from('coffre_movements').insert({ id: sortie.id, branch_id: b.branchId, data: sortie });
    if (errS) dis('dîme · sortie du Coffre non écrite', { motif: String(errS.message ?? '').slice(0, 80) });
  }
  await reponds(texteApresVersee({ mois: b.mois, dimeXof: reste, deja: false }));
  return { ok: true, code: 'versee', duCoffre: !!sortie };
}

/* LA CLÉ COMPARÉE SANS RIEN LAISSER FUIR (17 novembre 2026, revue de code) :
   copie du bloc de src/shared/cle-du-cron-pur.ts, réécrite par
   scripts/terminer-copie-serveur.mjs ; scripts/verifie-la-cle-du-cron.mjs la
   compare. */
/* ══ LE BUREAU D'OPALE · 25 décembre 2026 (mission du 25 décembre, phases C, F, G) ══
   La routine serveur du bureau : LA MÊME FONCTION, appelée chaque heure de
   7 h à 20 h à Cotonou avec {"moment":"bureau"} (cron `le-bureau-d-opale`,
   0305). La règle est le bloc ⟨bureau-d-opale⟩ ci-dessus, recopié de
   src/shared/bureau-d-opale-pur.ts (le banc `verifie-le-bureau-d-opale`
   compare la copie à l'original) ; ici, ce qui lit et écrit.

   ELLE LIT L'HORIZON ENTIER (120 jours) : les rendez-vous, leurs pièces et
   toute pièce non soldée, les fiches, la salle d'attente, les décisions
   tranchées, les demandes à l'équipe et le journal du bureau (deux documents
   partagés, `mnd_bureau_demandes` et `mnd_bureau_faits`), les collectes MTN
   que rien ne porte. Elle ne lit pas le tarif de la tête : un prix non figé
   lui est inconnu, et le dossier se tranche au Trône, qui le lit.

   ELLE FAIT SEULE, en mode « actif » (`mnd_settings.bureau.mode`) : les
   gestes de Grenat (honoré, relier, le reçu par la salle), l'état que
   l'équipe a dit, la question à l'équipe par WhatsApp (modèle
   WA_TEMPLATE_RDV_A_EU_LIEU, au maître du rendez-vous, déposée en salle
   d'attente : le facteur la porte, cette fonction ne parle jamais à Meta).
   JAMAIS : l'émission
   d'une facture (elle se fait au Trône, qui porte la numérotation et les
   lignes), une facture non réglée (14 novembre 2026), un prix, un paiement,
   une remise, un effacement.

   CHAQUE GESTE se relit sur la ligne fraîche (`gesteDuBureauToujoursValable`),
   s'écrit sous condition `updated_at`, et se note au journal du bureau par
   référence de dossier, sans nom de cliente. Le mode « essai » (le défaut,
   l'activation progressive) dit tout et n'écrit que son compte rendu
   (`clotures_de_grenat`, « <maison>|<jour>|bureau-<heure> »). À 19 h, le
   rapport du soir (des nombres, jamais une cliente) va à la direction, une
   fois par jour.

   LA RÉPONSE DE L'ÉQUIPE (geste `bureau-reponse`, relayé par le webhook sous
   la clé service) : le numéro est celui à qui la question est partie, la
   question n'était pas répondue ; la réponse s'écrit sur la demande, l'état
   qu'elle dit s'écrit sur le rendez-vous s'il est encore « confirmé », et
   le webhook dit « c'est noté » sur le fil (le mot rendu ici). Ce n'est pas Opale qui dit venue
   ou absente : c'est la main qui l'a vue. */
const CLE_DES_DEMANDES = 'mnd_bureau_demandes';
const CLE_DES_FAITS = 'mnd_bureau_faits';
const TYPE_DE_LA_QUESTION = 'bureau-d-opale';
const PAR_QUI_DU_BUREAU = 'Opale';
const ETIQUETTE_DU_BUREAU = 'mnd-bureau';
const ADRESSE_DU_BUREAU = '/trone/#/la-journee?bureau=pret';
const HEURE_DU_RAPPORT = 19;
/** La devise de la Maison (DEVISE_COMPLETE, shared/identite) ; le banc la compare. */
const DEVISE_DU_BUREAU = 'mi nyɔ́ ɖɛkpɛ, votre beauté est déjà là';

type ModeDuBureau = 'essai' | 'actif' | 'eteint';
type ReglagesDuBureau = { mode: ModeDuBureau; emissionSeule: boolean };
/** `mode` absent = « essai » : la routine lit et juge, n'écrit que son compte rendu. */
function reglagesDuBureau(brut: unknown): ReglagesDuBureau {
  const o = (brut && typeof brut === 'object' ? brut : {}) as { mode?: unknown; emissionSeule?: unknown };
  const mode: ModeDuBureau = o.mode === 'actif' || o.mode === 'eteint' ? o.mode : 'essai';
  return { mode, emissionSeule: o.emissionSeule === true };
}

/** Le modèle de la question (WA_TEMPLATE_RDV_A_EU_LIEU) ; le facteur porte le colis, cette fonction ne parle jamais à Meta. */
type MetaDuBureau = { modele: string };
/** Le type des lignes de salle du bureau ; le facteur les porte comme celles de l'équipe du matin (colis « whatsapp »). */
type FaitDuBureauEcrit = FaitDOpaleLu & { par: string };

/** Le numéro tel que Meta l'attend (229, 01, huit chiffres) : la lecture de l'équipe du matin. */
const numeroDuBureau = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
};
const numeroQuiPartDuBureau = (n: string): boolean => /^22901\d{8}$/.test(n);
/** Le ménage du journal et des demandes : rien au-delà de l'horizon. */
const menageDuBureau = <T extends { le: string }>(v: readonly T[], maintenantMs: number): T[] =>
  v.filter((x) => { const t = Date.parse(x.le); return !Number.isFinite(t) || maintenantMs - t <= HORIZON_PAR_DEFAUT_JOURS * 86_400_000; });

/** UN DOCUMENT PARTAGÉ SE CHANGE SUR CE QU'IL EST : relu, transformé, écrit
    seulement s'il n'a pas bougé entre-temps (sinon relu, trois fois). Le
    Trône l'amorce vide (`bindDocument`) : l'upsert ne gagne que s'il n'existe
    pas encore. `transforme` rend null : rien à écrire. */
async function changeLeDocumentDuBureau<T>(sb: Base, cle: string, transforme: (v: T[]) => T[] | null): Promise<boolean> {
  for (let essai = 0; essai < 3; essai += 1) {
    const { data: lu, error } = await sb.from('documents').select('data, updated_at').eq('key', cle).maybeSingle();
    if (error) throw new Error(String((error as { message?: string })?.message ?? error));
    const avant = Array.isArray(lu?.data) ? (lu.data as T[]) : [];
    const neuf = transforme(avant);
    if (neuf === null) return false;
    const maintenant = new Date().toISOString();
    const { data: ecrit } = lu
      ? await sb.from('documents').update({ data: neuf, updated_at: maintenant }).eq('key', cle).eq('updated_at', lu.updated_at).select('key')
      : await sb.from('documents').upsert({ key: cle, data: neuf, updated_at: maintenant }, { onConflict: 'key', ignoreDuplicates: true }).select('key');
    if ((ecrit ?? []).length > 0) return true;
  }
  return false;
}

/** Le rendez-vous tel que le bureau le lit : celui de Grenat, et si son prix est figé. */
function rdvDuBureauDe(l: Ligne, prestations: ReadonlyMap<string, Prestation>, nomDe: (id?: string) => string | undefined): RdvDuBureau {
  const d = (l.data ?? {}) as { priceXof?: unknown; serviceIds?: unknown; master?: unknown };
  const maitre = String(d.master ?? '').trim();
  return { ...rdvDe(l, prestations, nomDe), prixFige: typeof d.priceXof === 'number', serviceIds: Array.isArray(d.serviceIds) ? (d.serviceIds as string[]) : undefined, ...(maitre ? { maitre } : {}) };
}
const pieceDuBureauDe = (l: Ligne): PieceDuBureau => ({ ...((l.data ?? {}) as PieceDuBureau), id: l.id, branchId: (l.data?.branchId as string | undefined) ?? (l.branch_id ?? undefined) });

type LectureDuBureau = {
  rdvs: RdvDuBureau[]; pieces: PieceDuBureau[]; fiches: FicheLue[]; envois: EnvoiDePapierLu[]; decisions: DecisionLue[];
  demandes: DemandeALEquipeLue[]; faits: FaitDuBureauEcrit[]; collectes: CollecteLue[];
  prestations: Map<string, Prestation>; nomDe: (id?: string) => string | undefined;
};

/** Tout ce que le bureau lit, sur l'horizon : LU, JAMAIS ÉCRIT ici. */
async function litLeBureau(sb: Base, o: { aujourdhui: string; horizonJours: number }): Promise<LectureDuBureau> {
  const debut = new Date(Date.parse(`${o.aujourdhui}T12:00:00Z`) - o.horizonJours * 86_400_000).toISOString().slice(0, 10);
  let lignesRdv = await parPages((de, a) => sb.from('appointments').select('id, branch_id, data, updated_at').gte('data->>date', debut).lte('data->>date', o.aujourdhui).order('id').range(de, a));
  const pieces = new Map<string, Ligne>();
  for (const l of await parPages((de, a) => sb.from('invoices').select('id, branch_id, data, updated_at').gte('data->>date', debut).order('id').range(de, a))) pieces.set(l.id, l);
  /* Un reste dû n'a pas d'horizon : toute pièce non soldée se lit. */
  for (const l of await parPages((de, a) => sb.from('invoices').select('id, branch_id, data, updated_at').neq('data->>status', 'payée').order('id').range(de, a))) pieces.set(l.id, l);
  for (const l of await parTranches(lignesRdv.map((l) => l.id), async (t) => (await sb.from('invoices').select('id, branch_id, data, updated_at').in('data->>apptId', t)).data ?? [])) pieces.set(l.id, l);
  const idsDesFiches = [...lignesRdv.map((l) => String(l.data?.clientId ?? '')), ...[...pieces.values()].flatMap((l) => [String(l.data?.clientId ?? ''), String(l.data?.forClientId ?? '')])];
  const lignesFiches = await parTranches(idsDesFiches, async (t) => (await sb.from('clients').select('id, data').in('id', t)).data ?? []);
  /* Les fiches d'essai et le service des essais : hors du bureau, comme hors de la clôture. */
  const SERVICE_D_ESSAI = 'doiqyq0g0m';
  const fichesDEssai = new Set(lignesFiches.filter((l) => l.data?.essai === true).map((l) => String(l.id)));
  const rdvEssai = (d: Record<string, unknown> | null | undefined): boolean =>
    (Array.isArray(d?.serviceIds) && (d?.serviceIds as unknown[]).includes(SERVICE_D_ESSAI)) || fichesDEssai.has(String(d?.clientId ?? ''));
  const idsRdvEssai = new Set(lignesRdv.filter((l) => rdvEssai(l.data)).map((l) => String(l.id)));
  lignesRdv = lignesRdv.filter((l) => !idsRdvEssai.has(String(l.id)));
  for (const [id, l] of [...pieces.entries()]) {
    if (fichesDEssai.has(String(l.data?.clientId ?? '')) || idsRdvEssai.has(String(l.data?.apptId ?? ''))) pieces.delete(id);
  }
  const prestations = new Map<string, Prestation>();
  for (const l of await parPages((de, a) => sb.from('catalog_services').select('id, data').order('id').range(de, a))) prestations.set(l.id, (l.data ?? {}) as Prestation);
  const fiches: FicheLue[] = lignesFiches.map((l) => {
    const d = (l.data ?? {}) as { name?: string; sansPapiersWa?: boolean; phone?: string; prixFixes?: Record<string, unknown> };
    return { id: l.id, nom: d.name, sansPapiersWa: d.sansPapiersWa === true, aUnNumero: !!String(d.phone ?? '').trim(), prixConvenus: Object.values(d.prixFixes ?? {}).some((v) => typeof v === 'number' && v > 0) };
  });
  const nomDe = (id?: string) => (id ? fiches.find((c) => c.id === id)?.nom : undefined);
  const rdvs = lignesRdv.map((l) => rdvDuBureauDe(l, prestations, nomDe));
  const lesPieces = [...pieces.values()].map(pieceDuBureauDe);
  const decisionsBrutes = await parPages((de, a) => sb.from('cloture_decisions').select('id, branch_id, data').order('id').range(de, a));
  const decisions: DecisionLue[] = decisionsBrutes.map((l) => ({ ...((l.data ?? {}) as DecisionLue), cle: String(l.data?.cle ?? ''), branchId: String(l.data?.branchId ?? l.branch_id ?? '') } as DecisionLue)).filter((d) => !!d.cle);
  const papiers = await parTranches([...pieces.keys()], async (t) => (await sb.from('envois').select('id, data').eq('data->>type', TYPE_DU_PAPIER).in('data->>invoiceId', t)).data ?? []);
  const envois: EnvoiDePapierLu[] = papiers.map((l) => ({ id: l.id, type: String(l.data?.type ?? ''), statut: String(l.data?.statut ?? ''), invoiceId: String(l.data?.invoiceId ?? '') }));
  const { data: docs } = await sb.from('documents').select('key, data').in('key', [CLE_DES_DEMANDES, CLE_DES_FAITS]);
  const doc = (k: string): unknown[] => { const v = ((docs ?? []) as { key: string; data: unknown }[]).find((d) => d.key === k)?.data; return Array.isArray(v) ? v : []; };
  const demandes = doc(CLE_DES_DEMANDES).filter((d): d is DemandeALEquipeLue => !!d && typeof d === 'object' && typeof (d as DemandeALEquipeLue).rdvId === 'string');
  const faits = doc(CLE_DES_FAITS).filter((d): d is FaitDuBureauEcrit => !!d && typeof d === 'object' && typeof (d as FaitDOpaleLu).reference === 'string');
  /* Les collectes MTN que rien ne porte (0200). Une table illisible ne retient pas le bureau. */
  let collectes: CollecteLue[] = [];
  try {
    const lignes = await parPages((de, a) => sb.from('collectes_mtn').select('reference, rdv_id, branch_id, montant_xof, pourboire_xof, repondu_le, transaction_mtn')
      .eq('etat', 'recu').not('a_rapprocher', 'is', null).is('pose_le', null).order('reference').range(de, a));
    const clientDuRdv = new Map(rdvs.map((r) => [r.id, r.clientId] as const));
    collectes = lignes.map((c) => {
      const rdvId = c.rdv_id ? String(c.rdv_id) : undefined;
      const clientId = rdvId ? clientDuRdv.get(rdvId) : undefined;
      return {
        id: String(c.reference), montantXof: Math.max(0, (Number(c.montant_xof) || 0) - (Number(c.pourboire_xof) || 0)), moyen: 'MTN MoMo',
        le: String(c.repondu_le ?? new Date().toISOString()), ...(c.transaction_mtn ? { reference: String(c.transaction_mtn) } : {}), ...(rdvId ? { rdvId } : {}), ...(clientId ? { clientId } : {}),
        branchId: c.branch_id ? String(c.branch_id) : undefined,
      } as CollecteLue & { branchId?: string };
    });
  } catch (e) {
    dis('bureau · collectes illisibles', { motif: String((e as Error)?.message ?? e).slice(0, 80) });
  }
  return { rdvs, pieces: lesPieces, fiches, envois, decisions, demandes, faits, collectes, prestations, nomDe };
}

/** LA QUESTION À L'ÉQUIPE, par WhatsApp, au maître du rendez-vous : « Ce
    rendez-vous a-t-il eu lieu ? » avec trois boutons. UNE LIGNE DE SALLE par
    rendez-vous (`bureau-venue-<rdv>`), déposée « en-attente » avec son colis :
    le facteur (envois-partent) la porte à Meta, cette fonction ne parle jamais
    à Meta elle-même (la règle de la clôture). Déjà là, elle ne repart pas ;
    en échec, elle se reprend. */
async function poseLaQuestion(
  sb: Base, o: { rdv: Ligne; jour: string; branche: string; meta: MetaDuBureau; prenom?: string; soin?: string },
): Promise<{ ok: true; appel: string; deja: boolean } | { ok: false; motif: string }> {
  if (!o.meta.modele) return { ok: false, motif: 'le modèle WhatsApp de la question (WA_TEMPLATE_RDV_A_EU_LIEU) n’est pas posé' };
  const d = (o.rdv.data ?? {}) as { master?: unknown; date?: unknown; time?: unknown };
  const maitre = String(d.master ?? '').trim();
  if (!maitre) return { ok: false, motif: 'le rendez-vous n’a pas de maître' };
  const { data: m } = await sb.from('team').select('id, data').eq('id', maitre).maybeSingle();
  const fiche = (m?.data ?? {}) as { name?: unknown; phone?: unknown; archiveeLe?: unknown };
  const numero = numeroDuBureau(fiche.phone);
  if (!m || !numeroQuiPartDuBureau(numero)) return { ok: false, motif: 'le maître du rendez-vous n’a pas de numéro WhatsApp' };
  if (fiche.archiveeLe) return { ok: false, motif: 'le maître du rendez-vous a quitté la Maison' };
  const appel = String(fiche.name ?? '').trim().split(/\s+/)[0] || 'vous';
  const id = idDeLaQuestion(o.rdv.id);
  const { data: deja } = await sb.from('envois').select('id, data').eq('id', id).maybeSingle();
  if (deja && String(deja.data?.statut ?? '') !== 'échec') return { ok: true, appel, deja: true };
  const q = questionALEquipe({ appel, jour: String(d.date ?? o.jour), heure: typeof d.time === 'string' ? d.time : undefined, prenom: o.prenom, soin: o.soin });
  const composants = [
    { type: 'body', parameters: q.variables.map((text) => ({ type: 'text', text })) },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: chargeDuBoutonDuBureau(o.rdv.id, 'venue') }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: chargeDuBoutonDuBureau(o.rdv.id, 'absente') }] },
    { type: 'button', sub_type: 'quick_reply', index: '2', parameters: [{ type: 'payload', payload: chargeDuBoutonDuBureau(o.rdv.id, 'annulee') }] },
  ];
  const quand = new Date().toISOString();
  const ligne = {
    id, branchId: o.branche, type: TYPE_DE_LA_QUESTION, genre: 'question-venue', canal: 'whatsapp', apptId: o.rdv.id, dateRdv: String(d.date ?? o.jour), staffId: maitre, numero, jour: o.jour,
    quand, deposeLe: quand, partA: quand, statut: 'en-attente', parQui: PAR_QUI_DU_BUREAU,
    colis: { genre: 'whatsapp', numero, modele: o.meta.modele, parQui: PAR_QUI_DU_BUREAU, texteAuFil: q.texte, composants },
  };
  const { error } = await sb.from('envois').upsert({ id, branch_id: o.branche, data: ligne }, { onConflict: 'id' });
  return error ? { ok: false, motif: `dépôt refusé : ${String(error.message ?? '').slice(0, 80)}` } : { ok: true, appel, deja: false };
}
const idDeLaQuestion = (rdvId: string): string => `bureau-venue-${rdvId}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 160);

/** Un mot à l'équipe sur son fil, après son bouton : « c'est noté », par la salle d'attente (un SMS de la salle ne convient pas : c'est WhatsApp ; le colis « whatsapp » exige un modèle, la réponse à un bouton pressé dans les 24 h part en texte libre par le webhook lui-même). Ici : rien ; le webhook répond sur le fil. */

/** Le rapport du soir à la direction (les souverains), des nombres seulement. */
async function previensLaDirectionDuBureau(sb: Base, url: string, service: string, corps: string): Promise<number> {
  const { data: souverains } = await sb.from('staff').select('user_id').eq('role', 'souverain');
  let envoyes = 0;
  for (const userId of [...new Set(((souverains ?? []) as Ligne[]).map((x) => String(x.user_id ?? '')).filter(Boolean))]) {
    try {
      const r = await fetch(`${url}/functions/v1/push-notify`, {
        method: 'POST', signal: AbortSignal.timeout(ENVOI_MAX_MS),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${service}` },
        body: JSON.stringify({ mode: 'to-staff', userId, title: 'Le bureau d’Opale', body: corps, url: ADRESSE_DU_BUREAU, tag: ETIQUETTE_DU_BUREAU }),
      });
      envoyes += Number(((await r.json().catch(() => ({}))) as { sent?: number }).sent ?? 0) || 0;
    } catch (e) {
      dis('bureau · notification en échec', { motif: String((e as Error)?.message ?? e).slice(0, 80) });
    }
  }
  return envoyes;
}

/** L'état que l'équipe a dit, écrit sur la ligne du rendez-vous. */
function rdvAvecLEtatDit(d: Record<string, unknown>, etat: 'honoré' | 'absente' | 'annulé', le: string, jour: string, moment: string): Record<string, unknown> {
  if (etat === 'honoré') return { ...d, status: 'honoré', honoreParGrenat: { le, moment } };
  if (etat === 'absente') return { ...d, status: 'annulé', annuleeLe: le, absente: { le: jour, par: 'l’équipe' } };
  return { ...d, status: 'annulé', annuleeLe: le, annuleePar: 'cliente' };
}

/** LE PASSAGE DU BUREAU : lire, juger, faire les gestes sûrs, noter, compter, prévenir. */
async function lePassageDuBureau(
  sb: Base, url: string, service: string, o: { maintenantMs: number; essai: boolean; reglages: ReglagesDuBureau; meta: MetaDuBureau; rapport?: boolean },
): Promise<Record<string, unknown>> {
  const ici = aCotonouLe(o.maintenantMs);
  const jour = ici.jour;
  const lu = await litLeBureau(sb, { aujourdhui: jour, horizonJours: HORIZON_PAR_DEFAUT_JOURS });
  let rdvs = lu.rdvs;
  let lesPieces = lu.pieces;
  let envois = lu.envois;
  const nouveauxFaits: FaitDuBureauEcrit[] = [];
  const nouvellesDemandes: DemandeALEquipeLue[] = [];
  const branches = [...new Set([...rdvs.map((r) => r.branchId ?? ''), ...lesPieces.map((p) => p.branchId ?? '')].filter(Boolean))];
  const resultats: Record<string, unknown>[] = [];
  const total = { dossiers: 0, ouverts: 0, gestes: 0, passes: 0, questions: 0 };
  let rapportNotifie = 0;
  const prenomDe = (id?: string): string | undefined => { const n = lu.nomDe(id); return n ? n.trim().split(/\s+/)[0] : undefined; };

  for (const branche of branches) {
    const faitsDe = (): FaitsDuBureau => ({
      aujourdhui: jour, maintenantMs: o.maintenantMs, branchId: branche, rdvs, pieces: lesPieces, fiches: lu.fiches,
      collectes: lu.collectes.filter((c) => { const b = (c as CollecteLue & { branchId?: string }).branchId; return !b || b === branche; }),
      demandes: [...lu.demandes, ...nouvellesDemandes], faits: [...lu.faits, ...nouveauxFaits], envois,
      decisions: lu.decisions.filter((d) => { const b = (d as DecisionLue & { branchId?: string }).branchId; return !b || b === branche; }),
    });
    const dossiers = dossiersDuBureau(faitsDe());
    const gestes = gestesSeule(dossiers, { emissionSeule: o.reglages.emissionSeule });
    const faits: { genre: string; cle: string; dit: string }[] = [];
    const passes: { cle: string; pourquoi: string }[] = [];
    const referenceDe = (g: GesteDuBureau): string => dossiers.find((d) => d.gesteSur?.cle === g.cle)?.reference ?? ('rdvId' in g && g.rdvId ? `enc:rdv:${g.rdvId}` : `enc:piece:${(g as { pieceId?: string }).pieceId ?? ''}`);
    const note = (g: GesteDuBureau, dit: string) => nouveauxFaits.push({ reference: referenceDe(g), le: new Date().toISOString(), dit, par: PAR_QUI_DU_BUREAU });

    /* LES QUESTIONS NOTÉES AU TRÔNE ET JAMAIS PARTIES (« Demander à l'équipe »
       sans WhatsApp au Trône) : elles partent d'ici, si le rendez-vous attend
       toujours sa réponse. */
    const questionsEnAttente = dossiers.filter((d) => d.boite === 'attend' && d.rdvId && !d.gesteSur && lu.demandes.some((x) => x.rdvId === d.rdvId && !x.reponse));
    const gestesDesQuestions: GesteDuBureau[] = questionsEnAttente.map((d) => ({ genre: 'demander-a-l-equipe', cle: `venue:${d.rdvId}`, rdvId: d.rdvId!, dit: `${d.jour} ${d.heure ?? ''} : la question notée au Trône part à l’équipe.` }));

    /* LE GARDE-FOU (26 décembre 2026) : cinq questions au plus par personne et par passage, les plus récentes d'abord ; les autres attendent l'heure suivante. */
    const { gardes: gestesDuPassage, ecartes } = questionsAPoser([...gestes, ...gestesDesQuestions], { maitreDe: (id) => rdvs.find((r) => r.id === id)?.maitre, jourDe: (id) => rdvs.find((r) => r.id === id)?.date });
    for (const e of ecartes) passes.push({ cle: e.geste.cle, pourquoi: e.pourquoi });
    for (const g of gestesDuPassage) {
      if (g.genre === 'emettre-la-facture') { passes.push({ cle: g.cle, pourquoi: 'l’émission d’une facture se fait au Trône (« Valider »)' }); continue; }
      if (g.genre === 'envoyer-le-papier' && g.papier !== 'recu') { passes.push({ cle: g.cle, pourquoi: 'une facture non réglée ne part que par la direction (14 novembre 2026)' }); continue; }
      if (o.essai) { faits.push({ genre: g.genre, cle: g.cle, dit: `(essai, rien écrit) ${g.dit}` }); continue; }
      const idRdv = 'rdvId' in g ? g.rdvId : undefined;
      const idPiece = g.genre === 'relier-la-piece' || g.genre === 'envoyer-le-papier' ? g.pieceId : undefined;
      const frais = idRdv ? (await sb.from('appointments').select('id, branch_id, data, updated_at').eq('id', idRdv).maybeSingle()).data as Ligne | null : null;
      const fraiche = idPiece ? (await sb.from('invoices').select('id, branch_id, data, updated_at').eq('id', idPiece).maybeSingle()).data as Ligne | null : null;
      if ((idRdv && !frais) || (idPiece && !fraiche)) { passes.push({ cle: g.cle, pourquoi: 'la ligne n’existe plus' }); continue; }
      const rdvsFrais = frais ? rdvs.map((r) => (r.id === frais.id ? rdvDuBureauDe(frais, lu.prestations, lu.nomDe) : r)) : rdvs;
      const piecesFraiches = fraiche ? lesPieces.map((p) => (p.id === fraiche.id ? pieceDuBureauDe(fraiche) : p)) : lesPieces;
      const encoreVrai = g.genre === 'demander-a-l-equipe' && gestesDesQuestions.includes(g)
        ? dossiersDuBureau({ ...faitsDe(), rdvs: rdvsFrais }).some((d) => d.rdvId === g.rdvId && d.boite === 'attend')
        : gesteDuBureauToujoursValable(g, { ...faitsDe(), rdvs: rdvsFrais, pieces: piecesFraiches });
      if (!encoreVrai) { passes.push({ cle: g.cle, pourquoi: 'la donnée a bougé' }); continue; }
      const le = new Date().toISOString();

      if (g.genre === 'passer-honore' && frais) {
        const data = { ...(frais.data ?? {}), status: 'honoré', honoreParGrenat: { le, moment: 'bureau' } };
        const { data: ecrit } = await sb.from('appointments').update({ data }).eq('id', frais.id).eq('updated_at', frais.updated_at).select('id');
        if (!(ecrit ?? []).length) { passes.push({ cle: g.cle, pourquoi: 'la donnée a bougé' }); continue; }
        rdvs = rdvs.map((r) => (r.id === frais.id ? { ...r, status: 'honoré', honoreParGrenat: { le, moment: 'bureau' } } : r));
        faits.push({ genre: g.genre, cle: g.cle, dit: g.dit }); note(g, 'Passé honoré (réglé en entier).');
      } else if (g.genre === 'noter-l-etat' && frais) {
        const statut = String(frais.data?.status ?? '');
        if (statut === 'honoré' || statut === 'annulé') { passes.push({ cle: g.cle, pourquoi: `le Carnet le disait déjà ${statut}` }); continue; }
        const data = rdvAvecLEtatDit(frais.data ?? {}, g.etat, le, jour, 'equipe');
        const { data: ecrit } = await sb.from('appointments').update({ data }).eq('id', frais.id).eq('updated_at', frais.updated_at).select('id');
        if (!(ecrit ?? []).length) { passes.push({ cle: g.cle, pourquoi: 'la donnée a bougé' }); continue; }
        rdvs = rdvs.map((r) => (r.id === frais.id ? ({ ...r, ...data, id: r.id } as RdvDuBureau) : r));
        faits.push({ genre: g.genre, cle: g.cle, dit: g.dit }); note(g, `${g.etat === 'honoré' ? 'Passé honoré' : g.etat === 'absente' ? 'Notée absente' : 'Noté annulé'}, sur la réponse de l’équipe.`);
      } else if (g.genre === 'relier-la-piece' && frais && fraiche) {
        const { data: ecrit } = await sb.from('invoices').update({ data: { ...(fraiche.data ?? {}), apptId: frais.id } })
          .eq('id', fraiche.id).eq('updated_at', fraiche.updated_at).select('id');
        if (!(ecrit ?? []).length) { passes.push({ cle: g.cle, pourquoi: 'la donnée a bougé' }); continue; }
        if (!frais.data?.invoiceId) {
          await sb.from('appointments').update({ data: { ...(frais.data ?? {}), invoiceId: fraiche.id } }).eq('id', frais.id).eq('updated_at', frais.updated_at);
        }
        lesPieces = lesPieces.map((p) => (p.id === fraiche.id ? { ...p, apptId: frais.id } : p));
        faits.push({ genre: g.genre, cle: g.cle, dit: g.dit }); note(g, `Facture ${String(fraiche.data?.number ?? fraiche.id)} reliée au rendez-vous.`);
      } else if (g.genre === 'envoyer-le-papier' && fraiche) {
        /* Le dépôt en salle, « à-préparer » : une pièce, une ligne ; en échec, reprise ; toute autre reste. */
        const id = idDuPapier(fraiche.id);
        const d = (fraiche.data ?? {}) as PieceLue;
        const ligne = {
          id, branchId: d.branchId ?? branche, type: TYPE_DU_PAPIER, canal: 'whatsapp', statut: A_PREPARER,
          invoiceId: fraiche.id, ...(g.rdvId ? { apptId: g.rdvId } : {}), clientId: d.clientId, papier: g.papier, montantXof: g.montantXof,
          jour, prenom: initialesDe(lu.nomDe(d.forClientId ?? d.clientId)), deposeLe: le, quand: le, parQui: PAR_QUI_DU_BUREAU, parLeBureau: true,
        };
        const { error } = await sb.from('envois').insert({ id, branch_id: d.branchId ?? branche, data: ligne });
        if (error && (error as { code?: string }).code === '23505') {
          const { data: repris } = await sb.from('envois').update({ data: ligne }).eq('id', id).eq('data->>statut', 'échec').select('id');
          if (!(repris ?? []).length) { passes.push({ cle: g.cle, pourquoi: 'déjà en salle' }); continue; }
        } else if (error) { passes.push({ cle: g.cle, pourquoi: `dépôt refusé : ${String(error.message ?? '').slice(0, 80)}` }); continue; }
        envois = [...envois.filter((e) => e.id !== id), { id, type: TYPE_DU_PAPIER, statut: A_PREPARER, invoiceId: fraiche.id }];
        faits.push({ genre: g.genre, cle: g.cle, dit: g.dit }); note(g, `Reçu ${String(d.number ?? fraiche.id)} déposé en salle d’attente.`);
      } else if (g.genre === 'demander-a-l-equipe' && frais) {
        const soin = rdvDuBureauDe(frais, lu.prestations, lu.nomDe).libelle;
        const r = await poseLaQuestion(sb, { rdv: frais, jour, branche, meta: o.meta, prenom: prenomDe(String(frais.data?.clientId ?? '') || undefined), soin });
        if (!r.ok) { passes.push({ cle: g.cle, pourquoi: r.motif }); continue; }
        if (!lu.demandes.some((x) => x.rdvId === frais.id) && !nouvellesDemandes.some((x) => x.rdvId === frais.id)) nouvellesDemandes.push({ rdvId: frais.id, le });
        faits.push({ genre: g.genre, cle: g.cle, dit: g.dit });
        if (!r.deja) { note(g, `Question posée à ${r.appel} par WhatsApp : ce rendez-vous a-t-il eu lieu ?`); total.questions += 1; }
      }
    }

    /* Le bureau rejugé après les gestes : c'est lui que le compte rendu dit. */
    const finale = dossiersDuBureau(faitsDe());
    const comptes = comptesDesBoites(finale);
    const faitsDuJour = [...lu.faits, ...nouveauxFaits].filter((x) => Number.isFinite(Date.parse(x.le)) && aCotonouLe(Date.parse(x.le)).jour === jour).length;
    const rapport = rapportDuSoir(finale, faitsDuJour);
    total.dossiers += finale.length; total.ouverts += finale.filter((d) => d.boite !== 'fait').length; total.gestes += faits.length; total.passes += passes.length;
    const idCr = `${branche}|${jour}|bureau-${String(ici.heure).padStart(2, '0')}`;
    const compteRendu = {
      id: idCr, branchId: branche, jour, moment: 'bureau', heure: ici.heure, mode: o.reglages.mode, source: o.essai ? 'essai' : 'cron',
      version: VERSION, regle: VERSION_DU_BUREAU, ecritLe: new Date().toISOString(), comptes, rapport, gestesFaits: faits, gestesPasses: passes,
    };
    const { error: errCr } = await sb.from('clotures_de_grenat').upsert({ id: idCr, branch_id: branche, data: compteRendu }, { onConflict: 'id' });
    if (errCr) dis('bureau · compte rendu non écrit', { branche, motif: String(errCr.message ?? '').slice(0, 80) });

    /* LE RAPPORT DU SOIR : à 19 h, une fois par jour et par maison, jamais à l'essai. */
    if (!o.essai && (ici.heure === HEURE_DU_RAPPORT || o.rapport === true)) {
      const idRapport = `${branche}|${jour}|bureau-rapport`;
      const { data: avant } = await sb.from('clotures_de_grenat').select('id').eq('id', idRapport).maybeSingle();
      if (!avant) {
        const notifies = await previensLaDirectionDuBureau(sb, url, service, rapport);
        await sb.from('clotures_de_grenat').upsert({ id: idRapport, branch_id: branche, data: { id: idRapport, branchId: branche, jour, moment: 'bureau-rapport', rapport, comptes, notifieLe: new Date().toISOString(), notifies, version: VERSION } }, { onConflict: 'id' });
        rapportNotifie += notifies;
      }
    }
    resultats.push({ branche, dossiers: finale.length, ouverts: finale.filter((d) => d.boite !== 'fait').length, comptes, gestes: faits.length, passes: passes.length, rapport, faits, passesDites: passes });
  }

  /* Le journal et les demandes, écrits une fois, sur ce qu'ils sont. */
  if (nouveauxFaits.length) await changeLeDocumentDuBureau<FaitDuBureauEcrit>(sb, CLE_DES_FAITS, (v) => [...menageDuBureau(v, o.maintenantMs), ...nouveauxFaits]);
  if (nouvellesDemandes.length) {
    await changeLeDocumentDuBureau<DemandeALEquipeLue>(sb, CLE_DES_DEMANDES, (v) => {
      const deja = new Set(v.map((d) => d.rdvId));
      const neuves = nouvellesDemandes.filter((d) => !deja.has(d.rdvId));
      return neuves.length ? [...menageDuBureau(v, o.maintenantMs), ...neuves] : null;
    });
  }
  dis('bureau', { jour, heure: ici.heure, mode: o.reglages.mode, essai: o.essai, branches: branches.length, total, rapportNotifie });
  return { jour, heure: ici.heure, mode: o.reglages.mode, essai: o.essai, resultats, total, rapportNotifie };
}

/** LA RÉPONSE DE L'ÉQUIPE, relayée par le webhook (clé service). */
async function laReponseDuBureau(sb: Base, corps: { rdvId?: unknown; reponse?: unknown; numero?: unknown }, maintenantMs: number): Promise<Record<string, unknown>> {
  const rdvId = String(corps.rdvId ?? '').trim();
  const reponse = corps.reponse;
  const numero = numeroDuBureau(corps.numero);
  if (!rdvId || (reponse !== 'venue' && reponse !== 'absente' && reponse !== 'annulee')) return { ok: false, code: 'illisible' };
  /* Seul le numéro à qui la question est partie répond. */
  const { data: envoi } = await sb.from('envois').select('data').eq('id', idDeLaQuestion(rdvId)).maybeSingle();
  if (!envoi) return { ok: false, code: 'aucune-question' };
  if (!numero || numeroDuBureau(envoi.data?.numero).slice(-8) !== numero.slice(-8)) return { ok: false, code: 'pas-le-numero-questionne' };
  const le = new Date(maintenantMs).toISOString();
  const jour = aCotonouLe(maintenantMs).jour;
  const etat = etatDitParLEquipe(reponse);
  const ecrite = await changeLeDocumentDuBureau<DemandeALEquipeLue>(sb, CLE_DES_DEMANDES, (v) => {
    const d = v.find((x) => x.rdvId === rdvId);
    if (d?.reponse) return null;
    return [...v.filter((x) => x.rdvId !== rdvId), { rdvId, le: d?.le ?? le, reponse, repondueLe: le }];
  });
  if (!ecrite) return { ok: false, code: 'deja-repondu', mot: `Merci : ce rendez-vous avait déjà sa réponse, rien ne change.\n${DEVISE_DU_BUREAU}` };
  /* L'état sur le rendez-vous, s'il est encore « confirmé » ou « en attente », sous condition. */
  const { data: frais } = await sb.from('appointments').select('id, branch_id, data, updated_at').eq('id', rdvId).maybeSingle();
  let etatEcrit = false;
  const statut = String((frais as Ligne | null)?.data?.status ?? '');
  if (frais && statut !== 'honoré' && statut !== 'annulé') {
    const { data: ecrit } = await sb.from('appointments').update({ data: rdvAvecLEtatDit((frais as Ligne).data ?? {}, etat, le, jour, 'equipe') }).eq('id', rdvId).eq('updated_at', (frais as Ligne).updated_at).select('id');
    etatEcrit = (ecrit ?? []).length > 0;
  }
  const ditLEtat = etat === 'honoré' ? 'passé honoré' : etat === 'absente' ? 'notée absente' : 'noté annulé';
  await changeLeDocumentDuBureau<FaitDuBureauEcrit>(sb, CLE_DES_FAITS, (v) => [...menageDuBureau(v, maintenantMs), {
    reference: `enc:rdv:${rdvId}`, le, dit: `L’équipe répond par WhatsApp : ${reponse}${etatEcrit ? ` ; ${ditLEtat} au Carnet` : ''}.`, par: PAR_QUI_DU_BUREAU,
  }]);
  /* Le mot à l'équipe : le webhook le dit sur le fil (il tient la fenêtre des 24 h), cette fonction ne parle jamais à Meta. */
  return { ok: true, code: 'notee', reponse, etatEcrit, mot: `Merci, c’est noté : ${reponse === 'venue' ? 'venue' : reponse === 'absente' ? 'absente' : 'annulé'}.${etat === 'honoré' ? ' La Maison prépare sa facture.' : ''}\n${DEVISE_DU_BUREAU}` };
}

/* ⟨cle-du-cron⟩ */
/** Deux clés sont-elles la même ? À TEMPS CONSTANT : `===` s'arrête au
    premier caractère qui diffère, et ce temps-là se mesure de l'extérieur,
    caractère après caractère. Une clé vide ne vaut jamais : un secret qui
    n'est pas posé n'ouvre rien. */
const memeCle = (a: string, b: string): boolean => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};

/** Une clé refusée se dit AU JOURNAL de la fonction, en longueurs seules
    (sb_secret ≈ 40 à 50 signes · legacy eyJ… ≈ 200 et plus · 0 = rien de
    posé de ce côté-là) : elles suffisent à situer la panne. Jamais dans la
    réponse : celui qui frappe sans la clé n'a pas à les lire. */
const noteLeRefus = (porte: string, attendue: string, recue: string): void => {
  console.error(`${porte} : clé refusée`, { attendueLg: attendue.length, recueLg: recue.length });
};
/* ⟨/cle-du-cron⟩ */

/** La porte : la clé service (le cron), ou la session d'un souverain (un essai depuis le Trône).
    La clé se compare à temps constant (17 novembre 2026). Ce n'est pas un
    refus : sans elle, la session est essayée, et le refus final ne dit
    aucune longueur. */
async function laPorte(sb: Base, req: Request, service: string): Promise<'cron' | 'souverain' | null> {
  const cle = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!cle) return null;
  if (service && memeCle(cle, service)) return 'cron';
  const { data: lu } = await sb.auth.getUser(cle);
  const uid = lu?.user?.id;
  if (!uid) return null;
  const { data: staff } = await sb.from('staff').select('user_id, role').eq('user_id', uid).eq('role', 'souverain').maybeSingle();
  return staff ? 'souverain' : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') {
    return json({
      ok: true, fonction: 'cloture-du-jour', version: VERSION, regle: VERSION_DE_LA_CLOTURE, bureau: VERSION_DU_BUREAU,
      /* Le modèle de la question du bureau : posé ou non, jamais sa valeur. */
      modeleDeLaQuestion: !!(Deno.env.get('WA_TEMPLATE_RDV_A_EU_LIEU') ?? '').trim(),
      caissier: VERSION_DU_CAISSIER });
  }
  if (req.method !== 'POST') return json({ ok: false, motif: 'POST seulement', version: VERSION }, 405);
  const url = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  if (!url || !service) return json({ ok: false, motif: 'environnement', version: VERSION }, 500);
  const sb: Base = createClient(url, service);
  try {
    const porte = await laPorte(sb, req, service);
    if (!porte) return json({ ok: false, motif: 'reserve-au-cron-et-aux-souverains', version: VERSION }, 403);
    const corps = (await req.json().catch(() => ({}))) as { source?: string; moment?: string; geste?: string; id?: unknown; numero?: unknown; rdvId?: unknown; reponse?: unknown; rapport?: unknown };
    /* LE TOUCHER « VERSÉE » (15 décembre 2026) : relayé par whatsapp-webhook, la clé service seule. */
    if (corps.geste === 'dime-versee') {
      if (porte !== 'cron') return json({ ok: false, motif: 'reserve-au-webhook', version: VERSION }, 403);
      return json({ version: VERSION, ...(await laDimeVersee(sb, corps, Date.now())) });
    }
    const metaDuBureau: MetaDuBureau = { modele: (Deno.env.get('WA_TEMPLATE_RDV_A_EU_LIEU') ?? '').trim() };
    /* LA RÉPONSE DE L'ÉQUIPE AU BUREAU (25 décembre 2026) : relayée par whatsapp-webhook, la clé service seule. */
    if (corps.geste === 'bureau-reponse') {
      if (porte !== 'cron') return json({ ok: false, motif: 'reserve-au-webhook', version: VERSION }, 403);
      return json({ version: VERSION, ...(await laReponseDuBureau(sb, corps, Date.now())) });
    }
    const essai = porte === 'souverain' || corps.source === 'essai';
    /* LE BUREAU D'OPALE (25 décembre 2026) : son propre passage, à ses heures
       (le cron 0305), sous son réglage. Un souverain l'essaie depuis le Trône :
       tout est dit, rien n'est écrit que le compte rendu. */
    if (corps.moment === 'bureau') {
      const { data: docBureau } = await sb.from('documents').select('data').eq('key', 'mnd_settings').maybeSingle();
      const reglagesBureau = reglagesDuBureau((docBureau?.data as { bureau?: unknown } | null)?.bureau);
      if (reglagesBureau.mode === 'eteint') return json({ ok: true, version: VERSION, moment: 'bureau', regle: VERSION_DU_BUREAU, rien: 'le bureau d’Opale est éteint (réglage de la direction)' });
      const passage = await lePassageDuBureau(sb, url, service, { maintenantMs: Date.now(), essai: essai || reglagesBureau.mode === 'essai', reglages: reglagesBureau, meta: metaDuBureau, rapport: corps.rapport === true && porte === 'cron' });
      return json({ ok: true, version: VERSION, moment: 'bureau', regle: VERSION_DU_BUREAU, ...passage });
    }
    const matin = corps.moment === 'matin';
    /* LE CAISSIER (13 novembre 2026) : le passage des cinq minutes. */
    const caisse = corps.moment === 'caisse';

    const maintenantMs = Date.now();
    const ici = aCotonouLe(maintenantMs);
    const jour = matin ? aCotonouLe(maintenantMs - 86_400_000).jour : ici.jour;

    /* ⓪ LA DÎME DU 1er (15 décembre 2026, ⟨dime⟩) : avant toute autre chose, à
       chaque passage de l'heure (le rappel attend 7 h), jamais au caissier ni
       à l'essai. Une panne ici ne retient pas la clôture. */
    if (!caisse && !essai) {
      try { dis('dîme', await laDimeDuPremier(sb, url, service, ici, maintenantMs)); }
      catch (e) { dis('dîme · erreur', { motif: String((e as Error)?.message ?? e).slice(0, 120) }); }
    }

    /* ① LES RÉGLAGES : les heures de la clôture, les horaires de la Maison. */
    const { data: docs } = await sb.from('documents').select('key, data').in('key', ['mnd_settings', 'mnd_horaires_exceptions', 'mnd_offers']);
    const doc = (k: string): unknown => ((docs ?? []) as { key: string; data: unknown }[]).find((d) => d.key === k)?.data ?? null;
    const reglages = (doc('mnd_settings') ?? {}) as { hours?: HeuresDuJourLues[]; cloture?: { heures?: unknown }; caissier?: unknown };
    const heures = heuresDeLaCloture(reglages.cloture?.heures);
    const reglagesCaissier = reglagesDuCaissier(reglages.caissier);
    if (caisse && !reglagesCaissier.actif) {
      return json({ ok: true, version: VERSION, moment: 'caisse', rien: 'le caissier est éteint (Paramètres)' });
    }
    if (!matin && !caisse && !essai && !heures.includes(ici.heure)) {
      return json({ ok: true, version: VERSION, rien: 'pas une heure de clôture', heure: ici.heure, heures });
    }
    const moment = matin ? 'matin' : caisse ? 'caisse' : String(ici.heure);
    const exceptionsBrutes = doc('mnd_horaires_exceptions');
    const ferme = laMaisonEstFermee(jour, Array.isArray(reglages.hours) ? reglages.hours : [], Array.isArray(exceptionsBrutes) ? exceptionsBrutes as ExceptionLue[] : []);
    const offresBrutes = doc('mnd_offers');
    const offres = (Array.isArray(offresBrutes) ? offresBrutes : []) as OffreLue[];

    /* ② LA JOURNÉE : ses rendez-vous, ses pièces (du jour, réglées ce jour,
       ou d'un rendez-vous du jour), ses fiches, le catalogue, les pièces
       effacées, les décisions de la direction, les papiers en salle. */
    let lignesRdv = await parPages((de, a) => sb.from('appointments').select('id, branch_id, data, updated_at').eq('data->>date', jour).order('id').range(de, a));
    const idsRdv = lignesRdv.map((l) => l.id);
    const pieces = new Map<string, Ligne>();
    for (const l of await parPages((de, a) => sb.from('invoices').select('id, branch_id, data, updated_at').eq('data->>date', jour).order('id').range(de, a))) pieces.set(l.id, l);
    for (const l of await parPages((de, a) => sb.from('invoices').select('id, branch_id, data, updated_at').filter('data->payments', 'cs', JSON.stringify([{ date: jour }])).order('id').range(de, a))) pieces.set(l.id, l);
    for (const l of await parTranches(idsRdv, async (t) => (await sb.from('invoices').select('id, branch_id, data, updated_at').in('data->>apptId', t)).data ?? [])) pieces.set(l.id, l);
    /* LES PIÈCES D'UN POURBOIRE POSÉ CE JOUR (A2, 16 décembre 2026, revu après
       la contre-relecture) : une pièce soldée un autre jour, rouverte
       aujourd'hui pour un pourboire, n'a ni sa date ni un versement du jour ;
       son pourboire est pourtant de ce jour (`pourboiresPoses`, que la règle 6
       lit). Jamais au caissier : il ne lit pas les pourboires.
       Lue pour son pourboire, elle n'entre pas dans la journée : ni argent du
       jour (règle 6), ni papier (règle 4 : ni du jour, ni versée ce jour), ni
       lien (règle 2 : la date du jour), ni la maison qui a vécu (`branches`
       ci-dessous : un jour fermé reste fermé). SAUF LA RÈGLE 5 : elle peut être
       la pièce qui suit une pièce effacée ce jour (le même rendez-vous), et
       l'effacement se dit alors « fondue » ou « refaite » au lieu de
       « perdue ». C'est acceptable : la pièce existe, et si elle porte
       l'argent de la pièce effacée, le dire est vrai ; l'écran La journée,
       qui passe toutes les pièces à la règle, le dit déjà ; le serveur le
       rejoint, il ne dit rien que l'écran ne dise. Le pourboire n'est que la
       raison de la lire, pas celle du verdict. */
    const luesPourLeurPourboire = new Set<string>();
    if (!caisse) {
      for (const l of await parPages((de, a) => sb.from('invoices').select('id, branch_id, data, updated_at').filter('data->pourboiresPoses', 'cs', JSON.stringify([{ jour }])).order('id').range(de, a))) {
        if (!pieces.has(l.id)) luesPourLeurPourboire.add(l.id);
        pieces.set(l.id, l);
      }
    }
    const idsFiches = [...lignesRdv.map((l) => String(l.data?.clientId ?? '')), ...[...pieces.values()].flatMap((l) => [String(l.data?.clientId ?? ''), String(l.data?.forClientId ?? '')])];
    const lignesFiches = await parTranches(idsFiches, async (t) => (await sb.from('clients').select('id, data').in('id', t)).data ?? []);
    /* LES FICHES D'ESSAI (7 novembre 2026, src/shared/essai-pur.ts) : la clôture
       compte la caisse de la Maison. Les rendez-vous d'une fiche d'essai (ou qui
       portent le service des essais) et leurs pièces n'y entrent pas : ni dans
       les montants, ni dans les pièces à rattacher, ni dans les écarts. Le même
       jugement que le Trône (`estUnRdvDEssai`, `estUnePieceDEssai`). */
    const SERVICE_D_ESSAI = 'doiqyq0g0m';
    const fichesDEssai = new Set(lignesFiches.filter((l) => l.data?.essai === true).map((l) => String(l.id)));
    const rdvEssai = (d: Record<string, unknown> | undefined): boolean =>
      (Array.isArray(d?.serviceIds) && (d?.serviceIds as unknown[]).includes(SERVICE_D_ESSAI)) || fichesDEssai.has(String(d?.clientId ?? ''));
    const idsRdvEssai = new Set(lignesRdv.filter((l) => rdvEssai(l.data)).map((l) => String(l.id)));
    lignesRdv = lignesRdv.filter((l) => !idsRdvEssai.has(String(l.id)));
    for (const [id, l] of [...pieces.entries()]) {
      if (fichesDEssai.has(String(l.data?.clientId ?? '')) || idsRdvEssai.has(String(l.data?.apptId ?? ''))) pieces.delete(id);
    }
    const prestations = new Map<string, Prestation>();
    for (const l of await parPages((de, a) => sb.from('catalog_services').select('id, data').order('id').range(de, a))) prestations.set(l.id, (l.data ?? {}) as Prestation);
    /* Le caissier ne lit ni la trace des effacements, ni les dépenses, ni
       les comptages, ni les pannes : ce sont les affaires de la clôture. */
    const traces = caisse ? [] : await parPages((de, a) => sb.from('traces').select('id, piece_id, fait_le, compte_nom, porte, avant')
      .eq('table_name', 'invoices').eq('operation', 'efface')
      .gte('fait_le', minuitDe(jour)).lt('fait_le', minuitDe(lendemain(jour))).order('id').range(de, a));
    const decisionsBrutes = await parPages((de, a) => sb.from('cloture_decisions').select('id, branch_id, data').order('id').range(de, a));
    const papiers = await parTranches([...pieces.keys()], async (t) => (await sb.from('envois').select('id, data').eq('data->>type', TYPE_DU_PAPIER).in('data->>invoiceId', t)).data ?? []);
    /* LES DÉPENSES (5 novembre 2026), LUES ET JAMAIS ÉCRITES : celles du
       jour, celles qui attendent un oui, et celles écrites pour l'écart d'un
       comptage du jour ; les comptages de tiroir du jour. */
    const lignesComptages = caisse ? [] : await parPages((de, a) => sb.from('clotures_caisse').select('id, branch_id, data').eq('data->>date', jour).order('id').range(de, a));
    const lignesDepenses = new Map<string, Ligne>();
    if (!caisse) {
      for (const l of await parPages((de, a) => sb.from('expenses').select('id, branch_id, data, updated_at').eq('data->>date', jour).order('id').range(de, a))) lignesDepenses.set(l.id, l);
      for (const l of await parPages((de, a) => sb.from('expenses').select('id, branch_id, data, updated_at').eq('data->validation->>etat', 'attente').order('id').range(de, a))) lignesDepenses.set(l.id, l);
      for (const l of await parTranches(lignesComptages.map((l) => l.id), async (t) => (await sb.from('expenses').select('id, branch_id, data, updated_at').in('data->>ecartDe', t)).data ?? [])) lignesDepenses.set(l.id, l);
    }
    /* LES PANNES DU JOUR (12 novembre 2026, le choix du moyen, lot D ; 0204) :
       MTN ou FedaPay muets, un épisode par ligne, nés ce jour à Cotonou. Lues,
       jamais écrites. Une table absente (0204 pas encore passée) ou illisible
       ne retient pas la clôture : les pannes ne se disent pas, c'est tout. */
    let pannes: PanneLue[] | undefined;
    if (!caisse) try {
      const lignesPannes = await parPages((de, a) => sb.from('pannes_des_moyens').select('id, prestataire, branch_id, debut, derniere_vue, fin, fin_par, vues')
        .gte('debut', minuitDe(jour)).lt('debut', minuitDe(lendemain(jour))).order('id').range(de, a));
      pannes = lignesPannes.map((l) => ({
        id: String(l.id), prestataire: String(l.prestataire ?? ''), branchId: (l.branch_id as string | null | undefined) ?? undefined,
        debut: String(l.debut ?? ''), derniereVue: String(l.derniere_vue ?? l.debut ?? ''),
        fin: (l.fin as string | null | undefined) ?? null, finPar: (l.fin_par as string | null | undefined) ?? null, vues: Number(l.vues) || 1,
      }));
    } catch (e) {
      dis('pannes illisibles', { motif: String((e as Error)?.message ?? e).slice(0, 80) });
    }

    const fiches: FicheDuCaissier[] = lignesFiches.map((l) => {
      const d = (l.data ?? {}) as { name?: string; sansPapiersWa?: boolean; phone?: string; prixFixes?: Record<string, unknown>; passeAuComptoir?: boolean };
      return { id: l.id, nom: d.name, sansPapiersWa: d.sansPapiersWa === true, aUnNumero: !!String(d.phone ?? '').trim(),
        prixConvenus: Object.values(d.prixFixes ?? {}).some((v) => typeof v === 'number' && v > 0),
        /* « Passe au comptoir » (6 novembre 2026) : le caissier ne lui envoie jamais sa facture seul. */
        passeAuComptoir: d.passeAuComptoir === true };
    });
    const nomDe = (id?: string) => (id ? fiches.find((c) => c.id === id)?.nom : undefined);
    let rdvs: RdvLu[] = lignesRdv.map((l) => rdvDe(l, prestations, nomDe));
    /* `modifieeLe` : la dernière écriture de la pièce, que le caissier lit pour laisser le reçu au comptoir quinze minutes. */
    let lesPieces: PieceDuCaissier[] = [...pieces.values()].map((l) => ({ ...((l.data ?? {}) as PieceLue), id: l.id, branchId: (l.data?.branchId as string | undefined) ?? (l.branch_id ?? undefined), modifieeLe: l.updated_at }));
    const effacements: EffacementLu[] = traces.map((t) => ({
      traceId: String(t.id), pieceId: String(t.piece_id ?? ''), faitLe: String(t.fait_le ?? ''), par: (t.compte_nom as string | undefined) ?? undefined,
      porte: (t.porte as string | undefined) ?? undefined, avant: t.avant ? { ...(t.avant as PieceLue), id: String(t.piece_id ?? '') } : null,
    }));
    const decisions: DecisionLue[] = decisionsBrutes.map((l) => ({ ...((l.data ?? {}) as DecisionLue), cle: String(l.data?.cle ?? '') })).filter((d) => !!d.cle);
    let envois: EnvoiDePapierLu[] = papiers.map((l) => ({ id: l.id, type: String(l.data?.type ?? ''), statut: String(l.data?.statut ?? ''), invoiceId: String(l.data?.invoiceId ?? '') }));
    /* La photo du reçu ne se recopie pas : la règle ne la réclame plus (« Pas besoin de photo », 5 novembre 2026), un oui ou un non suffit. */
    const depenses: DepenseLue[] = [...lignesDepenses.values()].map((l) => {
      const d = (l.data ?? {}) as DepenseLue;
      return { ...d, id: l.id, branchId: d.branchId ?? (l.branch_id ?? undefined), fichier: d.fichier ? true : undefined };
    });
    const comptages: ComptageLu[] = lignesComptages.map((l) => ({ ...((l.data ?? {}) as ComptageLu), id: l.id, branchId: (l.data?.branchId as string | undefined) ?? (l.branch_id ?? undefined) }));
    /* L'heure de la relecture des dépenses : la dernière clôture du jour. */
    const heureDesDepenses = Math.max(...heures);

    /* Les maisons qui ont vécu ce jour-là : un rendez-vous, une pièce, une
       pièce effacée, une dépense du jour ou un comptage de tiroir. Pas une
       pièce lue seulement pour son pourboire posé (A2) : un pourboire posé un
       jour fermé ne rouvre pas la journée. */
    const branches = [...new Set([...rdvs.map((r) => r.branchId ?? ''), ...lesPieces.filter((p) => !luesPourLeurPourboire.has(p.id)).map((p) => p.branchId ?? ''), ...effacements.map((e) => e.avant?.branchId ?? ''),
      ...depenses.filter((e) => e.date === jour).map((e) => e.branchId ?? ''), ...comptages.map((c) => c.branchId ?? '')].filter(Boolean))];
    if (ferme && branches.length === 0) {
      dis('maison fermée', { jour });
      return json({ ok: true, version: VERSION, jour, moment, ferme: true, rien: 'la Maison est fermée ce jour' });
    }

    const resultats: Record<string, unknown>[] = [];
    const total = { rdv: 0, clos: 0, aClore: 0, aRevoir: 0, alarmes: 0, papiers: 0, honores: 0, relies: 0, prevenus: 0, classees: 0 };
    /* L'ÉQUILIBRE (15 décembre 2026) : à la clôture des dépenses seulement, les
       caisses (rôle, hors bilan) et les règles apprises par la direction. */
    const classeAujourdhui = !matin && !caisse && ici.heure === heureDesDepenses;
    let caissesLues: (CaisseLue & { branchId: string })[] = [];
    let reglesApprises: RegleApprise[] = [];
    if (classeAujourdhui) {
      caissesLues = (await parPages((de, a) => sb.from('cashboxes').select('id, branch_id, data').order('id').range(de, a)))
        .map((l) => ({ branchId: String(l.data?.branchId ?? l.branch_id ?? ''), name: String(l.data?.name ?? ''), role: typeof l.data?.role === 'string' ? (l.data.role as string) : undefined, horsBilan: l.data?.horsBilan === true }))
        .filter((c) => c.name);
      const { data: docEq } = await sb.from('documents').select('data').eq('key', CLE_DE_L_EQUILIBRE).maybeSingle();
      const regles = (docEq?.data as { regles?: unknown } | null)?.regles;
      reglesApprises = Array.isArray(regles) ? (regles as RegleApprise[]) : [];
    }
    let pourLaNotification: ClotureDuJour | null = null;
    let notifiesParLeCaissier = 0;
    for (const branche of branches) {
      const faitsDe = (): FaitsDeLaJournee => ({ jour, maintenantMs, branchId: branche, ferme, pannes, rdvs, pieces: lesPieces, fiches, offres, effacements, decisions, envois, depenses, comptages, heureDesDepenses });
      const premiere = clotureDuJour(faitsDe());
      const faits: { genre: string; cle: string; dit: string }[] = [];
      const passes: { cle: string; pourquoi: string }[] = [];
      /* LE DOCUMENT DU CAISSIER (14 novembre 2026, le soir) : « comptoir
         prévenu », par maison et par jour. Jamais sur la ligne du rendez-vous :
         une écriture du serveur pendant qu'une main encaisse lui a fait
         perdre son encaissement à 21 h 05. */
      const cleDuDocument = cleDesPrevenus(branche, jour);
      let prevenus: Record<string, string> = {};
      if (caisse) {
        const { data: doc } = await sb.from('documents').select('data').eq('key', cleDuDocument).maybeSingle();
        prevenus = { ...(((doc?.data ?? {}) as { prevenus?: Record<string, string> }).prevenus ?? {}) };
      }
      /* Ce que le caissier lit, à l'instant (les constats de la clôture de cet instant). */
      const faitsDuCaissier = (constats = clotureDuJour(faitsDe()).rdvs, lesRdvs = rdvs): FaitsDuCaissier => ({
        jour, maintenantMs, constats, rdvs: lesRdvs as RdvDuCaissier[], fiches, pieces: lesPieces, reglages: reglagesCaissier, prevenus,
      });

      /* ③ LES TROIS GESTES SÛRS, chacun relu et écrit sous condition. */
      for (const g of premiere.gestes) {
        /* Le mot du matin n'envoie aucun papier : celui d'hier ne part pas
           aujourd'hui (le retard reste invisible). */
        if (matin && g.genre === 'envoyer-le-papier') { passes.push({ cle: g.cle, pourquoi: 'le papier d’hier ne part pas le lendemain' }); continue; }
        /* LE CAISSIER ne fait que celui de sa règle : déposer le reçu après
           quinze minutes de calme (une ligne de salle). Honorer et relier
           restent aux clôtures (14 novembre 2026). */
        if (caisse && !gesteDuCaissier(g, faitsDuCaissier(premiere.rdvs))) continue;
        if (caisse && essai) { faits.push({ genre: g.genre, cle: g.cle, dit: `(essai, rien écrit) ${g.dit}` }); continue; }
        const idRdv = g.rdvId;
        const idPiece = g.genre === 'passer-honore' ? undefined : g.pieceId;
        const frais = idRdv ? (await sb.from('appointments').select('id, branch_id, data, updated_at').eq('id', idRdv).maybeSingle()).data as Ligne | null : null;
        const fraiche = idPiece ? (await sb.from('invoices').select('id, branch_id, data, updated_at').eq('id', idPiece).maybeSingle()).data as Ligne | null : null;
        if ((idRdv && !frais) || (idPiece && !fraiche)) { passes.push({ cle: g.cle, pourquoi: 'la ligne n’existe plus' }); continue; }
        const rdvsFrais = frais ? rdvs.map((r) => (r.id === frais.id ? rdvDe(frais, prestations, nomDe) : r)) : rdvs;
        const piecesFraiches = fraiche ? lesPieces.map((p) => (p.id === fraiche.id ? { ...((fraiche.data ?? {}) as PieceLue), id: fraiche.id } : p)) : lesPieces;
        if (!gesteToujoursValable(g, { ...faitsDe(), rdvs: rdvsFrais, pieces: piecesFraiches })) { passes.push({ cle: g.cle, pourquoi: 'la donnée a bougé' }); continue; }
        const le = new Date().toISOString();

        if (g.genre === 'passer-honore' && frais) {
          const data = { ...(frais.data ?? {}), status: 'honoré', honoreParGrenat: { le, moment } };
          const { data: ecrit } = await sb.from('appointments').update({ data }).eq('id', frais.id).eq('updated_at', frais.updated_at).select('id');
          if (!(ecrit ?? []).length) { passes.push({ cle: g.cle, pourquoi: 'la donnée a bougé' }); continue; }
          rdvs = rdvs.map((r) => (r.id === frais.id ? { ...r, status: 'honoré', honoreParGrenat: { le, moment } } : r));
          faits.push({ genre: g.genre, cle: g.cle, dit: g.dit }); total.honores += 1;
        } else if (g.genre === 'relier-la-piece' && frais && fraiche) {
          const { data: ecrit } = await sb.from('invoices').update({ data: { ...(fraiche.data ?? {}), apptId: frais.id } })
            .eq('id', fraiche.id).eq('updated_at', fraiche.updated_at).select('id');
          if (!(ecrit ?? []).length) { passes.push({ cle: g.cle, pourquoi: 'la donnée a bougé' }); continue; }
          /* Le rendez-vous apprend sa pièce s'il n'en nomme aucune : c'est
             `invoiceId` qui garde le Carnet du double compte. */
          if (!frais.data?.invoiceId) {
            await sb.from('appointments').update({ data: { ...(frais.data ?? {}), invoiceId: fraiche.id } }).eq('id', frais.id).eq('updated_at', frais.updated_at);
          }
          lesPieces = lesPieces.map((p) => (p.id === fraiche.id ? { ...p, apptId: frais.id } : p));
          faits.push({ genre: g.genre, cle: g.cle, dit: g.dit }); total.relies += 1;
        } else if (g.genre === 'envoyer-le-papier' && fraiche) {
          /* LE DÉPÔT EN SALLE, « à-préparer » : une pièce, une ligne (la clé
             primaire). Une ligne en échec se reprend ; toute autre reste. */
          const id = idDuPapier(fraiche.id);
          const d = (fraiche.data ?? {}) as PieceLue;
          const ligne = {
            id, branchId: d.branchId ?? branche, type: TYPE_DU_PAPIER, canal: 'whatsapp', statut: A_PREPARER,
            invoiceId: fraiche.id, ...(g.rdvId ? { apptId: g.rdvId } : {}), clientId: d.clientId, papier: g.papier, montantXof: g.montantXof,
            jour, prenom: initialesDe(nomDe(d.forClientId ?? d.clientId)), deposeLe: le, quand: le, parQui: 'Grenat',
            ...(caisse ? { parLeCaissier: true } : {}),
          };
          const { error } = await sb.from('envois').insert({ id, branch_id: d.branchId ?? branche, data: ligne });
          if (error && (error as { code?: string }).code === '23505') {
            const { data: repris } = await sb.from('envois').update({ data: ligne }).eq('id', id).eq('data->>statut', 'échec').select('id');
            if (!(repris ?? []).length) { passes.push({ cle: g.cle, pourquoi: 'déjà en salle' }); continue; }
          } else if (error) { passes.push({ cle: g.cle, pourquoi: `dépôt refusé : ${String(error.message ?? '').slice(0, 80)}` }); continue; }
          envois = [...envois.filter((e) => e.id !== id), { id, type: TYPE_DU_PAPIER, statut: A_PREPARER, invoiceId: fraiche.id }];
          faits.push({ genre: g.genre, cle: g.cle, dit: g.dit }); total.papiers += 1;
        }
      }

      /* ⑥ LE CAISSIER (13 novembre 2026) : le comptoir prévenu (plus aucune
         facture demandée ni envoyée seule depuis le 14 novembre 2026 : la
         direction l'autorise). Chaque décision se rejuge sur la ligne FRAÎCHE
         du rendez-vous (une main a pu encaisser entre-temps), LUE ET JAMAIS
         ÉCRITE ; la marque s'écrit dans le document du jour AVANT la
         notification : une fois par rendez-vous. */
      if (caisse) {
        for (const d of decisionsDuCaissier(faitsDuCaissier())) {
          const ditLa = `${d.titre} : ${d.corps}`;
          if (essai) { faits.push({ genre: d.genre, cle: d.cle, dit: `(essai, rien écrit) ${ditLa}` }); continue; }
          const frais = (await sb.from('appointments').select('id, branch_id, data, updated_at').eq('id', d.rdvId).maybeSingle()).data as Ligne | null;
          if (!frais) { passes.push({ cle: d.cle, pourquoi: 'la ligne n’existe plus' }); continue; }
          const rdvsFrais = rdvs.map((r) => (r.id === frais.id ? rdvDe(frais, prestations, nomDe) : r));
          const constatsFrais = clotureDuJour({ ...faitsDe(), rdvs: rdvsFrais }).rdvs;
          if (!decisionsDuCaissier(faitsDuCaissier(constatsFrais, rdvsFrais)).some((x) => x.cle === d.cle)) { passes.push({ cle: d.cle, pourquoi: 'la donnée a bougé' }); continue; }
          prevenus = { ...prevenus, [frais.id]: new Date().toISOString() };
          const { error: errDoc } = await sb.from('documents').upsert({ key: cleDuDocument, data: { prevenus } }, { onConflict: 'key' });
          if (errDoc) { passes.push({ cle: d.cle, pourquoi: `marque non écrite : ${String(errDoc.message ?? '').slice(0, 80)}` }); continue; }
          faits.push({ genre: d.genre, cle: d.cle, dit: ditLa });
          total.prevenus += 1;
          notifiesParLeCaissier += await previens(sb, url, service, jour, { titre: d.titre, corps: d.corps }, `${ETIQUETTE_DU_CAISSIER}-${frais.id}`);
        }
        resultats.push({ branche, faits, passes });
        continue;
      }

      /* ⑦ GRENAT CLASSE (15 décembre 2026, L'équilibre du dirigeant) : à la
         clôture des dépenses, chaque dépense du jour de cette maison sans
         classement reçoit celui que la règle propose (d'où vient l'argent, où
         il va, la confiance), écrit SOUS CONDITION `updated_at` inchangé,
         jamais sur une refusée. À l'essai : dit, rien écrit. */
      if (classeAujourdhui) {
        for (const l of lignesDepenses.values()) {
          const d = (l.data ?? {}) as Record<string, unknown>;
          if (String(d.date ?? '') !== jour) continue;
          if (String(d.branchId ?? l.branch_id ?? '') !== branche) continue;
          if (d.classement && typeof d.classement === 'object') continue;
          if ((d.validation as { etat?: string } | null | undefined)?.etat === 'refusee') continue;
          /* Sans repère `updated_at`, l'écriture sous condition est impossible : on passe. */
          if (!l.updated_at) { passes.push({ cle: `cl-${l.id}`, pourquoi: 'sans repère de version' }); continue; }
          const proposition = classementPropose({
            id: l.id, label: typeof d.label === 'string' ? d.label : undefined, category: typeof d.category === 'string' ? d.category : undefined,
            subcategory: typeof d.subcategory === 'string' ? d.subcategory : undefined, cashbox: typeof d.cashbox === 'string' ? d.cashbox : undefined,
            avancee: d.avancee === true, horsMaison: d.horsMaison === true,
          }, { caisses: caissesLues.filter((c) => c.branchId === branche), regles: reglesApprises, maintenant: new Date().toISOString(), parQui: 'Grenat' });
          const ditLe = `Classer : ${String(d.label ?? '').slice(0, 40)} · ${proposition.provenance} → ${proposition.destination}${proposition.motif ? ` (${proposition.motif})` : ''} · ${proposition.confiance} %`;
          if (essai) { faits.push({ genre: 'classer-la-depense', cle: `cl-${l.id}`, dit: `(essai, rien écrit) ${ditLe}` }); continue; }
          const { data: ecrit } = await sb.from('expenses').update({ data: { ...d, classement: proposition } }).eq('id', l.id).eq('updated_at', l.updated_at).select('id');
          if (!(ecrit ?? []).length) { passes.push({ cle: `cl-${l.id}`, pourquoi: 'la donnée a bougé' }); continue; }
          faits.push({ genre: 'classer-la-depense', cle: `cl-${l.id}`, dit: ditLe }); total.classees += 1;
        }
      }

      /* La journée rejugée après les gestes : c'est elle que le compte rendu dit. */
      const finale = clotureDuJour(faitsDe());
      total.rdv += finale.comptes.rdv; total.clos += finale.comptes.clos;
      total.aClore += finale.comptes.aEncaisser + finale.comptes.sansEtat; total.aRevoir += finale.comptes.aRevoir; total.alarmes += finale.comptes.alarmes;
      if (!pourLaNotification || finale.comptes.rdv > pourLaNotification.comptes.rdv) pourLaNotification = finale;

      /* ④ LE COMPTE RENDU. Relancée à la même heure, la fonction le réécrit
         sans renotifier : l'heure de la notification passe d'une écriture à l'autre. */
      const idCr = `${branche}|${jour}|${moment}`;
      const { data: avant } = await sb.from('clotures_de_grenat').select('data').eq('id', idCr).maybeSingle();
      const notifieLe = (avant?.data as { notifieLe?: string } | null)?.notifieLe ?? null;
      const compteRendu = {
        id: idCr, branchId: branche, jour, moment, heures, source: essai ? 'essai' : 'cron', version: VERSION, ecritLe: new Date().toISOString(),
        cloture: finale, gestesFaits: faits, gestesPasses: passes, ...(notifieLe ? { notifieLe } : {}),
      };
      const { error: errCr } = await sb.from('clotures_de_grenat').upsert({ id: idCr, branch_id: branche, data: compteRendu }, { onConflict: 'id' });
      if (errCr) dis('compte rendu non écrit', { branche, motif: String(errCr.message ?? '').slice(0, 80) });
      resultats.push({ branche, verdict: finale.verdict.dit, gestes: faits.length, passes: passes.length, dejaNotifie: !!notifieLe });
    }

    /* Le caissier s'arrête ici : ni compte rendu de clôture, ni bilan, ni
       notification de clôture (ses marques sont sur les rendez-vous). */
    if (caisse) {
      dis('caisse', { jour, branches: branches.length, essai, notifies: notifiesParLeCaissier, total });
      return json({ ok: true, version: VERSION, regle: VERSION_DU_CAISSIER, jour, moment, essai, resultats, total, notifies: notifiesParLeCaissier });
    }

    /* Le bilan pour Saphir : des compteurs, jamais un nom. */
    await sb.from('assistants_bilans').upsert({ id: `grenat:${jour}`, assistant: 'grenat', jour, comptes: total }, { onConflict: 'id' });

    /* ⑤ PRÉVENIR, une fois par passage, ni à l'essai ni au mot du matin
       (Saphir le dit à 7 h). */
    let notifies = 0;
    const dejaDit = resultats.some((r) => r.dejaNotifie === true);
    if (!essai && !matin && !dejaDit && pourLaNotification) {
      notifies = await previens(sb, url, service, jour, notificationDeLaCloture(pourLaNotification, ici.heure));
      const notifieLe = new Date().toISOString();
      for (const branche of branches) {
        const idCr = `${branche}|${jour}|${moment}`;
        const { data: cr } = await sb.from('clotures_de_grenat').select('data').eq('id', idCr).maybeSingle();
        if (cr?.data) await sb.from('clotures_de_grenat').update({ data: { ...(cr.data as object), notifieLe } }).eq('id', idCr);
      }
    }
    dis('clôture écrite', { jour, moment, branches: branches.length, notifies, total });
    return json({ ok: true, version: VERSION, jour, moment, ferme, resultats, total, notifies });
  } catch (e) {
    dis('erreur', { motif: String((e as Error)?.message ?? e).slice(0, 160) });
    return json({ ok: false, motif: 'erreur', version: VERSION }, 500);
  }
});
