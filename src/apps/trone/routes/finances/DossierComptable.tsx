/* ══ LE DOSSIER COMPTABLE DU MOIS — 3 décembre 2026 ═══════════════════════
   Audit du Trône, point B14, validé par Yéman (« construis ») : un dossier
   mensuel au plan SYSCOHADA révisé, pour le cabinet. Un geste, à la Synthèse,
   réservé à la direction : il prépare un paquet (.zip) qui contient le
   journal, la balance, la synthèse (PDF), la table de correspondance et les
   justificatifs du mois, nommés par leur numéro de pièce.

   LA RÈGLE VIT AILLEURS (shared/dossier-comptable-pur.ts) ; ici on lit les
   magasins du Trône, on la lui passe, et on range le paquet.

   LE PAQUET SE FAIT DANS LE NAVIGATEUR, AVEC FFLATE : la bibliothèque de
   compression que jsPDF apporte déjà (le Trône s'en sert pour lire les
   classeurs, centrale-catalogue.ts). Aucune dépendance de plus.

   LES CAISSES À CODE SE TAISENT : tant qu'une caisse discrète qui a bougé
   dans le mois est fermée pour la séance, le dossier ne se prépare pas et
   l'écran ne dit aucun chiffre ; il dit seulement laquelle ouvrir. */
