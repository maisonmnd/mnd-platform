/* ══ RÉGLER SA SÉANCE — 25 octobre 2026 ═════════════════════════════════
   « Donner la possibilité à chaque client de payer son RDV avant de venir à
   sa séance, ou quand je marque terminer la séance, le client reçoit un
   message avec le paiement de sa séance en direct sur son WhatsApp »
   (Yéman). Maquette : vues 9 à 11 du canvas du Tableau intelligent.

   UN LIEN PAR RENDEZ-VOUS. Le Trône pose sur le rendez-vous un jeton tiré
   au hasard (`lienDeReglement`) ; le bouton « Régler » du message mène à
   payer.html?tg=r-<jeton>, qui ouvre regler.html. La page relit le
   rendez-vous et SA pièce à chaque ouverture, au serveur : elle dit le
   juste reste, jamais un montant venu du navigateur. Réglée au comptoir
   entre-temps, elle dit « Déjà réglée, merci » et ne prend plus rien.

   L'ARGENT ARRIVE PAR KKIAPAY (MTN, Moov, Celtiis, carte ; les frais restent
   à la cliente, comme partout en ligne). La fonction `regler-la-seance`
   redemande la vérité à KkiaPay, inscrit la transaction au registre
   (`payments`, référence reg-<rendez-vous>), pose le versement kkia-<id>
   sur la pièce ET sur le rendez-vous, caisse KkiaPay. Ce qui dépasse le
   reste est le pourboire, pour l'équipe : jamais dans la pièce.

   Ce fichier est PUR. La fonction en porte une copie, mot pour mot, entre
   ses deux bornes (scripts/regler-copie-serveur.mjs la réécrit, le banc
   verifie-regler-la-seance la compare). Les calculs de la pièce sont ceux
   de finance.ts (invoiceTotal, invoiceRegleXof, invoiceResteXof) : le banc
   les rejoue côte à côte. */

/** Le jeton : quatorze signes sans ambiguïté (ni 0/o, ni 1/l/i). */
export const ALPHABET_DU_JETON = '23456789abcdefghjkmnpqrstuvwxyz';
export const LONGUEUR_DU_JETON = 14;
/** Ce que porte le bouton du modèle Meta : payer.html?tg=r-<jeton>. */
export const PREFIXE_DU_PARAMETRE = 'r-';
/** La référence au registre `payments` et chez KkiaPay. Jamais l'identifiant
    nu du rendez-vous : le filet de KkiaPay y confirmerait un acompte. */
export const PREFIXE_DE_LA_REFERENCE = 'reg-';
/** Le versement posé sur la pièce : le même préfixe que la Boutique. */
export const PREFIXE_DU_VERSEMENT = 'kkia-';
export const CAISSE_EN_LIGNE = 'KkiaPay';
export const DECALAGE_DE_COTONOU_MS = 3_600_000;

export type LienDeReglement = {
  jeton: string;
  creeLe: string;
  /** Le message parti (le Trône l'écrit quand WhatsApp l'a pris). */
  envoyeLe?: string;
  /** Première ouverture de la page par la cliente (écrite par le serveur). */
  ouvertLe?: string;
  /** Le dernier règlement reçu par ce lien. */
  payeLe?: string;
  /** LE SCEAU POSÉ — 22 novembre 2026. L'instant du geste, et le moyen
      qu'elle a choisi sur sa note. Ce n'est PAS un paiement : la page le dit
      à la fonction (`action: 'sceau'`), le Trône voit « Elle règle » à la
      seconde, et l'argent ne s'écrit qu'à la confirmation de MTN ou de
      KkiaPay. Ni nom, ni montant ici. */
  sceauLe?: string;
  moyen?: string;
  /** Tap & Go proposé à côté, tant que le reste n'a pas bougé. */
  tapgo?: { resteXof: number; parametre: string; totalXof: number };
  /** L'INVITÉE DU « RÉGLER À DEUX » — 23 novembre 2026 (Le Sceau, suite ;
      maquette : « Qui règle avec vous ? », « un seul lien à la fois, l'ancien
      s'éteint »). Le prénom qu'elle a tapé, et quand. L'argent, lui, se
      partage comme avant : le reste d'abord, le pourboire au-delà. */
  invitee?: { nom: string; le: string };
  /** LA FENÊTRE KKIAPAY SANS SUITE — 25 décembre 2026. Le sceau disait
      « elle règle par carte », puis plus rien : la fenêtre refermée, un
      refus, ou KkiaPay muet, et le Trône ne voyait qu'un sceau posé sans
      argent (trois sceaux « carte », aucun paiement, les 25 novembre et
      23 décembre). La page le dit à la fonction (`action: 'fenetre'`), qui
      ne garde que la DERNIÈRE fenêtre : l'instant, l'issue, et le motif
      que KkiaPay a donné, en clair, sans numéro ni nom. Ce n'est ni un
      paiement ni un refus de la cliente : le Trône le lit pour encaisser
      au comptoir ou lui renvoyer la note. */
  fenetre?: { le: string; issue: 'fermee' | 'echec' | 'panne'; moyen?: string; dit?: string };
};

/** Ce qu'il advient de la fenêtre KkiaPay quand elle ne paie pas :
    `fermee` (elle l'a refermée, ou touché « Changer de moyen »), `echec`
    (KkiaPay a répondu non, `dit` porte son motif traduit), `panne` (la
    fenêtre ne s'est pas ouverte ou KkiaPay n'a rien nommé). Le type vit
    dans `LienDeReglement` (collecte-mtn en porte une copie sans ces
    déclarations-ci) ; les noms d'ici en dérivent. */
export type FenetreDuLien = NonNullable<LienDeReglement['fenetre']>;
export type IssueDeLaFenetre = FenetreDuLien['issue'];
export const ISSUES_DE_LA_FENETRE: readonly IssueDeLaFenetre[] = ['fermee', 'echec', 'panne'];
/** Le motif que la fenêtre a donné, tel que le lien le garde : court, et
    sans rien qui ressemble à un numéro (ni téléphone, ni carte). */
export const motifDeLaFenetre = (dit: unknown): string | undefined => {
  const s = String(dit ?? '').replace(/\d{4,}/g, '…').replace(/\s+/g, ' ').trim().slice(0, 80);
  return s || undefined;
};

