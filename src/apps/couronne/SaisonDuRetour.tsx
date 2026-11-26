import { useSettings } from '../../shared/settings';
import { attentionDuRetour, carteDuRetour, saisonDite } from '../../shared/retour-au-pays-pur';
import { t } from './i18n';
import { todayIso, useClient } from './lib';

/* LA SAISON DU RETOUR AU PAYS, DANS MA COURONNE — 26 novembre 2026.

   « La diaspora, avant les fêtes » (audit du Trône, validé par Yéman). Une
   carte calme sur l'accueil, pendant la saison (du 10 décembre au 15 janvier,
   puis juillet et août, réglés au Trône), aux seules clientes qui vivent à
   l'étranger (le lieu du classement : le choix de son dossier, la ville de sa
   fiche, la marque diaspora, l'indicatif). Elle ouvre la réservation, où les
   places se lisent aux heures de Cotonou. Aucune remise, aucun prix ; une
   attention ne se dit que si la direction l'a écrite. Hors saison, ou pour une
   cliente de Cotonou : rien. */
export default function SaisonDuRetour({ onOpenBooking }: { onOpenBooking: () => void }) {
  const [reglages] = useSettings();
  const client = useClient();
  const saison = carteDuRetour(client, todayIso(), reglages.saisonDuRetour);
  if (!saison) return null;
  const attention = attentionDuRetour(reglages.saisonDuRetour);
  return (
    <div className="mc-fermeture" role="note">
      <span className="mc-fermeture__dot" aria-hidden="true" />
      <span className="mc-fermeture__txt">
        <span className="mc-fermeture__tag">{t('Le retour au pays')}</span>
        <b>{t('Vous rentrez à Cotonou {saison} ?', { saison: saisonDite(saison) })}</b>
        <span> {t('Vos places se réservent ici, aux heures de Cotonou.')}</span>
        {attention && <span> {attention}</span>}
        <button type="button" className="mc-cta mc-cta--quiet" style={{ marginTop: 10 }} onClick={onOpenBooking}>{t('Réserver ma place')}</button>
      </span>
    </div>
  );
}
