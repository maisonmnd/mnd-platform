import { useMemo } from 'react';
import { useAppointments } from '../../shared/agenda';
import { useBranch } from '../../shared/branches';
import { useServices } from '../../shared/catalog';
import { seanceDuDevis } from '../../shared/devis-lisible-pur';
import { visiblePourElle } from '../../shared/devis-de-la-cliente-pur';
import { libelleDit } from '../../shared/en-clair-pur';
import { useInvoices } from '../../shared/finance';
import { jourDeLaVenueDit, motsPourElle, programmeAMontrer, programmeDuDevis } from '../../shared/programme-du-devis-pur';
import { prix, t } from './i18n';

/* ══ « VOTRE PROGRAMME » — Rubis, lot 3a (18 décembre 2026) ═════════════════
   Le devis qu'elle a accepté, venue par venue : le jour, ce qui s'y fait, ce
   qu'elle y règle, et où elle en est. Le même calcul que la Facturation et sa
   fiche au Trône (shared/programme-du-devis-pur) : l'acompte compte d'abord
   sur la séance, le reste passe à la venue suivante.

   À LIRE SEULEMENT. Rien ne se règle ici : chaque venue se règle le jour même,
   par « Terminer et régler » ou à la Maison, au montant que relit le serveur.
   Les noms des soins passent par ses mots (`motsPourElle`). */
export default function VotreProgramme({ clientId }: { clientId: string }) {
  const { currency } = useBranch();
  const [invoices] = useInvoices();
  const [appts] = useAppointments();
  const [services] = useServices();
  const programmes = useMemo(() => {
    const siens = appts.filter((a) => a.clientId === clientId);
    const factures = invoices.filter((i) => i.kind === 'facture' && i.clientId === clientId);
    return invoices
      .filter((d) => d.kind === 'devis' && (d.forClientId ?? d.clientId) === clientId && visiblePourElle(d))
      .filter((d) => programmeAMontrer(d, !!seanceDuDevis(d, siens)))
      .map((d) => programmeDuDevis(d, { rdvs: siens, factures, nomDe: (l) => motsPourElle(libelleDit(l.label, services)) }))
      .filter((p): p is NonNullable<typeof p> => !!p && !p.fini)
      .slice(0, 2);
  }, [invoices, appts, services, clientId]);
  if (programmes.length === 0) return null;
  return (
    <div className="mc-stack" style={{ gap: 12, marginBottom: 12 }}>
      {programmes.map((p) => (
        <div key={p.devisId} className="mc-nextrdv mc-rituel">
          <div className="mc-nextrdv__row">
            <span className="mc-nextrdv__label">{t('Votre programme')}</span>
          </div>
          <div className="mc-rituel__ligne mc-nextrdv__when">
            <span>{t('Réglé')} · {prix(p.regleXof, currency)}</span>
            <span>{t('Reste')} · {prix(p.resteXof, currency)}</span>
          </div>
          {p.acompteXof > 0 && (
            <p className="mc-nextrdv__when mc-rituel__texte">{t('Acompte reçu')} · {prix(p.acompteXof, currency)}</p>
          )}
          {p.venues.map((v) => (
            <div key={v.semaine}>
              <div className="mc-rituel__ligne mc-nextrdv__when">
                <span>
                  {v.semaine === 0 ? t('Votre séance') : v.autreJour ? t('Un autre jour') : t('Semaine {n}', { n: v.semaine })}
                  {' · '}
                  {t(jourDeLaVenueDit(v))}
                </span>
                <span>
                  {v.etat === 'reglee' ? t('Réglée') : v.etat === 'comprise' ? t('Comprise')
                    : v.aPayerXof > 0 ? prix(v.resteXof || v.aPayerXof, currency) : t('Déjà réglée')}
                </span>
              </div>
              {v.soins.length > 0 && (
                <p className="mc-nextrdv__when mc-rituel__texte">{v.soins.join(' · ')}</p>
              )}
            </div>
          ))}
          <p className="mc-nextrdv__when mc-rituel__texte">
            {t('Chaque venue se règle le jour même.')}
          </p>
        </div>
      ))}
    </div>
  );
}
