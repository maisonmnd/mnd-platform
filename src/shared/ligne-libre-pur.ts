/* ══ LA LIGNE EXCEPTIONNELLE DU RENDEZ-VOUS — 27 décembre 2026 ═══════════
   Yéman : « Rajoute-moi une ligne exceptionnelle sur le RDV avec le prix que
   je définis ». Un libellé et un prix posés à la main dans la fenêtre du
   rendez-vous, hors catalogue. Elle entre dans le prix du rituel
   (`brutDuRituel`, `apptTotalXof`), sur sa pièce (une ligne à son nom, par
   « Terminer la séance » comme par la Caisse) et au ticket de la Caisse (clef
   « x:<i> »). Elle ne porte ni remise de ligne, ni main, ni durée.

   Un rendez-vous ne stocke que des identifiants de prestation (CLAUDE.md) :
   la ligne exceptionnelle est l'exception nommée, comme `priceXof`, parce
   qu'elle n'existe au catalogue sous aucun nom. Sans magasin ni React. */

export type LigneLibre = { libelle: string; prixXof: number };

export const LIBELLE_PAR_DEFAUT = 'Ligne exceptionnelle';

/** Le prix d'une ligne, en francs entiers, jamais négatif. */
export const prixDeLaLigneLibre = (l: Pick<LigneLibre, 'prixXof'>): number => Math.max(0, Math.round(Number(l.prixXof) || 0));

/** Ce que les lignes exceptionnelles ajoutent au prix du rituel. */
export const lignesLibresXof = (a: { lignesLibres?: readonly LigneLibre[] | null }): number =>
  (a.lignesLibres ?? []).reduce((n, l) => n + prixDeLaLigneLibre(l), 0);

/** Ce qui s'enregistre : le libellé resserré (le défaut s'il manque), le prix en
    francs entiers ; une ligne vide (ni libellé ni prix) tombe. */
export function lignesLibresPropres(lignes: readonly LigneLibre[] | undefined | null): LigneLibre[] {
  return (lignes ?? []).flatMap((l) => {
    const libelle = String(l.libelle ?? '').replace(/\s+/g, ' ').trim();
    const prixXof = prixDeLaLigneLibre(l);
    if (!libelle && prixXof === 0) return [];
    return [{ libelle: libelle || LIBELLE_PAR_DEFAUT, prixXof }];
  });
}

/** Les lignes ont-elles changé ? (la fenêtre dégèle alors le prix figé). */
export const lignesLibresDifferent = (a: readonly LigneLibre[] | undefined | null, b: readonly LigneLibre[] | undefined | null): boolean =>
  JSON.stringify(lignesLibresPropres(a)) !== JSON.stringify(lignesLibresPropres(b));
