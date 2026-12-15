/* ══ CE QU'ELLE PREND : LA RÈGLE DES GENRES — les Portes du paiement, V5 ═══
   14 décembre 2026. Écran E de la maquette RL9nsdpE… (variantes « Échéance
   de formule », « Carte cadeau », « Avoir à verser »), plan V5 et sa critique
   (4), choix D8. La vente de la Caisse reçoit désormais CINQ genres :

     panier         ce que le ticket porte (la vente d'origine, et la pièce
                    neuve d'un rendez-vous) ;
     reste-facture  le reste d'une pièce sans rendez-vous (V4) ;
     echeance       une échéance de formule : l'écrivain reste la RPC
                    `verse_sur_l_abonnement` (0148), qui écrit le contrat et sa
                    pièce sous le même identifiant ;
     carte          une carte cadeau, vendue ou encaissée : `encaisseLaCarte`,
                    idempotent par `idDuCredit` ; AUCUNE pièce, c'est un crédit ;
     verser-avoir   un avoir versé sur un compte : un dépôt du registre des
                    avoirs, à identifiant stable ; AUCUNE pièce, c'est un crédit.

   LE BLOC « LE PAIEMENT » EST LE MÊME ; chaque genre garde son écrivain
   d'aujourd'hui. Seul le panier (et le reste d'une facture, sur SA pièce)
   crée ou touche une pièce : une carte ou un avoir n'entre jamais au chiffre
   d'affaires. La date est celle du jour, la caisse suit le moyen (D8 : la
   direction seule les change, comme pour les autres genres).

   CE QUE LES TROIS GENRES DE V5 NE PRENNENT PAS, et pourquoi (la critique, 4) :
   · « Elle l'a déjà envoyé » (MoMoPay Maison, Compte MTN perso) : MASQUÉ.
     C'est la règle, pas un repli : `reserve_la_reference_mtn` (0281) exige
     une pièce et un versement, et `references_de_la_note` ne lit que les
     versements des pièces. Une carte et un avoir n'ont pas de pièce ;
     l'échéance a la sienne, mais c'est la RPC qui la choisit, ou en crée une.
     Aucune référence « dans la note ».
   · Les moyens du serveur (Payer par MTN, KkiaPay au Trône, le QR, le lien
     Régler, FedaPay, Tap & Go) : ils règlent le reste d'une pièce d'un
     rendez-vous, et rien d'autre (lot serveur, écarté).
   · « KkiaPay, déjà reçu » et le TPE KkiaPay : MASQUÉS AUSSI (contre-relecture
     du 15 décembre 2026, constat 1). La référence KkiaPay se « prend » sur le
     versement d'une pièce (`refsDejaPrises`, `recusAProposer`) ; la RPC 0148,
     `encaisseLaCarte` et le dépôt du registre n'ont aucun champ de trace : le
     même paiement KkiaPay aurait pu régler une carte, puis un rituel. Aucune
     migration dans ce lot : un lot serveur enregistrera la référence sur un
     crédit. Les tuiles Mobile money et Carte n'ont alors plus rien à offrir :
     elles ne paraissent pas, et la raison se lit.
   · Le terminal de la banque : ses frais s'écrivent en ligne sur une pièce ;
     ces genres n'en ont pas.
   · La tuile Avoir : on ne verse pas un avoir avec un avoir, on ne paie ni
     une échéance ni une carte avec l'avoir du compte (le Trône ne sait pas
     consommer un avoir sans pièce à nommer).
   · Les parts (« En plusieurs fois ») et le paiement en partie : un seul
     moyen, un seul versement ; l'échéance se paie en partie en TAPANT un
     montant plus petit, la carte et l'avoir sont ce qu'on tape.
   · Le pourboire : il se partage sur une pièce, un rituel ; pas ici.
   · La devise étrangère : ni la RPC ni la carte ne la portent ; l'avoir, si
     (le registre des avoirs porte `fx` depuis le 22 août 2026).
   RESTENT : les espèces, le chèque, Autres (Wave, virement, Zelle, Interac,
   Revolut, PayPal, un autre moyen), la devise pour l'avoir.

   CE FICHIER DÉCIDE, SANS MAGASIN NI ÉCRAN : `scripts/verifie-ce-qu-elle-prend`
   l'éprouve. */
