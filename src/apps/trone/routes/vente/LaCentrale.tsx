/* ══ LA CENTRALE D'ACHAT — l'écran — 29 novembre 2026 ═══════════════════
   Maquette HomPkSn9ikP45nGriLZjLm, « construis » le même jour.

   CET ÉCRAN NE CALCULE RIEN. Le coût de revient, les conversions d'emballage,
   la comparaison et le plan d'approbation vivent dans `centrale-d-achat-pur`
   (éprouvé par `verifie-la-centrale`) ; les écritures dans `centrale.ts`.
   L'écran montre, et pose les gestes.

   LES CASES S'ÉCRIVENT À LA SORTIE. Un scénario est une ligne synchronisée :
   écrire à chaque frappe pousserait la base à chaque chiffre. Chaque case
   garde son brouillon tant qu'elle a le focus ; Entrée ou la sortie
   l'enregistre, Échap l'annule (même juge que le Juste Prix). */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Field, Input, Modal, Segs, Select, demande, demandeUnTexte, refus, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { useStaff } from '../../../../shared/auth';
import { prestationRepond } from '../../../../shared/recherche';
import {
  useProduitsStock, useFournisseurs, useMouvementsStock, useLignesAchat, useCommandesAchat,
  reappro, FAMILLES, type ProduitStock, type Fournisseur,
} from '../../../../shared/stock';
import {
  calculeScenario, unitesParColis, colisPourBesoin, jugeLesOffres, attributsDe, attributsInvalides, cheminDe,
  fiabiliteLue, unitesDites, uniteNormale,
  USAGES, NATURES_FRAIS, CLES,
  type Usage, type NatureFrais, type Cle, type Frais, type LigneAchat, type Portee, type Emballage, type DefAttribut, type TypeAttribut,
  type ResultatScenario, type LigneCalculee,
} from '../../../../shared/centrale-d-achat-pur';
import {
  useScenariosAchat, useOffresAchat, useCategoriesAchat,
  creerScenario, majScenario, dupliquerScenario, abandonnerScenario, approuverScenario,
  ligneDepuisOffre, ligneDepuisFiche, usageDeLaFamille, contexteDuScenario,
  poserCategorie, renommerCategorie, retirerCategorie, poserAttribut, retirerAttribut, rangerFiche, poserLesCategoriesDeDepart,
  poserOffre, remplacerOffre, eteindreOffre,
  type ScenarioAchat, type OffreAchat, type CategorieAchat, type ChampsOffre,
} from '../../../../shared/centrale';
import { todayISO } from '../clients/_shared';

