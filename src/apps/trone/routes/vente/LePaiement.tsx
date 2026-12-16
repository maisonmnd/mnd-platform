import type { ReactNode } from 'react';
import { fmtMoney } from '../../../../shared/currency';
import { ChampDeDate } from '../../../../ds/dates';
import type { FraisDuMoyen, TuileVue } from '../../../../shared/le-paiement-pur';
import { billetsRonds } from './caisse-fluide-pur';

/* ══ LE PAIEMENT — 3 décembre 2026 (les Portes du paiement, P6, lot V1) ═════
   La maquette RL9nsdpE… (écrans A, B, C, D), « construis » de la directrice
   le 2 décembre, ses choix M01 à M12 (les propositions : la page n'a pas
   gardé ses réponses). Le bloc « Le paiement » de la vente, sous la Gamme
   et le pourboire (l'ordre de la sortie, 3 décembre) :
     · six tuiles, en trois colonnes sur deux rangées (M01) : Espèces,
       Mobile money, Carte, Chèque, Avoir (seulement s'il en reste), Autres ;
     · sous la tuile touchée, la ligne du choix (pourquoi, puis les moyens
       à un toucher, un moyen grisé dit sa raison), puis les autres moyens ;
     · la phrase des frais en francs (M06), et « Offrir les frais » pour la
       direction seule (M10) ;
     · la monnaie à rendre et les billets ronds pour les espèces (règles
       du 24 octobre, inchangées) ;
     · les parts (« En plusieurs fois »), l'avoir pris comme une part (M12) ;
     · la caisse et la date dites en clair ; la direction seule les change
       (D8).
   Ce bloc ne décide d'aucun argent : la règle est dans `le-paiement-pur`,
   l'écriture dans `checkout` (Caisse.tsx), dont les règles ne bougent pas. */

export type OptionDuPaiement = {
  id: string;
  nom: string;
  sous?: string;
  /** Ce que la ligne dit à droite (« aucun frais », « se confirme seul »…). */
  note?: string;
  allumee: boolean;
  /** Grisée : sa raison, et on ne la touche pas (M02). */
  grise?: string;
  /** FedaPay et Tap & Go sous Autres (D3). */
  enAttente?: string;
  /** La direction seule la voit (la Reprise). */
  direction?: boolean;
  onChoisir?: () => void;
};

