/* ══ LA CENTRALE D'ACHAT — LES CATALOGUES, LUS ET RANGÉS — 29 novembre 2026 ══
   La règle est dans `centrale-catalogue-pur.ts`. Ici : le dépôt du document
   (le compartiment du fil, comme les photos d'achat), le rendu des pages d'un
   PDF en images (pdfjs, comme « Signer un PDF »), le texte d'un tableur
   (fflate), l'appel à Claude par la porte `ia-maison`, puis les brouillons.

   UN BROUILLON N'EST RIEN TANT QU'ON NE L'APPROUVE PAS. Il devient une offre
   sur une fiche existante (« Lier l'offre ») ou une fiche neuve et son offre
   (« Créer la fiche »), par les portes de `centrale.ts` et `stock.ts`, qui
   refusent un emballage qu'on ne sait pas convertir. */
import { uid } from './store';
import { deposerFichier } from './fil';
import { demandeAClaude, photoPourClaude } from './ia-maison';
import type { ImageIa } from './ia-maison-pur';
import { produitsStockStore, creerProduitStock, type FamilleProduit } from './stock';
import {
  documentsAchatStore, brouillonsAchatStore, poserOffre,
  type DocumentAchat, type BrouillonAchat,
} from './centrale';
import {
  CHANTIER_DU_CATALOGUE, PAGES_MAX, consigneDuCatalogue, SCHEMA_DU_CATALOGUE, lisLeCatalogue, usageDuCatalogue,
  emballageDuBrouillon, chainesPartagees, lignesDeLaFeuille, texteBorne,
} from './centrale-catalogue-pur';
import { aCompleter } from './centrale-d-achat-pur';

type Reponse = { ok: true; id?: string; dit?: string } | { ok: false; erreur: string };

export const typeDuFichier = (f: File): DocumentAchat['type'] | null => {
  const n = f.name.toLowerCase();
  if (f.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (f.type.startsWith('image/')) return 'image';
  if (n.endsWith('.xlsx') || n.endsWith('.csv') || n.endsWith('.txt') || f.type === 'text/csv' || f.type.includes('spreadsheetml')) return 'tableur';
  return null;
};

/** Les premières pages d'un PDF, en images pour Claude. */
export async function pagesDuPdf(f: File, max = PAGES_MAX): Promise<{ images: { base64: string; mime: string }[]; pages: number }> {
  const [pdfjs, travailleur] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = travailleur.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
  try {
    const images: { base64: string; mime: string }[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
      const page = await doc.getPage(i);
      const v1 = page.getViewport({ scale: 1 });
      const vue = page.getViewport({ scale: Math.min(2.5, 1500 / v1.width) });
      const c = document.createElement('canvas');
      c.width = Math.floor(vue.width); c.height = Math.floor(vue.height);
      const x = c.getContext('2d');
      if (!x) continue;
      x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: x, viewport: vue }).promise;
      const url = c.toDataURL('image/jpeg', 0.85);
      images.push({ base64: url.slice(url.indexOf(',') + 1), mime: 'image/jpeg' });
    }
    return { images, pages: doc.numPages };
  } finally { void doc.destroy(); }
}

/** Le texte d'un tableur : CSV ou texte tels quels ; un classeur Excel, sa
    première feuille, cellules séparées par des tabulations. */
export async function texteDuTableur(f: File): Promise<string> {
  if (!f.name.toLowerCase().endsWith('.xlsx') && !f.type.includes('spreadsheetml')) return f.text();
  const { unzipSync, strFromU8 } = await import('fflate');
  const fichiers = unzipSync(new Uint8Array(await f.arrayBuffer()));
  const partagees = fichiers['xl/sharedStrings.xml'] ? chainesPartagees(strFromU8(fichiers['xl/sharedStrings.xml'])) : [];
  const feuille = Object.keys(fichiers).filter((k) => k.startsWith('xl/worksheets/sheet') && k.endsWith('.xml')).sort()[0];
  if (!feuille) return '';
  return lignesDeLaFeuille(strFromU8(fichiers[feuille]), partagees).map((l, i) => `ligne ${i + 1}\t${l}`).join('\n');
}

export type DepotDuCatalogue = { branchId: string; nom: string; fournisseurId?: string; fichier?: File; texte?: string; url?: string; date: string };

