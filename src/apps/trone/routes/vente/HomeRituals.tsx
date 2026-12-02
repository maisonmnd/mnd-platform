import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHead, WaLien } from '../_ui';
import { Button, Field, Input, Modal, Select, refus } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import {
  COMMANDE_NOMS, litQuantite,
  useFournisseurs, useProduitsStock, useMouvementsStock, useCommandesAchat, useLignesAchat,
  fournisseursStore, commandesAchatStore,
  creerFournisseur, creerCommande, ajouterLigneCommande, retirerLigneCommande,
  envoyerCommande, annulerCommande, recevoirLigne, lignesDe,
  reappro, reliquat, statutLigne, totalCommande, totalRecu, coutLigne,
  type CommandeFournisseur,
} from '../../../../shared/stock';
import { frDay, todayISO } from '../clients/_shared';
import './vente.css';
import SaisirUnAchat from './SaisirUnAchat';
import LaCentrale from './LaCentrale';
import LesAchats from './LesAchats';
import LeStock from './stock/LeStock';
import Compter from './stock/Compter';
import LesSoins from './stock/LesSoins';

/* STOCK & ACHATS — quatre onglets, un seul plan — 1er décembre 2026.

   « Revisite l'UI stock achat de inventaire, gamme, à revisiter complètement »,
   « et que toutes les autres rubriques suivent le même format et la même
   architecture » (Yéman ; maquette P1M8MT7L6FrNnvea6qftET, puis « construis »).

   ACHATS, LE STOCK, COMPTER, LES SOINS : chacun suit le plan de l'onglet
   Achats (trois chiffres, une ligne par chose avec son état en mots, une fiche
   en blocs, « Plus » pour le reste). « Le stock » réunit l'ancienne Gamme et
   la Vue d'ensemble : un produit vendu n'y vit qu'une fois. « Compter » est
   l'ancien Inventaire, « Les soins » les anciennes Recettes ; le Journal vit
   dans chaque fiche, et tout entier sous « Plus » du stock.

   LE STOCK NE S'ÉCRIT À LA MAIN NULLE PART ICI : chaque geste passe par le
   journal des mouvements (voir shared/stock.ts), et le champ `stock` des
   produits de la Gamme n'est qu'un miroir que le journal réécrit. */

/* Les dates de la maison, pas celles d'UTC — voir clients/_shared. */
const jour = todayISO;
const frJour = frDay;

/* « lesachats » est l'onglet « Achats » ; La Centrale, l'ancien écran des bons
   et la saisie par photos restent ouverts, mais seulement par « Plus ». */
type Onglet = 'lesachats' | 'centrale' | 'saisir' | 'achats' | 'stock' | 'compter' | 'soins';
const SOUS_LES_ACHATS: readonly Onglet[] = ['lesachats', 'centrale', 'saisir', 'achats'];

function Chip({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      style={{
        cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 13, padding: '9px 18px',
        borderRadius: 'var(--radius-pill)', border: '1px solid var(--hairline)',
        background: actif ? 'var(--color-indigo)' : 'var(--surface-card)',
        color: actif ? 'var(--color-ivoire)' : 'var(--ink)',
        transition: 'var(--transition-base)',
      }}
    >
      {children}
    </button>
  );
}

function Statut({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span style={{
      fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', whiteSpace: 'nowrap',
      color: ok ? 'var(--trf-success, #4c7a4c)' : 'var(--color-danger, #9E3428)',
    }}>
      {children}
    </span>
  );
}

