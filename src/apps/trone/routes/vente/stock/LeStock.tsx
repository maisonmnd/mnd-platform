/* ══ LE STOCK — l'onglet simplifié — 1er décembre 2026 ═════════════════════
   « Revisite l'UI stock achat de inventaire, gamme, à revisiter complètement »
   (Yéman). Maquette P1M8MT7L6FrNnvea6qftET, puis « construis ».

   LE MÊME PLAN QUE LES ACHATS : trois chiffres, une ligne par produit avec
   son état en mots et un bouton, une fiche en blocs, « Plus » pour le reste.
   UNE SEULE LISTE remplace La Gamme et la Vue d'ensemble : trois rayons (à
   vendre, pour les soins, le matériel), un produit vendu n'y vit qu'une fois.

   CET ÉCRAN NE CALCULE RIEN : les lignes, l'état et « À regarder » viennent de
   `le-stock-pur`, les gestes de `stock.ts` (le journal reste la seule porte). */
import { useMemo, useState } from 'react';
import { Button, Field, Input, Modal, Select, demande, refus, toast } from '../../../../../ds/components';
import { prestationRepond } from '../../../../../shared/recherche';
import { uid } from '../../../../../shared/store';
import { categoriesStore, productsStore, type CatalogCategory } from '../../../../../shared/catalog';
import {
  assureLaFiche, bougerStockGamme, creerProduitStock, ecrireMouvements, produitsStockStore, reappro, useFournisseurs,
  type FamilleProduit,
} from '../../../../../shared/stock';
import {
  GROUPES_DITS, ORDRE_DES_RAYONS, RAYONS, etatDeLaLigne, margeDeLaLigne, pointsARegarder, valeurEnRayon,
  type LigneDuStock, type PointARegarder, type Rayon,
} from '../../../../../shared/le-stock-pur';
import FicheDuStock from './FicheDuStock';
import Historique from './Historique';
import { LaGammeAuBonMomentDuMois } from './LaGammeAuBonMoment';
import { Etat, Jauge, estLigneFondatrice, jour, mettreEnVente, nombre, quantiteDite, useLeStock, type LeStockLu } from './stock-ui';

export type VueDuStock =
  | { t: 'liste' } | { t: 'fiche'; cle: string; ficheId?: string } | { t: 'regard' }
  | { t: 'lignes' } | { t: 'historique'; ficheId?: string } | { t: 'desactivees' };

const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;

/** Monter ou descendre un produit dans sa ligne de la Gamme : les deux voisins
    échangent leur rang. C'est ce même `order` que lisent la caisse et la
    vitrine ; le catalogue et le stock le suivent aussitôt. */
const deplacerDansLaGamme = (id: string, sens: -1 | 1): void => {
  productsStore.set((prev) => {
    const produit = prev.find((p) => p.id === id);
    if (!produit) return prev;
    const famille = prev.filter((p) => p.categoryId === produit.categoryId).sort((a, b) => a.order - b.order);
    const i = famille.findIndex((p) => p.id === id);
    const autre = famille[i + sens];
    if (!autre) return prev;
    return prev.map((p) => (p.id === id ? { ...p, order: autre.order } : p.id === autre.id ? { ...p, order: produit.order } : p));
  });
};

/* ═══════════ L'ONGLET ═══════════ */

export default function LeStock({ onAchats, onCompter, onEquipements }: {
  onAchats: () => void; onCompter: (cles: string[]) => void; onEquipements: () => void;
}) {
  const s = useLeStock();
  const [vue, setVue] = useState<VueDuStock>({ t: 'liste' });
  const [rayon, setRayon] = useState<Rayon>('vendre');
  const [q, setQ] = useState('');
  const points = useMemo(() => pointsARegarder(s.lignes), [s.lignes]);
  const retour = () => setVue({ t: 'liste' });

  if (vue.t === 'fiche') {
    return (
      <FicheDuStock
        key={`${vue.cle}#${vue.ficheId ?? ''}`} cle={vue.cle} ficheId={vue.ficheId} s={s}
        onRetour={vue.ficheId ? () => setVue({ t: 'fiche', cle: vue.cle }) : retour}
        ouvrir={setVue} onCompter={onCompter}
      />
    );
  }
  if (vue.t === 'regard') {
    return <ARegarder s={s} points={points} onRetour={retour} ouvrir={setVue} onCompter={onCompter} chercher={(nom) => { setRayon('vendre'); setQ(nom); retour(); }} />;
  }
  if (vue.t === 'lignes') return <LignesDeLaGamme s={s} onRetour={retour} />;
  if (vue.t === 'historique') return <Historique s={s} ficheId={vue.ficheId} onRetour={retour} />;
  if (vue.t === 'desactivees') return <FichesDesactivees s={s} onRetour={retour} />;
  return <Liste s={s} points={points} rayon={rayon} setRayon={setRayon} q={q} setQ={setQ} ouvrir={setVue} onAchats={onAchats} onEquipements={onEquipements} />;
}

