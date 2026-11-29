/* ══ LA CENTRALE D'ACHAT — les petites pièces de l'écran — 29 novembre 2026 ══
   Partagées par le panier, la comparaison, le cycle et les produits
   (LaCentrale.tsx, CentraleCycle.tsx). Aucun calcul ici : ils sont dans
   `centrale-d-achat-pur`. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fmtMoney } from '../../../../shared/currency';
import { useCommandesAchat, useLignesAchat } from '../../../../shared/stock';
import { fiabiliteLue, uniteNormale, NATURES_FRAIS, type NatureFrais, type Usage } from '../../../../shared/centrale-d-achat-pur';

export const maintenant = () => new Date().toISOString();
export const DEVISES_OFFRE = ['XOF', 'USD', 'EUR', 'CNY', 'NGN', 'GHS', 'GBP'];
export const deviseDite = (d: string) => (d === 'XOF' ? 'F' : d);
export const n3 = (x: number) => (Math.round(x * 1000) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
export const lit = (s: string): number => { const v = parseFloat(String(s).replace(/[\s  ]/g, '').replace(',', '.')); return Number.isFinite(v) ? v : NaN; };

/** LE PRIX D'UNE UNITÉ, LISIBLE. 1,6 F le millilitre s'arrondirait à « 2 F » :
    une mesure fine se dit au litre ou au kilo, toujours par `fmtMoney`. */
export function parUniteDit(xof: number | null | undefined, unite: string, currency: string): string {
  if (xof == null || !Number.isFinite(xof)) return '—';
  const u = uniteNormale(unite);
  if (xof < 100 && (u === 'ml' || u === 'g' || u === 'cl')) {
    const facteur = u === 'cl' ? 100 : 1000;
    return `${fmtMoney(xof * facteur, currency)} le ${u === 'g' ? 'kilo' : 'litre'}`;
  }
  if (xof < 100 && u === 'cm') return `${fmtMoney(xof * 100, currency)} le mètre`;
  return `${fmtMoney(xof, currency)} / ${u}`;
}

/* LES CASES S'ÉCRIVENT À LA SORTIE. Un scénario est une ligne synchronisée :
   écrire à chaque frappe pousserait la base à chaque chiffre. Chaque case
   garde son brouillon tant qu'elle a le focus ; Entrée ou la sortie
   l'enregistre, Échap l'annule (même juge que le Juste Prix). */
export function CaseNombre({ valeur, onValide, largeur = 76, ariaLabel, disabled, placeholder, vide }: {
  valeur: number | undefined; onValide: (v: number | undefined) => void; largeur?: number; ariaLabel: string;
  disabled?: boolean; placeholder?: string; vide?: boolean;
}) {
  const texte = (v: number | undefined) => (v == null || !Number.isFinite(v) ? '' : String(v).replace('.', ','));
  const [brouillon, setBrouillon] = useState(texte(valeur));
  const [focus, setFocus] = useState(false);
  const annule = useRef(false);
  useEffect(() => { if (!focus) setBrouillon(texte(valeur)); }, [valeur, focus]);
  const valide = () => {
    setFocus(false);
    if (annule.current) { annule.current = false; setBrouillon(texte(valeur)); return; }
    if (brouillon.trim() === '' && vide) { if (valeur !== undefined) onValide(undefined); return; }
    const v = lit(brouillon);
    if (Number.isFinite(v) && v >= 0) { if (v !== valeur) onValide(v); } else setBrouillon(texte(valeur));
  };
  return (
    <input
      className="mnd-input trv-cen-num" style={{ width: largeur }} inputMode="decimal" aria-label={ariaLabel} disabled={disabled}
      value={brouillon} placeholder={placeholder}
      onFocus={() => setFocus(true)} onChange={(e) => setBrouillon(e.target.value)} onBlur={valide}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') { annule.current = true; (e.target as HTMLInputElement).blur(); }
      }}
    />
  );
}

