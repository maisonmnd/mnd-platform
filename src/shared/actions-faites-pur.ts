/* ══ « C'EST FAIT » · 2 décembre 2026 ══════════════════════════════════════
   « Sur cette page, mettre Répondre ou C'est fait » (Yéman, devant
   Aujourd'hui : 62 lignes en retard, dont des messages de 39 jours et des
   rendez-vous d'octobre jamais clos). Une ligne se traitait, ou restait.
   Désormais elle se range aussi, d'un toucher.

   CE QUE « C'EST FAIT » RANGE : la ligne, pas sa cause. Aucun rendez-vous
   n'est clos, aucun message marqué lu, aucun reste effacé : la ligne quitte
   Aujourd'hui (et « Ce qui l'attend », la fiche, la pastille), pour toute
   l'équipe, parce que quelqu'un dit que c'est fait.

   ELLE REVIENT SI LA CHOSE CHANGE. Une ligne rangée se cache tant qu'elle
   reste la même : son verbe, sa ligne de contexte, sa naissance (`depuis`).
   Un nouveau message de la cliente, un autre montant dû, une relance passée
   à l'équipe : c'est une autre ligne, elle revient. Une ligne sans
   naissance (la salle des envois, les avis à relire, les bilans) est un
   compte du moment : « C'est fait » vaut pour la journée.

   CE QUI NE SE RANGE PAS ICI : un rendez-vous du jour (il se tient ou
   s'annule), une demande (elle se clôt, raison « Tout est fait », dans son
   dossier : `closLeDossier`).

   Document partagé `mnd_actions_faites`, comme `mnd_prises`. Pur :
   `scripts/verifie-c-est-fait.mjs` le prouve (et `--prouve`). */
import type { Action } from './prochaine-action-pur';

export type Faite = { le: string; par?: string; sig: string };
export type ActionsFaites = Record<string, Faite>;

/** Ce qui fait qu'une ligne est « la même » : son verbe, sa ligne, sa naissance. */
export const signatureDeLAction = (a: Pick<Action, 'quoi' | 'detail' | 'depuis'>): string =>
  `${a.quoi}|${a.detail ?? ''}|${a.depuis ?? ''}`;

/** Une ligne se range-t-elle par « C'est fait » ? Tout, sauf un rendez-vous
    du jour, une demande, et une boîte du bureau d'Opale (25 décembre 2026 :
    elle se vide quand ses dossiers sont réglés, jamais d'un toucher). */
export const seRange = (a: Pick<Action, 'sorte'>): boolean => a.sorte !== 'rendez-vous' && a.sorte !== 'demande' && a.sorte !== 'encaissement';

const jourACotonou = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);

/** LA LIGNE EST-ELLE RANGÉE ? Oui si on l'a dite faite et qu'elle n'a pas
    changé depuis ; sans naissance, seulement le jour même. */
export function estFaite(
  a: Pick<Action, 'cle' | 'sorte' | 'quoi' | 'detail' | 'depuis'>,
  faites: Readonly<ActionsFaites> | null | undefined,
  maintenant: number,
): boolean {
  if (!seRange(a)) return false;
  const f = faites?.[a.cle];
  if (!f || f.sig !== signatureDeLAction(a)) return false;
  if (a.depuis) return true;
  const le = Date.parse(f.le);
  return Number.isFinite(le) && jourACotonou(le) === jourACotonou(maintenant);
}

/** Les lignes qui restent : celles qu'on n'a pas dites faites. */
export const sansLesFaites = <A extends Action>(liste: readonly A[], faites: Readonly<ActionsFaites> | null | undefined, maintenant: number): A[] =>
  liste.filter((a) => !estFaite(a, faites, maintenant));

/** Le document après « C'est fait ». Une ligne qui ne se range pas n'écrit rien. */
export function avecCestFait(
  faites: Readonly<ActionsFaites> | null | undefined,
  a: Pick<Action, 'cle' | 'sorte' | 'quoi' | 'detail' | 'depuis'>,
  le: string,
  par?: string,
): ActionsFaites {
  const suivant = { ...(faites ?? {}) };
  if (!a.cle || !seRange(a)) return suivant;
  const p = (par ?? '').trim();
  suivant[a.cle] = { le, sig: signatureDeLAction(a), ...(p ? { par: p } : {}) };
  return suivant;
}

/** Le document sans la marque : la ligne revient (« Annuler »). */
export function sansCestFait(faites: Readonly<ActionsFaites> | null | undefined, cle: string): ActionsFaites {
  const suivant = { ...(faites ?? {}) };
  delete suivant[cle];
  return suivant;
}

/** LE MÉNAGE : une marque de plus de 90 jours tombe. La ligne qu'elle
    cachait, si elle vit encore, revient : trois mois sans bouger, elle
    mérite un second regard. */
export const GARDE_DES_FAITES_MS = 90 * 86_400_000;
export function faitesAGarder(faites: Readonly<ActionsFaites> | null | undefined, maintenant: number): ActionsFaites {
  const out: ActionsFaites = {};
  for (const [cle, f] of Object.entries(faites ?? {})) {
    const t = Date.parse(f?.le ?? '');
    if (Number.isFinite(t) && maintenant - t < GARDE_DES_FAITES_MS) out[cle] = f;
  }
  return out;
}
