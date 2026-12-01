import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../../../ds/components';
import { fmtIn, fmtMoney } from '../../../../shared/currency';
import {
  NATURE_DITE, POCHES, POCHE_DITE, jourCourtDit,
  type EcranSource, type LigneDeLaPosition,
} from '../../../../shared/position-de-la-maison-pur';
import { jourDit, phraseDeLaTresorerie, type JourDeTresorerie, type Mouvement, type Tresorerie as LaTresorerie } from '../../../../shared/tresorerie-30-jours-pur';
import { PageHead } from '../_ui';
import { useLaTresorerie } from './tresorerie-donnees';
import './finances.css';
import './tresorerie.css';

/* ══ LA TRÉSORERIE — 1er décembre 2026 ═══════════════════════════════════
   Audit du Trône, point B8 (« La trésorerie des 30 prochains jours », fort),
   validé par Yéman : une courbe jour par jour qui annonce le point bas ; la
   position de la Maison, qui nomme l'écran d'où vient chaque ligne ; le
   rapprochement du solde MTN et de son tiroir. Finances › La trésorerie, la
   direction seule (ROUTES_DIRECTION) ; la paie n'y entre que du poste du
   souverain (la base ne la montre qu'à lui).

   Les règles : `shared/position-de-la-maison-pur`, `shared/rapprochement-
   mtn-pur`, `shared/tresorerie-30-jours-pur` ; les lectures :
   `tresorerie-donnees.ts`. La courbe est dessinée à la main (SVG), sur
   l'indigo de la Maison. */

const ecartDit = (x: number, fmt: (n: number) => string): string => (x > 0 ? `+${fmt(x)}` : x < 0 ? `−${fmt(-x)}` : fmt(0));

function VersLEcran({ source }: { source: EcranSource }) {
  const navigate = useNavigate();
  return (
    <button type="button" className="trs-ecran" onClick={() => navigate(source.chemin)} title={`Ouvrir ${source.ecran}`}>
      {source.ecran} ›
    </button>
  );
}

/* ── LA COURBE ─────────────────────────────────────────────────────────── */
const L = 720;
const H = 230;
const M = { g: 64, d: 18, h: 18, b: 34 };

/** Un pas d'axe lisible : 1, 2 ou 5 fois une puissance de dix (mille francs au moins). */
const pasLisible = (etendue: number): number => {
  const brut = Math.max(1000, etendue) / 4;
  const p = 10 ** Math.floor(Math.log10(brut));
  return [1, 2, 5, 10].map((k) => k * p).find((k) => k >= brut) ?? p * 10;
};
const court = (x: number): string => {
  const a = Math.abs(x);
  const s = a >= 1_000_000 ? `${(a / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M` : a >= 1000 ? `${Math.round(a / 1000).toLocaleString('fr-FR')} k` : `${Math.round(a)}`;
  return x < 0 ? `−${s}` : s;
};