import type { TuileVue, OptionDuChoix } from '../../../../../shared/le-paiement-pur';
import { tuilesOffertes } from '../../../../../shared/le-paiement-pur';

export type GenreDeLaVente = 'panier' | 'reste-facture' | 'echeance' | 'carte' | 'verser-avoir';

/** Un crédit : une carte ou un avoir. Aucune pièce, aucun chiffre d'affaires. */
export const estUnCredit = (g: GenreDeLaVente): boolean => g === 'carte' || g === 'verser-avoir';
/** Les trois genres de V5 : l'écrivain d'aujourd'hui écrit, la vente ne crée aucune pièce. */
export const estUnGenreDeV5 = (g: GenreDeLaVente): boolean => g === 'echeance' || estUnCredit(g);

/** Comment la vente se nomme en tête d'écran, par genre. */
export const sousTitreDuGenre = (g: GenreDeLaVente): string => ({
  panier: 'Vente sans rendez-vous',
  'reste-facture': 'Le reste d’une facture',
  echeance: 'Une échéance de formule',
  carte: 'Une carte cadeau',
  'verser-avoir': 'Un avoir à verser',
}[g]);

/** Ce que dit le verrou du bloc « Ce qu'elle prend », par genre (V4 : « la facture »). */
export const verrouDitDuGenre = (g: GenreDeLaVente): string | undefined => ({
  panier: undefined,
  'reste-facture': 'la facture',
  echeance: 'la formule',
  carte: 'la carte',
  'verser-avoir': 'son avoir',
}[g]);

/* ── LES TUILES ─────────────────────────────────────────────────────────── */

export const RAISON_SANS_AVOIR: Record<Exclude<GenreDeLaVente, 'panier' | 'reste-facture'>, string> = {
  echeance: 'Une échéance de formule ne se règle pas par l’avoir du compte : le Trône n’a pas de pièce où le consommer.',
  carte: 'Une carte cadeau ne s’achète pas avec un avoir : elle en devient un.',
  'verser-avoir': 'On ne verse pas un avoir avec un avoir.',
};

/** LES TUILES OFFERTES PAR GENRE : celles de V1 (`tuilesOffertes`) ; pour une
    échéance, une carte ou un avoir à verser, sans Avoir, sans Mobile money ni
    Carte (plus rien à y offrir : MTN noté, KkiaPay et le terminal se notent
    sur une pièce). La devise cache Mobile money comme avant. */
export function tuilesDuGenre(g: GenreDeLaVente, o: { avoirXof: number; enDevise: boolean }): { id: TuileVue; nom: string; sous: string }[] {
  const toutes = tuilesOffertes({ avoirXof: estUnGenreDeV5(g) ? 0 : o.avoirXof, enDevise: o.enDevise });
  return estUnGenreDeV5(g) ? toutes.filter((t) => t.id !== 'mobile' && t.id !== 'carte') : toutes;
}

/** LA RAISON D'UNE TUILE QUI MANQUE, quand elle manque par la règle du genre. */
export function raisonDeLaTuileAbsente(g: GenreDeLaVente, t: TuileVue): string | undefined {
  if (!estUnGenreDeV5(g)) return undefined;
  if (t === 'avoir') return RAISON_SANS_AVOIR[g as keyof typeof RAISON_SANS_AVOIR];
  if (t === 'mobile' || t === 'carte') return RAISON_SANS_REFERENCE(g);
  return undefined;
}

/* ── LES OPTIONS DE LA LIGNE DU CHOIX ──────────────────────────────────── */

/** Ce qui se masque sous une tuile pour ces genres, avec sa raison. */
export type OptionMasquee = OptionDuChoix | 'lien-regler';

const PAS_DE_PIECE: Record<Exclude<GenreDeLaVente, 'panier' | 'reste-facture'>, string> = {
  echeance: 'une échéance de formule : c’est le serveur qui tient sa pièce',
  carte: 'une carte cadeau : elle n’a pas de pièce',
  'verser-avoir': 'un avoir à verser : il n’a pas de pièce',
};

