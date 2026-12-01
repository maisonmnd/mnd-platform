/* ══ LA GAMME AU BON MOMENT, DANS LE STOCK — 1er décembre 2026 (audit B7) ══
   Une ligne sous les trois chiffres : ce que le mois a proposé, au fauteuil
   et sur la page « Régler », et ce qui est entré sur la pièce ; les soins
   compagnons proposés, et ceux qu'elle a pris depuis. « Régler » ouvre, pour
   la direction, les durées d'usage, les produits jamais proposés et les
   compagnons. La mesure et la règle sont pures (`la-gamme-au-bon-moment-pur`). */
import { useMemo, useState } from 'react';
import { Button, Modal, Select, toast } from '../../../../../ds/components';
import { useBranch } from '../../../../../shared/branches';
import { momentDuSalon } from '../../../../../shared/calendrier';
import { useAppointments } from '../../../../../shared/agenda';
import { estArchivee, useProducts, useServices } from '../../../../../shared/catalog';
import { useInvoices } from '../../../../../shared/finance';
import {
  CATEGORIES_JAMAIS_PROPOSEES, DUREE_D_USAGE_PAR_DEFAUT_JOURS, achatsDesPieces, mesureDuMois, phraseDeLaMesure, produitsRachetes,
  rachatsObserves, type CompagnonDuBonMoment, type ReglageDuBonMoment,
} from '../../../../../shared/la-gamme-au-bon-moment-pur';
import { useReglageDuBonMoment } from '../../../../../shared/la-gamme-au-bon-moment';
import { useEstDirection } from '../../_vie';

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const moisDit = (m: string): string => `${MOIS[Number(m.slice(5, 7)) - 1] ?? m}${m.slice(0, 4) === momentDuSalon().jour.slice(0, 4) ? '' : ` ${m.slice(0, 4)}`}`;
const moisAvant = (m: string, n: number): string => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

function useLaMesure() {
  const { branch } = useBranch();
  const [rdvs] = useAppointments();
  const [pieces] = useInvoices();
  const [services] = useServices();
  return useMemo(() => {
    const soinIds = new Set(services.map((s) => s.id));
    const deLaMaison = rdvs.filter((r) => !r.branchId || r.branchId === branch.id);
    const piecesDeLaMaison = pieces.filter((p) => !p.branchId || p.branchId === branch.id);
    return (mois: string) => mesureDuMois({ mois, rdvs: deLaMaison, pieces: piecesDeLaMaison, soinIds });
  }, [rdvs, pieces, services, branch.id]);
}

/** LA LIGNE DU MOIS, sous les chiffres du stock. */
export function LaGammeAuBonMomentDuMois() {
  const mesure = useLaMesure();
  const estDirection = useEstDirection();
  const [ouvert, setOuvert] = useState(false);
  const [reglage] = useReglageDuBonMoment();
  const mois = momentDuSalon().jour.slice(0, 7);
  return (
    <div className="trv-ach-plus" data-bon-moment="mesure">
      <span className="trv-cen-petit">La Gamme au bon moment</span>
      <span className="trv-stk-sous">{reglage.actif ? phraseDeLaMesure(mesure(mois), moisDit(mois)) : 'Éteinte : rien n’est proposé au fauteuil ni sur la page « Régler ».'}</span>
      <button type="button" className="trv-ach-lien" onClick={() => setOuvert(true)}>{estDirection ? 'Régler' : 'Voir'}</button>
      {ouvert && <LeReglage mesure={mesure} mois={mois} peutEcrire={estDirection} onFerme={() => setOuvert(false)} />}
    </div>
  );
}

