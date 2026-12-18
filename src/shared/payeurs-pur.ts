/* LE REGISTRE DES PAYEURS — 18 décembre 2026.

   « Est-ce que je peux avoir la liste de ces comptes parents quelque part
   pour bien faire la différence de ce groupe ? » (Yéman). Une fiche qui
   « règle pour les siens » sans se coiffer (`payeuseSeulement`, 8 décembre)
   n'entrait dans aucun registre du carnet : ni La Maison, ni Visiteurs, ni
   De passage, ni Inactives. Elle ne sortait que par la recherche. Ce module
   la range : une ligne par payeur, avec son foyer, les siens, son e-mail
   (posé ou absent) et son compte Ma Couronne (ouvert ou non).

   PAS « PARENTS » : un mari qui règle pour sa femme est rangé ici aussi
   (Yéman, le 18 décembre : « ce n'est pas un enfant, c'est sa femme »). Le
   mot est donc « les siens », jamais « ses enfants ».

   Pur : ni React, ni magasin, ni date du poste. */
import type { Client, Family } from './clients';
import { ageDe } from './clients-pur';

export type SienDuPayeur = { id: string; nom: string; age?: number };

export type LigneDePayeur = {
  id: string;
  nom: string;
  civilite?: string;
  phone: string;
  /** '' quand aucun e-mail n'est posé : sans lui, il ne retrouvera pas les
      siens en s'inscrivant sur Ma Couronne (adoption par e-mail, lib.ts). */
  email: string;
  /** Son compte Ma Couronne est rattaché (`authUserId`). */
  compte: boolean;
  foyerId?: string;
  foyer: string;
  siens: SienDuPayeur[];
};

/** Il règle pour les siens et ne s'assoit pas au fauteuil : le juge du registre. */
export const reglePourLesSiens = (c: Pick<Client, 'payeuseSeulement' | 'archived'>): boolean =>
  c.payeuseSeulement === true && !c.archived;

/** LE FOYER D'UN PAYEUR : celui dont il est le ★ payeur d'abord (le lien
    `familyId` d'une fiche peut se perdre, 14 août), sinon celui qu'il porte. */
export const foyerDuPayeur = <F extends Pick<Family, 'id' | 'payerClientId'>>(
  c: Pick<Client, 'id' | 'familyId'>, families: readonly F[],
): F | undefined =>
  families.find((f) => f.payerClientId === c.id)
  ?? (c.familyId ? families.find((f) => f.id === c.familyId) : undefined);

/** Les lignes du registre, triées par nom. */
export function lignesDesPayeurs(
  clients: readonly Client[], families: readonly Family[], aujourdhui: string,
): LigneDePayeur[] {
  return clients
    .filter(reglePourLesSiens)
    .map((c): LigneDePayeur => {
      const fam = foyerDuPayeur(c, families);
      const siens = fam
        ? clients
          .filter((m) => m.id !== c.id && m.familyId === fam.id && !m.archived)
          .map((m): SienDuPayeur => ({ id: m.id, nom: m.name, age: ageDe(m.birthday, aujourdhui) }))
          /* De l'aîné au plus jeune, les sans-âge en tête : une épouse, un
             membre adulte sans date, avant les enfants. */
          .sort((a, b) => (a.age === undefined ? -1 : b.age === undefined ? 1 : b.age - a.age) || a.nom.localeCompare(b.nom, 'fr'))
        : [];
      return {
        id: c.id,
        nom: c.name,
        civilite: c.civilite,
        phone: c.phone ?? '',
        email: (c.email ?? '').trim(),
        compte: !!(c.authUserId ?? '').trim(),
        foyerId: fam?.id,
        foyer: fam?.name ?? '',
        siens,
      };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Sans e-mail et sans compte : il ne peut pas encore ouvrir Ma Couronne sur les siens. */
export const sansPorteVersMaCouronne = (l: Pick<LigneDePayeur, 'email' | 'compte'>): boolean =>
  !l.compte && l.email === '';

/** Ce que dit la ligne, en un mot : pour la puce du registre. */
export const etatDuCompte = (l: Pick<LigneDePayeur, 'email' | 'compte'>): 'ouvert' | 'attendu' | 'sans-email' =>
  l.compte ? 'ouvert' : l.email ? 'attendu' : 'sans-email';
