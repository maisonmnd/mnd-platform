/* ══ LES PRIMES DE SEUIL — sorties de Personnel.tsx le 3 décembre 2026 ══════
   Audit du Trône, point B15, « Que l'équipe voie ses tâches et sa
   progression » (« construis » de Yéman). La règle vivait dans l'écran de la
   paie : la direction voyait qui approchait d'un palier, l'employée jamais.
   Elle vit ICI, une seule fois : Personnel & paie (onglet Production et primes
   de seuil) et Mon mois la lisent toutes deux ; aucune n'en garde une copie.
   `scripts/verifie-l-equipe-voit-son-mois.mjs` le prouve.

   LE BARÈME DE SEUILS. Une prime qui récompense le VOLUME, là où la
   commission récompense le montant. Vingt-cinq shampoings dans le mois valent
   5 000 F, quarante en valent 7 000 : le seuil se franchit, il ne se
   proratise pas. Une règle vise ce qu'elle compte : un geste précis, une
   famille entière, toutes les prestations, ou les TÊTES (les rituels). Ses
   paliers sont cumulatifs par le haut : on retient le plus élevé qui soit
   atteint, jamais leur somme, sinon franchir 40 paierait aussi les 25.

   UN GESTE PARTAGÉ VAUT UNE PART, PARTAGÉE (décision du 6 août). Deux mains
   sur un shampoing font avancer chacune d'une demi-unité : travailler à deux
   ne double pas le compte de la Maison.

   LA PRODUCTION se lit sur les MAINS désignées à chaque prestation ; à
   défaut, sur le maître assigné du rendez-vous, pour que l'historique d'avant
   les mains reste lisible. Tout se partage à parts égales : le compte du
   geste, sa durée, sa valeur.

   Pur : aucun magasin, aucune base, aucun React. La valeur d'un geste (le net
   du rendez-vous partagé au poids des prix) est passée par l'écran, qui lit
   le catalogue ; sans elle, la valeur vaut zéro et les comptes restent
   justes (Mon mois ne lit que les comptes). */

import { sameName } from './text';

export type CibleSeuil =
  | { kind: 'service'; id: string }
  | { kind: 'categorie'; id: string }
  | { kind: 'tout' }
  | { kind: 'tetes' };

export type PalierDePrime = { seuil: number; montantXof: number };

export type ReglePrime = {
  id: string;
  libelle: string;
  cible: CibleSeuil;
  /** Paliers triés ou non : le calcul retient le plus haut atteint. */
  paliers: PalierDePrime[];
};

/** La prime due pour un compte donné : le palier le plus haut qui soit atteint. */
export const primeDeSeuil = (regle: Pick<ReglePrime, 'paliers'>, compte: number): PalierDePrime | undefined =>
  [...regle.paliers].sort((a, b) => b.seuil - a.seuil).find((p) => p.seuil > 0 && compte >= p.seuil);

/** Un compte se dit « 12,5 » quand un geste a été partagé : l'arrondi
    masquerait qu'il manque une demi-unité pour franchir le seuil. */
export const compteDit = (n: number): string => (Math.round(n * 10) / 10).toLocaleString('fr-FR');

/* ── LA PRODUCTION DU MOIS ──────────────────────────────────────────────── */

/** Ce que la production lit d'un rendez-vous. */
export type RdvDeLaProduction = {
  branchId: string;
  status: string;
  date: string;
  serviceIds: readonly string[];
  mains?: readonly (readonly string[] | undefined)[];
  master?: string;
  longueur?: string;
};

/** Ce que la production lit d'une prestation du catalogue. */
export type PrestationDeLaProduction = {
  id: string;
  categoryId: string;
  durationMin: number;
  dureeParLongueur?: Readonly<Record<string, number | undefined>>;
};

/** Ce qu'une personne a exécuté dans le mois. */
export type FicheDeProduction = {
  gestes: number;
  minutes: number;
  valeur: number;
  tetes: number;
  parService: Map<string, number>;
  parCategorie: Map<string, number>;
};

/** LA PRODUCTION DU MOIS `mois` (« aaaa-mm ») d'une branche, par membre.
    Seuls les rituels HONORÉS comptent. `partsDe` rend la valeur de chaque
    prestation du rendez-vous, dans l'ordre de `serviceIds` (Personnel la
    passe : le net partagé au poids des prix) ; absente, la valeur vaut zéro. */
