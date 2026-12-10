/* ══ LA CAISSE SIMPLIFIÉE — la journée — 1er décembre 2026 ═════════════════
   Le plan des Achats et du Stock : trois chiffres (à encaisser, encaissé
   aujourd'hui, restes dus), puis une ligne par cliente du jour, son état en
   mots et un seul bouton ; « Plus » pour le reste.
   Maquette USxu8CioroPpJoacuzdVRu, ses douze « oui », puis « construis ».

   CET ÉCRAN NE CALCULE RIEN ET N'ÉCRIT RIEN : les lignes, l'état et les
   chiffres viennent de `journee-de-caisse-pur`. « Encaisser » ouvre la vente
   de la Caisse, déjà remplie (`prendsLeRendezVous`, la règle du 24 octobre) ;
   un rituel qui a déjà sa pièce la reprend dans la vente (Portes, V3) ; le
   reste d'une facture sans rendez-vous s'encaisse dans la vente aussi,
   « Encaisser le reste » (Portes, V4, M09, 10 décembre 2026). */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input } from '../../../../../ds/components';
import { useBranch } from '../../../../../shared/branches';
import { fmtMoney } from '../../../../../shared/currency';
import { useClients } from '../../../../../shared/clients';
import { useInvoices } from '../../../../../shared/finance';
import { invoiceTotal } from '../../../../../shared/finance-pur';
import { prestationRepond } from '../../../../../shared/recherche';
import { apptDueXof, apptLabelDit, apptNetXof, frShortAn, todayISO, useBranchAppointments, useServicesById } from '../../clients/_shared';
import {
  RANG_DE_L_ETAT, chiffresDeLaJournee, heureDite, lignesDeLaJournee, restesDus, sommeDesRestes, ventesLibresDuJour, versementsDuJour,
  type EtatDuJour,
} from '../journee-de-caisse-pur';

const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;
const maintenantEnMinutes = (): number => new Date().getHours() * 60 + new Date().getMinutes();
/** L'habit de chaque état : les pastilles du stock, les mêmes encres. */
const HABIT: Record<EtatDuJour, string> = { a_encaisser: 'bientot', au_fauteuil: 'non_suivi', reste: 'bientot', attendue: 'neutre', reglee: 'assez' };

/** Ce que la Caisse lit pour sa journée et ses restes : une seule lecture. */
function useLaCaisseDuJour() {
  const { branch, currency } = useBranch();
  const carnet = useBranchAppointments();
  const [invoices] = useInvoices();
  const [clients] = useClients();
  const svcById = useServicesById();
  const aujourdhui = todayISO();
  const f = (x: number) => fmtMoney(x, currency);
  const nomDe = (clientId: string | undefined, repli?: string) => clients.find((c) => c.id === clientId)?.name ?? repli ?? 'Cliente';
  const restes = useMemo(
    () => restesDus(invoices, carnet, { branchId: branch.id, aujourdhui, duXof: (a) => apptDueXof(a, svcById) }),
    [invoices, carnet, branch.id, aujourdhui, svcById],
  );
  return { branch, carnet, invoices, svcById, aujourdhui, f, nomDe, restes };
}

/* ═══════════ LA JOURNÉE ═══════════ */

