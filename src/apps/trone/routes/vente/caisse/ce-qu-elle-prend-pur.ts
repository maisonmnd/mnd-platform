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
   · Le terminal de la banque : ses frais s'écrivent en ligne sur une pièce ;
     ces genres n'en ont pas. Le TPE KkiaPay reste (KkiaPay ajoute ses frais
     lui-même, la Maison reçoit le net).
   · La tuile Avoir : on ne verse pas un avoir avec un avoir, on ne paie ni
     une échéance ni une carte avec l'avoir du compte (le Trône ne sait pas
     consommer un avoir sans pièce à nommer).
   · Les parts (« En plusieurs fois ») et le paiement en partie : un seul
     moyen, un seul versement ; l'échéance se paie en partie en TAPANT un
     montant plus petit, la carte et l'avoir sont ce qu'on tape.
   · Le pourboire : il se partage sur une pièce, un rituel ; pas ici.
   · La devise étrangère : ni la RPC ni la carte ne la portent ; l'avoir, si
     (le registre des avoirs porte `fx` depuis le 22 août 2026).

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

/** LES TUILES OFFERTES PAR GENRE : celles de V1 (`tuilesOffertes`), sans la
    tuile Avoir pour une échéance, une carte ou un avoir à verser. La devise
    cache Mobile money comme avant. */
export function tuilesDuGenre(g: GenreDeLaVente, o: { avoirXof: number; enDevise: boolean }): { id: TuileVue; nom: string; sous: string }[] {
  const toutes = tuilesOffertes({ avoirXof: estUnGenreDeV5(g) ? 0 : o.avoirXof, enDevise: o.enDevise });
  return toutes;
}

/** LA RAISON D'UNE TUILE QUI MANQUE, quand elle manque par la règle du genre. */
export function raisonDeLaTuileAbsente(g: GenreDeLaVente, t: TuileVue): string | undefined {
  if (t === 'avoir' && estUnGenreDeV5(g)) return RAISON_SANS_AVOIR[g as keyof typeof RAISON_SANS_AVOIR];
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

export const RAISON_SANS_MTN_NOTE = (g: GenreDeLaVente): string =>
  `« Elle l’a déjà envoyé » se note sur une pièce (la référence MTN s’y réserve) ; ici c’est ${PAS_DE_PIECE[g as keyof typeof PAS_DE_PIECE] ?? 'sans pièce'}. Encaissez-la depuis son rendez-vous, ou prenez « KkiaPay, déjà reçu », les espèces, la carte ou le chèque.`;
export const RAISON_SANS_SERVEUR = (g: GenreDeLaVente): string =>
  `Payer par MTN, KkiaPay et le lien Régler règlent la pièce d’un rendez-vous ; ici c’est ${PAS_DE_PIECE[g as keyof typeof PAS_DE_PIECE] ?? 'sans pièce'}.`;
export const RAISON_SANS_TERMINAL = (g: GenreDeLaVente): string =>
  `Les frais du terminal de la banque s’écrivent en ligne sur une pièce ; ici c’est ${PAS_DE_PIECE[g as keyof typeof PAS_DE_PIECE] ?? 'sans pièce'}. Le TPE KkiaPay reste possible.`;

/** LES OPTIONS MASQUÉES PAR GENRE. Vide pour le panier et le reste d'une
    facture (V1 à V4 décident). Pour les trois genres de V5 : les deux
    comptes MTN de « Elle l'a déjà envoyé », les moyens du serveur, FedaPay,
    Tap & Go, le terminal, le lien Régler. */
export function optionsMasqueesDuGenre(g: GenreDeLaVente): Map<OptionMasquee, string> {
  const m = new Map<OptionMasquee, string>();
  if (!estUnGenreDeV5(g)) return m;
  m.set('momopay', RAISON_SANS_MTN_NOTE(g));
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
export function montantProposeDeLEcheance(argent: ArgentLu | undefined, prixVenduXof: number): number {
  if (!argent) return Math.max(0, Math.round(prixVenduXof));
  const v = argent.aRegleAujourdhuiXof || argent.prochaine?.montantXof || argent.pourOuvrir?.montantXof || argent.luneARegler?.montantXof || prixVenduXof;
  return Math.max(0, Math.round(v));
}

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
  const auDela = o.mode === 'cycle'
    ? 'Au-delà de l’échéance, le serveur avance la lune : chaque lune entière de plus est réglée d’avance.'
    : 'Au-delà de l’échéance, le versement coule sur l’échéance suivante.';
  if (o.estDirection) return { maxXof: PLAFOND_DE_LA_RPC_XOF, auDela };
  return { maxXof: propose, auDela: `${auDela} Seule la direction verse plus que l’échéance.` };
}

/** Le montant tapé, ramené dans les bornes : jamais au-dessus du plafond, jamais négatif, en francs ronds. */
export function montantDansLesBornes(saisie: string | number, maxXof: number): number {
  const n = Math.max(0, Math.round(Number(String(saisie).replace(/[^\d.-]/g, '')) || 0));
  return Math.min(n, Math.max(0, Math.round(maxXof)));
}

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
export function sousLaLigneDuGenre(g: GenreDeLaVente, o: { suivante?: string; soldeAvantXof?: number; montantXof?: number; cagnotte?: boolean }, fmt: Fmt, jour: (iso: string) => string): string {
  if (g === 'echeance') return `Le versement se pose sur l’échéance du jour, par le serveur : le contrat et sa pièce, sous le même identifiant.${o.suivante ? ` La suivante, le ${jour(o.suivante)}.` : ''}`;
  if (g === 'carte') return 'Le code de la carte naît quand l’argent est encaissé. L’argent entre dans la caisse du moyen, comme un avoir que porte la carte : aucune pièce.';
  if (g === 'verser-avoir') {
    const avant = Math.round(o.soldeAvantXof ?? 0);
    const apres = avant + Math.round(o.montantXof ?? 0);
    return `${o.cagnotte ? 'Un versement sur sa Cagnotte du Foyer. ' : ''}Son avoir passera de ${fmt(avant)} à ${fmt(apres)}. L’argent entre dans la caisse du moyen : aucune pièce.`;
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
  if (g === 'echeance') return { relit: true, dit: 'La pièce de la formule se relit au serveur juste avant d’écrire.' };
  if (g === 'carte') return { relit: false, dit: 'Le registre des cartes ne se relit pas au serveur : l’écriture est idempotente par le crédit de la carte.' };
  if (g === 'verser-avoir') return { relit: false, dit: 'Le registre des avoirs ne se relit pas au serveur : le dépôt porte un identifiant stable, réservé à l’ouverture.' };
  return { relit: true, dit: 'La vente relit son rendez-vous et ses pièces.' };
}
