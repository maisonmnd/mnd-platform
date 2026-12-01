/* ══ LA GAMME SORT DU STOCK — 1er décembre 2026 (audit du Trône, A11) ══════
   « La Gamme vendue par téléphone ne sort pas du stock » (audit, validé par
   Yéman) : un produit que la cliente ajoute sur la page « Régler » et paie
   en ligne restait en rayon. Seuls la Caisse, la fenêtre « Encaisser » et la
   remise d'une commande de la Boutique écrivaient la sortie (`venteGamme`),
   et la rupture ne se disait que dans Stock & Achats, que personne n'ouvre
   chaque jour.

   CE QUI EST DÉCIDÉ :
   · LA SORTIE SE FAIT UNE FOIS, QUAND LA PIÈCE QUI PORTE LE PRODUIT EST
     RÉGLÉE. La base l'écrit elle-même (0269, `la_gamme_sort_du_stock`) au
     moment où une facture passe « payée », par quelque porte que ce soit (la
     page « Régler », Le Sceau, le TPE de poche, MTN, FedaPay, le comptoir),
     même quand aucun Trône n'est ouvert. Le Trône garde ses gestes (la vente
     au comptoir sort à l'instant) et écrit LA MÊME LIGNE : un identifiant tiré
     de la pièce et du produit (`idDeLaSortieDeVente`), jamais un tirage. Deux
     chemins, un rejeu, deux postes : une seule sortie.
   · CE QUI RESTE À SORTIR d'une pièce réglée se mesure contre ce qui est
     déjà sorti sous son numéro (`aSortirDeLaPiece`) : la sortie que le
     comptoir a écrite avant 0269, sous un autre identifiant, compte aussi.
   · LA PAGE « RÉGLER » NE PROPOSE QUE CE QUI EST EN RAYON, au-dessus de son
     seuil (`seProposeEnLigne`, bloc ⟨la-gamme-en-rayon⟩, recopié dans
     `regler-la-seance`) : la dernière pièce reste au comptoir.
   · LE CONSEIL DU MATIN dit en une ligne la Gamme en rupture ou sous son
     seuil (`pointDuStockDuMatin`).

   Module PUR : ni magasin, ni Supabase, ni DOM (il entre aussi dans la
   fonction `conseil-du-matin`). */

/* ── L'identifiant de la sortie ─────────────────────────────────────────── */

export const PREFIXE_DE_LA_SORTIE_DE_VENTE = 'mvt-v-';

/** LA SORTIE D'UN PRODUIT VENDU SUR UNE PIÈCE : la même ligne, que la base
    ou le Trône l'écrive. Recopié dans 0269 (`'mvt-v-' || pièce || '-' || produit`). */
export const idDeLaSortieDeVente = (pieceId: string, produitId: string): string =>
  `${PREFIXE_DE_LA_SORTIE_DE_VENTE}${pieceId}-${produitId}`;

/** UNE VENTE DE PLUS SUR LA MÊME PIÈCE (« Encaisser » reprend la pièce du
    rituel pour un second règlement) : la première ligne libre, `…`, `…-2`,
    `…-3`. Le premier encaissement garde l'identifiant que la base
    connaît. Recopié dans 0269. */
export function idLibreDeLaSortie(pieceId: string, produitId: string, existe: (id: string) => boolean): string {
  const base = idDeLaSortieDeVente(pieceId, produitId);
  if (!existe(base)) return base;
  for (let k = 2; k < 1000; k += 1) {
    const id = `${base}-${k}`;
    if (!existe(id)) return id;
  }
  return `${base}-${Date.now()}`;
}

/** Un nombre lisible, sinon zéro (un texte numérique se lit, comme dans la base). */
export const nombreDeLaLigne = (v: unknown): number => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : NaN;
  return Number.isFinite(x) ? x : 0;
};

/** LES QUANTITÉS D'UNE PIÈCE, PAR PRODUIT : une sortie par produit, ses
    lignes réunies, arrondies comme `venteGamme` (`Math.round`). Un produit à
    zéro ou en dessous ne sort rien. */
export function quantitesParProduit(lignes: readonly { produitId?: unknown; qty?: unknown }[]): Map<string, number> {
  const brut = new Map<string, number>();
  for (const l of lignes ?? []) {
    if (!l || typeof l !== 'object') continue;
    const id = typeof l.produitId === 'string' ? l.produitId.trim() : '';
    if (!id) continue;
    brut.set(id, (brut.get(id) ?? 0) + nombreDeLaLigne(l.qty));
  }
  const rendu = new Map<string, number>();
  for (const [id, q] of brut) {
    const n = Math.round(q);
    if (n > 0) rendu.set(id, n);
  }
  return rendu;
}