/* ═══════════ LA LISTE ═══════════ */

function Liste({ s, points, rayon, setRayon, q, setQ, ouvrir, onAchats, onEquipements }: {
  s: LeStockLu; points: PointARegarder[]; rayon: Rayon; setRayon: (r: Rayon) => void; q: string; setQ: (q: string) => void;
  ouvrir: (v: VueDuStock) => void; onAchats: () => void; onEquipements: () => void;
}) {
  const { lignes, f } = s;
  const [nouveau, setNouveau] = useState(false);
  const valeur = valeurEnRayon(lignes);
  /* Le même compte que la tuile « À racheter » des Achats : une seule règle. */
  const aRacheter = useMemo(
    () => [...reappro(s.fiches, s.mouvements, s.branch.id).values()].reduce((t, l) => t + l.length, 0),
    [s.fiches, s.mouvements, s.branch.id],
  );
  const nPoints = points.reduce((t, p) => t + (p.cle === 'vendu_a_zero' ? p.lignes.length : 1), 0);
  const duRayon = lignes.filter((l) => l.rayon === rayon && prestationRepond(l.nom, q));
  const groupes = useMemo(() => {
    const g = new Map<string, LigneDuStock[]>();
    for (const l of duRayon) g.set(l.groupe, [...(g.get(l.groupe) ?? []), l]);
    return [...g.entries()];
  }, [duRayon]);
  const titreDuGroupe = (cle: string): { titre: string; sous?: string } => {
    if (rayon !== 'vendre') return { titre: GROUPES_DITS[cle] ?? 'Autres' };
    if (!cle) return { titre: 'Pas encore à la caisse', sous: 'en stock, sans prix de vente' };
    const c = s.categories.find((x) => x.id === cle);
    return { titre: c?.fon ?? 'Autres produits', sous: c?.label };
  };

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Voici votre stock.</p>
        <Button variant="copper" onClick={() => setNouveau(true)}>Ajouter un produit</Button>
      </div>
      <div className="trv-ach-tuiles">
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">À vendre en rayon</span>
          <span className="trv-ach-tuile__chiffre">{f(valeur.xof)}</span>
          <span className="trv-ach-tuile__dit">{valeur.produits ? `${pluriel(valeur.produits, 'produit')} en stock, au prix de vente` : 'Rien en rayon.'}</span>
        </div>
        <div className={`trv-ach-tuile${aRacheter ? ' trv-stk-tuile--alerte' : ''}`}>
          <span className="trv-ach-tuile__nom">À racheter</span>
          <span className="trv-ach-tuile__chiffre">{aRacheter}</span>
          <span className="trv-ach-tuile__dit">{aRacheter ? `produit${aRacheter > 1 ? 's' : ''} sous leur seuil` : 'Rien sous les seuils.'}</span>
          {aRacheter > 0 && <Button size="sm" variant="ghost" onClick={onAchats}>Préparer l’achat</Button>}
        </div>
        <div className={`trv-ach-tuile${nPoints ? ' trv-stk-tuile--alerte' : ''}`}>
          <span className="trv-ach-tuile__nom">À regarder</span>
          <span className="trv-ach-tuile__chiffre">{nPoints}</span>
          <span className="trv-ach-tuile__dit">{nPoints ? `point${nPoints > 1 ? 's' : ''} à corriger, une fois` : 'Tout est en ordre.'}</span>
          {nPoints > 0 && <Button size="sm" variant="ghost" onClick={() => ouvrir({ t: 'regard' })}>Voir</Button>}
        </div>
      </div>
      <LaGammeAuBonMomentDuMois />

      <div className="trv-stk-rayons">
        {ORDRE_DES_RAYONS.map((r) => (
          <button key={r} type="button" className="trv-ach-choix" aria-pressed={rayon === r} onClick={() => setRayon(r)}>
            {RAYONS[r]} · {lignes.filter((l) => l.rayon === r).length}
          </button>
        ))}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un produit" aria-label="Chercher un produit" style={{ flex: '1 1 200px' }} />
      </div>

      {groupes.length === 0 && (
        <p className="trv-ach-vide">
          {q.trim() ? 'Aucun produit ne répond.' : `Aucun produit dans « ${RAYONS[rayon]} ». « Ajouter un produit » en crée un.`}
        </p>
      )}
      {groupes.map(([cle, liste]) => {
        const t = titreDuGroupe(cle);
        const produitsDuGroupe = liste.filter((x) => x.produit);
        return (
          <div key={cle || '_'} className="trv-stk-groupe">
            <div className="trv-stk-groupe__t">
              <h4>{t.titre}</h4>
              {t.sous && <span className="trv-stk-sous">{t.sous}</span>}
              <span className="trv-stk-sous">· {pluriel(liste.length, 'produit')}</span>
            </div>
            {liste.map((l) => {
              const rang = produitsDuGroupe.findIndex((x) => x.cle === l.cle);
              const recherche = !!q.trim();
              return (
                <LigneDeProduit
                  key={l.cle} l={l} s={s}
                  onOuvrir={() => ouvrir({ t: 'fiche', cle: l.cle })}
                  onMonter={() => { if (l.produit) deplacerDansLaGamme(l.produit.id, -1); }}
                  onDescendre={() => { if (l.produit) deplacerDansLaGamme(l.produit.id, 1); }}
                  peutMonter={!!l.produit && !recherche && rang > 0}
                  peutDescendre={!!l.produit && !recherche && rang >= 0 && rang < produitsDuGroupe.length - 1}
                  recherche={recherche}
                />
              );
            })}
          </div>
        );
      })}

      <div className="trv-ach-plus">
        <span className="trv-cen-petit">Plus :</span>
        <button type="button" className="trv-ach-lien" onClick={() => ouvrir({ t: 'lignes' })}>les lignes de la Gamme</button>
        <button type="button" className="trv-ach-lien" onClick={() => ouvrir({ t: 'historique' })}>tout l’historique</button>
        <button type="button" className="trv-ach-lien" onClick={onEquipements}>les équipements</button>
        <button type="button" className="trv-ach-lien" onClick={() => ouvrir({ t: 'desactivees' })}>les fiches désactivées</button>
      </div>

      {nouveau && <NouveauProduit s={s} rayonDeDepart={rayon} onFerme={() => setNouveau(false)} onCree={(cle) => { setNouveau(false); ouvrir({ t: 'fiche', cle }); }} />}
    </div>
  );
}