/** LE LIEN DE L'INVITÉE — 23 novembre 2026. Un SECOND jeton, tiré à chaque
    invitation : c'est lui qui permet à « l'ancien lien de s'éteindre ». Il
    ouvre la même page, sur le même rendez-vous, et la même fonction le lit
    (`leRdvDuJeton`) ; il ne sert qu'à payer le reste, et il ne réécrit rien
    d'autre. Renvoyer une invitation en tire un neuf : le précédent tombe. */
export type LienDInvitee = {
  jeton: string;
  creeLe: string;
  nom: string;
};

/** La trace d'un règlement en ligne, sur la pièce : le Trône s'en sert pour
    le pourboire de l'équipe, le reçu et l'annonce au comptoir. */
export type ReglementEnLigne = {
  id: string;
  transactionId: string;
  payeLe: string;
  montantXof: number;
  pourboireXof: number;
  fraisXof: number;
  moyen?: string;
  partsLe?: string;
  recuLe?: string;
};

export type LigneLue = { label?: string; qty?: number; unitXof?: number; discountPct?: number; discountXof?: number };
export type VersementLu = { id: string; amountXof: number; date?: string; method?: string; cashbox?: string; time?: string; note?: string; invoiceId?: string };
export type PieceLue = {
  id: string; kind?: string; status?: string; number?: string; date?: string;
  clientId?: string; forClientId?: string; clientName?: string; apptId?: string;
  lines?: LigneLue[]; globalDiscountPct?: number; globalDiscountXof?: number;
  payments?: VersementLu[]; payment?: string; cashbox?: string; time?: string;
  tipXof?: number; reglementsEnLigne?: ReglementEnLigne[];
  /** LE GESTE DE LA MAISON — 22 novembre 2026 (« le geste offert : marquer le
      montant ou le pourcentage soi-même », Yéman). Le Trône le pose sur la
      pièce : le montant en francs entre dans `globalDiscountXof` (la seule
      remise que le total connaît), et ce champ garde de quoi le RETIRER
      sans toucher aux autres remises qu'elle porterait. */
  gesteDeLaMaison?: { xof?: number; mode?: 'xof' | 'pct'; dit?: number; quand?: string; par?: string };
};
export type RdvLu = {
  id: string; clientId?: string; clientName?: string; date?: string; time?: string;
  master?: string; status?: string; payments?: VersementLu[]; paidXof?: number;
  lienDeReglement?: LienDeReglement;
  lienDuFoyer?: LienDuFoyer;
  /** Elle a déclaré avoir terminé (6 novembre 2026, terminer-et-regler-pur.ts) :
      sa pièce se prépare au Trône, la page l'attend au lieu de renoncer. */
  termineParElle?: { le?: string } | null;
  /** SA PROCHAINE PLACE — 23 novembre 2026 (Le Sceau, la sortie). Le Trône
      propose, à côté du règlement ; elle confirme ou choisit une autre des
      places proposées, puis la Maison pose le rendez-vous. */
  prochainRituel?: ProchainRituelPropose;
};

/* ══ LE RÈGLEMENT DU FOYER — 28 octobre 2026 ═════════════════════════════
   « Le bouton lien de paiement doit mener au bouton Régler pour passer par
   KkiaPay » (Yéman, sur la fenêtre « Un seul lien pour le foyer »). UN jeton
   pour plusieurs rendez-vous, posé sur chacun (`lienDuFoyer`) : la page dit
   chaque tête, sa pièce et son reste, et n'en fait qu'un montant. L'argent se
   répartit pièce par pièce, dans l'ordre des rendez-vous ; ce qui dépasse le
   tout est le pourboire de l'équipe, sur la dernière pièce. */
export type LienDuFoyer = {
  jeton: string;
  /** Les rendez-vous que le lien règle ensemble, tels que le Trône les a cochés. */
  apptIds: string[];
  creeLe: string;
  envoyeLe?: string;
  ouvertLe?: string;
  payeLe?: string;
};

/** Un jeton neuf, tiré de quatorze aléas (crypto.getRandomValues). */
export function jetonDe(aleas: ArrayLike<number>): string {
  let t = '';
  for (let i = 0; i < LONGUEUR_DU_JETON; i++) t += ALPHABET_DU_JETON[Math.abs(Math.floor(Number(aleas[i] ?? 0))) % ALPHABET_DU_JETON.length];
  return t;
}

export const estUnJeton = (s: unknown): s is string =>
  typeof s === 'string' && s.length === LONGUEUR_DU_JETON && [...s].every((c) => ALPHABET_DU_JETON.includes(c));

export const parametreDuLien = (jeton: string): string => `${PREFIXE_DU_PARAMETRE}${jeton}`;

/** Le jeton d'un paramètre « r-… », ou null (un paramètre Tap & Go n'en est pas un). */
export function jetonDuParametre(tg: unknown): string | null {
  const s = String(tg ?? '');
  if (!s.startsWith(PREFIXE_DU_PARAMETRE)) return null;
  const j = s.slice(PREFIXE_DU_PARAMETRE.length);
  return estUnJeton(j) ? j : null;
}

export const referenceDuRdv = (rdvId: string): string => `${PREFIXE_DE_LA_REFERENCE}${rdvId}`;

/** La référence d'un règlement du foyer au registre (`reg-foyer-<jeton>`) :
    jamais l'identifiant d'un rendez-vous, le filet de KkiaPay n'y pose rien. */
export const referenceDuFoyer = (jeton: string): string => `${PREFIXE_DE_LA_REFERENCE}foyer-${jeton}`;

/** La référence d'un règlement par le lien d'une pièce (`reg-lien-<jeton>`,
    17 décembre 2026, les Portes du paiement, vague E) : ni l'identifiant de
    la pièce, ni celui d'un rendez-vous ; le jeton seul la retrouve. */
export const referenceDuLien = (jeton: string): string => `${PREFIXE_DE_LA_REFERENCE}lien-${jeton}`;

/** Le jour et l'heure de Cotonou (UTC+1, sans heure d'été). */
export const jourDeCotonou = (d: Date): string => new Date(d.getTime() + DECALAGE_DE_COTONOU_MS).toISOString().slice(0, 10);
export const heureDeCotonou = (d: Date): string => new Date(d.getTime() + DECALAGE_DE_COTONOU_MS).toISOString().slice(11, 16);

const n = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);