/** CE QUI RESTE À SORTIR D'UNE PIÈCE RÉGLÉE : pour chaque produit, ce que la
    pièce porte moins ce qui est déjà sorti sous son numéro (ou sous
    l'identifiant de la pièce), jamais en dessous de zéro. `dejaSorti` : en
    unités positives. La règle de 0269. */
export function aSortirDeLaPiece(
  lignes: readonly { produitId?: unknown; qty?: unknown }[],
  dejaSorti: ReadonlyMap<string, number>,
): Map<string, number> {
  const rendu = new Map<string, number>();
  for (const [id, voulu] of quantitesParProduit(lignes)) {
    const manque = voulu - Math.max(0, dejaSorti.get(id) ?? 0);
    if (manque > 0) rendu.set(id, manque);
  }
  return rendu;
}

/** LA PIÈCE QUI FAIT SORTIR SA GAMME : une facture qui DEVIENT « payée »
    (posée réglée, ou qui ne l'était pas), hors Boutique (son stock sort à la
    remise, par « Remise faite »). La condition du déclencheur de 0269. */
export function laPieceFaitSortir(
  avant: { status?: unknown } | null | undefined,
  apres: { kind?: unknown; status?: unknown; boutique?: unknown } | null | undefined,
): boolean {
  if (!apres) return false;
  if ((apres.kind === undefined || apres.kind === null ? 'facture' : String(apres.kind)) !== 'facture') return false;
  if (apres.status !== 'payée') return false;
  if (avant && avant.status === 'payée') return false;
  if (apres.boutique && typeof apres.boutique === 'object' && !Array.isArray(apres.boutique)) return false;
  return true;
}

/* ── En rayon ───────────────────────────────────────────────────────────── */

/* ⟨la-gamme-en-rayon⟩ */
/** Le seuil d'un produit de la Gamme sans fiche : celui de l'ancien compteur
    (`SEUIL_SANS_FICHE`, le-stock-pur ; le banc les compare). */
export const SEUIL_DE_LA_GAMME_SANS_FICHE = 3;
/** Leur réserve se compte chez elles (`CATEGORIES_SANS_FICHE`, stock.ts) :
    l'ancien compteur seul, sans seuil, et jamais au Conseil du matin. */
export const CATEGORIES_HORS_DU_STOCK: readonly string[] = ['attentions'];

export type ProduitEnRayon = { id: string; stock?: unknown; categoryId?: unknown };
export type FicheEnRayon = { id: string; branchId?: unknown; catalogProductId?: unknown; actif?: unknown; seuilAlerte?: unknown; stockCible?: unknown };
export type MouvementEnRayon = { produitId?: unknown; quantite?: unknown };
export type EtatEnRayon = 'en_rayon' | 'sous_le_seuil' | 'rupture' | 'non_suivi';
export type EnRayon = { id: string; stock: number; seuil: number; etat: EtatEnRayon; horsDuStock?: boolean };

const nombreEnRayon = (v: unknown): number => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : NaN;
  return Number.isFinite(x) ? x : 0;
};

/** CE QUE LA MAISON A EN RAYON, produit par produit : la règle de
    `lignesDuStock` (le-stock-pur). Avec ses fiches actives de la maison : la
    somme de leur journal et de leurs seuils ; sans : l'ancien compteur
    (le miroir) et le seuil de l'ancien compteur. Une fiche « 0, prévenir à 0,
    racheter jusqu'à 0 » n'est pas suivie. */