export function LePaiement(p: {
  currency: string;
  tuiles: { id: TuileVue; nom: string; sous: string }[];
  /** La tuile du moyen choisi (jamais « avoir »). */
  tuileDuMoyen: TuileVue | null;
  /** L'avoir pris pour une part, ou son cadre ouvert. */
  avoirAllume: boolean;
  /** Son moyen habituel, dit sur sa tuile. */
  habituelle?: TuileVue | null;
  avoirDispoXof: number;
  onTuile: (t: TuileVue) => void;
  /** La ligne du choix de la tuile touchée. */
  ligne?: { pourquoi?: string; options: OptionDuPaiement[] } | null;
  frais?: FraisDuMoyen | null;
  /** « Offrir les frais » : la direction seule (M10). */
  offrir?: { offerts: boolean; onChange: (v: boolean) => void } | null;
  /** « Offrir les frais » sous Payer par MTN (Portes du paiement, VS,
      16 décembre 2026) : la direction seule ; le serveur ne croit l'offre
      que de sa session. `marque` : déjà offerts sur la fiche du rendez-vous,
      par cette personne (dit à toute l'équipe, rien à cocher). */
  offrirMtn?: { offerts: boolean; onChange: (v: boolean) => void; marque?: string } | null;
  /** L'AVOIR, PRIS COMME UNE PART (M12) : il ne passe par aucune caisse. */
  avoir?: { ouvert: boolean; montantStr: string; maxXof: number; onMontant: (s: string) => void; prisXof: number; resteXof: number; compte?: string; carte?: ReactNode } | null;
  /** La trace, la devise, ce qui suit le moyen choisi. */
  children?: ReactNode;
  monnaie?: { duXof: number; donneStr: string; onDonne: (s: string) => void; donneXof: number; manqueXof: number; renduXof: number; partEspeces?: () => void } | null;
  parts: { id: string; dit: string; montantXof: number; onRetirer: () => void }[];
  plusieursFois?: { partStr: string; onPart: (s: string) => void; peut: boolean; enCours?: boolean; onAjouter: () => void; moyen: string } | null;
  resteXof: number;
  partsXof: number;
  /** Les parts posées dépassent le net (il a baissé après elles). */
  partsAlerte?: string;
  caisse?: { nom: string; pourquoi?: string; choix?: ReactNode } | null;
  date: { valeur: string; dite: string; aujourdhui: boolean; peutChanger: boolean; onChange: (iso: string) => void; avis?: string };
  /** LA VENTE ATTEND LE SERVEUR (une référence MTN, la garde) : rien ne se
      touche, ni moyen, ni part, ni avoir (contre-relecture du 3 décembre 2026). */
  occupe?: boolean;
}) {
  const m = (x: number) => fmtMoney(x, p.currency);
  return (
    <div className="trv-paiement" data-caisse="le-paiement">
      <div role="radiogroup" aria-label="Comment elle paie" className="trv-paiement__tuiles">
        {p.tuiles.map((t) => {
          const allumee = t.id === 'avoir' ? p.avoirAllume : p.tuileDuMoyen === t.id;
          const sous = t.id === 'avoir' && p.avoirDispoXof > 0 ? `${m(p.avoirDispoXof)} dispo`
            : p.habituelle === t.id ? 'son habituel' : t.sous;
          return (
            <button key={t.id} type="button" role="radio" aria-checked={allumee} data-tuile={t.id}
              className={`trv-pay ${allumee ? 'is-active' : ''}`} disabled={p.occupe} onClick={() => p.onTuile(t.id)}>
              <div className="n">{t.nom}</div>
              <div className="s">{sous}</div>
            </button>
          );
        })}
      </div>

      {p.avoir?.ouvert && (
        <div className="trv-paiement__avoir" data-caisse="avoir">
          <div className="trv-paiement__ligne">
            <label htmlFor="caisse-avoir" className="trv-paiement__lb">L’avoir, pris comme une part</label>
            <span className="trv-stk-sous">{m(p.avoirDispoXof)} dispo{p.avoir.compte ? ` · compte ${p.avoir.compte}` : ''}</span>
          </div>
          <div className="trv-paiement__ligne">
            <input id="caisse-avoir" className="mnd-input" type="number" min={0} max={p.avoir.maxXof} inputMode="numeric" value={p.avoir.montantStr}
              onChange={(e) => p.avoir!.onMontant(e.target.value)} style={{ width: 150, textAlign: 'right' }} aria-label="Montant pris sur l’avoir" />
            <button type="button" className="trv-minibtn" disabled={p.occupe} onClick={() => p.avoir!.onMontant(String(p.avoir!.maxXof))}>Le maximum</button>
          </div>
          {p.avoir.prisXof > 0 && (
            <span className="trv-stk-sous">Avoir −{m(p.avoir.prisXof)}{p.avoir.resteXof > 0 ? ` · reste ${m(p.avoir.resteXof)}, à régler par un autre moyen` : ' · tout est réglé par l’avoir'}</span>
          )}
          {p.avoir.carte}
        </div>
      )}

      {p.ligne && (
        <div className="trv-paiement__choix" data-caisse="ligne-du-choix">
          {p.ligne.pourquoi && <p className="trv-paiement__pourquoi">{p.ligne.pourquoi}</p>}
          <div className="trv-paiement__options">
            {p.ligne.options.map((o) => (
              <button key={o.id} type="button" data-option={o.id} aria-pressed={o.allumee} disabled={!!o.grise || !o.onChoisir || p.occupe}
                className={`trv-paiement__option ${o.allumee ? 'is-active' : ''} ${o.grise ? 'is-grise' : ''}`} onClick={() => o.onChoisir?.()}>
                <span className="trv-paiement__nom">{o.nom}{o.direction && <span className="trv-paiement__verrou"> · direction</span>}</span>
                <span className="trv-paiement__sous">
                  {o.grise ?? o.sous ?? ''}
                  {o.enAttente && <span className="trv-paiement__attente"> · {o.enAttente}</span>}
                </span>
                {o.note && !o.grise && <span className="trv-paiement__note">{o.note}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {p.frais && (
        <p className="trv-paiement__frais" data-frais={p.frais.qui} data-frais-xof={p.frais.fraisXof}>{p.frais.phrase}</p>
      )}
      {p.offrir && (
        <label className="trv-paiement__offrir">
          <input type="checkbox" checked={p.offrir.offerts} onChange={(e) => p.offrir!.onChange(e.target.checked)} aria-label="Offrir les frais" />
          <span>Offrir les frais de cette part <span className="trv-paiement__verrou">direction</span></span>
        </label>
      )}
      {p.offrirMtn && (p.offrirMtn.marque
        ? <p className="trv-paiement__offrir" data-caisse="frais-mtn-offerts">Frais MTN offerts sur son rendez-vous, par {p.offrirMtn.marque}.</p>
        : (
          <label className="trv-paiement__offrir" data-caisse="offrir-les-frais-mtn">
            <input type="checkbox" checked={p.offrirMtn.offerts} disabled={p.occupe} onChange={(e) => p.offrirMtn!.onChange(e.target.checked)} aria-label="Offrir les frais MTN" />
            <span>Offrir les frais MTN de cette demande <span className="trv-paiement__verrou">direction</span></span>
          </label>
        ))}

      {p.children}

      {p.monnaie && (
        <div className="trv-rendu">
          <label htmlFor="caisse-donne" className="trv-rendu__lb">Elle donne</label>
          <div className="trv-rendu__ligne">
            <input id="caisse-donne" className="mnd-input" type="number" min={0} inputMode="numeric" value={p.monnaie.donneStr} onChange={(e) => p.monnaie!.onDonne(e.target.value)}
              placeholder={String(p.monnaie.duXof)} style={{ width: 150, textAlign: 'right' }} aria-label={`Ce qu’elle donne en ${p.currency}`} />
            {billetsRonds(p.monnaie.duXof).map((b) => (
              <button key={b} type="button" className={`trv-pill ${p.monnaie!.donneXof === b ? 'is-active' : ''}`} onClick={() => p.monnaie!.onDonne(String(b))}>
                {b === p.monnaie!.duXof ? 'Le compte exact' : m(b)}
              </button>
            ))}
          </div>
          {p.monnaie.donneXof > 0 && (p.monnaie.manqueXof > 0 ? (
            <div className="trv-rendu__manque">
              Il manque {m(p.monnaie.manqueXof)}.
              {p.monnaie.partEspeces && (
                <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" disabled={p.occupe} onClick={p.monnaie.partEspeces}>
                  Encaisser ses {m(p.monnaie.donneXof)} en espèces, le reste par un autre moyen
                </button>
              )}
            </div>
          ) : (
            <div className="trv-rendu__rendre">{p.monnaie.renduXof > 0 ? `Rendre ${m(p.monnaie.renduXof)}` : 'Le compte est exact'}</div>
          ))}
        </div>
      )}

      {(p.parts.length > 0 || p.plusieursFois) && (
        <div className="trv-paiement__parts" data-caisse="parts">
          {p.parts.map((x) => (
            <div key={x.id} className="trv-paiement__part">
              <span>{x.dit}</span>
              <span className="trv-paiement__ligne">
                {m(x.montantXof)}
                <button type="button" className="trv-minibtn" aria-label={`Retirer la part ${x.dit}`} disabled={p.occupe} onClick={x.onRetirer}>×</button>
              </span>
            </div>
          ))}
          {p.plusieursFois && (
            <div className="trv-paiement__ligne">
              <span className="trv-stk-sous">En plusieurs fois :</span>
              <input className="mnd-input" type="number" min={0} inputMode="numeric" value={p.plusieursFois.partStr} onChange={(e) => p.plusieursFois!.onPart(e.target.value)}
                placeholder="une part" style={{ width: 120, textAlign: 'right' }} aria-label={`Montant d’une part en ${p.plusieursFois.moyen}`} />
              <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" disabled={!p.plusieursFois.peut || p.plusieursFois.enCours || p.occupe} onClick={p.plusieursFois.onAjouter}>
                {p.plusieursFois.enCours ? 'Vérification…' : `Ajouter en ${p.plusieursFois.moyen}`}
              </button>
            </div>
          )}
          {p.partsXof > 0 && (
            <span className="trv-stk-sous">Déjà reçu {m(p.partsXof)} · reste {m(p.resteXof)}{p.resteXof > 0 ? ', à régler ci-dessus' : ''}</span>
          )}
          {p.partsAlerte && <span role="alert" className="trv-paiement__alerte" data-caisse="parts-qui-debordent">{p.partsAlerte}</span>}
        </div>
      )}

      {/* LA CAISSE ET LA DATE, DITES EN CLAIR (D8) : la direction seule les change. */}
      <div className="trv-paiement__clair">
        {p.caisse && (
          <div className="trv-paiement__ligne" data-caisse="caisse-dite">
            <span className="trv-paiement__lb">Caisse</span>
            {p.caisse.choix ?? <b className="trv-paiement__valeur">{p.caisse.nom}</b>}
            {p.caisse.pourquoi && <span className="trv-stk-sous">{p.caisse.pourquoi}</span>}
            {!p.caisse.choix && <span className="trv-paiement__verrou">direction</span>}
          </div>
        )}
        <div className="trv-paiement__ligne" data-caisse="date-dite">
          <span className="trv-paiement__lb">Date</span>
          {p.date.peutChanger ? (
            <>
              <ChampDeDate compact sens="arriere" value={p.date.valeur} onChange={(iso) => p.date.onChange(iso)} style={{ padding: '7px 10px', fontSize: 12 }} />
              {!p.date.aujourdhui && (
                <>
                  <span className="trv-paiement__alerte">Cette vente ne comptera pas aujourd’hui.</span>
                  <button type="button" className="trv-minibtn" onClick={() => p.date.onChange('')}>Revenir à aujourd’hui</button>
                </>
              )}
            </>
          ) : (
            <>
              <b className="trv-paiement__valeur">{p.date.dite}</b>
              <span className="trv-paiement__verrou">direction</span>
            </>
          )}
        </div>
        {p.date.avis && <span className="trv-stk-sous" data-caisse="avis-de-la-date">{p.date.avis}</span>}
      </div>
    </div>
  );
}
