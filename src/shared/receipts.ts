import { invoiceReglements, sensDe, type Invoice, type Payment as OnlinePayment, type CreditMovement } from './finance';
import type { Appointment, ApptPayment } from './agenda';
import { aRapprocherDuRegistre, libelleARapprocher, libelleDeLaReleve, merciDesTransactions, miseAPartParLaReleve, montantsPortes } from './une-seule-porte-pur';

/* Le registre des encaissements — TOUT ce que la Maison reçoit, d'où que ça vienne.
 *
 * DÉRIVÉ, jamais écrit. Aucun magasin ne le stocke : il se recalcule à partir des
 * six portes par lesquelles l'argent entre. Un compteur écrit dériverait de la
 * réalité au premier écran oublié — même règle que le suivi des abonnements.
 *
 * LA RÈGLE QUI ÉVITE DE COMPTER DEUX FOIS : chaque ligne représente un MOMENT où
 * de l'argent est entré, jamais une créance ni un chiffre d'affaires. Un acompte
 * entre le jour où il est reçu ; la facture qui le solde n'encaisse alors que le
 * RESTE (`invoiceTotal − avoir − acompte déjà reçu`). Les deux lignes se
 * complètent sans se recouvrir, et leur somme est ce qui est réellement rentré.
 *
 * LE POURBOIRE A SA PROPRE LIGNE (11 août) : il entrait dans le montant de la
 * facture et gonflait sa caisse — une cliente remet 45 000 F, la Caisse Principale
 * s'inscrivait 45 000 alors que 40 000 y entrent et que 5 000 vont dans la
 * caisse pourboire de l'équipe. Désormais la facture encaisse SON total, et le
 * pourboire paraît à part, crédité à la caisse « Pourboires » — l'argent des
 * mains, pas celui de la Maison.
 *
 * Ce que le registre n'est PAS : la Synthèse. Elle mesure le chiffre d'affaires
 * (ce que la Maison a GAGNÉ, avoir compris, pourboire exclu). Ici on mesure la
 * TRÉSORERIE (ce qui est ENTRÉ, pourboire compris — sur sa ligne à lui —, avoir
 * exclu). Les deux totaux diffèrent légitimement — ne jamais les faire coïncider. */

export type ReceiptKind = 'facture' | 'rituel' | 'acompte' | 'formation' | 'abonnement' | 'avoir' | 'pourboire' | 'hors-activite' | 'a-rapprocher';

/* ══ LES GENRES QUI SONT DU CHIFFRE D'AFFAIRES — 11 septembre 2026 ═══
   Le registre mesure la TRÉSORERIE : tout ce qui entre, y compris ce qui
   n'est pas gagné. La Synthèse, elle, mesure ce que la Maison a GAGNÉ. Le
   juge qui les sépare vit ici, à côté des genres, pour qu'aucun écran n'ait
   à se souvenir de la liste. Un apport et un pourboire entrent en caisse
   sans être un gain de la Maison : l'un est de l'argent prêté ou versé par
   le souverain, l'autre appartient aux mains. */
export const EST_ACTIVITE: Record<ReceiptKind, boolean> = {
  facture: true, rituel: true, acompte: true, formation: true, abonnement: true,
  avoir: true, pourboire: false, 'hors-activite': false,
  /* L'ARGENT « À RAPPROCHER » (1er décembre 2026, audit A6) : entré chez
     KkiaPay, il n'est rattaché à rien, ou il dépasse ce qui était dû. Il est
     au registre (la trésorerie), pas encore au chiffre d'affaires : la
     direction le rattache, ou le rend. */
  'a-rapprocher': false,
};

/** LE BOCAL DES POURBOIRES — un nom, à UN seul endroit. Ce n'est pas une
    caisse déclarée (aucun solde d'ouverture, aucun relevé) : c'est l'argent
    des mains, que le registre trace sans le compter à la Maison. */
export const CAISSE_POURBOIRES = 'Pourboires';

