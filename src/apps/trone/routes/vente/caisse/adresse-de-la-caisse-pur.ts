/* ══ LA CAISSE S'OUVRE SUR UNE VENTE — les Portes du paiement, P2 ══════════
   2 décembre 2026. « Il y a combien d'endroits où on peut effectuer un
   paiement ? Comment simplifier le tout » (Yéman), puis « construis » sur la
   page https://claude.ai/artifact/5Pxy947fL9UqqgmFdM8pDn (chantier P2).

   La Caisse ne savait pas recevoir une cliente par son adresse : aucun écran
   ne pouvait ouvrir SA vente, il fallait repasser par la journée. Elle lit
   désormais trois adresses :
   - `/caisse?rdv=<id>` : la vente de ce rendez-vous, déjà remplie ;
   - `/caisse?client=<id>` : une vente à son nom ;
   - `/caisse?facture=<id>` : le reste d'une pièce (Portes, V4, 10 décembre
     2026) ; `&moyen=avoir` : la tuile Avoir choisie d'office (« Solder par
     l'avoir », depuis Comptes).
   L'écran de départ passe `{ retour }` dans l'état de la navigation.

   CE FICHIER DÉCIDE, SANS MAGASIN NI ÉCRAN : `scripts/verifie-l-adresse-de-la-caisse`
   l'éprouve. Aucune règle d'argent ne bouge : la vente ouverte est celle du
   24 octobre et du 1er décembre. */

export type DecisionDeLAdresse =
  /** Rien dans l'adresse. */
  | { geste: 'rien' }
  /** La vente de ce rendez-vous, déjà remplie (`ouvreLeRendezVous`).
      `pieceId` : LE RITUEL A DÉJÀ SA PIÈCE, réglée en partie (le tiers d'un
      Moment, l'acompte monté, un premier versement) : la vente la reprend et
      inscrit le versement sur elle (Portes, V3, 3 décembre 2026). Elle
      s'ouvrait avant dans sa fenêtre « Encaisser le rituel ». */
  | { geste: 'vente-du-rdv'; rdvId: string; clientId: string; pieceId?: string }
  /** Une vente à son nom. */
  | { geste: 'vente-pour'; clientId: string }
  /** LE RESTE D'UNE PIÈCE SANS RENDEZ-VOUS (Portes, V4, 10 décembre 2026,
      écran E) : la vente se verrouille sur une ligne « Reste de la facture »
      et le versement s'inscrit sur CETTE pièce. `clientId` : la cliente
      ouverte, celle qui est soignée quand la pièce est au nom du parent
      payeur (`forClientId`), sinon la payeuse. `tuile` : « Solder par
      l'avoir » (Comptes) ouvre la vente sur la tuile Avoir. */
  | { geste: 'reste-de-la-piece'; pieceId: string; clientId: string; tuile?: 'avoir' }
  /** Refusé, avec sa phrase. `pieceId` : la pièce à montrer. `attendre` : la
      donnée peut encore arriver par la synchronisation ; l'adresse reste. */
  | { geste: 'refus'; dit: string; pieceId?: string; attendre?: boolean };

type RdvLu = { id: string; clientId?: string; branchId?: string; status?: string };
type ClienteLue = { id: string; branchId?: string; archived?: boolean };
/** `apptId` : le rendez-vous que la pièce nomme ; `forClientId` : la cliente
    soignée quand la pièce est au nom du parent payeur (V3) ; `subId` : la
    pièce d'une formule, qui s'encaisse depuis la formule (jusqu'à V5). */
type PieceLue = { id: string; clientId?: string; branchId?: string; kind?: string; number?: string; apptId?: string; forClientId?: string; subId?: string };

export type LecteursDeLAdresse = {
  brancheId: string;
  /** Le nom d'une autre maison, pour le dire. */
  nomDeLaMaison: (brancheId: string) => string | undefined;
  rdv: (id: string) => RdvLu | undefined;
  cliente: (id: string) => ClienteLue | undefined;
  piece: (id: string) => PieceLue | undefined;
  /** La pièce qui porte déjà ce rendez-vous (`pieceDuRendezVous`). */
  pieceDuRdv: (a: RdvLu) => PieceLue | undefined;
  /** Le rendez-vous lié à cette pièce, par l'un des trois liens
      (`estLieALaPiece` : la pièce le nomme, il nomme la pièce, un versement
      du carnet la nomme). V4 : une pièce liée prend le chemin de la reprise. */
  rdvDeLaPiece: (p: PieceLue) => RdvLu | undefined;
  /** Ce qui reste sur une pièce (`invoiceResteXof`). */
  resteDeLaPiece: (p: PieceLue) => number;
  /** Ce qui est dû sur un rendez-vous sans pièce (`apptDueXof`). */
  duDuRdv: (a: RdvLu) => number;
};