export function productionDuMois<R extends RdvDeLaProduction>(
  rdvs: readonly R[],
  o: {
    branchId: string;
    mois: string;
    prestations: ReadonlyMap<string, PrestationDeLaProduction>;
    equipe: readonly { id: string; name: string }[];
    partsDe?: (a: R) => readonly number[];
  },
): Map<string, FicheDeProduction> {
  const par = new Map<string, FicheDeProduction>();
  const at = (id: string): FicheDeProduction => {
    let v = par.get(id);
    if (!v) {
      v = { gestes: 0, minutes: 0, valeur: 0, tetes: 0, parService: new Map(), parCategorie: new Map() };
      par.set(id, v);
    }
    return v;
  };
  const ajoute = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);

  for (const a of rdvs) {
    if (a.branchId !== o.branchId || a.status !== 'honoré') continue;
    if (String(a.date ?? '').slice(0, 7) !== o.mois) continue;
    const parts = o.partsDe ? o.partsDe(a) : [];
    /* LA TÊTE — le rituel lui-même, compté une fois et partagé entre toutes
       les mains qui y ont touché, quel que soit le nombre de gestes. */
    const surLaTete = new Set<string>();
    a.serviceIds.forEach((id, i) => {
      const sv = o.prestations.get(id);
      if (!sv) return;
      const posees = a.mains?.[i];
      const mains = posees && posees.length
        ? posees
        : o.equipe.filter((x) => sameName(x.name, a.master)).map((x) => x.id);
      if (!mains.length) return;
      const duree = (a.longueur ? sv.dureeParLongueur?.[a.longueur] : undefined) ?? sv.durationMin;
      for (const staffId of mains) {
        const v = at(staffId);
        v.gestes += 1 / mains.length;
        v.minutes += duree / mains.length;
        v.valeur += (Number(parts[i]) || 0) / mains.length;
        ajoute(v.parService, sv.id, 1 / mains.length);
        ajoute(v.parCategorie, sv.categoryId, 1 / mains.length);
        surLaTete.add(staffId);
      }
    });
    for (const staffId of surLaTete) at(staffId).tetes += 1 / surLaTete.size;
  }
  return par;
}

/** CE QUE COMPTE UNE RÈGLE, pour une fiche de production. Une famille compte
    aussi ce qui est rangé SOUS elle (`sousArbre`, passé par l'écran) : viser
    GBÈJÍ™ doit prendre les SÍNSIN™, sinon la mise en familles du 5 août
    aurait vidé les seuils en silence. */
export function compteDeLaRegle(
  regle: Pick<ReglePrime, 'cible'>, f: FicheDeProduction | undefined, sousArbre?: ReadonlySet<string>,
): number {
  if (!f) return 0;
  if (regle.cible.kind === 'tetes') return f.tetes;
  if (regle.cible.kind === 'tout') return f.gestes;
  if (regle.cible.kind === 'service') return f.parService.get(regle.cible.id) ?? 0;
  const famille = sousArbre ?? new Set([regle.cible.id]);
  let n = 0;
  for (const [catId, v] of f.parCategorie) if (famille.has(catId)) n += v;
  return n;
}

/* ── LA PROGRESSION VERS LA PRIME ───────────────────────────────────────── */

export type ProgressionVersLaPrime = {
  compte: number;
  /** Les paliers qui valent quelque chose, du plus bas au plus haut. */
  paliers: PalierDePrime[];
  /** Le plus haut palier atteint : la prime acquise ce mois-ci. */
  atteint?: PalierDePrime;
  /** Le prochain palier à franchir. */
  suivant?: PalierDePrime;
  /** Ce qui manque pour le suivant (0 quand tout est franchi). */
  manque: number;
  /** Le compte rapporté au plus haut palier, de 0 à 1 : la longueur de la jauge. */
  part: number;
};

/** OÙ EN EST UNE PERSONNE SUR UNE RÈGLE : la même lecture que la colonne
    « Palier » de Personnel & paie (« ◆ seuil 25 atteint », « encore 3 pour
    40 »), en chiffres pour une jauge. */
export function progressionVersLaPrime(regle: Pick<ReglePrime, 'paliers'>, compte: number): ProgressionVersLaPrime {
  const paliers = [...regle.paliers]
    .filter((p) => p.seuil > 0)
    .sort((a, b) => a.seuil - b.seuil);
  const atteint = primeDeSeuil({ paliers }, compte);
  const suivant = paliers.find((p) => compte < p.seuil);
  const haut = paliers.length ? paliers[paliers.length - 1].seuil : 0;
  const part = haut > 0 ? Math.max(0, Math.min(1, compte / haut)) : 0;
  return {
    compte,
    paliers,
    atteint,
    suivant,
    manque: suivant ? Math.round((suivant.seuil - compte) * 10) / 10 : 0,
    part,
  };
}