function LeReglage({ mesure, mois, peutEcrire, onFerme }: {
  mesure: ReturnType<typeof useLaMesure>; mois: string; peutEcrire: boolean; onFerme: () => void;
}) {
  const { branch } = useBranch();
  const [produits] = useProducts();
  const [services] = useServices();
  const [pieces] = useInvoices();
  const [lu, ecris] = useReglageDuBonMoment();
  const [r, setR] = useState<ReglageDuBonMoment>(() => ({ ...lu, durees: { ...lu.durees }, compagnons: lu.compagnons.map((c) => ({ ...c, si: [...c.si] })), jamais: [...lu.jamais] }));
  const achats = useMemo(() => achatsDesPieces(pieces.filter((p) => !p.branchId || p.branchId === branch.id)), [pieces, branch.id]);
  const observes = useMemo(() => rachatsObserves(achats), [achats]);
  const rachetes = useMemo(() => produitsRachetes(achats), [achats]);
  const aVendre = produits.filter((p) => !CATEGORIES_JAMAIS_PROPOSEES.includes(p.categoryId) && p.priceXof > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
  const soins = services.filter((s) => !estArchivee(s)).sort((a, b) => a.name.localeCompare(b.name));
  const nomDe = (id: string) => services.find((s) => s.id === id)?.name ?? produits.find((p) => p.id === id)?.name ?? id;
  const pose = (c: Partial<ReglageDuBonMoment>) => setR((x) => ({ ...x, ...c }));
  const poseLaDuree = (id: string, texte: string) => {
    const durees = { ...r.durees };
    const n = Math.round(Number(texte.replace(/\D/g, '')));
    if (texte.trim() === '' || !Number.isFinite(n)) delete durees[id]; else durees[id] = Math.min(730, Math.max(0, n));
    pose({ durees });
  };
  const poseLeCompagnon = (i: number, c: Partial<CompagnonDuBonMoment>) =>
    pose({ compagnons: r.compagnons.map((x, k) => (k === i ? { ...x, ...c } : x)) });
  const enregistre = () => {
    ecris({ ...r, compagnons: r.compagnons.filter((c) => c.si.length > 0 && !!c.alors && !c.si.includes(c.alors)) });
    toast('Le réglage est enregistré.');
    onFerme();
  };
  const choix = (
    <>
      <optgroup label="Les soins">{soins.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
      <optgroup label="La Gamme">{aVendre.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
    </>
  );
  return (
    <Modal title="La Gamme au bon moment" onClose={onFerme} width={760}>
      <div className="trv-ach" style={{ gap: 14 }}>
        <p className="trv-stk-sous">
          Au fauteuil et sur la page « Régler », jusqu’à trois propositions : le produit de la recette du soin du jour, ce qu’elle a acheté et qui doit être fini, puis le compagnon de ce qu’elle prend souvent. Jamais ce qui est au seuil ou en dessous, ni une attention, ni des mèches.
        </p>
        <div className="trv-stk-groupe">
          <div className="trv-stk-groupe__t"><h4>Les trois derniers mois</h4></div>
          {[0, 1, 2].map((k) => {
            const m = moisAvant(mois, k);
            return <p key={m} className="trv-stk-sous" style={{ margin: '6px 0' }}>{phraseDeLaMesure(mesure(m), moisDit(m))}</p>;
          })}
        </div>
        <label className="trv-stk-sous" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={r.actif} disabled={!peutEcrire} onChange={(e) => pose({ actif: e.target.checked })} />
          Proposer la Gamme au bon moment
        </label>

        <div className="trv-stk-groupe">
          <div className="trv-stk-groupe__t">
            <h4>Ce qui se finit</h4>
            <span className="trv-stk-sous">en jours ; vide : {DUREE_D_USAGE_PAR_DEFAUT_JOURS} jours pour ce qui se rachète déjà, sinon jamais ; 0 : ne se finit pas</span>
          </div>
          {aVendre.map((p) => {
            const o = observes.get(p.id);
            const pose0 = r.durees[p.id];
            const jamais = r.jamais.includes(p.id);
            return (
              <div key={p.id} className="trv-stk-ligne" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1.4fr) 92px auto' }}>
                <span className="trv-stk-nom" style={{ fontSize: 14 }}>{p.name}</span>
                <span className="trv-stk-sous">
                  {o ? `racheté ${o.ecarts.length} fois, après ${o.mediane} jours (médiane)` : 'jamais racheté par une même cliente'}
                </span>
                <input className="mnd-input" inputMode="numeric" aria-label={`Durée d’usage de ${p.name}`} disabled={!peutEcrire || jamais}
                  placeholder={rachetes.has(p.id) ? String(DUREE_D_USAGE_PAR_DEFAUT_JOURS) : '—'}
                  value={pose0 === undefined ? '' : String(pose0)} onChange={(e) => poseLaDuree(p.id, e.target.value)} />
                <label className="trv-stk-sous" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="checkbox" checked={jamais} disabled={!peutEcrire}
                    onChange={(e) => pose({ jamais: e.target.checked ? [...r.jamais, p.id] : r.jamais.filter((x) => x !== p.id) })} />
                  jamais proposé
                </label>
              </div>
            );
          })}
        </div>

        <div className="trv-stk-groupe">
          <div className="trv-stk-groupe__t">
            <h4>Les compagnons</h4>
            <span className="trv-stk-sous">après tant de fois l’un, jamais l’autre : l’autre se propose</span>
          </div>
          {r.compagnons.length === 0 && <p className="trv-ach-vide">Aucun compagnon.</p>}
          {r.compagnons.map((c, i) => (
            <div key={i} className="trv-stk-ligne" style={{ gridTemplateColumns: 'minmax(0, 1.5fr) 70px minmax(0, 1.5fr) auto' }}>
              <Select aria-label="Après" value={c.si[0] ?? ''} disabled={!peutEcrire} onChange={(e) => poseLeCompagnon(i, { si: e.target.value ? [e.target.value] : [] })}>
                <option value="">Après…</option>
                {choix}
              </Select>
              <Select aria-label="Combien de fois" value={String(c.fois)} disabled={!peutEcrire} onChange={(e) => poseLeCompagnon(i, { fois: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} fois</option>)}
              </Select>
              <Select aria-label="Proposer" value={c.alors} disabled={!peutEcrire} onChange={(e) => poseLeCompagnon(i, { alors: e.target.value })}>
                <option value="">Proposer…</option>
                {choix}
              </Select>
              {peutEcrire
                ? <button type="button" className="trv-ach-lien" onClick={() => pose({ compagnons: r.compagnons.filter((_, k) => k !== i) })}>Retirer</button>
                : <span className="trv-stk-sous">{c.si.length > 1 ? `${nomDe(c.si[0])} et ${c.si.length - 1} autre(s)` : ''}</span>}
            </div>
          ))}
          {peutEcrire && (
            <div className="trv-ach-plus">
              <button type="button" className="trv-ach-lien" onClick={() => pose({ compagnons: [...r.compagnons, { si: [], fois: 2, alors: '' }] })}>Ajouter un compagnon</button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="ghost" onClick={onFerme}>{peutEcrire ? 'Annuler' : 'Fermer'}</Button>
          {peutEcrire && <Button variant="copper" onClick={enregistre}>Enregistrer</Button>}
        </div>
      </div>
    </Modal>
  );
}
