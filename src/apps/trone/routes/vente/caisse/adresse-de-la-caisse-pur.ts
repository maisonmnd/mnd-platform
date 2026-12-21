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
     l'avoir », depuis Comptes) ;
   - `/caisse?formule=<subId>` : une échéance de formule (Portes, V5,
     14 décembre 2026) ; `?facture=` d'une pièce de formule y mène aussi ;
   - `/caisse?carte=<id>` : une carte cadeau à régler ; `?carte=neuve[&client=]` :
     une carte vendue au comptoir, qui naît à l'encaissement ;
   - `/caisse?avoir=<clientId>[&cagnotte=<id>]` : un avoir à verser sur son
     compte (ou le compte famille), ou sur la Cagnotte du Foyer.
   L'écran de départ passe `{ retour }` dans l'état de la navigation.

   LES ENTRÉES OUVRENT LA VENTE (Portes, V6, 15 décembre 2026) : chaque
   « Encaisser » d'un rendez-vous (Aujourd'hui, Calendrier, Carnet, fiche,
   Tableau de bord, Bilan, Comptes, La journée, MTN, la fiche du rendez-vous)
   mène à `/caisse?rdv=`, construite par `adresseDeLaVente`, le seul
   constructeur ; la capture lue (`&capture=`) et les espèces d'un TPE de
   poche (`&especes=`) voyagent avec elle, et la vente les pose.

   LA FENÊTRE EST RETIRÉE (Portes, V7, 15 décembre 2026) : un rituel réglé
   s'ouvre pour sa Gamme ou son pourboire seulement, sur la même pièce
   (`regle`) ; une collecte MTN « à rapprocher » voyage avec son rendez-vous
   (`&collecte=<référence>`), pour la direction seule.

   CE FICHIER DÉCIDE, SANS MAGASIN NI ÉCRAN : `scripts/verifie-l-adresse-de-la-caisse`
   l'éprouve. Aucune règle d'argent ne bouge : la vente ouverte est celle du
   24 octobre et du 1er décembre. */
import type { CollecteDeLaVente, CollecteLue } from './ce-que-savait-la-fenetre-pur';
import { laCollecteDeLaVente } from './ce-que-savait-la-fenetre-pur';

/** L'ADRESSE DE LA VENTE D'UN RENDEZ-VOUS (V6), le seul constructeur : la
    capture lue qui la remplit (`capture`, son identifiant de message), la
    déclaration d'espèces d'un TPE de poche (`especes`, sa ligne), la collecte
    MTN à rapprocher (`collecte`, sa référence, V7). Sans elles, c'est
    l'adresse de `VERS.encaisser`. */
