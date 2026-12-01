/* LE PREMIER RENDEZ-VOUS D'UNE OFFRE, LU AU CATALOGUE — 1er décembre 2026.

   « Quel rendez-vous pour vos locks ? » (demande de Yéman). Chaque page
   d'offre pose près de son bouton ce qui aide à décider : le nom du premier
   rendez-vous, sa durée, son prix. Aucun de ces trois ne s'écrit dans le
   contenu : ils se lisent ici, au catalogue, à chaque construction, par la
   MÊME règle que la réservation (`prestationsReservables`). Un prix corrigé
   au Trône se corrige donc sur la page à la publication suivante, et un geste
   que la Maison a décoché ne se promet plus.

   TROIS FAÇONS DE LIRE (`PremierRendezVous`, contenu-types) :
     · `porte`   : la consultation de la porte (création, réparation, enfant).
                   Une seule, sinon rien : on ne choisit pas à sa place.
     · `geste`   : un geste nommé par son identifiant (la reprise des racines).
     · `famille` : toute une famille (les soins, la couleur), du plus court au
                   plus long, « dès » le moins cher.

   ET LES SOINS, UN PAR UN (`soinsPourLaPage`) : chaque soin qui se réserve en
   ligne, avec la phrase « À choisir quand » que la Maison a écrite dans sa
   fiche. Une fiche sans cette phrase garde son nom, sa durée et son prix.

   PUR : ni React, ni réseau, ni horloge. La description d'une fiche ne se lit
   qu'à la construction (l'agenda écrit dans la page est élagué) : rien d'ici
   n'entre dans le paquet du navigateur. */
import { nomEnFrancaisWa } from '../../shared/gestes-en-francais';
import { prestationsReservables, type AgendaDeLaMaison, type PrestationPublique } from './agenda';
import { estUnGesteDeLaCouleur } from './couleur-pure';
import { dureeDite } from './reservation-du-site-pure';
import type { Besoin, PremierRendezVous } from './contenu-types';

/** Ce que la page écrit du premier rendez-vous. `des` : le prix est un plancher (« dès »). */
export type PremierLu = { nom: string; fon: string; duree: string; prixXof: number; des: boolean };

/** La fiche telle que le catalogue la porte, avec ce que l'agenda de la page élague. */
type Fiche = PrestationPublique & { description?: string; enClair?: string; durationMaxMin?: number; dureeParLongueur?: Partial<Record<string, number>> };

const positifs = (o: unknown): number[] =>
  (o && typeof o === 'object' ? Object.values(o as Record<string, unknown>).map(Number).filter((n) => Number.isFinite(n) && n > 0) : []);

/** Le plus petit prix qu'une fiche puisse demander, et s'il y en a de plus
    grands : la grille au calibre, la grille par longueur, sinon son prix. */
export function plancherDe(s: Fiche): { xof: number; des: boolean } {
  if (s.hidePrice || s.priceMode === 'devis') return { xof: 0, des: false };
  const grilles = [...(s.tarifMode === 'calibre' ? positifs(s.priceFloors) : []), ...positifs(s.prixParLongueur)];
  const sien = Number(s.priceXof) > 0 ? Number(s.priceXof) : 0;
  const tous = [...grilles, ...(sien ? [sien] : [])];
  if (!tous.length) return { xof: 0, des: false };
  const bas = Math.min(...tous);
  return { xof: bas, des: s.priceMode === 'variable' || tous.some((n) => n > bas) || (s.paliersDeLocks ?? []).length > 0 };
}

/** La durée d'une fiche, et jusqu'où elle peut aller (une tête plus fournie, des locks plus longues). */
const bornesDe = (s: Fiche): [number, number] => {
  const mini = Number(s.durationMin) > 0 ? Number(s.durationMin) : 0;
  const maxi = Math.max(mini, Number(s.durationMaxMin) > 0 ? Number(s.durationMaxMin) : 0, ...positifs(s.dureeParLongueur));
  return [mini, maxi];
};
const dureeEntre = (mini: number, maxi: number): string =>
  (!mini ? '' : maxi > mini ? `de ${dureeDite(mini)} à ${dureeDite(maxi)}` : dureeDite(mini));

