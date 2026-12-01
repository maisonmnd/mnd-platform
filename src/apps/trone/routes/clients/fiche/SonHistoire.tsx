/* ══ SON HISTOIRE, À L'ÉCRAN · 1er décembre 2026 ═══════════════════════════
   La prochaine action, lot 2, choix C11. La règle est pure
   (`shared/histoire-pur.ts`) ; ici, on lui tend ce que les magasins savent
   d'elle, dit en clair, et on dessine. Ce qui ne porte pas sa fiche (une
   consultation en ligne, une visio, un message d'un numéro jamais rattaché) se
   reconnaît à son numéro, par la règle de la recherche (`memeNumero`) ; ce qui
   porte la fiche d'une autre ne vient jamais ici.

   Elle remplace l'historique du carnet (six passages), la liste des
   rendez-vous à venir et le journal « Ce qu'on sait d'elle » de l'ancien
   Aperçu : rien ne s'y perd, tout s'y range par date. */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBranch } from '../../../../../shared/branches';
import { useInvoices, invoiceResteXof, type Invoice } from '../../../../../shared/finance';
import { useServices, type Service } from '../../../../../shared/catalog';
import { useFil, notesDeLaCliente } from '../../../../../shared/fil';
import { useMessagesWa } from '../../../../../shared/conversations';
import { useDemandes } from '../../../../../shared/demandes';
import { consultationsQueueStore } from '../../../../../shared/bridges';
import { useStore } from '../../../../../shared/store';
import { supabase } from '../../../../../shared/supabase';
import { noteDeLaMaison, type Appointment } from '../../../../../shared/agenda';
import type { Client } from '../../../../../shared/clients';
import { chiffresInternationaux, coeurDuNumero, memeNumero } from '../../../../../shared/recherche-des-clientes-pur';
import {
  FILTRES_DE_L_HISTOIRE, PAR_PAGE_DE_L_HISTOIRE, compteParFiltre, filtreLHistoire, histoireDe,
  type Evenement, type FiltreDeLHistoire, type VisioDeLHistoire,
} from '../../../../../shared/histoire-pur';
import { apptDueXof, apptLabelDit, libelleDit, todayISO } from '../_shared';

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 29 nov. », et l'année dès qu'elle n'est pas la nôtre. */
const jourCourt = (jour: string, aujourdhui: string): string => {
  const [a, m, j] = jour.split('-').map(Number);
  if (!a || !m || !j) return jour;
  return `${j} ${MOIS[m - 1]}${String(a) !== aujourdhui.slice(0, 4) ? ` ${a}` : ''}`;
};

/** SES VISIOS : la table `visios` ne porte que le nom et le numéro. On la lit
    à son numéro (ses deux écritures béninoises), en lecture seule ; une table
    absente ou une colonne qui manque ne casse rien. */
function useSesVisios(numeros: readonly (string | undefined)[]): VisioDeLHistoire[] {
  const [visios, setVisios] = useState<VisioDeLHistoire[]>([]);
  const cle = numeros.filter(Boolean).join('|');
  useEffect(() => {
    if (!supabase || !cle) { setVisios([]); return undefined; }
    const candidats = new Set<string>();
    for (const n of cle.split('|')) {
      const inter = chiffresInternationaux(n);
      if (!inter) continue;
      candidats.add(`+${inter}`);
      const coeur = coeurDuNumero(n);
      if (inter.startsWith('229') && coeur.length === 8) { candidats.add(`+229${coeur}`); candidats.add(`+22901${coeur}`); }
    }
    if (candidats.size === 0) { setVisios([]); return undefined; }
    let vivant = true;
    const lis = (colonnes: string) => supabase!.from('visios').select(colonnes)
      .in('telephone', [...candidats]).order('debut', { ascending: false }).limit(40);
    void (async () => {
      let { data, error } = await lis('id, debut, statut, rdv_id, resume');
      if (error && /column/i.test(error.message)) ({ data, error } = await lis('id, debut, statut, resume'));
      if (!vivant || error) return;
      setVisios(((data ?? []) as unknown as Record<string, unknown>[]).map((l) => ({
        id: String(l.id),
        debut: String(l.debut),
        statut: String(l.statut ?? ''),
        rdvId: typeof l.rdv_id === 'string' && l.rdv_id ? l.rdv_id : null,
        suite: l.resume && typeof l.resume === 'object' ? String((l.resume as { suite?: unknown }).suite ?? '') || undefined : undefined,
      })));
    })();
    return () => { vivant = false; };
  }, [cle]);
  return visios;
}