/** Ce qui reste possible, dit par genre (contre-relecture du 15 décembre 2026, constat 8). */
const CE_QUI_RESTE: Record<Exclude<GenreDeLaVente, 'panier' | 'reste-facture'>, string> = {
  echeance: 'Encaissez l’échéance en espèces, par chèque ou par un autre moyen (Wave, virement…).',
  carte: 'Encaissez la carte en espèces, par chèque ou par un autre moyen (Wave, virement…).',
  'verser-avoir': 'Versez l’avoir en espèces, par chèque, en devise ou par un autre moyen (Wave, virement…).',
};
/** MTN NOTÉ ET KKIAPAY, LA MÊME RAISON : une référence se note sur une pièce
    (`reserve_la_reference_mtn`, `refsDejaPrises`) ; sans pièce, un même
    transfert pourrait régler une carte puis un rituel. Un lot serveur
    l'enregistrera sur un crédit. */
export const RAISON_SANS_REFERENCE = (g: GenreDeLaVente): string =>
  `Une référence MTN ou KkiaPay se note sur une pièce, et c’est là qu’elle est reconnue déjà prise ; ici c’est ${PAS_DE_PIECE[g as keyof typeof PAS_DE_PIECE] ?? 'sans pièce'}. ${CE_QUI_RESTE[g as keyof typeof CE_QUI_RESTE] ?? ''}`.trim();
export const RAISON_SANS_MTN_NOTE = RAISON_SANS_REFERENCE;
export const RAISON_SANS_KKIAPAY = RAISON_SANS_REFERENCE;
export const RAISON_SANS_SERVEUR = (g: GenreDeLaVente): string =>
  `Payer par MTN, KkiaPay et le lien Régler règlent la pièce d’un rendez-vous ; ici c’est ${PAS_DE_PIECE[g as keyof typeof PAS_DE_PIECE] ?? 'sans pièce'}.`;
export const RAISON_SANS_TERMINAL = (g: GenreDeLaVente): string =>
  `Les frais du terminal de la banque s’écrivent en ligne sur une pièce ; ici c’est ${PAS_DE_PIECE[g as keyof typeof PAS_DE_PIECE] ?? 'sans pièce'}.`;

/** LES OPTIONS MASQUÉES PAR GENRE. Vide pour le panier et le reste d'une
    facture (V1 à V4 décident). Pour les trois genres de V5 : les deux
    comptes MTN de « Elle l'a déjà envoyé », « KkiaPay, déjà reçu », le TPE
    KkiaPay, les moyens du serveur, FedaPay, Tap & Go, le terminal, le lien
    Régler. */
export function optionsMasqueesDuGenre(g: GenreDeLaVente): Map<OptionMasquee, string> {
  const m = new Map<OptionMasquee, string>();
  if (!estUnGenreDeV5(g)) return m;
  m.set('momopay', RAISON_SANS_MTN_NOTE(g));
  m.set('kkiapayRecu', RAISON_SANS_KKIAPAY(g));
  m.set('tpeKkiapay', RAISON_SANS_KKIAPAY(g));
  for (const r of ['mtn', 'kkiapay', 'qrKkiapay', 'fedapay', 'tapgo', 'lien-regler'] as const) m.set(r, RAISON_SANS_SERVEUR(g));
  m.set('terminal', RAISON_SANS_TERMINAL(g));
  return m;
}

/** Les moyens écrits que la Caisse connaît sous ces options (la famille du
    moyen, `familleDuMoyen`) : un moyen MTN noté, ou le terminal, choisi par
    habitude ou par une capture, se refuse pour ces genres avec sa raison. */
export function moyenRefuseParLeGenre(g: GenreDeLaVente, option: OptionDuChoix | null | undefined): string | undefined {
  if (!option) return undefined;
  return optionsMasqueesDuGenre(g).get(option);
}

/** LA LIGNE DU CHOIX, FILTRÉE : les options masquées disparaissent (jamais
    grisées : M02 grise ce que la cliente ne peut pas, on cache ce que la
    vente ne sait pas écrire), et la raison se dit UNE fois en tête, pour
    Mobile money, quand « Elle l'a déjà envoyé » manque. */