const autreMaison = (l: LecteursDeLAdresse, b: string | undefined, quoi: string): string => {
  const nom = b ? l.nomDeLaMaison(b) : undefined;
  return `${quoi} ${nom ? `est à ${nom}` : 'est à une autre maison'} : passez sur cette maison pour l’encaisser.`;
};

/** CE QUE L'ADRESSE DEMANDE. Le rendez-vous d'abord, puis la pièce, puis la
    cliente : une adresse qui en porte plusieurs suit la plus précise. */
export function lisLAdresse(
  a: { rdv?: string | null; client?: string | null; facture?: string | null; moyen?: string | null },
  l: LecteursDeLAdresse,
): DecisionDeLAdresse {
  const rdvId = (a.rdv ?? '').trim();
  const pieceId = (a.facture ?? '').trim();
  const clientId = (a.client ?? '').trim();
  const moyen = (a.moyen ?? '').trim().toLowerCase();

  if (rdvId) {
    const r = l.rdv(rdvId);
    if (!r) return { geste: 'refus', dit: 'Ce rendez-vous n’est pas encore sur ce poste. Il arrive peut-être : la vente s’ouvrira seule dès qu’il sera là.', attendre: true };
    if (r.branchId && r.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, r.branchId, 'Ce rendez-vous') };
    if (r.status === 'annulé') return { geste: 'refus', dit: 'Ce rendez-vous est annulé : il n’y a rien à encaisser.' };
    if (!r.clientId) return { geste: 'refus', dit: 'Ce rendez-vous n’a pas de fiche cliente : ouvrez-le au Calendrier pour la lui donner, puis encaissez.' };
    const p = l.pieceDuRdv(r);
    if (p) {
      /* RESTE À ZÉRO : le refus d'aujourd'hui, inchangé (un pourboire ou un
         produit sur la même pièce n'est pas dans ce lot). */
      return Math.round(l.resteDeLaPiece(p)) > 0
        ? { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id }
        : { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: p.id };
    }
    if (Math.round(l.duDuRdv(r)) <= 0) return { geste: 'refus', dit: 'Ce rituel ne doit rien : il est offert, couvert, ou déjà réglé d’avance.' };
    return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId };
  }

  if (pieceId) {
    const p = l.piece(pieceId);
    if (!p) return { geste: 'refus', dit: 'Cette pièce n’est pas encore sur ce poste. Elle arrive peut-être : rouvrez-la dans un instant.', attendre: true };
    if (p.branchId && p.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, p.branchId, 'Cette pièce') };
    if (p.kind !== 'facture') return { geste: 'refus', dit: 'Un devis ne s’encaisse pas : il devient une facture d’abord.', pieceId: p.id };
    if (Math.round(l.resteDeLaPiece(p)) <= 0) return { geste: 'refus', dit: 'Cette facture est déjà réglée.', pieceId: p.id };
    /* LA PIÈCE D'UNE FORMULE (V4) : ses versements la portent depuis la
       formule, jamais un reste de plus ; la vente la recevra au lot V5. */
    if (p.subId) return { geste: 'refus', dit: 'Cette facture est celle d’une formule : encaissez-la depuis la formule.', pieceId: p.id };
    /* LA PIÈCE D'UN RITUEL (V4) : le chemin de la reprise (V3), par son
       rendez-vous, pour que le carnet suive comme il suit depuis le comptoir.
       Un rendez-vous annulé, ou absent de ce poste, laisse la pièce seule.
       SEULEMENT SI LA VENTE REPRENDRAIT CETTE PIÈCE-LÀ (contre-relecture du
       14 décembre 2026, constat 1) : la vente reprend `pieceDuRendezVous`, la
       première pièce qui porte le lien ; une seconde pièce du même rendez-vous
       (la facture B derrière la facture A) irait sur A. Elle reste alors une
       pièce seule, et le rendez-vous suit par les versements qui la nomment. */
    const r = l.rdvDeLaPiece(p);
    if (r && r.clientId && r.status !== 'annulé' && (!r.branchId || r.branchId === l.brancheId) && l.pieceDuRdv(r)?.id === p.id) {
      return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id };
    }
    /* LE RESTE D'UNE PIÈCE SANS RENDEZ-VOUS (V4, écran E) : la vente, au nom
       de la cliente soignée (la pièce est au nom du parent payeur). La fiche se
       lit comme pour `?client=` (constat 6) : absente du poste, elle arrive
       peut-être ; d'une autre maison ou archivée, refusée. */
    const cliente = (p.forClientId ?? p.clientId ?? '').trim();
    if (!cliente) return { geste: 'refus', dit: 'Cette facture n’a pas de cliente : ouvrez-la dans Factures pour la lui donner, puis encaissez.', pieceId: p.id };
    const c = l.cliente(cliente);
    if (!c) return { geste: 'refus', dit: 'La cliente de cette facture n’est pas encore sur ce poste. Sa fiche arrive peut-être : la vente s’ouvrira seule dès qu’elle sera là.', pieceId: p.id, attendre: true };
    if (c.branchId && c.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, c.branchId, 'Sa fiche'), pieceId: p.id };
    if (c.archived) return { geste: 'refus', dit: 'Sa fiche est archivée : rouvrez-la d’abord.', pieceId: p.id };
    return { geste: 'reste-de-la-piece', pieceId: p.id, clientId: c.id, ...(moyen === 'avoir' ? { tuile: 'avoir' as const } : {}) };
  }

  if (clientId) {
    const c = l.cliente(clientId);
    if (!c) return { geste: 'refus', dit: 'Cette cliente n’est pas encore sur ce poste. Sa fiche arrive peut-être : la vente s’ouvrira seule dès qu’elle sera là.', attendre: true };
    if (c.branchId && c.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, c.branchId, 'Sa fiche') };
    if (c.archived) return { geste: 'refus', dit: 'Sa fiche est archivée : rouvrez-la d’abord.' };
    return { geste: 'vente-pour', clientId: c.id };
  }

  return { geste: 'rien' };
}