/** La ligne, nette de sa remise : `ligneNetXof` de finance.ts. */
export const netDeLaLigne = (l: LigneLue): number =>
  Math.max(0, n(l.qty) * n(l.unitXof) * (1 - n(l.discountPct) / 100) - n(l.discountXof));

/** Le total de la pièce : `invoiceTotal` de finance.ts. */
export const totalDeLaPiece = (p: PieceLue): number => {
  const sub = (p.lines ?? []).reduce((s, l) => s + netDeLaLigne(l), 0);
  return Math.max(0, Math.round(sub * (1 - n(p.globalDiscountPct) / 100)) - n(p.globalDiscountXof));
};

/** Ce qui est reçu : `invoiceRegleXof` (une pièce d'avant le journal, soldée, vaut son total). */
export const regleDeLaPiece = (p: PieceLue): number => {
  if (p.payments && p.payments.length > 0) return p.payments.reduce((s, v) => s + n(v.amountXof), 0);
  return p.status === 'payée' ? totalDeLaPiece(p) : 0;
};

/** Ce qui reste dû : `invoiceResteXof`. */
export const resteDeLaPiece = (p: PieceLue): number => Math.max(0, totalDeLaPiece(p) - regleDeLaPiece(p));

/** LA PIÈCE DU RENDEZ-VOUS : une facture qui porte son identifiant, jamais
    annulée ; celle qui doit encore quelque chose d'abord, puis la plus récente. */