export function ligneDuChoixDuGenre<O extends { id: string }>(
  g: GenreDeLaVente, voie: 'mobile' | 'carte', ligne: { pourquoi?: string; options: O[] } | null,
): { pourquoi?: string; options: O[] } | null {
  if (!ligne || !estUnGenreDeV5(g)) return ligne;
  const masquees = optionsMasqueesDuGenre(g);
  const options = ligne.options.filter((o) => !masquees.has(o.id as OptionMasquee));
  const pourquoi = voie === 'mobile' && ligne.options.some((o) => o.id === 'momopay') ? RAISON_SANS_MTN_NOTE(g) : ligne.pourquoi;
  return { ...(pourquoi ? { pourquoi } : {}), options };
}

/* ── CE QUE LA VENTE OFFRE OU NON, PAR GENRE ───────────────────────────── */

/** Les parts (« En plusieurs fois ») : un seul moyen pour ces genres. */
export const partsOffertes = (g: GenreDeLaVente): boolean => !estUnGenreDeV5(g);
/** Le paiement en partie (le reste attend sur la pièce) : pas sans pièce. */
export const partielOffert = (g: GenreDeLaVente): boolean => !estUnGenreDeV5(g);
/** Le pourboire se partage sur un rituel ou une pièce : pas ici. */
export const pourboireOffert = (g: GenreDeLaVente): boolean => !estUnGenreDeV5(g);
/** La devise étrangère : le registre des avoirs la porte (`fx`), ni la RPC ni la carte. */
export const deviseOfferte = (g: GenreDeLaVente): boolean => g !== 'echeance' && g !== 'carte';
/** Le montant se tape : l'échéance (ce qu'on lui réclame, modifiable comme au
    comptoir d'Abonnements), la carte à régler sans montant écrit (un geste),
    la carte neuve, l'avoir (toujours). */
export function montantModifiable(g: GenreDeLaVente, o: { carteAvecMontant?: boolean } = {}): boolean {
  if (g === 'echeance' || g === 'verser-avoir') return true;
  if (g === 'carte') return !o.carteAvecMontant;
  return false;
}

/* ── LE MONTANT PROPOSÉ ────────────────────────────────────────────────── */

/** Ce que le relevé du juge unique dit de l'argent (`ArgentDuContrat`), lu tel quel. */
export type ArgentLu = {
  aRegleAujourdhuiXof: number;
  prochaine?: { montantXof: number; dueIso: string };
  pourOuvrir?: { montantXof: number };
  luneARegler?: { montantXof: number };
  resteXof: number;
  echeances: { numero: number; statut: string; resteXof: number; amountXof: number; dueIso: string }[];
};

/** LE MONTANT PROPOSÉ POUR UNE ÉCHÉANCE : la règle d'`openPay` (Abonnements,
    20 octobre 2026) : l'échu au jour, sinon la prochaine échéance, sinon ce
    qui ouvre une retenue ou rouvre une lune, sinon son prix. */
export function montantProposeDeLEcheance(argent: ArgentLu | undefined, prixVenduXof: number, mode: 'pack' | 'cycle' = 'cycle'): number {
  if (!argent) return Math.max(0, Math.round(prixVenduXof));
  const v = argent.aRegleAujourdhuiXof || argent.prochaine?.montantXof || argent.pourOuvrir?.montantXof || argent.luneARegler?.montantXof || prixVenduXof;
  const n = Math.max(0, Math.round(v));
  /* UN PAQUET SOLDÉ NE RÉCLAME RIEN (contre-relecture du 15 décembre 2026,
     constat 4) : son prix entier se proposait, et l'équipe pouvait l'encaisser
     une seconde fois. Un paquet ne propose jamais plus que ce qu'il doit. */
  return mode === 'pack' ? Math.min(n, resteDuPaquetXof(argent)) : n;
}

/** CE QU'UN PAQUET DOIT ENCORE (constat 4) : son reste (échu ou non, le
    prorata d'une résiliation, l'« à convenir » d'un paquet sans échéancier),
    ou ce qui ouvre une retenue. Zéro : le paquet est soldé. */
export function resteDuPaquetXof(argent: Pick<ArgentLu, 'resteXof' | 'pourOuvrir'> | undefined): number {
  if (!argent) return 0;
  return Math.max(0, Math.round(argent.resteXof), Math.round(argent.pourOuvrir?.montantXof ?? 0));
}