/* ══ CE QUE LA VENTE NE SAIT PAS ENCORE FAIRE — 3 décembre 2026 (Portes, V3) ══
   Depuis V3, la Caisse n'ouvre plus la fenêtre « Encaisser le rituel » : la
   vente reprend la pièce d'un rituel. Trois capacités de la fenêtre n'y sont
   pas encore (la revue des Portes, point 3, à reprendre avant V7) ; pour
   celles-là, la Caisse ouvre ENCORE la fenêtre :
   · un rituel OFFERT (`offertPar`) : sa pièce va à celle qui l'offre ;
   · un forfait qui a bougé depuis sa pose (« Reporter le même taux ») ;
   · « La Gamme réglée par » un autre moyen : un geste de la vente, pas une
     règle de l'adresse (le lien vit sous la Gamme).
   Le forfait que porte la part d'un Moment n'a pas « bougé » : il vaut sa
   part par construction (`forfaitDuTiers`), et la vente la prend. */
export type CeQueLaFenetreGarde = 'offert' | 'forfait-bouge';

export function laFenetreEncore(
  a: { offertPar?: string; forfait?: { baseXof: number } | null; momentEnTrois?: unknown },
  /** Ce que valent ses prestations aujourd'hui (`apptTotalXof`), contre quoi le forfait se mesure. */
  brutDuRituelXof: number,
): CeQueLaFenetreGarde | null {
  if (a.offertPar) return 'offert';
  if (a.forfait && !a.momentEnTrois && Math.round(Number(a.forfait.baseXof) || 0) !== Math.round(Number(brutDuRituelXof) || 0)) return 'forfait-bouge';
  return null;
}

/** LE RETOUR, lu dans l'état de la navigation : une adresse du Trône, jamais
    la Caisse elle-même, jamais une adresse d'ailleurs. */
export function retourDe(etat: unknown): string | null {
  const r = (etat as { retour?: unknown } | null | undefined)?.retour;
  if (typeof r !== 'string') return null;
  const t = r.trim();
  if (!t.startsWith('/') || t.startsWith('//') || t.includes('\\')) return null;
  if (/^\/caisse(?:[/?#]|$)/.test(t)) return null;
  return t;
}

/** « Retour » dit où il ramène, en un mot, quand on le sait. */
export function retourDit(chemin: string): string {
  const p = chemin.split(/[?#]/)[0];
  const OU: Record<string, string> = {
    '/': 'Aujourd’hui', '/aujourdhui': 'Aujourd’hui', '/calendrier': 'au Calendrier', '/carnet': 'au Carnet',
    '/customers': 'à sa fiche', '/factures': 'à la facture', '/tpe-de-poche': 'au TPE de poche',
    '/demandes': 'à la demande', '/conversations': 'à la conversation', '/tableau-de-bord': 'au Tableau de bord',
    '/la-journee': 'à La journée', '/point': 'au point',
    /* « Solder par l'avoir » part de Comptes (V4). */
    '/comptes': 'aux comptes',
  };
  const ou = OU[p];
  if (!ou) return 'Retour';
  if (p === '/customers' && !/[?&]id=/.test(chemin)) return 'Retour aux clientes';
  return ou === 'Aujourd’hui' ? 'Retour à Aujourd’hui' : `Retour ${ou}`;
}
