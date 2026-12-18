import { useState } from 'react';
import { Avatar } from './_shared';
import { NumeroVoile } from './fiche/la-liste';
import { etatDuCompte, type LigneDePayeur } from '../../../../shared/payeurs-pur';
import type { Client } from '../../../../shared/clients';

/* LE REGISTRE DES PAYEURS — 18 décembre 2026 (« la liste de ces comptes
   parents quelque part », Yéman). Une ligne par fiche qui règle pour les
   siens sans se coiffer : son foyer, les siens, son e-mail et son compte Ma
   Couronne. Les colonnes du carnet (dernière visite, dernier RDV) ne
   disent rien d'un payeur qui ne s'assoit jamais : le registre a sa forme.

   UN GESTE, PAS DEUX : l'e-mail manquant se pose ici même, sur la ligne,
   sans ouvrir la fiche. Sans lui, le payeur ne retrouvera pas les siens en
   s'inscrivant sur Ma Couronne (adoption par e-mail). */

const ETAT_DIT: Record<ReturnType<typeof etatDuCompte>, { mot: string; dit: string; cuivre: boolean }> = {
  'ouvert': { mot: 'Compte Ma Couronne ouvert', dit: 'Son compte est rattaché : il voit les siens sur Ma Couronne', cuivre: false },
  'attendu': { mot: 'Compte attendu', dit: 'L’e-mail est posé : son compte s’ouvrira sur les siens dès qu’il s’inscrira avec', cuivre: false },
  'sans-email': { mot: 'Sans e-mail', dit: 'Sans e-mail, il ne retrouvera pas les siens en s’inscrivant sur Ma Couronne', cuivre: true },
};

const emailValable = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

function ChampEmail({ ligne, onEmail }: { ligne: LigneDePayeur; onEmail: (id: string, email: string) => void }) {
  const [v, setV] = useState('');
  const [faute, setFaute] = useState(false);
  const pose = () => {
    const e = v.trim().toLowerCase();
    if (!emailValable(e)) { setFaute(true); return; }
    onEmail(ligne.id, e);
    setV('');
    setFaute(false);
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={(e) => e.stopPropagation()}>
      <input
        type="email"
        value={v}
        onChange={(e) => { setV(e.target.value); setFaute(false); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); pose(); } }}
        placeholder="Poser son e-mail"
        aria-label={`L’e-mail de ${ligne.nom}`}
        aria-invalid={faute}
        data-registre-email={ligne.id}
        style={{
          font: 'inherit', fontSize: 12.5, padding: '5px 9px', borderRadius: 3, width: 210,
          border: `1px solid ${faute ? 'var(--copper-700)' : 'var(--hairline)'}`, background: 'var(--paper)',
        }}
      />
      <button type="button" className="trc-rowact" onClick={pose} disabled={!v.trim()}>Poser</button>
      {faute && <span style={{ fontSize: 11.5, color: 'var(--copper-700)' }}>Une adresse complète, avec son @</span>}
    </span>
  );
}

export function RegistreDesPayeurs({ lignes, clients, onOuvre, onEmail }: {
  lignes: LigneDePayeur[];
  clients: readonly Client[];
  onOuvre: (id: string) => void;
  onEmail: (id: string, email: string) => void;
}) {
  const sansEmail = lignes.filter((l) => etatDuCompte(l) === 'sans-email').length;
  const ficheDe = (id: string) => clients.find((c) => c.id === id);
  return (
    <>
      <div className="trc-passage-banner">
        Ils règlent pour les siens et ne s’assoient jamais au fauteuil : une mère pour ses enfants,
        un mari pour sa femme. Hors des têtes couronnées, des effectifs du foyer et des relances ;
        la facture de la séance part chez eux. Sur Ma Couronne, leur compte s’ouvre sur les siens,
        adultes compris, et les siens n’y voient jamais ce qu’ils paient.
        {sansEmail > 0 && ` ${sansEmail === 1 ? 'Un payeur n’a' : `${sansEmail} payeurs n’ont`} pas d’e-mail : sans lui, pas de compte possible. Il se pose sur la ligne.`}
      </div>
      <div className="trc-sheet trv-cl-liste" data-registre-payeurs="">
        {lignes.length === 0 && (
          <div className="trc-empty">Aucun payeur. La puce « Règle pour les siens » se pose sur une fiche, section Foyer, quand un tiers règle sans se coiffer.</div>
        )}
        {lignes.map((l) => {
          const etat = etatDuCompte(l);
          const dit = ETAT_DIT[etat];
          const fiche = ficheDe(l.id);
          return (
            <div
              key={l.id}
              className="trc-sheet__row trv-cl-ligne"
              data-registre-payeur={l.id}
              style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1.6fr) minmax(0, 1.5fr)', cursor: 'pointer', alignItems: 'start' }}
              onClick={() => onOuvre(l.id)}
            >
              <span className="trv-cl-qui">
                <span className="trc-avatarwrap">
                  {fiche && <Avatar client={fiche} size={36} />}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span className="trv-cl-nom">
                    <span className="trc-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.nom}</span>
                    <span className="trc-passage-tag" title="Règle pour les siens et ne se coiffe pas : hors des effectifs, des têtes du foyer et des relances">Règle pour les siens</span>
                  </span>
                  <span className="trv-cl-sous">
                    {l.phone ? <NumeroVoile phone={l.phone} /> : <span className="trv-cl-num trv-cl-num--vide">Sans numéro</span>}
                    {l.foyer && <span className="mnd-muted" style={{ fontSize: 11.5 }}>{l.foyer}</span>}
                  </span>
                </span>
              </span>
              <span className="trv-cl-dt">
                <small className="trv-cl-lab">Les siens</small>
                {l.siens.length === 0
                  ? <span className="trv-cl-rien">Personne de rattaché</span>
                  : (
                    <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {l.siens.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className="trc-chip"
                          onClick={(e) => { e.stopPropagation(); onOuvre(s.id); }}
                          title={`Ouvrir la fiche de ${s.nom}`}
                        >
                          {s.nom}{s.age !== undefined ? <span style={{ color: 'var(--ink-soft)' }}> · {s.age} ans</span> : ''}
                        </button>
                      ))}
                    </span>
                  )}
              </span>
              <span className="trv-cl-dt">
                <small className="trv-cl-lab">Ma Couronne</small>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                  <span
                    className="trc-passage-tag"
                    title={dit.dit}
                    style={dit.cuivre ? { color: 'var(--copper-700)', borderColor: 'var(--copper-300)', background: 'var(--copper-50)' } : undefined}
                  >
                    {dit.mot}
                  </span>
                  {l.email
                    ? <span className="mnd-muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{l.email}</span>
                    : <ChampEmail ligne={l} onEmail={onEmail} />}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