export function laPieceDuRdv(pieces: readonly PieceLue[], rdvId: string): PieceLue | null {
  const siennes = pieces.filter((p) => p && p.apptId === rdvId && (p.kind ?? 'facture') === 'facture' && p.status !== 'annulée');
  if (!siennes.length) return null;
  return [...siennes].sort((a, b) => (resteDeLaPiece(b) > 0 ? 1 : 0) - (resteDeLaPiece(a) > 0 ? 1 : 0) || String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
}

export type EtatDuLien = 'introuvable' | 'annule' | 'sans-piece' | 'reglee' | 'a-regler';

/** CE QUE DIT LE LIEN : le rendez-vous, sa pièce, et le juste reste. */
export function etatDuLien(rdv: RdvLu | null, piece: PieceLue | null): { etat: EtatDuLien; totalXof: number; recuXof: number; resteXof: number } {
  if (!rdv) return { etat: 'introuvable', totalXof: 0, recuXof: 0, resteXof: 0 };
  if (rdv.status === 'annulé') return { etat: 'annule', totalXof: 0, recuXof: 0, resteXof: 0 };
  if (!piece) return { etat: 'sans-piece', totalXof: 0, recuXof: 0, resteXof: 0 };
  const totalXof = totalDeLaPiece(piece);
  const recuXof = regleDeLaPiece(piece);
  const resteXof = resteDeLaPiece(piece);
  return { etat: resteXof > 0 ? 'a-regler' : 'reglee', totalXof, recuXof, resteXof };
}

/** LE PARTAGE DE L'ARGENT REÇU : le reste d'abord (un franc d'arrondi
    absorbé), le pourboire ensuite, qui est tout ce qui dépasse. */
export function partageDuPaiement(payeXof: number, attenduXof: number):
  { ok: true; versementXof: number; pourboireXof: number } | { ok: false; raison: 'deja_reglee' | 'montant' } {
  const paye = Math.round(n(payeXof));
  const attendu = Math.round(n(attenduXof));
  if (attendu <= 0) return { ok: false, raison: 'deja_reglee' };
  if (paye + 1 < attendu) return { ok: false, raison: 'montant' };
  return { ok: true, versementXof: attendu, pourboireXof: Math.max(0, paye - attendu) };
}

/** Le moyen que KkiaPay dit, en clair. */
export const moyenDit = (source: unknown): string => {
  const s = String(source ?? '').toUpperCase();
  if (s.includes('CARD')) return 'carte';
  if (s.includes('MTN')) return 'MTN';
  if (s.includes('MOOV')) return 'Moov';
  if (s.includes('CELTIIS')) return 'Celtiis';
  return s ? 'Mobile Money' : '';
};

/** LE VERSEMENT POSÉ SUR LA PIÈCE ET LE RENDEZ-VOUS (même identifiant). */
export function versementEnLigne(o: { transactionId: string; montantXof: number; source?: string; quand: Date }): VersementLu {
  const moyen = moyenDit(o.source);
  return {
    id: `${PREFIXE_DU_VERSEMENT}${o.transactionId}`,
    date: jourDeCotonou(o.quand),
    time: heureDeCotonou(o.quand),
    amountXof: Math.round(n(o.montantXof)),
    method: CAISSE_EN_LIGNE,
    cashbox: CAISSE_EN_LIGNE,
    note: `Réglé en ligne par la cliente${moyen ? ` · ${moyen}` : ''} · transaction ${o.transactionId}`,
  };
}

export const dejaInscrit = (p: PieceLue, transactionId: string): boolean =>
  (p.payments ?? []).some((v) => v.id === `${PREFIXE_DU_VERSEMENT}${transactionId}`);

/** LE MERCI PAYÉ EN LIGNE SE POSE À SON JOUR (les Portes du paiement, M1,
    16 décembre 2026). Le merci qu'elle ajoute en réglant en ligne entre au
    jour de CE versement et dans SA caisse (`Invoice.pourboiresPoses`, que la
    caisse du jour et la clôture du soir lisent d'abord), jamais au jour du
    premier versement de la pièce : le reste réglé le lendemain par le lien,
    avec un merci, partait à la veille, dans les espèces de la veille. Une
    ligne par versement (`versementId`) : relue ou rejouée, elle se remplace,
    jamais deux. Rien quand le merci est nul, sans jour lisible ou sans
    caisse, pour une pièce ou un versement en devise, pour l'avoir ou
    l'acompte, ni quand la pièce porte des posés illisibles : la règle d'avant
    s'applique (le jour du premier versement). Rend la liste neuve, ou null
    quand rien ne se pose. La même règle que `pose_le_merci_a_son_jour`
    (migration 0297) ; le banc une-seule-porte les confronte dans PGlite. */
export type PoseDuMerci = { jour: string; caisse: string; xof: number; versementId: string };
export function lesPosesAvecLeMerci(piece: unknown, versement: unknown, merciXof: unknown): unknown[] | null {
  const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
  const p = objet(piece) ? piece : {};
  const v = objet(versement) ? versement : {};
  const xof = Math.round(n(merciXof));
  const cle = typeof v.id === 'string' ? v.id : '';
  const jour = typeof v.date === 'string' ? v.date.slice(0, 10) : '';
  const caisse = typeof v.cashbox === 'string' ? v.cashbox : '';
  if (!(xof > 0) || !cle || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(jour) || !caisse.trim()) return null;
  if (objet(p.fx) || objet(v.fx) || v.method === 'Avoir' || v.method === 'Acompte') return null;
  const avant = p.pourboiresPoses;
  if (avant !== undefined && avant !== null && !Array.isArray(avant)) return null;
  const pose: PoseDuMerci = { jour, caisse, xof, versementId: cle };
  return [...(Array.isArray(avant) ? avant : []).filter((x) => !(objet(x) && x.versementId === cle)), pose];
}

/** LA PIÈCE APRÈS LE RÈGLEMENT : le versement, le statut qui suit l'argent,
    le pourboire à part (tipXof), posé au jour et dans la caisse de ce
    versement (M1), et la trace pour le Trône. */
export function pieceReglee(p: PieceLue, v: VersementLu, pourboireXof: number, trace: ReglementEnLigne): PieceLue {
  const payments = [...(p.payments ?? []), v];
  const suivante: PieceLue = { ...p, payments };
  const solde = resteDeLaPiece(suivante) <= 0;
  const poses = pourboireXof > 0 ? lesPosesAvecLeMerci(p, v, pourboireXof) : null;
  return {
    ...suivante,
    status: solde ? 'payée' : p.status,
    payment: p.payment ?? CAISSE_EN_LIGNE,
    cashbox: p.cashbox ?? CAISSE_EN_LIGNE,
    time: p.time ?? v.time,
    ...(pourboireXof > 0 ? { tipXof: n(p.tipXof) + Math.round(pourboireXof) } : {}),
    ...(poses ? { pourboiresPoses: poses } : {}),
    reglementsEnLigne: [...(p.reglementsEnLigne ?? []).filter((r) => r.id !== trace.id), trace],
  };
}

/** LE RENDEZ-VOUS SUIT SA PIÈCE : le même versement, sous le même
    identifiant (la règle de `rendezVousRegles`), et le lien dit qu'il a payé :
    celui du rendez-vous, ou celui du foyer quand l'argent vient de lui. */
export function rdvRegle(r: RdvLu, v: VersementLu, pieceId: string, parLeFoyer = false): RdvLu {
  if ((r.payments ?? []).some((x) => x.id === v.id)) return r;
  const payes = r.payments?.length ? r.payments.reduce((s, x) => s + n(x.amountXof), 0) : n(r.paidXof);
  const payeLe = `${v.date}T${v.time ?? '00:00'}`;
  return {
    ...r,
    paidXof: payes + n(v.amountXof),
    payments: [...(r.payments ?? []), { id: v.id, amountXof: v.amountXof, date: v.date, method: v.method, cashbox: v.cashbox, invoiceId: pieceId }],
    ...(!parLeFoyer && r.lienDeReglement ? { lienDeReglement: { ...r.lienDeReglement, payeLe } } : {}),
    ...(parLeFoyer && r.lienDuFoyer ? { lienDuFoyer: { ...r.lienDuFoyer, payeLe } } : {}),
  };
}

/** Le prénom seul : la page ne montre rien de plus d'elle. */
export const prenomDe = (nom: unknown): string => String(nom ?? '').trim().split(/\s+/)[0] ?? '';

/** Le maître, sauf le calendrier commun (« Team »). */
export const maitreDit = (master: unknown): string => {
  const p = prenomDe(master);
  return /^team$/i.test(p) ? '' : p;
};

/** Les lignes que la page affiche : un libellé, un montant net. */
export const lignesDites = (p: PieceLue): { label: string; montantXof: number }[] =>
  (p.lines ?? []).filter((l) => String(l.label ?? '').trim()).map((l) => ({ label: String(l.label).trim(), montantXof: Math.round(netDeLaLigne(l)) }));

/** SA PROCHAINE PLACE, PROPOSÉE PAR LA MAISON — 23 novembre 2026. Trois
    moments au plus (la maquette en montre trois), un proposé et deux autres
    qu'elle peut choisir. `reponse` : ce qu'elle a répondu ; une réponse ne se
    réécrit pas. La place se POSE au Trône (`SonProchainRituel`), jamais sur
    son téléphone. */
export type ProchainRituelPropose = {
  jour: string;
  heure: string;
  autres?: { jour: string; heure: string }[];
  reponse?: 'confirmee' | 'plus-tard';
  le?: string;
  /** La place qu'elle a retenue quand elle en a choisi une autre. */
  retenue?: { jour: string; heure: string };
};

/** LE PRÉNOM DE L'INVITÉE, tel qu'il s'écrit : les espaces serrés, dix-huit
    signes au plus (maquette), et jamais vide. */
export const nomDInviteePropre = (nom: unknown): string =>
  String(nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 18);

/** LES FRAIS OFFERTS PAR LA MAISON — 16 décembre 2026 (Portes du paiement,
    VS ; décisions D7 et M10). La direction seule coche « Offrir les frais »
    sur la fiche du rendez-vous : le serveur (`collecte-mtn`, action
    `sceller-les-frais`) rend le trio `{ par, le, sceau }`, que le Trône écrit
    en `fraisOfferts` sur le rendez-vous. Toute demande MTN pour lui part
    alors SANS les 1,6 % (la vente, la page Régler, le lien), et la page
    Régler ne les montre pas. KkiaPay n'est pas concerné : il ajoute lui-même
    ses frais, chez lui. Une marque sans date lisible, ou SANS SCEAU, ne vaut
    rien ; `par` dit qui l'a posée.
    La lecture : `laMarqueDesFrais` ne regarde que la forme (le Trône, qui ne
    peut pas vérifier le sceau, s'en tient là) ; `fraisOffertsDuRdv` reçoit
    en plus le VERDICT du serveur (bloc ⟨sceau-des-frais⟩, recalculé pour CE
    rendez-vous) et ne rend rien sans lui (contre-relecture G1 : la cliente
    et l'équipe peuvent écrire le rendez-vous, seul le sceau compte). */
export type FraisOffertsDuRdv = { par: string; le: string; sceau: string };
export function laMarqueDesFrais(rdv: unknown): FraisOffertsDuRdv | null {
  const f = rdv && typeof rdv === 'object' ? (rdv as { fraisOfferts?: unknown }).fraisOfferts : null;
  if (!f || typeof f !== 'object' || Array.isArray(f)) return null;
  const m = f as { par?: unknown; le?: unknown; sceau?: unknown };
  const sceau = typeof m.sceau === 'string' ? m.sceau.trim() : '';
  if (!sceau) return null;
  const le = typeof m.le === 'string' ? m.le.trim() : '';
  if (!le || !Number.isFinite(Date.parse(le))) return null;
  const par = typeof m.par === 'string' ? m.par.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  return { par: par || 'la direction', le, sceau };
}
export function fraisOffertsDuRdv(rdv: unknown, scellee: boolean): FraisOffertsDuRdv | null {
  return scellee === true ? laMarqueDesFrais(rdv) : null;
}

/** CE QUE LA PAGE REÇOIT, et rien de plus : ni numéro, ni nom de famille. */
export function pageDuLien(o: { rdv: RdvLu | null; piece: PieceLue | null; nomDeLaCliente?: string; prenom?: string; branchId?: string; maintenant: Date; parInvitee?: boolean; etoilesJeton?: string; fraisScelles?: boolean }) {
  const e = etatDuLien(o.rdv, o.piece);
  const lien = o.rdv?.lienDeReglement;
  const tapgo = lien?.tapgo && e.etat === 'a-regler' && Math.round(n(lien.tapgo.resteXof)) === e.resteXof
    ? { parametre: lien.tapgo.parametre, totalXof: Math.round(n(lien.tapgo.totalXof)) }
    : undefined;
  return {
    etat: e.etat,
    /* Le prénom d'usage que le serveur a lu sur sa fiche (11 novembre 2026),
       sinon le premier mot, comme avant. */
    prenom: String(o.prenom ?? '').trim().replace(/\s+/g, ' ') || prenomDe(o.nomDeLaCliente ?? o.rdv?.clientName),
    maitre: maitreDit(o.rdv?.master),
    jour: o.rdv?.date ?? '',
    lignes: o.piece ? lignesDites(o.piece) : [],
    totalXof: e.totalXof,
    recuXof: e.recuXof,
    resteXof: e.resteXof,
    /* LE GESTE OFFERT, à part de la ligne du rituel : la page le montre en
       moins, pour que le total s'explique tout seul. Il est DÉJÀ dans le
       total (c'est un `globalDiscountXof`) : la page ne le retranche pas. */
    gesteXof: n((o.piece as PieceLue | null)?.gesteDeLaMaison?.xof),
    pourboire: !!o.piece && !(n(o.piece.tipXof) > 0),
    reference: o.rdv ? referenceDuRdv(o.rdv.id) : '',
    /* ON VIENT DU LIEN DE L'INVITÉE (23 novembre 2026) : la page le dit,
       pour qu'elle ne propose pas à son tour de « régler à deux ». */
    ...(o.parInvitee ? { parInvitee: true } : {}),
    ...(o.rdv?.lienDeReglement?.invitee ? { invitee: o.rdv.lienDeReglement.invitee } : {}),
    /* SA PROCHAINE PLACE (23 novembre 2026) : à la sortie, et seulement une
       fois scellée. */
    ...(e.etat === 'reglee' && o.rdv?.prochainRituel ? { prochainRituel: o.rdv.prochainRituel } : {}),
    /* LE JETON DE SES ÉTOILES (23 novembre 2026) : celui que la Maison a
       déjà déposé pour cette pièce, quand il existe. La page peut alors
       ouvrir le vrai bouton ; sinon elle dit « ce soir ». */
    ...(o.etoilesJeton ? { etoilesJeton: o.etoilesJeton } : {}),
    branchId: o.branchId ?? '',
    ...(tapgo ? { tapgo } : {}),
    /* Elle a terminé elle-même et sa pièce n'est pas encore écrite : le
       Trône la prépare, la page attend (6 novembre 2026). */
    ...(e.etat === 'sans-piece' && o.rdv?.termineParElle?.le ? { enPreparation: true } : {}),
    /* LES FRAIS MTN OFFERTS PAR LA MAISON (16 décembre 2026) : la page ne
       les ajoute pas ; le serveur de MTN relit la même marque. Sans le
       verdict du sceau (`fraisScelles`, calculé par la fonction), rien. */
    ...(e.etat === 'a-regler' && fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts: true } : {}),
  };
}