export default function HomeRituals() {
  const { branch } = useBranch();
  /* « Le stock » s'ouvre : c'est le geste quotidien du comptoir. */
  const [onglet, setOnglet] = useState<Onglet>('stock');
  /* « Poser leurs recettes » (la marge réelle, audit B9) ouvre « Les soins ». */
  const [params] = useSearchParams();
  useEffect(() => { if (params.get('onglet') === 'soins') setOnglet('soins'); }, [params]);
  /* Ce que « Compter » doit montrer seul : les produits qu'une fiche ou
     « À regarder » envoient au comptage. */
  const [aCompter, setACompter] = useState<string[] | null>(null);
  /* « Plus › les équipements » du stock ouvre la Centrale sur leur vue. */
  const [auxEquipements, setAuxEquipements] = useState(false);
  const [commandes] = useCommandesAchat();
  const bcOuverts = commandes.filter((c) => c.branchId === branch.id && (c.statut === 'envoyee' || c.statut === 'partielle')).length;
  /* LE BANDEAU « BONS À PRÉPARER » (27 octobre 2026) A QUITTÉ LA PAGE : son
     calcul, la liste de courses de l'agent du stock (`reappro`), est la tuile
     « À racheter », la même au stock et aux Achats ; au stock, son bouton
     ouvre les Achats, où l'achat se prépare. La Gamme sous son seuil se lit
     sur chaque ligne (« Bientôt à racheter »). */
  const va = (o: Onglet) => { setAuxEquipements(false); setACompter(null); setOnglet(o); };

  return (
    <>
      <PageHead
        eyebrow="Vente · stock &amp; achats"
        title="Stock &amp; Achats."
        sub="Acheter · ranger · compter · soigner."
      />

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16, marginBottom: 4 }}>
        <Chip actif={SOUS_LES_ACHATS.includes(onglet)} onClick={() => va('lesachats')}>
          Achats{bcOuverts ? ` · ${bcOuverts} en cours` : ''}
        </Chip>
        <Chip actif={onglet === 'stock'} onClick={() => va('stock')}>Le stock</Chip>
        <Chip actif={onglet === 'compter'} onClick={() => va('compter')}>Compter</Chip>
        <Chip actif={onglet === 'soins'} onClick={() => va('soins')}>Les soins</Chip>
      </div>

      {(onglet === 'centrale' || onglet === 'saisir' || onglet === 'achats') && (
        <div style={{ marginTop: 10 }}>
          {auxEquipements
            ? <button type="button" className="trv-ach-lien" onClick={() => va('stock')}>Revenir au stock</button>
            : <button type="button" className="trv-ach-lien" onClick={() => va('lesachats')}>Revenir au tableau de bord des achats</button>}
        </div>
      )}
      {onglet === 'lesachats' && <LesAchats onPlus={(q) => setOnglet(q === 'centrale' ? 'centrale' : q === 'bons' ? 'achats' : 'saisir')} />}
      {onglet === 'centrale' && <LaCentrale key={auxEquipements ? 'equipements' : 'panier'} vueDeDepart={auxEquipements ? 'equipements' : undefined} onVoirLesAchats={() => setOnglet('achats')} />}
      {onglet === 'saisir' && <SaisirUnAchat onVoirLesAchats={() => setOnglet('achats')} />}
      {onglet === 'achats' && <OngletAchats />}
      {onglet === 'stock' && (
        <LeStock
          onAchats={() => va('lesachats')}
          onCompter={(cles) => { setACompter(cles); setOnglet('compter'); }}
          onEquipements={() => { setAuxEquipements(true); setOnglet('centrale'); }}
        />
      )}
      {onglet === 'compter' && <Compter seulement={aCompter} onTout={() => setACompter(null)} />}
      {onglet === 'soins' && <LesSoins />}
    </>
  );
}

/* ═══════════════ LES ACHATS — réappro, fournisseurs, bons ═══════════════ */

/* L'ORIGINE, L'ACOMPTE, LA COURSE — 29 novembre 2026 (La Centrale d'achat) :
   ce qu'il faut à la comparaison pour juger une offre arrivée au salon. */
type FournisseurForm = {
  id: string | null; nom: string; telephone: string; produitsFournis: string; delai: string; conditions: string;
  origine: 'locale' | 'internationale'; pays: string; acompte: string; livraison: string;
};
const FF_VIDE: FournisseurForm = { id: null, nom: '', telephone: '', produitsFournis: '', delai: '', conditions: '', origine: 'locale', pays: '', acompte: '', livraison: '' };
const entierOuRien = (s: string): number | undefined => (Number.isFinite(parseInt(s, 10)) ? parseInt(s, 10) : undefined);

