/* LE COMPTE MA COURONNE DÉMÉNAGE VERS LE PARENT · 8 décembre 2026.

   « La maman est le parent payeur des deux enfants. Comment je fais le compte
   Ma Couronne au nom du parent payeur, les enfants y étant ajoutés ? Les
   enfants sont trop petits pour avoir un compte. Le compte doit dire bonjour à
   la maman, pas à l'enfant » (Yéman).

   CE QUI S'ÉTAIT PASSÉ. Un compte Ma Couronne se rattache à la fiche qui porte
   son ADRESSE (`useClientId`, Ma Couronne) : l'adresse de la maman vivait sur
   la fiche de l'enfant, inscrite d'abord, et le compte l'a adoptée. Ma Couronne
   saluait l'enfant, et la maman ne voyait pas ses filles : la base n'ouvre les
   mineures qu'au PARENT PAYEUR de leur famille (`est_ma_tete`).

   LE GESTE. Le compte (`authUserId`) passe de la fiche de l'enfant à celle du
   parent payeur ; l'adresse suit si le parent n'en a pas. Rien d'autre ne
   bouge : les rendez-vous de l'enfant restent sur sa fiche, c'est le compte qui
   change de porteuse. La direction seule le fait, depuis la fiche, et le
   Trône dit pourquoi avant.

   TROIS REFUS, dits en clair : la fiche d'arrivée porte déjà un compte (un
   compte, une fiche : on ne fusionne pas deux accès) ; la fiche de départ
   n'en porte pas ; départ et arrivée sont la même fiche. */

export type FicheDuCompte = { id: string; name?: string; authUserId?: string; email?: string };

/** Pourquoi le compte ne peut pas déménager, ou `null` s'il peut. */
export const refusDuDemenagement = (de: FicheDuCompte | undefined, vers: FicheDuCompte | undefined): string | null => {
  if (!de || !vers) return 'Une des deux fiches manque.';
  if (de.id === vers.id) return 'C’est la même fiche.';
  if (!de.authUserId) return 'Cette fiche ne porte aucun compte Ma Couronne.';
  if (vers.authUserId) return `${vers.name ?? 'La fiche d’arrivée'} porte déjà son propre compte Ma Couronne : un compte, une fiche.`;
  return null;
};

/** LE DÉMÉNAGEMENT. Rend la liste des fiches, le compte passé de `deId` à
    `versId`, l'adresse copiée si l'arrivée n'en a pas. Refusé : la liste
    revient telle quelle. */
export const demenageLeCompte = <T extends FicheDuCompte>(fiches: readonly T[], deId: string, versId: string): T[] => {
  const de = fiches.find((c) => c.id === deId);
  const vers = fiches.find((c) => c.id === versId);
  if (refusDuDemenagement(de, vers) !== null) return [...fiches];
  const compte = de!.authUserId!;
  const adresse = (vers!.email ?? '').trim() ? undefined : de!.email;
  return fiches.map((c) => {
    if (c.id === deId) { const { authUserId: _retire, ...reste } = c; void _retire; return reste as T; }
    if (c.id === versId) return { ...c, authUserId: compte, ...(adresse ? { email: adresse } : {}) };
    return c;
  });
};

/** LES DÉMÉNAGEMENTS QUE LA FICHE OUVERTE PROPOSE.
    · Elle porte le compte et n'est pas la payeuse de son foyer : vers la payeuse.
    · Elle est la payeuse sans compte : depuis chaque membre qui en porte un. */
export type Demenagement = { de: FicheDuCompte; vers: FicheDuCompte; refus: string | null };
export const demenagementsProposes = (
  ouverte: FicheDuCompte, payeuse: FicheDuCompte | undefined, membres: readonly FicheDuCompte[],
): Demenagement[] => {
  if (!payeuse) return [];
  if (ouverte.id !== payeuse.id) {
    return ouverte.authUserId ? [{ de: ouverte, vers: payeuse, refus: refusDuDemenagement(ouverte, payeuse) }] : [];
  }
  if (ouverte.authUserId) return [];
  return membres.filter((m) => m.id !== ouverte.id && !!m.authUserId)
    .map((m) => ({ de: m, vers: ouverte, refus: refusDuDemenagement(m, ouverte) }));
};