/* ══ LA PAGE DU LIEN D'UNE PIÈCE — 17 décembre 2026 ══════════════════════
   Les Portes du paiement, vague E (L03). Une facture sans rendez-vous, ou
   l'une de plusieurs factures ouvertes d'un même rendez-vous, a SON lien
   (la table `liens_de_reglement`, porte « piece ») : la page dit cette
   facture seule, son reste relu au serveur, jamais un montant du navigateur.
   On y règle par KkiaPay (Mobile Money et carte), et par Tap & Go à côté tant
   que le reste qu'il compose n'a pas bougé (critique #9 : sans lui, une
   cliente qui payait 1,6 % paierait 2,3 %). Ni la Gamme, ni le règlement à
   deux, ni la place suivante : ils tiennent au rendez-vous. MTN direct et
   FedaPay attendent leur lot (G) : leurs serveurs ne lisent que le jeton d'un
   rendez-vous. PAS DE FRAIS OFFERTS sur cette porte (contre-relecture du
   18 décembre, m2) : elle n'a pas MTN ; une cliente aux frais MTN offerts
   paie ici les frais de KkiaPay, ou les 1,6 % de Tap & Go. */
export type LienDUnePieceLu = { jeton: string; tapgo?: { resteXof?: unknown; parametre?: unknown; totalXof?: unknown } | null };
export function pageDeLaPiece(o: {
  piece: PieceLue | null; lien: LienDUnePieceLu; nomDeLaCliente?: string; prenom?: string; branchId?: string; maintenant: Date;
}) {
  const p = o.piece && (o.piece.kind ?? 'facture') === 'facture' ? o.piece : null;
  const vivante = p && p.status !== 'annulée' ? p : null;
  const totalXof = vivante ? totalDeLaPiece(vivante) : 0;
  const recuXof = vivante ? regleDeLaPiece(vivante) : 0;
  const resteXof = vivante ? resteDeLaPiece(vivante) : 0;
  const etat: EtatDuLien = !p ? 'introuvable' : !vivante ? 'annule' : resteXof > 0 ? 'a-regler' : 'reglee';
  const t = o.lien.tapgo;
  const tapgo = t && etat === 'a-regler' && Math.round(n(t.resteXof)) === resteXof && typeof t.parametre === 'string' && t.parametre
    ? { parametre: t.parametre, totalXof: Math.round(n(t.totalXof)) }
    : undefined;
  return {
    etat,
    /* LA PORTE : la page sait qu'elle règle une facture, pas une séance. */
    porte: 'piece' as const,
    prenom: String(o.prenom ?? '').trim().replace(/\s+/g, ' ') || prenomDe(o.nomDeLaCliente ?? p?.clientName),
    maitre: '',
    jour: p?.date ?? '',
    lignes: vivante ? lignesDites(vivante) : [],
    totalXof,
    recuXof,
    resteXof,
    gesteXof: n(vivante?.gesteDeLaMaison?.xof),
    pourboire: !!vivante && !(n(vivante.tipXof) > 0),
    reference: referenceDuLien(o.lien.jeton),
    branchId: o.branchId ?? '',
    ...(tapgo ? { tapgo } : {}),
  };
}