export default function LaJournee({ onEncaisser, onNouvelle, onRestes, onPlus }: {
  onEncaisser: (rdvId: string, clientId: string) => void; onNouvelle: () => void; onRestes: () => void; onPlus: () => void;
}) {
  const { branch, carnet, invoices, svcById, aujourdhui, f, nomDe, restes } = useLaCaisseDuJour();
  const navigate = useNavigate();
  const maintenantMin = maintenantEnMinutes();
  const lignes = useMemo(
    () => lignesDeLaJournee(carnet, { aujourdhui, maintenantMin, pieces: invoices, duXof: (a) => apptDueXof(a, svcById) }),
    [carnet, invoices, svcById, aujourdhui, maintenantMin],
  );
  const versements = useMemo(() => versementsDuJour(invoices, branch.id, aujourdhui), [invoices, branch.id, aujourdhui]);
  const libres = useMemo(() => ventesLibresDuJour(invoices, branch.id, aujourdhui, carnet), [invoices, branch.id, aujourdhui, carnet]);
  const k = chiffresDeLaJournee(lignes, versements);
  const dus = sommeDesRestes(restes);
  const comptoir = lignes.filter((l) => RANG_DE_L_ETAT[l.etat] === 'comptoir');
  const plusTard = lignes.filter((l) => RANG_DE_L_ETAT[l.etat] === 'plus_tard');
  const regles = lignes.filter((l) => RANG_DE_L_ETAT[l.etat] === 'regles');
  const voirLaPiece = (id: string) => navigate(`/factures?id=${id}`);

  const ligne = (l: (typeof lignes)[number]) => {
    const a = l.rdv;
    const mot = l.etat === 'a_encaisser' ? `À encaisser · ${f(l.duXof)}` : l.etat === 'au_fauteuil' ? 'Au fauteuil'
      : l.etat === 'reste' ? `Reste ${f(l.duXof)}` : l.etat === 'attendue' ? 'Pas encore arrivée' : 'Réglé';
    const sous = [
      apptLabelDit(a, svcById), a.master,
      a.depositConfirmed && Number(a.depositXof) > 0 && !l.piece ? `acompte reçu ${f(Number(a.depositXof))}` : '',
      l.piece?.number,
    ].filter(Boolean).join(' · ');
    return (
      <div key={a.id} className="trv-stk-ligne trv-jour-ligne">
        <span className="trv-jour-heure">{heureDite(a.time)}</span>
        <div style={{ minWidth: 0 }}>
          <div className="trv-stk-nom">{nomDe(a.clientId, a.clientName)}</div>
          <div className="trv-stk-sous">{sous}</div>
        </div>
        <div className="trv-ach-ligne__total">{f(l.piece ? invoiceTotal(l.piece) : apptNetXof(a, svcById))}</div>
        <span className={`trv-stk-etat trv-stk-etat--${HABIT[l.etat]}`}>{mot}</span>
        <div className="trv-stk-actions">
          {/* UN SEUL VERBE, « Encaisser », suivi du montant (Portes du paiement,
              P2) : le reste d'un rituel qui a déjà sa pièce s'encaisse aussi d'ici. */}
          {l.piece && l.etat === 'reste' && (
            <Button size="sm" variant="copper" onClick={() => onEncaisser(a.id, a.clientId!)}>Encaisser {f(l.duXof)}</Button>
          )}
          {l.piece
            ? <Button size="sm" variant="ghost" onClick={() => voirLaPiece(l.piece!.id)}>{l.etat === 'reste' ? 'La facture' : 'Voir'}</Button>
            : l.etat !== 'reglee' && (
              <Button size="sm" variant={l.etat === 'a_encaisser' ? 'copper' : l.etat === 'attendue' ? 'ghost' : undefined} onClick={() => onEncaisser(a.id, a.clientId!)}>
                {l.etat === 'attendue' ? 'Ouvrir' : `Encaisser ${f(l.duXof)}`}
              </Button>
            )}
        </div>
      </div>
    );
  };

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Voici la caisse d’aujourd’hui.</p>
        <Button variant="copper" onClick={onNouvelle}>Nouvelle vente</Button>
      </div>
      <div className="trv-ach-tuiles">
        <div className={`trv-ach-tuile${k.auComptoir ? ' trv-stk-tuile--alerte' : ''}`}>
          <span className="trv-ach-tuile__nom">À encaisser</span>
          <span className="trv-ach-tuile__chiffre">{f(k.aEncaisserXof)}</span>
          <span className="trv-ach-tuile__dit">{k.auComptoir ? `${pluriel(k.auComptoir, 'cliente')} au comptoir ou au fauteuil` : 'Personne n’attend.'}</span>
        </div>
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">Encaissé aujourd’hui</span>
          <span className="trv-ach-tuile__chiffre">{f(k.encaisseXof)}</span>
          <span className="trv-ach-tuile__dit">{k.tickets ? `${pluriel(k.tickets, 'ticket')}, dont ${f(k.especesXof)} en espèces` : 'Aucun ticket encore.'}</span>
        </div>
        <div className={`trv-ach-tuile${restes.length ? ' trv-stk-tuile--alerte' : ''}`}>
          <span className="trv-ach-tuile__nom">Restes dus</span>
          <span className="trv-ach-tuile__chiffre">{f(dus.xof)}</span>
          <span className="trv-ach-tuile__dit">{restes.length ? `${pluriel(dus.clientes, 'cliente')} ${dus.clientes > 1 ? 'doivent' : 'doit'} encore` : 'Personne ne doit rien.'}</span>
          {restes.length > 0 && <Button size="sm" variant="ghost" onClick={onRestes}>Voir</Button>}
        </div>
      </div>

      <div>
        <div className="trv-ach-etiquette">Au comptoir</div>
        <div className="trv-ach-liste">
          {comptoir.length === 0 && <p className="trv-ach-vide">Personne n’attend au comptoir.</p>}
          {comptoir.map(ligne)}
        </div>
      </div>
      <div>
        <div className="trv-ach-etiquette">Plus tard aujourd’hui</div>
        <div className="trv-ach-liste">
          {plusTard.length === 0 && <p className="trv-ach-vide">Plus aucun rendez-vous aujourd’hui.</p>}
          {plusTard.map(ligne)}
        </div>
      </div>
      <div>
        <div className="trv-ach-etiquette">Réglés</div>
        <div className="trv-ach-liste">
          {regles.length === 0 && libres.length === 0 && <p className="trv-ach-vide">Aucun encore.</p>}
          {regles.map(ligne)}
          {libres.map((i) => (
            <div key={i.id} className="trv-stk-ligne trv-jour-ligne">
              <span className="trv-jour-heure" />
              <div style={{ minWidth: 0 }}>
                <div className="trv-stk-nom">{nomDe(i.clientId, i.clientName || 'Cliente de passage')}</div>
                <div className="trv-stk-sous">{['Vente sans rendez-vous', i.number].filter(Boolean).join(' · ')}</div>
              </div>
              <div className="trv-ach-ligne__total">{f(invoiceTotal(i))}</div>
              <span className="trv-stk-etat trv-stk-etat--assez">Réglé</span>
              <div className="trv-stk-actions"><Button size="sm" variant="ghost" onClick={() => voirLaPiece(i.id)}>Voir</Button></div>
            </div>
          ))}
        </div>
      </div>
      <div className="trv-ach-plus">
        <span className="trv-cen-petit">Plus :</span>
        <button type="button" className="trv-ach-lien" onClick={onPlus}>les factures, la journée et la clôture, les pourboires, une dépense</button>
      </div>
    </div>
  );
}

