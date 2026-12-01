/* ══ LES ANNULATIONS ET LES ABSENCES DU MOIS — 1er décembre 2026 ══════════
   Audit du Trône, B4 (« construis ») : « Le Bilan montre le taux et les
   francs perdus. » Un bloc à part du Bilan mensuel, qui ne touche à aucun
   de ses chiffres : il lit les rendez-vous de la Maison (sans les fiches
   d'essai), les range par motif (`shared/annulations-pur`) et dit, face au
   mois d'avant :
     · le taux d'annulation et le taux d'absence, sur les rendez-vous du
       mois (par la date du rendez-vous ; le mois en cours s'arrête à
       aujourd'hui, au jour du salon, et se compare au mois d'avant à jour
       égal, comme les tuiles du Bilan) ;
     · ce que le mois a perdu : le prix des rituels annulés ou manqués, tel
       que la Maison le calcule (`apptNetXof`, le catalogue courant), hors
       séances de formule, déjà payées. Rien n'est inventé ;
     · le détail par motif ; un clic ouvre les rendez-vous.
   Un report n'est pas une perte : il se compte à part.

   Les écarts se disent en POINTS (« +2,3 pts »), jamais en pour cent d'un
   pour cent. Le dessin reprend les tuiles et le classement de la Synthèse. */
