import { usePiecesDeLaMaison } from '../../../../shared/essai';
import { asset } from '../../../../shared/asset';
import { useEffect, useMemo, useState } from 'react';
import { normName, sameName } from '../../../../shared/text';
import { Button, Card, Field, Input, Modal, Select, toast, alerte, demande } from '../../../../ds/components';
import { pushNotifyDirection } from '../../../../shared/push';
import { useTips } from '../../../../shared/tips';
import { useSettings } from '../../../../shared/settings';
import { bulletinsStore, type BulletinPublie } from '../../../../shared/rh';
import { usePrimes, useRetenues, variablesDuMois } from './variables-du-mois';
import { todayISO } from '../clients/_shared';
import { retenuePrevueDuCompteCourant, retenueApplicable, appliqueLaRetenue } from '../../../../shared/compte-courant';
import { staffStore } from './data';
import { downloadCsv } from '../finances/_shared';
import { summaryPdf, bulletinEnPiece, type PayslipData, type PayslipRow } from '../../../../shared/pdf';
import { maisonNom, signeLeMessage } from '../../../../shared/identite';
import { useAuth, useStaff as useMaTete } from '../../../../shared/auth';
import { useMessagesWa, fenetreDe, numeroWa, MODELE_BULLETIN } from '../../../../shared/conversations';
import { envoieSurWhatsApp, moisDit } from '../../../../shared/whatsapp';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { uid } from '../../../../shared/store';
import { expensesStore, expenseCategoriesStore, useDepensesComptees, useInvoices } from '../../../../shared/finance';
import { useStaff, type StaffMember } from './data';
import { FacturesDuRun, FactureDeLaDirection } from './FacturePrestataire';
import { useFacturesPrestataires, prestatairesSansFactureAcceptee, factureDe, totalAccepte, estPrestataire, forfaitDe } from './facture';
import { usePrets, etatsDesEmprunteurs, retenuePrevueDuMois, type Pret } from '../../../../shared/foyer';
import { salaireDeBaseDuMois } from '../../../../shared/personnel-pur';
import { useAugmentations, augmentationsDe } from './augmentations';
import { useBranchAppointments, useServicesById, apptNetXof, commissionDetaillee } from '../clients/_shared';
import { Pill, Tabs } from './ui';
import {
  payrollRunsStore, payrollParametersStore, usePayrollRuns, useAdvances, usePayrollParameters, useAttendance, useCommRates,
  parametersFor, asArray, healPayrollStores, computePay, recomputeLine, runTotals, ouvreLeBulletin, bulletinNumber,
  useBaremePoints, useExceptionsHoraires, horaireEffectif, primeDePointsDuMois, type BulletinLink,
  cnssEstActive, tauxCnssSalarial, itsEstActif, chargeSalaireId, chargeSalaire, SALAIRES_CATEGORIE,
  RUN_STATUS_LABEL, PAYROLL_PARAMETERS_SEED, ligneDePrestataire, parametresDeLaLigne,
  ligneEstPayee, resteAVerserXof, dejaVerseXof, avancementDuRun, runEntierementVerse, plafondDeLaRetenue,
  type PayrollRun, type PayrollLine, type RunStatus, type PayGains, type PayDeductions,
  type PayrollParameters, type ItsBracket,
} from './payroll';
import { ChampDeMois } from '../../../../ds/dates';
import PaieDu5 from './PaieDu5';
import EssaiMtn from './EssaiMtn';
import { numeroDit } from '../../../../shared/paie-du-5-pur';
import { dansLeFichierEnAttente, deposeDansMonEspace } from './paie-du-5';

/* Paie — runs mensuels. Le calcul vient du moteur vérifié (payroll.ts) ; ici on
   assemble les lignes depuis les dossiers + avances, on gère le cycle de vie, et
   on ouvre le bulletin officiel (bulletin.html) pré-rempli. Direction seulement. */

const nowStamp = () => new Date().toISOString();
const currentPeriod = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const frPeriod = (p: string) => {
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const m = p.match(/^(\d{4})-(\d{2})$/);
  return m ? `${MOIS[Number(m[2]) - 1]} ${m[1]}` : p;
};
const digits = (s: string) => parseInt(s.replace(/[^0-9]/g, ''), 10) || 0;

const runTone = (s: RunStatus): 'ok' | 'warn' | 'muted' | 'copper' =>
  s === 'cloture' ? 'ok' : s === 'paye' ? 'copper' : s === 'valide' ? 'warn' : 'muted';

/* ═══════════════ Tableau de bord RH ═══════════════ */
export function RhDashboard() {
  const { branch, currency } = useBranch();
  const [staff] = useStaff();
  const [attendance] = useAttendance();
  const [runs] = usePayrollRuns();
  const team = staff.filter((m) => m.branchId === branch.id);
  const today = new Date().toISOString().slice(0, 10);
  const absents = team.filter((m) => {
    const s = attendance.find((a) => a.employeeId === m.id && a.date === today)?.status;
    return s === 'absent' || s === 'absent_justifie' || s === 'maladie';
  }).length;
  const lastRun = runs
    .filter((r) => !r.branchId || r.branchId === branch.id)
    .sort((a, b) => b.period.localeCompare(a.period) || b.createdAt.localeCompare(a.createdAt))[0];
  const masse = lastRun ? runTotals(lastRun).brut : 0;

  return (
    <div className="tr-grid tr-grid--3" style={{ marginBottom: 18 }}>
      <Card filet="indigo" style={{ padding: 16 }}><div className="mnd-stat__label">Effectif</div><div className="mnd-stat__value" style={{ fontSize: 28 }}>{team.length}</div></Card>
      <Card filet="copper" style={{ padding: 16 }}><div className="mnd-stat__label">Absents aujourd’hui</div><div className="mnd-stat__value" style={{ fontSize: 28 }}>{absents}</div></Card>
      <Card filet="indigo" style={{ padding: 16 }}><div className="mnd-stat__label">Masse salariale · {lastRun ? frPeriod(lastRun.period) : 'dernier run'}</div><div className="mnd-stat__value" style={{ fontSize: 24 }}>{fmtMoney(masse, currency)}</div></Card>
    </div>
  );
}