/** Les soins de la Maison se reconnaissent au NOM de leur famille (« LES
    SOINS »), jamais à son identifiant : la leçon du 17 septembre. */
const estLaFamilleDesSoins = (c: { label?: string; fon?: string }): boolean => /\bsoins\b/i.test(`${c.label ?? ''} ${c.fon ?? ''}`);
/** Un soin à montrer : ni apporté, ni en cure, ni un contrôle, ni Kids, et qui a un prix. */
const estUnSoinAMontrer = (s: Fiche): boolean =>
  !/avec votre (?:produit|couleur)|\bcure\b|contr[ôo]le|\bkids\b/i.test(s.name) && plancherDe(s).xof > 0;

const soinsReservables = (agenda: AgendaDeLaMaison): Fiche[] => {
  const familles = new Set(agenda.categories.filter(estLaFamilleDesSoins).map((c) => c.id));
  return (prestationsReservables(agenda, 'entretien') as Fiche[]).filter((s) => familles.has(s.categoryId) && estUnSoinAMontrer(s));
};
const couleursReservables = (agenda: AgendaDeLaMaison): Fiche[] =>
  (prestationsReservables(agenda, 'entretien') as Fiche[]).filter((s) => estUnGesteDeLaCouleur(s) && plancherDe(s).xof > 0 && !/\+|×/u.test(s.name));

/** Le premier rendez-vous d'une offre, ou `null` quand le catalogue ne le dit pas sans ambiguïté. */
export function premierRendezVous(agenda: AgendaDeLaMaison, besoin: Besoin, premier: PremierRendezVous): PremierLu | null {
  if (premier.lu === 'famille') {
    const items = premier.nom === 'soins' ? soinsReservables(agenda) : couleursReservables(agenda);
    if (!items.length) return null;
    const durees = items.flatMap(bornesDe).filter((n) => n > 0);
    const prix = items.map((s) => plancherDe(s).xof);
    return {
      nom: premier.nom === 'soins' ? 'Le soin de votre choix' : 'La couleur de votre choix', fon: '',
      duree: durees.length ? dureeEntre(Math.min(...durees), Math.max(...durees)) : '',
      prixXof: Math.min(...prix), des: true,
    };
  }
  const offertes = prestationsReservables(agenda, besoin) as Fiche[];
  const s = premier.lu === 'geste' ? offertes.find((x) => x.id === premier.id) : offertes.length === 1 ? offertes[0] : undefined;
  if (!s) return null;
  const { francais, fon } = nomEnFrancaisWa(s.name);
  const p = plancherDe(s);
  return { nom: francais, fon, duree: dureeEntre(...bornesDe(s)), prixXof: p.xof, des: p.des };
}

export type SoinDeLaPage = { id: string; nom: string; fon: string; quand: string; duree: string; prixXof: number; des: boolean };

/** « À choisir quand : vos cheveux sont secs… » : la phrase de la fiche, telle que la Maison l'a écrite. */
export function quandChoisir(description: string | undefined): string {
  const m = /À choisir quand\s*:\s*([^\n]+)/iu.exec(String(description ?? ''));
  if (!m) return '';
  const t = m[1].trim().replace(/\s+/g, ' ');
  if (!t) return '';
  const phrase = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…]$/u.test(phrase) ? phrase : `${phrase}.`;
}

/** Chaque soin qui se réserve en ligne, pour la page des soins : ceux dont la
    fiche dit quand les choisir d'abord, puis du moins cher au plus cher. */
export function soinsPourLaPage(agenda: AgendaDeLaMaison): SoinDeLaPage[] {
  return soinsReservables(agenda)
    .map((s) => {
      const { francais, fon } = nomEnFrancaisWa(s.name);
      const p = plancherDe(s);
      return { id: s.id, nom: francais, fon, quand: quandChoisir(s.description), duree: dureeEntre(...bornesDe(s)), prixXof: p.xof, des: p.des };
    })
    .sort((a, b) => Number(!a.quand) - Number(!b.quand) || a.prixXof - b.prixXof || a.nom.localeCompare(b.nom, 'fr'));
}
