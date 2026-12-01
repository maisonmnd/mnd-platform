import { heureDuSalon, jourAn, momentDuSalon } from './calendrier';
import { poidsLisible } from './photo';

/* ── LA SAUVEGARDE HORS DE SUPABASE, DITE AU TRÔNE — 26 novembre 2026 ──
   « Sauvegarder hors de Supabase, et essayer une restauration » (audit du
   Trône, validé par Yéman). Chaque nuit, le PC de la Maison sort une copie
   scellée de toute la base dans OneDrive (`scripts/sauvegarde-hors-supabase.mjs`)
   et note son passage dans `sauvegardes_hors_supabase` (0261) : une date, un
   poids, aucune donnée personnelle.

   Système › Paramètres en dit UNE ligne. Si la dernière a plus de deux
   jours, la ligne le dit en clair : un PC éteint ne sauvegarde rien, et
   personne ne le verrait sans elle. Une tentative ratée depuis la dernière
   réussie se dit aussi. */

export const TABLE_DES_NOTES_DE_SAUVEGARDE = 'sauvegardes_hors_supabase';
export const NOTE_DE_LA_DERNIERE = 'derniere';
export const NOTE_DE_LA_TENTATIVE = 'tentative';
export const SAUVEGARDE_EN_RETARD_APRES_MS = 2 * 86_400_000;

export type NoteDeSauvegarde = { quand?: string; ok?: boolean; octets?: number; etape?: string };
export type LigneDeSauvegarde = { texte: string; enRetard: boolean };

const instant = (iso?: string): number => (iso ? Date.parse(iso) : NaN);

/** « 26 nov. 2026 à 03:31 », à l'heure de Cotonou quel que soit le poste. */
const quandLisible = (iso: string): string => `${jourAn(momentDuSalon(instant(iso)).jour)} à ${heureDuSalon(iso)}`;

export function ligneDeLaSauvegardeHors(
  derniere: NoteDeSauvegarde | null | undefined,
  tentative: NoteDeSauvegarde | null | undefined,
  maintenantMs: number,
): LigneDeSauvegarde {
  const t = instant(derniere?.quand);
  const tt = instant(tentative?.quand);
  const rate = tentative?.ok === false && Number.isFinite(tt) && (!Number.isFinite(t) || tt > t);
  const echec = rate ? ` La tentative du ${quandLisible(tentative!.quand!)} a échoué.` : '';
  if (!Number.isFinite(t)) {
    return { texte: `Dernière sauvegarde hors de Supabase : aucune encore.${echec}`, enRetard: true };
  }
  const poids = typeof derniere?.octets === 'number' && derniere.octets > 0 ? `, ${poidsLisible(derniere.octets)}` : '';
  const enRetard = maintenantMs - t > SAUVEGARDE_EN_RETARD_APRES_MS;
  const retard = enRetard
    ? ' Plus de deux jours sans sauvegarde : le PC de la Maison ne l’a pas faite, vérifiez qu’il est allumé et relié à internet.'
    : '';
  return { texte: `Dernière sauvegarde hors de Supabase : ${quandLisible(derniere!.quand!)}${poids}.${retard}${echec}`, enRetard: enRetard || rate };
}
