/* ══ « À TRAITER » DU TABLEAU DE BORD, LA RÈGLE · 1er décembre 2026 ═════════
   Sortie du composant (pilotage/Dashboard.tsx, « À traiter », 5 novembre
   2026) pour que le Tableau de bord et Aujourd'hui (« La prochaine action »,
   lot 1) lisent la même : une ligne par sujet, un grand chiffre, trois à six
   mots, un geste. Rouge : une anomalie. Une ligne ne paraît que si elle compte
   quelque chose, sauf l'anomalie à zéro (aucune dépense depuis le 1er). Les
   anomalies d'abord, l'alarme WhatsApp en tête.

   Le fichier ne dit ni où mène le geste ni comment on l'ouvre : l'écran lit la
   clé (`k`) et y attache son geste. Les nombres arrivent jugés par les juges
   de chaque écran (aucune lecture de plus). Pur : `scripts/verifie-aujourdhui.mjs`. */

export type CeQueLeTableauCompte = {
  whatsapp: { n: number; pressants: number };
  piecesEffacees: number;
  ecartsDeCaisse: number;
  tiroirsOublies: number;
  /** Les comptes des dépenses de la clôture du jour (`journee.cloture.depenses.comptes`), s'il y en a. */
  depenses?: { aValiderDuJour: number; ecarts: number; sansDepense: number; aCompleter: number } | null;
  zeroDepenseDuMois: boolean;
  santeOuverte: number;
  entreDeuxEnRetard: number;
  rappelsALaMain: number;
  livraisonsEnRetard: number;
  prets: { n: number; enRetard: number };
  jalons: { n: number; enRetard: number };
  aClore: number;
  aRevoir: number;
  gestesDeGrenat: number;
  /** Toutes les dépenses à valider (Finances › Dépenses), celles du jour comprises. */
  depensesAValider: number;
  factures: number;
  rituels: number;
  aRecevoir: number;
  demandes: number;
  appels: { n: number; enRetard: number };
  envoisAValider: number;
  compositions: number;
  anniversaires: number;
  enfants: number;
  reprisesARelancer: number;
  engagements: { enCours: number; sansDecharge: number; restesDits: string };
  cadence: number;
};

export type TacheDuTableau = { k: string; n: number; dit: string; geste: string; ko?: boolean };

/** Une ligne s'accorde à son chiffre : « 1 geste », « 2 gestes ». */
const accorde = (n: number, un: string, plusieurs: string): string => (n > 1 ? plusieurs : un);