export function SonHistoire({
  client, appts, byId, monMail, onOuvrirRdv, onReprendreNote, onEffacerNote,
}: {
  client: Client;
  /** Ses rendez-vous, tous statuts. */
  appts: readonly Appointment[];
  byId: Map<string, Service>;
  monMail: string;
  onOuvrirRdv: (rdvId: string) => void;
  onReprendreNote: (noteId: string) => void;
  onEffacerNote: (noteId: string) => void;
}) {
  const navigate = useNavigate();
  const { branch } = useBranch();
  const [invoices] = useInvoices();
  const [services] = useServices();
  const [tousFil] = useFil();
  const [messages] = useMessagesWa();
  const [demandes] = useDemandes();
  const [consultations] = useStore(consultationsQueueStore);
  const numeros = [client.phone, client.phone2];
  const visios = useSesVisios(numeros);
  const aujourdhui = todayISO();
  const [filtre, setFiltre] = useState<FiltreDeLHistoire>('tout');
  const [combien, setCombien] = useState(PAR_PAGE_DE_L_HISTOIRE);
  useEffect(() => { setFiltre('tout'); setCombien(PAR_PAGE_DE_L_HISTOIRE); }, [client.id]);

  const sonNumero = (n: string | undefined | null) =>
    !!n && (memeNumero(n, client.phone) || (!!client.phone2 && memeNumero(n, client.phone2)));

  const evenements = useMemo<Evenement[]>(() => {
    const sesRdv = new Set(appts.map((a) => a.id));
    const rdvDeLaFacture = new Map<string, string>();
    for (const a of appts) {
      if (a.invoiceId) rdvDeLaFacture.set(a.invoiceId, a.id);
      for (const p of a.payments ?? []) if (p.invoiceId) rdvDeLaFacture.set(p.invoiceId, a.id);
    }
    const sesPieces = invoices.filter((o) => o.clientId === client.id);
    const pieceParId = new Map(invoices.map((o) => [o.id, o] as const));
    const quoi = (o: Invoice) => {
      const ls = (o.lines ?? []).map((l) => (l.label ?? '').trim()).filter(Boolean).map((l) => libelleDit(l, services));
      return ls.length <= 1 ? (ls[0] ?? '') : `${ls[0]} et ${ls.length - 1} autre${ls.length > 2 ? 's' : ''}`;
    };
    return histoireDe({
      aujourdhui,
      rdvs: appts.map((a) => {
        const f = a.invoiceId ? pieceParId.get(a.invoiceId) : undefined;
        return {
          id: a.id, date: a.date, time: a.time, status: a.status,
          soin: apptLabelDit(a, byId), maitre: (a.master ?? '').trim() || undefined,
          note: noteDeLaMaison(a.note),
          reste: a.status === 'honoré' && apptDueXof(a, byId) > 0,
          facture: f ? { id: f.id, number: f.number } : undefined,
          serie: a.seriesIndex && a.seriesTotal ? { index: a.seriesIndex, total: a.seriesTotal } : undefined,
        };
      }),
      pieces: sesPieces.map((o) => {
        const rdvId = o.apptId && sesRdv.has(o.apptId) ? o.apptId : rdvDeLaFacture.get(o.id);
        return {
          id: o.id, kind: o.kind, number: o.number, date: o.date, status: o.status, quoi: quoi(o),
          rdvId: rdvId && sesRdv.has(rdvId) ? rdvId : undefined,
          reste: o.kind === 'facture' && invoiceResteXof(o) > 0,
        };
      }),
      notes: notesDeLaCliente(tousFil, branch.id, client.id)
        .filter((n) => (n.texte ?? '').trim() !== '')
        .map((n) => ({
          id: n.id, at: n.at, auteur: n.auteurNom, texte: n.texte,
          mienne: !!monMail && n.auteurMail.trim().toLowerCase() === monMail,
        })),
      messages: messages
        .filter((m) => (m.clientId ? m.clientId === client.id : sonNumero(m.numero)))
        .map((m) => ({ quand: m.quand, sens: m.sens, numero: m.numero, texte: (m.texte ?? '').trim() || (m.piece ? 'Une pièce jointe' : '') })),
      demandes: demandes
        .filter((d) => d.branchId === branch.id && (d.clientId ? d.clientId === client.id : sonNumero(d.telephone)))
        .map((d) => ({ id: d.id, createdAt: d.createdAt, source: d.source, besoin: d.besoin, page: d.page, mot: d.mot, statut: d.statut })),
      consultations: consultations
        .filter((c) => (!c.branchId || c.branchId === branch.id) && sonNumero(c.client?.phone))
        .map((c) => ({ id: c.id, createdAt: c.createdAt, parcours: c.parcours, status: c.status, modalite: c.modalite })),
      visios,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appts, byId, invoices, services, tousFil, messages, demandes, consultations, visios, client.id, client.phone, client.phone2, branch.id, monMail, aujourdhui]);

  const compte = compteParFiltre(evenements);
  const vus = filtreLHistoire(evenements, filtre);
  const montres = vus.slice(0, combien);

  const ouvre = (e: Evenement) => {
    if (e.vers.rdvId) onOuvrirRdv(e.vers.rdvId);
    else if (e.vers.noteId) { if (e.mienne) onReprendreNote(e.vers.noteId); else navigate('/fil'); }
    else if (e.vers.adresse) navigate(e.vers.adresse);
  };

  return (
    <section className="trv-lafiche-carte trv-histoire" id="fiche-histoire" aria-label="Son histoire">
      <div className="trv-histoire__tete">
        <span className="trv-sur">Son histoire</span>
        <div className="trv-puces" role="group" aria-label="Filtrer son histoire">
          {FILTRES_DE_L_HISTOIRE.map((f) => (
            <button
              key={f.cle}
              type="button"
              aria-pressed={filtre === f.cle}
              onClick={() => { setFiltre(f.cle); setCombien(PAR_PAGE_DE_L_HISTOIRE); }}
            >
              {f.dit}{compte[f.cle] > 0 && f.cle !== 'tout' ? <span className="trv-puces__n">{compte[f.cle]}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {montres.length === 0 && (
        <p className="trv-histoire__vide">{filtre === 'tout' ? 'Rien encore dans son histoire.' : 'Rien sous cette puce.'}</p>
      )}
      <div className="trv-histoire__liste">
        {montres.map((e) => (
          <div key={e.cle} className={`trv-ev trv-ev--${e.sorte}${e.aVenir ? ' is-avenir' : ''}`}>
            <button type="button" className="trv-ev__ouvre" onClick={() => ouvre(e)} title={e.vers.rdvId ? 'Ouvrir ce rendez-vous' : e.mienne ? 'Reprendre cette note' : 'Ouvrir'}>
              <span className="trv-ev__d">{jourCourt(e.jour, aujourdhui)}</span>
              <span className="trv-ev__k">{e.genre}</span>
              <span className="trv-ev__c">
                <span className="trv-ev__t">{e.titre}</span>
                {e.detail && <small>{e.detail}</small>}
              </span>
            </button>
            {(e.second || e.mienne) && (
              <span className="trv-ev__gestes">
                {e.second && (
                  <button type="button" className="trc-note__geste" onClick={() => navigate(e.second!.adresse)}>{e.second.libelle}</button>
                )}
                {e.mienne && e.vers.noteId && (
                  <>
                    <button type="button" className="trc-note__geste" onClick={() => onReprendreNote(e.vers.noteId!)}>Modifier</button>
                    <button type="button" className="trc-note__geste" onClick={() => onEffacerNote(e.vers.noteId!)}>Effacer</button>
                  </>
                )}
              </span>
            )}
          </div>
        ))}
      </div>
      {vus.length > montres.length && (
        <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm trv-histoire__plus" onClick={() => setCombien((n) => n + PAR_PAGE_DE_L_HISTOIRE)}>
          Voir plus · {vus.length - montres.length}
        </button>
      )}
    </section>
  );
}
