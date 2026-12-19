/* LE CHEVEU LIBRE · 7 décembre 2026.

   « Les clientes qui n'ont pas de locks, quand elles se connectent sur Ma
   Couronne, devraient juste voir des services du cheveu afro, pas de locks »
   (Yéman).

   LA MAISON A DEUX MAISONS. L'Atelier (`maison: 'atelier'`) soigne les locks :
   KÒKÒ™, VÈKPÈ™, GBÈJÍ™ et ses familles, YÈKPÈ™, FÍNFÍN™, GBÀTÀ™. Le Studio
   (`maison: 'studio'`) coiffe le cheveu naturel libre : COIFFER, RÉVÉLER,
   CÉLÉBRER. Entre les deux, le plateau technique n'appartient à personne et se
   vend des deux côtés (Pendant le rituel, MND Kids, les mèches, les options,
   l'Académie). Une tête SANS locks voit donc le Studio et le plateau, et
   l'Atelier se tait.

   TROIS RÉPONSES, PAS DEUX, comme pour l'âge (`estKids`). Une fiche qui n'a
   rien dit n'est pas une tête de locks : c'est une INCONNUE, et un inconnu ne
   restreint rien. Cacher l'Atelier à une cliente dont on ne sait rien serait
   la faute la plus coûteuse de toutes.

   UNE PRIORITÉ, PLUS UNE PRISON (11 septembre 2026, la règle des Kids) : la
   garde se lève d'un clic, « Voir toute la carte », parce qu'une cliente sans
   locks peut vouloir en créer (VÈKPÈ™, KÒKÒ™ Origine). L'écran dit ce qu'il
   met de côté, et le geste reste délibéré.

   LE JUGE EST LA CATÉGORIE, remontée jusqu'à sa racine (`mondeDeCat`) : une
   prestation n'a pas à porter de drapeau, elle hérite de sa maison. Une
   prestation dont la catégorie manque n'est jamais cachée : on ne retire
   rien par accident. */
import type { CatalogCategory } from './catalog';
import { mondeDeCat } from './catalog';

/** Ce que la fiche dit de sa couronne. Absent = la Maison ne sait pas encore. */
export type Cheveu = 'locks' | 'libre';
export type VerdictCheveu = Cheveu | 'inconnu';

export const CHEVEU_DIT: Record<Cheveu, string> = {
  locks: 'Porte des locks',
  libre: 'Cheveu libre, sans locks',
};

/** AU TRÔNE, QUAND UNE TÊTE RÉSERVE, 19 décembre 2026 : les mots de la main.
    La même chose que `CHEVEU_DIT`, dite pour celle qui prend le rendez-vous au
    téléphone ou au comptoir : « tête à locks » ou « tête afro, cheveu libre ».
    Un verdict inconnu se dit aussi, pour que personne ne croie deviner. */
export const CHEVEU_AU_TRONE: Record<VerdictCheveu, string> = {
  locks: 'Tête à locks',
  libre: 'Tête afro, cheveu libre',
  inconnu: 'Genre non dit',
};

type TeteLue = { cheveu?: Cheveu; lockCount?: number; lockCountDeclare?: number; crownSince?: string };

/** CETTE TÊTE PORTE-T-ELLE DES LOCKS ?

    Ce que la fiche DIT l'emporte : une cliente qui a défait ses locks (GBÀTÀ™)
    garde son comptage d'hier, et c'est sa fiche qui dit « cheveu libre ». Sans
    mot, les locks comptées ou déclarées, ou la naissance de la couronne,
    disent « locks ». Sans rien : « inconnu ». */
export const verdictCheveu = (tete: TeteLue | undefined): VerdictCheveu => {
  if (!tete) return 'inconnu';
  if (tete.cheveu === 'locks' || tete.cheveu === 'libre') return tete.cheveu;
  if ((tete.lockCount ?? 0) > 0 || (tete.lockCountDeclare ?? 0) > 0 || !!tete.crownSince) return 'locks';
  return 'inconnu';
};

type CatLue = Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>;

/** LA PRESTATION CONVIENT-ELLE AU CHEVEU LIBRE ? Tout ce qui n'est pas de
    l'Atelier : le Studio, le plateau, l'Académie. Catégorie introuvable = oui.
    Sauf la fiche qui se dit elle-même réservée aux locks (`reserveLocks`, posé
    au Catalogue) : le plateau en porte une quinzaine. */
export const pourLeCheveuLibre = (sv: { categoryId: string; reserveLocks?: boolean }, cats: readonly CatLue[]): boolean => {
  if (sv.reserveLocks) return false;
  const c = cats.find((x) => x.id === sv.categoryId);
  if (!c) return true;
  return mondeDeCat(c, cats) !== 'atelier';
};

/** LE CATALOGUE D'UNE TÊTE SANS LOCKS. Inconnue ou à locks : tout. Libre : le
    Studio et le plateau, sauf si la porte est ouverte (`tout`). Une liste qui
    se viderait rend tout : un écran vide a l'air cassé, pas incomplet. */
export const catalogueDuCheveu = <T extends { categoryId: string; reserveLocks?: boolean }>(
  services: readonly T[], cats: readonly CatLue[], verdict: VerdictCheveu, tout = false,
): T[] => {
  if (verdict !== 'libre' || tout) return [...services];
  const siens = services.filter((s) => pourLeCheveuLibre(s, cats));
  return siens.length > 0 ? siens : [...services];
};

/** COMBIEN LA RÈGLE MET DE CÔTÉ, pour que l'écran puisse le dire. */
export const masqueesParLeCheveu = <T extends { categoryId: string; reserveLocks?: boolean }>(
  services: readonly T[], cats: readonly CatLue[], verdict: VerdictCheveu,
): number => (verdict === 'libre' ? services.filter((s) => !pourLeCheveuLibre(s, cats)).length : 0);