/* ═══════════ LES RESTES DUS ═══════════ */

export function LesRestesDus({ onRetour, onEncaisser, onEncaisserLaPiece }: {
  onRetour: () => void;
  onEncaisser: (rdvId: string, clientId: string) => void;
  /** « Encaisser le reste » d'une facture (V4, M09) : la vente de la Caisse, par `/caisse?facture=`. */
  onEncaisserLaPiece: (pieceId: string) => void;
}) {
  const { svcById, f, nomDe, restes } = useLaCaisseDuJour();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [montre, setMontre] = useState(30);
  const nom = (r: (typeof restes)[number]) => (r.genre === 'piece' ? nomDe(r.clientId, r.piece.clientName) : nomDe(r.clientId, r.rdv.clientName));
  const liste = restes.filter((r) => prestationRepond(nom(r), q));
  const dus = sommeDesRestes(restes);

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">{restes.length ? 'Celles qui doivent encore.' : 'Personne ne doit rien.'}</p>
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Revenir à la caisse</button>
      </div>
      {restes.length > 0 && (
        <div className="trv-stk-rayons">
          <span className="trv-stk-sous">{pluriel(restes.length, 'reste')} chez {pluriel(dus.clientes, 'cliente')} · {f(dus.xof)} · les plus anciens d’abord</span>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une cliente" aria-label="Chercher une cliente" style={{ flex: '1 1 200px' }} />
        </div>
      )}
      <div className="trv-ach-liste">
        {restes.length > 0 && liste.length === 0 && <p className="trv-ach-vide">Aucune cliente ne répond.</p>}
        {liste.slice(0, montre).map((r) => (
          <div key={r.cle} className="trv-stk-ligne trv-jour-ligne trv-jour-ligne--reste">
            <div style={{ minWidth: 0 }}>
              <div className="trv-stk-nom">{nom(r)}</div>
              <div className="trv-stk-sous">
                {r.genre === 'piece'
                  ? [r.piece.number, `le ${frShortAn(r.date)}`].filter(Boolean).join(' · ')
                  : [apptLabelDit(r.rdv, svcById), `le ${frShortAn(r.date)}`].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="trv-ach-ligne__total">{f(r.genre === 'piece' ? invoiceTotal(r.piece) : apptNetXof(r.rdv, svcById))}</div>
            <span className={`trv-stk-etat trv-stk-etat--${r.genre === 'piece' ? 'bientot' : 'rupture'}`}>
              {r.genre === 'piece' ? `Reste ${f(r.resteXof)}` : `Jamais encaissé · ${f(r.resteXof)}`}
            </span>
            <div className="trv-stk-actions">
              {/* « ENCAISSER LE RESTE » (Portes, V4, M09) : la vente de la Caisse,
                  verrouillée sur la facture ; le versement s'inscrit sur elle. */}
              {r.genre === 'piece'
                ? <Button size="sm" variant="copper" onClick={() => onEncaisserLaPiece(r.piece.id)}>Encaisser le reste</Button>
                : <Button size="sm" variant="copper" disabled={!r.clientId} onClick={() => onEncaisser(r.rdv.id, r.clientId)}>Encaisser {f(r.resteXof)}</Button>}
              {r.genre === 'piece' && <Button size="sm" variant="ghost" onClick={() => navigate(`/factures?id=${r.piece.id}`)}>La facture</Button>}
              {r.clientId && <Button size="sm" variant="ghost" onClick={() => navigate(`/point?id=${r.clientId}`)}>Le point</Button>}
            </div>
          </div>
        ))}
      </div>
      {liste.length > montre && (
        <div><Button variant="ghost" size="sm" onClick={() => setMontre((n) => n + 60)}>Afficher plus · {liste.length - montre} restants</Button></div>
      )}
      <p className="trv-stk-sous">
        Un rituel jamais encaissé et le reste d’une facture s’encaissent d’ici : le versement s’inscrit sur sa facture, jamais sur une seconde. « Le point » ouvre tout ce qu’elle doit, et ses relances.
      </p>
    </div>
  );
}