/* ═══════════════ Runs ═══════════════ */
export function PaieRuns() {
  const { branch, currency } = useBranch();
  const [runs] = usePayrollRuns();
  const [staff] = useStaff();
  const [advances] = useAdvances();
  const [params] = usePayrollParameters();
  const appts = useBranchAppointments();
  const byId = useServicesById();
  const [invoices] = usePiecesDeLaMaison();
  const [rates] = useCommRates();
  const [factures] = useFacturesPrestataires();
  /* LES VARIABLES DU MOIS — 14 octobre 2026 : primes inscrites, prime de
     points, pourboires et retenues arrivent seuls dans le run. */
  const [primes] = usePrimes();
  const [retenues] = useRetenues();
  const [tips] = useTips();
  const [pointages] = useAttendance();
  const [bareme] = useBaremePoints();
  const [reglages] = useSettings();
  const [exceptions] = useExceptionsHoraires();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  /* Auto-réparation durable : tout magasin de paie dont la valeur persistée n'est
     pas un tableau (forme héritée d'une version antérieure du module, ou ligne
     `documents` des barèmes revenue en objet seul) est réécrit à la bonne forme
     — sinon chaque session recharge la forme cassée et le run échoue. */
  useEffect(() => { healPayrollStores(); }, []);

  const branchRuns = runs
    .filter((r) => !r.branchId || r.branchId === branch.id)
    .slice()
    .sort((a, b) => b.period.localeCompare(a.period) || b.createdAt.localeCompare(a.createdAt));
  const open = runs.find((r) => r.id === openId) ?? null;

  /* Maîtres présents dans les rituels honorés de la période du run ouvert mais
     SANS dossier correspondant dans l'équipe : leurs rituels n'alimentent aucune
     commission. C'est le symptôme d'un renommage (ou d'une orthographe divergente
     que la normalisation ne rattrape pas) — on l'AFFICHE au lieu de laisser la
     commission tomber à zéro en silence. */
  const orphanMasters = useMemo(() => {
    if (!open) return [];
    const names = asArray(staff).filter((m) => m && m.branchId === branch.id).map((m) => m.name);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const a of asArray(appts)) {
      if (!a || a.status !== 'honoré' || (a.date ?? '').slice(0, 7) !== open.period) continue;
      const m = (a.master ?? '').trim();
      if (!m || names.some((n) => sameName(n, m))) continue;
      const k = normName(m);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(m);
    }
    return out;
  }, [open, staff, appts, branch.id]);

  /* CE QUE CHAQUE PRÊT DEMANDE DE RETENIR — pour le mois DU RUN, pas pour
     aujourd’hui (18 septembre 2026) : un prêt qui commence en octobre n’a
     rien à faire sur le bulletin de septembre. On ne retient jamais plus que
     le reste dû. Un emprunteur se reconnaît par sa fiche, sinon par son nom,
     les prêts d’avant ne portant pas toujours de `personneId`. Le calcul vit
     dans `retenuePrevueDuMois` (shared/foyer), éprouvé par verifie-foyer. */
  const [lesPrets] = usePrets();
  const [augmentations] = useAugmentations();

  /* L'horaire du jour, comme « Mon mois » le lit : les heures des
     Paramètres, l'exception du jour par-dessus. */
  const semaine = useMemo(() => {
    const m: Record<string, { open: string; close: string; closed: boolean }> = {};
    for (const d of asArray<{ key: string; open: string; close: string; closed: boolean }>(reglages.hours)) m[d.key] = { open: d.open, close: d.close, closed: d.closed };
    return m;
  }, [reglages.hours]);
  const jourDe = (d: string) => ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'][new Date(`${d}T00:00:00`).getDay()];

  const createRun = (period: string, atelier: string) => {
   try {
    const p = parametersFor(period, params);
    /* Une ancienne partie avant le mois du run n'y a pas de ligne (14 octobre 2026). */
    const team = asArray(staff).filter((m) => m && m.branchId === branch.id && (!m.archiveeLe || m.archiveeLe >= `${period}-01`));
    const lines: PayrollLine[] = team.map((s) => {
      const avance = asArray(advances)
        .filter((a) => a && a.employeeId === s.id && a.period === period)
        .reduce((x, a) => x + (a.amountXof ?? 0), 0);
      /* COMMISSION DÉTAILLÉE — la MÊME porte que le tableau Personnel
         (`commissionDetaillee`, clients/_shared) : le net de chaque rituel réparti
         par prestation, les mains partagées, le taux par palier, la commission
         produits. Décision de la Maison (24 août) : le moteur DÉTAILLÉ fait foi,
         plus le forfait `commissionPct`. Un maître non commissionné (`commissionne`
         faux) touche 0 par ce moteur ; à défaut de commission calculée, on retombe
         sur les montants saisis à la main (`commPrestaXof`/`commProduitXof`). */
      const cd = commissionDetaillee(s, period, {
        appts: asArray(appts), invoices: asArray(invoices), byId, team, branchId: branch.id, rates,
      });
      const commission = (cd.presta + cd.produit) || ((s.commPrestaXof ?? 0) + (s.commProduitXof ?? 0));
      /* CE QUI A ÉTÉ INSCRIT DANS LE MOIS, avec sa provenance. Les heures
         supplémentaires n'ont pas de taux réglé : elles restent à la main. */
      const points = primeDePointsDuMois({
        pointages: asArray(pointages), staffId: s.id, period, bareme,
        horaireDe: (d) => horaireEffectif(d, s.id, semaine, asArray(exceptions), jourDe),
      });
      const v = variablesDuMois({ staffId: s.id, period, primes, retenues, tips: asArray(tips), primeDePointsXof: points.primeXof });
      /* LE SALAIRE DU MOIS, PAS CELUI D'AUJOURD'HUI — 9 décembre 2026 : une
         augmentation inscrite pour plus tard ne touche pas ce bulletin, ni
         sa base ni la part du prêt qui s'en déduit. */
      const baseDuMois = salaireDeBaseDuMois(s.salaireXof ?? 0, augmentationsDe(augmentations, s.id), period);
      const gains: PayGains = {
        base: baseDuMois, heuresSup: 0, prime: (s.primeXof ?? 0) + v.prime, pourboires: v.pourboires,
        commission, indemnites: 0,
      };
      /* LA RETENUE D’UN PRÊT EST PROPOSÉE, JAMAIS IMPOSÉE — 23 août 2026,
         arbitrage de Yéman. Une avance sur salaire se rembourse par le
         salaire : aucune caisse ne bouge, l’argent n’est jamais sorti de la
         Maison. Elle arrive pré-remplie dans « autres retenues » et se
         corrige ligne à ligne — un mois difficile se gère à la main, sans
         défaire le prêt. Elle ne s’inscrit pour de bon qu’au règlement. */
      /* LA RETENUE DU PRÊT, SUR SA LIGNE ET BORNÉE — 18 septembre 2026,
         quatre arbitrages. La part du salaire de base (①, la part fait foi
         ②), jamais plus que le reste dû, jamais plus que le plafond sur le
         net du mois AVANT elle (④). Réduite par le plafond, l’écart n’est pas
         perdu : le reste dû baisse moins, et le prêt dure d’autant (③). Elle
         se corrige ligne à ligne et ne s’inscrit qu’au règlement. */
      const prevu = retenuePrevueDuMois(lesPrets, branch.id, { id: s.id, nom: s.name, baseXof: baseDuMois }, period);
      const plafond = prevu ? plafondDeLaRetenue(computePay(gains, { avance, autresRetenues: v.retenues }, p).net, p) : null;
      const retenuePret = prevu ? Math.min(prevu.prevuXof, plafond ?? prevu.prevuXof) : 0;
      /* LE COMPTE COURANT D'ASSOCIÉ — 27 septembre 2026 au soir. La retenue
         posée depuis le relevé pour cette période arrive ici, bornée par le
         même plafond que le prêt, une fois le prêt servi : la loi plafonne
         ce qu'on retient d'un salaire, prêt et compte courant ensemble. Ce
         que le plafond ne laisse pas passer se reporte au règlement. */
      const prevueCC = retenuePrevueDuCompteCourant(s.retenuesCompteCourant ?? [], period);
      const plafondCC = prevueCC > 0 ? plafondDeLaRetenue(computePay(gains, { avance, autresRetenues: v.retenues }, p).net, p) : null;
      const retenueCompteCourant = retenueApplicable(prevueCC, plafondCC, retenuePret);
      const deductions: PayDeductions = { avance, autresRetenues: v.retenues, retenuePret, ...(retenueCompteCourant > 0 ? { retenueCompteCourant } : {}) };
      const ligne: PayrollLine = {
        employeeId: s.id, name: s.name, poste: s.role, matricule: s.matricule,
        cnssNum: s.cnssNum, paiement: s.paiement,
        gains, deductions, result: computePay(gains, deductions, p),
        ...(v.origines.length ? { origines: v.origines } : {}),
        ...(prevu ? {
          pret: {
            prevuXof: prevu.prevuXof, resteAvantXof: prevu.resteXof,
            ...(plafond != null ? { plafondXof: plafond } : {}),
            ...(prevu.partPct > 0 ? { partPct: prevu.partPct } : {}),
          },
        } : {}),
      };
      /* UNE PRESTATAIRE EST PAYÉE SUR SA FACTURE — 13 septembre 2026. Sa
         ligne porte le total accepté, sans CNSS ni ITS ; la validation du
         run l'attend. EN ATTENDANT LA FACTURE, LE FORFAIT DE SA FICHE —
         15 décembre 2026 : sa facture au forfait reprend le salaire de sa
         fiche, la ligne le montre d'avance (80 000 F moins le prêt, et non
         zéro moins le prêt). Une facture à la grille reste à zéro. */
      if (estPrestataire(s)) {
        const f = factureDe(factures, s.id, period);
        return ligneDePrestataire(ligne, totalAccepte(f) ?? forfaitDe(s), f?.id, p);
      }
      return ligne;
    });
    const run: PayrollRun = {
      id: `run-${uid()}`, period, atelier: atelier || undefined, status: 'brouillon',
      lines, createdAt: nowStamp(), branchId: branch.id,
    };
    payrollRunsStore.set((prev) => [run, ...prev]);
    setCreating(false);
    setOpenId(run.id);
   } catch (err) {
    // Un run ne doit jamais échouer en silence : on montre l'erreur plutôt que de « ne rien faire ».
    alerte(`Le run n'a pas pu être créé : ${err instanceof Error ? err.message : String(err)}`);
   }
  };

  return (
    <div>
      <div className="tre-actions-row">
        <span className="mnd-muted" style={{ fontSize: 12 }}>Un run par mois et par atelier · cycle brouillon → validé → payé → clôturé.</span>
        <Button variant="copper" onClick={() => setCreating(true)} disabled={asArray(staff).filter((m) => m.branchId === branch.id).length === 0}>+ Nouveau run</Button>
      </div>

      {/* LA PAIE PAR MTN — 5 novembre 2026, lot 2 : le test de 100 F, avant le 5. */}
      <EssaiMtn />

      {asArray(staff).filter((m) => m.branchId === branch.id).length === 0 && (
        <Card className="tre-empty"><div className="tre-empty__title">Aucun employé sur cet atelier.</div><div className="tre-empty__sub">Ajoutez l’équipe dans l’onglet « Équipe » avant de lancer un run.</div></Card>
      )}

      {branchRuns.length > 0 && (
        <Card style={{ overflow: 'hidden' }}>
          <div className="mnd-scroll-x">
            <table className="tre-table">
              <thead><tr><th>Période</th><th>Atelier</th><th>Statut</th><th>Effectif</th><th>Masse salariale (brut)</th><th>Net</th><th></th></tr></thead>
              <tbody>
                {branchRuns.map((r) => {
                  const t = runTotals(r);
                  return (
                    <tr key={r.id}>
                      <td><button className="tre-link-btn" onClick={() => setOpenId(r.id)} style={{ fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--color-indigo)' }}>{frPeriod(r.period)}</button></td>
                      <td className="mnd-muted">{r.atelier ?? branch.city}</td>
                      <td><Pill tone={runTone(r.status)}>{RUN_STATUS_LABEL[r.status]}</Pill></td>
                      <td className="mnd-muted">{asArray(r.lines).length}</td>
                      <td style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-indigo)' }}>{fmtMoney(t.brut, currency)}</td>
                      <td className="mnd-muted">{fmtMoney(t.net, currency)}</td>
                      <td style={{ textAlign: 'right' }}><button className="tre-link-btn" onClick={() => setOpenId(r.id)}>Ouvrir</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {creating && <NewRunModal onClose={() => setCreating(false)} onCreate={createRun} defaultAtelier={branch.city} />}
      {open && <RunDetail key={open.id} run={open} orphanMasters={orphanMasters} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function NewRunModal({ onClose, onCreate, defaultAtelier }: { onClose: () => void; onCreate: (period: string, atelier: string) => void; defaultAtelier: string }) {
  const [period, setPeriod] = useState(currentPeriod());
  const [atelier, setAtelier] = useState(defaultAtelier);
  return (
    <Modal title="Nouveau run de paie." onClose={onClose} width={460}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="tr-grid tr-grid--2">
          <Field label="Période"><ChampDeMois value={period} onChange={setPeriod} ariaLabel="Période" /></Field>
          <Field label="Atelier"><Input value={atelier} onChange={(e) => setAtelier(e.target.value)} /></Field>
        </div>
        <div className="mnd-muted" style={{ fontSize: 11.5, fontStyle: 'italic' }}>Le run part des dossiers de l’équipe (salaire, prime, commission) et déduit les avances du mois. Tout reste éditable en brouillon.</div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="copper" style={{ flex: 1 }} onClick={() => onCreate(period, atelier)} disabled={!/^\d{4}-\d{2}$/.test(period)}>Créer le run</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ═══════════════ Détail d'un run ═══════════════ */
function RunDetail({ run, orphanMasters = [], onClose }: { run: PayrollRun; orphanMasters?: string[]; onClose: () => void }) {
  const { branch, currency } = useBranch();
  const [params] = usePayrollParameters();
  /* CE QUI ATTEND UN OUI N'EST PAS ENCORE UNE DÉPENSE — 31 août 2026.
     Voir `compteDansLesChiffres` dans `shared/finance.ts`. */
  const allExpenses = useDepensesComptees();
  /* La dette de l’équipe est lue ET écrite ici : la retenue d’un bulletin
     réglé devient un remboursement de prêt (voir inscrireLesRetenues). */
  const [lesPrets, setLesPrets] = usePrets();
  const [editLine, setEditLine] = useState<number | null>(null);
  const [bordereau, setBordereau] = useState(false);
  /* Le répertoire du personnel : c'est lui qui porte le NUMÉRO. La ligne de
     paie, elle, ne garde que le mode (Mobile Money, banque). */
  const [lePersonnel] = useStaff();
  /* LES FACTURES DES PRESTATAIRES — la validation les attend. */
  const [factures] = useFacturesPrestataires();
  const [factureOuverte, setFactureOuverte] = useState<StaffMember | null>(null);
  const bloquantes = prestatairesSansFactureAcceptee(asArray<PayrollLine>(run.lines), run.period, lePersonnel, factures);
  const editable = run.status === 'brouillon';
  const lines = asArray<PayrollLine>(run.lines);
  const t = runTotals(run);
  const p = parametersFor(run.period, params);

  const setRun = (patch: Partial<PayrollRun>) => payrollRunsStore.set((prev) => prev.map((r) => (r.id === run.id ? { ...r, ...patch } : r)));

  /* ══ LE POINTAGE — 1er septembre 2026 ═══════════════════════════════
     On coche au fur et à mesure des virements. LA DATE ET LE MOYEN S'ÉCRIVENT
     AVEC : une case seule ne dit pas quand, et six mois plus tard on ne sait
     plus si le versement de mars est parti le 31 ou le 12.

     UN RUN CLÔTURÉ NE SE DÉPOINTE PLUS : ce qui est clos est clos, et corriger
     un mois fermé passe par une écriture, jamais en effaçant l'histoire. */
  const pointable = run.status === 'valide' || run.status === 'paye';
  const pointe = (i: number, verse: boolean, moyen?: string) => {
    if (!pointable) return;
    setRun({
      lines: lines.map((l, j) => (j === i
        ? (verse
          ? { ...l, payeLe: todayISO(), payeMoyen: moyen ?? l.paiement ?? undefined, payeNote: undefined }
          : { ...l, payeLe: undefined, payeMoyen: undefined })
        : l)),
    });
  };
  const numeroDe = (l: PayrollLine): string =>
    (lePersonnel.find((m) => m.id === l.employeeId)?.phone ?? '').trim();
  /* LE NUMÉRO OÙ PART LE SALAIRE — la paie du 5, 5 novembre 2026. Le
     bordereau montre et copie le numéro mobile money de la fiche quand il
     est posé (les lignes Moov s'y pointent encore à la main) ; sinon le
     téléphone, comme avant. Le bulletin WhatsApp garde le téléphone. */
  const mobileMoneyDe = (l: PayrollLine) => lePersonnel.find((m) => m.id === l.employeeId)?.mobileMoney;
  const numeroDuVersement = (l: PayrollLine): string => {
    const mm = mobileMoneyDe(l);
    return mm ? numeroDit(mm.numero) : numeroDe(l);
  };

  const frDate = (iso: string) =>
    new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

  /* ══ LES BULLETINS PARTENT SUR WHATSAPP — 15 septembre 2026 ═══════════
     Maquette `public/maquette-lequipe-sur-whatsapp.html`, validée. Le
     bulletin était fabriqué, téléchargeable, et jamais envoyé : chacun
     part désormais dans le fil de la personne, en PDF, depuis le run payé.

     LE MONTANT NE S'ÉCRIT PAS DANS LE MESSAGE (décision du 15 septembre) :
     un aperçu sur écran verrouillé se lit par-dessus l'épaule, au salon
     comme à la maison. Le net vit dans le PDF, qu'il faut ouvrir.

     DANS LA FENÊTRE DE 24 HEURES, il part en texte avec sa pièce. HORS
     FENÊTRE — presque toujours, une employée écrit rarement au numéro de
     la Maison — il part par le modèle `bulletin_du_mois`, dont l'en-tête
     est le document, et Meta le facture. Tant que Meta n'a pas approuvé le
     modèle, l'écran dit le refus tel quel, ligne par ligne.

     LE FIL EST RÉSERVÉ À LA DIRECTION (0102) : les collègues ne verront
     jamais un bulletin qui n'est pas le leur. */
  const { session } = useAuth();
  const maTete = useMaTete();
  const [messagesWa] = useMessagesWa();
  const [bulletinsOuverts, setBulletinsOuverts] = useState(false);
  const [bulletinEnCours, setBulletinEnCours] = useState<string | null>(null);
  const bulletinsPossibles = run.status === 'paye' || run.status === 'cloture';
  /* Le PDF veut des espaces simples : pas d'espace fine dans un montant. */
  const pdfMoney = (n: number) => fmtMoney(n, currency).replace(/[  ]/g, ' ');
  const fenetreDuNumero = (numero: string) =>
    fenetreDe(messagesWa.filter((m) => numeroWa(m.numero) === numeroWa(numero)), Date.now());
  const patchLigne = (employeeId: string, p: Partial<PayrollLine>) =>
    payrollRunsStore.set((prev) => prev.map((r) => (r.id === run.id
      ? { ...r, lines: asArray<PayrollLine>(r.lines).map((x) => (x.employeeId === employeeId ? { ...x, ...p } : x)) }
      : r)));

  /* LE BULLETIN D'UNE LIGNE DU RUN : les entrées figées et le résultat
     stocké, jamais un recalcul. Une prestataire n'a pas de bulletin, elle a
     un règlement de facture (13 septembre). */
  const donneesDuBulletin = (l: PayrollLine): PayslipData => {
    const g = l.gains; const d = l.deductions; const r = l.result;
    const ligne = (label: string, n: number, neg = false): PayslipRow[] =>
      (n > 0 ? [{ label, value: `${neg ? '- ' : ''}${pdfMoney(n)}` }] : []);
    /* CHAQUE BULLETIN DIT CE QUI RESTE DÛ (18 septembre) : c’est ce que
       la lettre d’engagement promet au membre. */
    const pretRow = ligne(l.pret
      ? `Remboursement de prêt, reste dû après : ${pdfMoney(Math.max(0, l.pret.resteAvantXof - (d.retenuePret ?? 0)))}`
      : 'Remboursement de prêt', d.retenuePret ?? 0, true);
    const rows: PayslipRow[] = l.prestataire
      ? [
        { label: 'Facture acceptée', value: pdfMoney(g.base) },
        ...ligne('Bonus, hors facture', g.prime), ...ligne('Pourboires', g.pourboires),
        ...ligne('Avances déduites', d.avance, true), ...ligne('Retenues', d.autresRetenues, true), ...pretRow, ...ligne('Compte courant d’associé', d.retenueCompteCourant ?? 0, true),
      ]
      : [
        { label: 'Salaire de base', value: pdfMoney(g.base) },
        ...ligne('Heures supplémentaires', g.heuresSup), ...ligne('Primes', g.prime),
        ...ligne('Commission', g.commission), ...ligne('Pourboires', g.pourboires),
        ...ligne('Indemnités', g.indemnites),
        ...ligne('CNSS (part salariale)', r.cnssSalariale, true), ...ligne('ITS (impôt sur le salaire)', r.its, true),
        ...ligne('Avances déduites', d.avance, true), ...ligne('Retenues', d.autresRetenues, true), ...pretRow, ...ligne('Compte courant d’associé', d.retenueCompteCourant ?? 0, true),
      ];
    const periode = frPeriod(run.period);
    return {
      houseName: maisonNom(),
      houseSub: [branch.name, branch.city].filter(Boolean).join(' · '),
      employeeName: l.name,
      role: l.prestataire ? 'Prestataire' : l.poste,
      period: periode.charAt(0).toUpperCase() + periode.slice(1),
      rows,
      net: pdfMoney(r.net),
      paid: l.payeLe
        ? { line: `Réglé le ${frDate(l.payeLe)}${l.payeMoyen ? ` · ${l.payeMoyen}` : ''}`, by: 'Pointé au bordereau de paie du Trône' }
        : undefined,
      gerantName: maTete?.name ?? undefined,
      filename: `${l.prestataire ? 'reglement' : 'bulletin'}-${l.name.replace(/\s+/g, '-')}-${run.period}.pdf`,
      ...(l.prestataire ? { docLabel: 'RÈGLEMENT DE FACTURE', partyLabel: 'PRESTATAIRE' } : {}),
    };
  };

  const envoieLeBulletin = async (l: PayrollLine): Promise<boolean> => {
    const numero = numeroDe(l);
    if (!numero) { patchLigne(l.employeeId, { bulletinRefus: 'aucun numéro sur sa fiche' }); return false; }
    const prenom = l.name.split(/\s+/)[0];
    const mois = moisDit(run.period);
    setBulletinEnCours(l.employeeId);
    const piece = await bulletinEnPiece(donneesDuBulletin(l));
    const fen = fenetreDuNumero(numero);
    const parQui = session?.user?.email ?? undefined;
    const r = fen.ouverte
      ? await envoieSurWhatsApp({
        numero, piece, branchId: branch.id, parQui,
        texte: signeLeMessage(`Bonjour ${prenom}, votre ${l.prestataire ? 'règlement de facture' : 'bulletin de paie'} de ${mois} est joint à ce message. Il vous est personnel.`),
      })
      : await envoieSurWhatsApp({
        numero, piece, branchId: branch.id, parQui,
        modele: MODELE_BULLETIN, variables: [prenom, mois], enTete: 'document',
      });
    setBulletinEnCours(null);
    if (r.ok) {
      patchLigne(l.employeeId, { bulletinEnvoyeLe: new Date().toISOString(), bulletinParModele: !fen.ouverte, bulletinRefus: undefined });
      return true;
    }
    patchLigne(l.employeeId, { bulletinRefus: r.erreur });
    return false;
  };

  const envoieLesBulletins = async () => {
    const cibles = lines.filter((x) => !x.bulletinEnvoyeLe && numeroDe(x));
    let partis = 0;
    for (const l of cibles) if (await envoieLeBulletin(l)) partis += 1;
    toast(partis === cibles.length
      ? `${partis} bulletin${partis > 1 ? 's' : ''} parti${partis > 1 ? 's' : ''} sur WhatsApp.`
      : `${partis} parti${partis > 1 ? 's' : ''}, ${cibles.length - partis} refusé${cibles.length - partis > 1 ? 's' : ''} : lisez le motif sur chaque ligne.`);
  };

  /* LE BORDEREAU SORT SUR PAPIER ET EN TABLEUR — pour l'avoir sous les yeux
     pendant les virements, ou pour le téléverser le jour où la banque
     l'acceptera. Il ne porte QUE le net, le nom et le numéro : ni brut, ni
     cotisations, ni retenues. Un bordereau qui traîne au comptoir ne doit pas
     raconter la paie de tout le monde. */
  const bordereauPdf = async () => {
    await summaryPdf({
      eyebrow: 'Bordereau de versement',
      title: frPeriod(run.period),
      houseName: maisonNom(),
      meta: [`Établi le ${frDate(todayISO())}`, run.atelier ?? branch.city,
        `${avancementDuRun(run).payees} versé(s) sur ${avancementDuRun(run).total}`],
      sections: [
        {
          heading: 'À verser',
          rows: lines.filter((l) => !ligneEstPayee(l)).map((l) => ({
            label: `${l.name}${numeroDuVersement(l) ? ` · ${numeroDuVersement(l)}` : ' · numéro manquant'}`,
            value: fmtMoney(l.result?.net ?? 0, currency),
          })),
        },
        {
          heading: 'Déjà versé',
          rows: lines.filter(ligneEstPayee).map((l) => ({
            label: `${l.name} · ${frDate(l.payeLe!)}${l.payeMoyen ? ` · ${l.payeMoyen}` : ''}`,
            value: fmtMoney(l.result?.net ?? 0, currency),
          })),
        },
        {
          heading: 'Le compte',
          rows: [
            { label: 'Reste à verser', value: fmtMoney(resteAVerserXof(run), currency) },
            { label: 'Déjà versé', value: fmtMoney(dejaVerseXof(run), currency) },
          ],
        },
      ],
      filename: `bordereau-${run.period}.pdf`,
    });
  };

  const bordereauCsv = () => downloadCsv(`bordereau-${run.period}.csv`, [
    ['Nom', 'Numéro', 'Moyen', 'Net', 'Versé le'],
    ...lines.map((l) => [l.name, numeroDuVersement(l), mobileMoneyDe(l)?.operateur ?? l.paiement ?? '', String(l.result?.net ?? 0), l.payeLe ?? '']),
  ]);
  const saveLine = (i: number, gains: PayGains, deductions: PayDeductions) => {
    /* Une retenue de prêt corrigée à la main reste le choix de la direction,
       même quand la facture refait la ligne (15 décembre 2026). */
    const avant = lines[i];
    const choisie = avant?.pret && (deductions.retenuePret ?? 0) !== (avant.deductions?.retenuePret ?? 0)
      ? { pret: { ...avant.pret, choisieXof: Math.max(0, deductions.retenuePret ?? 0) } } : {};
    const line = recomputeLine({ ...lines[i], ...choisie, gains, deductions }, p);
    setRun({ lines: lines.map((l, j) => (j === i ? line : l)) });
    setEditLine(null);
    /* LA PAIE DU 5 : un bulletin déjà déposé dans Mon espace y repart
       corrigé, et la personne le confirme à nouveau (sa réponse d'avant
       portait sur l'ancien). */
    if (lines[i]?.depot) {
      deposeDansMonEspace({
        runId: run.id, bulletinFor, fraisParEnvoi: p.fraisParEnvoiXof, fiches: lePersonnel, branchId: branch.id,
        par: maTete?.name ?? session?.user?.email ?? undefined, employeeIds: [line.employeeId],
      });
    }
  };

  /* ═══ LA PAIE DOIT ENTRER DANS LES DÉPENSES ═══

     Un run pouvait être validé, payé, clôturé sans qu'un franc n'apparaisse
     jamais aux Dépenses : la masse salariale sortait de la caisse et le
     résultat du salon l'ignorait. Le Partage croyait alors le salon plus
     riche qu'il n'est, exactement du montant des salaires.

     LA CLÉ EST CELLE DE PERSONNEL & PAIE (`exp-paie-<mois>-<dossier>`) : les
     deux chemins — « Confirmer le règlement » à l'écran Personnel, et le run
     ici — écrivent donc LA MÊME ligne. Passer par les deux ne double rien.

     C'est le NET qui sort de la caisse, donc c'est lui la dépense. Les
     cotisations retenues ne sont pas une charge tant qu'elles n'ont pas été
     versées : elles le deviendront le jour où elles partiront, par leur
     propre ligne. */
  const chargeId = (l: PayrollLine) => chargeSalaireId(run.period, l.employeeId);
  /* Une Map, pas un some/find linéaire par ligne à chaque rendu de la modale. */
  const expParId = useMemo(() => new Map(allExpenses.map((e) => [e.id, e])), [allExpenses]);
  const lignesAvecCharge = lines.filter((l) => expParId.has(chargeId(l)));
  const chargesAJour = lines.every((l) => {
    const e = expParId.get(chargeId(l));
    return !(l.result.net > 0) || (e && e.amountXof === l.result.net);
  });

  const inscrireCharges = () => {
    /* La charge est datée du jour du RÈGLEMENT (en heure LOCALE — voir
       jourLocalDe) et construite par le constructeur COMMUN aux deux chemins :
       même libellé, même catégorie, pas de caisse fantôme, et la marque
       `source: 'run'` verrouille la resynchronisation de Personnel. */
    for (const l of lines) {
      if (!(l.result.net > 0)) continue;
      const charge = chargeSalaire({
        mois: run.period, employeeId: l.employeeId, branchId: branch.id,
        nom: l.name, netXof: l.result.net,
        stamp: run.paidAt ?? run.closedAt, source: 'run',
      });
      expensesStore.set((prev) => (prev.some((e) => e.id === charge.id)
        ? prev.map((e) => (e.id === charge.id ? charge : e))
        : [charge, ...prev]));
    }
    expenseCategoriesStore.set((prev) =>
      prev.some((c) => c.name === SALAIRES_CATEGORIE) ? prev : [...prev, { id: 'ec-salaires', name: SALAIRES_CATEGORIE, subs: [] }]);
    inscrireLesRetenues();
  };

  /* LA RETENUE DEVIENT UN REMBOURSEMENT — au règlement, pas avant. Tant que le
     bulletin est un brouillon, rien ne doit bouger dans la dette : un run
     abandonné aurait soldé un prêt qui n’a rien reçu.

     SANS CAISSE, ET C’EST LE POINT : l’argent n’est jamais sorti de la Maison,
     il a seulement été déduit du salaire. Le faire passer par un tiroir le
     ferait entrer deux fois. L’identifiant est DÉTERMINISTE — rejouer le
     règlement ne double pas le remboursement. */
  const inscrireLesRetenues = () => {
    /* LE COMPTE COURANT D'ASSOCIÉ : le run réglé applique, sur la fiche de
       chaque associé, les retenues prévues de la période, et reporte ce que
       le plafond a retenu. Déterministe par l'identifiant du run. */
    const jourDuReglement = (run.paidAt ?? nowStamp()).slice(0, 10);
    for (const l of lines) {
      const cc = l.deductions.retenueCompteCourant ?? 0;
      if (!(cc > 0)) continue;
      staffStore.set((prev) => prev.map((m) => (m.id === l.employeeId
        ? { ...m, retenuesCompteCourant: appliqueLaRetenue(m.retenuesCompteCourant ?? [], run.period, run.id, cc, jourDuReglement) }
        : m)));
    }
    const nouvelles: Pret[] = [];
    for (const l of lines) {
      /* SA PROPRE LIGNE DEPUIS LE 18 SEPTEMBRE. Avant, la retenue du prêt
         vivait dans « autres retenues », et toute autre retenue d’un membre
         endetté partait en remboursement. Les runs d’avant, sans le champ,
         gardent leur lecture d’origine. */
      const montant = l.deductions.retenuePret ?? l.deductions.autresRetenues;
      if (!(montant > 0)) continue;
      const etats = etatsDesEmprunteurs(lesPrets, branch.id, nowStamp().slice(0, 10));
      const e = etats.find((x) => x.personneId === l.employeeId
        || x.nom.trim().toLowerCase() === l.name.trim().toLowerCase());
      if (!e || e.reste <= 0) continue;
      nouvelles.push({
        id: `prt-ret-${run.period}-${l.employeeId}`,
        branchId: branch.id,
        date: (run.paidAt ?? nowStamp()).slice(0, 10),
        type: 'remboursement',
        associe: e.nom,
        motif: `Retenue sur le bulletin de ${run.period}`,
        amountXof: Math.min(montant, e.reste),
        genre: e.genre,
        personneId: e.personneId,
      });
    }
    if (nouvelles.length === 0) return;
    setLesPrets((prev) => {
      const dedans = new Set(prev.map((x) => x.id));
      return [...prev, ...nouvelles.filter((n) => !dedans.has(n.id))];
    });
  };

  const retirerCharges = async () => {
    if (!await demande({
      quoi: 'Registre des Dépenses',
      titre: 'Retirer les charges de salaire de ce run ?',
      dit: 'Les lignes de charge quittent les Dépenses. Le résultat du salon remontera d’autant.',
      suite: 'Le run lui-même ne bouge pas : ses bulletins et ses montants restent.',
      accepter: 'Retirer les charges',
      refuser: 'Les laisser aux Dépenses',
      dur: true,
    })) return;
    const ids = new Set(lines.map(chargeId));
    expensesStore.set((prev) => prev.filter((e) => !ids.has(e.id)));
  };

  /* Cycle de vie — un run clôturé est immuable (les chiffres sont figés). */
  const advance = async (next: RunStatus) => {
    /* ══ LA PAIE ATTEND LES FACTURES — 13 septembre 2026 ═══════════════
       « Bloquée » (Yéman) : une prestataire sans facture acceptée arrête la
       validation, et le refus dit qui manque. */
    if (next === 'valide' && bloquantes.length > 0) {
      toast(`La paie ne se valide pas encore : ${bloquantes.map((l) => l.name).join(', ')}, sans facture acceptée.`);
      return;
    }
    /* ══ « PAYÉ » DEVIENT UN CONSTAT — 1er septembre 2026 ═════════════
       « Comment je gère les paiements de masse » (Yéman). C'était un clic qui
       AFFIRMAIT sans vérifier : le run entier basculait d'un geste, et rien ne
       disait qui avait réellement reçu son argent.

       ON REFUSE, ET ON DIT COMBIEN IL RESTE. Un refus muet se reclique ; un
       refus qui nomme ce qui manque envoie au bordereau. */
    if (next === 'paye' && !runEntierementVerse(run)) {
      const av = avancementDuRun(run);
      toast(av.total === 0
        ? 'Ce run n’a aucune ligne à verser.'
        : `${av.payees} versé${av.payees > 1 ? 's' : ''} sur ${av.total}. Il reste ${fmtMoney(resteAVerserXof(run), currency)} à pointer au bordereau.`);
      setBordereau(true);
      return;
    }
    if (next === 'paye' && !await demande({
      quoi: 'Paie du mois',
      titre: 'Marquer ce run payé ?',
      dit: `La masse salariale nette, ${fmtMoney(t.net, currency)}, s’inscrit dans les Dépenses, en catégorie Salaires.`,
      suite: 'C’est ce qui la fait compter dans le résultat du salon et dans le Partage.',
      accepter: 'Marquer payé',
      refuser: 'Pas encore',
    })) return;
    if (next === 'cloture' && !await demande({
      quoi: 'Clôture du run',
      titre: 'Clôturer ce run ?',
      dit: 'Il deviendra immuable : plus aucune ligne, aucun montant, aucun bulletin ne pourra y être repris.',
      scelle: 'Toute correction passera par un run de régularisation le mois suivant.',
      accepter: 'Clôturer le run',
      refuser: 'Le laisser ouvert',
      dur: true,
    })) return;
    const stamp = next === 'valide' ? { validatedAt: nowStamp() } : next === 'paye' ? { paidAt: nowStamp() } : next === 'cloture' ? { closedAt: nowStamp() } : {};
    /* À la validation, chaque ligne de prestataire reprend le total de sa
       facture acceptée : acceptée après la création du run, il n'y serait pas. */
    const lignesAJour = next === 'valide'
      ? lines.map((l) => {
        /* Une ligne déjà payée (un lot MTN de la paie du 5) ne bouge plus. */
        if (ligneEstPayee(l)) return l;
        if (!(l.prestataire || estPrestataire(lePersonnel.find((m) => m.id === l.employeeId)))) return l;
        const f = factureDe(factures, l.employeeId, run.period);
        const total = totalAccepte(f);
        return total === undefined ? l : ligneDePrestataire(l, total, f?.id, p);
      })
      : undefined;
    setRun({ status: next, ...stamp, ...(lignesAJour ? { lines: lignesAJour } : {}) });
    if (next === 'paye') inscrireCharges();
    /* LA NOTIFICATION PART À LA VALIDATION, pas au paiement : c'est le seul
       moment où une décision est attendue. Elle ne va qu'au personnel, jamais
       à une cliente, et elle dit un total, jamais un salaire nominatif. */
    /* À LA DIRECTION SEULE (14 octobre 2026, fuite 2) : elle partait à tout
       le personnel, avec le total net. */
    if (next === 'valide') {
      void pushNotifyDirection(
        `La paie de ${frPeriod(run.period)} attend votre oui`,
        `${lines.length} salaire${lines.length > 1 ? 's' : ''} · ${fmtMoney(lignesAJour ? runTotals({ ...run, lines: lignesAJour }).net : t.net, currency)} net à verser.`,
        '/trone/#/personnel',
      );
    }
    /* LES BULLETINS, À CHACUNE LE SIEN (Mon espace) : publiés quand l'argent
       est parti, repris à la clôture. Une prestataire a une facture, pas de
       bulletin. */
    if (next === 'paye' || next === 'cloture') publieLesBulletins();
  };
  const publieLesBulletins = () => {
    /* Le dépôt de la paie du 5 (le détail confirmé, le jour payé) reste sur
       le bulletin publié. */
    const anciens = new Map(asArray<BulletinPublie>(bulletinsStore.get()).map((b) => [b.id, b]));
    const publies: BulletinPublie[] = lines.filter((l) => !l.prestataire).map((l) => ({
      ...(anciens.get(`${run.id}:${l.employeeId}`) ?? {}),
      id: `${run.id}:${l.employeeId}`, branchId: run.branchId ?? branch.id, runId: run.id, period: run.period,
      employeeId: l.employeeId, name: l.name, netXof: l.result.net, publieLe: nowStamp(),
      lien: bulletinFor(l) as unknown as BulletinPublie['lien'],
    }));
    const ids = new Set(publies.map((b) => b.id));
    bulletinsStore.set((prev) => [...publies, ...asArray<BulletinPublie>(prev).filter((b) => !ids.has(b.id))]);
  };
  const nextStatus: Record<RunStatus, RunStatus | null> = { brouillon: 'valide', valide: 'paye', paye: 'cloture', cloture: null };
  const next = nextStatus[run.status];

  const bulletinFor = (l: PayrollLine): BulletinLink => ({
    nom: l.name, poste: l.poste, matricule: l.matricule, cnssnum: l.cnssNum, periode: run.period,
    base: l.gains.base, hs: l.gains.heuresSup, prime: l.gains.prime, pourboires: l.gains.pourboires,
    commission: l.gains.commission, indemnites: l.gains.indemnites, avance: l.deductions.avance, retenue: l.deductions.autresRetenues,
    pret: l.deductions.retenuePret,
    /* Le compte courant d'associé voyage aussi (10 octobre 2026) : sans lui,
       le bulletin papier d'un associé imprimait un net plus haut que le virement. */
    cc: l.deductions.retenueCompteCourant,
    pretReste: l.pret ? Math.max(0, l.pret.resteAvantXof - (l.deductions.retenuePret ?? 0)) : undefined,
    paiement: l.paiement,
    /* LE TAUX SUIT LE BULLETIN. La page refait le calcul de son côté et
       retomberait sur ses 3,6 % par défaut : elle imprimerait alors un net
       inférieur à celui du run, et à celui que l'employé a reçu. */
    cnssPct: tauxCnssSalarial(p),
    itsActif: itsEstActif(p),
  });

  const exportCsv = () => {
    const head = ['Matricule', 'Nom', 'Poste', 'Brut', 'CNSS salariale', 'ITS', 'Retenues', 'Net a payer', 'CNSS patronale', 'Cout employeur'];
    const rows = lines.map((l) => [
      l.matricule ?? '', l.name, l.poste ?? '',
      l.result.brut, l.result.cnssSalariale, l.result.its, l.result.retenues, l.result.net, l.result.cnssPatronale, l.result.coutEmployeur,
    ]);
    const csv = [head, ...rows, ['', 'TOTAL', '', t.brut, t.cnssSalariale, t.its, '', t.net, t.cnssPatronale, t.cout]]
      .map((r) => r.map((c) => (typeof c === 'string' && c.includes(',') ? `"${c}"` : c)).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `livre-de-paie-${run.period}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Modal title={`Paie · ${frPeriod(run.period)}`} onClose={onClose} width={880}>
      {/* En-tête : statut + cycle + totaux */}
      <div className="tre-livret-head" style={{ alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Pill tone={runTone(run.status)}>{RUN_STATUS_LABEL[run.status]}</Pill>
          <span className="mnd-muted" style={{ fontSize: 12 }}>{run.atelier ?? branch.city} · {lines.length} employé{lines.length > 1 ? 's' : ''}</span>
          {next && <Button size="sm" variant={next === 'cloture' ? 'ghost' : 'copper'} style={next === 'valide' && bloquantes.length > 0 ? { opacity: 0.5 } : undefined} onClick={() => advance(next)}>{next === 'valide' ? 'Valider' : next === 'paye' ? 'Marquer payé' : 'Clôturer'}</Button>}
          {/* LE BORDEREAU S'OUVRE DÈS QUE LE RUN EST VALIDÉ : c'est à partir de
              là qu'on verse. Sur un brouillon, il n'y a rien à payer. */}
          {run.status !== 'brouillon' && (
            <Button size="sm" variant="ghost" onClick={() => setBordereau(true)}>
              Bordereau
              {resteAVerserXof(run) > 0 && ` · ${fmtMoney(resteAVerserXof(run), currency)} à verser`}
            </Button>
          )}
          {/* LES BULLETINS NE PARTENT QU'UNE FOIS LE RUN PAYÉ : un bulletin
              qui dit « en attente de règlement » n'a rien à faire sur un
              téléphone. */}
          {bulletinsPossibles && (
            <Button size="sm" variant="ghost" onClick={() => setBulletinsOuverts(true)}>
              Bulletins WhatsApp · {lines.filter((x) => x.bulletinEnvoyeLe).length}/{lines.length}
            </Button>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="tre-livret-score__val">{fmtMoney(t.brut, currency)}<span style={{ fontSize: 12 }}> masse salariale</span></div>
          <div className="tre-livret-score__break">
            <span>Net {fmtMoney(t.net, currency)}</span><span>·</span>
            <span>CNSS {fmtMoney(t.cnssSalariale + t.cnssPatronale, currency)}</span><span>·</span>
            <span>Coût {fmtMoney(t.cout, currency)}</span>
          </div>
        </div>
      </div>

      {/* ══ LE BORDEREAU ═══════════════════════════════════════════════
          « Je paie mes sept salaires à la main, un par un. » Le Trône ne peut
          pas envoyer l'argent, mais il donne la liste dans l'ordre, le numéro
          sous les yeux, et retient qui est payé.

          LE NUMÉRO SE COPIE D'UN TAP : c'est là que le temps se perd et que
          les fautes naissent, on lit un chiffre sur un écran et on le tape
          dans un autre. Un chiffre recopié de travers envoie un salaire chez
          un inconnu, et il ne revient pas. */}
      {bordereau && (
        <Modal title={`Bordereau · ${frPeriod(run.period)}`} onClose={() => setBordereau(false)} width={620}>
          <div className="tre-bord__somme">
            <span>
              <span className="tre-bord__l">Reste à verser</span>
              <b>{fmtMoney(resteAVerserXof(run), currency)}</b>
            </span>
            <span>
              <span className="tre-bord__l">Déjà versé</span>
              <b>{fmtMoney(dejaVerseXof(run), currency)}</b>
            </span>
            <span>
              <span className="tre-bord__l">Avancement</span>
              <b>{avancementDuRun(run).payees} / {avancementDuRun(run).total}</b>
            </span>
          </div>

          {!pointable && (
            <div className="tre-inline-note" style={{ marginBottom: 12 }}>
              <span className="mark">!</span>
              <span>Run clôturé, le pointage est figé. Toute correction passe par un run de régularisation.</span>
            </div>
          )}

          {lines.map((l, i) => {
            const num = numeroDuVersement(l);
            const mm = mobileMoneyDe(l);
            const verse = ligneEstPayee(l);
            return (
              <div key={l.employeeId + String(i)} className={`tre-bord ${verse ? 'is-verse' : ''} ${!num && !verse ? 'is-manque' : ''}`}>
                <button
                  type="button"
                  className={`tre-bord__coche ${verse ? 'is-on' : ''}`}
                  disabled={!pointable}
                  title={verse ? 'Décocher' : 'Marquer versé'}
                  onClick={() => pointe(i, !verse)}
                >
                  {verse ? '✓' : ''}
                </button>
                <span className="tre-bord__nom">{l.name}</span>
                {num ? (
                  <span className="tre-bord__num">
                    {mm ? `${mm.operateur} · ` : l.paiement ? `${l.paiement} · ` : ''}<b>{num}</b>
                    {/* LE PRESSE-PAPIERS PEUT REFUSER (navigateur ancien, page non
                        sécurisée) : on le dit plutôt que de laisser croire que
                        c'est copié. */}
                    <button
                      type="button"
                      className="tre-link-btn"
                      style={{ marginLeft: 7 }}
                      onClick={() => {
                        navigator.clipboard?.writeText(num.replace(/\s/g, ''))
                          .then(() => toast(`${num} copié.`))
                          .catch(() => toast('Le presse-papiers a refusé, notez le numéro à la main.'));
                      }}
                    >
                      copier
                    </button>
                  </span>
                ) : (
                  <span className="tre-bord__num" style={{ color: 'var(--trf-error)' }}>aucun numéro sur sa fiche</span>
                )}
                <span className="tre-bord__xof">{fmtMoney(l.result?.net ?? 0, currency)}</span>
                {verse && (
                  <span className="tre-bord__dit">
                    Versé le {frDate(l.payeLe!)}{l.payeMoyen ? ` · ${l.payeMoyen}` : ''}
                  </span>
                )}
                {!verse && !num && (
                  <span className="tre-bord__dit" style={{ color: 'var(--trf-error)' }}>
                    Sans numéro, ce salaire ne peut pas partir par Mobile Money. Ajoutez-le sur sa fiche, onglet Équipe.
                  </span>
                )}
              </div>
            );
          })}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
            <Button variant="ghost" size="sm" onClick={() => void bordereauPdf()}>Bordereau PDF</Button>
            <Button variant="ghost" size="sm" onClick={bordereauCsv}>CSV</Button>
            <span style={{ flex: 1 }} />
            {pointable && resteAVerserXof(run) > 0 && (
              <Button
                variant="copper"
                size="sm"
                onClick={async () => {
                  if (!await demande({
                    quoi: 'Toutes les lignes',
                    titre: 'Marquer TOUTES les lignes versées ?',
                    dit: 'Chaque ligne du bordereau sera datée d’aujourd’hui, comme si le virement était parti.',
                    scelle: 'À n’utiliser que si les virements sont réellement partis : la Maison croira ensuite avoir payé.',
                    accepter: 'Tout marquer versé',
                    refuser: 'Pointer une à une',
                    dur: true,
                  })) return;
                  setRun({ lines: lines.map((l) => (ligneEstPayee(l) ? l : { ...l, payeLe: todayISO(), payeMoyen: l.paiement ?? undefined })) });
                }}
              >
                Tout marquer versé
              </Button>
            )}
          </div>
        </Modal>
      )}

      {/* ══ LES BULLETINS SUR WHATSAPP ═════════════════════════════════
          Un par personne, dans son fil, réservé à la direction. La ligne
          dit ce qui est parti, par quel chemin, et pourquoi quand ce n'est
          pas parti. */}
      {bulletinsOuverts && (
        <Modal title={`Bulletins par WhatsApp · ${frPeriod(run.period)}`} onClose={() => setBulletinsOuverts(false)} width={640}>
          <p className="mnd-muted" style={{ fontSize: 12.5, lineHeight: 1.6, marginTop: 0 }}>
            Chaque bulletin part <b>en PDF</b> dans le fil WhatsApp de la personne, lisible de la direction seule.
            <b> Le montant ne s’écrit pas dans le message</b>, il vit dans le PDF. Dans la fenêtre de 24 heures
            il part en texte ; hors fenêtre, par le modèle <code>bulletin_du_mois</code>, que Meta facture.
          </p>
          {lines.map((l) => {
            const num = numeroDe(l);
            const enCours = bulletinEnCours === l.employeeId;
            return (
              <div key={l.employeeId} className="tre-bord" style={{ alignItems: 'center' }}>
                <span className="tre-bord__nom">{l.name}</span>
                <span className="tre-bord__num">
                  {num ? <b>{num}</b> : <span style={{ color: 'var(--trf-error)' }}>aucun numéro sur sa fiche</span>}
                </span>
                <span className="tre-bord__dit" style={l.bulletinRefus && !l.bulletinEnvoyeLe ? { color: 'var(--trf-error)' } : undefined}>
                  {enCours ? 'Envoi…'
                    : l.bulletinEnvoyeLe ? `Parti le ${frDate(l.bulletinEnvoyeLe)}${l.bulletinParModele ? ' · par le modèle' : ''}`
                      : l.bulletinRefus ? `Refusé : ${l.bulletinRefus}`
                        : num ? 'À envoyer' : ''}
                </span>
                {num && (
                  <Button size="sm" variant={l.bulletinEnvoyeLe ? 'ghost' : 'copper'} disabled={bulletinEnCours !== null} onClick={() => void envoieLeBulletin(l)}>
                    {l.bulletinEnvoyeLe ? 'Renvoyer' : 'Envoyer'}
                  </Button>
                )}
              </div>
            );
          })}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
            <Button variant="ghost" size="sm" onClick={() => setBulletinsOuverts(false)}>Fermer</Button>
            <span style={{ flex: 1 }} />
            {lines.some((x) => !x.bulletinEnvoyeLe && numeroDe(x)) && (
              <Button variant="copper" size="sm" disabled={bulletinEnCours !== null} onClick={() => void envoieLesBulletins()}>
                Envoyer les {lines.filter((x) => !x.bulletinEnvoyeLe && numeroDe(x)).length} bulletins
              </Button>
            )}
          </div>
        </Modal>
      )}

      {!editable && (
        <div className="tre-inline-note" style={{ marginTop: 12 }}><span className="mark">!</span><span>Run {RUN_STATUS_LABEL[run.status].toLowerCase()}, les lignes sont figées. {run.status === 'cloture' ? 'Toute correction passe par un run de régularisation.' : ''}</span></div>
      )}

      {/* LE PONT VERS LES DÉPENSES, VISIBLE. Un run payé dont les charges ne
          sont pas inscrites ment au résultat du salon : il faut que ça se voie
          et que ça se répare d'un geste, y compris sur un run déjà clôturé. */}
      {(run.status === 'paye' || run.status === 'cloture') && (
        <div
          className="tre-inline-note"
          style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
        >
          <span className="mark">{chargesAJour && lignesAvecCharge.length > 0 ? '✓' : '!'}</span>
          <span style={{ flex: 1, minWidth: 240 }}>
            {lignesAvecCharge.length === 0 ? (
              <>
                <b>Ces salaires ne comptent nulle part.</b> Rien n'est inscrit aux Dépenses : le résultat du
                salon et le Partage ignorent {fmtMoney(t.net, currency)} réellement sortis de la caisse.
              </>
            ) : chargesAJour ? (
              <>
                Charges inscrites aux Dépenses · catégorie <b>Salaires</b> ·{' '}
                {lignesAvecCharge.length} ligne{lignesAvecCharge.length > 1 ? 's' : ''} pour {fmtMoney(t.net, currency)}.
              </>
            ) : (
              <>
                <b>Les charges inscrites ne correspondent plus au run.</b> Mettez-les à jour pour que le
                résultat du salon dise la vérité.
              </>
            )}
          </span>
          <span style={{ display: 'inline-flex', gap: 8 }}>
            {!(chargesAJour && lignesAvecCharge.length > 0) && (
              <Button size="sm" variant="copper" onClick={inscrireCharges}>
                {lignesAvecCharge.length === 0 ? 'Inscrire aux Dépenses' : 'Mettre à jour'}
              </Button>
            )}
            {lignesAvecCharge.length > 0 && (
              <Button size="sm" variant="ghost" onClick={retirerCharges}>Retirer</Button>
            )}
          </span>
        </div>
      )}

      {/* Un rituel honoré dont le maître ne correspond à aucun dossier n'alimente
          AUCUNE commission — on le dit, au lieu d'un zéro silencieux. */}
      {orphanMasters.length > 0 && (
        <div className="tre-inline-note" style={{ marginTop: 12 }}>
          <span className="mark">!</span>
          <span>
            Maître{orphanMasters.length > 1 ? 's' : ''} au planning sans dossier dans l’équipe :{' '}
            <b>{orphanMasters.join(' · ')}</b>, leurs rituels honorés du mois ne comptent dans aucune
            commission. Nom renommé ou orthographe différente ? Alignez le dossier (Équipe) puis recréez
            le run en brouillon.
          </span>
        </div>
      )}

      {/* LA PAIE DU 5 — 5 novembre 2026, lot 1 : confirmer, valider, le
          fichier MTN et son numéro de lot (maquette VomoheW35…). */}
      <PaieDu5 run={run} bulletinFor={bulletinFor} />

      {/* LES FACTURES DES PRESTATAIRES — leur état, et le geste qui tranche. */}
      <FacturesDuRun run={run} onOuvre={setFactureOuverte} />

      {/* Lignes */}
      <div className="mnd-scroll-x" style={{ marginTop: 14 }}>
        <table className="tre-table">
          <thead><tr><th>Employé</th><th>Brut</th><th>CNSS</th><th>ITS</th><th>Retenues</th><th>Net à payer</th><th></th></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.employeeId}>
                <td><div style={{ fontFamily: 'var(--font-serif)', fontSize: 15, color: 'var(--color-indigo)' }}>{l.name}</div><div className="mnd-muted" style={{ fontSize: 11 }}>{l.poste}{l.matricule ? ` · ${l.matricule}` : ''}</div></td>
                <td className="mnd-muted">{fmtMoney(l.result.brut, currency)}</td>
                <td className="mnd-muted">{fmtMoney(l.result.cnssSalariale, currency)}</td>
                <td className="mnd-muted">{fmtMoney(l.result.its, currency)}</td>
                <td className="mnd-muted">
                  {fmtMoney(l.result.retenues, currency)}
                  {(l.deductions.retenuePret ?? 0) > 0 && (
                    <div style={{ fontSize: 10.5 }}>dont prêt {fmtMoney(l.deductions.retenuePret ?? 0, currency)}</div>
                  )}
                  {(l.deductions.retenueCompteCourant ?? 0) > 0 && (
                    <div style={{ fontSize: 10.5 }}>dont compte courant {fmtMoney(l.deductions.retenueCompteCourant ?? 0, currency)}</div>
                  )}
                  {l.pret && (l.deductions.retenuePret ?? 0) < l.pret.prevuXof && (
                    <div style={{ fontSize: 10.5, color: 'var(--color-copper)' }}>
                      {fmtMoney(l.pret.prevuXof - (l.deductions.retenuePret ?? 0), currency)} reportés en fin de prêt
                    </div>
                  )}
                </td>
                <td style={{ fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--color-copper)' }}>{fmtMoney(l.result.net, currency)}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {editable && !ligneEstPayee(l) && !dansLeFichierEnAttente(run, l.employeeId) && <button className="tre-link-btn" onClick={() => setEditLine(i)}>Modifier</button>}
                  {/* UNE PRESTATAIRE N'A PAS DE BULLETIN : elle a sa facture. */}
                  {l.prestataire ? (
                    <button
                      type="button"
                      className="tre-link-btn"
                      style={{ marginLeft: 12 }}
                      onClick={() => {
                        const m = lePersonnel.find((x) => x.id === l.employeeId);
                        if (m) setFactureOuverte(m);
                      }}
                    >
                      Facture
                    </button>
                  ) : (
                    <button type="button" className="tre-link-btn" style={{ marginLeft: 12 }} onClick={() => ouvreLeBulletin(asset('/bulletin.html'), bulletinFor(l))} title={`Bulletin ${bulletinNumber(run.period, l.matricule ?? '')}`}>Bulletin</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button variant="ghost" size="sm" onClick={exportCsv}>Livre de paie (CSV)</Button>
        <span className="mnd-muted" style={{ fontSize: 11.5, marginLeft: 'auto' }}>
          Récap CNSS du mois · salariale {fmtMoney(t.cnssSalariale, currency)} + patronale {fmtMoney(t.cnssPatronale, currency)} = {fmtMoney(t.cnssSalariale + t.cnssPatronale, currency)}
        </span>
      </div>

      {editLine != null && <LineEditor line={lines[editLine]} bareme={parametresDeLaLigne(lines[editLine], p)} onClose={() => setEditLine(null)} onSave={(g, d) => saveLine(editLine, g, d)} />}
      {factureOuverte && <FactureDeLaDirection membre={factureOuverte} mois={run.period} onClose={() => setFactureOuverte(null)} />}
    </Modal>
  );
}

function LineEditor({ line, bareme, onClose, onSave }: { line: PayrollLine; bareme: PayrollParameters; onClose: () => void; onSave: (g: PayGains, d: PayDeductions) => void }) {
  const { currency } = useBranch();
  const [g, setG] = useState({
    base: String(line.gains.base), heuresSup: String(line.gains.heuresSup), prime: String(line.gains.prime),
    pourboires: String(line.gains.pourboires), commission: String(line.gains.commission), indemnites: String(line.gains.indemnites),
  });
  const [d, setD] = useState({
    avance: String(line.deductions.avance), autresRetenues: String(line.deductions.autresRetenues),
    retenuePret: String(line.deductions.retenuePret ?? 0),
    retenueCompteCourant: String(line.deductions.retenueCompteCourant ?? 0),
  });
  const gains: PayGains = { base: digits(g.base), heuresSup: digits(g.heuresSup), prime: digits(g.prime), pourboires: digits(g.pourboires), commission: digits(g.commission), indemnites: digits(g.indemnites) };
  /* LE CHAMP DU PRÊT n'existe que sur une ligne qui en porte un : les runs
     d'avant gardent leur retenue de prêt dans « autre retenue ». */
  const aUnPret = line.pret != null || (line.deductions.retenuePret ?? 0) > 0;
  const deductions: PayDeductions = {
    avance: digits(d.avance), autresRetenues: digits(d.autresRetenues),
    ...(line.deductions.retenuePret != null || aUnPret ? { retenuePret: digits(d.retenuePret) } : {}),
    ...(line.deductions.retenueCompteCourant != null ? { retenueCompteCourant: digits(d.retenueCompteCourant) } : {}),
  };
  /* L'aperçu calcule avec les MÊMES barèmes que l'enregistrement (ceux en vigueur
     pour la période du run) — avec la graine, il mentait dès que le comptable
     ajustait un taux : l'écran annonçait un net différent de celui sauvegardé. */
  const preview = computePay(gains, deductions, bareme);

  /* ══ LA RETENUE DU PRÊT SE CORRIGE, SOUS DEUX BORNES — 18 septembre ═══
     Automatique et modifiable (arbitrage ③) : un mois difficile se règle ici.
     Le plafond se rejuge sur le net DE CETTE LIGNE telle qu'on la corrige,
     avant la retenue du prêt : baisser le salaire du mois baisse aussi ce
     qu'on peut retenir. Réduire n'efface rien, le reste dû baisse moins et
     le prêt dure d'autant. */
  const retenuePret = deductions.retenuePret ?? 0;
  const plafondPret = aUnPret
    ? plafondDeLaRetenue(computePay(gains, { ...deductions, retenuePret: 0 }, bareme).net, bareme)
    : null;
  const resteAvant = line.pret?.resteAvantXof;
  const refusPret = !aUnPret ? ''
    : resteAvant != null && retenuePret > resteAvant
      ? `Plus que ce qui reste dû sur le prêt (${fmtMoney(resteAvant, currency)}).`
      : plafondPret != null && retenuePret > plafondPret
        ? `Au-delà du plafond de la Maison sur ce mois : ${fmtMoney(plafondPret, currency)} au plus.`
        : '';
  const ecartPret = line.pret ? Math.max(0, line.pret.prevuXof - retenuePret) : 0;

  const F = (label: string, key: keyof typeof g) => (
    <Field label={label}><Input inputMode="numeric" value={g[key]} onChange={(e) => setG({ ...g, [key]: e.target.value })} /></Field>
  );
  return (
    <Modal title={`Ligne · ${line.name}`} onClose={onClose} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* D'OÙ VIENNENT LES CHIFFRES (14 octobre 2026) : ce que le run a repris
            seul. Corriger un montant ici ne touche pas à ce qui a été inscrit. */}
        {(line.origines?.length ?? 0) > 0 && (
          <div className="mnd-muted" style={{ fontSize: 13, display: 'grid', gap: 2 }}>
            <div className="tre-sec-label">Repris seul dans le run</div>
            {line.origines?.map((o, i) => (
              <div key={i}>{o.quoi === 'retenue' ? '− ' : '+ '}{o.libelle} · {fmtMoney(o.montantXof, currency)}</div>
            ))}
            <div>Heures supplémentaires : à saisir ici, aucun taux n’est réglé.</div>
          </div>
        )}
        <div className="tre-sec-label">Gains (F CFA)</div>
        <div className="tr-grid tr-grid--3">
          {F('Salaire de base', 'base')}{F('Heures sup.', 'heuresSup')}{F('Prime', 'prime')}
          {F('Pourboires', 'pourboires')}{F('Commission', 'commission')}{F('Indemnités', 'indemnites')}
        </div>
        <div className="tre-sec-label">Retenues (F CFA)</div>
        <div className="tr-grid tr-grid--2">
          <Field label="Avance sur salaire"><Input inputMode="numeric" value={d.avance} onChange={(e) => setD({ ...d, avance: e.target.value })} /></Field>
          <Field label="Autre retenue"><Input inputMode="numeric" value={d.autresRetenues} onChange={(e) => setD({ ...d, autresRetenues: e.target.value })} /></Field>
        {line.deductions.retenueCompteCourant != null && (
          <Field label="Compte courant d’associé (F CFA)">
            <Input inputMode="numeric" value={d.retenueCompteCourant} onChange={(e) => setD({ ...d, retenueCompteCourant: e.target.value })} />
          </Field>
        )}
        </div>
        {aUnPret && (
          <>
            <Field label="Remboursement de prêt">
              <Input inputMode="numeric" value={d.retenuePret} onChange={(e) => setD({ ...d, retenuePret: e.target.value })} />
            </Field>
            <div className="mnd-muted" style={{ fontSize: 11.5, lineHeight: 1.6, marginTop: -6 }}>
              {line.pret && (
                <>
                  Prévu ce mois : <b>{fmtMoney(line.pret.prevuXof, currency)}</b>
                  {line.pret.partPct ? `, ${line.pret.partPct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % du salaire de base` : ''}.{' '}
                </>
              )}
              {plafondPret != null
                ? <>Plafond du mois : {fmtMoney(plafondPret, currency)}.{' '}</>
                : <>Plafond non fixé : à régler avec le comptable dans les Paramètres de paie.{' '}</>}
              {resteAvant != null && (
                <>Reste dû après ce bulletin : <b>{fmtMoney(Math.max(0, resteAvant - retenuePret), currency)}</b>.</>
              )}
              {ecartPret > 0 && !refusPret && (
                <div style={{ color: 'var(--color-copper)', marginTop: 3 }}>
                  {fmtMoney(ecartPret, currency)} de moins que prévu : l’écart se reporte à la fin du prêt,
                  qui durera d’autant. Rien n’est effacé.
                </div>
              )}
              {refusPret && <div style={{ color: 'var(--trf-error, #96412E)', marginTop: 3 }}>{refusPret}</div>}
            </div>
          </>
        )}
        <div className="tre-pay-recap">
          <div className="tre-pay-recap__line"><span className="mnd-muted">Brut</span><span>{fmtMoney(preview.brut, currency)}</span></div>
          <div className="tre-pay-recap__line"><span className="mnd-muted">CNSS · ITS</span><span>− {fmtMoney(preview.cnssSalariale + preview.its, currency)}</span></div>
          <div className="tre-pay-recap__line tre-pay-recap__reste"><span>Net à payer</span><span>{fmtMoney(preview.net, currency)}</span></div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="copper" style={{ flex: 1 }} disabled={!!refusPret} onClick={() => onSave(gains, deductions)}>Enregistrer la ligne</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ═══════════════ Paramètres de paie (barèmes) ═══════════════ */
export function PaieParametres() {
  const [versions] = usePayrollParameters();
  const p = versions[versions.length - 1] ?? PAYROLL_PARAMETERS_SEED;
  const patch = (up: Partial<PayrollParameters>) =>
    payrollParametersStore.set((prev) => {
      const list = prev.length ? [...prev] : [PAYROLL_PARAMETERS_SEED];
      list[list.length - 1] = { ...list[list.length - 1], ...up };
      return list;
    });
  const setBracket = (i: number, field: keyof ItsBracket, v: string) =>
    patch({ its: p.its.map((b, j) => (j === i ? { ...b, [field]: field === 'upTo' ? (v === '' ? null : digits(v)) : Number(v) } : b)) });
  const resetSeed = async () => {
    if (!await demande({
      quoi: 'Barèmes de la paie',
      titre: 'Rétablir les barèmes de départ ?',
      dit: 'Les taux de cotisation et les tranches d’impôt reprennent les valeurs livrées avec Le Trône.',
      scelle: 'Vos barèmes actuels seront remplacés. Notez-les si vous y tenez.',
      accepter: 'Rétablir les barèmes',
      refuser: 'Garder les miens',
      dur: true,
    })) return;
    payrollParametersStore.set(() => [{ ...PAYROLL_PARAMETERS_SEED, its: PAYROLL_PARAMETERS_SEED.its.map((b) => ({ ...b })) }]);
  };
  const cnssActif = cnssEstActive(p);
  const itsActif = itsEstActif(p);

  const num = (label: string, key: 'cnssSalarialePct' | 'cnssPatronalePensionPct' | 'cnssPatronaleFamillePct' | 'cnssPatronaleRisquePct' | 'congesJoursParMois', suffix: string) => (
    <Field label={label}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Input type="number" step="0.1" value={String(p[key])} onChange={(e) => patch({ [key]: Number(e.target.value) } as Partial<PayrollParameters>)} style={{ maxWidth: 120 }} />
        <span className="mnd-muted" style={{ fontSize: 12 }}>{suffix}</span>
      </div>
    </Field>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="tre-inline-note"><span className="mark">!</span><span><b>Barèmes à faire valider par votre comptable avant le premier run réel.</b> Valeurs de départ issues de la réglementation béninoise, à confirmer.</span></div>

      <Card style={{ padding: '20px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
          <div className="tre-sec-label">CNSS · pension & prestations</div>
          {/* L'INTERRUPTEUR, PAS LA MISE À ZÉRO DES TAUX. Effacer les taux
              perdrait des chiffres qu'il faudrait retrouver le jour de la
              déclaration ; l'interrupteur les garde intacts et éteint le
              calcul. Les deux parts s'éteignent ensemble — on ne déclare pas
              à moitié. */}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={cnssActif}
              onChange={(e) => patch({ cnssActive: e.target.checked })}
              style={{ width: 16, height: 16, accentColor: 'var(--color-copper)', cursor: 'pointer' }}
            />
            <span>{cnssActif ? 'CNSS appliquée' : 'CNSS suspendue'}</span>
          </label>
        </div>

        {!cnssActif && (
          <div className="tre-inline-note" style={{ marginBottom: 14 }}>
            <span className="mark">!</span>
            <span>
              <b>Aucune cotisation n'est retenue ni due</b> tant que cet interrupteur est éteint, ni part
              salariale, ni part patronale, sur les bulletins comme dans le coût employeur. Les taux ci-dessous
              sont conservés : le jour où les employés seront déclarés, il suffira de rallumer.
            </span>
          </div>
        )}

        <div className="tr-grid tr-grid--2" style={cnssActif ? undefined : { opacity: 0.45 }}>
          {num('Part salariale (pension)', 'cnssSalarialePct', '% du brut')}
          {num('Part patronale · pension', 'cnssPatronalePensionPct', '% du brut')}
          {num('Part patronale · prestations familiales', 'cnssPatronaleFamillePct', '% du brut')}
          {num('Part patronale · risques professionnels', 'cnssPatronaleRisquePct', '% (1–4)')}
        </div>
      </Card>

      <Card style={{ padding: '20px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
          <div className="tre-sec-label">ITS · barème progressif (mensuel, sur le brut)</div>
          {/* SON PROPRE INTERRUPTEUR. L'ITS est un IMPÔT, la CNSS une
              cotisation : rien ne lie leur sort, et un interrupteur commun
              ferait tomber l'un en croyant éteindre l'autre. */}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={itsActif}
              onChange={(e) => patch({ itsActive: e.target.checked })}
              style={{ width: 16, height: 16, accentColor: 'var(--color-copper)', cursor: 'pointer' }}
            />
            <span>{itsActif ? 'ITS appliqué' : 'ITS suspendu'}</span>
          </label>
        </div>

        {!itsActif && (
          <div className="tre-inline-note" style={{ marginBottom: 14 }}>
            <span className="mark">!</span>
            <span>
              <b>Aucun impôt n'est retenu</b> tant que cet interrupteur est éteint, le bulletin le dit en
              toutes lettres (« suspendu, non appliqué »), pour qu'un zéro ne se lise pas comme un oubli.
              Le barème ci-dessous est conservé.
            </span>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, ...(itsActif ? {} : { opacity: 0.45 }) }}>
          {p.its.map((b, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="mnd-muted" style={{ fontSize: 12, width: 70, flex: 'none' }}>Tranche {i + 1}</span>
              <Field label="Jusqu’à (F CFA)"><Input inputMode="numeric" value={b.upTo == null ? '' : String(b.upTo)} placeholder="au-delà" onChange={(e) => setBracket(i, 'upTo', e.target.value)} /></Field>
              <Field label="Taux %"><Input type="number" step="1" value={String(b.rate)} onChange={(e) => setBracket(i, 'rate', e.target.value)} style={{ maxWidth: 100 }} /></Field>
            </div>
          ))}
        </div>
      </Card>

      {/* ══ LE PLAFOND DES RETENUES DE PRÊT — 18 septembre 2026 ═════════
          Arbitrage ④ : « sur le net, fixé une fois avec le comptable ». VIDE
          TANT QU'IL NE L'EST PAS : le Trône ne propose aucun chiffre, il dit
          seulement que la borne manque. */}
      <Card style={{ padding: '20px 22px' }}>
        <div className="tre-sec-label" style={{ marginBottom: 14 }}>Prêts à l’équipe · plafond des retenues</div>
        <Field label="Une retenue de prêt ne dépasse jamais">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Input
              type="number" step="1" min="1" max="100"
              value={p.plafondRetenuePretPct != null ? String(p.plafondRetenuePretPct) : ''}
              placeholder="à fixer"
              onChange={(e) => {
                const v = e.target.value.trim();
                const n = Number(v.replace(',', '.'));
                patch({ plafondRetenuePretPct: v === '' || !(n > 0) ? undefined : Math.min(100, n) });
              }}
              style={{ maxWidth: 120 }}
            />
            <span className="mnd-muted" style={{ fontSize: 12 }}>% du net du mois, avant elle</span>
          </div>
        </Field>
        <div className="mnd-muted" style={{ fontSize: 11.5, lineHeight: 1.6, marginTop: 8 }}>
          {p.plafondRetenuePretPct != null
            ? <>Au-delà, le formulaire du prêt refuse ; sur un bulletin, le Trône propose le plafond et reporte
              l’écart à la fin du prêt.</>
            : <><b>Pas encore fixé.</b> Aucune retenue de prêt n’est bornée tant que ce taux manque. Le droit du
              travail encadre les retenues sur salaire : fixez-le avec votre comptable.</>}
        </div>
      </Card>

      {/* ══ LES FRAIS D'ENVOI MOBILE MONEY — 5 novembre 2026, la paie du 5 ══
          « La Maison MND ne supporte pas les frais Momo » (Yéman) : ils sont
          retirés du montant envoyé et le bulletin les montre. VIDES TANT QUE
          LE TARIF N'EST PAS CONNU : le Trône n'invente aucun chiffre, et le
          montant envoyé reste le net. */}
      <Card style={{ padding: '20px 22px' }}>
        <div className="tre-sec-label" style={{ marginBottom: 14 }}>Frais d’envoi mobile money · retirés du montant envoyé</div>
        <div className="tr-grid tr-grid--2">
          {(['MTN', 'Moov'] as const).map((v) => (
            <Field key={v} label={v === 'MTN' ? 'Frais par envoi MTN (portail MTN)' : 'Frais par envoi Moov (FedaPay)'}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Input
                  inputMode="numeric"
                  value={p.fraisParEnvoiXof?.[v] != null ? String(p.fraisParEnvoiXof[v]) : ''}
                  placeholder="à renseigner"
                  onChange={(e) => {
                    const t = e.target.value.trim();
                    const suivant = { ...(p.fraisParEnvoiXof ?? {}) };
                    if (t === '') delete suivant[v]; else suivant[v] = digits(t);
                    patch({ fraisParEnvoiXof: Object.keys(suivant).length ? suivant : undefined });
                  }}
                  style={{ maxWidth: 140 }}
                />
                <span className="mnd-muted" style={{ fontSize: 12 }}>F par envoi</span>
              </div>
            </Field>
          ))}
        </div>
        <div className="mnd-muted" style={{ fontSize: 11.5, lineHeight: 1.6, marginTop: 8 }}>
          {p.fraisParEnvoiXof?.MTN != null || p.fraisParEnvoiXof?.Moov != null
            ? <>Chaque bulletin déposé dans Mon espace porte la ligne « Frais d’envoi MoMo » et le montant qui arrive sur le téléphone. Un tarif changé compte au dépôt suivant.</>
            : <><b>À renseigner.</b> Tant que le tarif manque, le montant envoyé est le net : la Maison paie les frais.</>}
        </div>
      </Card>

      <Card style={{ padding: '20px 22px' }}>
        <div className="tre-sec-label" style={{ marginBottom: 14 }}>Congés payés</div>
        <div className="tr-grid tr-grid--2">{num('Acquisition', 'congesJoursParMois', 'jours ouvrables / mois de service')}</div>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <span className="mnd-muted" style={{ fontSize: 11.5 }}>Date d’effet : {p.effectiveFrom}. Les runs choisissent la version applicable au mois.</span>
        <Button variant="ghost" size="sm" onClick={resetSeed}>Rétablir les valeurs de départ</Button>
      </div>
    </div>
  );
}