/** DÉPOSER : le fichier va au compartiment, le document naît « à lire ». */
export async function deposerLeCatalogue(d: DepotDuCatalogue): Promise<Reponse> {
  const type: DocumentAchat['type'] | null = d.fichier ? typeDuFichier(d.fichier) : d.url ? 'lien' : d.texte ? 'tableur' : null;
  if (!type) return { ok: false, erreur: d.fichier ? 'Ce format ne se lit pas ici : un PDF, une image, un tableur (.xlsx, .csv), ou un texte collé.' : 'Choisissez un fichier, collez un texte ou un lien.' };
  if (type === 'lien' && !/^https:\/\//.test(d.url ?? '')) return { ok: false, erreur: 'Un lien commence par https://.' };
  let chemin: string | undefined;
  if (d.fichier) {
    const pj = await deposerFichier(d.branchId, d.fichier, 'catalogue');
    if (!pj) return { ok: false, erreur: 'Le fichier n’a pas pu être déposé : vérifiez la connexion et réessayez.' };
    chemin = pj.chemin;
  }
  const id = `doc-${uid()}`;
  documentsAchatStore.set((prev) => [...prev, {
    id, branchId: d.branchId, type, nom: d.nom.trim() || d.fichier?.name || d.url || 'Texte collé',
    ...(d.fournisseurId ? { fournisseurId: d.fournisseurId } : {}), ...(chemin ? { chemin } : {}), ...(d.url ? { url: d.url } : {}),
    date: d.date, etat: 'a_lire',
  }]);
  return { ok: true, id };
}

/** FAIRE LIRE : les pages ou le texte partent à Claude, ses produits
    reviennent en brouillons « à relire ». Le document dit ce qui s'est
    passé, réussi ou non. */
export async function faireLireLeCatalogue(docId: string, source: { fichier?: File; texte?: string }, ctx: { fournisseurNom?: string }): Promise<Reponse> {
  const doc = documentsAchatStore.get().find((x) => x.id === docId);
  if (!doc) return { ok: false, erreur: 'Document introuvable.' };
  const fiches = produitsStockStore.get().filter((p) => p.branchId === doc.branchId && p.actif).map((p) => ({ id: p.id, nom: p.nom }));
  let images: ImageIa[] = []; let texte = ''; let coupe = false; let pages = 0;
  try {
    if (source.fichier && doc.type === 'pdf') { const r = await pagesDuPdf(source.fichier); images = r.images; pages = r.pages; }
    else if (source.fichier && doc.type === 'image') images = [await photoPourClaude(source.fichier)];
    else if (source.fichier && doc.type === 'tableur') { const t = texteBorne(await texteDuTableur(source.fichier)); texte = t.texte; coupe = t.coupe; }
    else if (source.texte) { const t = texteBorne(source.texte); texte = t.texte; coupe = t.coupe; }
  } catch (e) {
    return marque(docId, 'erreur', `Le document n’a pas pu être ouvert : ${String((e as Error)?.message ?? e)}`);
  }
  if (!images.length && !texte.trim()) return marque(docId, 'erreur', 'Rien à lire dans ce document.');
  const avecPages = images.length > 0;
  const r = await demandeAClaude<unknown>({
    chantier: CHANTIER_DU_CATALOGUE, usage: usageDuCatalogue(avecPages),
    systeme: consigneDuCatalogue({ fiches, fournisseur: ctx.fournisseurNom, nature: avecPages ? 'pages' : 'texte' }),
    messages: [{ role: 'user', content: avecPages ? `Voici ${images.length === 1 ? 'la page' : `les ${images.length} premières pages`} du document « ${doc.nom} ». Rends chaque produit, rien de plus.` : `Voici le texte du document « ${doc.nom} ».\n\n${texte}` }],
    ...(avecPages ? { images } : {}), schema: SCHEMA_DU_CATALOGUE, maxTokens: 4000,
  });
  if (!r.ok) return marque(docId, 'erreur', r.message);
  const lu = lisLeCatalogue(r.data, docId);
  const neufs: BrouillonAchat[] = lu.brouillons.map((b) => ({ ...b, id: `brl-${uid()}`, branchId: doc.branchId, etat: 'a_relire' }));
  brouillonsAchatStore.set((prev) => [...prev, ...neufs]);
  const suite = [
    `${neufs.length} produit${neufs.length > 1 ? 's' : ''} lu${neufs.length > 1 ? 's' : ''}`,
    pages > images.length ? `${images.length} pages sur ${pages} : redéposez la suite pour la lire` : '',
    coupe ? 'texte coupé : la fin n’a pas été lue' : '',
    ...lu.remarques,
  ].filter(Boolean).join(' · ');
  return marque(docId, neufs.length ? 'lu' : 'erreur', neufs.length ? suite : `Aucun produit lu. ${lu.remarques.join(' ')}`.trim());
}

function marque(docId: string, etat: DocumentAchat['etat'], dit: string): Reponse {
  documentsAchatStore.set((prev) => prev.map((d) => (d.id === docId ? { ...d, etat, dit } : d)));
  return etat === 'erreur' ? { ok: false, erreur: dit } : { ok: true, dit };
}

/** Compléter un champ qu'un document ne disait pas : la source dit « saisi ». */
export function completerLeBrouillon(id: string, champ: 'prix' | 'devise' | 'emballage' | 'quantiteParColis' | 'uniteStock' | 'moq' | 'poids', valeur: string | number | null): void {
  brouillonsAchatStore.set((prev) => prev.map((b) => (b.id === id ? {
    ...b, [champ]: valeur === null || valeur === '' ? { valeur: null, source: null } : { valeur, source: 'saisi au Trône' },
  } : b)));
}

export type Approbation = { mode: 'lier'; ficheId: string } | { mode: 'creer'; famille: FamilleProduit; unite?: string };

/** APPROUVER UN BROUILLON : l'offre naît, sur la fiche choisie ou sur une
    fiche neuve. Rien ne passe tant qu'il manque l'essentiel. */
export function approuverLeBrouillon(id: string, a: Approbation, ctx: { fournisseurId?: string; date: string; poidsRequis: boolean }): Reponse {
  const b = brouillonsAchatStore.get().find((x) => x.id === id);
  if (!b) return { ok: false, erreur: 'Brouillon introuvable.' };
  if (b.etat !== 'a_relire') return { ok: false, erreur: 'Ce brouillon est déjà traité.' };
  if (!ctx.fournisseurId) return { ok: false, erreur: 'Le document n’a pas de fournisseur : choisissez-le d’abord.' };
  const manque = aCompleter(b, { poidsRequis: ctx.poidsRequis });
  if (manque.length) return { ok: false, erreur: `Il manque ${manque.join(', ')}.` };
  const emballage = emballageDuBrouillon(b);
  if (!emballage) return { ok: false, erreur: 'L’emballage n’est pas complet.' };
  let ficheId: string;
  if (a.mode === 'lier') ficheId = a.ficheId;
  else {
    const unite = a.unite || b.uniteStock?.valeur || emballage.contient[emballage.contient.length - 1]?.unite || emballage.unite;
    const c = creerProduitStock(b.branchId, { nom: b.nom.valeur ?? 'Produit', famille: a.famille, unite, fournisseurId: ctx.fournisseurId }, 0, ctx.date);
    if (!c.ok || !c.id) return { ok: false, erreur: c.erreur ?? 'La fiche n’a pas pu naître.' };
    ficheId = c.id;
    const attrs = Object.fromEntries(Object.entries(b.attributs).filter(([, v]) => v.valeur != null).map(([k, v]) => [k, v.valeur as string]));
    if (Object.keys(attrs).length) produitsStockStore.set((prev) => prev.map((p) => (p.id === ficheId ? { ...p, attributs: attrs } : p)));
  }
  const o = poserOffre(b.branchId, {
    produitId: ficheId, fournisseurId: ctx.fournisseurId, reference: b.reference.valeur ?? undefined, emballage,
    prixColis: b.prix.valeur ?? 0, devise: b.devise.valeur ?? 'XOF', moq: b.moq.valeur ?? undefined,
    poidsColisKg: b.poids?.valeur ?? undefined, delaiJours: b.delaiJours?.valeur ?? undefined, dateDevis: ctx.date, sourceId: b.documentId,
  });
  if (!o.ok) return { ok: false, erreur: o.erreur };
  brouillonsAchatStore.set((prev) => prev.map((x) => (x.id === id ? { ...x, etat: a.mode === 'lier' ? 'lie' : 'cree', ficheId, offreId: o.id } : x)));
  return { ok: true, id: o.id };
}

export function ecarterLeBrouillon(id: string): void {
  brouillonsAchatStore.set((prev) => prev.map((b) => (b.id === id && b.etat === 'a_relire' ? { ...b, etat: 'ecarte' } : b)));
}