export function CaseTexte({ valeur, onValide, largeur = 120, ariaLabel, disabled, placeholder }: {
  valeur: string; onValide: (v: string) => void; largeur?: number; ariaLabel: string; disabled?: boolean; placeholder?: string;
}) {
  const [brouillon, setBrouillon] = useState(valeur);
  const [focus, setFocus] = useState(false);
  useEffect(() => { if (!focus) setBrouillon(valeur); }, [valeur, focus]);
  return (
    <input
      className="mnd-input" style={{ width: largeur }} aria-label={ariaLabel} disabled={disabled} placeholder={placeholder}
      value={brouillon} onFocus={() => setFocus(true)} onChange={(e) => setBrouillon(e.target.value)}
      onBlur={() => { setFocus(false); if (brouillon.trim() !== valeur) onValide(brouillon.trim()); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
}

export const Titre = ({ children }: { children: ReactNode }) => <div className="trv-cen-titre">{children}</div>;

export const Section = ({ titre, droite, children }: { titre: string; droite?: ReactNode; children: ReactNode }) => (
  <section style={{ marginTop: 20 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', paddingBottom: 7, borderBottom: '2px solid var(--line)', marginBottom: 10 }}>
      <span style={{ fontFamily: 'var(--font-serif)', fontSize: 16 }}>{titre}</span>
      {droite}
    </div>
    {children}
  </section>
);

export const COULEUR_NATURE: Record<NatureFrais | 'marchandise', string> = {
  marchandise: 'var(--color-indigo)', transport_international: 'var(--color-copper)', transport_local: '#C9B79C',
  douane: '#96412E', taxes: '#96412E', assurance: '#4A6B52', frais_bancaires: '#8E89A8', transit: '#9A6B1F',
  groupage: '#9A6B1F', inspection: '#8E89A8', emballage: '#C9B79C', divers: '#8E89A8',
};

export function BarreDuCout({ marchandise, frais, currency }: { marchandise: number; frais: Partial<Record<NatureFrais, number>>; currency: string }) {
  const parts = [{ n: 'Marchandise', v: marchandise, c: COULEUR_NATURE.marchandise }]
    .concat((Object.keys(frais) as NatureFrais[]).map((k) => ({ n: NATURES_FRAIS[k], v: frais[k] ?? 0, c: COULEUR_NATURE[k] })))
    .filter((p) => p.v > 0);
  const total = parts.reduce((t, p) => t + p.v, 0) || 1;
  return (
    <div>
      <div className="trv-cen-barre-cout" role="img" aria-label="Composition du coût">
        {parts.map((p) => <i key={p.n} style={{ width: `${(p.v / total) * 100}%`, background: p.c }} title={`${p.n} : ${fmtMoney(p.v, currency)}`} />)}
      </div>
      <div className="trv-cen-legende" style={{ marginTop: 5 }}>
        {parts.map((p) => <span key={p.n}><i style={{ background: p.c }} />{p.n}</span>)}
      </div>
    </div>
  );
}

export const mono = (l: { libelle: string; usage: Usage }) => {
  const mots = l.libelle.replace(/[«»·]/g, ' ').split(/\s+/).filter(Boolean);
  return <span className={`trv-cen-mono trv-cen-mono--${l.usage}`} aria-hidden="true">{((mots[0]?.[0] ?? '?') + (mots[1]?.[0] ?? '')).toUpperCase()}</span>;
};

/** LA FIABILITÉ LUE de chaque fournisseur, sur toutes ses lignes reçues. */
export function useFiabilites(): Map<string, number | null> {
  const [commandes] = useCommandesAchat();
  const [lignes] = useLignesAchat();
  return useMemo(() => {
    const parF = new Map<string, { quantiteRecue: number; defectueux?: number }[]>();
    const four = new Map(commandes.map((c) => [c.id, c.fournisseurId]));
    for (const l of lignes) { const f = four.get(l.commandeId); if (!f) continue; const t = parF.get(f) ?? []; t.push(l); parF.set(f, t); }
    return new Map([...parF.entries()].map(([f, ls]) => [f, fiabiliteLue(ls)]));
  }, [commandes, lignes]);
}