export type Receipt = {
  /** Stable et dérivé de la source : rejouer le calcul redonne le même id. */
  id: string;
  kind: ReceiptKind;
  /** Jour de l'ENTRÉE d'argent (ISO), pas celui de la prestation. */
  date: string;
  clientId?: string;
  clientName: string;
  /** Ce qui est entré ce jour-là, en XOF. Toujours > 0 (sinon pas de ligne). */
  amountXof: number;
  /** Moyen déclaré (Espèces, MTN MoMo, KkiaPay…). */
  method: string;
  /** Caisse créditée — absente quand l'argent n'a pas de tiroir (avoir). */
  cashbox?: string;
  /** Preuve : numéro de facture, référence de transaction… */
  ref?: string;
  /** Ce qui a été réglé, en clair. */
  label: string;
  invoiceId?: string;
  apptId?: string;
  /** L'heure du versement (HH:mm), quand le comptoir l'a notée. */
  heure?: string;
  /** Qui l'a encaissé, quand le Trône le savait (depuis le 3 octobre 2026). */
  encaissePar?: string;
  /** L14 RESSERRÉ (Portes du paiement, vague D, 17 décembre 2026) : un MTN
      noté au comptoir sans référence (`trace.momo.aPointer`) se pointe contre
      le relevé collé, jamais d'une coche à la main. */
  aPointerAuReleve?: boolean;
};

const LABEL_KIND: Record<ReceiptKind, string> = {
  facture: 'Facture',
  rituel: 'Rituel · sans pièce',
  'hors-activite': 'Hors activité',
  acompte: 'Acompte',
  formation: 'Formation',
  abonnement: 'Abonnement',
  avoir: 'Dépôt d’avoir',
  pourboire: 'Pourboire',
  'a-rapprocher': 'À rapprocher',
};
export const receiptKindLabel = (k: ReceiptKind): string => LABEL_KIND[k];

/* ── D'OÙ VIENT UNE LIGNE, ET DONC CE QU'IL FAUT EFFACER — 29 août 2026 ──
   « Me permettre de supprimer des encaissements test » (Yéman).

   UNE LIGNE D'ENCAISSEMENT N'EXISTE PAS. Elle est CALCULÉE à chaque affichage
   depuis sept sources différentes : un versement dans une facture, le
   pourboire d'une facture, une transaction du registre en ligne, l'acompte
   posé sur un rendez-vous, un règlement de formation, un règlement
   d'abonnement, un dépôt d'avoir. La supprimer, c'est donc retirer le bon
   morceau de la bonne source, et rien d'autre.

   ON NE DÉCOUPE PAS L'IDENTIFIANT. `r-inv-<facture>-<versement>` se laisserait
   mal fendre : les deux moitiés portent elles-mêmes des tirets. On lit le
   PRÉFIXE, qui est sans ambiguïté, et on prend le reste dans les champs que la
   ligne porte déjà. */
export type CibleEncaissement =
  | { source: 'facture'; invoiceId: string; paymentId: string }
  | { source: 'pourboire'; invoiceId: string }
  | { source: 'enligne'; paymentId: string }
  | { source: 'acompte'; apptId: string }
  | { source: 'rituel'; apptId: string; paymentId: string }
  | { source: 'formation'; paymentId: string }
  | { source: 'abonnement'; paymentId: string }
  | { source: 'avoir'; movementId: string }
  | null;

/** Ce qu'il faut retirer pour effacer cette ligne. `null` = origine inconnue,
    et alors on n'efface RIEN : mieux vaut une ligne de trop qu'une suppression
    au hasard dans les comptes de la Maison. */
export function cibleDeLEncaissement(r: Pick<Receipt, 'id' | 'invoiceId' | 'apptId' | 'ref'>): CibleEncaissement {
  const id = r.id ?? '';
  if (id.startsWith('r-inv-')) {
    /* Le versement est ce qui suit la facture — connue, donc retranchée. */
    if (!r.invoiceId) return null;
    const tete = `r-inv-${r.invoiceId}-`;
    if (!id.startsWith(tete)) return null;
    const paymentId = id.slice(tete.length);
    return paymentId ? { source: 'facture', invoiceId: r.invoiceId, paymentId } : null;
  }
  if (id.startsWith('r-tip-')) {
    return r.invoiceId ? { source: 'pourboire', invoiceId: r.invoiceId } : null;
  }
  if (id.startsWith('r-pay-')) {
    const paymentId = id.slice('r-pay-'.length);
    return paymentId ? { source: 'enligne', paymentId } : null;
  }
  if (id.startsWith('r-dep-')) {
    const apptId = r.apptId || id.slice('r-dep-'.length);
    return apptId ? { source: 'acompte', apptId } : null;
  }
  if (id.startsWith('r-for-')) {
    const paymentId = id.slice('r-for-'.length);
    return paymentId ? { source: 'formation', paymentId } : null;
  }
  if (id.startsWith('r-abo-')) {
    const paymentId = id.slice('r-abo-'.length);
    return paymentId ? { source: 'abonnement', paymentId } : null;
  }
  if (id.startsWith('r-rdv-')) {
    /* Le versement vit sur le RENDEZ-VOUS, pas sur une pièce : c'est le cas de
       toute la saisie en série (« Reprise 2025 ») et des rituels repris de
       l'ancien ERP. */
    const paymentId = id.slice('r-rdv-'.length);
    return r.apptId && paymentId ? { source: 'rituel', apptId: r.apptId, paymentId } : null;
  }
  if (id.startsWith('r-cre-')) {
    const movementId = id.slice('r-cre-'.length);
    return movementId ? { source: 'avoir', movementId } : null;
  }
  return null;
}

