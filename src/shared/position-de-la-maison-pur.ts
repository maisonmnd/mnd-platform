/* ══ LA POSITION DE LA MAISON — 1er décembre 2026 ═════════════════════════
   Audit du Trône, point B8, « La trésorerie des 30 prochains jours », validé
   par Yéman. Sept écrans disaient combien la Maison a, sans jamais se
   rapprocher : le total des Caisses, la caisse du jour, le Coffre-fort, les
   deux comptes MTN, le Foyer, le total du soir des TPE, la Synthèse. Aucun ne
   disait où dort chaque franc, ni d'où vient le chiffre.

   ICI, UNE LIGNE PAR ENDROIT OÙ L'ARGENT DORT : chaque tiroir, le coffre, le
   compte MTN de collecte et le compte MTN de paie (leur solde LU chez MTN),
   KkiaPay (CALCULÉ : KkiaPay ne donne pas son solde à nos clés, 26 novembre
   2026), la banque. Chaque ligne dit son montant, l'heure de sa dernière
   lecture et l'ÉCRAN d'où elle vient (son chemin, pour y aller d'un geste).

   TROIS RÈGLES QUI NE SE DEVINENT PAS :

   ① UN FRANC NE SE COMPTE QU'UNE FOIS. Le tiroir « MTN Collection » est le
     livre du compte de collecte : quand le compte est lu chez MTN, c'est le
     solde LU qui compte (l'argent réel), et le tiroir se montre à côté, hors
     du total, rapproché plus bas (`rapprochement-mtn-pur`). Non lu, le livre
     compte à sa place, et la ligne le dit.

   ② LE TOTAL NE SE FAIT QU'EN FRANCS DE LA MAISON, et seulement avec ce que
     les Caisses comptent déjà dans leur trésorerie : un tiroir en devise, un
     tiroir hors bilan, une ancienne (son argent d'avant, en cours de mise en
     ordre), une caisse discrète fermée, le coffre verrouillé restent à part,
     NOMMÉS avec leur raison. Un total amputé en silence vaut pire qu'un total
     complet (Caisses, 22 août 2026).

   ③ L'ARGENT « À RAPPROCHER » N'EST PAS DE LA TRÉSORERIE. Un règlement reçu
     par MTN ou KkiaPay que rien ne porte encore (audit A6, « une seule
     porte »), des espèces qu'une employée doit remettre (TPE de poche) : il
     existe, mais personne ne peut encore compter dessus. Il se dit à part,
     jamais dans le total, tant qu'il n'est pas rangé.

   Le Foyer (Maison & Foyer) n'est pas l'argent de la Maison : il n'entre pas.

   Pur : aucun magasin, aucune base, aucune horloge lue en douce (l'instant
   est donné). `scripts/verifie-la-tresorerie-des-30-jours.mjs` le prouve ;
   l'écran est `routes/finances/Tresorerie.tsx`. */

import { CAISSE_MTN_COLLECTION } from './collecte-mtn-pur';
import { MOYEN_KKIAPAY, familleDuMoyen } from './caisses-des-caissiers-pur';

/* ── LES POCHES ───────────────────────────────────────────────────────────
   La courbe des 30 jours ne demande pas seulement « combien » mais « OÙ » :
   la paie part de MTN, le loyer sort des espèces. Quatre poches. */
export type Poche = 'mtn' | 'especes' | 'banque' | 'mobile';
export const POCHES: readonly Poche[] = ['mtn', 'especes', 'banque', 'mobile'];
/** Le nom court d'une poche, dans un tableau. */
export const POCHE_DITE: Record<Poche, string> = {
  mtn: 'MTN', especes: 'Espèces', banque: 'Banque', mobile: 'Autres comptes',
};
/** La poche dans une phrase : « il manque 20 000 F sur MTN ». */
export const SUR_LA_POCHE: Record<Poche, string> = {
  mtn: 'sur MTN', especes: 'en espèces', banque: 'à la banque', mobile: 'sur les autres comptes mobiles',
};

/* ── LES ÉCRANS D'OÙ VIENNENT LES CHIFFRES ───────────────────────────────
   Chaque ligne nomme son écran, et le chemin pour y aller. Les chemins sont
   ceux du registre des routes (`routes/index.tsx`) ; le banc vérifie qu'ils y
   sont. */