/** Ce que l'écran dit d'un paquet soldé : rien à encaisser. */
export const PAQUET_SOLDE = 'Ce paquet est soldé : il n’y a rien à encaisser sur cette formule.';

/** L'ÉCHÉANCE QUI SE PAIE, pour la dire : « 2 sur 6 », et la suivante. */
export function echeanceDite(argent: ArgentLu | undefined): { numero: number; total: number; suivante?: string } | null {
  if (!argent || !argent.echeances.length) return null;
  const vivantes = argent.echeances.filter((e) => e.statut !== 'annulee');
  const due = vivantes.find((e) => (e.statut === 'en-retard' || e.statut === 'a-regler-aujourdhui') && e.resteXof > 0)
    ?? vivantes.find((e) => e.statut !== 'reglee' && e.resteXof > 0);
  if (!due) return null;
  const apres = vivantes.find((e) => e.numero > due.numero && e.statut !== 'reglee');
  return { numero: due.numero, total: vivantes.length, ...(apres ? { suivante: apres.dueIso } : {}) };
}

/** LE PLAFOND DE L'ÉCHÉANCE (plan V5, risque 1). La RPC accepte tout jusqu'à
    5 000 000 F, et une Chaque Lune avance d'autant de lunes que le montant
    en couvre (`floor((montant + 1) / prix)`) ; un paquet coule sur l'échéance
    suivante. La vente plafonne donc au montant proposé, SAUF la direction, et
    dit ce qui se passe au-delà. Un montant plus petit est permis (un
    versement en partie, comme au comptoir d'Abonnements). */
export const PLAFOND_DE_LA_RPC_XOF = 5_000_000;
export function plafondDeLEcheance(o: { proposeXof: number; estDirection: boolean; mode: 'pack' | 'cycle'; resteXof?: number }): { maxXof: number; auDela: string } {
  const propose = Math.max(0, Math.round(o.proposeXof));
  /* UN PAQUET NE REÇOIT JAMAIS PLUS QUE SON RESTE (constat 4), direction
     comprise : au-delà, rien ne « coule », l'argent serait en trop. Une Chaque
     Lune, elle, peut recevoir des lunes d'avance (la direction seule). */
  const reste = o.resteXof === undefined ? undefined : Math.max(0, Math.round(o.resteXof));
  if (o.mode === 'pack') {
    const max = Math.min(o.estDirection ? PLAFOND_DE_LA_RPC_XOF : propose, reste ?? PLAFOND_DE_LA_RPC_XOF);
    if (reste === 0) return { maxXof: 0, auDela: PAQUET_SOLDE };
    const auDela = reste === undefined ? 'Au-delà de l’échéance, le versement coule sur l’échéance suivante.' : 'Au-delà de l’échéance, le versement coule sur l’échéance suivante, jamais au-delà de ce que le paquet doit encore.';
    return { maxXof: max, auDela: o.estDirection ? auDela : `${auDela} Seule la direction verse plus que l’échéance.` };
  }
  const auDela = 'Au-delà de l’échéance, le serveur avance la lune : chaque lune entière de plus est réglée d’avance.';
  if (o.estDirection) return { maxXof: PLAFOND_DE_LA_RPC_XOF, auDela };
  return { maxXof: propose, auDela: `${auDela} Seule la direction verse plus que l’échéance.` };
}

/** LE MONTANT TAPÉ, LU (contre-relecture du 15 décembre 2026, constat 7) :
    des chiffres seulement (les espaces tolérés) ; « 1e5 », « 25.000 » ou un
    signe ne valent rien (`invalide`) plutôt qu'un chiffre surprise ; au-dessus
    du plafond, ramené et DIT (`ramene`). */