function Courbe({ t, fmt }: { t: LaTresorerie; fmt: (n: number) => string }) {
  const [choisi, setChoisi] = useState<number | null>(null);
  const n = t.jours.length;
  const totaux = t.jours.map((j) => j.soldeXof);
  const mtn = t.jours.map((j) => j.parPoche.mtn);
  const avecMtn = t.departParPoche.mtn !== 0 || mtn.some((v) => v !== t.departParPoche.mtn);
  const valeurs = [t.departXof, 0, ...totaux, ...(avecMtn ? [t.departParPoche.mtn, ...mtn] : [])];
  const pas = pasLisible(Math.max(...valeurs) - Math.min(...valeurs));
  const min = Math.floor(Math.min(...valeurs) / pas) * pas;
  const max = Math.ceil(Math.max(...valeurs) / pas) * pas || pas;
  const px = (i: number) => M.g + (i * (L - M.g - M.d)) / Math.max(1, n - 1);
  const py = (v: number) => M.h + (1 - (v - min) / Math.max(1, max - min)) * (H - M.h - M.b);
  const ligne = (v: number[]) => v.map((x, i) => `${px(i).toFixed(1)},${py(x).toFixed(1)}`).join(' ');
  const graduations: number[] = [];
  for (let g = min; g <= max + 1e-6; g += pas) graduations.push(g);
  const iBas = t.jours.findIndex((j) => j.iso === t.pointBas.iso);
  const j = choisi === null ? null : t.jours[choisi];
  const dit = (x: JourDeTresorerie) => `${jourDit(x.iso)} : ${fmt(x.soldeXof)} au soir${avecMtn ? `, dont MTN ${fmt(x.parPoche.mtn)}` : ''}${x.entreesXof ? ` · entrées ${fmt(x.entreesXof)}` : ''}${x.sortiesXof ? ` · sorties ${fmt(x.sortiesXof)}` : ''}`;
  return (
    <figure className="trs-courbe">
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`La trésorerie des ${n} jours : de ${fmt(t.departXof)} aujourd’hui à ${fmt(totaux[n - 1] ?? t.departXof)} le ${jourDit(t.au, false)} ; le point bas, ${fmt(t.pointBas.soldeXof)} le ${jourDit(t.pointBas.iso, false)}.`}>
        {graduations.map((g) => (
          <g key={g}>
            <line x1={M.g} x2={L - M.d} y1={py(g)} y2={py(g)} className={g === 0 ? 'trs-courbe__zero' : 'trs-courbe__grille'} />
            <text x={M.g - 8} y={py(g) + 4} textAnchor="end" className="trs-courbe__axe">{court(g)}</text>
          </g>
        ))}
        {t.jours.map((x, i) => (i === 0 || i === n - 1 || Number(x.iso.slice(8, 10)) % 5 === 0) && (
          <text key={x.iso} x={px(i)} y={H - 12} textAnchor="middle" className="trs-courbe__axe">{jourCourtDit(x.iso)}</text>
        ))}
        {avecMtn && <polyline points={ligne(mtn)} className="trs-courbe__mtn" />}
        <polyline points={ligne(totaux)} className="trs-courbe__total" />
        {t.manques.map((m) => {
          const i = t.jours.findIndex((x) => x.iso === m.iso);
          if (i < 0) return null;
          const v = m.poche ? t.jours[i].parPoche[m.poche] : t.jours[i].soldeXof;
          return <circle key={`${m.iso}-${m.poche ?? 'maison'}`} cx={px(i)} cy={py(v)} r={6} className="trs-courbe__manque" />;
        })}
        {iBas >= 0 && (
          <g>
            <circle cx={px(iBas)} cy={py(t.pointBas.soldeXof)} r={4.5} className="trs-courbe__bas" />
            <text x={Math.min(L - M.d - 4, Math.max(M.g + 4, px(iBas)))} y={Math.max(M.h + 10, py(t.pointBas.soldeXof) - 10)} textAnchor={px(iBas) > L * 0.75 ? 'end' : px(iBas) < L * 0.25 ? 'start' : 'middle'} className="trs-courbe__etiquette">
              point bas · {court(t.pointBas.soldeXof)}
            </text>
          </g>
        )}
        {choisi !== null && <line x1={px(choisi)} x2={px(choisi)} y1={M.h} y2={H - M.b} className="trs-courbe__curseur" />}
        {t.jours.map((x, i) => (
          <rect key={x.iso} x={px(i) - (L - M.g - M.d) / Math.max(1, n - 1) / 2} y={M.h} width={(L - M.g - M.d) / Math.max(1, n - 1)} height={H - M.h - M.b}
            className="trs-courbe__cible" onMouseEnter={() => setChoisi(i)} onFocus={() => setChoisi(i)} onClick={() => setChoisi(i)} tabIndex={0} aria-label={dit(x)} />
        ))}
      </svg>
      <figcaption className="trs-courbe__legende">
        <span><i className="trs-pastille trs-pastille--total" /> la Maison, toutes poches</span>
        {avecMtn && <span><i className="trs-pastille trs-pastille--mtn" /> MTN (collecte et paie)</span>}
        <span className="trs-courbe__jour" aria-live="polite">{j ? dit(j) : 'Touchez un jour pour lire son solde.'}</span>
      </figcaption>
    </figure>
  );
}