export type EcranSource = { ecran: string; chemin: string };
export const ECRANS = {
  caisses: { ecran: 'Finances › Les caisses', chemin: '/caisses' },
  coffre: { ecran: 'Finances › Coffre-fort', chemin: '/coffre' },
  mtn: { ecran: 'Finances › MTN MoMo', chemin: '/mtn' },
  tpe: { ecran: 'Vente & Caisse › TPE de poche', chemin: '/tpe-de-poche' },
  encaissements: { ecran: 'Vente & Caisse › Encaissements', chemin: '/encaissements' },
  calendrier: { ecran: 'Rendez-vous › Calendrier', chemin: '/calendrier' },
  abonnements: { ecran: 'Vente & Caisse › Abonnements', chemin: '/abonnements' },
  paiements: { ecran: 'Équipe › Les paiements', chemin: '/paiements' },
  depenses: { ecran: 'Finances › Dépenses', chemin: '/depenses' },
  prets: { ecran: 'Finances › Les prêts', chemin: '/prets' },
  engagements: { ecran: 'Finances › Les engagements', chemin: '/engagements' },
} as const satisfies Record<string, EcranSource>;

/** D'OÙ VIENT LE CHIFFRE : le livre du Trône, une lecture chez le prestataire,
    ou un calcul du Trône à la place d'une lecture impossible. */
export type NatureDuChiffre = 'livre' | 'lu' | 'calcule';
export const NATURE_DITE: Record<NatureDuChiffre, string> = {
  livre: 'livre du Trône', lu: 'lu chez le prestataire', calcule: 'calculé par le Trône',
};

const plat = (s: string): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** LE TIROIR « MTN Collection » : le livre du compte de collecte. */
export const estLeTiroirMtnCollection = (nom: string): boolean => nom === CAISSE_MTN_COLLECTION;
/** LE TIROIR KkiaPay : son solde est le livre du Trône, KkiaPay ne le donne pas. */
export const estLeTiroirKkiapay = (nom: string): boolean => plat(nom) === plat(MOYEN_KKIAPAY);

/** LA POCHE D'UN TIROIR. Le compte de collecte MTN est la poche MTN (il
    alimente le compte de paie, sur demande à MTN) ; MoMoPay, MoMo Privé,
    KkiaPay, FedaPay et « Autres » sont d'autres comptes mobiles (ils ne paient
    pas la paie d'eux-mêmes) ; la carte et le chèque attendent la banque ; un
    tiroir sans famille connue est un tiroir d'espèces. */
export function pocheDuTiroir(t: { nom: string; role?: string; sub?: string }): Poche {
  if (estLeTiroirMtnCollection(t.nom)) return 'mtn';
  if (t.role === 'banque') return 'banque';
  const f = familleDuMoyen(t.nom);
  if (f === 'especes') return 'especes';
  if (f === 'carte' || f === 'cheque') return 'banque';
  if (f === 'momo' || f === 'momoPrive' || f === 'kkiapay' || f === 'mndpay') return 'mobile';
  const texte = plat(`${t.nom} ${t.sub ?? ''}`);
  if (plat(t.nom) === 'autres' || /wave|moov|celti|mobile money/.test(texte)) return 'mobile';
  if (/banque|bank|biic|ecobank|virement|epargne/.test(texte)) return 'banque';
  return 'especes';
}

/* ── LES DATES, DITES ─────────────────────────────────────────────────── */
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 30 nov. », « 1er déc. » d'un jour ISO. */
export const jourCourtDit = (iso: string | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  const j = Number(m[3]);
  return `${j === 1 ? '1er' : j} ${MOIS[Number(m[2]) - 1] ?? ''}`;
};
/** « 10 h 42 » de Cotonou (UTC+1 toute l'année) d'un instant. */
export const heureDeCotonouDite = (ms: number): string => {
  const d = new Date(ms + 60 * 60 * 1000);
  return `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`;
};
/** Le jour de Cotonou d'un instant. */
const jourDeCotonou = (ms: number): string => new Date(ms + 60 * 60 * 1000).toISOString().slice(0, 10);

/** « lu à 10 h 42 », « lu le 30 nov. à 18 h 05 ». */
export function luDit(luLeMs: number, maintenantMs: number): string {
  const memeJour = jourDeCotonou(luLeMs) === jourDeCotonou(maintenantMs);
  return memeJour ? `lu à ${heureDeCotonouDite(luLeMs)}` : `lu le ${jourCourtDit(jourDeCotonou(luLeMs))} à ${heureDeCotonouDite(luLeMs)}`;
}

