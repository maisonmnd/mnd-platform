/* ══ QUI S'EN OCCUPE · LES PRISES · 1er décembre 2026 ═══════════════════════
   « La prochaine action », choix C04 : « Un rendez-vous garde son maître
   (Team, Expert). Tout le reste naît « À attribuer » : la première qui touche
   « Je m'en occupe » le prend, et la direction peut le confier à quelqu'un. »

   DEUX DOCUMENTS, UNE SEULE FORME (`Prise`, qui-tient-pur) :
   · une CONVERSATION se prend déjà dans `mnd_qui_tient`, par la clé de sa
     boîte (« Je la prends », « Gérée par ») : une action « message » le
     relit et y écrit, pour que la prise vaille aux deux endroits ;
   · TOUT LE RESTE se prend dans `mnd_prises`, par la clé de l'action
     (`Action.cle`, stable d'un rendu à l'autre).
   Un rendez-vous ne se prend pas : il a son maître. Un dossier porte le
   responsable que le lot 3 lui donne ; une prise ne vaut que s'il n'en a pas.

   Pur : `scripts/verifie-aujourdhui.mjs` le prouve (et `--prouve`). */
import type { Action } from './prochaine-action-pur';
import type { Prise, PrisesDesBoites } from './qui-tient-pur';

export type PrisesDesActions = Record<string, Prise>;

const PREFIXE_DU_MESSAGE = 'message:';

/** La clé d'une action « message » est `message:<clé de la boîte>`. */
export const cleDuMessage = (cleDeLaBoite: string): string => `${PREFIXE_DU_MESSAGE}${cleDeLaBoite}`;
/** La boîte d'une action « message », ou `null` pour toute autre action. */
export const boiteDeLAction = (a: Pick<Action, 'cle' | 'sorte'>): string | null =>
  (a.sorte === 'message' && a.cle.startsWith(PREFIXE_DU_MESSAGE) ? a.cle.slice(PREFIXE_DU_MESSAGE.length) : null);

/** Une action se prend-elle ? Tout, sauf un rendez-vous (il a son maître). */
export const sePrend = (a: Pick<Action, 'sorte'>): boolean => a.sorte !== 'rendez-vous';

/** LE RESPONSABLE D'UNE ACTION, prises comprises. Celui qu'elle porte déjà
    (un dossier, une conversation tenue) d'abord ; puis la prise écrite de sa
    boîte (message) ou de sa clé (le reste) ; sinon personne : « À attribuer ». */
export function responsableDe(
  a: Pick<Action, 'cle' | 'sorte' | 'responsable'>,
  prises: Readonly<PrisesDesActions> | null | undefined,
  prisesDesBoites: Readonly<PrisesDesBoites> | null | undefined,
): string | undefined {
  if (!sePrend(a)) return undefined;
  if (a.responsable?.trim()) return a.responsable.trim();
  const boite = boiteDeLAction(a);
  const prise = boite ? prisesDesBoites?.[boite] : prises?.[a.cle];
  return prise?.nom?.trim() || undefined;
}

/** Les actions avec leur responsable. Un rendez-vous garde son maître dans
    `maitre` et n'a jamais de responsable. */
export function appliqueLesPrises<A extends Action>(
  liste: readonly A[],
  prises: Readonly<PrisesDesActions> | null | undefined,
  prisesDesBoites: Readonly<PrisesDesBoites> | null | undefined,
): A[] {
  return liste.map((a) => {
    if (!sePrend(a)) return a;
    const r = responsableDe(a, prises, prisesDesBoites);
    if (r === a.responsable) return a;
    const { responsable: _ancien, ...sans } = a;
    return (r ? { ...sans, responsable: r } : sans) as A;
  });
}

/** CE QUE « JE M'EN OCCUPE » ÉCRIT : la prise au nom de `nom` ; `par`, la
    personne qui fait le geste quand elle le confie à une autre. Rien sans nom. */
export function prisePour(nom: string, quand: string, par?: string): Prise | null {
  const n = nom.trim();
  if (!n) return null;
  const p = (par ?? '').trim();
  return p && p !== n ? { nom: n, le: quand, par: p } : { nom: n, le: quand };
}

/** Le document après la prise ; une prise vide n'écrit rien. */
export function avecLaPrise(prises: Readonly<PrisesDesActions> | null | undefined, cle: string, prise: Prise | null): PrisesDesActions {
  const suivant = { ...(prises ?? {}) };
  if (cle && prise) suivant[cle] = prise;
  return suivant;
}

/** Le document sans la prise : l'action redevient « À attribuer ». */
export function sansLaPrise(prises: Readonly<PrisesDesActions> | null | undefined, cle: string): PrisesDesActions {
  const suivant = { ...(prises ?? {}) };
  delete suivant[cle];
  return suivant;
}

/** LE MÉNAGE DU DOCUMENT : une prise dont l'action n'existe plus (le message
    répondu, le reste réglé) ne sert plus. On la garde 30 jours, le temps
    qu'une action revenue (un nouveau reste) ne perde pas sa main, puis elle
    tombe. Les clés vivantes ne tombent jamais. */
export const GARDE_DES_PRISES_MS = 30 * 86_400_000;
export function prisesAGarder(prises: Readonly<PrisesDesActions> | null | undefined, vivantes: ReadonlySet<string>, maintenant: number): PrisesDesActions {
  const out: PrisesDesActions = {};
  for (const [cle, p] of Object.entries(prises ?? {})) {
    const t = Date.parse(p?.le ?? '');
    if (vivantes.has(cle) || !Number.isFinite(t) || maintenant - t < GARDE_DES_PRISES_MS) out[cle] = p;
  }
  return out;
}
