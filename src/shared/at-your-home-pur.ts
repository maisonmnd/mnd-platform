import { estUneConsultation, fondeLaCouronne, racineOf } from './catalogue-pur';
import { exigeConsultation } from './qualification';

/* ══ MAISON MND AT YOUR HOME — 8 décembre 2026 ══════════════════════════
   « Créer le service à domicile du style Maison MND at your home. Les frais
   de déplacement sont de 15 000 F. Construire les services à la carte at
   your home. » (Yéman.) La Maison vient chez la cliente, avec les mêmes
   prestations à la carte qu'au salon, aux mêmes prix, plus le déplacement.

   CE QUI FAIT UN RENDEZ-VOUS À DOMICILE : le champ `Appointment.domicile`
   (posé par la fenêtre du rendez-vous, avec l'adresse), OU la prestation de
   déplacement dans ses `serviceIds`. L'un suffit : un rendez-vous relu
   depuis une base où seule la prestation a été posée se lit encore « chez
   elle ». Les deux s'écrivent ensemble depuis le Trône.

   LE PRIX VIENT DU CATALOGUE : la prestation `sv-at-your-home-deplacement`
   porte 15 000 F et se corrige au Catalogue ; `FRAIS_DE_DEPLACEMENT_XOF`
   n'est qu'un repli, pour un écran qui n'a pas encore le catalogue.

   LE NOM DE L'OFFRE est celui que la directrice lui donne, « Maison MND at
   your home » : il s'écrit au Trône et dans les messages. Le site public
   garde sa page « La Couronne à domicile » (revelateur/contenu.ts), qu'on ne
   touche pas ici.

   ENTRE SES REPÈRES ⟨at-your-home⟩, LE BLOC SE RECOPIE TEL QUEL dans les
   fonctions Edge qui lisent un rendez-vous (confirmation-rdv,
   whatsapp-automate, equipe-du-matin) : `node scripts/terminer-copie-
   serveur.mjs` le réécrit, la règle R8 de `verifie-les-douze-lunes` et le
   banc `verifie-at-your-home` confrontent les copies. Ni import ni magasin
   entre les repères. `prestationsALaCarteADomicile`, qui a besoin des
   familles du catalogue, vit en dehors du bloc : le Trône seul s'en sert. */

/* ⟨at-your-home⟩ */
/** La prestation de déplacement, telle que le catalogue la porte (HOME·DEP). */
export const SERVICE_DEPLACEMENT_ID = 'sv-at-your-home-deplacement';
/** La catégorie de l'offre, une racine du plateau, masquée du site et de Ma Couronne. */
export const CATEGORIE_AT_YOUR_HOME_ID = 'cat-at-your-home';
/** Le nom que la directrice donne à l'offre : celui du Trône et des messages. */
export const NOM_DE_L_OFFRE = 'Maison MND at your home';
/** Le repli quand le catalogue n'est pas là. Le prix VIENT du catalogue. */
export const FRAIS_DE_DEPLACEMENT_XOF = 15000;

/** Ce que le rendez-vous porte quand la Maison vient chez elle. */
export type DomicileDuRdv = { adresse?: string; note?: string };
/** Un rendez-vous tel qu'une fonction le lit : des champs encore incertains. */
export type RdvADomicile = { domicile?: unknown; serviceIds?: unknown } | null | undefined;

const idsDuRdv = (ids: unknown): string[] =>
  Array.isArray(ids) ? ids.map((x) => String(x ?? '')).filter(Boolean) : [];
const texteDuLieu = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** CHEZ ELLE ? Le drapeau `domicile` posé (un objet, même vide), ou la
    prestation de déplacement parmi ses prestations. */
export function estADomicile(rdv: RdvADomicile): boolean {
  if (!rdv) return false;
  if (rdv.domicile && typeof rdv.domicile === 'object') return true;
  return idsDuRdv(rdv.serviceIds).includes(SERVICE_DEPLACEMENT_ID);
}

/** Les prestations avec le déplacement, une seule fois, à la fin. Idempotent. */
export const avecLeDeplacement = (serviceIds: readonly string[]): string[] =>
  serviceIds.includes(SERVICE_DEPLACEMENT_ID) ? [...serviceIds] : [...serviceIds, SERVICE_DEPLACEMENT_ID];

/** Les prestations sans le déplacement. Idempotent. */
export const sansLeDeplacement = (serviceIds: readonly string[]): string[] =>
  serviceIds.filter((id) => id !== SERVICE_DEPLACEMENT_ID);