/* ── CE QUE L'ÉCRAN LIT ───────────────────────────────────────────────── */

/** Un tiroir, tel que les Caisses le tiennent (`useCaisses`). */
export type TiroirLu = {
  id: string;
  nom: string;
  role?: string;
  sub?: string;
  /** La devise du tiroir (celle de la Maison s'il n'en dit pas). */
  devise: string;
  /** Son solde, DANS SA DEVISE, tel que la carte des Caisses le dit. */
  solde: number;
  /** Une caisse à code ; `ouverte` : déverrouillée pour la séance. */
  discrete: boolean;
  ouverte: boolean;
  horsBilan: boolean;
  /** Une ancienne (ou « Années passées ») : hors de la trésorerie, comme aux Caisses. */
  ancienne: boolean;
  /** Le dernier comptage du tiroir (clôture du soir), jour ISO. */
  compteLe?: string;
  /** Le dernier mouvement du livre ce mois, jour ISO. */
  dernierMouvement?: string;
};

/** La lecture d'un compte chez son prestataire (MTN). `soldeXof` null : pas lu. */
export type LectureDuCompte = { soldeXof: number | null; luLeMs: number | null; souci?: string | null };

/** De l'argent à part : à rapprocher, ou en route vers un tiroir. */
export type APart = {
  cle: string;
  libelle: string;
  montantXof: number;
  /** Le jour où il est arrivé, ISO. */
  jour: string;
  genre: 'a-rapprocher' | 'en-route';
  source: EcranSource;
};

export type LigneDeLaPosition = {
  cle: string;
  nom: string;
  /** Ce qu'est l'endroit, en quelques mots. */
  sous: string;
  poche: Poche;
  devise: string;
  /** Dans `devise` ; `null` : caché (discrète, coffre verrouillé) ou pas lu. */
  montant: number | null;
  nature: NatureDuChiffre;
  /** L'heure de la dernière lecture, dite. */
  quand: string;
  source: EcranSource;
  /** Entre dans le total. */
  compte: boolean;
  pourquoiHors?: string;
};

export type Position = {
  devise: string;
  lignes: LigneDeLaPosition[];
  /** Le total, en francs de la Maison : les lignes comptées. */
  totalXof: number;
  /** Le même total, par poche (la somme des poches fait le total). */
  parPoche: Record<Poche, number>;
  aPart: APart[];
  aPartXof: number;
};

export const zeroParPoche = (): Record<Poche, number> => ({ mtn: 0, especes: 0, banque: 0, mobile: 0 });

const quandDuLivre = (t: Pick<TiroirLu, 'compteLe' | 'dernierMouvement'>): string =>
  t.compteLe
    ? `compté le ${jourCourtDit(t.compteLe)}${t.dernierMouvement && t.dernierMouvement > t.compteLe ? `, livre au ${jourCourtDit(t.dernierMouvement)}` : ''}`
    : t.dernierMouvement ? `livre au ${jourCourtDit(t.dernierMouvement)}` : 'livre, sans mouvement ce mois';