import { useMemo, useState } from 'react';
import { Button, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { momentDuSalon } from '../../../../shared/calendrier';
import { useSettings } from '../../../../shared/settings';
import { usePiecesDeLaMaison, useRdvsDeLaMaison } from '../../../../shared/essai';
import {
  estEnAttente, estUneCharge, expenseOccurrences, expenseTotal, useCoffre, useCredits, useDepensesComptees, useEntreesHorsActivite,
  useExpenseCategories, useExpenses, useToutesLesCaisses, useTransferts, type PieceJointe,
} from '../../../../shared/finance';
import { usePrets } from '../../../../shared/foyer';
import { useRemboursements } from '../../../../shared/avances';
import { fournisseurDeLaDepense, useFournisseurs } from '../../../../shared/fournisseurs';
import { useCommandesAchat } from '../../../../shared/stock';
import { summaryPdf } from '../../../../shared/pdf';
import { supabase } from '../../../../shared/supabase';
import { SEAU_FIL, adresseSignee } from '../../../../shared/fil';
import { plusJours } from '../../../../shared/occupation-pur';
import { bornesDuMois } from '../../../../shared/chiffres-du-mois-pur';
import {
  COMPTE, JOURNAUX, compteValide, csvDeLaBalance, csvDesCorrespondances, csvDesPieces, csvDuJournal, dateFr, dossierDuMois,
  repartisLesPieces, syntheseDuDossier, tableDeCorrespondance,
  type Correspondance, type DepenseLue, type RunLu,
} from '../../../../shared/dossier-comptable-pur';
import { donneesDesChiffres, useServicesById } from '../clients/_shared';
import { useApprenants, useSubscribers } from '../equipe/data';
import { computePay, parametersFor, parametresDeLaLigne, usePayrollParameters, usePayrollRuns } from '../equipe/payroll';
import { useEstDirection } from '../_vie';
import { soldeVisible, useCaisses } from './tiroirs';
import './dossier-comptable.css';

/** Un lien vers un justificatif resté hors du paquet : sept jours, le temps
    que le cabinet le télécharge. */
const JOURS_DU_LIEN = 7;

export function LeDossierDuMois({ month, monthName }: { month: string; monthName: string }) {
  const estDirection = useEstDirection();
  const { branch, currency } = useBranch();
  const aujourdhui = momentDuSalon().jour;
  const [settings, setSettings] = useSettings();
  const [invoices] = usePiecesDeLaMaison();
  const [appts] = useRdvsDeLaMaison();
  const byId = useServicesById();
  const [apprenants] = useApprenants();
  const [abonnes] = useSubscribers();
  const [toutesLesCaisses] = useToutesLesCaisses();
  const depensesComptees = useDepensesComptees();
  const [toutesLesDepenses] = useExpenses();
  const [transferts] = useTransferts();
  const [coffre] = useCoffre();
  const [avoirs] = useCredits();
  const [prets] = usePrets();
  const [horsActivite] = useEntreesHorsActivite();
  const [remboursements] = useRemboursements();
  const [fournisseurs] = useFournisseurs();
  const [commandes] = useCommandesAchat();
  const [runs] = usePayrollRuns();
  const [versions] = usePayrollParameters();
  const [categories] = useExpenseCategories();
  const tiroirs = useCaisses(month);
  const [ouvert, setOuvert] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const reglages = settings.dossierComptable;

  const dossier = useMemo(() => {
    const desFournisseurs = fournisseurs.filter((f) => f.branchId === branch.id);
    const photos = new Map<string, PieceJointe[]>();
    for (const c of commandes) if (c.depenseId && c.photos?.length) photos.set(c.depenseId, c.photos);
    const depenses: (DepenseLue & Parameters<typeof expenseTotal>[0])[] = depensesComptees
      .filter((e) => e.branchId === branch.id)
      .map((e) => {
        const f = fournisseurDeLaDepense(e, desFournisseurs);
        const p = photos.get(e.id);
        return { ...e, ...(f ? { fournisseur: f.nom } : {}), ...(p ? { photos: p } : {}) };
      });
    /* LES COTISATIONS « PRÊTES À ÊTRE RALLUMÉES » : la paie (computePay)
       recalcule chaque bulletin du mois CNSS et ITS allumés ; ce que le
       bulletin a vraiment retenu reste à côté, pour la règle « selon le cas ». */
    const paie: RunLu[] = runs.filter((r) => r.period === month).map((r) => {
      const p = parametersFor(r.period, versions);
      return {
        id: r.id, period: r.period, ...(r.branchId ? { branchId: r.branchId } : {}), status: r.status,
        lignes: (r.lines ?? []).map((l) => {
          let calcule = { cnssSalariale: 0, cnssPatronale: 0, its: 0 };
          try {
            const c = computePay(l.gains, l.deductions, { ...parametresDeLaLigne(l, p), cnssActive: true, itsActive: true });
            calcule = { cnssSalariale: c.cnssSalariale, cnssPatronale: c.cnssPatronale, its: c.its };
          } catch { /* une ligne abîmée ne compte pas */ }
          return { prestataire: !!l.prestataire, calcule, retenu: { cnssSalariale: l.result?.cnssSalariale ?? 0, its: l.result?.its ?? 0 } };
        }),
      };
    });
    /* CE QUE LE TRÔNE DIT DE CHAQUE TIROIR sur la période, pour le contrôle :
       les caisses vivantes dans la devise de la Maison. */
    const { du, au } = bornesDuMois(month, month === aujourdhui.slice(0, 7) ? aujourdhui : null);
    const bornes = { de: du, a: au };
    const tiroirsDuTrone = tiroirs.branchBoxes
      .filter((c) => (c.currency || 'XOF') === currency)
      .map((c) => ({ caisse: c.name, mouvement: tiroirs.boxMoves(c.name, bornes).moves.reduce((s, m) => s + m.delta, 0) }));
    /* Celles qui attendent un oui ne comptent pas encore : la synthèse les nomme. */
    const enAttente = toutesLesDepenses.filter((e) => e.branchId === branch.id && !e.stopped && estEnAttente(e) && e.date.slice(0, 7) === month);
    return dossierDuMois({
      branchId: branch.id, mois: month, aujourdhui, deviseDeLaMaison: currency,
      chiffres: donneesDesChiffres({ invoices, appts, byId, apprenants, abonnes, branchId: branch.id }),
      caisses: toutesLesCaisses,
      depenses,
      depensesEnAttente: { nombre: enAttente.length, xof: enAttente.reduce((s, e) => s + expenseTotal(e), 0) },
      reglesDesDepenses: { occurrences: expenseOccurrences, total: expenseTotal, estUneCharge },
      transferts, coffre, avoirs, prets, horsActivite, remboursements, paie,
      categories, reglages,
      tiroirs: tiroirsDuTrone,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branch.id, currency, month, aujourdhui, invoices, appts, byId, apprenants, abonnes, toutesLesCaisses, depensesComptees, toutesLesDepenses,
    transferts, coffre, avoirs, prets, horsActivite, remboursements, fournisseurs, commandes, runs, versions, categories, reglages, tiroirs.boxMoves]);

  const table = useMemo(() => tableDeCorrespondance({
    categories, vues: depensesComptees.filter((e) => e.branchId === branch.id && e.date.slice(0, 7) === month),
    caisses: dossier.comptesDesCaisses, reglages,
  }), [categories, depensesComptees, branch.id, month, dossier.comptesDesCaisses, reglages]);

  /* LA DIRECTION SEULE : le dossier dit tout l'argent de la Maison. */
  if (!estDirection) return null;

  /* Les caisses à code qui ont bougé ce mois, encore fermées pour la séance. */
  const bougees = new Set(dossier.ecritures.flatMap((e) => e.lignes.map((l) => l.caisse).filter(Boolean)));
  const fermees = tiroirs.branchBoxes.filter((c) => c.codeHash && !soldeVisible(c, tiroirs.ouvertes) && bougees.has(c.name));

  const f = (x: number) => fmtMoney(x, currency);
  const tenus = dossier.controles.filter((c) => c.ok).length;
  const cot = dossier.cotisations;

  const poseLeCompte = (c: Correspondance, saisi: string) => {
    const v = saisi.trim();
    if (v === c.compte) return;
    if (v !== '' && !compteValide(v)) { toast('Un numéro de compte : de deux à huit chiffres, de la classe 1 à 8.'); return; }
    setSettings((x) => {
      const comptes = { ...(x.dossierComptable?.comptes ?? {}) };
      if (v === '' || v === c.parDefaut) delete comptes[c.cle]; else comptes[c.cle] = v;
      return { ...x, dossierComptable: { ...x.dossierComptable, comptes } };
    });
  };
  const basculeLesCotisations = () => setSettings((x) => ({
    ...x, dossierComptable: { ...x.dossierComptable, cotisations: !(x.dossierComptable?.cotisations === true) },
  }));

  const prepare = async () => {
    if (enCours || fermees.length) return;
    setEnCours(true);
    try {
      const { zipSync, strToU8 } = await import('fflate');
      const racine = `dossier-comptable-${month}`;
      const fichiers: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
      fichiers[`${racine}/journal-${month}.csv`] = strToU8(csvDuJournal(dossier));
      fichiers[`${racine}/balance-${month}.csv`] = strToU8(csvDeLaBalance(dossier));
      fichiers[`${racine}/correspondances-${month}.csv`] = strToU8(csvDesCorrespondances(table));

      /* LES JUSTIFICATIFS : dans le paquet tant que le plafond tient, en lien
         au-delà, ou quand le fichier ne se télécharge pas. */
      const { inclure, lier } = repartisLesPieces(dossier.pieces);
      const jusquAu = plusJours(aujourdhui, JOURS_DU_LIEN);
      const liste: Parameters<typeof csvDesPieces>[0][number][] = [];
      const enLien = async (p: (typeof dossier.pieces)[number]) => {
        const r = supabase ? await supabase.storage.from(SEAU_FIL).createSignedUrl(p.fichier.chemin, JOURS_DU_LIEN * 86400) : null;
        liste.push({ ...p, dansLePaquet: false, ...(r?.data?.signedUrl ? { lien: r.data.signedUrl, jusquAu } : {}) });
      };
      for (const p of inclure) {
        try {
          const url = await adresseSignee(p.fichier.chemin);
          const rep = url ? await fetch(url) : null;
          if (!rep || !rep.ok) { await enLien(p); continue; }
          fichiers[`${racine}/pieces/${p.nom}`] = [new Uint8Array(await rep.arrayBuffer()), { level: 0 }];
          liste.push({ ...p, dansLePaquet: true });
        } catch { await enLien(p); }
      }
      for (const p of lier) await enLien(p);
      fichiers[`${racine}/pieces-${month}.csv`] = strToU8(csvDesPieces(liste));

      /* LA SYNTHÈSE, en PDF de la Maison (son pied, sa devise). */
      const inclus = liste.filter((x) => x.dansLePaquet).length;
      let pdf: Uint8Array | null = null;
      await summaryPdf({
        eyebrow: monthName,
        title: 'Le dossier comptable',
        houseName: branch.name,
        meta: [`${branch.name} · ${monthName}`, `Préparé le ${dateFr(aujourdhui)}, au jour du salon`, 'Plan SYSCOHADA révisé · francs CFA (XOF)'],
        sections: syntheseDuDossier(dossier, { fmt: (x) => fmtMoney(x, 'XOF'), moisDit: monthName, pieces: { inclus, lies: liste.length - inclus } }),
        filename: `synthese-${month}.pdf`,
        recoit: (octets) => { pdf = octets; },
      });
      if (pdf) fichiers[`${racine}/synthese-${month}.pdf`] = pdf;

      const zip = zipSync(fichiers, { level: 6 });
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }));
      lien.download = `${racine}.zip`;
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 4000);
      toast(`Le dossier de ${monthName} est prêt : ${dossier.ecritures.length} écritures, ${inclus} pièce${inclus > 1 ? 's' : ''}.`);
    } catch {
      toast('Le dossier n’a pas pu se préparer. Réessayez dans un instant.');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="trf-panel tdc" style={{ marginTop: 18 }} data-dossier="synthese">
      <div className="tdc-tete">
        <div className="trf-panel__title" style={{ marginBottom: 0 }}>Le dossier comptable · {monthName}</div>
        <span className="tdc-sous">au plan SYSCOHADA révisé, pour le cabinet : journal, balance, synthèse et pièces</span>
      </div>

      {fermees.length > 0 ? (
        <div className="tdc-garde">
          {fermees.length > 1 ? 'Les caisses à code ' : 'La caisse à code '}
          {fermees.map((c) => `« ${c.name} »`).join(', ')}
          {fermees.length > 1 ? ' ont bougé ce mois et sont fermées.' : ' a bougé ce mois et est fermée.'}
          {' '}Ouvrez-la dans Caisses : le dossier se prépare ensuite, et rien ne s’affiche ici avant.
        </div>
      ) : (
        <>
          <div className="tdc-tuiles">
            <div className="tdc-tuile">
              <span className="tdc-tuile__l">Le journal</span>
              <span className="tdc-tuile__v">{dossier.ecritures.length}<small>écritures</small></span>
              <span className="tdc-tuile__d">{dossier.totalDebit === dossier.totalCredit ? `équilibré, ${f(dossier.totalDebit)} au débit et au crédit` : 'déséquilibré : voir les contrôles'}</span>
            </div>
            <div className={`tdc-tuile${dossier.attenteXof ? ' tdc-tuile--creux' : ''}`}>
              <span className="tdc-tuile__l">En attente (471)</span>
              <span className="tdc-tuile__v">{f(dossier.attenteXof)}</span>
              <span className="tdc-tuile__d">{dossier.attente.length ? `${dossier.attente.length} raison${dossier.attente.length > 1 ? 's' : ''} : ce que le Trône ne sait pas classer` : 'chaque ligne a trouvé son compte'}</span>
            </div>
            <div className={`tdc-tuile${tenus < dossier.controles.length ? ' tdc-tuile--creux' : ''}`}>
              <span className="tdc-tuile__l">Les contrôles</span>
              <span className="tdc-tuile__v">{tenus}<small>sur {dossier.controles.length}</small></span>
              <span className="tdc-tuile__d">{tenus === dossier.controles.length ? 'tous tenus' : 'à regarder ci-dessous'}</span>
            </div>
          </div>

          <ul className="tdc-controles">
            {dossier.controles.map((c) => (
              <li key={c.cle} className={c.ok ? '' : 'is-ecart'}>
                <span className="tdc-controles__t">{c.titre}</span>
                <span className="tdc-controles__d">{c.ok ? 'tenu' : (c.detail?.slice(0, 3).join(' ; ') || c.dit)}</span>
              </li>
            ))}
          </ul>

          {dossier.depensesEnAttente.nombre > 0 && (
            <div className="tdc-sous tdc-note">
              {dossier.depensesEnAttente.nombre} dépense{dossier.depensesEnAttente.nombre > 1 ? 's attendent' : ' attend'} encore un oui
              ({f(dossier.depensesEnAttente.xof)}) : hors du dossier tant qu’elle{dossier.depensesEnAttente.nombre > 1 ? 's ne sont pas validées' : ' n’est pas validée'}.
            </div>
          )}

          {dossier.attente.length > 0 && (
            <div className="tdc-attente">
              {dossier.attente.slice(0, 6).map((a) => (
                <div key={`${a.motif}|${a.detail ?? ''}`} className="tdc-attente__l">
                  <span>{a.detail ? `${a.detail} · ` : ''}{a.lignes} ligne{a.lignes > 1 ? 's' : ''}</span>
                  <span className="tdc-num">{f(a.debit + a.credit)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="tdc-cotisations">
            <button type="button" className={`tdc-bascule${cot.allumees ? ' is-on' : ''}`} onClick={basculeLesCotisations} aria-pressed={cot.allumees}>
              <span className="tdc-bascule__rail" aria-hidden="true"><span className="tdc-bascule__bille" /></span>
              Inscrire les cotisations sociales et l’impôt sur salaire
            </button>
            <span className="tdc-sous">
              {cot.runs === 0
                ? `Aucune paie n’est enregistrée au Trône pour ${monthName} : rien ${cot.allumees ? 'n’est inscrit' : 'ne serait inscrit'}.`
                : `${cot.allumees ? 'Inscrit' : 'Serait inscrit'} : ${f(cot.total)} (CNSS ${f(cot.cnssSalariale + cot.cnssPatronale)}, ITS ${f(cot.its)}), en charge et en dette (${COMPTE.cnss}, ${COMPTE.impotsRetenus}).`}
            </span>
          </div>

          <div className="tdc-actes">
            <Button onClick={() => void prepare()} disabled={enCours || dossier.ecritures.length === 0}>
              {enCours ? 'Préparation du dossier…' : 'Préparer le dossier'}
            </Button>
            <button type="button" className="trf-iconbtn" onClick={() => setOuvert((v) => !v)}>
              {ouvert ? 'Masquer les correspondances' : 'Les correspondances'}
            </button>
          </div>
          <div className="tdc-sous tdc-note">
            Un paquet .zip : le journal et la balance (CSV, point-virgule, UTF-8), la synthèse (PDF), la table des correspondances et
            les justificatifs nommés par leur pièce. Journaux : {Object.entries(JOURNAUX).map(([k, v]) => `${k} ${v.toLowerCase()}`).join(', ')}.
          </div>

          {ouvert && <LesCorrespondances table={table} onPose={poseLeCompte} />}
        </>
      )}
    </div>
  );
}

/** LA TABLE DE CORRESPONDANCE, CORRIGEABLE : un numéro par ligne ; vide ou
    égal au défaut, la correction s'efface. */
function LesCorrespondances({ table, onPose }: { table: readonly Correspondance[]; onPose: (c: Correspondance, v: string) => void }) {
  const natures = [...new Set(table.map((c) => c.nature))];
  return (
    <div className="tdc-table">
      {natures.map((n) => (
        <div key={n} className="tdc-table__groupe">
          <div className="tdc-table__titre">{n === 'Catégorie' ? 'Les catégories de dépenses' : n === 'Caisse' ? 'Les caisses' : n === 'Hors activité' ? 'Les mouvements hors activité' : n === 'Vente' ? 'Les ventes' : 'Les prêts de la Maison'}</div>
          {table.filter((c) => c.nature === n).map((c) => (
            <label key={c.cle} className="tdc-table__l">
              <span className="tdc-table__dit">{c.dit}</span>
              <input
                key={c.compte}
                className="mnd-input tdc-table__compte"
                defaultValue={c.compte}
                inputMode="numeric"
                aria-label={`Compte pour ${c.dit}`}
                onBlur={(e) => onPose(c, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              />
              <span className="tdc-table__intitule">
                {c.intitule}
                {c.compte !== c.parDefaut && <em> · choisi par la direction, défaut {c.parDefaut}</em>}
              </span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
