import { useMemo } from 'react';
import type { Appointment } from '../../../../shared/agenda';
import { useServices } from '../../../../shared/catalog';
import { jourSansAnnee, seanceDuDevis } from '../../../../shared/devis-lisible-pur';
import { libelleDit } from '../../../../shared/en-clair-pur';
import type { Invoice } from '../../../../shared/finance';
import {
  jourDeLaVenueDit, programmeAMontrer, programmeDuDevis, type ProgrammeDuDevis,
} from '../../../../shared/programme-du-devis-pur';
import './son-programme.css';

/* « SON PROGRAMME » — Rubis, lot 3a (18 décembre 2026). Un devis accepté se lit
   venue par venue : le jour, ce qui s'y fait, ce qu'elle y règle, où elle en
   est. La Facturation (le devis ouvert) et sa fiche (ses programmes en cours)
   montrent le même calcul (shared/programme-du-devis-pur). Rien ne s'encaisse
   ici : chaque venue se règle par la Caisse, comme toute séance. */

function LeProgramme({ p, argent, onPoser }: { p: ProgrammeDuDevis; argent: (xof: number) => string; onPoser?: (semaine: number) => void }) {
  /* Une venue d'après se pose une fois la séance au Carnet (lot 3b). */
  const seancePosee = !!p.venues.find((v) => v.semaine === 0)?.rdvId;
  return (
    <>
      <div className="trv-prog__chiffres">
        <span><small>À payer</small><b>{argent(p.totalXof)}</b></span>
        <span><small>Réglé</small><b>{argent(p.regleXof)}</b></span>
        <span><small>Reste</small><b>{argent(p.resteXof)}</b></span>
      </div>
      {p.acompteXof > 0 ? (
        <p className="trv-prog__acompte">Acompte reçu {argent(p.acompteXof)}{p.acompteLe ? ` · ${jourSansAnnee(p.acompteLe)}` : ''}</p>
      ) : p.acompteAttenduXof > 0 ? (
        <p className="trv-prog__acompte">Acompte attendu {argent(p.acompteAttenduXof)}</p>
      ) : null}
      <ol className="trv-prog__venues">
        {p.venues.map((v) => (
          <li key={v.semaine} className={`trv-prog__venue is-${v.etat}${v === p.prochaine ? ' is-prochaine' : ''}`}>
            <span className="trv-prog__quand">{jourDeLaVenueDit(v)}</span>
            <span className="trv-prog__quoi">
              <b>{v.titre}</b>
              {v.soins.length > 0 && <small>{v.soins.join(' · ')}</small>}
            </span>
            <span className="trv-prog__prix">
              {v.aPayerXof > 0 && <b>{argent(v.aPayerXof)}</b>}
              {onPoser && seancePosee && v.semaine > 0 && v.etat === 'a-poser'
                ? <button type="button" className="trv-prog__poser" onClick={() => onPoser(v.semaine)}>Poser</button>
                : <small>{v.etatDit}</small>}
            </span>
          </li>
        ))}
      </ol>
      <p className="trv-prog__pied">{p.fini ? 'Tout est réglé.' : 'Chaque venue se règle à la Caisse, le jour même.'}</p>
    </>
  );
}

/** Le programme d'un devis ouvert dans la Facturation. Rien tant qu'elle n'a pas dit oui. */
export function SonProgramme({ d, rdvs, factures, argent, onPoser }: {
  d: Invoice;
  rdvs: readonly Appointment[];
  factures: readonly Invoice[];
  argent: (xof: number) => string;
  /** « Poser » une venue d'après (la Facturation) ; absent : le programme se lit seulement. */
  onPoser?: (semaine: number) => void;
}) {
  const [services] = useServices();
  const p = useMemo(() => {
    if (!programmeAMontrer(d, !!seanceDuDevis(d, rdvs))) return null;
    return programmeDuDevis(d, { rdvs, factures, nomDe: (l) => libelleDit(l.label, services) });
  }, [d, rdvs, factures, services]);
  if (!p) return null;
  return (
    <section className="trv-stk-bloc trv-prog" aria-label="Son programme">
      <span className="trv-stk-bloc__t">Son programme</span>
      <LeProgramme p={p} argent={argent} onPoser={onPoser} />
    </section>
  );
}

/** Sa fiche : ses programmes en cours (un devis accepté qui n'est pas fini). */
export function ProgrammesDeLaFiche({ clientId, devis, rdvs, factures, argent, onOuvrir }: {
  clientId: string;
  devis: readonly Invoice[];
  rdvs: readonly Appointment[];
  factures: readonly Invoice[];
  argent: (xof: number) => string;
  onOuvrir?: (d: Invoice) => void;
}) {
  const [services] = useServices();
  const ouverts = useMemo(() => devis
    .filter((d) => d.kind === 'devis' && (d.forClientId ?? d.clientId) === clientId)
    .filter((d) => programmeAMontrer(d, !!seanceDuDevis(d, rdvs)))
    .map((d) => ({ d, p: programmeDuDevis(d, { rdvs, factures, nomDe: (l) => libelleDit(l.label, services) }) }))
    .filter((x): x is { d: Invoice; p: ProgrammeDuDevis } => !!x.p && !x.p.fini)
    .sort((a, b) => b.d.date.localeCompare(a.d.date))
    .slice(0, 2), [devis, clientId, rdvs, factures, services]);
  if (!ouverts.length) return null;
  return (
    <div className="trv-prog trv-prog--fiche" aria-label="Son programme">
      {ouverts.map(({ d, p }) => (
        <section key={d.id} className="trv-prog__carte">
          <div className="trv-prog__tete">
            <span className="trv-prog__titre">Son programme · {p.numero}</span>
            {onOuvrir && <button type="button" className="trv-prog__lien" onClick={() => onOuvrir(d)}>Ouvrir le devis</button>}
          </div>
          <LeProgramme p={p} argent={argent} />
        </section>
      ))}
    </div>
  );
}