/* ── UNE LIGNE DE MOUVEMENT ───────────────────────────────────────────── */
function LigneDeMouvement({ m, fmt }: { m: Mouvement; fmt: (n: number) => string }) {
  return (
    <li className={`trs-mvt trs-mvt--${m.sens}`}>
      <span className="trs-mvt__quoi">
        <b>{m.libelle}</b>
        {(m.dit || m.estime || m.enRetard) && (
          <small>{[m.enRetard ? 'en retard' : '', m.estime ? 'estimé' : '', m.dit ?? ''].filter(Boolean).join(' · ')}</small>
        )}
      </span>
      <span className="trs-mvt__poche">{m.poche ? POCHE_DITE[m.poche] : m.repartition ? 'réparti' : 'au total'}</span>
      <span className="trs-mvt__montant">{m.sens === 'entree' ? '+' : '−'}{fmt(m.xof)}</span>
      <VersLEcran source={m.source} />
    </li>
  );
}

/* ── LA POSITION ──────────────────────────────────────────────────────── */
function MontantDeLaLigne({ l, currency }: { l: LigneDeLaPosition; currency: string }) {
  if (l.montant === null) return <span className="trs-cache">{l.nature === 'lu' ? 'pas lu' : '••• •••'}</span>;
  return <>{l.devise === currency ? fmtMoney(l.montant, currency) : fmtIn(l.montant, l.devise)}</>;
}