/** LA RÉPARTITION DU FOYER : chaque pièce reçoit son reste, dans l'ordre
    donné ; un franc d'arrondi absorbé, comme pour une pièce seule ; ce qui
    dépasse le tout est le pourboire. Un argent qui ne couvre pas le tout ne
    se pose pas : il reste au registre, « à rapprocher » au comptoir. */
export function repartitionDuFoyer(payeXof: number, restes: readonly { id: string; resteXof: number }[]):
  { ok: true; parts: { id: string; montantXof: number }[]; pourboireXof: number } | { ok: false; raison: 'deja_reglee' | 'montant' } {
  const paye = Math.round(n(payeXof));
  const parts = restes.map((r) => ({ id: r.id, montantXof: Math.round(n(r.resteXof)) })).filter((r) => r.montantXof > 0);
  const total = parts.reduce((s, r) => s + r.montantXof, 0);
  if (total <= 0) return { ok: false, raison: 'deja_reglee' };
  if (paye + 1 < total) return { ok: false, raison: 'montant' };
  return { ok: true, parts, pourboireXof: Math.max(0, paye - total) };
}

/** LE VERSEMENT DU FOYER SUR UNE DE SES PIÈCES : son identifiant porte la
    pièce (kkia-<transaction>-<pièce>), pour que deux pièces réglées par la
    même transaction ne se confondent jamais, ni en caisse ni au comptoir. */
export const idDuVersementDuFoyer = (transactionId: string, pieceId: string): string =>
  `${PREFIXE_DU_VERSEMENT}${transactionId}-${pieceId}`;

/** LE JOUR D'UNE LIGNE, AVEC SON ANNÉE — 28 octobre 2026 : « 13 juin 2026 »
    (le 1er se dit 1er). Le point d'un compte couvre plusieurs jours : chaque
    ligne dit le sien, sinon la page ne dirait pas de quelle séance il s'agit. */
export function jourCourtDit(iso: string): string {
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const j = Number((iso ?? '').slice(8, 10)); const m = Number((iso ?? '').slice(5, 7));
  if (!j || !m || m > 12) return '';
  return `${j === 1 ? '1er' : j} ${mois[m - 1]} ${iso.slice(0, 4)}`;
}

/** Une tête du foyer, telle que la page la montre : son prénom, son jour, ses lignes, son reste. */
export type TeteDuFoyer = { prenom: string; jour: string; lignes: { label: string; montantXof: number; produitId?: string }[]; resteXof: number };

/** CE QUE LA PAGE DU FOYER REÇOIT : les têtes dont la pièce existe, le tout
    en un montant, et la référence du foyer. Ni numéro, ni nom de famille. */
export function pageDuFoyer(o: {
  tetes: readonly { rdv: RdvLu; piece: PieceLue | null; nom?: string; prenom?: string }[]; jeton: string; branchId?: string; maintenant: Date;
}) {
  const vivantes = o.tetes.filter((t) => t.rdv.status !== 'annulé');
  const avecPiece = vivantes.filter((t) => !!t.piece);
  const etats = avecPiece.map((t) => etatDuLien(t.rdv, t.piece));
  const totalXof = etats.reduce((s, e) => s + e.totalXof, 0);
  const recuXof = etats.reduce((s, e) => s + e.recuXof, 0);
  const resteXof = etats.reduce((s, e) => s + e.resteXof, 0);
  /* UNE TÊTE QUI A TERMINÉ ELLE-MÊME ET N'A PAS ENCORE SA PIÈCE (6 novembre
     2026) : le Trône l'écrit dans l'instant. La page attend toutes les
     pièces du foyer : un total à moitié prêt ferait régler la moitié. */
  const enPreparation = vivantes.some((t) => !t.piece && !!t.rdv.termineParElle?.le);
  const etat: EtatDuLien = o.tetes.length === 0 ? 'introuvable'
    : vivantes.length === 0 ? 'annule'
      : avecPiece.length === 0 || enPreparation ? 'sans-piece'
        : resteXof > 0 ? 'a-regler' : 'reglee';
  const tetes: TeteDuFoyer[] = avecPiece.map((t, i) => ({
    prenom: String(t.prenom ?? '').trim().replace(/\s+/g, ' ') || prenomDe(t.nom ?? t.rdv.clientName), jour: t.rdv.date ?? '', lignes: lignesDites(t.piece!), resteXof: etats[i].resteXof,
  }));
  const jours = [...new Set(tetes.map((t) => t.jour).filter(Boolean))];
  /* Plusieurs jours (le point d'un compte, 28 octobre 2026) : chaque ligne dit le sien. */
  const plusieursJours = jours.length > 1;
  return {
    etat,
    prenom: '',
    maitre: '',
    jour: jours.length === 1 ? jours[0] : '',
    lignes: tetes.flatMap((t) => t.lignes.map((l) => ({
      label: [t.prenom, plusieursJours ? jourCourtDit(t.jour) : '', l.label].filter(Boolean).join(' · '), montantXof: l.montantXof,
    }))),
    totalXof,
    recuXof,
    resteXof,
    pourboire: avecPiece.length > 0 && !avecPiece.some((t) => n(t.piece!.tipXof) > 0),
    reference: referenceDuFoyer(o.jeton),
    branchId: o.branchId ?? '',
    tetes,
    ...(enPreparation ? { enPreparation: true } : {}),
  };
}

