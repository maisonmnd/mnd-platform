/* ══ LA FICHE D'UN PRODUIT, EN QUATRE BLOCS — 1er décembre 2026 ════════════
   En rayon, La vente, L'achat, L'historique : tout ce qui concerne un produit
   au même endroit. Le prix de vente se change ici, une fois ; la caisse et Ma
   Couronne le lisent sur le produit de la Gamme. Le stock ne se pose jamais :
   il se corrige, avec sa raison, et l'historique garde la correction.

   Un modèle de mèches porte plusieurs fiches (une par case) : la fiche montre
   alors ses cases, et chacune s'ouvre à son tour. */
import { useState } from 'react';
import { Button, Field, Input, Select, demande, refus, toast } from '../../../../../ds/components';
import { productsStore } from '../../../../../shared/catalog';
import {
  FAMILLES, ajusterStock, assureLaFiche, corrigerStockGamme, declarerPerte, poserLocksParPaquet, produitsStockStore, useFournisseurs,
} from '../../../../../shared/stock';
import {
  RAISONS_DE_CORRECTION, RAYONS, estUnePerte, etatDeLaLigne, margeDeLaLigne, mouvementDit, type LigneDuStock,
} from '../../../../../shared/le-stock-pur';
import type { VueDuStock } from './LeStock';
import { Etat, Jauge, frJour, jour, mettreEnVente, nombre, quantiteDite, retirerDeLaVente, uniteDite, type LeStockLu } from './stock-ui';

export default function FicheDuStock({ cle, ficheId, s, onRetour, ouvrir, onCompter }: {
  cle: string; ficheId?: string; s: LeStockLu; onRetour: () => void; ouvrir: (v: VueDuStock) => void; onCompter: (cles: string[]) => void;
}) {
  const ligne = s.lignes.find((x) => x.cle === cle);
  if (!ligne) {
    return (
      <div className="trv-ach">
        <p className="trv-ach-vide">Ce produit n’est plus dans le stock.</p>
        <div><button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir au stock</button></div>
      </div>
    );
  }
  const laCase = ficheId ? ligne.fiches.find((x) => x.id === ficheId) : undefined;
  if (ligne.fiches.length > 1 && !laCase) return <LesCases l={ligne} s={s} onRetour={onRetour} ouvrir={ouvrir} />;
  /* Une case s'ouvre comme une fiche seule : son stock, son prix d'achat, son
     historique. Le prix de vente reste celui du modèle. */
  const vue: LigneDuStock = laCase ? {
    ...ligne, nom: laCase.nom, fiches: [laCase], stock: s.stocks.get(laCase.id) ?? 0, seuil: laCase.seuilAlerte, cible: laCase.stockCible,
    unite: laCase.unite, achatXof: laCase.prixAchatXof > 0 ? laCase.prixAchatXof : undefined, fournisseurId: laCase.fournisseurId,
  } : ligne;
  /* La clé suit la fiche : née d'un geste (« Créer sa fiche »), elle remet les
     champs à ses valeurs au lieu de garder les cases vides d'avant. */
  return <UneFiche key={vue.fiches[0]?.id ?? 'sans-fiche'} l={vue} estUneCase={!!laCase} s={s} onRetour={onRetour} ouvrir={ouvrir} onCompter={onCompter} />;
}

/* ═══════════ UN MODÈLE ET SES CASES ═══════════ */