export function lisLeMontantTape(saisie: string | number, maxXof: number): { xof: number; ramene: boolean; invalide: boolean } {
  const s = String(saisie ?? '').replace(/[\s  ]/g, '');
  if (s === '') return { xof: 0, ramene: false, invalide: false };
  if (!/^\d+$/.test(s)) return { xof: 0, ramene: false, invalide: true };
  const max = Math.max(0, Math.round(maxXof));
  const n = Math.round(Number(s));
  return n > max ? { xof: max, ramene: true, invalide: false } : { xof: n, ramene: false, invalide: false };
}
/** Le montant tapé, ramené dans les bornes : jamais au-dessus du plafond, jamais négatif, en francs ronds. */
export function montantDansLesBornes(saisie: string | number, maxXof: number): number {
  return lisLeMontantTape(saisie, maxXof).xof;
}
/** Ce que la main peut laisser dans le champ : des chiffres, rien d'autre. */
export const chiffresSeuls = (s: string): string => String(s ?? '').replace(/\D/g, '');

/** LE MONTANT PROPOSÉ POUR UNE CAGNOTTE : ce qui reste, ou une part (la règle de Comptes). */
export function montantProposeDeLaCagnotte(c: { verseXof: number; parts: number }, resteXof: number): number {
  return Math.max(0, Math.min(Math.round(resteXof), Math.ceil(c.verseXof / Math.max(1, c.parts))));
}

/* ── LA LIGNE DU TICKET ET LA PHRASE « ENCAISSÉ » ──────────────────────── */

export type Fmt = (xof: number) => string;

/** UNE LIGNE, VERROUILLÉE, par genre (écran E). */
export function ligneDuTicketDuGenre(
  g: GenreDeLaVente,
  o: { nomDeLaFormule?: string; echeance?: { numero: number; total: number } | null; pour?: string; neuve?: boolean },
): string {
  if (g === 'echeance') return `Échéance de la formule ${o.nomDeLaFormule ?? ''}`.trim() + (o.echeance ? ` · ${o.echeance.numero} sur ${o.echeance.total}` : '');
  if (g === 'carte') return `Carte cadeau${o.pour ? ` · pour ${o.pour}` : ''}${o.neuve ? ' · neuve' : ''}`;
  if (g === 'verser-avoir') return 'Avoir à verser';
  return '';
}

/** Ce que l'écran dit sous la ligne : où va l'argent, et ce qui ne se touche pas ici. */
export function sousLaLigneDuGenre(g: GenreDeLaVente, o: { suivante?: string; soldeAvantXof?: number; montantXof?: number; cagnotte?: boolean; compte?: string }, fmt: Fmt, jour: (iso: string) => string): string {
  if (g === 'echeance') return `Le versement se pose sur l’échéance du jour, par le serveur : le contrat et sa pièce, sous le même identifiant.${o.suivante ? ` La suivante, le ${jour(o.suivante)}.` : ''}`;
  if (g === 'carte') return 'Le code de la carte naît quand l’argent est encaissé. L’argent entre dans la caisse du moyen, comme un avoir que porte la carte : aucune pièce.';
  if (g === 'verser-avoir') {
    const avant = Math.round(o.soldeAvantXof ?? 0);
    const apres = avant + Math.round(o.montantXof ?? 0);
    /* LE COMPTE CRÉDITÉ SE LIT (constat 9) : le compte famille, nommé, ou son compte à elle. */
    const compte = o.compte ? `Le compte crédité : ${o.compte} (compte famille). ` : 'Le compte crédité : le sien. ';
    return `${o.cagnotte ? 'Un versement sur sa Cagnotte du Foyer. ' : ''}${compte}Son avoir passera de ${fmt(avant)} à ${fmt(apres)}. L’argent entre dans la caisse du moyen : aucune pièce.`;
  }
  return '';
}

export type IssueDite = { enAttente?: boolean; deja?: boolean };

/** « ENCAISSÉ » PAR GENRE : la phrase du détail. L'échéance dit `enAttente`
    (hors ligne, la file `trone::versements-en-attente`) et `deja` (rejoué :
    rien n'est écrit deux fois). */