/** jj/mm/aaaa (saisies Académie) ou ISO → ISO. */
const toISO = (d: string): string => {
  const fr = d.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return fr ? `${fr[3]}-${fr[2]}-${fr[1]}` : d.slice(0, 10);
};

export type ReceiptSources = {
  branchId: string;
  invoices: Invoice[];
  online: OnlinePayment[];
  appointments: Appointment[];
  credits: CreditMovement[];
  /** Règlements de formation — les apprenants ne sont pas rattachés à une branche. */
  formation: { id: string; name: string; payments?: { id: string; amountXof: number; date: string; method?: string }[] }[];
  /** Règlements d'abonnement. */
  abonnements: { id: string; clientId?: string; name?: string; payments?: { id: string; amountXof: number; date: string; method?: string }[] }[];
  /** Nom d'une cliente à partir de son identifiant. */
  nameOf: (clientId?: string) => string;
  /** LE NOM DU FOYER QUI A DÉPOSÉ — 12 septembre 2026.

      « Là où il y a compte famille, écrire le nom de la famille qui a fait le
      dépôt » (Yéman). Le registre affichait « Compte famille » pour TOUS les
      foyers : cent quarante-cinq mille francs déposés, et aucun moyen de
      savoir par qui sans ouvrir Comptes & Avoirs.

      Absente, on retombe sur « Compte famille » — un écran qui n'a pas les
      foyers sous la main ne doit pas cesser d'afficher ses encaissements. */
  familleNommee?: (familyId: string) => string | undefined;
  /** Libellé des prestations d'un rituel. */
  apptLabel: (a: Appointment) => string;
  /** L'argent entré SANS venir d'un rituel — apport, prêt reçu, remboursement,
      vente de matériel. Il se voit au registre et peut payer une dépense, mais
      il ne compte jamais au chiffre d'affaires. Facultatif : les appelants qui
      ne le passent pas ne voient simplement rien changer. */
  horsActivite?: {
    id: string; branchId: string; date: string; motif: string;
    label: string; amountXof: number; cashbox: string;
    /** ABSENT = entrée (les lignes du premier jour). Voir `sensDe`. */
    sens?: 'entree' | 'sortie';
  }[];
  /** CETTE MAISON REÇOIT LES PAIEMENTS SANS MAISON (1er décembre 2026, A6) :
      un paiement au TPE KkiaPay que KkiaPay annonce sans rien (ni cible, ni
      maison) n'apparaissait nulle part. La maison principale (`flagship`,
      sinon la première) le montre « à rapprocher » ; les autres, non — il
      ne se compte qu'une fois. Absent : comme avant, il ne paraît pas. */
  recoitLesSansMaison?: boolean;
};

/** Le jour de Cotonou (UTC+1 toute l'année) d'un instant ISO ; illisible, ses dix premiers signes. */
const jourDeCotonouDe = (iso?: string): string => {
  const ms = Date.parse(String(iso ?? ''));
  return Number.isFinite(ms) ? new Date(ms + 3_600_000).toISOString().slice(0, 10) : String(iso ?? '').slice(0, 10);
};

