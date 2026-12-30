/* ══ LA BASCULE DU 1er JANVIER 2027, ANNULÉE — 30 décembre 2026 ══════════
   « Je ne veux plus ce changement. Annule toute augmentation de prix. On
   continue comme avant » (Yéman).

   Décidée le 10 octobre 2026 (la genèse des prix, question 12), elle devait,
   au premier démarrage du Trône le 1er janvier 2027, figer les rendez-vous
   déjà pris, poser la carte de janvier, fermer treize formules et montrer les
   nouveautés. Plus rien ne la lance. Ce qui la jouait (le gel, le calcul des
   prix tenus, la fermeture des formules) est retiré ; il se relit dans
   l'historique, au commit 44a080ea4.

   RESTE ICI ce que d'autres écrans lisent : la reprise d'une formule fermée
   par la bascule, les successeurs des fiches archivées, et la lecture d'un
   prix tenu, tous sans effet tant qu'aucune fiche n'en porte. Et le geste qui
   rouvre les formules, si un poste resté sur l'ancienne version les ferme.

   Pur : aucun magasin, aucun réseau, aucun import. */

/** Le jour où la bascule devait tomber. Il borne encore la reprise d'une
    ancienne formule (`peutReprendreSonAncienne`). */
export const BASCULE = '2027-01-01';

/* ── Les formules fermées par un vieux poste ─────────────────────────── */
type FormuleFermable = { id: string; fermee?: boolean; fermeeLe?: string; fermeeParLaBascule?: boolean };

/** ROUVRE les formules que la bascule a fermées, elles seules : la marque
    `fermeeParLaBascule` ne s'écrit nulle part ailleurs. Une formule fermée à
    la main reste fermée. `null` : rien à faire. */
export function rouvreLesFormules<T extends FormuleFermable>(plans: readonly T[]): { plans: T[]; rouvertes: string[] } | null {
  const rouvertes: string[] = [];
  const suite = plans.map((p) => {
    if (p.fermeeParLaBascule !== true) return p;
    rouvertes.push(p.id);
    const q = { ...p };
    delete q.fermee; delete q.fermeeLe; delete q.fermeeParLaBascule;
    return q;
  });
  return rouvertes.length ? { plans: suite, rouvertes } : null;
}

type Contrat = { clientId?: string; planId: string; startIso?: string; sinceIso?: string };
/** Le début d'un contrat : sa première venue prévue, sinon le jour de la vente. */
const debutDu = (s: Contrat): string => (s.startIso ?? s.sinceIso ?? '').slice(0, 10);

/** LE PREMIER RENOUVELLEMENT, À L'ANCIEN PRIX : une tête qui tenait cette
    formule avant la bascule peut la reprendre UNE fois après, même fermée.
    Seule une formule fermée par la bascule s'ouvre ainsi ; une formule fermée
    à la main reste fermée. */
export function peutReprendreSonAncienne(
  plan: { id: string; fermeeParLaBascule?: boolean; fermee?: boolean },
  clientId: string | undefined,
  contrats: readonly Contrat[],
  bascule: string = BASCULE,
): boolean {
  if (!clientId || plan.fermee !== true || plan.fermeeParLaBascule !== true) return false;
  const siens = contrats.filter((s) => s.clientId === clientId && s.planId === plan.id);
  const avant = siens.some((s) => { const d = debutDu(s); return !!d && d < bascule; });
  const apres = siens.some((s) => debutDu(s) >= bascule);
  return avant && !apres;
}

/* ── Les successeurs et les prix tenus ─────────────────────────────────── */
/** Une prestation archivée : la tête la retrouvera sous ce nom-ci, en janvier
    comme dans Ma Couronne (`ses-rituels-pur`). AQUA LOCKS RITUAL™ devient
    DÀNDÀN™ · L'hydratation aux sept huiles, même prix (Yéman, au sélecteur,
    le 2 novembre 2026). */
export const SUCCESSEURS: Readonly<Record<string, string>> = {
  'sv-atl-iii-cou-l': 'sv-atl-iii-cou-c',
  'aqua-locks-ritual': 'sv-plt-10-m',
};

export type PrixTenus = { jusquau: string; services: Record<string, number>; poseLe?: string };

/** Les prix tenus en vigueur ce jour-là, ou `undefined`. */
export const prixTenusActifs = (t: PrixTenus | undefined, jour: string): Record<string, number> | undefined =>
  t && jour.slice(0, 10) <= t.jusquau && Object.keys(t.services ?? {}).length ? t.services : undefined;

/** Les prix fermes d'une tête, ses prix tenus du jour dessous : un prix ferme
    accordé à la main l'emporte toujours. */
export const avecLesPrixTenus = (
  prixFixes: Record<string, number> | undefined, t: PrixTenus | undefined, jour: string,
): Record<string, number> | undefined => {
  const actifs = prixTenusActifs(t, jour);
  return actifs ? { ...actifs, ...(prixFixes ?? {}) } : prixFixes;
};