export function phraseEncaissee(
  g: GenreDeLaVente,
  o: { montantXof: number; moyen: string; caisse?: string; cliente?: string; nomDeLaFormule?: string; reference?: string; issue?: IssueDite; code?: string; pour?: string; soldeApresXof?: number; cagnotteComplete?: boolean; ajoutPose?: boolean },
  fmt: Fmt,
): string {
  const tete = [o.cliente ?? 'Cliente de passage', o.moyen, o.caisse ? `caisse ${o.caisse}` : ''].filter(Boolean);
  if (g === 'echeance') {
    const ou = `sur la formule${o.nomDeLaFormule ? ` ${o.nomDeLaFormule}` : ''}${o.reference ? ` (${o.reference})` : ''}`;
    if (o.issue?.enAttente) return [...tete, `${fmt(o.montantXof)} gardés sur cet appareil : ils s’inscrivent ${ou} au retour du réseau, une seule fois`].join(' · ');
    if (o.issue?.deja) return [...tete, `ce versement était déjà inscrit ${ou} : rien n’a été écrit deux fois`].join(' · ');
    return [...tete, `inscrits au contrat et sur sa pièce, ${ou}`].join(' · ');
  }
  if (g === 'carte') return [...tete, `carte cadeau${o.pour ? ` pour ${o.pour}` : ''} réglée`, o.code ? `son code : ${o.code}` : '', 'aucune pièce : un avoir que porte la carte'].filter(Boolean).join(' · ');
  if (g === 'verser-avoir') {
    return [...tete, `${fmt(o.montantXof)} versés sur son avoir`, o.soldeApresXof !== undefined ? `solde ${fmt(o.soldeApresXof)}` : '',
      o.cagnotteComplete ? (o.ajoutPose ? 'la Cagnotte est versée, l’ajout de la Maison est posé' : 'la Cagnotte est versée') : '', 'aucune pièce'].filter(Boolean).join(' · ');
  }
  return tete.join(' · ');
}

/* ── CE QUE LA GARDE L15 SAIT RELIRE, PAR GENRE ────────────────────────── */

/** L'échéance : la pièce du contrat se relit au serveur (`relisLaPieceSeule`),
    comme le reste d'une facture ; un versement arrivé pendant la vente ferme
    le bouton. La carte et l'avoir : AUCUNE relecture n'existe au serveur pour
    le registre des cartes ni pour les avoirs ; l'écriture est idempotente
    (`idDuCredit`, l'identifiant stable du dépôt), et on le dit. */
export function relectureDuGenre(g: GenreDeLaVente): { relit: boolean; dit: string } {
  if (g === 'echeance') return { relit: true, dit: 'Le contrat et sa pièce se relisent au serveur juste avant d’écrire.' };
  if (g === 'carte') return { relit: false, dit: 'Le registre des cartes ne se relit pas au serveur : l’écriture est idempotente par le crédit de la carte.' };
  if (g === 'verser-avoir') return { relit: false, dit: 'Le registre des avoirs ne se relit pas au serveur : le dépôt porte un identifiant stable, réservé à l’ouverture.' };
  return { relit: true, dit: 'La vente relit son rendez-vous et ses pièces.' };
}

/* ── LA CONTRE-RELECTURE DU 15 DÉCEMBRE 2026 ─────────────────────────────── */

/** CE QUE LA FORMULE A REÇU PENDANT LA VENTE (constat 6). La garde ne relisait
    que la pièce connue à l'ouverture ; un versement posé par un autre poste
    sur le CONTRAT, ou sur une pièce NEUVE que le serveur venait de créer,
    passait. On compare les identifiants de versement du contrat et de la
    pièce courante à ceux connus à l'ouverture ; le versement de CETTE vente
    (`idDuGeste`) ne compte jamais (un rejeu après une coupure l'y retrouve). */
export function versementsArrivesSurLaFormule(o: {
  connus: ReadonlySet<string>;
  idDuGeste: string;
  contrat: readonly { id: string; amountXof: number }[];
  piece: readonly { id: string; amountXof: number }[];
}): { ids: string[]; montantXof: number } {
  const vus = new Map<string, number>();
  for (const v of [...o.contrat, ...o.piece]) {
    if (!v.id || v.id === o.idDuGeste || o.connus.has(v.id)) continue;
    if (!vus.has(v.id)) vus.set(v.id, Math.max(0, Math.round(v.amountXof)));
  }
  return { ids: [...vus.keys()], montantXof: [...vus.values()].reduce((n, x) => n + x, 0) };
}