export function buildReceipts(s: ReceiptSources): Receipt[] {
  const out: Receipt[] = [];

  /* LA DATE D'UN RÈGLEMENT DE RITUEL SE LIT AU JOURNAL, jamais sur la pièce.
     Une facture porte le jour du RITUEL — c'est la prestation qu'elle décrit ;
     l'argent, lui, entre le jour où il est remis. Une cliente qui verse
     100 000 F le 23 avril puis 300 000 F le 30 avril pour un rituel du 2 mai a
     payé 400 000 F EN AVRIL : datées par leur facture, ces entrées basculaient
     sur mai et faussaient deux mois d'un coup — mai enflé d'un argent qui n'y
     est jamais entré, avril vidé d'autant.

     Deux lectures, dans cet ordre : le versement qui porte l'identifiant de
     cette pièce ; à défaut (journaux d'avant ce lien), le DERNIER versement du
     rituel que cette facture a soldé — c'est elle qui l'a écrit. Puis, en
     dernier recours, la date de la pièce : les rituels sans journal n'ont
     jamais su dire autre chose, et les ignorer effacerait leur règlement. */
  const versementDeFacture = new Map<string, ApptPayment>();
  const dernierVersementDeFacture = new Map<string, ApptPayment>();
  for (const a of s.appointments) {
    const journal = a.payments ?? [];
    for (const p of journal) if (p.invoiceId) versementDeFacture.set(p.invoiceId, p);
    if (a.invoiceId && journal.length) dernierVersementDeFacture.set(a.invoiceId, journal[journal.length - 1]);
  }

  /* ① Factures payées — ce qui est entré AU COMPTOIR ce jour-là : le total, moins
     l'avoir (pas des billets) et moins l'acompte déjà reçu (entré un autre jour).
     Le pourboire ne crédite PLUS la caisse de la facture : il sort en ①bis. */
  for (const i of s.invoices) {
    if (i.branchId !== s.branchId) continue;
    const versement = versementDeFacture.get(i.id) ?? dernierVersementDeFacture.get(i.id);
    /* UNE PREUVE PAR VERSEMENT — 17 août 2026. Une pièce peut désormais être
       réglée en plusieurs fois, à des dates et par des moyens différents : une
       seule ligne par facture les aurait fondus en un montant sans date vraie.
       Le filtre sur `payée` tombe avec eux — une pièce à moitié réglée a bel et
       bien fait entrer de l'argent.

       L'avoir et l'acompte n'entrent pas ici : le premier est un crédit
       consommé (pas des billets), le second est entré un autre jour et se
       présente à sa propre section. */
    const enBillets = invoiceReglements(i).filter((p) => p.method !== 'Avoir' && p.method !== 'Acompte');
    for (const p of enBillets) {
      if (p.amountXof <= 0) continue;
      out.push({
        id: `r-inv-${i.id}-${p.id}`,
        kind: 'facture',
        date: p.date || versement?.date || i.date,
        clientId: i.clientId,
        clientName: i.clientName ?? s.nameOf(i.clientId),
        amountXof: p.amountXof,
        method: p.method || 'Espèces',
        cashbox: p.cashbox,
        ref: i.number,
        label: i.lines.map((l) => l.label).join(' + ') || 'Règlement',
        invoiceId: i.id,
        ...((p.time ?? i.time) ? { heure: p.time ?? i.time } : {}),
        ...((p.encaissePar ?? i.encaissePar) ? { encaissePar: p.encaissePar ?? i.encaissePar } : {}),
        ...(p.trace?.momo?.aPointer === true && !p.trace.momo.pointeLe ? { aPointerAuReleve: true } : {}),
      });
    }
    /* ①bis Le pourboire, sur SA ligne — même jour, même preuve, mais caisse
       « Pourboires » : c'est l'argent des mains, il ne doit ni gonfler la
       caisse de la Maison ni disparaître du registre. Il paraît même quand la
       facture est entièrement couverte par un avoir — le billet, lui, est là.
       RÈGLEMENT EN DEVISE : le billet étranger reste ENTIER dans son tiroir
       (`fx.amount` l'inclut, et le relevé de Dépenses ne le découpe pas —
       doctrine du 11 août) ; la ligne se met donc au TIROIR DEVISE, pas au
       bocal — sinon le même billet vivait dans deux caisses à la fois et le
       tiroir paraissait chroniquement court du pourboire (12 août). */
    if ((i.tipXof ?? 0) > 0) {
      /* LES POURBOIRES POSÉS APRÈS COUP (contre-relecture V7, A2) : chacun sur
         sa ligne, au jour du geste ; le reste du pourboire garde la sienne. */
      const poses = i.fx ? [] : (i.pourboiresPoses ?? []).filter((p) => p.jour && Math.round(Number(p.xof) || 0) > 0);
      let dits = 0;
      poses.forEach((p, k) => {
        const x = Math.min(i.tipXof! - dits, Math.round(Number(p.xof) || 0));
        if (x <= 0) return;
        dits += x;
        out.push({
          id: `r-tip-${i.id}-${k + 1}`, kind: 'pourboire', date: p.jour.slice(0, 10),
          clientId: i.clientId, clientName: i.clientName ?? s.nameOf(i.clientId), amountXof: x,
          method: i.payment ?? 'Espèces', cashbox: CAISSE_POURBOIRES, ref: i.number, label: 'Pourboire, merci des mains', invoiceId: i.id,
        });
      });
      if (i.tipXof! - dits > 0) out.push({
        id: `r-tip-${i.id}`,
        kind: 'pourboire',
        date: versement?.date ?? i.date,
        clientId: i.clientId,
        clientName: i.clientName ?? s.nameOf(i.clientId),
        amountXof: i.tipXof! - dits,
        method: i.payment ?? 'Espèces',
        cashbox: i.fx ? i.cashbox : CAISSE_POURBOIRES,
        ref: i.number,
        label: i.fx ? 'Pourboire, dans le tiroir devise' : 'Pourboire, merci des mains',
        invoiceId: i.id,
      });
    }
  }

  /* ② Acomptes réglés EN LIGNE — la preuve est la transaction elle-même. */
  const onlineByAppt = new Set<string>();
  /* UNE TRANSACTION NE SE COMPTE QU'UNE FOIS (1er décembre 2026, A6). Une
     pièce ou un rendez-vous qui la porte déjà la compte (①, ②bis) : le
     versement kkia-<transaction> d'une pièce, de la Boutique ou d'un
     rendez-vous réglé d'avance, kkia-<transaction>-<pièce> d'un foyer, la
     référence d'un TPE KkiaPay rangée dans la trace du versement (« C'est
     son paiement », sous ses deux formes). Avant, seuls les versements
     kkia-<transaction> d'une pièce étaient reconnus : le foyer, le rendez-
     vous réglé d'avance et le TPE se comptaient deux fois. La ligne d'un
     rendez-vous ne compte que sans pièce nommée (relecture A6). */
  const portees = montantsPortes({ pieces: s.invoices, rdvs: s.appointments });
  const merciDejaDonne = merciDesTransactions(s.invoices);
  for (const p of s.online) {
    if (p.status !== 'success') continue;
    /* SANS MAISON (un TPE KkiaPay que KkiaPay annonce sans rien) : à la maison principale seule. */
    const sansMaison = !String(p.branchId ?? '').trim();
    if (sansMaison ? !s.recoitLesSansMaison : p.branchId !== s.branchId) continue;
    const marque = aRapprocherDuRegistre(p);
    const cibleVisee = String(p.cibleVisee ?? p.partnerId ?? '').trim();
    const seanceVisee = cibleVisee.startsWith('reg-') ? cibleVisee.slice(4) : '';
    const apptVise = s.appointments.find((a) => a.id === (seanceVisee || cibleVisee));
    /* m2 (vague D, contre-relecture) : l'avis « à rapprocher » est daté au
       jour de COTONOU (UTC+1), celui où le rangement posera le versement :
       un paiement de 00 h 30 n'est plus celui de la veille. */
    const ligneARapprocher = (id: string, amountXof: number, raison: string): Receipt => ({
      id, kind: 'a-rapprocher', date: jourDeCotonouDe(p.at),
      clientId: p.clientId ?? apptVise?.clientId,
      clientName: apptVise?.clientName ?? s.nameOf(p.clientId ?? apptVise?.clientId),
      amountXof,
      method: `KkiaPay${p.method ? ` · ${p.method === 'CARD' ? 'carte' : 'Mobile Money'}` : ''}`,
      cashbox: 'KkiaPay', ref: p.id,
      label: `${libelleARapprocher(raison)}${apptVise ? ` · ${s.apptLabel(apptVise)}` : ''}`,
      ...(apptVise ? { apptId: apptVise.id } : {}),
      ...(p.at && !Number.isNaN(new Date(p.at).getTime()) ? { heure: new Date(p.at).toTimeString().slice(0, 5) } : {}),
    });
    /* PORTÉE PAR UNE PIÈCE OU UN RENDEZ-VOUS : ils la comptent. Il ne reste
       ici que ce que la base a rangé à part (un trop-perçu, la part d'une
       pièce déjà réglée). Ni effaçable ici : le versement, lui, vit sur la pièce.
       JAMAIS PLUS QUE CE QUI RESTE (relecture A6) : la ligne ne dépasse pas
       la transaction moins ce que pièces et rendez-vous portent déjà — un
       paiement court rangé ensuite sur une pièce par sa référence ne se
       compte pas deux fois. Ni le merci que la transaction a déjà donné
       (seconde relecture A6) : il a sa ligne « Pourboire », et un merci rendu
       après coup ne double pas la caisse quand le registre, relu un instant
       plus tôt, dit encore l'ancien surplus. */
    if (portees.has(p.id)) {
      const libre = Math.max(0, Math.round(p.amountXof - (portees.get(p.id) ?? 0) - (merciDejaDonne.get(p.id) ?? 0)));
      const xof = marque ? Math.min(marque.xof, libre) : 0;
      if (xof > 0) out.push(ligneARapprocher(`r-rap-${p.id}`, xof, marque!.raison));
      continue;
    }
    /* UNE CARTE CADEAU RÉGLÉE EN LIGNE (`cc-…`, 2 octobre 2026) entre au
       registre par son DÉPÔT D'AVOIR (⑥), dans la caisse KkiaPay, qui dit
       la carte et pour qui. Le paiement KkiaPay qui l'a réglée la compterait
       une seconde fois : il reste au registre des transactions, pas ici. */
    /* RANGÉE LE SOIR (Portes du paiement, vague D, 0300) : posée sur une
       pièce, rendue à la cliente ou mise en avoir ; son `partnerId` est vidé
       pour qu'aucune porte ne la reprenne. Seule la part encore « à
       rapprocher » reste ici, jamais la transaction entière (l'argent rendu
       ou mis en avoir a ses propres lignes : hors activité, avoir). */
    if (p.rangeDe && typeof p.rangeDe === 'object' && Object.keys(p.rangeDe).length > 0 && !String(p.partnerId ?? '').trim()) {
      if (marque && marque.xof > 0) out.push(ligneARapprocher(`r-rap-${p.id}`, marque.xof, marque.raison));
      continue;
    }
    /* PRISE PAR UN CRÉDIT (Portes du paiement, vague C, 0299, G1) : une
       échéance, une carte cadeau ou un avoir a gardé ce reçu (le TPE, ou
       l'« autre montant » `tpa-…` d'un TPE de poche, qui garde son
       `partnerId`) ; le crédit l'a compté dans sa caisse. Comme une carte
       `cc-…` : il reste au registre des transactions, pas ici (ni « à
       rapprocher », ni « Acompte en ligne »). */
    if (p.rangeDe && typeof p.rangeDe === 'object' && p.rangeDe.credit) {
      if (marque && marque.xof > 0) out.push(ligneARapprocher(`r-rap-${p.id}`, marque.xof, marque.raison));
      continue;
    }
    if (p.partnerId?.startsWith('cc-')) continue;
    /* UNE COMMANDE DE LA BOUTIQUE (`cmd-…`, 22 octobre 2026) entre au
       registre par le VERSEMENT que la fonction `boutique` pose sur sa pièce
       (①, caisse KkiaPay). Tant que la pièce ne le porte pas (page fermée
       trop tôt, seule la fonction de rappel l'a vu), la transaction reste
       ici, « à rapprocher » : on ne perd jamais un franc reçu. */
    const commandeId = p.partnerId?.startsWith('cmd-') ? p.partnerId.slice(4) : '';
    /* UNE SÉANCE RÉGLÉE DEPUIS SON TÉLÉPHONE (`reg-<rendez-vous>`, 25 octobre
       2026) : même règle que la Boutique. Le versement kkia-… que la fonction
       `regler-la-seance` pose sur la pièce entre par elle (①) ; tant qu'il
       n'y est pas, la transaction reste ici, à rapprocher. */
    const seanceId = p.partnerId?.startsWith('reg-') ? p.partnerId.slice(4) : '';
    /* MISE À PART PAR LA RELÈVE (16 décembre 2026, contre-relecture A1, M2) :
       KkiaPay ne la confirme pas, ou sa transaction est portée par une autre
       pièce. Jamais un acompte : entière, à rapprocher, hors du chiffre
       d'affaires ; l'équipe tranche. */
    const miseAPart = miseAPartParLaReleve(p);
    if (miseAPart) {
      out.push({
        ...ligneARapprocher(`r-pay-${p.id}`, p.amountXof, ''),
        label: `${libelleDeLaReleve(miseAPart, String(p.releveRaison ?? ''))}${apptVise ? ` · ${s.apptLabel(apptVise)}` : ''}`,
      });
      continue;
    }
    /* RANGÉE « À RAPPROCHER » PAR LA BASE, OU RATTACHÉE À RIEN (1er décembre
       2026, A6) : un paiement plus court que son dû (sa cible gardée à part),
       une séance déjà réglée, un TPE KkiaPay que personne n'a rangé sur une
       pièce. Entière, à la trésorerie ; hors du chiffre d'affaires tant que
       la direction ne l'a pas rattachée. UN « TROP-PERÇU » QUE RIEN NE PORTE
       (seconde relecture A6) : le surplus s'est rangé, puis l'écriture du
       rendez-vous a échoué — c'est l'argent ENTIER qui est sur aucune pièce,
       et la ligne le dit ainsi. */
    if (marque || !String(p.partnerId ?? '').trim()) {
      const surAucunePiece = !marque || marque.raison === 'trop_percu';
      out.push({
        ...ligneARapprocher(`r-pay-${p.id}`, p.amountXof, marque?.raison ?? ''),
        ...(surAucunePiece ? { label: `${p.origine === 'tpe' || sansMaison ? 'À rapprocher : paiement au TPE KkiaPay, sur aucune pièce' : 'À rapprocher : paiement en ligne, sur aucune pièce'}${apptVise ? ` · ${s.apptLabel(apptVise)}` : ''}` } : {}),
      });
      continue;
    }
    if (p.partnerId) onlineByAppt.add(p.partnerId);
    const appt = s.appointments.find((a) => a.id === (seanceId || p.partnerId));
    out.push({
      id: `r-pay-${p.id}`,
      kind: 'acompte',
      date: (p.at ?? '').slice(0, 10),
      clientId: p.clientId ?? appt?.clientId,
      clientName: appt?.clientName ?? s.nameOf(p.clientId ?? appt?.clientId),
      amountXof: p.amountXof,
      method: `KkiaPay${p.method ? ` · ${p.method === 'CARD' ? 'carte' : 'Mobile Money'}` : ''}`,
      cashbox: 'KkiaPay',
      ref: p.id,
      label: seanceId ? `Séance réglée en ligne, à rapprocher${appt ? ` · ${s.apptLabel(appt)}` : ''}` : appt ? `Acompte · ${s.apptLabel(appt)}` : commandeId ? 'Commande de la Boutique, à rapprocher' : 'Acompte en ligne',
      apptId: seanceId || p.partnerId,
      ...(p.at && !Number.isNaN(new Date(p.at).getTime()) ? { heure: new Date(p.at).toTimeString().slice(0, 5) } : {}),
    });
  }

  /* ②bis ── LES RÈGLEMENTS DE RITUEL SANS PIÈCE — 7 septembre 2026 ────
     « Où est-ce que je peux trouver les encaissements de Reprise 2025 pour
     pouvoir les éditer ? » (Yéman). NULLE PART : le registre ne lisait que les
     factures, et la saisie en série n'en crée pas — ses versements vivent sur
     le rendez-vous. Des dizaines d'encaissements réels, dans une caisse
     nommée, invisibles du seul écran qui prétend montrer TOUT ce qui entre.

     ON NE PREND QUE CE QU'AUCUNE PIÈCE NE PORTE : un versement lié à une
     facture sort déjà en ① par elle — le reprendre ici le compterait deux
     fois. */
  for (const a of s.appointments) {
    if (a.branchId !== s.branchId) continue;
    for (const p of a.payments ?? []) {
      if (p.invoiceId || !(p.amountXof > 0)) continue;
      out.push({
        id: `r-rdv-${p.id}`,
        kind: 'rituel',
        date: p.date || a.date,
        clientId: a.clientId,
        clientName: a.clientName ?? s.nameOf(a.clientId),
        amountXof: p.amountXof,
        method: p.method ?? 'Espèces',
        cashbox: p.cashbox,
        ref: p.note,
        label: s.apptLabel(a) || 'Rituel',
        apptId: a.id,
      });
    }
  }

  /* ③ Acomptes remis à la Maison puis RECONNUS reçus au comptoir. On saute ceux
     déjà couverts par une transaction en ligne (même argent, une seule ligne). */
  for (const a of s.appointments) {
    if (a.branchId !== s.branchId) continue;
    if (!a.depositConfirmed || !(a.depositXof ?? 0)) continue;
    if (onlineByAppt.has(a.id)) continue;
    /* L'ACOMPTE PORTÉ PAR LE DEVIS (Rubis, lot 3a) : son argent est le versement
       du devis, déjà compté au ① ; la séance ne fait que le reconnaître. */
    if (a.depositSurLeDevis) continue;
    out.push({
      id: `r-dep-${a.id}`,
      kind: 'acompte',
      /* Date de reconnaissance ; à défaut (acomptes d'avant ce champ), le jour du rituel. */
      date: a.depositConfirmedAt ?? a.date,
      clientId: a.clientId,
      clientName: a.clientName ?? s.nameOf(a.clientId),
      amountXof: a.depositXof ?? 0,
      method: 'Mobile Money',
      ref: undefined,
      label: `Acompte · ${s.apptLabel(a)}`,
      apptId: a.id,
    });
  }

  /* ③bis LES ENTRÉES HORS ACTIVITÉ — 11 septembre 2026. Elles n'ont ni
     cliente ni pièce : c'est leur motif qui les nomme. Elles entrent ici
     parce que le registre mesure la TRÉSORERIE — et parce qu'une dépense
     doit pouvoir les désigner comme source, sinon cet argent serait dans le
     tiroir sans pouvoir en sortir. */
  /* UNE SORTIE N'EST PAS UN ENCAISSEMENT — 10 octobre 2026 (revue). Le même
     magasin porte les deux sens depuis le second passage : l'échéance rendue
     et le prélèvement de l'associé entraient ici comme de l'argent REÇU, et
     gonflaient Encaissements, la clôture et le revenu du jour. Le registre ne
     garde que les entrées ; les sorties se lisent à la Synthèse et au tiroir. */
  for (const e of s.horsActivite ?? []) {
    if (e.branchId !== s.branchId || !(e.amountXof > 0) || sensDe(e) !== 'entree') continue;
    out.push({
      id: `r-hors-${e.id}`,
      kind: 'hors-activite',
      date: e.date,
      clientName: e.label,
      amountXof: e.amountXof,
      method: e.motif,
      cashbox: e.cashbox,
      label: `${e.motif} · ${e.label}`,
    });
  }

  /* ④ Formations de l'Académie — hors branche par nature (la Maison encaisse). */
  for (const ap of s.formation) {
    for (const p of ap.payments ?? []) {
      if (!(p.amountXof > 0)) continue;
      out.push({
        id: `r-for-${p.id}`,
        kind: 'formation',
        date: toISO(p.date),
        clientName: ap.name,
        amountXof: p.amountXof,
        method: p.method ?? 'Espèces',
        label: 'Formation · Académie',
      });
    }
  }

  /* ⑤ Règlements d'abonnement. */
  for (const sub of s.abonnements) {
    for (const p of sub.payments ?? []) {
      if (!(p.amountXof > 0)) continue;
      out.push({
        id: `r-abo-${p.id}`,
        kind: 'abonnement',
        date: toISO(p.date),
        clientId: sub.clientId,
        clientName: sub.name ?? s.nameOf(sub.clientId),
        amountXof: p.amountXof,
        method: p.method ?? 'Espèces',
        label: 'Règlement d’abonnement',
      });
    }
  }

  /* ⑥ Dépôts d'avoir — de l'argent remis à la Maison d'avance, sur un compte.
     (Un USAGE d'avoir n'est pas une entrée : il consomme ce qui est déjà là.) */
  for (const m of s.credits) {
    if (m.branchId !== s.branchId || m.kind !== 'depot') continue;
    /* L'AJOUT DE LA MAISON (Cagnotte du Foyer, 10 octobre 2026) n'est pas
       de l'argent reçu : il n'a rien à faire au registre des recettes. */
    if (m.abondement) continue;
    out.push({
      id: `r-cre-${m.id}`,
      kind: 'avoir',
      date: m.date.slice(0, 10),
      clientId: m.holderType === 'client' ? m.holderId : undefined,
      clientName: m.holderType === 'carte'
        /* Une carte cadeau pas encore venue : sa note dit le code et pour qui. */
        ? 'Carte cadeau'
        : m.holderType === 'client'
        ? s.nameOf(m.holderId)
        : (s.familleNommee?.(m.holderId) ?? 'Compte famille'),
      amountXof: m.amountXof,
      /* LA CAISSE ET LE MOYEN VIENNENT DU MOUVEMENT — 21 août 2026. Ils étaient
         jetés ici : « Espèces », sans caisse, codés en dur. Dépenses créditait
         pourtant la caisse nommée (`avoirsDeCaisse`), si bien que les deux
         écrans se contredisaient sur la même écriture — l'un la rangeait dans
         son tiroir, l'autre l'affichait « Hors caisse ». Les mouvements d'avant
         le 19 août ne portent ni l'un ni l'autre : ils retombent sur le
         comportement d'origine, qui était le leur. */
      method: m.method || 'Espèces',
      cashbox: m.cashbox,
      label: m.note || 'Dépôt sur le compte',
    });
  }

  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Totaux par clé (moyen, caisse, nature…) — pour les cartes de tête. */
export function totalBy(list: Receipt[], key: (r: Receipt) => string): { k: string; total: number; n: number }[] {
  const m = new Map<string, { total: number; n: number }>();
  for (const r of list) {
    const k = key(r) || '—';
    const cur = m.get(k) ?? { total: 0, n: 0 };
    m.set(k, { total: cur.total + r.amountXof, n: cur.n + 1 });
  }
  return [...m.entries()].map(([k, v]) => ({ k, ...v })).sort((a, b) => b.total - a.total);
}