export function adresseDeLaVente(o: { rdv: string; capture?: string; especes?: string; collecte?: string }): string {
  const p = ([['rdv', o.rdv], ['capture', o.capture], ['especes', o.especes], ['collecte', o.collecte]] as const)
    .filter(([, v]) => !!v && !!String(v).trim())
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v).trim())}`);
  return `/caisse${p.length ? `?${p.join('&')}` : ''}`;
}

/** CE QUE LA CAPTURE LUE APPORTE À LA VENTE (V6) : le montant, le moyen lu,
    le jour du transfert, la référence. La vente les pose comme le geste
    « Déposer une capture » (`lisLaCapture`), et la marque « inscrite » APRÈS
    l'écriture, jamais avant. */
export type CaptureDeLaVente = { id: string; montantXof: number; moyen: string; jour: string; reference?: string };
/** LES ESPÈCES D'UN TPE DE POCHE (V6) : posées en une part, au montant
    déclaré, avec la note qui dit d'où vient l'argent ; la déclaration passe
    « reçue » APRÈS l'écriture. */
export type EspecesDeLaVente = { id: string; montantXof: number; note: string };

export type DecisionDeLAdresse =
  /** Rien dans l'adresse. */
  | { geste: 'rien' }
  /** La vente de ce rendez-vous, déjà remplie (`ouvreLeRendezVous`).
      `pieceId` : LE RITUEL A DÉJÀ SA PIÈCE, réglée en partie (le tiers d'un
      Moment, l'acompte monté, un premier versement) : la vente la reprend et
      inscrit le versement sur elle (Portes, V3, 3 décembre 2026). Elle
      s'ouvrait avant dans sa fenêtre « Encaisser le rituel ».
      `regle` : LE RITUEL EST RÉGLÉ (Portes, V7) : la vente s'ouvre pour sa
      Gamme ou son pourboire seulement, sur la même pièce, le rituel figé à
      zéro (« Encaisser (pourboire) » du Carnet).
      `collecte` : une collecte MTN « à rapprocher », que la direction pose
      sur la pièce (V7). */
  | { geste: 'vente-du-rdv'; rdvId: string; clientId: string; pieceId?: string; regle?: true; capture?: CaptureDeLaVente; especes?: EspecesDeLaVente; collecte?: CollecteDeLaVente }
  /** LE REPAS D'UN RENDEZ-VOUS, PAYÉ SEUL (21 décembre 2026) : une vente à
      part, au nom de sa cliente ; le rituel, lui, ne bouge pas. */
  | { geste: 'vente-du-repas'; rdvId: string; clientId: string }
  /** Une vente à son nom. */
  | { geste: 'vente-pour'; clientId: string }
  /** LE RESTE D'UNE PIÈCE SANS RENDEZ-VOUS (Portes, V4, 10 décembre 2026,
      écran E) : la vente se verrouille sur une ligne « Reste de la facture »
      et le versement s'inscrit sur CETTE pièce. `clientId` : la cliente
      ouverte, celle qui est soignée quand la pièce est au nom du parent
      payeur (`forClientId`), sinon la payeuse. `tuile` : « Solder par
      l'avoir » (Comptes) ouvre la vente sur la tuile Avoir. */
  | { geste: 'reste-de-la-piece'; pieceId: string; clientId: string; tuile?: 'avoir' }
  /** UNE ÉCHÉANCE DE FORMULE (Portes, V5, 14 décembre 2026, écran E) : la
      vente verrouillée sur une ligne « Échéance de la formule … », l'argent
      écrit par la RPC `verse_sur_l_abonnement` (le contrat et sa pièce). La
      pièce d'une formule (`subId`) y mène aussi. */
  | { geste: 'echeance'; subId: string; clientId: string }
  /** UNE CARTE CADEAU (V5) : `carteId` nul, la carte naît à l'encaissement
      (« Vendre une carte ») ; sinon une carte « à régler » du registre.
      `clientId` : l'acheteuse, si elle a une fiche (facultatif). */
  | { geste: 'carte'; carteId: string | null; clientId: string }
  /** UN AVOIR À VERSER (V5) : sur le compte de cette cliente (le compte
      famille si elle en a un) ; `cagnotteId` : sur la Cagnotte du Foyer ;
      `foyerId` : le foyer visé par Comptes (contre-relecture du 15 décembre
      2026, constat 9) : la cliente doit en être, sinon refus. */
  | { geste: 'verser-avoir'; clientId: string; cagnotteId?: string; foyerId?: string }
  /** Refusé, avec sa phrase. `pieceId` : la pièce à montrer. `attendre` : la
      donnée peut encore arriver par la synchronisation ; l'adresse reste. */
  | { geste: 'refus'; dit: string; pieceId?: string; attendre?: boolean };

type RdvLu = { id: string; clientId?: string; branchId?: string; status?: string };
type ClienteLue = { id: string; branchId?: string; archived?: boolean; familyId?: string };
/** `apptId` : le rendez-vous que la pièce nomme ; `forClientId` : la cliente
    soignée quand la pièce est au nom du parent payeur (V3) ; `subId` : la
    pièce d'une formule, qui mène à l'échéance (V5). */
type PieceLue = { id: string; clientId?: string; branchId?: string; kind?: string; number?: string; apptId?: string; forClientId?: string; subId?: string };
/** Un contrat de formule (`Subscriber`), tel que l'adresse le lit. */
type FormuleLue = { id: string; clientId?: string; branchId?: string };
/** Une carte cadeau du registre : seule une carte « à régler » s'encaisse. */
type CarteLue = { id: string; branchId?: string; statut?: string };
/** Une Cagnotte du Foyer : celle du compte famille de la cliente. */
type CagnotteLue = { id: string; familyId?: string; branchId?: string };
/** Une capture lue (V6, `mnd_ia_captures`), telle que l'adresse la lit. */
type CaptureLueLue = {
  id: string; statut?: string;
  lecture?: { estUnPaiement?: boolean; montantXof?: number; moyen?: string; jour?: string; reference?: string };
};
/** Une déclaration d'espèces d'un TPE de poche (V6, `tpe_especes`).
    `dejaPosee` : une pièce porte déjà sa part (`partDesEspeces`), une vente
    l'a écrite et la déclaration est restée « à remettre » (contre-relecture
    du 15 décembre 2026, constat 3). */
type EspecesLues = { id: string; rdvId?: string; statut?: string; montantXof: number; note: string; dejaPosee?: boolean };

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
  /** V5 : le contrat d'une formule, une carte cadeau, une Cagnotte du Foyer.
      Facultatifs : un poste qui ne les lit pas refuse ces adresses en le disant. */
  formule?: (id: string) => FormuleLue | undefined;
  carte?: (id: string) => CarteLue | undefined;
  cagnotte?: (id: string) => CagnotteLue | undefined;
  /** V6 : la capture lue (le document synchronisé des captures) et la
      déclaration d'espèces d'un TPE (lue au serveur : `null` tant qu'elle
      n'est pas encore lue). Facultatifs : un poste qui ne les lit pas refuse
      ces adresses en le disant. */
  capture?: (id: string) => CaptureLueLue | undefined;
  especes?: (id: string) => EspecesLues | undefined | null;
  /** V7 : la collecte MTN (`collectes_mtn`, lue au serveur par la direction :
      `null` tant qu'elle n'est pas lue) ; `pieceDejaPosee` : une pièce du
      poste porte déjà son versement (`mtn-<référence>`). `estDirection` :
      rapprocher est réservé à la direction ; `null` tant que le rôle n'est
      pas encore su (une ouverture à froid : la vente attend, contre-relecture
      V7, A6). */
  collecte?: (ref: string) => (CollecteLue & { pieceDejaPosee?: string }) | undefined | null;
  estDirection?: boolean | null;
  /** Ce qui reste à payer sur les repas d'un rendez-vous ; `null` tant que le menu n'est pas là. */
  duDuRepas?: (a: RdvLu) => number | null;
};

/** CE QUE LA CAPTURE ET LES ESPÈCES AJOUTENT À LA VENTE D'UN RENDEZ-VOUS (V6) :
    une capture déjà inscrite, des espèces déjà reçues ou non remises ne se
    posent jamais une seconde fois ; ce qui n'est pas encore là attend. */
function ceQuiVoyage(
  l: LecteursDeLAdresse, rdvId: string, captureId: string, especesId: string, collecteRef = '',
): { capture?: CaptureDeLaVente; especes?: EspecesDeLaVente; collecte?: CollecteDeLaVente } | Extract<DecisionDeLAdresse, { geste: 'refus' }> {
  const out: { capture?: CaptureDeLaVente; especes?: EspecesDeLaVente; collecte?: CollecteDeLaVente } = {};
  /* UNE COLLECTE MTN À RAPPROCHER (V7) : la direction seule ; une collecte
     reçue par MTN, marquée « à rapprocher » par le serveur, de CE rendez-vous,
     que rien ne porte encore (son versement `mtn-<référence>` sur aucune pièce). */
  if (collecteRef) {
    /* Le rôle n'est pas encore su (une ouverture à froid) : l'adresse attend, elle ne refuse pas (A6). */
    if (l.estDirection === null) return { geste: 'refus', dit: 'Le rôle se lit encore : la vente s’ouvrira seule dès qu’il sera su.', attendre: true };
    if (!l.estDirection) return { geste: 'refus', dit: 'Rapprocher un règlement MTN est réservé à la direction.' };
    if (!l.collecte) return { geste: 'refus', dit: 'Ce poste ne lit pas les règlements MTN : rapprochez depuis Finances › MTN MoMo.' };
    const c = l.collecte(collecteRef);
    if (c === null) return { geste: 'refus', dit: 'Le règlement MTN se lit encore : la vente s’ouvrira seule dès qu’il sera là.', attendre: true };
    if (!c) return { geste: 'refus', dit: 'Ce règlement MTN n’est pas au registre : rien n’est posé.' };
    if ((c.rdv_id ?? '').trim() !== rdvId) return { geste: 'refus', dit: 'Ce règlement MTN est celui d’un autre rendez-vous : rapprochez-le depuis sa ligne, dans MTN MoMo.' };
    if (c.pieceDejaPosee) return { geste: 'refus', dit: 'Ce règlement MTN est déjà sur une pièce : rien ne se pose deux fois.', pieceId: c.pieceDejaPosee };
    if (c.etat !== 'recu' || !c.a_rapprocher || c.pose_le) return { geste: 'refus', dit: 'Ce règlement MTN n’est pas à rapprocher : le serveur le pose, ou MTN ne l’a pas reçu.' };
    out.collecte = laCollecteDeLaVente(c);
  }
  if (captureId) {
    if (!l.capture) return { geste: 'refus', dit: 'Ce poste ne lit pas les captures : encaissez depuis la conversation.' };
    const c = l.capture(captureId);
    if (!c) return { geste: 'refus', dit: 'Cette capture n’est pas encore sur ce poste. Elle arrive peut-être : la vente s’ouvrira seule dès qu’elle sera là.', attendre: true };
    if (c.statut === 'inscrite') return { geste: 'refus', dit: 'Cette capture est déjà inscrite : rien ne s’encaisse deux fois.' };
    const x = c.lecture;
    if (c.statut !== 'a-verifier' || !x?.estUnPaiement) return { geste: 'refus', dit: 'Cette capture n’est pas un paiement à inscrire : relisez-la dans la conversation.' };
    out.capture = {
      id: c.id, montantXof: Math.max(0, Math.round(Number(x.montantXof) || 0)), moyen: String(x.moyen ?? ''), jour: String(x.jour ?? ''),
      ...(x.reference ? { reference: x.reference } : {}),
    };
  }
  if (especesId) {
    if (!l.especes) return { geste: 'refus', dit: 'Ce poste ne lit pas les espèces des TPE : encaissez-les depuis le TPE de poche.' };
    const e = l.especes(especesId);
    if (e === null) return { geste: 'refus', dit: 'Les espèces déclarées se lisent encore : la vente s’ouvrira seule dès qu’elles seront là.', attendre: true };
    if (!e) return { geste: 'refus', dit: 'Cette déclaration d’espèces n’est plus à remettre : rien à poser.' };
    if (e.rdvId && e.rdvId !== rdvId) return { geste: 'refus', dit: 'Ces espèces sont déclarées pour un autre rendez-vous : encaissez-les depuis le TPE de poche.' };
    if (e.statut === 'recue') return { geste: 'refus', dit: 'Ces espèces sont déjà reçues et inscrites : rien ne s’encaisse deux fois.' };
    if (e.statut !== 'a-remettre') return { geste: 'refus', dit: 'Ces espèces ont été notées non remises : rien à poser.' };
    if (e.dejaPosee) return { geste: 'refus', dit: 'Ces espèces sont déjà inscrites sur la pièce de ce rituel : rien ne s’encaisse deux fois. Marquez la déclaration « reçue » depuis le TPE de poche.' };
    out.especes = { id: e.id, montantXof: Math.max(0, Math.round(Number(e.montantXof) || 0)), note: e.note };
  }
  return out;
}

const autreMaison = (l: LecteursDeLAdresse, b: string | undefined, quoi: string): string => {
  const nom = b ? l.nomDeLaMaison(b) : undefined;
  return `${quoi} ${nom ? `est à ${nom}` : 'est à une autre maison'} : passez sur cette maison pour l’encaisser.`;
};

/** LA FICHE DE LA CLIENTE, lue comme pour `?client=` : absente du poste, elle
    arrive peut-être ; d'une autre maison ou archivée, refusée. */
function laCliente(l: LecteursDeLAdresse, id: string, o: { pieceId?: string; quoi?: string } = {}): ClienteLue | Extract<DecisionDeLAdresse, { geste: 'refus' }> {
  const c = l.cliente(id);
  const piece = o.pieceId ? { pieceId: o.pieceId } : {};
  if (!c) return { geste: 'refus', dit: `${o.quoi ?? 'Cette cliente'} n’est pas encore sur ce poste. Sa fiche arrive peut-être : la vente s’ouvrira seule dès qu’elle sera là.`, ...piece, attendre: true };
  if (c.branchId && c.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, c.branchId, 'Sa fiche'), ...piece };
  if (c.archived) return { geste: 'refus', dit: 'Sa fiche est archivée : rouvrez-la d’abord.', ...piece };
  return c;
}
const estUnRefus = (x: unknown): x is Extract<DecisionDeLAdresse, { geste: 'refus' }> => !!x && typeof x === 'object' && (x as { geste?: string }).geste === 'refus';

/** L'ÉCHÉANCE D'UNE FORMULE (V5) : le contrat, puis sa cliente. */
function lEcheance(l: LecteursDeLAdresse, subId: string, o: { pieceId?: string } = {}): DecisionDeLAdresse {
  if (!l.formule) return { geste: 'refus', dit: 'Ce poste ne lit pas les formules : encaissez l’échéance depuis Abonnements.', ...o };
  const s = l.formule(subId);
  if (!s) return { geste: 'refus', dit: 'Ce contrat n’est pas encore sur ce poste. Il arrive peut-être : la vente s’ouvrira seule dès qu’il sera là.', ...o, attendre: true };
  if (s.branchId && s.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, s.branchId, 'Cette formule'), ...o };
  if (!s.clientId) return { geste: 'refus', dit: 'Ce contrat n’a pas de fiche cliente : donnez-la-lui dans Abonnements, puis encaissez.', ...o };
  const c = laCliente(l, s.clientId, { ...o, quoi: 'La cliente de cette formule' });
  if (estUnRefus(c)) return c;
  return { geste: 'echeance', subId: s.id, clientId: c.id };
}

/** CE QUE L'ADRESSE DEMANDE. Le rendez-vous d'abord, puis la pièce, puis la
    formule, la carte, l'avoir, puis la cliente : une adresse qui en porte
    plusieurs suit la plus précise. */
export function lisLAdresse(
  a: { rdv?: string | null; client?: string | null; facture?: string | null; moyen?: string | null; formule?: string | null; carte?: string | null; avoir?: string | null; cagnotte?: string | null; foyer?: string | null; repas?: string | null; capture?: string | null; especes?: string | null; collecte?: string | null },
  l: LecteursDeLAdresse,
): DecisionDeLAdresse {
  /* V6 : la capture lue et les espèces d'un TPE voyagent avec un rendez-vous, jamais seules ; V7 : la collecte MTN aussi. */
  const captureId = (a.capture ?? '').trim();
  const especesId = (a.especes ?? '').trim();
  const collecteRef = (a.collecte ?? '').trim().toLowerCase();
  const foyerId = (a.foyer ?? '').trim();
  const rdvId = (a.rdv ?? '').trim();
  const pieceId = (a.facture ?? '').trim();
  const clientId = (a.client ?? '').trim();
  const moyen = (a.moyen ?? '').trim().toLowerCase();
  const formuleId = (a.formule ?? '').trim();
  const carteId = (a.carte ?? '').trim();
  const avoirDe = (a.avoir ?? '').trim();
  const cagnotteId = (a.cagnotte ?? '').trim();

  if (rdvId) {
    const r = l.rdv(rdvId);
    if (!r) return { geste: 'refus', dit: 'Ce rendez-vous n’est pas encore sur ce poste. Il arrive peut-être : la vente s’ouvrira seule dès qu’il sera là.', attendre: true };
    if (r.branchId && r.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, r.branchId, 'Ce rendez-vous') };
    if (r.status === 'annulé') return { geste: 'refus', dit: 'Ce rendez-vous est annulé : il n’y a rien à encaisser.' };
    if (!r.clientId) return { geste: 'refus', dit: 'Ce rendez-vous n’a pas de fiche cliente : ouvrez-le au Calendrier pour la lui donner, puis encaissez.' };
    const p = l.pieceDuRdv(r);
    const voyage = !!(captureId || especesId || collecteRef);
    if (p) {
      /* RESTE À ZÉRO (Portes, V7) : la vente s'ouvre pour la Gamme ou le
         pourboire seulement, sur la MÊME pièce, le rituel figé à zéro
         (« Encaisser (pourboire) » du Carnet, que la fenêtre faisait). Rien
         d'autre ne s'y pose : ni une capture, ni des espèces d'un TPE, ni une
         collecte MTN (ils paieraient une seconde fois ce qui est réglé). */
      if (Math.round(l.resteDeLaPiece(p)) <= 0) {
        if (collecteRef) {
          const c = ceQuiVoyage(l, r.id, '', '', collecteRef);
          return estUnRefus(c) ? c : { geste: 'refus', dit: DIT_DE_LA_COLLECTE_SANS_RESTE, pieceId: p.id };
        }
        if (voyage) return { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: p.id };
        return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id, regle: true };
      }
      const v = voyage ? ceQuiVoyage(l, r.id, captureId, especesId, collecteRef) : {};
      if (estUnRefus(v)) return v;
      return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id, ...v };
    }
    /* Sans pièce et sans rien à devoir : la vente le reprendrait comme une
       vente neuve (ses prestations au ticket). Sa pièce s'émet d'abord
       (`emettreLaPieceDuRituelRegle`, le Carnet le fait), puis elle s'ouvre. */
    if (Math.round(l.duDuRdv(r)) <= 0) {
      if (collecteRef) {
        const c = ceQuiVoyage(l, r.id, '', '', collecteRef);
        return estUnRefus(c) ? c : { geste: 'refus', dit: DIT_DE_LA_COLLECTE_SANS_RESTE };
      }
      return { geste: 'refus', dit: 'Ce rituel ne doit rien : il est offert, couvert, ou déjà réglé d’avance.' };
    }
    const v = voyage ? ceQuiVoyage(l, r.id, captureId, especesId, collecteRef) : {};
    if (estUnRefus(v)) return v;
    return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, ...v };
  }

  const repasId = (a.repas ?? '').trim();
  if (repasId) {
    const r = l.rdv(repasId);
    if (!r) return { geste: 'refus', dit: 'Ce rendez-vous n’est pas encore sur ce poste. Il arrive peut-être : la vente s’ouvrira seule dès qu’il sera là.', attendre: true };
    if (r.branchId && r.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, r.branchId, 'Ce rendez-vous') };
    if (r.status === 'annulé') return { geste: 'refus', dit: 'Ce rendez-vous est annulé : il n’y a rien à encaisser.' };
    if (!r.clientId) return { geste: 'refus', dit: 'Ce rendez-vous n’a pas de fiche cliente : ouvrez-le au Calendrier pour la lui donner, puis encaissez.' };
    const du = l.duDuRepas ? l.duDuRepas(r) : 0;
    if (du === null) return { geste: 'refus', dit: 'Le menu se lit encore : la vente s’ouvrira seule dès qu’il sera là.', attendre: true };
    if (du <= 0) return { geste: 'refus', dit: 'Aucun repas à régler sur ce rendez-vous.' };
    const c = laCliente(l, r.clientId);
    if (estUnRefus(c)) return c;
    return { geste: 'vente-du-repas', rdvId: r.id, clientId: c.id };
  }

  if (pieceId) {
    const p = l.piece(pieceId);
    if (!p) return { geste: 'refus', dit: 'Cette pièce n’est pas encore sur ce poste. Elle arrive peut-être : rouvrez-la dans un instant.', attendre: true };
    if (p.branchId && p.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, p.branchId, 'Cette pièce') };
    if (p.kind !== 'facture') return { geste: 'refus', dit: 'Un devis ne s’encaisse pas : il devient une facture d’abord.', pieceId: p.id };
    if (Math.round(l.resteDeLaPiece(p)) <= 0) return { geste: 'refus', dit: 'Cette facture est déjà réglée.', pieceId: p.id };
    /* LA PIÈCE D'UNE FORMULE (V5) : jamais un reste posé sur elle à la main
       (le double registre fermé le 20 octobre) ; elle mène à l'échéance, et
       c'est la RPC qui écrit le contrat et la pièce. */
    if (p.subId) return lEcheance(l, p.subId, { pieceId: p.id });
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

  /* UNE ÉCHÉANCE DE FORMULE (V5). */
  if (formuleId) return lEcheance(l, formuleId);

  /* UNE CARTE CADEAU (V5) : « neuve », elle naît à l'encaissement ; sinon une
     carte « à régler » du registre (commandée sur le site ou au comptoir).
     L'acheteuse est facultative : une carte s'offre souvent sans fiche. */
  if (carteId) {
    if (!l.carte) return { geste: 'refus', dit: 'Ce poste ne lit pas les cartes cadeaux : encaissez-la depuis Cartes cadeaux.' };
    let acheteuse = '';
    if (clientId) {
      const c = laCliente(l, clientId, { quoi: 'L’acheteuse de cette carte' });
      if (estUnRefus(c)) return c;
      acheteuse = c.id;
    }
    if (carteId === 'neuve') return { geste: 'carte', carteId: null, clientId: acheteuse };
    const k = l.carte(carteId);
    if (!k) return { geste: 'refus', dit: 'Cette carte n’est pas encore sur ce poste. Elle arrive peut-être : la vente s’ouvrira seule dès qu’elle sera là.', attendre: true };
    if (k.branchId && k.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, k.branchId, 'Cette carte') };
    if (k.statut === 'annulee') return { geste: 'refus', dit: 'Cette commande de carte a été écartée : il n’y a rien à encaisser.' };
    if (k.statut !== 'a-regler') return { geste: 'refus', dit: 'Cette carte est déjà réglée : son code existe.' };
    return { geste: 'carte', carteId: k.id, clientId: acheteuse };
  }

  /* UN AVOIR À VERSER (V5) : sur le compte de cette cliente (la famille si
     elle en a une) ; sur la Cagnotte du Foyer quand l'adresse la nomme, et
     seulement celle de SON compte famille. */
  if (avoirDe) {
    const c = laCliente(l, avoirDe);
    if (estUnRefus(c)) return c;
    /* LE FOYER VISÉ (constat 9) : Comptes verse sur un foyer ; la cliente dont
       il tend la fiche doit en être, sinon l'avoir irait sur un autre compte. */
    if (foyerId && c.familyId !== foyerId) return { geste: 'refus', dit: 'Cette cliente n’est pas de ce foyer : l’avoir irait sur un autre compte. Versez depuis Comptes, sur le bon foyer.' };
    const foyer = foyerId ? { foyerId } : {};
    if (!cagnotteId) return { geste: 'verser-avoir', clientId: c.id, ...foyer };
    if (!l.cagnotte) return { geste: 'refus', dit: 'Ce poste ne lit pas les Cagnottes : versez depuis Comptes.' };
    const g = l.cagnotte(cagnotteId);
    if (!g) return { geste: 'refus', dit: 'Cette Cagnotte n’est pas encore sur ce poste. Elle arrive peut-être : la vente s’ouvrira seule dès qu’elle sera là.', attendre: true };
    if (g.branchId && g.branchId !== l.brancheId) return { geste: 'refus', dit: autreMaison(l, g.branchId, 'Cette Cagnotte') };
    if (!c.familyId || g.familyId !== c.familyId) return { geste: 'refus', dit: 'Cette Cagnotte n’est pas celle de son compte famille : versez depuis Comptes, sur le bon foyer.' };
    return { geste: 'verser-avoir', clientId: c.id, cagnotteId: g.id, ...foyer };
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

/* ══ CE QUE LA VENTE NE SAVAIT PAS ENCORE FAIRE — la fenêtre retirée (V7) ══
   De V3 à V6, la Caisse ouvrait encore la fenêtre « Encaisser le rituel »
   pour un rituel OFFERT, un FORFAIT QUI A BOUGÉ et « La Gamme réglée par » un
   autre moyen (`laFenetreEncore`). Depuis V7 (15 décembre 2026), la vente les
   fait elle-même (`ce-que-savait-la-fenetre-pur`) : plus aucun rituel ne
   quitte la vente pour la fenêtre. */

/** UNE COLLECTE MTN POUR UNE SÉANCE QUI NE DOIT PLUS RIEN (V7) : rien à
    porter sur sa pièce ; l'argent reste sur le compte MTN. */
export const DIT_DE_LA_COLLECTE_SANS_RESTE = 'Cette séance ne doit plus rien : le règlement MTN n’a pas de reste à porter. Versez-le en avoir sur son compte (Comptes), ou rendez-le. Rien n’est posé.';

/** LE RETOUR, lu dans l'état de la navigation : une adresse du Trône, jamais
    la Caisse elle-même, jamais une adresse d'ailleurs. */
export function retourDe(etat: unknown): string | null {
  const r = (etat as { retour?: unknown } | null | undefined)?.retour;
  if (typeof r !== 'string') return null;
  const t = r.trim();
  if (!t.startsWith('/') || t.startsWith('//') || t.includes('\\')) return null;
  if (/^\/caisse(?:[/?#]|$)/.test(t)) return null;
  return sansLaFicheDuRendezVous(t);
}

/** LE RETOUR RAMÈNE À L'ÉCRAN, SEULEMENT (V6, M04 ; plan V6, risque 1) : un
    retour qui porte `rdv=` (ou `confirmer=`) rouvrirait la fiche du
    rendez-vous, même après « Encaissé » : la vente prend le même retour pour
    quitter et pour revenir. Ces deux paramètres s'effacent ; l'écran, son
    jour, sa vue, sa fiche cliente restent. */
export function sansLaFicheDuRendezVous(chemin: string): string {
  const i = chemin.indexOf('?');
  if (i < 0) return chemin;
  const k = chemin.indexOf('#', i);
  const avant = chemin.slice(0, i);
  const requete = chemin.slice(i + 1, k < 0 ? undefined : k);
  const fin = k < 0 ? '' : chemin.slice(k);
  const gardes = requete.split('&').filter((x) => x && !/^(?:rdv|confirmer)(?:=|$)/.test(x));
  return `${avant}${gardes.length ? `?${gardes.join('&')}` : ''}${fin}`;
}

/** LA CARTE NEUVE, lue dans l'état de la navigation (V5) : « Vendre une
    carte » (Cartes cadeaux) dit pour qui, de la part de qui, le numéro de
    l'acheteuse et la remise ; rien ne s'écrit avant l'encaissement (M04 :
    partir sans encaisser n'écrit rien). Absente ou bancale, la carte naît
    nue, et se complète dans Cartes cadeaux. */
export type CarteNeuveDite = { pour: string; de: string; telephone: string; remise: 'numerique' | 'imprimee'; mot?: string };
export function carteDe(etat: unknown): CarteNeuveDite | null {
  const c = (etat as { carte?: unknown } | null | undefined)?.carte;
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  const s = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
  return { pour: s(o.pour), de: s(o.de), telephone: s(o.telephone), remise: o.remise === 'imprimee' ? 'imprimee' : 'numerique', ...(s(o.mot) ? { mot: s(o.mot) } : {}) };
}

/** « Retour » dit où il ramène, en un mot, quand on le sait. */
export function retourDit(chemin: string): string {
  const p = chemin.split(/[?#]/)[0];
  const OU: Record<string, string> = {
    '/': 'Aujourd’hui', '/aujourdhui': 'Aujourd’hui', '/calendrier': 'au Calendrier', '/carnet': 'au Carnet',
    '/customers': 'à sa fiche', '/factures': 'à la facture', '/tpe-de-poche': 'au TPE de poche',
    '/demandes': 'à la demande', '/conversations': 'à la conversation', '/tableau-de-bord': 'au Tableau de bord',
    '/repas': 'aux repas', '/la-journee': 'à La journée', '/point': 'au point',
    /* « Solder par l'avoir » et « Verser un avoir » partent de Comptes (V4, V5). */
    '/comptes': 'aux comptes',
    /* Une échéance part d'Abonnements, une carte de Cartes cadeaux (V5). */
    '/abonnements': 'aux abonnements', '/cartes-cadeaux': 'aux cartes cadeaux',
    /* Les entrées de V6 : le Bilan du mois, les Encaissements (la fiche d'un
       rituel sans pièce), MTN MoMo, les Conversations (la capture lue, à /perle
       depuis le 15 décembre 2026). */
    '/bilan-mensuel': 'au bilan du mois', '/encaissements': 'aux encaissements', '/mtn': 'à MTN MoMo',
    '/perle': 'à la conversation',
  };
  const ou = OU[p];
  if (!ou) return 'Retour';
  if (p === '/customers' && !/[?&]id=/.test(chemin)) return 'Retour aux clientes';
  return ou === 'Aujourd’hui' ? 'Retour à Aujourd’hui' : `Retour ${ou}`;
}