import { useMemo, useState } from 'react';
import { useRdvsDeLaMaison } from '../../../../shared/essai';
import { useBranch } from '../../../../shared/branches';
import { useClients } from '../../../../shared/clients';
import { fmtMoney } from '../../../../shared/currency';
import { momentDuSalon } from '../../../../shared/calendrier';
import {
  NOM_DU_MOTIF, annulationsDuMois, motifDeLAnnulation, tauxDit, type MotifLu, type RdvDuBilan,
} from '../../../../shared/annulations-pur';
import { apptLabelDit, apptNetXof, useServicesById, DrillModal, type Drill } from '../clients/_shared';
import { Classement, Etincelle } from '../finances/SyntheseGraphes';
import { aJourEgal, borneDuMois } from '../finances/synthese-graphes-pur';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const nomDuMois = (mk: string) => `${MOIS[Number(mk.slice(5, 7)) - 1]} ${mk.slice(0, 4)}`;
/** « AAAA-MM » décalé de `n` mois, au calendrier (jamais l'horloge du poste). */
const moisPlus = (mk: string, n: number): string => {
  const t = Number(mk.slice(0, 4)) * 12 + Number(mk.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
/** L'écart de deux taux, en points, avec son signe. */
const pointsDits = (a: number | null, b: number | null): string | null => {
  if (a === null || b === null) return null;
  const p = Math.round((a - b) * 1000) / 10;
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toString().replace('.', ',')} pt${Math.abs(p) >= 2 ? 's' : ''}`;
};

export function LesAnnulationsDuMois({ mois }: { mois: string }) {
  const { branch, currency } = useBranch();
  const [appts] = useRdvsDeLaMaison();
  const [clients] = useClients();
  const byId = useServicesById();
  const [drill, setDrill] = useState<Drill | null>(null);
  const aujourdhui = momentDuSalon().jour;

  const d = useMemo(() => {
    const siens = appts.filter((a) => a.branchId === branch.id);
    const lus: (RdvDuBilan & { id: string })[] = siens.map((a) => ({
      id: a.id, date: a.date, status: a.status, annuleePar: a.annuleePar, annuleeLe: a.annuleeLe, absente: a.absente,
      aReprogrammerDepuis: a.aReprogrammerDepuis, placeLibereeLe: a.placeLibereeLe, reprogrammeDe: a.reprogrammeDe,
      netXof: a.status === 'annulé' ? apptNetXof(a, byId) : 0,
      couvert: !!a.coveredBySub,
    }));
    const borne = borneDuMois(mois, aujourdhui);
    const avantMk = moisPlus(mois, -1);
    const borneAvant = borne ? aJourEgal(avantMk, aujourdhui) : undefined;
    const ici = annulationsDuMois(lus, mois, borne);
    const avant = annulationsDuMois(lus, avantMk, borneAvant);
    /* Six mois jusqu'à celui-ci, pour l'étincelle des tuiles. */
    const fil = [5, 4, 3, 2, 1, 0].map((k) => {
      const mk = moisPlus(mois, -k);
      return annulationsDuMois(lus, mk, borneDuMois(mk, aujourdhui));
    });
    return { siens, borne, avantMk, borneAvant, ici, avant, fil };
  }, [appts, branch.id, byId, mois, aujourdhui]);

  const nomAvant = nomDuMois(d.avantMk);
  const vsAvant = d.borneAvant ? `${nomAvant}, à jour égal` : nomAvant;
  const nomDe = (id: string, nom?: string) => clients.find((c) => c.id === id)?.name ?? nom ?? 'Cliente';

  const ouvre = (nom: string) => {
    const motif = (Object.keys(NOM_DU_MOTIF) as MotifLu[]).find((m) => NOM_DU_MOTIF[m] === nom);
    if (!motif) return;
    const dedans = (iso?: string) => !!iso && iso.slice(0, 7) === mois && (!d.borne || iso.slice(0, 10) <= d.borne);
    const rows = d.siens
      .filter((a) => {
        const m = motifDeLAnnulation(a);
        if (motif === 'reportee') return (m === 'reportee' && dedans(a.date)) || (m !== 'reportee' && dedans(a.reprogrammeDe?.date));
        return m === motif && dedans(a.date);
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .map((a) => ({
        date: motif === 'reportee' && a.reprogrammeDe?.date && a.status !== 'annulé' ? a.reprogrammeDe.date : a.date,
        who: nomDe(a.clientId, a.clientName),
        sub: `${apptLabelDit(a, byId)}${a.time ? ` · ${a.time}` : ''}${motif === 'reportee' && a.status !== 'annulé' ? ` · repris le ${a.date.slice(8, 10)}/${a.date.slice(5, 7)}` : ''}`,
        amount: motif === 'reportee' || a.coveredBySub ? undefined : apptNetXof(a, byId),
      }));
    setDrill({ title: `${nom} · ${nomDuMois(mois)}`, sub: `${rows.length} rendez-vous`, rows, total: rows.reduce((s, r) => s + (r.amount ?? 0), 0) || undefined });
  };

  const tuiles: { cle: string; libelle: string; valeur: string; ecart: string | null; hausse: boolean | null; avant: string; extra: string; serie: number[] }[] = [
    {
      cle: 'annulation', libelle: 'Taux d’annulation', valeur: tauxDit(d.ici.tauxAnnulation),
      ecart: pointsDits(d.ici.tauxAnnulation, d.avant.tauxAnnulation),
      hausse: d.ici.tauxAnnulation === null || d.avant.tauxAnnulation === null ? null : d.ici.tauxAnnulation > d.avant.tauxAnnulation ? true : d.ici.tauxAnnulation < d.avant.tauxAnnulation ? false : null,
      avant: `${nomAvant} : ${tauxDit(d.avant.tauxAnnulation)}`,
      extra: `${d.ici.annules} sur ${d.ici.rdv} rendez-vous`,
      serie: d.fil.map((x) => Math.round((x.tauxAnnulation ?? 0) * 1000) / 10),
    },
    {
      cle: 'absence', libelle: 'Taux d’absence', valeur: tauxDit(d.ici.tauxAbsence),
      ecart: pointsDits(d.ici.tauxAbsence, d.avant.tauxAbsence),
      hausse: d.ici.tauxAbsence === null || d.avant.tauxAbsence === null ? null : d.ici.tauxAbsence > d.avant.tauxAbsence ? true : d.ici.tauxAbsence < d.avant.tauxAbsence ? false : null,
      avant: `${nomAvant} : ${tauxDit(d.avant.tauxAbsence)}`,
      extra: `${d.ici.absentes} absente${d.ici.absentes > 1 ? 's' : ''} sur ${d.ici.rdv} rendez-vous`,
      serie: d.fil.map((x) => Math.round((x.tauxAbsence ?? 0) * 1000) / 10),
    },
    {
      cle: 'perdu', libelle: 'Ce que le mois a perdu', valeur: fmtMoney(d.ici.perduXof, currency),
      ecart: d.avant.perduXof === 0 && d.ici.perduXof === 0 ? null : `${d.ici.perduXof >= d.avant.perduXof ? '+' : '−'}${fmtMoney(Math.abs(d.ici.perduXof - d.avant.perduXof), currency)}`,
      hausse: d.ici.perduXof > d.avant.perduXof ? true : d.ici.perduXof < d.avant.perduXof ? false : null,
      avant: `${nomAvant} : ${fmtMoney(d.avant.perduXof, currency)}`,
      extra: 'au catalogue, hors séances de formule',
      serie: d.fil.map((x) => x.perduXof),
    },
  ];

  return (
    <div className="trf-panel" style={{ marginTop: 18 }}>
      <div className="tsy-panneau__tete">
        <div className="trf-panel__title">Les annulations et les absences · {nomDuMois(mois)}</div>
        <span className="tsy-panneau__sous">
          Par la date du rendez-vous{d.borne ? ', à ce jour' : ''} · face à {vsAvant}
        </span>
      </div>
      <div className="tsy-rangee tsy-rangee--3" style={{ marginTop: 0 }}>
        {tuiles.map((t) => {
          /* Une hausse d'annulations, d'absences ou de pertes est mauvaise. */
          const etat = t.hausse === true ? 'mauvais' : t.hausse === false ? 'bon' : 'neutre';
          return (
            <div key={t.cle} className="tsy-tuile tsy-tuile--fixe">
              <div className="tsy-tuile__l">{t.libelle}</div>
              <div className="tsy-tuile__ligne">
                <span className={`tsy-pastille tsy-pastille--${etat}`} aria-hidden />
                <span className="tsy-tuile__v">{t.valeur}</span>
              </div>
              <div className={`tsy-tuile__ecart tsy-tuile__ecart--${etat}`}>
                {t.ecart === null ? 'rien à comparer' : `${t.ecart} vs ${vsAvant}`}
              </div>
              <div className="tsy-tuile__cmp">
                <span>{t.avant}</span>
                <span>{t.extra}</span>
              </div>
              <div className="tsy-tuile__pied">
                <Etincelle valeurs={t.serie} indexCourant={t.serie.length - 1} />
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 18 }}>
        <Classement
          lignes={d.ici.parMotif.map((l) => ({
            nom: NOM_DU_MOTIF[l.motif],
            valeur: l.n,
            dit: `${l.n} · ${l.motif === 'reportee' ? 'déplacé, rien de perdu' : fmtMoney(l.xof, currency)}`,
          }))}
          currency={currency}
          vide={`Aucune annulation ni absence en ${nomDuMois(mois)}.`}
          onOuvrir={ouvre}
        />
      </div>
      <div className="tsy-note">
        Les taux se rapportent aux {d.ici.rdv} rendez-vous du mois{d.borne ? ' à ce jour' : ''} ; un report ({d.ici.reportes}) n’y entre pas.
        {d.ici.parMotif.some((l) => l.motif === 'non-dit') ? ' « Sans motif dit » : annulés avant le 1er décembre 2026, ou par un chemin qui ne le demandait pas.' : ''}
        {' '}Un clic sur un motif ouvre ses rendez-vous.
      </div>
      {drill && <DrillModal drill={drill} onClose={() => setDrill(null)} />}
    </div>
  );
}