export default function Tresorerie() {
  const d = useLaTresorerie();
  const fmt = (n: number) => fmtMoney(n, d.currency);
  const { position: p, rapprochement: r, tresorerie: t } = d;

  if (!d.direction) {
    return (
      <div className="mnd-rise">
        <PageHead eyebrow="Finances · trésorerie" title="La trésorerie." />
        <p style={{ fontSize: 14, color: 'var(--ink-soft)' }}>Cette page est réservée à la direction.</p>
      </div>
    );
  }

  const phrase = phraseDeLaTresorerie(t, fmt);
  const manque = t.manques[0];
  const joursQuiBougent = t.jours.filter((j) => j.mouvements.length > 0);
  const comptees = p.lignes.filter((l) => l.compte);
  const aCote = p.lignes.filter((l) => !l.compte);
  const parts = POCHES.filter((x) => (d.repartition[x] ?? 0) > 0)
    .map((x) => `${Math.round((d.repartition[x] ?? 0) * 100)} % ${POCHE_DITE[x].toLowerCase()}`);

  return (
    <div className="mnd-rise trs">
      <PageHead
        eyebrow="Finances · trésorerie"
        title="La trésorerie."
        sub="Où dort l’argent de la Maison aujourd’hui, et ce qu’il devient sur trente jours."
        actions={<Button size="sm" variant="ghost" disabled={d.lectureMtn.enCours} onClick={d.lectureMtn.relire}>{d.lectureMtn.enCours ? 'Lecture chez MTN…' : 'Relire chez MTN'}</Button>}
      />

      {/* ① LA PHRASE ET LA COURBE */}
      <section className="trf-obsidian trs-tete" aria-label="Les trente prochains jours">
        <div className="trf-obsidian__eyebrow">Les {t.jours.length} prochains jours · du {jourDit(t.du, false)} au {jourDit(t.au, false)}</div>
        <p className={`trs-phrase${manque ? ' trs-phrase--manque' : ''}`} data-phrase-de-la-tresorerie>{phrase}</p>
        <div className="trs-chiffres">
          <span><small>Aujourd’hui</small><b>{fmt(t.departXof)}</b></span>
          <span><small>Entrées attendues</small><b>+{fmt(t.entreesXof)}</b></span>
          <span><small>Sorties datées</small><b>−{fmt(t.sortiesXof)}</b></span>
          <span><small>Le {jourDit(t.au, false)}</small><b>{fmt(t.jours[t.jours.length - 1]?.soldeXof ?? t.departXof)}</b></span>
        </div>
        <Courbe t={t} fmt={fmt} />
      </section>

      {/* ② LES JOURS QUI BOUGENT */}
      <section className="trf-panel trs-bloc" aria-label="Les jours qui bougent">
        <div className="trf-panel__title">Les jours qui bougent · d’où vient chaque ligne</div>
        {joursQuiBougent.length === 0 && <p className="trs-note">Rien de daté sur trente jours : aucun rendez-vous posé, aucune sortie prévue.</p>}
        {joursQuiBougent.map((j) => (
          <div key={j.iso} className="trs-jour">
            <div className="trs-jour__tete">
              <span>{jourDit(j.iso)}</span>
              <span>au soir · <b>{fmt(j.soldeXof)}</b></span>
            </div>
            <ul className="trs-mvts">
              {j.mouvements.map((m) => <LigneDeMouvement key={m.cle} m={m} fmt={fmt} />)}
            </ul>
          </div>
        ))}
        {parts.length > 0 && <p className="trs-note">L’argent des clientes se répartit entre les poches comme les encaissements des 90 derniers jours : {parts.join(', ')}.</p>}
      </section>

      {/* ③ LA POSITION DE LA MAISON */}
      <section className="trf-panel trs-bloc" aria-label="La position de la Maison" data-position-de-la-maison={p.totalXof}>
        <div className="trf-panel__title">La position de la Maison · ce que chaque écran dit, une fois</div>
        <div className="trs-table">
          <table>
            <thead>
              <tr><th>Où</th><th>Poche</th><th className="trs-num">Montant</th><th>Lu</th><th>D’où vient le chiffre</th></tr>
            </thead>
            <tbody>
              {comptees.map((l) => (
                <tr key={l.cle}>
                  <td><b>{l.nom}</b><small>{l.sous}</small></td>
                  <td>{POCHE_DITE[l.poche]}</td>
                  <td className="trs-num"><MontantDeLaLigne l={l} currency={d.currency} /></td>
                  <td><small>{l.quand} · {NATURE_DITE[l.nature]}</small></td>
                  <td><VersLEcran source={l.source} /></td>
                </tr>
              ))}
              <tr className="trs-total">
                <td colSpan={2}><b>La Maison a</b></td>
                <td className="trs-num"><b>{fmt(p.totalXof)}</b></td>
                <td colSpan={2}><small>{POCHES.filter((x) => p.parPoche[x] !== 0).map((x) => `${POCHE_DITE[x]} ${fmt(p.parPoche[x])}`).join(' · ')}</small></td>
              </tr>
            </tbody>
          </table>
        </div>
        {aCote.length > 0 && (
          <>
            <div className="trs-sous-titre">Hors du total, et pourquoi</div>
            <ul className="trs-liste">
              {aCote.map((l) => (
                <li key={l.cle}>
                  <span><b>{l.nom}</b> · <MontantDeLaLigne l={l} currency={d.currency} /><small>{l.pourquoiHors}</small></span>
                  <VersLEcran source={l.source} />
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="trs-sous-titre">À part : à rapprocher, ou en route vers un tiroir</div>
        {p.aPart.length === 0
          ? <p className="trs-note">Rien à part : aucun règlement à rapprocher, aucune espèce à remettre.</p>
          : (
            <ul className="trs-liste">
              {p.aPart.map((a) => (
                <li key={a.cle}>
                  <span><b>{a.libelle}</b> · {fmt(a.montantXof)}<small>{a.genre === 'en-route' ? 'en route vers un tiroir' : 'à rapprocher'}{a.jour ? `, depuis le ${jourCourtDit(a.jour)}` : ''} : personne ne compte dessus avant qu’il soit rangé.</small></span>
                  <VersLEcran source={a.source} />
                </li>
              ))}
              <li className="trs-total"><span><b>À part, hors du total</b> · {fmt(p.aPartXof)}</span></li>
            </ul>
          )}
        <p className="trs-note">Le Foyer (Maison &amp; Foyer) n’est pas l’argent de la Maison : il n’entre pas ici.</p>
      </section>

      {/* ④ LE RAPPROCHEMENT MTN */}
      <section className="trf-panel trs-bloc" aria-label="Le rapprochement MTN" data-rapprochement-mtn={r.ecartXof ?? ''}>
        <div className="trf-panel__title">Le rapprochement MTN · le compte de collecte et son tiroir</div>
        <div className="trs-deux">
          <div><small>Lu chez MTN</small><b>{r.lu ? fmt(r.lu.soldeXof) : 'pas lu'}</b><small>{r.lu ? r.lu.quand : 'Finances › MTN MoMo le relit'}</small></div>
          <div><small>Le tiroir « MTN Collection »</small><b>{r.livre ? fmt(r.livre.soldeXof) : 'pas de tiroir'}</b><small>{r.livre ? r.livre.quand : 'il naît au premier règlement'}</small></div>
          <div><small>L’écart</small><b>{r.ecartXof === null ? '·' : ecartDit(r.ecartXof, fmt)}</b><small>lu moins livre</small></div>
        </div>
        {r.explications.length > 0 && (
          <ul className="trs-liste">
            {r.explications.map((e) => (
              <li key={e.cle}><span>{e.dit}</span><b className="trs-num">{ecartDit(e.xof, fmt)}</b></li>
            ))}
          </ul>
        )}
        {r.resteXof !== null && (
          <p className={`trs-reste${r.resteXof !== 0 ? ' trs-reste--ouvert' : ''}`}>
            {r.resteXof === 0
              ? 'L’écart est expliqué en entier.'
              : `Reste à expliquer : ${ecartDit(r.resteXof, fmt)}. Un dépôt à l’agence, un retrait, ou un virement vers le compte de paie demandé à MTN ne passent pas par le Trône.`}
          </p>
        )}
        <div className="trs-sous-titre">Le compte de paie</div>
        <p className="trs-note">
          {r.paie.soldeXof === null ? 'Pas lu chez MTN.' : `Lu chez MTN : ${fmt(r.paie.soldeXof)} (${r.paie.quand}).`}
          {' '}Depuis le {jourCourtDit(r.paie.depuis)}, {r.paie.envois} envoi{r.paie.envois > 1 ? 's' : ''} reçu{r.paie.envois > 1 ? 's' : ''} par MTN : {fmt(r.paie.envoyesXof)}.
          {' '}Aucun tiroir ne tient ce compte : la paie qui en part n’écrit « Salaires » sur aucune caisse, son solde se lit chez MTN et ne se rapproche pas d’un livre.
        </p>
        {d.lectureMtn.erreurDuRegistre && <p className="trs-note trs-note--souci">{d.lectureMtn.erreurDuRegistre}</p>}
        <VersLEcran source={{ ecran: 'Finances › MTN MoMo', chemin: '/mtn' }} />
      </section>

      {/* ⑤ CE QUE LA COURBE NE COMPTE PAS */}
      <section className="trf-panel trs-bloc" aria-label="Ce que la courbe ne compte pas">
        <div className="trf-panel__title">Ce que la courbe ne compte pas</div>
        <ul className="trs-notes">
          <li>Ni les reprises attendues par la Cadence, ni les créances anciennes, ni une échéance d’abonnement en retard : on ne sait pas quand elles rentrent. La prévision du mois (Direction › Les prévisions) les compte.</li>
          <li>Les entreprises payées à leur date dans Les paiements : pas encore ici.</li>
          <li>Les retenues de prêt de l’équipe : le bulletin les a déjà retirées du net, elles ne sortent pas.</li>
          {d.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
        {d.ecartes.length > 0 && (
          <>
            <div className="trs-sous-titre">Les sorties d’une caisse hors du total</div>
            <p className="trs-note">Leur caisse n’est pas dans la position (en devise, hors bilan, ancienne ou fermée) : l’argent qui en sortira n’est pas non plus dans la courbe.</p>
            <ul className="trs-mvts">
              {d.ecartes.map((m) => <LigneDeMouvement key={m.cle} m={m} fmt={fmt} />)}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
