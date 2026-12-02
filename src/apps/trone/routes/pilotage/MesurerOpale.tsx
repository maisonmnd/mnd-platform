import { useMemo, useState } from 'react';
import { Select } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { momentDuSalon } from '../../../../shared/calendrier';
import { cleWa, reglageDeLAutomate } from '../../../../shared/automate-wa';
import { useFilsAutomate, useMessagesWa } from '../../../../shared/conversations';
import { useCompteDOpale } from '../../../../shared/opale';
import { plafondDOpale } from '../../../../shared/opale-plafond-pur';
import { dollarsDits } from '../../../../shared/maison-intelligente-pur';
import { useSettings } from '../../../../shared/settings';
import {
  NOTE_DES_PRIX, coutsDOpale, dureeDite, mesureSurLesFaits, moisDOpale, moisDit, periodeDes30Jours, periodeDite, periodeDuMois,
  prepareLesFaits, tauxDit, type FilLu, type MesureDOpale, type RdvLu,
} from '../../../../shared/mesurer-opale-pur';
import { useAutoConfig, useStaff as useEquipe } from '../equipe/data';
import { apptNetXof, useBranchAppointments, useServicesById } from '../clients/_shared';
import './mesurer-opale.css';

/* ═══ MESURER OPALE — 2 décembre 2026 (audit du Trône B10, « construis ») ═══
   Ce que deviennent les conversations du WhatsApp de la Maison quand Opale
   répond : les demandes, les rendez-vous qu'elle pose, ses délais, les mains
   passées et leurs motifs, ce que coûte un rendez-vous obtenu. Sous le livre
   des crédits, dans Les assistants : la direction seule (la route est au
   souverain, et l'écran le redit).

   LECTURE SEULE : les magasins que le Trône tient déjà (les messages, les
   fils de l'automate, les rendez-vous de la branche, le compte d'Opale).
   Rien ne s'écrit, rien ne part, Claude n'est pas appelé. Des comptes et des
   motifs : jamais un nom ni un numéro. Le jour se lit au salon
   (`momentDuSalon`), les francs par `fmtMoney`, les dollars comme au livre.
   Les règles et leurs définitions : `shared/mesurer-opale-pur`. */

const TRENTE = '30-jours';