function LigneDeProduit({ l, s, onOuvrir, onMonter, onDescendre, peutMonter, peutDescendre, recherche }: {
  l: LigneDuStock; s: LeStockLu; onOuvrir: () => void; onMonter: () => void; onDescendre: () => void;
  peutMonter: boolean; peutDescendre: boolean; recherche: boolean;
}) {
  const { f, stocks, branch } = s;
  const [fournisseurs] = useFournisseurs();
  const [modifierNom, setModifierNom] = useState(false);
  const etat = etatDeLaLigne(l, stocks);
  const marge = margeDeLaLigne(l);
  const sous = l.rayon === 'vendre'
    ? [
      l.produit ? `vendu ${f(l.venteXof ?? 0)}` : 'pas à la caisse',
      l.achatXof ? `acheté ${f(l.achatXof)}` : 'prix d’achat inconnu',
      marge !== undefined ? `marge ${marge} %` : '',
      l.fiches.length > 1 ? `${l.fiches.length} cases` : '',
    ]
    : [
      l.achatXof ? `acheté ${f(l.achatXof)} le ${l.unite}` : 'prix d’achat inconnu',
      fournisseurs.find((x) => x.id === l.fournisseurId)?.nom ?? '',
    ];
  /* LE + ET LE − SONT UN DELTA, écrit au journal : la fiche naît au besoin
     (`bougerStockGamme`). Sans fiche possible, l'ancien compteur continue. */
  const bouge = (delta: number) => {
    const note = delta > 0 ? 'Un de plus, au comptoir' : 'Un de moins, au comptoir';
    if (l.produit) {
      if (bougerStockGamme(l.produit.id, delta, note, jour(), branch.id)) return;
      const id = l.produit.id;
      productsStore.set((prev) => prev.map((p) => (p.id === id ? { ...p, stock: p.stock + delta } : p)));
      return;
    }
    const fiche = l.fiches[0];
    if (fiche) ecrireMouvements([{ branchId: fiche.branchId, date: jour(), type: 'ajustement', produitId: fiche.id, quantite: delta, note }]);
  };
  return (
    <>
      <div className="trv-stk-ligne">
        <div style={{ minWidth: 0 }}>
          <div className="trv-stk-nom">{l.nom}</div>
          <div className="trv-stk-sous">{sous.filter(Boolean).join(' · ')}</div>
        </div>
        <div className="trv-stk-stock">
          <b>{quantiteDite(l.stock)}{l.cible > 0 ? <small> sur {quantiteDite(l.cible)}</small> : null}</b>
          <Jauge ligne={l} etat={etat} />
        </div>
        <Etat etat={etat} />
        <div className="trv-stk-actions">
          {l.produit && (
            <>
              <button
                type="button" className="trv-sq"
                title={recherche ? 'Effacez la recherche pour changer l’ordre' : 'Monter le produit'}
                aria-label={`Monter : ${l.nom}`}
                disabled={!peutMonter} onClick={onMonter}
              >▲</button>
              <button
                type="button" className="trv-sq"
                title={recherche ? 'Effacez la recherche pour changer l’ordre' : 'Descendre le produit'}
                aria-label={`Descendre : ${l.nom}`}
                disabled={!peutDescendre} onClick={onDescendre}
              >▼</button>
            </>
          )}
          <Button size="sm" variant="ghost" aria-label={`Modifier le nom : ${l.nom}`} onClick={() => setModifierNom(true)}>Modifier</Button>
          {l.rayon === 'vendre' && l.fiches.length <= 1 && (
            <>
              <button type="button" className="trv-stk-pm" onClick={() => bouge(-1)} aria-label={`Un de moins : ${l.nom}`}>−</button>
              <button type="button" className="trv-stk-pm" onClick={() => bouge(1)} aria-label={`Un de plus : ${l.nom}`}>+</button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={onOuvrir}>Ouvrir</Button>
        </div>
      </div>
      {modifierNom && <ModifierNom l={l} onFerme={() => setModifierNom(false)} />}
    </>
  );
}

/* Le nom se change vite, sans quitter la liste. Le catalogue et les fiches de
   stock qui portaient encore l’ancien nom suivent ; les noms de cases propres
   (une taille, une couleur) restent intacts. */
function ModifierNom({ l, onFerme }: { l: LigneDuStock; onFerme: () => void }) {
  const [nom, setNom] = useState(l.nom);
  const enregistrer = () => {
    const nouveau = nom.trim();
    if (!nouveau) { refus('Il manque son nom.'); return; }
    const ancien = l.nom;
    if (nouveau === ancien) { onFerme(); return; }
    if (l.produit) {
      const id = l.produit.id;
      productsStore.set((prev) => prev.map((p) => (p.id === id ? { ...p, name: nouveau } : p)));
      produitsStockStore.set((prev) => prev.map((p) => (p.catalogProductId === id && p.nom === ancien ? { ...p, nom: nouveau } : p)));
    } else {
      const ids = new Set(l.fiches.map((f) => f.id));
      produitsStockStore.set((prev) => prev.map((p) => (ids.has(p.id) ? { ...p, nom: nouveau } : p)));
    }
    toast('Nom enregistré.');
    onFerme();
  };
  return (
    <Modal title="Modifier le nom." onClose={onFerme} width={520}>
      <div style={{ display: 'grid', gap: 16 }}>
        <Field label="Nom du produit"><Input value={nom} onChange={(e) => setNom(e.target.value)} autoFocus /></Field>
        <div className="trv-ach-rang">
          <Button variant="copper" onClick={enregistrer}>Enregistrer</Button>
          <Button variant="ghost" onClick={onFerme}>Annuler</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ═══════════ À REGARDER ═══════════ */

function ARegarder({ s, points, onRetour, ouvrir, onCompter, chercher }: {
  s: LeStockLu; points: PointARegarder[]; onRetour: () => void; ouvrir: (v: VueDuStock) => void;
  onCompter: (cles: string[]) => void; chercher: (nom: string) => void;
}) {
  const { f, branch, lignesDeGamme } = s;
  const [panneau, setPanneau] = useState<'achat' | 'caisse' | null>(null);
  const [saisie, setSaisie] = useState<Record<string, string>>({});
  const [ligneDeVente, setLigneDeVente] = useState(lignesDeGamme[0]?.id ?? 'home-rituals');
  const noms = (l: LigneDuStock[]) => l.map((x) => x.nom).join(', ');
  const bascule = (p: 'achat' | 'caisse') => { setSaisie({}); setPanneau((x) => (x === p ? null : p)); };

  const creerLesFiches = (l: LigneDuStock[]) => {
    const n = l.filter((x) => x.produit && assureLaFiche(x.produit.id, branch.id, jour())).length;
    if (n) toast(`${pluriel(n, 'fiche créée', 'fiches créées')} : leurs prochaines ventes baisseront le stock.`);
    else refus('Les fiches n’ont pas pu naître : attendez que le Trône soit synchronisé, puis recommencez.');
  };
  const poserLesPrixDAchat = (l: LigneDuStock[]) => {
    let n = 0;
    produitsStockStore.set((prev) => {
      const next = prev.map((p) => {
        const ligne = l.find((x) => x.fiches.some((y) => y.id === p.id));
        const v = ligne ? nombre(saisie[ligne.cle] ?? '') : 0;
        if (!ligne || !(v > 0) || p.prixAchatXof > 0) return p;
        n += 1;
        return { ...p, prixAchatXof: v };
      });
      return n ? next : prev;
    });
    setPanneau(null);
    if (n) toast(`${pluriel(n, 'prix d’achat posé', 'prix d’achat posés')} : leur marge se calcule.`); else toast('Aucun prix saisi.');
  };
  const mettreLesEnVente = (l: LigneDuStock[]) => {
    let n = 0;
    for (const x of l) {
      const v = nombre(saisie[x.cle] ?? '');
      const fiche = x.fiches[0];
      if (!fiche || !(v > 0)) continue;
      mettreEnVente(fiche, v, ligneDeVente);
      n += 1;
    }
    setPanneau(null);
    if (n) toast(`${pluriel(n, 'produit')} en vente à la caisse.`); else toast('Aucun prix saisi.');
  };
  const reunir = async (p: Extract<PointARegarder, { cle: 'en_double' }>) => {
    const garder = p.lignes.find((x) => x.cle === p.aGarder);
    const ranger = p.lignes.find((x) => x.cle === p.aRanger);
    const fiche = ranger?.fiches[0];
    if (!garder || !ranger || !fiche) return;
    if (!await demande({
      quoi: 'Le stock',
      titre: `Réunir les deux « ${p.nom} » ?`,
      dit: `La ligne de la caisse reste (${quantiteDite(garder.stock)} en stock). La fiche hors caisse (${quantiteDite(ranger.stock)}) est désactivée, son historique gardé. Le comptage fixe ensuite le vrai stock.`,
      accepter: 'Réunir, puis compter',
      refuser: 'Les laisser',
    })) return;
    produitsStockStore.set((prev) => prev.map((x) => (x.id === fiche.id ? { ...x, actif: false } : x)));
    onCompter([garder.cle]);
  };

  const rang = (cle: string, titre: string, dit: string, bouton: string, geste: () => void, fort = false) => (
    <div key={cle} className="trv-stk-point">
      <div style={{ minWidth: 0 }}>
        <div className="trv-stk-nom">{titre}</div>
        <div className="trv-stk-sous">{dit}</div>
      </div>
      <Button size="sm" variant={fort ? 'copper' : 'ghost'} onClick={geste}>{bouton}</Button>
    </div>
  );

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">{points.length ? 'À regarder, une fois.' : 'Tout est en ordre.'}</p>
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir au stock</button>
      </div>
      <div className="trv-ach-liste">
        {points.length === 0 && <p className="trv-ach-vide">Chaque produit a sa fiche, ses prix et un stock qui tient debout.</p>}
        {points.flatMap((p) => {
          if (p.cle === 'sans_fiche') {
            return [rang('sans_fiche', `${pluriel(p.lignes.length, 'produit')} de la caisse sans fiche`,
              `${noms(p.lignes)} : leurs ventes ne baissaient pas le stock. Une fiche chacun, leur compteur du jour comme stock de départ.`,
              'Créer leurs fiches', () => creerLesFiches(p.lignes), true)];
          }
          if (p.cle === 'sans_prix_achat') {
            return [
              rang('sans_prix_achat', `${pluriel(p.lignes.length, 'produit')} à vendre sans prix d’achat`,
                'Leur marge ne peut pas se calculer. Un prix par produit, une seule fois.', panneau === 'achat' ? 'Fermer' : 'Les remplir', () => bascule('achat')),
              panneau === 'achat' && (
                <div key="sans_prix_achat-panneau" className="trv-ach-encart">
                  <p className="trv-stk-sous">Ce que la Maison paie une pièce, transport compris si vous le savez. Laissez vide ce que vous ne savez pas encore.</p>
                  <div style={{ overflowX: 'auto' }}>
                    <table className="tre-table">
                      <thead><tr><th>Produit</th><th style={{ textAlign: 'right' }}>Vendu à</th><th style={{ textAlign: 'right' }}>Acheté à (F CFA)</th></tr></thead>
                      <tbody>
                        {p.lignes.map((l) => (
                          <tr key={l.cle}>
                            <td>{l.nom}{l.fiches.length > 1 ? <span className="trv-stk-sous"> · {l.fiches.length} cases, le même prix pour celles qui n’en ont pas</span> : null}</td>
                            <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{l.produit ? f(l.venteXof ?? 0) : 'pas à la caisse'}</td>
                            <td style={{ textAlign: 'right' }}>
                              <input className="trv-ach-champ" inputMode="numeric" style={{ width: 120, textAlign: 'right' }} aria-label={`Prix d’achat : ${l.nom}`}
                                value={saisie[l.cle] ?? ''} onChange={(e) => setSaisie((x) => ({ ...x, [l.cle]: e.target.value }))} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="trv-ach-rang">
                    <Button variant="copper" onClick={() => poserLesPrixDAchat(p.lignes)}>Enregistrer les prix</Button>
                    <Button variant="ghost" onClick={() => setPanneau(null)}>Annuler</Button>
                  </div>
                </div>
              ),
            ];
          }
          if (p.cle === 'sous_zero') {
            return [rang('sous_zero', `${pluriel(p.lignes.length, 'stock')} sous zéro`,
              `${p.lignes.map((l) => `${l.nom} (${quantiteDite(l.stock)})`).join(', ')} : plus de sorties que de produits comptés.`,
              'Les compter', () => onCompter(p.lignes.map((l) => l.cle)))];
          }
          if (p.cle === 'en_double') {
            const reunissable = !!(p.aGarder && p.aRanger);
            return [rang(`en_double-${p.lignes[0].cle}`, `« ${p.nom} » existe ${p.lignes.length === 2 ? 'deux' : `${p.lignes.length}`} fois`,
              reunissable
                ? 'Une ligne à la caisse et une fiche hors caisse. On garde la première, puis on compte.'
                : `${p.lignes.map((l) => (l.produit ? `vendu ${f(l.venteXof ?? 0)}, ${quantiteDite(l.stock)} en stock` : `hors caisse, ${quantiteDite(l.stock)} en stock`)).join(' ; ')}. Si c’est le même produit, retirez-en un de la vente depuis sa fiche.`,
              reunissable ? 'Les réunir' : 'Les voir', () => (reunissable ? void reunir(p) : chercher(p.nom)))];
          }
          if (p.cle === 'pas_a_la_caisse') {
            return [
              rang('pas_a_la_caisse', `${pluriel(p.lignes.length, 'produit')} à vendre absent${p.lignes.length > 1 ? 's' : ''} de la caisse`,
                `${noms(p.lignes)} : en stock, mais impossible${p.lignes.length > 1 ? 's' : ''} à encaisser.`, panneau === 'caisse' ? 'Fermer' : 'Les mettre en vente', () => bascule('caisse')),
              panneau === 'caisse' && (
                <div key="pas_a_la_caisse-panneau" className="trv-ach-encart">
                  <div className="trv-ach-rang">
                    <span className="trv-stk-sous">Dans la ligne</span>
                    <Select value={ligneDeVente} onChange={(e) => setLigneDeVente(e.target.value)} aria-label="Ligne de la Gamme">
                      {lignesDeGamme.map((c) => <option key={c.id} value={c.id}>{c.fon}</option>)}
                    </Select>
                  </div>
                  {p.lignes.map((l) => (
                    <div key={l.cle} className="trv-ach-rang trv-ach-filet" style={{ justifyContent: 'space-between' }}>
                      <span>{l.nom} <span className="trv-stk-sous">· {l.achatXof ? `acheté ${f(l.achatXof)}` : 'prix d’achat inconnu'}</span></span>
                      <span className="trv-ach-rang">
                        <span className="trv-stk-sous">vendu à (F CFA)</span>
                        <input className="trv-ach-champ" inputMode="numeric" style={{ width: 120, textAlign: 'right' }} aria-label={`Prix de vente : ${l.nom}`}
                          value={saisie[l.cle] ?? ''} onChange={(e) => setSaisie((x) => ({ ...x, [l.cle]: e.target.value }))} />
                      </span>
                    </div>
                  ))}
                  <div className="trv-ach-rang">
                    <Button variant="copper" onClick={() => mettreLesEnVente(p.lignes)}>Mettre en vente</Button>
                    <Button variant="ghost" onClick={() => setPanneau(null)}>Annuler</Button>
                  </div>
                </div>
              ),
            ];
          }
          if (p.cle === 'vendu_a_zero') {
            return p.lignes.map((l) => rang(`zero-${l.cle}`, `${l.nom} : vendu à ${f(0)}`, 'Il passe gratuit à la caisse.', 'Poser son prix', () => ouvrir({ t: 'fiche', cle: l.cle })));
          }
          const perte = f(p.achatXof - p.venteXof);
          return [rang(`perte-${p.ligne.cle}`, `${p.ligne.nom} : vendu ${f(p.venteXof)}, acheté ${f(p.achatXof)}`,
            p.ailleurs
              ? `Le même nom s’achète ${f(p.achatXof)} dans « ${RAYONS[p.ailleurs.rayon]} ». Si c’est le même produit, chaque vente perd ${perte}.`
              : `Chaque vente perd ${perte}.`,
            'Ouvrir', () => ouvrir({ t: 'fiche', cle: p.ligne.cle }))];
        })}
      </div>
    </div>
  );
}

/* ═══════════ AJOUTER UN PRODUIT ═══════════ */

const FAMILLES_DU_RAYON: Record<Rayon, { v: FamilleProduit; l: string }[]> = {
  vendre: [{ v: 'revente', l: 'Un produit à vendre' }],
  soins: [{ v: 'consommable', l: 'Un produit de soin' }, { v: 'meches', l: 'Des mèches posées en prestation' }],
  materiel: [{ v: 'jetable', l: 'Du jetable (gants, coton, aiguilles)' }, { v: 'fourniture', l: 'Une fourniture (tenues, papiers, emballages)' }],
};

function NouveauProduit({ s, rayonDeDepart, onFerme, onCree }: { s: LeStockLu; rayonDeDepart: Rayon; onFerme: () => void; onCree: (cle: string) => void }) {
  const { branch, lignesDeGamme } = s;
  const [fournisseurs] = useFournisseurs();
  const [rayon, setRayon] = useState<Rayon>(rayonDeDepart);
  const [famille, setFamille] = useState<FamilleProduit>(FAMILLES_DU_RAYON[rayonDeDepart][0].v);
  const [nom, setNom] = useState('');
  const [ligne, setLigne] = useState(lignesDeGamme[0]?.id ?? 'home-rituals');
  const [vente, setVente] = useState('');
  const [achat, setAchat] = useState('');
  const [unite, setUnite] = useState('');
  const [four, setFour] = useState('');
  const [depart, setDepart] = useState('');
  const choisirRayon = (r: Rayon) => { setRayon(r); setFamille(FAMILLES_DU_RAYON[r][0].v); };

  const creer = () => {
    if (!nom.trim()) { refus('Il manque son nom.'); return; }
    const stockDeDepart = Math.max(0, nombre(depart));
    if (rayon === 'vendre') {
      /* Le produit de la Gamme ET sa fiche, du même geste : la première vente
         baissera le stock et s'écrira à l'historique. */
      const id = `pr-${uid()}`;
      productsStore.set((prev) => [...prev, {
        id, categoryId: ligne, name: nom.trim(), priceXof: Math.max(0, nombre(vente)), stock: 0,
        order: prev.filter((p) => p.categoryId === ligne).reduce((m, p) => Math.max(m, p.order), 0) + 1,
      }]);
      const r = creerProduitStock(branch.id, {
        nom, famille: 'revente', unite: unite.trim() || 'pièce', prixAchatXof: Math.max(0, nombre(achat)),
        fournisseurId: four || undefined, seuilAlerte: 3, stockCible: Math.max(stockDeDepart, 6), catalogProductId: id,
      }, stockDeDepart, jour());
      if (!r.ok) { productsStore.set((prev) => prev.filter((p) => p.id !== id)); refus(r.erreur); return; }
      onCree(`g:${id}`);
      return;
    }
    const r = creerProduitStock(branch.id, {
      nom, famille, unite: unite.trim() || (famille === 'meches' ? 'paquet' : 'pièce'), prixAchatXof: Math.max(0, nombre(achat)),
      fournisseurId: four || undefined, seuilAlerte: 1, stockCible: Math.max(stockDeDepart, 2),
    }, stockDeDepart, jour());
    if (!r.ok || !r.id) { refus(r.erreur); return; }
    onCree(`f:${r.id}`);
  };

  return (
    <Modal title="Ajouter un produit." onClose={onFerme} width={520}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Son nom">
          <Input value={nom} onChange={(e) => setNom(e.target.value)} autoFocus />
        </Field>
        <div className="trv-ach-rang">
          {ORDRE_DES_RAYONS.map((r) => (
            <button key={r} type="button" className="trv-ach-choix" aria-pressed={rayon === r} onClick={() => choisirRayon(r)}>{RAYONS[r]}</button>
          ))}
        </div>
        {FAMILLES_DU_RAYON[rayon].length > 1 && (
          <div className="trv-ach-rang">
            {FAMILLES_DU_RAYON[rayon].map((x) => (
              <button key={x.v} type="button" className="trv-ach-choix" aria-pressed={famille === x.v} onClick={() => setFamille(x.v)}>{x.l}</button>
            ))}
          </div>
        )}
        {rayon === 'vendre' ? (
          <div className="trv-stk-deux">
            <Field label="Vendu à (F CFA)"><Input inputMode="numeric" value={vente} onChange={(e) => setVente(e.target.value)} /></Field>
            <Field label="Dans la ligne">
              <Select value={ligne} onChange={(e) => setLigne(e.target.value)}>
                {lignesDeGamme.map((c) => <option key={c.id} value={c.id}>{c.fon}</option>)}
              </Select>
            </Field>
          </div>
        ) : (
          <Field label="Il se compte en (flacon, paquet, pièce…)">
            <Input value={unite} onChange={(e) => setUnite(e.target.value)} placeholder={famille === 'meches' ? 'paquet' : 'pièce'} />
          </Field>
        )}
        <div className="trv-stk-deux">
          <Field label="Acheté à (F CFA)"><Input inputMode="numeric" value={achat} onChange={(e) => setAchat(e.target.value)} /></Field>
          <Field label="Chez">
            <Select value={four} onChange={(e) => setFour(e.target.value)}>
              <option value="">Pas encore choisi</option>
              {fournisseurs.filter((x) => x.branchId === branch.id && x.actif).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Il y en a aujourd’hui">
          <Input inputMode="numeric" value={depart} onChange={(e) => setDepart(e.target.value)} placeholder="0" />
        </Field>
        <div className="trv-stk-sous">
          {rayon === 'vendre'
            ? 'Il apparaît aussitôt à la caisse. Sa fiche naît avec lui : chaque vente baissera son stock.'
            : 'Il ne se vend pas à la caisse. Sa recette, dans « Les soins », dit combien chaque prestation en prend.'}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onFerme}>Annuler</Button>
          <Button variant="copper" onClick={creer}>Ajouter</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ═══════════ PLUS : LES LIGNES DE LA GAMME ═══════════ */

type LigneForm = { id: string | null; fon: string; label: string };
const codeDe = (fon: string): string =>
  (fon.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4)) || 'LGN';

function LignesDeLaGamme({ s, onRetour }: { s: LeStockLu; onRetour: () => void }) {
  const { lignesDeGamme, gamme } = s;
  const [form, setForm] = useState<LigneForm | null>(null);
  const dedans = (c: CatalogCategory) => gamme.filter((p) => p.categoryId === c.id).length;

  const enregistrer = () => {
    if (!form || !form.fon.trim()) return;
    const fon = form.fon.trim();
    const label = form.label.trim();
    if (form.id) categoriesStore.set((prev) => prev.map((c) => (c.id === form.id ? { ...c, fon, label } : c)));
    else {
      categoriesStore.set((prev) => [...prev, {
        id: `ligne-${uid()}`, code: codeDe(fon), fon, label: label || 'Ligne de produits',
        enabled: true, produits: true, order: prev.reduce((m, c) => Math.max(m, c.order), 0) + 1,
      }]);
    }
    setForm(null);
  };
  const retirer = async (c: CatalogCategory) => {
    const n = dedans(c);
    if (n) { refus(`« ${c.fon} » porte encore ${pluriel(n, 'produit')}. Déplacez-les vers une autre ligne avant de la retirer.`); return; }
    if (!await demande({
      quoi: 'Ligne de la Gamme', titre: `Retirer la ligne « ${c.fon} » ?`, dit: 'Elle est vide : aucun produit n’y est rattaché.',
      accepter: 'Retirer la ligne', refuser: 'Garder la ligne', dur: true,
    })) return;
    categoriesStore.set((prev) => prev.filter((x) => x.id !== c.id));
  };

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Les lignes de la Gamme.</p>
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir au stock</button>
      </div>
      <p className="trv-stk-sous">Une ligne range les produits à vendre, ici, au Catalogue et à la caisse.</p>
      <div className="trv-ach-liste">
        {lignesDeGamme.map((c) => (
          <div key={c.id} className="trv-stk-point">
            <div style={{ minWidth: 0 }}>
              <div className="trv-stk-nom">{c.fon}</div>
              <div className="trv-stk-sous">{[c.label, pluriel(dedans(c), 'produit')].filter(Boolean).join(' · ')}</div>
            </div>
            <div className="trv-stk-actions">
              <Button size="sm" variant="ghost" onClick={() => setForm({ id: c.id, fon: c.fon, label: c.label })}>Renommer</Button>
              {!estLigneFondatrice(c.id) && <Button size="sm" variant="ghost" onClick={() => void retirer(c)}>Retirer</Button>}
            </div>
          </div>
        ))}
      </div>
      <div><Button onClick={() => setForm({ id: null, fon: '', label: '' })}>Une ligne de plus</Button></div>

      {form && (
        <Modal title={form.id ? 'La ligne.' : 'Nouvelle ligne.'} onClose={() => setForm(null)} width={460}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Field label="Nom de la ligne"><Input value={form.fon} onChange={(e) => setForm({ ...form, fon: e.target.value })} autoFocus /></Field>
            <Field label="Ce qu’elle rassemble"><Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></Field>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button variant="ghost" onClick={() => setForm(null)}>Annuler</Button>
              <Button variant="copper" onClick={enregistrer}>Enregistrer</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ═══════════ PLUS : LES FICHES DÉSACTIVÉES ═══════════ */

function FichesDesactivees({ s, onRetour }: { s: LeStockLu; onRetour: () => void }) {
  const eteintes = s.fiches.filter((p) => p.branchId === s.branch.id && !p.actif).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Les fiches désactivées.</p>
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir au stock</button>
      </div>
      <div className="trv-ach-liste">
        {eteintes.length === 0 && <p className="trv-ach-vide">Aucune fiche désactivée.</p>}
        {eteintes.map((p) => (
          <div key={p.id} className="trv-stk-point">
            <div style={{ minWidth: 0 }}>
              <div className="trv-stk-nom">{p.nom}</div>
              <div className="trv-stk-sous">{quantiteDite(s.stocks.get(p.id) ?? 0)} {p.unite} au dernier compte · son historique est gardé</div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => produitsStockStore.set((prev) => prev.map((x) => (x.id === p.id ? { ...x, actif: true } : x)))}>Réactiver</Button>
          </div>
        ))}
      </div>
    </div>
  );
}