const maintenant = () => new Date().toISOString();
const DEVISES_OFFRE = ['XOF', 'USD', 'EUR', 'CNY', 'NGN', 'GHS', 'GBP'];
const deviseDite = (d: string) => (d === 'XOF' ? 'F' : d);
const n3 = (x: number) => (Math.round(x * 1000) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
const lit = (s: string): number => { const v = parseFloat(String(s).replace(/[\s  ]/g, '').replace(',', '.')); return Number.isFinite(v) ? v : NaN; };

/** LE PRIX D'UNE UNITÉ, LISIBLE. 1,6 F le millilitre s'arrondirait à « 2 F » :
    une mesure fine se dit au litre ou au kilo, toujours par `fmtMoney`. */
function parUniteDit(xof: number | null | undefined, unite: string, currency: string): string {
  if (xof == null || !Number.isFinite(xof)) return '—';
  const u = uniteNormale(unite);
  if (xof < 100 && (u === 'ml' || u === 'g' || u === 'cl')) {
    const facteur = u === 'cl' ? 100 : 1000;
    return `${fmtMoney(xof * facteur, currency)} le ${u === 'g' ? 'kilo' : 'litre'}`;
  }
  if (xof < 100 && u === 'cm') return `${fmtMoney(xof * 100, currency)} le mètre`;
  return `${fmtMoney(xof, currency)} / ${u}`;
}

/* ═══════════ LES CASES ═══════════ */

function CaseNombre({ valeur, onValide, largeur = 76, ariaLabel, disabled, placeholder, vide }: {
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

function CaseTexte({ valeur, onValide, largeur = 120, ariaLabel, disabled, placeholder }: {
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

const Titre = ({ children }: { children: ReactNode }) => <div className="trv-cen-titre">{children}</div>;

const Section = ({ titre, droite, children }: { titre: string; droite?: ReactNode; children: ReactNode }) => (
  <section style={{ marginTop: 20 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', paddingBottom: 7, borderBottom: '2px solid var(--line)', marginBottom: 10 }}>
      <span style={{ fontFamily: 'var(--font-serif)', fontSize: 16 }}>{titre}</span>
      {droite}
    </div>
    {children}
  </section>
);

const COULEUR_NATURE: Record<NatureFrais | 'marchandise', string> = {
  marchandise: 'var(--color-indigo)', transport_international: 'var(--color-copper)', transport_local: '#C9B79C',
  douane: '#96412E', taxes: '#96412E', assurance: '#4A6B52', frais_bancaires: '#8E89A8', transit: '#9A6B1F',
  groupage: '#9A6B1F', inspection: '#8E89A8', emballage: '#C9B79C', divers: '#8E89A8',
};

function BarreDuCout({ marchandise, frais, currency }: { marchandise: number; frais: Partial<Record<NatureFrais, number>>; currency: string }) {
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

const mono = (l: { libelle: string; usage: Usage }) => {
  const mots = l.libelle.replace(/[«»·]/g, ' ').split(/\s+/).filter(Boolean);
  return <span className={`trv-cen-mono trv-cen-mono--${l.usage}`} aria-hidden="true">{((mots[0]?.[0] ?? '?') + (mots[1]?.[0] ?? '')).toUpperCase()}</span>;
};

/* ═══════════ L'ÉCRAN ═══════════ */

type Vue = 'panier' | 'produits';

export default function LaCentrale({ onVoirLesAchats }: { onVoirLesAchats: () => void }) {
  const [vue, setVue] = useState<Vue>('panier');
  return (
    <div style={{ marginTop: 14 }}>
      <Segs<Vue>
        options={[{ value: 'panier', label: 'Le panier' }, { value: 'produits', label: 'Les produits et leurs offres' }]}
        value={vue} onChange={setVue}
      />
      {vue === 'panier' && <LePanier onVoirLesAchats={onVoirLesAchats} />}
      {vue === 'produits' && <LesProduits />}
    </div>
  );
}

/* ═══════════ LE PANIER ═══════════ */

function useFiabilites(): Map<string, number | null> {
  const [commandes] = useCommandesAchat();
  const [lignes] = useLignesAchat();
  return useMemo(() => {
    const parF = new Map<string, { quantiteRecue: number; defectueux?: number }[]>();
    const four = new Map(commandes.map((c) => [c.id, c.fournisseurId]));
    for (const l of lignes) { const f = four.get(l.commandeId); if (!f) continue; const t = parF.get(f) ?? []; t.push(l); parF.set(f, t); }
    return new Map([...parF.entries()].map(([f, ls]) => [f, fiabiliteLue(ls)]));
  }, [commandes, lignes]);
}

export function LePanier({ onVoirLesAchats }: { onVoirLesAchats: () => void }) {
  const { branch, currency } = useBranch();
  const moi = useStaff();
  const direction = moi?.role === 'souverain' || moi?.role === 'gerant';
  const [scenarios] = useScenariosAchat();
  const [produits] = useProduitsStock();
  const [mouvements] = useMouvementsStock();
  const [fournisseurs] = useFournisseurs();
  const [offres] = useOffresAchat();
  const [actifId, setActifId] = useState<string>('');
  const [affichage, setAffichage] = useState<'tableur' | 'fiche'>('tableur');
  const [ligneOuverte, setLigneOuverte] = useState<string>('');
  const [ajout, setAjout] = useState(false);
  const [nouveauFrais, setNouveauFrais] = useState(false);
  const [voirAbandonnes, setVoirAbandonnes] = useState(false);
  const [comparaison, setComparaison] = useState(false);

  const miens = useMemo(() => scenarios.filter((s) => s.branchId === branch.id).sort((a, b) => b.majLe.localeCompare(a.majLe)), [scenarios, branch.id]);
  const visibles = miens.filter((s) => voirAbandonnes || s.statut !== 'abandonne');
  const s = miens.find((x) => x.id === actifId) ?? visibles.find((x) => x.statut === 'brouillon') ?? visibles[0];
  const r = useMemo(() => (s ? calculeScenario(s) : null), [s]);
  const lecture = !s || s.statut !== 'brouillon';
  const fourDe = (id: string) => fournisseurs.find((f) => f.id === id);
  const ficheDe = (id?: string) => (id ? produits.find((p) => p.id === id) : undefined);
  const mes = (f: (x: ScenarioAchat) => ScenarioAchat) => { if (!s) return; const res = majScenario(s.id, maintenant(), f); if (!res.ok) refus(res.erreur); };
  const majLigne = (id: string, champs: Partial<LigneAchat>) => mes((x) => ({ ...x, lignes: x.lignes.map((l) => (l.id === id ? { ...l, ...champs } : l)) }));

  const nouveau = async (depart?: 'reassort') => {
    const nom = await demandeUnTexte({ quoi: 'La Centrale', titre: 'Nommer ce scénario ?', etiquette: 'Son nom', gabarit: 'Le réassort de décembre', valeur: depart ? 'Ce qui est à racheter' : '', accepter: 'Créer le scénario' });
    if (nom == null) return;
    const res = creerScenario(branch.id, nom, moi?.name ?? '', maintenant());
    if (!res.ok || !res.id) { refus(res.ok ? undefined : res.erreur); return; }
    if (depart === 'reassort') {
      const groupes = reappro(produits, mouvements, branch.id);
      const lignes: LigneAchat[] = [];
      for (const liste of groupes.values()) {
        for (const x of liste) {
          const meilleure = offres.filter((o) => o.active && o.produitId === x.produit.id)
            .map((o) => ({ o, c: unitesParColis(o.emballage, x.produit.unite) }))
            .filter((y) => y.c.ok)[0];
          if (meilleure && meilleure.c.ok) {
            lignes.push(ligneDepuisOffre(meilleure.o, x.produit, Math.max(1, colisPourBesoin(meilleure.o, x.aCommander, meilleure.c.unites)), usageDeLaFamille(x.produit.famille)));
          } else {
            lignes.push({ ...ligneDepuisFiche(x.produit, usageDeLaFamille(x.produit.famille)), colis: x.aCommander });
          }
        }
      }
      majScenario(res.id, maintenant(), (sc) => ({ ...sc, lignes: avecEnvois(sc, lignes, fournisseurs) }));
      toast(lignes.length ? `${lignes.length} ligne${lignes.length > 1 ? 's' : ''} posée${lignes.length > 1 ? 's' : ''} depuis la liste de courses.` : 'Rien sous les seuils : le scénario part vide.');
    }
    setActifId(res.id);
  };

  const approuver = async () => {
    if (!s || !r) return;
    const bons = new Set(s.lignes.filter((l) => l.colis > 0).map((l) => l.fournisseurId)).size;
    const oui = await demande({
      quoi: 'La Centrale', titre: `Approuver « ${s.nom} » ?`,
      dit: `${bons} bon${bons > 1 ? 's' : ''} de commande naîtr${bons > 1 ? 'ont' : 'a'} au brouillon, un par fournisseur, au prix et au taux d’aujourd’hui. Les lignes libres deviennent des fiches.`,
      suite: `Coût de revient estimé : ${fmtMoney(r.totalXof, currency)}, dont ${fmtMoney(r.fraisXof, currency)} de frais.`,
      scelle: 'Le scénario se fige : pour le changer ensuite, on le duplique.',
      accepter: 'Approuver et faire les bons', refuser: 'Pas encore',
    });
    if (!oui) return;
    const res = approuverScenario(s.id, { parNom: moi?.name ?? '', date: todayISO(), maintenant: maintenant() });
    if (!res.ok) { refus(res.erreur); return; }
    toast(`Approuvé : ${res.numeros.join(', ')} au brouillon, dans les Achats.`);
  };

  if (!s) {
    return (
      <div style={{ marginTop: 16, border: '1px dashed var(--hairline)', borderRadius: 4, padding: 18, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
        <span style={{ fontFamily: 'var(--font-serif)', fontSize: 18 }}>Aucun scénario d’achat.</span>
        <span className="mnd-muted" style={{ fontSize: 13, maxWidth: '64ch' }}>
          Un scénario mêle ce que vous voulez acheter, chez qui, dans quelle devise, avec ses frais jusqu’au salon. Rien n’entre au stock et rien ne sort d’une caisse avant votre oui.
        </span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="copper" onClick={() => nouveau('reassort')}>Partir de ce qui est à racheter</Button>
          <Button variant="ghost" onClick={() => nouveau()}>Un scénario vide</Button>
        </div>
      </div>
    );
  }

  const devisesUtilisees = [...new Set([...s.lignes.map((l) => l.devise.toUpperCase()), ...s.frais.map((f) => (f.devise ?? 'XOF').toUpperCase())])].filter((d) => d !== 'XOF');
  const ligneFiche = s.lignes.find((l) => l.id === ligneOuverte) ?? s.lignes[0];

  return (
    <>
      <div className="trv-cen-barre">
        <div className="trv-cen-scenarios" role="group" aria-label="Scénarios">
          {visibles.map((x) => {
            const t = calculeScenario(x).totalXof;
            return (
              <button key={x.id} type="button" className={`trv-cen-scenario${x.id === s.id ? ' is-on' : ''}`} onClick={() => setActifId(x.id)} aria-pressed={x.id === s.id}>
                <small>{x.statut === 'approuve' ? 'approuvé' : x.statut === 'abandonne' ? 'abandonné' : 'brouillon'}</small>
                <span>{x.nom}</span>
                <b>{fmtMoney(x.fige?.totalXof ?? t, currency)}</b>
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Button size="sm" variant="copper" onClick={() => nouveau()}>Nouveau</Button>
          <Button size="sm" variant="ghost" onClick={() => nouveau('reassort')}>Depuis la liste de courses</Button>
          <Button size="sm" variant="ghost" onClick={() => { const d = dupliquerScenario(s.id, moi?.name ?? '', maintenant()); if (d.ok && d.id) { setActifId(d.id); toast('Dupliqué : l’original ne bouge pas.'); } else if (!d.ok) refus(d.erreur); }}>Dupliquer</Button>
          <Button size="sm" variant="ghost" onClick={() => setComparaison((v) => !v)}>{comparaison ? 'Fermer la comparaison' : 'Comparer les scénarios'}</Button>
          {!lecture && <Button size="sm" variant="ghost" onClick={async () => {
            const nom = await demandeUnTexte({ quoi: 'La Centrale', titre: 'Renommer ce scénario ?', etiquette: 'Son nom', valeur: s.nom, accepter: 'Renommer' });
            if (nom) mes((x) => ({ ...x, nom }));
          }}>Renommer</Button>}
          {s.statut === 'brouillon' && <Button size="sm" variant="ghost" onClick={async () => {
            if (!(await demande({ quoi: 'La Centrale', titre: `Abandonner « ${s.nom} » ?`, dit: 'Il reste lisible, rangé avec les abandonnés.', accepter: 'Abandonner', refuser: 'Le garder' }))) return;
            const res = abandonnerScenario(s.id); if (!res.ok) refus(res.erreur);
          }}>Abandonner</Button>}
          {miens.some((x) => x.statut === 'abandonne') && <Button size="sm" variant="ghost" onClick={() => setVoirAbandonnes((v) => !v)}>{voirAbandonnes ? 'Cacher les abandonnés' : 'Voir les abandonnés'}</Button>}
        </div>
      </div>

      {comparaison && <ComparerLesScenarios scenarios={visibles} currency={currency} />}

      {s.statut === 'approuve' && (
        <div className="trv-cen-alerte" style={{ background: '#EFF3EF', color: '#4A6B52', marginBottom: 10 }}>
          Approuvé{s.approuveLe ? ` le ${new Date(s.approuveLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ''}{s.approuvePar ? ` par ${s.approuvePar}` : ''} : coût de revient figé à {fmtMoney(s.fige?.totalXof ?? 0, currency)}. Ses bons vivent dans les Achats.{' '}
          <button type="button" className="trv-minibtn" onClick={onVoirLesAchats}>Voir les bons</button>
        </div>
      )}

      <div className="trv-cen-panier">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="trv-pal-segs" role="group" aria-label="Affichage" style={{ marginLeft: 0 }}>
              <button type="button" className={affichage === 'tableur' ? 'is-on' : ''} onClick={() => setAffichage('tableur')}>Tableur</button>
              <button type="button" className={affichage === 'fiche' ? 'is-on' : ''} onClick={() => setAffichage('fiche')}>Fiche</button>
            </div>
            {!lecture && <Button size="sm" onClick={() => setAjout(true)}>Ajouter un article</Button>}
          </div>

          {s.lignes.length === 0 ? (
            <div className="mnd-muted" style={{ fontSize: 13, padding: '10px 2px' }}>Le panier est vide. « Ajouter un article » prend une fiche du stock et ses offres, ou un article libre dont la fiche naîtra à l’approbation.</div>
          ) : affichage === 'tableur' ? (
            <Tableur s={s} r={r!} lecture={lecture} currency={currency} offres={offres} fourDe={fourDe} ficheDe={ficheDe} fournisseurs={fournisseurs}
              majLigne={majLigne} retirer={(id) => mes((x) => ({ ...x, lignes: x.lignes.filter((l) => l.id !== id), frais: x.frais.map((f) => (f.portee.type === 'lignes' ? { ...f, portee: { type: 'lignes', ids: f.portee.ids.filter((i) => i !== id) } } : f)) }))}
              changerOffre={(l, o) => majLigne(l.id, ligneAvecOffre(l, o, ficheDe(l.produitId), fourDe(o.fournisseurId), s))}
              ouvrir={(id) => { setLigneOuverte(id); setAffichage('fiche'); }} />
          ) : ligneFiche ? (
            <FicheDeLaLigne s={s} r={r!} l={ligneFiche} lecture={lecture} currency={currency} offres={offres} fournisseurs={fournisseurs} ficheDe={ficheDe}
              choisir={setLigneOuverte} majLigne={majLigne}
              changerOffre={(l, o) => majLigne(l.id, ligneAvecOffre(l, o, ficheDe(l.produitId), fourDe(o.fournisseurId), s))} />
          ) : null}

          <TableDesFrais s={s} r={r!} lecture={lecture} currency={currency} fourDe={fourDe} onAjouter={() => setNouveauFrais(true)}
            maj={(id, champs) => mes((x) => ({ ...x, frais: x.frais.map((f) => (f.id === id ? { ...f, ...champs } as Frais : f)) }))}
            retirer={(id) => mes((x) => ({ ...x, frais: x.frais.filter((f) => f.id !== id) }))} />

          {devisesUtilisees.length > 0 && (
            <Section titre="Les taux de ce scénario">
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                {devisesUtilisees.map((d) => (
                  <label key={d} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 12.5 }}>
                    1 {d} =
                    <CaseNombre valeur={s.taux[d]} ariaLabel={`Taux du ${d}`} disabled={lecture} vide
                      onValide={(v) => mes((x) => ({ ...x, taux: { ...x.taux, ...(v == null ? {} : { [d]: v }) } }))} /> F
                  </label>
                ))}
              </div>
              <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6 }}>Pré-remplis aux taux indicatifs du Trône : posez le taux du jour, il se fige dans le scénario à l’approbation.</div>
            </Section>
          )}
        </div>

        <aside className="trv-cen-bilan" aria-label="Bilan du scénario">
          <Bilan s={s} r={r!} currency={currency} fourDe={fourDe} />
          {s.statut === 'brouillon' && (direction
            ? <Button variant="copper" onClick={approuver} disabled={!s.lignes.length}>Approuver et faire les bons</Button>
            : <span className="mnd-muted" style={{ fontSize: 12 }}>La direction approuve un scénario ; vous pouvez le préparer.</span>)}
        </aside>
      </div>

      {ajout && <AjouterUnArticle s={s} onClose={() => setAjout(false)} produits={produits.filter((p) => p.branchId === branch.id && p.actif)} offres={offres} fournisseurs={fournisseurs.filter((f) => f.branchId === branch.id && f.actif)}
        onAjoute={(l) => { mes((x) => ({ ...x, lignes: avecEnvois(x, [...x.lignes, l], fournisseurs) })); setLigneOuverte(l.id); }} />}
      {nouveauFrais && <NouveauFrais s={s} fourDe={fourDe} onClose={() => setNouveauFrais(false)} onAjoute={(f) => mes((x) => ({ ...x, frais: [...x.frais, f] }))} />}
    </>
  );
}

/** Une ligne de l'international se range dans l'envoi du scénario (créé au
    besoin) : c'est la portée du fret, de la douane et du transit. */
function avecEnvois(s: ScenarioAchat, lignes: LigneAchat[], fournisseurs: Fournisseur[]): LigneAchat[] {
  const envoi = (s.envois ?? [])[0]?.id ?? 'env-1';
  return lignes.map((l) => {
    const inter = fournisseurs.find((f) => f.id === l.fournisseurId)?.origine === 'internationale';
    return inter ? { ...l, envoiId: l.envoiId ?? envoi } : { ...l, envoiId: undefined };
  });
}

/** Prendre une autre offre : même quantité d'unités, recomptée en colis. */
function ligneAvecOffre(l: LigneAchat, o: OffreAchat, fiche: ProduitStock | undefined, f: Fournisseur | undefined, s: ScenarioAchat): Partial<LigneAchat> {
  const avant = unitesParColis(l.emballage, l.uniteStock);
  const unites = avant.ok ? avant.unites * l.colis : l.colis;
  const apres = unitesParColis(o.emballage, fiche?.unite ?? l.uniteStock);
  const colis = apres.ok ? Math.max(1, colisPourBesoin(o, unites, apres.unites)) : l.colis;
  return {
    offreId: o.id, fournisseurId: o.fournisseurId, emballage: JSON.parse(JSON.stringify(o.emballage)), prixColis: o.prixColis, devise: o.devise,
    poidsColisKg: o.poidsColisKg, volumeColisM3: o.volumeColisM3, colis,
    envoiId: f?.origine === 'internationale' ? ((s.envois ?? [])[0]?.id ?? 'env-1') : undefined,
  };
}

function Tableur({ s, r, lecture, currency, offres, fournisseurs, fourDe, ficheDe, majLigne, retirer, changerOffre, ouvrir }: {
  s: ScenarioAchat; r: ResultatScenario; lecture: boolean; currency: string; offres: OffreAchat[]; fournisseurs: Fournisseur[];
  fourDe: (id: string) => Fournisseur | undefined; ficheDe: (id?: string) => ProduitStock | undefined;
  majLigne: (id: string, c: Partial<LigneAchat>) => void; retirer: (id: string) => void;
  changerOffre: (l: LigneAchat, o: OffreAchat) => void; ouvrir: (id: string) => void;
}) {
  return (
    <div className="trv-cen-defile">
      <table className="trv-cen-table" style={{ minWidth: 1060 }}>
        <thead><tr>
          <th>Article</th><th>Fournisseur · offre</th><th className="n">Colis</th><th>Contient</th><th className="n">Unités</th>
          <th className="n">Prix du colis</th><th className="n">Remise</th><th>Pour</th><th className="n">Marchandise</th><th className="n">Frais</th><th className="n">Arrivé · l’unité</th><th />
        </tr></thead>
        <tbody>
          {s.lignes.map((l, i) => {
            const c = r.lignes[i];
            const fiche = ficheDe(l.produitId);
            const siennes = l.produitId ? offres.filter((o) => o.produitId === l.produitId && (o.active || o.id === l.offreId)) : [];
            return (
              <tr key={l.id}>
                <td>
                  <div className="trv-cen-article">{mono(l)}<div>
                    {l.produitId ? <b>{l.libelle}</b> : <CaseTexte valeur={l.libelle} largeur={170} ariaLabel="Nom de l’article" disabled={lecture} onValide={(v) => majLigne(l.id, { libelle: v || l.libelle })} />}
                    <span className="trv-cen-petit">{fiche ? fiche.code : 'Article libre : sa fiche naît à l’approbation'}</span>
                  </div></div>
                </td>
                <td>
                  {siennes.length > 0 ? (
                    <Select value={l.offreId ?? ''} disabled={lecture} aria-label="Offre" style={{ maxWidth: 200 }}
                      onChange={(e) => { const o = offres.find((x) => x.id === e.target.value); if (o) changerOffre(l, o); }}>
                      {!l.offreId && <option value="">{fourDe(l.fournisseurId)?.nom ?? 'Sans offre'} · prix de la fiche</option>}
                      {siennes.map((o) => <option key={o.id} value={o.id}>{fourDe(o.fournisseurId)?.nom ?? '?'} · {o.emballage.unite}{o.active ? '' : ' (ancienne)'}</option>)}
                    </Select>
                  ) : (
                    <Select value={l.fournisseurId} disabled={lecture} aria-label="Fournisseur" style={{ maxWidth: 200 }}
                      onChange={(e) => majLigne(l.id, { fournisseurId: e.target.value, envoiId: fourDe(e.target.value)?.origine === 'internationale' ? ((s.envois ?? [])[0]?.id ?? 'env-1') : undefined })}>
                      <option value="">Choisir un fournisseur…</option>
                      {fournisseurs.filter((f) => f.actif).map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
                    </Select>
                  )}
                </td>
                <td className="n"><CaseNombre valeur={l.colis} ariaLabel="Colis" disabled={lecture} largeur={60} onValide={(v) => majLigne(l.id, { colis: Math.round(v ?? 0) })} /></td>
                <td className="trv-cen-petit" style={{ minWidth: 140 }}>{c.unitesParColis == null ? <span className="trv-cen-manque">emballage à compléter</span> : c.chemin}</td>
                <td className="n">{unitesDites(c.unites, l.uniteStock)}</td>
                <td className="n"><CaseNombre valeur={l.prixColis} ariaLabel="Prix du colis" disabled={lecture} onValide={(v) => majLigne(l.id, { prixColis: v ?? 0 })} /> <span className="trv-cen-petit">{deviseDite(l.devise)}</span></td>
                <td className="n"><CaseNombre valeur={l.remisePct ?? 0} ariaLabel="Remise en pour cent" disabled={lecture} largeur={50} onValide={(v) => majLigne(l.id, { remisePct: Math.min(100, v ?? 0) || undefined })} /> %</td>
                <td>
                  <Select value={l.usage} disabled={lecture} aria-label="Pour quoi" onChange={(e) => majLigne(l.id, { usage: e.target.value as Usage })}>
                    {(Object.keys(USAGES) as Usage[]).map((u) => <option key={u} value={u}>{USAGES[u].nom}</option>)}
                  </Select>
                </td>
                <td className="n">{fmtMoney(c.marchandiseXof, currency)}</td>
                <td className="n">{fmtMoney(c.fraisXof, currency)}</td>
                <td className="n"><b style={{ fontWeight: 500 }}>{parUniteDit(c.parUniteXof, l.uniteStock, currency)}</b></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button type="button" className="trv-minibtn" onClick={() => ouvrir(l.id)}>Fiche</button>
                  {!lecture && <button type="button" className="trv-minibtn" onClick={() => retirer(l.id)} aria-label={`Retirer ${l.libelle}`}>Retirer</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function FicheDeLaLigne({ s, r, l, lecture, currency, offres, fournisseurs, ficheDe, choisir, majLigne, changerOffre }: {
  s: ScenarioAchat; r: ResultatScenario; l: LigneAchat; lecture: boolean; currency: string; offres: OffreAchat[]; fournisseurs: Fournisseur[];
  ficheDe: (id?: string) => ProduitStock | undefined; choisir: (id: string) => void;
  majLigne: (id: string, c: Partial<LigneAchat>) => void; changerOffre: (l: LigneAchat, o: OffreAchat) => void;
}) {
  const [categories] = useCategoriesAchat();
  const fiabilites = useFiabilites();
  const c = r.lignes.find((x) => x.id === l.id) as LigneCalculee;
  const fiche = ficheDe(l.produitId);
  const four = fournisseurs.find((f) => f.id === l.fournisseurId);
  const conv = unitesParColis(l.emballage, l.uniteStock);
  const ctx = contexteDuScenario(s, fournisseurs, fiabilites, todayISO());
  const jugees = fiche ? jugeLesOffres({ produitId: fiche.id, libelle: fiche.nom, uniteStock: fiche.unite, unites: c.unites || 1, usage: l.usage }, offres.filter((o) => o.active), ctx) : [];
  const majEmb = (e: Emballage) => majLigne(l.id, { emballage: e });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {s.lignes.map((x) => <button key={x.id} type="button" className={`trv-cen-scenario${x.id === l.id ? ' is-on' : ''}`} style={{ minWidth: 0 }} onClick={() => choisir(x.id)}>{x.libelle.split(' · ')[0].slice(0, 30)}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>{mono(l)}<div>
        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>{l.libelle}</div>
        <div className="trv-cen-petit">{fiche ? `${fiche.code} · ${FAMILLES[fiche.famille].nom}${fiche.categorieId ? ' · ' + cheminDe(fiche.categorieId, categories).join(' › ') : ''}` : 'Article libre'} · {USAGES[l.usage].nom} : {USAGES[l.usage].dit}</div>
      </div></div>
      <div className="trv-cen-grille">
        {fiche && <AttributsDeLaFiche fiche={fiche} categories={categories} />}
        <div className="trv-mag-bloc">
          <div className="trv-mag-bloc__t">Son emballage chez {four?.nom ?? '—'}</div>
          <div className="trv-mag-bloc__c">
            <EditeurDEmballage emballage={l.emballage} uniteStock={l.uniteStock} disabled={lecture} onChange={majEmb} />
            {conv.ok
              ? <span className="trv-cen-petit">{unitesDites(l.colis, l.emballage.unite)} = {unitesDites(c.unites, l.uniteStock)} ; une unité arrive à <b>{parUniteDit(c.parUniteXof, l.uniteStock, currency)}</b>, un colis à {fmtMoney(c.parColisXof ?? 0, currency)}.</span>
              : null}
            {four?.origine === 'internationale' && (
              <div className="trv-cen-niveau">Poids d’un colis <CaseNombre valeur={l.poidsColisKg} vide ariaLabel="Poids d’un colis en kg" disabled={lecture} largeur={64} onValide={(v) => majLigne(l.id, { poidsColisKg: v })} /> kg ; volume <CaseNombre valeur={l.volumeColisM3} vide ariaLabel="Volume d’un colis en mètres cubes" disabled={lecture} largeur={64} onValide={(v) => majLigne(l.id, { volumeColisM3: v })} /> m³</div>
            )}
          </div>
        </div>
        <div className="trv-mag-bloc">
          <div className="trv-mag-bloc__t">D’où vient chaque franc</div>
          <div className="trv-mag-bloc__c">
            <BarreDuCout marchandise={c.marchandiseXof} frais={c.frais} currency={currency} />
            <div className="trv-cen-ligne"><span>Marchandise{c.remiseXof ? ` (remise ${fmtMoney(c.remiseXof, currency)})` : ''}</span><span>{fmtMoney(c.marchandiseXof, currency)}</span></div>
            {(Object.keys(c.frais) as NatureFrais[]).map((k) => <div key={k} className="trv-cen-ligne"><span>{NATURES_FRAIS[k]}</span><span>{fmtMoney(c.frais[k] ?? 0, currency)}</span></div>)}
            <div className="trv-cen-ligne"><span><b style={{ fontWeight: 500 }}>Arrivé au salon</b></span><span><b style={{ fontWeight: 500 }}>{fmtMoney(c.totalXof, currency)}</b></span></div>
            {l.usage === 'revente' && (
              <div className="trv-cen-niveau">Prix de vente d’une unité <CaseNombre valeur={l.prixVenteUnitaireXof} vide ariaLabel="Prix de vente d’une unité" disabled={lecture} onValide={(v) => majLigne(l.id, { prixVenteUnitaireXof: v })} /> F
                {c.margePct != null && <span className="trv-cen-petit">: {fmtMoney(c.margeUnitaireXof ?? 0, currency)} de marge, {c.margePct} %</span>}</div>
            )}
          </div>
        </div>
      </div>
      {fiche && (
        <div>
          <Titre>Les offres pour ce produit, pour {unitesDites(c.unites, l.uniteStock)}</Titre>
          {jugees.length === 0 ? <div className="mnd-muted" style={{ fontSize: 12.5 }}>Aucune offre posée pour ce produit. Elles s’ajoutent dans « Les produits et leurs offres ».</div> : (
            <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 700 }}>
              <thead><tr><th>Fournisseur</th><th className="n">Colis</th><th className="n">Affiché · l’unité</th><th className="n">Arrivé · l’unité</th><th className="n">Délai</th><th>Devis</th><th /></tr></thead>
              <tbody>{jugees.map((j) => (
                <tr key={j.offre.id} className={j.offre.id === l.offreId ? 'is-on' : ''}>
                  <td>{j.fournisseur?.nom ?? '?'}<br /><span className="trv-cen-petit">{j.offre.emballage.unite}{j.raison ? ` · ${j.raison}` : ''}</span></td>
                  <td className="n">{j.colis}</td>
                  <td className="n">{parUniteDit(j.affiche, fiche.unite, currency)}</td>
                  <td className="n"><b style={{ fontWeight: 500 }}>{parUniteDit(j.arriveeParUniteXof, fiche.unite, currency)}</b></td>
                  <td className="n">{j.offre.delaiJours != null ? `${j.offre.delaiJours} j` : '—'}</td>
                  <td>{j.perime ? <span className="trv-mag-etat trv-mag-etat--sous_seuil">devis expiré</span> : <span className="trv-cen-petit">{j.offre.dateDevis}</span>}</td>
                  <td>{j.offre.id !== l.offreId && !lecture && <button type="button" className="trv-minibtn" onClick={() => changerOffre(l, j.offre as OffreAchat)}>Prendre</button>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      )}
    </div>
  );
}

function EditeurDEmballage({ emballage, uniteStock, disabled, onChange }: { emballage: Emballage; uniteStock: string; disabled?: boolean; onChange: (e: Emballage) => void }) {
  const conv = unitesParColis(emballage, uniteStock);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="trv-cen-niveau">On commande au <CaseTexte valeur={emballage.unite} ariaLabel="Unité commandée" largeur={100} disabled={disabled} onValide={(v) => onChange({ ...emballage, unite: v || emballage.unite })} /> ; la fiche se compte en <b>{uniteStock}</b>.</div>
      {emballage.contient.map((n, k) => (
        <div key={k} className="trv-cen-niveau">
          1 {k === 0 ? emballage.unite : emballage.contient[k - 1].unite} contient
          <CaseNombre valeur={n.quantite} ariaLabel={`Quantité du niveau ${k + 1}`} disabled={disabled} largeur={70}
            onValide={(v) => onChange({ ...emballage, contient: emballage.contient.map((x, i) => (i === k ? { ...x, quantite: v ?? 0 } : x)) })} />
          <CaseTexte valeur={n.unite} ariaLabel={`Unité du niveau ${k + 1}`} largeur={90} disabled={disabled}
            onValide={(v) => onChange({ ...emballage, contient: emballage.contient.map((x, i) => (i === k ? { ...x, unite: v || x.unite } : x)) })} />
          {!disabled && <button type="button" className="trv-minibtn" onClick={() => onChange({ ...emballage, contient: emballage.contient.filter((_, i) => i !== k) })}>Retirer</button>}
        </div>
      ))}
      {!disabled && <div><button type="button" className="trv-minibtn" onClick={() => onChange({ ...emballage, contient: [...emballage.contient, { quantite: 1, unite: uniteStock }] })}>Ajouter un niveau</button></div>}
      {conv.ok ? <span className="trv-cen-chaine">{conv.chemin}</span> : <span className="trv-cen-manque">{conv.raison}</span>}
    </div>
  );
}

function TableDesFrais({ s, r, lecture, currency, fourDe, onAjouter, maj, retirer }: {
  s: ScenarioAchat; r: ResultatScenario; lecture: boolean; currency: string; fourDe: (id: string) => Fournisseur | undefined;
  onAjouter: () => void; maj: (id: string, c: Partial<Frais>) => void; retirer: (id: string) => void;
}) {
  const portee = (p: Portee) => p.type === 'tout' ? 'Tout le panier'
    : p.type === 'fournisseur' ? (fourDe(p.id)?.nom ?? 'Fournisseur')
      : p.type === 'envoi' ? ((s.envois ?? []).find((e) => e.id === p.id)?.nom ?? 'L’envoi international')
        : p.ids.map((id) => s.lignes.find((l) => l.id === id)?.libelle.split(' · ')[0] ?? '?').join(', ');
  /* La part en francs de chaque frais : recalculée seul (ou avec les frais en
     montant, pour un pourcentage de la CAF), sans mêler les natures. */
  const partDe = (f: Frais): number => {
    const seul = calculeScenario({ ...s, frais: f.pourcent != null ? s.frais.filter((x) => x.pourcent == null || x.id === f.id) : [f] });
    return seul.lignes.reduce((t, l) => t + (l.frais[f.nature] ?? 0), 0);
  };
  return (
    <Section titre="Les frais jusqu’au salon" droite={!lecture ? <Button size="sm" variant="ghost" onClick={onAjouter}>Ajouter un frais</Button> : undefined}>
      {s.frais.length === 0 ? (
        <div className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun frais : acheté et emporté au comptoir. Fret, douane, transit, banque, course, emballage s’ajoutent ici, et se répartissent sur les lignes qu’ils concernent.</div>
      ) : (
        <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 720 }}>
          <thead><tr><th>Frais</th><th className="n">Montant</th><th>Porte sur</th><th>Réparti</th><th className="n">En francs</th><th /></tr></thead>
          <tbody>{s.frais.map((f) => (
            <tr key={f.id}>
              <td>{f.libelle}<br /><span className="trv-cen-petit">{NATURES_FRAIS[f.nature]}</span></td>
              <td className="n">{f.pourcent != null
                ? <><CaseNombre valeur={f.pourcent} ariaLabel="Pourcentage" disabled={lecture} largeur={56} onValide={(v) => maj(f.id, { pourcent: v ?? 0 })} /> % de la {f.base === 'caf' ? 'CAF' : 'marchandise'}</>
                : <><CaseNombre valeur={f.montant} ariaLabel="Montant" disabled={lecture} onValide={(v) => maj(f.id, { montant: v ?? 0 })} /> <span className="trv-cen-petit">{deviseDite(f.devise ?? 'XOF')}</span></>}</td>
              <td>{portee(f.portee)}</td>
              <td>{f.pourcent != null ? <span className="trv-cen-petit">ligne par ligne</span> : (
                <Select value={f.cle} disabled={lecture} aria-label="Répartition" onChange={(e) => maj(f.id, { cle: e.target.value as Cle })}>
                  {(Object.keys(CLES) as Cle[]).filter((k) => k !== 'manuel' || f.cle === 'manuel').map((k) => <option key={k} value={k}>{CLES[k]}</option>)}
                </Select>
              )}</td>
              <td className="n">{fmtMoney(partDe(f), currency)}</td>
              <td>{!lecture && <button type="button" className="trv-minibtn" onClick={() => retirer(f.id)}>Retirer</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {r.nonRepartiXof > 0 && <div className="trv-cen-alerte trv-cen-alerte--erreur" style={{ marginTop: 6 }}>{fmtMoney(r.nonRepartiXof, currency)} de frais ne trouvent pas de ligne : voyez les alertes du bilan.</div>}
    </Section>
  );
}

function Bilan({ s, r, currency, fourDe }: { s: ScenarioAchat; r: ResultatScenario; currency: string; fourDe: (id: string) => Fournisseur | undefined }) {
  let commande = 0;
  for (const l of r.lignes) { const pct = fourDe(l.fournisseurId)?.acomptePct; commande += (l.marchandiseXof * (pct == null ? 100 : pct)) / 100; }
  const pctFrais = r.marchandiseXof ? Math.round((r.fraisXof / r.marchandiseXof) * 100) : 0;
  return (
    <>
      <div>
        <Titre>Coût de revient</Titre>
        <div className="trv-cen-gros">{fmtMoney(r.totalXof, currency)}</div>
        <div className="trv-cen-petit" style={{ marginTop: 4 }}>{fmtMoney(r.marchandiseXof, currency)} de marchandise, {fmtMoney(r.fraisXof, currency)} de frais ({pctFrais} %).</div>
        {s.fige && <div className="trv-cen-petit">Figé à l’approbation : {fmtMoney(s.fige.totalXof, currency)}.</div>}
      </div>
      {r.totalXof > 0 && <BarreDuCout marchandise={r.marchandiseXof} frais={r.fraisParNature} currency={currency} />}
      {Object.keys(r.parUsage).length > 0 && (
        <div><Titre>Par usage</Titre>
          {(Object.keys(r.parUsage) as Usage[]).map((u) => <div key={u} className="trv-cen-ligne"><span>{USAGES[u].nom}</span><span>{fmtMoney(r.parUsage[u] ?? 0, currency)}</span></div>)}
        </div>
      )}
      {r.parUsage.revente != null && (
        <div><Titre>La revente</Titre><div className="trv-cen-ligne"><span>Marge si tout se vend</span><span>{fmtMoney(r.margeReventeXof, currency)}</span></div></div>
      )}
      <div><Titre>La trésorerie</Titre>
        <div className="trv-cen-ligne"><span>À la commande</span><span>{fmtMoney(Math.round(commande), currency)}</span></div>
        <div className="trv-cen-ligne"><span>À l’expédition et à l’arrivée</span><span>{fmtMoney(Math.round(r.totalXof - commande), currency)}</span></div>
      </div>
      {r.enDeviseXof > 0 && <div className="trv-cen-petit">{fmtMoney(r.enDeviseXof, currency)} payés en devise ({r.totalXof ? Math.round((r.enDeviseXof / r.totalXof) * 100) : 0} % du total) : le taux du jour du paiement fera bouger le total.</div>}
      <div><Titre>À voir avant d’approuver</Titre>
        {r.alertes.length === 0
          ? <div className="trv-cen-petit">Rien à signaler : chaque franc a trouvé sa ligne.</div>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>{r.alertes.map((a, i) => <div key={i} className={`trv-cen-alerte${a.niveau === 'erreur' ? ' trv-cen-alerte--erreur' : ''}`}>{a.texte}</div>)}</div>}
      </div>
    </>
  );
}

function ComparerLesScenarios({ scenarios, currency }: { scenarios: ScenarioAchat[]; currency: string }) {
  const [fournisseurs] = useFournisseurs();
  return (
    <div className="trv-cen-defile" style={{ marginBottom: 12 }}><table className="trv-cen-table" style={{ minWidth: 620 }}>
      <thead><tr><th>Scénario</th><th className="n">Marchandise</th><th className="n">Frais</th><th className="n">Coût de revient</th><th className="n">À la commande</th><th className="n">Lignes</th></tr></thead>
      <tbody>{scenarios.map((x) => {
        const r = calculeScenario(x);
        const commande = r.lignes.reduce((t, l) => { const p = fournisseurs.find((f) => f.id === l.fournisseurId)?.acomptePct; return t + (l.marchandiseXof * (p == null ? 100 : p)) / 100; }, 0);
        return <tr key={x.id}><td>{x.nom}</td><td className="n">{fmtMoney(r.marchandiseXof, currency)}</td><td className="n">{fmtMoney(r.fraisXof, currency)}</td><td className="n"><b style={{ fontWeight: 500 }}>{fmtMoney(x.fige?.totalXof ?? r.totalXof, currency)}</b></td><td className="n">{fmtMoney(Math.round(commande), currency)}</td><td className="n">{x.lignes.length}</td></tr>;
      })}</tbody>
    </table></div>
  );
}

function AjouterUnArticle({ s, produits, offres, fournisseurs, onClose, onAjoute }: {
  s: ScenarioAchat; produits: ProduitStock[]; offres: OffreAchat[]; fournisseurs: Fournisseur[];
  onClose: () => void; onAjoute: (l: LigneAchat) => void;
}) {
  const [q, setQ] = useState('');
  const [libre, setLibre] = useState({ nom: '', unite: 'pièce', fournisseurId: fournisseurs[0]?.id ?? '', prix: '', usage: 'consommation' as Usage });
  const trouves = produits.filter((p) => prestationRepond(`${p.nom} ${p.code}`, q)).slice(0, 30);
  const prendre = (p: ProduitStock, o?: OffreAchat) => {
    const usage = usageDeLaFamille(p.famille);
    const l = o ? ligneDepuisOffre(o, p, Math.max(1, o.moq ?? 1), usage) : ligneDepuisFiche(p, usage);
    onAjoute(l); onClose();
  };
  return (
    <Modal title="Ajouter un article." onClose={onClose} width={640}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label="Chercher une fiche du stock"><Input autoFocus value={q} placeholder="shampoing, x-pression, PRD-MEC…" onChange={(e) => setQ(e.target.value)} /></Field>
        <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {trouves.length === 0 && <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucune fiche ne répond{q ? ` à « ${q} »` : ''}.</span>}
          {trouves.map((p) => {
            const siennes = offres.filter((o) => o.active && o.produitId === p.id);
            return (
              <div key={p.id} style={{ border: '1px solid var(--hairline)', borderRadius: 3, padding: '7px 10px', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 13 }}>{p.nom} <span className="trv-cen-petit">{p.code} · {p.unite}</span></span>
                <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {siennes.map((o) => <button key={o.id} type="button" className="trv-minibtn" onClick={() => prendre(p, o)}>{fournisseurs.find((f) => f.id === o.fournisseurId)?.nom ?? '?'} · {o.emballage.unite}</button>)}
                  <button type="button" className="trv-minibtn" onClick={() => prendre(p)}>Au prix de la fiche</button>
                </span>
              </div>
            );
          })}
        </div>
        <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontFamily: 'var(--font-serif)', fontSize: 15 }}>Ou un article libre</span>
          <div className="tr-grid tr-grid--2">
            <Field label="Son nom"><Input value={libre.nom} onChange={(e) => setLibre({ ...libre, nom: e.target.value })} placeholder="Casque vapeur 1200 W" /></Field>
            <Field label="Il se compte en"><Input value={libre.unite} onChange={(e) => setLibre({ ...libre, unite: e.target.value })} /></Field>
          </div>
          <div className="tr-grid tr-grid--2">
            <Field label="Chez"><Select value={libre.fournisseurId} onChange={(e) => setLibre({ ...libre, fournisseurId: e.target.value })}>
              <option value="">Choisir…</option>{fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
            </Select></Field>
            <Field label="Pour"><Select value={libre.usage} onChange={(e) => setLibre({ ...libre, usage: e.target.value as Usage })}>
              {(Object.keys(USAGES) as Usage[]).map((u) => <option key={u} value={u}>{USAGES[u].nom}</option>)}
            </Select></Field>
          </div>
          <Field label="Prix d’une unité (F)"><Input inputMode="decimal" value={libre.prix} onChange={(e) => setLibre({ ...libre, prix: e.target.value })} /></Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button onClick={() => {
              if (!libre.nom.trim()) { refus('Il manque le nom de l’article.'); return; }
              if (!libre.fournisseurId) { refus('Il faut un fournisseur : il recevra le bon.'); return; }
              const prix = lit(libre.prix);
              onAjoute({ id: `lgn-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, libelle: libre.nom.trim(), uniteStock: libre.unite.trim() || 'pièce',
                fournisseurId: libre.fournisseurId, emballage: { unite: libre.unite.trim() || 'pièce', contient: [] }, colis: 1, prixColis: Number.isFinite(prix) ? prix : 0, devise: 'XOF', usage: libre.usage });
              onClose();
            }}>Ajouter l’article libre</Button>
          </div>
        </div>
        {s.lignes.length > 0 && <span className="trv-cen-petit">Déjà {s.lignes.length} ligne{s.lignes.length > 1 ? 's' : ''} dans « {s.nom} ».</span>}
      </div>
    </Modal>
  );
}

function NouveauFrais({ s, fourDe, onClose, onAjoute }: { s: ScenarioAchat; fourDe: (id: string) => Fournisseur | undefined; onClose: () => void; onAjoute: (f: Frais) => void }) {
  const [f, setF] = useState({ nature: 'transport_international' as NatureFrais, libelle: '', mode: 'montant' as 'montant' | 'pourcent', montant: '', devise: 'XOF', pourcent: '', base: 'caf' as 'caf' | 'marchandise', portee: 'tout', cle: 'valeur' as Cle });
  const fournis = [...new Set(s.lignes.map((l) => l.fournisseurId))].filter(Boolean);
  const envois = (s.envois ?? []).length ? (s.envois ?? []) : (s.lignes.some((l) => l.envoiId) ? [{ id: 'env-1', nom: 'L’envoi international' }] : []);
  const ajouter = () => {
    const p: Portee = f.portee === 'tout' ? { type: 'tout' }
      : f.portee.startsWith('f:') ? { type: 'fournisseur', id: f.portee.slice(2) }
        : f.portee.startsWith('e:') ? { type: 'envoi', id: f.portee.slice(2) }
          : { type: 'lignes', ids: [f.portee.slice(2)] };
    const libelle = f.libelle.trim() || NATURES_FRAIS[f.nature];
    if (f.mode === 'pourcent') {
      const v = lit(f.pourcent); if (!(v >= 0)) { refus('Le pourcentage n’est pas lisible.'); return; }
      onAjoute({ id: `frs-${Date.now().toString(36)}`, nature: f.nature, libelle, pourcent: v, base: f.base, portee: p, cle: 'valeur' });
    } else {
      const v = lit(f.montant); if (!(v > 0)) { refus('Il faut un montant.'); return; }
      onAjoute({ id: `frs-${Date.now().toString(36)}`, nature: f.nature, libelle, montant: v, devise: f.devise, portee: p, cle: f.cle });
    }
    onClose();
  };
  return (
    <Modal title="Un frais jusqu’au salon." onClose={onClose} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="tr-grid tr-grid--2">
          <Field label="Nature"><Select value={f.nature} onChange={(e) => setF({ ...f, nature: e.target.value as NatureFrais })}>
            {(Object.keys(NATURES_FRAIS) as NatureFrais[]).map((k) => <option key={k} value={k}>{NATURES_FRAIS[k]}</option>)}
          </Select></Field>
          <Field label="Libellé"><Input value={f.libelle} placeholder={NATURES_FRAIS[f.nature]} onChange={(e) => setF({ ...f, libelle: e.target.value })} /></Field>
        </div>
        <Field label="Il se compte">
          <div className="trv-pal-segs" style={{ marginLeft: 0 }}>
            <button type="button" className={f.mode === 'montant' ? 'is-on' : ''} onClick={() => setF({ ...f, mode: 'montant' })}>En montant</button>
            <button type="button" className={f.mode === 'pourcent' ? 'is-on' : ''} onClick={() => setF({ ...f, mode: 'pourcent' })}>En pourcentage</button>
          </div>
        </Field>
        {f.mode === 'montant' ? (
          <div className="tr-grid tr-grid--2">
            <Field label="Montant"><Input inputMode="decimal" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
            <Field label="Devise"><Select value={f.devise} onChange={(e) => setF({ ...f, devise: e.target.value })}>{DEVISES_OFFRE.map((d) => <option key={d} value={d}>{deviseDite(d)}</option>)}</Select></Field>
          </div>
        ) : (
          <div className="tr-grid tr-grid--2">
            <Field label="Pourcentage"><Input inputMode="decimal" value={f.pourcent} placeholder="20" onChange={(e) => setF({ ...f, pourcent: e.target.value })} /></Field>
            <Field label="De"><Select value={f.base} onChange={(e) => setF({ ...f, base: e.target.value as 'caf' | 'marchandise' })}>
              <option value="caf">la CAF (marchandise, fret, assurance)</option><option value="marchandise">la marchandise seule</option>
            </Select></Field>
          </div>
        )}
        <div className="tr-grid tr-grid--2">
          <Field label="Il porte sur"><Select value={f.portee} onChange={(e) => setF({ ...f, portee: e.target.value })}>
            <option value="tout">Tout le panier</option>
            {envois.map((e) => <option key={e.id} value={`e:${e.id}`}>{e.nom}</option>)}
            {fournis.map((id) => <option key={id} value={`f:${id}`}>Ce qui vient de {fourDe(id)?.nom ?? '?'}</option>)}
            {s.lignes.map((l) => <option key={l.id} value={`l:${l.id}`}>{l.libelle} seul</option>)}
          </Select></Field>
          {f.mode === 'montant' && <Field label="Réparti"><Select value={f.cle} onChange={(e) => setF({ ...f, cle: e.target.value as Cle })}>
            {(Object.keys(CLES) as Cle[]).filter((k) => k !== 'manuel').map((k) => <option key={k} value={k}>{CLES[k]}</option>)}
          </Select></Field>}
        </div>
        <span className="trv-cen-petit">La douane et le transit se demandent au transitaire : aucun taux n’est écrit d’avance dans le Trône.</span>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button><Button onClick={ajouter}>Ajouter le frais</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ═══════════ LES PRODUITS ET LEURS OFFRES ═══════════ */

function AttributsDeLaFiche({ fiche, categories }: { fiche: ProduitStock; categories: CategorieAchat[] }) {
  const defs = attributsDe(fiche.categorieId, categories);
  const valeurs = fiche.attributs ?? {};
  const invalides = attributsInvalides(defs, valeurs);
  const pose = (cle: string, v: string | number | boolean | undefined) => {
    const suite = { ...valeurs };
    if (v === undefined || v === '') delete suite[cle]; else suite[cle] = v;
    rangerFiche(fiche.id, fiche.categorieId, suite);
  };
  return (
    <div className="trv-mag-bloc">
      <div className="trv-mag-bloc__t">Ce qu’elle est</div>
      <div className="trv-mag-bloc__c">
        <Field label="Catégorie">
          <Select value={fiche.categorieId ?? ''} onChange={(e) => rangerFiche(fiche.id, e.target.value || undefined, valeurs)}>
            <option value="">Sans catégorie</option>
            {[...categories].sort((a, b) => cheminDe(a.id, categories).join('›').localeCompare(cheminDe(b.id, categories).join('›'))).map((c) => (
              <option key={c.id} value={c.id}>{cheminDe(c.id, categories).join(' › ')}</option>
            ))}
          </Select>
        </Field>
        {defs.map((d) => <ChampDAttribut key={d.cle} d={d} valeur={valeurs[d.cle]} onPose={(v) => pose(d.cle, v)} />)}
        {!defs.length && fiche.categorieId && <span className="trv-cen-petit">Cette catégorie ne déclare encore aucun attribut.</span>}
        {invalides.length > 0 && <span className="trv-cen-manque">{invalides.join(' ')}</span>}
      </div>
    </div>
  );
}

function ChampDAttribut({ d, valeur, onPose }: { d: DefAttribut; valeur: string | number | boolean | undefined; onPose: (v: string | number | boolean | undefined) => void }) {
  const etiquette = `${d.nom}${d.unite ? ` (${d.unite})` : ''}${d.requis ? ' *' : ''}`;
  if (d.type === 'choix') {
    return <Field label={etiquette}><Select value={valeur == null ? '' : String(valeur)} onChange={(e) => onPose(e.target.value || undefined)}>
      <option value="">—</option>{(d.choix ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
    </Select></Field>;
  }
  if (d.type === 'oui_non') {
    return <Field label={etiquette}><Select value={valeur === true ? 'oui' : valeur === false ? 'non' : ''} onChange={(e) => onPose(e.target.value === 'oui' ? true : e.target.value === 'non' ? false : undefined)}>
      <option value="">—</option><option value="oui">oui</option><option value="non">non</option>
    </Select></Field>;
  }
  if (d.type === 'nombre') {
    return <Field label={etiquette}><CaseNombre valeur={typeof valeur === 'number' ? valeur : valeur == null ? undefined : lit(String(valeur))} vide largeur={110} ariaLabel={d.nom} onValide={(v) => onPose(v)} /></Field>;
  }
  return <Field label={etiquette}><CaseTexte valeur={valeur == null ? '' : String(valeur)} largeur={200} ariaLabel={d.nom} placeholder={d.type === 'date' ? 'AAAA-MM-JJ' : ''} onValide={(v) => onPose(v || undefined)} /></Field>;
}

export function LesProduits() {
  const { branch, currency } = useBranch();
  const [categories] = useCategoriesAchat();
  const [produits] = useProduitsStock();
  const [offres] = useOffresAchat();
  const [fournisseurs] = useFournisseurs();
  const fiabilites = useFiabilites();
  const mesCats = useMemo(() => categories.filter((c) => c.branchId === branch.id), [categories, branch.id]);
  const mesFiches = useMemo(() => produits.filter((p) => p.branchId === branch.id && p.actif), [produits, branch.id]);
  const [catId, setCatId] = useState<string>('');
  const [q, setQ] = useState('');
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [attr, setAttr] = useState({ nom: '', type: 'texte' as TypeAttribut, unite: '', choix: '', requis: false, variante: false });
  const cat = mesCats.find((c) => c.id === catId);
  const descendants = (id: string): Set<string> => { const s = new Set([id]); let change = true; while (change) { change = false; for (const c of mesCats) if (c.parentId && s.has(c.parentId) && !s.has(c.id)) { s.add(c.id); change = true; } } return s; };
  const fichesVues = mesFiches.filter((p) => (catId === '' ? true : catId === '_sans' ? !p.categorieId : descendants(catId).has(p.categorieId ?? '')) && prestationRepond(`${p.nom} ${p.code}`, q));
  const ctx = contexteDuScenario({ taux: { USD: 601, EUR: 655.96, CNY: 83 } }, fournisseurs, fiabilites, todayISO());
  const branche = (parent: string | undefined): ReactNode => {
    const enfants = mesCats.filter((c) => (c.parentId ?? undefined) === parent).sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0) || a.nom.localeCompare(b.nom));
    if (!enfants.length) return null;
    return enfants.map((c) => (
      <li key={c.id}>
        <button type="button" className={c.id === catId ? 'is-on' : ''} onClick={() => setCatId(c.id)} aria-pressed={c.id === catId}>
          <span>{c.nom}</span><small>{mesFiches.filter((p) => descendants(c.id).has(p.categorieId ?? '')).length}</small>
        </button>
        {mesCats.some((x) => x.parentId === c.id) && <ul>{branche(c.id)}</ul>}
      </li>
    ));
  };
  const fiche = ouverte ? mesFiches.find((p) => p.id === ouverte) : undefined;
  const defs = cat ? attributsDe(cat.id, mesCats) : [];
  const propres = new Set(cat?.attributs.map((a) => a.cle) ?? []);
  return (
    <div className="trv-cen-univers" style={{ marginTop: 14 }}>
      <div>
        <Titre>Les catégories</Titre>
        {mesCats.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucune catégorie encore. Elles disent ce qu’est un produit, et quels champs il demande.</span>
            <Button size="sm" variant="copper" onClick={() => { const r = poserLesCategoriesDeDepart(branch.id); if (!r.ok) refus(r.erreur); else toast('Les catégories de départ sont posées : tout se renomme et s’enrichit.'); }}>Poser les catégories de départ</Button>
          </div>
        ) : (
          <ul className="trv-cen-arbre">
            <li><button type="button" className={catId === '' ? 'is-on' : ''} onClick={() => setCatId('')}><span>Tout</span><small>{mesFiches.length}</small></button></li>
            {branche(undefined)}
            <li><button type="button" className={catId === '_sans' ? 'is-on' : ''} onClick={() => setCatId('_sans')}><span>Sans catégorie</span><small>{mesFiches.filter((p) => !p.categorieId).length}</small></button></li>
          </ul>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          <Button size="sm" variant="ghost" onClick={async () => {
            const nom = await demandeUnTexte({ quoi: 'Les catégories', titre: cat ? `Une sous-catégorie de ${cat.nom} ?` : 'Une catégorie ?', etiquette: 'Son nom', accepter: 'Créer la catégorie' });
            if (!nom) return; const r = poserCategorie(branch.id, nom, cat?.id); if (!r.ok) refus(r.erreur); else if (r.id) setCatId(r.id);
          }}>{cat ? `Ajouter sous ${cat.nom}` : 'Ajouter une catégorie'}</Button>
          {cat && <Button size="sm" variant="ghost" onClick={async () => { const nom = await demandeUnTexte({ quoi: 'Les catégories', titre: 'Renommer ?', etiquette: 'Son nom', valeur: cat.nom, accepter: 'Renommer' }); if (nom) { const r = renommerCategorie(cat.id, nom); if (!r.ok) refus(r.erreur); } }}>Renommer</Button>}
          {cat && <Button size="sm" variant="ghost" onClick={() => { const r = retirerCategorie(cat.id); if (!r.ok) refus(r.erreur); else setCatId(''); }}>Retirer</Button>}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
        {cat && (
          <div className="trv-mag-bloc">
            <div className="trv-mag-bloc__t">{cheminDe(cat.id, mesCats).join(' › ')} · ses attributs</div>
            <div className="trv-mag-bloc__c">
              {defs.length === 0 ? <span className="trv-cen-petit">Aucun attribut : ajoutez ceux que ses fiches doivent dire.</span> : (
                <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 600 }}>
                  <thead><tr><th>Attribut</th><th>Type</th><th>Valeurs</th><th>Requis</th><th>Variante</th><th>Vient de</th><th /></tr></thead>
                  <tbody>{defs.map((d) => (
                    <tr key={d.cle}><td>{d.nom}</td><td>{{ texte: 'texte', nombre: 'nombre', choix: 'liste', oui_non: 'oui ou non', date: 'date' }[d.type]}{d.unite ? ` · ${d.unite}` : ''}</td>
                      <td className="trv-cen-petit">{d.choix?.join(', ') ?? '—'}</td><td>{d.requis ? 'oui' : ''}</td><td>{d.variante ? 'oui' : ''}</td>
                      <td className="trv-cen-petit">{propres.has(d.cle) ? 'cette catégorie' : 'héritée'}</td>
                      <td>{propres.has(d.cle) && <button type="button" className="trv-minibtn" onClick={() => retirerAttribut(cat.id, d.cle)}>Retirer</button>}</td></tr>
                  ))}</tbody>
                </table></div>
              )}
              <div className="trv-cen-niveau">
                <Input value={attr.nom} placeholder="Nouvel attribut (Diamètre…)" aria-label="Nom de l’attribut" style={{ width: 190 }} onChange={(e) => setAttr({ ...attr, nom: e.target.value })} />
                <Select value={attr.type} aria-label="Type" onChange={(e) => setAttr({ ...attr, type: e.target.value as TypeAttribut })}>
                  <option value="texte">texte</option><option value="nombre">nombre</option><option value="choix">liste</option><option value="oui_non">oui ou non</option><option value="date">date</option>
                </Select>
                <Input value={attr.unite} placeholder="unité" aria-label="Unité" style={{ width: 70 }} onChange={(e) => setAttr({ ...attr, unite: e.target.value })} />
                {attr.type === 'choix' && <Input value={attr.choix} placeholder="valeurs, séparées par des virgules" aria-label="Valeurs" style={{ width: 210 }} onChange={(e) => setAttr({ ...attr, choix: e.target.value })} />}
                <label className="trv-cen-petit" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><input type="checkbox" checked={attr.requis} onChange={(e) => setAttr({ ...attr, requis: e.target.checked })} /> requis</label>
                <label className="trv-cen-petit" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><input type="checkbox" checked={attr.variante} onChange={(e) => setAttr({ ...attr, variante: e.target.checked })} /> variante</label>
                <Button size="sm" onClick={() => {
                  const r = poserAttribut(cat.id, { nom: attr.nom, type: attr.type, unite: attr.unite, choix: attr.choix.split(',').map((x) => x.trim()).filter(Boolean), requis: attr.requis, variante: attr.variante });
                  if (!r.ok) { refus(r.erreur); return; }
                  setAttr({ nom: '', type: 'texte', unite: '', choix: '', requis: false, variante: false });
                }}>Ajouter à {cat.nom}</Button>
              </div>
              <span className="trv-cen-petit">« Variante » : chaque valeur fait une fiche de stock à part (une couleur, une longueur), avec sa propre réserve.</span>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Titre>Les fiches{cat ? ` de ${cat.nom}` : catId === '_sans' ? ' sans catégorie' : ''} · {fichesVues.length}</Titre>
          <Input value={q} placeholder="Chercher une fiche" aria-label="Chercher une fiche" style={{ width: 220 }} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 760 }}>
          <thead><tr><th>Fiche</th><th>Ce qu’elle est</th><th className="n">Offres</th><th className="n">La meilleure, arrivée</th><th /></tr></thead>
          <tbody>{fichesVues.map((p) => {
            const os = offres.filter((o) => o.produitId === p.id && o.active);
            const j = jugeLesOffres({ produitId: p.id, libelle: p.nom, uniteStock: p.unite, unites: 1, usage: usageDeLaFamille(p.famille) }, os, ctx).filter((x) => x.arriveeParUniteXof != null)[0];
            const d = attributsDe(p.categorieId, mesCats);
            const inval = attributsInvalides(d, p.attributs ?? {});
            return (
              <tr key={p.id} className="trv-mag-ligne" onClick={() => setOuverte(p.id)}>
                <td><b style={{ fontWeight: 400 }}>{p.nom}</b><br /><span className="trv-cen-petit">{p.code} · {FAMILLES[p.famille].nom} · {p.unite}</span></td>
                <td>
                  <div className="trv-cen-puces">
                    {p.categorieId ? <span className="trv-cen-puce">{cheminDe(p.categorieId, mesCats).slice(-1)[0]}</span> : <span className="trv-cen-manque">à ranger</span>}
                    {d.filter((a) => p.attributs?.[a.cle] != null && p.attributs?.[a.cle] !== '').map((a) => <span key={a.cle} className="trv-cen-puce">{a.nom} : {String(p.attributs![a.cle] === true ? 'oui' : p.attributs![a.cle] === false ? 'non' : p.attributs![a.cle])}{a.unite && typeof p.attributs![a.cle] === 'number' ? ` ${a.unite}` : ''}</span>)}
                    {inval.length > 0 && <span className="trv-cen-manque">{inval.length} à renseigner</span>}
                  </div>
                </td>
                <td className="n">{os.length}</td>
                <td className="n">{j ? <>{parUniteDit(j.arriveeParUniteXof, p.unite, currency)}<br /><span className="trv-cen-petit">{j.fournisseur?.nom}</span></> : <span className="trv-cen-petit">—</span>}</td>
                <td><button type="button" className="trv-minibtn" onClick={(e) => { e.stopPropagation(); setOuverte(p.id); }}>Ouvrir</button></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      </div>

      {fiche && <FicheEtSesOffres fiche={fiche} categories={mesCats} offres={offres.filter((o) => o.produitId === fiche.id)} fournisseurs={fournisseurs.filter((f) => f.branchId === branch.id && f.actif)} onClose={() => setOuverte(null)} />}
    </div>
  );
}

type FormOffre = {
  fournisseurId: string; reference: string; unite: string; niveaux: { quantite: string; unite: string }[]; prix: string; devise: string;
  moq: string; multiple: string; delai: string; poids: string; volume: string; qualite: string; dateDevis: string; valable: string;
  palierA: string; palierPrix: string;
};

export function FicheEtSesOffres({ fiche, categories, offres, fournisseurs, onClose }: {
  fiche: ProduitStock; categories: CategorieAchat[]; offres: OffreAchat[]; fournisseurs: Fournisseur[]; onClose: () => void;
}) {
  const { branch, currency } = useBranch();
  const vide = (): FormOffre => ({ fournisseurId: fiche.fournisseurId ?? fournisseurs[0]?.id ?? '', reference: '', unite: fiche.unite, niveaux: [], prix: '', devise: 'XOF', moq: '', multiple: '', delai: '', poids: '', volume: '', qualite: '', dateDevis: todayISO(), valable: '', palierA: '', palierPrix: '' });
  const [form, setForm] = useState<FormOffre | null>(null);
  const [remplace, setRemplace] = useState<OffreAchat | null>(null);
  const actives = offres.filter((o) => o.active);
  const anciennes = offres.filter((o) => !o.active).sort((a, b) => b.dateDevis.localeCompare(a.dateDevis));
  const fourNom = (id: string) => fournisseurs.find((f) => f.id === id)?.nom ?? '?';
  const parUnite = (o: OffreAchat): string => {
    const c = unitesParColis(o.emballage, fiche.unite);
    if (!c.ok) return '—';
    return o.devise === 'XOF' ? parUniteDit(o.prixColis / c.unites, fiche.unite, currency) : `${n3(o.prixColis / c.unites)} ${o.devise} / ${fiche.unite}`;
  };
  const ouvrirForm = (o?: OffreAchat) => {
    setRemplace(o ?? null);
    setForm(o ? {
      fournisseurId: o.fournisseurId, reference: o.reference ?? '', unite: o.emballage.unite, niveaux: o.emballage.contient.map((n) => ({ quantite: String(n.quantite), unite: n.unite })),
      prix: String(o.prixColis), devise: o.devise, moq: o.moq ? String(o.moq) : '', multiple: o.multiple ? String(o.multiple) : '', delai: o.delaiJours != null ? String(o.delaiJours) : '',
      poids: o.poidsColisKg != null ? String(o.poidsColisKg) : '', volume: o.volumeColisM3 != null ? String(o.volumeColisM3) : '', qualite: o.qualite ? String(o.qualite) : '',
      dateDevis: todayISO(), valable: '', palierA: o.paliers?.[0] ? String(o.paliers[0].aPartirDe) : '', palierPrix: o.paliers?.[0] ? String(o.paliers[0].prixColis) : '',
    } : vide());
  };
  const enregistrer = () => {
    if (!form) return;
    const nombre = (s: string) => { const v = lit(s); return Number.isFinite(v) ? v : undefined; };
    const qualite = nombre(form.qualite);
    if (qualite != null && (qualite < 1 || qualite > 5)) { refus('La qualité se note de 1 à 5.'); return; }
    const champs: ChampsOffre = {
      produitId: fiche.id, fournisseurId: form.fournisseurId, reference: form.reference.trim() || undefined,
      emballage: { unite: form.unite.trim() || fiche.unite, contient: form.niveaux.map((n) => ({ quantite: nombre(n.quantite) ?? 0, unite: n.unite.trim() })) },
      prixColis: nombre(form.prix) ?? 0, devise: form.devise, moq: nombre(form.moq), multiple: nombre(form.multiple),
      delaiJours: nombre(form.delai), poidsColisKg: nombre(form.poids), volumeColisM3: nombre(form.volume), qualite,
      dateDevis: form.dateDevis || todayISO(), valableJusquAu: form.valable || undefined,
      paliers: nombre(form.palierA) && nombre(form.palierPrix) ? [{ aPartirDe: nombre(form.palierA)!, prixColis: nombre(form.palierPrix)! }] : undefined,
    };
    const r = remplace ? remplacerOffre(remplace, champs) : poserOffre(branch.id, champs);
    if (!r.ok) { refus(r.erreur); return; }
    toast(remplace ? 'Nouveau prix posé : l’ancien reste dans l’histoire.' : 'Offre posée.');
    setForm(null); setRemplace(null);
  };
  const conv = form ? unitesParColis({ unite: form.unite, contient: form.niveaux.map((n) => ({ quantite: lit(n.quantite), unite: n.unite })) }, fiche.unite) : null;
  return (
    <Modal title={`${fiche.nom}.`} onClose={onClose} width={820}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span className="trv-cen-petit">{fiche.code} · {FAMILLES[fiche.famille].nom} · se compte en {fiche.unite} · prix d’achat moyen {parUniteDit(fiche.prixAchatXof, fiche.unite, currency)}</span>
        <AttributsDeLaFiche fiche={fiche} categories={categories} />
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <Titre>Ses offres</Titre>{!form && <Button size="sm" onClick={() => ouvrirForm()}>Ajouter une offre</Button>}
          </div>
          {actives.length === 0 && !form && <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucune offre : le panier prendra le prix de la fiche. Une offre par fournisseur rend la comparaison possible.</span>}
          {actives.length > 0 && (
            <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 700 }}>
              <thead><tr><th>Fournisseur</th><th>Emballage</th><th className="n">Prix du colis</th><th className="n">L’unité</th><th className="n">Minimum</th><th className="n">Délai</th><th>Devis</th><th /></tr></thead>
              <tbody>{actives.map((o) => {
                const c = unitesParColis(o.emballage, fiche.unite);
                return (
                  <tr key={o.id}>
                    <td>{fourNom(o.fournisseurId)}{o.reference ? <><br /><span className="trv-cen-petit">réf. {o.reference}</span></> : null}</td>
                    <td className="trv-cen-petit">{c.ok ? c.chemin : <span className="trv-cen-manque">{c.raison}</span>}</td>
                    <td className="n">{o.devise === 'XOF' ? fmtMoney(o.prixColis, currency) : `${n3(o.prixColis)} ${o.devise}`}{o.paliers?.[0] ? <><br /><span className="trv-cen-petit">{o.paliers[0].prixColis} dès {o.paliers[0].aPartirDe}</span></> : null}</td>
                    <td className="n">{parUnite(o)}</td>
                    <td className="n">{o.moq ? unitesDites(o.moq, o.emballage.unite) : '—'}</td>
                    <td className="n">{o.delaiJours != null ? `${o.delaiJours} j` : '—'}</td>
                    <td className="trv-cen-petit">{o.dateDevis}{o.valableJusquAu ? <><br />jusqu’au {o.valableJusquAu}</> : null}</td>
                    <td style={{ whiteSpace: 'nowrap' }}><button type="button" className="trv-minibtn" onClick={() => ouvrirForm(o)}>Nouveau prix</button><button type="button" className="trv-minibtn" onClick={() => eteindreOffre(o.id)}>Éteindre</button></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </div>
        {form && (
          <div className="trv-mag-bloc">
            <div className="trv-mag-bloc__t">{remplace ? `Nouveau prix chez ${fourNom(remplace.fournisseurId)}` : 'Une offre'}</div>
            <div className="trv-mag-bloc__c">
              <div className="tr-grid tr-grid--2">
                <Field label="Fournisseur"><Select value={form.fournisseurId} disabled={!!remplace} onChange={(e) => setForm({ ...form, fournisseurId: e.target.value })}>
                  <option value="">Choisir…</option>{fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.nom}{f.origine === 'internationale' ? ` · ${f.pays ?? 'international'}` : ''}</option>)}
                </Select></Field>
                <Field label="Sa référence"><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
              </div>
              <div className="trv-cen-niveau">On commande au <Input value={form.unite} aria-label="Unité commandée" onChange={(e) => setForm({ ...form, unite: e.target.value })} /></div>
              {form.niveaux.map((n, k) => (
                <div key={k} className="trv-cen-niveau">1 {k === 0 ? form.unite : form.niveaux[k - 1].unite} contient
                  <Input inputMode="decimal" value={n.quantite} aria-label={`Quantité du niveau ${k + 1}`} onChange={(e) => setForm({ ...form, niveaux: form.niveaux.map((x, i) => (i === k ? { ...x, quantite: e.target.value } : x)) })} />
                  <Input value={n.unite} aria-label={`Unité du niveau ${k + 1}`} onChange={(e) => setForm({ ...form, niveaux: form.niveaux.map((x, i) => (i === k ? { ...x, unite: e.target.value } : x)) })} />
                  <button type="button" className="trv-minibtn" onClick={() => setForm({ ...form, niveaux: form.niveaux.filter((_, i) => i !== k) })}>Retirer</button>
                </div>
              ))}
              <div><button type="button" className="trv-minibtn" onClick={() => setForm({ ...form, niveaux: [...form.niveaux, { quantite: '', unite: fiche.unite }] })}>Ajouter un niveau</button></div>
              {conv && (conv.ok ? <span className="trv-cen-chaine">{conv.chemin}</span> : <span className="trv-cen-manque">{conv.raison}</span>)}
              <div className="tr-grid tr-grid--2">
                <Field label="Prix du colis"><Input inputMode="decimal" value={form.prix} onChange={(e) => setForm({ ...form, prix: e.target.value })} /></Field>
                <Field label="Devise"><Select value={form.devise} onChange={(e) => setForm({ ...form, devise: e.target.value })}>{DEVISES_OFFRE.map((d) => <option key={d} value={d}>{deviseDite(d)}</option>)}</Select></Field>
              </div>
              <div className="tr-grid tr-grid--2">
                <Field label="Minimum de commande (colis)"><Input inputMode="numeric" value={form.moq} onChange={(e) => setForm({ ...form, moq: e.target.value })} /></Field>
                <Field label="Par multiples de (colis)"><Input inputMode="numeric" value={form.multiple} onChange={(e) => setForm({ ...form, multiple: e.target.value })} /></Field>
              </div>
              <div className="tr-grid tr-grid--2">
                <Field label="Prix dégressif : à partir de (colis)"><Input inputMode="numeric" value={form.palierA} onChange={(e) => setForm({ ...form, palierA: e.target.value })} /></Field>
                <Field label="… le colis à"><Input inputMode="decimal" value={form.palierPrix} onChange={(e) => setForm({ ...form, palierPrix: e.target.value })} /></Field>
              </div>
              <div className="tr-grid tr-grid--2">
                <Field label="Délai (jours)"><Input inputMode="numeric" value={form.delai} onChange={(e) => setForm({ ...form, delai: e.target.value })} /></Field>
                <Field label="Qualité (1 à 5, si jugée)"><Input inputMode="numeric" value={form.qualite} onChange={(e) => setForm({ ...form, qualite: e.target.value })} /></Field>
              </div>
              <div className="tr-grid tr-grid--2">
                <Field label="Poids d’un colis (kg)"><Input inputMode="decimal" value={form.poids} placeholder="exigé pour l’international" onChange={(e) => setForm({ ...form, poids: e.target.value })} /></Field>
                <Field label="Volume d’un colis (m³)"><Input inputMode="decimal" value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} /></Field>
              </div>
              <div className="tr-grid tr-grid--2">
                <Field label="Date du devis"><Input type="date" value={form.dateDevis} onChange={(e) => setForm({ ...form, dateDevis: e.target.value })} /></Field>
                <Field label="Valable jusqu’au"><Input type="date" value={form.valable} onChange={(e) => setForm({ ...form, valable: e.target.value })} /></Field>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <Button variant="ghost" onClick={() => { setForm(null); setRemplace(null); }}>Annuler</Button>
                <Button onClick={enregistrer}>{remplace ? 'Poser le nouveau prix' : 'Poser l’offre'}</Button>
              </div>
            </div>
          </div>
        )}
        {anciennes.length > 0 && (
          <div>
            <Titre>L’histoire des prix</Titre>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {anciennes.map((o) => <div key={o.id} className="trv-cen-ligne"><span>{o.dateDevis} · {fourNom(o.fournisseurId)} · {o.emballage.unite}</span><span>{o.devise === 'XOF' ? fmtMoney(o.prixColis, currency) : `${n3(o.prixColis)} ${o.devise}`} · {parUnite(o)}</span></div>)}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
