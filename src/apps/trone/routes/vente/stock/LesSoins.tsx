/* ══ LES SOINS — ce que chaque prestation consomme — 1er décembre 2026 ═════
   L'ancien onglet « Recettes » proposait une liste déroulante de toutes les
   prestations. Ici, le plan des Achats : trois chiffres, puis les prestations
   LES PLUS FAITES d'abord, chacune avec ce qu'elle coûte en produits et sa
   part du prix. Poser dix recettes couvre l'essentiel des rendez-vous.

   Les gestes restent ceux de `stock.ts` (`poserRecette`, `retirerRecette`,
   la recette « selon ses locks » des mèches) : une recette posée fait baisser
   le stock seul, à chaque rendez-vous honoré. */
import { useMemo, useState } from 'react';
import { Button, Input, Select, refus } from '../../../../../ds/components';
import { prestationRepond } from '../../../../../shared/recherche';
import { useServices, type Service } from '../../../../../shared/catalog';
import { useAppointments } from '../../../../../shared/agenda';
import { useClients } from '../../../../../shared/clients';
import {
  coutMatiereXof, litQuantite, poserLocksParPaquet, poserRecette, recetteSelonLesLocks, retirerRecette, useConsommations,
} from '../../../../../shared/stock';
import { locksComptes, quantitePourLaTete } from '../../../../../shared/achats-simples-pur';
import { partDuPrix, prestationsFaites } from '../../../../../shared/le-stock-pur';
import { jour, quantiteDite, useLeStock, type LeStockLu } from './stock-ui';

const JOURS_REGARDES = 90;
const ilYA = (jours: number): string => {
  const d = new Date(`${jour()}T12:00:00`);
  d.setDate(d.getDate() - jours);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function LesSoins() {
  const s = useLeStock();
  const [ouvert, setOuvert] = useState<string | null>(null);
  if (ouvert) return <UneRecette s={s} serviceId={ouvert} onRetour={() => setOuvert(null)} />;
  return <ListeDesSoins s={s} ouvrir={setOuvert} />;
}

/* ═══════════ LA LISTE ═══════════ */

function ListeDesSoins({ s, ouvrir }: { s: LeStockLu; ouvrir: (serviceId: string) => void }) {
  const { branch, fiches, f } = s;
  const [services] = useServices();
  const [rdvs] = useAppointments();
  const [consommations] = useConsommations();
  const [toutes, setToutes] = useState(false);
  const [q, setQ] = useState('');

  const actives = useMemo(() => services.filter((x) => !x.archived), [services]);
  const fois = useMemo(() => prestationsFaites(rdvs, branch.id, ilYA(JOURS_REGARDES)), [rdvs, branch.id]);
  const avecRecette = useMemo(() => new Set(consommations.filter((c) => c.branchId === branch.id).map((c) => c.serviceId)), [consommations, branch.id]);
  const coutDe = (id: string) => coutMatiereXof(id, consommations, fiches, branch.id);
  const lesPlusFaites = useMemo(
    () => actives.filter((x) => (fois.get(x.id) ?? 0) > 0).sort((a, b) => (fois.get(b.id) ?? 0) - (fois.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'fr')),
    [actives, fois],
  );
  const liste = toutes
    ? actives.filter((x) => prestationRepond(x.name, q)).sort((a, b) => (fois.get(b.id) ?? 0) - (fois.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'fr'))
    : lesPlusFaites.slice(0, 10);
  const posees = actives.filter((x) => avecRecette.has(x.id));
  const parts = posees.map((x) => partDuPrix(coutDe(x.id), x.priceXof)).filter((p): p is number => p !== undefined && p > 0);
  const partMoyenne = parts.length ? Math.round(parts.reduce((t, p) => t + p, 0) / parts.length) : undefined;
  const premiere = lesPlusFaites.find((x) => !avecRecette.has(x.id));
  const tete = lesPlusFaites[0];

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Ce que chaque prestation consomme.</p>
        {premiere && <Button variant="copper" onClick={() => ouvrir(premiere.id)}>Poser une recette</Button>}
      </div>
      <div className="trv-ach-tuiles">
        <div className={`trv-ach-tuile${posees.length ? '' : ' trv-stk-tuile--alerte'}`}>
          <span className="trv-ach-tuile__nom">Avec une recette</span>
          <span className="trv-ach-tuile__chiffre">{posees.length}<small className="trv-stk-sur"> sur {actives.length}</small></span>
          <span className="trv-ach-tuile__dit">{posees.length ? 'leurs produits baissent tout seuls' : 'Le stock des soins ne baisse jamais tout seul.'}</span>
        </div>
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">La plus faite</span>
          <span className="trv-ach-tuile__chiffre trv-stk-chiffre--mot">{tete ? tete.name.split(' · ').pop() : 'Aucune encore'}</span>
          <span className="trv-ach-tuile__dit">{tete ? `${fois.get(tete.id)} fois en trois mois` : 'Aucun rendez-vous honoré en trois mois.'}</span>
        </div>
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">Coût en produits</span>
          <span className={`trv-ach-tuile__chiffre${partMoyenne !== undefined ? '' : ' trv-stk-chiffre--mot'}`}>{partMoyenne !== undefined ? `${partMoyenne} %` : 'À connaître'}</span>
          <span className="trv-ach-tuile__dit">{partMoyenne !== undefined ? 'du prix, en moyenne, pour les recettes posées' : 'Il se connaît dès la première recette.'}</span>
        </div>
      </div>

      <div>
        <div className="trv-ach-etiquette">{toutes ? `Les ${actives.length} prestations` : 'Les plus faites, ces trois derniers mois'}</div>
        {toutes && (
          <div style={{ maxWidth: 380, marginBottom: 8 }}>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une prestation" aria-label="Chercher une prestation" />
          </div>
        )}
        <div className="trv-ach-liste">
          {liste.length === 0 && <p className="trv-ach-vide">{toutes ? 'Aucune prestation ne répond.' : 'Aucun rendez-vous honoré ces trois derniers mois.'}</p>}
          {liste.map((x) => <LigneDeSoin key={x.id} x={x} fois={fois.get(x.id) ?? 0} cout={avecRecette.has(x.id) ? coutDe(x.id) : undefined} f={f} onOuvrir={() => ouvrir(x.id)} />)}
        </div>
      </div>
      <div className="trv-ach-plus">
        <span className="trv-cen-petit">Plus :</span>
        <button type="button" className="trv-ach-lien" onClick={() => setToutes((v) => !v)}>
          {toutes ? 'seulement les plus faites' : `les ${actives.length} prestations`}
        </button>
      </div>
    </div>
  );
}