/** LA POSITION DE LA MAISON, ligne à ligne. */
export function positionDeLaMaison(o: {
  /** La devise de la Maison (celle de la branche). */
  devise: string;
  tiroirs: readonly TiroirLu[];
  /** Le coffre-fort ; `null` : la Maison n'en tient pas. */
  coffre: { solde: number; ouvert: boolean; dernierMouvement?: string } | null;
  /** Les deux comptes MTN, lus chez MTN ; `null` : ce poste ne les lit pas. */
  mtnCollecte: LectureDuCompte | null;
  mtnPaie: LectureDuCompte | null;
  aPart: readonly APart[];
  maintenantMs: number;
}): Position {
  const lignes: LigneDeLaPosition[] = [];
  const collecteLue = !!o.mtnCollecte && typeof o.mtnCollecte.soldeXof === 'number' && Number.isFinite(o.mtnCollecte.soldeXof);

  /* Les comptes MTN d'abord : c'est d'eux que part la paie. */
  if (o.mtnCollecte) {
    const lu = collecteLue;
    lignes.push({
      cle: 'mtn-collecte', nom: 'Compte MTN de collecte', sous: 'les règlements des clientes par MTN', poche: 'mtn', devise: o.devise,
      montant: lu ? Math.round(o.mtnCollecte.soldeXof as number) : null, nature: 'lu',
      quand: lu && o.mtnCollecte.luLeMs ? luDit(o.mtnCollecte.luLeMs, o.maintenantMs) : 'pas lu',
      source: ECRANS.mtn, compte: lu,
      ...(lu ? {} : { pourquoiHors: `${o.mtnCollecte.souci ? `${o.mtnCollecte.souci} ` : ''}Pas lu chez MTN : le livre du tiroir « ${CAISSE_MTN_COLLECTION} » compte à sa place.`.trim() }),
    });
  }
  if (o.mtnPaie) {
    const lu = typeof o.mtnPaie.soldeXof === 'number' && Number.isFinite(o.mtnPaie.soldeXof);
    lignes.push({
      cle: 'mtn-paie', nom: 'Compte MTN de paie', sous: 'le décaissement : la paie, les avances, les essais', poche: 'mtn', devise: o.devise,
      montant: lu ? Math.round(o.mtnPaie.soldeXof as number) : null, nature: 'lu',
      quand: lu && o.mtnPaie.luLeMs ? luDit(o.mtnPaie.luLeMs, o.maintenantMs) : 'pas lu',
      source: ECRANS.mtn, compte: lu,
      ...(lu ? {} : { pourquoiHors: `${o.mtnPaie.souci ? `${o.mtnPaie.souci} ` : ''}Pas lu chez MTN : aucun tiroir ne le tient, il ne compte pas.`.trim() }),
    });
  }

  for (const t of o.tiroirs) {
    const mtn = estLeTiroirMtnCollection(t.nom);
    const kkia = estLeTiroirKkiapay(t.nom);
    const cache = t.discrete && !t.ouverte;
    let pourquoiHors: string | undefined;
    if (t.devise !== o.devise) pourquoiHors = `En ${t.devise} : ne s’additionne pas aux francs, il se lit dans sa devise.`;
    else if (t.horsBilan) pourquoiHors = 'Hors bilan : ce n’est pas l’argent de la Maison.';
    else if (t.ancienne) pourquoiHors = 'Ancienne : son argent d’avant est en cours de mise en ordre, hors de la trésorerie, comme aux Caisses.';
    else if (cache) pourquoiHors = 'Caisse discrète fermée : ouvrez-la aux Caisses pour la compter ici.';
    else if (mtn && collecteLue) pourquoiHors = 'Son compte est lu chez MTN et compté une fois, plus haut ; l’écart se rapproche plus bas.';
    lignes.push({
      cle: `caisse:${t.id}`,
      nom: t.nom,
      sous: mtn ? 'le livre du compte de collecte MTN'
        : kkia ? 'calculé : les règlements KkiaPay moins les frais et les reversements ; KkiaPay ne donne pas son solde à nos clés'
          : t.role === 'banque' ? 'un compte, à la banque' : 'un tiroir de la Maison',
      poche: pocheDuTiroir(t),
      devise: t.devise,
      montant: cache ? null : Math.round(t.solde * 100) / 100,
      nature: kkia ? 'calcule' : 'livre',
      quand: quandDuLivre(t),
      source: ECRANS.caisses,
      compte: !pourquoiHors,
      ...(pourquoiHors ? { pourquoiHors } : {}),
    });
  }

  if (o.coffre) {
    lignes.push({
      cle: 'coffre', nom: 'Le coffre-fort', sous: 'l’argent mis de côté', poche: 'especes', devise: o.devise,
      montant: o.coffre.ouvert ? Math.round(o.coffre.solde) : null, nature: 'livre',
      quand: o.coffre.dernierMouvement ? `livre au ${jourCourtDit(o.coffre.dernierMouvement)}` : 'livre, sans mouvement',
      source: ECRANS.coffre, compte: o.coffre.ouvert,
      ...(o.coffre.ouvert ? {} : { pourquoiHors: 'Coffre verrouillé : ouvrez-le au Coffre-fort pour le compter ici.' }),
    });
  }

  const parPoche = zeroParPoche();
  let totalXof = 0;
  for (const l of lignes) {
    if (!l.compte || l.montant === null) continue;
    parPoche[l.poche] += l.montant;
    totalXof += l.montant;
  }
  const aPart = o.aPart.filter((a) => a && Number(a.montantXof) > 0);
  return {
    devise: o.devise, lignes, totalXof: Math.round(totalXof), parPoche,
    aPart, aPartXof: aPart.reduce((s, a) => s + Math.round(a.montantXof), 0),
  };
}