export function tachesDuTableau(c: CeQueLeTableauCompte): TacheDuTableau[] {
  const dep = c.depenses ?? null;
  const preparees = c.depensesAValider - (dep?.aValiderDuJour ?? 0);
  const toutes: TacheDuTableau[] = [
    ...(c.whatsapp.n > 0 ? [{
      k: 'whatsapp', n: c.whatsapp.n, ko: true,
      dit: `${c.whatsapp.n > 1 ? 'messages WhatsApp sans réponse' : 'message WhatsApp sans réponse'}${c.whatsapp.pressants ? ` · ${c.whatsapp.pressants} sous 2 h` : ''}`,
      geste: 'Répondre',
    }] : []),
    ...(c.piecesEffacees > 0 ? [{ k: 'effacees', n: c.piecesEffacees, ko: true, dit: c.piecesEffacees > 1 ? 'pièces payées effacées' : 'pièce payée effacée', geste: 'Trancher' }] : []),
    ...(c.ecartsDeCaisse > 0 ? [{ k: 'ecarts', n: c.ecartsDeCaisse, ko: true, dit: c.ecartsDeCaisse > 1 ? 'écarts de caisse à trancher' : 'écart de caisse à trancher', geste: 'Trancher' }] : []),
    ...(c.tiroirsOublies > 0 ? [{ k: 'tiroirs', n: c.tiroirsOublies, ko: true, dit: c.tiroirsOublies > 1 ? 'tiroirs non comptés hier' : 'tiroir non compté hier', geste: 'Compter' }] : []),
    ...(dep && dep.aValiderDuJour > 0 ? [{ k: 'dep-jour', n: dep.aValiderDuJour, ko: true, dit: dep.aValiderDuJour > 1 ? 'dépenses du jour à valider' : 'dépense du jour à valider', geste: 'Valider' }] : []),
    ...(dep && dep.ecarts > 0 ? [{ k: 'dep-ecarts', n: dep.ecarts, ko: true, dit: dep.ecarts > 1 ? 'écarts de tiroir sans dépense' : 'écart de tiroir sans dépense', geste: 'Voir' }] : []),
    ...(c.zeroDepenseDuMois
      ? [{ k: 'dep-mois', n: 0, ko: true, dit: 'dépense depuis le 1er', geste: 'Saisir' }]
      : dep && dep.sansDepense > 0 ? [{ k: 'dep-sans', n: 0, ko: true, dit: 'dépense saisie aujourd’hui', geste: 'Saisir' }] : []),
    ...(c.santeOuverte > 0 || c.entreDeuxEnRetard > 0 ? [{
      k: 'entre-deux', n: c.santeOuverte || c.entreDeuxEnRetard, ko: c.santeOuverte > 0,
      dit: c.santeOuverte > 0 ? accorde(c.santeOuverte, 'souci santé à rappeler', 'soucis santé à rappeler') : accorde(c.entreDeuxEnRetard, 'souci entre deux séances en retard', 'soucis entre deux séances en retard'),
      geste: 'Voir',
    }] : []),
    ...(c.rappelsALaMain > 0 ? [{ k: 'rappels', n: c.rappelsALaMain, ko: true, dit: accorde(c.rappelsALaMain, 'rappel de demain à la main', 'rappels de demain à la main'), geste: 'Rappeler' }] : []),
    ...(c.livraisonsEnRetard > 0 ? [{ k: 'livraisons', n: c.livraisonsEnRetard, ko: true, dit: accorde(c.livraisonsEnRetard, 'livraison en retard', 'livraisons en retard'), geste: 'Voir' }] : []),
    ...(c.prets.n > 0 ? [{
      k: 'prets', n: c.prets.n, ko: c.prets.enRetard > 0,
      dit: c.prets.enRetard > 0 ? `${accorde(c.prets.n, 'remboursement de prêt', 'remboursements de prêt')} · ${c.prets.enRetard} en retard` : accorde(c.prets.n, 'remboursement de prêt attendu', 'remboursements de prêt attendus'),
      geste: 'Voir',
    }] : []),
    ...(c.jalons.n > 0 ? [{
      k: 'jalons', n: c.jalons.n, ko: c.jalons.enRetard > 0,
      dit: c.jalons.enRetard > 0 ? `${accorde(c.jalons.n, 'versement d’épargne', 'versements d’épargne')} · ${c.jalons.enRetard} en retard` : accorde(c.jalons.n, 'versement d’épargne attendu', 'versements d’épargne attendus'),
      geste: 'Voir',
    }] : []),
    ...(c.aClore > 0 ? [{ k: 'a-clore', n: c.aClore, dit: 'rendez-vous du jour à clore', geste: 'Clore' }] : []),
    ...(c.aRevoir > 0 ? [{ k: 'a-revoir', n: c.aRevoir, dit: accorde(c.aRevoir, 'facture du jour à revoir', 'factures du jour à revoir'), geste: 'Revoir' }] : []),
    ...(c.gestesDeGrenat > 0 ? [{ k: 'gestes', n: c.gestesDeGrenat, dit: accorde(c.gestesDeGrenat, 'geste que Grenat fait seul', 'gestes que Grenat fait seul'), geste: 'Voir' }] : []),
    /* LES DÉPENSES PRÉPARÉES, À VALIDER (5 novembre 2026) : celles du jour,
       qui retiennent le comptage, ont leur ligne rouge. */
    ...(preparees > 0 ? [{ k: 'dep-preparees', n: preparees, dit: preparees > 1 ? 'dépenses préparées à valider' : 'dépense préparée à valider', geste: 'Valider' }] : []),
    ...(dep && dep.aCompleter > 0 ? [{ k: 'dep-completer', n: dep.aCompleter, dit: accorde(dep.aCompleter, 'dépense à compléter', 'dépenses à compléter'), geste: 'Compléter' }] : []),
    ...(c.factures > 0 ? [{ k: 'factures', n: c.factures, dit: c.factures > 1 ? 'factures impayées' : 'facture impayée', geste: 'Relancer' }] : []),
    ...(c.rituels > 0 ? [{ k: 'rituels', n: c.rituels, dit: c.rituels > 1 ? 'rituels honorés sans versement' : 'rituel honoré sans versement', geste: 'Encaisser' }] : []),
    ...(c.aRecevoir > 0 ? [{ k: 'attente', n: c.aRecevoir, dit: c.aRecevoir > 1 ? 'réservations à recevoir' : 'réservation à recevoir', geste: 'Recevoir' }] : []),
    ...(c.demandes > 0 ? [{ k: 'demandes', n: c.demandes, dit: c.demandes > 1 ? 'demandes du site' : 'demande du site', geste: 'Traiter' }] : []),
    ...(c.appels.n > 0 ? [{
      k: 'appels', n: c.appels.n, ko: c.appels.enRetard > 0,
      dit: `${c.appels.n > 1 ? 'appels à traiter' : 'appel à traiter'}${c.appels.enRetard ? ` · ${c.appels.enRetard} en retard` : ''}`,
      geste: 'Appeler',
    }] : []),
    ...(c.envoisAValider > 0 ? [{ k: 'envois-a-valider', n: c.envoisAValider, dit: accorde(c.envoisAValider, 'WhatsApp programmé attend une main', 'WhatsApp programmés attendent une main'), geste: 'Voir' }] : []),
    ...(c.compositions > 0 ? [{ k: 'compositions', n: c.compositions, dit: accorde(c.compositions, 'rituel sur-mesure à sceller', 'rituels sur-mesure à sceller'), geste: 'Sceller' }] : []),
    ...(c.anniversaires > 0 ? [{
      k: 'anniversaires', n: c.anniversaires, dit: c.anniversaires > 1 ? 'anniversaires sous 2 jours' : 'anniversaire sous 2 jours',
      geste: c.anniversaires > 1 ? 'Les cartes' : 'Sa carte',
    }] : []),
    ...(c.enfants > 0 ? [{ k: 'enfants', n: c.enfants, dit: accorde(c.enfants, 'enfant rattaché depuis Ma Couronne', 'enfants rattachés depuis Ma Couronne'), geste: 'Voir' }] : []),
    /* LE MÊME JUGE QU'À FAIRE (`relancesAReprendre`). */
    ...(c.reprisesARelancer > 0 ? [{ k: 'relances-j3', n: c.reprisesARelancer, dit: accorde(c.reprisesARelancer, 'retenue à relancer sous 3 jours', 'retenues à relancer sous 3 jours'), geste: 'Relancer' }] : []),
    ...(c.engagements.enCours > 0 || c.engagements.sansDecharge > 0 ? [{
      k: 'engagements', n: c.engagements.enCours || c.engagements.sansDecharge,
      dit: c.engagements.enCours > 0 ? `${accorde(c.engagements.enCours, 'engagement en cours', 'engagements en cours')} · ${c.engagements.restesDits}` : accorde(c.engagements.sansDecharge, 'versement sans décharge', 'versements sans décharge'),
      geste: 'Voir',
    }] : []),
    /* UN CARNET LIBRE PROPOSE : les couronnes qui ont passé leur cadence. */
    ...(c.cadence > 0 ? [{ k: 'cadence', n: c.cadence, dit: accorde(c.cadence, 'couronne au-delà de sa cadence', 'couronnes au-delà de leur cadence'), geste: 'Relancer' }] : []),
  ];
  return [...toutes.filter((t) => t.ko), ...toutes.filter((t) => !t.ko)];
}

/** LES SUJETS DE LA MAISON : ceux qu'Aujourd'hui ne dit pas déjà cliente par
    cliente (messages, restes, réservations, demandes, appels, envois, cadence).
    Aujourd'hui les montre à la direction, sous « La Maison ». */
export const SUJETS_DE_LA_MAISON: ReadonlySet<string> = new Set([
  'effacees', 'ecarts', 'tiroirs', 'dep-jour', 'dep-ecarts', 'dep-mois', 'dep-sans', 'entre-deux', 'rappels',
  'livraisons', 'prets', 'jalons', 'a-clore', 'a-revoir', 'gestes', 'dep-preparees', 'dep-completer',
  'compositions', 'anniversaires', 'enfants', 'relances-j3', 'engagements',
]);
