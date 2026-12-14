import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHead } from '../_ui';
import { Button, Field, toast, demande } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { useClients, useFamilies } from '../../../../shared/clients';
import { holderOf } from '../../../../shared/accounts';
import { fmtMoney } from '../../../../shared/currency';
import { cheminDeLaConversation, numeroWa } from '../../../../shared/conversations';
import { appelDe } from '../../../../shared/civilite';
import { jourACotonou } from '../../../../shared/dernier-message-pur';
import {
  useCartesCadeaux, etatDeLaCarte, ETAT_DIT, objetDeLaCarte, messageDeLaCarte,
  type CarteCadeau, type EtatDeCarte,
} from '../../../../shared/cartes-cadeaux';
import { ClientPicker } from '../clients/_shared';
import { useEstDirection } from '../_vie';
import { marqueRemise, remplaceLeCode, prolonge, ecarte } from './cartes-actions';
import { VERS } from '../../../../shared/prochaine-action-pur';
import type { CarteNeuveDite } from './caisse/adresse-de-la-caisse-pur';
import { RattacherUneCarte } from './RattacherUneCarte';
import './vente.css';

/* ══ LES CARTES CADEAUX — 2 octobre 2026 ═════════════════════════════════
   Maquette « La carte cadeau en ligne », validée (« construis »).

   TOUTES LES CARTES AU MÊME ENDROIT, réglées en ligne ou à la Maison. Ce que
   la Maison doit encore en soins se lit d'un coup d'œil. Une commande du
   site (un geste, ou « je règle à la Maison ») arrive « à régler » ;
   l'encaisser fait naître son code. Une carte réglée attend d'être remise,
   puis la visite de sa bénéficiaire, où elle devient son avoir. */

