/* ══ COMPTER — l'inventaire, un rayon à la fois — 1er décembre 2026 ════════
   Le même plan que les Achats : trois chiffres, une ligne par produit, son
   état en mots. On tape ce qu'on compte devant l'étagère ; l'écart se dit en
   francs, sa raison en un toucher, et la validation écrit les corrections à
   l'historique. UNE LIGNE NON COMPTÉE N'ÉCRIT RIEN : le silence n'est pas un
   zéro. Les gestes sont ceux de `stock.ts` (`ajusterStock`, `declarerPerte`). */
import { useMemo, useState } from 'react';
import { Button, demande, refus, toast } from '../../../../../ds/components';
import { litQuantite, ajusterStock, corrigerStockGamme, declarerPerte, type ProduitStock } from '../../../../../shared/stock';
import { productsStore, type Product } from '../../../../../shared/catalog';
import {
  ORDRE_DES_RAYONS, RAISONS_DE_CORRECTION, RAYONS, dernierComptage, ecartDuComptage, estUnePerte, etatDuComptage, noteDuComptage, valeurDeLEcart,
  type Rayon,
} from '../../../../../shared/le-stock-pur';
import { frJour, jour, quantiteDite, uniteDite, useLeStock } from './stock-ui';

/** Ce qui se compte : une fiche, ou un produit de la Gamme qui n'en a pas encore. */
type ACompter = {
  cle: string; ligneCle: string; nom: string; rayon: Rayon; unite: string; theorique: number;
  fiche?: ProduitStock; produit?: Product; achatXof?: number; venteXof?: number;
};

