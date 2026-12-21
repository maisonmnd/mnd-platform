import { useMemo } from 'react';
import { appointmentsStore, type Appointment } from './agenda';
import { garantitLaCategorie, CATEGORIE_DES_ATTENTIONS } from './attentions';
import { productsStore } from './catalog';
import {
  empreinteDesPlats, lignesDeRepas, reglagesLus,
  type ArticleDuMenu, type Maintenant, type ReglagesDesRepas, type SourceDuRepas, type SuiviDuRepas,
} from './repas-pur';
import { createStore, uid, useStore } from './store';
import { bindDocument } from './sync';

/* ══ LES REPAS ET BOISSONS, LEUR MAGASIN — 21 décembre 2026 ════════════════
   Les règles sont dans `repas-pur.ts`. Ici, le réglage (un document, une case
   par maison) et les gestes qui écrivent sur le rendez-vous.

   LES ARTICLES SONT DES PRODUITS DE LA CATÉGORIE « LES ATTENTIONS » : fermée
   aux vitrines, jamais proposée avec la Gamme, et hors du journal de stock au
   Trône comme en base (0269). Leur réserve est le compteur du produit, que la
   Caisse baisse à la vente. Rien à changer au serveur. */

export type DocumentDesRepas = Record<string, Partial<ReglagesDesRepas>>;
export const repasStore = createStore<DocumentDesRepas>('mnd_repas', {});
bindDocument(repasStore, 'mnd_repas');

export const reglagesDesRepas = (branchId: string): ReglagesDesRepas => reglagesLus(repasStore.get()[branchId]);
export function useReglagesDesRepas(branchId: string): ReglagesDesRepas {
  const [doc] = useStore(repasStore);
  return reglagesLus(doc[branchId]);
}
/** Les plats du traiteur n'ont pas de réserve : leur compteur à zéro ne sonne
    jamais « rupture » (la cloche, l'agent du stock). Toutes branches réunies,
    comme les produits. */
export function usePlatsDuTraiteur(): ReadonlySet<string> {
  const [doc] = useStore(repasStore);
  return useMemo(() => new Set(Object.values(doc).flatMap((r) => reglagesLus(r).menu.filter((a) => a.source === 'traiteur').map((a) => a.id))), [doc]);
}
export const ecrisLesReglages = (branchId: string, patch: Partial<ReglagesDesRepas>): void =>
  repasStore.set((prev) => ({ ...prev, [branchId]: { ...reglagesLus(prev[branchId]), ...patch } }));

/** L'heure de la Maison : celle du poste, comme `todayISO`. */
export function maintenantIci(d = new Date()): Maintenant {
  const p = (n: number) => String(n).padStart(2, '0');
  return { jour: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, heure: `${p(d.getHours())}:${p(d.getMinutes())}` };
}

export type SaisieDUnArticle = { id?: string; nom: string; source: SourceDuRepas; prixXof: number; coutXof: number; reserve: number };

/** Un article du menu : son produit (nom, prix, réserve) et sa ligne au menu. */
export function enregistreLArticle(branchId: string, a: SaisieDUnArticle): void {
  garantitLaCategorie();
  const id = a.id ?? `prod-repas-${uid()}`;
  const champs = { name: a.nom.trim(), priceXof: Math.max(0, Math.round(a.prixXof)), stock: a.source === 'place' ? Math.round(a.reserve) : 0 };
  productsStore.set((prev) => (prev.some((p) => p.id === id)
    ? prev.map((p) => (p.id === id ? { ...p, ...champs } : p))
    : [...prev, { id, categoryId: CATEGORIE_DES_ATTENTIONS, ...champs, order: prev.reduce((m, p) => Math.max(m, p.order ?? 0), 0) + 1 }]));
  const menu = reglagesDesRepas(branchId).menu;
  const ligne: ArticleDuMenu = { id, source: a.source, coutXof: Math.max(0, Math.round(a.coutXof)), actif: menu.find((x) => x.id === id)?.actif ?? true };
  ecrisLesReglages(branchId, { menu: menu.some((x) => x.id === id) ? menu.map((x) => (x.id === id ? ligne : x)) : [...menu, ligne] });
}

/** Retiré de la carte ou remis : jamais effacé, les commandes le nomment encore. */
export const basculeLArticle = (branchId: string, id: string): void =>
  ecrisLesReglages(branchId, { menu: reglagesDesRepas(branchId).menu.map((a) => (a.id === id ? { ...a, actif: !a.actif } : a)) });

const suis = (apptId: string, patch: (s: SuiviDuRepas, a: Appointment) => SuiviDuRepas): void =>
  appointmentsStore.set((prev) => prev.map((a) => (a.id === apptId ? { ...a, repas: patch(a.repas ?? {}, a) } : a)));

const empreinteDe = (a: Appointment, heure: string): string => empreinteDesPlats({
  jour: a.date, heure, plats: lignesDeRepas(a.gamme, reglagesDesRepas(a.branchId).menu).plats, note: a.repas?.note,
});
const ici = (): string => new Date().toISOString();

export const leTraiteurAccepte = (id: string, heure: string): void =>
  suis(id, (s, a) => ({ ...s, refus: undefined, accord: { le: ici(), pour: empreinteDe(a, heure) } }));
export const leTraiteurRefuse = (id: string, heure: string): void =>
  suis(id, (s, a) => ({ ...s, accord: undefined, refus: { le: ici(), pour: empreinteDe(a, heure) } }));
export const laListeEstPartie = (id: string, heure: string): void =>
  suis(id, (s, a) => ({ ...s, envoi: { le: ici(), pour: empreinteDe(a, heure) } }));
export const leRepasEstRecu = (id: string): void => suis(id, (s) => ({ ...s, recuLe: ici() }));
export const leTraiteurAFaitDefaut = (id: string): void => suis(id, (s) => ({ ...s, defautLe: ici() }));
export const leRepasEstServi = (id: string): void => suis(id, (s) => ({ ...s, serviLe: ici() }));
export const leRepasEstRembourse = (id: string): void => suis(id, (s) => ({ ...s, rembourseLe: ici() }));
