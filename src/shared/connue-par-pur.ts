/* « COMMENT NOUS AVEZ-VOUS CONNUS ? » — 2 novembre 2026, le socle de la
   Maison intelligente. La question du comptoir, posée à chaque nouvelle
   fiche, d'un toucher. Elle mesure ce que rapportent les réseaux (Ambre),
   le bouche-à-oreille et les marraines (Perle), le site et Google ; le
   Conseil du matin la lit chaque mois.

   Ce n'est pas `Client.source`, qui dit par où la fiche est NÉE (le site, une
   consultation, le comptoir, WhatsApp) : une cliente venue d'Instagram peut
   naître au comptoir. Ici, ce qu'ELLE répond. Une réponse fermée, jamais un
   texte libre (rien d'un tiers ne s'écrit sur la fiche). Module PUR. */

export const CANAUX_DE_CONNAISSANCE = [
  'instagram', 'facebook', 'tiktok', 'linkedin', 'google', 'site', 'bouche-a-oreille', 'marraine', 'passage', 'ne-sait-plus',
] as const;
export type ConnuePar = typeof CANAUX_DE_CONNAISSANCE[number];

export const QUESTION_DU_COMPTOIR = 'Comment nous avez-vous connus ?';

export const CONNUE_PAR_DIT: Record<ConnuePar, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  google: 'Google',
  site: 'Le site',
  'bouche-a-oreille': 'Le bouche-à-oreille',
  marraine: 'Une marraine',
  passage: 'En passant devant',
  'ne-sait-plus': 'Ne sait plus',
};

/** Les réseaux : ce que le Conseil du matin et Ambre comptent ensemble. */
export const RESEAUX: readonly ConnuePar[] = ['instagram', 'facebook', 'tiktok', 'linkedin'];

export const estConnuePar = (v: unknown): v is ConnuePar =>
  typeof v === 'string' && (CANAUX_DE_CONNAISSANCE as readonly string[]).includes(v);

type FichePourLeCompte = {
  since?: string | null; connuePar?: string | null; archived?: boolean | null; segments?: readonly string[] | null;
  /** Une fiche d'essai de la Maison (`essai`, 0174) : jamais une cliente. */
  essai?: boolean | null;
  /** Le code de la marraine qui l'a fait venir (`parraineePar`, 0111). */
  parraineePar?: string | null;
};

export type CompteDesCanaux = Record<ConnuePar | 'non-dit', number> & { reseaux: number; total: number };

/** LE CANAL D'UNE FICHE — 1er décembre 2026 (audit B5, « savoir d'où
    viennent les nouvelles clientes »). Sa réponse d'abord, telle qu'elle l'a
    dite. Sans réponse, un seul fait vaut réponse : le code d'une marraine
    posé sur sa fiche (« Vient de la part de », sa réservation du site) ; il
    dit « une marraine » aussi sûrement qu'elle. Rien d'autre ne se devine :
    une fiche née sur le site a pu connaître la Maison par Instagram. */
export function canalDeLaFiche(f: Pick<FichePourLeCompte, 'connuePar' | 'parraineePar'>): { canal: ConnuePar | 'non-dit'; par: 'reponse' | 'code' | null } {
  if (estConnuePar(f.connuePar)) return { canal: f.connuePar, par: 'reponse' };
  if (String(f.parraineePar ?? '').trim()) return { canal: 'marraine', par: 'code' };
  return { canal: 'non-dit', par: null };
}

/** Une fiche qui compte parmi les nouvelles : ni archivée, ni d'essai, ni
    celle d'un enfant (c'est le parent qui a connu la Maison). */
export const ficheQuiCompte = (f: Pick<FichePourLeCompte, 'archived' | 'essai' | 'segments'>): boolean =>
  !f.archived && !f.essai && !(f.segments ?? []).includes('Enfant');

/** Les nouvelles fiches d'un mois (« 2026-11 », par leur `since`), comptées
    par réponse. Les fiches d'enfant (segment « Enfant ») ne comptent pas :
    c'est le parent qui a connu la Maison. Les fiches archivées non plus.
    1er décembre 2026 (audit B5) : les fiches d'essai non plus, et le code
    d'une marraine vaut réponse quand elle n'a rien dit (`canalDeLaFiche`). */
export function nouvellesParCanal(fiches: readonly FichePourLeCompte[], mois: string): CompteDesCanaux {
  const compte = Object.fromEntries([...CANAUX_DE_CONNAISSANCE, 'non-dit'].map((k) => [k, 0])) as Record<ConnuePar | 'non-dit', number>;
  let total = 0;
  for (const f of fiches) {
    if (!ficheQuiCompte(f)) continue;
    if (!String(f.since ?? '').startsWith(mois)) continue;
    const k = canalDeLaFiche(f).canal;
    compte[k] += 1;
    total += 1;
  }
  const reseaux = RESEAUX.reduce((a, k) => a + compte[k], 0);
  return { ...compte, reseaux, total };
}