function LigneDeSoin({ x, fois, cout, f, onOuvrir }: { x: Service; fois: number; cout: number | undefined; f: (n: number) => string; onOuvrir: () => void }) {
  const part = cout !== undefined ? partDuPrix(cout, x.priceXof) : undefined;
  return (
    <div className="trv-stk-ligne trv-stk-ligne--soin">
      <div style={{ minWidth: 0 }}>
        <div className="trv-stk-nom">{x.name}</div>
        <div className="trv-stk-sous">{[fois ? `${fois} fois` : 'pas faite en trois mois', x.priceXof > 0 ? f(x.priceXof) : ''].filter(Boolean).join(' · ')}</div>
      </div>
      <div style={{ fontVariantNumeric: 'tabular-nums' }}>
        {cout !== undefined ? <>{f(cout)}{part !== undefined ? <span className="trv-stk-sous"> · {part} %</span> : null}</> : <span className="trv-stk-sous">coût inconnu</span>}
      </div>
      <span className={`trv-stk-etat trv-stk-etat--${cout !== undefined ? 'assez' : 'bientot'}`}>{cout !== undefined ? 'Recette posée' : 'Sans recette'}</span>
      <div className="trv-stk-actions">
        <Button size="sm" variant={cout !== undefined ? 'ghost' : undefined} onClick={onOuvrir}>{cout !== undefined ? 'Ouvrir' : 'Poser la recette'}</Button>
      </div>
    </div>
  );
}

/* ═══════════ UNE RECETTE ═══════════ */