export function laGammeEnRayon(o: {
  produits: readonly ProduitEnRayon[];
  fiches: readonly FicheEnRayon[];
  mouvements: readonly MouvementEnRayon[];
  branchId: string;
}): Map<string, EnRayon> {
  const parFiche = new Map<string, number>();
  for (const m of o.mouvements ?? []) {
    const id = String(m?.produitId ?? '');
    if (id) parFiche.set(id, (parFiche.get(id) ?? 0) + nombreEnRayon(m.quantite));
  }
  const rendu = new Map<string, EnRayon>();
  for (const p of o.produits ?? []) {
    if (!p || !p.id) continue;
    const compteur = Math.round(nombreEnRayon(p.stock) * 1000) / 1000;
    if (CATEGORIES_HORS_DU_STOCK.includes(String(p.categoryId ?? ''))) {
      rendu.set(p.id, { id: p.id, stock: compteur, seuil: 0, etat: compteur > 0 ? 'en_rayon' : 'rupture', horsDuStock: true });
      continue;
    }
    const siennes = (o.fiches ?? []).filter((f) => !!f && String(f.catalogProductId ?? '') === p.id && !!f.actif && String(f.branchId ?? '') === o.branchId);
    const stock = siennes.length
      ? Math.round(siennes.reduce((t, f) => t + (parFiche.get(f.id) ?? 0), 0) * 1000) / 1000
      : compteur;
    const seuil = siennes.length ? siennes.reduce((t, f) => t + nombreEnRayon(f.seuilAlerte), 0) : SEUIL_DE_LA_GAMME_SANS_FICHE;
    const cible = siennes.reduce((t, f) => t + nombreEnRayon(f.stockCible), 0);
    const etat: EtatEnRayon = siennes.length && stock === 0 && seuil === 0 && cible === 0 ? 'non_suivi'
      : stock <= 0 ? 'rupture'
        : stock <= seuil ? 'sous_le_seuil'
          : 'en_rayon';
    rendu.set(p.id, { id: p.id, stock, seuil, etat });
  }
  return rendu;
}

/** LA PAGE « RÉGLER » NE PROPOSE QUE CE QUI EST EN RAYON, au-dessus de son
    seuil : au seuil ou en dessous, la dernière pièce reste au comptoir. */
export const seProposeEnLigne = (e: EnRayon | null | undefined): boolean => !!e && e.etat === 'en_rayon';
/* ⟨/la-gamme-en-rayon⟩ */

/* ── Le point du Conseil du matin ───────────────────────────────────────── */

/** Ce que la fonction `conseil-du-matin` lit de la Gamme : le nom du produit
    (celui du catalogue, jamais une donnée de cliente) et son état. */
export type GammeDuMatin = { nom: string; etat: EtatEnRayon; horsDuStock?: boolean };

/** Au-delà, les noms se comptent. */
export const NOMS_DU_MATIN_AU_PLUS = 3;

/** Un nom de produit propre pour la page : une ligne, quarante signes au plus. */
export function nomDuProduitDit(nom: unknown): string {
  const n = String(nom ?? '').replace(/\s+/g, ' ').trim();
  return n.length > 40 ? `${n.slice(0, 39).trim()}…` : n;
}

const listeDite = (noms: readonly string[]): string => {
  const vus = noms.slice(0, NOMS_DU_MATIN_AU_PLUS);
  const reste = noms.length - vus.length;
  if (reste > 0) return `${vus.join(', ')} et ${reste === 1 ? 'un autre' : `${reste} autres`}`;
  return vus.length > 1 ? `${vus.slice(0, -1).join(', ')} et ${vus[vus.length - 1]}` : vus.join('');
};

/** LA GAMME EN UNE LIGNE, CHAQUE MATIN, tant qu'un produit est en rupture ou
    sous son seuil : en alerte s'il y a une rupture. Rien quand tout est en
    rayon, ni pour un produit non suivi ou hors du stock (les attentions). */
export function pointDuStockDuMatin(lignes: readonly GammeDuMatin[] | null | undefined): { texte: string; ton: 'alerte' | 'attention' } | null {
  const tri = (etat: EtatEnRayon): string[] => [...new Set((lignes ?? [])
    .filter((l) => !!l && l.etat === etat && !l.horsDuStock)
    .map((l) => nomDuProduitDit(l.nom))
    .filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'fr'));
  const rupture = tri('rupture');
  const seuil = tri('sous_le_seuil');
  if (!rupture.length && !seuil.length) return null;
  const produits = (n: number): string => (n === 1 ? 'un produit' : `${n} produits`);
  const sousLeSeuil = (n: number, apres: boolean): string => (n === 1
    ? `${apres ? 'un' : 'un produit'} sous son seuil`
    : `${apres ? n : `${n} produits`} sous leur seuil`);
  const parts = [
    rupture.length ? `${produits(rupture.length)} en rupture (${listeDite(rupture)})` : '',
    seuil.length ? `${sousLeSeuil(seuil.length, rupture.length > 0)} (${listeDite(seuil)})` : '',
  ].filter(Boolean);
  return {
    texte: `La Gamme : ${parts.join(' et ')}, à racheter dans Stock & Achats.`,
    ton: rupture.length ? 'alerte' : 'attention',
  };
}