export default function MesurerOpale({ maintenant }: { maintenant: number }) {
  const { branch, currency } = useBranch();
  const [messages] = useMessagesWa();
  const [lignesDesFils] = useFilsAutomate();
  const rdvsDeLaBranche = useBranchAppointments();
  const parId = useServicesById();
  const [compte] = useCompteDOpale();
  const [reglages] = useSettings();
  const [equipe] = useEquipe();
  const [configAuto] = useAutoConfig();
  const [choix, setChoix] = useState<string>(TRENTE);

  const aujourdhui = momentDuSalon(maintenant).jour;
  const mois = useMemo(() => moisDOpale(aujourdhui), [aujourdhui]);

  /* L'équipe et ses numéros d'essai ne sont pas des clientes : écartés. */
  const ecartes = useMemo(() => new Set<string>([
    ...equipe.map((x) => cleWa(x.phone)),
    ...reglageDeLAutomate(configAuto.automateWa).numerosEssai.map((n) => cleWa(n)),
  ].filter(Boolean)), [equipe, configAuto.automateWa]);

  const rdvs = useMemo<RdvLu[]>(() => rdvsDeLaBranche.map((a) => ({
    source: a.source, poseePar: a.poseePar, creeLe: a.creeLe, status: a.status, valeurXof: apptNetXof(a, parId),
  })), [rdvsDeLaBranche, parId]);

  const faits = useMemo(() => prepareLesFaits({
    messages, fils: lignesDesFils as readonly FilLu[], rdvs, branchId: branch.id, ecartes,
  }), [messages, lignesDesFils, rdvs, branch.id, ecartes]);

  const periode = useMemo(
    () => (choix === TRENTE || !mois.includes(choix) ? periodeDes30Jours(aujourdhui) : periodeDuMois(choix, aujourdhui)),
    [choix, mois, aujourdhui],
  );
  const m = useMemo(() => mesureSurLesFaits(faits, periode, maintenant), [faits, periode, maintenant]);
  const couts = useMemo(() => coutsDOpale(faits, compte, aujourdhui, maintenant), [faits, compte, aujourdhui, maintenant]);
  const plafond = plafondDOpale(reglages.livreDesCredits);
  const coutVu = couts.find((c) => c.mois === (periode.mois ?? aujourdhui.slice(0, 7))) ?? null;
  const avantLaTable = couts.filter((c) => c.prix === 'table-d-opale');

  return (
    <section className="ast-carte mop" aria-label="Mesurer Opale">
      <div className="ast-entre">
        <span className="ast-sur">Mesurer Opale · {periodeDite(periode)}</span>
        <label className="mop-periode">
          <span className="ast-doux">Période</span>
          <Select value={periode.genre === 'mois' ? periode.mois : TRENTE} onChange={(e) => setChoix(e.target.value)} aria-label="La période mesurée">
            <option value={TRENTE}>Les 30 derniers jours</option>
            {mois.map((x) => <option key={x} value={x}>{moisDit(x)}{x === aujourdhui.slice(0, 7) ? ' (en cours)' : ''}</option>)}
          </Select>
        </label>
      </div>
      <p className="ast-doux ast-vide">
        Ce que deviennent les conversations du WhatsApp de la Maison quand Opale répond. Des comptes et des motifs, jamais un nom ni un numéro ; cet écran n’envoie rien et n’appelle pas Claude.
      </p>

      <div className="mop-tuiles">
        <div className="mop-tuile">
          <span className="mop-tuile__l">Demandes</span>
          <b className="mop-tuile__v">{m.demandes}</b>
          <span className="mop-tuile__s">conversations où Opale a répondu, sur {m.ontEcrit} qui ont écrit</span>
        </div>
        <div className="mop-tuile">
          <span className="mop-tuile__l">Rendez-vous posés par Opale</span>
          <b className="mop-tuile__v">{m.rdv.poses}</b>
          <span className="mop-tuile__s">
            {tauxDit(m.taux)} des demandes · {m.rdv.honores} honoré{m.rdv.honores > 1 ? 's' : ''}, {m.rdv.annules} annulé{m.rdv.annules > 1 ? 's' : ''}, {m.rdv.enCours} à venir
            {m.rdv.valeurXof > 0 ? ` · ${fmtMoney(m.rdv.valeurXof, currency)} au catalogue` : ''}
          </span>
        </div>
        <div className="mop-tuile">
          <span className="mop-tuile__l">Délai de réponse</span>
          <b className="mop-tuile__v">{dureeDite(m.delais.reponseMs)}</b>
          <span className="mop-tuile__s">médiane sur {m.delais.reponses} réponse{m.delais.reponses > 1 ? 's' : ''} · jusqu’au rendez-vous : {dureeDite(m.delais.jusquAuRdvMs)}</span>
        </div>
        <div className="mop-tuile">
          <span className="mop-tuile__l">Mains passées</span>
          <b className="mop-tuile__v">{m.mains.conversations}</b>
          <span className="mop-tuile__s">
            demandes, {m.mains.passages} passage{m.mains.passages > 1 ? 's' : ''}{m.mains.silencieuses ? `, dont ${m.mains.silencieuses} sans un mot` : ''} · l’équipe reprend en {dureeDite(m.mains.delaiDeRepriseMs)} (médiane)
          </span>
        </div>
        <div className="mop-tuile">
          <span className="mop-tuile__l">Coût d’un rendez-vous{coutVu ? ` · ${moisDit(coutVu.mois)}` : ''}</span>
          <b className="mop-tuile__v">{coutVu?.parRendezVous != null ? dollarsDits(coutVu.parRendezVous) : '—'}</b>
          <span className="mop-tuile__s">
            {!coutVu ? 'Opale n’était pas encore sur le WhatsApp de la Maison.'
              : coutVu.rdv === 0 ? `${dollarsDits(coutVu.usd)} dépensés, aucun rendez-vous posé par Opale ce mois-là`
                : `${dollarsDits(coutVu.usd)} pour ${coutVu.rdv} rendez-vous`}
            {periode.genre === '30-jours' ? ' · le compteur se tient au mois' : ''}
          </span>
        </div>
      </div>

      <div className="mop-graphes">
        <figure className="mop-graphe">
          <figcaption className="mop-graphe__t">Ce que deviennent ses demandes</figcaption>
          <Issues m={m} />
        </figure>
        <figure className="mop-graphe">
          <figcaption className="mop-graphe__t">Pourquoi la main passe</figcaption>
          <Motifs m={m} />
          <p className="ast-doux ast-petit mop-note">
            Après une main passée : {m.mains.repriseEquipe} reprise{m.mains.repriseEquipe > 1 ? 's' : ''} par l’équipe, {m.mains.repriseOpale} par Opale (personne en dix minutes), {m.mains.sansReprise} sans personne en 24 heures{m.mains.enAttente ? `, ${m.mains.enAttente} en attente` : ''}.
          </p>
        </figure>
      </div>

      <div className="mop-deux">
        <div>
          <span className="ast-sur">Les rendez-vous de la période, par porte</span>
          <dl className="mop-portes">
            {m.parPorte.filter((x) => x.n > 0 || x.porte === 'opale' || x.porte === 'automate').map((x) => (
              <div key={x.porte} className={x.porte === 'opale' ? 'est-opale' : undefined}><dt>{x.dit}</dt><dd>{x.n}</dd></div>
            ))}
          </dl>
          <p className="ast-doux ast-petit mop-note">
            L’automate en réserve, qui répond quand Opale est au plafond ou freinée : {m.automate.conversations} conversation{m.automate.conversations > 1 ? 's' : ''}, {m.automate.mains} main{m.automate.mains > 1 ? 's' : ''} passée{m.automate.mains > 1 ? 's' : ''}. L’équipe a écrit dans {m.equipe} conversation{m.equipe > 1 ? 's' : ''}.
          </p>
        </div>
        <div>
          <span className="ast-sur">Le coût, mois par mois</span>
          <table className="mop-couts">
            <thead><tr><th>Mois</th><th>Dépense</th><th>Demandes</th><th>Rendez-vous</th><th>Par rendez-vous</th><th>Par demande</th></tr></thead>
            <tbody>
              {couts.map((c) => (
                <tr key={c.mois}>
                  <th>{moisDit(c.mois)}{c.enCours ? ' (en cours)' : ''}</th>
                  <td>{dollarsDits(c.usd)}<small>{c.appels} appels</small></td>
                  <td>{c.demandes}</td>
                  <td>{c.rdv}</td>
                  <td>{c.parRendezVous != null ? dollarsDits(c.parRendezVous) : '—'}</td>
                  <td>{c.parDemande != null ? dollarsDits(c.parDemande) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ast-doux ast-petit mop-note">
            Le compte d’Opale au livre des crédits, au prix réel de Claude, sur son plafond de {dollarsDits(plafond)} par mois.
            {avantLaTable.map((c) => ` ${moisDit(c.mois)} : ${NOTE_DES_PRIX[c.prix]}.`).join('')}
          </p>
        </div>
      </div>

      <details className="mop-defs">
        <summary>Comment ces chiffres se comptent</summary>
        <ul>
          <li>Opale ici, c’est celle du WhatsApp de la Maison. L’Opale de l’ordinateur de Yéman pose ses rendez-vous comme les assistants d’ordinateur, dans l’abonnement : elle n’entre ni dans les demandes ni dans le coût.</li>
          <li>Une conversation : un numéro qui a écrit sur la période, hors équipe et hors demandes venues du site. Une demande : une conversation à laquelle Opale a répondu.</li>
          <li>Conclue : Opale y a confirmé un rendez-vous, posé ou déplacé. Le taux compte les rendez-vous qu’elle a posés sur ses demandes.</li>
          <li>Le délai de réponse va du premier message resté sans réponse à la réponse d’Opale ; jusqu’au rendez-vous, du premier message de l’échange (sans silence de plus de 24 heures) à sa confirmation. Ce sont des médianes.</li>
          <li>Une main passée : un tour d’Opale qui laisse la conversation à l’équipe, avec un message ou sans un mot. Le motif est celui de la dernière main de chaque demande : la conversation ne garde que celui-là.</li>
          <li>Le coût se tient au mois, comme le compteur : la dépense d’Opale du mois sur les rendez-vous qu’elle a posés ce mois-là.</li>
        </ul>
      </details>
    </section>
  );
}

/* ── LES DEUX DESSINS, faits main ─────────────────────────────────────── */

const LARGEUR = 360;
const GAUCHE = 128;
const BARRE = LARGEUR - GAUCHE - 34;

/** Ont écrit, Opale a répondu, puis l'issue de ses demandes : conclues, à la
    main, en cours ou sans suite. Une même échelle pour les trois lignes. */
function Issues({ m }: { m: MesureDOpale }) {
  const max = Math.max(1, m.ontEcrit, m.demandes);
  const l = (n: number) => (n / max) * BARRE;
  const parts = [
    { cle: 'conclue', n: m.conclues, dit: 'conclues' },
    { cle: 'main', n: m.aLaMain, dit: 'à la main' },
    { cle: 'suite', n: m.sansSuite, dit: 'en cours ou sans suite' },
  ];
  let x = GAUCHE;
  return (
    <>
      <svg viewBox={`0 0 ${LARGEUR} 112`} className="mop-svg" role="img"
        aria-label={`${m.ontEcrit} conversations, ${m.demandes} demandes tenues par Opale : ${m.conclues} conclues, ${m.aLaMain} à la main, ${m.sansSuite} en cours ou sans suite`}>
        <text className="mop-svg__l" x={GAUCHE - 8} y={20} textAnchor="end">Ont écrit</text>
        <rect className="mop-svg__doux" x={GAUCHE} y={8} width={l(m.ontEcrit)} height={16} rx={2} />
        <text className="mop-svg__n" x={GAUCHE + l(m.ontEcrit) + 6} y={20}>{m.ontEcrit}</text>
        <text className="mop-svg__l" x={GAUCHE - 8} y={52} textAnchor="end">Opale a répondu</text>
        <rect className="mop-svg__indigo" x={GAUCHE} y={40} width={l(m.demandes)} height={16} rx={2} />
        <text className="mop-svg__n" x={GAUCHE + l(m.demandes) + 6} y={52}>{m.demandes}</text>
        <text className="mop-svg__l" x={GAUCHE - 8} y={84} textAnchor="end">Leur issue</text>
        {parts.map((p) => {
          const w = l(p.n);
          const r = <rect key={p.cle} className={`mop-svg__${p.cle}`} x={x} y={72} width={w} height={16} />;
          x += w;
          return r;
        })}
        <line className="mop-svg__axe" x1={GAUCHE} y1={4} x2={GAUCHE} y2={94} />
      </svg>
      <div className="mop-legende">
        {parts.map((p) => <span key={p.cle}><i className={`mop-pastille mop-pastille--${p.cle}`} aria-hidden="true" />{p.dit} <b>{p.n}</b></span>)}
      </div>
    </>
  );
}

/** Le motif de la dernière main de chaque demande, du plus fréquent au moins. */
function Motifs({ m }: { m: MesureDOpale }) {
  const lignes = [...m.mains.parMotif.map((x) => ({ cle: x.motif, dit: x.dit, n: x.n })),
    ...(m.mains.motifNonGarde ? [{ cle: 'non-garde', dit: 'motif non gardé', n: m.mains.motifNonGarde }] : [])];
  if (lignes.length === 0) return <p className="ast-doux mop-vide">Aucune main passée par Opale sur la période.</p>;
  const max = Math.max(1, ...lignes.map((x) => x.n));
  const pleine = LARGEUR - 34;
  const haut = 6 + lignes.length * 34;
  /* Le motif en entier au-dessus de sa barre : les mots du Trône sont longs. */
  return (
    <svg viewBox={`0 0 ${LARGEUR} ${haut}`} className="mop-svg" role="img"
      aria-label={lignes.map((x) => `${x.dit} : ${x.n}`).join(', ')}>
      {lignes.map((x, i) => {
        const y = 4 + i * 34;
        const w = Math.max(2, (x.n / max) * pleine);
        return (
          <g key={x.cle}>
            <text className="mop-svg__l" x={0} y={y + 11}>{x.dit}</text>
            <rect className={x.cle === 'non-garde' ? 'mop-svg__doux' : 'mop-svg__indigo'} x={0} y={y + 16} width={w} height={11} rx={2} />
            <text className="mop-svg__n" x={w + 6} y={y + 26}>{x.n}</text>
          </g>
        );
      })}
    </svg>
  );
}
