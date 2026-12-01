/* ══ TOUT L'HISTORIQUE DU STOCK — 1er décembre 2026 ════════════════════════
   L'ancien onglet « Journal », rangé sous « Plus » du stock : chaque fiche
   montre déjà ses derniers mouvements ; ici, tous, à filtrer. Le solde après
   chaque ligne se calcule sur le journal ENTIER, avant tout filtre. */
import { useMemo, useState } from 'react';
import { Button, Input, Select } from '../../../../../ds/components';
import { prestationRepond } from '../../../../../shared/recherche';
import { soldesApres, type MouvementStock } from '../../../../../shared/stock';
import { MOUVEMENTS_DITS, mouvementDit } from '../../../../../shared/le-stock-pur';
import { frJour, quantiteDite, type LeStockLu } from './stock-ui';

type Filtre = 'tous' | 'recus' | 'sortis' | 'corrections' | 'pertes';
const FILTRES: { k: Filtre; l: string }[] = [
  { k: 'tous', l: 'Tous' }, { k: 'recus', l: 'Reçus' }, { k: 'sortis', l: 'Sortis' }, { k: 'corrections', l: 'Corrections' }, { k: 'pertes', l: 'Pertes' },
];
const passe = (m: MouvementStock, f: Filtre): boolean => {
  if (f === 'tous') return true;
  if (f === 'recus') return m.type === 'entree_achat';
  if (f === 'sortis') return m.type === 'sortie_vente' || m.type === 'sortie_service' || m.type === 'fabrication';
  if (f === 'corrections') return m.type === 'ajustement';
  return m.type === 'perte';
};

export default function Historique({ s, ficheId, onRetour }: { s: LeStockLu; ficheId?: string; onRetour: () => void }) {
  const { mouvements, fiches, branch } = s;
  const [q, setQ] = useState('');
  const [filtre, setFiltre] = useState<Filtre>('tous');
  const [produitF, setProduitF] = useState(ficheId ?? '');
  const [montre, setMontre] = useState(60);
  const fiche = (id: string) => fiches.find((x) => x.id === id);
  const soldes = useMemo(() => soldesApres(mouvements), [mouvements]);
  const fichesTriees = useMemo(() => fiches.filter((x) => x.branchId === branch.id).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), [fiches, branch.id]);
  const liste = useMemo(() => mouvements
    .filter((m) => m.branchId === branch.id && passe(m, filtre) && (!produitF || m.produitId === produitF))
    .filter((m) => {
      if (!q.trim()) return true;
      const p = fiches.find((x) => x.id === m.produitId);
      return prestationRepond(`${p?.nom ?? ''} ${p?.code ?? ''} ${m.reference ?? ''} ${m.note ?? ''}`, q);
    })
    .slice()
    .reverse(), [mouvements, branch.id, filtre, produitF, q, fiches]);

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Tout l’historique du stock.</p>
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir au stock</button>
      </div>
      <div className="trv-stk-rayons">
        {FILTRES.map((x) => (
          <button key={x.k} type="button" className="trv-ach-choix" aria-pressed={filtre === x.k} onClick={() => setFiltre(x.k)}>{x.l}</button>
        ))}
        <Select value={produitF} onChange={(e) => setProduitF(e.target.value)} style={{ minWidth: 170 }} aria-label="Produit">
          <option value="">Tous les produits</option>
          {fichesTriees.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
        </Select>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher (produit, référence, raison)" aria-label="Chercher dans l’historique" style={{ flex: '1 1 200px' }} />
      </div>
      <div className="trv-stk-sous">{liste.length.toLocaleString('fr-FR')} mouvement{liste.length > 1 ? 's' : ''}</div>
      <div style={{ overflowX: 'auto' }}>
        <table className="tre-table">
          <thead>
            <tr><th>Jour</th><th>Produit</th><th>Mouvement</th><th style={{ textAlign: 'right' }}>Quantité</th><th>Référence</th><th style={{ textAlign: 'right' }}>Il en restait</th></tr>
          </thead>
          <tbody>
            {liste.slice(0, montre).map((m) => {
              const p = fiche(m.produitId);
              return (
                <tr key={m.id}>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{frJour(m.date)}</td>
                  <td style={{ fontSize: 13.5 }}>{p ? p.nom : 'Fiche retirée'}</td>
                  <td style={{ fontSize: 13.5 }}>{m.type === 'ajustement' || m.type === 'perte' ? mouvementDit(m) : MOUVEMENTS_DITS[m.type]}</td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {m.quantite > 0 ? '+' : ''}{quantiteDite(m.quantite)}{p ? ` ${p.unite}` : ''}
                  </td>
                  <td className="mnd-muted" style={{ fontSize: 12 }}>{m.reference ?? ''}</td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{quantiteDite(soldes.get(m.id) ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {liste.length === 0 && <p className="trv-ach-vide">Aucun mouvement : l’historique s’écrit à la première vente, réception ou prestation.</p>}
      {liste.length > montre && (
        <div><Button variant="ghost" size="sm" onClick={() => setMontre((n) => n + 120)}>Afficher plus · {liste.length - montre} restants</Button></div>
      )}
    </div>
  );
}