/** LE REÇU DE L'ÉCHÉANCE SE CALCULE SUR CE QU'ON SAIT (constat 3) : la pièce
    du poste n'a pas encore reçu le versement que le serveur vient d'écrire.
    « Déjà reçu » = ce que la pièce portait AVANT ce versement (sans
    `idDuGeste`, s'il y était déjà par la synchronisation) ; soldée si ce déjà
    reçu plus ce versement couvre le total. */
export function recuDeLEcheance(o: { payments: readonly { id: string; amountXof: number }[]; idDuGeste: string; montantXof: number; totalXof: number }): { dejaAvantXof: number; soldee: boolean } {
  const dejaAvantXof = o.payments.filter((p) => p.id !== o.idDuGeste).reduce((n, p) => n + Math.max(0, Math.round(p.amountXof)), 0);
  return { dejaAvantXof, soldee: dejaAvantXof + Math.max(0, Math.round(o.montantXof)) >= Math.round(o.totalXof) - 0.5 };
}

/** APRÈS UN REFUS DU SERVEUR, L'IDENTIFIANT RESTE (constat 2). Un « 5xx après
    commit » ou un délai que `estHorsLigne` ne reconnaît pas peut avoir écrit
    le versement : rouvrir la vente tirerait un `pay-…` neuf, et le second
    essai verserait deux fois. Le geste offert est « Réessayer », sous le MÊME
    identifiant (la RPC est idempotente) ; « Rouvrir la vente » ne vaut que
    pour un versement arrivé d'ailleurs, où l'écran doit être relu. */
export function gesteApresLeRefus(o: { refusDuServeur: boolean }): 'reessayer' | 'rouvrir' {
  return o.refusDuServeur ? 'reessayer' : 'rouvrir';
}
/** Ce que dit l'écran sous « Réessayer » (constat 2). */
export const REESSAYER_DIT = 'Le serveur a peut-être déjà écrit ce versement : « Réessayer » rouvre le bouton, et l’encaissement repart sous le même identifiant ; le serveur ne l’écrit jamais deux fois. Le montant et le moyen restent ceux du premier essai.';
/** Après un refus du serveur, le second essai porte le MÊME montant et le
    MÊME moyen que le premier (sinon un « déjà versé » du serveur dirait vrai
    sur un autre argent que celui de l'écran). Rend la raison, ou rien. */
export function essaiQuiDiffere(premier: { montantXof: number; moyen: string } | null, o: { montantXof: number; moyen: string }): string | undefined {
  if (!premier) return undefined;
  if (Math.round(premier.montantXof) !== Math.round(o.montantXof)) return 'Le premier essai portait un autre montant : le serveur l’a peut-être déjà écrit. Réessayez avec le même montant, ou quittez la vente.';
  if (premier.moyen !== o.moyen) return `Le premier essai était en « ${premier.moyen} » : le serveur l’a peut-être déjà écrit. Réessayez avec le même moyen, ou quittez la vente.`;
  return undefined;
}

/** LE FOYER VISÉ PAR COMPTES (constat 9) : un avoir versé depuis un foyer va
    sur CE compte famille. Le porteur que la vente lit (`holderOf` de la
    cliente) doit être ce foyer ; sinon (le foyer pas sur ce poste, la
    cliente changée de foyer), rien ne s'écrit. Rend la raison, ou rien. */
export function foyerRefuse(foyerId: string | undefined, porteur: { type: 'client' | 'family'; id: string } | null): string | undefined {
  if (!foyerId) return undefined;
  if (porteur?.type === 'family' && porteur.id === foyerId) return undefined;
  return 'L’avoir irait sur un autre compte que le foyer choisi dans Comptes : rien n’a été écrit. Versez depuis Comptes, sur le bon foyer.';
}

/** LE REÇU ET LA PIÈCE NE SE PROPOSENT QUE POUR CE QUI A UNE PIÈCE (constat 5) :
    une carte cadeau ou un avoir à verser n'en ont pas ; « Voir la pièce » ne
    s'offre qu'avec l'identifiant d'une pièce. */
export const recuOffert = (g: GenreDeLaVente): boolean => !estUnCredit(g);
export const pieceAMontrer = (invoiceId: string | undefined | null): boolean => !!String(invoiceId ?? '').trim();