const jour = (iso?: string): string =>
  iso ? new Date(iso.length > 10 ? iso : `${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const A_TRAITER: readonly EtatDeCarte[] = ['a-regler', 'a-envoyer', 'a-remettre', 'echue'];
/** CE QUE LA MAISON DOIT ENCORE EN SOINS : les cartes réglées que personne
    n'est encore venu dépenser. Une carte rattachée vit dans l'avoir de sa
    fiche, avec le reste de son compte. */
export const ENCORE_DUES: readonly EtatDeCarte[] = ['a-envoyer', 'a-remettre', 'attend-sa-visite'];

/* ── LES COMPTEURS, EXPORTÉS (27 octobre 2026, lot 3 de l'Assistant Maison) ──
   La vue « Offres et remises » lit les mêmes chiffres que cet écran : les
   états, ce qui est encore dû en soins, les cartes vendues. Un seul calcul,
   deux endroits qui le montrent. */
export type CompteDesCartes = {
  aRegler: number;
  aEnvoyerOuRemettre: number;
  attendentLeurVisite: number;
  surSaFiche: number;
  echues: number;
  /** Les cartes réglées (réglées en ligne, au comptoir, ou déjà rattachées), hors annulées. */
  vendues: number;
  /** Celles réglées dans le mois de `aujourdhui`, à l'heure de Cotonou. */
  venduesCeMois: number;
  encoreDuXof: number;
};

export function compteDesCartes(siennes: readonly CarteCadeau[], aujourdhui: string): CompteDesCartes {
  const mois = jourACotonou(aujourdhui).slice(0, 7);
  const c: CompteDesCartes = { aRegler: 0, aEnvoyerOuRemettre: 0, attendentLeurVisite: 0, surSaFiche: 0, echues: 0, vendues: 0, venduesCeMois: 0, encoreDuXof: 0 };
  for (const carte of siennes) {
    const e = etatDeLaCarte(carte, aujourdhui);
    if (e === 'a-regler') c.aRegler += 1;
    else if (e === 'a-envoyer' || e === 'a-remettre') c.aEnvoyerOuRemettre += 1;
    else if (e === 'attend-sa-visite') c.attendentLeurVisite += 1;
    else if (e === 'sur-sa-fiche') c.surSaFiche += 1;
    else if (e === 'echue') c.echues += 1;
    if (e !== 'a-regler' && e !== 'annulee') {
      c.vendues += 1;
      if (carte.payeLe && jourACotonou(carte.payeLe).slice(0, 7) === mois) c.venduesCeMois += 1;
    }
    if (ENCORE_DUES.includes(e)) c.encoreDuXof += carte.montantXof ?? 0;
  }
  return c;
}

/* ══ L'ARGENT D'UNE CARTE PASSE PAR LA VENTE DE LA CAISSE — 14 décembre 2026
   (les Portes du paiement, V5, écran E). Cet écran encaissait lui-même
   (montant, caisse et moyen tapés, ouverts à toute l'équipe). « Encaisser »
   ouvre désormais la vente (`/caisse?carte=<id>`), où le bloc « Le paiement »
   dit le moyen, la caisse du moyen, la date du jour, qui encaisse ; l'écrivain
   reste `encaisseLaCarte` (le crédit `idDuCredit`, idempotent). « Vendre une
   carte » ne demande plus que les mots de la carte (pour qui, de la part de
   qui, le numéro, la remise) et passe à la vente (`?carte=neuve`) : rien ne
   s'écrit avant l'encaissement, la carte naît avec son code. */
type CarteAVendre = CarteNeuveDite;

export default function CartesCadeaux() {
  const navigate = useNavigate();
  const { branch, currency } = useBranch();
  const [cartes] = useCartesCadeaux();
  const [clients] = useClients();
  const [families] = useFamilies();
  const estDirection = useEstDirection();
  const [vue, setVue] = useState<'traiter' | 'toutes'>('traiter');
  const [aVendre, setAVendre] = useState<CarteAVendre | null>(null);
  const [rattacher, setRattacher] = useState<{ clientId: string } | null>(null);
  const aujourdhui = new Date().toISOString();

  const siennes = useMemo(
    () => cartes.filter((c) => c.branchId === branch.id).sort((a, b) => (b.payeLe ?? b.creeLe).localeCompare(a.payeLe ?? a.creeLe)),
    [cartes, branch.id],
  );
  const etat = (c: CarteCadeau) => etatDeLaCarte(c, aujourdhui);
  const compte = (e: EtatDeCarte[]) => siennes.filter((c) => e.includes(etat(c))).length;
  /* Ce que la Maison doit encore en soins : le même compte que la vue
     « Offres et remises » de l'Assistant (`compteDesCartes`). */
  const encoreDu = compteDesCartes(siennes, aujourdhui).encoreDuXof;
  const liste = vue === 'traiter' ? siennes.filter((c) => A_TRAITER.includes(etat(c))) : siennes.filter((c) => etat(c) !== 'annulee');

  /** « Encaisser » une carte à régler : la vente de la Caisse, « Retour aux cartes cadeaux » ramène ici. */
  const ouvreEncaisser = (c: CarteCadeau) => navigate(VERS.encaisserLaCarte(c.id), { state: { retour: '/cartes-cadeaux' } });
  const vendre = () => setAVendre({ pour: '', de: '', telephone: '', remise: 'numerique' });
  /** « Vendre une carte » : ses mots partent dans l'état de la navigation ; la carte naît à l'encaissement. */
  const valideLaVente = () => {
    if (!aVendre) return;
    navigate(VERS.encaisserLaCarte('neuve'), { state: { retour: '/cartes-cadeaux', carte: aVendre } });
    setAVendre(null);
  };

  const ecrire = (c: CarteCadeau, avecLaCarte: boolean) => {
    const fiche = clients.find((x) => numeroWa(x.phone) === numeroWa(c.telephone));
    const appel = appelDe(fiche, c.de);
    const texte = avecLaCarte
      ? messageDeLaCarte(c, appel)
      : `Bonjour ${appel},\nmerci pour votre commande de carte cadeau pour ${c.pour || 'votre proche'}. Nous la préparons avec vous.`;
    const chemin = cheminDeLaConversation(c.telephone, texte);
    if (!chemin) { toast('Cette commande n’a pas de numéro.'); return; }
    navigate(chemin);
  };

  const ecarteLa = async (c: CarteCadeau) => {
    if (!await demande({
      quoi: 'Carte cadeau', titre: 'Écarter cette commande ?',
      dit: `La commande pour ${c.pour || '?'}, de la part de ${c.de || '?'}, sort du registre. Elle n’a jamais été réglée.`,
      accepter: 'Écarter', refuser: 'La garder',
    })) return;
    ecarte(c, 'Écartée au Trône');
    toast('Commande écartée.');
  };

  const remplace = async (c: CarteCadeau) => {
    if (!await demande({
      quoi: 'Carte cadeau', titre: 'Remplacer le code de cette carte ?',
      dit: `L’ancien code ${c.code ?? ''} ne vaudra plus rien. La carte garde son montant et sa date.`,
      suite: 'À faire quand une carte est perdue, ou que son code a circulé.',
      accepter: 'Remplacer le code', refuser: 'Garder', dur: true,
    })) return;
    toast(`Nouveau code : ${remplaceLeCode(c)}.`);
  };

  const fiche = rattacher ? clients.find((c) => c.id === rattacher.clientId) : undefined;

  return (
    <div className="tr-page trcc-page">
      <PageHead
        eyebrow="Vente & Caisse · ce que l’on offre"
        title="Les cartes cadeaux."
        actions={(
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button variant="ghost" size="sm" onClick={() => setRattacher({ clientId: '' })}>Rattacher une carte</Button>
            <Button variant="copper" size="sm" onClick={vendre}>Vendre une carte</Button>
          </div>
        )}
      />

      <div className="trcc-compte">
        <div><small>À régler</small><b>{compte(['a-regler'])}</b></div>
        <div className={compte(['a-envoyer', 'a-remettre']) > 0 ? 'est-vif' : ''}><small>À envoyer ou remettre</small><b>{compte(['a-envoyer', 'a-remettre'])}</b></div>
        <div><small>Attendent leur visite</small><b>{compte(['attend-sa-visite'])}</b></div>
        <div><small>Sur une fiche</small><b>{compte(['sur-sa-fiche'])}</b></div>
        <div><small>Encore dû en soins</small><b>{fmtMoney(encoreDu, currency)}</b></div>
      </div>

      <div className="trc-tabs" style={{ marginBottom: 12 }}>
        <button type="button" className={`trc-tab${vue === 'traiter' ? ' is-active' : ''}`} onClick={() => setVue('traiter')}>À traiter</button>
        <button type="button" className={`trc-tab${vue === 'toutes' ? ' is-active' : ''}`} onClick={() => setVue('toutes')}>Toutes</button>
      </div>

      {liste.length === 0 ? (
        <div className="trcc-vide">
          {vue === 'traiter'
            ? 'Rien à traiter. Une carte réglée en ligne sur maisonmnd.com, ou commandée pour être réglée à la Maison, arrive ici.'
            : 'Aucune carte pour l’instant. Les cartes du site arrivent ici ; « Vendre une carte » en crée une au comptoir.'}
        </div>
      ) : (
        <div className="trcc-liste">
          {liste.map((c) => {
            const e = etat(c);
            return (
              <div key={c.id} className="trcc-ligne">
                <div className="trcc-ligne__code">
                  {c.code ?? <span className="trcc-muet">pas encore de code</span>}
                  <small>{c.origine === 'en-ligne' ? (c.payeLe ? 'réglée en ligne' : 'paiement en ligne non abouti') : c.origine === 'maison' ? 'commandée sur le site' : 'vendue au comptoir'}</small>
                </div>
                <div className="trcc-ligne__qui">
                  <b>Pour {c.pour || '?'}</b>
                  <small>de {c.de || '?'} · {c.remise === 'imprimee' ? 'imprimée' : 'numérique'}{c.telephone ? <> · <span style={{ whiteSpace: 'nowrap' }}>{c.telephone}</span></> : ''}</small>
                  {c.mot && <small className="trcc-mot">« {c.mot} »</small>}
                </div>
                <div className="trcc-ligne__valeur">
                  {c.montantXof ? fmtMoney(c.montantXof, currency) : objetDeLaCarte(c)}
                  <small>{c.payeLe ? `${c.methode ?? ''} · ${jour(c.payeLe)}` : `commande du ${jour(c.creeLe)}`}</small>
                  {c.valableJusquau && <small>jusqu’au {jour(c.valableJusquau)}</small>}
                </div>
                <div className="trcc-ligne__etat"><span className={`trcc-etq trcc-etq--${e}`}>{ETAT_DIT[e]}</span></div>
                <div className="trcc-ligne__gestes">
                  {e === 'a-regler' && (
                    <>
                      <button type="button" className="trcc-geste trcc-geste--fort" onClick={() => ouvreEncaisser(c)}>Encaisser</button>
                      <button type="button" className="trcc-geste" onClick={() => ecrire(c, false)}>Écrire</button>
                      <button type="button" className="trcc-geste" onClick={() => void ecarteLa(c)}>Écarter</button>
                    </>
                  )}
                  {(e === 'a-envoyer' || e === 'a-remettre' || e === 'attend-sa-visite') && (
                    <>
                      <button type="button" className={`trcc-geste${e === 'a-envoyer' ? ' trcc-geste--fort' : ''}`} onClick={() => ecrire(c, true)}>Envoyer sur WhatsApp</button>
                      {e !== 'attend-sa-visite' && <button type="button" className="trcc-geste" onClick={() => { marqueRemise(c); toast('Carte remise.'); }}>C’est remis</button>}
                      <button type="button" className="trcc-geste" onClick={() => setRattacher({ clientId: '' })}>Rattacher</button>
                      {estDirection && <button type="button" className="trcc-geste" onClick={() => void remplace(c)}>Remplacer le code</button>}
                    </>
                  )}
                  {e === 'sur-sa-fiche' && c.clientId && (
                    <button type="button" className="trcc-geste" onClick={() => navigate(`/customers?id=${c.clientId}`)}>Ouvrir sa fiche</button>
                  )}
                  {e === 'echue' && estDirection && (
                    <button type="button" className="trcc-geste trcc-geste--fort" onClick={() => { prolonge(c); toast('Carte prolongée d’un an.'); }}>Prolonger d’un an</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {aVendre && (
        <div className="trc-modal-fond" onClick={() => setAVendre(null)}>
          <div className="trc-modal" onClick={(ev) => ev.stopPropagation()} data-cartes="vendre">
            <div className="trc-modal__t">Vendre une carte cadeau</div>
            <p className="trc-sub" style={{ marginTop: 0 }}>
              Les mots de la carte d’abord. Le montant, le moyen et la caisse se règlent dans la vente de la Caisse : le code naît quand l’argent est encaissé.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
              <Field label="Pour"><input className="mnd-input" value={aVendre.pour} onChange={(ev) => setAVendre({ ...aVendre, pour: ev.target.value })} /></Field>
              <Field label="De la part de"><input className="mnd-input" value={aVendre.de} onChange={(ev) => setAVendre({ ...aVendre, de: ev.target.value })} /></Field>
              <Field label="Son numéro WhatsApp"><input className="mnd-input" inputMode="tel" value={aVendre.telephone} onChange={(ev) => setAVendre({ ...aVendre, telephone: ev.target.value })} /></Field>
              <Field label="Remise">
                <select className="mnd-input" value={aVendre.remise} onChange={(ev) => setAVendre({ ...aVendre, remise: ev.target.value === 'imprimee' ? 'imprimee' : 'numerique' })}>
                  <option value="numerique">Numérique, sur WhatsApp</option>
                  <option value="imprimee">Imprimée, à retirer</option>
                </select>
              </Field>
            </div>
            <p className="trc-sub" style={{ margin: '10px 0 0', fontSize: 12 }}>
              L’argent entre dans la caisse du moyen choisi, aujourd’hui, comme un avoir que porte la carte. À la première visite, il passe sur la fiche de la bénéficiaire. Rien ne s’écrit avant l’encaissement.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}>
              <Button variant="ghost" size="sm" onClick={() => setAVendre(null)}>Annuler</Button>
              <Button variant="copper" size="sm" onClick={valideLaVente}>Encaisser à la caisse</Button>
            </div>
          </div>
        </div>
      )}

      {rattacher && (
        <div className="trc-modal-fond" onClick={() => setRattacher(null)}>
          <div className="trc-modal" onClick={(ev) => ev.stopPropagation()}>
            <div className="trc-modal__t">Rattacher une carte</div>
            <p className="trc-sub" style={{ marginTop: 0 }}>
              La carte devient l’avoir de la personne soignée (ou du compte famille qui paie). Elle se dépense ensuite à l’encaissement, en une ou plusieurs fois.
            </p>
            <Field label="La bénéficiaire">
              <ClientPicker value={rattacher.clientId} onChange={(id) => setRattacher({ clientId: id })} placeholder="Chercher sa fiche…" />
            </Field>
            <div style={{ marginTop: 10 }}>
              <RattacherUneCarte
                porteur={fiche ? holderOf(fiche, families) : null}
                clientId={fiche?.id ?? ''}
                nom={fiche ? fiche.name.split(' ')[0] : 'elle'}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
              <Button variant="ghost" size="sm" onClick={() => setRattacher(null)}>Fermer</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