/** Une fiche cliente telle qu'on la reçoit : la fiche du Trône ne porte pas
    (encore) d'adresse, une ligne de base peut en porter une (`address`, ou
    `adresse`). On lit sans exiger. */
export type FicheADomicile = Readonly<Record<string, unknown>> | null | undefined;

/** L'ADRESSE OÙ LA MAISON VIENT : celle du rendez-vous, sinon celle de la
    fiche (`address`, ou `adresse`) quand elle en porte une. Vide sinon. */
export function adresseDuDomicile(rdv: RdvADomicile, client?: FicheADomicile): string {
  const d = rdv?.domicile as { adresse?: unknown } | null | undefined;
  const duRdv = d && typeof d === 'object' ? texteDuLieu(d.adresse) : '';
  if (duRdv) return duRdv;
  return texteDuLieu(client?.address) || texteDuLieu(client?.adresse);
}

/** « chez elle · <adresse> », ou « chez elle » sans adresse ; vide pour un
    rendez-vous à la Maison. C'est le mot des lignes du Trône et du matin. */
export function ditLeLieu(rdv: RdvADomicile, client?: FicheADomicile): string {
  if (!estADomicile(rdv)) return '';
  const adresse = adresseDuDomicile(rdv, client);
  return adresse ? `chez elle · ${adresse}` : 'chez elle';
}
/* ⟨/at-your-home⟩ */

type PrestationALaCarte = {
  id: string;
  categoryId: string;
  name?: string;
  priceMode?: 'fixe' | 'variable' | 'devis';
  hidePrice?: boolean;
  consultationAvant?: boolean;
  archived?: boolean;
  enabled?: boolean;
  includes?: readonly unknown[];
};
type CategorieALaCarte = { id: string; parentId?: string; produits?: boolean };

/** La Transformation (la décoloration), un atelier à elle depuis le 10 octobre 2026. */
const CATEGORIE_TRANSFORMATION = 'cat-transformation';

/** LES PRESTATIONS À LA CARTE À DOMICILE : ce qui se fait chez elle, aux
    prix du salon. On écarte ce qui exige la Maison ou un regard d'abord :
    une création (VÈKPÈ™), une transformation (la décoloration), une
    restauration ou un prix sur devis (exigeConsultation), un forfait (sa
    composition, pas lui), un produit, une formation, et le déplacement
    lui-même. Une archivée ne se vend plus nulle part. Dans le doute, on
    offre : tout ce qui n'exige pas de consultation reste. */
export function prestationsALaCarteADomicile<S extends PrestationALaCarte>(services: readonly S[], cats: readonly CategorieALaCarte[]): S[] {
  return services.filter((s) => {
    if (s.archived === true || s.enabled === false) return false;
    if (s.id === SERVICE_DEPLACEMENT_ID || s.categoryId === CATEGORIE_AT_YOUR_HOME_ID) return false;
    if (Array.isArray(s.includes) && s.includes.length > 0) return false;
    const racine = racineOf(cats, s.categoryId);
    if ((racine?.id ?? s.categoryId) === CATEGORIE_TRANSFORMATION) return false;
    if (racine?.produits || cats.find((c) => c.id === s.categoryId)?.produits) return false;
    if ((racine?.id ?? s.categoryId).startsWith('aca-')) return false;
    /* Une création (VÈKPÈ™), une restauration (FÍNFÍN™), un prix sur devis, le
       regard posé à la main : le juge de la qualification, le même que le site. */
    if (!estUneConsultation(s, cats) && exigeConsultation(s, [...cats])) return false;
    return true;
  });
}

/** Ce qu'on dit d'une prestation choisie qui ne se fait pas chez elle. */
export const raisonHorsDomicile = (s: PrestationALaCarte, cats: readonly CategorieALaCarte[]): string | null => {
  if (s.id === SERVICE_DEPLACEMENT_ID) return null;
  if (prestationsALaCarteADomicile([s], cats).length === 1) return null;
  if (Array.isArray(s.includes) && s.includes.length > 0) return 'un forfait se compose à la carte chez elle';
  if (fondeLaCouronne(s)) return 'une création se fait à la Maison';
  if ((racineOf(cats, s.categoryId)?.id ?? s.categoryId) === CATEGORIE_TRANSFORMATION) return 'une transformation se fait à la Maison';
  return 'ne se fait pas à domicile';
};