export default function Compter({ seulement, onTout }: { seulement: string[] | null; onTout: () => void }) {
  const s = useLeStock();
  const { lignes, stocks, branch, f, mouvements } = s;
  const [rayon, setRayon] = useState<Rayon>('vendre');
  const [comptes, setComptes] = useState<Record<string, string>>({});
  const [raisons, setRaisons] = useState<Record<string, string>>({});

  const tout = useMemo<ACompter[]>(() => lignes.flatMap((l): ACompter[] => (l.fiches.length > 1
    ? l.fiches.map((x) => ({
      cle: `${l.cle}#${x.id}`, ligneCle: l.cle, nom: x.nom, rayon: l.rayon, unite: x.unite, theorique: stocks.get(x.id) ?? 0,
      fiche: x, achatXof: x.prixAchatXof, venteXof: l.venteXof,
    }))
    : [{
      cle: l.cle, ligneCle: l.cle, nom: l.nom, rayon: l.rayon, unite: l.unite, theorique: l.stock,
      fiche: l.fiches[0], produit: l.produit, achatXof: l.achatXof, venteXof: l.venteXof,
    }])), [lignes, stocks]);
  const liste = seulement ? tout.filter((x) => seulement.includes(x.ligneCle)) : tout.filter((x) => x.rayon === rayon);

  /** Ce qui est tapé : un nombre entier d'unités, ou rien. */
  const compteDe = (x: ACompter): number | null => {
    const brut = (comptes[x.cle] ?? '').trim();
    if (!brut) return null;
    const n = litQuantite(brut);
    return Number.isFinite(n) ? Math.round(n) : null;
  };
  const ecartDe = (x: ACompter): number | null => ecartDuComptage(x.theorique, compteDe(x));
  const comptees = liste.filter((x) => ecartDe(x) !== null);
  const ecarts = comptees.filter((x) => ecartDe(x) !== 0);
  const valeur = ecarts.reduce((t, x) => t + valeurDeLEcart(x, ecartDe(x) ?? 0), 0);
  const sansRaison = ecarts.filter((x) => !(raisons[x.cle] ?? '').trim());
  const dernier = useMemo(() => dernierComptage(mouvements, branch.id), [mouvements, branch.id]);
  const signe = (v: number) => (v > 0 ? `+${f(v)}` : v < 0 ? `−${f(-v)}` : f(0));

  const valider = async () => {
    if (!comptees.length) { toast('Rien n’est compté : rien à écrire.'); return; }
    if (sansRaison.length) { refus(`Il manque la raison de ${sansRaison.length} écart${sansRaison.length > 1 ? 's' : ''} : l’historique la gardera.`); return; }
    const justes = comptees.length - ecarts.length;
    if (!ecarts.length) { setComptes({}); setRaisons({}); toast(`Tout est juste (${justes} compté${justes > 1 ? 's' : ''}) : rien à écrire.`); if (seulement) onTout(); return; }
    if (!await demande({
      quoi: 'Le stock',
      titre: `Écrire ${ecarts.length} correction${ecarts.length > 1 ? 's' : ''} à l’historique ?`,
      dit: `${signe(valeur)} d’écart, datées d’aujourd’hui, chacune avec sa raison.`,
      scelle: 'Une correction écrite ne s’efface pas : il faudra en écrire une autre pour la reprendre.',
      accepter: `Écrire les ${ecarts.length}`, refuser: 'Ne rien écrire', dur: true,
    })) return;
    let ecrits = 0;
    for (const x of ecarts) {
      const n = compteDe(x);
      const e = ecartDe(x);
      if (n === null || e === null) continue;
      const raison = (raisons[x.cle] ?? '').trim();
      const note = noteDuComptage(frJour(jour()), raison);
      if (x.fiche) {
        const r = estUnePerte(raison, e) ? declarerPerte(x.fiche, -e, note, jour()) : ajusterStock(x.fiche, n, note, jour());
        if (r.ok) ecrits += 1;
      } else if (x.produit) {
        /* Pas encore de fiche : elle naît avec ce comptage ; à défaut, l'ancien compteur. */
        const id = x.produit.id;
        if (!corrigerStockGamme(id, n, note, jour(), branch.id)) productsStore.set((prev) => prev.map((p) => (p.id === id ? { ...p, stock: n } : p)));
        ecrits += 1;
      }
    }
    setComptes({});
    setRaisons({});
    toast(`${ecrits} correction${ecrits > 1 ? 's écrites' : ' écrite'} à l’historique${justes ? `, ${justes} produit${justes > 1 ? 's' : ''} juste${justes > 1 ? 's' : ''}` : ''}.`);
    if (seulement) onTout();
  };

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Comptez un rayon à la fois.</p>
        <Button variant="copper" onClick={() => void valider()}>Valider le comptage</Button>
      </div>
      <div className="trv-ach-tuiles">
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">Dernier comptage écrit</span>
          <span className="trv-ach-tuile__chiffre trv-stk-chiffre--mot">{dernier ? frJour(dernier) : 'Jamais'}</span>
          <span className="trv-ach-tuile__dit">{dernier ? 'ses corrections sont à l’historique' : 'aucune correction de comptage encore'}</span>
        </div>
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">Comptés</span>
          <span className="trv-ach-tuile__chiffre">{comptees.length}<small className="trv-stk-sur"> sur {liste.length}</small></span>
          <span className="trv-ach-tuile__dit">{seulement ? 'les produits à recompter' : `dans « ${RAYONS[rayon]} »`}</span>
        </div>
        <div className={`trv-ach-tuile${ecarts.length ? ' trv-stk-tuile--alerte' : ''}`}>
          <span className="trv-ach-tuile__nom">L’écart</span>
          <span className="trv-ach-tuile__chiffre">{signe(valeur)}</span>
          <span className="trv-ach-tuile__dit">{ecarts.length ? `${ecarts.length} écart${ecarts.length > 1 ? 's' : ''}, au prix d’achat, sinon de vente` : 'Aucun écart pour l’instant.'}</span>
        </div>
      </div>

      <div className="trv-stk-rayons">
        {seulement && <button type="button" className="trv-ach-choix" aria-pressed="true">À recompter · {liste.length}</button>}
        {ORDRE_DES_RAYONS.map((r) => (
          <button key={r} type="button" className="trv-ach-choix" aria-pressed={!seulement && rayon === r} onClick={() => { setRayon(r); if (seulement) onTout(); }}>
            {RAYONS[r]} · {tout.filter((x) => x.rayon === r).length}
          </button>
        ))}
      </div>
      <p className="trv-stk-sous">Une ligne laissée vide ne change rien.</p>

      <div className="trv-ach-liste">
        {liste.length === 0 && <p className="trv-ach-vide">Rien à compter ici.</p>}
        {liste.map((x) => {
          const e = ecartDe(x);
          const etat = etatDuComptage(e);
          return (
            <div key={x.cle} className="trv-stk-compte">
              <div style={{ minWidth: 0 }}>
                <div className="trv-stk-nom">{x.nom}</div>
                <div className="trv-stk-sous">Le Trône dit {quantiteDite(x.theorique)} {uniteDite(x.theorique, x.unite)}</div>
              </div>
              <input
                className="trv-ach-champ" inputMode="numeric" placeholder="compté" aria-label={`Compté : ${x.nom}`} style={{ textAlign: 'right' }}
                value={comptes[x.cle] ?? ''} onChange={(ev) => setComptes((prev) => ({ ...prev, [x.cle]: ev.target.value }))}
              />
              <span className={`trv-stk-etat trv-stk-etat--${etat.ton}`}>{etat.mot}</span>
              <span className="trv-stk-sous" style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', textAlign: 'right' }}>
                {e ? signe(valeurDeLEcart(x, e)) : ''}
              </span>
              {e !== null && e !== 0 && (
                <div className="trv-stk-compte__raisons trv-ach-rang">
                  {RAISONS_DE_CORRECTION.map((r) => (
                    <button key={r} type="button" className="trv-ach-choix" aria-pressed={raisons[x.cle] === r} onClick={() => setRaisons((prev) => ({ ...prev, [x.cle]: r }))}>{r}</button>
                  ))}
                  <input
                    className="trv-ach-champ" placeholder="ou une autre raison" aria-label={`Autre raison : ${x.nom}`} style={{ flex: '1 1 180px' }}
                    value={RAISONS_DE_CORRECTION.includes(raisons[x.cle] ?? '') ? '' : raisons[x.cle] ?? ''}
                    onChange={(ev) => setRaisons((prev) => ({ ...prev, [x.cle]: ev.target.value }))}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
