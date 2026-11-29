/* ══ LA CENTRALE D'ACHAT — LES ÉQUIPEMENTS — 29 novembre 2026 ═════════════
   Le cahier : « le matériel professionnel suit son entretien, sa garantie et
   son investissement ». Un équipement reçu (une fiche de la famille
   Équipement, sur un bon reçu) s'inscrit d'un geste, à son coût de revient ;
   un matériel d'avant s'inscrit à la main. La garantie, le prochain entretien
   et l'amortissement se CALCULENT (`finDeGarantie`, `prochainEntretien`,
   `amortissement`, centrale-d-achat-pur) ; rien de tout cela ne se saisit. */
import { useMemo, useState } from 'react';
import { Button, Field, Input, demandeUnTexte, refus, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { useProduitsStock, useLignesAchat, useCommandesAchat } from '../../../../shared/stock';
import { amortissement, finDeGarantie, prochainEntretien, sousGarantie } from '../../../../shared/centrale-d-achat-pur';
import { useEquipements, poserEquipement, majEquipement, noterEntretien } from '../../../../shared/centrale';
import { todayISO } from '../clients/_shared';
import { CaseNombre, CaseTexte, lit, Section } from './centrale-ui';

const AMORTI_PAR_DEFAUT = 36;
const nombreDe = (v: unknown): number | undefined => { const n = typeof v === 'number' ? v : lit(String(v ?? '')); return Number.isFinite(n) && n > 0 ? n : undefined; };

export function LesEquipements() {
  const { branch, currency } = useBranch();
  const [equipements] = useEquipements();
  const [produits] = useProduitsStock();
  const [lignes] = useLignesAchat();
  const [commandes] = useCommandesAchat();
  const jour = todayISO();
  const miens = useMemo(() => equipements.filter((e) => e.branchId === branch.id && e.actif).sort((a, b) => b.dateAchat.localeCompare(a.dateAchat)), [equipements, branch.id]);
  const [form, setForm] = useState({ nom: '', date: jour, cout: '', garantie: '', entretien: '', amorti: String(AMORTI_PAR_DEFAUT), serie: '' });

  /* À INSCRIRE : chaque unité reçue d'une fiche Équipement, moins celles déjà
     inscrites depuis le même bon. */
  const aInscrire = useMemo(() => {
    const sortie: { cle: string; ligneId: string; commandeId: string; numero: string; date: string; produitId: string; nom: string; reste: number; cout: number; garantie?: number; entretien?: number }[] = [];
    for (const l of lignes) {
      if (l.branchId !== branch.id || !(l.quantiteRecue > 0)) continue;
      const p = produits.find((x) => x.id === l.produitId);
      if (!p || p.famille !== 'equipement') continue;
      const c = commandes.find((x) => x.id === l.commandeId);
      const deja = equipements.filter((e) => e.commandeId === l.commandeId && e.produitId === l.produitId).length;
      const reste = Math.floor(l.quantiteRecue) - deja;
      if (reste <= 0) continue;
      sortie.push({
        cle: l.id, ligneId: l.id, commandeId: l.commandeId, numero: c?.numero ?? '?', date: c?.dateCommande ?? jour, produitId: p.id, nom: p.nom, reste,
        cout: l.coutRevientUnitaireXof ?? l.prixAchatUnitaireXof, garantie: nombreDe(p.attributs?.garantie), entretien: nombreDe(p.attributs?.entretien),
      });
    }
    return sortie;
  }, [lignes, produits, commandes, equipements, branch.id, jour]);

  const inscrire = (x: (typeof aInscrire)[number]) => {
    const r = poserEquipement(branch.id, { produitId: x.produitId, nom: x.nom, dateAchat: x.date, coutXof: x.cout, garantieMois: x.garantie, entretienMois: x.entretien, amortissementMois: AMORTI_PAR_DEFAUT, commandeId: x.commandeId });
    if (!r.ok) { refus(r.erreur); return; }
    toast(`${x.nom} inscrit, à ${fmtMoney(x.cout, currency)}.`);
  };
  const ajouter = () => {
    const cout = lit(form.cout);
    const r = poserEquipement(branch.id, {
      nom: form.nom, dateAchat: form.date || jour, coutXof: Number.isFinite(cout) ? cout : 0, serie: form.serie.trim() || undefined,
      garantieMois: nombreDe(form.garantie), entretienMois: nombreDe(form.entretien), amortissementMois: nombreDe(form.amorti),
    });
    if (!r.ok) { refus(r.erreur); return; }
    setForm({ nom: '', date: jour, cout: '', garantie: '', entretien: '', amorti: String(AMORTI_PAR_DEFAUT), serie: '' });
    toast('Équipement inscrit.');
  };
  const entretien = async (id: string) => {
    const note = await demandeUnTexte({ quoi: 'Les équipements', titre: 'Noter un entretien ?', etiquette: 'Ce qui a été fait', gabarit: 'Nettoyage, joint changé…', accepter: 'Noter l’entretien' });
    if (note) noterEntretien(id, { date: jour, note });
  };
  /* Ce qui pèse chaque mois au résultat : les équipements encore dans leur durée. */
  const parMois = miens.reduce((t, e) => {
    const a = amortissement(e.coutXof, e.dateAchat, e.amortissementMois ?? 0, jour);
    return t + (e.amortissementMois && a.moisEcoules < e.amortissementMois ? a.parMoisXof : 0);
  }, 0);

  return (
    <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {aInscrire.length > 0 && (
        <Section titre="Reçus, à inscrire">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {aInscrire.map((x) => (
              <div key={x.cle} className="trv-cen-ligne" style={{ alignItems: 'center' }}>
                <span>{x.nom} · {x.numero}{x.reste > 1 ? ` · ${x.reste} à inscrire` : ''} · {fmtMoney(x.cout, currency)} arrivé</span>
                <button type="button" className="trv-minibtn" onClick={() => inscrire(x)}>Inscrire</button>
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section titre={`Les équipements de la Maison · ${miens.length}`} droite={miens.length ? <span className="trv-cen-petit">{fmtMoney(parMois, currency)} d’amortissement par mois</span> : undefined}>
        {miens.length === 0 ? <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun équipement inscrit. Un achat en investissement, une fois reçu, se propose ici ; un matériel d’avant s’ajoute à la main.</span> : (
          <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 900 }}>
            <thead><tr><th>Équipement</th><th>N° de série</th><th className="n">Coût</th><th>Garantie</th><th>Prochain entretien</th><th className="n">Amortissement</th><th /></tr></thead>
            <tbody>{miens.map((e) => {
              const fin = finDeGarantie(e.dateAchat, e.garantieMois);
              const garanti = sousGarantie(e.dateAchat, e.garantieMois, jour);
              const prochain = prochainEntretien(e.dateAchat, e.entretienMois, e.entretiens, jour);
              const a = amortissement(e.coutXof, e.dateAchat, e.amortissementMois ?? 0, jour);
              return (
                <tr key={e.id}>
                  <td><b style={{ fontWeight: 400 }}>{e.nom}</b><br /><span className="trv-cen-petit">acheté le {e.dateAchat}{e.entretiens.length ? ` · ${e.entretiens.length} entretien${e.entretiens.length > 1 ? 's' : ''}, le dernier le ${e.entretiens[e.entretiens.length - 1].date}` : ''}</span></td>
                  <td><CaseTexte valeur={e.serie ?? ''} largeur={130} ariaLabel={`Numéro de série de ${e.nom}`} onValide={(v) => majEquipement(e.id, { serie: v || undefined })} /></td>
                  <td className="n">{fmtMoney(e.coutXof, currency)}</td>
                  <td>{fin ? <span className={`trv-mag-etat ${garanti ? 'trv-mag-etat--ok' : 'trv-mag-etat--sous_seuil'}`}>{garanti ? `jusqu’au ${fin}` : `finie le ${fin}`}</span>
                    : <span className="trv-cen-niveau"><CaseNombre valeur={undefined} vide largeur={50} ariaLabel={`Garantie de ${e.nom} en mois`} onValide={(v) => majEquipement(e.id, { garantieMois: v })} /> mois</span>}</td>
                  <td>{prochain ? <span className={`trv-mag-etat ${prochain.enRetard ? 'trv-mag-etat--rupture' : 'trv-mag-etat--famille'}`}>{prochain.enRetard ? `en retard, prévu le ${prochain.date}` : `le ${prochain.date}`}</span>
                    : <span className="trv-cen-niveau">tous les <CaseNombre valeur={undefined} vide largeur={50} ariaLabel={`Entretien de ${e.nom}, tous les combien de mois`} onValide={(v) => majEquipement(e.id, { entretienMois: v })} /> mois</span>}</td>
                  <td className="n">{e.amortissementMois ? <>{fmtMoney(a.parMoisXof, currency)} / mois<br /><span className="trv-cen-petit">vaut encore {fmtMoney(a.restantXof, currency)} ({a.moisEcoules}/{e.amortissementMois} mois)</span></> : <span className="trv-cen-petit">non amorti</span>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="trv-minibtn" onClick={() => void entretien(e.id)}>Noter un entretien</button>
                    <button type="button" className="trv-minibtn" onClick={() => majEquipement(e.id, { actif: false })}>Retirer</button>
                  </td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </Section>
      <div className="trv-mag-bloc">
        <div className="trv-mag-bloc__t">Inscrire un équipement d’avant</div>
        <div className="trv-mag-bloc__c">
          <div className="tr-grid tr-grid--2">
            <Field label="Son nom"><Input value={form.nom} placeholder="Casque vapeur, fauteuil de lavage…" onChange={(e) => setForm({ ...form, nom: e.target.value })} /></Field>
            <Field label="N° de série"><Input value={form.serie} onChange={(e) => setForm({ ...form, serie: e.target.value })} /></Field>
          </div>
          <div className="tr-grid tr-grid--2">
            <Field label="Acheté le"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label="Ce qu’il a coûté (F)"><Input inputMode="decimal" value={form.cout} onChange={(e) => setForm({ ...form, cout: e.target.value })} /></Field>
          </div>
          <div className="tr-grid tr-grid--2">
            <Field label="Garantie (mois)"><Input inputMode="numeric" value={form.garantie} onChange={(e) => setForm({ ...form, garantie: e.target.value })} /></Field>
            <Field label="Entretien tous les (mois)"><Input inputMode="numeric" value={form.entretien} onChange={(e) => setForm({ ...form, entretien: e.target.value })} /></Field>
          </div>
          <Field label="Amorti sur (mois)"><Input inputMode="numeric" value={form.amorti} onChange={(e) => setForm({ ...form, amorti: e.target.value })} /></Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Button onClick={ajouter}>Inscrire</Button></div>
        </div>
      </div>
    </div>
  );
}