/* ══ LA RELÈVE DU REGISTRE — 2 décembre 2026 (les Portes du paiement, P5) ══
   « La pièce se soldera seule » (le panneau KkiaPay du Trône) devient vrai
   même quand personne ne rouvre rien : sa page Régler s'est fermée entre le
   succès KkiaPay et `regler`, le filet de KkiaPay a écrit le registre
   `payments`, et ni le lien ni le panneau du Trône ne se rouvrent. Toutes
   les cinq minutes, la base appelle `regler-la-seance` (action
   `poser-le-registre`, migration 0280) ; la fonction pose chaque ligne que
   cette règle retient, par la porte de la base (`verse_sur_la_piece`),
   SANS le merci choisi : le surplus va « à rapprocher », et son règlement
   le lui rend si sa page revient (`rendsLeMerci`). */

/** LA CHANCE DE SA PAGE (troisième relecture A6) : la veille du Trône ne
    pose qu'après elle ; avant, sa page pose elle-même, avec son merci. */
export const LA_CHANCE_DE_SA_PAGE_MS = 90_000;

/** L'ATTENTE DE LA RELÈVE, SA SEULE MESURE : deux minutes au moins, et
    jamais moins que la chance de sa page. */
export const LA_RELEVE_ATTEND_MS = Math.max(2 * 60_000, LA_CHANCE_DE_SA_PAGE_MS);

/** UN JOUR : un paiement arrivé et pas posé se dit « en vérification » (sa
    page ne rouvre pas KkiaPay) ; au-delà, la relève ne le pose plus, la
    direction le rapproche (la liste du soir). */
export const PAIEMENT_EN_VERIFICATION_MS = 24 * 60 * 60_000;

/** Au plus vingt lignes par passage : la base n'attend la réponse que quinze secondes. */
export const PLAFOND_DE_LA_RELEVE = 20;

/** CE QUE DIT UNE RÉFÉRENCE DU REGISTRE, préfixe par préfixe, DANS CET ORDRE :
    `reg-foyer-<jeton>` (le foyer), `reg-lien-<jeton>` (le lien d'une pièce,
    17 décembre 2026 : jamais lu comme le rendez-vous « lien-… »), puis
    `reg-<rendez-vous>`. Tout autre préfixe n'est pas une page Régler. */
export type GenreDeLaReference = 'foyer' | 'lien' | 'rdv';
export const PREFIXES_DE_LA_RELEVE: readonly (readonly [GenreDeLaReference, string])[] = [
  ['foyer', `${PREFIXE_DE_LA_REFERENCE}foyer-`],
  ['lien', `${PREFIXE_DE_LA_REFERENCE}lien-`],
  ['rdv', PREFIXE_DE_LA_REFERENCE],
];

/** Le genre et la clé d'une référence (le jeton du foyer ou du lien,
    l'identifiant du rendez-vous), ou null. Le premier préfixe qui va décide :
    un foyer ou un lien au jeton illisible n'est pas un rendez-vous « foyer-… »
    ou « lien-… ». */
export function genreDeLaReference(reference: unknown): { genre: GenreDeLaReference; cle: string } | null {
  const r = String(reference ?? '').trim();
  for (const [genre, prefixe] of PREFIXES_DE_LA_RELEVE) {
    if (!r.startsWith(prefixe)) continue;
    const cle = r.slice(prefixe.length);
    if (genre === 'foyer' || genre === 'lien') return estUnJeton(cle) ? { genre, cle } : null;
    return cle ? { genre, cle } : null;
  }
  return null;
}

/** UNE LIGNE DU REGISTRE `payments`, telle que la relève la lit. `porteXof` :
    ce que les pièces et les rendez-vous portent déjà de cette transaction
    (`porteDeLaTransaction`), quand la fonction l'a lu. */
export type LigneDuRegistre = {
  id: string;
  data?: {
    provider?: unknown; status?: unknown; partnerId?: unknown; amountXof?: unknown; at?: unknown;
    origine?: unknown; poseLe?: unknown; aRapprocherXof?: unknown;
  } | null;
  porteXof?: number;
};

/** Une ligne que la relève pose : sa transaction, son genre, sa clé, son montant, l'instant où elle est arrivée. */
export type LigneAPoser = { id: string; genre: GenreDeLaReference; cle: string; montantXof: number; recuLe: number };

/** Une ligne que la relève MARQUE sans rien poser : l'argent la couvre déjà
    (sa page, le Trône ou la relève l'ont posée ; la porte l'a rangée « à
    rapprocher »). `rangee` : rien sur une pièce, tout « à rapprocher ». */
export type LigneAMarquer = LigneAPoser & { rangee: boolean };

type VersementDuRegistre = { id?: unknown; amountXof?: unknown };
type TraceDuRegistre = { id?: unknown; pourboireXof?: unknown };

/** CE QUE LES PIÈCES ET LES RENDEZ-VOUS PORTENT DÉJÀ D'UNE TRANSACTION : ses
    versements (`kkia-<id>`, `kkia-<id>-<pièce>` pour le foyer), une fois par
    identifiant (le rendez-vous recopie celui de sa pièce), et le merci que
    ses traces de règlement disent gardé sur la pièce. */
export function porteDeLaTransaction(
  transactionId: string,
  pieces: readonly ({ payments?: readonly VersementDuRegistre[] | null; reglementsEnLigne?: readonly TraceDuRegistre[] | null } | null | undefined)[],
  rdvs: readonly ({ payments?: readonly VersementDuRegistre[] | null } | null | undefined)[],
): number {
  const tx = String(transactionId ?? '').trim();
  if (!tx) return 0;
  const cle = `${PREFIXE_DU_VERSEMENT}${tx}`;
  const sienne = (id: unknown): boolean => { const s = String(id ?? ''); return s === cle || s.startsWith(`${cle}-`); };
  const versements = new Map<string, number>();
  let merci = 0;
  const lis = (liste: readonly VersementDuRegistre[] | null | undefined) => {
    for (const v of Array.isArray(liste) ? liste : []) {
      if (sienne(v?.id) && !versements.has(String(v.id))) versements.set(String(v.id), Math.max(0, Math.round(n(v.amountXof))));
    }
  };
  for (const p of pieces) {
    lis(p?.payments);
    for (const t of Array.isArray(p?.reglementsEnLigne) ? p!.reglementsEnLigne! : []) if (sienne(t?.id)) merci += Math.max(0, Math.round(n(t.pourboireXof)));
  }
  for (const r of rdvs) lis(r?.payments);
  return [...versements.values()].reduce((s, x) => s + x, 0) + merci;
}

