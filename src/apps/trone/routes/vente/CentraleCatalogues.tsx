/* ══ LA CENTRALE D'ACHAT — LES CATALOGUES — 29 novembre 2026 ══════════════
   Maquette HomPkSn9ikP45nGriLZjLm (écran 3). Un PDF, une image, un tableur,
   un texte collé (un devis reçu sur WhatsApp, la page d'un site) : Claude
   lit, la Maison relit. Chaque champ dit où il a été lu ; ce que le document
   ne dit pas reste à compléter, jamais deviné. Un brouillon proche d'une
   fiche existante devient une offre de plus sur elle, pas une seconde fiche.
   Les écritures : `centrale-catalogue.ts` ; la règle : `centrale-catalogue-pur`. */
import { useEffect, useMemo, useState } from 'react';
import { Button, Field, Input, Select, Textarea, refus, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { useStaff } from '../../../../shared/auth';
import { useStore } from '../../../../shared/store';
import { staffAccessStore } from '../equipe/data';
import { versionDeIaMaison } from '../../../../shared/ia-maison';
import { peutDemander, saitLAchatParPhotos } from '../../../../shared/ia-maison-pur';
import { useProduitsStock, useFournisseurs, FAMILLES, type FamilleProduit } from '../../../../shared/stock';
import { doublonsProbables, unitesParColis, aCompleter, type ChampLu, type FicheComparable } from '../../../../shared/centrale-d-achat-pur';
import { emballageDuBrouillon, deviseLue } from '../../../../shared/centrale-catalogue-pur';
import { useDocumentsAchat, useBrouillonsAchat, useOffresAchat, useCategoriesAchat, type BrouillonAchat, type DocumentAchat } from '../../../../shared/centrale';
import {
  deposerLeCatalogue, faireLireLeCatalogue, approuverLeBrouillon, ecarterLeBrouillon, completerLeBrouillon, typeDuFichier,
} from '../../../../shared/centrale-catalogue';
import { ouvreLaPiece } from '../_piece';
import { todayISO } from '../clients/_shared';
import { DEVISES_OFFRE, deviseDite, lit, Section } from './centrale-ui';

const TYPE_DIT: Record<DocumentAchat['type'], string> = { pdf: 'PDF', image: 'IMAGE', tableur: 'TABLEUR', lien: 'LIEN' };
const ETAT_DIT: Record<DocumentAchat['etat'], string> = { a_lire: 'à lire', lu: 'lu', erreur: 'pas lu' };

function Lu<T>({ c, rien = 'à compléter' }: { c: ChampLu<T> | undefined; rien?: string }) {
  if (!c || c.valeur == null) return <span className="trv-cen-manque">{rien}</span>;
  return <span>{String(c.valeur)} <span className="trv-cen-puce" style={{ fontSize: 10.5 }}>{c.source}</span></span>;
}

export function LesCatalogues() {
  const { branch, currency } = useBranch();
  const moi = useStaff();
  const accesTous = useStore(staffAccessStore)[0];
  const mesDomaines = accesTous[moi?.user_id ?? ''] ?? {};
  const [documents] = useDocumentsAchat();
  const [brouillons] = useBrouillonsAchat();
  const [fournisseurs] = useFournisseurs();
  const [produits] = useProduitsStock();
  const [offres] = useOffresAchat();
  const [categories] = useCategoriesAchat();
  const [saitLire, setSaitLire] = useState<boolean | null>(null);
  useEffect(() => { let vivant = true; void versionDeIaMaison().then((v) => { if (vivant) setSaitLire(saitLAchatParPhotos(v)); }); return () => { vivant = false; }; }, []);
  const peutLire = saitLire === true && peutDemander(moi?.role, 'achat', mesDomaines);

  const mesDocs = useMemo(() => documents.filter((d) => d.branchId === branch.id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)), [documents, branch.id]);
  const mesFournisseurs = useMemo(() => fournisseurs.filter((f) => f.branchId === branch.id && f.actif), [fournisseurs, branch.id]);
  const mesFiches = useMemo(() => produits.filter((p) => p.branchId === branch.id && p.actif), [produits, branch.id]);
  const [docId, setDocId] = useState('');
  const doc = mesDocs.find((d) => d.id === docId) ?? mesDocs[0];
  const [depot, setDepot] = useState({ nom: '', fournisseurId: '', texte: '', url: '' });
  const [fichier, setFichier] = useState<File | null>(null);
  const [lit_, setLit] = useState(false);
  const [mot, setMot] = useState('');

  const deposerEtLire = async () => {
    if (!fichier && !depot.texte.trim() && !depot.url.trim()) { refus('Choisissez un fichier, ou collez un texte.'); return; }
    if (fichier && !typeDuFichier(fichier)) { refus('Ce format ne se lit pas ici : un PDF, une image, un tableur (.xlsx, .csv).'); return; }
    if (depot.url.trim() && !depot.texte.trim() && !fichier) { refus('Le Trône ne va pas lire le site à votre place : collez aussi le texte de la page (Ctrl+A, Ctrl+C sur la page).'); return; }
    setLit(true); setMot('Dépôt du document…');
    try {
      const d = await deposerLeCatalogue({ branchId: branch.id, nom: depot.nom, fournisseurId: depot.fournisseurId || undefined, fichier: fichier ?? undefined, texte: depot.texte || undefined, url: depot.url.trim() || undefined, date: todayISO() });
      if (!d.ok || !d.id) { refus(d.ok ? 'Le dépôt a échoué.' : d.erreur); setMot(''); return; }
      setDocId(d.id);
      if (!peutLire) { setMot('Déposé. La lecture par Claude n’est pas ouverte à ce compte ou à cette fonction : les produits se posent à la main dans « Les produits ».'); return; }
      setMot('Claude lit le document…');
      const r = await faireLireLeCatalogue(d.id, { fichier: fichier ?? undefined, texte: depot.texte || undefined }, { fournisseurNom: mesFournisseurs.find((f) => f.id === depot.fournisseurId)?.nom });
      setMot(r.ok ? (r.dit ?? 'Lu.') : r.erreur);
      if (r.ok) { setDepot({ nom: '', fournisseurId: depot.fournisseurId, texte: '', url: '' }); setFichier(null); }
    } finally { setLit(false); }
  };

  const liste = doc ? brouillons.filter((b) => b.documentId === doc.id) : [];
  const fournisseurDuDoc = doc?.fournisseurId ? fournisseurs.find((f) => f.id === doc.fournisseurId) : undefined;
  const axes = useMemo(() => [...new Set(categories.flatMap((c) => c.attributs.filter((a) => a.variante).map((a) => a.cle)))], [categories]);
  const comparables: FicheComparable[] = useMemo(() => [
    ...mesFiches.map((p) => ({ id: p.id, nom: p.nom, attributs: p.attributs })),
    ...offres.filter((o) => o.reference && mesFiches.some((p) => p.id === o.produitId)).map((o) => ({ id: o.produitId, nom: mesFiches.find((p) => p.id === o.produitId)!.nom, reference: o.reference, fournisseurId: o.fournisseurId })),
  ], [mesFiches, offres]);

  return (
    <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="trv-mag-bloc">
        <div className="trv-mag-bloc__t">Déposer un catalogue, un devis, une capture, un tableur</div>
        <div className="trv-mag-bloc__c">
          <div className="tr-grid tr-grid--2">
            <Field label="Son nom"><Input value={depot.nom} placeholder="Devis chouchous satin, six modèles" onChange={(e) => setDepot({ ...depot, nom: e.target.value })} /></Field>
            <Field label="Le fournisseur"><Select value={depot.fournisseurId} onChange={(e) => setDepot({ ...depot, fournisseurId: e.target.value })}>
              <option value="">À choisir (il se crée dans les Achats)</option>{mesFournisseurs.map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
            </Select></Field>
          </div>
          <Field label="Le fichier : PDF (six premières pages), image, tableur (.xlsx, .csv)">
            <input type="file" accept=".pdf,image/*,.xlsx,.csv,.txt" aria-label="Choisir le fichier" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
          </Field>
          <Field label="Ou le texte : un devis reçu sur WhatsApp, une page de site copiée"><Textarea value={depot.texte} rows={4} onChange={(e) => setDepot({ ...depot, texte: e.target.value })} /></Field>
          <Field label="Le lien de la page (gardé avec le texte collé)"><Input value={depot.url} placeholder="https://…" onChange={(e) => setDepot({ ...depot, url: e.target.value })} /></Field>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button variant="copper" disabled={lit_} onClick={deposerEtLire}>{peutLire ? 'Déposer et faire lire' : 'Déposer'}</Button>
            {mot && <span className="trv-cen-petit">{mot}</span>}
          </div>
          <span className="trv-cen-petit">Claude ne crée que des brouillons. Chaque champ dit où il l’a lu ; ce que le document ne dit pas reste vide, à compléter ici. Rien n’entre au stock ni dans les offres sans votre geste.</span>
        </div>
      </div>

      {mesDocs.length > 0 && (
        <Section titre="Les documents">
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
            {mesDocs.map((d) => {
              const n = brouillons.filter((b) => b.documentId === d.id && b.etat === 'a_relire').length;
              return (
                <button key={d.id} type="button" className={`trv-cen-scenario${d.id === doc?.id ? ' is-on' : ''}`} style={{ minWidth: 0 }} onClick={() => setDocId(d.id)}>
                  <small>{TYPE_DIT[d.type]} · {ETAT_DIT[d.etat]}{n ? ` · ${n} à relire` : ''}</small>
                  <span>{d.nom}</span>
                  <span style={{ fontSize: 11 }}>{fournisseurs.find((f) => f.id === d.fournisseurId)?.nom ?? 'sans fournisseur'} · {d.date}</span>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {doc && (
        <Section titre={`${doc.nom} · ce que Claude a lu`} droite={
          <span style={{ display: 'inline-flex', gap: 6 }}>
            {doc.chemin && <button type="button" className="trv-minibtn" onClick={() => void ouvreLaPiece(doc.chemin!)}>Ouvrir le fichier</button>}
            {doc.url && /^https:\/\//.test(doc.url) && <a className="trv-minibtn" href={doc.url} target="_blank" rel="noreferrer">Ouvrir le lien</a>}
          </span>
        }>
          {doc.dit && <div className={`trv-cen-alerte${doc.etat === 'erreur' ? ' trv-cen-alerte--erreur' : ''}`} style={doc.etat === 'lu' ? { background: '#EFF3EF', color: '#4A6B52' } : undefined}>{doc.dit}</div>}
          {!fournisseurDuDoc && <div className="trv-cen-alerte" style={{ marginTop: 6 }}>Ce document n’a pas de fournisseur : une offre ne peut pas naître sans lui. Redéposez-le en le choisissant.</div>}
          {liste.length === 0 ? <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun brouillon pour ce document.</span> : (
            <div className="trv-cen-defile" style={{ marginTop: 8 }}><table className="trv-cen-table" style={{ minWidth: 1100 }}>
              <thead><tr><th>Produit lu</th><th className="n">Prix du colis</th><th>Emballage</th><th className="n">Minimum</th><th className="n">Poids</th><th>Doublon</th><th>Votre geste</th></tr></thead>
              <tbody>{liste.map((b) => (
                <LigneDuBrouillon key={b.id} b={b} currency={currency} comparables={comparables} axes={axes} fiches={mesFiches}
                  fournisseurId={doc.fournisseurId} international={fournisseurDuDoc?.origine === 'internationale'} />
              ))}</tbody>
            </table></div>
          )}
        </Section>
      )}
    </div>
  );
}

function LigneDuBrouillon({ b, currency, comparables, axes, fiches, fournisseurId, international }: {
  b: BrouillonAchat; currency: string; comparables: FicheComparable[]; axes: string[];
  fiches: { id: string; nom: string; code: string; unite: string; famille: FamilleProduit }[]; fournisseurId?: string; international: boolean;
}) {
  const [famille, setFamille] = useState<FamilleProduit>('consommable');
  const [cible, setCible] = useState('');
  const doublons = useMemo(() => {
    const vus = new Set<string>();
    return doublonsProbables({ nom: b.nom.valeur ?? '', reference: b.reference.valeur ?? undefined, fournisseurId, attributs: Object.fromEntries(Object.entries(b.attributs).map(([k, v]) => [k, v.valeur ?? ''])) }, comparables, axes)
      .filter((d) => (vus.has(d.ficheId) ? false : (vus.add(d.ficheId), true)));
  }, [b, comparables, axes, fournisseurId]);
  const emb = emballageDuBrouillon(b);
  const conv = emb ? unitesParColis(emb, b.uniteStock?.valeur ?? emb.contient[emb.contient.length - 1]?.unite ?? emb.unite) : null;
  const manque = aCompleter(b, { poidsRequis: international });
  const ficheLiee = cible || doublons[0]?.ficheId || '';
  const fait = b.etat !== 'a_relire';
  const complete = (champ: Parameters<typeof completerLeBrouillon>[1], v: string) => {
    if (champ === 'devise') { completerLeBrouillon(b.id, champ, deviseLue(v)); return; }
    if (champ === 'emballage' || champ === 'uniteStock') { completerLeBrouillon(b.id, champ, v.trim() || null); return; }
    const n = lit(v); completerLeBrouillon(b.id, champ, Number.isFinite(n) && n > 0 ? n : null);
  };
  const champNombre = (c: ChampLu<number> | undefined, champ: 'prix' | 'quantiteParColis' | 'moq' | 'poids', etiquette: string) =>
    c?.valeur != null || fait ? <Lu c={c} rien="—" /> : <Input inputMode="decimal" aria-label={etiquette} placeholder={etiquette} style={{ width: 80 }} onBlur={(e) => complete(champ, e.target.value)} />;
  const approuver = (mode: 'lier' | 'creer') => {
    const r = approuverLeBrouillon(b.id, mode === 'lier' ? { mode: 'lier', ficheId: ficheLiee } : { mode: 'creer', famille }, { fournisseurId, date: todayISO(), poidsRequis: international });
    if (!r.ok) { refus(r.erreur); return; }
    toast(mode === 'lier' ? 'Une offre de plus sur la fiche existante.' : 'La fiche est créée, son offre avec elle.');
  };
  return (
    <tr>
      <td style={{ minWidth: 220 }}>
        <Lu c={b.nom} />
        <div className="trv-cen-puces" style={{ marginTop: 3 }}>
          {b.reference.valeur && <span className="trv-cen-puce">réf. {b.reference.valeur}</span>}
          {Object.entries(b.attributs).map(([k, v]) => <span key={k} className="trv-cen-puce">{k} : {v.valeur}</span>)}
          {b.categorie.valeur && <span className="trv-cen-puce">{b.categorie.valeur}</span>}
        </div>
      </td>
      <td className="n">
        {champNombre(b.prix, 'prix', 'Prix')}{' '}
        {b.devise.valeur ? deviseDite(b.devise.valeur) : fait ? '' : (
          <Select aria-label="Devise" defaultValue="" onChange={(e) => complete('devise', e.target.value)}><option value="">devise ?</option>{DEVISES_OFFRE.map((d) => <option key={d} value={d}>{deviseDite(d)}</option>)}</Select>
        )}
        {b.prix.valeur != null && b.devise.valeur === 'XOF' && conv?.ok ? <div className="trv-cen-petit">{fmtMoney(b.prix.valeur / conv.unites, currency)} l’unité</div> : null}
      </td>
      <td style={{ minWidth: 170 }}>
        {b.emballage.valeur == null && !fait ? <Input aria-label="Emballage" placeholder="lot, carton…" style={{ width: 90 }} onBlur={(e) => complete('emballage', e.target.value)} /> : <Lu c={b.emballage} />}
        {' · '}{champNombre(b.quantiteParColis, 'quantiteParColis', 'Combien par colis')}
        {b.uniteStock?.valeur == null && !fait ? <> <Input aria-label="Unité" placeholder="pièce, ml…" style={{ width: 80 }} onBlur={(e) => complete('uniteStock', e.target.value)} /></> : <span className="trv-cen-petit"> {b.uniteStock?.valeur}</span>}
        {conv && (conv.ok ? <div className="trv-cen-petit">{conv.chemin}</div> : <div className="trv-cen-manque">{conv.raison}</div>)}
      </td>
      <td className="n">{champNombre(b.moq, 'moq', 'Minimum')}</td>
      <td className="n">{champNombre(b.poids, 'poids', international ? 'Poids, exigé' : 'Poids')}{b.poids?.valeur != null ? ' kg' : ''}</td>
      <td style={{ minWidth: 200 }}>
        {doublons.length ? <span className="trv-mag-etat trv-mag-etat--famille" style={{ whiteSpace: 'normal' }}>{doublons[0].dit}</span> : <span className="trv-cen-petit">aucune fiche proche</span>}
      </td>
      <td style={{ minWidth: 260 }}>
        {fait ? <span className="trv-mag-etat trv-mag-etat--ok">{b.etat === 'lie' ? 'offre liée' : b.etat === 'cree' ? 'fiche créée' : 'écarté'}</span> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {manque.length > 0 && <span className="trv-cen-petit">Il manque {manque.join(', ')}.</span>}
            <div className="trv-cen-niveau">
              <Select aria-label="La fiche à lier" value={ficheLiee} onChange={(e) => setCible(e.target.value)} style={{ maxWidth: 170 }}>
                <option value="">Lier à une fiche…</option>{fiches.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.nom}</option>)}
              </Select>
              <Button size="sm" variant={doublons.length ? 'copper' : 'ghost'} disabled={!ficheLiee || manque.length > 0} onClick={() => approuver('lier')}>Lier l’offre</Button>
            </div>
            <div className="trv-cen-niveau">
              <Select aria-label="Famille de la fiche neuve" value={famille} onChange={(e) => setFamille(e.target.value as FamilleProduit)}>
                {(Object.keys(FAMILLES) as FamilleProduit[]).map((f) => <option key={f} value={f}>{FAMILLES[f].nom}</option>)}
              </Select>
              <Button size="sm" variant={doublons.length ? 'ghost' : 'copper'} disabled={manque.length > 0} onClick={() => approuver('creer')}>Créer la fiche</Button>
              <button type="button" className="trv-minibtn" onClick={() => ecarterLeBrouillon(b.id)}>Écarter</button>
            </div>
          </div>
        )}
      </td>
    </tr>
  );
}