function LesCases({ l, s, onRetour, ouvrir }: { l: LigneDuStock; s: LeStockLu; onRetour: () => void; ouvrir: (v: VueDuStock) => void }) {
  const { f, stocks, lignesDeGamme } = s;
  const etat = etatDeLaLigne(l, stocks);
  const [vente, setVente] = useState(String(l.venteXof ?? ''));
  const [ligne, setLigne] = useState(l.produit?.categoryId ?? '');
  const enregistrer = () => {
    const id = l.produit?.id;
    if (!id) return;
    productsStore.set((prev) => prev.map((p) => (p.id === id ? { ...p, priceXof: Math.max(0, nombre(vente)), categoryId: ligne || p.categoryId } : p)));
    toast('Enregistré. La caisse a le nouveau prix.');
  };
  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir au stock</button>
        <span className="trv-stk-sous">{RAYONS[l.rayon]} · {l.fiches.length} cases</span>
      </div>
      <div className="trv-stk-fichetete">
        <div style={{ minWidth: 0 }}>
          <h3 className="trv-stk-fichetete__nom">{l.nom}</h3>
          <Etat etat={etat} />
        </div>
        <div>
          <div className="trv-stk-fichetete__n">{quantiteDite(l.stock)}{l.cible > 0 ? <small> sur {quantiteDite(l.cible)}</small> : null}</div>
          <div className="trv-stk-sous" style={{ textAlign: 'right' }}>en rayon, toutes cases réunies</div>
        </div>
      </div>
      <div className="trv-stk-bloc">
        <span className="trv-stk-bloc__t">La vente</span>
        <div className="trv-stk-deux">
          <Field label="Vendu à (F CFA)"><Input inputMode="numeric" value={vente} onChange={(e) => setVente(e.target.value)} /></Field>
          <Field label="Dans la ligne">
            <Select value={ligne} onChange={(e) => setLigne(e.target.value)}>
              {lignesDeGamme.map((c) => <option key={c.id} value={c.id}>{c.fon}</option>)}
            </Select>
          </Field>
        </div>
        <div><Button variant="copper" onClick={enregistrer}>Enregistrer</Button></div>
      </div>
      <div>
        <div className="trv-ach-etiquette">Ses cases</div>
        <div className="trv-ach-liste">
          {l.fiches.map((x) => {
            const st = stocks.get(x.id) ?? 0;
            const sous: LigneDuStock = { ...l, fiches: [x], stock: st, seuil: x.seuilAlerte, cible: x.stockCible };
            const e = etatDeLaLigne(sous, stocks);
            return (
              <div key={x.id} className="trv-stk-ligne">
                <div style={{ minWidth: 0 }}>
                  <div className="trv-stk-nom">{x.nom}</div>
                  <div className="trv-stk-sous">{x.prixAchatXof > 0 ? `acheté ${f(x.prixAchatXof)} le ${x.unite}` : 'prix d’achat inconnu'}</div>
                </div>
                <div className="trv-stk-stock">
                  <b>{quantiteDite(st)}{x.stockCible > 0 ? <small> sur {quantiteDite(x.stockCible)}</small> : null}</b>
                  <Jauge ligne={sous} etat={e} />
                </div>
                <Etat etat={e} />
                <div className="trv-stk-actions"><Button size="sm" variant="ghost" onClick={() => ouvrir({ t: 'fiche', cle: l.cle, ficheId: x.id })}>Ouvrir</Button></div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ═══════════ UNE FICHE ═══════════ */

function UneFiche({ l, estUneCase, s, onRetour, ouvrir, onCompter }: {
  l: LigneDuStock; estUneCase: boolean; s: LeStockLu; onRetour: () => void; ouvrir: (v: VueDuStock) => void; onCompter: (cles: string[]) => void;
}) {
  const { f, stocks, branch, lignesDeGamme, mouvements, categories } = s;
  const [fournisseurs] = useFournisseurs();
  const fiche = l.fiches[0];
  const produit = l.produit;
  const vendre = l.rayon === 'vendre';
  const etat = etatDeLaLigne(l, stocks);

  const [nom, setNom] = useState(l.nom);
  const [unite, setUnite] = useState(l.unite);
  const [emplacement, setEmplacement] = useState(fiche?.emplacement ?? '');
  const [seuil, setSeuil] = useState(String(fiche?.seuilAlerte ?? ''));
  const [cible, setCible] = useState(String(fiche?.stockCible ?? ''));
  const [vente, setVente] = useState(produit ? String(produit.priceXof) : '');
  const [ligne, setLigne] = useState(produit?.categoryId ?? lignesDeGamme[0]?.id ?? 'home-rituals');
  const [achat, setAchat] = useState(fiche && fiche.prixAchatXof > 0 ? String(fiche.prixAchatXof) : '');
  const [four, setFour] = useState(fiche?.fournisseurId ?? '');
  const [plus, setPlus] = useState(false);
  const [corrige, setCorrige] = useState<{ qte: string; raison: string; autre: string } | null>(null);

  /* La marge se lit sur ce qui est tapé : elle bouge avec les deux prix. */
  const marge = margeDeLaLigne({ venteXof: nombre(vente), achatXof: nombre(achat) });
  const historique = fiche ? mouvements.filter((m) => m.produitId === fiche.id).slice().reverse() : [];

  const enregistrer = () => {
    if (!nom.trim()) { refus('Il manque son nom.'); return; }
    if (nombre(achat) < 0 || nombre(vente) < 0) { refus('Un prix ne peut pas être négatif.'); return; }
    if (fiche) {
      produitsStockStore.set((prev) => prev.map((p) => (p.id === fiche.id ? {
        ...p,
        nom: nom.trim(),
        unite: unite.trim() || p.unite,
        emplacement: emplacement.trim() || undefined,
        seuilAlerte: Math.max(0, nombre(seuil)),
        stockCible: Math.max(0, nombre(cible)),
        prixAchatXof: Math.max(0, nombre(achat)),
        fournisseurId: four || undefined,
      } : p)));
    }
    if (produit && !estUneCase) {
      productsStore.set((prev) => prev.map((p) => (p.id === produit.id ? { ...p, name: nom.trim(), priceXof: Math.max(0, nombre(vente)), categoryId: ligne } : p)));
    }
    toast(vendre && produit && !estUneCase ? 'Enregistré. La caisse a le prix et le nom du jour.' : 'Enregistré.');
  };

  const ecrireLaCorrection = () => {
    if (!corrige) return;
    if (!corrige.qte.trim()) { refus('Il faut la quantité.'); return; }
    const n = nombre(corrige.qte);
    const raison = (corrige.raison === 'autre' ? corrige.autre : corrige.raison).trim();
    const ecart = n - l.stock;
    if (ecart === 0) { setCorrige(null); toast('C’est déjà juste : rien à écrire.'); return; }
    if (!raison) { refus('Dites pourquoi : l’historique le gardera.'); return; }
    if (fiche) {
      const r = estUnePerte(raison, ecart) ? declarerPerte(fiche, -ecart, raison, jour()) : ajusterStock(fiche, n, raison, jour());
      if (!r.ok) { refus(r.erreur); return; }
    } else if (produit) {
      /* Sans fiche encore : elle naît avec la correction ; à défaut, l'ancien compteur. */
      if (!corrigerStockGamme(produit.id, n, raison, jour(), branch.id)) {
        productsStore.set((prev) => prev.map((p) => (p.id === produit.id ? { ...p, stock: n } : p)));
      }
    }
    setCorrige(null);
    toast(`Corrigé : ${quantiteDite(n)} en stock, écrit à l’historique.`);
  };

  const creerSaFiche = () => {
    if (!produit) return;
    if (assureLaFiche(produit.id, branch.id, jour())) toast('Sa fiche est créée : ses ventes baisseront le stock.');
    else refus('La fiche n’a pas pu naître : attendez que le Trône soit synchronisé, puis recommencez.');
  };
  const entrerALaCaisse = () => {
    if (!fiche) return;
    if (!(nombre(vente) > 0)) { refus('Il faut son prix de vente.'); return; }
    const id = mettreEnVente(fiche, nombre(vente), ligne);
    toast('Il est en vente à la caisse.');
    ouvrir({ t: 'fiche', cle: `g:${id}` });
  };
  const sortirDeLaVente = async () => {
    if (!produit) return;
    if (!await demande({
      quoi: 'Produit de la Gamme',
      titre: `Retirer « ${produit.name} » de la vente ?`,
      dit: fiche ? 'La caisse ne le proposera plus. Il reste au stock, avec son historique.' : 'La caisse ne le proposera plus, et il quitte le stock : il n’a pas de fiche.',
      scelle: fiche ? undefined : 'Rien ne pourra le rétablir, sauf une sauvegarde antérieure à aujourd’hui.',
      accepter: 'Retirer de la vente', refuser: 'Le garder', dur: !fiche,
    })) return;
    retirerDeLaVente(produit.id);
    onRetour();
  };
  const desactiver = async () => {
    if (!fiche) return;
    if (!await demande({
      quoi: 'Le stock',
      titre: `Désactiver « ${fiche.nom} » ?`,
      dit: 'Elle quitte la liste et ne reçoit plus rien. Son historique est gardé ; elle se réactive depuis « Plus ».',
      accepter: 'Désactiver', refuser: 'La garder',
    })) return;
    produitsStockStore.set((prev) => prev.map((p) => (p.id === fiche.id ? { ...p, actif: false } : p)));
    onRetour();
  };

  const nomDeLaLigne = categories.find((c) => c.id === produit?.categoryId)?.fon;

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <button type="button" className="trv-ach-lien" onClick={onRetour}>{estUneCase ? 'Revenir au modèle' : 'Revenir au stock'}</button>
        <span className="trv-stk-sous">{[RAYONS[l.rayon], vendre ? nomDeLaLigne : undefined, fiche?.code].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="trv-stk-fichetete">
        <div style={{ minWidth: 0 }}>
          <h3 className="trv-stk-fichetete__nom">{l.nom}</h3>
          <Etat etat={etat} />
        </div>
        <div>
          <div className="trv-stk-fichetete__n">{quantiteDite(l.stock)}{l.cible > 0 ? <small> sur {quantiteDite(l.cible)}</small> : null}</div>
          <div className="trv-stk-sous" style={{ textAlign: 'right' }}>{uniteDite(l.stock, l.unite)} en rayon</div>
        </div>
      </div>

      <div className="trv-stk-blocs">
        <div className="trv-stk-bloc">
          <span className="trv-stk-bloc__t">En rayon</span>
          <Jauge ligne={l} etat={etat} />
          {fiche ? (
            <div className="trv-stk-deux">
              <Field label="Me prévenir à"><Input inputMode="numeric" value={seuil} onChange={(e) => setSeuil(e.target.value)} /></Field>
              <Field label="Racheter jusqu’à"><Input inputMode="numeric" value={cible} onChange={(e) => setCible(e.target.value)} /></Field>
            </div>
          ) : (
            <div className="trv-ach-rang">
              <span className="trv-stk-sous">Ce produit n’a pas encore de fiche : ses ventes ne vont pas à l’historique.</span>
              <Button size="sm" onClick={creerSaFiche}>Créer sa fiche</Button>
            </div>
          )}
          <div className="trv-ach-rang">
            <Button size="sm" variant="ghost" onClick={() => setCorrige(corrige ? null : { qte: String(Math.max(0, l.stock)), raison: '', autre: '' })}>Corriger le stock</Button>
            {!estUneCase && <Button size="sm" variant="ghost" onClick={() => onCompter([l.cle])}>Le compter</Button>}
          </div>
          {corrige && (
            <div className="trv-ach-encart">
              <div className="trv-ach-rang">
                <span>Il y en a vraiment</span>
                <input className="trv-ach-champ" inputMode="numeric" style={{ width: 90, textAlign: 'right' }} aria-label="Quantité réelle"
                  value={corrige.qte} onChange={(e) => setCorrige({ ...corrige, qte: e.target.value })} autoFocus />
              </div>
              <span className="trv-stk-sous">Pourquoi ? L’historique le gardera.</span>
              <div className="trv-ach-rang">
                {RAISONS_DE_CORRECTION.map((r) => (
                  <button key={r} type="button" className="trv-ach-choix" aria-pressed={corrige.raison === r} onClick={() => setCorrige({ ...corrige, raison: r })}>{r}</button>
                ))}
                <button type="button" className="trv-ach-choix" aria-pressed={corrige.raison === 'autre'} onClick={() => setCorrige({ ...corrige, raison: 'autre' })}>Autre</button>
              </div>
              {corrige.raison === 'autre' && (
                <input className="trv-ach-champ" aria-label="Autre raison" placeholder="La raison, en quelques mots" value={corrige.autre} onChange={(e) => setCorrige({ ...corrige, autre: e.target.value })} />
              )}
              <div className="trv-ach-rang">
                <Button variant="copper" onClick={ecrireLaCorrection}>Écrire la correction</Button>
                <Button variant="ghost" onClick={() => setCorrige(null)}>Annuler</Button>
              </div>
            </div>
          )}
        </div>

        {vendre ? (
          <div className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">La vente</span>
            {estUneCase ? (
              <span className="trv-stk-sous">Vendue {f(l.venteXof ?? 0)} : le prix est celui du modèle, il se change sur sa fiche.</span>
            ) : (
              <>
                <div className="trv-stk-deux">
                  <Field label="Vendu à (F CFA)"><Input inputMode="numeric" value={vente} onChange={(e) => setVente(e.target.value)} placeholder="à poser" /></Field>
                  <Field label="Dans la ligne">
                    <Select value={ligne} onChange={(e) => setLigne(e.target.value)}>
                      {lignesDeGamme.map((c) => <option key={c.id} value={c.id}>{c.fon}</option>)}
                      {produit && !lignesDeGamme.some((c) => c.id === produit.categoryId) && <option value={produit.categoryId}>{nomDeLaLigne ?? 'Autre'}</option>}
                    </Select>
                  </Field>
                </div>
                {produit ? (
                  <span className="trv-stk-sous">Le prix se change ici, une fois : la caisse et Ma Couronne le reprennent.</span>
                ) : (
                  <div className="trv-ach-rang">
                    <span className="trv-stk-sous">Pas encore à la caisse : impossible à encaisser.</span>
                    <Button size="sm" onClick={entrerALaCaisse}>Mettre en vente</Button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">L’usage</span>
            <span>{fiche ? FAMILLES[fiche.famille].dit : ''}</span>
            <span className="trv-stk-sous">Il ne se vend pas à la caisse. Sa recette, dans « Les soins », dit combien chaque prestation en prend.</span>
            {fiche?.famille === 'meches' && (
              <div className="trv-ach-rang">
                <span>Un {fiche.unite} fait</span>
                <input className="trv-ach-champ trv-ach-champ--petit" inputMode="numeric" defaultValue={fiche.locksParPaquet ?? ''} placeholder="?" aria-label="Locks par paquet"
                  onBlur={(e) => { const n = nombre(e.target.value); if ((n || undefined) !== fiche.locksParPaquet) poserLocksParPaquet(fiche.id, n || undefined); }} />
                <span>locks</span>
              </div>
            )}
          </div>
        )}

        <div className="trv-stk-bloc">
          <span className="trv-stk-bloc__t">L’achat</span>
          {fiche ? (
            <>
              <Field label="Chez">
                <Select value={four} onChange={(e) => setFour(e.target.value)}>
                  <option value="">Pas encore choisi</option>
                  {fournisseurs.filter((x) => x.branchId === branch.id && (x.actif || x.id === four)).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
                </Select>
              </Field>
              <Field label={`Acheté à (F CFA, le ${l.unite})`}>
                <Input inputMode="numeric" value={achat} onChange={(e) => setAchat(e.target.value)} placeholder="à poser" />
              </Field>
              {vendre && (marge !== undefined ? (
                <div>
                  <span className="trv-stk-sous">Marge : {f(nombre(vente) - nombre(achat))} par {l.unite}, {marge} %</span>
                  <span className="trv-ach-jauge" style={{ display: 'block', marginTop: 6 }} aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, marge))}%` }} /></span>
                </div>
              ) : <span className="trv-stk-sous">La marge se calcule dès que les deux prix sont posés.</span>)}
            </>
          ) : <span className="trv-stk-sous">Le prix d’achat et le fournisseur se posent sur sa fiche, une fois créée.</span>}
        </div>

        <div className="trv-stk-bloc">
          <span className="trv-stk-bloc__t">L’historique</span>
          {historique.length === 0 && <span className="trv-stk-sous">{fiche ? 'Aucun mouvement encore.' : 'Il s’écrira dès que la fiche existe.'}</span>}
          {historique.length > 0 && (
            <div className="trv-stk-histo">
              {historique.slice(0, 8).map((m) => (
                <div key={m.id} className="trv-stk-histo__l">
                  <span className="trv-stk-sous">{frJour(m.date)}</span>
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{mouvementDit(m)}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{m.quantite > 0 ? '+' : ''}{quantiteDite(m.quantite)}</span>
                </div>
              ))}
            </div>
          )}
          {fiche && historique.length > 8 && (
            <div><button type="button" className="trv-ach-lien" onClick={() => ouvrir({ t: 'historique', ficheId: fiche.id })}>Voir les {historique.length} mouvements</button></div>
          )}
        </div>
      </div>

      <div className="trv-ach-tete">
        <Button variant="copper" onClick={enregistrer}>Enregistrer</Button>
        <button type="button" className="trv-ach-lien" onClick={() => setPlus((x) => !x)}>{plus ? 'Moins' : 'Plus : renommer, retirer de la vente, désactiver'}</button>
      </div>
      {plus && (
        <div className="trv-ach-encart">
          <div className="trv-stk-deux">
            <Field label="Son nom"><Input value={nom} onChange={(e) => setNom(e.target.value)} /></Field>
            {fiche && <Field label="Il se compte en"><Input value={unite} onChange={(e) => setUnite(e.target.value)} /></Field>}
          </div>
          {fiche && <Field label="Où il est rangé"><Input value={emplacement} onChange={(e) => setEmplacement(e.target.value)} /></Field>}
          <span className="trv-stk-sous">Le nom, l’unité et le rangement partent avec « Enregistrer ».</span>
          <div className="trv-ach-rang trv-ach-filet">
            {produit && !estUneCase && <Button size="sm" variant="ghost" onClick={() => void sortirDeLaVente()}>Retirer de la vente</Button>}
            {fiche && <Button size="sm" variant="ghost" onClick={() => void desactiver()}>Désactiver la fiche</Button>}
          </div>
        </div>
      )}
    </div>
  );
}