function UneRecette({ s, serviceId, onRetour }: { s: LeStockLu; serviceId: string; onRetour: () => void }) {
  const { branch, fiches, f } = s;
  const [services] = useServices();
  const [consommations] = useConsommations();
  const [clients] = useClients();
  const [ajout, setAjout] = useState<{ produitId: string; qte: string }>({ produitId: '', qte: '' });
  const [essai, setEssai] = useState('');
  const service = services.find((x) => x.id === serviceId);

  /* LA RECETTE AU NOMBRE DE LOCKS (les mèches) : l'essai se fait sur une
     tête, par défaut la moyenne des fiches comptées. */
  const moyenne = useMemo(() => {
    const n = clients.map((c) => locksComptes(c.lockCount)).filter((x): x is number => x != null);
    return n.length ? Math.round(n.reduce((t, x) => t + x, 0) / n.length) : 0;
  }, [clients]);
  const tete = litQuantite(essai) || moyenne;
  const recette = consommations.filter((c) => c.branchId === branch.id && c.serviceId === serviceId);
  const selonLesLocks = recette.some((c) => c.selonLesLocks);
  const cout = coutMatiereXof(serviceId, consommations, fiches, branch.id, selonLesLocks ? tete : undefined);
  const pourLesSoins = fiches.filter((p) => p.branchId === branch.id && p.actif && p.famille !== 'revente' && p.famille !== 'equipement')
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const produit = (id: string) => fiches.find((p) => p.id === id);

  if (!service) {
    return (
      <div className="trv-ach">
        <p className="trv-ach-vide">Cette prestation n’est plus au Catalogue.</p>
        <div><button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir aux soins</button></div>
      </div>
    );
  }
  const part = partDuPrix(cout, service.priceXof);
  const ajouter = () => {
    const p = produit(ajout.produitId);
    if (!p) { refus('Choisissez le produit.'); return; }
    const r = poserRecette(branch.id, serviceId, p, litQuantite(ajout.qte) || 0);
    if (!r.ok) { refus(r.erreur); return; }
    setAjout({ produitId: '', qte: '' });
  };

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir aux soins</button>
        <span className="trv-stk-sous">{service.priceXof > 0 ? `vendue ${f(service.priceXof)}` : ''}</span>
      </div>
      <h3 className="trv-stk-fichetete__nom">{service.name}</h3>

      <div className="trv-ach-encart">
        <span className="trv-stk-bloc__t">Ce qu’elle consomme</span>
        {recette.length === 0 && <span className="trv-stk-sous">Aucun produit encore : cette prestation ne fait rien baisser. Un dixième de flacon s’écrit 0,1.</span>}
        {selonLesLocks && (
          <div className="trv-ach-rang trv-ach-filet">
            <span>Essai sur une tête de</span>
            <input className="trv-ach-champ trv-ach-champ--petit" inputMode="numeric" value={essai} placeholder={String(moyenne || '')} aria-label="Nombre de locks pour l’essai" onChange={(e) => setEssai(e.target.value)} />
            <span>locks</span>
            {!essai && moyenne > 0 && <span className="trv-stk-sous">la moyenne de vos clientes</span>}
          </div>
        )}
        {recette.map((c) => {
          const p = produit(c.produitId);
          const qte = quantitePourLaTete(c, p?.locksParPaquet, tete);
          const calcule = c.selonLesLocks && (p?.locksParPaquet ?? 0) > 0 && tete > 0;
          return (
            <div key={c.id} className="trv-ach-filet" style={{ display: 'grid', gap: 6 }}>
              <div className="trv-ach-rang" style={{ justifyContent: 'space-between' }}>
                <span>{p?.nom ?? 'Fiche retirée'}</span>
                <span className="trv-ach-rang">
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{quantiteDite(qte)} {c.unite}{calcule ? ` pour ${tete} locks` : ''}</span>
                  <span className="trv-stk-sous">{p ? f(qte * p.prixAchatXof) : ''}</span>
                  <Button size="sm" variant="ghost" onClick={() => retirerRecette(c)}>Retirer</Button>
                </span>
              </div>
              {p && (p.famille === 'meches' || c.selonLesLocks) && (
                <div className="trv-ach-rang" style={{ fontSize: 13 }}>
                  <select className="trv-ach-champ" value={c.selonLesLocks ? 'locks' : 'fixe'} aria-label="La quantité" onChange={(e) => recetteSelonLesLocks(c, e.target.value === 'locks')}>
                    <option value="fixe">Toujours {quantiteDite(c.quantite)} {c.unite}</option>
                    <option value="locks">Selon ses locks</option>
                  </select>
                  {c.selonLesLocks && (
                    <>
                      <span>un {p.unite} fait</span>
                      <input className="trv-ach-champ trv-ach-champ--petit" inputMode="numeric" defaultValue={p.locksParPaquet ?? ''} placeholder="?" aria-label="Locks par paquet"
                        onBlur={(e) => { const n = litQuantite(e.target.value); if ((n || undefined) !== p.locksParPaquet) poserLocksParPaquet(p.id, n || undefined); }} />
                      <span>locks</span>
                      <span className="trv-stk-sous">
                        {(p.locksParPaquet ?? 0) > 0 ? `arrondi au ${p.unite} du dessus ; sans comptage sur la fiche cliente, ${quantiteDite(c.quantite)}` : 'posez ce que vous constatez au fauteuil'}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <div className="trv-ach-rang trv-ach-filet">
          <Select value={ajout.produitId} onChange={(e) => setAjout({ ...ajout, produitId: e.target.value })} aria-label="Produit consommé" style={{ flex: '1 1 220px' }}>
            <option value="">Un produit de plus…</option>
            {pourLesSoins.map((p) => <option key={p.id} value={p.id}>{p.nom} ({p.unite})</option>)}
          </Select>
          <input className="trv-ach-champ" inputMode="decimal" placeholder="quantité" aria-label="Quantité" style={{ width: 96, textAlign: 'right' }} value={ajout.qte} onChange={(e) => setAjout({ ...ajout, qte: e.target.value })} />
          <Button size="sm" onClick={ajouter}>Ajouter</Button>
        </div>
        <div className="trv-ach-total">
          <span>Coût en produits{part !== undefined ? ` · ${part} % du prix` : ''}</span>
          <b>{f(cout)}</b>
        </div>
        <span className="trv-stk-sous">
          Reposer un produit déjà présent remplace sa ligne. Ce qui se vend à la caisse ne se met pas en recette.
          {pourLesSoins.length === 0 ? ' Aucun produit dans « Pour les soins » : ajoutez-les d’abord dans « Le stock ».' : ''}
        </span>
      </div>
    </div>
  );
}