function OngletAchats() {
  const { branch, currency } = useBranch();
  const [produits] = useProduitsStock();
  const [mouvements] = useMouvementsStock();
  const [fournisseurs] = useFournisseurs();
  const [commandes] = useCommandesAchat();
  const [lignes] = useLignesAchat();
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [ff, setFf] = useState<FournisseurForm | null>(null);
  const [nouveauBc, setNouveauBc] = useState<string>('');
  const [recus, setRecus] = useState<Record<string, string>>({});

  const groupes = useMemo(() => reappro(produits, mouvements, branch.id), [produits, mouvements, branch.id]);
  const mesCommandes = useMemo(
    () => commandes.filter((c) => c.branchId === branch.id).sort((a, b) => b.numero.localeCompare(a.numero)),
    [commandes, branch.id],
  );
  const fournisseur = (id: string) => fournisseurs.find((f) => f.id === id);
  const produit = (id: string) => produits.find((p) => p.id === id);

  /* COMPORTEMENT D → A : la liste de courses devient un bon d'un geste. */
  const preparerBon = (fournisseurId: string) => {
    const liste = groupes.get(fournisseurId) ?? [];
    if (!liste.length) return;
    const r = creerCommande(branch.id, fournisseurId, jour());
    if (!r.ok || !r.id) { refus(r.erreur); return; }
    const cmd = commandesAchatStoreGet(r.id);
    if (cmd) for (const l of liste) ajouterLigneCommande(cmd, l.produit, l.aCommander);
    setOuvert(r.id);
  };

  const enregistrerFournisseur = () => {
    if (!ff) return;
    const acompte = entierOuRien(ff.acompte);
    if (acompte != null && (acompte < 0 || acompte > 100)) { refus('L’acompte est un pourcentage, de 0 à 100.'); return; }
    const centrale = {
      origine: ff.origine === 'internationale' ? 'internationale' as const : undefined,
      pays: ff.pays.trim() || undefined,
      acomptePct: acompte,
      livraisonXof: entierOuRien(ff.livraison),
    };
    if (ff.id) {
      fournisseursStore.set((prev) => prev.map((f) => (f.id === ff.id ? {
        ...f, nom: ff.nom.trim() || f.nom, telephone: ff.telephone.trim() || undefined,
        produitsFournis: ff.produitsFournis.trim() || undefined,
        /* `|| undefined` gommait le zéro : livrer le jour même est un délai. */
        delaiJours: entierOuRien(ff.delai),
        conditionsPaiement: ff.conditions.trim() || undefined,
        ...centrale,
      } : f)));
    } else {
      const r = creerFournisseur(branch.id, {
        nom: ff.nom, telephone: ff.telephone, produitsFournis: ff.produitsFournis,
        delaiJours: entierOuRien(ff.delai), conditionsPaiement: ff.conditions,
      });
      if (!r.ok) { refus(r.erreur); return; }
      fournisseursStore.set((prev) => prev.map((f) => (f.id === r.id ? { ...f, ...centrale } : f)));
    }
    setFf(null);
  };

  const commande = ouvert ? mesCommandes.find((c) => c.id === ouvert) : null;

  return (
    <>
      {/* ── Le réapprovisionnement — la liste de courses se fait seule ── */}
      <section style={{ marginTop: 16 }}>
        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 16, paddingBottom: 7, borderBottom: '2px solid var(--line)' }}>
          À racheter
        </div>
        {groupes.size === 0 && (
          <div className="mnd-muted" style={{ fontSize: 12.5, padding: '12px 2px' }}>
            Rien sous les seuils, la réserve tient.
          </div>
        )}
        {[...groupes.entries()].map(([fid, liste]) => {
          const f = fournisseur(fid);
          const total = liste.reduce((s, l) => s + l.coutEstimeXof, 0);
          return (
            <div key={fid || 'sans'} style={{ marginTop: 12, border: '1px solid var(--hairline)', borderLeft: '3px solid var(--color-copper)', borderRadius: 3, background: 'var(--surface-card)', padding: '12px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13.5, color: 'var(--color-indigo)' }}>
                  {f ? `${f.nom}` : 'Sans fournisseur, à désigner sur les fiches'}
                  {f?.delaiJours ? <span className="mnd-muted" style={{ fontSize: 11 }}> · livre sous {f.delaiJours} j</span> : null}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <span className="mnd-muted" style={{ fontSize: 11.5 }}>{fmtMoney(total, currency)} estimés</span>
                  {f && <Button size="sm" variant="copper" onClick={() => preparerBon(fid)}>Préparer le bon</Button>}
                </span>
              </div>
              {liste.map((l) => (
                <div key={l.produit.id} className="mnd-muted" style={{ fontSize: 12, marginTop: 6, display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span>{l.produit.code} · {l.produit.nom}, reste {l.stock.toLocaleString('fr-FR')} {l.produit.unite}</span>
                  <span>commander {l.aCommander.toLocaleString('fr-FR')} · {fmtMoney(l.coutEstimeXof, currency)}</span>
                </div>
              ))}
            </div>
          );
        })}
      </section>

      {/* ── Les bons de commande ── */}
      <section style={{ marginTop: 26 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, paddingBottom: 7, borderBottom: '2px solid var(--line)' }}>
          <span style={{ fontFamily: 'var(--font-serif)', fontSize: 16 }}>Bons de commande</span>
          <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            <Select value={nouveauBc} onChange={(e) => setNouveauBc(e.target.value)} style={{ minWidth: 180 }}>
              <option value="">Nouveau bon chez…</option>
              {fournisseurs.filter((f) => f.branchId === branch.id && f.actif).map((f) => (
                <option key={f.id} value={f.id}>{f.nom}</option>
              ))}
            </Select>
            <Button
              size="sm"
              onClick={() => {
                if (!nouveauBc) return;
                const r = creerCommande(branch.id, nouveauBc, jour());
                if (r.ok && r.id) setOuvert(r.id);
                setNouveauBc('');
              }}
            >
              Créer
            </Button>
          </span>
        </div>
        {mesCommandes.length === 0 && (
          <div className="mnd-muted" style={{ fontSize: 12.5, padding: '12px 2px' }}>Aucun bon pour l’instant.</div>
        )}
        {mesCommandes.map((c) => {
          const ls = lignesDe(lignes, c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setOuvert(c.id)}
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap',
                width: '100%', textAlign: 'left', font: 'inherit', cursor: 'pointer', background: 'none',
                border: 'none', borderBottom: '1px solid var(--hairline)', padding: '10px 2px',
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 15, color: 'var(--color-indigo)' }}>{c.numero}</span>
                <span className="mnd-muted" style={{ fontSize: 11.5, marginLeft: 10 }}>
                  {fournisseur(c.fournisseurId)?.nom ?? '—'} · {frJour(c.dateCommande)} · {ls.length} ligne{ls.length > 1 ? 's' : ''}
                </span>
              </span>
              <span style={{ display: 'inline-flex', gap: 12, alignItems: 'baseline', flex: 'none' }}>
                <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 13 }}>{fmtMoney(totalCommande(ls), currency)}</span>
                <Statut ok={c.statut === 'recue'}>{COMMANDE_NOMS[c.statut]}</Statut>
              </span>
            </button>
          );
        })}
      </section>

      {/* ── Les fournisseurs ── */}
      <section style={{ marginTop: 26 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, paddingBottom: 7, borderBottom: '2px solid var(--line)' }}>
          <span style={{ fontFamily: 'var(--font-serif)', fontSize: 16 }}>Fournisseurs</span>
          <Button size="sm" variant="ghost" onClick={() => setFf({ ...FF_VIDE })}>
            + Fournisseur
          </Button>
        </div>
        {fournisseurs.filter((f) => f.branchId === branch.id).map((f) => (
          <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', padding: '10px 2px', borderBottom: '1px solid var(--hairline)', opacity: f.actif ? 1 : .55 }}>
            <span style={{ minWidth: 0 }}>
              <span style={{ fontSize: 13.5 }}>{f.code} · {f.nom}</span>
              <span className="mnd-muted" style={{ fontSize: 11.5, marginLeft: 8 }}>
                {[f.telephone, f.produitsFournis, f.delaiJours ? `${f.delaiJours} j` : '', f.conditionsPaiement].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span style={{ flex: 'none', display: 'inline-flex', gap: 6 }}>
              <button className="trv-minibtn" onClick={() => setFf({
                id: f.id, nom: f.nom, telephone: f.telephone ?? '', produitsFournis: f.produitsFournis ?? '', delai: f.delaiJours ? String(f.delaiJours) : '', conditions: f.conditionsPaiement ?? '',
                origine: f.origine ?? 'locale', pays: f.pays ?? '', acompte: f.acomptePct != null ? String(f.acomptePct) : '', livraison: f.livraisonXof != null ? String(f.livraisonXof) : '',
              })}>Modifier</button>
              <button className="trv-minibtn" onClick={() => fournisseursStore.set((prev) => prev.map((x) => (x.id === f.id ? { ...x, actif: !x.actif } : x)))}>
                {f.actif ? 'Désactiver' : 'Réactiver'}
              </button>
            </span>
          </div>
        ))}
      </section>

      {/* ── Le bon ouvert — lignes, envoi, réception ── */}
      {commande && (
        <Modal title={`${commande.numero} · ${fournisseur(commande.fournisseurId)?.nom ?? ''}.`} onClose={() => setOuvert(null)} width={780}>
          <BonOuvert commande={commande} recus={recus} setRecus={setRecus} />
        </Modal>
      )}

      {ff && (
        <Modal title={ff.id ? 'Le fournisseur.' : 'Nouveau fournisseur.'} onClose={() => setFf(null)} width={520}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="tr-grid tr-grid--2">
              <Field label="Nom"><Input value={ff.nom} onChange={(e) => setFf({ ...ff, nom: e.target.value })} autoFocus /></Field>
              <Field label="Téléphone"><Input value={ff.telephone} onChange={(e) => setFf({ ...ff, telephone: e.target.value })} /></Field>
            </div>
            <Field label="Ce qu’il fournit">
              <Input value={ff.produitsFournis} onChange={(e) => setFf({ ...ff, produitsFournis: e.target.value })} />
            </Field>
            <div className="tr-grid tr-grid--2">
              <Field label="Délai de livraison (jours)"><Input inputMode="numeric" value={ff.delai} onChange={(e) => setFf({ ...ff, delai: e.target.value })} /></Field>
              <Field label="Conditions de paiement"><Input value={ff.conditions} onChange={(e) => setFf({ ...ff, conditions: e.target.value })} /></Field>
            </div>
            <div className="tr-grid tr-grid--2">
              <Field label="Origine">
                <Select value={ff.origine} onChange={(e) => setFf({ ...ff, origine: e.target.value === 'internationale' ? 'internationale' : 'locale' })}>
                  <option value="locale">Locale (livré ou emporté ici)</option>
                  <option value="internationale">Internationale (fret, douane, transit)</option>
                </Select>
              </Field>
              <Field label="Pays"><Input value={ff.pays} placeholder={ff.origine === 'internationale' ? 'Chine, Nigeria…' : 'Bénin'} onChange={(e) => setFf({ ...ff, pays: e.target.value })} /></Field>
            </div>
            <div className="tr-grid tr-grid--2">
              <Field label="Acompte à la commande (%)"><Input inputMode="numeric" value={ff.acompte} placeholder="vide = tout à la commande" onChange={(e) => setFf({ ...ff, acompte: e.target.value })} /></Field>
              <Field label="Course jusqu’au salon (F)"><Input inputMode="numeric" value={ff.livraison} placeholder="0 si emporté" onChange={(e) => setFf({ ...ff, livraison: e.target.value })} /></Field>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button variant="ghost" onClick={() => setFf(null)}>Annuler</Button>
              <Button onClick={enregistrerFournisseur}>Enregistrer</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/* Lire une commande fraîchement créée sans attendre le re-rendu. */
const commandesAchatStoreGet = (id: string): CommandeFournisseur | undefined =>
  commandesAchatStore.get().find((c) => c.id === id);

function BonOuvert({ commande, recus, setRecus }: {
  commande: CommandeFournisseur;
  recus: Record<string, string>;
  setRecus: (f: (prev: Record<string, string>) => Record<string, string>) => void;
}) {
  /* ══ LE BON EST UN DOCUMENT — la maquette du 8 septembre ═══════════
     Un numéro qui se lit de loin, le fournisseur et ses conditions, un
     statut qui AVANCE (brouillon, envoyée, partielle, reçue), des lignes
     au prix figé du jour, une réception qui peut être partielle et qui
     écrit elle-même les entrées au journal. */
  const { currency } = useBranch();
  const [produits] = useProduitsStock();
  const [lignes] = useLignesAchat();
  const [fournisseurs] = useFournisseurs();
  const [ajout, setAjout] = useState<{ produitId: string; qte: string }>({ produitId: '', qte: '' });

  const ls = lignesDe(lignes, commande.id);
  const produit = (id: string) => produits.find((x) => x.id === id);
  const f = fournisseurs.find((x) => x.id === commande.fournisseurId);
  const brouillon = commande.statut === 'brouillon';
  const recevable = commande.statut === 'envoyee' || commande.statut === 'partielle';

  const ETAPES: { s: typeof commande.statut; l: string }[] = [
    { s: 'brouillon', l: 'Brouillon' }, { s: 'envoyee', l: 'Envoyée' },
    { s: 'partielle', l: 'Partielle' }, { s: 'recue', l: 'Reçue' },
  ];
  const rang = ETAPES.findIndex((e) => e.s === commande.statut);

  /* La réception prévue se déduit du délai du fournisseur — affichage
     seulement, jamais gravée. */
  const prevue = (() => {
    if (commande.dateReceptionPrevue) return commande.dateReceptionPrevue;
    if (f?.delaiJours === undefined) return undefined;
    const d = new Date(`${commande.dateCommande}T12:00:00`);
    d.setDate(d.getDate() + f.delaiJours);
    return d.toISOString().slice(0, 10);
  })();

  const texteWa = [
    `Bon de commande ${commande.numero}`,
    ...ls.map((l) => {
      const pr = produit(l.produitId);
      return `· ${pr?.nom ?? l.produitId} : ${l.quantiteCommandee.toLocaleString('fr-FR')} ${pr?.unite ?? ''}`.trim();
    }),
  ].join('\n');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="trv-mag-doctete">
        <div>
          <div className="mnd-muted" style={{ fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase' }}>Numéro</div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 26, color: 'var(--color-indigo)' }}>{commande.numero}</div>
        </div>
        <div className="trv-mag-carte">
          <b>{f ? `${f.code} · ${f.nom}` : 'Fournisseur retiré'}</b>
          <small>{[f?.telephone, f?.delaiJours !== undefined ? `délai ${f.delaiJours} j` : ''].filter(Boolean).join(' · ') || 'sans téléphone noté'}</small>
          <small>{f?.conditionsPaiement ?? ''}</small>
        </div>
        <div className="trv-mag-carte">
          <b style={{ fontSize: 14 }}>Dates</b>
          <small>Commandé le {frJour(commande.dateCommande)}</small>
          <small>{prevue ? `Réception prévue le ${frJour(prevue)}` : 'Réception prévue : selon le fournisseur'}</small>
        </div>
      </div>

      {commande.statut === 'annulee' ? (
        <div><span className="trv-mag-etat trv-mag-etat--rupture">Annulée</span></div>
      ) : (
        <div className="trv-mag-etapes">
          {ETAPES.map((e, iE) => (
            <span key={e.s} className={`trv-mag-etape${iE < rang ? ' trv-mag-etape--fait' : ''}${iE === rang ? ' trv-mag-etape--la' : ''}`}>
              {e.l}
            </span>
          ))}
        </div>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table className="trv-mag-kardex" style={{ minWidth: 560, width: '100%' }}>
          <thead>
            <tr>
              <th>Produit</th><th style={{ textAlign: 'right' }}>Commandé</th>
              <th style={{ textAlign: 'right' }}>PU figé</th><th style={{ textAlign: 'right' }}>Montant</th>
              <th style={{ textAlign: 'right' }}>Reçu</th><th style={{ textAlign: 'right' }}>Reste</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {ls.map((l) => {
              const pr = produit(l.produitId);
              const st = statutLigne(l);
              const reste = reliquat(l);
              return (
                <tr key={l.id}>
                  <td>
                    <span style={{ fontFamily: 'var(--font-serif)', fontSize: 14.5, color: 'var(--color-indigo)' }}>{pr?.nom ?? 'Fiche retirée'}</span>
                    <div className="mnd-muted" style={{ fontSize: 10.5 }}>{pr?.code}</div>
                  </td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{l.quantiteCommandee.toLocaleString('fr-FR')}</td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(l.prixAchatUnitaireXof, currency)}</td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(coutLigne(l), currency)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {recevable ? (
                      <Input
                        inputMode="numeric"
                        placeholder={l.quantiteRecue > 0 ? String(l.quantiteRecue) : '0'}
                        value={recus[l.id] ?? ''}
                        onChange={(e) => setRecus((prev) => ({ ...prev, [l.id]: e.target.value }))}
                        style={{ width: 66, padding: '4px 8px', fontSize: 12, textAlign: 'right' }}
                      />
                    ) : (
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{l.quantiteRecue.toLocaleString('fr-FR')}</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: st === 'recue' ? '#4c7a4c' : reste > 0 && l.quantiteRecue > 0 ? '#9A6B1F' : undefined }}>
                    {st === 'recue' ? '0' : reste.toLocaleString('fr-FR')}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {brouillon && <button className="trv-minibtn" onClick={() => retirerLigneCommande(l)}>Retirer</button>}
                    {recevable && (
                      <Button
                        size="sm" variant="copper"
                        onClick={() => {
                          const q = litQuantite(recus[l.id] ?? '');
                          const r = recevoirLigne(l, q, jour());
                          if (!r.ok) { refus(r.erreur); return; }
                          setRecus((prev) => ({ ...prev, [l.id]: '' }));
                        }}
                      >
                        Recevoir
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 22, fontVariantNumeric: 'tabular-nums', alignItems: 'baseline' }}>
        <span className="mnd-muted" style={{ fontSize: 12 }}>Reçu : {fmtMoney(totalRecu(ls), currency)}</span>
        <span style={{ fontSize: 12 }}>Total commandé</span>
        <span style={{ fontFamily: 'var(--font-serif)', fontSize: 20, color: 'var(--color-indigo)' }}>{fmtMoney(totalCommande(ls), currency)}</span>
      </div>

      {brouillon && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 220px' }}>
            <Field label="Ajouter un produit">
              <Select value={ajout.produitId} onChange={(e) => setAjout({ ...ajout, produitId: e.target.value })}>
                <option value="">—</option>
                {produits.filter((x) => x.branchId === commande.branchId && x.actif).map((x) => (
                  <option key={x.id} value={x.id}>{x.code} · {x.nom}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Quantité">
            <Input inputMode="numeric" value={ajout.qte} onChange={(e) => setAjout({ ...ajout, qte: e.target.value })} style={{ width: 90 }} />
          </Field>
          <Button
            size="sm"
            onClick={() => {
              const pr = produit(ajout.produitId);
              if (!pr) return;
              const r = ajouterLigneCommande(commande, pr, litQuantite(ajout.qte) || 0);
              if (!r.ok) { refus(r.erreur); return; }
              setAjout({ produitId: '', qte: '' });
            }}
          >
            Ajouter
          </Button>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {(commande.statut === 'brouillon' || commande.statut === 'envoyee') && (
            <Button
              size="sm" variant="ghost" style={{ color: '#8f3b30' }}
              onClick={() => { const r = annulerCommande(commande); if (!r.ok) refus(r.erreur); }}
            >
              Annuler le bon
            </Button>
          )}
          {ls.length > 0 && f?.telephone && (
            <WaLien phone={f.telephone} message={texteWa}>
              <Button size="sm" variant="ghost">Envoyer au fournisseur · WhatsApp</Button>
            </WaLien>
          )}
        </span>
        {brouillon && (
          <Button
            variant="indigo"
            onClick={() => { const r = envoyerCommande(commande); if (!r.ok) refus(r.erreur); }}
          >
            Marquer envoyé au fournisseur
          </Button>
        )}
      </div>
    </div>
  );
}