/** UNE LIGNE QUE LA RELÈVE REGARDE : KkiaPay réussie, d'une page Régler (le
    foyer, le lien d'une pièce depuis le 17 décembre 2026, le rendez-vous), arrivée
    depuis LA_RELEVE_ATTEND_MS au moins et depuis moins d'un jour, jamais du
    TPE, jamais sans référence (un paiement court garde sa cible à part),
    jamais marquée `poseLe`. Sans heure, rien : on ne sait pas si sa page a
    eu sa chance. Rend la ligne, ce que ses pièces en portent et ce qui est
    déjà « à rapprocher » ; sinon null. */
function laLigneDeLaReleve(l: LigneDuRegistre, t: number): { ligne: LigneAPoser; porteXof: number; aRapprocherXof: number } | null {
  const d = l?.data ?? {};
  const id = String(l?.id ?? '').trim();
  if (!id) return null;
  if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') return null;
  if (String(d.origine ?? '') === 'tpe') return null;
  if (String(d.poseLe ?? '').trim()) return null;
  const g = genreDeLaReference(d.partnerId);
  if (!g) return null;
  const recuLe = Date.parse(String(d.at ?? ''));
  if (!Number.isFinite(recuLe)) return null;
  if (t - recuLe < LA_RELEVE_ATTEND_MS || t - recuLe >= PAIEMENT_EN_VERIFICATION_MS) return null;
  const montantXof = Math.round(n(d.amountXof));
  if (!(montantXof > 0)) return null;
  return {
    ligne: { id, genre: g.genre, cle: g.cle, montantXof, recuLe },
    porteXof: Math.max(0, Math.round(n(l.porteXof))),
    aRapprocherXof: Math.max(0, Math.round(n(d.aRapprocherXof))),
  };
}

/** Les plus récentes d'abord, `plafond` au plus. */
function lesPlusRecentes<T extends LigneAPoser>(gardees: T[], plafond: number): T[] {
  const combien = plafond === Infinity ? gardees.length : Math.max(0, Math.floor(n(plafond)));
  return gardees.sort((a, b) => b.recuLe - a.recuLe || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, combien);
}

/** LES LIGNES QUE LA RELÈVE POSE : celles qu'elle regarde
    (`laLigneDeLaReleve`) et que l'argent ne couvre pas encore : ce que les
    pièces portent plus ce qui est déjà « à rapprocher » reste sous le
    montant (une transaction rangée en partie se reprend). Les plus récentes
    d'abord, `plafond` au plus.
    LA MARQUE EST LA SEULE MÉMOIRE DE LA RELÈVE. Elle ne voit que les pièces
    du rendez-vous (ou du foyer) que nomme la référence : une ligne dont
    l'argent est parti ailleurs (rangé sur la pièce d'un autre rendez-vous,
    son entrée « à rapprocher » remise à zéro) lui paraît neuve, et elle la
    reposerait sur sa pièce d'origine. TOUT CHEMIN QUI DÉPLACE L'ARGENT D'UNE
    LIGNE DU REGISTRE LA MARQUE donc (`poseLe`, `posePar`) dans la même
    écriture, sans quoi lignesAPoser la reprend (« À ranger ce soir »
    compris). La relève marque elle-même toute ligne qu'elle trouve couverte
    (`lignesAMarquer`). */
export function lignesAPoser(lignes: readonly LigneDuRegistre[], maintenant: Date | number, plafond: number = PLAFOND_DE_LA_RELEVE): LigneAPoser[] {
  const t = typeof maintenant === 'number' ? maintenant : maintenant.getTime();
  const gardees: LigneAPoser[] = [];
  for (const l of lignes) {
    const x = laLigneDeLaReleve(l, t);
    if (x && x.porteXof + x.aRapprocherXof < x.ligne.montantXof) gardees.push(x.ligne);
  }
  return lesPlusRecentes(gardees, plafond);
}

/** LES LIGNES QUE LA RELÈVE MARQUE SANS RIEN POSER : celles qu'elle regarde
    et que l'argent couvre déjà, quel que soit qui l'a posé (sa page, le
    Trône, un passage d'avant) ou rangé « à rapprocher » (pièce réglée au
    comptoir, annulée) : il n'y a plus rien à y poser. Marquée, une ligne
    ne repasse plus, même si son entrée « à rapprocher » est remise à zéro
    plus tard. Une ligne couverte EN PARTIE n'en est pas : elle se reprend.
    `rangee` : rien sur une pièce. Les plus récentes d'abord, `plafond` au plus. */
export function lignesAMarquer(lignes: readonly LigneDuRegistre[], maintenant: Date | number, plafond: number = PLAFOND_DE_LA_RELEVE): LigneAMarquer[] {
  const t = typeof maintenant === 'number' ? maintenant : maintenant.getTime();
  const gardees: LigneAMarquer[] = [];
  for (const l of lignes) {
    const x = laLigneDeLaReleve(l, t);
    if (x && x.porteXof + x.aRapprocherXof >= x.ligne.montantXof) gardees.push({ ...x.ligne, rangee: x.porteXof <= 0 });
  }
  return lesPlusRecentes(gardees, plafond);
}

/** LE FOYER ENTIER : les rendez-vous trouvés sous ce jeton sont exactement
    ceux que leur lien nomme. Un jeton remplacé (la liste du foyer a changé
    au Trône) n'en retrouve qu'une partie : répartir sur elle enverrait le
    reste en « trop-perçu ». Alors rien ne se pose, la ligne attend. */
export function leFoyerEstEntier(rdvs: readonly { id: string; data?: { lienDuFoyer?: { apptIds?: unknown } | null } | null }[]): boolean {
  if (rdvs.length === 0) return false;
  const trouves = new Set(rdvs.map((r) => String(r.id)));
  return rdvs.every((r) => {
    const noms = r.data?.lienDuFoyer?.apptIds;
    return Array.isArray(noms) && noms.length === trouves.size && noms.every((x) => trouves.has(String(x)));
  });
}
